const HOUR=3600000,DAY=24*HOUR;
export function classifyState(title) {
  if(/息屏|锁屏|screen.?off|locked|idle|空闲|休眠/i.test(title||''))return 'inactive';
  if(!title || /系统在线|^(online|unknown)$/i.test(title))return 'unknown';
  return 'active';
}
export async function recordDeviceState(env,device,parsed,now) {
  if(parsed.end && Math.abs(now-Number(parsed.end))>120000)return;
  const title=String(parsed.window||'').slice(0,1000),state=classifyState(title);
  if(state==='unknown')return;
  // Keep one coverage sample per minute, plus every transition. Completed offline sessions
  // remain historical activity; only a live report is evidence of current screen state.
  const last=await env.DB.prepare('SELECT at,state,title FROM device_states WHERE device_id=? ORDER BY at DESC LIMIT 1').bind(device).first();
  if(last && last.state===state && last.title===title && now-last.at<60000)return;
  await env.DB.prepare('INSERT OR IGNORE INTO device_states(device_id,at,state,title) VALUES(?,?,?,?)').bind(device,now,state,title).run();
}
const dayKey=t=>new Date(t+8*HOUR).toISOString().slice(0,10);
export function inferSleep(states,activity,phone,computers,start,end) {
  const phoneStates=states.filter(s=>s.device_id===phone).sort((a,b)=>a.at-b.at);
  const candidates=[];let inactive=null,previous=null,covered=true;
  for(const s of phoneStates) {
    if(s.state==='inactive') {
      if(inactive===null){inactive=s.at;covered=true}
      if(previous && s.at-previous.at>10*60000)covered=false;
    } else if(s.state==='active' && inactive!==null) {
      if(previous && s.at-previous.at>10*60000)covered=false;
      candidates.push({start:inactive,end:s.at,confidence:covered?'medium':'low',source:'screen-state'});inactive=null;
    }
    previous=s;
  }
  // Historical activity gaps are explicitly lower confidence, never reported as confirmed sleep.
  const phoneRows=activity.filter(r=>r.device_id===phone).sort((a,b)=>a.started_at-b.started_at);
  let last=null;
  for(const r of phoneRows) {
    if(last!==null && r.started_at-last>=3*HOUR && !candidates.some(c=>c.start<r.started_at&&c.end>last))
      candidates.push({start:last,end:r.started_at,confidence:'low',source:'activity-gap'});
    last=Math.max(last||0,r.recorded_at);
  }
  const best=new Map();
  for(const candidate of candidates) {
    let begin=candidate.start;const finish=candidate.end;
    if(begin<start||finish>end||finish-begin<3*HOUR||finish-begin>14*HOUR)continue;
    const pc=activity.filter(r=>computers.includes(r.device_id)&&r.recorded_at>begin&&r.started_at<finish)
      .sort((a,b)=>a.started_at-b.started_at);
    let switches=0;const titles=new Map();
    for(const row of pc) {if(titles.has(row.device_id)&&titles.get(row.device_id)!==row.title)switches++;titles.set(row.device_id,row.title)}
    if(switches>=10)continue;
    if(pc.length)begin=Math.max(begin,...pc.map(r=>Math.min(finish,r.recorded_at)));
    if(finish-begin<3*HOUR)continue;
    // A sleep day ends at 18:00 Shanghai time, and starts on the previous evening.
    const day=dayKey(finish+6*HOUR),duration=finish-begin;
    const result={day,bedtime:begin,wakeTime:finish,duration,switches,confidence:candidate.confidence,source:candidate.source};
    if(!best.has(day)||(best.get(day).source===candidate.source&&best.get(day).duration<duration))best.set(day,result);
  }
  const output=[];
  for(let t=Math.floor((start+8*HOUR)/DAY)*DAY-8*HOUR;t<end;t+=DAY){const day=dayKey(t);output.push(best.get(day)||{day,bedtime:null,wakeTime:null,confidence:'unknown'})}
  return output;
}
