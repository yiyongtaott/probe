import {fingerprintEnabled,fingerprintCollecting,validateFingerprint,requestContext,groupFor} from './fingerprint.js';
import {isIPv4} from 'node:net';
import {notifyVisit,VISIT_NOTIFY_COOLDOWN_MS} from './email.js';
import {normalizePublicIps} from './geo.js';
function sourceAddress(request) {
  const ip=request.headers.get('CF-Connecting-IP')||'';
  return {ip,ipv4:isIPv4(ip)&&Number(ip.split('.')[0])<224?ip:null};
}
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const tokenFrom=request=>request.headers.get('X-Visitor-Token')||'';
export async function visitorProfile(request,env) {
  const token=tokenFrom(request);
  if(!/^[a-f0-9]{64}$/.test(token)) return null;
  return env.DB.prepare('SELECT * FROM visitor_profiles WHERE token_hash=?').bind(await hash(token)).first();
}
export async function visitorRoute(request,env,url,authUser,ctx) {
  const path=url.pathname;
  const room=()=>env.PRESENCE.get(env.PRESENCE.idFromName('dashboard'));
  if(path==='/api/visitor/fingerprint' && request.method==='POST') {
    const p=await visitorProfile(request,env);if(!p)return json({error:'Unauthorized'},401);
    if(!fingerprintCollecting(env))return json({groupId:null,matchStatus:'disabled'});
    const raw=await request.text();if(new TextEncoder().encode(raw).length>4096)return json({error:'Payload too large'},413);
    let body;try{body=validateFingerprint(JSON.parse(raw))}catch{}
    if(!body)return json({error:'Invalid fingerprint'},400);
    return room().fetch('https://presence/fingerprint',{method:'POST',body:JSON.stringify({id:p.id,input:body,context:requestContext(request)})});
  }
  if(path==='/api/visitor/fingerprint/split' && request.method==='POST') {
    if(!await authUser(env,request))return json({error:'Unauthorized'},401);
    const body=await request.json();if(typeof body.visitorId!=='string'||body.visitorId.length>80)return json({error:'Invalid visitor'},400);
    return room().fetch('https://presence/fingerprint/split',{method:'POST',body:JSON.stringify({id:body.visitorId})});
  }
  if(path==='/api/visitor/fingerprint/details' && request.method==='GET') {
    if(!await authUser(env,request))return json({error:'Unauthorized'},401);
    const id=url.searchParams.get('groupId')||'';if(id.length>80)return json({error:'Invalid group'},400);
    const members=(await env.DB.prepare(`SELECT p.id,p.name,p.last_ip,p.observed_ms,m.legacy_ms,m.match_status,m.joined_at,
      (SELECT context FROM fingerprint_observations o WHERE o.visitor_id=p.id ORDER BY observed_at DESC LIMIT 1) AS context
      FROM fingerprint_members m JOIN visitor_profiles p ON p.id=m.visitor_id WHERE m.group_id=? ORDER BY p.last_seen DESC LIMIT 100`).bind(id).all()).results||[];
    return json({members,ruleVersion:1,basis:'Same browser/platform; at least three matching strong groups; no strong conflict; unique reference'});
  }
  if(path==='/api/visitor/init' && request.method==='POST') {
    let profile=await visitorProfile(request,env), token;
    const now=Date.now(),{ip,ipv4}=sourceAddress(request);
    const body=await request.json().catch(()=>({}));
    const webrtcIps=normalizePublicIps(body?.webrtcIps,2);
    const dnsIps=normalizePublicIps(body?.dnsIps,2);
    const isNew=!profile,visitorId=profile?.id||crypto.randomUUID();
    if(!profile) {
      token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
      await env.DB.prepare('INSERT INTO visitor_profiles(id,token_hash,name,first_seen,last_seen,last_ip,last_ipv4) VALUES(?,?,?,?,?,?,?)')
        .bind(visitorId,await hash(token),'访客',now,now,ip,ipv4).run();
      profile={id:visitorId,name:'访客',preset:0,avatar_version:0,observed_ms:0};
    } else await env.DB.prepare('UPDATE visitor_profiles SET last_seen=?,last_ip=?,last_ipv4=COALESCE(?,last_ipv4) WHERE id=?').bind(now,ip,ipv4,profile.id).run();
    const notify=isNew||now-Number(profile.last_seen||0)>=VISIT_NOTIFY_COOLDOWN_MS;
    if(notify){
      const job=notifyVisit(env,{visitorId:profile.id,visitorName:profile.name,ip,webrtcIps,dnsIps,userAgent:request.headers.get('User-Agent')||'',referrer:request.headers.get('Referer')||'',cf:request.cf||{}}).catch(()=>{});
      if(ctx?.waitUntil)ctx.waitUntil(job);else void job;
    }
    return json({token,profile:{id:profile.id,name:profile.name,preset:profile.preset,avatarVersion:profile.avatar_version,observedMs:profile.observed_ms}});
  }
  if(path==='/api/presence' && request.method==='GET') {
    // Browser WebSockets cannot set headers. A short-lived, single-use ticket carries identity.
    const ticket=url.searchParams.get('ticket');
    if(!ticket || !/^[a-f0-9]{64}$/.test(ticket)) return json({error:'Invalid ticket'},401);
    const record=await env.DB.prepare('DELETE FROM presence_tickets WHERE ticket=? AND expires_at>? RETURNING *').bind(ticket,Date.now()).first();
    if(!record) return json({error:'Expired ticket'},401);
    const profile=await env.DB.prepare('SELECT id,name,preset,avatar_version,observed_ms,account_display,timing,checkpoint,last_ipv4,last_ip FROM visitor_profiles WHERE id=?').bind(record.visitor_id).first();
    if(!profile) return json({error:'Unknown visitor'},401);
    const {ip,ipv4}=sourceAddress(request);
    if(ip && ip!==profile.last_ip) {
      await env.DB.prepare('UPDATE visitor_profiles SET last_ip=?,last_ipv4=COALESCE(?,last_ipv4) WHERE id=?')
        .bind(ip,ipv4,profile.id).run();
    }
    const headers=new Headers(request.headers);
    headers.set('X-Visitor',encodeURIComponent(JSON.stringify({...profile,...await groupFor(env,profile.id),connectionId:record.connection_id,ip,authUntil:record.auth_until,authToken:record.auth_token||''})));
    return room().fetch(new Request('https://presence/connect',{headers}));
  }
  if(path==='/api/visitor/leave' && request.method==='POST') {
    const body=await request.json();
    const headers=new Headers(request.headers); headers.set('X-Visitor-Token',String(body.token||''));
    const p=await visitorProfile(new Request(request.url,{headers}),env);
    if(!p) return json({error:'Unauthorized'},401);
    return room().fetch('https://presence/leave',{method:'POST',body:JSON.stringify({visitorId:p.id,connectionId:body.connectionId})});
  }
  if(path==='/api/visitor/ticket' && request.method==='POST') {
    const p=await visitorProfile(request,env); if(!p) return json({error:'Unauthorized'},401);
    const body=await request.json();
    const connectionId=String(body.connectionId||'').slice(0,80);
    if(!/^[a-zA-Z0-9_-]{10,80}$/.test(connectionId)) return json({error:'Invalid connection'},400);
    const account=await authUser(env,request);
    // Only a verified session may establish an account display identity.
    const display=account ? await hash('display:'+account) : null;
    if((p.account_display||null)!==display) {
      await env.DB.prepare('UPDATE visitor_profiles SET account_display=? WHERE id=?').bind(display,p.id).run();
      await room().fetch('https://presence/profile',{method:'POST',body:JSON.stringify({id:p.id,account_display:display})});
    }
    const bearer=(request.headers.get('Authorization')||'').slice(7);
    const session=env.session;
    const ticket=await hash(crypto.randomUUID()+crypto.randomUUID());
    await env.DB.batch([
      env.DB.prepare('DELETE FROM presence_tickets WHERE expires_at<?').bind(Date.now()),
      env.DB.prepare('INSERT INTO presence_tickets(ticket,visitor_id,connection_id,auth_until,expires_at,auth_token) VALUES(?,?,?,?,?,?)').bind(ticket,p.id,connectionId,session?.expires_at||0,Date.now()+30000,account?bearer:'')
    ]);
    return json({ticket});
  }
  if(path==='/api/visitor/profile' && request.method==='POST') {
    const p=await visitorProfile(request,env); if(!p) return json({error:'Unauthorized'},401);
    const body=await request.json(); const name=String(body.name||'访客').trim().slice(0,40)||'访客';
    const preset=Number.isInteger(body.preset)&&body.preset>=0&&body.preset<8?body.preset:p.preset;
    const remove=body.usePreset===true;
    await env.DB.prepare('UPDATE visitor_profiles SET name=?,preset=?,avatar=CASE WHEN ? THEN NULL ELSE avatar END,avatar_version=avatar_version+? WHERE id=?')
      .bind(name,preset,remove?1:0,remove?1:0,p.id).run();
    await room().fetch('https://presence/profile',{method:'POST',body:JSON.stringify({id:p.id,name,preset,avatar_version:p.avatar_version+(remove?1:0)})});
    return json({success:true});
  }
  if(path==='/api/visitor/avatar' && request.method==='POST') {
    const p=await visitorProfile(request,env); if(!p) return json({error:'Unauthorized'},401);
    if(Number(request.headers.get('Content-Length'))>65536) return json({error:'Image too large'},413);
    if(Date.now()-p.avatar_version<5000) return json({error:'Please wait before uploading again'},429);
    const bytes=new Uint8Array(await request.arrayBuffer());
    // The browser converts all uploads to a small PNG. Check signature, IHDR dimensions and IEND.
    if(bytes.length<45 || bytes.length>65536) return json({error:'Invalid image size'},400);
    const signature=[137,80,78,71,13,10,26,10];
    const view=new DataView(bytes.buffer);
    if(signature.some((v,i)=>bytes[i]!==v) || view.getUint32(8)!==13 || view.getUint32(12)!==0x49484452 ||
       view.getUint32(16)!==128 || view.getUint32(20)!==128 || view.getUint32(bytes.length-8)!==0x49454e44)
      return json({error:'Expected a 128 × 128 PNG'},400);
    const version=Date.now();
    await env.DB.prepare('UPDATE visitor_profiles SET avatar=?,avatar_type=?,avatar_version=? WHERE id=?').bind(bytes.buffer,'image/png',version,p.id).run();
    await room().fetch('https://presence/profile',{method:'POST',body:JSON.stringify({id:p.id,avatar_version:version})});
    return json({version});
  }
  if(path.startsWith('/api/visitor/avatar/') && request.method==='GET') {
    const id=path.split('/').pop();
    const p=await env.DB.prepare('SELECT avatar FROM visitor_profiles WHERE id=?').bind(id).first();
    if(!p?.avatar) return new Response(null,{status:404});
    const image=p.avatar instanceof ArrayBuffer?p.avatar:new Uint8Array(p.avatar);
    return new Response(image,{headers:{'Content-Type':'image/png','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300'}});
  }
  return null;
}

export async function visitorStats(request,env,authUser) {
  const authed=!!(await authUser(env,request)),now=Date.now();
  const enabled=fingerprintEnabled(env);
  // Only bridge a browser to an account when there is one unambiguous signed-in member.
  const owners=enabled?`WITH owners AS (
    SELECT f.group_id,MIN(a.account_display) AS owner FROM visitor_profiles a
    JOIN fingerprint_members f ON f.visitor_id=a.id WHERE a.account_display IS NOT NULL
    GROUP BY f.group_id HAVING COUNT(DISTINCT a.account_display)=1)`:'';
  const identity=enabled?'COALESCE(p.account_display,o.owner,m.group_id,p.id)':'COALESCE(p.account_display,p.id)';
  const join=enabled?'LEFT JOIN fingerprint_members m ON m.visitor_id=p.id LEFT JOIN owners o ON o.group_id=m.group_id':'';
  const rows=(await env.DB.prepare(`${owners?owners+",":"WITH"} ranked AS (
    SELECT p.id,p.name,p.preset,p.avatar_version,p.first_seen,p.last_seen,p.last_ip,p.last_ipv4,p.timing,p.observed_ms,
      ${enabled?'m.group_id,g.timing AS group_timing,g.observed_ms':'NULL,NULL AS group_timing,NULL'} AS group_ms,
      MAX(p.last_seen) OVER(PARTITION BY ${identity}) AS latest,
      ROW_NUMBER() OVER(PARTITION BY ${identity} ORDER BY
        (p.name<>'访客' OR p.avatar_version>0 OR p.preset<>0) DESC,(p.account_display IS NOT NULL) DESC,p.last_seen DESC,p.id) AS rank
    FROM visitor_profiles p ${join} ${enabled?'LEFT JOIN fingerprint_groups g ON g.id=m.group_id':''}
    WHERE p.last_seen>? AND (p.account_display IS NOT NULL OR ${enabled?'m.group_id IS NOT NULL OR':''}
      p.observed_ms>=10000 OR p.name<>'访客' OR p.avatar_version>0 OR p.preset<>0))
    SELECT * FROM ranked WHERE rank=1 ORDER BY latest DESC LIMIT 20`).bind(now-86400000).all()).results||[];
  const totals=await env.DB.prepare(`${owners} SELECT COUNT(DISTINCT ${identity}) AS total,
    COUNT(DISTINCT CASE WHEN p.last_seen>? THEN ${identity} END) AS today
    FROM visitor_profiles p ${join}`).bind(Math.floor((now+28800000)/86400000)*86400000-28800000).first();
  return json({totalVisitors:totals.total,todayVisitors:totals.today,totalVisits:null,todayVisits:null,dailyHistory:[],
    recentVisitors:rows.map(r=>({hash:r.id,groupId:r.group_id||null,userName:r.name,preset:r.preset,avatarVersion:r.avatar_version,
      firstSeen:r.first_seen,lastSeen:r.latest,times:JSON.parse(r.group_timing||r.timing||"null"),observedMs:r.observed_ms,groupObservedMs:r.group_ms,...(authed?{ip:r.last_ip,ipv4:r.last_ip?.includes(':')?r.last_ipv4:null}:{})}))});
}
