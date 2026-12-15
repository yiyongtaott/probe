<script setup>
import WindowCard from './WindowCard.vue'
import { ref, computed, watch, nextTick } from 'vue'
import { MonitorSmartphone, ChevronRight, Clock3, Wifi, Battery, Globe, Network, RefreshCw } from '@lucide/vue'
import { useSync } from '../composables/useSync'
import { chatState } from '../composables/useChat'
import { getDeviceName, getDeviceColor, displayValue } from '../utils/helpers'
import OverlayDialog from './OverlayDialog.vue'
import desktop from '../assets/desktop.png'
import notebook from '../assets/notebook.png'
import phone from '../assets/phone.png'
import baby from '../assets/baby.png'

const { displayNodes } = useSync()
const { lastSyncTime, syncFailed } = chatState
const sprites = { desktop, notebook, phone, baby }
const dialog = ref(null)
const selected = ref(null)
const active = computed(() => displayNodes.value.find(n => n.id === selected.value))
const live = computed(() => displayNodes.value.filter(n => n.isOnline).length)
const details = [
  ['wifi','WiFi',Wifi],['battery','电量',Battery],['lan','局域网 IP',Network],['last_ip','公网 IP',Globe],
]
const available = computed(() => details.filter(([key]) => displayValue(active.value?.extra[key]) !== '—'))
const status = node => node.unknown ? '未知' : node.isOnline ? '在线' : '离线'
const pending = computed(() => !lastSyncTime.value && !syncFailed.value)
const timestamp = value => value ? value.slice(5) : '暂无记录'
async function inspect(node) {
  selected.value = node.id
  await nextTick()
  dialog.value.open()
}
watch(active, value => { if (!value) dialog.value?.close() })
</script>

<template>
  <WindowCard path="~/telemetry/devices.status" class="devices section" id="devices" aria-labelledby="device-heading">
    <div class="space section-heading">
      <h2 id="device-heading" class="title">
        <MonitorSmartphone />设备状态
        <span v-if="!pending && !syncFailed" class="count">{{live}} / {{displayNodes.length}} 在线</span>
      </h2>
      <span v-if="lastSyncTime" class="inline description"><RefreshCw />{{lastSyncTime}} 同步</span>
      <span v-else class="description">{{ syncFailed ? '暂时无法连接' : '同步中…' }}</span>
    </div>
    <div class="cards" :class="{ compact:displayNodes.length > 3 }">
      <button v-for="(node,index) of displayNodes" :key="node.id"
        class="panel card enter" :style="{ '--device':getDeviceColor(node.id), animationDelay:(index * 45)+'ms' }"
        :aria-label="'查看'+getDeviceName(node.id)+'详情'" @click="inspect(node)">
        <span class="identity">
          <img class="sprite pixel" width="78" height="65" :src="sprites[node.type] || desktop" alt="">
          <span class="name">
            <strong class="ellipsis">{{getDeviceName(node.id)}}</strong>
            <span class="status-pill" :class="{live:node.isOnline}"><i class="dot"></i>{{pending ? '同步中' : status(node)}}</span>
          </span>
          <ChevronRight class="chevron" />
        </span>
        <span class="activity">
          <span class="eyebrow">{{node.isOnline ? '当前活动' : '上次活动'}}</span>
          <span class="ellipsis window" :class="{muted:!node.isOnline}">{{ pending ? '—' : node.status }}</span>
        </span>
        <span class="bottom">
          <time class="inline"><Clock3 />{{timestamp(node.lastUpdate)}}</time>
          <span v-if="node.isOnline && displayValue(node.extra.battery)!=='—'" class="inline battery">
            <Battery /><span class="ellipsis">{{node.extra.battery}}</span>
          </span>
        </span>
      </button>
    </div>
    <OverlayDialog ref="dialog" :title="active ? getDeviceName(active.id) : '设备详情'" @close="selected=null">
      <template v-if="active">
        <div class="space">
          <img class="pixel" width="96" height="80" :src="sprites[active.type] || desktop" alt="">
          <span class="status-pill" :class="{live:active.isOnline}"><i class="dot"></i>{{status(active)}}</span>
        </div>
        <p class="description">{{active.isOnline ? '当前活动' : '上次活动'}}</p>
        <p class="full-title">{{active.status}}</p>
        <dl>
          <div class="space"><dt class="inline"><Clock3 />最后响应</dt><dd>{{active.lastUpdate || '暂无记录'}}</dd></div>
          <div v-for="[key,name,icon] of available" :key="key" class="space">
            <dt class="inline"><component :is="icon" />{{name}}</dt>
            <dd>{{active.extra[key]}}</dd>
          </div>
        </dl>
      </template>
    </OverlayDialog>
  </WindowCard>
</template>

<style scoped>
.cards {padding:0 var(--pad) var(--pad)}
.activity {padding:7px 10px;background:var(--recess);border-left:2px solid var(--device);border-radius:3px 7px 7px 3px}
.bottom,.count,.section-heading .description {font-family:var(--mono)}

.section-heading .description svg {width:14px;height:14px}
.count {color:var(--muted);font-size:12px;font-weight:500;letter-spacing:0;margin-left:3px}
.cards {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap)}
.cards.compact {grid-template-columns:repeat(4,minmax(0,1fr))}
.compact .identity {gap:8px}
.compact .sprite {width:62px;height:auto}
.compact .name strong {font-size:15px}
.card {display:grid;gap:12px;grid-template-columns:minmax(0,1fr);text-align:left;padding:15px 16px 12px;
  background-image:radial-gradient(ellipse at 8% 0%,color-mix(in srgb,var(--device) 10%,transparent),transparent 70%)}
.identity {display:flex;align-items:center;gap:16px;min-width:0}
.sprite {margin-left:-5px;object-fit:contain;transition:transform .28s ease}
.name {display:flex;align-items:flex-start;flex-direction:column;gap:6px;min-width:0}
.name strong {font-size:17px;max-width:100%}
.chevron {color:var(--muted);margin-left:auto}
.activity {display:flex;align-items:center;gap:11px;min-width:0}
.eyebrow {flex:none}
.window {font-weight:500;line-height:1.7}
.window.muted {color:var(--soft)}
.bottom {display:flex;align-items:center;gap:10px;justify-content:space-between;color:var(--muted);font-size:12px;
  padding-top:12px;border-top:1px solid var(--line)}
.bottom time {white-space:nowrap;flex:none}
.bottom svg.lucide {width:14px;height:14px}
.battery svg.lucide {width:18px;height:18px}
.full-title {overflow-wrap:anywhere;white-space:pre-wrap;font-size:16px;margin:7px 0 18px}
dt {flex:none;color:var(--muted)}
dd {overflow-wrap:anywhere;text-align:right}
dl div {padding:12px 0;border-top:1px solid var(--line)}
@media(hover:hover){
  .card:hover {transform:translateY(-2px);border:var(--border-active);box-shadow:var(--lift)}
  .card:hover .sprite {transform:translateY(-3px) rotate(-3deg)}
  .card:hover .chevron {color:var(--text)}
}
@media(max-width:1080px){
  .cards.compact {grid-template-columns:repeat(2,minmax(0,1fr))}
  .card {padding:16px}
  .identity {gap:10px}
  .sprite {width:66px;height:55px}
}
@media(max-width:810px){
  .card {padding:14px}
  .name strong {font-size:15px}
  .identity {gap:9px}
}
@media(max-width:900px){
  .cards {padding:0 10px 10px}
  .compact .sprite {width:100%}
  .cards,.cards.compact {grid-template-columns:100%;gap:10px}
  .card {grid-template-columns:66px minmax(0,1fr) auto;column-gap:11px;row-gap:4px;padding:14px 15px}
  .identity,.name {display:contents}
  .sprite {grid-column:1;grid-row:1/4;align-self:center;margin:0}
  .name strong {grid-area:1/2;font-size:16px}
  .name .status-pill {grid-area:1/3;align-self:center;justify-self:end;padding:3px 8px;font-size:11px}
  .chevron,.activity .eyebrow {display:none}
  .activity {grid-column:2/-1;font-size:13px;padding:4px 7px}
  .bottom {grid-column:2/-1;padding:0;border:0;font-size:11px;justify-content:flex-start}
  .bottom svg.lucide {width:13px;height:13px}
}
@media(max-width:418px){
  .section-heading .description {font-size:11px;gap:5px}
  .section-heading .description svg {display:none}
  .card {grid-template-columns:54px minmax(0,1fr) auto;padding:12px;column-gap:10px}
  .sprite {width:54px;height:45px}
}
@media(max-width:349px){.count {display:none}}
</style>
