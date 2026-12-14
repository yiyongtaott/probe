<script setup>
import { request } from '../composables/requests'
import { ref, watch } from 'vue'
import { authState, authHeaders } from '../composables/useAuth'
const token=authState().authToken,data=ref(null),error=ref(''),loading=ref(false)
let generation=0
async function load(){const current=++generation;error.value='';if(!token.value)return;loading.value=true;try{const r=await request('/api/admin/resources',{headers:authHeaders()});if(!r.ok)throw new Error('后台资源信息加载失败');const result=await r.json();if(current===generation)data.value=result}catch(e){if(current===generation)error.value=e.message}finally{if(current===generation)loading.value=false}}

const resourceColors = ['#22d3ee', '#a78bfa', '#4ade80', '#fb923c', '#f472b6', '#60a5fa', '#facc15', '#34d399', '#c084fc']
function usage(resource) {
 const configured = Number.isFinite(resource.limit) && resource.limit > 0 && Number.isFinite(resource.used)
 const ratio = configured ? Math.max(0, resource.used / resource.limit) : 0
 const percent = configured ? ratio * 100 : null
 return {
  configured,
  percent,
  shownPercent: percent === null ? '—' : `${percent >= 100 ? '100' : percent.toFixed(1)}%`,
  usedPercent: percent === null ? 0 : Math.min(percent, 100),
  overLimit: percent !== null && percent > 100,
 }
}
watch(token, () => {
  ++generation
  loading.value = false
  data.value = null
  error.value = ''
  if (token.value) load()
}, {flush:'sync',immediate:true})
const number=v=>v===null||v===undefined?'不可用':Number(v).toLocaleString('zh-CN')
</script>
<template>
<section v-if="token" class="terminal-card rounded-2xl p-6 mt-8">
 <h3 class="font-bold">后台资源 · Cloudflare</h3>
 <p v-if="loading" role="status">加载中…</p><p v-if="error" role="alert">{{error}}</p>
 <template v-if="data">
  <p v-if="data.message" class="text-xs text-slate-400 my-3">{{data.message}}</p>
  <div class="resource-usage-grid">
   <article v-for="(r,index) in data.resources" :key="r.name" class="resource-usage-card">
    <div class="resource-usage-ring" :class="{'resource-usage-ring--unavailable':!usage(r).configured,'resource-usage-ring--over':usage(r).overLimit}"
      :style="{'--usage':`${usage(r).usedPercent}%`,'--usage-color':resourceColors[index % resourceColors.length]}"
      role="img" :aria-label="usage(r).configured ? `${r.name} 已使用 ${usage(r).shownPercent}，${number(r.used)} / ${number(r.limit)} ${r.unit||''}` : `${r.name} 额度未配置或统计不可用`">
     <span class="resource-usage-value">{{usage(r).shownPercent}}</span>
     <span class="resource-usage-caption">已用额度</span>
    </div>
    <h4>{{r.name}}</h4>
    <p class="resource-usage-detail">{{number(r.used)}} / {{number(r.limit)}} {{r.unit||''}}</p>
    <p class="resource-usage-remaining">剩余 {{number(r.remaining)}}{{usage(r).overLimit?' · 已超额度':''}}</p>
   </article>
  </div>
 </template>
</section>
</template>
<style scoped>
.resource-usage-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:14px;margin-top:16px}
.resource-usage-card{display:flex;min-width:0;flex-direction:column;align-items:center;gap:6px;border:1px solid rgba(148,163,184,.18);border-radius:12px;background:rgba(2,6,23,.35);padding:16px 10px;text-align:center}
.resource-usage-ring{display:grid;width:112px;height:112px;place-content:center;justify-items:center;border-radius:50%;background:conic-gradient(var(--usage-color) var(--usage),rgba(71,85,105,.42) var(--usage));position:relative}
.resource-usage-ring::before{content:"";position:absolute;inset:9px;border-radius:50%;background:#111827}
.resource-usage-ring--over{--usage-color:#fb7185!important}
.resource-usage-ring--unavailable{background:conic-gradient(rgba(71,85,105,.5) 100%,transparent 0)}
.resource-usage-value,.resource-usage-caption{z-index:1;font-variant-numeric:tabular-nums}
.resource-usage-value{font-size:19px;font-weight:700;color:#f8fafc}
.resource-usage-caption{font-size:10px;color:#94a3b8}
.resource-usage-card h4{font-size:12px;font-weight:700;color:#e2e8f0}
.resource-usage-detail,.resource-usage-remaining{font-size:10px;color:#94a3b8;overflow-wrap:anywhere}
.resource-usage-remaining{color:#cbd5e1}
@media(prefers-reduced-motion:reduce){.resource-usage-ring{transition:none}}
</style>
