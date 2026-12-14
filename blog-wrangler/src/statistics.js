import { inferSleep, classifyState } from './sleep.js'
import { readStates, subtractInactive, activityInterval } from './activity-time.js'

const H = 3600000, DAY = 24*H, VERSION = 1
const midnight = t => Math.floor((t+8*H)/DAY)*DAY-8*H
const date = t => new Date(t+8*H).toISOString().slice(0,10)
const fromDate = day => Date.parse(day+'T00:00:00+08:00')
const phones = ['phone','宝宝手机']
const sets = ['', 'desktop', 'notebook', 'desktop,notebook']
const standard = [...phones,'desktop','notebook']
const slots = list => list.map(()=>'?').join(',')
const dict = () => Object.create(null)
const sleepKey = phone => 'stats:sleep:v'+VERSION+':30:'+phone
const limitError = () => Object.assign(new Error('Statistics budget exceeded'), {status:413})

export function invalidate(db, device, intervals, now=Date.now()) {
  const activity = new Set(), sleep = new Set()
  for (const {start,end} of intervals) {
    for(let t=midnight(start);t<end && t<midnight(now);t+=DAY) activity.add(date(t))
    if (!standard.includes(device)) continue
    // Sleep belongs to the day of waking, with an 18:00 cutoff.
    for(let t=midnight(start+6*H);t<=midnight(end+20*H) && t+18*H<=now;t+=DAY) sleep.add(date(t))
  }
  const updates = []
  if (activity.size) updates.push(db.prepare(`UPDATE activity_daily_stats SET dirty=1
    WHERE algorithm_version=? AND device_id=? AND dirty=0 AND day IN (SELECT value FROM json_each(?))`)
    .bind(VERSION,device,JSON.stringify([...activity])))
  if (sleep.size) {
    const setsForDevice = phones.includes(device)
      ? { sql:'phone_id=?', binds:[device] }
      : { sql:'computer_set IN (?,?)', binds:[device, 'desktop,notebook'] }
    updates.push(db.prepare(`UPDATE sleep_daily_stats SET dirty=1
      WHERE algorithm_version=? AND dirty=0 AND day IN (SELECT value FROM json_each(?))
      AND ${setsForDevice.sql}`)
      .bind(VERSION,JSON.stringify([...sleep]),...setsForDevice.binds))
  }
  return updates
}

async function raw(db, devices, start, end, sleep=false, limit=24000) {
  const rows = (await db.prepare(`SELECT ah.device_id, COALESCE(dt.title,ah.window_title) title,
    COALESCE(ah.started_at,ah.recorded_at-ah.duration_ms) started_at, ah.recorded_at, ah.duration_ms
    FROM activity_history ah LEFT JOIN dict_titles dt ON dt.id=ah.title_id
    WHERE ah.device_id IN (${slots(devices)}) AND ah.recorded_at >= ? AND ah.recorded_at <= ?
    AND COALESCE(ah.started_at,ah.recorded_at-ah.duration_ms) < ?
    LIMIT ?`).bind(...devices,start,Math.min(Date.now()+120000,end+DAY),end,limit+1).all()).results
  if (rows.length>limit) throw limitError()
  const states = await readStates(db,sleep?phones:devices,start,end,limit)
  rows.sort((a,b)=>a.started_at-b.started_at || a.recorded_at-b.recorded_at)
  return {states,rows}
}

function sleepRows({rows,states}, day) {
  const end = fromDate(day)+18*H, start = end-DAY-14*H
  const active = rows.filter(r=>activityInterval(r) && classifyState(r.title)==='active')
  const results = []
  for (const phone of phones) for (const set of sets) {
    const row = inferSleep(states,active,phone,set.split(',').filter(Boolean),start,end).find(d=>d.day===day)
    results.push([day,phone,set,row.bedtime,row.wakeTime,row.duration,row.switches,row.confidence,row.source])
  }
  return results
}

function trend(rows, phone, set) {
  const found = rows.filter(r=>r.phone_id===phone && r.computer_set===set)
  const byDay = new Map(found.map(r=>[r.day,r]))
  const days = []
  if (found.length) {
    const keys = [...byDay.keys()].sort()
    for(let t=fromDate(keys[0]);t<=fromDate(keys.at(-1));t+=DAY) {
      const day=date(t), r=byDay.get(day)
      days.push({day,bedtime:r?.bedtime??null,wakeTime:r?.wake_time??null,duration:r?.duration_ms,
        confidence:r?.confidence||'unknown',source:r?.source,switches:r?.switches})
    }
  }
  return {days,phone,computers:set.split(',').filter(Boolean),pending:30-found.length,
    updatedAt:Math.max(0,...found.map(r=>r.computed_at))}
}

async function publish(env, target) {
  const rows = (await env.DB.prepare('SELECT * FROM sleep_daily_stats WHERE algorithm_version=? AND day BETWEEN ? AND ?')
    .bind(VERSION,date(target-29*DAY),date(target)).all()).results
  for (const phone of phones) {
    const snapshot = Object.fromEntries(sets.map(set=>[set,trend(rows,phone,set)]))
    await env.DEVICE_KV.put(sleepKey(phone),JSON.stringify(snapshot))
  }
}

export async function handleSleep(request,env,url,authUser) {
  const q=url.searchParams, phone=q.get('phone')||'phone'
  const set=[...new Set((q.get('computers')??'desktop,notebook').split(',').filter(Boolean))].sort().join(',')
  if (!phones.includes(phone)||!sets.includes(set)) return Response.json({error:'Invalid selection'},{status:400})
  if (phone!==phones[0] && !await authUser(env,request)) return Response.json({error:'Unauthorized'},{status:401})
  const end=Number(q.get('end')||Date.now()),start=Number(q.get('start')||end-30*DAY)
  if (!(start>=0 && end>start && end-start<=31*DAY && end<8e15)) return Response.json({error:'Invalid range'},{status:400})
  const exact=q.has('start')||q.has('end')
  if (!exact) {
    try {
      const cached=(await env.DEVICE_KV.get(sleepKey(phone),'json'))?.[set]
      if (cached?.phone===phone && Array.isArray(cached.days)) {
        env.metrics.cache='kv'
        return Response.json(cached)
      }
    } catch {}
  }
  const rows=(await env.DB.prepare(`SELECT * FROM sleep_daily_stats
    WHERE algorithm_version=? AND phone_id=? AND computer_set=? ${exact?'AND day BETWEEN ? AND ?':''}
    ORDER BY day DESC LIMIT 30`).bind(VERSION,phone,set,...(exact?[date(start),date(end-1)]:[])).all()).results
  env.metrics.reused=rows.length
  return Response.json({...trend(rows,phone,set),start,end})
}

function aggregate(input, devices, start, end, clean) {
  const values = new Map(devices.map(device=>[device,{device,day:date(start),total:0,count:0,apps:dict(),last:start}]))
  for (const r of subtractInactive(input.rows,input.states,start,end)) {
    const title = clean(r.title)
    if (!title) continue
    const v=values.get(r.device_id)
    const duration=Math.min(r.duration_ms,r.recorded_at-Math.max(r.started_at,v.last))
    if (duration<=0) continue
    v.last=r.recorded_at
    v.count++
    v.total+=duration
    v.apps[title]=(v.apps[title]||0)+duration
  }
  return [...values.values()]
}

function activityWrites(db, values) {
  const totals=[], chunks=[]
  for (const {device,day,total,count,apps} of values) {
    totals.push([device,day,total,count])
    let part=0, chunk=[], size=0
    for (const entry of Object.entries(apps)) {
      const bytes=JSON.stringify(entry).length*3+1
      if (size && size+bytes>64000) {
        chunks.push([device,day,part++,JSON.stringify(chunk)])
        chunk=[]; size=0
      }
      chunk.push(entry); size+=bytes
    }
    if (chunk.length) chunks.push([device,day,part,JSON.stringify(chunk)])
  }
  const keys=JSON.stringify(totals)
  const statements = [
    db.prepare(`DELETE FROM activity_daily_apps WHERE (algorithm_version,device_id,day) IN
      (SELECT ?,value->>0,value->>1 FROM json_each(?))`).bind(VERSION,keys),
    db.prepare(`INSERT OR REPLACE INTO activity_daily_stats(device_id,day,duration_ms,record_count,algorithm_version,computed_at)
      SELECT value->>0,value->>1,value->>2,value->>3,?,? FROM json_each(?)`).bind(VERSION,Date.now(),keys)
  ]
  for(const chunk of chunks) statements.push(db.prepare('INSERT INTO activity_daily_apps VALUES(?,?,?,?,?)').bind(VERSION,...chunk))
  if (statements.length>30) throw limitError()
  return statements
}

async function savedActivity(db,devices,first,last) {
  if (last<first) return new Map()
  const rows=(await db.prepare(`SELECT s.device_id device,s.day,s.duration_ms total,s.dirty,a.distribution
    FROM activity_daily_stats s LEFT JOIN activity_daily_apps a USING(algorithm_version,device_id,day)
    WHERE s.algorithm_version=? AND s.device_id IN (${slots(devices)}) AND s.day BETWEEN ? AND ?`)
    .bind(VERSION,...devices,date(first),date(last)).all()).results
  const days=new Map()
  for(const r of rows) {
    if (!days.has(r.day)) days.set(r.day,new Map())
    const day=days.get(r.day)
    if (!day.has(r.device)) day.set(r.device,{...r,apps:dict()})
    if(r.distribution) for(const [title,ms] of JSON.parse(r.distribution)) day.get(r.device).apps[title]=ms
  }
  return days
}

async function chart(env, selected, start, end, clean) {
  const first=midnight(start-1)+DAY, last=midnight(end)-DAY
  const saved=await savedActivity(env.DB,selected,first,last)
  const byDevice=dict()
  for(const id of selected) byDevice[id]={apps:dict(),days:dict(),pending:[]}
  let budget=2
  for(let t=midnight(end-1);t>=midnight(start);t-=DAY) {
    const day=date(t), a=Math.max(t,start), b=Math.min(t+DAY,end)
    const full=a===t && b===t+DAY && b<=Date.now()
    const values=saved.get(day)||new Map()
    const missing=selected.filter(id=>!values.has(id)||values.get(id).dirty)
    if(missing.length && (!full || budget>0)) {
      const input=await raw(env.DB,missing,a,b)
      const fresh=aggregate(input,missing,a,b,clean)
      if(full) {
        await env.DB.batch(activityWrites(env.DB,fresh))
        budget--
      }
      for(const row of fresh) values.set(row.device,row)
      env.metrics.computed++
    } else if(missing.length) {
      for(const id of missing) byDevice[id].pending.push(day)
    }
    else env.metrics.reused++
    for(const {device,total,apps:distribution} of values.values()) {
      if(!total) continue
      const part=byDevice[device]
      part.days[day]=total
      for(const [name,ms] of Object.entries(distribution)) part.apps[name]=(part.apps[name]||0)+ms
    }
  }
  return byDevice
}

function combine(parts,selected,start,end,updatedAt,expiresAt) {
  const devices=dict(), apps=dict(), days=dict(), appsByDevice=dict(), daysByDevice=dict()
  const pending=new Set()
  for(const part of parts) {
    for(const [id,data] of Object.entries(part)) {
      for(const day of data.pending) pending.add(day)
      for(const [day,total] of Object.entries(data.days)) {
        devices[id]=(devices[id]||0)+total
        days[day]=(days[day]||0)+total
        ;(daysByDevice[day] ||= dict())[id]=total
      }
      if(!devices[id]) continue
      appsByDevice[id]=data.apps
      for(const [name,ms] of Object.entries(data.apps)) apps[name]=(apps[name]||0)+ms
    }
  }
  return {devices,apps,days,appsByDevice,daysByDevice,selected,start,end,pending:pending.size,updatedAt,expiresAt}
}

const flights = new Map()
const TTL=300000
async function loadMissing(groups,env,start,end,clean,expiresAt) {
  // Keep a single repair budget and one batch of boundary reads on a cold cache.
  const data=await chart(env,groups.flatMap(g=>g.ids),start,end,clean)
  return Promise.all(groups.map(async ({ids,cache,key})=>{
    const part=Object.fromEntries(ids.map(id=>[id,data[id]]))
    const seconds=Math.floor((expiresAt-Date.now())/1000)
    try {
      if(seconds>0) await cache?.put(key,Response.json(part,{headers:{'Cache-Control':'max-age='+seconds}}))
    } catch { env.metrics.cache='write-error' }
    return part
  }))
}

export async function handleActivityStats(request,env,url,authUser,clean) {
  const q=url.searchParams, range=Number(q.get('range'))
  // All device selections share a snapshot boundary, including across page reloads.
  const updatedAt=Math.floor(Date.now()/TTL)*TTL, expiresAt=updatedAt+TTL
  const end=range?updatedAt:Number(q.get('end')), start=range?end-range:Number(q.get('start'))
  const selected=[...new Set((q.get('devices')||'').split(',').filter(Boolean))].sort()
  if (!(start>=0 && end>start && end<8e15 && end-start<=31*DAY && selected.length && selected.length<=20))
    return Response.json({error:'Invalid selection'},{status:400})
  const groups=[]
  const prefix=url.origin+'/__cache/stats/parts/v'+VERSION+'/'+updatedAt+'/'+start+'/'+end+'/'
  if(selected.includes(phones[1])) {
    const user=await authUser(env,request)
    if(!user) return Response.json({error:'Unauthorized'},{status:401})
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user))
    const scope=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
    let cache
    try { cache=await globalThis.caches?.open('activity-private') }
    catch { env.metrics.cache='open-error' }
    groups.push({ids:[phones[1]],cache,key:prefix+'private/'+scope})
  }
  const ids=selected.filter(id=>id!==phones[1])
  if(ids.length) groups.push({ids,cache:globalThis.caches?.default,key:prefix+'public?'+new URLSearchParams({devices:ids.join(',')})})
  const parts=[], missing=[]
  for(const group of groups) {
    try {
      const hit=await group.cache?.match(group.key)
      if(hit) {parts.push(await hit.json());continue}
    } catch { env.metrics.cache='read-error' }
    missing.push(group)
  }
  if(!missing.length) env.metrics.cache='edge'
  else {
    if(parts.length) env.metrics.cache='partial'
    const key=JSON.stringify(missing.map(g=>g.key))
    if(!flights.has(key)) flights.set(key,loadMissing(missing,env,start,end,clean,expiresAt)
      .finally(()=>flights.delete(key)))
    else env.metrics.cache='coalesced'
    parts.push(...await flights.get(key))
  }
  return Response.json(combine(parts,selected,start,end,updatedAt,expiresAt))
}

export async function settle(env,event,job,clean) {
  const {DB:db,metrics}=env
  const sleep=job==='sleep', started=Date.now()
  const target=midnight(event.scheduledTime)-(sleep?0:DAY)
  const key=[job,date(target),VERSION]
  const claim=await db.prepare(`INSERT INTO statistics_jobs(job,day,algorithm_version,status,updated_at)
    VALUES(?,?,?,'running',?) ON CONFLICT DO UPDATE SET status='running',updated_at=excluded.updated_at
    WHERE status='failed' OR (status='running' AND updated_at<?)`).bind(...key,started,started-900000).run()
  if (!claim.meta.changes) return
  let pending=0
  const finish=status=>db.prepare(`UPDATE statistics_jobs SET status=?,updated_at=?,pending=?,
    rows_read=rows_read+?,rows_written=rows_written+? WHERE job=? AND day=? AND algorithm_version=?`)
    .bind(status,Date.now(),pending,metrics.rows_read,metrics.rows_written,...key).run()
  try {
    const devices=sleep?standard:[...new Set([...standard,...(await db.prepare('SELECT id FROM devices LIMIT 20').all()).results.map(r=>r.id)])]
    const table=job+'_daily_stats'
    const saved=(await db.prepare(`SELECT day,${sleep?'phone_id,computer_set':'device_id'},dirty FROM ${table}
      WHERE algorithm_version=? ${sleep?'':'AND device_id IN ('+slots(devices)+')'} AND day BETWEEN ? AND ?`)
      .bind(VERSION,...(sleep?[]:devices),date(target-29*DAY),date(target)).all()).results
    const dirty=(await db.prepare(`SELECT * FROM ${table} WHERE algorithm_version=? AND dirty=1 ORDER BY day DESC LIMIT 80`).bind(VERSION).all()).results
    const dates=new Set([date(target),...dirty.map(r=>r.day)])
    for(let i=1;i<30;i++) dates.add(date(target-i*DAY))
    const tasks=[]
    for(const day of dates) {
      const done=saved.filter(r=>r.day===day&&!r.dirty)
      const recent=day>=date(target-29*DAY)
      const keys=sleep?phones.flatMap(p=>sets.map(s=>[p,s])):devices.map(d=>[d])
      const matches=(r,[id,set])=>sleep?r.phone_id===id&&r.computer_set===set:r.device_id===id
      const missing=recent?keys.filter(k=>!done.some(r=>matches(r,k))):[]
      for(const r of dirty.filter(r=>r.day===day)) if(!missing.some(k=>matches(r,k))) missing.push(sleep?[r.phone_id,r.computer_set]:[r.device_id])
      if(missing.length) tasks.push({day,missing})
      else metrics.reused++
    }
    pending=tasks.length
    const previous=await db.prepare('SELECT rows_read FROM statistics_jobs WHERE job=? AND day=? AND algorithm_version=?').bind(...key).first()
    for (const {day,missing} of tasks) {
      // Leave headroom for the next bounded scan, snapshot publication and job checkpoint.
      if (metrics.computed && (metrics.computed>=4 || metrics.queries>=32 ||
          metrics.rows_read+previous.rows_read>=140000 || metrics.rows_written>=1000 || Date.now()-started>12000)) break
      const t=fromDate(day)
      if(sleep) {
        const input=await raw(db,standard,t-20*H,t+18*H,true)
        const rows=sleepRows(input,day).filter(([,phone,set])=>missing.some(([p,s])=>p===phone&&s===set))
        await db.prepare(`INSERT OR REPLACE INTO sleep_daily_stats
          (day,phone_id,computer_set,bedtime,wake_time,duration_ms,switches,confidence,source,algorithm_version,computed_at)
          SELECT value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6,value->>7,value->>8,?,?
          FROM json_each(?)`).bind(VERSION,Date.now(),JSON.stringify(rows)).run()
      } else {
        const ids=missing.map(([id])=>id)
        const input=await raw(db,ids,t,t+DAY)
        await db.batch(activityWrites(db,aggregate(input,ids,t,t+DAY,clean)))
      }
      metrics.computed++
      pending--
    }
    if(sleep) await publish(env,target)
    await finish('success')
  } catch(error) {
    await finish('failed')
    throw error
  }
}
