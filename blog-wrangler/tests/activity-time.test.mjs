import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker-core.js';
import {activityInterval,reportInterval,canMergeActivity,subtractInactive} from '../src/activity-time.js';
const now=Date.now(),minute=60000;
const row=(start,end,title='Editor')=>({device_id:'phone',title,window_title:title,started_at:start,recorded_at:end,duration_ms:end-start});
const corrupt=row(1795143206511,2142298380981,'设置');
test('known screen-off time is removed even when a delayed app report spans it',()=>{
 const rows=[row(now-60*minute,now)];
 const states=[{device_id:'phone',at:now-50*minute,state:'inactive'},{device_id:'phone',at:now-10*minute,state:'active'}];
 const clean=subtractInactive(rows,states,now-60*minute,now);
 assert.equal(clean.reduce((n,r)=>n+r.duration_ms,0),20*minute);
 assert.deepEqual(subtractInactive(rows,[{device_id:'phone',at:now-120*minute,state:'inactive'}],now-60*minute,now),[]);
});

test('future and multi-year clock jumps are excluded before range clipping',()=>{
 assert.equal(activityInterval(corrupt,now),null);
 assert.equal(activityInterval(row(now-2*86400000,now),now),null);
 assert.equal(activityInterval(row(now+minute,now+3*minute),now),null);
 assert.ok(activityInterval(row(now-minute,now),now));
});
test('offline sessions and inferred starts remain supported; malformed timing is rejected',()=>{
 assert.ok(reportInterval({start:now-7*86400000,end:now-7*86400000+minute,dur:minute},now));
 assert.equal(reportInterval({start:0,end:now,dur:minute},now).start,now-minute);
 for(const value of [NaN,Infinity,-1])assert.equal(reportInterval({start:value,end:now,dur:minute},now),null);
 assert.equal(reportInterval({start:now,end:now-minute,dur:minute},now),null);
});
test('same-title reports cannot fill idle gaps or extend corrupt records',()=>{
 const previous=row(now-5*minute,now-4*minute);
 assert.equal(canMergeActivity(previous,{start:now-3*minute,end:now-2*minute,duration:minute},now),false);
 assert.equal(canMergeActivity(corrupt,{start:now-minute,end:now,duration:minute},now),null);
 assert.ok(canMergeActivity(previous,{start:now-4*minute,end:now-3*minute,duration:minute},now));
});
function database(rows=[]){
 const writes=[];
 return {writes,prepare(sql){let args=[];return{
  bind(...values){args=values;return this},
  async all(){return{results:sql.includes('FROM activity_history')?rows:[]}},
  async first(){return null},
  async run(){writes.push({sql,args});return{meta:{changes:1}}}
 }},async batch(stmts){return Promise.all(stmts.map(s=>s.run()))}};
}
test('last-hour stats do not let the corrupt Settings row obscure real applications',async()=>{
 const db=database([corrupt,row(now-30*minute,now-25*minute,'unknown'),row(now-20*minute,now-19*minute,'Reader')]);
 const response=await worker.fetch(new Request(`https://example.test/api/activity-stats?devices=phone&start=${now-3600000}&end=${now}`),{DB:db},{});
 assert.equal(response.status,200);
 const data=await response.json();
 assert.deepEqual(data.devices,{phone:minute});assert.deepEqual(data.apps,{Reader:minute});
 assert.equal(Object.values(data.days).reduce((a,b)=>a+b,0),minute);
});
test('a period with only corrupt activity has no usage',async()=>{
 const response=await worker.fetch(new Request(`https://example.test/api/activity-stats?devices=phone&start=${now-3600000}&end=${now}`),{DB:database([corrupt])},{});
 assert.deepEqual((await response.json()).devices,{});
});
test('device breakdowns preserve same-name apps and split Shanghai midnight consistently',async()=>{
 const midnight=Date.parse('2026-12-01T16:00:00Z');
 const rows=[
  {...row(midnight-minute,midnight+minute,'Shared app'),device_id:'notebook'},
  row(midnight,midnight+minute,'Shared app'),
 ];
 const response=await worker.fetch(new Request(`https://example.test/api/activity-stats?devices=notebook,phone&start=${midnight-minute}&end=${midnight+minute}`),{DB:database(rows)},{});
 const data=await response.json();
 assert.deepEqual(data.appsByDevice,{notebook:{'Shared app':2*minute},phone:{'Shared app':minute}});
 assert.deepEqual(data.daysByDevice,{'2026-12-01':{notebook:minute},'2026-12-02':{notebook:minute,phone:minute}});
 assert.equal(data.apps['Shared app'],3*minute);
 for(const [day,devices] of Object.entries(data.daysByDevice))assert.equal(Object.values(devices).reduce((a,b)=>a+b,0),data.days[day]);
});
test('single and batch ingestion acknowledge corrupt timestamps without storing them',async()=>{
 const bad={window:'设置',start:corrupt.started_at,end:corrupt.recorded_at,dur:corrupt.duration_ms};
 for(const body of [bad,[bad]]){
  const db=database();
  const response=await worker.fetch(new Request('https://example.test/api/report/phone',{method:'POST',body:JSON.stringify(body)}),{DB:db},{});
  assert.equal(response.status,200);
  assert.ok(!db.writes.some(w=>/INSERT INTO (activity_history|devices|device_states)/.test(w.sql)));
 }
});
test('a mixed offline batch retains its valid completed session',async()=>{
 const db=database();
 const response=await worker.fetch(new Request('https://example.test/api/report/phone',{method:'POST',body:JSON.stringify([
  {window:'设置',start:corrupt.started_at,end:corrupt.recorded_at,dur:corrupt.duration_ms},
  {window:'Reader',start:now-2*minute,end:now-minute,dur:minute}
 ])}),{DB:db},{});
 assert.equal(response.status,200);
 const writes=db.writes.filter(w=>w.sql.includes('INSERT INTO activity_history'));
 assert.equal(writes.length,1);assert.equal(writes[0].args.at(-1),minute);
});
