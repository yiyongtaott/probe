import { Buffer } from 'node:buffer'

const devices = 'desktop,notebook,phone'
const week = 604800000

async function imageData(response, limit=8*1024*1024) {
  const type=response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  if(!response.ok || !/^image\/(png|jpeg|webp|gif|avif)$/.test(type || '')) throw new Error('Game image unavailable')
  const reader=response.body.getReader(),chunks=[]
  let size=0
  try {
    while(true) {
      const {done,value}=await reader.read()
      if(done) break
      size+=value.byteLength
      if(size>limit) throw new Error('Game image exceeds snapshot limit')
      chunks.push(Buffer.from(value))
    }
  } catch(error) { await reader.cancel();throw error }
  return 'data:'+type+';base64,'+Buffer.concat(chunks).toString('base64')
}

async function artwork(origin, theme, env, cache) {
  const response=await env.ASSETS.fetch(new Request(origin+'/game-media.json'))
  if(!response.ok) throw new Error('Game artwork manifest unavailable')
  const manifest=await response.json()
  const fingerprint=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([manifest,theme])))
  const key=origin+'/__cache/game/art/v1/'+Buffer.from(fingerprint).toString('hex')
  try {
    const hit=await cache?.match(key)
    if(hit) return hit.json()
  } catch { /* A cache failure must not prevent a fresh artwork read. */ }
  const roles={wallpaper:manifest.images[theme],mascot:manifest.images.mascot}
  const entries=await Promise.all(Object.entries(roles).map(async([role,source])=>{
    const url=new URL(source,origin)
    const local=url.origin===origin && /^\/assets\/[\w.-]+$/.test(url.pathname)
    if(!local && (url.protocol!=='https:' || url.username || url.password)) throw new Error('Invalid game artwork URL')
    const request=new Request(url,{signal:AbortSignal.timeout(8000)})
    const response=local ? await env.ASSETS.fetch(request) : await fetch(request)
    return [role,await imageData(response)]
  }))
  const media=Object.fromEntries(entries)
  try { await cache?.put(key,Response.json(media,{headers:{'Cache-Control':'public, max-age=86400'}})) }
  catch { console.warn('Game artwork cache write failed') }
  return media
}

function publicVisitors(result) {
  return {
    totalVisitors:result.totalVisitors,todayVisitors:result.todayVisitors,dailyHistory:[],
    recentVisitors:(result.recentVisitors || []).slice(0,6).map(visitor=>({
      hash:visitor.hash,userName:visitor.userName,preset:visitor.preset,avatarVersion:visitor.avatarVersion,
      firstSeen:visitor.firstSeen,lastSeen:visitor.lastSeen,
      times:visitor.times ? Object.fromEntries(['fg','bg','visitFg','visitBg'].map(key=>[key,visitor.times[key]])) : null,
    })),
  }
}

async function capture(origin, env, dispatch) {
  const at = Date.now()
  const queries = {
    '/api/sync': { light:1, since:0 },
    '/api/history': { device:devices, start:at-week, end:at, pageSize:20 },
    '/api/activity-stats': { devices, range:week },
    '/api/sleep': { phone:'phone', computers:'desktop,notebook' },
    '/api/daily-summary': {},
    '/api/visitor-stats': {}
  }
  const data = { at }
  await Promise.all(Object.entries(queries).map(async ([path, params]) => {
    try {
      // Only anonymous reads. Never forward the player's headers, cookies or query.
      const response = await dispatch(new Request(origin + path + '?' + new URLSearchParams(params)), env)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (path === '/api/sync') data[path] = {
        deviceData:result.deviceData,
        chatHistory:(result.chatHistory || []).slice(-30).map(({id,user,message,timestamp})=>({id,user,message,timestamp})),
      }
      else if (path === '/api/history') data[path] = { history:result.history.slice(0,20), done:true }
      else if (path === '/api/daily-summary') {
        const { summary, start_ms, end_ms } = result.latest || {}
        data[path] = { latest:summary ? { summary, start_ms, end_ms } : null }
      } else if(path === '/api/visitor-stats') data[path]=publicVisitors(result)
      else data[path] = result
    } catch {
      console.warn('Snapshot section unavailable', path)
    }
  }))
  data.avatars={}
  await Promise.all((data['/api/visitor-stats']?.recentVisitors || []).filter(visitor=>visitor.avatarVersion).map(async visitor=>{
    try {
      const response=await dispatch(new Request(origin+'/api/visitor/avatar/'+encodeURIComponent(visitor.hash)),env)
      data.avatars[visitor.hash]=await imageData(response,65536)
    } catch { /* Missing public avatars use the existing preset fallback. */ }
  }))
  return { data, complete:Object.keys(queries).every(path => data[path]) }
}

export function embedSnapshot(html, data) {
  const json = JSON.stringify(data).replaceAll('<', '\\u003c')
  return html.replace('</head>', () => '<script type="application/json" id="probe-map">'+json+'</script></head>')
}

export async function gamePage(request, env, dispatch) {
  const { origin,pathname } = new URL(request.url)
  const theme=pathname.endsWith('light') ? 'light' : 'dark'
  const key = origin + '/__cache/game/v2'
  const cache = globalThis.caches?.default
  const shell = await env.ASSETS.fetch(new Request(origin + '/'))
  if (!shell.ok) return shell
  let data
  try {
    const hit = await cache?.match(key)
    if (hit) data = await hit.json()
  } catch {}
  const status = data ? 'HIT' : 'MISS'
  if (!data) {
    const snapshot = await capture(origin, env, dispatch)
    data = snapshot.data
    if (snapshot.complete) {
      try {
        await cache?.put(key, Response.json(data, { headers:{ 'Cache-Control':'public, max-age=300' } }))
      } catch { console.warn('Snapshot cache write failed') }
    }
  }
  env.metrics.cache = status
  let media
  try { media=await artwork(origin,theme,env,cache) }
  catch { return new Response('Game artwork temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}}) }
  return new Response(embedSnapshot(await shell.text(), { ...data, theme, media }), { headers:{
    'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
    'X-Robots-Tag':'noindex', 'X-Game-Cache':status
  } })
}
