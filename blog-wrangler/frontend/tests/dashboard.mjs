import { readFileSync } from 'node:fs'
import { embedSnapshot } from '../../src/game-page.js'
// Exercise the production build with deterministic API data. No live requests or D1 writes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, webkit, firefox } from 'playwright'

const path = relative => fileURLToPath(new URL(relative, import.meta.url))
const require = createRequire(import.meta.url)
const browserName = process.env.PROBE_BROWSER || 'chromium'
const engine = { chromium, webkit, firefox }[browserName]
const browser = await engine.launch(process.env.PROBE_CHANNEL ? { channel:process.env.PROBE_CHANNEL } : {})
const preview = !!process.env.PROBE_SCREENSHOTS
const origin = 'http://127.0.0.1:8787'
const issues = []
const requests = []
const now = Date.now()
const hour = 3600000
const today = new Date(now + 8*hour).toISOString().slice(0,10)
const midnight = Date.parse(today+'T00:00:00+08:00')
const days = Array.from({length:30}, (_,i) => {
  const t = midnight - (30-i)*24*hour
  const day = new Date(t+8*hour).toISOString().slice(0,10)
  const bedtime = t+Math.round((Math.sin(i)*2+.8)*hour)
  if (i===4 || i===6 || i===22) return {day}
  return { day, bedtime, wakeTime:bedtime+Math.round((7.5+Math.sin(i/2))*hour) }
})
const messages = Array.from({length:100},(_,i)=>({
  id:i+1, user:i%2?'云间客':'旅人', message:i%2?'今晚的月亮真漂亮。':'刚看完今天的报告。', timestamp:now-(100-i)*60000,
  sessionId:i%2?'other':'visitor',
}))
const visitor = {
  id:'visitor',userName:'旅人',preset:0,isSelf:true,state:'foreground',lastSeen:now,
  times:{visitFg:684000, visitBg:35000, fg:14628000, bg:700000},
}
const names = ['Workers','D1 reads','D1 writes','D1 storage','KV reads','KV writes','KV storage','Durable Objects','Workers AI']
const resources = names.map((name,i)=>({
  name, unit:i===3 || i===6 ? 'bytes' : i===1||i===2 ? 'rows' : i===8 ? 'neurons' : 'requests',
  used:[453,2786410,1321,52457472,13,1,2092,31,null][i],
  limit:[100000,5000000,100000,5000000000,100000,1000,1000000000,30,10000][i],
})).map(r=>({...r,remaining:r.used==null?null:Math.max(0,r.limit-r.used)}))
const stats = {
  start:now-7*24*hour,end:now,updatedAt:now,selected:['desktop','notebook','phone'],
  devices:{notebook:14*hour,phone:7*hour,desktop:7*hour},
  appsByDevice:{ notebook:{'Studio':6*hour,'Visual Studio Code':4*hour,'音乐':3*hour,'日历':hour},
    phone:{'Studio':3*hour,'地图':2*hour,'播客':2*hour}, desktop:{'Studio':4*hour,'视频剪辑':2*hour,'照片':hour} },
  days:{},daysByDevice:{},
}
days.slice(-7).forEach(({day},idx)=>{
  const n=[4,3,2,5,6,5,3][idx]*hour
  stats.days[day]=n
  stats.daysByDevice[day]={notebook:n*.5,desktop:n*.25,phone:n*.25}
})
const longTitle = '工作区 · '+'项目进度'.repeat(55)
const history = Array.from({length:80},(_,i)=>({
  id:81-i,window_title:['Visual Studio Code','地图','Studio',longTitle][i%4],device_id:['notebook','phone','desktop','notebook'][i%4],
  duration_ms:175000,recorded_at:now-300000*i,wifi:'Lake House',battery:'85% · 充电中',
}))
const daily = {latest:{start_ms:midnight-17*hour,end_ms:midnight+7*hour,
  summary:'**今日活动**\n上午用笔记本整理了项目文档，下午在台式电脑上完成视频剪辑。晚间主要用手机听音乐和播客。\n\n**设备**\n* **笔记本电脑** 主要用于开发和写作。\n* **手机** 主要用于音乐。\n<em>文本</em>'}}
let failedSend = true
let loggedIn = false
let failure = ''
const mediaRequests = []
let mediaFailure = false
// A deterministic silent WAV exercises actual browser media playback offline.
const wav = Buffer.alloc(44 + 8000 * 2 * 30)
wav.write('RIFF',0); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28)
wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34)
wav.write('data',36); wav.writeUInt32LE(wav.length-44,40)
const count = endpoint => requests.filter(p => p===endpoint).length

async function mock(route) {
  const req = route.request()
  const url = new URL(req.url())
  const p = url.pathname
  if ((url.origin === 'https://incompetech.com' && p.endsWith('.mp3')) || (url.origin === 'https://music.163.com' && p === '/song/media/outer/url')) {
    mediaRequests.push(p)
    if (mediaFailure) return route.abort()
    const range = req.headers().range?.match(/bytes=(\d+)-(\d*)/)
    const start = range ? Number(range[1]) : 0
    const end = range?.[2] ? Number(range[2]) : wav.length-1
    return route.fulfill({status:range ? 206 : 200,contentType:'audio/wav',body:wav.subarray(start,end+1),
      headers:{'accept-ranges':'bytes', ...(range ? {'content-range':`bytes ${start}-${end}/${wav.length}`} : {})}})
  }
  if (url.origin !== origin) {
    issues.push('Off-site request '+url.origin)
    return route.abort()
  }
  if (p.startsWith('/map-')) {
    const manifest=JSON.parse(readFileSync(path('../dist/game-media.json'),'utf8'))
    const artwork=role=>'data:image/webp;base64,'+readFileSync(path('../dist'+manifest.images[role]),'base64')
    const html = embedSnapshot(readFileSync(path('../dist/index.html'),'utf8'), {
      at:now, '/api/sync':{deviceData:{devices:{desktop:'Studio'},times:{},lastSeen:{desktop:now},extra:{}},chatHistory:messages.slice(-30)},
      '/api/history':{ history:history.slice(0,20),done:true }, '/api/activity-stats':stats,
      '/api/sleep':{days,updatedAt:now}, '/api/daily-summary':daily,
      '/api/visitor-stats':{totalVisitors:358,todayVisitors:18,recentVisitors:[{hash:'map-visitor',userName:'星河',preset:2,lastSeen:now,times:{fg:10000,bg:2000}}]},
      media:{wallpaper:artwork(p.endsWith('light')?'light':'dark'),mascot:artwork('mascot')},avatars:{}
    })
    return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
  }
  if (p==='/' || p.startsWith('/assets/') || p.startsWith('/wallpapers/') || p.startsWith('/icons/') || p==='/probe.svg' || p==='/manifest.webmanifest') {
    return route.fulfill({path:path('../dist'+(p==='/' ? '/index.html':p))})
  }
  requests.push(p)
  const ok = json=>route.fulfill({json})
  const fail = () => route.fulfill({status:503,json:{error:'hidden internal details'}})
  if (p===failure) return fail()
  const q = url.searchParams
  switch(p) {
    case '/api/sync': {
      const devices = {desktop:'Studio',notebook:'Visual Studio Code · Probe',phone:'音乐'}
      if (loggedIn) devices['宝宝手机']='私人设备'
      return ok({deviceData:{devices,times:{},lastSeen:{desktop:now-2*hour,notebook:now,phone:now,'宝宝手机':now},
        extra:{notebook:{wifi:'Lake House',battery:'85% · 充电中'},phone:{battery:'65%'}}},
        chatHistory:messages.filter(m=>m.id>Number(q.get('since')))})
    }
    case '/api/history':
      if(q.get('cursorTs')) return ok({history:[{...history[0],window_title:'上一天的记录'}],done:true})
      return ok({history:history.slice(0,Number(q.get('pageSize'))).map(r=>({...r,lan:'192.0.2.5'})),
        done:false,nextTs:now-500000,nextId:1})
    case '/api/activity-stats':return ok(stats)
    case '/api/sleep':return ok({days, updatedAt:midnight-5*hour})
    case '/api/daily-summary':return ok(daily)
    case '/api/visitor/init':return ok({profile:{id:visitor.id,name:visitor.userName}})
    case '/api/visitor/ticket':return ok({ticket:'local'})
    case '/api/visitor-stats':return ok({totalVisitors:358,todayVisitors:18,recentVisitors:[
      {...visitor,hash:visitor.id},...['云间客','星河','小满'].map((userName,index)=>({
        ...visitor, hash:'other'+index, id:undefined, isSelf:false, userName, preset:index+1,
      })),
    ]})
    case '/api/visitor/fingerprint':case '/api/visitor/leave':return ok({})
    case '/api/auth/login':
      loggedIn=true
      return ok({username:'user',token:'local-test',device:{name:'宝宝手机'},
        profile:{provider:'google',model:'demo',baseUrl:'',apiKey:'local-only'}})
    case '/api/auth/logout':
      loggedIn=false
      return ok({})
    case '/api/admin/resources':return loggedIn?ok({resources}):fail()
    case '/api/ai-data':return ok({merged:[{device:'phone',start:now-10000,end:now,window:'音乐'}]})
    case '/api/ai-summary':return ok({summary:'**测试报告**',usedToday:1})
    case '/api/ai-usage':return ok({usage:{cf:1}})
    case '/api/chat':
      if (failedSend) {failedSend=false;return fail()}
      messages.push({ ...req.postDataJSON(),id:messages.length+1,timestamp:Date.now() })
      return ok({success:true})
    default:
      issues.push('Unexpected route '+p)
      return route.abort()
  }
}
async function checkLayout(page,width,mode) {
  await page.setViewportSize({width,height:width>760?960:844})
  await page.evaluate(()=>document.fonts.ready)
  const layout = await page.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect()
    return {
      width:document.documentElement.scrollWidth,
      height:box('body').height,
      chat:box('.chat').height,
      main:box('main').width,
      nav:box('nav').bottom,
      hero:box('.hero').height,
      landscape:document.querySelector('.wall img:last-child').src,
    }
  })
  assert.ok(layout.width<=width, 'Overflow at '+width+' '+JSON.stringify(layout))
  assert.ok(layout.height>1700 && layout.main>width*.4 && layout.chat<710 && layout.hero>140, JSON.stringify(layout))
  assert.ok(layout.nav<=110, 'Waybar should fit above content at '+width)
  assert.match(layout.landscape,mode==='light'?/daylight/:/twilight/)
}
async function capture(page,name) {
  if (!preview) return
  const out=path('../../.wrangler/ui/')
  await mkdir(out,{recursive:true})
  await page.waitForTimeout(200)
  await page.screenshot({path:out+browserName+'-'+name+'.png'})
}
async function checkA11y(page) {
  if (browserName!=='chromium') return
  if (!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
  const violations = await page.evaluate(async () => (await window.axe.run(document,{
    runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']},
  })).violations.map(v => [v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]))
  if (violations.length) issues.push(violations)
}
try {
  const page = await browser.newPage({viewport:{width:1440,height:960},hasTouch:true,reducedMotion:'reduce',timezoneId:'America/Chicago'})
  await page.addInitScript(() => { window.RTCPeerConnection = undefined; window.__PROBE_DNS_LEAK_DISABLED__ = true })
  page.setDefaultTimeout(6500)
  page.on('pageerror', e=>issues.push(e.message))
  await page.route('**/*',mock)
  await page.routeWebSocket('**/api/presence**',ws=>{
    ws.onMessage(()=>ws.send(JSON.stringify({type:'snapshot',visitors:[{
      ...visitor,...(loggedIn?{ip:'2001:db8::42',ipv4:'192.0.2.1'}:{}),
    }]})))
  })
  const btn = name=>page.getByRole('button',{name,exact:true})
  const text = value=>page.getByText(value,{exact:true})
  const show = async id => {
    await page.locator('nav [href="#'+id+'"]').click()
    await page.waitForFunction(id => document.querySelector('nav a[aria-current]')?.hash==='#'+id,id)
  }
  const close = () => page.locator('dialog[open] [aria-label="关闭"]').click()
  await page.goto(origin)
  const dock = page.locator('.music-dock')
  await dock.waitFor()
  // The wallpaper button must work on the very first click after cold mount, with no lazy chunk.
  await btn('壁纸与收藏').click()
  await page.locator('dialog[open]').getByRole('heading',{name:'壁纸与收藏'}).waitFor()
  assert.equal(await page.locator('dialog[open]').getByRole('button',{name:'自动轮换',exact:true}).getAttribute('aria-pressed'),'true')
  assert.match(await page.locator('dialog[open]').getByRole('status').innerText(),/每 15 秒切换/)
  await close()
  assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'),'/manifest.webmanifest')
  assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),'https://flandretiamat.dpdns.org/og-image.jpg')
  assert.match(await page.locator('link[rel="preload"][as="font"]').getAttribute('href'),/\.woff2$/)
  assert.match(await page.locator('link[rel="preload"][as="image"]').getAttribute('href'),/mascot-/)
  const manifest = await page.evaluate(async()=>await (await fetch('/manifest.webmanifest')).json())
  assert.equal(manifest.icons.length,2)
  assert.equal(manifest.display,'standalone')
  assert.deepEqual(manifest.shortcuts.map(item=>item.url),['/#history','/#statistics','/#sleep','/#chat'])
  assert.equal(await dock.locator('.song-info strong').innerText(),'A Joyful Moment')
  assert.equal(await dock.locator('audio').getAttribute('src'),null)
  assert.deepEqual(mediaRequests,[], 'Music must not load before user interaction')
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  assert.equal(await dock.locator('.track').count(),7)
  assert.match(await dock.locator('.track').first().innerText(),/A Joyful Moment/)
  assert.match(await dock.locator('.track').last().innerText(),/ED The Final Act/)
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  await btn('登录').click()
  await btn('图片与音乐').click()
  const media = page.locator('.media-settings')
  await media.getByLabel('资源类型').selectOption('music')
  await media.getByLabel('资源名称').fill('Easy Lemon')
  await media.getByLabel('歌手',{exact:true}).fill('Test Artist')
  await media.getByLabel('资源链接',{exact:true}).fill('https://incompetech.com/music/royalty-free/mp3-royaltyfree/Easy%20Lemon.mp3')
  await media.getByRole('button',{name:'添加资源链接',exact:true}).click()
  assert.equal(await media.locator('li').count(),1)
  await media.getByLabel('资源链接',{exact:true}).fill('http://example.com/unsafe.mp3')
  await media.getByRole('button',{name:'添加资源链接',exact:true}).click()
  await media.getByRole('alert').waitFor()
  assert.equal(await media.locator('li').count(),1)
  await media.getByLabel('资源名称').fill('Night Track')
  await media.getByLabel('资源链接',{exact:true}).fill('https://incompetech.com/night.mp3')
  await media.getByRole('button',{name:'添加资源链接',exact:true}).click()
  await media.getByLabel('资源类型').selectOption('image')
  await media.locator('input[type=file]').setInputFiles(path('../media/images/winter.webp'))
  await page.waitForFunction(()=>document.querySelector('.wall img')?.src.startsWith('blob:'))
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem('probe-personal-media-v1')),/blob:/)
  await media.getByRole('button',{name:'移除资源 winter.webp',exact:true}).click()
  await page.getByRole('button',{name:'外观',exact:true}).click()
  const appearance = page.locator('.appearance-settings')
  await appearance.waitFor()
  await checkA11y(page)
  await appearance.getByRole('button',{name:/跟随系统/}).click()
  await page.emulateMedia({colorScheme:'light'})
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light')
  await page.emulateMedia({colorScheme:'dark'})
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
  await appearance.getByRole('button',{name:/深色/}).click()
  assert.equal(await page.evaluate(()=>localStorage.getItem('probe_theme_mode')),'dark')
  await close()
  await dock.getByRole('button',{name:'播放音乐',exact:true}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  assert.equal(await dock.locator('audio').evaluate(el=>el.paused),false)
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.music-dock audio').paused)
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  await dock.locator('.track').filter({hasText:'Easy Lemon'}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  assert.match(mediaRequests.at(-1),/Easy%20Lemon/)
  await page.waitForFunction(()=>!document.querySelector('.music-dock input[aria-label="播放进度"]').disabled)
  await dock.getByLabel('播放进度').evaluate(el=>{el.value='10';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await page.waitForFunction(()=>document.querySelector('.music-dock audio').currentTime>=9)
  assert.ok(await dock.locator('audio').evaluate(el=>el.currentTime)>=9)
  await dock.getByLabel('音量',{exact:true}).evaluate(el=>{el.value='.25';el.dispatchEvent(new Event('input',{bubbles:true}))})
  assert.equal(await dock.locator('audio').evaluate(el=>el.volume),.25)
  assert.equal(await page.evaluate(()=>localStorage.getItem('probe-music-volume')),'0.25')
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  mediaFailure = true
  await dock.getByRole('button',{name:'上一首',exact:true}).click()
  await dock.getByText('音源暂时不可用，请重试或切换曲目',{exact:true}).waitFor()
  assert.match(await dock.getByRole('status').innerText(),/音源暂时不可用/)
  mediaFailure = false
  await dock.getByRole('button',{name:'下一首',exact:true}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  await dock.getByRole('button',{name:'收起音乐播放器',exact:true}).last().click()
  assert.match(await dock.getAttribute('class'),/folded/)
  await dock.getByRole('button',{name:'展开音乐播放器',exact:true}).click()
  await page.screenshot({path:path('../../.wrangler/music-desktop.png')})
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  await dock.locator('.track').filter({hasText:'Night Track'}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  await dock.getByRole('button',{name:'管理图片与音乐',exact:true}).click()
  await media.getByRole('button',{name:'移除资源 Easy Lemon',exact:true}).click()
  assert.equal(await dock.locator('.song-info strong').innerText(),'Night Track','Removing an earlier track must preserve the selection')
  await close()
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  await dock.locator('.track').filter({hasText:'Night Track'}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  assert.equal(await dock.getByLabel('播放进度').isDisabled(),false,'Reselecting the same track must keep seek available')
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  await dock.getByRole('button',{name:'管理图片与音乐',exact:true}).click()
  await media.getByRole('button',{name:'移除资源 Night Track',exact:true}).click()
  await close()
  await dock.getByRole('button',{name:'歌单',exact:true}).click()
  assert.equal(await dock.locator('.track').count(),7)
  const loopButton = dock.getByRole('button',{name:/循环模式/})
  assert.match(await loopButton.innerText(),/列表循环/)
  await loopButton.click()
  assert.match(await loopButton.innerText(),/单曲循环/)
  await loopButton.click()
  assert.match(await loopButton.innerText(),/不循环/)
  await loopButton.click()
  assert.match(await loopButton.innerText(),/列表循环/)
  const shuffleButton = dock.getByRole('button',{name:/随机播放/})
  assert.match(await shuffleButton.innerText(),/随机：关闭/)
  await shuffleButton.click()
  assert.equal(await shuffleButton.getAttribute('aria-pressed'),'true')
  assert.equal(await page.evaluate(()=>localStorage.getItem('probe-music-shuffle')),'1')
  const beforeShuffle = await dock.locator('.song-info strong').innerText()
  await dock.getByRole('button',{name:'下一首',exact:true}).click()
  await page.waitForFunction(previous=>document.querySelector('.music-dock .song-info strong')?.textContent!==previous,beforeShuffle)
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.music-dock audio').paused)
  await dock.locator('.track').filter({hasText:'A Joyful Moment'}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  await dock.getByRole('button',{name:'暂停音乐',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('.music-dock audio').paused)
  await shuffleButton.click()
  assert.equal(await page.evaluate(()=>localStorage.getItem('probe-music-shuffle')),'0')
  const favoritesButton = dock.getByRole('button',{name:/只看收藏/})
  await favoritesButton.click()
  assert.equal(await dock.locator('.track').count(),0)
  await favoritesButton.click()
  await dock.locator('.track-star').first().click()
  assert.equal(await dock.locator('.track-star').first().getAttribute('aria-pressed'),'true')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-music-favorites')).length),1)
  assert.match(await favoritesButton.innerText(),/只看收藏 \(1\)/)
  await favoritesButton.click()
  assert.equal(await dock.locator('.track').count(),1)
  assert.match(await dock.locator('.track').innerText(),/A Joyful Moment/)
  await favoritesButton.click()
  await dock.locator('.track-star').first().click()
  assert.equal(await dock.locator('.track-star').first().getAttribute('aria-pressed'),'false')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-music-favorites')).length),0)
  const sleepSelect = dock.getByLabel('睡眠定时',{exact:true})
  await sleepSelect.selectOption('15')
  assert.match(await dock.locator('.sleep-badge').innerText(),/睡眠 (15:00|14:59)/)
  await sleepSelect.selectOption('track')
  assert.equal(await dock.locator('.sleep-badge').innerText(),'本曲结束后暂停')
  await sleepSelect.selectOption('')
  assert.equal(await dock.locator('.sleep-badge').count(),0)
  await sleepSelect.selectOption('track')
  await dock.getByRole('button',{name:'播放音乐',exact:true}).click()
  await page.waitForFunction(()=>!!document.querySelector('.music-dock.playing'))
  await dock.locator('audio').evaluate(el=>el.dispatchEvent(new Event('ended')))
  await page.waitForFunction(()=>document.querySelector('.music-dock audio').paused)
  assert.match(await dock.getByRole('status').innerText(),/睡眠定时已结束/)
  await dock.getByRole('button',{name:'歌单',exact:true}).click()

  // Wallpaper picker: thumbnail selection, favorites, persistence and a clean
  // return to the theme default without leaving a fixed wallpaper behind.
  await btn('壁纸与收藏').click()
  const picker = page.locator('dialog[open]')
  await picker.locator('.wallpaper-card').first().waitFor()
  await checkA11y(page)
  assert.equal(await picker.locator('.wallpaper-card').count(),3)
  await picker.getByRole('button',{name:'收藏 冬夜',exact:true}).click()
  assert.equal(await picker.getByRole('button',{name:'取消收藏 冬夜',exact:true}).getAttribute('aria-pressed'),'true')
  await picker.getByRole('button',{name:'只看收藏 (1)',exact:true}).click()
  assert.equal(await picker.locator('.wallpaper-card').count(),1)
  await picker.getByRole('button',{name:'设为壁纸：冬夜',exact:true}).click()
  await page.locator('.wall img[src*="winter-"]').waitFor()
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1'))),{
    selected:'./images/winter.webp',favorites:['./images/winter.webp'],autoRotate:false,
  })
  const rotateButton = picker.getByRole('button',{name:'自动轮换',exact:true})
  await rotateButton.click()
  assert.equal(await rotateButton.getAttribute('aria-pressed'),'true')
  assert.match(await picker.getByRole('status').innerText(),/每 15 秒切换/)
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1')).autoRotate),true)
  await picker.getByRole('button',{name:'跟随主题',exact:true}).click()
  await page.locator('.wall img[src*="twilight-"]').waitFor()
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1'))),{
    selected:'',favorites:['./images/winter.webp'],autoRotate:false,
  })
  await close()

  await btn('专注计时').click()
  const focusDialog = page.locator('dialog[open]')
  await focusDialog.locator('.focus-ring').waitFor()
  await checkA11y(page)
  await focusDialog.getByLabel('这次要专注什么').fill('整理项目文档')
  await focusDialog.getByRole('button',{name:'50 分钟',exact:true}).click()
  assert.equal(await focusDialog.locator('.focus-ring strong').innerText(),'50:00')
  await focusDialog.getByRole('button',{name:'开始专注',exact:true}).click()
  await focusDialog.getByRole('button',{name:'暂停',exact:true}).waitFor()
  assert.match(await focusDialog.locator('.focus-status').innerText(),/专注中/)
  await focusDialog.getByRole('button',{name:'暂停',exact:true}).click()
  await focusDialog.getByRole('button',{name:'开始专注',exact:true}).waitFor()
  assert.match(await focusDialog.locator('.focus-status').innerText(),/已暂停/)
  await focusDialog.getByRole('button',{name:'重置',exact:true}).click()
  assert.equal(await focusDialog.locator('.focus-ring strong').innerText(),'50:00')
  await focusDialog.getByRole('button',{name:'25 分钟',exact:true}).click()
  assert.equal(await focusDialog.locator('.focus-ring strong').innerText(),'25:00')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-focus-v1')).duration),25)
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-focus-v1')).task),'整理项目文档')
  const customMinutes = focusDialog.getByLabel('自定义时长（分钟）')
  await customMinutes.fill('12')
  await customMinutes.press('Tab')
  assert.equal(await focusDialog.locator('.focus-ring strong').innerText(),'12:00')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-focus-v1')).focusDuration),12)
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-focus-v1')).duration),12)
  await customMinutes.fill('999')
  await customMinutes.press('Tab')
  assert.equal(await focusDialog.locator('.focus-ring strong').innerText(),'240:00')
  await focusDialog.getByRole('button',{name:'25 分钟',exact:true}).click()
  assert.equal(await focusDialog.locator('.focus-ring strong').innerText(),'25:00')
  assert.match(await focusDialog.locator('.focus-stats').innerText(),/今日完成 0 次/)
  await close()

  await page.keyboard.press('Control+K')
  const commandDialog = page.locator('dialog[open]')
  await commandDialog.getByLabel('搜索命令').waitFor()
  await checkA11y(page)
  await commandDialog.getByLabel('搜索命令').fill('壁纸')
  assert.equal(await commandDialog.getByRole('option').count(),1)
  await commandDialog.getByLabel('搜索命令').press('Enter')
  await page.locator('dialog[open]').getByRole('heading',{name:'壁纸与收藏'}).waitFor()
  await close()
  await page.keyboard.press('Control+K')
  await page.locator('dialog[open]').getByLabel('搜索命令').fill('外观设置')
  await page.locator('dialog[open]').getByLabel('搜索命令').press('Enter')
  const appearanceTab = page.locator('dialog[open]').getByRole('button',{name:'外观',exact:true})
  await appearanceTab.waitFor()
  assert.equal(await appearanceTab.getAttribute('aria-pressed'),'true')
  await close()
  await page.keyboard.press('Control+K')
  await page.locator('dialog[open]').getByLabel('搜索命令').fill('自动轮换')
  await page.locator('dialog[open]').getByLabel('搜索命令').press('Enter')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1')).autoRotate),true)
  await page.keyboard.press('Control+K')
  await page.locator('dialog[open]').getByLabel('搜索命令').fill('自动轮换')
  await page.locator('dialog[open]').getByLabel('搜索命令').press('Enter')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1')).autoRotate),false)

  await page.locator('.donut').waitFor()
  await page.locator('.visitor-row').first().waitFor()
  await page.locator('.history-table tbody tr').first().waitFor()
  await page.locator('.plot').waitFor()
  const historySearch = page.getByLabel('搜索当前页记录')
  await historySearch.fill('Visual Studio Code')
  assert.equal(await page.locator('.history-table tbody tr').count(),20)
  assert.match(await page.locator('.pager .description').innerText(),/筛选 20 \/ 80/)
  await historySearch.fill('192.0.2.5')
  assert.equal(await page.locator('.history-table tbody tr').count(),0)
  await historySearch.fill('')
  assert.equal(await page.locator('.history-table tbody tr').count(),80)
  const [historyDownload] = await Promise.all([
    page.waitForEvent('download'),
    btn('导出当前页 CSV').click(),
  ])
  assert.match(historyDownload.suggestedFilename(),/^flandre-history-.*\.csv$/)
  const historyCsv = readFileSync(await historyDownload.path(),'utf8')
  assert.match(historyCsv,/time_beijing/)
  assert.match(historyCsv,/Visual Studio Code/)
  assert.doesNotMatch(historyCsv,/,lan,/)
  await btn('收起看板娘').click()
  await btn('展开看板娘').click()
  await show('about')
  await show('chat')
  const y = await page.evaluate(()=>scrollY)
  // Click the sticky control in place. Locator.click can scroll it below scroll-padding first.
  const eye = await btn('赏图').boundingBox()
  await page.mouse.click(eye.x+eye.width/2,eye.y+eye.height/2)
  assert.equal(await page.locator('main').evaluate(el=>!!el.closest('[inert]')),true)
  await capture(page,'zen')
  await page.keyboard.press('Escape')
  await btn('赏图').waitFor()
  assert.equal(await page.evaluate(()=>scrollY),y)
  await show('overview')
  await page.evaluate(()=>window.scrollTo(0,0))
  await page.mouse.move(1,1)
  const heavy = ['/api/history','/api/activity-stats','/api/sleep','/api/daily-summary','/api/visitor-stats']
  await page.waitForFunction(()=>document.querySelectorAll('.visitor-row').length===4)
  assert.deepEqual(heavy.map(count),[1,1,1,1,1])
  assert.equal(count('/api/admin/resources'),0)
  assert.equal(await page.locator('.visitor-row').first().locator('dd').count(),4)
  assert.equal(await page.locator('.visitor-row .ip').count(),0)
  assert.equal(await page.locator('.app-device').count(),10)
  assert.equal(await page.locator('.app-name').filter({hasText:/^Studio$/}).count(),3)
  // The longest day fills the track. Other bars are scaled by total duration.
  assert.deepEqual(await page.locator('.daily-bar').nth(4).locator('.chart-segment').evaluateAll(els=>
    els.map(el=>[el.dataset.device,el.style.width,getComputedStyle(el).backgroundColor])),[
      ['notebook','50%','rgb(251, 146, 60)'],['phone','25%','rgb(96, 165, 250)'],['desktop','25%','rgb(74, 222, 128)'],
    ])
  assert.doesNotMatch(await page.locator('body').innerText(),/Debug|msgs=|测试消息|指纹|纠正误合并|加载统计|生成 \/ 重试|宝宝手机|UTC calendar/)
  for (const mode of ['dark','light']) {
    if (mode==='light') await btn('切换到浅色').click()
    assert.equal(await page.locator('.play').evaluate(el=>el.tagName),'BUTTON')
    assert.match(await page.locator('.play').getAttribute('aria-label'),/当前页面播放动画/)
    for (const width of [1440,1280,1081,1001,1000,981,980,925,830,768,760,640,600,480,390,375,360,320]) {
      await checkLayout(page,width,mode)
      if ([1440,390].includes(width)) await capture(page,mode+width)
    }
    await checkA11y(page)
  }
  assert.deepEqual(heavy.map(count),[1,1,1,1,1])
  await btn('查看笔记本电脑详情').click()
  await page.locator('dialog[open]').getByText('Lake House').waitFor()
  await close()
  await btn('阅读全文').click()
  await text('<em>文本</em>').waitFor()
  await page.locator('dialog[open]').getByRole('button',{name:'复制全文',exact:true}).waitFor()
  await close()
  await show('history')
  await btn(longTitle).first().click()
  await page.locator('dialog[open] h3').getByText(longTitle).waitFor()
  await close()
  await btn('下一页').click()
  await btn('上一天的记录').waitFor()
  await btn('上一页').click()
  await btn(longTitle).first().waitFor()
  assert.equal(count('/api/history'),2,'Back uses cached first page')
  const range = page.locator('#records').getByLabel('时间范围')
  await range.selectOption('3600000')
  await range.selectOption('21600000')
  await page.locator('.donut').waitFor()
  await page.locator('.history-window').waitFor()
  assert.equal(count('/api/history'),3)
  assert.equal(count('/api/activity-stats'),2)
  await range.selectOption('604800000')
  await page.locator('.donut').waitFor()
  await page.locator('.history-window').waitFor()
  assert.equal(count('/api/history'),3)
  assert.equal(count('/api/activity-stats'),2)
  await btn('AI 总结').click()
  await text('测试报告').waitFor()
  await close()
  await btn('AI 总结').click()
  await text('测试报告').waitFor()
  assert.equal(count('/api/ai-summary'),1,'Opening the current summary should reuse the result')
  await close()
  await show('statistics')
  await capture(page,'statistics')
  await btn('生成分享卡片').click()
  const shareDialog = page.locator('dialog[open]')
  await shareDialog.locator('.share-preview').waitFor()
  await checkA11y(page)
  await page.waitForFunction(()=>document.querySelector('dialog[open] .share-preview')?.naturalWidth===1080)
  assert.match(await shareDialog.locator('.share-preview').getAttribute('src'),/^data:image\/png;base64,/)
  assert.match(await shareDialog.locator('.summary-text pre').textContent(),/总时长/)
  await capture(page,'share-card')
  await close()
  await page.keyboard.press('Control+K')
  await page.locator('dialog[open]').getByLabel('搜索命令').fill('分享卡片')
  await page.locator('dialog[open]').getByLabel('搜索命令').press('Enter')
  await page.locator('dialog[open] .share-preview').waitFor()
  await close()
  const share = page.locator('.share').first()
  await share.tap()
  assert.equal(await share.getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('.donut span').innerText(),'笔记本电脑')
  await share.tap()
  assert.equal(await page.locator('.donut span').innerText(),'总时长')
  await page.locator('.daily-bar').first().click()
  assert.equal(await page.locator('.daily-detail p').count(),3)
  await show('sleep')
  const plot = page.locator('#sleep').getByRole('slider')
  await plot.tap()
  await page.locator('.plot .tip').waitFor()
  await plot.press('Home')
  for (let i=0;i<4;i++) await plot.press('ArrowRight')
  assert.match(await plot.getAttribute('aria-valuetext'),/暂无记录/)
  await plot.press('End')
  assert.equal(await plot.getAttribute('aria-valuenow'),'30')
  const [sleepDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#sleep').getByRole('button',{name:'导出睡眠 CSV'}).click(),
  ])
  assert.match(sleepDownload.suggestedFilename(),/^flandre-sleep-.*\.csv$/)
  const sleepCsv = readFileSync(await sleepDownload.path(),'utf8')
  assert.match(sleepCsv,/day,bedtime_beijing,wake_time_beijing,duration_minutes/)
  assert.match(sleepCsv,/20\d{2}-\d{2}-\d{2}/)
  const computer = page.locator('#sleep').getByLabel('台式电脑')
  await computer.uncheck()
  await computer.check()
  assert.equal(count('/api/sleep'),2)
  await show('visitors')
  await capture(page,'visitors')
  await btn('设备动态').click()
  await page.locator('.event').first().waitFor()
  await btn('消息').click()
  const message=page.getByRole('textbox',{name:'消息'})
  assert.equal(await message.getAttribute('maxlength'),'500')
  await message.fill('保留草稿')
  await btn('发送').click()
  await text('消息未发送，请重试。').waitFor()
  assert.equal(await message.inputValue(),'保留草稿')
  await message.press('Enter')
  await page.locator('.conversation .own').getByText('保留草稿').waitFor()
  await show('overview')
  await btn('登录').click()
  await page.getByLabel('密码').fill('test')
  await page.locator('dialog[open]').getByRole('button',{name:'登录'}).click()
  await page.locator('.resource-usage-card').first().waitFor()
  await page.getByText(/最近 IPv4/).first().waitFor()
  assert.equal(count('/api/admin/resources'),1)
  assert.equal(await page.locator('.resource-usage-card').count(),9)
  assert.equal(await page.locator('.resource-usage-ring').nth(1).innerText(),'55.7%')
  assert.equal(await page.locator('.resource-usage-ring').last().innerText(),'—')
  await page.locator('th.lan').waitFor({state:'attached'})
  for(const width of [320,375,420,760,768,800,930,1081,1440]) await checkLayout(page,width,'light')
  await capture(page,'account')
  await show('resources')
  await capture(page,'resources')
  await checkA11y(page)
  await btn('账号设置').click()
  await btn('退出登录').click()
  await page.waitForFunction(()=>!document.body.innerText.includes('宝宝手机') && !document.body.innerText.includes('192.0.2.1'))
  assert.equal(await page.locator('#resources').count(),0)
  assert.equal(await page.evaluate(()=>localStorage.getItem('fl_ai_key')),null)
  failure='/api/activity-stats'
  await range.selectOption('86400000')
  await page.locator('#statistics [role=alert]').waitFor()
  failure=''
  await page.locator('#statistics').getByText('重试').click()
  await page.locator('.donut').waitFor()
  await page.reload()
  await page.locator('.donut').waitFor()
  await btn('壁纸与收藏').click()
  await page.locator('dialog[open]').getByRole('button',{name:'设为壁纸：冬夜',exact:true}).click()
  await close()
  await page.reload()
  await page.locator('.donut').waitFor()
  await page.locator('.wall img[src*="winter-"]').waitFor()
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1')).selected),'./images/winter.webp')
  await btn('壁纸与收藏').click()
  await page.locator('dialog[open]').getByRole('button',{name:'跟随主题',exact:true}).click()
  await close()
  await page.locator('.wall img[src*="daylight-"]').waitFor()
  await checkLayout(page,390,'light')
  await btn('切换到深色').click()
  await checkLayout(page,390,'dark')
  for (const mode of ['light','dark']) {
    const start = requests.length
    const mediaStart=mediaRequests.length
    await page.goto(origin+'/map-'+mode)
    await page.locator('.history-table tbody tr').first().waitFor()
    await page.locator('.devices .count').waitFor()
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme || 'dark'),mode)
    await page.waitForFunction(()=>document.documentElement.dataset.gameReady==='true')
    assert.equal(await page.locator('.play,#visitors,.chat,.music-dock,.avatar img,.actions .account').count(),6)
    assert.equal(await page.locator('#resources,dialog[open],.inline-scene').count(),0)
    assert.equal(await page.locator('nav a').count(),7)
    assert.equal(await page.locator('.song-info strong').innerText(),'A Joyful Moment')
    assert.equal(await page.locator('.music-dock audio').getAttribute('src'),null)
    assert.equal(await page.locator('.workspace').evaluate(el=>el.inert),true)
    assert.equal(await page.evaluate(()=>[...document.images].every(image=>image.complete && image.naturalWidth>0)),true,'Snapshot artwork must load without the game proxy resolving relative image URLs')
    assert.match(await page.locator('.wall img').getAttribute('src'),/^data:image\/webp;base64,/)
    assert.match(await page.locator('.visitor-row').innerText(),/星河/)
    assert.equal(await page.locator('.visitor-row').evaluate(row=>row.getBoundingClientRect().top+35<=row.closest('.people').getBoundingClientRect().bottom),true,'Recent visitor identities must remain visible in the captured panel')
    assert.equal(await page.locator('.chat .conversation article').count()>0,true)
    await page.locator('#statistics .donut').waitFor()
    await page.locator('#sleep .plot').waitFor()
    assert.equal(await page.locator('.history-table tbody tr').count(),20)
    assert.deepEqual(requests.slice(start),[])
    assert.deepEqual(mediaRequests.slice(mediaStart),[],'Game snapshots must not download music')
    await capture(page,'homepage-map-'+mode)
  }
  const longPlaylist = await browser.newPage({viewport:{width:390,height:600}})
  await longPlaylist.addInitScript(() => { window.RTCPeerConnection = undefined; window.__PROBE_DNS_LEAK_DISABLED__ = true })
  await longPlaylist.addInitScript(() => localStorage.setItem('probe-personal-media-v1',JSON.stringify(
    Array.from({length:30},(_,i)=>({id:'playlist-'+i,kind:'music',title:'My track '+i,artist:'Test artist',url:'https://incompetech.com/test-'+i+'.mp3'}))
  )))
  await longPlaylist.route('**/*',mock)
  await longPlaylist.routeWebSocket('**/api/presence**',()=>{})
  await longPlaylist.goto(origin)
  await longPlaylist.locator('.list-toggle').click()
  await longPlaylist.locator('.playlist-search input').fill('My track 29')
  assert.equal(await longPlaylist.locator('.track').count(),1)
  await longPlaylist.locator('.playlist-search input').fill('')
  assert.equal(await longPlaylist.locator('.track').count(),37)
  for (const size of [{width:390,height:600},{width:844,height:390}]) {
    await longPlaylist.setViewportSize(size)
    const box = await longPlaylist.locator('.music-dock').boundingBox()
    assert.ok(box.y >= 0 && box.y+box.height <= size.height, 'Long playlists must stay inside the viewport')
    await longPlaylist.locator('.track').first().focus()
    await longPlaylist.locator('.track').last().focus()
    const last = await longPlaylist.locator('.track').last().boundingBox()
    const list = await longPlaylist.locator('.playlist').boundingBox()
    assert.ok(last.y >= list.y-1 && last.y+last.height <= list.y+list.height+1, 'Keyboard focus must reveal the final track: '+JSON.stringify({last,list}))
  }
  await longPlaylist.close()
  const focusPage = await browser.newPage({viewport:{width:390,height:844}})
  await focusPage.addInitScript(() => {
    window.RTCPeerConnection = undefined
    window.__PROBE_DNS_LEAK_DISABLED__ = true
    localStorage.setItem('probe-focus-v1',JSON.stringify({
      duration:15,remaining:1000,running:true,deadline:Date.now()+1000,finished:false,
      notifyEnabled:false,task:'恢复测试',sessions:[],
    }))
  })
  await focusPage.route('**/*',mock)
  await focusPage.routeWebSocket('**/api/presence**',()=>{})
  await focusPage.goto(origin)
  await focusPage.getByRole('button',{name:'专注计时'}).click()
  const restoredFocus = focusPage.locator('dialog[open]')
  await restoredFocus.locator('.focus-ring').waitFor()
  await focusPage.waitForFunction(()=>document.querySelector('dialog[open] .focus-status')?.textContent==='已完成')
  assert.match(await restoredFocus.locator('.focus-stats').innerText(),/今日完成 1 次 · 15 分钟/)
  assert.equal(await restoredFocus.getByLabel('这次要专注什么').inputValue(),'恢复测试')
  await restoredFocus.getByText('专注完成，已计入今日统计。',{exact:true}).waitFor()
  await restoredFocus.getByRole('button',{name:'开始 5 分钟休息'}).click()
  assert.equal(await restoredFocus.locator('.focus-status').innerText(),'准备休息')
  assert.equal(await restoredFocus.locator('.focus-ring strong').innerText(),'05:00')
  const breakCustom = restoredFocus.getByLabel('自定义时长（分钟）')
  await breakCustom.fill('8')
  await breakCustom.press('Tab')
  assert.equal(await restoredFocus.locator('.focus-ring strong').innerText(),'08:00')
  await restoredFocus.getByRole('button',{name:'10 分钟',exact:true}).click()
  assert.equal(await restoredFocus.locator('.focus-ring strong').innerText(),'10:00')
  await restoredFocus.getByRole('button',{name:'5 分钟',exact:true}).click()
  assert.equal(await restoredFocus.locator('.focus-ring strong').innerText(),'05:00')
  await restoredFocus.getByRole('button',{name:'关闭'}).click()
  await focusPage.close()
  const breakPage = await browser.newPage({viewport:{width:390,height:844}})
  await breakPage.addInitScript(() => {
    window.RTCPeerConnection = undefined
    window.__PROBE_DNS_LEAK_DISABLED__ = true
    localStorage.setItem('probe-focus-v1',JSON.stringify({
      phase:'break',focusDuration:25,breakDuration:5,duration:5,remaining:1000,running:true,
      deadline:Date.now()+1000,finished:false,notifyEnabled:false,task:'恢复测试',
      sessions:[{date:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}),minutes:25,task:'恢复测试',at:Date.now()}],
    }))
  })
  await breakPage.route('**/*',mock)
  await breakPage.routeWebSocket('**/api/presence**',()=>{})
  await breakPage.goto(origin)
  await breakPage.getByRole('button',{name:'专注计时'}).click()
  const breakDialog = breakPage.locator('dialog[open]')
  await breakDialog.locator('.focus-ring').waitFor()
  await breakPage.waitForFunction(()=>document.querySelector('dialog[open] .focus-status')?.textContent==='休息结束')
  assert.match(await breakDialog.locator('.focus-stats').innerText(),/今日完成 1 次 · 25 分钟/)
  await breakDialog.getByText('休息结束，可以开始下一轮专注。',{exact:true}).waitFor()
  await breakDialog.getByRole('button',{name:'开始下一轮专注'}).click()
  assert.equal(await breakDialog.locator('.focus-status').innerText(),'准备开始')
  assert.equal(await breakDialog.locator('.focus-ring strong').innerText(),'25:00')
  await breakDialog.getByRole('button',{name:'关闭'}).click()
  await breakPage.close()
  const rotationPage = await browser.newPage({viewport:{width:390,height:844}})
  await rotationPage.addInitScript(() => {
    window.RTCPeerConnection = undefined
    window.__PROBE_DNS_LEAK_DISABLED__ = true
  })
  await rotationPage.route('**/*',mock)
  await rotationPage.routeWebSocket('**/api/presence**',()=>{})
  await rotationPage.clock.install()
  await rotationPage.goto(origin)
  await rotationPage.locator('.wall img').last().waitFor()
  await rotationPage.clock.pauseAt(await rotationPage.evaluate(()=>Date.now()) + 100)
  const beforeRotation = await rotationPage.locator('.wall img').last().getAttribute('src')
  await rotationPage.clock.runFor(14000)
  assert.equal(await rotationPage.locator('.wall img').last().getAttribute('src'),beforeRotation,'Default rotation must not advance before 15 seconds')
  await rotationPage.clock.runFor(2000)
  await rotationPage.waitForFunction(src => Array.from(document.querySelectorAll('.wall img')).at(-1)?.getAttribute('src') !== src,beforeRotation)
  await rotationPage.clock.runFor(800)
  assert.equal(await rotationPage.locator('.wall img').count(),1)
  const rotationSaved = await rotationPage.evaluate(()=>JSON.parse(localStorage.getItem('probe-wallpaper-v1')))
  assert.equal(rotationSaved.autoRotate,true)
  assert.ok(rotationSaved.selected)
  await rotationPage.close()
  // A slow-loading next wallpaper must not replace or fade out the current background until decoded.
  const slowImagePage = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'})
  await slowImagePage.addInitScript(() => {
    window.RTCPeerConnection = undefined
    window.__PROBE_DNS_LEAK_DISABLED__ = true
  })
  await slowImagePage.route('**/*',mock)
  await slowImagePage.route('**/assets/daylight-*.webp',async route=>{
    await new Promise(resolve=>setTimeout(resolve,1200))
    await route.fulfill({path:path('../dist'+new URL(route.request().url()).pathname)})
  })
  await slowImagePage.routeWebSocket('**/api/presence**',()=>{})
  await slowImagePage.goto(origin)
  await slowImagePage.locator('.wall img[src*="twilight-"]').waitFor()
  await slowImagePage.getByRole('button',{name:'壁纸与收藏'}).click()
  await slowImagePage.locator('dialog[open]').getByRole('button',{name:/设为壁纸：.*白昼/}).click()
  await slowImagePage.waitForTimeout(250)
  const duringLoad = await slowImagePage.evaluate(()=>({
    count:document.querySelectorAll('.wall img').length,
    src:document.querySelector('.wall img')?.getAttribute('src')||'',
    opacity:getComputedStyle(document.querySelector('.wall img')).opacity,
  }))
  assert.equal(duringLoad.count,1,'Old wallpaper must stay mounted while the next image downloads')
  assert.match(duringLoad.src,/twilight-/)
  assert.equal(duringLoad.opacity,'1')
  await slowImagePage.locator('.wall img[src*="daylight-"]').waitFor({timeout:8000})
  let minCoverage = 1
  for (let sample=0;sample<8;sample++) {
    const alphas = await slowImagePage.locator('.wall img').evaluateAll(images=>images.map(img=>Number(getComputedStyle(img).opacity)))
    minCoverage = Math.min(minCoverage,1-alphas.reduce((acc,alpha)=>acc*(1-alpha),1))
    await slowImagePage.waitForTimeout(60)
  }
  assert.ok(minCoverage>0.9,'Previous wallpaper must remain opaque underneath the crossfade until the new image covers it: '+minCoverage)
  await slowImagePage.waitForFunction(()=>document.querySelectorAll('.wall img').length===1,null,{timeout:5000})
  assert.match(await slowImagePage.locator('.wall img').getAttribute('src'),/daylight-/)
  await slowImagePage.close()
  // The launcher overlays the real dashboard and tints its actual palette.
  // Mocked time and game navigation avoid contacting the external game.
  for (const mode of ['dark','light']) {
    const inline = await browser.newPage({viewport:{width:mode==='light'?390:1440,height:844},reducedMotion:'reduce'})
    await inline.addInitScript(() => { window.RTCPeerConnection = undefined; window.__PROBE_DNS_LEAK_DISABLED__ = true })
    inline.on('pageerror',error=>issues.push(error.message))
    await inline.addInitScript(mode=>localStorage.setItem('probe_theme',mode),mode)
    await inline.route('**/*',mock)
    await inline.route('https://destroy.spritefusion.com/**',route=>route.fulfill({contentType:'text/html',body:'<title>Game destination</title>'}))
    await inline.routeWebSocket('**/api/presence**',()=>{})
    await inline.clock.install()
    await inline.goto(origin+'/#overview')
    await inline.locator('.play').waitFor()
    await inline.clock.pauseAt(await inline.evaluate(()=>Date.now()) + 500)
    const snapshot = () => inline.evaluate(()=>({
      theme:document.documentElement.dataset.theme,
      saved:localStorage.getItem('probe_theme'),
      styles:document.documentElement.style.cssText,
      title:document.title,robots:document.querySelector('meta[name=robots]')?.content,
      color:getComputedStyle(document.body).backgroundColor,
    }))
    const original = await snapshot()
    const sourceUrl = inline.url()
    await inline.locator('.play').click()
    await inline.locator('.inline-scene[role=dialog]').waitFor()
    assert.equal(inline.url(),sourceUrl,'The performance must play on the current page')
    assert.equal(await inline.locator('.workspace').evaluate(el=>el.inert && getComputedStyle(el).opacity==='1'),true,'The underlying page must stay visible')
    assert.equal(await inline.evaluate(()=>document.activeElement.classList.contains('scarlet-scene')),true)
    await inline.keyboard.press('Shift+Tab')
    assert.equal(await inline.evaluate(()=>document.activeElement.classList.contains('skip')),true,'Focus must stay in the performance')
    await inline.clock.runFor(300)
    const early = await snapshot()
    await inline.clock.runFor(800)
    const midway = await snapshot()
    assert.notEqual(early.color,original.color)
    assert.notEqual(midway.color,early.color,'Palette must change continuously during the performance')
    assert.equal(midway.theme,original.theme)
    assert.equal(midway.saved,original.saved)
    assert.equal(midway.title,original.title)
    assert.equal(midway.robots,original.robots)
    await capture(inline,'scarlet-inline-'+mode)
    await inline.keyboard.press('Escape')
    await inline.locator('.inline-scene').waitFor({state:'detached'})
    assert.deepEqual(await snapshot(),original,'Cancel must restore the exact original palette and metadata')
    assert.equal(await inline.locator('.play').evaluate(el=>el===document.activeElement),true)
    assert.equal(await inline.locator('.workspace').evaluate(el=>el.inert),false)
    await inline.locator('.play').click()
    await inline.locator('.inline-scene').waitFor()
    await inline.clock.runFor(1500)
    await inline.getByRole('link',{name:'取消演出',exact:true}).click()
    await inline.locator('.inline-scene').waitFor({state:'detached'})
    assert.deepEqual(await snapshot(),original)
    await inline.locator('.play').click()
    await inline.locator('.inline-scene').waitFor()
    await inline.clock.runFor(1500)
    await inline.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
    await inline.locator('.inline-scene').waitFor({state:'detached'})
    assert.deepEqual(await snapshot(),original,'Returning from the game must restore the original palette')
    await inline.locator('.play').click()
    await inline.locator('.inline-scene').waitFor()
    await inline.clock.runFor(1800)
    assert.equal(inline.url(),sourceUrl,'The inline performance must keep its full viewing time')
    await inline.clock.runFor(400)
    await inline.waitForURL('https://destroy.spritefusion.com/**')
    assert.equal(new URL(inline.url()).searchParams.get('url'),'flandretiamat.dpdns.org/map-'+mode)
    assert.equal(inline.context().pages().length,1,'The launcher must not create another tab')
    await inline.goBack()
    await inline.locator('.play').waitFor()
    await inline.locator('.inline-scene').waitFor({state:'detached'})
    assert.deepEqual(await snapshot(),original,'Browser back must restore a usable dashboard in its original theme')
    await inline.close()
  }
  assert.deepEqual(issues,[])
  console.log(browserName+' passed theme, 18 widths, mobile navigation, settings, history, chart filters, caching, chat, sleep, visitor, resource, long-playlist and inline scarlet performance checks.')
} finally {
  await browser.close()
}
