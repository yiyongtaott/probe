<script setup>
import WindowCard from './WindowCard.vue'
import { computed, ref, watch } from 'vue'
import { Cloud } from '@lucide/vue'
import { authHeaders, authState } from '../composables/useAuth'
import { request } from '../composables/requests'

const { authToken } = authState()
const data = ref(null)
const error = ref(false)
const loading = ref(false)
const colors = ['#68c8ff','#ae93ff','#5cdebb','#fa9b55','#ed8fc8','#72adff','#e4ba4c','#40caa5','#b797fa']
const number = n => Number.isFinite(n) ? n.toLocaleString('zh-CN') : '不可用'
const units = { rows:'行', requests:'次', bytes:'字节', neurons:'neurons' }
const rows = computed(() => (data.value?.resources || []).map((r,index) => {
  const configured = Number.isFinite(r.limit) && r.limit>0 && Number.isFinite(r.used)
  const percent = configured ? Math.max(0,r.used/r.limit*100) : null
  const over = configured && percent>100
  return {
    ...r, configured, over,
    unit:units[r.unit] || r.unit,
    fraction:configured ? Math.min(percent,100)+'%' : '0%',
    label:!configured ? '—' : percent>0 && percent<0.1 ? '<0.1%' : percent.toFixed(1)+'%',
    color:over?'var(--error)':percent>=85?'var(--warn)':colors[index%colors.length],
  }
}))
let generation = 0
async function load() {
  const current = ++generation
  data.value = null
  error.value = loading.value = false
  if (!authToken.value) return
  loading.value = true
  try {
    const response = await request('/api/admin/resources',{ headers:authHeaders() })
    if (!response.ok) throw new Error()
    const result = await response.json()
    if (current === generation) data.value = result
  } catch {
    if (current === generation) error.value = true
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(authToken,load,{flush:'sync',immediate:true})
</script>

<template>
  <WindowCard path="~/cloudflare/usage.json" v-if="authToken" id="resources" class="section" aria-labelledby="resources-heading">
    <div class="space section-heading">
      <h2 id="resources-heading" class="title"><Cloud />后台资源 · Cloudflare</h2>
      <span v-if="data?.stale" class="description">上次可用数据</span>
    </div>
    <p v-if="loading" class="panel state loading" role="status">正在读取资源用量…</p>
    <p v-else-if="error" class="panel state" role="alert">资源信息暂时无法显示<button class="text-action" @click="load">重试</button></p>
    <div v-else class="resource-usage-grid">
      <article v-for="r in rows" :key="r.name" class="panel resource-usage-card">
        <div class="resource-usage-ring" :style="{'--used':r.fraction, '--ink':r.color}"
          role="img" :aria-label="r.name+(r.configured ? ' 已用 '+r.label : ' 用量不可用')">
          <strong>{{r.label}}</strong>
        </div>
        <div class="detail">
          <h3>{{r.name}}</h3>
          <p class="usage">{{number(r.used)}}<template v-if="r.limit != null"> / {{number(r.limit)}}</template> {{r.unit}}</p>
          <p v-if="r.configured" :class="{over:r.over}">{{r.over?'已超额度':'剩余 '+number(r.remaining)}}</p>
          <p v-else>剩余额度不可用</p>
        </div>
      </article>
    </div>
  </WindowCard>
</template>

<style scoped>
.resource-usage-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap)}
.resource-usage-card {display:flex;align-items:center;gap:17px;padding:18px}
.resource-usage-ring {flex:none;position:relative;border-radius:50%;width:80px;aspect-ratio:1;
  display:grid;place-items:center;background:conic-gradient(var(--ink) var(--used),var(--track) var(--used))}
.resource-usage-ring::before {content:"";position:absolute;inset:7px;border-radius:50%;background:var(--surface)}
strong {position:relative;font-weight:700;font-size:15px;letter-spacing:-.04em}
.detail {min-width:0;font-size:13px;color:var(--soft)}
h3 {color:var(--text)}
.usage {font-size:12px;color:var(--muted);margin:4px 0;overflow-wrap:anywhere}
.over {color:var(--error)}
@media(max-width:1120px) {
  .resource-usage-card {padding:15px;gap:12px}
  .resource-usage-ring {width:68px}
  strong {font-size:13px}
}
@media(max-width:960px) {.resource-usage-grid {grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:660px) {
  .resource-usage-grid {grid-template-columns:100%;gap:10px}
  .resource-usage-card {padding:14px;gap:18px}
  .resource-usage-ring {width:72px}
}
</style>
