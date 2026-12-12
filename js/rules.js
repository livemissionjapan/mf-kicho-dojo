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
  root.KDRules = { LEGACY, chapterStatus, isFinished, nextTask, label };
  if (typeof module !== "undefined") module.exports = root.KDRules;
})(typeof window !== "undefined" ? window : globalThis);
