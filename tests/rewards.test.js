/* ごほうび（2026-12-21 の依頼）：バッジ28個・人物6人の過去の物語・学習日の累計
 *  - 章バッジは理解度チェックに合格した章だけ。ステージを全部終えただけでは「あと少し」
 *  - 学習日は累計（連続は数えない）。開いただけ・ログインしただけでは増えず、1問答えた日を数える
 *  - 3章クリアするごとに、どの章からでも、人物の物語が1人分開く */
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");
const ROOT = path.join(__dirname, ".."), R = require("../js/rules.js");
const story = () => { const c = { window: {} }; c.window.window = c.window; vm.createContext(c); for (const f of ["data/inshoku.js", "data/inshoku-story.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), c); return c.window.INSHOKU.story; };
const LV = ["l1", "l2", "l3"], chs = Array.from({ length: 18 }, (_, i) => ({ id: "c" + i, no: i + 1, name: "章" + (i + 1), level: LV[Math.floor(i / 6)], stages: [{ id: "c" + i + "-1" }], check: { id: "c" + i + "-check" } }));
const calc = (st, o = {}) => R.rewards(Object.assign({ chapters: chs, levels: LV.map(id => ({ id, name: id })), people: story().people, get: id => st[id] || null, status: c => R.chapterStatus(c, id => st[id]), days: [], wts: {} }, o));
const got = r => r.badges.filter(b => b.got).map(b => b.id);

test("判定：全部で28個。チェックに合格した章だけがバッジになる。部の修了・満点・100問・10連続・学習日", () => {
  assert.equal(calc({}).badges.length, 28); assert.deepEqual(got(calc({})), []);
  const w = calc({ "c0-1": { cleared: true } }); assert.deepEqual(got(w), [], "ステージだけでは、もらえない"); assert.equal(w.badges[0].wait, true, "あとチェックだけ、と分かる");
  assert.deepEqual(got(calc({ "c4-check": { cleared: true, best: .8 } })), ["ch-c4"], "途中の章からでも、もらえる");
  const l1 = {}; for (let i = 0; i < 6; i++) l1[`c${i}-check`] = { cleared: true, best: .9 };
  assert.ok(got(calc(l1)).includes("lv-l1")); assert.ok(!got(calc(l1)).includes("lv-l2"));
  assert.ok(got(calc({ "c0-check": { cleared: true, best: 1 } })).includes("full"));
  assert.ok(!got(calc({ "c0-1": { cleared: true, best: 1 } })).includes("full"), "ステージの満点は数えない");
  assert.deepEqual([99, 100].map(n => got(calc({}, { solved: n })).includes("solve")), [false, true]); assert.deepEqual([9, 10].map(n => got(calc({}, { combo: n })).includes("combo")), [false, true]);
  const d = n => Array.from({ length: n }, (_, i) => "d" + i);
  assert.deepEqual(got(calc({}, { days: d(2) })), []); assert.deepEqual(got(calc({}, { days: d(7) })), ["day-3", "day-7"]);
  assert.equal(R.dayOf("2026-12-20T15:30:00Z"), "2026-12-21", "日本時間の日付"); assert.equal(R.dayOf(""), "");
});

test("人物の物語：3章ごとに1人。どの3章でも開く。字数・絵・人物の決まりを守る", () => {
  const st = story(), open = n => { const s = {}; for (let i = 0; i < n; i++) s[`c${17 - i}-check`] = { cleared: true, best: .8 }; return calc(s).people.filter(p => p.got).length; };
  assert.deepEqual([0, 2, 3, 5, 6, 18].map(open), [0, 0, 1, 1, 2, 6]);
  assert.equal(st.people.map(p => p.who).sort().join(), Object.keys(st.cast).sort().join(), "6人全員にある");
  for (const p of st.people) for (const l of p.lines.concat({ img: p.img })) {
    if (l.img) assert.ok(fs.existsSync(path.join(ROOT, "img", l.img + ".jpg")), "絵がない：" + l.img);
    if (l.line) assert.ok(l.line.length <= (l.who ? 40 : 60), "長すぎる：" + l.line);
    if (l.who) assert.ok(st.cast[l.who], "知らない人物：" + l.who);
  }
});

test("画面：マイページの棚・鍵のかかった物語・章クリアでの解放・解いた日だけ数える", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  let browser; t.after(async () => { if (browser) await browser.close(); await s.close(); }); browser = await chromium.launch({ channel: "chrome", headless: true }); // 起動に失敗してもサーバーは閉じる（閉じないとテストが終わらない）
  const page = await browser.newPage({ viewport: { width: 375, height: 700 } }), errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url); await page.evaluate(() => ["prologue", "cast"].forEach(k => localStorage.setItem("kirimori_seen_" + k, "1")));
  await page.fill("#name-input", "saburo@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go"); await page.waitForSelector("#track.active");
  const days = () => page.evaluate(() => window.Store.load().days.length), box = '.rw-shelf[data-track="inshoku"]';
  assert.equal(await page.locator(box + " [data-rw]").count(), 28); assert.equal(await page.locator(box + " .rw.got").count(), 0); assert.equal(await days(), 0, "開いただけでは増えない");
  // 2章クリア済み＋3章目のチェックに合格 → こはるの物語が開く（実際に最後まで解く）
  await page.evaluate(() => { const K = window.KichoDojo, c = K.chaptersOf("inshoku"), st = window.Store.load(), at = new Date().toISOString(); [c[0], c[1]].forEach(x => { st.stages[x.check.id] = { best: .8, attempts: 1, cleared: true, clearedAt: at, last: at }; }); st.solved = 99; st.combo = st.comboBest = 9; window.Store.save(); window.Finance.renderTrack(); });
  assert.equal(await page.locator(box + " .rw.chapter.got").count(), 2);
  await page.evaluate(() => document.querySelectorAll(".rw-fold").forEach(d => d.open = true));
  await page.click(box + ' [data-pp="koharu"]'); assert.match(await page.textContent(box + " .rw-info"), /あと1章/); assert.equal(await page.$("#scene-ov"), null, "まだ読めない");
  await page.evaluate(() => { const K = window.KichoDojo, c = K.chaptersOf("inshoku")[4]; localStorage.setItem("kirimori_seen_ckb-" + c.id, "1"); K.startCheck(c.id, true); });
  await page.waitForSelector("#stage.active");
  await page.evaluate(() => { const c = window.KichoDojo.current; window.Store.answered(c.qs[0].id, true); c.i = c.qs.length - 1; c.correct = c.qs.length; c.answered = true; const n = document.querySelector("#q-next"); n.style.display = ""; n.click(); });
  await page.waitForSelector("#result.active");
  const won = await page.textContent("#r-badge"); assert.match(won, /第5章.*バッジを獲得/s); assert.match(won, /チェック満点/); assert.match(won, /累計100問/); assert.match(won, /10問連続正解/); assert.match(won, /こはるの過去の物語が開きました/);
  assert.equal(await days(), 1, "1問答えた日を数える");
  // 受け取りの演出：章バッジ・100問・10連続・満点・こはるの物語を、1つずつ受け取る → そのあと仲間の場面
  await page.waitForSelector(".rv-ov"); assert.match(await page.textContent(".rv-n"), /1 \/ 5/);
  for (let i = 0; i < 5; i++) await page.click(".rv-go"); assert.equal(await page.$(".rv-ov"), null);
  await page.waitForSelector("#scene-ov .scene-lines"); for (let i = 0; i < 4; i++) { await page.evaluate(() => { const k = document.querySelector("#scene-ov .scene-skip"); if (k) k.click(); }); await page.waitForTimeout(700); }
  await page.click('#r-badge [data-person="koharu"]'); await page.waitForSelector("#scene-ov"); assert.match(await page.textContent("#scene-ov .scene-title"), /なくなったラーメン屋/); await page.click("#scene-ov .scene-skip");
  // 次の記録に解いた日が乗る。マイページの棚にも出て、物語を読み返せる
  assert.deepEqual(await page.evaluate(() => window.Store.load().ddelta), [], "解いた日は記録に乗せて送った");
  await page.waitForTimeout(500); await page.evaluate(() => { window.Finance.renderTrack(); document.querySelectorAll(".rw-fold").forEach(d => d.open = true); });
  assert.equal(await page.locator(box + ' .rw.person.got').count(), 1); await page.click(box + ' [data-pp="koharu"]'); await page.waitForSelector("#scene-ov");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "横にはみ出さない"); assert.deepEqual(errs, []);
});

test("コンボ：続けて正解すると数が増え、まちがえると0に戻る。最高は残り、記録に乗せて送る", { timeout: 60000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  let browser; t.after(async () => { if (browser) await browser.close(); await s.close(); }); browser = await chromium.launch({ channel: "chrome", headless: true }); // 起動に失敗してもサーバーは閉じる（閉じないとテストが終わらない）
  const page = await browser.newPage(); await page.goto(s.url); await page.evaluate(() => ["prologue", "cast"].forEach(k => localStorage.setItem("kirimori_seen_" + k, "1")));
  await page.fill("#name-input", "shiro@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go"); await page.waitForSelector("#track.active");
  const ans = ok => page.evaluate(ok => { const K = window.KichoDojo, q = K.Q.find(x => x.id.startsWith("qr1-") && x.type === "mc"); K.showQuestion(q.id); const b = [...document.querySelectorAll("#q-body .choice")].find(x => (Number(x.dataset.idx) === q.answer) === ok); b.click(); document.querySelector("#q-body .q-go").click(); const c = document.querySelector("#q-fb .combo"); return c ? c.textContent : ""; }, ok);
  assert.deepEqual([await ans(true), await ans(true), await ans(true)], ["", "2問連続", "3問連続！"]); assert.equal(await ans(false), "", "責める表示は出さない"); assert.equal(await ans(true), "");
  const st = await page.evaluate(() => { const S = window.Store, s = S.load(); S.queueLog({ logId: "x", fields: "{}" }); return { combo: s.combo, best: s.comboBest, solved: s.solved, f: JSON.parse(s.queue[s.queue.length - 1].fields) }; });
  assert.equal(st.combo, 1); assert.equal(st.best, 3); assert.equal(st.solved, 5); assert.equal(st.f._c, 3); assert.equal(st.f._d.length, 1);
});

test("iPhone の振動：正解の答えのときだけ、見えないスイッチが回答ボタンに重なる。1回のタップで1回だけ答える。受け取るボタンも同じ", { timeout: 60000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  let browser; t.after(async () => { if (browser) await browser.close(); await s.close(); }); browser = await chromium.launch({ channel: "chrome", headless: true }); // 起動に失敗してもサーバーは閉じる（閉じないとテストが終わらない）
  const page = await browser.newPage({ viewport: { width: 375, height: 760 }, hasTouch: true, isMobile: true }), errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.addInitScript(() => { Object.defineProperty(HTMLInputElement.prototype, "switch", { value: false, configurable: true }); ["prologue", "cast"].forEach(k => localStorage.setItem("kirimori_seen_" + k, "1")); });
  await page.goto(s.url); await page.fill("#name-input", "goro@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go"); await page.waitForSelector("#track.active");
  const pick = ok => page.evaluate(ok => { const K = window.KichoDojo, q = K.Q.find(x => x.id.startsWith("qr1-") && x.type === "mc"); K.showQuestion(q.id); [...document.querySelectorAll("#q-body .choice")].find(x => (Number(x.dataset.idx) === q.answer) === ok).click(); }, ok);
  const tap = async () => { await page.locator(".q-go").scrollIntoViewIfNeeded(); const b = await page.locator(".q-go").boundingBox(), x = b.x + b.width / 4, y = b.y + b.height / 2; const on = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest(".hp"), [x, y]); await page.touchscreen.tap(x, y); await page.waitForSelector("#q-fb .ttl"); return on; };
  await pick(true); assert.equal(await tap(), true, "正解：スイッチの上をさわる"); assert.equal(await page.evaluate(() => window.Store.load().solved), 1, "1回だけ答える");
  await pick(false); assert.equal(await tap(), false, "不正解：震えない"); assert.equal(await page.evaluate(() => window.Store.load().solved), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(errs, []);
});
