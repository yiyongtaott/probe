<script setup>
import WindowCard from './WindowCard.vue'
import { gameMap } from '../composables/theme'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChartNoAxesCombined, ChevronDown, ChartPie, ListOrdered, CalendarDays, Share2 } from '@lucide/vue'
import { API_BASE, fmtDuration, formatBeijing, getDeviceName, getDeviceColor, BABY_DEVICE_ID } from '../utils/helpers'
import { authHeaders, authState } from '../composables/useAuth'
import { request, pageCache } from '../composables/requests'
import DeviceFilter from './DeviceFilter.vue'

const ActivityShareDialog = defineAsyncComponent(() => import('./ActivityShareDialog.vue'))

const devices = defineModel('devices', {required:true})
const range = defineModel('range', {required:true})
const data = ref(null), loading = ref(false), error = ref(false)
const expandedDay = ref(null), expandedApp = ref(null)
const hovered = ref(null), pinned = ref(null)
const highlight = computed(() => hovered.value || pinned.value)
const charts = ref(null), reservedHeight = ref(0)
const share = ref(null)
const showShare = ref(false)
let shareLoading = false
async function openShare() {
  showShare.value = true
  if (share.value) return share.value.open()
  if (shareLoading) return
  shareLoading = true
  await nextTick()
  for (let i = 0; i < 100 && !share.value; i++) await new Promise(resolve => setTimeout(resolve, 20))
  shareLoading = false
  share.value?.open()
}
function openShareFromCommand() { openShare() }
onMounted(() => window.addEventListener('probe:open-share-card', openShareFromCommand))
onBeforeUnmount(() => window.removeEventListener('probe:open-share-card', openShareFromCommand))
const filter = computed(() => new URLSearchParams({ devices:[...devices.value].sort().join(','), range:range.value }).toString())
const cache = pageCache()
let generation = 0
const { authToken } = authState()
watch(authToken, () => {
  generation++
  data.value = null
  cache.clear()
}, {flush:'sync'})
watch([filter, authToken], (_, previous, cleanup) => {
  ++generation
  if (charts.value) reservedHeight.value = charts.value.offsetHeight
  expandedDay.value = expandedApp.value = hovered.value = pinned.value = data.value = null
  error.value = false
  loading.value = !!devices.value.length
  if (!loading.value) return
  if (gameMap) return void load()
  const timer = setTimeout(load, 300)
  cleanup(() => clearTimeout(timer))
}, { immediate:true })
async function load() {
  const current = ++generation, key = filter.value
  error.value = false
  loading.value = true
  try {
    const result = await cache.get(key, async () => {
      const response = await request(API_BASE + '/api/activity-stats?' + key, { headers:authHeaders() })
      if (!response.ok) throw new Error()
      return response.json()
    })
    if (current === generation) data.value = result
  } catch {
    if (current === generation) error.value = true
  } finally {
    if (current === generation) loading.value = false
  }
}

const ratio = (n, total) => (100*n/Math.max(total,1)).toFixed(1)+'%'
const deviceTotal = computed(() => Object.values(data.value?.devices || {}).reduce((a,b)=>a+b,0))
const deviceRows = computed(() => {
  const order = ['notebook','phone','desktop',BABY_DEVICE_ID]
  const rank = id => order.includes(id) ? order.indexOf(id) : order.length
  let start = 0
  return Object.entries(data.value.devices).filter(([,value]) => value>0)
    .sort(([a],[b]) => rank(a)-rank(b) || a.localeCompare(b))
    .map(([device,value]) => {
      const offset = start
      const amount = value/deviceTotal.value*100
      start += amount
      return { device, value, offset, amount }
    })
})
const appRows = computed(() => Object.entries(data.value.appsByDevice || {}).flatMap(([device,apps]) =>
  Object.entries(apps).map(([name,value]) => ({ key:JSON.stringify([device,name]), name, device, value }))
).sort((a,b) => b.value-a.value || a.key.localeCompare(b.key)).slice(0,10))
const dayRows = computed(() => Object.entries(data.value.days || {}).sort(([a],[b]) => a.localeCompare(b)).map(([day,value]) => ({
  day, value,
  segments:deviceRows.value.map(({device}) => ({device,value:data.value.daysByDevice?.[day]?.[device] || 0})).filter(s => s.value>0),
})))
const dayPeak = computed(() => Math.max(1,...dayRows.value.map(d=>d.value)))
const segmentLabel = (s,total) => getDeviceName(s.device)+' · '+fmtDuration(s.value)+' · '+ratio(s.value,total)
const shortDate = t => formatBeijing(t).slice(5,16)
const styleFor = (device, value, max) => ({ width:value/Math.max(max,1)*100+'%', background:getDeviceColor(device) })
</script>

<template>
  <WindowCard path="~/telemetry/activity.stats" id="statistics" class="activity-charts section" aria-labelledby="stats-heading">
    <div class="space section-heading">
      <h2 class="title" id="stats-heading"><ChartNoAxesCombined />活动统计</h2>
      <div class="heading-actions">
        <time v-if="data?.updatedAt" class="description">{{shortDate(data.updatedAt)}} 更新</time>
        <button v-if="!gameMap" class="btn small" :disabled="!data || !deviceTotal" @click="openShare">
          <Share2 />生成分享卡片
        </button>
      </div>
    </div>
    <DeviceFilter v-model:devices="devices" v-model:range="range" />
    <p v-if="!devices.length" class="panel state">请选择要统计的设备</p>
    <div v-else-if="loading" class="panel chart-loading" :style="{minHeight:reservedHeight ? reservedHeight+'px' : undefined}">
      <p class="state loading" role="status">正在统计活动…</p>
    </div>
    <p v-else-if="error" class="panel state" role="alert">活动统计暂时无法显示<button class="text-action" @click="load">重试</button></p>
    <p v-else-if="!deviceTotal" class="panel state">所选时段暂无活动</p>
    <template v-else>
      <p v-if="data.pending" class="incomplete">还有 {{data.pending}} 天的数据待更新</p>
      <div ref="charts" class="charts">
        <article class="panel chart-card devices">
          <h3 class="title"><ChartPie />设备使用占比</h3>
          <div class="breakdown">
            <div class="donut" role="img" :aria-label="'设备总时长 '+fmtDuration(deviceTotal)" @pointerleave="hovered=null">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="42" stroke="var(--track)" />
                <circle v-for="row of deviceRows" :key="row.device" cx="50" cy="50" r="42" pathLength="100"
                  :stroke="getDeviceColor(row.device)" :stroke-dasharray="row.amount+' '+(100-row.amount)"
                  :stroke-dashoffset="-row.offset" :class="{faded:highlight && highlight!==row.device}"
                  @pointerenter="hovered=row.device" />
              </svg>
              <div>
                <span>{{highlight ? getDeviceName(highlight) : '总时长'}}</span>
                <strong>{{fmtDuration(highlight ? data.devices[highlight] : deviceTotal)}}</strong>
              </div>
            </div>
            <div class="shares">
              <button v-for="row in deviceRows" :key="row.device" class="share"
                :style="{'--device':getDeviceColor(row.device)}" :aria-pressed="pinned===row.device"
                @pointerenter="e=>{if (e.pointerType==='mouse') hovered=row.device}"
                @pointerleave="hovered=null"
                @click="hovered=null;pinned=pinned===row.device?null:row.device" @keydown.esc="pinned=null">
                <span class="space">
                  <span class="device-key">{{getDeviceName(row.device)}}</span>
                  <strong>{{ratio(row.value,deviceTotal)}}</strong>
                </span>
                <span class="space">
                  <span class="chart-track"><i class="chart-segment" :data-device="row.device" :style="styleFor(row.device,row.value,deviceTotal)"></i></span>
                  <span>{{fmtDuration(row.value)}}</span>
                </span>
              </button>
            </div>
          </div>
        </article>
        <article class="panel chart-card daily">
          <h3 class="title"><CalendarDays />每日趋势 · 北京时间</h3>
          <div class="day-list scrollable">
            <div v-for="row in dayRows" :key="row.day" class="chart-row">
              <button class="daily-bar" @click="expandedDay=expandedDay===row.day ? null : row.day"
                :aria-expanded="expandedDay===row.day" :title="row.day">
                <time :datetime="row.day">{{row.day.slice(5).replace('-','/')}}</time>
                <span class="chart-track" role="img" :aria-label="row.segments.map(s=>segmentLabel(s,row.value)).join('，')">
                  <span v-for="segment in row.segments" :key="segment.device" class="chart-segment" :data-device="segment.device"
                    :title="segmentLabel(segment,row.value)" :style="styleFor(segment.device,segment.value,dayPeak)"></span>
                </span>
                <strong>{{fmtDuration(row.value)}}</strong>
                <ChevronDown />
              </button>
              <div v-if="expandedDay===row.day" class="daily-detail">
                <p v-for="s in row.segments" class="space" :key="s.device">
                  <span class="device-key" :style="{'--device':getDeviceColor(s.device)}">{{getDeviceName(s.device)}}</span>
                  <span>{{fmtDuration(s.value)}} · {{ratio(s.value,row.value)}}</span>
                </p>
              </div>
            </div>
          </div>
        </article>
        <article class="panel chart-card ranking">
          <h3 class="title"><ListOrdered />应用 / 窗口 TOP 10</h3>
          <div class="applications">
            <button v-for="(row,i) of appRows" :key="row.key" class="chart-row app"
              @click="expandedApp=expandedApp===row.key ? null : row.key" :aria-expanded="expandedApp===row.key"
              :title="row.name+' · '+getDeviceName(row.device)+' · '+fmtDuration(row.value)">
              <span class="position">{{String(i+1).padStart(2,'0')}}</span>
              <span class="app-content">
                <span class="space">
                  <span :class="{ellipsis:expandedApp!==row.key}" class="app-name">{{row.name}}</span>
                  <strong>{{fmtDuration(row.value)}}</strong>
                </span>
                <span class="app-meta">
                  <span class="app-device device-key" :style="{'--device':getDeviceColor(row.device)}">{{getDeviceName(row.device)}}</span>
                  <span class="chart-track">
                    <span class="chart-segment" :data-device="row.device" :style="styleFor(row.device,row.value,appRows[0].value)"></span>
                  </span>
                </span>
              </span>
            </button>
          </div>
        </article>
      </div>
      <p class="period description">{{shortDate(data.start)}} – {{shortDate(data.end)}} · 北京时间</p>
    </template>
  </WindowCard>
  <ActivityShareDialog v-if="!gameMap && showShare" ref="share" :stats="data" />
</template>

<style scoped>
.activity-charts > :is(.filters,.incomplete,.period) {margin-inline:var(--pad)}
.period {padding-bottom:var(--pad)}
.charts {display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);align-items:start}
.chart-card {padding-block:21px}
.chart-card .title svg.lucide {width:18px;height:18px}
.state,.charts {margin-top:16px}
.chart-loading {margin-top:16px;min-height:320px}
.chart-loading .state {margin:0;min-height:190px}
.incomplete {margin-top:10px;font-size:13px;color:var(--warn)}
.breakdown {display:flex;align-items:center;gap:clamp(22px,3vw,46px);margin-top:17px}
.donut {flex:none;width:36%;max-width:182px;aspect-ratio:1;position:relative}
.donut svg {width:100%;height:100%;transform:rotate(-90deg);fill:none;stroke-width:11px}
.donut circle {transition:opacity .16s}
.donut .faded {opacity:.28}
.donut div {position:absolute;inset:0;display:flex;gap:3px;align-items:center;justify-content:center;flex-direction:column;pointer-events:none}
.donut span {color:var(--muted);font-size:12px}
.donut strong {font-size:clamp(16px,1.55vw,22px);letter-spacing:-.05em}
.shares {flex:1;min-width:0;display:grid;gap:9px}
.share {padding:5px;border-radius:9px;min-width:0;display:grid;gap:3px}
.share:hover,.share[aria-pressed=true] {background:var(--raised)}
.share .space:last-child {font-size:12px;color:var(--muted)}
.chart-track {height:6px;display:flex;border-radius:6px;background:var(--track);overflow:hidden;min-width:0;flex:1}
.chart-segment {flex:none;height:100%;transition:width .25s}
.daily {align-self:stretch}
.day-list {max-height:344px;margin:12px -5px -4px;padding:0 5px}
.daily-bar {width:100%;display:grid;grid-template-columns:44px minmax(0,1fr) 62px 14px;gap:10px;align-items:center;
  padding:11px 0;color:var(--soft);font-size:13px;text-align:left}
.daily-bar:hover,.daily-bar[aria-expanded=true] {color:var(--accent)}
.daily-bar strong {text-align:right}
.daily-bar svg.lucide {width:14px;height:14px;color:var(--muted);transition:transform .18s}
.daily-bar[aria-expanded=true] svg {transform:rotate(180deg)}
.daily-bar .chart-track {height:12px}
.daily-bar .chart-segment:hover {filter:brightness(1.15)}
.daily-detail {padding:11px 14px;border-radius:12px;background:var(--recess);font-size:12px;color:var(--soft);display:grid;gap:7px;animation:appear .18s}
.ranking {grid-column:2;grid-row:1/3;align-self:stretch}
.applications {display:grid;margin-top:12px;gap:1px}
.app {display:flex;text-align:left;gap:14px;padding:9px 6px;align-items:center;width:100%;min-width:0;border-radius:10px}
.app:hover,.app[aria-expanded=true] {background:var(--raised)}
.app-content {display:grid;gap:5px;min-width:0;flex:1;grid-template-columns:100%}
.app-meta {display:flex;gap:9px;align-items:center}
.position {font:500 17px/1 var(--brand);color:var(--muted);width:22px;flex:none}
.app:nth-child(-n+3) .position {color:var(--accent)}
.app-name {font-weight:500;overflow-wrap:anywhere}
.app strong {font-size:13px;white-space:nowrap}
.app-device {font-size:12px;color:var(--muted);gap:5px}
.app-device::before {width:7px;height:7px}
.period {text-align:right;font-size:12px;margin-top:10px}
.heading-actions {display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:flex-end}
@media(max-width:960px) {
  .breakdown {gap:11px}
  .share {font-size:13px}
  .app {gap:9px;padding-inline:0}
  .app-name {font-size:13px}
  .daily-bar {gap:8px}
}
@media(max-width:830px) {
  .charts {grid-template-columns:100%}
  .ranking {grid-column:1;grid-row:auto}
  .breakdown {gap:6%}
  .day-list {max-height:345px}
  .chart-card {padding-block:17px}
  .app {gap:10px}
  .app-name {font-size:14px}
}
@media(max-width:420px){
  .breakdown {gap:12px}
  .share {padding:3px 0;font-size:12px}
  .share .space {gap:6px}
  .donut strong {font-size:15px}
  .daily-bar {grid-template-columns:40px minmax(0,1fr) 52px 14px;font-size:12px}
  .app-name {font-size:13px}
  .app strong {font-size:12px}
}
@media(max-width:355px) {
  .donut strong {font-size:13px}
  .donut span {font-size:11px}
  .share .device-key {gap:3px}
  .breakdown {gap:8px}
}
</style>
