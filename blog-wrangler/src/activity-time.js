// Reporters checkpoint sessions frequently. A single day-long session is already
// generous; clock jumps must never become years of foreground activity.
export const MAX_SESSION_MS=86400000;
const EARLIEST_MS=Date.UTC(2000,0,1),CLOCK_SKEW_MS=120000;
export function activityInterval(row,now=Date.now()) {
 const end=Number(row.recorded_at),duration=Number(row.duration_ms);
 const start=Number(row.started_at)||end-duration;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||!Number.isFinite(duration)||
    start<EARLIEST_MS||end>now+CLOCK_SKEW_MS||end<=start||end-start>MAX_SESSION_MS||
    duration<=0||duration>end-start+1000)return null;
 return {start,end,duration:Math.min(duration,end-start)};
}
export function reportInterval(parsed,now=Date.now()) {
 if(![parsed.start,parsed.end,parsed.dur].every(value=>Number.isFinite(value)&&value>=0))return null;
 const end=parsed.end||now,start=parsed.start||end-parsed.dur;
 return activityInterval({started_at:start,recorded_at:end,duration_ms:parsed.dur||end-start},now);
}
export function hasReportTiming(parsed) {
 return [parsed.start,parsed.end,parsed.dur].some(value=>value!==0);
}
export function canMergeActivity(last,next,now=Date.now()) {
 const previous=activityInterval(last,now);
 return previous&&next.start<=previous.end&&next.end>=previous.end&&
  next.end-Math.min(previous.start,next.start)<=MAX_SESSION_MS&&
  previous.duration===previous.end-previous.start&&next.duration===next.end-next.start;
}
export async function readStates(db,devices,start,end,limit=100000) {
 if(!devices.length)return []
 const marks=devices.map(()=>'?').join(',')
 const before=(await db.prepare(`SELECT device_id,at,state FROM device_states
   WHERE (device_id,at) IN (SELECT value,(SELECT at FROM device_states
     WHERE device_id=value AND at<? ORDER BY at DESC LIMIT 1) FROM json_each(?))`)
   .bind(start,JSON.stringify(devices)).all()).results||[]
 const states=(await db.prepare(`SELECT device_id,at,state FROM device_states
   WHERE device_id IN (${marks}) AND at>=? AND at<? ORDER BY device_id,at LIMIT ?`)
   .bind(...devices,start,end,limit+1).all()).results||[]
 if(states.length>limit)throw Object.assign(new Error('Reduce query range'),{status:413})
 return before.concat(states)
}
export async function excludeScreenOff(db,rows,devices,start,end) {
 return subtractInactive(rows,await readStates(db,devices,start,end),start,end)
}
export function subtractInactive(rows,states,start,end) {
 const blocked=new Map(),open=new Map();
 for(const s of states){
  if(s.state==='inactive'){if(!open.has(s.device_id))open.set(s.device_id,Math.max(start,s.at))}
  else if(open.has(s.device_id)){
   const list=blocked.get(s.device_id)||[];list.push([open.get(s.device_id),s.at]);blocked.set(s.device_id,list);open.delete(s.device_id);
  }
 }
 for(const [device,at] of open){const list=blocked.get(device)||[];list.push([at,end]);blocked.set(device,list)}
 const result=[];
 for(const row of rows){
  const interval=activityInterval(row);if(!interval)continue;
  let pieces=[[Math.max(start,interval.start),Math.min(end,interval.end)]];
  for(const [off,on] of blocked.get(row.device_id)||[]){
   pieces=pieces.flatMap(([a,b])=>off>=b||on<=a?[[a,b]]:[[a,Math.min(b,off)],[Math.max(a,on),b]].filter(([x,y])=>y>x));
  }
  for(const [a,b] of pieces)if(b>a)result.push({...row,started_at:a,recorded_at:b,duration_ms:(b-a)*interval.duration/(interval.end-interval.start)});
 }
 return result;
}
