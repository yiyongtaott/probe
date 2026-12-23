const {chromium}=require(process.env.PROBE_PLAYWRIGHT);
const assert=require('node:assert/strict');
const fs=require('node:fs');
const origin=process.env.PROBE_TEST_ORIGIN||'http://127.0.0.1:8787';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const heavy=[]
 page.on('request',r=>{if(/api\/(history|ai-data|activity-stats|admin\/resources)/.test(r.url()))heavy.push(r.url())})
 const bad=[];page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=500)bad.push(r.url()+': '+r.status())});
 try{
  await page.goto(origin,{waitUntil:'networkidle'});
  assert.deepEqual(heavy.map(u=>new URL(u).pathname).sort(),['/api/activity-stats','/api/history'])
  await page.getByText('我的昵称与头像',{exact:true}).click();
  await page.getByLabel('昵称',{exact:true}).fill('Browser smoke');
  await page.getByRole('button',{name:'保存昵称',exact:true}).click();
  await page.getByRole('button',{name:'选择头像 4',exact:true}).click();
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#a78bfa';x.fillRect(0,0,128,128);return c.toDataURL().split(',')[1]});
  await page.locator('input[type=file]').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(()=>[...document.querySelectorAll('img[alt="访客头像"]')].some(i=>i.complete&&i.naturalWidth===128));
  await page.getByText('估计入睡时间 · 北京时间',{exact:true}).waitFor();
  assert.equal(await page.locator('text=后台资源 · Cloudflare').count(),0);
  await page.screenshot({path:'.wrangler/desktop-smoke.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'.wrangler/mobile-smoke.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Mobile horizontal overflow');
  const token=await page.evaluate(()=>localStorage.getItem('fl_visitor_token'));
  await page.reload({waitUntil:'networkidle'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('fl_visitor_token')),token);
  // Exercise the existing local development account without printing its credentials.
  const core=fs.readFileSync('src/worker-core.js','utf8');
  const account=core.match(/const DEFAULT_ACCOUNT = \{\s*username: "([^"]+)",\s*password: "([^"]+)"/);
  assert.ok(account,'Local development account fixture');
  const login=await page.request.post(origin+'/api/auth/login',{data:{username:account[1],password:account[2]}});
  assert.equal(login.status(),200);
  const auth=await login.json();
  await page.evaluate(a=>{localStorage.setItem('fl_auth_token',a.token);localStorage.setItem('fl_auth_name',a.username)},auth);
  heavy.length=0
  await page.reload({waitUntil:'networkidle'});
  await page.getByText('后台资源 · Cloudflare',{exact:true}).waitFor();
  assert.deepEqual(heavy.map(u=>new URL(u).pathname).sort(),['/api/activity-stats','/api/admin/resources','/api/history'])
  await page.getByRole('button',{name:'查询历史'}).click()
  await page.waitForFunction(()=>!document.body.textContent.includes('加载中...'))
  assert.equal(heavy.filter(u=>u.includes('/api/history')).length,1)
  await page.getByRole('button',{name:'退出',exact:true}).click();
  await page.waitForFunction(()=>!document.body.textContent.includes('后台资源 · Cloudflare'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('fl_auth_token')),null);
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  console.log('Browser smoke passed: avatar decode, persistent identity, sleep charts, login/logout resource panel, desktop and mobile layout.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
