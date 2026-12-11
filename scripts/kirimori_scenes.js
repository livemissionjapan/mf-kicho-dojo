/* キリモリの絵の一覧（id と場面）を書き出す。python3 scripts/kirimori_style.py redraw が読む
 *   node scripts/kirimori_scenes.js > _stock/kirimori_scenes.json */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const window = {}; const ctx = vm.createContext({ window, console });
for (const m of html.matchAll(/<script src="(data\/[^"?]+)/g)) if (!/split\.js$/.test(m[1])) vm.runInContext(fs.readFileSync(path.join(ROOT, m[1]), "utf8"), ctx);
const INS = window.INSHOKU, out = [];
const ids = new Set(INS.chapters.flatMap(ch => ch.stages.map(s => s.id).concat(ch.check ? [ch.check.id] : [])));
for (const ch of INS.chapters) { out.push({ id: ch.img, scene: ch.scene }); for (const st of ch.stages) out.push({ id: st.img, scene: st.scene }); }
for (const q of Object.keys(window).filter(k => k.startsWith("QUESTIONS")).flatMap(k => window[k]).filter(q => ids.has(q.stage))) {
  const id = q.img || q.id;
  if (q.scene) out.push({ id, scene: q.scene });
  if (q.explainScene) out.push({ id: "e-" + id, scene: q.explainScene });
}
out.push({ id: "t-inshoku", scene: "昼の営業を終えた駅前店のカウンターで、佐倉店長とこはるが売上日報をのぞき込み、ミナが電卓を手に笑顔で説明している。奥に厨房が見える" });
const seen = new Set();
console.log(JSON.stringify(out.filter(x => x.id && x.scene && !seen.has(x.id) && seen.add(x.id)), null, 1));
