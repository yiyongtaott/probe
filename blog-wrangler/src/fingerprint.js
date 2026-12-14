import {STRONG_GROUPS,uniqueFingerprintMatch} from './fingerprint-match.js';
export const fingerprintEnabled=env=>env.FINGERPRINT_MODE==='enabled';
export const fingerprintCollecting=env=>['enabled','diagnostic'].includes(env.FINGERPRINT_MODE)&&!!env.FINGERPRINT_HMAC_KEY;
const AGE=90*86400000;
export function browserContext(ua='') {
 const browser=/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'';
 const platform=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'';
 return {browser,platform};
}
export function validateFingerprint(body) {
 if(!body||body.version!==1||!body.signals||typeof body.signals!=='object')return null;
 const signals={};
 for(const key of STRONG_GROUPS){const v=body.signals[key];if(v!==null&&v!==undefined&&!(typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))return null;signals[key]=v||null}
 const weak=body.environment;
 if(weak!==undefined&&!(typeof weak==='string'&&/^[a-f0-9]{64}$/.test(weak)))return null;
 return {version:1,signals,environment:weak||null};
}
async function protect(env,data){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.FINGERPRINT_HMAC_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const digest=async(value,label)=>value?Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(label+'|'+value))),b=>b.toString(16).padStart(2,'0')).join(''):null;
 const signals={};for(const name of STRONG_GROUPS)signals[name]=await digest(data.signals[name],name);
 return {...data,signals,environment:await digest(data.environment,'environment')};
}
export function requestContext(request){
 const cf=request.cf||{};
 return {...browserContext(request.headers.get('User-Agent')||''),http:cf.httpProtocol||null,tls:cf.tlsVersion||null,asn:cf.asn||null,country:cf.country||null,
  clientHints:(request.headers.get('Sec-CH-UA')||'').slice(0,256)};
}
export async function groupFor(env,id){
 if(!fingerprintEnabled(env))return null;
 return env.DB.prepare('SELECT g.id AS groupId,g.timing AS groupTiming,g.observed_ms AS groupObservedMs,m.legacy_ms AS legacyObservedMs,m.match_status AS matchStatus FROM fingerprint_members m JOIN fingerprint_groups g ON g.id=m.group_id WHERE m.visitor_id=?').bind(id).first();
}
// Called only through the single presence coordinator's concurrency gate.
export async function recordFingerprint(env,id,input,context){
 const now=Date.now(),db=env.DB;
 const claimed=await db.prepare('INSERT INTO fingerprint_throttle(visitor_id,submitted_at) VALUES(?,?) ON CONFLICT(visitor_id) DO UPDATE SET submitted_at=excluded.submitted_at WHERE submitted_at<=? RETURNING visitor_id').bind(id,now,now-60000).first();
 if(!claimed)return {status:429,data:{error:'Please wait before submitting again'}};
 const fingerprint={...await protect(env,input),browser:context.browser,platform:context.platform};
 const existing=await db.prepare('SELECT * FROM fingerprint_members WHERE visitor_id=?').bind(id).first();
 const blocked=await db.prepare('SELECT visitor_id FROM fingerprint_blocks WHERE visitor_id=?').bind(id).first();
 let groupId=existing?.group_id,matchStatus=existing?.match_status||'independent';
 if(!groupId&&!blocked&&fingerprintCollecting(env)&&fingerprint.browser&&fingerprint.platform&&STRONG_GROUPS.filter(k=>fingerprint.signals[k]).length>=3){
  const candidates=blocked?[]:(await db.prepare(`SELECT id,baseline FROM fingerprint_groups WHERE updated_at>? AND
   (canvas=? OR webgl=? OR audio=? OR fonts=?) LIMIT 51`).bind(now-AGE,...STRONG_GROUPS.map(k=>fingerprint.signals[k])).all()).results||[];
  const match=uniqueFingerprintMatch(candidates.map(c=>({...c,fingerprint:JSON.parse(c.baseline)})),fingerprint);
  if(match){groupId=match.id;matchStatus='suspected'}
  else {
   groupId=crypto.randomUUID();
   await db.prepare('INSERT INTO fingerprint_groups(id,anchor_id,baseline,browser,platform,version,canvas,webgl,audio,fonts,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(groupId,id,JSON.stringify(fingerprint),fingerprint.browser,fingerprint.platform,1,...STRONG_GROUPS.map(k=>fingerprint.signals[k]),now,now).run();
  }
  const p=await db.prepare('SELECT observed_ms FROM visitor_profiles WHERE id=?').bind(id).first();
  await db.prepare('INSERT INTO fingerprint_members(visitor_id,group_id,joined_at,legacy_ms,match_status) VALUES(?,?,?,?,?)').bind(id,groupId,now,p.observed_ms,matchStatus).run();
 }else if(groupId&&!blocked){
  // Only the original credential may refresh the fixed reference, never a matched member.
  if(STRONG_GROUPS.filter(k=>fingerprint.signals[k]).length>=3)await db.prepare('UPDATE fingerprint_groups SET baseline=?,browser=?,platform=?,canvas=?,webgl=?,audio=?,fonts=?,updated_at=? WHERE id=? AND anchor_id=?')
   .bind(JSON.stringify(fingerprint),fingerprint.browser,fingerprint.platform,...STRONG_GROUPS.map(k=>fingerprint.signals[k]),now,groupId,id).run();
 }
 await db.batch([
  db.prepare('INSERT INTO fingerprint_observations(visitor_id,observed_at,fingerprint,context) VALUES(?,?,?,?)').bind(id,now,JSON.stringify(fingerprint),JSON.stringify(context)),
  db.prepare('DELETE FROM fingerprint_observations WHERE visitor_id=? AND id NOT IN (SELECT id FROM fingerprint_observations WHERE visitor_id=? ORDER BY observed_at DESC,id DESC LIMIT 3)').bind(id,id)
 ]);
 return {status:200,data:{groupId:fingerprintEnabled(env)?groupId||null:null,matchStatus:fingerprintEnabled(env)?matchStatus:'diagnostic'}};
}
export async function splitFingerprint(env,id){
 const old=await env.DB.prepare('SELECT group_id FROM fingerprint_members WHERE visitor_id=?').bind(id).first();
 if(!old)return false;
 await env.DB.batch([
  env.DB.prepare('INSERT OR IGNORE INTO fingerprint_blocks(visitor_id,created_at) VALUES(?,?)').bind(id,Date.now()),
  env.DB.prepare('DELETE FROM fingerprint_members WHERE visitor_id=?').bind(id),
  // A removed anchor cannot attract new members or refresh the old group's reference.
  env.DB.prepare('UPDATE fingerprint_groups SET updated_at=0 WHERE id=? AND anchor_id=?').bind(old.group_id,id)
 ]);
 return true;
}
export async function cleanupFingerprints(env){
 if(!fingerprintCollecting(env))return;
 await env.DB.batch([
  env.DB.prepare('DELETE FROM fingerprint_observations WHERE observed_at<?').bind(Date.now()-AGE),
  env.DB.prepare('DELETE FROM fingerprint_throttle WHERE submitted_at<?').bind(Date.now()-AGE),
  env.DB.prepare("UPDATE fingerprint_groups SET baseline='{}',canvas=NULL,webgl=NULL,audio=NULL,fonts=NULL WHERE updated_at<?").bind(Date.now()-AGE)
 ]);
}
