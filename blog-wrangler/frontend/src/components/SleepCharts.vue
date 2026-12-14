<script setup>
import { ref, watch, computed } from 'vue'
import { API_BASE, BABY_DEVICE_ID } from '../utils/helpers'
import { authState, authHeaders } from '../composables/useAuth'
const phone=ref('phone'),computers=ref(['desktop','notebook']),days=ref([]),loading=ref(false),error=ref('')
const token=authState().authToken
import { request, pageCache } from '../composables/requests'
const selected=ref(null)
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
  if(current===generation){days.value=data.days;selected.value=null}
 }catch(e){if(current===generation)error.value=e.message}finally{if(current===generation)loading.value=false}
}
watch(()=>[phone.value,computers.value.join(','),token.value],load,{immediate:true})

const H = 3600000
const series = [{key:'bed', label:'入睡', color:'#b49aff'}, {key:'wake', label:'起床', color:'#59daca'}]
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
</script>

<template>
<section class="sleep-panel" aria-label="睡眠趋势">
  <header>
    <h3>睡眠趋势 <small>近 30 天 · 北京时间</small></h3>
    <div class="filters">
      <select v-model="phone" aria-label="睡眠推算手机">
        <option value="phone">手机</option>
        <option v-if="token" :value="BABY_DEVICE_ID">宝宝手机</option>
      </select>
      <label v-for="device in ['desktop','notebook']" :key="device">
        <input type="checkbox" :value="device" v-model="computers" /> {{device==='desktop'?'台式电脑':'笔记本'}}
      </label>
    </div>
  </header>
  <p v-if="loading" role="status">加载中…</p>
  <p v-else-if="error" role="alert">{{error}}</p>
  <p v-else-if="!nights.length">暂无睡眠记录</p>
  <template v-else>
    <div class="summary">
      <div>平均睡眠 <strong>约 {{average}}</strong></div>
      <div class="legend">
        <span v-for="s in series" :key="s.key"><i :style="{background:s.color}"></i>{{s.label}}</span>
      </div>
    </div>
    <div class="plot" role="slider" tabindex="0" aria-label="查看每日睡眠" aria-valuemin="1"
      :aria-valuemax="days.length" :aria-valuenow="(active?.i??days.length-1)+1"
      :aria-valuetext="describe(active??points.at(-1))"
      @pointermove="focusDay" @pointerdown="focusDay" @pointerleave="e=>{if(e.pointerType==='mouse')selected=null}"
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
</section>
</template>

<style scoped>
.sleep-panel{margin:28px 0;padding:20px 22px 18px;border:3px solid #cbd5e1;box-shadow:6px 6px #60a5fa;background:linear-gradient(155deg,#1e1d2c,#16171e 65%);font-variant-numeric:tabular-nums}
header,.summary,.filters,.legend,label,.legend span{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
header,.summary{justify-content:space-between}
header{border-bottom:1px solid #3b3c4e;padding-bottom:14px}
h3{font-size:17px;font-weight:bold}
small,.filters,.summary,p{font-size:12px;color:#b6c1d4;font-weight:400}
small{margin-left:6px}
select{padding:4px 8px;background:#181923;border:1px solid #545567;color:#eee}
label,.legend span{gap:6px}
label,select{cursor:pointer}
input{accent-color:#ad97ff}
.summary,p{margin-top:16px}
strong{color:#f4f3ff;font-size:18px;margin-left:5px}
.legend i{width:15px;height:3px;border-radius:3px}
.plot{position:relative;height:254px;margin:28px 18px 36px 48px;touch-action:pan-y;cursor:crosshair;font-size:11px;color:#adb8cd}
.plot:focus:not(:focus-visible){outline:none}
.plot>*{pointer-events:none}
.gridline,.plot svg,.guide{position:absolute;inset:0}
.gridline{bottom:auto;border-top:1px dashed #94a3b830}
.midnight{border-top:1px solid #b8b2eb55}
.gridline span,.date,.point{position:absolute;transform:translate(-50%,-50%)}
.gridline span{left:-27px}
.date{top:calc(100% + 23px)}
.plot svg{overflow:visible;width:100%;height:100%}
path,line{vector-effect:non-scaling-stroke}
.point{width:5px;height:5px;border-radius:50%}
.highlight{width:9px;height:9px;box-shadow:0 0 0 3px #191a24;z-index:1}
.guide{width:1px;background:#cbd5e17a}
.tip{position:absolute;z-index:2;width:156px;padding:11px 13px;background:#10121bf5;border:1px solid #545567;border-radius:7px;color:#f5f5ff;box-shadow:0 6px 20px #0006;font-size:12px}
.tip div{display:flex;justify-content:space-between;margin-top:5px}
.tip span{color:#bcc5d9}
@media(max-width:580px){
  .sleep-panel{padding:14px 10px}
  .plot{margin-left:41px;height:230px;font-size:10px}
  .date:nth-of-type(even){display:none}
  .summary,.filters,.legend{gap:8px}
  strong{font-size:15px}
  .point:not(.highlight){width:4px;height:4px}
}
@media(prefers-reduced-motion:no-preference){
  .plot svg{animation:appear .45s ease-out}
  @keyframes appear{from{opacity:0}}
}
</style>
