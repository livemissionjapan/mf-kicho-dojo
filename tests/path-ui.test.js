const test = require("node:test"), assert = require("node:assert/strict");
const {chromium}=require("playwright-core");
const {start}=require("./support/mockgas");
test("ステップ学習の遷移・採点・復習と旧0-9の補講", {timeout:90000},async t=>{
 const s=await start();s.props.SELF_REGISTER="1";t.after(()=>s.close());
 const b=await chromium.launch({channel:"chrome",headless:true});t.after(()=>b.close());
 const p=await b.newPage({viewport:{width:375,height:810}});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 await p.goto(s.url);await p.fill("#name-input","path@example.com");await p.fill("#pin-input","12345678");await p.click("#name-go");
 await p.click("#go-keiri");await p.click("#lp-home button");
 const solve=async(wrong=[])=>{
   await p.evaluate(wrong=>{
     for(let i=0;i<5;i++){
       document.querySelector('#q-body [data-idx="'+(wrong.includes(i)?1:0)+'"]').click();
       document.querySelector('#q-next').click();
     }
   },wrong);
   await p.waitForSelector("#result.active");
 };
 assert.equal(await p.locator(".lp-hint").count(),1);await solve();await p.click("#r-next");await solve();
 assert.equal(await p.evaluate(()=>Object.keys(Store.load().stages).length),0);
 await p.click("#r-next");assert.equal(await p.locator(".lp-hint").count(),0);
 await solve([2]);assert.equal(await p.evaluate(()=>Store.stage("u-c0-1-C").cleared),true);
 await p.click("#r-next");assert.equal(await p.evaluate(()=>KichoDojo.current.qs[0].id),"u-c0-1-D-3");
 await solve();await p.evaluate(()=>KichoDojo.startStage("u-z1-1-C"));await solve([0,3]);await p.click("#r-next");
 assert.equal(await p.evaluate(()=>KichoDojo.current.stage.id),"u-z1-1-B");
 await p.evaluate(()=>KichoDojo.startStage("s0-4-2"));await solve([3]);await p.click("#r-weak button");
 assert.equal(await p.evaluate(()=>KichoDojo.current.stage.id),"u-c8-3-A");
 assert.deepEqual(errors,[]);
});
