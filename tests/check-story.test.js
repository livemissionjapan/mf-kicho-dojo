/* 章末の理解度チェックに物語（2026-12-14 石島さんの依頼）
 *  - どの章も、チェックの前にスタッフのやり取り（before）、クリアしたら成長をほめる場面（clear）がある
 *  - 吹き出しは40字以内・知っている人物だけ。clear は2人以上が話し、ほめる言葉と本人の手ごたえが入る
 *  - 初めてチェックを開くと before の場面 →「チェックを始める」で問題へ。2回目からは出ない
 *  - 初めてクリアすると clear の場面（題に「クリア」）。そのあと章の結末へつながる */
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");
const ROOT = path.join(__dirname, "..");

function data() {
  const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
  for (const f of ["data/inshoku.js", "data/inshoku-story.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx);
  return ctx.window.INSHOKU.story;
}

test("どの章にも、理解度チェックの前のやり取りと、クリアの場面がある", () => {
  const st = data(), keys = Object.keys(st.chapters);
  assert.equal(keys.length, 18);
  for (const k of keys) {
    const c = st.chapters[k].check; assert.ok(c && c.before && c.clear, k + " に check.before / check.clear がない");
    assert.ok(c.before.length >= 2, k + " before は2行以上");
    assert.ok(c.clear.length >= 3, k + " clear は3行以上");
    for (const l of c.before.concat(c.clear)) {
      assert.ok(l.who && st.cast[l.who], k + " 知らない人物：" + l.who);
      assert.ok(String(l.line).length <= 40, k + " 長すぎる：" + l.line);
    }
    assert.ok(new Set(c.clear.map(l => l.who)).size >= 2, k + " clear は2人以上が話す");
    assert.ok(c.clear[c.clear.length - 1].who === st.chapters[k].hero || c.clear.some(l => l.who === st.chapters[k].hero), k + " 主人公の手ごたえが入る");
  }
});

test("画面：初めての理解度チェックでやり取り → 問題。クリアすると、ほめる場面 → 章の結末", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url);
  await page.fill("#name-input", "hanako@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go");
  await page.waitForSelector("#track.active");
  await page.click("#go-inshoku"); await page.waitForSelector("#home.active");
  await page.evaluate(() => { localStorage.setItem("kirimori_seen_prologue", "1"); localStorage.setItem("kirimori_seen_cast", "1"); for (let n = 0; n < 5; n++) { const k = document.querySelector("#scene-ov .scene-skip, #scene-ov .cast-go"); if (!k) break; k.click(); } });

  await page.evaluate(() => window.KichoDojo.startCheck("h1"));
  await page.waitForSelector("#scene-ov .scene-lines");
  assert.match(await page.textContent("#scene-ov .scene-title"), /理解度チェック/);
  await page.click("#scene-ov .scene-skip");
  await page.waitForSelector("#stage.active"); assert.equal(await page.$("#scene-ov"), null, "問題へ進む");

  // 全問正解でクリア
  await page.evaluate(() => { const c = window.KichoDojo.current; c.correct = c.qs.length; c.i = c.qs.length - 1; c.answered = true; const nx = document.querySelector("#q-next"); nx.style.display = ""; nx.click(); });
  await page.waitForSelector("#result.active");
  await page.waitForSelector(".rv-ov"); while (await page.$(".rv-go")) await page.click(".rv-go"); // 受け取りの演出（2026-12-21）→ 仲間がほめる場面
  await page.waitForSelector("#scene-ov .scene-lines", { timeout: 20000 });
  assert.match(await page.textContent("#scene-ov .scene-title"), /クリア/);
  await page.click("#scene-ov .scene-skip");
  await page.waitForSelector("#scene-ov .scene-title", { timeout: 20000 });
  assert.match(await page.textContent("#scene-ov .scene-title"), /結末/, "そのあと章の結末");
  await page.click("#scene-ov .scene-skip");

  // 2回目は、チェックの前のやり取りは出ない
  await page.evaluate(() => window.KichoDojo.startCheck("h1"));
  await page.waitForSelector("#stage.active"); await page.waitForTimeout(300);
  assert.equal(await page.$("#scene-ov"), null, "2回目は出ない");
  assert.deepEqual(errs, []);
});

/* 2026-12-15 石島さんの依頼：章の最後のステージをクリアしたら、次の章ではなく、必ずその章の理解度チェックへ進む */
test("画面：章の最後のステージをクリアすると「次へ」は理解度チェック。チェックを通すと次の章へ", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url);
  await page.fill("#name-input", "hanako@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go");
  await page.waitForSelector("#track.active");
  await page.click("#go-inshoku"); await page.waitForSelector("#home.active");
  await page.evaluate(() => { for (const k of ["prologue", "cast", "ckb-h1"]) localStorage.setItem("kirimori_seen_" + k, "1"); for (let n = 0; n < 5; n++) { const k = document.querySelector("#scene-ov .scene-skip, #scene-ov .cast-go"); if (!k) break; k.click(); } });
  const clearStage = async id => {
    await page.evaluate(id => window.KichoDojo.startStage(id), id);
    await page.waitForSelector("#stage.active");
    await page.evaluate(() => { for (let n = 0; n < 5; n++) { const k = document.querySelector("#scene-ov .scene-skip"); if (!k) break; k.click(); } });
    await page.evaluate(() => { const c = window.KichoDojo.current; c.correct = c.qs.length; c.i = c.qs.length - 1; c.answered = true; const nx = document.querySelector("#q-next"); nx.style.display = ""; nx.click(); });
    await page.waitForSelector("#result.active");
    await page.evaluate(() => { for (let n = 0; n < 5; n++) { const k = document.querySelector("#scene-ov .scene-skip"); if (!k) break; k.click(); } });
  };
  const ids = await page.evaluate(() => window.KichoDojo.stagesOf("h1"));
  for (const id of ids) await clearStage(id);
  assert.match(await page.textContent("#r-next"), /理解度チェック/, "最後のステージのあとは理解度チェックへ");
  await page.click("#r-next");
  await page.waitForSelector("#stage.active");
  assert.equal(await page.evaluate(() => window.KichoDojo.current.kind), "check");
  assert.deepEqual(errs, []);
});
