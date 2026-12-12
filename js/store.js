/* 進捗の保存（localStorage・版キー付き）と送信キュー
 * v2：名前＋合言葉で本人を識別し、サーバー（スプレッドシート）から復元できる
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
    queue: [],      // 未送信の進捗ログ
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
    if (Array.isArray(state.lucky) && state.lucky.length) { state.lucky.forEach(q => { if (!state.hard.includes(q)) state.hard.push(q); }); state.lucky = []; save(); }
    if (!Array.isArray(state.lucky)) state.lucky = [];
    if (!state.deviceId) { state.deviceId = uuid(); save(); }
    return state;
  }
  // 保存できない（空き容量がない・プライベートモードなど）ときは、画面に知らせる合図を1回だけ出す（app.js が受けて知らせる）
  let saveWarned = false;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { if (!saveWarned) { saveWarned = true; try { window.dispatchEvent(new CustomEvent("kd:save-failed")); } catch (x) { } } } }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16); });
  }
  function setUser(name, pin) {
    const s = load();
    if (s.name && s.name !== name.trim()) { // 別の人に切り替え：この端末の記録は初期化（未送信分は捨てない）。同じ人ならパスの確かめはサーバー側
      const q = s.queue; state = empty(); state.deviceId = s.deviceId; state.queue = q;
    }
    state.name = name.trim(); state.pin = pin; save();
  }
  function stage(id) { return load().stages[id] || null; }
  function recordStage(id, rec) {
    const s = load();
    const prev = s.stages[id] || { best: 0, attempts: 0, cleared: false, weak: [] };
    const sure = rec.sure != null ? rec.sure : rec.rate; // 自信を持って正解した率（「むずかしかった」を付けた正解は数えない）
    s.stages[id] = { best: Math.max(prev.best, rec.rate), bestSure: Math.max(prev.bestSure != null ? prev.bestSure : 0, sure), attempts: prev.attempts + 1, cleared: prev.cleared || rec.cleared, last: new Date().toISOString(), lastSure: sure, weak: rec.weak }; // lastSure：直近の回の点（最高点とは別に、忘れかけを見つける）
    s.queue.push(rec.log); save();
  }
  function queueLog(log) { const s = load(); s.queue.push(log); save(); }
  function recordDiag(diag, log) { const s = load(); s.diag = diag; s.queue.push(log); save(); }
  /* 記帳・決算以外の道の実力診断（道ごとに持つ） */
  function recordDiagT(track, diag, log) { const s = load(); s.diagT = s.diagT || {}; s.diagT[track] = diag; s.diagRuns = s.diagRuns || {}; s.diagRuns[track] = (s.diagRuns[track] || 0) + 1; s.queue.push(log); save(); } // diagRuns：何回受けたか（次の回は別の問題を出す）
  function toggleHard(qid, on) { const s = load(); const i = s.hard.indexOf(qid); if (on && i < 0) s.hard.push(qid); if (!on && i >= 0) s.hard.splice(i, 1); if (on) delete s.streak[qid]; save(); }
  function isHard(qid) { return load().hard.includes(qid); }
  /* 答えた結果で苦手を更新する：間違えたら苦手に入れて数え直し。自信を持って2回続けて正解したら、苦手（間違えた・むずかしかった）から外す */
  function answered(qid, ok) {
    const s = load();
    if (!ok) { if (!s.miss.includes(qid)) s.miss.push(qid); delete s.streak[qid]; save(); return; }
    if (!s.miss.includes(qid) && !s.hard.includes(qid)) { save(); return; }
    s.streak[qid] = (s.streak[qid] || 0) + 1;
    if (s.streak[qid] >= 2) { s.miss = s.miss.filter(x => x !== qid); s.hard = s.hard.filter(x => x !== qid); delete s.streak[qid]; }
    save();
  }
  /* 苦手の一覧（間違えた→むずかしかったの順。why に理由） */
  function weakList() {
    const s = load(), m = new Map();
    s.miss.forEach(id => m.set(id, ["miss"]));
    s.hard.forEach(id => m.set(id, (m.get(id) || []).concat("hard")));
    return [...m].map(([id, why]) => ({ id, why, streak: s.streak[id] || 0 }));
  }
  function dropWeak(qid) { const s = load(); s.miss = s.miss.filter(x => x !== qid); s.hard = s.hard.filter(x => x !== qid); delete s.streak[qid]; save(); }
  /* サーバーの記録を取り込む（良い方を残す） */
  function merge(remote) {
    const s = load();
    Object.entries(remote.stages || {}).forEach(([id, r]) => {
      const l = s.stages[id] || { best: 0, attempts: 0, cleared: false, weak: [], last: "" };
      s.stages[id] = { best: Math.max(l.best, r.best || 0), attempts: Math.max(l.attempts, r.attempts || 0), cleared: l.cleared || !!r.cleared, last: (r.last || "") > (l.last || "") ? r.last : l.last, weak: l.weak || [], bestSure: l.bestSure };
    });
    if (remote.diag && remote.diag.fields && (!s.diag || (remote.diag.at || "") > (s.diag.at || ""))) s.diag = remote.diag;
    Object.entries(remote.diagT || {}).forEach(([t, d]) => { if (!d || !d.fields) return; s.diagT = s.diagT || {}; const l = s.diagT[t]; if (!l || (d.at || "") > (l.at || "")) s.diagT[t] = d; });
    (remote.hard || []).forEach(q => { if (q.startsWith("W:")) { q = q.slice(2); if (!s.miss.includes(q)) s.miss.push(q); return; } if (q.startsWith("L:")) q = q.slice(2); if (!s.hard.includes(q)) s.hard.push(q); });
    save();
  }
  function logout() { const s = load(); s.pin = ""; save(); } // 名前と記録は残す（同じ人が入り直せば続きから）
  function reset() { state = empty(); state.deviceId = uuid(); save(); }
  function takeQueue() { return load().queue.slice(); }
  function dropFromQueue(ids) { const s = load(); s.queue = s.queue.filter(l => !ids.includes(l.logId)); save(); }
  return { load, save, setUser, stage, recordStage, recordDiag, recordDiagT, toggleHard, isHard, answered, weakList, dropWeak, queueLog, merge, reset, logout, takeQueue, dropFromQueue, uuid };
})();
