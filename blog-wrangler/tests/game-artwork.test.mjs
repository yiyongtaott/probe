import assert from 'node:assert/strict'
import { gamePage } from '../src/game-page.js'

const origin='https://dashboard.example'
const originalCaches=globalThis.caches
const stored=new Map(),calls=[],assets=[]
globalThis.caches={default:{
  async match(key) {return stored.get(key)?.clone()},
  async put(key,response) {stored.set(key,response.clone())},
}}
const manifest={version:'index-new.js',images:{dark:'/assets/night.webp',light:'/assets/day.webp',mascot:'/assets/mascot.webp'}}
const env={metrics:{},ASSETS:{async fetch(request) {
  const path=new URL(request.url).pathname
  assets.push(path)
  if(path==='/') return new Response('<html><head></head><body></body></html>')
  if(path==='/game-media.json') return Response.json(manifest)
  return new Response(path,{headers:{'Content-Type':'image/webp'}})
}}}
let fail=''
async function dispatch(request) {
  const url=new URL(request.url)
  calls.push(url.pathname)
  assert.equal(request.method,'GET')
  assert.equal(request.headers.get('Authorization'),null)
  assert.equal(request.headers.get('Cookie'),null)
  assert.equal(request.headers.get('X-Visitor-Token'),null)
  assert.equal(url.searchParams.has('secret'),false)
  if(url.pathname===fail) return new Response('',{status:503})
  if(url.pathname==='/api/sync') {
    assert.equal(url.searchParams.get('since'),'0')
    return Response.json({deviceData:{devices:{desktop:'Editor'},times:{},lastSeen:{},extra:{}},
      chatHistory:Array.from({length:35},(_,id)=>({id,user:'Visitor',message:id===34?'</script><script>unsafe()</script>':'Hello',timestamp:100+id,sessionId:'not-needed'}))})
  }
  if(url.pathname==='/api/history') {
    assert.equal(url.searchParams.get('device'),'desktop,notebook,phone')
    return Response.json({history:Array.from({length:25},(_,id)=>({id})),done:false})
  }
  if(url.pathname==='/api/daily-summary') return Response.json({latest:{summary:'Summary',start_ms:1,end_ms:2,privateConfig:'omit'}})
  if(url.pathname==='/api/visitor-stats') return Response.json({totalVisitors:10,todayVisitors:3,
    recentVisitors:Array.from({length:8},(_,id)=>({hash:'visitor-'+id,userName:'Visitor',preset:0,avatarVersion:id===0?1:0,
      firstSeen:1,lastSeen:2,times:{fg:100,bg:30,ip:'omit'},ip:'192.0.2.1',ipv4:'192.0.2.2',isSelf:true,token:'omit'}))})
  if(url.pathname.startsWith('/api/visitor/avatar/')) return new Response('avatar',{headers:{'Content-Type':'image/png'}})
  return Response.json({days:[],devices:{}})
}
const read=async response=>JSON.parse((await response.text()).match(/id="probe-map">([\s\S]*?)<\/script>/)[1])
try {
  const request=new Request(origin+'/map-dark?secret=do-not-forward',{headers:{Authorization:'Bearer private',Cookie:'private', 'X-Visitor-Token':'private'}})
  const response=await gamePage(request,env,dispatch),data=await read(response.clone())
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  assert.equal(response.headers.get('X-Game-Cache'),'MISS')
  assert.equal(data.theme,'dark')
  assert.equal(data.media.wallpaper,'data:image/webp;base64,'+Buffer.from('/assets/night.webp').toString('base64'))
  assert.equal(data.media.mascot,'data:image/webp;base64,'+Buffer.from('/assets/mascot.webp').toString('base64'))
  assert.equal(data['/api/sync'].chatHistory.length,30)
  assert.equal(data['/api/history'].history.length,20)
  assert.equal(data['/api/visitor-stats'].recentVisitors.length,6)
  assert.doesNotMatch(JSON.stringify(data),/private|192\.0\.2|sessionId|isSelf/)
  assert.equal(data.avatars['visitor-0'],'data:image/png;base64,'+Buffer.from('avatar').toString('base64'))
  assert.doesNotMatch(await response.text(),/<script>unsafe/)
  const queries=calls.length,reads=assets.length
  const warm=await gamePage(request,env,dispatch)
  assert.equal(warm.headers.get('X-Game-Cache'),'HIT')
  assert.equal(calls.length,queries,'Warm snapshots must not query the database again')
  assert.deepEqual(assets.slice(reads),['/','/game-media.json'],'Warm artwork must reuse the content-keyed cache')
  const day=await read(await gamePage(new Request(origin+'/map-light'),env,dispatch))
  assert.equal(day.theme,'light')
  assert.equal(day.media.wallpaper,'data:image/webp;base64,'+Buffer.from('/assets/day.webp').toString('base64'))
  assert.equal(calls.length,queries,'Both themes reuse anonymous snapshot data')
  manifest.version='index-next.js'
  const changedAt=assets.length
  await gamePage(request,env,dispatch)
  assert.ok(assets.slice(changedAt).includes('/assets/night.webp'),'A deployment must invalidate artwork even when roles are unchanged')
  stored.clear();fail='/api/visitor-stats'
  const partial=await read(await gamePage(request,env,dispatch))
  assert.equal(partial['/api/visitor-stats'],undefined)
  assert.equal(stored.has(origin+'/__cache/game/v2'),false,'Incomplete data must not fill the shared cache')
  assert.ok(calls.every(path=>!path.startsWith('/api/auth') && !path.includes('fingerprint') && !path.endsWith('/init')))
  console.log('Game snapshots passed: anonymous reads, public projections, bounded data, inline artwork, both themes, cache reuse/invalidation and incomplete-data handling.')
} finally {globalThis.caches=originalCaches}
