const test = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { start } = require("./support/mockgas");

test("5問ずつ進み、章末の10問に合格して次の章・コース修了へ進む", { timeout: 120000 }, async t => {
  const server = await start();
  server.props.SELF_REGISTER = "1";
  let browser;
  t.after(async () => {
    try { await browser?.close(); } finally { await server.close(); }
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({ viewport: { width: 375, height: 810 } });
  await p.addLocatorHandler(p.locator(".rv-go"), async b => { while (await b.count()) await b.click(); }); // 途中でバッジ（10問連続・累計100問）を獲得すると、受け取りの画面が出る
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));

  const world = p.locator("#map .world").first();
  const rows = p.locator("#lp-units .stage:not(.check)");
  const checkRow = p.locator("#lp-units .stage.check");
  const firstChapter = ["c0-1", "c0-2", "c1-2", "c1-1"].flatMap(key =>
    ["A", "B", "C", "D"].map(phase => "u-" + key + "-" + phase));
  const checkId = "path-check-c0";
  const first = firstChapter[0];
  const nextChapter = "u-c0-3-A";
  const record = id => p.evaluate(id => Store.stage(id), id);
  const startById = id => p.evaluate(id => { KichoDojo.startStage(id); }, id);
  const next = () => p.click("#r-next");
  const openMap = async () => {
    await p.click("#chapter [data-go=home]");
    await p.waitForSelector("#home.active");
  };
  const enter = async () => {
    await p.click("#go-keiri");
    await p.click("#lp-home button");
  };
  const stage = async (id, index = 0) => {
    await p.waitForSelector("#stage.active");
    const actual = await p.evaluate(() => {
      const c = KichoDojo.current;
      return { id: c.stage.id, index: c.i, ids: c.qs.map(q => q.id) };
    });
    assert.equal(actual.id, id, "表示中のステージ");
    assert.equal(actual.index, index, id + " の再開位置");
    if (id.startsWith("path-check-")) {
      assert.equal(actual.ids.length, 10);
      assert.equal(new Set(actual.ids).size, 10, "章末で同じ問題を重複出題しない");
    } else {
      assert.deepEqual(actual.ids, [1, 2, 3, 4, 5].map(n => id + "-" + n));
    }
    return actual.ids;
  };
  // 選択肢の表示位置はランダム。問題が持つ正解番号と、ボタンの data-idx で回答する。
  const answer = (count, mistakes = []) => p.evaluate(({ count, mistakes }) => {
    for (let i = 0; i < count; i++) {
      const c = KichoDojo.current;
      if (c.done || c.answered) throw Error("次の出題に進んでいません: " + c.stage.id);
      const q = c.qs[c.i];
      const wrong = mistakes.includes(c.i);
      const idx = wrong ? (q.answer + 1) % q.choices.length : q.answer;
      document.querySelector('#q-body [data-idx="' + idx + '"]').click();
      document.querySelector('#q-body .q-go').click();
      if (!document.querySelector(wrong ? "#q-fb.bad" : "#q-fb.good")) throw Error("採点不一致: " + q.id);
      document.querySelector("#q-next").click();
    }
  }, { count, mistakes });
  const result = async (id, correct, total, attempts = 1) => {
    await p.waitForSelector("#result.active");
    const rec = await record(id);
    assert.ok(rec, id + " の成績が未保存");
    assert.equal(rec.attempts, attempts, id + " の挑戦回数");
    assert.equal(rec.cleared, correct / total >= 0.8, id + " の合否");
    assert.equal(rec.best, correct / total, id + " の最高正答率");
    assert.ok(rec.last);
    assert.equal(Boolean(rec.clearedAt), rec.cleared);
  };
  const history = async (row, attempts) => {
    assert.ok(await row.evaluate(el => el.classList.contains("done")));
    const log = await row.locator(".st-log").innerText();
    assert.match(log, new RegExp("挑戦\\s*" + attempts + "\\s*回"));
    assert.match(log, /最後\s*\d+\/\d+/);
    assert.match(log, /クリア\s*\d+\/\d+/);
  };

  await p.goto(server.url);
  await p.fill("#name-input", "path@example.com");
  await p.fill("#pin-input", "12345678");
  await p.click("#name-go");
  await p.click("#go-keiri");
  assert.equal(await p.locator("#map .world").count(), 11);
  assert.equal(await p.locator("#map .world .dot").count(), 48 * 4);
  assert.equal(await world.locator(".dot").count(), firstChapter.length);
  assert.equal(await world.locator(".dot.done").count(), 0);
  await world.click();
  await p.waitForSelector("#chapter.active");
  assert.equal(await rows.count(), firstChapter.length);
  assert.equal(await checkRow.count(), 1);
  assert.equal(await p.locator("#lp-units .stage.done").count(), 0);
  await openMap();
  await p.click("#lp-home button");
  const initialIds = await stage(first);
  const story=p.locator("#q-body .lp-situation");
  assert.match(await story.innerText(),/青葉商事に商品を納め.*翌月.*入金.*売上/);
  assert.equal(await p.locator("#q-body > .lp-situation + .lp-evidence + .lp-ask").count(),1);
  assert.match(await p.innerText("#q-body .lp-ask"),/4月10日の入金/);
  const evidence = p.locator("#q-body .lp-evidence");
  assert.ok(await evidence.isVisible());
  assert.deepEqual(await evidence.locator("dt").allTextContents(), ["3/28 仕訳帳", "4/10 普通預金", "入金明細"]);
  assert.deepEqual(await evidence.locator("dd").allTextContents(), [
    "青葉商事　売掛金／売上 55,000円", "青葉商事から55,000円入金", "3/28納品分の全額を回収"
  ]);
  assert.equal(await p.locator("#q-body [data-idx]").count(), 3);
  assert.match(await p.innerText("#q-body .stem"), /登録する仕訳/);

  // 誤答を含めた途中経過を引き継ぎ、直接のID指定でも未完了のステージから進める。
  await answer(2, [0]);
  assert.equal(await record(first), null);
  await p.reload();
  await enter();
  await stage(first, 2);
  assert.match(await story.innerText(),/北野食品/);
  for (const blocked of [firstChapter[1], checkId, "u-c8-3-C"]) {
    await startById(blocked);
    await stage(first, 2);
    assert.equal(await record(blocked), null);
  }
  await answer(3, [3]);
  await result(first, 3, 5);
  await next();
  assert.deepEqual(await stage(first), initialIds);
  await answer(5, [1]);
  await result(first, 4, 5, 2);
  await p.click("#r-chapter");
  await p.waitForSelector("#chapter.active");
  await history(rows.first(), 2);
  assert.equal(await p.locator("#lp-units .stage.done").count(), 1);
  await openMap();
  assert.equal(await world.locator(".dot.done").count(), 1);
  assert.ok(await world.locator(".dot").first().evaluate(el => el.classList.contains("done")));
  await p.click("#lp-home button");

  // 途中のステージは実際に5問ずつ解き、単元の境界と並び替え後の章内順序も検証。
  for (const id of firstChapter.slice(1)) {
    await stage(id);
    if (id === "u-c0-1-B") assert.match(await evidence.innerText(), /87,560円/);
    if (id === "u-c0-1-C") assert.equal(await p.locator("#q-body .lp-hint").count(), 0);
    await answer(5);
    await result(id, 5, 5);
    assert.doesNotMatch(await p.innerText("#r-badge"), /章クリア|コース修了/);
    await next();
  }
  await stage(checkId);
  assert.ok(await story.isVisible());
  assert.ok(await p.locator("#q-body .lp-ask").isVisible());
  const checkStems = await p.evaluate(() => KichoDojo.current.qs.map(q => q.stem));
  const chapterStems = await p.evaluate(ids => ids.flatMap(id => KichoDojo.qByStage[id].map(q => q.stem)), firstChapter);
  assert.equal(new Set(chapterStems).size, 80);
  assert.ok(checkStems.every(stem => chapterStems.includes(stem)), "章末はこの章の80問から出題");
  await startById(nextChapter);
  await stage(checkId);
  await answer(10, [1, 4, 7]);
  await result(checkId, 7, 10);
  assert.doesNotMatch(await p.innerText("#r-badge"), /章クリア|コース修了/);
  await p.click("#r-chapter");
  await p.waitForSelector("#chapter.active");
  assert.equal(await p.locator("#lp-units .stage.done:not(.check)").count(), 16);
  assert.equal(await p.locator("#lp-units .stage.check.done").count(), 0);
  assert.match(await checkRow.locator(".st-log").innerText(), /挑戦\s*1\s*回/);
  await openMap();
  assert.equal(await world.locator(".dot.done").count(), 16);
  assert.equal(await world.evaluate(el => el.classList.contains("done")), false);
  await p.click("#lp-home button");
  await stage(checkId);
  await answer(10, [0, 9]);
  await result(checkId, 8, 10, 2);
  assert.match(await p.innerText("#r-badge"), /章クリア|バッジ/);
  await next();
  await stage(nextChapter);
  assert.equal(await p.locator("#q-body > .lp-situation + .lp-scene + .lp-ask").count(),1);
  await p.evaluate(() => KichoDojo.openChapter("c0"));
  await history(checkRow, 2);
  await openMap();
  assert.ok(await world.evaluate(el => el.classList.contains("done")));
  assert.equal(await p.locator("#map .world.done").count(), 1);

  // 発展問題の誤答から関連図解へ戻っても、標準ルートの進行位置は変わらない。
  await startById("s0-4-2");
  await answer(5, [3]);
  await p.waitForSelector("#result.active");
  await p.click("#r-weak button");
  assert.equal(await p.locator("#lp-units details[open]").count(), 1);
  await startById("u-c8-3-A");
  await stage(nextChapter);

  // 財務だけは最終ステージ直前の状態を用意し、最後の5問と章末10問を画面から解く。
  const last = await p.evaluate(() => {
    const chapters = ZAIMU.chapters;
    const path = chapters.flatMap(ch => [...LearningPath.list(ch), LearningPath.check(ch)]);
    const t = new Date().toISOString();
    for (const st of path.slice(0, -2)) {
      Store.load().stages[st.id] = { cleared:true, attempts:1, best:1, bestSure:1, last:t, clearedAt:t, weak:[] };
    }
    Store.save();
    return path.slice(-2).map(st => st.id);
  });
  await startById(last[0]);
  await stage(last[0]);
  await answer(5);
  await result(last[0], 5, 5);
  assert.doesNotMatch(await p.innerText("#r-badge"), /コース修了/);
  await next();
  await stage(last[1]);
  await answer(10, [0, 5]);
  await result(last[1], 8, 10);
  assert.match(await p.innerText("#r-badge"), /コース修了/);
  await next();
  await p.waitForSelector("#home.active");
  assert.match(await p.innerText("#lp-home"), /コース修了/);
  assert.equal(await p.locator("#map .world.done").count(), 4);
  assert.equal(await p.locator("#map .world .dot.done").count(), 12 * 4);
  assert.deepEqual(errors, []);
});
