/* 苦手克服と、物語の場面の見え方を確かめる
 *  - 「たまたま当たった」は「むずかしかった」にまとめる（知識は運を実力に数えない）
 *  - 間違えた問題とむずかしかった問題が「苦手克服」に集まり、まとめて解き直せる。2回続けて自信を持って正解したら外れる
 *  - 送る記録に、間違えた問題（W:）と、自信を持って正解した数（fields._sure）が入る
 *  - 物語の場面：絵が切れない／1.5秒ごとに自動で次のせりふが出る */
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const J = x => JSON.parse(JSON.stringify(x)); // vm の中の配列を、ふつうの配列にして比べる

function storeWith(saved) {
  const mem = {}; if (saved) mem["kicho-dojo:v2"] = JSON.stringify(saved);
  const ctx = { console, JSON, Math, Date, localStorage: { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = v; } }, crypto: { randomUUID: () => "u-" + Math.random() } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/store.js"), "utf8"), ctx);
  return ctx.Store;
}

test("この端末に保存できないとき（空き容量がない・プライベートモード）は、画面に知らせる合図を1回だけ出す", () => {
  const events = [];
  const ctx = { console, JSON, Math, Date, localStorage: { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } }, crypto: { randomUUID: () => "u-1" },
    CustomEvent: function (type) { this.type = type; }, dispatchEvent: e => events.push(e.type) };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/store.js"), "utf8"), ctx);
  ctx.Store.answered("q1", false); ctx.Store.answered("q2", false);
  assert.deepEqual(events, ["kd:save-failed"]);
  assert.equal(fs.readFileSync(path.join(ROOT, "js/app.js"), "utf8").includes('addEventListener("kd:save-failed"'), true, "画面がその合図を受けて知らせる");
});

test("前に付けた「たまたま当たった」は「むずかしかった」に入る", () => {
  const S = storeWith({ version: 2, name: "a", pin: "", deviceId: "d", stages: {}, diag: null, hard: ["q1"], lucky: ["q2", "q1"], queue: [] });
  const s = S.load();
  assert.deepEqual(J([...s.hard].sort()), ["q1", "q2"]);
  assert.deepEqual(J(s.lucky), []);
  assert.equal(S.isHard("q2"), true);
});

test("サーバーから戻すとき：L: はむずかしかった、W: は間違えた問題に入る", () => {
  const S = storeWith();
  S.merge({ stages: {}, hard: ["q1", "L:q2", "W:q3"] });
  const s = S.load();
  assert.deepEqual(J([...s.hard].sort()), ["q1", "q2"]);
  assert.deepEqual(J(s.miss), ["q3"]);
});

test("間違えると苦手に入り、2回続けて自信を持って正解すると外れる", () => {
  const S = storeWith();
  S.answered("q1", false);
  assert.deepEqual(J(S.weakList().map(x => x.id)), ["q1"]);
  S.answered("q1", true);
  assert.deepEqual(J(S.weakList().map(x => x.id)), ["q1"], "1回の正解ではまだ外れない");
  S.answered("q1", false); S.answered("q1", true);
  assert.deepEqual(J(S.weakList().map(x => x.id)), ["q1"], "間違えたら数え直し");
  S.answered("q1", true);
  assert.deepEqual(J(S.weakList()), [], "2回続けて正解で外れる");
});

test("正解しても「むずかしかった」を押したら、数え直して苦手に残る", () => {
  const S = storeWith();
  S.answered("q1", true); S.toggleHard("q1", true);
  S.answered("q1", true);
  assert.deepEqual(J(S.weakList().map(x => x.id)), ["q1"]);
  assert.deepEqual(J(S.weakList()[0].why), ["hard"]);
});

/* ---------- 画面 ---------- */
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");

test("画面：苦手克服・印・送る記録・物語の場面", { timeout: 180000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const sent = []; page.on("request", r => { if (r.method() === "POST") { try { const b = JSON.parse(r.postData() || "{}"); if (b.kind === "progress") sent.push(...b.logs); } catch (e) { } } });
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url);
  await page.fill("#name-input", "hanako@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go");
  await page.waitForSelector("#track.active");

  await t.test("物語：絵が切れず、1.5秒ごとに自動でせりふが出る", async () => {
    await page.click("#go-inshoku");
    await page.waitForSelector("#scene-ov .scene-lines .tk, #scene-ov .scene-lines .tk-narr");
    const n0 = await page.locator("#scene-ov .scene-lines > *").count();
    await page.waitForTimeout(3300);
    const n1 = await page.locator("#scene-ov .scene-lines > *").count();
    assert.ok(n1 > n0, `押さなくても次のせりふが出る（${n0}→${n1}）`);
    const fit = await page.evaluate(() => { const i = document.querySelector("#scene-ov .scene-pic"); const r = i.getBoundingClientRect(); return { fit: getComputedStyle(i).objectFit, box: r.width / r.height, img: i.naturalWidth / i.naturalHeight }; });
    assert.ok(fit.fit !== "cover" || Math.abs(fit.box - fit.img) < 0.03, `絵が上下で切れない（枠 ${fit.box.toFixed(2)}・絵 ${fit.img.toFixed(2)}・${fit.fit}）`);
    await page.click("#scene-ov .scene-skip");
  });

  await t.test("答えたあとの印は「むずかしかった」1つだけ（たまたま当たったも含む）", async () => {
    const qid = await page.evaluate(() => window.KichoDojo.Q.find(q => q.id.startsWith("qr1-") && q.type === "mc").id);
    await page.evaluate(id => window.KichoDojo.showQuestion(id), qid);
    await page.evaluate(() => { const q = window.KichoDojo.current.qs[window.KichoDojo.current.i]; const b = [...document.querySelectorAll("#q-body .choice")].find(x => Number(x.dataset.idx) === q.answer); b.click(); document.querySelector("#q-body .q-go").click(); });
    assert.equal(await page.locator("#q-fb [data-mark]").count(), 1);
    assert.equal(await page.locator("#q-fb [data-mark=lucky]").count(), 0);
    assert.match(await page.textContent("#q-fb .markbtns"), /たまたま/);
  });

  await t.test("間違えた問題が苦手克服に集まり、まとめて解き直せる。記録に W: と _sure が入る", async () => {
    await page.evaluate(() => window.KichoDojo.startStage(window.KichoDojo.stagesFlat.find(s => s.chapter.id === "r1").id));
    await page.waitForTimeout(500);
    await page.evaluate(() => { const k = document.querySelector("#scene-ov .scene-skip"); if (k) k.click(); });
    const n = await page.evaluate(() => window.KichoDojo.current.qs.length);
    const wrongId = await page.evaluate(() => window.KichoDojo.current.qs[0].id);
    for (let i = 0; i < n; i++) {
      await page.evaluate(first => {
        const c = window.KichoDojo.current, q = c.qs[c.i];
        const bs = [...document.querySelectorAll("#q-body .choice")];
        const b = first ? bs.find(x => Number(x.dataset.idx) !== q.answer) : bs.find(x => Number(x.dataset.idx) === q.answer);
        if (b) { b.click(); document.querySelector("#q-body .q-go").click(); } else { c.answered = true; }
      }, i === 0);
      if (i === 1) await page.click("#q-fb [data-mark=hard]"); // 2問目は正解したが自信がない
      await page.click("#q-next");
    }
    await page.waitForSelector("#result.active");
    await page.waitForTimeout(800);
    const log = sent.find(l => l.stage && l.stage.startsWith("r1"));
    assert.ok(log, "記録が送られている");
    assert.ok(log.hard.split(";").includes("W:" + wrongId), "間違えた問題が W: で入る");
    const f = JSON.parse(log.fields);
    assert.equal(f._sure, log.correct - 1, "自信を持って正解した数＝正解数−むずかしかった");
    // 本人の答え（どれを選んで間違えたか）が _ans に入る：間違いと印の問題だけ
    const q0 = await page.evaluate(id => { const q = window.KichoDojo.Q.find(x => x.id === id); return { choices: q.choices, answer: q.answer }; }, wrongId);
    assert.ok(f._ans && typeof f._ans[wrongId] === "string", "間違えた問題の答えが入る");
    assert.notEqual(f._ans[wrongId], q0.choices[q0.answer], "選んだ（まちがった）選択肢の文字");
    assert.ok(q0.choices.includes(f._ans[wrongId]));
    assert.equal(Object.keys(f._ans).length, 2, "間違い1問＋印1問だけ");
    // 答えの文字の決まり（管理画面と同じ）
    const t = await page.evaluate(() => { const A = window.KichoDojo.answerText; return [
      A({ type: "mc", choices: ["あ", "い"] }, 1),
      A({ type: "journal" }, { debit: "仕入", debitTax: "課税", credit: "現金", creditTax: "対象外" }),
      A({ type: "spot" }, [2, 0]),
      A({ type: "order", items: ["A", "B", "C"] }, [2, 0, 1])]; });
    assert.deepEqual(t, ["い", "借方 仕入（課税）／貸方 現金（対象外）", "1行目・3行目", "C → A → B"]);

    await page.evaluate(() => window.Finance.renderTrack());
    await page.click("#mp-weak");
    await page.waitForSelector("#hard.active");
    assert.match(await page.textContent("#hard-box"), /苦手克服/);
    assert.ok(await page.locator(`#hard-box [data-solve="${wrongId}"]`).count() === 1, "間違えた問題が一覧にある");
    await page.click("#weak-start");
    await page.waitForSelector("#stage.active");
    assert.equal(await page.evaluate(() => window.KichoDojo.current.kind), "review");
    assert.ok(await page.evaluate(() => window.KichoDojo.current.qs.length) <= 5);
    // 苦手克服の途中で「← 戻る」：章が無いので、苦手克服の一覧へ戻る（エラーにならない）
    await page.click("#st-back");
    await page.waitForSelector("#hard.active");
  });
  await t.test("実力チェック（キリモリ）：受けるたびに問題が変わる・どの分野も3問以上・30問", async () => {
    const r = await page.evaluate(() => {
      const D = window.KichoDojo, a = D.diagQuestions("inshoku", 0), b = D.diagQuestions("inshoku", 1);
      const per = qs => { const f = {}; qs.forEach(q => { const k = D.qField(q); f[k] = (f[k] || 0) + 1; }); return f; };
      const ids = new Set(a.map(q => q.id));
      const more = [2, 3, 4].map(n => D.diagQuestions("inshoku", n)).map(qs => ({ n: qs.length, f: per(qs) }));
      return { na: a.length, nb: b.length, same: b.filter(q => ids.has(q.id)).length, fa: per(a), fb: per(b), uniq: new Set(a.map(q => q.id)).size, more };
    });
    assert.equal(r.na, 30); assert.equal(r.nb, 30); assert.equal(r.uniq, 30, "同じ問題を2回出さない");
    assert.ok(r.same <= 10, `2回目と同じ問題が多すぎる：${r.same}問`);
    for (const m of r.more) assert.equal(m.n, 30);
    for (const f of [r.fa, r.fb, ...r.more.map(m => m.f)]) for (const [k, n] of Object.entries(f)) assert.ok(n >= 3, `分野 ${k} が ${n}問しかない ${JSON.stringify(f)}`);
  });
  await t.test("分野は「章の分野」にそろえる（問題ごとの分野とずれない）。点数の横に、挑戦した数と直近の点を出す", async () => {
    const r = await page.evaluate(() => {
      const D = window.KichoDojo, odd = D.Q.find(q => q.track !== "keiri" && D.stagesFlat.some(st => st.id === q.stage && st.chapter.field !== q.field));
      const st = odd && D.stagesFlat.find(x => x.id === odd.stage);
      // 同じステージを2回：1回目は全問正解、2回目は4割
      const sid = D.stagesFlat.find(x => x.chapter.id === "r1").id;
      Store.recordStage(sid, { rate: 1, sure: 1, cleared: true, weak: [], log: {} });
      Store.recordStage(sid, { rate: 0.4, sure: 0.4, cleared: false, weak: [], log: {} });
      const host = document.createElement("div"); D.renderMyPage(host);
      return { has: !!odd, f: odd && D.qField(odd), chf: st && st.chapter.field, last: Store.stage(sid).lastSure, text: host.textContent };
    });
    assert.ok(r.has, "分野のずれた問題がある前提");
    assert.equal(r.f, r.chf, "問題の分野は、その章の分野で数える");
    assert.equal(r.last, 0.4, "直近の点を残す");
    assert.match(r.text, /直近/);
    assert.match(r.text, /ステージ/);
  });
  assert.deepEqual(errs, []);
});
