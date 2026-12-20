/* はじめに（物語）と登場人物の紹介（2026-12-12 石島さんの依頼）
 *  - はじめにの物語は、場面が3つ（絵が変わる）・10行以内で約15秒。なくなったラーメン屋の話から始まる（人物ごとの話は people へ。2026-12-21）。吹き出しは40字以内、地の文は60字以内
 *  - 初めてログインしたら：はじめにの物語 → 登場人物の紹介（6人）→「学びをはじめる」。2回目からは出ない
 *  - いつでも見返せる：章の一覧の上に、大きなボタン「マル食堂について知る」
 *  - 答えたあとのひとこと（LINE風の吹き出し）は、色のついた背景が顔のアイコンまで包む */
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");
const ROOT = path.join(__dirname, "..");

function story() {
  const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
  for (const f of ["data/inshoku.js", "data/inshoku-story.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx);
  return ctx.window.INSHOKU.story;
}

test("はじめにの物語：場面3つ・10行以内・字数の決まりを守る。人物には大切にしていることと物語での役がある", () => {
  const st = story(), lines = st.prologue.filter(l => l.line);
  assert.ok(lines.length <= 10, `長くしない（1.5秒ごとに出るので約15秒まで）：${lines.length}行`);
  assert.ok(st.prologue.filter(l => l.img).length >= 2, "途中で絵が変わる（場面が3つ）");
  assert.equal(st.prologue[0].who, "koharu", "主人公のこはるが最初に話す");
  assert.ok(lines.slice(0, 8).some(l => /ソウルフード/.test(l.line)), "冒頭で、なくなった町の味（ソウルフード）を語る");
  for (const l of lines) assert.ok(String(l.line).length <= (l.who ? 40 : 60), `長すぎる：${l.line}`);
  for (const l of st.prologue.filter(l => l.who)) assert.ok(st.cast[l.who], "知らない人物：" + l.who);
  for (const [id, c] of Object.entries(st.cast)) { assert.ok(c.motto, id + " の大切にしていること"); assert.ok(c.part, id + " の物語での役"); }
  for (const id of [st.prologueImg].concat(st.prologue.filter(l => l.img).map(l => l.img), Object.keys(st.cast).map(id => "cast-" + id)))
    assert.ok(fs.existsSync(path.join(ROOT, "img", id + ".jpg")), "絵がない：" + id);
});

test("初めてのログイン：物語 → 登場人物 → 学びをはじめる。「マル食堂について知る」でいつでも見返せる。答えたあとの吹き出しは背景が顔まで包む", { timeout: 120000 }, async t => {
  const s = await start(); s.props.SELF_REGISTER = "1";
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
  t.after(async () => { await browser.close(); await s.close(); });
  const page = await browser.newPage({ viewport: { width: 375, height: 667 } });
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(s.url);
  await page.fill("#name-input", "hanako@example.com"); await page.fill("#pin-input", "12345678"); await page.click("#name-go");
  await page.waitForSelector("#track.active");
  await page.click("#go-inshoku");
  await page.waitForSelector("#scene-ov .scene-lines");

  await t.test("物語を飛ばすと、登場人物の紹介が出る（6人・絵と顔・大切にしていること）", async () => {
    await page.click("#scene-ov .scene-skip");
    await page.waitForSelector("#scene-ov.cast-ov");
    assert.equal(await page.locator("#scene-ov .cast-card").count(), 6);
    assert.equal(await page.locator("#scene-ov .cast-card img.cast-body").count(), 6, "全身の絵");
    assert.match(await page.textContent("#scene-ov .cast-card"), /大切にしていること/);
    assert.match(await page.textContent("#scene-ov .cast-go"), /学びをはじめる/);
    await page.click("#scene-ov .cast-go");
    assert.equal(await page.$("#scene-ov"), null, "閉じる");
  });

  await t.test("2回目は出ない。「マル食堂について知る」は大きなボタンで、紹介と物語をもう一度見られる", async () => {
    await page.click("#crumb .crumb-link"); await page.waitForSelector("#track.active");
    await page.click("#go-inshoku"); await page.waitForSelector("#home.active"); await page.waitForTimeout(500);
    assert.equal(await page.$("#scene-ov"), null, "2回目は自動で出ない");
    const b = page.locator("#sc-about");
    assert.match(await b.textContent(), /マル食堂について知る/);
    const box = await b.boundingBox();
    assert.ok(box.height >= 48 && box.width >= 300, `大きく見やすい（${Math.round(box.width)}×${Math.round(box.height)}）`);
    await b.click(); await page.waitForSelector("#scene-ov.cast-ov");
    await page.click("#scene-ov .cast-story"); await page.waitForSelector("#scene-ov .scene-lines");
    assert.equal(await page.$("#scene-ov.cast-ov"), null, "物語に切りかわる");
    await page.click("#scene-ov .scene-skip");
  });

  await t.test("答えたあとのひとこと：色のついた背景が、顔のアイコンまで包む", async () => {
    if (await page.$("#scene-ov")) await page.evaluate(() => { for (let n = 0; n < 5; n++) { const k = document.querySelector("#scene-ov .scene-skip"); if (!k) break; k.click(); } });
    await page.evaluate(() => { const q = window.KichoDojo.Q.find(x => x.voice && x.voice.line && x.stage && /^h1-/.test(x.stage)); window.KichoDojo.startStage(q.stage); });
    await page.waitForSelector("#stage.active");
    await page.evaluate(() => { for (let n = 0; n < 5; n++) { const k = document.querySelector("#scene-ov .scene-skip"); if (!k) break; k.click(); } });
    for (let n = 0; n < 6; n++) {
      await page.click("#q-body .choice, #q-body .chip, #q-body tr.pick, #q-body .oitem").catch(() => { });
      await page.evaluate(() => { const b = [...document.querySelectorAll("#q-body .btn")].find(x => !x.disabled); if (b) b.click(); });
      if (await page.$("#q-fb .talk .tk")) break;
      await page.evaluate(() => { const nx = document.querySelector("#q-next"); if (nx && nx.style.display !== "none") nx.click(); });
    }
    const r = await page.evaluate(() => {
      const talk = document.querySelector("#q-fb .talk"), face = talk.querySelector(".tk-face");
      const a = talk.getBoundingClientRect(), f = face.getBoundingClientRect(), bg = getComputedStyle(talk).backgroundColor;
      return { bg, inside: f.left >= a.left + 4 && f.top >= a.top + 4 && f.bottom <= a.bottom - 4 };
    });
    assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(r.bg), "ひとことの背景に色がある：" + r.bg);
    assert.ok(r.inside, "背景が顔のアイコンを包む");
  });
  assert.deepEqual(errs, []);
});
