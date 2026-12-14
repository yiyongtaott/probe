<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useHeartbeat } from '../composables/useHeartbeat'
import VisitorAvatar from './VisitorAvatar.vue'
const hb=useHeartbeat()
const {onlineCount,onlineUserList,sessionId,visitorStats,userName,profileError}=hb
const now=ref(Date.now())
let timer
onMounted(()=>timer=setInterval(()=>{now.value=Date.now()},1000))
onBeforeUnmount(()=>clearInterval(timer))
const clock=ms=>{const s=Math.max(0,Math.floor((ms||0)/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')}
const states={foreground:'前台',background:'后台',unknown:'状态未知'}
const labels={fg:'累计前台观察',bg:'累计后台观察',visitFg:'本次前台观察',visitBg:'本次后台观察'}
const recent=computed(()=>visitorStats.value.recentVisitors.map(v=>{
 const live=onlineUserList.value.find(u=>u.id===v.hash||u.members?.some(m=>m.id===v.hash)||(v.groupId&&u.groupId===v.groupId))
 return {...v,...live,elapsed:live&&live.state!=='unknown'?0:now.value-v.lastSeen}
}))
</script>
<template>
<section class="terminal-card rounded-2xl p-6 mb-8">
 <div class="flex flex-wrap gap-4 mb-5 text-sm"><span>累计访客 {{visitorStats.totalVisitors??"—"}}</span><span>今日访客 {{visitorStats.todayVisitors??"—"}}</span><span>在线访客 {{onlineCount}}</span></div>
 <details class="mb-5 text-sm">
  <summary class="cursor-pointer text-cyan-300">我的昵称与头像</summary>
  <div class="flex flex-wrap gap-2 mt-3 items-center">
   <input v-model="userName" maxlength="40" aria-label="昵称" class="bg-slate-900 border border-slate-600 rounded px-2 py-1" />
   <button @click="hb.saveUserName()" class="px-3 py-1 border rounded">保存昵称</button>
   <label class="px-3 py-1 border rounded cursor-pointer">上传头像<input class="hidden" type="file" accept="image/png,image/jpeg,image/webp" @change="hb.uploadAvatar($event.target.files[0]);$event.target.value=''" /></label>
  </div>
  <div class="flex flex-wrap gap-2 mt-3"><button v-for="(icon,i) in ['🌙','🌸','🦊','🐱','🌊','⭐','🍀','🪐']" :key="i" @click="hb.selectPreset(i)" :aria-label="'选择头像 '+(i+1)" class="text-2xl p-2 rounded-full border border-slate-600 hover:bg-slate-700">{{icon}}</button></div>
  <p class="text-xs text-slate-400 mt-2">支持 JPEG、PNG、WebP，最大 5 MB，上传时裁剪为正方形。</p>
 </details>
 <p v-if="profileError" role="alert" class="text-rose-400 text-xs mb-3">{{profileError}}</p>
 <h3 class="text-sm font-bold mb-2">在线访客</h3>
 <p v-if="!onlineUserList.length" class="text-xs text-slate-500">{{hb.isOnline.value?'暂无在线访客':'状态未知'}}</p>
 <div v-for="v in onlineUserList" :key="v.id" class="visitor-row">
  <VisitorAvatar :id="v.id" :version="v.avatarVersion" :preset="v.preset" />
  <div class="flex-1 min-w-0"><div class="truncate">{{v.userName}} <small v-if="v.isSelf || v.id===sessionId" class="text-cyan-400">本机</small></div><div v-if="v.ip" class="text-xs text-slate-500">{{v.ip}}<div v-if="v.ip.includes(':')">{{v.ipv4 ? "最近 IPv4 "+v.ipv4 : "IPv4 未获取"}}</div></div></div>
  <div class="text-right text-xs"><div :class="v.state==='foreground'?'text-green-400':'text-slate-400'">{{states[v.state]}}</div><div class="times"><span v-for="(label,key) in labels" :key="key">{{label}} {{v.times ? clock(v.times[key]) : '—'}}</span></div></div>
 </div>
 <h3 class="text-sm font-bold mt-6 mb-2">最近活跃访客 · 24 小时 <button class="text-xs text-cyan-400 ml-2" @click="hb.fetchVisitorStats()">刷新</button></h3>
 <div v-for="v in recent" :key="v.hash" class="visitor-row">
  <VisitorAvatar :id="v.hash" :version="v.avatarVersion" :preset="v.preset" />
  <div class="flex-1 min-w-0"><div class="truncate">{{v.userName}}</div><div v-if="v.ip" class="text-xs text-slate-500">{{v.ip}}<div v-if="v.ip.includes(':')">{{v.ipv4 ? "最近 IPv4 "+v.ipv4 : "IPv4 未获取"}}</div></div></div>
  <div class="text-right text-xs"><div class="times"><span v-for="(label,key) in labels" :key="key">{{label}} {{v.times ? clock(v.times[key]) : '—'}}</span></div><div class="text-slate-500">{{clock(v.elapsed)}}前</div></div>
 </div>

</section>
</template>
<style scoped>.visitor-row{display:flex;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid #334155;font-size:14px}
.visitor-row{overflow-wrap:anywhere}
.times{display:grid;grid-template-columns:repeat(2,max-content);gap:4px 12px;justify-content:flex-end;flex-wrap:wrap;font-variant-numeric:tabular-nums}
.times span{white-space:nowrap}
@media(max-width:400px){.times{grid-template-columns:1fr}}
@media(max-width:640px){.visitor-row{flex-wrap:wrap}.visitor-row>.text-right{width:100%}}
</style>
