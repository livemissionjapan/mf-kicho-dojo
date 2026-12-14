const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("fs"),vm=require("vm"),path=require("path");
const {load,ROOT}=require("./support/load");
const d=load(), W=d.W, user={stages:{},practice:{}};
const Store={stage:id=>user.stages[id],load:()=>user};
vm.runInNewContext(fs.readFileSync(path.join(ROOT,"js/path.js"),"utf8"),{window:W,Store});
const P=W.LearningPath, Q=P.questions;
test("75単元、各4組5問、コースごとの配分・ID・選択肢・ヒント",()=>{
  assert.deepEqual([d.C,W.SHIKIN,W.ZAIMU].map(t=>t.chapters.flatMap(P.units).length),[48,15,12]);
  assert.equal(Q.length,1500);
  assert.equal(new Set([...d.Q,...Q].map(q=>q.id)).size,d.Q.length+1500);
  assert.equal(new Set(Q.map(q=>q.stem.trim())).size,1500);
  assert.equal(Object.keys(P.stages).length,300);
  for(const st of Object.values(P.stages)){
    const rows=Q.filter(q=>q.stage===st.id);
    assert.equal(rows.length,5);
    assert.ok(st.unit.lesson&&st.unit.example);
    for(const q of rows){
      assert.ok(q.stem&&q.hint&&q.explanation&&q.field,q.id);
      assert.ok(!/NaN|Infinity|undefined|\[object/.test(JSON.stringify(q)),q.id);
      assert.equal(q.answer,0);assert.ok(q.choices.length>=2 && q.choices.length<=4,q.id);
      if(q.phase==="A")assert.equal(q.choices.length,2,q.id);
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
test("確認で迷った位置の別問を先に出し、1日と7日で復習を勧める",()=>{
  const st=P.stages["u-c8-3-D"],u=st.unit,t=Date.parse("2026-12-01T00:00:00Z"),day=86400000;
  user.practice[u.id]={weak:[2]};
  assert.equal(P.order(st,Q.filter(q=>q.stage===st.id))[0].slot,2);
  user.stages[u.id+"-C"]={cleared:true,clearedAt:new Date(t).toISOString()};
  assert.equal(P.due(u,t),0);assert.equal(P.due(u,t+day),1);
  user.practice[u.id].D=new Date(t+day).toISOString();
  assert.equal(P.due(u,t+2*day),0);assert.equal(P.due(u,t+7*day),7);
  user.practice[u.id].D=new Date(t+7*day).toISOString();assert.equal(P.due(u,t+8*day),0);
  assert.equal(Q.find(q=>q.id==="u-c8-3-C-5").choices[0],"100万円減る");
});
