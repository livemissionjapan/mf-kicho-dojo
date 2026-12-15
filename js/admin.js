/* 管理者ページ（#admin）— 受講者ごとの進捗・全体の進み具合・スタッフのID/パス・管理者アカウント
 * データは GAS（gas/Code.js の adminApi_）から。管理者のIDとパスワードはサーバー側で確かめ、
 * 通ったら6時間有効のトークンを sessionStorage に持つ。公開ページなので、データはログインするまで一切読まない。
 */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TKEY = "kicho-dojo:admin-token";
  const C = window.CURRICULUM;
  const I = window.INSHOKU || null;
  const QALL = () => (window.KichoDojo && window.KichoDojo.Q) || [];

  /* ---------- 道（トラック）とステージ ---------- */
  const TRACKS = [{ id: "keiri", name: "記帳・決算の道", chapters: C.chapters }];
  if (I && I.chapters) TRACKS.push({ id: "inshoku", name: I.name || "キリモリ", chapters: I.chapters });
  [window.SHIKIN, window.ZAIMU].forEach(x => { if (x && x.chapters && x.chapters.length) TRACKS.push({ id: x.track, name: x.name, chapters: x.chapters }); });
  // 標準ルートの進捗は各5問のステージと章末チェックで数える。旧章の履歴も閲覧できるように残す。
  const LP = window.LearningPath, stageInfo = {}, oldConfirmation = new Map();
  const progressStages = [];
  TRACKS.forEach(t => {
    const path = t.chapters.filter(ch => LP.units(ch).length).map(ch => {
      const check = LP.check(ch), stages = [...LP.list(ch), check];
      for (const st of stages) if (st.phase === "C") oldConfirmation.set(st.unit.id, st.id);
      progressStages.push(...stages);
      return { ...ch, name: LP.info(ch).name, path: true, stages, check };
    });
    t.ids = (path.length ? path : t.chapters).flatMap(ch => ch.stages.map(st => st.id));
    if (path.length) t.chapters = path.concat(t.chapters.map(ch => ({ ...ch, no: "旧" + ch.no })));
    t.chapters.forEach(ch => {
      const prefix = (({ inshoku: "飲", shikin: "資", zaimu: "財" })[t.id] || "") + ch.no;
      ch.stages.forEach((st, i) => {
        stageInfo[st.id] = { track: t.id, chapter: ch, field: st.field || ch.field, label: `${prefix}-${i + 1} ${st.name}` };
      });
      if (ch.check) stageInfo[ch.check.id] = { track: t.id, chapter: ch, label: `${prefix}章 ${ch.check.name}`, check: true };
    });
  });
  // 旧20問版では確認5問だけが採点対象。履歴もそのステージだけにひも付ける。
  const scoredId = l => oldConfirmation.get(l.stage) || l.stage;

  let token = ""; try { token = sessionStorage.getItem(TKEY) || ""; } catch (e) { }
  let D = null, tab = "overview", person = null;

  /* ---------- 画面の履歴（ブラウザ・スマホの「戻る」で、必ず1つ前に見ていた画面へ。2026-12-13 石島さん指示） ----------
   * 進むたびに {tab, person, scr（"pass"＝パスワード変更）} を積む。アプリの画面から開いたときは、アプリの画面の上に積む。
   * ログインしたらログイン画面の場所に中身を置く。ログイン中に戻るでログイン画面に当たったら、その先へ飛ばす。
   * ログアウトするとデータを消すので、戻っても中は見えない（ログイン画面になる） */
  const HURL = () => location.pathname + location.search + "#admin";
  let scr = "", navN = 0;
  const snapState = () => ({ adm: 1, tab, person, scr, n: navN });
  const pushHere = () => { navN = ((history.state && history.state.n) || 0) + 1; try { history.pushState(snapState(), "", HURL()); } catch (e) { } };
  const markHere = () => { if (history.state && history.state.n != null) navN = history.state.n; try { history.replaceState(snapState(), "", HURL()); } catch (e) { } };
  function go(next) { if ("tab" in next) tab = next.tab; if ("person" in next) person = next.person; scr = ""; pushHere(); window.scrollTo({ top: 0 }); return D ? render() : load(); }
  function openPass() { scr = "pass"; pushHere(); renderChangePass(false); }
  window.addEventListener("popstate", e => {
    const st = e.state; if (!st || !st.adm || location.hash !== "#admin") return;
    const dir = (st.n || 0) < navN ? -1 : 1; navN = st.n || 0;
    if (st.scr === "login") { if (token) { history.go(dir); return; } scr = "login"; return renderLogin(); }
    if (!token) { scr = ""; return renderLogin(); }
    tab = st.tab || "overview"; person = st.person || null; scr = st.scr || "";
    if (scr === "pass") return renderChangePass(false);
    scr = ""; D ? render() : load();
  });

  async function api(op, payload) {
    if (!window.GAS_URL) return { error: "nourl" };
    try {
      const r = await fetch(window.GAS_URL, { method: "POST", body: JSON.stringify(Object.assign({ kind: "admin", op, token }, payload || {})) });
      const j = await r.json();
      if (j && j.error === "auth") { setToken(""); renderLogin("ログインの有効期限が切れました。もう一度入ってください"); }
      return j || { error: "empty" };
    } catch (e) { return { error: "offline" }; }
  }
  function setToken(t) { token = t; try { t ? sessionStorage.setItem(TKEY, t) : sessionStorage.removeItem(TKEY); } catch (e) { } }
  function show() {
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    $("#admin").classList.add("active"); window.scrollTo({ top: 0 });
    const c = $("#crumb"); if (c) { c.style.display = ""; c.innerHTML = '<span class="here">🔒 管理者ページ</span>'; }
  }
  const box = () => $("#admin-box");
  const ERR = { login: "IDかパスワードが違います", locked: "失敗が続いたため15分ロックしています", offline: "通信できませんでした", oldpass: "今のパスワードが違います", short: "パスワードは8文字以上にしてください", exists: "同じ名前（ID）がすでにあります", pin: "スタッフのパスは4〜32文字にしてください", name: "名前を入れてください", email: "IDはメールアドレスで入れてください", notfound: "見つかりません", self: "自分自身は削除できません", last: "最後の管理者は削除できません", id: "IDは半角英数字（3〜40文字）にしてください", nourl: "記録先（GAS）が設定されていません", server: "サーバーでエラーが起きました" };
  const err = j => ERR[j.error] || ("エラー：" + j.error);
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2600); }

  /* ---------- ログイン ---------- */
  function renderLogin(msg) {
    show();
    box().innerHTML = `<div class="card adm-login">
      <h1>🔒 管理者ページ</h1>
      <p class="muted">スタッフの進捗と、ID・パスの管理。管理者のIDとパスワードで入ります。</p>
      <form id="adm-login">
        <label class="lbl" for="adm-id">管理者ID</label><input class="text" id="adm-id" autocomplete="username" required>
        <label class="lbl" for="adm-pass" style="margin-top:10px">パスワード</label><input class="text" id="adm-pass" type="password" autocomplete="current-password" required>
        <div class="adm-msg" id="adm-msg">${esc(msg || "")}</div>
        <button class="btn block" type="submit">入る</button>
      </form>
      <p class="muted" style="margin-top:10px">最初の管理者は ID「admin」。初期パスワードは進捗スプレッドシートの「管理者」タブにだけ書かれています（初回ログインで変更すると消えます）。IDは「管理者」タブのA列を書き換えれば、メールアドレスにできます。</p>
      <button class="btn secondary" id="adm-back" type="button">← 経理・財務アカデミーへ戻る</button></div>`;
    $("#adm-back").onclick = leave;
    $("#adm-login").onsubmit = async e => {
      e.preventDefault();
      $("#adm-msg").textContent = "確認しています…";
      const j = await api("login", { id: $("#adm-id").value.trim(), pass: $("#adm-pass").value });
      if (!j.ok) { $("#adm-msg").textContent = err(j); return; }
      setToken(j.token); tab = "overview"; person = null; scr = ""; markHere();
      if (j.mustChange) renderChangePass(true); else load();
    };
  }
  function renderChangePass(first) {
    show();
    box().innerHTML = `<div class="card adm-login"><h1>パスワードの変更</h1>
      <p class="muted">${first ? "初回ログインです。自分だけのパスワード（8文字以上）に変えてください。変えると、シートに書かれた初期パスワードは消えます。" : "8文字以上で決めてください。"}</p>
      <form id="adm-cp">
        <label class="lbl" for="cp-old">今のパスワード</label><input class="text" id="cp-old" type="password" autocomplete="current-password" required>
        <label class="lbl" for="cp-new" style="margin-top:10px">新しいパスワード（8文字以上）</label><input class="text" id="cp-new" type="password" autocomplete="new-password" minlength="8" required>
        <label class="lbl" for="cp-new2" style="margin-top:10px">もう一度</label><input class="text" id="cp-new2" type="password" autocomplete="new-password" minlength="8" required>
        <div class="adm-msg" id="cp-msg"></div>
        <button class="btn block" type="submit">変更する</button>
      </form>${first ? "" : '<button class="btn secondary" id="cp-cancel" type="button">やめる</button>'}</div>`;
    if (!first) $("#cp-cancel").onclick = () => { if (history.state && history.state.scr === "pass") history.back(); else { scr = ""; markHere(); render(); } };
    $("#adm-cp").onsubmit = async e => {
      e.preventDefault();
      if ($("#cp-new").value !== $("#cp-new2").value) { $("#cp-msg").textContent = "新しいパスワードが一致しません"; return; }
      const j = await api("changePass", { oldPass: $("#cp-old").value, newPass: $("#cp-new").value });
      if (!j.ok) { $("#cp-msg").textContent = err(j); return; }
      toast("パスワードを変更しました");
      if (!first && history.state && history.state.scr === "pass") history.back(); else load();
    };
  }
  async function logout() { await api("logout"); setToken(""); D = null; renderLogin("ログアウトしました"); }
  /* アプリへ：管理画面の上に積む（戻るで管理画面へ） */
  function leave() { if (location.hash === "#admin") { try { history.pushState(null, "", location.pathname + location.search); } catch (e) { } } const s = window.Store && Store.load(); if (s && s.name && s.pin) window.Finance.renderTrack(); else { document.querySelectorAll(".view").forEach(v => v.classList.remove("active")); $("#name").classList.add("active"); $("#crumb").style.display = "none"; } }

  /* ---------- データの集計 ---------- */
  async function load() {
    show();
    box().innerHTML = '<div class="card"><p class="muted">データを読み込んでいます…</p></div>';
    const j = await api("data");
    if (j.error === "mustChange") return renderChangePass(true);
    if (!j.ok) { if (j.error !== "auth") box().innerHTML = `<div class="card"><p>${esc(err(j))}</p><button class="btn" id="adm-retry" type="button">もう一度</button></div>`; const b = $("#adm-retry"); if (b) b.onclick = load; return; }
    D = build(j); render();
  }
  /* 記録の印：hard 欄は「むずかしかった」（L: は前の「たまたま当たった」。知識は運を実力に数えないので、むずかしかったにまとめる）と、「W:」＝間違えた問題 */
  function marksOf(l) {
    const h = [], w = []; let lucky = 0;
    String(l.hard || "").split(";").filter(Boolean).forEach(x => { if (x.indexOf("W:") === 0) w.push(x.slice(2)); else if (x.indexOf("L:") === 0) { h.push(x.slice(2)); lucky++; } else h.push(x); });
    return { hard: h, wrong: w, lucky };
  }
  /* 自信を持って正解した率：新しい記録は fields._sure（むずかしかったを付けた正解を除いた数）、前の記録は「たまたま当たった」の数を引く */
  function sureOf(l) {
    const t = Number(l.total) || 0; if (!t) return Number(l.rate) || 0;
    let f = null; try { f = JSON.parse(l.fields || "null"); } catch (e) { }
    if (f && f._sure != null) return Math.max(0, Math.min(1, f._sure / t));
    return Math.max(0, (Number(l.rate) || 0) - marksOf(l).lucky / t);
  }
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  function build(j) {
    const logs = j.logs.map(r => ({ at: r[0], name: r[1], chapter: r[2], chapterName: r[3], stage: r[4], stageName: r[5], correct: r[6], total: r[7], rate: r[8], cleared: r[9], seconds: r[10], weak: r[11], hard: r[12], fields: r[13], app: r[14] }));
    const people = {};
    const ensure = n => people[n] = people[n] || { name: n, user: null, logs: [], stages: {}, diag: null, diagT: {}, exam: null, seconds: 0, first: "", last: "", hard: new Map(), wrong: new Map(), ans: {}, ansAt: {}, lastLog: {} };
    j.users.forEach(u => { ensure(u.name).user = u; });
    logs.forEach(l => {
      const p = ensure(l.name); p.logs.push(l); p.seconds += l.seconds;
      if (!p.first || l.at < p.first) p.first = l.at; if (!p.last || l.at > p.last) p.last = l.at;
      const mk = marksOf(l); mk.hard.forEach(x => bump(p.hard, x)); mk.wrong.forEach(x => bump(p.wrong, x));
      const an = ansOf(l); Object.keys(an).forEach(id => { if (!p.ansAt[id] || l.at >= p.ansAt[id]) { p.ans[id] = an[id]; p.ansAt[id] = l.at; } }); // 本人の最新の答え
      const id = scoredId(l);
      if (!p.lastLog[id] || l.at >= p.lastLog[id].at) p.lastLog[id] = l;
      if (l.stage === "review") return; // 苦手克服の解き直し：印と間違いだけ数え、ステージの記録にはしない
      if (l.stage === "diag") { if (!p.diag || l.at > p.diag.at) { let f = null; try { f = JSON.parse(l.fields || "null"); } catch (e) { } p.diag = { at: l.at, rate: l.rate, correct: l.correct, total: l.total, fields: f }; } return; }
      if (l.stage.indexOf("diag-") === 0) { const tr = l.stage.slice(5), cur = p.diagT[tr]; if (!cur || l.at > cur.at) { let f = null; try { f = JSON.parse(l.fields || "null"); } catch (e) { } p.diagT[tr] = { at: l.at, rate: l.rate, correct: l.correct, total: l.total, fields: f }; } return; }
      if (l.stage === "exam") { const e = p.exam || { best: 0, cleared: false, attempts: 0, last: "" }; e.best = Math.max(e.best, l.rate); e.cleared = e.cleared || l.cleared; e.attempts++; if (l.at > e.last) e.last = l.at; p.exam = e; return; }
      const s = p.stages[l.stage] || { best: 0, bestSure: 0, cleared: false, attempts: 0, last: "", seconds: 0 };
      s.best = Math.max(s.best, l.rate); s.bestSure = Math.max(s.bestSure, sureOf(l)); s.cleared = s.cleared || l.cleared; s.attempts++; s.seconds += l.seconds; if (l.at > s.last) s.last = l.at;
      p.stages[l.stage] = s;
    });
    Object.values(people).forEach(p => {
      p.label = (p.user && p.user.display) || p.name;
      const raw = p.stages;
      p.stages = { ...raw };
      for (const st of progressStages) {
        const record = LP.record(st, id => raw[id]);
        if (record) p.stages[st.id] = record;
      }
      p.track = {};
      TRACKS.forEach(t => {
        const n = t.ids.filter(id => p.stages[id]?.cleared).length;
        p.track[t.id] = { cleared: n, total: t.ids.length, rate: t.ids.length ? n / t.ids.length : 0 };
      });
      p.status = p.user ? p.user.status : "（未登録）";
      p.next = nextStage(p);
    });
    return Object.assign({}, j, { logs, people: Object.values(people).sort((a, b) => (b.last || "").localeCompare(a.last || "")) });
  }
  function nextStage(p) {
    for (const t of TRACKS) for (const id of t.ids) if (p.stages[id] && !p.stages[id].cleared) return stageInfo[id].label + "（挑戦中）";
    return "";
  }

  /* ---------- 表示の部品 ---------- */
  const pct = x => Math.round((x || 0) * 100) + "%";
  const tone = x => x >= .8 ? "ok" : x >= .5 ? "warn" : "ng";
  const day = s => s ? s.slice(0, 10).replace(/-/g, "/") : "—";
  /* 最終学習：毎日0時（端末の時刻＝日本時間）で「今日」「昨日」が切り替わる（24時間で切ると、前の晩の学習が翌朝も「今日」になる） */
  const ago = (s, now) => { if (!s) return "—"; const n = new Date(now || Date.now()), a = new Date(s); const d = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); return d <= 0 ? "今日" : d === 1 ? "昨日" : d + "日前"; };
  const jstT = s => { if (!s || isNaN(new Date(s))) return "—"; return new Date(new Date(s).getTime() + 9 * 36e5).toISOString().slice(0, 16).replace("T", " ").replace(/-/g, "/"); }; // 日本時間 YYYY/MM/DD HH:MM
  const mins = sec => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)}時間${m % 60}分` : `${m}分`; };
  const bar = (x, label) => `<div class="adm-bar"><i class="${tone(x)}" style="width:${Math.round((x || 0) * 100)}%"></i><span>${esc(label != null ? label : pct(x))}</span></div>`;
  const qById = () => { const m = {}; QALL().forEach(q => m[q.id] = q); return m; };
  const fieldName = id => { const f = C.fields.find(x => x.id === id) || [I, window.SHIKIN, window.ZAIMU].filter(Boolean).flatMap(x => x.fields || []).find(x => x.id === id); return f ? f.short || f.name : id; };

  /* ---------- 本人の答え・問題の中身（どれを選んで間違えたか、思考のくせを読むため） ---------- */
  /* 答えの文字（本体 js/app.js の answerText と同じ決まり。管理画面だけで開いても出るように、ここにも置く） */
  function answerText(q, raw) {
    if (raw == null) return "";
    if (q.type === "journal") return `借方 ${raw.debit || "—"}（${raw.debitTax || "—"}）／貸方 ${raw.credit || "—"}（${raw.creditTax || "—"}）`;
    if (q.type === "spot") return [].concat(raw).map(Number).sort((a, b) => a - b).map(i => `${i + 1}行目`).join("・") || "（選ばず）";
    if (q.type === "order") return [].concat(raw).map(i => (q.items || [])[i]).join(" → ");
    return q.choices && typeof raw === "number" ? String(q.choices[raw]) : String(raw);
  }
  const rightText = q => answerText(q, q.type === "order" ? (q.items || []).map((_, i) => i) : q.answer);
  function logFields(l) {
    try { return JSON.parse(l?.fields || "{}") || {}; } catch { return {}; }
  }
  function ansOf(l) { return logFields(l)._ans || {}; }
  const fieldFull = id => { const f = C.fields.find(x => x.id === id) || [I, window.SHIKIN, window.ZAIMU].filter(Boolean).flatMap(x => x.fields || []).find(x => x.id === id); return f ? f.name : id; };
  const logLabel = l => l.stage === "diag" ? "実力診断" : l.stage.indexOf("diag-") === 0 ? "実力診断（" + ((TRACKS.find(t => t.id === l.stage.slice(5)) || {}).name || "") + "）" : l.stage === "exam" ? "卒業試験" : l.stage === "review" ? (l.stageName || "苦手克服（解き直し）") :
    oldConfirmation.has(l.stage) ? "旧20問版・確認5問　" + stageInfo[scoredId(l)].label : (stageInfo[l.stage] ? stageInfo[l.stage].label : l.stageName);
  // 同じ問題がステージと章末で出るので、詳細も表示中の回の答えを使う。
  const qBtn = (id, q, p, source, attempt) => `<button type="button" class="link adm-qlink" data-adm-q="${esc(id)}"${source ? ` data-adm-source="${esc(source)}"` : ""}${attempt != null ? ` data-adm-attempt="${attempt}"` : ""}${p ? ` data-adm-p="${esc(p.name)}"` : ""}>${esc(q ? q.stem : id)}</button>`;
  const ansSpan = (r, me, bad) => `<span class="adm-ans"><span class="ok">正解：${esc(r)}</span>${me != null ? `<span class="${bad ? "ng" : ""}">本人：${esc(me)}</span>` : ""}</span>`;
  function ansLine(q, p, kind) {
    const r = rightText(q), a = p.ans[q.id];
    const me = kind === "hard" && (a == null || a === r) ? "正解（自信なし）" : a != null ? a : "（記録なし：12/12より前の挑戦）";
    return ansSpan(r, me, a != null && a !== r);
  }
  /* 問題の一覧（回数つき・分野つき）。p を渡すと「正解：◯／本人：◯」も出す。問題文を押すと問題の中身へ */
  function markList(m, qm, p, kind) {
    const rows = [...m].sort((a, b) => b[1] - a[1]).slice(0, 10);
    return rows.length ? rows.map(([id, n]) => { const q = qm[id]; return `<div class="adm-q"><b>${n}回</b><span>${qBtn(id, q, p)}${q && q.field ? `<small class="muted">（${esc(fieldName(q.field))}）</small>` : ""}${p && q ? ansLine(q, p, kind) : ""}</span></div>`; }).join("") + (m.size > 10 ? `<p class="muted">ほか ${m.size - 10}問</p>` : "") : '<p class="muted">なし</p>';
  }
  /* 間違えが多い分野：問題が分かる記録（W:）は問題の分野で、前の記録（分野だけ）は weak で数える */
  function wrongFields(p) {
    const qm = qById(), cnt = {}; let old = 0;
    p.logs.forEach(l => {
      const w = marksOf(l).wrong;
      if (w.length) w.forEach(id => { const q = qm[id], k = q && q.field ? fieldFull(q.field) : "（分野なし）"; cnt[k] = (cnt[k] || 0) + 1; });
      else if (l.weak) { old++; String(l.weak).split(";").filter(Boolean).forEach(k => cnt[k] = (cnt[k] || 0) + 1); }
    });
    return { rows: Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5), old };
  }
  /* テスト（実力診断・章のチェック・卒業試験）の記録。新しい順 */
  const isTest = l => l.stage === "diag" || l.stage.indexOf("diag-") === 0 || l.stage === "exam" || !!(stageInfo[l.stage] && stageInfo[l.stage].check);
  const testRows = p => p.logs.filter(isTest).sort((a, b) => b.at.localeCompare(a.at));
  function testCard(p) {
    const rows = testRows(p);
    return `<div class="card"><h2>テストの結果</h2><p class="muted" style="margin-top:0">実力診断・章のチェック・卒業試験の記録です。押すと、その回に間違えた問題と本人の答えが見られます。</p>${rows.length ? `<div class="adm-table"><table><thead><tr><th>日時</th><th>テスト</th><th>結果</th></tr></thead><tbody>${rows.map(l => `<tr><td>${esc(l.at.slice(0, 16).replace("T", " "))}</td><td><button type="button" class="link adm-qlink" data-adm-log="${p.logs.indexOf(l)}" data-adm-p="${esc(p.name)}">${esc(logLabel(l))}</button></td><td><span class="badge ${l.stage.indexOf("diag") === 0 ? tone(l.rate) : l.cleared ? "ok" : tone(l.rate)}">${l.correct}/${l.total}${l.stage.indexOf("diag") === 0 ? "" : l.cleared ? " 合格" : " 不合格"}</span></td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">まだ受けていません</p>'}</div>`;
  }
  /* 1回の挑戦：その回に間違えた問題・印の問題と、本人の答え */
  function attemptHtml(p, l) {
    const qm = qById(), mk = marksOf(l), an = ansOf(l);
    const item = (id, wrong) => { const q = qm[id]; if (!q) return ""; const r = rightText(q), a = an[id]; return `<div class="adm-q"><b class="${wrong ? "ng" : "warn"}">${wrong ? "✗" : "△"}</b><span>${qBtn(id, q, p, scoredId(l), p.logs.indexOf(l))}${ansSpan(r, a != null ? (a === r && !wrong ? "正解（自信なし）" : a) : wrong ? "（記録なし：12/12より前の挑戦）" : "正解（自信なし）", wrong)}</span></div>`; };
    const list = mk.wrong.map(id => item(id, true)).join("") + mk.hard.filter(id => !mk.wrong.includes(id)).map(id => item(id, false)).join("");
    return `<h2>${esc(logLabel(l))}</h2><p class="muted">${esc(p.label)}さん・${esc(l.at.slice(0, 16).replace("T", " "))}・${l.correct}/${l.total}問${l.cleared && l.stage.indexOf("diag") !== 0 ? "・合格" : ""}。✗＝間違い・△＝正解したが自信なし</p>` +
      (oldConfirmation.has(l.stage) ? "<p>正答数は確認5問の結果です。間違いと印は、この回に解いた全段階の記録です。</p>" : "") +
      (list || `<p class="muted">${l.correct >= l.total ? (oldConfirmation.has(l.stage) ? "確認5問は全問正解でした。" : "全問正解でした（自信のない印もありません）。") : "この回は、どの問題を間違えたかの記録がありません（12/12より前の挑戦）。"}</p>`);
  }
  /* ステージの全問題：p があればその人の最新の結果、なければ会社全体で間違えた回数 */
  function stageHtml(id, p) {
    const si = stageInfo[id], qs = window.KichoDojo?.qByStage?.[id] || QALL().filter(q => q.stage === id);
    const l = p?.lastLog[id], mk = l ? marksOf(l) : { wrong: [], hard: [] }, an = l ? ansOf(l) : {};
    const team = {};
    if (!p && D) D.logs.forEach(x => { if (scoredId(x) === id) marksOf(x).wrong.forEach(q => team[q] = (team[q] || 0) + 1); });
    const rule = si?.chapter.path ? (si.check ? "10問中8問以上で合格。分野の点数には含めません。" : "5問中4問以上でクリア。") : "";
    const carry = p?.stages[id]?.carried && (si.check || oldConfirmation.get(l?.stage) !== id) ? (si.check ? "旧版で章内の全単元に合格したため、章末チェックは免除です。" : "旧20問版から履修済みとして引き継ぎました。旧版ではこの段階の点数を記録していません。") : "";
    const latest = l ? `最新の挑戦 ${esc(day(l.at))}・${oldConfirmation.has(l.stage) ? "旧版の確認 " : ""}${l.correct}/${l.total}問` : carry ? "" : "まだ挑戦していません。";
    const guide = p ? `${esc(p.label)}さん・${carry}${latest}${l ? "。✗＝間違い・△＝正解したが自信なし・○＝正解。" : ""}` : "会社全体で、この問題を間違えた回数です（12/12からの記録）。";
    const head = `<h2>${esc(si ? si.label : id)}</h2>${rule ? `<p>${rule}</p>` : ""}<p class="muted">${guide}問題文を押すと、選択肢と解説が見られます。</p>`;
    const hist = p ? p.logs.filter(x => scoredId(x) === id).sort((a, b) => String(a.at).localeCompare(String(b.at))) : [];
    const histHtml = hist.length ? `<div class="st-hist"><h3>挑戦の記録（${hist.length}回）</h3><div class="adm-table"><table><thead><tr><th>回</th><th>日時</th><th>結果</th></tr></thead><tbody>${hist.map((x, k) => {
      const legacy = oldConfirmation.has(x.stage);
      return `<tr><td>${k + 1}回目</td><td>${esc(jstT(x.at))}</td><td>${legacy ? "旧版の確認 " : ""}${x.correct}/${x.total}・${x.cleared ? "クリア" : "未達"}${x.seconds ? (legacy ? "・挑戦全体 " : "・") + mins(x.seconds) : ""}</td></tr>`;
    }).reverse().join("")}</tbody></table></div></div>` : "";
    // 誤答の内訳が欠けている古いログでは、無印の問題を正解と断定できない。
    const known = l && qs.length === Number(l.total) && qs.filter(q => mk.wrong.includes(q.id)).length === l.total - l.correct;
    return head + histHtml + (qs.length ? qs.map((q, i) => {
      const w = mk.wrong.includes(q.id), h = mk.hard.includes(q.id), a = an[q.id];
      const mark = p ? (w ? "✗" : !known ? "—" : h ? "△" : "○") : (team[q.id] ? `✗${team[q.id]}回` : "—");
      return `<div class="adm-q"><b class="${w || (!p && team[q.id]) ? "ng" : h ? "warn" : ""}">${mark}</b><span>${i + 1}. ${qBtn(q.id, q, p, id)}${ansSpan(rightText(q), p && a != null ? a : null, w)}</span></div>`;
    }).join("") : '<p class="muted">このステージの問題が見つかりません</p>');
  }
  /* 問題の中身：問題文・選択肢（✓正解・✗本人）・解説 */
  function qHtml(id, p, source, attempt) {
    const q = qById()[id]; if (!q) return `<p class="muted">この問題は見つかりません（${esc(id)}）</p>`;
    const si = stageInfo[source] || stageInfo[q.stage];
    const log = attempt != null ? p?.logs[attempt] : p?.lastLog[source];
    const a = source ? ansOf(log)[id] : p?.ans[id], r = rightText(q), who = p ? `${esc(p.label)}さんの答え` : "";
    let body;
    if (q.choices && typeof q.answer === "number") body = `<ol class="adm-choices">${q.choices.map((c, i) => { const ok = i === q.answer, me = a != null && a === String(c); return `<li class="${ok ? "ok" : me ? "ng" : ""}">${ok ? "✓ " : me ? "✗ " : ""}${esc(c)}${ok ? " <small>正解</small>" : ""}${me ? ` <small>${who}</small>` : ""}</li>`; }).join("")}</ol>`;
    else body = `<div class="adm-ans block"><span class="ok">✓ 正解：${esc(r)}</span>${a != null && a !== r ? `<span class="ng">✗ ${who}：${esc(a)}</span>` : ""}</div>`;
    const spot = q.type === "spot" && q.rows ? `<div class="adm-table"><table><thead><tr><th>行</th>${(q.header || []).map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${q.rows.map((row, i) => `<tr><td>${i + 1}</td>${row.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : "";
    const order = q.type === "order" && q.items ? "" : "";
    return `<div class="muted">${esc(si ? si.label : "")}${q.field ? "・" + esc(fieldFull(q.field)) : ""}</div><h2 class="adm-qstem">${esc(q.stem)}</h2>${spot}${order}${body}${q.explanation ? `<div class="adm-exp"><b>解説</b>${String(q.explanation).split(/\n+/).map(x => `<p>${esc(x)}</p>`).join("")}</div>` : ""}`;
  }
  /* 小さな画面（モーダル）。中で別の問題を開いたら「← もどる」で前へ */
  const mstack = [];
  function modal(html, keep) {
    let ov = document.getElementById("adm-modal");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "adm-modal"; ov.className = "adm-modal"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
      document.body.appendChild(ov);
      ov.addEventListener("click", e => { if (e.target === ov || e.target.closest(".adm-modal-x")) closeModal(); else if (e.target.closest(".adm-modal-back")) { mstack.pop(); modal(mstack.pop(), true); } });
      document.addEventListener("keydown", modalKey);
    }
    if (!keep) mstack.push(html); else mstack.push(html);
    ov.innerHTML = `<div class="adm-modal-box"><div class="row adm-modal-bar">${mstack.length > 1 ? '<button class="btn secondary adm-modal-back" type="button">← もどる</button>' : ""}<span class="sp"></span><button class="btn secondary adm-modal-x" type="button">閉じる</button></div>${html}</div>`;
    const b = ov.querySelector(".adm-modal-box"); if (b) b.scrollTop = 0;
  }
  function closeModal() { const ov = document.getElementById("adm-modal"); if (ov) ov.remove(); mstack.length = 0; document.removeEventListener("keydown", modalKey); }
  function modalKey(e) { if (e.key === "Escape") closeModal(); }
  if (document.addEventListener) document.addEventListener("click", e => {
    const t = e.target && e.target.closest && e.target.closest("[data-adm-q],[data-adm-stg],[data-adm-log]"); if (!t || !D) return;
    const p = t.dataset.admP != null ? D.people.find(x => x.name === t.dataset.admP) : null;
    if (t.dataset.admQ != null) modal(qHtml(t.dataset.admQ, p, t.dataset.admSource, t.dataset.admAttempt));
    else if (t.dataset.admStg != null) modal(stageHtml(t.dataset.admStg, p));
    else if (p && p.logs[Number(t.dataset.admLog)]) modal(attemptHtml(p, p.logs[Number(t.dataset.admLog)]));
  });
  /* 会社全体の苦手の印：どの問題に多いか・どの分野に多いか・誰がどの問題で付けたか */
  function teamMarks() {
    const qm = qById(), byQ = new Map(), byF = {}, who = [];
    D.people.forEach(p => p.hard.forEach((n, id) => {
      bump(byQ, id); const q = qm[id], f = q && q.field ? q.field : "";
      const x = byF[f] = byF[f] || { n: 0, people: new Set() }; x.n += n; x.people.add(p.label);
      who.push({ p, id, q, n, wrong: p.wrong.get(id) || 0 });
    }));
    const fRows = Object.entries(byF).filter(([f]) => f).sort((a, b) => b[1].n - a[1].n);
    const maxF = Math.max(1, ...fRows.map(([, x]) => x.n));
    who.sort((a, b) => b.n - a.n || (a.p.label || "").localeCompare(b.p.label || ""));
    return `<div class="adm-grid2">
        <div class="card"><h2>苦手の印が多い問題<small class="muted">（むずかしかった・たまたま当たった）</small></h2>${byQ.size ? [...byQ].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => `<div class="adm-q"><b>${n}人</b><span>${esc(qm[id] ? qm[id].stem : id)}</span></div>`).join("") : '<p class="muted">まだありません</p>'}</div>
        <div class="card"><h2>苦手の印が多い分野</h2>${fRows.length ? fRows.map(([f, x]) => `<div class="adm-line"><div class="adm-lbl">${esc(fieldName(f))}<small>${x.people.size}人</small></div><div class="adm-bar"><i class="warn" style="width:${Math.round(x.n / maxF * 100)}%"></i><span>${x.n}回</span></div></div>`).join("") : '<p class="muted">まだありません</p>'}</div>
      </div>
      <div class="card"><h2>誰が・どの問題で印を付けたか</h2><p class="muted" style="margin-top:0">「むずかしかった」「たまたま当たった」の印です。正解していても、本人は分かっていない問題です。点数とレーダーには、この正解を数えていません。</p>${who.length ? `<div class="adm-table"><table><thead><tr><th>名前</th><th>分野</th><th>問題</th><th>印</th><th>間違い</th></tr></thead><tbody>${who.slice(0, 40).map(w => `<tr><td>${esc(w.p.label)}</td><td>${esc(w.q && w.q.field ? fieldName(w.q.field) : "—")}</td><td class="adm-stem">${esc(w.q ? w.q.stem : w.id)}</td><td>${w.n}回</td><td>${w.wrong ? w.wrong + "回" : "—"}</td></tr>`).join("")}</tbody></table></div>${who.length > 40 ? `<p class="muted">ほか ${who.length - 40}件</p>` : ""}` : '<p class="muted">まだありません</p>'}</div>`;
  }
  function render() {
    if (!D) return load();
    show();
    const tabs = [["overview", "全体"], ["people", "人ごと"], ["stages", "ステージ"], ["staff", "スタッフのID・パス"], ["settings", "設定"], ["kirimori", "キリモリ"]];
    box().innerHTML = `<div class="row adm-head"><h1 style="margin:0">🔒 管理者ダッシュボード</h1><span class="sp"></span><span class="muted">${esc(D.me)} でログイン中</span><button class="d-btn" id="adm-reload" type="button">更新</button><button class="d-btn" id="adm-out" type="button">ログアウト</button><button class="d-btn" id="adm-leave" type="button">道場へ戻る</button></div>
      <div class="adm-tabs" role="tablist">${tabs.map(([k, v]) => `<button type="button" role="tab" class="${tab === k ? "on" : ""}" data-tab="${k}">${v}</button>`).join("")}</div>
      <div id="adm-body"></div>`;
    $("#adm-reload").onclick = load; $("#adm-out").onclick = logout; $("#adm-leave").onclick = leave;
    box().querySelectorAll("[data-tab]").forEach(b => b.onclick = () => go({ tab: b.dataset.tab, person: null }));
    const body = $("#adm-body");
    ({ overview: renderOverview, people: renderPeople, stages: renderStages, staff: renderStaff, settings: renderSettings, kirimori: renderKirimori })[tab](body);
  }

  /* 全体 */
  function renderOverview(host) {
    const ps = D.people.filter(p => p.status !== "停止");
    const active7 = ps.filter(p => p.last && Date.now() - new Date(p.last) < 7 * 864e5).length;
    const totalSec = D.logs.reduce((s, l) => s + l.seconds, 0);
    const grads = ps.filter(p => p.exam && p.exam.cleared);
    const stale = ps.filter(p => p.user && (!p.last || Date.now() - new Date(p.last) > 14 * 864e5));
    // 日別の挑戦回数（30日）
    const days = []; for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); days.push(d.toISOString().slice(0, 10)); }
    const cnt = {}; D.logs.forEach(l => { const k = (l.at || "").slice(0, 10); cnt[k] = (cnt[k] || 0) + 1; });
    const maxC = Math.max(1, ...days.map(d => cnt[d] || 0));
    const trackAvg = TRACKS.map(t => ({ t, avg: ps.length ? ps.reduce((s, p) => s + p.track[t.id].rate, 0) / ps.length : 0, started: ps.filter(p => t.ids.some(id => p.stages[id])).length }));
    // 分野ごとの診断平均
    const fsum = {}; ps.forEach(p => { if (p.diag && p.diag.fields) Object.entries(p.diag.fields).forEach(([k, v]) => { if (!v || !v.t) return; const f = fsum[k] = fsum[k] || { c: 0, t: 0 }; f.c += v.c; f.t += v.t; }); });

    // 難しいステージ
    const st = stageStats().filter(s => s.attempts >= 2).sort((a, b) => a.avg - b.avg).slice(0, 5);
    host.innerHTML = `
      <div class="adm-kpis">
        <div><b>${ps.filter(p => p.user).length}</b><span>受講者</span></div>
        <div><b>${active7}</b><span>7日以内に学習</span></div>
        <div><b>${D.logs.length}</b><span>挑戦回数</span></div>
        <div><b>${mins(totalSec)}</b><span>学習時間の合計</span></div>
        <div><b>${grads.length}</b><span>独り立ち（卒業）</span></div>
      </div>
      <div class="card"><h2>道ごとの平均進捗</h2>${trackAvg.map(x => `<div class="adm-line"><div class="adm-lbl">${esc(x.t.name)}<small>${x.started}人が着手</small></div>${bar(x.avg)}</div>`).join("")}</div>
      <div class="card"><h2>直近30日の挑戦回数</h2><div class="adm-spark" role="img" aria-label="直近30日の挑戦回数">${days.map(d => `<i style="height:${Math.round((cnt[d] || 0) / maxC * 100)}%" title="${d}：${cnt[d] || 0}回"></i>`).join("")}</div><div class="row muted" style="font-size:12px"><span>${day(days[0])}</span><span class="sp"></span><span>今日</span></div></div>
      ${stale.length ? `<div class="card adm-alert"><h2>⚠ 2週間以上止まっている人（${stale.length}人）</h2><div class="adm-chips">${stale.map(p => `<button type="button" class="chip" data-person="${esc(p.name)}">${esc(p.label)}<small>${ago(p.last)}</small></button>`).join("")}</div></div>` : ""}
      <div class="card"><h2>チーム全体の得意・苦手（実力診断の平均）</h2>${Object.keys(fsum).length ? C.fields.map(f => fsum[f.id] ? `<div class="adm-line"><div class="adm-lbl">${esc(f.name)}</div>${bar(fsum[f.id].c / fsum[f.id].t)}</div>` : "").join("") : '<p class="muted">まだ診断を受けた人がいません</p>'}</div>
      <div>
        <div class="card"><h2>つまずきやすいステージ</h2>${st.length ? st.map(s => `<div class="adm-line"><div class="adm-lbl">${esc(s.label)}<small>${s.attempts}回・${s.people}人</small></div>${bar(s.avg)}</div>`).join("") : '<p class="muted">データが少ないため、まだ出せません</p>'}</div>
      </div>
      ${teamMarks()}
      <div class="card"><h2>独り立ち（卒業試験 合格）</h2>${grads.length ? grads.map(p => `<span class="badge gold">${esc(p.label)} ${pct(p.exam.best)}</span>`).join(" ") : '<p class="muted">まだいません</p>'}</div>`;
    host.querySelectorAll("[data-person]").forEach(b => b.onclick = () => go({ tab: "people", person: b.dataset.person }));
  }

  /* 分野ごとの点数（100点満点）：その分野で挑戦したステージの最高正答率の平均。まだ無ければ実力診断の正答率 */
  const tFields = tid => tid === "keiri" ? C.fields : (([I, window.SHIKIN, window.ZAIMU].filter(Boolean).find(x => (x.track || "inshoku") === tid) || {}).fields || []);
  function pScore(p, fid) {
    const ids = Object.keys(stageInfo).filter(id => !stageInfo[id].check && stageInfo[id].field === fid && p.stages[id]?.best != null);
    if (ids.length) return ids.reduce((a, id) => a + (p.stages[id].bestSure != null ? p.stages[id].bestSure : p.stages[id].best || 0), 0) / ids.length;
    const d = [p.diag].concat(Object.values(p.diagT || {})).find(x => x && x.fields && x.fields[fid] && x.fields[fid].t);
    return d ? d.fields[fid].c / d.fields[fid].t : null;
  }
  function scoreTables() {
    const cell = v => v == null ? '<td class="muted">—</td>' : `<td><span class="badge ${tone(v)}">${Math.round(v * 100)}</span></td>`;
    const avg = l => { const x = l.filter(v => v != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
    return TRACKS.map(t => {
      const fs = tFields(t.id); if (!fs.length) return "";
      const rows = D.people.map(p => { const sc = fs.map(f => pScore(p, f.id)); return { p, sc, total: avg(sc) }; }).filter(r => r.total != null).sort((a, b) => b.total - a.total);
      if (!rows.length) return "";
      const team = fs.map((_, i) => avg(rows.map(r => r.sc[i])));
      return `<div class="card"><h2>${esc(t.name)}：分野ごとの点数（100点満点）</h2><p class="muted" style="margin-top:0">点数は、その分野で挑戦したステージの最高正答率の平均です。章末チェックと点数の記録がない履修分は除きます。「むずかしかった」を付けた正解（たまたま当たった分）は数えません（まだ無ければ実力診断の正答率）。総合の高い順に並べています。</p>
        <div class="adm-table"><table><thead><tr><th>名前</th><th>総合</th>${fs.map(f => `<th title="${esc(f.name)}">${esc(f.short || f.name)}</th>`).join("")}</tr></thead><tbody>
        ${rows.map(r => `<tr><td>${esc(r.p.label)}</td>${cell(r.total)}${r.sc.map(cell).join("")}</tr>`).join("")}
        <tr><td><b>チーム平均</b></td>${cell(avg(rows.map(r => r.total)))}${team.map(cell).join("")}</tr>
        </tbody></table></div></div>`;
    }).join("");
  }

  /* 人ごと */
  function renderPeople(host) {
    if (person) return renderPerson(host, D.people.find(p => p.name === person));
    host.innerHTML = `<div class="card"><p class="muted" style="margin-top:0">名前を押すと、その人の章ごとの進み具合・診断・最近の挑戦が見られます。</p>
      <div class="adm-table"><table><thead><tr><th>名前</th>${TRACKS.map(t => `<th>${esc(t.name)}</th>`).join("")}<th>診断</th><th>卒業</th><th>学習時間</th><th>最終学習</th></tr></thead><tbody>
      ${D.people.map(p => `<tr class="${p.status === "停止" ? "off" : ""}"><td><button type="button" class="link" data-person="${esc(p.name)}">${esc(p.label)}</button>${p.label !== p.name ? `<br><small class="muted">${esc(p.name)}</small>` : ""}${p.status !== "有効" ? `<small class="muted"> ${esc(p.status)}</small>` : ""}</td>
        ${TRACKS.map(t => `<td>${bar(p.track[t.id].rate, `${p.track[t.id].cleared}/${p.track[t.id].total}`)}</td>`).join("")}
        <td>${p.diag ? `<span class="badge ${tone(p.diag.rate)}">${pct(p.diag.rate)}</span>` : "—"}</td>
        <td>${p.exam ? (p.exam.cleared ? '<span class="badge gold">合格</span>' : pct(p.exam.best)) : "—"}</td>
        <td>${mins(p.seconds)}</td><td class="${p.last && Date.now() - new Date(p.last) > 14 * 864e5 ? "stale" : ""}">${ago(p.last)}</td></tr>`).join("") || `<tr><td colspan="9" class="muted">まだ受講者がいません</td></tr>`}
      </tbody></table></div></div>` + scoreTables();
    host.querySelectorAll("[data-person]").forEach(b => b.onclick = () => go({ person: b.dataset.person }));
  }
  function chapterHtml(ch, p) {
    const done = ch.stages.filter(st => p.stages[st.id]?.cleared).length;
    const dots = ch.stages.map(st => {
      const r = p.stages[st.id], carried = st.isCheck ? "免除" : "履修済";
      const info = !r ? "未挑戦" : r.best == null ? carried : `最高${pct(r.best)}・${r.attempts}回・最後 ${jstT(r.last)}`;
      const label = esc(stageInfo[st.id].label + "・" + info);
      const text = !r ? "" : r.best == null ? carried : `${Math.round(r.best * 100)}<small>${r.attempts}回</small>`;
      return `<button type="button" data-adm-stg="${esc(st.id)}" data-adm-p="${esc(p.name)}" class="${r ? (r.cleared ? "done" : "try") : ""}" title="${label}" aria-label="${label}">${st.isCheck ? "<small>章末</small>" : ""}${text}</button>`;
    }).join("");
    return `<div class="adm-ch"><div class="adm-lbl">第${ch.no}章 ${esc(ch.name)}<small>${done}/${ch.stages.length}</small></div><div class="adm-dots">${dots}</div></div>`;
  }
  function renderPerson(host, p) {
    if (!p) { person = null; return renderPeople(host); }
    const qm = qById();
    const wf = wrongFields(p);
    host.innerHTML = `<div class="row" style="margin:8px 0"><button class="btn secondary" id="pp-back" type="button">← 一覧</button></div>
      <div class="card"><div class="row" style="align-items:baseline"><h2 style="margin:0">${esc(p.label)}</h2><span class="muted">${esc(p.name)}・${esc(p.status)}${p.user && p.user.memo ? "・" + esc(p.user.memo) : ""}・はじめた日 ${day(p.first)}</span></div>
        <div class="adm-kpis small">
          ${TRACKS.map(t => `<div><b>${pct(p.track[t.id].rate)}</b><span>${esc(t.name)}（${p.track[t.id].cleared}/${p.track[t.id].total}）</span></div>`).join("")}
          <div><b>${p.logs.length}</b><span>挑戦回数</span></div><div><b>${mins(p.seconds)}</b><span>学習時間</span></div><div><b>${ago(p.last)}</b><span>最終学習</span></div>
        </div>
        ${p.exam ? `<p>${p.exam.cleared ? '<span class="badge gold">🏅 記帳代行 独り立ち</span>' : "卒業試験："} 最高 ${pct(p.exam.best)}・${p.exam.attempts}回</p>` : ""}
        ${p.next ? `<p class="muted">いま取り組んでいるところ：${esc(p.next)}</p>` : ""}</div>
      ${TRACKS.map(t => `<div class="card"><h2>${esc(t.name)}</h2>${t.chapters[0]?.path ? '<p class="muted">進捗には章末チェックも含みます。旧20問版からの履修済み・免除もクリアとして数えます。旧章は進捗の対象外です。</p>' : ""}${t.chapters.map(ch => chapterHtml(ch, p)).join("")}</div>`).join("")}
      <div class="card"><h2>実力診断</h2>${p.diag && p.diag.fields ? `<p class="muted">${day(p.diag.at)}・${p.diag.correct}/${p.diag.total}問</p>` + Object.entries(p.diag.fields).filter(([, v]) => v && v.t).map(([k, v]) => `<div class="adm-line"><div class="adm-lbl">${esc(fieldName(k))}</div>${bar(v.c / v.t, `${Math.round(v.c / v.t * 100)}% ${v.c}/${v.t}`)}</div>`).join("") : '<p class="muted">まだ受けていません</p>'}${Object.entries(p.diagT).map(([tr, d]) => `<h3 style="margin-top:12px">${esc((TRACKS.find(t => t.id === tr) || {}).name || tr)}</h3><p class="muted">${day(d.at)}・${d.correct}/${d.total}問</p>` + Object.entries(d.fields || {}).filter(([, v]) => v && v.t).map(([k, v]) => `<div class="adm-line"><div class="adm-lbl">${esc(fieldName(k))}</div>${bar(v.c / v.t, `${Math.round(v.c / v.t * 100)}% ${v.c}/${v.t}`)}</div>`).join("")).join("")}</div>
      ${testCard(p)}
      <div class="adm-grid2">
        <div class="card"><h2>間違えが多い分野</h2>${wf.rows.length ? wf.rows.map(([w, n]) => `<div class="adm-q"><b>${n}回</b><span>${esc(w)}</span></div>`).join("") : '<p class="muted">なし</p>'}${wf.old ? `<p class="muted">このうち${wf.old}回の挑戦（12/12より前）は分野だけの記録で、どの問題を間違えたかは分かりません。そのため右の「間違えた問題」には入っていません。</p>` : ""}</div>
        <div class="card"><h2>苦手の印：むずかしかった・たまたま当たった（${p.hard.size}問）</h2>${markList(p.hard, qm, p, "hard")}</div>
        <div class="card"><h2>間違えた問題（${p.wrong.size}問）</h2>${markList(p.wrong, qm, p, "wrong")}</div>
      </div>
      <div class="card"><h2>最近の挑戦</h2><div class="adm-table"><table><thead><tr><th>日時</th><th>ステージ</th><th>結果</th><th>時間</th></tr></thead><tbody>
        ${p.logs.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30).map(l => `<tr><td>${esc(l.at.slice(0, 16).replace("T", " "))}</td><td><button type="button" class="link adm-qlink" data-adm-log="${p.logs.indexOf(l)}" data-adm-p="${esc(p.name)}">${esc(logLabel(l))}</button></td><td><span class="badge ${l.cleared ? "ok" : tone(l.rate)}">${l.correct}/${l.total}${l.cleared ? " クリア" : ""}</span></td><td>${mins(l.seconds)}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">まだありません</td></tr>'}
      </tbody></table></div></div>`;
    $("#pp-back").onclick = () => go({ person: null });
  }

  /* ステージ */
  function stageStats() {
    const m = {};
    D.logs.forEach(l => {
      const id = scoredId(l);
      if (!stageInfo[id]) return;
      const s = m[id] ||= { id, label: stageInfo[id].label, attempts: 0, sum: 0, sec: 0, timed: 0, people: new Set(), cleared: new Set() };
      s.attempts++;
      s.sum += l.rate;
      s.people.add(l.name);
      if (l.cleared) s.cleared.add(l.name);
      // 旧版の20問分の所要時間は、確認ステージの平均時間に入れない。
      if (id === l.stage || logFields(l)._pathTotal === 5) { s.sec += l.seconds; s.timed++; }
    });
    return Object.values(m).map(s => ({ ...s, avg: s.sum / s.attempts, people: s.people.size, clearedN: s.cleared.size }));
  }
  function renderStages(host) {
    const st = {}; stageStats().forEach(s => st[s.id] = s);
    host.innerHTML = `<p class="muted">実際に採点した挑戦だけを集計します。旧20問版は確認5問の成績だけを含め、20問分の時間は平均から除きます。</p>` +
      TRACKS.map(t => `<div class="card"><h2>${esc(t.name)}</h2><div class="adm-table"><table><thead><tr><th>ステージ</th><th>挑戦した人</th><th>クリアした人</th><th>平均正答率</th><th>平均時間</th></tr></thead><tbody>
      ${t.chapters.map(ch => `<tr class="grp"><td colspan="5">第${ch.no}章 ${esc(ch.name)}</td></tr>` + ch.stages.map((s, i) => { const x = st[s.id]; return `<tr><td><button type="button" class="link adm-qlink" data-adm-stg="${esc(s.id)}">${s.isCheck ? "章末" : `${ch.no}-${i + 1}`} ${esc(s.name)}</button></td><td>${x ? x.people + "人" : "—"}</td><td>${x ? x.clearedN + "人" : "—"}</td><td>${x ? bar(x.avg) : "—"}</td><td>${x?.timed ? mins(x.sec / x.timed) : "—"}</td></tr>`; }).join("")).join("")}
    </tbody></table></div></div>`).join("");
  }

  /* スタッフのID・パス */
  const APP_URL = location.origin + location.pathname;
  const handout = (id, pass, disp) => `${disp ? disp + "さん\n" : ""}経理・財務アカデミーのIDとパスをお送りします。\n${APP_URL}\nID：${id}\nパス：${pass}\n（スマホでもパソコンでも、同じIDとパスで続きから学べます）`;
  function showHandout(id, pass, disp) {
    const t = handout(id, pass, disp);
    $("#sf-msg").innerHTML = `<div class="fb good" style="color:var(--ink)"><div class="ttl">本人に送る文面（この表示は画面を移ると消えます）</div><pre class="adm-pre">${esc(t)}</pre><button class="btn" id="sf-copy" type="button">文面をコピー</button></div>`;
    $("#sf-copy").onclick = async () => { try { await navigator.clipboard.writeText(t); toast("コピーしました"); } catch (e) { toast("コピーできませんでした。長押しで選んでください"); } };
  }
  function renderStaff(host) {
    const us = D.users;
    host.innerHTML = `<div class="card"><h2>スタッフを追加</h2>
        <p class="muted">ID＝メールアドレス。パスは管理者が決めて本人に配ります（「自動で作る」で8桁の数字）。追加すると、送る文面が出ます。</p>
        <form id="sf-add" class="adm-form"><input class="text" id="sf-name" type="email" inputmode="email" autocapitalize="off" placeholder="ID（メールアドレス）" required><input class="text" id="sf-disp" placeholder="表示名 例：山田 花子"><input class="text" id="sf-pass" placeholder="パス（4文字以上）" autocomplete="off" autocapitalize="off" required><input class="text" id="sf-memo" placeholder="メモ（任意）"><button class="btn secondary" type="button" id="sf-gen">パスを自動で作る</button><button class="btn" type="submit">追加</button></form>
        <div class="adm-msg" id="sf-msg"></div></div>
      <div class="card"><h2>スタッフ一覧（${us.length}人）</h2><div class="adm-table"><table><thead><tr><th>表示名 / ID</th><th>状態</th><th>登録</th><th>最終</th><th>メモ</th><th>操作</th></tr></thead><tbody>
      ${us.map(u => `<tr class="${u.status === "停止" ? "off" : ""}"><td><b>${esc(u.display || "—")}</b><br><small class="muted">${esc(u.name)}</small></td><td>${esc(u.status)}</td><td>${day(u.first)}<br><small class="muted">${esc(u.source)}</small></td><td>${ago(u.last)}</td><td>${esc(u.memo)}</td>
        <td class="adm-ops"><button class="d-btn" data-op="pass" data-n="${esc(u.name)}" type="button">パス再発行</button><button class="d-btn" data-op="status" data-n="${esc(u.name)}" type="button">${u.status === "停止" ? "再開" : "停止"}</button><button class="d-btn" data-op="memo" data-n="${esc(u.name)}" type="button">名前・メモ</button><button class="d-btn danger" data-op="del" data-n="${esc(u.name)}" type="button">削除</button></td></tr>`).join("") || '<tr><td colspan="6" class="muted">まだいません</td></tr>'}
      </tbody></table></div>
      <p class="muted">停止：ログインも記録もできなくなります（記録は残る）。削除：登録だけ消えます。進捗ログは残るので、同じIDで追加し直すと記録が戻ります。</p></div>`;
    $("#sf-gen").onclick = () => { $("#sf-pass").value = genPin(); };
    $("#sf-add").onsubmit = async e => {
      e.preventDefault(); $("#sf-msg").textContent = "登録しています…";
      const name = $("#sf-name").value.trim().toLowerCase(), pass = $("#sf-pass").value.trim(), disp = $("#sf-disp").value.trim();
      const j = await api("staffAdd", { name, pass, display: disp, memo: $("#sf-memo").value.trim() });
      if (!j.ok) { $("#sf-msg").textContent = err(j); return; }
      toast("追加しました"); await load(); tab = "staff"; render(); showHandout(name, pass, disp);
    };
    host.querySelectorAll("[data-op]").forEach(b => b.onclick = async () => {
      const n = b.dataset.n, op = b.dataset.op, u = us.find(x => x.name === n); let j;
      if (op === "pass") { const p = prompt(`${u.display || n} さんの新しいパス（4文字以上）`, genPin()); if (!p) return; j = await api("staffPass", { name: n, pass: p.trim() }); if (j.ok) { toast("パスを変えました"); await load(); tab = "staff"; render(); showHandout(n, p.trim(), u.display); return; } }
      else if (op === "status") { const to = u.status === "停止" ? "有効" : "停止"; if (!confirm(`${u.display || n} さんを「${to}」にしますか？`)) return; j = await api("staffStatus", { name: n, status: to }); }
      else if (op === "memo") { const d = prompt(`表示名（${n}）`, u.display || ""); if (d == null) return; const m = prompt("メモ", u.memo || ""); if (m == null) return; j = await api("staffMemo", { name: n, memo: m, display: d }); }
      else if (op === "del") { if (!confirm(`${u.display || n} さんの登録を削除しますか？\n（進捗ログは残ります。同じIDで追加し直すと記録が戻ります）`)) return; j = await api("staffDelete", { name: n }); }
      if (!j.ok) { toast(err(j)); return; }
      toast("更新しました"); await load(); tab = "staff"; render();
    });
  }
  function genPin() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 90000000 + 10000000); }

  /* 設定 */
  /* キリモリ（飲食店向けの販売版）の入り口。アカデミーからいつも同じ場所で入れるように、URL をここに集める（パスワードは載せない） */
  const KIRI = "https://kirimori.livemissionjapan.workers.dev/";
  const KIRI_LINKS = [
    { h: "販売元ページ", items: [
      [KIRI + "#admin", "販売元ページ（会社一覧・フォロー・アップセル・席の追加・不具合の報告）", "販売元のIDとパスで入ります"]] },
    { h: "見本の会社（お客様への説明・動作の確認用）", items: [
      [KIRI + "?s=DEMO01#admin", "見本の会社の管理者ページ（育成ナビ・人ごと・ステージ）", "会社コード DEMO01。入り方は手元の控え（.見本アカウント.txt）"],
      [KIRI + "?s=DEMO01", "見本の会社の受講者の画面", "受講者「みほん」で試せます"]] },
    { h: "お客様に見えるページ", items: [
      [KIRI, "キリモリのトップ（ログイン・はじめての方へ）", ""],
      [KIRI + "terms.html", "ご利用について", ""],
      [KIRI + "tokushoho.html", "特定商取引法に基づく表記", ""],
      ["https://lin.ee/Uj43fEf", "公式LINE（友だち追加）", ""]] }
  ];
  function renderKirimori(host) {
    host.innerHTML = `<p class="muted">キリモリ（飲食店の店長・管理職向けの販売版）の入り口です。問題と物語の正本は、このアカデミーの「キリモリの道」です。ここで直すと、販売版にも1時間ごとに取り込まれます。</p>` +
      KIRI_LINKS.map(g => `<div class="card"><h2>${esc(g.h)}</h2>${g.items.map(([u, t, n]) => `<div class="kiri-link"><a class="btn secondary" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>${n ? `<small class="muted">${esc(n)}</small>` : ""}</div>`).join("")}</div>`).join("");
  }
  function renderSettings(host) {
    host.innerHTML = `<div class="card"><h2>スタッフの登録方法</h2>
        <label class="adm-check"><input type="checkbox" id="st-self" ${D.settings.selfRegister ? "checked" : ""}> 本人が自分でIDとパスを決めて登録できる</label>
        <p class="muted">ふだんはオフ（管理者が発行したIDとパスの人だけが入れる）。登録済みの人はどちらでもそのまま使えます。</p></div>
      <div class="card"><h2>管理者アカウント</h2><div class="adm-table"><table><thead><tr><th>ID</th><th>作成</th><th>最終ログイン</th><th>操作</th></tr></thead><tbody>
        ${D.admins.map(a => `<tr><td>${esc(a.id)}${a.id === D.me ? ' <small class="muted">（自分）</small>' : ""}${a.mustChange ? ' <small class="muted">初回変更待ち</small>' : ""}</td><td>${day(a.created)}</td><td>${ago(a.lastLogin)}</td><td class="adm-ops">${a.id === D.me ? '<button class="d-btn" id="ad-mine" type="button">自分のパスワードを変更</button>' : `<button class="d-btn" data-ad="reset" data-id="${esc(a.id)}" type="button">パスワード再設定</button><button class="d-btn danger" data-ad="del" data-id="${esc(a.id)}" type="button">削除</button>`}</td></tr>`).join("")}
      </tbody></table></div>
      <form id="ad-add" class="adm-form" style="margin-top:10px"><input class="text" id="ad-id" type="email" placeholder="新しい管理者ID（メールアドレス）" autocomplete="off" autocapitalize="off" required><input class="text" id="ad-pass" type="password" placeholder="仮パスワード（8文字以上）" autocomplete="new-password" minlength="8" required><button class="btn" type="submit">管理者を追加</button></form>
      <p class="muted">追加した人・再設定した人は、初回ログインで自分のパスワードに変えるまで中を見られません。</p><div class="adm-msg" id="ad-msg"></div></div>
      <div class="card"><h2>元データ</h2><p class="muted">進捗はスプレッドシートの「進捗ログ」が正本です。${D.sheetUrl ? `<a class="btn secondary" style="margin-top:6px" href="${esc(D.sheetUrl)}" target="_blank" rel="noopener">スプレッドシートを開く</a>` : ""}</p></div>`;
    $("#st-self").onchange = async e => { const j = await api("setSetting", { selfRegister: e.target.checked }); if (!j.ok) { toast(err(j)); e.target.checked = !e.target.checked; return; } D.settings = j.settings; toast(j.settings.selfRegister ? "自分で登録できるようにしました" : "管理者が追加した人だけにしました"); };
    $("#ad-mine").onclick = openPass;
    $("#ad-add").onsubmit = async e => { e.preventDefault(); const j = await api("adminAdd", { id: $("#ad-id").value.trim(), pass: $("#ad-pass").value }); if (!j.ok) { $("#ad-msg").textContent = err(j); return; } toast("管理者を追加しました"); await load(); tab = "settings"; render(); };
    host.querySelectorAll("[data-ad]").forEach(b => b.onclick = async () => {
      const id = b.dataset.id; let j;
      if (b.dataset.ad === "reset") { const p = prompt(`${id} の仮パスワード（8文字以上）。本人は初回ログインで変更します`); if (!p) return; j = await api("adminReset", { id, pass: p }); }
      else { if (!confirm(`管理者 ${id} を削除しますか？`)) return; j = await api("adminDelete", { id }); }
      if (!j.ok) { toast(err(j)); return; } toast("更新しました"); await load(); tab = "settings"; render();
    });
  }

  /* ---------- 入口 ---------- */
  function open() {
    scr = token ? "" : "login";
    if (location.hash !== "#admin") pushHere(); // アプリの画面の上に積む（戻るでアプリの画面へ）
    else markHere();
    token ? (D ? render() : load()) : renderLogin();
  }
  window.Admin = { open, _logic: { build, pScore, stageStats, chapterHtml, marksOf, sureOf, setData: d => { D = d; }, ago, markList, qById, wrongFields, testRows, stageHtml, qHtml, attemptHtml, answerText } };
  const fb = $("#admin-open"); if (fb) fb.addEventListener("click", open);
  window.addEventListener("hashchange", () => { if (location.hash === "#admin") open(); });
  if (location.hash === "#admin") setTimeout(open, 0);
})();
