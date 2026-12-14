export function instrument(env) {
  const metrics = { queries:0, rows_read:0, rows_written:0, computed:0, reused:0, cache:'none' }
  const db = env.DB
  async function measure(task, count=1) {
    metrics.queries += count
    try {
      const result = await task
      for (const row of Array.isArray(result) ? result : [result]) {
        metrics.rows_read += row?.meta?.rows_read || 0
        metrics.rows_written += row?.meta?.rows_written || 0
      }
      return result
    } catch (error) {
      if (/7500|daily .*limit|exceeded.*quota/i.test([error,error.cause,error.code].join(' '))) metrics.quota = true
      throw error
    }
  }
  function wrap(stmt) {
    return {
      stmt,
      bind: (...args) => wrap(stmt.bind(...args)),
      run: () => measure(stmt.run()),
      all: () => measure(stmt.all()),
      async first(column) {
        if (!db.batch) return stmt.first(column)
        const row = (await measure(stmt.all())).results?.[0]
        return column ? row?.[column] ?? null : row ?? null
      }
    }
  }
  return { ...env, metrics, DB:{
    prepare: sql => wrap(db.prepare(sql)),
    batch: list => measure(db.batch(list.map(item => item.stmt)), list.length)
  }}
}

export async function monitored(env, name, task) {
  const start = Date.now()
  const scoped = instrument(env)
  let success = false
  try {
    const response = await task(scoped)
    success = (!response || response.status < 400) && !scoped.metrics.failed
    if (!success && scoped.metrics.quota && response) return quotaResponse()
    return response
  } catch (error) {
    if (name.startsWith('cron:')) throw error
    if (scoped.metrics.quota) return quotaResponse()
    const status = error.status === 413 ? 413 : 503
    return Response.json({error:status===413?'Reduce query range':'Service unavailable'}, {status})
  } finally {
    console.log(JSON.stringify({name,success,ms:Date.now()-start,...scoped.metrics}))
  }
}
function quotaResponse() {
  return Response.json({error:'D1 quota exhausted',code:7500}, {status:503,headers:{'X-D1-Quota':'7500','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}})
}
