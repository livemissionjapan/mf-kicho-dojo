/* キリモリ：あとから足した章（はじめて編3〜6章・店の経費・経営者編）を、物語の順（全18章）に並べ直す。
 * 章と問題の中身は data/inshoku-new-*.js。ここでは章を INSHOKU.chapters に足し、問題を window.QUESTIONS_INSHOKU_NEW_* に出す */
(function () {
  const INS = window.INSHOKU; if (!INS) return;
  const ORDER = ["h1", "h2", "h3", "h4", "h5", "h6", "r1", "r2", "r3", "r7", "r4", "r6", "r5", "m1", "m2", "m3", "m4", "m5"];
  const have = new Set(INS.chapters.map(c => c.id));
  ["L1", "L2L3A", "L3B"].forEach(k => {
    const n = window["INSHOKU_NEW_" + k]; if (!n) return;
    n.chapters.forEach(c => { if (!have.has(c.id)) { INS.chapters.push(c); have.add(c.id); } });
    window["QUESTIONS_INSHOKU_NEW_" + k] = n.questions;
  });
  const pos = id => { const i = ORDER.indexOf(id); return i < 0 ? 999 : i; };
  INS.chapters.sort((a, b) => pos(a.id) - pos(b.id));
  INS.chapters.forEach((c, i) => { c.no = i + 1; });
})();
