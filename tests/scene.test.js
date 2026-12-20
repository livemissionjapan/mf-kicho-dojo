/* 物語の場面の見せ方（LINE・メッセンジャーのような会話）
 *  - 最初のせりふは約1秒で出る（始まったと分かる）。そのあとは1.5秒ごと
 *  - せりふが続くあいだは「…」が動く（入力中の表示）
 *  - いちばん新しいせりふが見えるよう、自動で下までスクロールする
 *  - 名前は吹き出しの外（上）。吹き出しのしっぽは顔の側から出る */
const test = require("node:test"), assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");

test("物語の場面：会話の見せ方", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.addInitScript(() => { // せりふが出た時刻を記録する
    window.__t = []; window.__open = 0;
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.id === "scene-ov") window.__open = performance.now(); if (n.matches && n.matches(".scene-lines > .tk, .scene-lines > .tk-narr")) window.__t.push(performance.now()); }))).observe(document, { childList: true, subtree: true });
  });
  await page.goto(s.url);
  await page.fill("#name-input", "hanako@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go");
  await page.waitForSelector("#track.active");
  await page.click("#go-inshoku");
  await page.waitForSelector("#scene-ov");
  const lines = () => page.locator("#scene-ov .scene-lines > :not(.scene-typing)").count();

  await t.test("開いた直後は「…」が動き、最初のせりふは約1秒で出る", async () => {
    assert.equal(await lines(), 0, "開いた瞬間はまだ出さない（入力中の表示だけ）");
    assert.ok(await page.locator("#scene-ov .scene-typing").isVisible(), "入力中の「…」が出る");
    const anim = await page.evaluate(() => getComputedStyle(document.querySelector("#scene-ov .scene-typing i")).animationName);
    assert.notEqual(anim, "none", "「…」が動いている");
    await page.waitForFunction(() => window.__t.length >= 1, null, { timeout: 5000 });
    const first = await page.evaluate(() => window.__t[0] - window.__open);
    assert.ok(first >= 900 && first < 1400, `約1秒で最初のせりふ（${Math.round(first)}ミリ秒）`);
    assert.ok(await page.locator("#scene-ov .scene-typing").isVisible(), "続きがあるあいだは「…」が出ている");
  });

  await t.test("そのあとのせりふは、長さに関係なく1.5秒ごとに出る", async () => {
    await page.waitForFunction(() => window.__t.length >= 4, null, { timeout: 15000 });
    const gaps = await page.evaluate(() => window.__t.slice(1, 4).map((x, i) => Math.round(x - window.__t[i])));
    assert.ok(gaps.every(g => g >= 1400 && g < 1900), `間隔（ミリ秒）：${gaps}`);
  });

  await t.test("名前は吹き出しの外、しっぽは顔の側", async () => {
    await page.waitForSelector("#scene-ov .tk");
    const r = await page.evaluate(() => {
      const tk = document.querySelector("#scene-ov .tk"), name = tk.querySelector(".tk-name"), body = tk.querySelector(".tk-body"), face = tk.querySelector(".tk-face");
      const tail = getComputedStyle(body, "::before");
      return { nameInBubble: body.contains(name), nameAbove: name.getBoundingClientRect().bottom <= body.getBoundingClientRect().top + 1, tail: tail.content, tailLeft: parseFloat(tail.left), faceRight: face.getBoundingClientRect().right <= body.getBoundingClientRect().left };
    });
    assert.equal(r.nameInBubble, false, "名前が吹き出しの中にない");
    assert.ok(r.nameAbove, "名前は吹き出しの上");
    assert.notEqual(r.tail, "none", "しっぽがある");
    assert.ok(r.tailLeft < 0 && r.faceRight, "しっぽは左（顔の側）に出る");
  });

  await t.test("せりふが増えると、いちばん新しいせりふまで自動でスクロールする", async () => {
    await page.waitForFunction(() => document.querySelectorAll("#scene-ov .scene-lines > :not(.scene-typing)").length >= 4, null, { timeout: 15000 });
    await page.waitForTimeout(700);
    const v = await page.evaluate(() => {
      const box = document.querySelector("#scene-ov .scene-box"), items = [...document.querySelectorAll("#scene-ov .scene-lines > :not(.scene-typing)")], last = items[items.length - 1];
      const b = box.getBoundingClientRect(), r = last.getBoundingClientRect(), nx = document.querySelector("#scene-ov .scene-next").getBoundingClientRect();
      return { overflow: box.scrollHeight > box.clientHeight, lastBottom: r.bottom, visibleBottom: Math.min(b.bottom, nx.top) };
    });
    assert.ok(v.overflow, "（確認の前提）場面の箱からはみ出すほどせりふがある");
    assert.ok(v.lastBottom <= v.visibleBottom + 2, `いちばん新しいせりふが見えている（下端 ${Math.round(v.lastBottom)} / 見える下端 ${Math.round(v.visibleBottom)}）`);
  });
  assert.deepEqual(errs, []);
});
