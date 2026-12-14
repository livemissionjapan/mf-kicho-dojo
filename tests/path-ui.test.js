const test = require("node:test"), assert = require("node:assert/strict");
const {chromium}=require("playwright-core");
const {start}=require("./support/mockgas");
test("20問を順に進む。途中再開・飛び越し防止・再挑戦・章とコースの修了", {timeout:90000},async t=>{
 const s=await start();s.props.SELF_REGISTER="1";t.after(()=>s.close());
 const b=await chromium.launch({channel:"chrome",headless:true});t.after(()=>b.close());
 const p=await b.newPage({viewport:{width:375,height:810}});
 p.setDefaultTimeout(6000);
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 await p.goto(s.url);await p.fill("#name-input","path@example.com");await p.fill("#pin-input","12345678");await p.click("#name-go");
 const enter=async()=>{await p.click("#go-keiri");await p.click("#lp-home button")};
 const current=()=>p.evaluate(()=>{const c=KichoDojo.current;return c.qs[c.i]?.id});
 const solve=async(n,wrong=[])=>p.evaluate(({n,wrong})=>{
   for(let i=0;i<n;i++){
     document.querySelector('#q-body [data-idx="'+(wrong.includes(i)?1:0)+'"]').click();
     document.querySelector('#q-next').click();
   }
 },{n,wrong});
 const result=async()=>p.waitForSelector("#result.active");
 await enter();
 assert.equal(await current(),"u-c0-1-A-1");
 await solve(6);assert.equal(await current(),"u-c0-1-B-2");
 await p.reload();await enter();assert.equal(await current(),"u-c0-1-B-2");
 await p.evaluate(()=>KichoDojo.startStage("u-c8-3-C"));
 assert.equal(await current(),"u-c0-1-B-2");
 await solve(4);assert.equal(await p.locator("#q-body .lp-hint").count(),0);
 await solve(3,[0,1]); await p.reload();await enter();
 assert.equal(await current(),"u-c0-1-C-4");
 await solve(2);assert.equal(await current(),"u-c0-1-D-1");
 assert.equal(await p.evaluate(()=>Store.stage("u-c0-1")),null);
 await solve(5);await result();
 assert.equal(await p.evaluate(()=>Store.stage("u-c0-1").cleared),false);
 await p.click("#r-next");assert.equal(await current(),"u-c0-1-C-1");
 assert.equal(await p.evaluate(()=>KichoDojo.current.qs.length),5);
 await solve(5,[2]);await result();
 assert.equal(await p.evaluate(()=>Store.stage("u-c0-1").cleared),true);
 await p.click("#r-next");assert.equal(await current(),"u-c0-2-A-1");
 await solve(15);assert.equal(await current(),"u-c0-2-D-1");
 assert.equal(await p.evaluate(()=>Store.stage("u-c0-2")),null);
 await solve(5);await result();
 await p.click("#r-next");await solve(20,[10]);await result();
 await p.click("#r-next");await solve(20);await result();
 assert.match(await p.innerText("#r-badge"),/章クリア/);
 await p.click("#r-next");assert.equal(await current(),"u-c0-3-A-1");
 await p.evaluate(()=>KichoDojo.startStage("s0-4-2"));await solve(5,[3]);await result();await p.click("#r-weak button");
 assert.equal(await p.locator("#lp-units details[open]").count(),1);
 await p.evaluate(()=>KichoDojo.startStage("u-c8-3-A"));
 assert.equal(await current(),"u-c0-3-A-1");
 await p.evaluate(()=>{
   for(const u of ZAIMU.chapters.flatMap(LearningPath.units).slice(0,-1)) Store.load().stages[u.id]={cleared:true};
   KichoDojo.startStage("u-z4-2");
 });
 await solve(20);await result();assert.match(await p.innerText("#r-badge"),/コース修了/);
 await p.click("#r-next");await p.waitForSelector("#home.active");
 assert.match(await p.innerText("#lp-home"),/コース修了/);
 assert.deepEqual(errors,[]);
});
