import { request, paused, retryDelay } from './requests'
import { ref, computed, watch } from 'vue'
import { authHeaders, authState } from './useAuth'
import { API_BASE } from '../utils/helpers'
import { collectFingerprint } from '../utils/fingerprint'
const sessionId=ref(''),userName=ref(localStorage.getItem('fl_chat_name')||'访客'),isOnline=ref(false)
const visitors=ref([]),visitorStats=ref({recentVisitors:[],dailyHistory:[]}),profileError=ref('')
const connectionId=crypto.randomUUID()
let fingerprintSubmitted=false
async function submitFingerprint(){
 if(fingerprintSubmitted)return;fingerprintSubmitted=true
 const data=await collectFingerprint();if(!data)return
 try{await api('/api/visitor/fingerprint',data)}catch{fingerprintSubmitted=false}
}
let token=localStorage.getItem('fl_visitor_token')||'',socket,timer,retry,stopped=true,generation=0,lastMessage=0,initialized=false
const headers=()=>({...authHeaders(),'X-Visitor-Token':token})
async function api(path,body) {
 const r=await request(API_BASE+path,{method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!r.ok)throw new Error('请求失败 ('+r.status+')')
 return r.json()
}
let lastStats = 0, failures = 0, statsGeneration = 0
async function fetchVisitorStats(force = true) {
 if (!force && (paused() || Date.now() - lastStats < 30000)) return
 const current=++statsGeneration, auth=authState().authToken.value
 try{const r=await request(API_BASE+'/api/visitor-stats',{headers:authHeaders()});const data=await r.json();if(r.ok&&current===statsGeneration&&auth===authState().authToken.value){visitorStats.value=data;lastStats=Date.now()}}catch{}
}
async function connect() {
 if(paused()){retry=setTimeout(connect,retryDelay(0));return}
 const current=++generation
 try{
  if(!initialized){
   const result=await api('/api/visitor/init',{})
   if(result.token){token=result.token;localStorage.setItem('fl_visitor_token',token)}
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
  socket.onopen=()=>{lastMessage=Date.now();isOnline.value=true;sendHeartbeat();failures=0;profileError.value=''}
  socket.onmessage=e=>{if(current!==generation)return;lastMessage=Date.now();isOnline.value=true;try{const data=JSON.parse(e.data);if(data.type==='snapshot')visitors.value=data.visitors}catch{}}
  socket.onclose=()=>{if(current!==generation)return;isOnline.value=false;visitors.value=visitors.value.map(v=>({...v,state:'unknown'}));if(!stopped)retry=setTimeout(connect,retryDelay(failures++))}
 }catch(e){if(current!==generation)return;profileError.value=e.message;isOnline.value=false;if(!initialized)fetchVisitorStats(false);if(!stopped)retry=setTimeout(connect,retryDelay(failures++))}
}
function sendHeartbeat(){if(socket?.readyState===1)socket.send(JSON.stringify({type:'ping',visible:document.visibilityState==='visible'}))}
function visibility(){if(socket?.readyState===1)socket.send(JSON.stringify({type:'visibility',visible:document.visibilityState==='visible'}))}
function leave(){navigator.sendBeacon(API_BASE+'/api/visitor/leave',new Blob([JSON.stringify({token,connectionId})],{type:'application/json'}));stop()}
function resume(){if(stopped)start()}
function start(){
 if(!stopped)return;stopped=false;collectFingerprint();connect()
 timer=setInterval(()=>{sendHeartbeat();if(Date.now()-lastMessage>3000){isOnline.value=false;visitors.value=visitors.value.map(v=>({...v,state:'unknown'}))}if(Date.now()-lastMessage>10000&&socket?.readyState===1)socket.close()},1000)
 document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);window.addEventListener('pageshow',resume)
}
function stop(){stopped=true;++generation;clearTimeout(retry);clearInterval(timer);socket?.close();document.removeEventListener('visibilitychange',visibility)}
watch(()=>authState().authToken.value,()=>{
 visitors.value=visitors.value.map(({ip,ipv4,...v})=>({...v,members:v.members?.map(({ip,ipv4,...m})=>m)}))
 visitorStats.value={...visitorStats.value,recentVisitors:visitorStats.value.recentVisitors.map(({ip,ipv4,...v})=>v)}
 if(!stopped){++generation;socket?.close();clearTimeout(retry);connect()}lastStats=0
})
async function saveUserName(){try{await api('/api/visitor/profile',{name:userName.value});localStorage.setItem('fl_chat_name',userName.value);profileError.value='';fetchVisitorStats()}catch(e){profileError.value=e.message}}
async function selectPreset(preset){try{await api('/api/visitor/profile',{name:userName.value,preset,usePreset:true});profileError.value='';fetchVisitorStats()}catch(e){profileError.value=e.message}}
async function uploadAvatar(file){
 if(!file)return
 try{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('请选择不超过 5 MB 的 JPEG、PNG 或 WebP 图片')
  const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');canvas.width=128;canvas.height=128
  const size=Math.min(bitmap.width,bitmap.height)
  canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,128,128);bitmap.close()
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob||blob.size>65536)throw new Error('压缩后图片超过 64 KB，请选择更简单的图片')
  const r=await request(API_BASE+'/api/visitor/avatar',{method:'POST',headers:headers(),body:blob})
  if(!r.ok)throw new Error('头像上传失败 ('+r.status+')')
  profileError.value='';fetchVisitorStats()
 }catch(e){profileError.value=e.message}
}
export function useHeartbeat(){return{sessionId,userName,isOnline,visitorStats,profileError,start,stop,sendHeartbeat,fetchVisitorStats,saveUserName,selectPreset,uploadAvatar,
 onlineUserList:computed(()=>visitors.value.map(v=>({...v,sessionId:v.id}))),
 onlineCount:computed(()=>isOnline.value?visitors.value.filter(v=>v.state!=='unknown').length:'—')}}
