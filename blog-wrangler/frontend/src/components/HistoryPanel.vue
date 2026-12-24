<script setup>
import WindowCard from './WindowCard.vue'
import { computed, nextTick, ref, watch } from 'vue'
import {
  History, Sparkles, Settings2, ChevronDown, ChevronRight, ChevronLeft, ChevronUp, Download, Search,
} from '@lucide/vue'
import ActivityCharts from './ActivityCharts.vue'
import { gameMap } from '../composables/theme'
import DeviceFilter from './DeviceFilter.vue'
import SummaryText from './SummaryText.vue'
import OverlayDialog from './OverlayDialog.vue'
import { useHistory } from '../composables/useHistory'
import { useAi } from '../composables/useAi'
import { authState } from '../composables/useAuth'
import { getDeviceName, getDeviceColor, fmtHistoryDuration, formatBeijing, displayValue, BABY_DEVICE_ID } from '../utils/helpers'

defineEmits(['settings'])
const {
  historyPanelOpen:open, historyDevices:devices, historyRange:range, historyPageSize:size, historyRows:rows,
  historyError:error, historyLoading:loading, historyPage:page, historyCursorStack:stack, historyNextCursor,
  historyDone:done, changed, clearHistory, loadHistory, filters,
} = useHistory()
const { authToken } = authState()
const { aiLoading, aiSummary, openAiSummary, resetManual } = useAi()
const query = ref('')
const visibleRows = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return rows.value
  return rows.value.filter(row => {
    const fields = [row.window_title, row.device_id, getDeviceName(row.device_id), row.wifi, row.battery]
    if (authToken.value) fields.push(row.lan)
    return fields.some(value => String(value || '').toLowerCase().includes(needle))
  })
})
const list = ref(null)
const viewer = ref(null)
const manual = ref(null)
const detail = ref(null)
const waiting = ref(true)
const duration = row => fmtHistoryDuration(row).replace(/^持续 /,'')
const fields = [
  ['wifi','WiFi'], ['lan','局域网 IP'], ['battery','电量'],
]
const columns = computed(() => fields.filter(([key]) =>
  (key !== 'lan' || authToken.value) && rows.value.some(row => displayValue(row[key]) !== '—')
))

watch(authToken, (token) => {
  clearHistory()
  resetManual()
  manual.value?.close()
  viewer.value?.close()
  detail.value = null
  const publicIds = devices.value.filter(id => id !== BABY_DEVICE_ID)
  devices.value = token ? [...publicIds, BABY_DEVICE_ID] : publicIds
}, { flush:'sync' })

watch([devices,range], resetManual)
// Coalesce filter gestures before querying history.
watch([filters, authToken], (_, prev, cleanup) => {
  query.value = ''
  waiting.value = !!devices.value.length
  if (!waiting.value) return
  if (gameMap) { waiting.value = false; go(0); return }
  const timer = setTimeout(() => {
    waiting.value = false
    go(0)
  }, prev.length ? 300 : 0)
  cleanup(() => clearTimeout(timer))
}, { immediate:true })

async function go(direction) {
  if (direction) query.value = ''
  await loadHistory(direction)
  await nextTick()
  if (list.value && !error.value) list.value.scrollTop = 0
}
async function inspect(row) {
  detail.value = row
  await nextTick()
  viewer.value.open()
}
function summarize() {
  manual.value.open()
  if (!aiSummary.value && !aiLoading.value) openAiSummary(devices.value, range.value)
}
function exportCsv() {
  if (!visibleRows.value.length) return
  const includeLan = !!authToken.value
  const headers = ['recorded_at','time_beijing','device_id','device','window_title','duration_ms','duration','wifi', ...(includeLan ? ['lan'] : []), 'battery']
  const escape = value => {
    const text = value == null ? '' : String(value)
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"','""') + '"' : text
  }
  const lines = [headers, ...visibleRows.value.map(row => [
    row.recorded_at, formatBeijing(row.recorded_at), row.device_id, getDeviceName(row.device_id),
    row.window_title, row.duration_ms, duration(row), row.wifi, ...(includeLan ? [row.lan] : []), row.battery,
  ])]
  const blob = new Blob(['\ufeff' + lines.map(line => line.map(escape).join(',')).join('\r\n')], { type:'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `flandre-history-${formatBeijing(Date.now()).slice(0,16).replace(/[\/ :]/g,'-')}.csv`
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <WindowCard path="~/telemetry/windows.log" id="history" class="section history-panel" aria-labelledby="history-heading">
    <div class="space section-heading">
      <h2 class="title" id="history-heading"><History />活动历史</h2>
      <div class="actions inline">
        <button class="icon-btn quiet" title="导出当前页 CSV（含当前筛选）" aria-label="导出当前页 CSV" :disabled="!visibleRows.length" @click="exportCsv"><Download /></button>
        <button class="icon-btn quiet" title="模型设置" aria-label="模型设置" @click="$emit('settings','ai')"><Settings2 /></button>
        <button class="btn tinted" :disabled="!devices.length" @click="summarize">
          <Sparkles />{{aiLoading?'分析中…':'AI 总结'}}
        </button>
        <button class="icon-btn quiet" :aria-expanded="open" aria-controls="records" :aria-label="open?'收起活动历史':'展开活动历史'" @click="open=!open">
          <ChevronUp v-if="open"/><ChevronDown v-else/>
        </button>
      </div>
    </div>
    <div v-show="open" class="panel records" id="records">
      <DeviceFilter v-model:devices="devices" v-model:range="range" />
      <p v-if="!devices.length" class="state">请选择要查看的设备</p>
      <p v-else-if="error && !loading" class="state" role="alert">活动历史暂时无法显示<button class="text-action" @click="go(0)">重试</button></p>
      <p v-else-if="(waiting || loading || changed) && !rows.length" class="state loading" role="status">正在读取活动历史…</p>
      <p v-else-if="!rows.length" class="state">所选时段暂无活动记录</p>
      <template v-else>
        <label class="history-search">
          <Search /><span class="sr-only">搜索当前页记录</span>
          <input v-model.trim="query" type="search" placeholder="搜索窗口、设备、WiFi…" autocomplete="off">
        </label>
        <p v-if="!visibleRows.length" class="state">当前页没有匹配记录</p>
        <div v-else class="history-window scrollable" ref="list" :aria-busy="loading || changed" tabindex="0" role="region" aria-label="活动记录表格">
          <table class="history-table">
            <thead>
              <tr>
                <th scope="col" class="date-col">时间</th>
                <th scope="col" class="device-col">设备</th>
                <th scope="col">活动窗口</th>
                <th scope="col" class="length-col">持续</th>
                <th v-for="[key,name] in columns" :key="key" scope="col" :class="'extra '+key">{{name}}</th>
                <th scope="col" class="chevron" aria-label="详情"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in visibleRows" :key="row.id" @click="inspect(row)">
                <td class="date-col"><time>{{formatBeijing(row.recorded_at).slice(5)}}</time></td>
                <td class="device-col">
                  <span class="device-key" :style="{'--device':getDeviceColor(row.device_id)}">{{getDeviceName(row.device_id)}}</span>
                </td>
                <td class="window-col">
                  <button class="ellipsis" :title="row.window_title" @click.stop="inspect(row)">{{displayValue(row.window_title)}}</button>
                </td>
                <td class="length-col">{{duration(row)}}</td>
                <td v-for="[key] in columns" :key="key" :class="'extra ellipsis '+key" :title="displayValue(row[key])">
                  {{displayValue(row[key])}}
                </td>
                <td class="chevron"><ChevronRight /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pager space">
          <div class="inline">
            <select aria-label="每页条数" v-model="size">
              <option v-for="n in gameMap?[20]:[40,80,120,200]" :value="n" :key="n">{{n}} 条 / 页</option>
            </select>
            <span class="description">{{ query ? `筛选 ${visibleRows.length} / ${rows.length} 条` : `本页 ${rows.length} 条` }}</span>
          </div>
          <div class="inline">
            <button class="icon-btn" aria-label="上一页" :disabled="changed || loading || !stack.length" @click="go(-1)"><ChevronLeft/></button>
            <span aria-live="polite">第 {{page}} 页</span>
            <button class="icon-btn" aria-label="下一页" :disabled="changed || loading || done || !historyNextCursor" @click="go(1)"><ChevronRight/></button>
          </div>
        </div>
      </template>
    </div>
    <OverlayDialog ref="viewer" title="活动详情" @close="detail=null">
      <template v-if="detail">
        <p class="device-key" :style="{'--device':getDeviceColor(detail.device_id)}">{{getDeviceName(detail.device_id)}}</p>
        <h3>{{displayValue(detail.window_title)}}</h3>
        <dl>
          <div class="space"><dt>记录时间</dt><dd>{{formatBeijing(detail.recorded_at)}}</dd></div>
          <div class="space"><dt>持续</dt><dd>{{duration(detail)}}</dd></div>
          <div v-for="[key,name] in columns" :key="key" class="space">
            <dt>{{name}}</dt><dd>{{displayValue(detail[key])}}</dd>
          </div>
        </dl>
      </template>
    </OverlayDialog>
    <OverlayDialog ref="manual" title="AI 总结" style="--dialog-width:680px">
      <p v-if="aiLoading" class="state loading" role="status">正在分析活动…</p>
      <template v-else-if="aiSummary">
        <SummaryText :text="aiSummary" />
        <button class="btn again" @click="openAiSummary(devices,range)">重新分析</button>
      </template>
    </OverlayDialog>
  </WindowCard>
  <ActivityCharts v-model:devices="devices" v-model:range="range" />
</template>

<style scoped>
.records {padding-block:18px}
.records .loading {min-height:426px}
.history-search {display:flex;align-items:center;gap:7px;margin-top:14px;padding:0 10px;border:1px solid var(--edge);border-radius:10px;background:var(--recess);color:var(--muted)}
.history-search svg.lucide {width:15px;height:15px}
.history-search input {width:100%;border:0;background:transparent;padding:8px 0;font-size:13px;min-height:0}
.history-search input:focus-visible {box-shadow:none;outline:none}
.history-search:focus-within {border-color:var(--accent);box-shadow:0 0 0 3px var(--tint)}
.again {margin-top:18px}
.actions {gap:6px}
.history-window {margin:17px calc(-1 * var(--pad)) 0;max-height:360px;scroll-padding-top:48px;border-block:1px solid var(--line)}
.history-window[aria-busy=true] {opacity:.55}
.history-table {width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:13px;color:var(--soft)}
th,td {text-align:left;padding:11px 12px;font-weight:400}
th:first-child,td:first-child {padding-left:var(--pad)}
th {background:var(--raised);position:sticky;top:0;color:var(--muted);z-index:1;font-weight:500;font-size:12px}
td {border-bottom:1px solid var(--line);white-space:nowrap}
tr:last-child td {border-bottom:0}
tbody tr {cursor:pointer;transition:background .16s}
tbody tr:hover,tbody tr:focus-within {background:var(--tint)}
.date-col {width:154px}
.date-col,.extra {color:var(--muted)}
.device-col {width:116px}
.window-col button {display:block;max-width:100%;text-align:left;color:var(--text);font-weight:500}
.length-col {width:124px}
.extra {width:12%}
.lan {width:133px}
.battery {width:108px}
.chevron {width:40px;padding-left:4px;color:var(--muted)}
.chevron svg {width:15px;height:15px}
.pager {margin-top:16px;font-size:13px}
.pager .inline {gap:12px}
h3 {margin:12px 0 18px;overflow-wrap:anywhere;white-space:pre-wrap}
dl .space {padding:12px 0;border-top:1px solid var(--line)}
dt {flex:none;color:var(--muted)}
dd {text-align:right;overflow-wrap:anywhere}
@media(max-width:1080px){.extra.lan{display:none}}
@media(max-width:975px){.extra.battery{display:none}.extra.wifi{width:100px}}
@media(max-width:850px){.extra.wifi{display:none}}
@media(max-width:760px){
  .actions {gap:3px}
  .actions button:last-child {margin-right:-7px}
  .records {padding-block:15px}
  .pager .inline {gap:8px}
  .pager .description {display:none}
  .history-window {margin-top:14px;max-height:395px;scroll-padding-top:4px}
  .history-table,tbody {display:block}
  thead {position:absolute;left:-10000px;overflow:hidden;width:1px;height:1px}
  tbody tr {display:grid;grid-template-columns:1fr auto;gap:7px;padding:12px var(--pad)}
  tbody tr+tr {border-top:1px solid var(--line)}
  .history-table td {border:0;width:auto;min-width:0;padding:0}
  .history-table .chevron {display:none}
  .window-col {grid-area:1/1}
  .length-col {grid-area:1/2;text-align:right;font-size:12px}
  .device-col {grid-area:2/1;color:var(--muted);font-size:12px}
  .date-col {grid-area:2/2;text-align:right;font-size:12px}
  .pager {margin-top:14px}
  .pager .icon-btn {width:34px;min-height:34px;height:34px}
}
@media(max-width:375px){
  .pager select {padding-inline:5px}
  .pager .inline {gap:6px}
  .actions {gap:0}
  .actions .btn {padding-inline:9px}
}
</style>
