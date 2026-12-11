/* 足した章（data/inshoku-new-*.js）の絵の一覧だけを書き出す（まだ絵がないものだけ）。
 *   node scripts/kirimori_new_scenes.js > _stock/new_scenes.json */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const window = {}; const ctx = vm.createContext({ window, console });
const files = fs.readdirSync(path.join(ROOT, "data")).filter(f => /^inshoku-new-.*\.js$/.test(f));
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, "data", f), "utf8"), ctx);
const out = [];
for (const k of Object.keys(window).filter(k => k.startsWith("INSHOKU_NEW_"))) {
  const n = window[k];
  for (const ch of n.chapters) { out.push({ id: ch.img, scene: ch.scene }); for (const st of ch.stages) out.push({ id: st.img, scene: st.scene }); }
  for (const q of n.questions) { const id = q.img || q.id; if (q.scene) out.push({ id, scene: q.scene }); if (q.explainScene) out.push({ id: "e-" + id, scene: q.explainScene }); }
}
out.push({ id: "epilogue", scene: "春の朝の駅前店の入口で、真新しい紺のエプロンを着た社員のこはるに、丸山社長が新しい名札を手渡し、後ろで佐倉店長とミナがほほえんで見守っている" });
const seen = new Set();
console.log(JSON.stringify(out.filter(x => x.id && x.scene && !seen.has(x.id) && seen.add(x.id) && !fs.existsSync(path.join(ROOT, "img", x.id + ".jpg"))), null, 1));
