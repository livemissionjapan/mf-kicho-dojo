/* 「次の問題へ」を押したら、次の問題の頭が画面に入る（スマホで、前の問題の下のほうが見えたままになっていた。2026-12-24）
 * あわせて、解説の「計算の順番」と「用語のひとこと」が出ることを確かめる */
const test = require("node:test"), assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");

test("次の問題へ：問題の頭が見える／計算の順番・用語のひとこと", { timeout: 120000 }, async t => {
  const s = await start(), browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(async () => { await browser.close(); await s.close(); });
  for (const width of [320, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 667 } }); await page.goto(s.url);
    const answer = () => page.evaluate(() => { document.querySelector("#q-body .choice").click(); document.querySelector("#q-body .q-go").click(); });
    await page.evaluate(() => { const K = KichoDojo; K.showQuestion("qr2-4-a"); K.current.qs = K.Q.filter(q => q.stage === "r2-4" && q.type === "mc"); K.current.i = 0; });
    for (let k = 0; k < 2; k++) {
      await answer(); await page.locator("#q-next").scrollIntoViewIfNeeded(); await page.click("#q-next"); await page.waitForTimeout(200);
      const m = await page.evaluate(() => ({ top: document.querySelector("#q-meta").getBoundingClientRect().top, head: document.querySelector("header.top").getBoundingClientRect().bottom }));
      assert.ok(m.top >= m.head - 1 && m.top < 200, `幅${width} ${k + 2}問目の頭：${JSON.stringify(m)}`);
    }
    for (const [id, steps, term] of [["qr2-4-a", 2, 0], ["qr2-check-g", 3, 0], ["qr2-check-h", 4, 1], ["qm2-2-c", 3, 0], ["qr1-3-b", 0, 1], ["qh1-2-a", 0, 0]]) {
      await page.evaluate(id => KichoDojo.showQuestion(id), id);
      assert.equal(await page.locator("#q-body .calc-term").count(), term, id + " 問題文の用語");
      await answer(); assert.equal(await page.locator("#q-fb .calc li").count(), steps, id); if (id === "qh1-2-a") assert.match(await page.textContent("#q-fb .calc-term"), /仕入れと材料費/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".calc-bar i")].every(e => e.scrollWidth <= e.clientWidth + 1)), `はみ出さない：${id} 幅${width}`);
    }
    await page.close();
  }
});
