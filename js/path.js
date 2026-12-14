/* 3コースの標準ルート。旧ステージIDと旧成績は発展問題用に保持する。 */
window.LearningPath = (function (W) {
  "use strict";
  const content = {...W.PATH_INTRO, ...W.PATH_ADVANCED, ...W.PATH_MONEY};
  const phases = {A:"基本", B:"練習", C:"確認", D:"復習"};
  const stages = {}, questions = [], byChapter = {};
  const tracks = [W.CURRICULUM, W.SHIKIN, W.ZAIMU];
  const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const done = id => !!Store.stage(id)?.cleared;
  const ids = Object.keys(phases);
  function illustration(unit,phase,slot) {
    const scene=sceneFor(unit,phase,slot);
    // キリモリの同一場面の2枚を使い分け、基本と確認、練習と復習を区別する。
    return scene.startsWith("q") && (phase===1 || phase===3) ? "e-"+scene : scene;
  }
  function sceneFor(unit,phase,slot) {
    const {key,art}=unit;
    const number=Number(key.split("-")[1]);
    if(key==="k5-1" && slot===1)return "path-stock";
    if(key==="k2-1" && slot===0)return "path-shikin";
    if(key==="z1-1" && slot===0)return "path-zaimu";
    if(key==="c8-3")return ["qr5-1-f","qm1-check-e","qr5-1-g","qm2-1-b","path-bridge"][slot];
    if(key==="c0-1")return ["path-keiri","qh2-3-c","qh2-3-b","path-cash","qh2-3-a"][slot];
    if(key==="c2-3")return ["path-ticket","qm2-3-a","qr7-1-e","qh6-1-d","path-keiri"][slot];
    const at=(slot+phase)%5;
    return at===0 ? art.image : art.pool[(number+phase+at)%art.pool.length];
  }
  const routes = {};
  const info = ch => W.PATH_MAP[ch.id] || ch;
  const units = ch => byChapter[ch.id] || [];
  for (const track of tracks) {
    const route = [];
    for (const ch of track.chapters) {
      byChapter[ch.id] = info(ch).steps.map(([key,title], index) => {
        const [origin, n] = key.split("-");
        const {lesson,example,questions:rows} = content[origin][n-1];
        const art = W.PATH_ART[origin][n-1];
        const field = track.chapters.find(c=>c.id===origin).field;
        const id = "u-"+key;
        const unit = {id,key,title,lesson,example,art,number:index+1,chapter:ch};
        if (rows.length!==20 || stages[id]) throw Error("教材の割り当てを確認 "+key);
        routes[id] = route;
        route.push(unit);
        stages[id] = {id,unit,name:title,chapter:ch,field,pass:0.8,img:art.image};
        rows.forEach(({stem,choices,why,hint,docs,ask},i) => {
          const block = Math.floor(i/5), slot = i%5, phase = ids[block];
          questions.push({id:id+"-"+phase+"-"+(slot+1),stage:id,slot,phase,type:"mc",field,
            stem,docs,ask,choices,answer:0,img:illustration(unit,block,slot),hint,explanation:why,
            source:info(ch).name+" ／ "+title});
        });
        return unit;
      });
    }
  }
  const passed = u => done(u.id);
  const count = ch => units(ch).filter(passed).length;
  const complete = ch => !!units(ch).length && count(ch)===units(ch).length;
  const nextUnit = u => routes[u.id].find(v=>!passed(v));
  const find = id => stages[String(id).replace(/-[ABCD]$/,"")];
  // 旧URLや履歴から途中の段階、未開放の章を指定されても、未完了の先頭へ。
  function resolve(st) {
    return passed(st.unit) ? st : stages[nextUnit(st.unit).id];
  }
  const retry = u => !!Store.stage(u.id) && !passed(u);
  const draft = u => Store.load().pathDrafts?.[u.id];
  function resume(run) {
    const u=run.stage.unit;
    run.retry=retry(u);
    if(run.retry) run.qs=run.qs.filter(q=>q.phase==="C");
    const d=draft(u);
    if (!d || d.retry!==run.retry || d.ids.length>run.qs.length ||
        !d.ids.every((id,i)=>run.qs[i].id===id)) return;
    run.i=d.ids.length;
    run.given={...d.given};
    run.wrong=run.qs.filter(q=>d.wrong.includes(q.id));
    run.hard=d.hard.slice();
    run.correct=run.i-run.wrong.length;
    run.started-=d.elapsed;
    run.fields={[run.stage.field]:{c:run.correct,t:run.i}};
  }
  function save(run) {
    const s=Store.load();
    s.pathDrafts ||= {};
    s.pathDrafts[run.stage.id]={retry:run.retry,ids:run.qs.slice(0,run.i+1).map(q=>q.id),
      wrong:run.wrong.map(q=>q.id),hard:run.hard,given:run.given,elapsed:Date.now()-run.started};
    Store.save();
  }
  const rule = "全20問に回答し、確認で5問中4問以上正解するとクリアです。";
  const number = u => u.chapter.no+"-"+u.number;
  function progress(u) {
    const d=draft(u), again=retry(u), total=again?5:20;
    const i=d?.retry===again ? d.ids.length : 0;
    if(i===total) return "結果を見る";
    return (again?"確認に再挑戦　":"")+(i? (i+1)+"問目から再開":"1問目から始める");
  }
  function meter(q) {
    return '<span class="lp-steps">'+ids.map(p=>{
      const past=p<q.phase, active=p===q.phase;
      return `<span ${active?'aria-current="step"':""} class="${past?"past":""}">${past?"✓ ":""}${phases[p]}</span>`;
    }).join("")+'</span>';
  }
  function prompt(run) {
    const q=run.qs[run.i];
    if(run.retry) return "20問は回答済みです。確認の5問中4問以上正解でクリア。";
    const score=5-run.wrong.filter(x=>x.phase==="C").length;
    const message=q.phase==="D" ? "確認 "+score+"/5問正解。"+(score>=4?"復習を最後まで解くとクリア。":"復習の後に確認の5問に再挑戦できます。") : rule;
    return meter(q)+message;
  }
  function nextLabel(run) {
    const q=run.qs[run.i], next=run.qs[run.i+1];
    if(!next) return "結果を見る";
    return next.phase!==q.phase ? "次は"+phases[next.phase]+"へ　"+(run.i+2)+"問目 →" : "次の問題へ →";
  }
  function chart(u) {
    return `<img class="lp-chart" src="img/lessons/${u.key}.svg" alt="${esc(u.art.alt)}">
    <div class="lp-phone"><b>${esc(u.art.title)}</b>${u.art.items.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }
  function example(u) {
    return u.key==="c8-3" ? chart(u)+'<p>支払済みの在庫を想定し、ほかの増減はありません。最後の金額は口座の残高ではなく、月初からの変化です。</p>' :
      chart(u)+`<p><b>もう一つの例　</b>${esc(u.example)}</p>`;
  }
  function action(u) {
    return `<button type="button" class="btn" data-unit="${u.id}">${progress(u)} →</button>`;
  }
  function bind(host,start) {
    host.querySelectorAll("[data-unit]").forEach(b=>b.onclick=()=>start(b.dataset.unit));
  }
  function home(host,chapters,start) {
    const list=chapters.flatMap(units);
    host.hidden=!list.length;
    host.innerHTML="";
    if (!list.length) return;
    const next=nextUnit(list[0]);
    host.innerHTML=next?`<div class="lp-overline">${draft(next)||retry(next)?"続きから":"次のステージ"}　${number(next)}　／　全20問</div>
      <h2>${esc(next.title)}</h2>${action(next)}
      <p>基本 → 練習 → 確認 → 復習の順に各5問。<br>${rule}確認の正解が3問以下なら、復習後に確認だけやり直せます。</p>
      <small>全ステージをクリアすると章が修了します。全${chapters.length}章でコース修了です。</small>`:
      `<h2>コース修了！</h2><p>全${chapters.length}章・${list.length}ステージをクリアしました。</p>`;
    bind(host,start);
  }
  function chapter(host,ch,start) {
    const list=units(ch);
    host.innerHTML="";
    host.hidden=!list.length;
    if(!list.length) return;
    const next=nextUnit(list[0]);
    const locked=next && next.chapter!==ch && !complete(ch);
    host.innerHTML=`<h2>${count(ch)} / ${list.length} ステージ${complete(ch)?"　章クリア！":""}</h2>
      <p>${rule}この章の全${list.length}ステージをクリアすると章修了です。</p>
      ${locked?`<div class="card"><p>ここは予習できます。今は ${number(next)}「${esc(next.title)}」の順番です。</p>${action(next)}</div>`:""}`+
      list.map(u=>{
        const rec=Store.stage(u.id), label=passed(u)?"✓ クリア済み":u===next?"今ここ":"未開放";
        return `<article class="card lp-unit ${u===next?"is-next":""}">
          <div class="lp-caption"><img src="img/${u.art.image}.jpg" alt="" loading="lazy"><div><div class="lp-overline">${number(u)}　${label}</div><h2>${esc(u.title)}</h2></div></div>
          ${rec?`<p>確認の最高記録　${Math.round(rec.best*5)} / 5 問正解</p>`:""}
          ${u===next?action(u):""}
          <details><summary>図と例題を見る</summary><p>${esc(u.lesson)}</p>${example(u)}</details>
          ${passed(u)?`<button class="btn secondary" type="button" data-unit="${u.id}">${draft(u)?progress(u):"20問を解き直す"}</button>`:""}</article>`;
      }).join("");
    bind(host,start);
  }
  function lesson(run) {
    const u=run.stage.unit;
    if(run.qs[run.i].phase==="C") return "";
    return `<details class="card lp-guide" ${run.i===0 && !run.qs[0].docs?"open":""}><summary>ミナの例題と考え方</summary>
      <p>${esc(u.lesson)}</p>${example(u)}</details>`;
  }
  function panel(q) {
    if(q.docs) {
      const rows=q.docs.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join("");
      return `<div class="lp-evidence"><div class="lp-record"><img src="img/${q.img}.jpg" alt=""><b>入力資料</b></div><dl>${rows}</dl></div>`;
    }
    const amounts = [...new Set(q.stem.match(/[＋−+-]?[0-9０-９]+(?:[.,][0-9]+)*(?:万円|千円|円|月末|月|日|％|%|個|人|年|か月|時間|枚|袋|食|本|回)/g)||[])];
    const nums=amounts.length<=6 ? amounts : [];
    const labels=nums.map(a=>`<b>${esc(a)}</b>`).join("");
    return `<div class="lp-scene${nums.length?"":" art-only"}"><img src="img/${q.img}.jpg" alt="">
      ${labels?`<div><span>問題に出てくる数字</span><div class="lp-nums">${labels}</div></div>`:""}</div>`;
  }
  function hint(q) {
    return `<details class="lp-hint"><summary>ヒントを見る</summary><p>${esc(q.hint)}</p></details>`;
  }
  function feedback(q,ok) {
    const u=stages[q.stage].unit;
    return `<div class="lp-explain"><img src="img/face-mina.jpg" alt="ミナ"><div><b>${esc(q.choices[0])}</b><p>${esc(q.explanation)}</p></div></div>
    ${!ok?`<p>${esc(q.hint)}</p>`:""}
    ${q.phase==="C" && q.slot<4 ? "" : `<details class="lp-guide"><summary>図と例で考え方を確認</summary><p>${esc(u.lesson)}</p>${example(u)}</details>`}`;
  }
  function finish(run,base,r) {
    const st=run.stage, u=st.unit, ch=u.chapter;
    const wrong=run.wrong.filter(q=>q.phase==="C");
    const score=5-wrong.length;
    const sure=score-run.qs.filter(q=>q.phase==="C" && run.hard.includes(q.id) && !wrong.includes(q)).length;
    const pass=score>=4, already=passed(u);
    const missed=run.qs.filter(q=>run.wrong.includes(q)||run.hard.includes(q.id));
    // 成績は確認の5問。全段階の誤答と印は苦手一覧へ残す。
    const fields={...JSON.parse(base.fields),[st.field]:{c:sure,t:5},_sure:sure,_pathTotal:run.qs.length,_pathCorrect:run.correct};
    delete Store.load().pathDrafts[st.id];
    Store.recordStage(st.id,{rate:score/5,sure:sure/5,cleared:pass,weak:missed.map(q=>q.id),
      log:{...base,correct:score,total:5,rate:score/5,fields:JSON.stringify(fields),chapter:ch.id,chapterName:info(ch).name,
        stage:st.id,stageName:st.name,cleared:pass,weak:missed.length?u.title:""}});
    const next=nextUnit(u);
    r.title.textContent=already?"解き直し完了":pass?"ステージクリア！":"確認にもう一度挑戦しよう";
    r.big.textContent="確認 "+score+" / 5 問正解";
    r.big.style.color=pass?"var(--ok)":"var(--warn)";
    r.sub.textContent=(run.retry?"全20問回答済み":"20問すべて回答・全体で"+run.correct+"問正解")+"。"+
      (already?"クリア記録は残ります。":pass?"確認の合格ライン（4問）を達成しました。":"あと"+(4-score)+"問で合格。確認の5問だけ解き直します。");
    r.weak.innerHTML=missed.map(q=>`<details class="lp-guide"><summary>${phases[q.phase]}　${esc(q.stem)}</summary><b>${esc(q.choices[0])}</b><p>${esc(q.explanation)}</p></details>`).join("");
    if (!already && pass) r.badge.innerHTML=`<p class="lp-overline">第${ch.no}章　${count(ch)} / ${units(ch).length} ステージ${complete(ch)?"　章クリア！":""}</p>`+
      (!next?"<h2>全章クリア！ コース修了です。</h2>"+(ch.id.startsWith("c")?"<p>マップから卒業試験に進めます。</p>":""):"");
    if(next) document.querySelector("#r-next").textContent=next===u?"確認の5問に再挑戦 →":number(next)+"　"+next.title+" →";
    return {cleared:pass,next:next?{stage:stages[next.id]}:null};
  }
  return {chart,stages,questions,units,count,complete,home,chapter,lesson,panel,hint,feedback,finish,
    info,find,resolve,nextUnit,resume,save,prompt,nextLabel,number,phases};
})(window);
