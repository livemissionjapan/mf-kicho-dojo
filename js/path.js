/* 3コースの標準ルート。旧ステージIDと旧成績は発展問題用に保持する。 */
window.LearningPath = (function (W) {
  "use strict";
  const content = {...W.PATH_INTRO, ...W.PATH_ADVANCED, ...W.PATH_MONEY};
  const phases = {A:"基本", B:"練習", C:"確認", D:"復習"};
  const stages = {}, questions = [], byChapter = {};
  const tracks = [W.CURRICULUM, W.SHIKIN, W.ZAIMU];
  const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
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
  const routes={}, checks={}, chapterStages={};
  const info = ch => W.PATH_MAP[ch.id] || ch;
  const units = ch => byChapter[ch.id] || [];
  const list = ch => chapterStages[ch.id] || [];
  const check = ch => checks["path-check-"+ch.id];
  const number = u => u.chapter.no+"-"+u.number;
  for (const track of tracks) {
    const route=[];
    for (const ch of track.chapters) {
      const chapterList=chapterStages[ch.id]=[];
      byChapter[ch.id] = info(ch).steps.map(([key,title], index) => {
        const [origin,n]=key.split("-");
        const {lesson,example,questions:rows}=content[origin][n-1];
        const art=W.PATH_ART[origin][n-1];
        const field=track.chapters.find(c=>c.id===origin).field;
        const unit={id:"u-"+key,key,title,lesson,example,art,number:index+1,chapter:ch};
        if(rows.length!==20 || stages[unit.id+"-A"]) throw Error("教材の割り当てを確認 "+key);
        ids.forEach((phase,block)=>{
          const id=unit.id+"-"+phase;
          const st=stages[id]={id,unit,phase,chapter:ch,field,pass:0.8,number:chapterList.length+1,
            name:title+"・"+phases[phase],aim:W.PATH_AIMS[key][block],img:illustration(unit,block,block)};
          chapterList.push(st);
          route.push(st);
          rows.slice(block*5,block*5+5).forEach(({stem,situation,choices,why,hint,docs,ask},slot)=>{
            questions.push({id:id+"-"+(slot+1),stage:id,slot,phase,type:"mc",field,
              stem,situation,docs,ask,choices,answer:0,img:illustration(unit,block,slot),hint,explanation:why,
              source:info(ch).name+" ／ "+title});
          });
        });
        return unit;
      });
      const id="path-check-"+ch.id;
      checks[id]={id,name:"理解度チェック",pass:0.8,isCheck:true,chapter:ch};
      route.push(checks[id]);
      routes[ch.id]=route;
    }
  }
  // 各単元から順に1問ずつ選ぶ。設問ID・入力資料は本編と共通。途中再開のため順序は固定する。
  function checkQuestions(ch,bank) {
    const topics=units(ch);
    return Array.from({length:10},(_,i)=>{
      const turn=Math.floor(i/topics.length), u=topics[i%topics.length];
      const phase=["C","D","B","A","C"][turn];
      return bank[u.id+"-"+phase][(i%topics.length+turn)%5];
    });
  }
  const find=id=>stages[id] || checks[id] || stages[id+"-A"];
  const previous=id=>Store.stage(id);
  // 旧20問版で点数が保存されたのは「確認」のみ。残る3段階には架空の正答率・日付を付けない。
  function record(st,get=previous) {
    const now=get(st.id);
    if(st.isCheck) {
      if(!units(st.chapter).every(u=>get(u.id)?.cleared)) return now;
      return now?.cleared ? now : {...(now||{best:null}),cleared:true,carried:true};
    }
    const old=get(st.unit.id);
    if(!old) return now;
    if(st.phase!=="C") return now?.cleared ? now : {...(now||{best:null}),cleared:true,carried:true};
    if(!now) return {...old,carried:true};
    return {...now,cleared:now.cleared||old.cleared,clearedAt:old.clearedAt||now.clearedAt,
      best:Math.max(old.best,now.best),attempts:(old.attempts||0)+(now.attempts||0),
      bestSure:Math.max(old.bestSure??old.best,now.bestSure??now.best)};
  }
  const passed=st=>!!record(st)?.cleared;
  const count=ch=>list(ch).filter(passed).length;
  const complete=ch=>!!check(ch) && passed(check(ch)) && count(ch)===list(ch).length;
  const nextStage=ch=>routes[ch.id]?.find(st=>!passed(st));
  function resolve(st) {
    return passed(st) ? st : nextStage(st.chapter);
  }
  const draft=st=>Store.load().pathDrafts?.[st.id];
  const doneQuestions=st=>draft(st)?.ids.length || 0;
  const size=st=>st.isCheck?10:5;
  const code=st=>st.isCheck?"第"+st.chapter.no+"章":st.chapter.no+"-"+st.number;
  const progress=st=> {
    const answered=doneQuestions(st);
    if(answered===size(st)) return "結果を見る";
    if(answered) return (answered+1)+"問目から再開";
    return record(st)?"もう一度挑戦":"はじめる";
  };
  // 途中保存の単位を切り替える。採点済みの旧結果には触れず、未送信の旧下書きだけを本人の端末で分割する。
  function migrate() {
    const s=Store.load(), drafts=s.pathDrafts;
    if(!drafts) return;
    let changed=false;
    for(const [id,d] of Object.entries(drafts)){
      if(!stages[id+"-A"] || !d.ids?.length) continue;
      const prefix=d.retry?["C"]:ids;
      if(d.ids.length>prefix.length*5 || !d.ids.every((qid,i)=>qid===id+"-"+prefix[Math.floor(i/5)]+"-"+(i%5+1))) continue;
      prefix.forEach((phase,i)=>{
        const key=id+"-"+phase, part=d.ids.slice(i*5,i*5+5);
        if(!part.length || drafts[key]) return;
        const wrong=part.filter(qid=>d.wrong.includes(qid)), hard=part.filter(qid=>d.hard.includes(qid));
        const given=Object.fromEntries(part.map(qid=>[qid,d.given[qid]]));
        if(part.length<5 || d.retry || s.stages[id]?.cleared){
          drafts[key]={ids:part,given,wrong,hard,elapsed:Math.round(d.elapsed*part.length/d.ids.length)};
        } else if(!s.stages[key]){
          const score=5-wrong.length;
          s.stages[key]={best:score/5,bestSure:(score-hard.filter(qid=>!wrong.includes(qid)).length)/5,
            attempts:1,cleared:score>=4,weak:[...new Set(wrong.concat(hard))],carried:true};
        }
      });
      delete drafts[id];
      changed=true;
    }
    if(changed) Store.save();
  }
  function resume(run) {
    const d=draft(run.stage);
    if (!d || d.ids.length>run.qs.length || !d.ids.every((id,i)=>run.qs[i].id===id)) return;
    run.i=d.ids.length;
    run.given={...d.given};
    run.wrong=run.qs.filter(q=>d.wrong.includes(q.id));
    run.hard=d.hard.slice();
    run.correct=run.i-run.wrong.length;
    run.started-=d.elapsed;
    run.qs.slice(0,run.i).forEach(q=>{
      const field=run.fields[q.field] ||= {c:0,t:0};
      field.t++;
      if(!d.wrong.includes(q.id)) field.c++;
    });
  }
  function save(run) {
    const s=Store.load();
    s.pathDrafts ||= {};
    s.pathDrafts[run.stage.id]={ids:run.qs.slice(0,run.i+1).map(q=>q.id),
      wrong:run.wrong.map(q=>q.id),hard:run.hard,given:run.given,elapsed:Date.now()-run.started};
    Store.save();
  }
  function prompt(run) {
    if(run.stage.isCheck) return "この章で学んだことを使って、判断の根拠を自分の言葉で説明してみましょう。";
    return esc(run.stage.aim);
  }
  function nextLabel(run) {
    return run.i+1===run.qs.length?"結果を見る":"次の問題へ →";
  }
  function chart(u) {
    return `<img class="lp-chart" src="img/lessons/${u.key}.svg" alt="${esc(u.art.alt)}">
    <div class="lp-phone"><b>${esc(u.art.title)}</b>${u.art.items.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }
  function example(u) {
    return u.key==="c8-3" ? chart(u)+'<p>支払済みの在庫を想定し、ほかの増減はありません。最後の金額は口座の残高ではなく、月初からの変化です。</p>' :
      chart(u)+`<p><b>もう一つの例　</b>${esc(u.example)}</p>`;
  }
  function action(st) {
    return `<button type="button" class="btn" data-unit="${st.id}">${progress(st)} →</button>`;
  }
  function bind(host,start) {
    host.querySelectorAll("[data-unit]").forEach(b=>b.onclick=()=>start(b.dataset.unit));
  }
  function home(host,chapters,start) {
    const first=chapters[0];
    host.hidden=!first || !list(first).length;
    host.innerHTML="";
    if(host.hidden) return;
    const st=nextStage(first);
    host.innerHTML=st?`<div class="lp-overline">${doneQuestions(st)?"続きから":"次のステージ"}　${code(st)}　・　${doneQuestions(st)} / ${size(st)}問</div>
      <h2>${esc(st.name)}</h2>${action(st)}`:
      `<h2>コース修了！</h2><p>全${chapters.length}章をクリアしました。</p>`;
    bind(host,start);
  }
  function dots(ch,next) {
    const marks=list(ch).map(st=>{
      const cleared=passed(st), n=doneQuestions(st);
      const state=cleared?"クリア":n?n+"/5問回答":st===next?"次のステージ":"未開放";
      const text=code(st)+" "+st.name+" "+state;
      return `<span class="dot ${cleared?"done":st===next?"now":""}" role="img" title="${esc(text)}" aria-label="${esc(text)}"></span>`;
    });
    const groups=units(ch).map((_,i)=>`<span class="lp-four">${marks.slice(i*4,i*4+4).join("")}</span>`);
    return `<span class="dots">${groups.join("")}</span>`;
  }
  function mapCard(ch,next) {
    const stages=list(ch), total=stages.length, done=complete(ch), here=next?.chapter===ch;
    const meta=info(ch), n=here?doneQuestions(next):0;
    const label=done?'<span class="badge gold">バッジ</span>':here?`<span class="badge">${next.isCheck?"理解度チェック":code(next)+" "+phases[next.phase]}${n?" "+n+"/"+size(next)+"問":""}</span>`:"";
    return `<img class="pic thumb" src="img/${stages[0].img}.jpg" alt="" loading="lazy"><span class="no">${done?"✓":ch.no}</span>
      <span class="lp-map-text"><span class="ttl">${esc(meta.name)} ${label}</span>
      <span class="sub">${esc(meta.goal)}</span>
      <span class="lp-map-progress">${dots(ch,next)}<span class="lp-count">${count(ch)} / ${total} ステージ</span></span></span>`;
  }
  function stageRow(st,next,stLog) {
    const rec=record(st), done=!!rec?.cleared, open=done || next===st;
    const n=doneQuestions(st);
    const score=rec?.best!=null?Math.round(rec.best*100)+"%":rec?.carried?(st.isCheck?"免除":"引継ぎ"):open?"未挑戦":"未開放";
    const label=st.isCheck?"理解度チェック（10問）":phases[st.phase];
    const aim=st.isCheck?"この章の各単元から出題。8問以上正解で章クリア・バッジ。":st.aim;
    return `<button type="button" class="stage${done?" done":""}${open?"":" locked"}${st.isCheck?" check":""}" ${open?'data-unit="'+st.id+'"':'disabled'} ${st===next?'aria-current="step"':""}>
      ${st.isCheck?"":`<img class="pic thumb" loading="lazy" src="img/${st.img}.jpg" alt="">`}
      <span class="st">${done?"✓":st.isCheck?"章末":code(st)}</span>
      <span class="lp-task"><span class="nm">${label}${st===next?' <span class="badge">今ここ</span>':""}</span>
      <span class="aim">${esc(aim)}</span></span>
      <span class="score">${n?`<b>${n}/${size(st)}問 回答済み</b>`:""}${n&&!rec?"":score}${rec?stLog(rec):""}</span></button>`;
  }
  function chapter(host,ch,start,stLog) {
    const topics=units(ch);
    host.hidden=!topics.length;
    host.innerHTML="";
    if(host.hidden) return;
    const next=nextStage(ch);
    host.innerHTML=`<div class="lp-chapter-progress"><strong>${count(ch)} / ${list(ch).length} ステージ</strong>
      ${complete(ch)?'<span class="badge gold">章クリア・バッジ</span>':""}${dots(ch,next)}</div>
      <p class="muted">各ステージは5問中4問以上正解でクリア。章末は10問中8問以上正解でバッジ獲得です。</p>
      ${next && next.chapter!==ch && !complete(ch)?`<div class="card"><b>次は ${code(next)}　${esc(next.name)}</b> ${action(next)}</div>`:""}`+
      topics.map(u=>{
        const group=list(ch).filter(st=>st.unit===u);
        return `<article class="lp-topic"><h3>${esc(u.title)} <small>${group.filter(passed).length} / 4</small></h3>
          <div class="stages">${group.map(st=>stageRow(st,next,stLog)).join("")}</div>
          <details class="lp-guide"><summary>図と例題を見る</summary><p>${esc(u.lesson)}</p>${example(u)}</details></article>`;
      }).join("")+stageRow(check(ch),next,stLog);
    bind(host,start);
  }
  function lesson(run) {
    const u=run.stage.unit;
    if(run.stage.isCheck || run.qs[run.i].phase==="C") return "";
    return `<details class="card lp-guide"><summary>ミナの例題と考え方</summary>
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
  // 解き直す前にも、判断に必要な条件を問いと分けて表示する。
  function recap(q,showAsk=true) {
    const notes=(q.docs||[]).map(([label,value])=>`<div>${esc(label)}　${esc(value)}</div>`).join("");
    return `<div class="lp-recap"><p>${esc(q.situation)}</p>${notes?`<div class="lp-notes">${notes}</div>`:""}${showAsk?`<b>${esc(q.ask)}</b>`:""}</div>`;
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
    const st=run.stage, ch=st.chapter, total=size(st), required=total*st.pass;
    const pass=run.correct>=required, already=passed(st);
    const missed=run.qs.filter(q=>run.wrong.includes(q)||run.hard.includes(q.id));
    delete Store.load().pathDrafts?.[st.id];
    Store.recordStage(st.id,{rate:base.rate,sure:run.sure/total,cleared:pass,weak:missed.map(q=>q.id),
      log:{...base,chapter:ch.id,chapterName:info(ch).name,stage:st.id,stageName:st.name,
        cleared:pass,weak:missed.length?st.name:""}});
    const next=nextStage(ch);
    r.title.textContent=already?"解き直し完了":pass?(st.isCheck?"章クリア！":"ステージクリア！"):"もう一度挑戦";
    r.big.textContent=`${run.correct} / ${total} 問正解（${Math.round(base.rate*100)}%）`;
    r.big.style.color=pass?"var(--ok)":"var(--warn)";
    r.sub.textContent=already?"クリア記録は残ります。":pass?st.isCheck?"理解度チェックに合格しました。":next?.isCheck?"全ステージに合格しました。次は章末の理解度チェックです。":"合格ラインの4問に到達しました。":
      `あと${required-run.correct}問で合格です。${total}問にもう一度挑戦しましょう。`;
    r.weak.innerHTML=missed.map(q=>`<details class="lp-guide"><summary>${phases[q.phase]}　${esc(q.ask)}</summary>${recap(q,false)}<b>${esc(q.choices[0])}</b><p>${esc(q.explanation)}</p></details>`).join("");
    r.badge.innerHTML=`<div class="lp-chapter-progress"><strong>第${ch.no}章　${count(ch)} / ${list(ch).length} ステージ</strong>
      ${complete(ch)?'<span class="badge gold">章クリア・バッジ</span>':""}${dots(ch,next)}</div>`+
      (!next?"<h2>全章クリア！ コース修了です。</h2>"+(ch.id.startsWith("c")?"<p>マップから卒業試験に進めます。</p>":""):"");
    if(next) document.querySelector("#r-next").textContent=next===st?total+"問に再挑戦 →":code(next)+"　"+next.name+" →";
    return {cleared:pass,next:next?{stage:next}:null};
  }
  return {chart,stages,questions,units,list,check,checks,checkQuestions,count,complete,home,chapter,lesson,panel,recap,hint,feedback,finish,
    info,find,resolve,nextStage,resume,save,prompt,nextLabel,number,code,phases,record,mapCard,migrate,passed};
})(window);
