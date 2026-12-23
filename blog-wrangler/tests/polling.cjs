const {chromium}=require(process.env.PROBE_PLAYWRIGHT)
const assert=require('node:assert/strict')
const origin=process.env.PROBE_TEST_ORIGIN||'http://127.0.0.1:8787'
;(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
 try {
  const page=await browser.newPage()
  await page.clock.install()
  let polls=0
  const heavy=[]
  await page.route('**/api/sync?**', route=>{
    polls++
    return polls===1?route.fulfill({json:{deviceData:{devices:{phone:'Polling fixture'},times:{},lastSeen:{phone:Date.now()},extra:{}},chatHistory:[]}}):
      route.fulfill({status:503,json:{code:7500}})
  })
  page.on('request',r=>{if(/api\/(history|activity-stats|ai-data|admin\/resources)/.test(r.url()))heavy.push(r.url())})
  await page.goto(origin,{waitUntil:'networkidle'})
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(1800000)
  assert.equal(polls,1)
  await page.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pageshow'))
  })
  await page.getByText(/D1 今日读取额度/).waitFor({timeout:5000})
  assert.equal(polls,2)
  await page.clock.fastForward(60000)
  assert.equal(polls,2)
  assert.match(await page.locator('body').innerText(),/Polling fixture/)
  await page.locator('.history-panel select').first().selectOption('3600000')
  assert.deepEqual(heavy.map(u=>new URL(u).pathname).sort(),['/api/activity-stats','/api/history'])
  console.log('Passed hidden 30 minutes, foreground sync, quota pause, retained data, idle filters')
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
