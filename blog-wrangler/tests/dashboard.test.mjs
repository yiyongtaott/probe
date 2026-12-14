import test from 'node:test';
import assert from 'node:assert/strict';
import {inferSleep} from '../src/sleep.js';
import worker from '../src/worker-core.js';
const H=3600000,base=Date.parse('2026-12-10T14:00:00Z');
const states=[{device_id:'phone',at:base,state:'inactive'},{device_id:'phone',at:base+8*H,state:'active'}];
test('sleep estimates are low confidence without report coverage',()=>{
 const result=inferSleep(states,[],'phone',['desktop'],base-H,base+12*H).find(d=>d.bedtime);
 assert.equal(result.duration,8*H);assert.equal(result.confidence,'low');
});
test('nine changes accepted and ten rejected; continuous computer use delays sleep',()=>{
 const activity=n=>Array.from({length:n+1},(_,i)=>({device_id:'desktop',title:'app'+i,started_at:base+i*60000,recorded_at:base+(i+1)*60000}));
 const accepted=inferSleep(states,activity(9),'phone',['desktop'],base-H,base+12*H).find(d=>d.bedtime);
 assert.equal(accepted.switches,9);assert.equal(accepted.bedtime,base+10*60000);
 assert.equal(inferSleep(states,activity(10),'phone',['desktop'],base-H,base+12*H).filter(d=>d.bedtime).length,0);
});
test('unclosed screen-off state is never counted as sleep',()=>assert.equal(inferSleep(states.slice(0,1),[],'phone',[],base-H,base+12*H).filter(d=>d.bedtime).length,0));

test('daily summary uses scheduled 24 hours, excludes private rows, persists and is idempotent',async t=>{
 let saved=null,claimed=false,queryRange=null,modelCalls=0;
 const end=Date.parse('2026-12-12T23:00:00Z');
 t.mock.method(Date,'now',()=>end+1000);
 const env={DB:{prepare(sql){let values=[];return{
  bind(...args){values=args;return this},
  async run(){
   if(sql.includes('INSERT INTO daily_summaries')){const changes=claimed?0:1;claimed=true;return{meta:{changes}}}
   if(sql.includes("SET summary=?"))saved={summary:values[0],day:values[2]};
   return{meta:{changes:1}};
  },
  async first(){if(sql.includes('user_ai_profiles'))return{provider:'google',api_key:'test-key',model:'test-model',base_url:'https://example.invalid'};return null},
  async all(){if(sql.includes('FROM activity_history')){queryRange=values;return{results:[{device_id:'phone',window_title:'Editor',started_at:end-3600000,recorded_at:end,duration_ms:3600000},{device_id:'宝宝手机',window_title:'PRIVATE_MARKER',started_at:end-3600000,recorded_at:end,duration_ms:3600000}]}}return{results:[]}}
 }}}};
 const original=globalThis.fetch;
 globalThis.fetch=async(url,init)=>{modelCalls++;assert.ok(!init.body.includes('PRIVATE_MARKER'));return Response.json({candidates:[{content:{parts:[{text:'test daily summary'}]}}]})};
 try{await worker.scheduled({cron:'0 23 * * *',scheduledTime:end},env,{});await worker.scheduled({cron:'0 23 * * *',scheduledTime:end},env,{})}finally{globalThis.fetch=original}
 assert.deepEqual(queryRange,[end-86400000,end]);assert.equal(saved.summary,'test daily summary');assert.equal(saved.day,'2026-12-13');assert.equal(modelCalls,1);
});

const origin=process.env.PROBE_TEST_ORIGIN;
test('local API privacy, avatar authorization and realtime multi-tab presence',{skip:!origin},async()=>{
 const post=async(path,body,token)=>{
  const response=await fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'X-Visitor-Token':token}:{})},body:JSON.stringify(body)});
  assert.equal(response.status,200,path+': '+response.status);return response.json();
 };
 const visitor=await post('/api/visitor/init',{});
 const resumed=await post('/api/visitor/init',{},visitor.token);
 assert.equal(visitor.profile.id,resumed.profile.id);
 await post('/api/visitor/profile',{name:'测试访客 🌙',preset:3},visitor.token);
 const clients=[];
 const connect=async(connectionId)=>{
  const {ticket}=await post('/api/visitor/ticket',{connectionId},visitor.token);
  const ws=new WebSocket(origin.replace(/^http/,'ws')+'/api/presence?ticket='+ticket);
  const c={ws,snapshot:[]};clients.push(c);
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.type==='snapshot')c.snapshot=m.visitors});
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
  c.timer=setInterval(()=>{if(ws.readyState===1)ws.send(JSON.stringify({type:'ping',visible:true}))},500);
  return c;
 };
 const waitFor=async(predicate)=>{const start=Date.now();while(!predicate()){if(Date.now()-start>2900)throw new Error('Presence missed 3-second deadline');await new Promise(r=>setTimeout(r,25))}};
 try {
  const a=await connect('connection_test_one'),b=await connect('connection_test_two');
  await waitFor(()=>a.snapshot.some(v=>v.id===visitor.profile.id&&v.state==='foreground'));
  assert.equal(a.snapshot.filter(v=>v.id===visitor.profile.id).length,1);
  assert.ok(a.snapshot.every(v=>!('ip'in v)));
  clearInterval(a.timer);a.ws.close();
  await waitFor(()=>b.snapshot.some(v=>v.id===visitor.profile.id));
  clearInterval(b.timer);b.ws.send(JSON.stringify({type:'visibility',visible:false}));
  await waitFor(()=>b.snapshot.some(v=>v.id===visitor.profile.id&&v.state==='background'));
  const observer=await post('/api/visitor/init',{});
  const {ticket:observerTicket}=await post('/api/visitor/ticket',{connectionId:'observer_connection_test'},observer.token);
  const observerSocket=new WebSocket(origin.replace(/^http/,'ws')+'/api/presence?ticket='+observerTicket);
  const observerClient={ws:observerSocket,snapshot:[]};clients.push(observerClient);
  observerSocket.addEventListener('message',e=>{const data=JSON.parse(e.data);if(data.type==='snapshot')observerClient.snapshot=data.visitors});
  await new Promise((resolve,reject)=>{observerSocket.addEventListener('open',resolve,{once:true});observerSocket.addEventListener('error',reject,{once:true})});
  await waitFor(()=>observerClient.snapshot.some(v=>v.id===visitor.profile.id));
  b.ws.close();
  await waitFor(()=>!observerClient.snapshot.some(v=>v.id===visitor.profile.id));
  const stats=await (await fetch(origin+'/api/visitor-stats')).json();
  assert.ok(stats.recentVisitors.every(v=>!('ip'in v)));
  assert.equal((await fetch(origin+'/api/admin/resources')).status,401);
  assert.equal((await fetch(origin+'/api/visitor/avatar',{method:'POST',body:'fake'})).status,401);
  assert.equal((await fetch(origin+'/api/visitor/avatar',{method:'POST',headers:{'X-Visitor-Token':visitor.token},body:'fake'})).status,400);
 }finally{for(const c of clients){clearInterval(c.timer);c.ws.close()}}
});
