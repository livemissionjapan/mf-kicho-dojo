/* 問題と解説の絵は切らずに全部見せる（PCの横長表示で頭や手元が切れていた。2026-12-13 石島さん） */
const test = require("node:test"), assert = require("node:assert/strict");
const css = require("fs").readFileSync(require("path").join(__dirname, "..", "css", "app.css"), "utf8");
const rule = sel => (css.match(new RegExp("\\" + sel.replace(/\./g, "\\.").slice(1) + "[^{]*\\{([^}]*)\\}", "g")) || []).join(" ");
for (const sel of [".pic.scene", ".pic.explain"]) {
  test(`${sel}：絵を切り取らず、3:2のまま全部見せる`, () => {
    const r = rule(sel);
    assert.ok(r, `${sel} の指定がない`);
    assert.doesNotMatch(r, /object-fit:\s*cover/, `${sel} が cover（はみ出た所を切る）になっている`);
    assert.match(r, /object-fit:\s*contain/, `${sel} を contain にする`);
    assert.match(r, /aspect-ratio:\s*3\s*\/\s*2/, `${sel} を 3:2 にする`);
  });
}
