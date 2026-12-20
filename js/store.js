/* 進捗の保存（localStorage・版キー付き）と送信キュー
 * v2：名前＋合言葉で本人を識別し、サーバー（スプレッドシート）から復元できる
 * 2026-12-12（キリモリ販売前の直し・指示書 2.1）
 *  - 人ごとに保管：別の人に切り替えても、前の人の記録・未送信分は消さずに「その人の箱」へしまう（同じ人が戻れば元どおり）
 *  - 未送信の記録には持ち主（owner＝名前・tenant＝会社コード）を付ける。送るときは、ログイン中の本人の分だけ（js/sheet.js）
 *  - 持ち主が分からない旧い未送信分は自動で送らない（orphan に移して残す）
 *  - 苦手は問題ごとに「最新の状態・連続正解・時刻」（wts）を持ち、記録に _w として付けて同期する（古い再送で巻き戻らない）
 *  - 同期の状態：端末保存済み／送信待ち／同期済み／要再ログイン／保存失敗 を区別（syncState）
 */
window.Store = (function () {
  const KEY = window.STORE_KEY || "kicho-dojo:v2"; // 同じドメインに別のアプリを置くときは、アプリごとに鍵を変える
  const empty = () => ({
    version: 2,
    name: "",
    pin: "",
    deviceId: "",
    stages: {},     // stageId -> {best, attempts, cleared, last, weak[]}
    diag: null,     // {fields:{f1:{c,t},…}, correct, total, at}
    hard: [],       // むずかしかった問題の id（たまたま当たった問題もここ。知識は運を実力に数えない）
    lucky: [],      // 旧：たまたま当たった問題。読み込むときに hard へ移す
    miss: [],       // 間違えた問題の id（サーバーへは hard 欄に "W:" を付けて送る）
    streak: {},     // 問題 id → 続けて自信を持って正解した回数（2回で苦手から外す）
    queue: [],      // 未送信の進捗ログ（owner・tenant 付き）
    orphan: [],     // 持ち主が分からない旧い未送信分（自動では送らない）
    wts: {},        // 問題 id → [1=苦手/0=外れた, 連続正解, 時刻ms]（同期用の最新状態）
    wdelta: {},     // 次の記録に付けて送る苦手の変化
    days: [],       // 1問でも解いた日（日本時間の YYYY-MM-DD。重複なし）
    ddelta: [],     // 次の記録に付けて送る、新しく増えた日
    solved: 0,      // 解いた問題の累計
    combo: 0,       // いま続いている連続正解
    comboBest: 0,   // 連続正解の最高
    createdAt: new Date().toISOString()
  });
  let state = null;
  function load() {
    if (state) return state;
    try {
      const raw = localStorage.getItem(KEY);
      state = raw ? JSON.parse(raw) : empty();
      if (!state || state.version !== 2) state = empty();
    } catch (e) { state = empty(); }
    if (!Array.isArray(state.hard)) state.hard = [];
    if (!Array.isArray(state.miss)) state.miss = [];
    if (!state.streak || typeof state.streak !== "object") state.streak = {};
    if (!state.wts || typeof state.wts !== "object") state.wts = {};
    if (!state.wdelta || typeof state.wdelta !== "object") state.wdelta = {};
    if (!Array.isArray(state.days)) state.days = [];
    if (!Array.isArray(state.ddelta)) state.ddelta = [];
    if (!Array.isArray(state.orphan)) state.orphan = [];
    if (!Array.isArray(state.queue)) state.queue = [];
    if (state.queue.some(l => l && l.owner == null)) { state.orphan = state.orphan.concat(state.queue.filter(l => l && l.owner == null)); state.queue = state.queue.filter(l => l && l.owner != null); save(); } // 旧い未送信分は持ち主が分からない
    if (Array.isArray(state.lucky) && state.lucky.length) { state.lucky.forEach(q => { if (!state.hard.includes(q)) state.hard.push(q); }); state.lucky = []; save(); }
    if (!Array.isArray(state.lucky)) state.lucky = [];
    if (!state.deviceId) { state.deviceId = uuid(); save(); }
    return state;
  }
  // 保存できない（空き容量がない・プライベートモードなど）ときは、画面に知らせる合図を1回だけ出す（app.js が受けて知らせる）
  let saveWarned = false, saveFailed = false, sync = { ok: false, relogin: false, at: "" };
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false; }
    catch (e) { saveFailed = true; if (!saveWarned) { saveWarned = true; try { window.dispatchEvent(new CustomEvent("kd:save-failed")); } catch (x) { } } } // 記録はメモリに残る（このタブを閉じるまで）
  }
  const tenantNow = () => (typeof window.STORE_CODE === "function" ? String(window.STORE_CODE() || "") : "");
  const boxKey = (tenant, name) => KEY + ":box:" + tenant + "|" + name;
  /* 持ち主の印を付ける（送るときに本人の分だけを選ぶため） */
  function own(log) {
    const s = load(); if (!log || typeof log !== "object") return log;
    const o = Object.assign({}, log, { owner: s.name, tenant: s.tenant != null ? s.tenant : tenantNow() });
    if (Object.keys(s.wdelta).length) { // 苦手の変化を、この記録に乗せて送る
      let f = {}; try { f = typeof o.fields === "string" ? JSON.parse(o.fields || "{}") || {} : (o.fields || {}); } catch (e) { f = {}; }
      f._w = Object.assign({}, f._w || {}, s.wdelta); o.fields = JSON.stringify(f); s.wdelta = {};
    }
    if (s.comboNew) { let f = {}; try { f = typeof o.fields === "string" ? JSON.parse(o.fields || "{}") || {} : (o.fields || {}); } catch (e) { f = {}; } f._c = s.comboBest; o.fields = JSON.stringify(f); s.comboNew = false; } // 連続正解の最高が伸びたとき
    if (s.ddelta.length) { // 解いた日も乗せて送る（途中でやめた日も、端末を変えて残るように）
      let f = {}; try { f = typeof o.fields === "string" ? JSON.parse(o.fields || "{}") || {} : (o.fields || {}); } catch (e) { f = {}; }
      f._d = s.ddelta.slice(); o.fields = JSON.stringify(f); s.ddelta = [];
    }
    return o;
  }
  function markWeak(qid, on) { const s = load(); s.wts[qid] = [on ? 1 : 0, s.streak[qid] || 0, Date.now()]; s.wdelta[qid] = s.wts[qid]; }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16); });
  }
  /* 本人を決める。別の人（または別の会社）に切り替えるときは、今の人の記録を箱にしまい、切り替え先の箱を出す（無ければ空から） */
  function setUser(name, pin) {
    const s = load(), t = tenantNow(), nm = name.trim(), curT = s.tenant != null ? s.tenant : t;
    if (s.name && (s.name !== nm || curT !== t)) {
      try { localStorage.setItem(boxKey(curT, s.name), JSON.stringify(Object.assign({}, s, { pin: "" }))); } catch (e) { saveFailed = true; }
      let next = null; try { next = JSON.parse(localStorage.getItem(boxKey(t, nm)) || "null"); } catch (e) { }
      const dev = s.deviceId; state = next && next.version === 2 ? next : empty(); state.deviceId = dev;
      try { localStorage.removeItem(boxKey(t, nm)); } catch (e) { }
      sync = { ok: false, relogin: false, at: "" };
      load();
    }
    state.name = nm; state.pin = pin; state.tenant = t; save();
  }
  /* 同期の状態（画面に出す）。pending：本人の未送信の件数 */
  function syncState() {
    const s = load(), mine = myQueue().length;
    const code = saveFailed ? "save-failed" : sync.relogin ? "relogin" : mine ? "pending" : sync.ok ? "synced" : "local";
    const label = { "save-failed": "この端末に保存できていません（このタブを閉じると消えます）", relogin: "ログインし直すと送信されます", pending: `送信待ち ${mine}件`, synced: "記録はサーバーに保存済み", local: "この端末に保存済み" }[code];
    return { code, label, pending: mine, orphan: s.orphan.length };
  }
  function setSync(o) { sync = Object.assign(sync, o); }
  function myQueue() { const s = load(), t = s.tenant != null ? s.tenant : tenantNow(); return s.queue.filter(l => l && l.owner === s.name && (l.tenant || "") === t); }
  function stage(id) { return load().stages[id] || null; }
  function recordStage(id, rec) {
    const s = load();
    const prev = s.stages[id] || { best: 0, attempts: 0, cleared: false, weak: [] };
    const sure = rec.sure != null ? rec.sure : rec.rate; // 自信を持って正解した率（「むずかしかった」を付けた正解は数えない）
    s.stages[id] = { best: Math.max(prev.best, rec.rate), bestSure: Math.max(prev.bestSure != null ? prev.bestSure : 0, sure), attempts: prev.attempts + 1, cleared: prev.cleared || rec.cleared, clearedAt: prev.clearedAt || (rec.cleared ? new Date().toISOString() : ""), last: new Date().toISOString(), lastSure: sure, weak: rec.weak }; // lastSure：直近の回の点（最高点とは別に、忘れかけを見つける）
    s.queue.push(own(rec.log)); save();
  }
  function queueLog(log) { const s = load(); s.queue.push(own(log)); save(); }
  function recordDiag(diag, log) { const s = load(); s.diag = diag; s.diagRuns = s.diagRuns || {}; s.diagRuns.keiri = (s.diagRuns.keiri || 0) + 1; s.queue.push(own(log)); save(); } // 完了したときだけ回数を増やす（販売版はこの経路）
  /* 記帳・決算以外の道の実力診断（道ごとに持つ） */
  function recordDiagT(track, diag, log) { const s = load(); s.diagT = s.diagT || {}; s.diagT[track] = diag; s.diagRuns = s.diagRuns || {}; s.diagRuns[track] = (s.diagRuns[track] || 0) + 1; s.queue.push(own(log)); save(); } // diagRuns：何回受けたか（次の回は別の問題を出す）
  function toggleHard(qid, on) { const s = load(); const i = s.hard.indexOf(qid); if (on && i < 0) s.hard.push(qid); if (!on && i >= 0) s.hard.splice(i, 1); if (on) delete s.streak[qid]; markWeak(qid, on || s.miss.includes(qid)); save(); }
  function isHard(qid) { return load().hard.includes(qid); }
  /* 答えた結果で苦手を更新する：間違えたら苦手に入れて数え直し。自信を持って2回続けて正解したら、苦手（間違えた・むずかしかった）から外す */
  function touchDay() { const s = load(), d = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); if (!s.days.includes(d)) { s.days.push(d); s.ddelta.push(d); } }
  function answered(qid, ok) {
    const s = load(); touchDay();
    s.solved = (s.solved || 0) + 1; s.combo = ok ? (s.combo || 0) + 1 : 0;
    if (s.combo > (s.comboBest || 0)) { s.comboBest = s.combo; s.comboNew = true; }
    if (!ok) { if (!s.miss.includes(qid)) s.miss.push(qid); delete s.streak[qid]; markWeak(qid, true); save(); return; }
    if (!s.miss.includes(qid) && !s.hard.includes(qid)) { save(); return; }
    s.streak[qid] = (s.streak[qid] || 0) + 1;
    if (s.streak[qid] >= 2) { s.miss = s.miss.filter(x => x !== qid); s.hard = s.hard.filter(x => x !== qid); s.streak[qid] = 2; markWeak(qid, false); delete s.streak[qid]; }
    else markWeak(qid, true);
    save();
  }
  /* 苦手の一覧（間違えた→むずかしかったの順。why に理由） */
  function weakList() {
    const s = load(), m = new Map();
    s.miss.forEach(id => m.set(id, ["miss"]));
    s.hard.forEach(id => m.set(id, (m.get(id) || []).concat("hard")));
    return [...m].map(([id, why]) => ({ id, why, streak: s.streak[id] || 0 }));
  }
  /* 手で苦手から外す：その変化だけの記録（stage "weak"）を送って、ほかの端末・再ログインでも外れたままにする */
  function dropWeak(qid) {
    const s = load(); s.miss = s.miss.filter(x => x !== qid); s.hard = s.hard.filter(x => x !== qid); delete s.streak[qid]; markWeak(qid, false);
    s.queue.push(own({ logId: uuid(), at: new Date().toISOString(), deviceId: s.deviceId, chapter: "weak", chapterName: "苦手の手動解除", stage: "weak", stageName: "苦手の手動解除", correct: 0, total: 0, rate: 0, cleared: false, fields: "{}" }));
    save();
  }
  /* サーバーの記録を取り込む（良い方を残す） */
  function merge(remote) {
    const s = load();
    Object.entries(remote.stages || {}).forEach(([id, r]) => {
      const l = s.stages[id] || { best: 0, attempts: 0, cleared: false, weak: [], last: "" };
      const newer = (r.last || "") > (l.last || "");
      const bs = [l.bestSure, r.bestSure].filter(v => v != null);
      s.stages[id] = { best: Math.max(l.best, r.best || 0), attempts: Math.max(l.attempts, r.attempts || 0), cleared: l.cleared || !!r.cleared, clearedAt: [l.clearedAt, r.clearedAt].filter(Boolean).sort()[0] || "", last: newer ? r.last : l.last, weak: l.weak || [],
        bestSure: bs.length ? Math.max(...bs) : undefined, lastSure: newer ? (r.lastSure != null ? r.lastSure : null) : l.lastSure, lastRate: newer ? r.lastRate : l.lastRate }; // 直近は新しい方。根拠のない直近（null）は未記録
    });
    // 実力チェックの回数：サーバーが数えた完了数（記録IDの重複なし）と、端末の数の多い方（端末を変えても次の回の問題）
    Object.entries(remote.diagN || {}).forEach(([t, n]) => { s.diagRuns = s.diagRuns || {}; if ((Number(n) || 0) > (s.diagRuns[t] || 0)) s.diagRuns[t] = Number(n); });
    s.solved = Math.max(s.solved || 0, Number(remote.solved) || 0); s.comboBest = Math.max(s.comboBest || 0, Number(remote.combo) || 0);
    (remote.days || []).forEach(d => { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !s.days.includes(d)) s.days.push(d); });
    if (remote.diag && remote.diag.fields && (!s.diag || (remote.diag.at || "") > (s.diag.at || ""))) s.diag = remote.diag;
    Object.entries(remote.diagT || {}).forEach(([t, d]) => { if (!d || !d.fields) return; s.diagT = s.diagT || {}; const l = s.diagT[t]; if (!l || (d.at || "") > (l.at || "")) s.diagT[t] = d; });
    // 苦手：問題ごとの最新（weak）を、時刻の新しい方で取り込む。weak を持たない旧い問題だけ、従来どおり和集合
    Object.entries(remote.weak || {}).forEach(([q, v]) => {
      if (!Array.isArray(v)) return; const l = s.wts[q]; if (l && l[2] >= v[2]) return;
      s.wts[q] = v;
      if (v[0]) { if (!s.miss.includes(q) && !s.hard.includes(q)) s.miss.push(q); if (v[1]) s.streak[q] = v[1]; }
      else { s.miss = s.miss.filter(x => x !== q); s.hard = s.hard.filter(x => x !== q); delete s.streak[q]; }
    });
    (remote.hard || []).forEach(q => { const id = q.replace(/^[WL]:/, ""); if (s.wts[id]) return; if (q.startsWith("W:")) { if (!s.miss.includes(id)) s.miss.push(id); return; } if (!s.hard.includes(id)) s.hard.push(id); });
    save();
  }
  function logout() { const s = load(); s.pin = ""; save(); } // 名前と記録は残す（同じ人が入り直せば続きから）
  function reset() { state = empty(); state.deviceId = uuid(); save(); }
  function takeQueue() { return myQueue().slice(); } // ログイン中の本人の分だけ
  function dropFromQueue(ids) { const s = load(), set = new Set(ids); s.queue = s.queue.filter(l => !(set.has(l.logId) && l.owner === s.name)); save(); }
  return { load, save, setUser, stage, recordStage, recordDiag, recordDiagT, toggleHard, isHard, answered, weakList, dropWeak, queueLog, merge, reset, logout, takeQueue, dropFromQueue, uuid, syncState, setSync };
})();
