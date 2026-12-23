const {chromium}=require(process.env.PROBE_PLAYWRIGHT),assert=require('node:assert/strict');
const origin=process.env.PROBE_TEST_ORIGIN||'http://127.0.0.1:8791';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  const visit=async()=>{
   const context=await browser.newContext();const page=await context.newPage();const outbound=[];
   page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('data:'))outbound.push(r.url())});
   const result=page.waitForResponse(r=>r.url().endsWith('/api/visitor/fingerprint'),{timeout:20000});
   await page.goto(origin,{waitUntil:'domcontentloaded'});const response=await result;assert.equal(response.status(),200);const group=await response.json();
   const payload=response.request().postDataJSON();assert.ok(Object.values(payload.signals).filter(Boolean).length>=3,'at least three usable signals');
   const token=await page.evaluate(()=>localStorage.getItem('fl_visitor_token'));
   assert.ok(!outbound.some(u=>/fingerprint.com|fpjs.io|api.fpjs/.test(u)));
   return{context,page,group,token};
  };
  const a=await visit();if(process.env.PROBE_FP_DIAGNOSTIC){assert.equal(a.group.matchStatus,'diagnostic');assert.equal(a.group.groupId,null);await a.context.close();console.log('Live diagnostic fingerprint collection passed.');return}assert.ok(a.group.groupId);await a.context.close();
  const b=await visit();assert.notEqual(a.token,b.token);assert.equal(a.group.groupId,b.group.groupId);
  await b.page.waitForFunction(()=>document.body.textContent.includes('统计于') && document.querySelectorAll('.visitor-row').length>=2);
  assert.doesNotMatch(await b.page.locator('body').innerText(),/分组|纠正误合并|疑似同一浏览器|加载统计|生成 \/ 重试每日总结/);
  await b.page.setViewportSize({width:390,height:844});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await b.context.close();console.log('Browser fingerprint passed: actual rendering/audio signals, private context recreation, group continuity, local collection and mobile layout.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

