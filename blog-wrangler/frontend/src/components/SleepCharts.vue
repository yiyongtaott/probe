<script setup>
import WindowCard from './WindowCard.vue'
import { ref, watch, computed } from 'vue'
import { MoonStar, Clock3, Download } from '@lucide/vue'
import { API_BASE, BABY_DEVICE_ID, formatBeijing, getDeviceName, getDeviceColor } from '../utils/helpers'
import { authState, authHeaders } from '../composables/useAuth'
const phone=ref('phone'),computers=ref(['desktop','notebook']),days=ref([]),loading=ref(false),error=ref('')
const token=authState().authToken
import { request, pageCache } from '../composables/requests'
const selected=ref(null), updatedAt=ref(null)
let generation=0
const cache=pageCache()
watch(token, () => {
  ++generation
  cache.clear()
  selected.value=null
  days.value=[]
  if(!token.value) phone.value='phone'
}, {flush:'sync'})
async function load(){
 const current=++generation
 const params=new URLSearchParams({phone:phone.value,computers:[...computers.value].sort().join(',')})
 loading.value=true
 error.value=''
 try{
  const data=await cache.get(params.toString(),async()=>{
    const response=await request(API_BASE+'/api/sleep?'+params,{headers:authHeaders()})
    if(!response.ok)throw new Error('睡眠统计暂时不可用')
    return response.json()
  },86400000)
  if(current===generation){days.value=data.days;selected.value=null;updatedAt.value=data.updatedAt}
 }catch(e){if(current===generation)error.value='睡眠趋势暂时无法显示'}finally{if(current===generation)loading.value=false}
}
watch(()=>[phone.value,computers.value.join(','),token.value],load,{immediate:true})

const H = 3600000
const series = [{key:'bed', label:'入睡', color:'var(--bed)'}, {key:'wake', label:'起床', color:'var(--wake)'}]
const clock = t => new Date(t+8*H).toISOString().slice(11,16)
const date = day => day.slice(5).replace('-', '/')
function duration(ms) {
  const minutes = Math.round(ms/60000)
  return Math.floor(minutes/60)+'小时'+String(minutes%60).padStart(2,'0')+'分'
}
// Anchor both boundaries to the same Beijing midnight, including the previous evening.
const points = computed(()=>days.value.map((d,i)=>{
  const midnight = Date.parse(d.day+'T00:00:00+08:00')
  return {...d, i, x:days.value.length===1?50:100*i/(days.value.length-1),
    valid:d.bedtime!=null && d.wakeTime>d.bedtime,
    bed:(d.bedtime-midnight)/H, wake:(d.wakeTime-midnight)/H}
}))
const nights = computed(()=>points.value.filter(d=>d.valid))
const active = computed(()=>selected.value==null?null:points.value[selected.value])
const average = computed(()=>duration(nights.value.reduce((sum,d)=>sum+d.wakeTime-d.bedtime,0)/nights.value.length))
const bounds = computed(()=>{
  const min = Math.floor(Math.min(-3,...nights.value.map(d=>d.bed))/3)*3
  const max = Math.ceil(Math.max(9,...nights.value.map(d=>d.wake))/3)*3
  return {min,max}
})
function y(hour) {
  const {min,max}=bounds.value
  return 100*(max-hour)/(max-min)
}
const grid = computed(()=>{
  const {min,max}=bounds.value
  const ticks=[]
  for(let h=min;h<=max;h+=3) ticks.push({y:y(h),label:String((h+24)%24).padStart(2,'0')+':00',midnight:h===0})
  return ticks
})
// Use matching horizontal tangents so the two boundaries never cross between samples.
function curve(rows,key,start='M') {
  return rows.map((p,i)=>{
    const end=p.x+','+y(p[key])
    if(!i)return start+end
    const prev=rows[i-1],mid=(prev.x+p.x)/2
    return 'C'+mid+','+y(prev[key])+' '+mid+','+y(p[key])+' '+end
  }).join(' ')
}
const bands = computed(()=>{
  const groups=[]
  for(const p of nights.value){
    if(groups.at(-1)?.at(-1).i!==p.i-1)groups.push([])
    groups.at(-1).push(p)
  }
  return groups.map(rows=>({
    rows, bed:curve(rows,'bed'), wake:curve(rows,'wake'),
    area:curve(rows,'wake')+curve([...rows].reverse(),'bed','L')+'Z'
  }))
})
const ticks = computed(()=>{
  const last=points.value.length-1
  const count=Math.min(last,6)
  return Array.from({length:count+1},(_,i)=>points.value[Math.round(i*last/(count||1))])
})
function focusDay(event) {
  const rect=event.currentTarget.getBoundingClientRect()
  const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))
  selected.value=Math.round(ratio*(days.value.length-1))
}
function move(step) {
  const last=days.value.length-1
  selected.value=Math.min(last,Math.max(0,(selected.value??last)+step))
}
function describe(p){
  if(!p.valid)return date(p.day)+' 暂无记录'
  return date(p.day)+' 入睡 '+clock(p.bedtime)+' 起床 '+clock(p.wakeTime)+' 约 '+duration(p.wakeTime-p.bedtime)
}
function exportCsv() {
  if (!nights.value.length) return
  const escape = value => {
    const text = value == null ? '' : String(value)
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"','""') + '"' : text
  }
  const lines = [['day','bedtime_beijing','wake_time_beijing','duration_minutes','duration_hours','confidence','source'],
    ...nights.value.map(d => [
      d.day, clock(d.bedtime), clock(d.wakeTime), Math.round((d.wakeTime-d.bedtime)/60000),
      ((d.wakeTime-d.bedtime)/3600000).toFixed(2), d.confidence || '', d.source || '',
    ])]
  const blob = new Blob(['\ufeff' + lines.map(line => line.map(escape).join(',')).join('\r\n')], { type:'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `flandre-sleep-${formatBeijing(Date.now()).slice(0,10).replaceAll('/','-')}.csv`
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
<WindowCard path="~/health/sleep.csv" class="sleep-panel section" id="sleep" aria-labelledby="sleep-heading">
  <header class="space section-heading">
    <h2 id="sleep-heading" class="title"><MoonStar />睡眠趋势</h2>
    <div class="inline">
      <button v-if="nights.length" class="text-action" aria-label="导出睡眠 CSV" @click="exportCsv"><Download />导出 CSV</button>
      <span class="description">近 30 天 · 北京时间</span>
    </div>
  </header>
  <div class="panel">
    <div class="toolbar space wrap">
      <div class="filters inline wrap">
        <select v-if="token" v-model="phone" aria-label="睡眠推算手机">
          <option value="phone">手机</option>
          <option :value="BABY_DEVICE_ID">宝宝手机</option>
        </select>
        <span v-else class="device-key" :style="{'--device':getDeviceColor('phone')}">手机</span>
        <label v-for="device in ['desktop','notebook']" :key="device" class="inline">
          <input type="checkbox" :value="device" v-model="computers" :style="{accentColor:getDeviceColor(device)}" />
          {{getDeviceName(device)}}
        </label>
      </div>
      <time v-if="updatedAt && !loading && !error" class="description inline"><Clock3 />{{formatBeijing(updatedAt).slice(5,16)}} 更新</time>
    </div>
    <p v-if="loading" class="state loading" role="status">正在读取睡眠记录…</p>
    <p v-else-if="error" class="state" role="alert">{{error}} <button class="text-action" @click="load">重试</button></p>
    <p v-else-if="!nights.length" class="state">暂无睡眠记录</p>
    <template v-else>
      <div class="summary space wrap">
        <div class="avg">
          <span>平均睡眠</span><strong>约 {{average}}</strong><span class="count">共 {{nights.length}} 晚</span>
        </div>
        <div class="legend inline">
          <span v-for="s in series" :key="s.key" class="inline"><i :style="{background:s.color}"></i>{{s.label}}</span>
        </div>
      </div>
      <div class="plot" role="slider" tabindex="0" aria-label="查看每日睡眠" aria-valuemin="1"
      :aria-valuemax="days.length" :aria-valuenow="(active?.i??days.length-1)+1"
      :aria-valuetext="describe(active??points.at(-1))"
      @pointermove="focusDay" @pointerdown="focusDay" @pointerleave="e=>{if(e.pointerType==='mouse')selected=null}"
      @keydown.down.prevent="move(-1)" @keydown.up.prevent="move(1)"
      @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)"
      @keydown.home.prevent="selected=0" @keydown.end.prevent="selected=days.length-1"
      @keydown.esc="selected=null" @blur="selected=null">
      <div v-for="g in grid" :key="g.y" class="gridline" :class="{midnight:g.midnight}" :style="{top:g.y+'%'}">
        <span>{{g.label}}</span>
      </div>
      <span v-for="d in ticks" :key="d.day" class="date" :style="{left:d.x+'%'}">{{date(d.day)}}</span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="sleep-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stop-color="#4de5cc" stop-opacity=".46"/>
            <stop offset=".5" stop-color="#609bff" stop-opacity=".16"/>
            <stop offset="1" stop-color="#a78bfa" stop-opacity=".48"/>
          </linearGradient>
        </defs>
        <g v-for="b in bands" :key="b.rows[0].day">
          <line v-if="b.rows.length===1" :x1="b.rows[0].x" :x2="b.rows[0].x"
            :y1="y(b.rows[0].wake)" :y2="y(b.rows[0].bed)" stroke="#8595df88" stroke-width="6"/>
          <path v-else :d="b.area" fill="url(#sleep-fill)"/>
          <path v-for="s in series" :key="s.key" :d="b[s.key]" fill="none" :stroke="s.color" stroke-width="2.3"/>
        </g>
      </svg>
      <template v-for="d in nights" :key="d.day">
        <i v-for="s in series" :key="s.key" class="point" :class="{highlight:active===d}"
          :style="{left:d.x+'%',top:y(d[s.key])+'%',background:s.color}"></i>
      </template>
      <template v-if="active">
        <div class="guide" :style="{left:active.x+'%'}"></div>
        <div class="tip" :style="{left:'clamp(0px, calc('+active.x+'% - 78px), 100% - 156px)',top:active.valid&&y(active.wake)<45?'auto':'6px',bottom:active.valid&&y(active.wake)<45?'6px':'auto'}">
          <b>{{active.day}}</b>
          <template v-if="active.valid">
            <div><span>入睡</span>{{active.bed<0?'前日 ':''}}{{clock(active.bedtime)}}</div>
            <div><span>起床</span>{{active.wake<0?'前日 ':''}}{{clock(active.wakeTime)}}</div>
            <div><span>约</span>{{duration(active.wakeTime-active.bedtime)}}</div>
          </template>
          <div v-else>暂无记录</div>
        </div>
      </template>
    </div>
    </template>
  </div>
</WindowCard>
</template>

<style scoped>
.panel {background-image:linear-gradient(145deg,var(--tint),transparent 45%);font-variant-numeric:tabular-nums}
.toolbar {padding-bottom:16px;border-bottom:1px solid var(--line)}
.state.loading {min-height:336px}
.filters,.summary {font-size:13px;color:var(--soft)}
.filters {gap:18px}
label {cursor:pointer;padding-block:5px}
time svg.lucide {width:14px;height:14px}
.summary {margin-top:19px}
.avg {display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
strong {color:var(--text);font-size:22px}
.count {color:var(--muted);font-size:12px}
.legend {gap:17px}
.legend i {width:15px;height:4px;border-radius:4px}
.plot {position:relative;height:252px;margin:35px 20px 29px 48px;touch-action:pan-y;cursor:crosshair;font-size:12px;color:var(--muted)}
.plot:focus:not(:focus-visible) {outline:none}
.plot>* {pointer-events:none}
.gridline,.plot svg,.guide {position:absolute;inset:0}
.gridline {bottom:auto;border-top:1px dashed var(--edge)}
.midnight {border-top:1px solid color-mix(in srgb,var(--accent) 26%,transparent)}
.gridline span,.date,.point {position:absolute;transform:translate(-50%,-50%)}
.gridline span {left:-29px}
.date {top:calc(100% + 23px)}
.plot svg {overflow:visible;width:100%;height:100%}
path,line {vector-effect:non-scaling-stroke}
.point {width:6px;height:6px;border-radius:50%;box-shadow:0 0 0 1.5px var(--surface)}
.highlight {width:10px;height:10px;box-shadow:0 0 0 3px var(--surface);z-index:1}
.guide {width:1px;background:var(--muted);opacity:.7}
.tip {position:absolute;z-index:2;width:156px;padding:11px 13px;background:var(--surface);border:1px solid var(--edge);
  border-radius:12px;color:var(--text);box-shadow:var(--lift);font-size:13px}
.tip div {display:flex;justify-content:space-between;margin-top:5px}
.tip span {color:var(--muted)}
@media(max-width:650px){
  .plot {margin-left:40px;height:215px;font-size:11px;margin-right:16px}
  .gridline span {left:-25px}
  .date:nth-of-type(even) {display:none}
  .summary,.filters,.legend {gap:10px;font-size:12px}
  .toolbar {gap:9px;padding-bottom:13px}
  .filters {gap:13px}
  .summary {margin-top:14px}
  .avg {gap:6px}
  strong {font-size:17px}
  .point:not(.highlight) {width:4px;height:4px;box-shadow:none}
  .legend i {width:10px}
}
@media(max-width:460px) {
  .count {display:none}
  .filters,label {gap:7px}
  .filters select {font-size:12px;padding:6px}
  .filters input {width:14px;height:14px}
}
@media(prefers-reduced-motion:no-preference) {
  .plot svg {animation:reveal .45s ease-out}
  @keyframes reveal {from{opacity:0}}
}
</style>
