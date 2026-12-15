const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("fs"),vm=require("vm"),path=require("path");
const {load,ROOT}=require("./support/load");
const d=load(), W=d.W, user={stages:{},practice:{}};
const Store={stage:id=>user.stages[id],load:()=>user,save:()=>{}};
vm.runInNewContext(fs.readFileSync(path.join(ROOT,"js/path.js"),"utf8"),{window:W,Store});
const P=W.LearningPath, Q=P.questions;
test("300ステージ、各5問、コースごとの配分・ID・選択肢・ヒント",()=>{
  assert.deepEqual([d.C,W.SHIKIN,W.ZAIMU].map(t=>t.chapters.flatMap(P.units).length),[48,15,12]);
  assert.equal(Q.length,1500);
  assert.equal(new Set([...d.Q,...Q].map(q=>q.id)).size,d.Q.length+1500);
  assert.equal(new Set(Q.map(q=>q.stem.trim())).size,1500);
  assert.equal(Object.keys(P.stages).length,300);
  for(const st of Object.values(P.stages)){
    const rows=Q.filter(q=>q.stage===st.id);
    assert.equal(rows.length,5);
    assert.equal(rows.map(q=>q.phase).join(""),st.phase.repeat(5));
    assert.ok(st.aim && st.unit.lesson&&st.unit.example);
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
  assert.equal(P.resolve(P.find("u-c8-3-C")).id,"u-c0-1-A");
  for(const u of list){
    assert.equal(P.resolve(P.find("u-c10-5-D")).id,u.id+"-A");
    user.stages[u.id]={cleared:true};
  }
  assert.ok(d.C.chapters.every(P.complete));
  assert.equal(P.nextStage(list[0].chapter),undefined);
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

test("20章の理解度チェックは各単元から出題、既存の10問を重複なく使う",()=>{
  const bank=Object.groupBy(Q,q=>q.stage);
  assert.equal(Object.keys(P.checks).length,20);
  for(const check of Object.values(P.checks)){
    const ch=check.chapter, rows=P.checkQuestions(ch,bank);
    assert.equal(rows.length,10);
    assert.equal(new Set(rows).size,10);
    assert.ok(rows.every(q=>Q.includes(q) && P.stages[q.stage].chapter===ch));
    assert.equal(new Set(rows.map(q=>P.stages[q.stage].unit)).size,P.units(ch).length);
  }
});
test("旧版の途中回答を5問ずつ分割し、旧版で未合格なら確認から再開",()=>{
  user.stages={};
  const id="u-c0-1", ids=Q.slice(0,7).map(q=>q.id);
  user.pathDrafts={[id]:{ids,wrong:[ids[2],ids[6]],hard:[ids[0]],given:{[ids[6]]:1},elapsed:7000}};
  P.migrate();P.migrate();
  const ch=d.C.chapters[0], st=P.nextStage(ch);
  assert.equal(st.id,id+"-B");
  assert.equal(P.record(P.find(id)).best,.8);
  assert.equal(P.record(P.find(id)).bestSure,.6);
  const run={stage:st,qs:Q.slice(5,10),fields:{},started:8000};
  P.resume(run);
  assert.equal(run.i,2);assert.equal(run.correct,1);assert.equal(run.wrong[0].id,ids[6]);
  assert.equal(run.given[ids[6]],1);
  user.pathDrafts={};
  user.stages={[id]:{best:.6,attempts:1,cleared:false}};
  assert.equal(P.nextStage(ch).id,id+"-C");
  assert.equal(P.record(P.find(id)).best,null);
  user.stages[id+"-C"]={best:.8,attempts:1,cleared:true};
  assert.equal(P.record(P.find(id+"-C")).attempts,2);
  assert.equal(P.nextStage(ch).id,"u-c0-2-A");
  user.stages={};
});

test("本文・資料・問いを履歴にも残し、章末でも同じ文脈で出題する",()=>{
  assert.equal(new Set(Q.map(q=>q.situation)).size,Q.length);
  for(const q of Q){
    assert.ok(q.situation?.trim() && q.ask?.trim(), q.id);
    assert.notEqual(q.situation,q.ask,q.id);
    assert.ok(q.situation.split("。").length>=3 && q.ask.endsWith("。"),q.id);
    assert.ok(q.stem.startsWith(q.situation) && q.stem.endsWith(q.ask), q.id);
    assert.ok(!/[|｜]|[。、]{2}/.test(q.situation+q.ask), q.id);
    for (const [label,value] of q.docs||[]) {
      assert.ok(q.stem.includes(label) && q.stem.includes(value),q.id);
    }
  }
  for (const key of ["c2-1","c2-2"]) {
    for(const pos of [1,4]){
      const q=Q.find(x=>x.id==="u-"+key+"-A-"+pos);
      assert.ok(!q.choices.some(x=>x.endsWith("。")),q.id);
      assert.ok(q.explanation.includes("。"),q.id);
    }
  }
});
