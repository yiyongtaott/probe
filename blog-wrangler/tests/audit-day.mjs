import fs from 'node:fs';
import worker from '../src/worker-core.js';
import {activityInterval} from '../src/activity-time.js';
const day=process.argv[2]||'2026-12-11';
const start=Date.parse(day+'T00:00:00+08:00'),end=start+86400000;
const read=suffix=>JSON.parse(fs.readFileSync(new URL(`audit-${day}-${suffix}.json`,import.meta.url),'utf8').replace(/^\uFEFF/,''))[0].results;
const rows=read('rows'),states=read('states');
const stats=async(input,a=start,b=end)=>{
 const DB={prepare(sql){return {bind(){return this},async first(){return null},async run(){return {}},async all(){return {results:sql.includes('FROM activity_history')?input:sql.includes('FROM device_states')?states:[]}}}}};
 const response=await worker.fetch(new Request(`https://audit.invalid/api/activity-stats?devices=notebook,phone,desktop&start=${a}&end=${b}`),{DB},{});
 if(!response.ok)throw Error(await response.text());return response.json();
};
const duration=ms=>{const s=Math.floor(ms/1000);return `${Math.floor(s/3600)}h${String(Math.floor(s/60)%60).padStart(2,'0')}m${String(s%60).padStart(2,'0')}s`};
const time=ms=>new Date(ms+28800000).toISOString().slice(0,19).replace('T',' ');
const data=await stats(rows),intervals=[],lastEnd={},long=[];
let invalid=0,noise=0;
for(const row of rows){
 const valid=activityInterval(row);if(!valid){invalid++;continue}
 const single=await stats([row]);if(!single.devices[row.device_id]){noise++;continue}
 const a=Math.max(start,valid.start,lastEnd[row.device_id]||0),b=Math.min(end,valid.end);
 if(b<=a)continue;lastEnd[row.device_id]=b;
 intervals.push([a,b,row.device_id]);
 if(row.device_id==='phone'&&b-a>=20*60000)long.push({id:row.id,title:row.title,start:time(a),end:time(b),counted:duration(b-a)});
}
const events=intervals.flatMap(([a,b])=>[[a,1],[b,-1]]).sort((a,b)=>a[0]-b[0]);
let count=0,previous=start,union=0,overlap=0;
for(const [at,delta] of events){if(count)union+=at-previous;if(count>1)overlap+=at-previous;count+=delta;previous=at}
const report={day,timezone:'Asia/Shanghai',rawRows:rows.length,screenStates:states.length,invalidRows:invalid,noiseRows:noise,
 devices:Object.fromEntries(Object.entries(data.devices).map(([k,v])=>[k,{milliseconds:v,duration:duration(v)}])),
 total:duration(Object.values(data.devices).reduce((a,b)=>a+b,0)),recordedIntervalUnion:duration(union),recordedCrossDeviceOverlap:duration(overlap),phoneLongRecords:long,
 topPhoneApps:Object.entries(data.appsByDevice.phone||{}).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([title,ms])=>({title,duration:duration(ms)}))};
fs.writeFileSync(new URL(`audit-${day}-summary.json`,import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
