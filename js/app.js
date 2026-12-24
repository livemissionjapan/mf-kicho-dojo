/* 記帳道場 v2 — 画面の進行・出題・採点・診断・進捗 */
(function () {
  const C = window.CURRICULUM;
  /* 3コースの標準ルート（js/path.js）。読み込まない画面（販売版キリモリ）では「コースなし」として動く */
  const LP = window.LearningPath || { stages: {}, questions: [], phases: {}, units: () => [], count: () => 0, complete: () => false, find: () => null, info: ch => ch,
    home: host => { if (host) { host.hidden = true; host.innerHTML = ""; } }, chapter: host => { if (host) { host.hidden = true; host.innerHTML = ""; } }, resolve: st => st, resume: () => { }, save: () => { },
    check: () => null, checkQuestions: () => [], code: () => "", list: () => [], mapCard: () => "", migrate: () => { }, nextStage: () => null, record: () => null };
  const isPath = st => !!(st?.unit || st?.isCheck);
  const Q = [].concat(window.QUESTIONS_A || [], window.QUESTIONS_B || [], window.QUESTIONS_ADD1 || [], window.QUESTIONS_ADD2 || [], window.QUESTIONS_ADD3 || [], window.QUESTIONS_ADD4 || [], window.QUESTIONS_ADD5 || [], window.QUESTIONS_ADD6 || [], window.QUESTIONS_ADD7 || [], window.QUESTIONS_ADD8 || [], window.QUESTIONS_ADD9 || [], window.QUESTIONS_ADD10 || [], window.QUESTIONS_ADD11 || [], window.QUESTIONS_INSHOKU || [], window.QUESTIONS_INSHOKU_BASIC || [], ...Object.keys(window).filter(k => k.startsWith("QUESTIONS_INSHOKU_NEW_")).map(k => window[k]), window.QUESTIONS_SHIKIN || [], window.QUESTIONS_ZAIMU || [], window.QUESTIONS || [], LP.questions);
  const D = window.DIAGRAMS || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pic = (id, cls) => id ? `<img class="pic ${cls || ""}" src="img/${esc(id)}.jpg" alt="" loading="lazy" onerror="this.remove()">` : "";
  const expHtml = t => String(t || "").split(/\n+/).map(p => "<p>" + esc(p) + "</p>").join("");
  /* 1段ずつ足し引きする表。rows: [{ label, why, diff, left }]。最後の行が答え（解説の q.flow と、財務の導入で使う） */
  const flowTable = rows => `<table class="flowt"><thead><tr><th>起きたこと</th><th class="num">増減</th><th class="num">ここまで</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.label)}</b><small>${esc(r.why)}</small></td><td class="num">${esc(r.diff)}</td><td class="num"><b>${esc(r.left)}</b></td></tr>`).join("")}</tbody></table>`;
  /* 表のある解説は「答え → 表 → くわしい説明」の順に出す */
  const expWithFlow = q => { const [head, ...rest] = String(q.explanation || "").split(/\n+/); return expHtml(head) + flowTable(q.flow) + expHtml(rest.join("\n")); };
  /* 計算の順番つきの解説。calc: { term, bars: [{ label, parts: [{ w, text, off }] }], steps: [[見出し, 式, 答え]] }。w は幅（%）、off は使えない分 */
  const calcFig = c => `<div class="calc">${c.term ? `<p class="calc-term"><b>${esc(c.term[0])}</b>${esc(c.term[1])}</p>` : ""}${(c.bars || []).map(b => `<div class="calc-bar"><span>${esc(b.label)}</span><div>${b.parts.map(p => `<i class="${p.off ? "off" : ""}" style="width:${Number(p.w)}%">${esc(p.text)}</i>`).join("")}</div></div>`).join("")}${c.steps ? `<ol>${c.steps.map(([h, f, a]) => `<li><span>${esc(h)}</span><span class="calc-f">${esc(f)} ＝ <b>${esc(a)}</b></span></li>`).join("")}</ol>` : ""}</div>`;
  const expWithCalc = q => { const [head, ...rest] = String(q.explanation || "").split(/\n+/); return expHtml(head) + calcFig(q.calc) + expHtml(rest.join("\n")); };
  /* 道（トラック）：経理＝C.chapters、飲食店の数字＝window.INSHOKU.chapters（track:"inshoku"）。財務は js/finance.js */
  const INS = window.INSHOKU || { chapters: [], fields: [] };
  /* 追加の道：{ track, name, intro, fields, chapters }。飲食店の数字・資金繰り・財務 */
  if (INS.chapters && INS.chapters.length && !INS.track) INS.track = "inshoku";
  const XT = [INS, window.SHIKIN, window.ZAIMU].filter(x => x && x.chapters && x.chapters.length);
  const ALLCH = C.chapters.concat(...XT.map(x => x.chapters));
  const trackOf = ch => ch.track || "keiri";
  const TRACK_NAME = { keiri: C.trackName || "記帳・決算の道" }; XT.forEach(x => TRACK_NAME[x.track] = x.name + "の道");
  const trackFields = t => t === "keiri" ? C.fields : ((XT.find(x => x.track === t) || {}).fields || []);
  const trackIntro = t => t === "keiri" ? (C.intro || "") : ((XT.find(x => x.track === t) || {}).intro || "");
  const diagOf = t => { const s = Store.load(); return t === "keiri" ? s.diag : (s.diagT || {})[t]; };
  const chaptersOf = t => ALLCH.filter(c => trackOf(c) === t);
  let homeTrack = "keiri";
  const fieldOf = id => C.fields.find(f => f.id === id) || XT.flatMap(x => x.fields || []).find(f => f.id === id);
  const chapterOfField = fid => ALLCH.find(c => c.field === fid);
  /* レベル（はじめて編・店長編・経営者編）。道に levels があり、章に level があるときだけ使う */
  const levelsOf = t => (t === "keiri" ? C.levels : (XT.find(x => x.track === t) || {}).levels) || [];
  const levelOfCh = ch => levelsOf(trackOf(ch)).find(l => l.id === ch.level) || null;
  /* 章末の理解度チェック：章に check {id, name, pass} があるとき。問題は stage = check.id、ref = 対象のステージ */
  const chapterOfCheck = id => ALLCH.find(c => c.check && c.check.id === id);
  /* 物語（キリモリ＝マル食堂）。道に story があるときだけ。人物の会話は吹き出し、who のない行は地の文 */
  const storyOf = t => (t === "keiri" ? C.story : (XT.find(x => x.track === t) || {}).story) || null;
  const castOf = (st, who) => (st && st.cast && st.cast[who]) || null;
  const anyStory = () => storyOf("keiri") || XT.map(x => x.story).find(Boolean) || null;
  function bubble(line, st, cls) {
    const c = line.who ? castOf(st, line.who) : null;
    if (!c) return `<div class="tk-narr ${cls || ""}">${esc(line.line)}</div>`;
    return `<div class="tk ${cls || ""}" data-who="${esc(line.who)}"><img class="tk-face" src="img/face-${esc(line.who)}.jpg" alt="" onerror="this.style.visibility='hidden'"><div class="tk-col"><div class="tk-name">${esc(c.short)}</div><div class="tk-body"><div class="tk-line">${esc(line.line)}</div></div></div></div>`; // 名前は吹き出しの外（LINE と同じ）
  }
  const talkHtml = (lines, st, cls) => `<div class="talk${cls ? " talk-" + cls : ""}">${(lines || []).map(l => bubble(l, st, cls)).join("")}</div>`; // talk-voice：答えたあとのひとこと（背景が顔まで包む）
  /* 物語の場面：メッセンジャーのように「…」（入力中）が動き、最初のせりふは約1秒、あとは1.5秒ごとに自動で出る。
   * 出るたびに、いちばん新しいせりふまで自動でスクロール。「つづき」で待たずに次へ。いつでも飛ばせる。動きを減らす設定では一度に全部出す */
  function playScene(o) {
    const st = o.story, lines = o.lines || []; if (!st || !lines.length) { if (o.done) o.done(); return; }
    const old = $("#scene-ov"); if (old) old.remove();
    const ov = el("div", "scene-ov"); ov.id = "scene-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", o.title || "物語");
    ov.innerHTML = `<div class="scene-box"><div class="scene-head"><div><div class="scene-part">${esc(o.part || st.company)}</div><div class="scene-title">${esc(o.title || "")}</div></div><button class="scene-skip" type="button">スキップ</button></div>${o.img ? pic(o.img, "scene-pic") : ""}<div class="scene-lines talk"></div><button class="btn block scene-next" type="button">つづき ▶</button></div>`;
    document.body.appendChild(ov);
    const box = $(".scene-lines", ov), nx = $(".scene-next", ov);
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let i = 0, timer = 0;
    const scroller = $(".scene-box", ov);
    const typing = el("div", "scene-typing"); typing.setAttribute("aria-hidden", "true"); typing.innerHTML = "<i></i><i></i><i></i>";
    const GAP = 1500; // せりふの間隔（ミリ秒）
    const toBottom = () => scroller.scrollTo({ top: scroller.scrollHeight, behavior: reduce ? "auto" : "smooth" });
    const close = byPop => { clearTimeout(timer); ov.remove(); document.removeEventListener("keydown", onKey); sceneClosed(byPop === true); if (o.done) o.done(byPop === true); };
    const later = ms => { timer = setTimeout(() => { if (ov.isConnected) step(); }, ms); };
    const step = () => {
      clearTimeout(timer);
      if (i >= lines.length) return close();
      while (i < lines.length && lines[i].img && !lines[i].line) { // 場面が変わる：絵を差しかえ、区切りを入れる
        const p0 = $(".scene-pic", ov), html = pic(lines[i].img, "scene-pic");
        if (p0) p0.outerHTML = html; else $(".scene-head", ov).insertAdjacentHTML("afterend", html);
        typing.insertAdjacentHTML("beforebegin", `<div class="scene-cut" aria-hidden="true">${pic(lines[i].img, "scene-cut-pic")}</div>`); i++;
      }
      if (i >= lines.length) return close();
      typing.insertAdjacentHTML("beforebegin", bubble(lines[i], st, reduce ? "" : "pop")); i++;
      if (i >= lines.length) typing.remove();
      nx.textContent = i >= lines.length ? (o.endLabel || "はじめる") : "つづき ▶";
      toBottom();
      if (i < lines.length && !reduce) later(GAP);
    };
    const onKey = e => { if (e.key === "Escape") close(); };
    nx.addEventListener("click", step); $(".scene-skip", ov).addEventListener("click", () => close()); document.addEventListener("keydown", onKey);
    sceneOpened(close);
    box.appendChild(typing);
    if (reduce) { while (i < lines.length) step(); } else later(1000); // 最初のせりふは約1秒で（始まったと分かるように）
    nx.focus();
  }
  /* 登場人物の紹介（マル食堂について知る）。初めてのときは、はじめにの物語のあとに出して「学びをはじめる」で閉じる。
   * 物語の場面と同じ枠（#scene-ov）を使うので、ブラウザの戻る・「閉じる」の扱いも同じ */
  function showCast(o) {
    o = o || {}; const st = o.story; if (!st) return;
    const old = $("#scene-ov"); if (old) old.remove();
    const ov = el("div", "scene-ov cast-ov"); ov.id = "scene-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "マル食堂について");
    const names = st.stores.names || [], rw = rewardsOf(Object.keys(TRACK_NAME).find(t => storyOf(t) === st) || homeTrack);
    const cards = Object.entries(st.cast).map(([id, c]) => `<li class="cast-card"><img class="cast-body" src="img/cast-${esc(id)}.jpg" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="cast-tx"><div class="cast-name"><img class="tk-face" src="img/face-${esc(id)}.jpg" alt=""><div><b>${esc(c.name)}</b><span>${esc(c.role)}</span></div></div>
      <p>${esc(c.note)}</p>${personBtn(rw, id)}<dl><div><dt>大切にしていること</dt><dd>${esc(c.motto || "")}</dd></div><div><dt>物語では</dt><dd>${esc(c.part || "")}</dd></div></dl></div></li>`).join("");
    ov.innerHTML = `<div class="scene-box"><div class="scene-head"><div><div class="scene-part">${esc(st.company)}</div><div class="scene-title">マル食堂について</div></div><button class="scene-skip" type="button">閉じる</button></div>
      <p class="cast-lead">${esc(st.tagline || "")}</p>
      <p class="cast-shops">お店：${names.slice(0, st.stores.start).map(esc).join("・")}の${st.stores.start}店舗。めざすは${st.stores.goal}店舗</p>
      ${o.first ? "" : '<button class="btn secondary block cast-story" type="button">はじめにの物語を読む</button>'}
      <h3 class="cast-h">登場人物（${Object.keys(st.cast).length}人）</h3><ul class="cast-list">${cards}</ul>
      <button class="btn block lg cast-go" type="button">${o.first ? "学びをはじめる" : "閉じる"}</button></div>`;
    document.body.appendChild(ov);
    const close = byPop => { ov.remove(); document.removeEventListener("keydown", onKey); sceneClosed(byPop === true); };
    const onKey = e => { if (e.key === "Escape") close(); };
    $(".scene-skip", ov).addEventListener("click", () => close()); $(".cast-go", ov).addEventListener("click", () => { close(); if (o.onGo) setTimeout(o.onGo, 350); });
    const sb = $(".cast-story", ov); if (sb) sb.addEventListener("click", () => { close(); setTimeout(() => playProlog(st, false), 350); });
    document.addEventListener("keydown", onKey);
    ov.querySelectorAll("[data-person]").forEach(b => b.addEventListener("click", () => { close(); setTimeout(() => playPerson(st, b.dataset.person), 350); }));
    sceneOpened(close);
    $(".cast-go", ov).focus({ preventScroll: true });
  }
  /* はじめにの物語。first のときは、閉じたら（戻るで閉じたとき以外）登場人物の紹介へ */
  function playProlog(st, first, onGo) {
    markSeen("prologue");
    playScene({ story: st, lines: st.prologue, title: "マル食堂へ、ようこそ", img: st.prologueImg || "cast-all", endLabel: first ? "つぎへ：登場人物" : "閉じる",
      done: byPop => { if (first && !byPop && !seen("cast")) { markSeen("cast"); setTimeout(() => { if (!$("#scene-ov")) showCast({ story: st, first: true, onGo }); }, 350); } } });
  }
  /* 人物の過去の物語（章を3つクリアするごとに1人分。条件は data の people） */
  function playPerson(st, who) { const p = (st.people || []).find(x => x.who === who), c = castOf(st, who); if (p && c) playScene({ story: st, lines: p.lines, part: c.name + "の物語", title: p.title, img: p.img, endLabel: "閉じる" }); }
  function personBtn(rw, who) {
    const p = rw.people.find(x => x.who === who); if (!p) return "";
    return p.got ? `<button class="btn secondary cast-past" data-person="${esc(who)}" type="button">過去の物語「${esc(p.title)}」を読む</button>` : `<div class="cast-lock">過去の物語：あと${p.left}章クリアで開きます</div>`;
  }
  const seenKey = id => "kirimori_seen_" + id;
  const seen = id => { try { return localStorage.getItem(seenKey(id)) === "1"; } catch (e) { return true; } };
  const markSeen = id => { try { localStorage.setItem(seenKey(id), "1"); } catch (e) { } };
  /* いまの店舗数：結末まで見た章の stores の最大 */
  function storesNow(t) {
    const st = storyOf(t); if (!st) return 0;
    return chaptersOf(t).filter(chapterDone).reduce((m, ch) => Math.max(m, ((st.chapters || {})[ch.id] || {}).stores || 0), st.stores.start);
  }
  function playEpilogue(st) { markSeen("epilogue"); playScene({ story: st, lines: st.epilogue, part: "エピローグ", title: "店の切り盛りを、あなたに", img: "epilogue", endLabel: "閉じる" }); }
  function storyCard(t) {
    const st = storyOf(t); if (!st) return "";
    const n = storesNow(t), names = st.stores.names || [];
    const allDone = !!(st.epilogue && chaptersOf(t).length && chaptersOf(t).every(chapterDone));
    const shops = names.map((nm, i) => `<li class="${i < n ? "open" : ""}"><span class="shop-ic" aria-hidden="true">${i < n ? "●" : "○"}</span><span>${esc(nm)}</span></li>`).join("");
    return `<div class="story-card"><div class="sc-top"><div><div class="sc-co">${esc(st.company)}</div><div class="sc-n">いま <b>${n}</b> 店舗<span class="muted">／めざすは ${st.stores.goal} 店舗</span></div></div>${allDone ? '<button class="d-btn" id="sc-epilogue" type="button">エピローグを見る</button>' : ""}</div>
      ${pic(st.stores.img || "h1", "sc-pic")}
      <ol class="shops">${shops}</ol>
      <button class="btn secondary block sc-about" id="sc-about" type="button"><span class="sc-faces" aria-hidden="true">${Object.keys(st.cast).map(id => `<img src="img/face-${esc(id)}.jpg" alt="">`).join("")}</span><span>マル食堂について知る<small>物語のはじまりと、登場人物${Object.keys(st.cast).length}人</small></span></button></div>`;
  }

  const stagesFlat = [];
  ALLCH.forEach(ch => ch.stages.forEach(st => stagesFlat.push({ ...st, chapter: ch })));
  const qByStage = {};
  Q.forEach(q => { (qByStage[q.stage] = qByStage[q.stage] || []).push(q); });
  Object.values(qByStage).forEach(l => l.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); // 出題は問題IDの順（毎回同じ）
  for (const ch of ALLCH) {
    const check=LP.check(ch);
    if(check) qByStage[check.id]=LP.checkQuestions(ch,qByStage);
  }
  const qById = {}; Q.forEach(q => qById[q.id] = q);
  /* 問題の分野は「その章の分野」で数える（2026-12-12）。問題ごとの field と章の field がずれていると、
   * 実力チェックと章の学習で点の入る分野が変わってしまうため。章の外の問題（実力診断の専用問題など）は問題の field */
  const chOfStage = {}; ALLCH.forEach(ch => { ch.stages.forEach(st => { chOfStage[st.id] = ch; }); if (ch.check) chOfStage[ch.check.id] = ch; });
  const qField = q => { const ch = q && chOfStage[q.stage]; return ch && ch.field ? ch.field : q.field; };

  /* ---------- 進捗の判定 ---------- */
  const isCleared = id => !!(Store.stage(id) && Store.stage(id).cleared);
  /* ステージの記録：何回やったか・最後にやった日・クリアした日（日本時間の月/日。2026-12-14） */
  const mdJ = iso => { const d = new Date(iso); if (!iso || isNaN(d)) return ""; const j = new Date(d.getTime() + 9 * 36e5); return (j.getUTCMonth() + 1) + "/" + j.getUTCDate(); };
  const stLog = rec => { if (!rec || !rec.attempts) return ""; const last = mdJ(rec.last), cl = rec.cleared ? mdJ(rec.clearedAt) : ""; return `<small class="st-log">挑戦${rec.attempts}回${last ? "・最後 " + last : ""}${cl ? "・クリア " + cl : ""}</small>`; };
  function stageUnlocked(st) {
    const i = st.chapter.stages.findIndex(s => s.id === st.id);
    return i === 0 || isCleared(st.chapter.stages[i - 1].id);
  }
  const DIAG = C.diagName || "実力診断"; // 販売版は「実力チェック」（記録用の名前・IDは変えない）
  const chapterInfo = ch => window.KDRules.chapterStatus(ch, id => Store.stage(id), id => (qByStage[id] || []).length); // 本人・管理者・販売元で同じ判定（js/rules.js）
  const chapterDone = ch => LP.units(ch).length ? LP.complete(ch) : window.KDRules.isFinished(chapterInfo(ch));
  /* ごほうび：判定は js/rules.js。学習日は、端末で数えた日と、記録に残る日（最後にやった日・クリアした日）を合わせる */
  function rewardsOf(t) {
    const s = Store.load(), chs = chaptersOf(t), lp = chs.some(c => LP.units(c).length), D = window.KDRules, st = storyOf(t);
    const days = new Set(s.days || []); Object.values(s.stages || {}).forEach(r => [r.last, r.clearedAt].forEach(x => { const d = D.dayOf(x); if (d) days.add(d); }));
    return D.rewards({ chapters: chs, levels: lp ? [] : levelsOf(t), people: (st && st.people) || [], get: id => Store.stage(id), days: [...days], solved: s.solved, combo: s.comboBest,
      status: ch => lp ? { state: chapterDone(ch) ? "done" : "open", stagesDone: 0, stagesAll: 0 } : chapterInfo(ch) });
  }
  const rwKey = (b, t) => b.kind === "chapter" ? b.id : b.kind === "level" ? t + ":" + b.id : b.kind + ":" + b.id; // 学習日とがんばりは、どの道でも同じ1つ
  const rewardIds = t => { const r = rewardsOf(t); return r.badges.filter(b => b.got).map(b => rwKey(b, t)).concat(r.people.filter(p => p.got).map(p => p.id)); };
  const scoredStages = stagesFlat.concat(Object.values(LP.stages));
  const findStage = id => LP.find(id) || stagesFlat.find(st => st.id === id);
  const trackStages = t => stagesFlat.filter(s => trackOf(s.chapter) === t);
  const overallRate = t => { const l = trackStages(t); return l.length ? l.filter(s => isCleared(s.id)).length / l.length : 0; };

  /* 印は「むずかしかった」1つ。たまたま当たった問題もここに入れる（知識は、運で当たった分を実力に数えない） */
  const MARK = { hard: { label: "むずかしかった", list: "苦手克服" } };
  const markKind = "hard";

  /* ---------- 共通UI ---------- */
  function show(id) { const ov = document.getElementById("scene-ov"); if (ov) ov.remove(); document.querySelectorAll(".view").forEach(v => v.classList.remove("active")); $("#" + id).classList.add("active"); window.scrollTo({ top: 0 }); setCrumb(id); }
  /* ---------- 現在地（パンくず） ---------- */
  function setCrumb(view) {
    const parts = [];
    const top = { label: "マイページ", go: () => window.Finance && window.Finance.renderTrack() };
    const chTrack = (current && current.chapterView && (view === "chapter")) ? trackOf(current.chapterView) : (current && current.chapter ? trackOf(current.chapter) : homeTrack);
    const keiri = { label: TRACK_NAME[chTrack] || "記帳・決算の道", go: () => renderHome(chTrack) };
    if (view === "name") parts.push({ label: "はじめに" });
    else if (view === "track") parts.push({ label: "マイページ", here: true });
    else if (view === "home") parts.push(top, { label: TRACK_NAME[homeTrack] + " ワールドマップ", here: true });
    else if (view === "hard") parts.push(top, { label: MARK[markKind].list, here: true });
    else if (view === "finance") parts.push(top, { label: "財務の部屋", here: true });
    else if (view === "chapter" && current && current.chapterView) parts.push(top, keiri, { label: `第${current.chapterView.no}章 ${LP.info(current.chapterView).name}`, here: true });
    else if ((view === "stage" || view === "result") && current) {
      parts.push(top, keiri);
      if (current.kind === "review") parts.push({ label: "苦手克服", go: () => showMarkList() }, { label: "解き直し", here: view === "stage" });
      else if (current.kind === "diag") parts.push({ label: DIAG, here: view === "stage" });
      else if (current.kind === "exam") parts.push({ label: "卒業試験", here: view === "stage" });
      else if (current.kind === "check") { const ch = current.chapter; parts.push({ label: `第${ch.no}章 ${ch.name}`, go: () => openChapter(ch.id) }); parts.push({ label: ch.check.name, here: view === "stage" }); }
      else { const ch = isPath(current.stage) ? {...current.chapter,...LP.info(current.chapter)} : current.chapter; parts.push({ label: `第${ch.no}章 ${ch.name}`, go: () => openChapter(ch.id) }); parts.push({ label: isPath(current.stage) ? current.stage.name : `${ch.no}-${ch.stages.findIndex(x => x.id === current.stage.id) + 1} ${current.stage.name}`, here: view === "stage" }); }
      if (view === "result") parts.push({ label: "結果", here: true });
    }
    remember(view);
    const host = $("#crumb"); if (!host) return;
    host.innerHTML = "";
    if (!parts.length) { host.style.display = "none"; return; }
    host.style.display = "";
    parts.forEach((p, i) => {
      if (i) host.appendChild(el("span", "sep", "›"));
      if (p.go && !p.here) { const b = el("button", "crumb-link", esc(p.label)); b.type = "button"; b.addEventListener("click", p.go); host.appendChild(b); }
      else host.appendChild(el("span", p.here ? "here" : "", esc(p.label)));
    });
  }
  /* ---------- 画面の履歴（ブラウザ・スマホの「戻る」で、1つ前に見ていた画面へ） ----------
   * 画面が変わるたび（show → setCrumb）に {kd:1, v:画面, 再表示に要るもの（道・章・ステージ…）, n:何番目} を pushState で積む。
   * popstate では、その画面の render 関数を呼んで作り直す。URL は変えない（?s= はそのまま。#admin は js/admin.js に任せる）。
   *  - ログイン・名前の画面と、最初のマイページは積まない（置きかえる）。マイページで戻ればページの外へ出る
   *  - 解答中に戻る → 1つ前（章など）へ。解きかけは消さないので、進むで続きから。結果はステージの場所に置きかえる（戻ると章へ）
   *  - 物語の場面は1つ積む。場面が出ているときの戻るは、場面を閉じるだけ
   *  - 画面の「← 戻る」やパンくずで、1つ前と同じ画面へ行くときは history.back() にして、同じ画面を2重に積まない */
  const NAV_VIEWS = ["name", "track", "finance", "home", "hard", "chapter", "stage", "result"];
  const navStack = []; // n 番目に積んだ画面（この読み込みの間だけ）
  let navRestoring = false, navSkip = 0, navGuardUntil = 0, sceneClose = null, quizSeq = 0, liveQuiz = null, lastResult = null;
  const navUrl = () => location.pathname + location.search;
  const navKey = st => JSON.stringify([st.v, st.t, st.k, st.ch, st.kind, st.id, st.rk]);
  const loggedIn = () => { const s = Store.load(); return !!(s.name && s.pin); };
  function navSnap(view) {
    const st = { kd: 1, v: view };
    if (view === "home") st.t = homeTrack;
    else if (view === "chapter") { if (!current || !current.chapterView) return null; st.ch = current.chapterView.id; }
    else if (view === "stage" || view === "result") {
      if (!current || !current.qs) return null;
      st.kind = current.kind; st.id = current.kind === "stage" ? current.stage.id : current.kind === "check" ? current.chapter.id : current.kind === "diag" ? current.track : current.kind === "review" ? "review" : "exam";
      st.ch = current.chapter ? current.chapter.id : undefined; st.t = current.track || (current.chapter ? trackOf(current.chapter) : homeTrack);
      if (view === "stage") { if (!current.qk) { current.qk = ++quizSeq; liveQuiz = current; } st.qk = current.qk; }
      else st.rk = current.rk;
    }
    return st;
  }
  function navWrite(st, push) {
    const h = history.state && history.state.kd ? history.state : null;
    st.n = push ? (h ? h.n + 1 : 0) : (h ? h.n : 0);
    navStack[st.n] = st; if (push) navStack.length = st.n + 1;
    try { push ? history.pushState(st, "", navUrl()) : history.replaceState(st, "", navUrl()); } catch (e) { }
  }
  function remember(view) {
    if (/^#(admin|owner)$/.test(location.hash) || NAV_VIEWS.indexOf(view) < 0) return;
    if (window.KD_STAY_ON_TRACK && view === "track" && loggedIn() && !navRestoring) { // 一番下に「床」を置き、その上にマイページを積む
      const h0 = history.state; // 一番下（ログイン直後）のときだけ。管理画面など、ほかの画面の履歴の上では置かない
      if ((!h0 && !navStack.length) || (h0 && h0.kd && h0.n === 0 && (h0.v === "name" || navStack.length <= 1))) { navWrite(Object.assign(navSnap("track"), { floor: 1 }), false); navWrite(navSnap("track"), true); return; }
    }
    const st = navSnap(view); if (!st) return;
    const h = history.state && history.state.kd ? history.state : null;
    if (navRestoring || !h || view === "name" || h.v === "name" || (view === "result" && h.v === "stage") || (navKey(h) === navKey(st) && !h.scene)) return navWrite(st, false);
    const prev = navStack[h.n - 1];
    if (prev && !h.scene && view !== "stage" && view !== "result" && navKey(prev) === navKey(st)) { navSkip++; history.back(); return; } // 1つ前と同じ画面：戻るで行く
    navGuardUntil = 0; // 自分で次の画面へ進んだ：戻った直後でも、物語の場面を履歴に積む
    navWrite(st, true);
  }
  /* 物語の場面を開いたとき：1つ積む（戻るで閉じるため）。閉じたら積んだ分を戻す */
  function sceneOpened(close) {
    sceneClose = close;
    const h = history.state;
    if (!h || !h.kd || h.scene || /^#(admin|owner)$/.test(location.hash) || Date.now() < navGuardUntil) return;
    navWrite(Object.assign({}, h, { scene: 1 }), true);
  }
  function sceneClosed(byPop) {
    sceneClose = null;
    if (!byPop && history.state && history.state.kd && history.state.scene) { navSkip++; history.back(); }
  }
  function renderState(st) {
    if (!st || !st.kd) return loggedIn() ? window.Finance.renderTrack() : show("name");
    if (!loggedIn() || st.v === "name") return loggedIn() ? window.Finance.renderTrack() : show("name");
    const toChapterOrHome = () => st.ch && ALLCH.some(c => c.id === st.ch) ? openChapter(st.ch) : renderHome(st.t || "keiri");
    switch (st.v) {
      case "home": return renderHome(st.t || "keiri");
      case "hard": return showMarkList();
      case "finance": return window.Finance.renderFinance();
      case "chapter": return ALLCH.some(c => c.id === st.ch) ? openChapter(st.ch) : renderHome(st.t || "keiri");
      case "stage": {
        if (liveQuiz && liveQuiz.qk === st.qk && !liveQuiz.done) { current = liveQuiz; return show("stage"); } // 解きかけの続き
        const before = current;
        if (st.kind === "stage" && findStage(st.id)) startStage(st.id);
        else if (st.kind === "check" && ALLCH.some(c => c.id === st.id)) startCheck(st.id);
        else if (st.kind === "diag") startDiag(st.id);
        else if (st.kind === "exam" && C.exam) startExam();
        else if (st.kind === "review") startReview();
        if (current === before) toChapterOrHome();
        return;
      }
      case "result":
        if (lastResult && lastResult.rk === st.rk) { current = lastResult; return show("result"); }
        return toChapterOrHome();
      default: return window.Finance.renderTrack();
    }
  }
  window.addEventListener("popstate", e => {
    const st = e.state;
    if (/^#(admin|owner)$/.test(location.hash) || (st && st.adm)) return; // 管理画面は js/admin.js
    if (navSkip) { navSkip--; const v = document.querySelector(".view.active"); if (v) { navRestoring = true; try { remember(v.id); } finally { navRestoring = false; } } return; }
    if (sceneClose && $("#scene-ov")) { // 場面が出ている：場面を閉じるだけ
      const c = sceneClose; c(true);
      const v = document.querySelector(".view.active");
      if (st && st.kd && v && st.v === v.id) return;
    }
    navRestoring = true; navGuardUntil = Date.now() + 800;
    try { renderState(st); } finally { navRestoring = false; }
    if (window.KD_STAY_ON_TRACK && st && st.kd && st.floor && loggedIn()) navWrite(navSnap("track"), true); // 床まで戻った：マイページを積み直す（外へ出ない）
  });
  window.addEventListener("kd:save-failed", () => toast("この端末に記録を保存できませんでした。空き容量やプライベートモードをご確認ください（記録はサーバーにも送っています）"));
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2400); }
  function confetti() {
    const box = el("div", "confetti"); document.body.appendChild(box);
    const colors = ["#1f5fbf", "#1f8a4c", "#d9a516", "#c8372d", "#6ea3f0"];
    for (let i = 0; i < 60; i++) { const p = el("i"); p.style.left = Math.random() * 100 + "vw"; p.style.background = colors[i % 5]; p.style.animationDelay = Math.random() * .6 + "s"; box.appendChild(p); }
    setTimeout(() => box.remove(), 2600);
  }
  const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[b[i], b[j]] = [b[j], b[i]]; } return b; };
  const pct = (c, t) => t ? Math.round(c / t * 100) : 0;
  const tone = p => p >= 80 ? "ok" : p >= 50 ? "warn" : "ng";
  function fieldBars(fields, opts) {
    opts = opts || {};
    return '<div class="fieldbars">' + (opts.fields || C.fields).map(f => {
      const v = fields && fields[f.id]; const has = v && v.t;
      const p = has ? pct(v.c, v.t) : 0;
      const ch = chapterOfField(f.id);
      return `<div class="fb-row${has ? "" : " none"}" ${opts.link && ch ? `data-ch="${ch.id}" role="button" tabindex="0"` : ""}>
        <div class="fb-name" title="${esc(f.name)}">${esc(f.short)}</div>
        <div class="fb-bar"><i class="${tone(p)}" style="width:${has ? p : 0}%"></i></div>
        <div class="fb-val">${has ? p + "%" : "—"}<small>${has ? ` ${v.c}/${v.t}` : ""}</small></div></div>`;
    }).join("") + "</div>";
  }

  /* ---------- 図解 ---------- */
  function renderDiagram(key, host) {
    host.innerHTML = "";
    const d = D[key];
    if (!d) return false;
    const wrap = el("div", "diagram");
    wrap.appendChild(el("div", "d-title", esc(d.title)));
    if (d.caption) wrap.appendChild(el("div", "d-caption", esc(d.caption)));
    if (d.hint) wrap.appendChild(el("div", "d-hint", "▶ " + esc(d.hint)));
    wrap.insertAdjacentHTML("beforeend", `<img class="d-pic" src="img/d-${esc(key)}.jpg" alt="" loading="lazy" onerror="this.remove()">`);
    if (d.controls) wrap.insertAdjacentHTML("beforeend", d.controls);
    wrap.insertAdjacentHTML("beforeend", '<div class="d-scroll">' + d.svg + '</div>');
    host.appendChild(wrap);
    wrap.querySelectorAll("[data-link]").forEach(n => {
      const key = n.getAttribute("data-link");
      const on = () => wrap.querySelectorAll('[data-link="' + CSS.escape(key) + '"]').forEach(m => m.classList.add("lit"));
      const off = () => wrap.querySelectorAll("[data-link].lit").forEach(m => m.classList.remove("lit"));
      n.addEventListener("mouseenter", () => { off(); on(); });
      n.addEventListener("mouseleave", off);
      n.addEventListener("click", e => { e.stopPropagation(); const lit = n.classList.contains("lit"); off(); if (!lit) on(); });
    });
    try { if (typeof d.init === "function") d.init(wrap); } catch (e) { console.error("diagram init", key, e); }
    return true;
  }

  /* ---------- ホーム ---------- */
  function renderHome(t) {
    LP.migrate();
    if (typeof t === "string") homeTrack = t;
    const isK = homeTrack === "keiri";
    const CH = chaptersOf(homeTrack);
    const s = Store.load();
    $("#who-name").textContent = s.display || s.name;
    $("#home-title").textContent = TRACK_NAME[homeTrack];
    $("#home-intro").textContent = LP.units(CH[0]).length ? "基本・練習・確認・復習の順に、各5問中4問以上正解で次へ。章末の理解度チェックは10問中8問以上でバッジ獲得です。" : trackIntro(homeTrack);
    if (homeTrack === "zaimu" && window.Finance) { $("#home-intro").insertAdjacentHTML("beforeend", ' <button class="d-btn" id="fin-room" type="button">読み物（視点・思考回路・知識カード）を開く</button>'); $("#fin-room").addEventListener("click", () => window.Finance.renderFinance()); }
    $("#diag-card").style.display = "";
    $("#exam-card").style.display = isK && C.exam ? "" : "none";
    let sc = $("#story-card-host"); if (!sc) { sc = el("div", "card"); sc.id = "story-card-host"; $("#diag-card").before(sc); }
    const hs = storyOf(homeTrack); sc.style.display = hs ? "" : "none"; sc.innerHTML = storyCard(homeTrack);
    if (hs) {
      $("#sc-about").addEventListener("click", () => showCast({ story: hs }));
      const pro = () => playProlog(hs, true);
      const epi = $("#sc-epilogue"); if (epi) epi.addEventListener("click", () => playEpilogue(hs));
      if (!seen("prologue")) setTimeout(() => { if ($("#home").classList.contains("active")) pro(); }, 150);
    }
    // 財務の道の入口：なぜ学ぶのか。はじめは開いておき、学習が進んだら畳んでおく
    let wy = $("#why-host"); if (!wy) { wy = el("div"); wy.id = "why-host"; $("#lp-home").before(wy); }
    wy.innerHTML = homeTrack === "zaimu" && window.Finance && window.Finance.whyHtml ? window.Finance.whyHtml(!CH.some(ch => LP.count(ch) > 0)) : "";
    LP.home($("#lp-home"),CH,startStage);
    const pathUnits=CH.flatMap(LP.list);
    const pathDone=CH.reduce((n,ch)=>n+LP.count(ch),0);
    const rate = pathUnits.length ? (pathDone+CH.filter(chapterDone).length)/(pathUnits.length+CH.length) : overallRate(homeTrack);
    const bar = $("#ring-bar"); const len = 2 * Math.PI * 42;
    bar.style.strokeDasharray = len; bar.style.strokeDashoffset = len * (1 - rate);
    $("#ring-text").textContent = (pathUnits.length && rate<1 ? Math.min(99,Math.round(rate*100)) : Math.round(rate*100)) + "%";
    const TS = trackStages(homeTrack);
    const clearedN = TS.filter(st => isCleared(st.id)).length;
    $("#home-sub").textContent = pathUnits.length ? `クリア ${pathDone} / ${pathUnits.length} ステージ・${CH.filter(chapterDone).length} / ${CH.length} 章` : `クリア ${clearedN} / ${TS.length} ステージ・バッジ ${CH.filter(chapterDone).length} / ${CH.length}`;
    $("#map-note").textContent=pathUnits.length?"丸1つが5問のステージです。緑はクリア、青は次に挑戦、灰色は未開放です。":"● クリア済み　◎ 挑戦できる　○ まだ開いていない。章はどこからでも入れます";
    if(pathUnits.length && CH.every(chapterDone)) $("#home-intro").firstChild.textContent="すべてのステージをクリアしました。各章から解き直せます。";
    // 実力診断
    const dg = $("#diag-card"); const diagQs = diagQuestions(homeTrack); const dS = diagOf(homeTrack); const TF = trackFields(homeTrack);
    const dAim = levelsOf(homeTrack).length ? `${diagQs.length}問で、${levelsOf(homeTrack).map(l => l.name).join("・")}のどこまで分かっているかと、${TF.length}つの分野の得意・苦手を見ます。何度でも受けられます` : isK && C.diagnostic.aim ? C.diagnostic.aim : `${diagQs.length}問で、${TF.length}つの分野のどこが得意でどこが苦手かを見える化します。クリア条件はありません`;
    if (!dS) {
      dg.innerHTML = `<div class="diag-hero">${pic(isK ? (window.LearningPath ? "path-keiri" : C.diagnostic.img) : "", "cover")}<div><h2>${levelsOf(homeTrack).length ? "実力チェックで、いまのレベルを知る" : DIAG + "で得意・苦手を知る"}</h2><p class="muted">${esc(dAim)}（約${Math.max(5, Math.round(diagQs.length / 2))}分）。受けなくても学習を始められます</p><button class="btn" id="diag-start" type="button">${LVN(homeTrack)}をはじめる</button></div></div>`;
    } else {
      const worst = TF.map(f => ({ f, v: dS.fields[f.id] })).filter(x => x.v && x.v.t).sort((a, b) => pct(a.v.c, a.v.t) - pct(b.v.c, b.v.t))[0];
      const rec = worst ? chapterOfField(worst.f.id) : null;
      const lvRes = levelResult(homeTrack, dS);
      dg.innerHTML = `${lvRes ? lvRes.html : ""}<div class="row" style="align-items:baseline"><h2 style="margin:0">${LVN(homeTrack)}の結果</h2><span class="muted">${esc(dS.correct)} / ${esc(dS.total)} 問正解・${esc((dS.at || "").slice(0, 10))}</span><span class="sp"></span><button class="d-btn" id="diag-start" type="button">もう一度${C.diagName ? "受ける" : "診断"}</button></div>
        ${fieldBars(dS.fields, { link: true, fields: TF })}
        ${lvRes ? "" : rec ? `<p class="muted">いちばん伸びしろがあるのは「${esc(worst.f.name)}」。<b>第${rec.no}章 ${esc(LP.info(rec).name)}</b> で例題を見られます（分野名をタップで章へ）</p>` : ""}`;
    }
    dg.querySelectorAll("[data-lvgo]").forEach(b => b.addEventListener("click", () => openChapter(b.dataset.lvgo)));
    $("#diag-start").addEventListener("click", () => startDiag(homeTrack));
    dg.querySelectorAll("[data-ch]").forEach(n => { n.addEventListener("click", () => openChapter(n.dataset.ch)); n.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") openChapter(n.dataset.ch); }); });
    // 章の地図
    const map = $("#map"); map.innerHTML = "";
    const LV = levelsOf(homeTrack); let lastLv = null;
    const next=pathUnits.length && LP.nextStage(CH[0]);
    CH.forEach(ch => {
      if(LP.units(ch).length) {
        const meta=LP.info(ch), done=chapterDone(ch);
        if(lastLv!==meta.group){
          lastLv=meta.group;
          const group=CH.filter(c=>LP.info(c).group===meta.group);
          map.appendChild(el("div","lv-head",`<span class="lv-name">${esc(meta.group)}</span><span class="lv-prog">章クリア ${group.filter(chapterDone).length} / ${group.length}</span>`));
        }
        const w=el("button","world lp-world"+(done?" done":""),LP.mapCard(ch,next));
        w.type="button";
        w.addEventListener("click",()=>openChapter(ch.id));
        map.appendChild(w);
        return;
      }
      const lv = LV.length ? levelOfCh(ch) : null;
      if (lv && lv !== lastLv) {
        lastLv = lv; const lch = CH.filter(c => c.level === lv.id), ld = lch.filter(chapterDone).length;
        map.appendChild(el("div", "lv-head", `<span class="lv-name">${esc(lv.name)}</span><span class="lv-sub">${esc(lv.sub)}</span><span class="lv-prog">章クリア ${ld} / ${lch.length}</span><p class="lv-goal">${esc(lv.goal || "")}</p>`));
      }
      const done = chapterDone(ch);
      const w = el("div", "world" + (done ? " done" : ""));
      w.innerHTML = `${pic(ch.img, "thumb")}<div class="no">${done ? "✓" : ch.no}</div>
        <div><div class="ttl">${esc(ch.name)} <span class="muted" style="font-weight:400;font-size:13px">${esc(ch.sub)}</span>${done ? (chapterInfo(ch).state === "legacy" ? ' <span class="badge" title="旧版のステージを全部クリア済み。章末チェックに合格すると現行版の修了になります">旧版修了</span>' : ' <span class="badge gold">バッジ</span>') : chapterInfo(ch).stagesDone === ch.stages.length ? ' <span class="badge">章末チェック待ち</span>' : ""}</div>
        <div class="sub">${esc(ch.goal)}</div><div class="dots">${ch.stages.map(st => {
          const cls = isCleared(st.id) ? "done" : (stageUnlocked({ ...st, chapter: ch }) ? "now" : "");
          return `<span class="dot ${cls}" title="${esc(st.name)}"></span>`; }).join("")}</div></div>`;
      w.addEventListener("click", () => openChapter(ch.id));
      map.appendChild(w);
    });
    // 卒業試験
    const ex = $("#exam-card");
    if (ex && C.exam) {
      const allDone = C.chapters.every(chapterDone) || !!Store.stage(C.exam.id);
      const rec = Store.stage(C.exam.id);
      const passed = !!(rec && rec.cleared);
      const nQ = (qByStage[C.exam.id] || []).length;
      ex.innerHTML = `<div class="diag-hero">${pic(C.exam.img, "cover")}<div><h2>${esc(C.exam.name)}${passed ? "　合格" : ""}</h2><p class="muted">${esc(C.exam.aim)}（${nQ}問）</p>
        ${passed ? `<p><span class="badge gold">${esc(C.exam.badge)}</span> <span class="muted">最高 ${Math.round(rec.best * 100)}%・${rec.attempts}回</span></p>` : ""}
        ${allDone ? `<button class="btn ${passed ? "secondary" : ""}" id="exam-start" type="button">${passed ? "もう一度受ける" : rec ? `再挑戦（前回 ${Math.round(rec.best * 100)}%）` : "卒業試験を受ける"}</button>` : `<p class="muted">🔒 全${C.chapters.length}章をクリアすると受けられます（残り ${C.chapters.filter(c => !chapterDone(c)).length}章）</p>`}
      </div></div>`;
      const eb = $("#exam-start"); if (eb) eb.addEventListener("click", startExam);
    }
    const wn = weakItems().length;
    $("#hard-note").innerHTML = wn ? `苦手克服：${wn}問 <button class="d-btn" data-marks="hard" type="button">解き直す</button>` : "";
    $("#hard-note").querySelectorAll("[data-marks]").forEach(b => b.addEventListener("click", () => showMarkList()));
    $("#queue-note").textContent = !Sheet.enabled ? "この端末にのみ保存" : s.queue.length ? `未送信の記録 ${s.queue.length} 件（次に送信します）` : "";
    show("home");
  }
  /* ---------- 苦手克服：間違えた問題と、むずかしかった（たまたま当たった）問題を集めて解き直す ----------
   * 2回続けて自信を持って正解すると、一覧から外れる（Store.answered） */
  const WHY = { miss: "間違えた", hard: "むずかしかった" };
  const weakItems = () => Store.weakList().filter(x => qById[x.id]);
  function showMarkList() {
    const items = weakItems(), nMiss = items.filter(x => x.why.includes("miss")).length, nHard = items.filter(x => x.why.includes("hard")).length;
    const box = $("#hard-box");
    box.innerHTML = `<div class="row"><h2 style="margin:0">苦手克服</h2><span class="sp"></span><button class="btn secondary" data-go="top" type="button">← マイページ</button></div>
      <p class="muted">間違えた問題と「むずかしかった」の印を付けた問題（たまたま当たった問題も）が集まります。<b>2回続けて自信を持って正解すると、一覧から外れます。</b></p>
      <div class="weak-sum"><div><b>${items.length}</b><span>問</span></div><div><b>${nMiss}</b><span>間違えた</span></div><div><b>${nHard}</b><span>むずかしかった</span></div></div>
      ${items.length ? `<button class="btn block" id="weak-start" type="button">まとめて解き直す（${Math.min(5, items.length)}問）</button>` : '<p class="fb good" style="padding:12px">苦手はありません。この調子です。</p>'}` +
      items.map(x => { const q = qById[x.id], st = findStage(q.stage); return `<div class="card hard-item"><div class="muted">${x.why.map(w => `<span class="weak-tag ${w}">${WHY[w]}</span>`).join("")}${st ? `第${st.chapter.no}章 ${esc(st.name)}` : (q.stage === "exam" ? "卒業試験" : DIAG)}・${esc(fieldOf(qField(q)) ? fieldOf(qField(q)).name : "")}${x.streak ? `・<b>あと${2 - x.streak}回</b>正解で卒業` : ""}</div><div class="stem" style="font-size:16px">${q.phase?LP.recap(q):esc(q.stem)}</div><details class="muted exp"><summary>解説を見る</summary>${expHtml(q.explanation)}</details><div class="row"><button class="btn" data-solve="${esc(q.id)}" type="button">この問題を解く</button><button class="d-btn" data-unmark="${esc(q.id)}" type="button">一覧から外す</button></div></div>`; }).join("");
    box.querySelectorAll("[data-go=top]").forEach(b => b.addEventListener("click", () => window.Finance.renderTrack()));
    box.querySelectorAll("[data-unmark]").forEach(b => b.addEventListener("click", () => { Store.dropWeak(b.dataset.unmark); showMarkList(); }));
    box.querySelectorAll("[data-solve]").forEach(b => b.addEventListener("click", () => startReview([b.dataset.solve])));
    const ws = $("#weak-start"); if (ws) ws.addEventListener("click", () => startReview());
    show("hard");
  }
  /* 苦手の解き直し（ステージの記録にはしない。記録は「苦手克服」として送り、間違い・印を管理者に届ける） */
  function startReview(ids) {
    const list = (ids || weakItems().map(x => x.id)).map(id => qById[id]).filter(Boolean).slice(0, 5);
    if (!list.length) return showMarkList();
    current = { kind: "review", chapter: null, stage: { id: "review", name: "苦手克服", pass: 0 }, qs: list, i: 0, correct: 0, wrong: [], hard: [], fields: {}, started: Date.now(), answered: false };
    $("#st-title").textContent = "苦手克服";
    $("#st-aim").textContent = "2回続けて自信を持って正解すると、苦手の一覧から外れます";
    $("#st-pic").innerHTML = ""; $("#st-lesson").innerHTML = "";
    setupStageDiagram(null);
    renderQuestion(); show("stage");
  }

  /* ---------- 章 ---------- */
  let current = null;
  function openChapter(chId) {
    LP.migrate();
    const ch = ALLCH.find(c => c.id === chId);
    homeTrack = trackOf(ch);
    current = Object.assign(current || {}, { chapterView: ch });
    const meta=LP.info(ch);
    $("#ch-title").textContent = `第${ch.no}章　${meta.name}`;
    $("#ch-sub").textContent = meta.group || ch.sub;
    $("#ch-goal").textContent = meta.goal;
    $("#ch-pic").innerHTML = pic(LP.units(ch)[0]?.art.image || ch.img, "cover");
    LP.chapter($("#lp-units"),ch,startStage,stLog);
    const classic=$("#classic");
    classic.open=!LP.units(ch).length;
    $("#classic-label").hidden=classic.open;
    $("#classic-label").textContent="旧教材「"+ch.name+"」の発展問題（進捗の対象外）";
    const cst = storyOf(trackOf(ch)), cs = cst && (cst.chapters || {})[ch.id];
    let chs = $("#ch-story"); if (!chs) { chs = el("div", "card ch-story"); chs.id = "ch-story"; $(".ch-head").after(chs); }
    chs.style.display = cs ? "" : "none";
    if (cs) {
      const hero = castOf(cst, cs.hero);
      chs.innerHTML = `<div class="cs-head"><span class="cs-part">${esc(cs.part)}</span><b>${esc(cs.title)}</b>${hero ? `<span class="muted">主人公：${esc(hero.short)}</span>` : ""}</div>${talkHtml(cs.intro, cst)}${chapterDone(ch) && cs.outro ? `<details class="cs-out"><summary>この章の結末を読む</summary>${talkHtml(cs.outro, cst)}</details>` : ""}`;
      if (!seen("ch-" + ch.id)) { markSeen("ch-" + ch.id); setTimeout(() => { if ($("#chapter").classList.contains("active")) playScene({ story: cst, lines: cs.intro, part: cs.part, title: cs.title, img: ch.img, endLabel: "この章をはじめる" }); }, 120); }
    }
    const s = Store.load();
    const dT = diagOf(trackOf(ch)); const dv = dT && dT.fields && dT.fields[ch.field];
    $("#ch-diag").innerHTML = dv && dv.t ? `<span class="badge ${tone(pct(dv.c, dv.t))}">${C.diagName ? "チェック" : "診断"}：${pct(dv.c, dv.t)}%（${dv.c}/${dv.t}）</span>` : "";
    const list = $("#stages"); list.innerHTML = "";
    ch.stages.forEach((st, i) => {
      const rec = Store.stage(st.id), open = stageUnlocked({ ...st, chapter: ch }), done = isCleared(st.id);
      const b = el("button", "stage" + (done ? " done" : "") + (open ? "" : " locked")); b.type = "button";
      b.innerHTML = `${pic(st.img, "thumb")}<div class="st">${done ? "✓" : (ch.no + "-" + (i + 1))}</div><div><div class="nm">${esc(st.name)}</div><div class="aim">${esc(st.aim)}</div></div>
        <div class="score">${rec ? Math.round(rec.best * 100) + "%" + stLog(rec) : (open ? "未挑戦" : "まだ")}</div>`;
      if (open) b.addEventListener("click", () => startStage(st.id));
      list.appendChild(b);
    });
    const ck = ch.check, ckN = ck ? (qByStage[ck.id] || []).length : 0;
    if (ckN) {
      const rec = Store.stage(ck.id), passed = isCleared(ck.id), allSt = ch.stages.every(st => isCleared(st.id));
      const b = el("button", "stage check" + (passed ? " done" : "")); b.type = "button";
      b.innerHTML = `<div class="st">${passed ? "✓" : "章末"}</div><div><div class="nm">${esc(ck.name)}（${ckN}問）</div><div class="aim">この章をどこまで分かったかを確かめます。${Math.round(ck.pass * 100)}%以上で章クリア・バッジ。${allSt || passed ? "" : "ステージを飛ばして、いつでも受けられます"}</div></div>
        <div class="score">${rec ? Math.round(rec.best * 100) + "%" + stLog(rec) : "未挑戦"}</div>`;
      b.addEventListener("click", () => startCheck(ch.id));
      list.appendChild(b);
    }
    show("chapter");
  }

  /* ---------- ステージ・診断 ---------- */
  function startStage(stId) {
    LP.migrate();
    const requested=findStage(stId);
    const st=isPath(requested) ? LP.resolve(requested) : requested;
    const qs=qByStage[st?.id] || [];
    if (!qs.length) { toast("このステージの問題は準備中です"); return; }
    current = { kind: "stage", chapter: st.chapter, stage: st, qs: qs.slice(), // 出題の順番は毎回同じ（誰がどこで間違えたかを比べられるように）
      i: 0, correct: 0, wrong: [], hard: [], fields: {}, started: Date.now(), answered: false };
    if (isPath(st)) {
      homeTrack=trackOf(st.chapter);
      LP.resume(current);
      if(current.i===current.qs.length) return finish();
      $("#st-title").textContent = LP.code(st)+"　"+st.name;
      $("#st-pic").innerHTML = "";
      setupStageDiagram(null);
      renderQuestion(); show("stage"); return;
    }
    const idx = st.chapter.stages.findIndex(x => x.id === st.id) + 1;
    $("#st-title").textContent = `${st.chapter.no}-${idx}　${st.name}`;
    $("#st-aim").textContent = st.aim;
    const ls = (window.LESSONS || {})[st.id];
    $("#st-lesson").innerHTML = ls ? `<details class="card lesson" open><summary>${esc(ls.title)}</summary><div class="ls-body">${ls.html}</div></details>` : "";
    $("#st-pic").innerHTML = pic(st.img, "cover");
    setupStageDiagram(st.diagram);
    renderQuestion(); show("stage");
  }
  function startCheck(chId, skipStory) {
    const ch = ALLCH.find(c => c.id === chId), ck = ch && ch.check, qs = ck ? qByStage[ck.id] || [] : [];
    if (!qs.length) { toast("理解度チェックは準備中です"); return; }
    /* 初めてチェックを開いたとき：その前のスタッフのやり取り（2026-12-14）。「チェックを始める」で問題へ */
    const kst = storyOf(trackOf(ch)), kcs = kst && (kst.chapters || {})[ch.id];
    if (!skipStory && kcs && kcs.check && kcs.check.before && !seen("ckb-" + ch.id)) {
      markSeen("ckb-" + ch.id);
      return playScene({ story: kst, lines: kcs.check.before, part: kcs.part, title: `第${ch.no}章　理解度チェック`, endLabel: "チェックを始める", done: byPop => { if (!byPop) startCheck(chId, true); } });
    }
    current = { kind: "check", chapter: ch, stage: { id: ck.id, name: ck.name, pass: ck.pass }, qs: qs.slice(), i: 0, correct: 0, wrong: [], hard: [], fields: {}, started: Date.now(), answered: false };
    $("#st-title").textContent = `第${ch.no}章　${ck.name}`;
    $("#st-aim").textContent = `「${ch.name}」をどこまで分かったかを確かめます。${Math.round(ck.pass * 100)}%以上で章クリア`;
    $("#st-pic").innerHTML = pic(ch.img, "cover"); $("#st-lesson").innerHTML = "";
    setupStageDiagram(null);
    renderQuestion(); show("stage");
  }
  /* 実力診断の名前：レベルのある道は「実力チェック」 */
  const LVN = t => levelsOf(t).length ? "実力チェック" : DIAG;
  const levelOfQ = q => { const st = findStage(q.stage); const ch = st ? st.chapter : chapterOfCheck(q.stage); return ch ? ch.level : null; };
  /* いまのレベル：低いレベルから順に、正答率70%以上なら次へ。届かなかったレベルの、まだクリアしていない最初の章をすすめる */
  function levelResult(t, d) {
    const LV = levelsOf(t), L = d && (d.levels || (d.fields && d.fields._lv)); if (!LV.length || !L) return null;
    const ok = l => { const v = L[l.id]; return v && v.t && v.c / v.t >= 0.7; };
    let at = 0; while (at < LV.length && ok(LV[at])) at++;
    const all = at >= LV.length, now = LV[Math.min(at, LV.length - 1)];
    const startCh = chaptersOf(t).find(c => c.level === now.id && !chapterDone(c)) || chaptersOf(t).find(c => c.level === now.id);
    const bars = LV.map(l => { const v = L[l.id]; const p = v && v.t ? pct(v.c, v.t) : null; return `<div class="lv-bar"><span>${esc(l.name)}</span><div class="fb-bar"><i class="${p == null ? "" : tone(p)}" style="width:${p || 0}%"></i></div><b>${p == null ? "—" : p + "%"}</b></div>`; }).join("");
    return { level: now, all, html: `<div class="lv-result"><div class="lv-now"><small>いまのレベル</small><b>${all ? "全レベル到達" : esc(now.name)}</b><span class="muted">${all ? "どのレベルも7割以上分かっています" : esc(now.sub) + "向けの内容から始めるのがおすすめです（7割以上で次のレベルへ）"}</span></div>${bars}${startCh && !all ? `<button class="btn" data-lvgo="${esc(startCh.id)}" type="button">第${startCh.no}章 ${esc(startCh.name)} から始める →</button>` : ""}</div>` };
  }
  /* 実力診断の問題：記帳・決算は診断用の30問。ほかの道は各ステージの1問目を、道の順に（最大24問・毎回同じ問題を同じ順番で） */
  const diagRound = t => { try { const s = Store.load(); return ((s.diagRuns || {})[t]) || 0; } catch (e) { return 0; } };
  function diagQuestions(t, round) {
    if ((!t || t === "keiri") && (qByStage.diag || []).length) return qByStage.diag;
    t = t || "keiri";
    const LV = levelsOf(t);
    if (LV.length) {
      /* レベルごとに10問。2026-12-12 の見直し：
       *  - 受けるたびに問題を変える（round＝何回目か）。同じステージの、別の問題を出すので、むずかしさはそろう
       *  - 分野がかたよらないよう、それまでに出た数の少ない分野から順に選ぶ（どの分野も3問以上） */
      const r = round == null ? diagRound(t) : round, seen = {};
      return LV.flatMap(l => {
        const sts = trackStages(t).filter(st => st.chapter.level === l.id && (!st.base || st.base === st.id) && (qByStage[st.id] || []).length);
        const groups = {}; sts.forEach(st => { const f = st.chapter.field; (groups[f] = groups[f] || []).push(st); });
        Object.values(groups).forEach(g => { const k = r % g.length; g.push(...g.splice(0, k)); }); // 回ごとに、分野の中で選ぶステージをずらす
        const out = [];
        while (out.length < 10) {
          const k = Object.keys(groups).filter(f => groups[f].length).sort((a, b) => (seen[a] || 0) - (seen[b] || 0) || a.localeCompare(b))[0];
          if (!k) break;
          const st = groups[k].shift(), qs = qByStage[st.id], q = qs[r % qs.length];
          seen[k] = (seen[k] || 0) + 1; out.push({ st, q });
        }
        return out.sort((a, b) => sts.indexOf(a.st) - sts.indexOf(b.st)).map(x => x.q); // 出す順は、章の順
      });
    }
    const picks = trackStages(t).filter(st => !st.base || st.base === st.id).map(st => (qByStage[st.id] || [])[0]).filter(Boolean);
    if (picks.length <= 24) return picks;
    return Array.from({ length: 24 }, (_, i) => picks[Math.floor(i * picks.length / 24)]);
  }
  function startDiag(t) {
    const track = typeof t === "string" ? t : "keiri";
    const qs = diagQuestions(track);
    if (!qs.length) { toast((C.diagName || "診断") + "の問題は準備中です"); return; }
    current = { kind: "diag", track, chapter: null, stage: { id: track === "keiri" ? "diag" : "diag-" + track, name: C.diagnostic.name, pass: 0 }, qs: qs.slice(), i: 0, correct: 0, wrong: [], hard: [], fields: {}, started: Date.now(), answered: false };
    $("#st-title").textContent = LVN(track);
    $("#st-aim").textContent = "分からなくても気にせず、今の感覚で答えてください";
    $("#st-pic").innerHTML = ""; $("#st-lesson").innerHTML = "";
    setupStageDiagram(null);
    renderQuestion(); show("stage");
  }
  function startExam() {
    const qs = qByStage[C.exam.id] || [];
    if (!qs.length) { toast("卒業試験は準備中です"); return; }
    current = { kind: "exam", chapter: null, stage: { id: C.exam.id, name: C.exam.name, pass: C.exam.pass }, qs: qs.slice().sort((a, b) => a.id.localeCompare(b.id)), i: 0, correct: 0, wrong: [], hard: [], fields: {}, started: Date.now(), answered: false };
    $("#st-title").textContent = C.exam.name;
    $("#st-aim").textContent = `マル食堂の1か月分を通します。${Math.round(C.exam.pass * 100)}%以上で合格`;
    $("#st-pic").innerHTML = pic(C.exam.img, "cover"); $("#st-lesson").innerHTML = "";
    setupStageDiagram(null);
    renderQuestion(); show("stage");
  }
  function setupStageDiagram(key) {
    const dia = key && D[key];
    $("#st-dia").style.display = dia ? "" : "none";
    $("#st-dia").open = false;
    $("#st-dia-title").textContent = dia ? dia.title : "";
    $("#st-diagram").innerHTML = "";
    $("#st-dia").ontoggle = () => { if ($("#st-dia").open && !$("#st-diagram").children.length) renderDiagram(key, $("#st-diagram")); };
  }
  function renderQuestion() {
    const q = current.qs[current.i];
    current.answered = false;
    const f = fieldOf(qField(q));
    $("#q-meta").innerHTML = `<span>問 ${current.i + 1} / ${current.qs.length}</span><span>${f ? esc(f.name) + "・" : ""}${q.phase ? q.choices.length+"択" : esc(C.types[q.type] || q.type)}</span>`;
    $("#q-progress").style.width = (current.i / current.qs.length * 100) + "%";
    if (isPath(current.stage)) {
      $("#st-aim").innerHTML=LP.prompt(current);
      $("#st-lesson").innerHTML=LP.lesson(current);
      $("#q-meta").textContent=`問${current.i+1} / ${current.qs.length}`;
    }
    const box = $("#q-body"); box.innerHTML = "";
    if (q.phase && q.situation) box.appendChild(el("p","lp-situation",esc(q.situation)));
    box.insertAdjacentHTML("beforeend", q.phase ? LP.panel(q) : pic(q.newScene || q.img || q.id, "scene"));
    if (q.talk && q.talk.length) box.insertAdjacentHTML("beforeend", talkHtml(q.talk, anyStory()));
    if (!q.phase && q.situation) box.appendChild(el("div", "situation", esc(q.situation)));
    if (q.phase && q.ask) {
      box.appendChild(el("div","stem lp-ask",`<span class="lp-question-label">問い</span><span>${esc(q.ask)}</span>`));
    } else box.appendChild(el("div", "stem", esc(q.ask || q.stem)));
    if (q.term) box.insertAdjacentHTML("beforeend", `<p class="calc-term"><b>${esc(q.term[0])}</b>${esc(q.term[1])}</p>`); // 用語のひとこと（答えが分かってしまう問題には付けない）
    $("#q-fb").innerHTML = ""; $("#q-fb").className = "";
    $("#q-next").style.display = "none";
    if (q.phase && !current.stage?.isCheck && (q.phase!=="C" || current.kind==="review")) box.insertAdjacentHTML("beforeend",LP.hint(q));
    if (isPath(current.stage) && current.i>0) window.scrollTo({top:0});
    const r = renderers[q.type]; if (r) r(q, box); else box.appendChild(el("p", "muted", "未対応の問題タイプ: " + esc(q.type)));
    if (!isPath(current.stage) && current.i > 0) $("#q-meta").scrollIntoView({ block: "start" }); // 次の問題へ：前の問題の下のほうが見えたままにしない（選択肢を並べ終えてから動かす）
  }
  /* 答えの文字：管理者が「どれを選んで間違えたか」を見るため。正解は answerText(q, 正解の raw) */
  function answerText(q, raw) {
    if (raw == null) return "";
    if (q.type === "journal") return `借方 ${raw.debit || "—"}（${raw.debitTax || "—"}）／貸方 ${raw.credit || "—"}（${raw.creditTax || "—"}）`;
    if (q.type === "spot") return [].concat(raw).map(Number).sort((a, b) => a - b).map(i => `${i + 1}行目`).join("・") || "（選ばず）";
    if (q.type === "order") return [].concat(raw).map(i => (q.items || [])[i]).join(" → ");
    return q.choices && typeof raw === "number" ? String(q.choices[raw]) : String(raw);
  }
  /* コンボ：続けて正解した数。3問からは目立たせ、5の倍数で紙吹雪。まちがえたら静かに0へ（責めない） */
  function comboTag() {
    const n = Store.load().combo || 0; if (n < 2) return "";
    if (n % 5 === 0) { confetti(); buzz([20, 40, 20, 40, 60]); } else if (n >= 3) buzz(25);
    return `<span class="combo${n >= 10 ? " c10" : n >= 5 ? " c5" : n >= 3 ? " c3" : ""}"><b>${n}</b>問連続${n >= 10 ? "！！" : n >= 3 ? "！" : ""}</span>`;
  }
  const rightRaw = q => q.type === "order" ? (q.items || []).map((_, i) => i) : q.answer;
  function finishQuestion(q, ok, detail, raw) {
    current.answered = true;
    (current.given = current.given || {})[q.id] = answerText(q, raw).slice(0, 120);
    if (ok) current.correct++; else current.wrong.push(q);
    const wasHard = Store.isHard(q.id); // 前から付いていた印は、この画面で外しても消さない
    Store.answered(q.id, ok);
    const fk = qField(q), fv = current.fields[fk] || { c: 0, t: 0 }; fv.t++; if (ok) fv.c++; current.fields[fk] = fv;
    const fb = $("#q-fb"); fb.className = "fb " + (ok ? "good" : "bad");
    fb.innerHTML = `<div class="ttl">${ok ? "正解！" : "惜しい"}${ok ? comboTag() : ""}${detail ? "　<span class='muted' style='font-weight:400'>" + esc(detail) + "</span>" : ""}</div>${q.phase ? LP.feedback(q,ok) : (q.guide ? (q.flow ? "" : LP.chart(LP.find(q.guide).unit)) : pic("e-" + (q.img || q.id), "explain")) + `<div class="exp">${q.calc ? expWithCalc(q) : q.flow ? expWithFlow(q) : expHtml(q.explanation)}</div>`}${q.voice && q.voice.line ? talkHtml([q.voice], anyStory(), "voice") : ""}
      <div class="row" style="margin-top:8px"><span class="src">${esc(q.source || "")}</span></div>
      <div class="markbtns"><span class="muted">${ok ? "たまたま当たった・自信がないときも" : "あとで見直す印"}：</span>${(() => { const on = Store.isHard(q.id) && current.hard.includes(q.id); return `<button class="hardbtn${on ? " on" : ""}" data-mark="hard" type="button" aria-pressed="${on}">${on ? "✓ " : ""}${MARK.hard.label}</button>`; })()}</div>`;
    fb.querySelectorAll("[data-mark]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.mark; const on = !b.classList.contains("on");
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = (on ? "✓ " : "") + MARK[k].label;
      if (on || !wasHard) Store.toggleHard(q.id, on);
      const l = current[k]; const i = l.indexOf(q.id); if (on && i < 0) l.push(q.id); if (!on && i >= 0) l.splice(i, 1);
      if(isPath(current.stage)) LP.save(current);
    }));
    if(isPath(current.stage)) {
      LP.save(current);
      $("#q-progress").style.width = ((current.i+1)/current.qs.length*100)+"%";
    }
    const nx = $("#q-next"); nx.style.display = "";
    nx.textContent = isPath(current.stage) ? LP.nextLabel(current) : current.i + 1 < current.qs.length ? "次の問題へ" : "結果を見る";
    nx.focus({preventScroll:!!(q.phase || q.guide)});
    if(q.phase || q.guide) fb.scrollIntoView({block:"start"});
  }
  $("#q-next").addEventListener("click", () => { if (!current.answered || current.done) return; if (current.i + 1 < current.qs.length) { current.i++; renderQuestion(); } else finish(); });

  /* ---------- 出題UI ---------- */
  const renderers = {
    mc: mcLike, case: mcLike,
    sort2(q, box) {
      const g = el("div", "choices two");
      q.choices.forEach((c, i) => { const b = el("button", "choice", esc(c)); b.type = "button"; b.dataset.idx = i; g.appendChild(b); });
      pickThenGo(q, box, g);
    },
    journal(q, box) {
      const picked = {}; const wrap = el("div", "journal");
      const sides = [["debit", "借方", "debitTax"], ["credit", "貸方", "creditTax"]];
      const form = el("div", "jform");
      const btn = el("button", "btn block", "この仕訳で登録"); btn.type = "button"; btn.disabled = true;
      const check = () => { btn.disabled = !(picked.debit && picked.credit && picked.debitTax && picked.creditTax); };
      sides.forEach(([k, label, tk]) => {
        const col = el("div", "jcol " + k);
        col.appendChild(el("div", "jhead", label));
        col.appendChild(el("div", "lbl", "科目"));
        const chips = el("div", "chips");
        (q.slots[k] || []).forEach(v => { const c = el("button", "chip", esc(v)); c.type = "button"; c.dataset.v = v; c.dataset.k = k; c.addEventListener("click", () => { if (current.answered) return; picked[k] = v; chips.querySelectorAll(".chip").forEach(x => x.classList.toggle("sel", x.dataset.v === v)); check(); }); chips.appendChild(c); });
        col.appendChild(chips);
        col.appendChild(el("div", "lbl", "税区分"));
        const tchips = el("div", "chips tax");
        (q.slots.tax || []).forEach(v => { const c = el("button", "chip", esc(v)); c.type = "button"; c.dataset.v = v; c.dataset.k = tk; c.addEventListener("click", () => { if (current.answered) return; picked[tk] = v; tchips.querySelectorAll(".chip").forEach(x => x.classList.toggle("sel", x.dataset.v === v)); check(); }); tchips.appendChild(c); });
        col.appendChild(tchips);
        form.appendChild(col);
      });
      wrap.appendChild(form);
      btn.addEventListener("click", () => {
        if (current.answered) return; let okAll = true;
        ["debit", "debitTax", "credit", "creditTax"].forEach(k => { if (picked[k] !== q.answer[k]) okAll = false; });
        wrap.querySelectorAll(".chip").forEach(c => { const k = c.dataset.k; if (c.dataset.v === q.answer[k]) c.classList.add("correct"); else if (c.dataset.v === picked[k]) c.classList.add("wrong"); c.disabled = true; });
        btn.disabled = true;
        wrap.appendChild(el("table", "jresult", `<thead><tr><th colspan="2">借方</th><th colspan="2">貸方</th></tr></thead><tbody><tr><td>${esc(q.answer.debit)}</td><td class="tx">${esc(q.answer.debitTax)}</td><td>${esc(q.answer.credit)}</td><td class="tx">${esc(q.answer.creditTax)}</td></tr></tbody>`));
        finishQuestion(q, okAll, okAll ? "" : "正しい仕訳を緑で表示", { ...picked });
      });
      wrap.appendChild(btn); box.appendChild(wrap);
    },
    spot(q, box) {
      const sel = new Set(); const t = el("table", "ledger");
      t.innerHTML = "<thead><tr>" + q.header.map((h, j) => `<th${q.rows.every(r => isNum(r[j])) ? ' class="num"' : ""}>` + esc(h) + "</th>").join("") + "</tr></thead>";
      const tb = el("tbody");
      q.rows.forEach((row, i) => {
        const tr = el("tr", "pick");
        tr.innerHTML = row.map(c => { const s = String(c); const num = isNum(s); const neg = num && /^[-−▲△]/.test(s.trim()); return `<td class="${num ? "num" : ""}${neg ? " neg" : ""}">${num ? numHtml(s) : esc(s)}</td>`; }).join("");
        tr.addEventListener("click", () => { if (current.answered) return; sel.has(i) ? sel.delete(i) : sel.add(i); tr.classList.toggle("sel", sel.has(i)); btn.disabled = sel.size === 0; });
        tb.appendChild(tr);
      });
      t.appendChild(tb); box.appendChild(t);
      box.appendChild(el("p", "muted", "おかしい行をすべてタップしてから判定します"));
      const btn = el("button", "btn block", "判定する"); btn.type = "button"; btn.disabled = true;
      btn.addEventListener("click", () => {
        if (current.answered) return; const ans = new Set(q.answer);
        const ok = ans.size === sel.size && [...ans].every(i => sel.has(i));
        tb.querySelectorAll("tr").forEach((tr, i) => { tr.classList.remove("sel", "pick"); if (ans.has(i) && sel.has(i)) tr.classList.add("correct"); else if (ans.has(i)) tr.classList.add("missed"); else if (sel.has(i)) tr.classList.add("wrong"); });
        btn.disabled = true; finishQuestion(q, ok, ok ? "" : "緑＝正しく見つけた・橙＝見落とし・赤＝違う行", [...sel]);
      });
      box.appendChild(btn);
    },
    order(q, box) {
      let items = shuffle(q.items.map((t, i) => ({ t, i }))); if (items.every((x, i) => x.i === i)) items = items.reverse();
      const list = el("div", "order");
      function draw() {
        list.innerHTML = "";
        items.forEach((x, pos) => {
          const it = el("div", "oitem"); it.innerHTML = `<span class="n">${pos + 1}</span><span>${esc(x.t)}</span><span class="mv"><button type="button" aria-label="上へ">▲</button><button type="button" aria-label="下へ">▼</button></span>`;
          const [up, dn] = it.querySelectorAll("button"); up.disabled = pos === 0; dn.disabled = pos === items.length - 1;
          up.addEventListener("click", () => { if (current.answered) return;[items[pos - 1], items[pos]] = [items[pos], items[pos - 1]]; draw(); });
          dn.addEventListener("click", () => { if (current.answered) return;[items[pos + 1], items[pos]] = [items[pos], items[pos + 1]]; draw(); });
          list.appendChild(it);
        });
      }
      draw(); box.appendChild(list);
      const btn = el("button", "btn block", "この順番で決定"); btn.type = "button";
      btn.addEventListener("click", () => {
        if (current.answered) return; let ok = true;
        list.querySelectorAll(".oitem").forEach((it, pos) => { const good = items[pos].i === pos; if (!good) ok = false; it.classList.add(good ? "correct" : "wrong"); it.querySelectorAll("button").forEach(b => b.disabled = true); });
        btn.disabled = true;
        if (!ok) box.insertBefore(el("div", "muted", "正しい順：<ol style='margin:4px 0 0 18px;padding:0'>" + q.items.map(t => "<li>" + esc(t) + "</li>").join("") + "</ol>"), btn);
        finishQuestion(q, ok, "", items.map(x => x.i));
      });
      box.appendChild(btn);
    }
  };
  /* 数字だけのセル・選択肢（「約」付き・単位付きも含む）。表記をそろえて右揃えにする */
  const NUM_RE = /^([-−＋+▲△]?)(約)?([-−]?[\d,]+(?:\.\d+)?)\s*(円|万円|千円|%|か月分?|年|倍|人|件|日|回|枚|台|本|店)?$/;
  const isNum = s => NUM_RE.test(String(s).replace(/％/g, "%").trim());
  /* 「約」の有無で数字の位置がずれないよう、「約」の場所を常に空けておく */
  const numHtml = s => { const m = String(s).replace(/％/g, "%").trim().match(NUM_RE); return `<span class="nv"><i class="yk">${m[2] ? "約" : ""}</i><span class="val">${esc(m[1] + m[3] + (m[4] || ""))}</span></span>`; };
  function mcLike(q, box) {
    const allNum = q.choices.every(isNum);
    const g = el("div", "choices" + (allNum ? " numchoices" : "")); const order = shuffle(q.choices.map((c, i) => i));
    order.forEach((idx, k) => { const b = el("button", "choice", `<span class="k">${"ABCD"[k]}</span>${allNum ? numHtml(q.choices[idx]) : `<span>${esc(q.choices[idx])}</span>`}`); b.type = "button"; b.dataset.idx = idx; g.appendChild(b); });
    pickThenGo(q, box, g);
  }
  /* 選ぶ → 一番下の「この答えで回答する」で確定（2026-12-20：スマホで画面を動かすときに触れただけで答えになっていた）。確定するまでは何度でも選び直せる */
  function pickThenGo(q, box, g) {
    let picked = null; const bs = [...g.querySelectorAll(".choice")];
    const go = el("button", "btn block q-go", "この答えで回答する"); go.type = "button"; go.disabled = true;
    bs.forEach(b => { b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => {
      if (current.answered) return; picked = Number(b.dataset.idx); go.disabled = false;
      const hp = $(".hp", box); if (hp) hp.hidden = picked !== q.answer; // iPhone の振動は、正解のときだけ
      bs.forEach(x => { x.classList.toggle("sel", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    }); });
    go.addEventListener("click", () => { if (current.answered || picked == null) return; go.disabled = true; lockChoices(g, picked, q.answer); finishQuestion(q, picked === q.answer, "", picked); });
    box.append(g, haptic(go));
  }
  function lockChoices(g, picked, answer) {
    g.querySelectorAll(".choice").forEach((b, k) => { const idx = b.dataset.idx != null ? Number(b.dataset.idx) : k; b.disabled = true; b.classList.remove("sel"); if (idx === answer) b.classList.add("correct"); else if (idx === picked) b.classList.add("wrong"); });
  }

  /* ---------- 結果 ---------- */
  async function finish() {
    current.done = true; current.rk = ++quizSeq; lastResult = current; // 結果は履歴でステージの場所に置きかわる（戻ると章へ）
    const chBefore = current.chapter && current.kind !== "diag" && current.kind !== "exam" ? current.chapter : null, chWasDone = chBefore ? chapterDone(chBefore) : true;
    const n = current.qs.length, rate = current.correct / n, secs = Math.round((Date.now() - current.started) / 1000);
    const s = Store.load(), rwTrack = current.track || (current.chapter ? trackOf(current.chapter) : homeTrack);
    if (!Array.isArray(s.announced)) s.announced = rewardIds(rwTrack).filter(id => !id.startsWith("day:")); // 初めてのとき：すでに持っている分は知らせない
    const wrongIds = current.wrong.map(q => q.id), unsure = current.qs.filter(q => current.hard.includes(q.id) && !wrongIds.includes(q.id));
    unsure.forEach(q => { const fv = current.fields[qField(q)]; if (fv && fv.c > 0) fv.c--; }); // 自信のない正解は、分野の実力に数えない
    const sure = current.correct - unsure.length; current.sure = sure;
    const ans = {}; current.qs.forEach(q => { if ((wrongIds.includes(q.id) || current.hard.includes(q.id)) && current.given && current.given[q.id] != null) ans[q.id] = current.given[q.id]; }); // 本人の答え（間違いと印の問題だけ）
    const extra = Object.keys(ans).length ? { _sure: sure, _ans: ans } : { _sure: sure };
    const base = { logId: Store.uuid(), at: new Date().toISOString(), name: s.name, deviceId: s.deviceId, correct: current.correct, total: n, rate: Math.round(rate * 1000) / 1000, seconds: secs, hard: current.hard.concat(wrongIds.map(x => "W:" + x)).join(";"), fields: JSON.stringify(Object.assign({}, current.fields, extra)), app: C.version };
    const sureRate = n ? sure / n : 0;
    const r = { title: $("#r-title"), big: $("#r-big"), sub: $("#r-sub"), map: $("#r-map"), weak: $("#r-weak"), badge: $("#r-badge") };
    r.big.classList.toggle("lp-score",!!isPath(current.stage));
    r.badge.innerHTML = ""; r.map.innerHTML = ""; r.weak.innerHTML = "";
    let cleared = false, next = null, stageForRetry = null, ckPraise = null;
    if (isPath(current.stage)) {
      ({cleared,next}=LP.finish(current,base,r));
      $("#r-retry").style.display="none";
    } else if (current.kind === "diag") {
      const lvT = {}; current.qs.forEach(q => { const lv = levelOfQ(q); if (!lv) return; const x = lvT[lv] = lvT[lv] || { c: 0, t: 0 }; x.t++; if (!current.wrong.includes(q) && !unsure.includes(q)) x.c++; });
      const diag = { fields: current.fields, correct: current.correct, total: n, at: base.at };
      if (Object.keys(lvT).length) diag.levels = lvT;
      const dTrack = current.track || "keiri", dTF = trackFields(dTrack);
      const dLog = { ...base, chapter: current.stage.id, chapterName: "実力診断" + (dTrack === "keiri" ? "" : "（" + TRACK_NAME[dTrack] + "）"), stage: current.stage.id, stageName: LVN(dTrack), fields: JSON.stringify(Object.assign({}, current.fields, extra, Object.keys(lvT).length ? { _lv: lvT } : {})), cleared: true, weak: dTF.filter(f => current.fields[f.id] && pct(current.fields[f.id].c, current.fields[f.id].t) < 80).map(f => f.name).join(";") };
      if (dTrack === "keiri") Store.recordDiag(diag, dLog); else Store.recordDiagT(dTrack, diag, dLog);
      r.title.textContent = LVN(dTrack) + "の結果"; r.big.textContent = `${current.correct} / ${n}`; r.big.style.color = "var(--accent)";
      r.sub.textContent = `${secs}秒。分野ごとの正答率です。低いところから学ぶと効率的です`;
      const lvR = levelResult(dTrack, diag); if (lvR) { r.badge.innerHTML = lvR.html; r.badge.querySelectorAll("[data-lvgo]").forEach(b => b.addEventListener("click", () => openChapter(b.dataset.lvgo))); }
      r.map.innerHTML = fieldBars(current.fields, { link: true, fields: trackFields(current.track || "keiri") });
      r.map.querySelectorAll("[data-ch]").forEach(x => x.addEventListener("click", () => openChapter(x.dataset.ch)));
      const worst = trackFields(current.track || "keiri").map(f => ({ f, v: current.fields[f.id] })).filter(x => x.v && x.v.t).sort((a, b) => pct(a.v.c, a.v.t) - pct(b.v.c, b.v.t))[0];
      const rec = worst ? chapterOfField(worst.f.id) : null;
      if (rec) { next = { chapter: rec }; $("#r-next").textContent = `第${rec.no}章 ${LP.info(rec).name} へ →`; }
      $("#r-retry").style.display = "none";
    } else if (current.kind === "review") {
      const weak = [...new Set(current.wrong.map(q => (fieldOf(qField(q)) || {}).name).filter(Boolean))];
      Store.queueLog({ ...base, chapter: "review", chapterName: "苦手克服", stage: "review", stageName: "苦手克服", cleared: true, weak: weak.join(";") });
      const left = weakItems().length;
      r.title.textContent = "苦手克服";
      r.big.textContent = `${current.correct} / ${n}`; r.big.style.color = current.wrong.length ? "var(--ng)" : "var(--ok)";
      r.sub.textContent = `自信を持って正解 ${sure}問・苦手の残り ${left}問`;
      r.weak.innerHTML = current.wrong.length ? "<div class='muted'>まだ苦手な問題</div>" + current.wrong.map(q => `<div class="miss">${q.phase?LP.recap(q):esc(q.stem)}</div>`).join("") : "<div class='muted'>全問正解。2回続けて正解した問題は、苦手の一覧から外れました</div>";
      if (left) { next = { review: true }; $("#r-next").textContent = `続けて解き直す（${Math.min(5, left)}問）→`; }
      $("#r-retry").style.display = "none";
    } else if (current.kind === "check") {
      const ch = current.chapter, ck = ch.check; cleared = rate >= ck.pass - 1e-9;
      const wasDone = chapterDone(ch), ckWas = isCleared(ck.id);
      const weak = [...new Set(current.wrong.map(q => (fieldOf(qField(q)) || {}).name).filter(Boolean))];
      if (cleared && !ckWas) ckPraise = ch; // 初めてクリア：仲間がほめる場面を出す
      Store.recordStage(ck.id, { rate, sure: sureRate, cleared, weak, log: { ...base, chapter: ch.id, chapterName: ch.name, stage: ck.id, stageName: ck.name, cleared, weak: weak.join(";") } });
      r.title.textContent = cleared ? "章クリア！" : "もう少し";
      r.big.textContent = `${current.correct} / ${n}`; r.big.style.color = cleared ? "var(--ok)" : "var(--ng)";
      r.sub.textContent = `正答率 ${Math.round(rate * 100)}%（章クリア ${Math.round(ck.pass * 100)}%）・${secs}秒`;
      if (cleared && !wasDone) r.badge.innerHTML = `<div class="fb good"><div class="ttl">第${ch.no}章「${esc(ch.name)}」のバッジを獲得</div></div>`;
      const back = [...new Set(current.wrong.map(q => q.ref).filter(Boolean))].map(id => ch.stages.find(x => x.id === id || x.base === id)).filter(Boolean).sort((a, b) => ch.stages.indexOf(a) - ch.stages.indexOf(b));
      if (current.wrong.length) r.weak.innerHTML = "<div class='muted'>間違えた問題</div>" + current.wrong.map(q => `<div class="miss">${esc(q.stem)}</div>`).join("") +
        (back.length ? `<div class="muted" style="margin-top:8px">見直すとよいステージ</div>` + back.map(st => `<button class="d-btn" data-back="${esc(st.id)}" type="button">${ch.no}-${ch.stages.indexOf(st) + 1} ${esc(st.name)} →</button>`).join(" ") : "");
      else r.weak.innerHTML = "<div class='muted'>全問正解</div>";
      r.weak.querySelectorAll("[data-back]").forEach(b => b.addEventListener("click", () => startStage(b.dataset.back)));
      let nx = ALLCH[ALLCH.indexOf(ch) + 1]; if (nx && trackOf(nx) !== trackOf(ch)) nx = null;
      if (cleared && nx) { next = { chapter: nx }; $("#r-next").textContent = `第${nx.no}章へ →`; }
      $("#r-retry").style.display = ""; stageForRetry = null;
      $("#r-retry").onclick = () => startCheck(ch.id);
    } else if (current.kind === "exam") {
      const pass = C.exam.pass; cleared = rate >= pass - 1e-9;
      const wasDone = isCleared(C.exam.id);
      const weak = [...new Set(current.wrong.map(q => (fieldOf(qField(q)) || {}).name).filter(Boolean))];
      Store.recordStage(C.exam.id, { rate, sure: sureRate, cleared, weak, log: { ...base, chapter: "exam", chapterName: "卒業試験", stage: C.exam.id, stageName: C.exam.name, cleared, weak: weak.join(";") } });
      r.title.textContent = cleared ? "合格！" : "あと少し";
      r.big.textContent = `${current.correct} / ${n}`; r.big.style.color = cleared ? "var(--ok)" : "var(--ng)";
      r.sub.textContent = `正答率 ${Math.round(rate * 100)}%（合格 ${Math.round(pass * 100)}%）・${Math.round(secs / 60)}分`;
      r.map.innerHTML = fieldBars(current.fields, { link: true, fields: trackFields(current.track || "keiri") });
      r.map.querySelectorAll("[data-ch]").forEach(x => x.addEventListener("click", () => openChapter(x.dataset.ch)));
      if (cleared) r.badge.innerHTML = `<div class="fb good"><div class="ttl">${esc(C.exam.badge)}${wasDone ? "" : "　バッジを獲得"}</div><div>3店舗規模の飲食店の記帳代行を、一人で回せる水準です。</div></div>`;
      if (current.wrong.length) r.weak.innerHTML = "<div class='muted'>間違えた問題（章に戻って見直せます）</div>" + current.wrong.map(q => `<div class="miss">${esc(q.stem)}</div>`).join("");
      $("#r-retry").style.display = ""; stageForRetry = null;
      $("#r-retry").onclick = startExam;
    } else {
      const st = current.stage; const pass = st.pass || C.passRate; cleared = rate >= pass - 1e-9;
      const weak = [...new Set(current.wrong.map(q => (fieldOf(qField(q)) || {}).name).filter(Boolean))];
      const wasDone = isCleared(st.id);
      Store.recordStage(st.id, { rate, sure: sureRate, cleared, weak, log: { ...base, chapter: st.chapter.id, chapterName: st.chapter.name, stage: st.id, stageName: st.name, cleared, weak: weak.join(";") } });
      r.title.textContent = cleared ? (LP.units(st.chapter).length ? "発展問題クリア！" : "ステージクリア！") : "もう一度挑戦";
      r.big.textContent = `${current.correct} / ${n}`; r.big.style.color = cleared ? "var(--ok)" : "var(--ng)";
      r.sub.textContent = `正答率 ${Math.round(rate * 100)}%（クリア条件：${n}問中${Math.ceil(n * pass - 1e-9)}問正解）・${secs}秒`;
      if (current.wrong.length) r.weak.innerHTML = "<div class='muted'>間違えた問題</div>" + current.wrong.map(q => `<div class="miss">${esc(q.stem)}</div>`).join("");
      else r.weak.innerHTML = "<div class='muted'>全問正解</div>";
      if (!LP.units(st.chapter).length && cleared && !wasDone && chapterDone(st.chapter)) r.badge.innerHTML = `<div class="fb good"><div class="ttl">第${st.chapter.no}章「${esc(st.chapter.name)}」のバッジを獲得</div></div>`;
      let nx = stagesFlat[stagesFlat.findIndex(x => x.id === st.id) + 1];
      if (nx && trackOf(nx.chapter) !== trackOf(st.chapter)) nx = null;
      /* 章の最後のステージをクリア：理解度チェックが残っていれば、次の章ではなく必ずチェックへ（2026-12-15 の依頼） */
      const ckSt = st.chapter.check, ckLeft = ckSt && (qByStage[ckSt.id] || []).length && !isCleared(ckSt.id);
      if (cleared && ckLeft && (!nx || nx.chapter.id !== st.chapter.id)) { next = { check: st.chapter }; $("#r-next").textContent = `第${st.chapter.no}章の理解度チェックへ →`; }
      else if (cleared && nx) { next = nx.chapter.id === st.chapter.id ? { stage: nx } : { chapter: nx.chapter }; $("#r-next").textContent = nx.chapter.id === st.chapter.id ? "次のステージへ →" : `第${nx.chapter.no}章へ →`; }
      stageForRetry = st; $("#r-retry").style.display = "";
    }
    if (current.kind !== "review" && (current.hard.length || current.wrong.length)) r.weak.insertAdjacentHTML("beforeend", `<div class="muted" style="margin-top:6px">間違えた問題と「むずかしかった」の印の問題は、マイページの「苦手克服」で解き直せます${unsure.length && !isPath(current.stage) ? `（自信のない正解 ${unsure.length}問は、分野の点数に数えていません）` : ""}</div>`);
    for(const key of new Set(current.wrong.map(q=>q.guide).filter(Boolean))) {
      const u=LP.find(key).unit;
      const link=el("button","btn secondary","第"+u.chapter.no+"章「"+esc(u.title)+"」の図解を見る");
      link.type="button"; link.onclick=()=>{openChapter(u.chapter.id);
        const target=$("#lp-units").querySelectorAll("article")[u.number-1];target.querySelector("details").open=true;target.scrollIntoView({block:"center"});}; r.weak.appendChild(link);
    }
    if(isPath(current.stage) && !next) {
      next={home:trackOf(current.chapter)};
      $("#r-next").textContent="コースのマップへ →";
    }
    $("#r-next").style.display = next ? "" : "none";
    $("#r-next").onclick = () => next.home ? renderHome(next.home) : next.review ? startReview() : next.check ? startCheck(next.check.id) : next.stage ? startStage(next.stage.id) : openChapter(next.chapter.id);
    if (current.kind !== "exam" && current.kind !== "check" && current.kind !== "review") $("#r-retry").onclick = () => stageForRetry && startStage(stageForRetry.id);
    $("#r-chapter").onclick = () => current.kind === "review" ? showMarkList() : (current.kind === "diag" || current.kind === "exam") ? renderHome(current.track || "keiri") : openChapter(current.chapter.id);
    $("#r-chapter").textContent = current.kind === "review" ? "苦手克服の一覧へ" : (current.kind === "diag" || current.kind === "exam") ? "マップへ" : "章に戻る";
    $("#r-send").textContent = Sheet.enabled ? "送信中…" : "（記録先の設定なし・この端末にのみ保存）";
    const fresh = newRewards(rwTrack, r.badge);
    show("result");
    if (cleared && !fresh.length) confetti();
    const chEnded = chBefore && !chWasDone && chapterDone(chBefore);
    const endScenes = delay => {
      if (!chEnded) return;
      const fst = storyOf(trackOf(chBefore)), fcs = fst && (fst.chapters || {})[chBefore.id];
      const tr = trackOf(chBefore), last = fst && fst.epilogue && !seen("epilogue") && chaptersOf(tr).every(chapterDone);
      const epi = () => last && $("#result").classList.contains("active") && playEpilogue(fst);
      if (fcs && fcs.outro) setTimeout(() => $("#result").classList.contains("active") && playScene({ story: fst, lines: fcs.outro, part: fcs.part, title: fcs.title + "（結末）", endLabel: last ? "エピローグへ" : "閉じる", done: () => setTimeout(epi, 400) }), delay);
      else if (last) setTimeout(epi, delay);
    };
    /* 理解度チェックを初めてクリア：仲間が成長をほめる場面（2026-12-14）→ 章の結末 */
    const pst = ckPraise && storyOf(trackOf(ckPraise)), pcs = pst && (pst.chapters || {})[ckPraise.id];
    const onResult = () => $("#result").classList.contains("active");
    if (fresh.length) setTimeout(() => onResult() && !$("#scene-ov") && reveal(fresh, () => onResult() && scenes(0)), 500); else scenes(900);
    function scenes(delay) {
    if (pcs && pcs.check && pcs.check.clear) setTimeout(() => $("#result").classList.contains("active") && playScene({ story: pst, lines: pcs.check.clear, part: pcs.part, title: `第${ckPraise.no}章　クリア！`, endLabel: chEnded && pcs.outro ? "章の結末へ" : "閉じる", done: byPop => { if (!byPop) endScenes(400); } }), delay);
    else endScenes(delay);
    }
    const res = await Sheet.flush();
    $("#r-send").textContent = !Sheet.enabled ? "（記録先の設定なし・この端末にのみ保存）" : res.pin ? rejectMsg(res.reason) : res.sent && !res.pending ? `記録しました（${res.sent}件）` : (Store.syncState().code === "save-failed" ? "この端末に保存できていません。このタブを閉じる前に、通信できる場所で「再送」を押してください" : `送信待ち ${res.pending || 0}件。通信できたら自動で送ります`);
    renderHomeQuiet();
    $("#r-resend").textContent = res.pin ? "ログインし直す" : "再送";
  }

  /* ---------- ID・パス ---------- */
  /* サーバーがこのID・パスを受け付けなかったとき（パス違い・未登録・停止）。結果は端末に残り、入り直せば送られる */
  let rejected = "";
  function rejectMsg(reason) {
    rejected = reason || "pin";
    const why = (C.rejectWhy || {})[reason] || (reason === "unknown" ? "このIDは登録されていない" : reason === "stopped" ? "このIDは今使えない設定になっている" : "パスが登録と違う");
    return why + "ため、記録を送れていません。結果はこの端末に残っています。管理者から受け取ったIDとパスでログインし直すと送信されます";
  }
  function relogin() {
    const s = Store.load(), name = s.name || ""; const msg = rejectMsg(rejected);
    Store.logout(); rejected = ""; $("#who-name").textContent = ""; $("#name-input").value = name; $("#pin-input").value = ""; $("#name-msg").textContent = msg; show("name");
  }
  $("#name-form").addEventListener("submit", async e => {
    e.preventDefault();
    let name = $("#name-input").value.trim(); const pin = $("#pin-input").value.trim();
    if (name.includes("@")) name = name.toLowerCase();
    if (!name) return; if (pin.length < 4) { $("#name-msg").textContent = "パスは4文字以上です"; return; }
    const btn = $("#name-go"); btn.disabled = true; $("#name-msg").textContent = "記録を確認しています…";
    let res = await Sheet.restore(name, pin, Store.load().deviceId);
    btn.disabled = false;
    if (res && res.needConfirm) { // 知らない名前：会社名と名前を見せて、確かめてから1度だけ登録（打ち間違いで別人が増えないように）
      const ok = await confirmNew(name, res.storeName || "");
      if (!ok) { $("#name-msg").textContent = "登録はしていません。名前を確かめて、もう一度入れてください"; return; }
      btn.disabled = true; res = await Sheet.restore(name, pin, Store.load().deviceId, { register: true }); btn.disabled = false;
    }
    const LOGIN_ERR = Object.assign({ pin: "パスが違います（忘れたときは管理者へ）", stopped: "このIDは今使えない設定になっています。管理者に確認してください", unknown: "このIDは登録されていません。管理者から受け取ったメールアドレスを入れてください" }, C.loginErrors || {});
    if (res.error && res.error !== "offline" && LOGIN_ERR[res.error]) { $("#name-msg").textContent = LOGIN_ERR[res.error]; return; }
    Store.setUser(name, pin); if (res.display) { const st = Store.load(); st.display = res.display; Store.save(); }
    if (res.error === "offline") { $("#name-msg").textContent = ""; toast("通信できないので、この端末の記録だけで始めます"); }
    else if (res.ok && !res.new) { Store.merge(res); const n = Object.keys(res.stages || {}).length; toast(n ? `おかえりなさい。${n}ステージ分の記録を読み込みました` : "おかえりなさい"); }
    else toast("はじめまして。このIDで記録します");
    $("#name-msg").textContent = "";
    window.Finance.renderTrack(); Sheet.flush().then(renderHomeQuiet);
  });
  function confirmNew(name, store) {
    return new Promise(done => {
      const m = $("#name-msg");
      m.innerHTML = `<span class="confirm-new">${store ? `<b>${esc(store)}</b> に、` : ""}<b>${esc(name)}</b> という名前で、新しく登録します。よろしいですか？（すでに使っている人は、名前の打ち間違いがないか確かめてください）<span class="confirm-btns"><button type="button" class="btn" id="cn-yes">この名前で登録する</button><button type="button" class="btn secondary" id="cn-no">入れ直す</button></span></span>`;
      $("#cn-yes").addEventListener("click", () => { m.textContent = "登録しています…"; done(true); }, { once: true });
      $("#cn-no").addEventListener("click", () => done(false), { once: true });
      $("#cn-yes").focus();
    });
  }
  $("#who-change").addEventListener("click", () => { Store.logout(); $("#who-name").textContent = ""; $("#name-input").value = ""; $("#pin-input").value = ""; $("#name-msg").textContent = ""; show("name"); });
  document.querySelectorAll("[data-go=home]").forEach(b => b.addEventListener("click", () => renderHome()));
  $("#st-back").addEventListener("click", () => { // 苦手克服は章を持たないので、苦手の一覧へ戻る
    if (!current) return;
    if (current.kind === "review") return showMarkList();
    if (current.kind === "diag" || current.kind === "exam" || !current.chapter) return renderHome(current.track || "keiri");
    openChapter(current.chapter.id);
  });
  $("#r-resend").addEventListener("click", async () => { if (rejected) return relogin(); const r = await Sheet.flush(); if (r.pin) { $("#r-send").textContent = rejectMsg(r.reason); $("#r-resend").textContent = "ログインし直す"; return; } toast(r.sent ? `${r.sent}件を送信しました` : "送信できませんでした"); renderHomeQuiet(); });
  function renderHomeQuiet() { const n = $("#queue-note"); if (!n) return; const st = Store.syncState ? Store.syncState() : null; n.textContent = st ? st.label : ""; n.dataset.sync = st ? st.code : ""; }
  // 送れていない記録・保存できていない記録があるまま閉じようとしたら、知らせる
  window.addEventListener("beforeunload", e => { const st = Store.syncState && Store.syncState(); if (st && (st.code === "save-failed" || (st.code === "pending" && !navigator.onLine))) { e.preventDefault(); e.returnValue = ""; } });

  /* 1問を指定して開く（テストと管理者の確認用） */
  function showQuestion(id) {
    const q = qById[id]; if (!q) return false;
    if (q.phase) { startStage(q.stage); return current?.qs[current.i]?.id===id; }
    if (q.stage === "diag") startDiag(); else if (chapterOfCheck(q.stage)) startCheck(chapterOfCheck(q.stage).id); else if (C.exam && q.stage === C.exam.id) startExam(); else startStage(q.stage);
    current.qs = [q].concat(current.qs.filter(x => x !== q)); current.i = 0; renderQuestion(); return true;
  }

  /* ---------- マイページ（ログイン後のトップ）：得意・苦手をグラフで ---------- */
  /* 分野の点＝その分野の章で挑戦したステージの最高正答率の平均。まだ無ければ実力診断の正答率 */
  const fieldRecords = fid => scoredStages.filter(st => (st.field || st.chapter.field) === fid)
    .map(st => st.unit ? LP.record(st) : Store.stage(st.id)).filter(r => r?.best != null);
  function fieldScore(fid) {
    const records=fieldRecords(fid);
    if (records.length) return records.reduce((sum,r)=>sum+(r.bestSure ?? r.best),0)/records.length;
    const s0 = Store.load(); const d = [s0.diag].concat(Object.values(s0.diagT || {})).find(x => x && x.fields && x.fields[fid]); const v = d && d.fields[fid];
    return v && v.t ? v.c / v.t : null;
  }
  /* 直近の点：その分野で挑戦したステージの、いちばん最近の回の点の平均（記録のないステージは最高点で代える） */
  function lastScore(fid) {
    const recs = fieldRecords(fid);
    if (!recs.length) return null;
    const known = recs.filter(r => r.lastSure != null); // 直近の「自信あり」の根拠がない旧い記録は数えない（未記録）。0点は0点として数える
    return known.length ? known.reduce((a, r) => a + r.lastSure, 0) / known.length : null;
  }
  function radar(fields) {
    const n = fields.length, cx = 160, cy = 150, R = 96;
    const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    const xy = p => p.map(v => v.toFixed(1)).join(",");
    const sc = fields.map(f => fieldScore(f.id));
    const ring = k => fields.map((_, i) => xy(pt(i, R * k))).join(" ");
    return `<svg class="radar" viewBox="0 0 320 300" role="img" aria-label="分野ごとの正答率">
      ${[1, .5].map(k => `<polygon class="r-grid" points="${ring(k)}"/>`).join("")}
      ${fields.map((_, i) => { const [x, y] = pt(i, R); return `<line class="r-grid" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("")}
      <polygon class="r-area" points="${sc.map((v, i) => xy(pt(i, R * (v || 0)))).join(" ")}"/>
      ${sc.map((v, i) => { if (v == null) return ""; const [x, y] = pt(i, R * v); return `<circle class="r-dot ${tone(Math.round(v * 100))}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"><title>${esc(fields[i].name)} ${Math.round(v * 100)}%</title></circle>`; }).join("")}
      ${fields.map((f, i) => { const [x, y] = pt(i, R + 18); const anchor = Math.abs(x - cx) < 8 ? "middle" : x > cx ? "start" : "end"; return `<text class="r-lbl${sc[i] == null ? " none" : ""}" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}">${esc(f.short)}</text>`; }).join("")}
    </svg>`;
  }
  function strongWeak(fields) {
    const sc = fields.map(f => [f, fieldScore(f.id)]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
    if (sc.length < 2) return "";
    const top = sc.slice(0, 2).filter(x => x[1] >= .6);
    const low = sc.slice(-2).reverse().filter(x => x[1] < .8 && !top.includes(x));
    const names = l => l.map(x => esc(x[0].name)).join("・");
    return `<div class="mp-sw">${top.length ? `<span class="mp-good">得意　${names(top)}</span>` : ""}${low.length ? `<span class="mp-weak">のびしろ　${names(low)}</span>` : ""}</div>`;
  }
  /* 分野ごとの点数（100点満点）。点数＝その分野で挑戦したステージの最高正答率の平均。人どうしで比べられるように数字で出す */
  function scoreList(fields) {
    const rows = fields.map(f => {
      const v = fieldScore(f.id), all = scoredStages.filter(st => (st.field || st.chapter.field) === f.id), done = fieldRecords(f.id).length, p = v == null ? null : Math.round(v * 100);
      const lv = lastScore(f.id), lp = lv == null ? null : Math.round(lv * 100), fromDiag = p != null && !done;
      return `<div class="mp-score"><span class="mp-score-name" title="${esc(f.name)}">${esc(f.name)}</span><div class="fb-bar"><i class="${p == null ? "" : tone(p)}" style="width:${p || 0}%"></i></div><b>${p == null ? "—" : p + "点"}</b><small class="muted">${fromDiag ? "実力チェックの参考" : `${done}/${all.length}ステージ`}${lp != null && lp < p ? `・直近${lp}点` : ""}</small></div>`;
    });
    const vals = fields.map(f => fieldScore(f.id)).filter(v => v != null), avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 100) : null;
    return `<div class="mp-total">総合 <b>${avg == null ? "—" : avg}</b>点<small class="muted">／100点</small></div><div class="mp-scores">${rows.join("")}</div><p class="muted mp-score-note">点数は、その分野で挑戦したステージの最高正答率の平均です（「むずかしかった」を付けた正解＝たまたま当たった分は数えません）。右の数字は、挑戦したステージの数（その分野の全ステージ中）。最高点より直近の点が低い分野は「直近◯点」も出します（前にできたのに、いま忘れかけているところ）。ステージをまだ解いていない分野は、実力チェックの結果を参考に出します。</p>`;
  }
  function renderMyPage(host, opt) {
    LP.migrate();
    if (!host) return; opt = opt || {};
    const s = Store.load();
    const tile = (label, t) => { const l = trackStages(t), n = l.filter(x => isCleared(x.id)).length;
      const chapters=chaptersOf(t), badges=chapters.filter(chapterDone).length;
      const units=chapters.flatMap(LP.list), complete=chapters.reduce((a,c)=>a+LP.count(c),0);
      const p = units.length ? Math.min(badges===chapters.length?100:99,pct(complete+badges,units.length+chapters.length)) : pct(n, l.length);
      return `<div class="mp-tile"><span>${esc(label)}</span><b>${p}<small>%</small></b><div class="fb-bar"><i class="ok" style="width:${p}%"></i></div><small class="muted">${units.length ? `${complete}/${units.length} ステージ・${badges}/${chapters.length} 章` : `${n}/${l.length} ステージ`}</small></div>`; };
    const insF = INS.fields || [];
    const has = fs => fs.some(f => fieldScore(f.id) != null);
    const chart = (title, fs) => `<div class="mp-chart"><h3>${esc(title)}</h3>${radar(fs)}${scoreList(fs)}${strongWeak(fs)}</div>`;
    const charts = (has(C.fields) ? chart(C.scoreTitle || "記帳・決算の点数", C.fields) : "") + XT.map(x => has(x.fields || []) ? chart(x.name + "の点数", x.fields) : "").join("");
    /* バッジ棚：道ごと。道が1つ（販売版）ならそのまま、複数なら折りたたむ（いちばん進んでいる道だけ開く） */
    const tracks = ["keiri"].concat(XT.map(x => x.track)).filter(t => chaptersOf(t).length), old = Array.isArray(s.announced) ? new Set(s.announced) : null, isNew = id => !!old && !old.has(id);
    const top = tracks.map(t => [t, rewardsOf(t).done]).sort((a, b) => b[1] - a[1])[0][0];
    const shelves = tracks.length === 1 ? shelf(tracks[0], isNew) : tracks.map(t => `<details class="rw-fold"${t === top ? " open" : ""}><summary>${esc(TRACK_NAME[t])}のバッジ</summary>${shelf(t, isNew)}</details>`).join("");
    s.announced = [...new Set([...(old || []), ...tracks.flatMap(rewardIds)])]; Store.save();
    host.innerHTML = `
      <div class="mp-tiles">${tile(TRACK_NAME.keiri, "keiri")}${XT.map(x => tile(TRACK_NAME[x.track], x.track)).join("")}${(() => { const n = weakItems().length; return `<button class="mp-tile mp-mark" id="mp-weak" data-marks="hard" type="button"><span>苦手克服</span><b>${n}<small>問</small></b><small class="muted">${n ? "解き直す →" : "まだありません"}</small></button>`; })()}</div>
      ${shelves}
      ${charts ? `<div class="mp-charts">${charts}</div>`
        : `<div class="mp-empty"><p class="muted">まだ記録がありません。最初のステージをクリアすると、ここに進み具合と得意・苦手のグラフが出ます。${opt.noDiag ? "" : `${DIAG}を受けると、全分野の得意・苦手が一度に分かります。`}</p>${opt.noDiag ? "" : `<button class="btn" id="mp-diag" type="button">${DIAG}を受ける</button>`}</div>`}`;
    host.querySelectorAll(".rw-shelf").forEach(bindShelf);
    const b = host.querySelector("#mp-diag"); if (b) b.addEventListener("click", () => startDiag());
    host.querySelectorAll("[data-marks]").forEach(x => x.addEventListener("click", () => showMarkList()));
  }

  /* マイページのバッジ棚。押すと、もらい方と次の一手が出る。未獲得は薄く見せる */
  const rwFace = b => b.kind === "chapter" ? `<img src="img/${esc(b.ch.img)}.jpg" alt="" loading="lazy">` : `<b>${{ level: "修了", day: b.goal + "<small>日</small>", try: { solve: "100<small>問</small>", combo: "10<small>連続</small>", full: "満点" }[b.id] }[b.kind]}</b>`;
  const rwCap = b => b.kind === "chapter" ? b.ch.no + "章" : b.kind === "level" ? b.name.replace(/編? 修了$/, "") : b.kind === "day" ? "学習日" : { solve: "累計", combo: "正解", full: "チェック" }[b.id];
  function shelf(t, isNew) {
    const r = rewardsOf(t), st = storyOf(t), got = r.badges.filter(b => b.got).length;
    const cell = b => `<button class="rw ${b.kind}${b.got ? " got" : ""}${b.wait ? " wait" : ""}" data-rw="${esc(b.id)}" type="button" aria-label="${esc(b.name)}（${b.got ? "獲得済み" : b.wait ? "あとチェックだけ" : "まだ"}）"><span class="rw-m">${rwFace(b)}</span><span class="rw-c">${esc(rwCap(b))}</span>${b.got && isNew(rwKey(b, t)) ? '<i class="rw-new">NEW</i>' : b.wait ? '<i class="rw-wait">あと少し</i>' : ""}</button>`;
    const nx = r.badges.find(b => b.wait) || r.badges.filter(b => b.kind === "chapter" && !b.got).sort((a, b) => b.p - a.p)[0], np = r.people.find(p => !p.got);
    const ppl = r.people.map(p => `<button class="rw person${p.got ? " got" : ""}" data-pp="${esc(p.who)}" type="button" aria-label="${esc(castOf(st, p.who).short)}の物語（${p.got ? "読めます" : `あと${p.left}章`}）"><span class="rw-m"><img src="img/face-${esc(p.who)}.jpg" alt=""></span><span class="rw-c">${esc(castOf(st, p.who).short)}<small>${p.got ? "物語を読む" : `あと${p.left}章`}</small></span>${p.got && isNew(p.id) ? '<i class="rw-new">NEW</i>' : ""}</button>`).join("");
    return `<section class="rw-shelf" data-track="${esc(t)}"><div class="rw-head"><h3>バッジ</h3><span><b>${got}</b> / ${r.badges.length}</span></div>
      ${nx ? `<p class="rw-next">次のバッジ：<b>${esc(nx.name)}</b>${nx.wait ? "（あとは理解度チェックだけ）" : nx.left ? `（あと${nx.left}ステージとチェック）` : ""}</p>${nx.p ? `<div class="fb-bar rw-bar"><i class="ok" style="width:${nx.p}%"></i></div>` : ""}` : ""}
      <div class="rw-grid">${r.badges.filter(b => b.kind === "chapter").map(cell).join("")}</div>
      <h4>続ける・がんばる<small>学習した日：合わせて${r.days}日</small></h4><div class="rw-grid five">${r.badges.filter(b => b.kind !== "chapter").map(cell).join("")}</div>
      ${ppl ? `<h4>人物の過去の物語<small>${np ? `あと${np.left}章クリアで、${esc(castOf(st, np.who).short)}の物語が開きます` : "全員分が開きました"}</small></h4><div class="rw-grid ppl">${ppl}</div>` : ""}
      <div class="rw-info" role="status" hidden></div></section>`;
  }
  function bindShelf(box) {
    const t = box.dataset.track, r = rewardsOf(t), st = storyOf(t), info = box.querySelector(".rw-info");
    const tell = (after, html, go) => { const g = after.closest(".rw-grid"); g.after(info); info.hidden = false; info.innerHTML = html; const b = info.querySelector("button"); if (b && go) b.addEventListener("click", go); };
    box.querySelectorAll("[data-rw]").forEach(x => x.addEventListener("click", () => {
      const b = r.badges.find(v => v.id === x.dataset.rw), ch = b.ch;
      tell(x, `<b>${esc(b.name)}</b><span>${b.got ? "獲得しました" : esc(b.how)}${!b.got && b.goal > 1 ? `（いま ${b.have} / ${b.goal}）` : ""}</span>${ch ? `<button class="btn secondary" type="button">${b.wait ? "理解度チェックを受ける" : "この章を開く"}</button>` : ""}`, () => b.wait ? startCheck(ch.id) : openChapter(ch.id));
    }));
    box.querySelectorAll("[data-pp]").forEach(x => x.addEventListener("click", () => {
      const p = r.people.find(v => v.who === x.dataset.pp); if (p.got) return playPerson(st, p.who);
      tell(x, `<b>${esc(castOf(st, p.who).short)}の物語</b><span>あと${p.left}章クリアすると開きます。どの章からでも大丈夫です</span>`);
    }));
  }
  /* 結果の画面：新しく増えたバッジと物語を知らせる（章バッジは今までの表示のまま） */
  function newRewards(t, host) {
    const s = Store.load(), r = rewardsOf(t), st = storyOf(t), old = new Set(s.announced || []);
    const bs = r.badges.filter(b => b.got && b.kind !== "chapter" && !old.has(rwKey(b, t))), ps = r.people.filter(p => p.got && !old.has(p.id));
    s.announced = [...new Set([...old, ...rewardIds(t)])]; Store.save();
    const items = r.badges.filter(b => b.got && b.kind === "chapter" && !old.has(b.id)).concat(bs).map(b => ({ face: rwFace(b), img: b.kind === "chapter", top: "バッジを獲得", name: b.name }))
      .concat(ps.map(p => ({ face: `<img src="img/face-${esc(p.who)}.jpg" alt="">`, img: true, top: castOf(st, p.who).short + "の過去の物語が開きました", name: p.title })));
    if (bs.length) host.insertAdjacentHTML("beforeend", `<div class="fb good rw-got"><div class="ttl">新しいバッジ：${bs.map(b => `「${esc(b.name)}」`).join("")}</div></div>`);
    ps.forEach(p => { host.insertAdjacentHTML("beforeend", `<div class="fb good rw-got"><div class="ttl">${esc(castOf(st, p.who).short)}の過去の物語が開きました</div><button class="btn secondary" data-person="${esc(p.who)}" type="button">「${esc(p.title)}」を読む</button></div>`); });
    host.querySelectorAll("[data-person]").forEach(b => b.addEventListener("click", () => playPerson(st, b.dataset.person)));
    return items;
  }
  /* 受け取りの演出：獲得したものを1つずつ、光とともに出す。押すと次へ。戻るでも閉じる */
  function reveal(items, after) {
    const old = $("#scene-ov"); if (old) old.remove();
    const ov = el("div", "scene-ov rv-ov"); ov.id = "scene-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "獲得したもの");
    document.body.appendChild(ov); let i = 0;
    const close = byPop => { ov.remove(); document.removeEventListener("keydown", onKey); sceneClosed(byPop === true); if (byPop !== true) setTimeout(after, 400); };
    const onKey = e => { if (e.key === "Escape") close(); };
    const draw = () => {
      const x = items[i], last = i === items.length - 1;
      ov.innerHTML = `<div class="rv-box"><div class="rv-top">${esc(x.top)}</div><div class="rv-stage"><i class="rv-rays"></i><div class="rv-medal${x.img ? " img" : ""}">${x.face}</div></div><div class="rv-name">${esc(x.name)}</div>${items.length > 1 ? `<div class="rv-n">${i + 1} / ${items.length}</div>` : ""}<button class="btn block lg scene-skip rv-go" type="button">${last ? "受け取る" : "受け取って次へ"}</button></div>`;
      $(".rv-go", ov).addEventListener("click", () => { if (last) return close(); i++; draw(); });
      haptic($(".rv-go", ov)); $(".rv-go", ov).focus({ preventScroll: true }); confetti(); buzz([30, 60, 60]);
    };
    document.addEventListener("keydown", onKey); sceneOpened(close); draw();
  }
  const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { } }; // Android など、振動の命令に対応するスマホ
  /* iPhone は振動の命令に対応していない。かわりに、指がスイッチ部品に直接ふれると軽く1回震えるので、ボタンの上に見えないスイッチを重ねる（iOS 17.4〜）。
   * 対応しない端末ではボタンをそのまま返す。押したあとの処理は、切り替えが終わってから行う（途中で画面を描き直すと震えない） */
  function haptic(btn) {
    if (!("switch" in HTMLInputElement.prototype) || !(navigator.maxTouchPoints > 0)) return btn;
    const w = el("div", "hp-w"), l = el("label", "hp", '<input type="checkbox" switch tabindex="-1">'); l.setAttribute("aria-hidden", "true");
    if (btn.parentNode) btn.replaceWith(w);
    $("input", l).addEventListener("change", () => setTimeout(() => btn.click(), 0));
    w.append(btn, l); return w;
  }

  /* 検証用フック */
  window.KichoDojo = { flowTable, playProlog, playPerson, rewardsOf, seen, stagesOf: chId => stagesFlat.filter(x => x.chapter.id === chId).map(x => x.id), qField, diagQuestions, showCast, answerText, rightRaw, startReview, showMarkList, playScene, storyOf, relogin, renderMyPage, showQuestion, startStage, startDiag, startExam, startCheck, levelResult, openChapter, renderDiagram, renderHome, setCrumb, chaptersOf, trackOf, get current() { return current; }, stagesFlat, qByStage, Q };

  /* ---------- 起動 ---------- */
  $("#ver").textContent = "版 " + C.version + "・問題 " + Q.length + "問";
  const s = Store.load();
  if (s.name && s.pin && !window.KD_FORCE_LOGIN) { // KD_FORCE_LOGIN：別の会社のリンクで開いた（確かめるまで前の会社の画面を見せない）
    window.Finance.renderTrack();
    // 端末に残っているID・パスが今も通るかを確かめる（通らないまま解くと、記録が送れない）
    Sheet.restore(s.name, s.pin, s.deviceId).then(res => {
      if (res && res.error && res.error !== "offline" && res.error !== "bad user") { rejectMsg(res.error); relogin(); return; }
      if (res && res.ok && !res.new && !res.offline) Store.merge(res);
      Sheet.flush().then(renderHomeQuiet);
    });
  } else show("name");
})();
