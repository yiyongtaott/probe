import { gameMap, snapshot } from './theme'
import { request, paused, retryDelay } from './requests'
import { ref, computed, watch } from 'vue'
import { authHeaders, authState } from './useAuth'
import { API_BASE } from '../utils/helpers'
import { collectFingerprint } from '../utils/fingerprint'
import { getWebRtcPublicIps } from '../utils/webrtcLeak'
import { getDnsResolvers } from '../utils/dnsLeak'
const sessionId=ref(''),userName=ref(gameMap ? '访客' : localStorage.getItem('fl_chat_name')||'访客'),isOnline=ref(false)
const visitors=ref([]),visitorStats=ref(snapshot?.['/api/visitor-stats'] || {recentVisitors:[],dailyHistory:[]}),profileError=ref('')
const connectionId=crypto.randomUUID()
let fingerprintSubmitted=false
function coolingDown() {
  const age=Date.now()-Number(localStorage.getItem('fl_visitor_last_submit'))
  return token && age>=0 && age<60000
}
async function submitFingerprint(){
 if(fingerprintSubmitted || coolingDown())return
 fingerprintSubmitted=true
 const data=await collectFingerprint();if(!data)return
 if(coolingDown())return
 try {
   await api('/api/visitor/fingerprint',data)
   localStorage.setItem('fl_visitor_last_submit',String(Date.now()))
 } catch (e) {
   if(e.status===429) localStorage.setItem('fl_visitor_last_submit',String(Date.now()))
   else fingerprintSubmitted=false
 }
}
let token=gameMap ? '' : localStorage.getItem('fl_visitor_token')||'',socket,timer,retry,stopped=true,generation=0,lastMessage=0,initialized=false
const headers=()=>({...authHeaders(),'X-Visitor-Token':token})
async function api(path,body) {
 const r=await request(API_BASE+path,{method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!r.ok)throw Object.assign(new Error('Request failed'),{status:r.status})
 return r.json()
}
const statsLoading=ref(false), statsError=ref(false), profileBusy=ref(false)
let lastStats = 0, failures = 0, statsGeneration = 0
async function fetchVisitorStats(force = true) {
 if(gameMap) return
 if (!force && (paused() || Date.now() - lastStats < 30000)) return
 const current=++statsGeneration, auth=authState().authToken.value
 statsLoading.value=true
 statsError.value=false
 try {
   const r=await request(API_BASE+'/api/visitor-stats',{headers:authHeaders()})
   if(!r.ok) throw new Error()
   const data=await r.json()
   if(current===statsGeneration && auth===authState().authToken.value) {
     visitorStats.value=data
     lastStats=Date.now()
   }
 } catch {
   if(current===statsGeneration)statsError.value=true
 } finally {
   if(current===statsGeneration)statsLoading.value=false
 }
}
async function connect() {
 if(paused()){retry=setTimeout(connect,retryDelay(0));return}
  const current=++generation
  try{
   if(!initialized){
    const [leak,dns]=await Promise.all([
      getWebRtcPublicIps().catch(()=>({ips:[]})),
      getDnsResolvers().catch(()=>({resolvers:[]})),
    ])
    const result=await api('/api/visitor/init',{webrtcIps:leak.ips||[],dnsIps:dns.resolvers||[]})
   if(result.token){
     token=result.token
     localStorage.setItem('fl_visitor_token',token)
     localStorage.removeItem('fl_visitor_last_submit')
   }
   sessionId.value=result.profile.id
   if(result.token&&userName.value!=='访客')await api('/api/visitor/profile',{name:userName.value})
   else userName.value=result.profile.name
   initialized=true
  }
  if(stopped||current!==generation)return
  const fingerprint=submitFingerprint()
  const ticketRequest=api('/api/visitor/ticket',{connectionId})
  Promise.allSettled([fingerprint,ticketRequest]).then(()=>{
   if(!stopped&&current===generation)fetchVisitorStats(false)
  })
  const {ticket}=await ticketRequest
  if(stopped||current!==generation)return
  const url=new URL('/api/presence',API_BASE);url.protocol=url.protocol==='https:'?'wss:':'ws:';url.searchParams.set('ticket',ticket)
  socket=new WebSocket(url)
  socket.onopen=()=>{lastMessage=Date.now();isOnline.value=true;sendHeartbeat();failures=0}
  socket.onmessage=e=>{if(current!==generation)return;lastMessage=Date.now();isOnline.value=true;try{const data=JSON.parse(e.data);if(data.type==='snapshot')visitors.value=data.visitors}catch{}}
  socket.onclose=()=>{if(current!==generation)return;isOnline.value=false;visitors.value=visitors.value.map(v=>({...v,state:'unknown'}));if(!stopped)retry=setTimeout(connect,retryDelay(failures++))}
 }catch(e){if(current!==generation)return;isOnline.value=false;if(!initialized)fetchVisitorStats(false);if(!stopped)retry=setTimeout(connect,retryDelay(failures++))}
}
function sendHeartbeat(){if(socket?.readyState===1)socket.send(JSON.stringify({type:'ping',visible:document.visibilityState==='visible'}))}
function visibility(){if(socket?.readyState===1)socket.send(JSON.stringify({type:'visibility',visible:document.visibilityState==='visible'}))}
function leave(){navigator.sendBeacon(API_BASE+'/api/visitor/leave',new Blob([JSON.stringify({token,connectionId})],{type:'application/json'}));stop()}
function resume(){if(stopped)start()}
function start(){
 if(gameMap)return
 if(!stopped)return
 stopped=false
 if(!coolingDown())collectFingerprint()
 connect()
 timer=setInterval(()=>{sendHeartbeat();if(Date.now()-lastMessage>3000){isOnline.value=false;visitors.value=visitors.value.map(v=>({...v,state:'unknown'}))}if(Date.now()-lastMessage>10000&&socket?.readyState===1)socket.close()},1000)
 document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);window.addEventListener('pageshow',resume)
}
function stop(){stopped=true;++generation;clearTimeout(retry);clearInterval(timer);socket?.close();document.removeEventListener('visibilitychange',visibility)}
watch(()=>authState().authToken.value,()=>{
 visitors.value=visitors.value.map(({ip,ipv4,...v})=>({...v,members:v.members?.map(({ip,ipv4,...m})=>m)}))
 visitorStats.value={...visitorStats.value,recentVisitors:visitorStats.value.recentVisitors.map(({ip,ipv4,...v})=>v)}
 if(!stopped){++generation;socket?.close();clearTimeout(retry);connect()}lastStats=0
})
async function updateProfile(action) {
 if(profileBusy.value)return false
 profileBusy.value=true
 profileError.value=''
 try {
   await action()
   fetchVisitorStats()
   return true
 } catch (e) {
   profileError.value=e instanceof ProfileIssue ? e.message : '保存失败，请稍后再试。'
   return false
 } finally {
   profileBusy.value=false
 }
}

class ProfileIssue extends Error {}
function saveUserName(name) {
 return updateProfile(async () => {
   const next=name.trim() || '访客'
   await api('/api/visitor/profile',{name:next})
   userName.value=next
   localStorage.setItem('fl_chat_name',next)
 })
}
function selectPreset(preset) {
 return updateProfile(() => api('/api/visitor/profile',{name:userName.value,preset,usePreset:true}))
}
function uploadAvatar(file) {
 if(!file)return false
 return updateProfile(async () => {
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)
     throw new ProfileIssue('请选择不超过 5 MB 的 JPEG、PNG 或 WebP 图片。')
   const bitmap=await createImageBitmap(file).catch(() => { throw new ProfileIssue('无法读取这张图片。') })
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=128
   const size=Math.min(bitmap.width,bitmap.height)
   canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,128,128)
   bitmap.close()
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
   if(!blob||blob.size>65536)throw new ProfileIssue('图片内容过于复杂，请换一张图片。')
   const r=await request(API_BASE+'/api/visitor/avatar',{method:'POST',headers:headers(),body:blob})
   if(r.status===429)throw new ProfileIssue('请在 5 秒后重新上传。')
   if(!r.ok)throw new ProfileIssue('头像上传失败，请稍后再试。')
 })
}
export function useHeartbeat(){return{sessionId,userName,isOnline,visitorStats,profileError,profileBusy,statsLoading,statsError,start,stop,sendHeartbeat,fetchVisitorStats,saveUserName,selectPreset,uploadAvatar,
 onlineUserList:computed(()=>visitors.value.map(v=>({...v,sessionId:v.id}))),
 onlineCount:computed(()=>isOnline.value?visitors.value.filter(v=>v.state!=='unknown').length:'—')}}
