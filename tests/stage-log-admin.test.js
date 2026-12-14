/* ステージごとの「何回やったか・いつやったか」：管理者ページ（2026-12-14 実施者からの提案。キリモリと同じ）
 *  - 人のページのステージの四角に「◯回」
 *  - ステージを押すと「挑戦の記録（◯回）」：何回目・日時（日本時間）・正答・結果・時間を新しい順に */
const test = require("node:test"), assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");

test("管理者ページ：ステージごとに挑戦回数と、いつやったかの記録が出る", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const U = s.url + "exec", post = b => fetch(U, { method: "POST", body: JSON.stringify(b) }).then(r => r.json());
  const login = await post({ kind: "admin", op: "login", id: "admin", pass: s.tempPass });
  await post({ kind: "admin", op: "changePass", token: login.token, oldPass: s.tempPass, newPass: "TestAdmin-2026" });
  await post({ kind: "admin", op: "staffAdd", token: login.token, name: "hanako@example.com", pass: "12345678", display: "山田 花子" });
  await post({ kind: "progress", name: "hanako@example.com", pin: "12345678", logs: [
    { logId: "h1", at: "2026-12-10T00:30:00.000Z", chapter: "c1", stage: "s1-1", stageName: "x", correct: 2, total: 5, rate: 0.4, cleared: false, seconds: 120 },
    { logId: "h2", at: "2026-12-12T12:05:00.000Z", chapter: "c1", stage: "s1-1", stageName: "x", correct: 5, total: 5, rate: 1, cleared: true, seconds: 90 }] });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url + "?s=TEST#admin"); await page.waitForSelector("#adm-login");
  await page.fill("#adm-id", "admin"); await page.fill("#adm-pass", "TestAdmin-2026"); await page.click("#adm-login button[type=submit]");
  await page.waitForSelector("[data-tab]");
  await page.click("[data-tab=people]"); await page.click('#adm-body [data-person="hanako@example.com"]'); await page.waitForSelector("#pp-back");

  const dot = page.locator('[data-adm-stg="s1-1"]').first();
  assert.match(await dot.textContent(), /2回/, "四角に回数");
  await dot.click(); await page.waitForSelector(".st-hist");
  const h = await page.textContent(".st-hist");
  assert.match(h, /挑戦の記録（2回）/);
  assert.match(h, /2回目[\s\S]*2026\/12\/12 21:05[\s\S]*5\/5[\s\S]*クリア/, "日本時間");
  assert.match(h, /1回目[\s\S]*2026\/12\/10 09:30[\s\S]*2\/5/);
  assert.ok(h.indexOf("2回目") < h.indexOf("1回目"), "新しい順");
  assert.deepEqual(errs, []);
});
