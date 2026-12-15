const devices = 'desktop,notebook,phone'
const week = 604800000

async function capture(origin, env, dispatch) {
  const at = Date.now()
  const queries = {
    '/api/sync': { light:1, since:Number.MAX_SAFE_INTEGER },
    '/api/history': { device:devices, start:at-week, end:at, pageSize:20 },
    '/api/activity-stats': { devices, range:week },
    '/api/sleep': { phone:'phone', computers:'desktop,notebook' },
    '/api/daily-summary': {}
  }
  const data = { at }
  await Promise.all(Object.entries(queries).map(async ([path, params]) => {
    try {
      // Only anonymous reads. Never forward the player's headers, cookies or query.
      const response = await dispatch(new Request(origin + path + '?' + new URLSearchParams(params)), env)
      if (!response.ok) throw new Error()
      const result = await response.json()
      if (path === '/api/sync') data[path] = { deviceData:result.deviceData }
      else if (path === '/api/history') data[path] = { history:result.history.slice(0,20), done:true }
      else if (path === '/api/daily-summary') {
        const { summary, start_ms, end_ms } = result.latest || {}
        data[path] = { latest:summary ? { summary, start_ms, end_ms } : null }
      } else data[path] = result
    } catch {
      console.warn('Snapshot section unavailable', path)
    }
  }))
  return { data, complete:Object.keys(queries).every(path => data[path]) }
}

export function embedSnapshot(html, data) {
  const json = JSON.stringify(data).replaceAll('<', '\\u003c')
  return html.replace('</head>', () => '<script type="application/json" id="probe-map">'+json+'</script></head>')
}

export async function gamePage(request, env, dispatch) {
  const { origin } = new URL(request.url)
  const key = origin + '/__cache/game/v1'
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
  return new Response(embedSnapshot(await shell.text(), { ...data, image:env.gameImage }), { headers:{
    'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
    'X-Robots-Tag':'noindex', 'X-Game-Cache':status
  } })
}
