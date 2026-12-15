import test from 'node:test'
import assert from 'node:assert/strict'
import { gamePage } from '../src/game-page.js'
import { readFileSync } from 'node:fs'

test('game routes keep main dashboard APIs ahead of SPA fallback', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'))
  const routes = config.assets.run_worker_first
  for (const path of ['/api/*', '/map-light', '/map-dark']) {
    assert.ok(routes === true || routes.includes(path), path)
  }
})

test('both themes reuse one anonymous, script-safe public snapshot', async t => {
  const stored = new Map()
  const previous = globalThis.caches
  t.after(() => { globalThis.caches = previous })
  globalThis.caches = { default:{
    match:key => stored.get(key)?.clone(),
    put(key,response) {
      assert.equal(response.headers.get('Cache-Control'),key.includes('/art/')?'public, max-age=86400':'public, max-age=300')
      stored.set(key,response)
    }
  } }
  const env = { metrics:{}, ASSETS:{fetch:request=>{
    const path=new URL(request.url).pathname
    if(path==='/') return new Response('<head></head>')
    if(path==='/game-media.json') return Response.json({images:{light:'/assets/day.webp',dark:'/assets/night.webp',mascot:'/assets/mascot.webp'}})
    return new Response('image',{headers:{'Content-Type':'image/webp'}})
  }} }
  const paths = []
  const dispatch = async request => {
    const url = new URL(request.url)
    paths.push(url.pathname)
    assert.equal([...request.headers].length,0)
    assert.ok(!url.search.includes('private'))
    return Response.json({
      '/api/sync':{deviceData:{},chatHistory:['private']},
      '/api/history':{history:Array(21).fill({})},
      '/api/activity-stats':{days:{}},
      '/api/sleep':{days:[]},
      '/api/daily-summary':{latest:{summary:'</script>$&',error:'private'},attempt:'private'},
      '/api/visitor-stats':{recentVisitors:[]}
    }[url.pathname])
  }
  for (const theme of ['light','dark']) {
    const request = new Request('https://example.org/map-'+theme+'?device=private',{headers:{Authorization:'private'}})
    const response = await gamePage(request,env,dispatch)
    assert.equal(response.headers.get('X-Game-Cache'),theme==='light'?'MISS':'HIT')
    const html = await response.text()
    assert.doesNotMatch(html,/private|<\/script>\$/)
    const data = JSON.parse(html.match(/id="probe-map">(.*?)<\/script>/)[1])
    assert.equal(data['/api/history'].history.length,20)
    assert.equal(data['/api/daily-summary'].latest.summary,'</script>$&')
  }
  assert.equal(paths.length,6)
})
