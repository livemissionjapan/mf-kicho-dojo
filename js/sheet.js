/* Google スプレッドシートとのやり取り（GAS Webアプリ経由）
 * GAS_URL は gas/Code.js を clasp deploy した「ウェブアプリ」の URL。空なら通信しない（ローカル確認用）。
 * POST は mode:"no-cors"（応答は読めない）。送れたかは GET ?action=ack で受領済み logId を聞いてキューから落とす。
 */
window.Sheet = (function () {
  const GAS_URL = window.GAS_URL || "";
  const APP_VERSION = (window.CURRICULUM && window.CURRICULUM.version) || "dev";
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  /* 店舗コード付きの販売版では window.STORE_CODE() が店舗コードを返す。無ければ何も足さない */
  const tenant = () => { const c = typeof window.STORE_CODE === "function" ? window.STORE_CODE() : ""; return c ? { store: c } : {}; };
  const q = o => Object.entries(Object.assign({}, o, tenant())).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&");

  /* 名前＋合言葉で本人の記録を取りに行く。{ok, new, stages, diag, hard} / {error:"pin"} / {error:"offline"}
   * confirm=1：知らない名前ならサーバーは登録せず needConfirm を返す（画面で確かめてから register=1 で1度だけ登録）。対応していないサーバーは無視する */
  async function restore(name, pin, deviceId, opt) {
    if (!GAS_URL) return { ok: true, new: true, offline: true };
    try {
      const r = await withTimeout(fetch(GAS_URL + "?" + q(Object.assign({ action: "restore", name, pin, deviceId, confirm: "1" }, opt && opt.register ? { register: "1" } : {}))), 15000);
      return await r.json();
    } catch (e) { return { error: "offline" }; }
  }

  /* 送る：ログイン中の本人の分だけを、50件ずつ。受け取りを確かめた ID だけキューから外す（再送しても記録IDは同じなので二重にならない）。
   * 1つの束が失敗しても、次の束は送る（異常な1件で全体を止めない） */
  const CHUNK = 50;
  let flushing = null;
  function flush() { if (!flushing) flushing = flush0().finally(() => { flushing = null; }); return flushing; } // 同じタブで重ねて送らない
  async function flush0() {
    if (!GAS_URL) return { sent: 0, skipped: true };
    const queue = Store.takeQueue();
    if (!queue.length) { Store.setSync({ ok: true, relogin: false }); return { sent: 0 }; }
    const s = Store.load();
    if (!s.name || !s.pin) return { sent: 0, pending: queue.length };
    let sent = 0, pin = null, unconfirmed = false;
    for (let i = 0; i < queue.length; i += CHUNK) {
      const part = queue.slice(i, i + CHUNK);
      const body = JSON.stringify({ ...tenant(), kind: "progress", name: s.name, pin: s.pin, deviceId: s.deviceId, app: APP_VERSION, logs: part });
      try { await withTimeout(fetch(GAS_URL, { method: "POST", mode: "no-cors", body }), 20000); } catch (e) { unconfirmed = true; continue; }
      try {
        const r = await withTimeout(fetch(GAS_URL + "?" + q({ action: "ack", name: s.name, pin: s.pin, ids: part.map(l => l.logId).join(",") })), 15000);
        const j = await r.json();
        if (j && Array.isArray(j.received)) { Store.dropFromQueue(j.received); sent += j.received.length; continue; }
        if (j && j.error && j.error !== "bad user") { pin = j.error; break; }
      } catch (e) { }
      unconfirmed = true;
    }
    const pending = Store.takeQueue().length;
    Store.setSync({ ok: !pending && !pin, relogin: !!pin, at: new Date().toISOString() });
    if (pin) return { sent, pending, pin: true, reason: pin };
    return Object.assign({ sent, pending }, unconfirmed ? { unconfirmed: true } : {});
  }

  return { restore, flush, enabled: !!GAS_URL };
})();
