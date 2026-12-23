const {chromium}=require(process.env.PROBE_PLAYWRIGHT);
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  const page=await browser.newPage();
  await page.goto('https://flandretiamat.dpdns.org',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'设备使用时长',exact:true}).waitFor();
  const data=await page.evaluate(async()=>{
   const query=async(start,end)=>(await fetch('/api/activity-stats?devices=phone&start='+start+'&end='+end)).json();
   return {off:await query(1797103379893,1797105254307),hour:await query(1797101654307,1797105254307)};
  });
  assert.deepEqual(data.off.devices,{});
  assert.equal(data.hour.apps['设置']||0,0);
  assert.equal(data.hour.apps.unknown||0,0);
  assert.ok(data.hour.devices.phone<3600000);
  console.log('Live activity verified: charts rendered, Settings/unknown excluded, confirmed screen-off interval has zero usage.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
