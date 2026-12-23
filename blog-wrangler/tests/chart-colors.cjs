const {chromium}=require(process.env.PROBE_PLAYWRIGHT);
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const origin=process.env.PROBE_TEST_ORIGIN||'http://127.0.0.1:8787';
  const fixture={selected:['desktop','phone','notebook'],start:1,end:2,updatedAt:2,devices:{phone:3600000,desktop:3600000,notebook:7200000},apps:{Editor:14400000},days:{'2026-12-12':14400000},
   appsByDevice:{phone:{Editor:3600000},desktop:{Editor:3600000},notebook:{Editor:7200000}},
   daysByDevice:{'2026-12-12':{phone:3600000,desktop:3600000,notebook:7200000}}};
  await page.route('**/api/activity-stats?**',route=>route.fulfill({json:fixture}));
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'加载统计'}).click();
  await page.locator('.chart-segment').first().waitFor();
  const colors={notebook:'rgb(251, 146, 60)',phone:'rgb(96, 165, 250)',desktop:'rgb(74, 222, 128)'};
  for(const [device,color] of Object.entries(colors)){
   const segments=page.locator(`.chart-segment[data-device="${device}"]`);
   assert.equal(await segments.count(),3);
   for(const segment of await segments.all())assert.equal(await segment.evaluate(el=>getComputedStyle(el).backgroundColor),color);
  }
  const apps=page.locator('.chart-card').filter({has:page.getByRole('heading',{name:'应用 / 窗口 TOP 10',exact:true})});
  assert.equal(await apps.locator('.chart-row').count(),3);
  for(const name of ['笔记本电脑','手机','台式电脑'])assert.ok((await apps.textContent()).includes(name));
  const daily=page.locator('.chart-card').filter({has:page.getByRole('heading',{name:'每日趋势 · 北京时间',exact:true})});
  assert.deepEqual(await daily.locator('.chart-segment').evaluateAll(els=>els.map(el=>[el.dataset.device,el.style.width])),[['notebook','50%'],['phone','25%'],['desktop','25%']]);
  await page.locator('.activity-charts').screenshot({path:'.wrangler/chart-colors-test.png'});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('Chart colors passed: fixed mapping across cards, same-name app attribution, 50/25/25 daily stack, mobile width.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
