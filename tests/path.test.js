const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("fs"),vm=require("vm"),path=require("path");
const {load,ROOT}=require("./support/load");
const d=load(), W=d.W, user={stages:{},practice:{}};
const Store={stage:id=>user.stages[id],load:()=>user};
vm.runInNewContext(fs.readFileSync(path.join(ROOT,"js/path.js"),"utf8"),{window:W,Store});
const P=W.LearningPath, Q=P.questions;
test("75ステージ、各20問、コースごとの配分・ID・選択肢・ヒント",()=>{
  assert.deepEqual([d.C,W.SHIKIN,W.ZAIMU].map(t=>t.chapters.flatMap(P.units).length),[48,15,12]);
  assert.equal(Q.length,1500);
  assert.equal(new Set([...d.Q,...Q].map(q=>q.id)).size,d.Q.length+1500);
  assert.equal(new Set(Q.map(q=>q.stem.trim())).size,1500);
  assert.equal(Object.keys(P.stages).length,75);
  for(const st of Object.values(P.stages)){
    const rows=Q.filter(q=>q.stage===st.id);
    assert.equal(rows.length,20);
    assert.equal(rows.map(q=>q.phase).join(""),"AAAAABBBBBCCCCCDDDDD");
    assert.ok(st.unit.lesson&&st.unit.example);
    for(const q of rows){
      assert.ok(q.stem&&q.hint&&q.explanation&&q.field,q.id);
      assert.ok(!/NaN|Infinity|undefined|\[object/.test(JSON.stringify(q)),q.id);
      assert.equal(q.answer,0);assert.ok(q.choices.length>=2 && q.choices.length<=4,q.id);
      if (/^(?:c[0-4]-|[kz])/.test(st.unit.key) && q.phase==="A") assert.ok(q.choices.length>=3,q.id);
      assert.ok(q.choices.every(v=>typeof v==="string"&&v.trim()),q.id);
      assert.equal(new Set(q.choices.map(v=>v.replace(/\s/g,""))).size,q.choices.length,q.id);
    }
  }
  assert.equal(d.INS.chapters.flatMap(P.units).length,0);
});
test("全設問の絵と図例、キャラクター、表紙",()=>{
  const jpg=new Set(Q.map(q=>q.img).concat(["face-mina","path-keiri","path-shikin","path-zaimu"]));
  for(const key of jpg){
    const size=fs.statSync(path.join(ROOT,"img",key+".jpg")).size;
    assert.ok(size>1000 && size<=409600,key);
  }
  const files=d.chapters.flatMap(P.units).map(u=>u.key+".svg");
  assert.equal(new Set(files).size,75);
  for(const name of files)assert.ok(fs.readFileSync(path.join(ROOT,"img/lessons",name),"utf8").includes("<title>"));
});
test("章の割り当てと旧URL。確認だけの旧記録で進めない",()=>{
  const list=d.C.chapters.flatMap(P.units);
  assert.equal(list.slice(0,4).map(u=>u.key).join(","),"c0-1,c0-2,c1-2,c1-1");
  assert.equal(P.number(P.find("u-c8-3-A").unit),"8-4");
  assert.equal(P.number(P.find("u-c0-6").unit),"8-3");
  assert.equal(W.SHIKIN.chapters.flatMap(P.units)[0].key,"k1-2");
  assert.equal(W.ZAIMU.chapters.flatMap(P.units)[0].key,"z1-3");
  user.stages["u-c0-1-C"]={cleared:true};
  assert.equal(P.resolve(P.find("u-c8-3-C")).id,"u-c0-1");
  for(const u of list){
    assert.equal(P.resolve(P.find("u-c10-5-D")).id,u.id);
    user.stages[u.id]={cleared:true};
  }
  assert.ok(d.C.chapters.every(P.complete));
  assert.equal(P.nextUnit(list[0]),undefined);
  assert.equal(Q.find(q=>q.id==="u-c8-3-C-5").choices[0],"100万円減る");
});

test("入力実務の第0章は全80問に照合資料があり、帳簿の二重計上から段階的に扱う",()=>{
  const rows=Q.filter(q=>P.stages[q.stage].chapter.id==="c0");
  assert.equal(rows.length,80);
  for (const q of rows) {
    assert.ok(q.docs.length>=2 && q.ask && q.choices.length===3,q.id);
    assert.ok(q.docs.every(([key,value])=>key && value && q.stem.includes(value)),q.id);
    assert.ok(!q.choices.some(v=>/^(増える|減る|変わらない)$/.test(v)),q.id);
  }
  assert.equal(rows[0].choices[0],"普通預金／売掛金");
  assert.equal(rows[5].choices[0],"88,000円");
  assert.equal(rows[10].choices[0],"売上／売掛金 44,000円");
  assert.equal(rows[11].choices[0],"22,000円");
  for (const u of d.chapters.flatMap(P.units)) assert.ok(u.art.items.every(x=>x.length===2));
});
