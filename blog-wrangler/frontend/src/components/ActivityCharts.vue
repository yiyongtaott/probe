<script setup>
import { computed, ref, watch } from 'vue'
import { API_BASE, fmtDuration, getDeviceName, getDeviceColor } from '../utils/helpers'
import { authHeaders, authState } from '../composables/useAuth'
import { request, pageCache } from '../composables/requests'
const props = defineProps({ devices: Array, range: String })
const data = ref(null), loading = ref(false), error = ref('')
const filter = computed(() => new URLSearchParams({ devices: [...props.devices].sort().join(','), range: props.range }).toString())
const cache = pageCache()
let generation = 0
watch(authState().authToken, () => {
  generation++
  data.value = null
  loading.value = false
  error.value = ''
  cache.clear()
}, {flush:'sync'})
watch([filter, authState().authToken], (_, previous, cleanup) => {
  ++generation
  data.value = null
  loading.value = false
  error.value = ''
  if (!props.devices.length) return
  const timer = setTimeout(load, 250)
  cleanup(() => clearTimeout(timer))
}, { immediate: true })
async function load() {
  const current = ++generation, key = filter.value
  error.value = ''
  loading.value = true
  try {
    const result = await cache.get(key, async () => {
      const response = await request(API_BASE + '/api/activity-stats?' + key, { headers: authHeaders() })
      if (!response.ok) throw new Error('活动统计加载失败，请缩小查询范围或重试')
      return { ...await response.json(), key }
    })
    if (current === generation) data.value = result
  } catch (e) { if (current === generation) error.value = e.message }
  finally { if (current === generation) loading.value = false }
}
const stamp = t => new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
const orderedDevices = computed(() => Object.keys(data.value?.devices || {}).sort((a,b) => {
  const order = ['notebook','phone','desktop','宝宝手机']
  const rank = id => order.includes(id) ? order.indexOf(id) : order.length
  return rank(a)-rank(b) || a.localeCompare(b)
}))
const groups = computed(() => {
  if (!data.value) return []
  const deviceRows = orderedDevices.value.map(device => ({ key:device, name:getDeviceName(device), value:data.value.devices[device], segments:[{device,value:data.value.devices[device]}] }))
  const appRows = Object.entries(data.value.appsByDevice || {}).flatMap(([device,apps]) =>
    Object.entries(apps).map(([name,value]) => ({ key:JSON.stringify([device,name]), name, device, value, segments:[{device,value}] }))
  ).sort((a,b) => b.value-a.value || a.key.localeCompare(b.key)).slice(0,10)
  const dayRows = Object.entries(data.value.days).sort((a,b) => a[0].localeCompare(b[0])).map(([day,value]) => ({
    key:day, name:day, value,
    segments:orderedDevices.value.map(device => ({device,value:data.value.daysByDevice?.[day]?.[device] || 0})).filter(s => s.value>0)
  }))
  return [
    { title:'设备使用时长', rows:deviceRows },
    { title:'应用 / 窗口 TOP 10', rows:appRows },
    { title:'每日趋势 · 北京时间', rows:dayRows, stacked:true }
  ].map(group => ({...group,max:Math.max(...group.rows.map(row => row.value),1)}))
})
const segmentLabel = (segment,total) => `${getDeviceName(segment.device)} · ${fmtDuration(segment.value)} · ${(segment.value/total*100).toFixed(1)}%`
const deviceTotal = computed(() => Object.values(data.value?.devices || {}).reduce((a,b)=>a+b,0))
const donut = computed(() => {
  let start=0
  return 'conic-gradient('+orderedDevices.value.map(name=>{
    const value=data.value.devices[name]
    const end=start+value/Math.max(deviceTotal.value,1)*100
    const stop=getDeviceColor(name)+' '+start+'% '+end+'%';start=end;return stop
  }).join(',')+')'
})
</script>
<template>
  <section class="activity-charts" aria-label="活动统计">
    <div class="col-span-full text-xs">
      <p v-if="data">{{data.selected.map(getDeviceName).join(' · ')}} · {{stamp(data.start)}} — {{stamp(data.end)}} · 统计于 {{stamp(data.updatedAt)}}（北京时间）</p>
      <p v-if="data?.pending">历史回填中，尚缺 {{data.pending}} 天，以下为已统计数据。</p>
    </div>
    <p v-if="loading"  role="status">正在统计活动…</p>
    <p v-else-if="error" role="alert">{{ error }} <button @click="load">重试</button></p>
    <p v-if="data && !Object.keys(data.devices).length">所选时段暂无活动。</p>
    <template v-else-if="data">
      <article v-if="deviceTotal" class="chart-card">
        <h3>设备使用占比</h3>
        <div class="donut" :style="{background:donut}" role="img" aria-label="设备使用时长占比"><span>{{fmtDuration(deviceTotal)}}</span></div>
        <div v-for="name in orderedDevices" :key="name" class="chart-label mt-3"><span><b :style="{color:getDeviceColor(name)}">●</b> {{getDeviceName(name)}}</span><strong>{{(data.devices[name]/deviceTotal*100).toFixed(1)}}%</strong></div>
      </article>
      <article v-for="group in groups" :key="group.title" class="chart-card">
        <h3>{{ group.title }}</h3>
        <div v-if="group.stacked" class="chart-legend"><span v-for="device in orderedDevices" :key="device"><b :style="{color:getDeviceColor(device)}">●</b> {{getDeviceName(device)}}</span></div>
        <div v-for="row in group.rows" :key="row.key" class="chart-row" :title="row.name + (row.device ? ' · ' + getDeviceName(row.device) : '') + ' · ' + fmtDuration(row.value)">
          <div class="chart-label"><span>{{ row.name }}</span><strong>{{ fmtDuration(row.value) }}</strong></div>
          <div v-if="row.device" class="app-device" :style="{color:getDeviceColor(row.device)}">● {{getDeviceName(row.device)}}</div>
          <div class="chart-track" role="img" :aria-label="row.name + '：' + row.segments.map(s=>segmentLabel(s,row.value)).join('；')">
            <div v-for="segment in row.segments" :key="segment.device" class="chart-segment" :data-device="segment.device" :title="segmentLabel(segment,row.value)" :style="{width:(segment.value/group.max*100)+'%',background:getDeviceColor(segment.device)}" />
          </div>
        </div>
      </article>
    </template>
  </section>
</template>
<style scoped>
.donut{width:180px;height:180px;border:3px solid #09090b;border-radius:50%;margin:20px auto;display:grid;place-items:center}.donut span{display:grid;place-items:center;background:#18181b;width:105px;height:105px;border-radius:50%;border:3px solid #09090b;font-weight:900}
.activity-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:20px;margin:24px 0;color:#e2e8f0}.chart-card{border:3px solid #e2e8f0;background:#18181b;box-shadow:6px 6px 0 #a78bfa;padding:20px;min-width:0}.chart-card h3{font-weight:900;border-bottom:3px solid #e2e8f0;padding-bottom:12px;margin-bottom:16px}.chart-row{margin:12px 0}.chart-label{display:flex;justify-content:space-between;gap:12px;font-size:12px}.chart-label span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chart-label strong{white-space:nowrap}.chart-track{height:18px;margin-top:5px;background:#27272a}.chart-track div{height:100%;border:2px solid #09090b;transition:width .25s}.chart-note{grid-column:1/-1;font-size:12px;color:#94a3b8}@media(prefers-reduced-motion:reduce){.chart-track div{transition:none}}
</style>
<style scoped>
.chart-track{display:flex;overflow:hidden}.chart-track .chart-segment{flex-shrink:0;min-width:0;border:0;box-shadow:inset 0 2px #09090b,inset 0 -2px #09090b}.chart-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:11px;color:#cbd5e1;margin-bottom:14px}.app-device{font-size:10px;margin-top:3px}
</style>
