/* 章の修了の判定（本人・管理者・販売元で同じ物差しを使う。2026-12-12 指示書 2.3）
 *  - 章末の理解度チェックがある章は、チェックに合格したら修了（ステージを先に全部クリアしただけでは未修了。チェックの先取り合格は修了）
 *  - 旧版修了：旧版で章末チェックが無かった章（第7・8・9・11・12・13章）は、チェックが本番に出た時点より前に
 *    ステージを全部クリアしていた人だけ「旧版修了」として残す。新しいチェックの合格は作らない（画面でも区別する）
 *  - 修了日は初めて修了した日。再受験しても変わらない（当月の新しい修了に数え直さない）
 * get(stageId) は { cleared: bool, clearedAt: 初めてクリアした日時(ISO) } を返す関数。
 * 社内版（GAS）にも同じファイルを読み込む。社内版には旧版の章が無いので、旧版修了は出ない。 */
(function (root) {
  const LEGACY = { chapters: ["r1", "r2", "r3", "r4", "r5", "r6"], until: "2026-12-12T08:34:06Z" }; // 章末チェックが本番に出た時刻（販売版 84e5d1a）
  const hasCheck = (ch, qCount) => !!(ch.check && (qCount == null || qCount(ch.check.id) > 0));
  /* 戻り：{ state: "done" | "legacy" | "open", at: 修了日 or "", stagesDone: クリアしたステージ数, stagesAll } */
  function chapterStatus(ch, get, qCount) {
    const g = id => get(id) || {};
    const stagesDone = ch.stages.filter(s => g(s.id).cleared).length, all = ch.stages.length;
    const base = { stagesDone, stagesAll: all };
    if (hasCheck(ch, qCount)) {
      const c = g(ch.check.id);
      if (c.cleared) return Object.assign(base, { state: "done", at: c.clearedAt || "" });
      if (LEGACY.chapters.indexOf(ch.id) >= 0 && stagesDone === all && all) {
        const ats = ch.stages.map(s => g(s.id).clearedAt || ""), last = ats.slice().sort().pop();
        if (ats.every(Boolean) && last <= LEGACY.until) return Object.assign(base, { state: "legacy", at: last });
      }
      return Object.assign(base, { state: "open", at: "" });
    }
    if (stagesDone === all && all) return Object.assign(base, { state: "done", at: ch.stages.map(s => g(s.id).clearedAt || "").sort().pop() });
    return Object.assign(base, { state: "open", at: "" });
  }
  const isFinished = st => st.state === "done" || st.state === "legacy";
  /* 次にやる課題：ステージを順に。全部クリアしていてチェックが未合格なら、章末チェック */
  function nextTask(chapters, get, qCount) {
    for (const ch of chapters) {
      const st = chapterStatus(ch, get, qCount); if (isFinished(st)) continue;
      const s = ch.stages.find(x => !(get(x.id) || {}).cleared);
      if (s) return { ch, st: s, check: false };
      if (hasCheck(ch, qCount)) return { ch, st: ch.check, check: true };
    }
    return null;
  }
  const label = st => st.state === "legacy" ? "旧版修了" : st.state === "done" ? "修了" : st.stagesDone === st.stagesAll && st.stagesAll ? "章末チェック待ち" : "受講中";
  /* ごほうび（バッジ・人物の物語。2026-12-21）
   *  - 章バッジ＝章の修了（チェックに合格）。部の修了＝その段の章を全部。学習日＝1問でも解いた日の累計（連続は数えない：シフト制で途切れるため）
   *  - がんばり：累計100問／10問連続正解／チェックで満点。つまずいた人だけ・すいすい進む人だけのものは作らない（だれでも取れる）
   * o = { chapters, levels, people, status(ch), get(stageId), days:[YYYY-MM-DD], solved:解いた問題の累計, combo:連続正解の最高 } */
  const DAY_GOALS = [3, 7, 14, 30], SOLVE_GOAL = 100, COMBO_GOAL = 10;
  const dayOf = iso => { const d = new Date(iso); return !iso || isNaN(d) ? "" : new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10); }; // 日本時間の日付
  function rewards(o) {
    const chs = o.chapters, done = chs.filter(c => isFinished(o.status(c))), days = (o.days || []).length, solved = o.solved || 0, combo = o.combo || 0, out = [];
    const checks = chs.filter(c => c.check).map(c => o.get(c.check.id)).filter(Boolean);
    const add = (kind, id, name, how, got, have, goal) => out.push({ kind, id, name, how, got, have: Math.min(have, goal), goal });
    chs.forEach(c => {
      const st = o.status(c), wait = !isFinished(st) && st.stagesAll && st.stagesDone === st.stagesAll;
      add("chapter", "ch-" + c.id, `第${c.no}章 ${c.name}`, wait ? "あとは理解度チェックに合格するだけです" : "理解度チェックに合格するともらえます", isFinished(st), isFinished(st) ? 1 : 0, 1);
      Object.assign(out[out.length - 1], { ch: c, wait: !!wait, left: st.stagesAll - st.stagesDone, p: Math.round(st.stagesDone / (st.stagesAll + 1) * 100) });
    });
    (o.levels || []).forEach(l => { const g = chs.filter(c => c.level === l.id), n = g.filter(c => done.includes(c)).length; if (g.length) add("level", "lv-" + l.id, l.name + " 修了", `${l.name}の${g.length}章を全部クリアするともらえます`, n === g.length, n, g.length); });
    DAY_GOALS.forEach(n => add("day", "day-" + n, `学習${n}日`, `1問でも解いた日が、合わせて${n}日になるともらえます（続けてでなくて大丈夫です）`, days >= n, days, n));
    add("try", "solve", `累計${SOLVE_GOAL}問`, `問題を合わせて${SOLVE_GOAL}問解くともらえます（まちがえた問題も数えます）`, solved >= SOLVE_GOAL, solved, SOLVE_GOAL);
    add("try", "combo", `${COMBO_GOAL}問連続正解`, `${COMBO_GOAL}問続けて正解するともらえます。何度でも挑戦できます`, combo >= COMBO_GOAL, combo, COMBO_GOAL);
    const full = checks.some(r => r.best >= 1 - 1e-9);
    add("try", "full", "チェック満点", "どれか1つの理解度チェックで、全問正解するともらえます", full, full ? 1 : 0, 1);
    const people = (o.people || []).map(p => Object.assign({}, p, { id: "p-" + p.who, got: done.length >= p.need, left: Math.max(0, p.need - done.length) }));
    return { badges: out, people, days, done: done.length };
  }
  root.KDRules = { LEGACY, chapterStatus, isFinished, nextTask, label, rewards, dayOf };
  if (typeof module !== "undefined") module.exports = root.KDRules;
})(typeof window !== "undefined" ? window : globalThis);
