import {recordFingerprint,splitFingerprint,groupFor,fingerprintEnabled} from './fingerprint.js';
function restoreTime(raw,now){
  const t=JSON.parse(raw||'null')||{fg:0,bg:0,at:0};
  if(!t.at||now-t.at>30000){t.visitFg=0;t.visitBg=0;}
  return t;
}
// One coordinator owns all connections. Public snapshots never contain IP addresses.
export class PresenceRoom {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.clients = new Map(); this.pending = new Map();
    this.visits=new Map();
    this.lastFlush = Date.now();
    this.groupPending=new Map();this.groupTotals=new Map();
    this.ctx.blockConcurrencyWhile(async()=>{ if(await this.ctx.storage.get('checkpoint'))await this.flush(); });
  }
  timeFor(c,now){
    const grouped=c.groupId&&fingerprintEnabled(this.env);
    const key=grouped?'g:'+c.groupId:c.id;
    if(!this.visits.has(key))this.visits.set(key,restoreTime(grouped?c.groupTiming:c.timing,now));
    return this.visits.get(key);
  }
  async fetch(request) {
    const url = new URL(request.url);
    if(url.pathname==='/fingerprint'||url.pathname==='/fingerprint/split') {
      const body=await request.json();
      return this.ctx.blockConcurrencyWhile(async()=>{
        await this.flush();
        const result=url.pathname.endsWith('/split')
          ? {status:200,data:{success:await splitFingerprint(this.env,body.id)}}
          : await recordFingerprint(this.env,body.id,body.input,body.context);
        const group=await groupFor(this.env,body.id);
        for(const c of this.clients.values())if(c.id===body.id){delete c.groupId;delete c.groupObservedMs;delete c.legacyObservedMs;Object.assign(c,group||{})}
        if(group&&!this.groupTotals.has(group.groupId))this.groupTotals.set(group.groupId,group.groupObservedMs);
        this.broadcast();
        return Response.json(result.data,{status:result.status,headers:{'Cache-Control':'private, no-store'}});
      });
    }
    if (url.pathname === '/revoke') {
      const { token } = await request.json();
      for (const c of this.clients.values()) if (c.authToken === token) { c.authUntil = 0; c.authToken = ''; }
      this.broadcast(); return new Response('OK');
    }
    if (url.pathname === '/leave') {
      const { visitorId, connectionId } = await request.json();
      for (const [ws, c] of this.clients) if (c.id === visitorId && c.connectionId === connectionId) { this.clients.delete(ws); ws.close(1000, 'left'); }
      this.broadcast(); await this.flush(); return new Response('OK');
    }
    if (url.pathname === '/profile') {
      const profile = await request.json();
      for (const c of this.clients.values()) if (c.id === profile.id) Object.assign(c, profile);
      this.broadcast(); return new Response('OK');
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket required', {status:426});
    const pair = new WebSocketPair(); const client = pair[0], server = pair[1]; server.accept();
    const c = JSON.parse(decodeURIComponent(request.headers.get('X-Visitor')));
    if(c.groupId&&!this.groupTotals.has(c.groupId))this.groupTotals.set(c.groupId,c.groupObservedMs||0);
    for (const existing of this.clients.values()) if (existing.id === c.id) { c.observed_ms=existing.observed_ms; break; }
    c.lastSeen = Date.now();
    this.timeFor(c,c.lastSeen);
    c.state = 'unknown'; c.confirmed = c.lastSeen;
    this.clients.set(server,c);
    server.addEventListener('message', e => {
      try {
        if (typeof e.data !== 'string' || e.data.length > 2048) return;
        const m = JSON.parse(e.data);
        if (m.type === 'ping' || m.type === 'visibility') {
          c.lastSeen = Date.now(); c.state = m.visible ? 'foreground' : 'background';
          server.send(JSON.stringify({type:'pong',at:c.lastSeen}));
          if (m.type === 'visibility') this.broadcast();
        }
      } catch { server.close(1003,'Invalid message'); }
    });
    const close = () => { this.clients.delete(server); this.broadcast(); };
    server.addEventListener('close',close); server.addEventListener('error',close);
    if (!this.timer) { this.lastTick=Date.now(); this.timer = setInterval(() => this.tick(),1000); }
    this.broadcast();
    return new Response(null,{status:101,webSocket:client});
  }
  snapshot() {
    const now=Date.now(), byId=new Map(),owners=new Map();
    for(const c of this.clients.values()) {
      if(!c.groupId||!c.account_display)continue;
      if(!owners.has(c.groupId))owners.set(c.groupId,c.account_display);
      else if(owners.get(c.groupId)!==c.account_display)owners.set(c.groupId,null);
    }
    for (const c of this.clients.values()) {
      const state=now-c.lastSeen>3000?'unknown':c.state;
      const groupId=fingerprintEnabled(this.env)?c.groupId:null,key=c.account_display||owners.get(groupId)||groupId||c.id;
      const old=byId.get(key);
      const member={id:c.id,userName:c.name,avatarVersion:c.avatar_version,preset:c.preset,lastSeen:c.lastSeen,ip:c.ip,ipv4:c.ip?.includes(':')?c.last_ipv4:null,times:this.timeFor(c,now),
        observedMs:c.observed_ms+(this.pending.get(c.id)||0),legacyObservedMs:c.legacyObservedMs||0};
      if (!old) byId.set(key,{...member,groupId,matchStatus:groupId?'suspected':'independent',
        groupObservedMs:groupId?(this.groupTotals.get(groupId)||0)+(this.groupPending.get(groupId)||0):null,members:[member],state});
      else {
        if(!old.members.some(m=>m.id===c.id))old.members.push(member);
        const custom=v=>Number(v.userName!=='访客'||!!v.avatarVersion||!!v.preset);
        if(custom(member)>custom(old)||(custom(member)===custom(old)&&c.lastSeen>=old.lastSeen)) {
          Object.assign(old,member,{groupId,groupObservedMs:groupId?(this.groupTotals.get(groupId)||0)+(this.groupPending.get(groupId)||0):null});
        }
        if (state==='foreground' || (state==='background' && old.state==='unknown')) old.state=state;
      }
    }
    return [...byId.values()];
  }
  broadcast() {
    const visitors=this.snapshot();
    for (const [ws,c] of this.clients) {
      try {
        // Expired account sessions immediately lose IP access.
        const privileged=c.authUntil>Date.now();
        ws.send(JSON.stringify({type:'snapshot',visitors:visitors.map(v=> { const row={...v,isSelf:v.members.some(m=>m.id===c.id)};row.members=v.members.map(m=>{const item={...m};if(!privileged){delete item.ip;delete item.ipv4;}return item});if(!privileged){delete row.ip;delete row.ipv4;} return row; })}));
      } catch { this.clients.delete(ws); }
    }
  }
  async tick() {
    const now=Date.now();
    const foreground=new Set();
    const active=new Set();
    const activeGroups=new Set();
    for (const [ws,c] of this.clients) {
      if(c.state==='unknown'&&now-c.lastSeen<=3000)continue;
      if (now-c.lastSeen<=3000) {
        active.add(c.id);
        if(!this.visits.has(c.id))this.visits.set(c.id,restoreTime(c.timing,now));
        this.timeFor(c,now);
        if(c.state==='foreground'){
          foreground.add(c.id);
          if(c.groupId)foreground.add('g:'+c.groupId);
        }
      }
      if(now-c.lastSeen<=3000&&c.groupId&&fingerprintEnabled(this.env))activeGroups.add(c.groupId);
      if (now-c.lastSeen>60000) { this.clients.delete(ws); try { ws.close(1001,'Inactive connection'); } catch {} }
    }
    const delta=Math.min(1000,now-(this.lastTick||now));
    for(const key of [...active,...Array.from(activeGroups,id=>'g:'+id)]){
      const t=this.visits.get(key);
      if(now-t.at>30000){t.visitFg=0;t.visitBg=0;}
      const fg=foreground.has(key);
      t[fg?'fg':'bg']+=delta;
      t[fg?'visitFg':'visitBg']+=delta;
      t.at=now;
    }
    for(const id of active) this.pending.set(id,(this.pending.get(id)||0)+Math.min(1000,now-(this.lastTick||now)));
    for(const id of activeGroups)this.groupPending.set(id,(this.groupPending.get(id)||0)+Math.min(1000,now-(this.lastTick||now)));
    this.lastTick=now; this.broadcast();
    if(now-this.lastFlush>=15000 && !this.flushing) await this.flush();
    if(!this.clients.size) { clearInterval(this.timer); this.timer=null; await this.flush(); }
  }
  async flush() {
    if(this.flushing) return; this.flushing=true;
    try {
      const apply=async checkpoint=>{
        const statements=checkpoint.increments.map(([id,ms,timing])=>this.env.DB.prepare(
          'UPDATE visitor_profiles SET timing=COALESCE(?,timing),observed_ms=observed_ms+?,last_seen=?,checkpoint=? WHERE id=? AND checkpoint<? RETURNING id,observed_ms'
        ).bind(timing??null,ms,checkpoint.sequence,checkpoint.sequence,id,checkpoint.sequence));
        for(const [id,ms,timing] of checkpoint.groups||[])statements.push(this.env.DB.prepare('UPDATE fingerprint_groups SET timing=COALESCE(?,timing),observed_ms=observed_ms+?,checkpoint=? WHERE id=? AND checkpoint<? RETURNING id,observed_ms').bind(timing??null,ms,checkpoint.sequence,id,checkpoint.sequence));
        const batches=statements.length?await this.env.DB.batch(statements):[];
        for(const [index,batch] of batches.entries()){
          const row=batch.results?.[0];
          if(!row)continue;
          if(index>=checkpoint.increments.length)this.groupTotals.set(row.id,row.observed_ms);
          else for(const c of this.clients.values())if(c.id===row.id)c.observed_ms=row.observed_ms;
        }
        await this.ctx.storage.delete('checkpoint');
      };
      const old=await this.ctx.storage.get('checkpoint');
      if(old)await apply(old);
      const increments=[...this.pending].filter(([,ms])=>ms>0).map(([id,ms])=>[id,ms,JSON.stringify(this.visits.get(id))]);
      const groups=[...this.groupPending].filter(([,ms])=>ms>0).map(([id,ms])=>[id,ms,JSON.stringify(this.visits.get('g:'+id))]);
      if(increments.length||groups.length){
        const checkpoint={sequence:Math.max(Date.now(),(old?.sequence||0)+1),increments,groups};
        await this.ctx.storage.put('checkpoint',checkpoint);
        for(const [id,ms] of increments)this.pending.set(id,(this.pending.get(id)||0)-ms);
        for(const [id,ms] of groups)this.groupPending.set(id,(this.groupPending.get(id)||0)-ms);
        await apply(checkpoint);
      }
      for(const [key,t] of this.visits)if(Date.now()-t.at>60000)this.visits.delete(key);
      this.lastFlush=Date.now();
    } catch {
      // The durable checkpoint is retried on the next flush.
    } finally { this.flushing=false; }
  }
}
