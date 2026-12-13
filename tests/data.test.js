/* 問題データの検査：形が正しいか・答えが成り立つか・「微妙な問題」の典型を機械で拾う */
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("./support/load");
const D = load();
const { Q, stages, checks, fields } = D;
const stageIds = new Set(stages.map(s => s.id).concat(["diag", "exam"], checks.map(c => c.id)));
const fieldIds = new Set(fields.map(f => f.id));
const bad = (list, msg) => assert.equal(list.length, 0, `${msg}\n  ${list.slice(0, 40).join("\n  ")}${list.length > 40 ? `\n  …ほか${list.length - 40}件` : ""}`);
const norm = s => String(s).replace(/\s+/g, "").replace(/[（）()]/g, "");

test("ID が重複していない", () => {
  const seen = {}, dup = [];
  for (const q of Q) { if (seen[q.id]) dup.push(`${q.id}（${seen[q.id]} と ${q._file}）`); seen[q.id] = q._file; }
  bad(dup, "重複ID");
});

test("どの問題もステージと分野につながっている", () => {
  bad(Q.filter(q => !stageIds.has(q.stage)).map(q => `${q.id} stage=${q.stage}`), "存在しないステージ");
  bad(Q.filter(q => !fieldIds.has(q.field)).map(q => `${q.id} field=${q.field}`), "存在しない分野");
});

test("どのステージも3〜5問（1回5問まで）", () => {
  const n = {}; Q.forEach(q => n[q.stage] = (n[q.stage] || 0) + 1);
  bad(stages.filter(s => (n[s.id] || 0) < 3 || (n[s.id] || 0) > 5).map(s => `${s.id} ${s.name}: ${n[s.id] || 0}問`), "3〜5問でないステージ");
});

test("章末の理解度チェック：8〜12問、どの問題も ref でその章のステージを指す", () => {
  const out = [];
  for (const c of checks) {
    const qs = Q.filter(q => q.stage === c.id);
    if (qs.length < 8 || qs.length > 12) out.push(`${c.id}: ${qs.length}問`);
    const ids = new Set(c.chapter.stages.map(s => s.id));
    qs.filter(q => !ids.has(q.ref)).forEach(q => out.push(`${q.id} ref=${q.ref}`));
  }
  bad(out, "理解度チェックの不備");
});

test("レベル：レベルのある道は、どの章にも正しい level がある", () => {
  const out = [];
  for (const T of [D.INS].filter(t => t && t.levels)) {
    const ids = new Set(T.levels.map(l => l.id));
    T.chapters.filter(ch => !ids.has(ch.level)).forEach(ch => out.push(`${ch.id} level=${ch.level}`));
  }
  bad(out, "レベルの不備");
});

test("問題文・解説・場面がそろっている", () => {
  bad(Q.filter(q => !String(q.stem || "").trim()).map(q => q.id), "問題文なし");
  bad(Q.filter(q => String(q.explanation || "").length < 60).map(q => `${q.id}（${String(q.explanation || "").length}字）`), "解説が短すぎる");
  bad(Q.filter(q => !q.scene || !q.explainScene).map(q => q.id), "絵の場面説明なし");
});

test("選択式：選択肢と正解の番号が正しい", () => {
  const out = [];
  for (const q of Q.filter(q => ["mc", "case", "sort2"].includes(q.type))) {
    if (!Array.isArray(q.choices) || q.choices.length < 2) { out.push(`${q.id} 選択肢が2つ未満`); continue; }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) out.push(`${q.id} answer=${q.answer}`);
    const ns = q.choices.map(norm); if (new Set(ns).size !== ns.length) out.push(`${q.id} 同じ選択肢がある`);
    if (q.type !== "sort2" && q.choices.length < 3) out.push(`${q.id} 4択のはずが${q.choices.length}択`);
    if (q.type === "case" && !String(q.situation || "").trim()) out.push(`${q.id} 状況説明なし`);
  }
  bad(out, "選択式の不備");
});

test("解説の『正解は』が、別の選択肢を指していない", () => {
  const out = [];
  for (const q of Q.filter(q => ["mc", "case", "sort2"].includes(q.type))) {
    const m = String(q.explanation).match(/^正解は『([^』]+)』/); if (!m) continue;
    const said = norm(m[1]), right = norm(q.choices[q.answer]);
    const hit = i => { const c = norm(q.choices[i]); return c === said || c.includes(said) || said.includes(c); };
    const others = q.choices.map((_, i) => i).filter(i => i !== q.answer && hit(i));
    if (others.length && !(right.includes(said) || said.includes(right))) out.push(`${q.id} 解説「${m[1]}」が ${others.map(i => `「${q.choices[i]}」`).join("")} を指している（正解は「${q.choices[q.answer]}」）`);
  }
  bad(out, "解説と正解の食い違い");
});

test("選択肢は画面で毎回シャッフルされる（正解の位置で当てられない）", () => {
  const src = require("fs").readFileSync(require("path").join(D.ROOT, "js/app.js"), "utf8");
  assert.match(src, /const order = shuffle\(q\.choices\.map/);
});

test("正解だけが目立って長い『見ればわかる』問題がない", () => {
  const out = [];
  for (const q of Q.filter(q => ["mc", "case"].includes(q.type) && q.choices.length >= 3)) {
    const L = q.choices.map(c => String(c).length), r = L[q.answer], others = L.filter((_, i) => i !== q.answer);
    if (r >= 14 && r > Math.max(...others) * 1.5) out.push(`${q.id} 正解${r}字／他の最長${Math.max(...others)}字`);
  }
  bad(out, "正解だけ長い");
});

test("並べ替え・仕訳・誤り探しの形が正しい", () => {
  const out = [];
  for (const q of Q) {
    if (q.type === "order" && !(Array.isArray(q.items) && q.items.length >= 3)) out.push(`${q.id} order items`);
    if (q.type === "journal") {
      const s = q.slots || {}, a = q.answer || {};
      if (!(s.debit || []).includes(a.debit)) out.push(`${q.id} 借方の正解が選択肢にない`);
      if (!(s.credit || []).includes(a.credit)) out.push(`${q.id} 貸方の正解が選択肢にない`);
      if (a.debitTax && !(s.tax || []).includes(a.debitTax)) out.push(`${q.id} 借方税区分`);
      if (a.creditTax && !(s.tax || []).includes(a.creditTax)) out.push(`${q.id} 貸方税区分`);
    }
    if (q.type === "spot") {
      if (!Array.isArray(q.answer) || !q.answer.length) out.push(`${q.id} spot answer`);
      else if (q.answer.some(i => !q.rows[i])) out.push(`${q.id} spot answer 範囲外`);
      if (q.rows.some(r => r.length !== q.header.length)) out.push(`${q.id} 列数が見出しと違う`);
    }
  }
  bad(out, "形の不備");
});

test("同じ問題文が重複していない", () => {
  const seen = {}, out = [];
  for (const q of Q) { const k = norm(q.stem) + "|" + norm(q.situation || ""); if (seen[k]) out.push(`${q.id} と ${seen[k]}`); else seen[k] = q.id; }
  bad(out, "同じ問題文");
});

test("期限つきの問題（制度改正など）が期限切れになっていない", () => {
  const today = new Date().toISOString().slice(0, 10);
  bad(Q.filter(q => q.valid_until && q.valid_until < today).map(q => `${q.id} valid_until=${q.valid_until}`), "期限切れ");
});

test("二択の問題：長いほうが正解、にかたよらない（文の長さで当てられないように。6割まで）", () => {
  const two = Q.filter(q => q.type === "mc" && Array.isArray(q.choices) && q.choices.length === 2 && typeof q.answer === "number");
  const longer = two.filter(q => q.choices[q.answer].length > q.choices[1 - q.answer].length);
  assert.ok(longer.length <= Math.ceil(two.length * 0.6), `二択${two.length}問のうち、長いほうが正解 ${longer.length}問：${longer.map(q => q.id).join(" ")}`);
});

test("キリモリ：どの章にも理解度チェックがある（店長編の主な章が抜けていた。2026-12-12）", () => {
  const ins = D.chapters.filter(ch => ch.track === "inshoku");
  bad(ins.filter(ch => !ch.check).map(ch => `${ch.id} ${ch.name}`), "理解度チェックのない章");
});

test("キリモリ：レジ締めの手順の順番を問う問題がない（手順は会社ごとにちがう。2026-12-13 石島さん）", () => {
  const ins = new Set(D.chapters.filter(ch => ch.track === "inshoku").flatMap(ch => ch.stages.map(s => s.id).concat(ch.check ? [ch.check.id] : [])));
  bad(Q.filter(q => ins.has(q.stage) && q.type === "order" && /レジ締め|レジを締め/.test(q.stem + (q.items || []).join(""))).map(q => `${q.id} ${q.stem}`), "レジ締めの手順を並べさせる問題");
});

test("キリモリ：玉ねぎの皮を「むく」話がない（玉ねぎは茶色い皮をはがすもの。むきすぎの例はじゃがいも等にする。2026-12-13 石島さん）", () => {
  const all = JSON.stringify(Q.filter(q => /^qh|^qr|^qm|^qk/.test(q.id) || /^h|^r/.test(q.stage))) + JSON.stringify(D.chapters.filter(ch => ch.track === "inshoku")) + require("fs").readFileSync(require("path").join(__dirname, "..", "data", "inshoku-story.js"), "utf8");
  const hits = (all.match(/[^"。]*玉ねぎ[^"。]*(むき|剥き|むい)[^"。]*/g) || []);
  bad(hits, "玉ねぎの皮をむく表現");
});
