/* 管理者ページの「戻る」：必ず1つ前に見ていた画面へ（2026-12-13 石島さん指示）
 * 以前は、フッターの「管理者ページ」でアプリの画面が履歴から上書きされ、戻るでサイトの外まで出ていた。タブ・人ごとも積まれていなかった */
const test = require("node:test"), assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");

test("ブラウザの戻るで、1つ前に戻る（アプリ⇄管理者ページ・タブ・人ごと・パスワード変更）", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const U = s.url + "exec", post = b => fetch(U, { method: "POST", body: JSON.stringify(b) }).then(r => r.json());
  const login = await post({ kind: "admin", op: "login", id: "admin", pass: s.tempPass });
  await post({ kind: "admin", op: "changePass", token: login.token, oldPass: s.tempPass, newPass: "TestAdmin-2026" });
  await post({ kind: "admin", op: "staffAdd", token: login.token, name: "hanako@example.com", pass: "12345678", display: "山田 花子" });
  await post({ kind: "progress", name: "hanako@example.com", pin: "12345678", logs: [{ logId: "h1", at: new Date().toISOString(), chapter: "c1", stage: "s1-1", stageName: "x", correct: 4, total: 5, rate: 0.8, cleared: true, seconds: 30 }] });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message));
  const view = () => page.evaluate(() => (document.querySelector(".view.active") || {}).id);
  const onTab = () => page.$eval(".adm-tabs .on", e => e.dataset.tab);
  const back = async () => { await page.goBack(); await page.waitForTimeout(300); };

  await page.goto("about:blank"); // その前に見ていたページ（ここへ出てしまうのが不具合）
  await page.goto(s.url + "?s=TEST");
  await page.fill("#name-input", "hanako@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go");
  await page.waitForSelector("#track.active");
  await page.click("#go-keiri"); await page.waitForSelector("#home.active");
  // アプリ → 管理者ページ（ログイン）→ 戻る → アプリ
  await page.click("#admin-open"); await page.waitForSelector("#adm-login");
  await back(); assert.equal(await view(), "home", "アプリの画面に戻る"); assert.ok(page.url().startsWith(s.url), "サイトの外へ出ない");
  // ログイン → タブ → 人 → 戻るで1つずつ
  await page.click("#admin-open"); await page.waitForSelector("#adm-login");
  await page.fill("#adm-id", "admin"); await page.fill("#adm-pass", "TestAdmin-2026"); await page.click("#adm-login button[type=submit]");
  await page.waitForSelector("[data-tab]");
  await page.click("[data-tab=people]"); await page.click('#adm-body [data-person="hanako@example.com"]'); await page.waitForSelector("#pp-back");
  await page.click("[data-tab=staff]");
  await back(); assert.ok(await page.$("#pp-back"), "人のページに戻る");
  await back(); assert.equal(await onTab(), "people"); assert.equal(await page.$("#pp-back"), null);
  await back(); assert.equal(await onTab(), "overview");
  // 設定 → パスワード変更 → 戻る → 設定
  await page.click("[data-tab=settings]"); await page.click("#ad-mine"); await page.waitForSelector("#adm-cp");
  await back(); assert.equal(await page.$("#adm-cp"), null); assert.equal(await onTab(), "settings");
  // 「アプリへ戻る」→ 戻る → 管理者ページ
  await page.click("#adm-leave"); await page.waitForTimeout(300); assert.notEqual(await view(), "admin");
  await back(); await page.waitForSelector("[data-tab]"); assert.equal(await onTab(), "settings", "アプリから戻るで管理者ページへ");
  // さかのぼると、ログイン画面は飛ばしてアプリの画面へ
  await back(); assert.equal(await onTab(), "overview");
  await back(); assert.equal(await page.$("#adm-login"), null, "ログイン中はログイン画面を飛ばす"); assert.equal(await view(), "home");
  // ログアウトしたあと戻っても、中は見えない
  await page.click("#admin-open"); await page.waitForSelector("[data-tab]");
  await page.click("[data-tab=people]"); await page.click("#adm-out"); await page.waitForSelector("#adm-login");
  await back(); assert.ok(await page.$("#adm-login"), "ログイン画面のまま"); assert.equal(await page.$("[data-tab]"), null);
  assert.deepEqual(errs, []);
});
