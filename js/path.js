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
    const {key,art,number}=unit;
    if(key==="k5-1" && slot===1)return "path-stock";
    if(key==="k2-1" && slot===0)return "path-shikin";
    if(key==="z1-1" && slot===0)return "path-zaimu";
    if(key==="c8-3")return ["qr5-1-f","qm1-check-e","qr5-1-g","qm2-1-b","path-bridge"][slot];
    if(key==="c0-1")return ["path-cash","qh2-3-c","qh2-3-b","qh2-3-a","path-keiri"][slot];
    if(key==="c2-3")return ["path-ticket","qm2-3-a","qr7-1-e","qh6-1-d","path-keiri"][slot];
    const at=(slot+phase)%5;
    return at===0 ? art.image : art.pool[(number+phase+at)%art.pool.length];
  }
  for (const track of tracks) {
    for (const ch of track.chapters) {
      const entries = content[ch.id];
      if (!entries || entries.length !== W.PATH_ART[ch.id].length) throw Error("単元数を確認 " + ch.id);
      byChapter[ch.id] = entries.map(({title, lesson, example, questions: rows}, i) => {
        const key = ch.id + "-" + (i+1);
        const art = W.PATH_ART[ch.id][i];
        const unit = {id:"u-"+key, key, title, lesson, example, art, number:i+1, chapter:ch};
        if (rows.length !== 20) throw Error(key+" は20問必要");
        ids.forEach((phase, block) => {
          const id = unit.id+"-"+phase;
          const name = title+"・"+phases[phase];
          stages[id] = {id, unit, phase, name, chapter:ch, pass:0.8, img:art.image};
          rows.slice(block*5,block*5+5).forEach(({stem, choices, why, hint},slot) => {
            questions.push({id:id+"-"+(slot+1), stage:id, slot, phase, type:"mc", field:ch.field,
              stem, choices, answer:0, img:illustration(unit,block,slot), hint, explanation:why,
              source:ch.name+" ／ "+title});
          });
        });
        return unit;
      });
    }
  }
  const units = ch => byChapter[ch.id] || [];
  const passed = u => done(u.id+"-C");
  const count = ch => units(ch).filter(passed).length;
  const complete = ch => !!units(ch).length && count(ch) === units(ch).length;
  const memory = u => Store.load().practice?.[u.id] || {};
  function due(u, now=Date.now()) {
    const r=memory(u);
    const origin=Date.parse(Store.stage(u.id+"-C")?.clearedAt);
    if (!origin) return 0;
    const age=(now-origin)/86400000, last=(Date.parse(r.D)-origin)/86400000;
    return age>=7 && !(last>=7) ? 7 : age>=1 && !(last>=1) ? 1 : 0;
  }
  function suggested(u) {
    const m=memory(u);
    if (passed(u)) return "D";
    if (m.retry) return "B";
    return !m.A ? "A" : !m.B ? "B" : "C";
  }
  function chart(u) {
    return `<img class="lp-chart" src="img/lessons/${u.key}.svg" alt="${esc(u.art.alt)}">
    <div class="lp-phone"><b>${esc(u.art.title)}</b>${u.art.items.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }
  function example(u) {
    return u.key==="c8-3" ? chart(u)+'<p>支払済みの在庫を想定し、ほかの増減はありません。最後の金額は口座の残高ではなく、月初からの変化です。</p>' :
      chart(u)+`<p><b>もう一つの例　</b>${esc(u.example)}</p>`;
  }
  function action(u,p,label,primary=false) {
    return `<button type="button" class="btn ${primary?"":"secondary"}" data-unit="${u.id}-${p}">${esc(label)}</button>`;
  }
  function bind(host,start) {
    host.querySelectorAll("[data-unit]").forEach(b=>b.onclick=()=>start(b.dataset.unit));
  }
  function home(host,chapters,start) {
    const list = chapters.flatMap(units);
    host.hidden = !list.length;
    host.innerHTML = "";
    if (!list.length) return;
    const resume = list.find(u=>!passed(u) && !u.chapter.stages.every(s=>done(s.id))) || list.find(u=>!passed(u));
    const reminders = list.filter(u=>due(u));
    host.innerHTML = `<div class="lp-overline">ステップ学習　${list.filter(passed).length} / ${list.length} 単元</div>
      ${resume?`<h2>${esc(resume.title)}</h2><p>見本を読んで、1回5問ずつ。基本と練習ではヒントを使えます。確認は5問中4問の正解で合格です。</p>
      ${action(resume,suggested(resume),phases[suggested(resume)]+"から始める →",true)}`:"<h2>全単元の確認に合格しました</h2>"}
      ${reminders.length?`<p>復習のめやすを迎えた単元が${reminders.length}件あります。</p>${action(reminders[0],"D",reminders[0].title+"を復習")}`:""}`;
    bind(host,start);
  }
  function chapter(host,ch,start) {
    const list=units(ch);
    host.innerHTML="";
    host.hidden=!list.length;
    if (!list.length) return;
    const next=list.find(u=>!passed(u));
    host.innerHTML=`<h2>ステップ学習　${count(ch)} / ${list.length} 単元</h2>
      <p class="muted">各5問。成績に入るのは「確認」だけです。慣れている人は確認からでも始められます。</p>`+
      list.map(u=>{
        const m=memory(u), rec=Store.stage(u.id+"-C");
        const label=rec ? "確認 "+Math.round(rec.best*100)+"点"+(passed(u)?"・合格":"") : "未確認";
        return `<article class="card lp-unit">
          <div class="lp-caption"><img src="img/${u.art.image}.jpg" alt="" loading="lazy"><div><div class="lp-overline">単元 ${u.number}　${label}</div><h2>${esc(u.title)}</h2></div></div>
          <p>${esc(u.lesson)}</p>
          <details><summary>図と例題を見る</summary>${example(u)}</details>
          <div class="lp-actions">${ids.map(p=>action(u,p,((p==="C"?passed(u):m[p])?"✓ ":"")+phases[p],u===next&&p===suggested(u))).join("")}</div>
          ${due(u)?'<p class="lp-overline">復習のタイミングです</p>':""}</article>`;
      }).join("");
    bind(host,start);
  }
  function lesson(st) {
    const u=st.unit;
    if(st.phase==="C")return "";
    return `<details class="card lp-guide" ${st.phase==="A"?"open":""}><summary>ミナの例題　${esc(u.title)}</summary>
      <p>${esc(u.lesson)}</p>${example(u)}</details>`;
  }
  function panel(q) {
    const {unit:u} = stages[q.stage];
    const amounts = [...new Set(q.stem.match(/[＋−+-]?[0-9０-９]+(?:[.,][0-9]+)*(?:万円|千円|円|月末|月|日|％|%|個|人|年|か月|時間|枚|袋|食|本|回)/g)||[])];
    const nums=amounts.length<=6 ? amounts : [];
    return `<div class="lp-scene"><img src="img/${q.img}.jpg" alt=""><div><span>ミナの学習ノート</span>
      <strong>${esc(u.title)}</strong>${nums.length?`<div class="lp-nums">${nums.map(a=>`<b>${esc(a)}</b>`).join("")}</div>`:""}</div></div>`;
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
  // 解き直しは対応する設問を先に出す。問題IDと選択肢の対応は変えない。
  function order(st, qs) {
    if (st.phase!=="D" && st.phase!=="B") return qs;
    const weak=memory(st.unit).weak || [];
    return qs.sort((a,b)=>Number(weak.includes(b.slot))-Number(weak.includes(a.slot)));
  }
  function finish(run,base,r) {
    const st=run.stage, u=st.unit, p=st.phase;
    const s=Store.load(); s.practice ||= {};
    const rec=s.practice[u.id] ||= {};
    rec[p]=base.at;
    const missed=run.qs.filter(q=>run.wrong.includes(q)||run.hard.includes(q.id));
    if(p==="C") {
      rec.weak=missed.map(q=>q.slot);
      rec.retry = run.correct < 4;
      rec.firstScore ??= run.correct;
      Store.recordStage(st.id,{rate:base.rate, sure:run.sure/5, cleared:!rec.retry, weak:missed.map(q=>q.id),
        log:{...base,chapter:st.chapter.id,chapterName:st.chapter.name,stage:st.id,stageName:st.name,cleared:!rec.retry,weak:missed.length?u.title:""}});
    } else {
      if(p==="B") rec.retry=false;
      // 復習と練習は「苦手」の状態だけを同期し、点数には混ぜない。
      Store.queueLog({...base,chapter:"review",chapterName:st.chapter.name,stage:"review",stageName:st.name,cleared:false,weak:missed.length?u.title:""});
    }
    const pass=p==="C" && run.correct>=4;
    r.title.textContent=p==="C"?(pass?"確認に合格しました":"もう少し練習しましょう"):phases[p]+"を終えました";
    r.big.textContent=run.correct+" / 5 問正解";r.big.style.color=(pass||p!=="C")?"var(--ok)":"var(--warn)";
    r.sub.textContent=p==="C"?"初回 "+rec.firstScore+"問正解 ・ 4問で合格":"この5問は成績に含みません";
    r.weak.innerHTML=missed.map(q=>`<details class="lp-guide"><summary>${esc(q.stem)}</summary><b>${esc(q.choices[0])}</b><p>${esc(q.explanation)}</p></details>`).join("");
    let target=p==="A"?"B":p==="B"?"C":p==="C"&&!pass?"B":p==="C"&&missed.length?"D":null;
    if(!target && !passed(u))target="C";
    const all=tracks.find(t=>t.chapters.includes(u.chapter)).chapters.flatMap(units);
    const following=all.slice(all.indexOf(u)+1).find(v=>!passed(v));
    const next=target?u:following;
    if (pass) r.badge.innerHTML='<p>明日と1週間後に、別の事例で復習しましょう。</p>';
    if (target==="D") r.badge.innerHTML+="<p>迷った箇所に対応する別の問題から復習できます。</p>";
    if(next){
      const phase=target||suggested(next);
      document.querySelector("#r-next").textContent=target?phases[phase]+"へ →":next.title+"へ →";
      return {cleared:pass,next:{stage:stages[next.id+"-"+phase]}};
    }
    return {cleared:pass,next:null};
  }
  return {chart,stages,questions,units,count,complete,home,chapter,lesson,panel,hint,feedback,order,finish,due};
})(window);
