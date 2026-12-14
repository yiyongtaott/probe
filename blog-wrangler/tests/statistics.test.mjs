import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import worker from '../src/worker-core.js'

const H=3600000, D=24*H, day=Date.parse('2026-01-03T00:00:00+08:00')
const sleep={cron:'10 10 * * *',scheduledTime:day+18*H+600000}
const activity={cron:'10 16 * * *',scheduledTime:day+D+600000}

function fixture(t) {
  t.mock.method(console,'log',()=>{})
  const db=new DatabaseSync(':memory:'), sql=[], kv=new Map()
  t.after(()=>db.close())
  for(const file of ['tests/base-statistics.sql',...readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort().map(f=>'migrations/'+f)])
    db.exec(readFileSync(file,'utf8'))
  const env={DEVICE_KV:{get:async key=>JSON.parse(kv.get(key)||'null'),put:async(k,v)=>kv.set(k,v)},
    DB:{prepare(query) {
      const stmt=db.prepare(query)
      let args=[]
      return {
        bind(...values) {args=values;return this},
        first() {return stmt.get(...args)},
        all() {sql.push(query);return {results:stmt.all(...args)}},
        run() {sql.push(query);return {meta:stmt.run(...args)}}
      }
    },batch:list=>list.map(s=>s.all())}}
  const get=(path,options)=>worker.fetch(new Request('https://test/api/'+path,options),env)
  const add=(start,end,title='Editor',device='phone')=>db.prepare('INSERT INTO activity_history(device_id,started_at,recorded_at,duration_ms,window_title) VALUES(?,?,?,?,?)').run(device,start,end,end-start,title)
  return {db,env,get,sql,add,kv}
}

test('settle eight sleep combinations, including empty days, once and serve 100 reads without raw SQL',async t=>{
  const {db,env,get,sql,add,kv}=fixture(t)
  db.prepare("INSERT INTO device_states VALUES('phone',?,'inactive',NULL),('phone',?,'active',NULL)").run(day-H,day+7*H)
  add(day-2*H,day+H,'Editor','desktop')
  assert.equal((await (await get('sleep')).json()).days.length,0)
  await worker.scheduled(sleep,env)
  assert.equal(db.prepare('SELECT count(*) n FROM sleep_daily_stats').get().n,32)
  sql.length=0
  await worker.scheduled(sleep,env)
  assert.equal(sql.length,1)
  sql.length=0
  for(let i=0;i<100;i++) {
    const response=await get('sleep?computers='+(i%2?'desktop':''))
    assert.equal((await response.json()).days.at(-1).bedtime,day+(i%2?H:-H))
  }
  assert.equal(sql.length,0)
  assert.equal((await get('sleep?phone=宝宝手机')).status,401)
  assert.equal(kv.size,2)
  env.DEVICE_KV.get=async()=>{throw Error('unavailable')}
  assert.equal((await (await get('sleep')).json()).days.at(-1).wakeTime,day+7*H)
  assert.ok(sql.every(q=>q.includes('sleep_daily_stats')))
})

test('activity clips midnight and inactive periods, deduplicates overlaps and reuses the complete distribution',async t=>{
  const {db,env,sql,get,add}=fixture(t)
  add(day-H,day+2*H)
  add(day+H,day+3*H,'Browser')
  add(day+4*H,day+5*H,'unknown')
  add(day,day+H,'Editor','desktop')
  db.prepare("INSERT INTO device_states VALUES('phone',?,'inactive',NULL),('phone',?,'active',NULL)").run(day-2*H,day+H)
  for(let i=0;i<15;i++) add(day+6*H+i*60000,day+6*H+i*60000+30000,'Window '+i)
  await worker.scheduled(activity,env)
  sql.length=0
  const data=await (await get('activity-stats?devices=phone,desktop&start='+day+'&end='+(day+D))).json()
  assert.equal(data.days['2026-01-03'],3*H+15*30000)
  assert.equal(data.apps.Editor,2*H)
  assert.equal(Object.keys(data.appsByDevice.phone).length,17)
  assert.ok(!sql.some(q=>q.includes('activity_history')))
  const partial=await (await get('activity-stats?devices=phone&start='+(day+H)+'&end='+(day+3*H))).json()
  assert.equal(partial.devices.phone,2*H)
  assert.equal((await get('activity-stats?devices=宝宝手机&range=3600000')).status,401)
})

test('late batch dirties related combinations once, next cron repairs and failed publication retries without rescanning',async t=>{
  const {env,get,db,sql}=fixture(t)
  await worker.scheduled(activity,env)
  await worker.scheduled(sleep,env)
  const report={window:'Test editor',start:day-H,end:day+H,dur:2*H}
  const response=await get('report/desktop',{method:'POST',body:JSON.stringify([report,report])})
  assert.equal(response.status,200)
  assert.equal(db.prepare('SELECT count(*) n FROM activity_daily_stats WHERE dirty=1').get().n,2)
  assert.equal(db.prepare('SELECT count(*) n FROM sleep_daily_stats WHERE dirty=1').get().n,4)
  const put=env.DEVICE_KV.put
  env.DEVICE_KV.put=async()=>{throw Error('unavailable')}
  const next={...sleep,scheduledTime:sleep.scheduledTime+D}
  await assert.rejects(worker.scheduled(next,env))
  assert.equal((await (await get('sleep')).json()).days.at(-1).day,'2026-01-03')
  env.DEVICE_KV.put=put
  sql.length=0
  await worker.scheduled(next,env)
  assert.equal(db.prepare('SELECT count(*) n FROM sleep_daily_stats WHERE dirty=1').get().n,0)
  assert.equal(sql.filter(q=>q.includes('FROM activity_history')).length,4)
})

test('bounded history handles ties, noise and private records, and light sync skips the legacy table',async t=>{
  const {get,sql,add,env}=fixture(t)
  for(const name of ['Editor','Browser','unknown','Player']) add(day,day+H,name)
  add(day,day+H,'Private','宝宝手机')
  let cursor='', ids=[]
  for(let i=0;i<4;i++){
    const r=await (await get('history?pageSize=1'+cursor)).json()
    ids.push(...r.history.map(row=>row.id))
    if(r.done) break
    cursor='&cursorId='+r.nextId+'&cursorTs='+r.nextTs
  }
  assert.deepEqual(ids,[4,2,1])
  assert.equal((await get('history?device=宝宝手机')).status,401)
  sql.length=0
  await worker.scheduled({cron:'unknown'},env)
  assert.equal(sql.length,0)
  assert.equal((await get('sync?light=1&since=1')).status,200)
  assert.ok(!sql.some(q=>q.includes('online_users')))
  await worker.scheduled({cron:'17 3 * * *'},env)
  assert.ok(!sql.some(q=>/COUNT\(\*\).*activity_history|OFFSET/i.test(q)))
})

test('quota is signaled without exposing private data', async t=>{
  const {env,get}=fixture(t)
  env.DB.batch=async()=>{throw Error('D1_ERROR: 7500')}
  const r=await get('sync?light=1')
  assert.equal(r.status,503)
  assert.equal(r.headers.get('X-D1-Quota'),'7500')
})

test('activity snapshots isolate private data, query only misses and recheck sessions',async t=>{
  const {db,get,sql,add}=fixture(t)
  const original=globalThis.caches
  t.after(()=>{globalThis.caches=original})
  function cache(){
    const entries=new Map()
    return {entries,match:key=>entries.get(key)?.clone(),put:(key,value)=>entries.set(key,value)}
  }
  const shared=cache(), restricted=cache()
  globalThis.caches={default:shared,open:async()=>restricted}
  let now=day+2*H+1000
  t.mock.method(Date,'now',()=>now)
  db.exec("CREATE TABLE IF NOT EXISTS user_sessions(token TEXT PRIMARY KEY,username TEXT,expires_at INTEGER)")
  db.prepare('INSERT INTO user_sessions VALUES(?,?,?),(?,?,?)').run('a','alice',now+D,'b','bob',now+D)
  const phone='宝宝手机'
  add(day+H,day+2*H)
  add(day+H,day+2*H,'Editor',phone)
  const stats=async(devices,token='a')=>{
    sql.length=0
    return get('activity-stats?range='+H+'&devices='+devices,{headers:{Authorization:'Bearer '+token}})
  }
  const mixed='phone,'+phone
  const first=await (await stats(mixed)).json()
  assert.equal(first.apps.Editor,2*H)
  assert.equal(first.days['2026-01-03'],2*H)
  assert.equal(sql.filter(q=>q.includes('FROM activity_history')).length,1)
  assert.deepEqual(Object.keys(await shared.entries.values().next().value.clone().json()),['phone'])
  now+=60000
  for(let i=0;i<5;i++){
    assert.deepEqual(await (await stats(mixed)).json(),first)
    assert.equal(sql.length,1)
    assert.match(sql[0],/FROM user_sessions/)
  }
  assert.equal((await (await stats('phone')).json()).apps.Editor,H)
  assert.equal(sql.length,0)
  assert.equal((await (await stats(mixed,'b')).json()).apps.Editor,2*H)
  assert.match(sql.find(q=>q.includes('FROM activity_history')), /IN \(\?\)/)
  assert.equal(restricted.entries.size,2)
  db.exec("DELETE FROM user_sessions WHERE token='a'")
  assert.equal((await stats(mixed)).status,401)
  now=first.expiresAt
  assert.equal((await (await stats(mixed,'b')).json()).end,now)
  assert.ok(sql.some(q=>q.includes('FROM activity_history')))
})

test('recent display deduplicates accounts, keeps unrelated visitors and filters fleeting anonymous profiles',async t=>{
  const {db,env,get}=fixture(t)
  env.FINGERPRINT_MODE='enabled'
  const insert=db.prepare('INSERT INTO visitor_profiles(id,token_hash,name,first_seen,last_seen,observed_ms,account_display,last_ip) VALUES(?,?,?,?,?,?,?,?)')
  const now=Date.now()
  for(const [id,name,ms,account] of [['a','Owner',1000,'owner'],['b','访客',5000,'owner'],['c','访客',12000,null],['d','访客',2000,null],['e','访客',16000,null]]){
    insert.run(id,id,name,now-20000,now,ms,account,'same')
  }
  db.exec("INSERT INTO fingerprint_groups(id,anchor_id,baseline,browser,platform,version,created_at,updated_at) VALUES('g','a','{}','x','y',1,1,1)")
  db.exec("INSERT INTO fingerprint_members VALUES('a','g',1,0,'independent'),('c','g',1,0,'suspected')")
  const data=await (await get('visitor-stats')).json()
  assert.deepEqual(data.recentVisitors.map(r=>r.hash).sort(),['a','e'])
  assert.equal(data.totalVisitors,3)
  assert.ok(data.recentVisitors.every(r=>!('ip' in r)&&!('account_display' in r)))
  env.FINGERPRINT_MODE='disabled'
  assert.equal((await (await get('visitor-stats')).json()).recentVisitors.length,3)
})

import {PresenceRoom} from '../src/presence.js'
import {visitorStats} from '../src/visitors.js'

test('visit ticks persist once across tabs and both address fields require login',async t=>{
 const {db,env,get}=fixture(t)
 const init=ip=>get('visitor/init',{method:'POST',headers:{'CF-Connecting-IP':ip}})
 const {profile}=await (await init('192.0.2.3')).json()
 const id=profile.id,ip='2001:db8::1'
 db.prepare('UPDATE visitor_profiles SET last_ip=?,name=? WHERE id=?').run(ip,'Test',id)
 const room=new PresenceRoom({blockConcurrencyWhile:f=>f(),storage:Object.assign(new Map(),{put:Map.prototype.set})},env)
 let now=Date.now(),snapshot
 t.mock.method(Date,'now',()=>now)
 const c={id,name:'Test',lastSeen:now,state:'foreground',ip,last_ipv4:'192.0.2.3',observed_ms:0}
 room.clients.set({send:s=>snapshot=JSON.parse(s)},c)
 room.clients.set({send:()=>{}},{...c,state:'background'})
 room.lastTick=now
 now+=1000
 await room.tick()
 assert.equal(snapshot.visitors[0].times.visitFg,1000)
 assert.doesNotMatch(JSON.stringify(snapshot),/"ip(v4)?":/)
 c.authUntil=now+10000
 room.broadcast()
 assert.equal(snapshot.visitors[0].ipv4,'192.0.2.3')
 await room.flush()
 const rows=async signed=>(await (await visitorStats(null,env,()=>signed)).json()).recentVisitors
 assert.doesNotMatch(JSON.stringify(await rows(false)),/"ip(v4)?":/)
 const [r]=await rows(true)
 assert.equal(r.times.visitFg,1000)
 assert.equal(r.ipv4,'192.0.2.3')
 now+=32000
 c.state="background"
 c.lastSeen=now
 await room.tick()
 const [next]=await rows(true)
 assert.equal(next.times.visitFg,0)
 assert.equal(next.times.visitBg,1000)
 assert.equal(next.times.fg,1000)
 assert.equal(next.times.bg,1000)
 assert.equal(next.observedMs,2000)
})
