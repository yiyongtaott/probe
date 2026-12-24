import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { PNG } from 'pngjs'

const origin = 'http://127.0.0.1:8787'
const out = fileURLToPath(new URL('../../.wrangler/scarlet-preview/',import.meta.url))
await mkdir(out,{recursive:true})
const browser = await chromium.launch(process.env.PROBE_CHANNEL ? {channel:process.env.PROBE_CHANNEL} : {})
try {
  const page = await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'no-preference'})
  await page.bringToFront()
  const waitPhase = (target, n) => target.waitForFunction(
    n => document.querySelector('.scarlet-scene')?.classList.contains('phase-'+n), n, { polling:'raf' },
  )
  const errors = [], api = []
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/')) api.push(request.url())})
  await page.route('https://destroy.spritefusion.com/**',route=>route.fulfill({contentType:'text/html',body:'<title>Game destination</title><p>Game navigation verified.</p>'}))
  await page.goto(origin+'/scarlet-entry?theme=dark&preview=1')
  await waitPhase(page,0)
  await waitPhase(page,3)
  await page.screenshot({path:out+'scarlet-desktop.png'})
  assert.equal(await page.getByRole('heading',{level:1}).innerText(),'红雾异变')
  assert.equal(await page.locator('.ability').innerText(),'摧毁一切程度的能力')
  assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex, nofollow')
  await page.waitForTimeout(1100)
  assert.match(page.url(),/preview=1/,'Preview must stay on the performance after its last phase')
  for (const size of [{width:390,height:844},{width:320,height:600},{width:844,height:390}]) {
    await page.setViewportSize(size)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    const actions = await page.locator('.preview-actions').boundingBox()
    assert.ok(actions.y>=0 && actions.y+actions.height<=size.height,'Preview actions must fit '+JSON.stringify(size))
  }
  await page.setViewportSize({width:390,height:844})
  await page.screenshot({path:out+'scarlet-mobile.png'})
  await page.getByRole('button',{name:'再次释放',exact:true}).click()
  await waitPhase(page,3)
  await page.getByRole('link',{name:'进入游戏',exact:true}).click()
  await page.waitForURL('https://destroy.spritefusion.com/**')
  assert.equal(new URL(page.url()).searchParams.get('url'),'flandretiamat.dpdns.org/map-dark')
  const normalStart = Date.now()
  await page.goto(origin+'/scarlet-entry?theme=light')
  await page.waitForURL('https://destroy.spritefusion.com/**',{timeout:15000})
  assert.ok(Date.now()-normalStart >= 1950,'Normal entrance must allow the complete performance')
  assert.equal(new URL(page.url()).searchParams.get('url'),'flandretiamat.dpdns.org/map-light')
  assert.deepEqual(api,[],'Entry must not mount dashboard reporting or request database content')
  assert.deepEqual(errors,[])
  const reduced = await browser.newPage({reducedMotion:'reduce'})
  await reduced.bringToFront()
  await reduced.route('https://destroy.spritefusion.com/**',route=>route.fulfill({contentType:'text/html',body:'<title>Game</title>'}))
  const reducedStart = Date.now()
  await reduced.goto(origin+'/scarlet-entry?theme=dark')
  await reduced.waitForURL('https://destroy.spritefusion.com/**',{timeout:15000})
  assert.ok(Date.now()-reducedStart >= 1950,'Reduced motion must not shorten the performance')
  await reduced.close()
  const paused = await browser.newPage({reducedMotion:'reduce'})
  await paused.bringToFront()
  await paused.clock.install()
  await paused.addInitScript(() => {
    window.scarletHidden = true
    Object.defineProperty(document,'hidden',{get:()=>window.scarletHidden,configurable:true})
  })
  await paused.goto(origin+'/scarlet-entry?preview=1')
  await paused.locator('.phase-0').waitFor()
  await paused.clock.runFor(12000)
  assert.equal(await paused.locator('.phase-0').count(),1,'A background tab must not consume the introduction')
  await paused.evaluate(()=>{window.scarletHidden=false;document.dispatchEvent(new Event('visibilitychange'))})
  await paused.clock.runFor(550)
  assert.equal(await paused.locator('.phase-1').count(),1)
  await paused.evaluate(()=>{window.scarletHidden=true;document.dispatchEvent(new Event('visibilitychange'))})
  await paused.clock.runFor(12000)
  assert.equal(await paused.locator('.phase-1').count(),1,'Switching away must pause the performance')
  await paused.evaluate(()=>{window.scarletHidden=false;document.dispatchEvent(new Event('visibilitychange'))})
  await paused.clock.runFor(550)
  assert.equal(await paused.locator('.phase-2').count(),1,'Returning must resume from the same point')
  await paused.close()
  const continuous = await browser.newPage({viewport:{width:640,height:480},reducedMotion:'reduce'})
  await continuous.bringToFront()
  await continuous.goto(origin+'/scarlet-entry?preview=1&motion=full')
  await continuous.locator('.scene-canvas').waitFor()
  await continuous.waitForFunction(()=>Number(document.querySelector('.scarlet-scene').dataset.frames)>2)
  const pictures = new Set(), stages = new Set()
  for(let i=0;i<10;i++) {
    await continuous.waitForTimeout(25)
    const picture=PNG.sync.read(await continuous.screenshot({clip:{x:500,y:100,width:100,height:100}}))
    pictures.add(createHash('sha256').update(picture.data).digest('hex'))
    stages.add(await continuous.locator('.scarlet-scene').getAttribute('class'))
  }
  assert.ok(pictures.size>=8,'Explicit animation must render continuous pixel changes even when system CSS animation is reduced')
  assert.ok(pictures.size>stages.size*2,'Visible animation must contain many frames within each label stage')
  console.log('Continuous image samples:',pictures.size,'distinct images across',stages.size,'label stages')
  await continuous.close()
  const fallback = await browser.newPage({viewport:{width:640,height:480}})
  await fallback.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2' ? null : get.call(this,type,...args)}
  })
  await fallback.goto(origin+'/scarlet-entry?preview=1&motion=full')
  await fallback.waitForFunction(()=>document.querySelector('.scarlet-scene')?.dataset.renderer==='canvas2d')
  await fallback.waitForFunction(()=>Number(document.querySelector('.scarlet-scene').dataset.frames)>5)
  await fallback.close()
  console.log('Scarlet entry passed: replay, responsive layouts, game destinations, full viewing time, visibility pause/resume, continuous pixels and Canvas fallback.')
} finally { await browser.close() }
