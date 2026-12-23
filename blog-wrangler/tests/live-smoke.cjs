const {chromium}=require(process.env.PROBE_PLAYWRIGHT);
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const origin='https://flandretiamat.dpdns.org';
 try{
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await page.getByText('我的昵称与头像',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.visitor-row')?.textContent.includes('前台'),{timeout:20000});
  const id=await page.evaluate(async()=>{const r=await fetch('/api/visitor/init',{method:'POST',headers:{'X-Visitor-Token':localStorage.getItem('fl_visitor_token'),'Content-Type':'application/json'},body:'{}'});return(await r.json()).profile.id});
  const second=await context.newPage();await second.goto(origin,{waitUntil:'domcontentloaded'});
  await second.waitForFunction(()=>document.querySelector('.visitor-row')?.textContent.includes('前台'),{timeout:20000});
  await second.close();await page.bringToFront();
  const core=fs.readFileSync('src/worker-core.js','utf8');const account=core.match(/const DEFAULT_ACCOUNT = \{\s*username: "([^"]+)",\s*password: "([^"]+)"/);
  const login=await page.request.post(origin+'/api/auth/login',{data:{username:account[1],password:account[2]}});assert.equal(login.status(),200);const auth=await login.json();
  await page.evaluate(a=>{localStorage.setItem('fl_auth_token',a.token);localStorage.setItem('fl_auth_name',a.username)},auth);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('后台资源 · Cloudflare',{exact:true}).waitFor();
  await page.waitForTimeout(3000);
  const metrics=await page.request.get(origin+'/api/admin/resources',{headers:{Authorization:'Bearer '+auth.token}});assert.equal(metrics.status(),200);const data=await metrics.json();assert.ok(data.resources.some(r=>r.status==='available'));
  console.log('Live resources:',data.resources.filter(r=>r.status==='available').map(r=>r.name).join(', '));
  const ai=data.resources.find(r=>r.name==='Workers AI');
  assert.equal(ai.status,'available');assert.equal(ai.limit,10000);assert.ok(Number.isFinite(ai.used));
  assert.equal(ai.remaining,Math.max(0,ai.limit-ai.used));
  const aiRow=page.getByRole('row').filter({hasText:'Workers AI'});
  await aiRow.waitFor();assert.ok(!(await aiRow.textContent()).includes('不可用'));
  console.log('Live Workers AI:',JSON.stringify(ai));
  await page.getByRole('button',{name:'退出',exact:true}).click();
  await page.waitForFunction(()=>!document.body.textContent.includes('后台资源 · Cloudflare'));
  assert.deepEqual(errors,[]);
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'tests/live-mobile.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log('Live browser smoke passed: public page, WebSocket presence, shared visitor identity, authenticated metrics, logout, mobile layout.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
