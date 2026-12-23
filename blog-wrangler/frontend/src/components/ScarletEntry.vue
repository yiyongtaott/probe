<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeft, ArrowUpRight, RotateCcw } from '@lucide/vue'
import { spriteGameUrl } from '../game-entry'
import { createScarletRenderer } from '../scarlet/renderer'
import { createScarletChoreography } from '../scarlet/choreography'

const props=defineProps({embedded:Boolean,isLight:Boolean})
const emit=defineEmits(['progress','complete','cancel'])
const params=new URLSearchParams(location.search)
const preview=!props.embedded && params.get('preview')==='1'
const gameUrl=spriteGameUrl(props.embedded ? props.isLight : params.get('theme')==='light')
const reduced=ref(!props.embedded && params.get('motion')!=='full' && matchMedia('(prefers-reduced-motion: reduce)').matches)
const root=ref(null),canvas=ref(null),phase=ref(0)
const duration=2, timelineDuration=8.5
const sceneTime=seconds=>seconds/duration*timelineDuration
const phases=['红雾正在笼罩幻想乡','找到万物的「目」','握碎结界 · 禁忌解放',preview ? '演出结束 · 可以进入游戏' : '结界已破碎 · 正在进入游戏']
const status=computed(()=>phases[phase.value])
const colors=['#70dafa','#8c9bf9','#b391ef','#f198c5','#f26d81','#ffa772','#ffe286','#82dbb4']
let renderer,art,frame,elapsed=0,visibleSince=null,running=false,previous=0,frames=0
function clear() {cancelAnimationFrame(frame);running=false;visibleSince=null;previous=0}
function enter() {clear();if(props.embedded) emit('complete');else location.replace(gameUrl)}
function back(event) {if(props.embedded) {event.preventDefault();clear();emit('cancel')}}
function skip(event) {if(props.embedded) {event.preventDefault();enter()}}
function progress(seconds) {
  root.value.style.setProperty('--entry-progress',String(seconds/duration))
  if(props.embedded) emit('progress',seconds/duration)
}
function trapFocus(event) {
  if(!props.embedded || event.key!=='Tab') return
  const controls=[...root.value.querySelectorAll('a[href],button:not([disabled])')].filter(el=>el.getClientRects().length)
  const first=controls[0],last=controls.at(-1),active=document.activeElement
  if(event.shiftKey && (active===first || active===root.value)) {event.preventDefault();last?.focus()}
  else if(!event.shiftKey && active===last) {event.preventDefault();first?.focus()}
}
function render(now) {
  if(!running || document.hidden) return
  if(visibleSince===null) visibleSince=now
  const seconds=Math.min(duration,(elapsed+now-visibleSince)/1000)
  const time=sceneTime(seconds)
  if(previous) renderer.sample(now-previous)
  previous=now
  renderer.draw(time,reduced.value)
  art.draw(time,reduced.value)
  progress(seconds)
  // Only the copy changes by stage; all visual poses are computed every frame.
  phase.value=[2,4.2,6.5].filter(at=>time>=at).length
  root.value.dataset.elapsed=seconds.toFixed(3)
  root.value.dataset.frames=String(++frames)
  if(seconds>=duration) {running=false;if(!preview) enter();return}
  frame=requestAnimationFrame(render)
}
function visibility() {
  if(!running) return
  if(document.hidden) {
    if(visibleSince!==null) elapsed+=performance.now()-visibleSince
    visibleSince=null;previous=0;cancelAnimationFrame(frame)
  } else if(visibleSince===null) frame=requestAnimationFrame(render)
}
function start() {
  clear();elapsed=0;frames=0;phase.value=0;running=true
  renderer.draw(0,reduced.value);art.draw(0,reduced.value)
  progress(0)
  root.value.dataset.elapsed='0';root.value.dataset.frames='0'
  frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(render)})
}
function toggleMotion() {reduced.value=!reduced.value;start()}
function resize() {
  renderer.resize(root.value.clientWidth,root.value.clientHeight)
  renderer.focus(...art.focus())
  const time=sceneTime(Number(root.value.dataset.elapsed || 0))
  renderer.draw(time,reduced.value);art.draw(time,reduced.value)
}
onMounted(()=>{
  if(!props.embedded) {
    document.title='红雾异变 · 芙兰朵露的禁忌之门'
    document.querySelector('meta[name="robots"]')?.setAttribute('content','noindex, nofollow')
  } else root.value.focus({preventScroll:true})
  renderer=createScarletRenderer(canvas.value,{embedded:props.embedded})
  root.value.dataset.renderer=renderer.mode
  art=createScarletChoreography(root.value)
  resize()
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('resize',resize)
  start()
})
onBeforeUnmount(()=>{clear();renderer?.dispose();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('resize',resize)})
</script>

<template>
  <main ref="root" class="scarlet-scene" :class="['phase-'+phase,{'inline-scene':embedded,'day-scene':embedded && isLight}]" :role="embedded?'dialog':undefined" :aria-modal="embedded?'true':undefined" :tabindex="embedded?-1:undefined" @keydown="trapFocus" aria-label="红雾异变游戏入场">
    <canvas ref="canvas" class="scene-canvas" aria-hidden="true"></canvas>
    <svg class="fracture" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"></svg>
    <header class="scene-top">
      <a href="/" class="back" @click="back"><ArrowLeft/>{{embedded?'取消演出':'返回本站'}}</a>
      <span class="chapter"><i/>红魔馆 · 禁忌之门</span>
      <div class="scene-controls"><button :aria-pressed="!reduced" @click="toggleMotion">{{reduced?'开启动画':'减少动态'}}</button><a :href="gameUrl" class="skip" @click="skip">跳过演出<ArrowUpRight/></a></div>
    </header>
    <section class="ritual">
      <p class="character">芙兰朵露<span>·</span>斯卡蕾特</p>
      <div class="sigil" aria-hidden="true">
        <div class="circle circle-outer"></div><div class="circle circle-inner"></div>
        <svg class="crystal-wings" viewBox="0 0 760 330" fill="none">
          <path class="wing-bone" d="M375 181C281 105 189 72 47 57M386 181C480 105 571 72 713 57"/>
          <path class="wing-bone fine" d="M375 185C264 156 143 142 70 143M386 185C496 156 617 142 690 143"/>
          <g v-for="(color,i) in colors" :key="i" :style="{'--gem':color}" class="crystal">
            <path class="chain" d="M0 -12V18"/><path class="gem" d="M0 16L15 41L0 91L-15 41Z"/><path class="gem-shine" d="M0 16V91L-15 41Z"/>
          </g>
          <path class="wand" d="M379 118V236M379 136L357 155L379 188L401 155Z"/>
        </svg>
        <div class="eye"><i/><span>目</span><b/></div>
        <div class="sight sight-x"></div><div class="sight sight-y"></div>
        <span class="sigil-caption">把眼前的世界，握在手心。</span>
      </div>
      <div class="titles"><p class="ability">摧毁一切程度的能力</p><h1><span>红雾</span>异变</h1><p class="subtitle">一切事物，都有被破坏的瞬间。</p></div>
      <div class="phase-status" role="status" aria-live="polite"><span class="phase-number">0{{phase+1}}</span><span>{{status}}</span></div>
      <div class="progress" aria-hidden="true"><i/></div>
      <div v-if="preview && phase===3" class="preview-actions"><button @click="start"><RotateCcw/>再次释放</button><a :href="gameUrl" class="enter">进入游戏<ArrowUpRight/></a></div>
    </section>
    <footer class="scene-footer"><span>禁忌解放 / 摧毁本站</span><span>{{preview?'演出预览':'红雾之后，开始破坏。'}}</span></footer>
  </main>
</template>

<style scoped>
.scarlet-scene {--scarlet:#f85b79;--rose:#ffb4c2;--cream:#fce5da;position:fixed;inset:0;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;background:#090710;color:var(--cream);font-family:var(--sans);color-scheme:dark}
.inline-scene {z-index:80;background:transparent;outline:none;text-shadow:0 2px 14px #190511cc}
.inline-scene .scene-canvas {opacity:calc(.12 + var(--entry-progress,0) * .36)}
.inline-scene::before {background:radial-gradient(ellipse at 50% 50%,#16071088,transparent 85%);opacity:calc(.3 + var(--entry-progress,0) * .6)}
.inline-scene .scene-top,.inline-scene .scene-footer {color:#ffcad6}
.inline-scene .scene-top a,.inline-scene .scene-controls button {background:#210c1fcc;border:1px solid #ffb5cc33;min-height:40px}
.inline-scene .chapter,.inline-scene .scene-footer span {padding:5px 10px;border-radius:6px;background:#210c1fcc}
.inline-scene.day-scene .titles {color:#471023;text-shadow:0 1px 18px #ffd8e4bb}
.inline-scene.day-scene h1 span {color:#901739}
.inline-scene.day-scene .ability,.inline-scene.day-scene .character {color:#63152e;text-shadow:0 1px 12px #ffd8e4}
.inline-scene.day-scene .subtitle,.inline-scene.day-scene .sigil-caption {color:#57203a;text-shadow:0 1px 8px #ffe0e7}
.inline-scene.day-scene .phase-status {color:#511127;text-shadow:0 1px 12px #ffd8e4}
.inline-scene.day-scene .phase-number {color:#9d1b41;border-color:#a8204255}
.scene-canvas {position:absolute;inset:0;z-index:-2;pointer-events:none}.scarlet-scene::before {content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(0deg,#07070c88,transparent 30% 80%,#07070c55);pointer-events:none}
.fracture {position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;overflow:visible}
:deep(.crack) {fill:none;stroke:#ffb8c3;stroke-width:1.2;vector-effect:non-scaling-stroke}:deep(.shard) {fill:#540f29;stroke:#ff879f88;stroke-width:.65;vector-effect:non-scaling-stroke}
.scene-top,.scene-footer {position:relative;z-index:3;display:flex;align-items:center;justify-content:space-between;padding:26px 36px;gap:14px;font-size:12px;color:#dca7b1}.scene-top a,.scene-controls button {display:inline-flex;align-items:center;gap:7px;border-radius:8px;padding:7px 9px}.scene-top a:hover,.scene-controls button:hover {color:#fff;background:#e946691a}.scene-top svg.lucide {width:15px;height:15px}.scene-controls {display:flex;align-items:center;gap:10px}.scene-controls button {border:1px solid #df718b33;font-size:11px}.chapter {display:flex;align-items:center;gap:10px;font-size:11px;letter-spacing:.18em}.chapter i {width:5px;height:5px;border-radius:50%;background:var(--scarlet);box-shadow:0 0 12px var(--scarlet)}
.ritual {position:relative;z-index:2;flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 20px 14px}.character {font-size:11px;letter-spacing:.28em;color:#e8b4bc}.character span {margin:0 12px;color:var(--scarlet)}
.sigil {position:relative;width:min(720px,88vw);height:clamp(185px,30vh,300px);margin:10px 0 8px;display:grid;place-items:center;will-change:transform}.circle {position:absolute;width:230px;aspect-ratio:1;border:1px solid #f75b7952;border-radius:50%;box-shadow:0 0 30px #d7334d18,inset 0 0 30px #d7334d18;will-change:transform,opacity}.circle::before,.circle::after {content:'';position:absolute;inset:12px;border:1px dashed #f76b8c44;border-radius:50%}.circle::after {inset:-9px;border-style:solid;border-color:#f76b8c1a}.circle-inner {width:172px;border-radius:18%;opacity:.6}
.crystal-wings {position:absolute;inset:0;width:100%;height:100%;overflow:visible}.wing-bone {stroke:#c88296;stroke-width:4;stroke-linecap:round}.wing-bone.fine {stroke-width:1;opacity:.35}.chain {stroke:#d590a0;stroke-width:1}.gem {fill:var(--gem);fill-opacity:.85;stroke:var(--gem);stroke-width:1}.gem-shine {fill:white;fill-opacity:.22}.wand {stroke:#ff698c;stroke-width:2}
.eye {position:absolute;display:grid;place-items:center;width:68px;height:68px;border:1px solid #ffb4c285;border-radius:50%;background:radial-gradient(circle,#ff80963b,#980f3033 65%,transparent);box-shadow:0 0 22px #ef345552;will-change:transform,opacity}.eye i,.eye b {position:absolute;inset:7px;border:1px solid #ff76954d;transform:rotate(45deg)}.eye b {inset:18px;border-radius:50%;background:#ff567b22}.eye span {z-index:1;font:24px serif;color:#ffd2d8;text-shadow:0 0 12px #ff5577}.sight {position:absolute;pointer-events:none;opacity:0;will-change:transform,opacity}.sight-x {height:1px;width:340px;background:linear-gradient(90deg,transparent,#ff96aa80,transparent)}.sight-y {width:1px;height:220px;background:linear-gradient(0deg,transparent,#ff96aa80,transparent)}.sigil-caption {position:absolute;bottom:7px;font-size:10px;letter-spacing:.2em;color:#ce8d9a}
.titles {position:relative;will-change:transform,opacity}.ability {color:var(--rose);font-size:12px;letter-spacing:.32em;margin-bottom:10px}h1 {font:500 clamp(48px,7.5vw,94px)/1.18 'Songti SC','STSong','SimSun',serif;letter-spacing:.2em;padding-left:.2em;text-shadow:0 0 50px #f3314e42}h1 span {color:#fff0e9}.subtitle {color:#c38c98;font-size:11px;letter-spacing:.17em;margin-top:16px}
.phase-status {margin-top:26px;display:flex;align-items:center;gap:11px;color:#efb8c5;font-size:11px;letter-spacing:.08em;min-height:25px}.phase-number {border:1px solid #ee73953b;padding:3px 6px;border-radius:4px;font:10px var(--mono);color:var(--scarlet)}.progress {width:180px;height:1px;background:#873e5044;margin-top:12px}.progress i {display:block;width:100%;height:1px;transform-origin:left;transform:scaleX(0);background:var(--scarlet);box-shadow:0 0 10px #ff6f8c;will-change:transform}
.preview-actions {display:flex;gap:12px;margin-top:18px}.preview-actions a,.preview-actions button {display:flex;align-items:center;justify-content:center;gap:8px;padding:9px 16px;min-height:40px;border:1px solid #e0809244;border-radius:9px;font-size:12px;background:#210d17}.preview-actions .enter {background:#a62849;color:#fff4ef;border-color:#e56685}.preview-actions svg.lucide {width:15px;height:15px}.scene-footer {padding-top:12px;font-size:10px;letter-spacing:.14em;color:#bd8797}.scene-footer span:first-child::before {content:'✦';margin-right:9px;color:var(--scarlet)}
@media(max-width:700px){.scene-top {padding:16px 14px}.scene-top a {font-size:11px}.chapter {display:none}.scene-controls {gap:4px}.scene-controls button {font-size:10px}.scene-footer {padding:14px 20px}.scene-footer span:last-child {letter-spacing:0}.character {font-size:10px;letter-spacing:.16em}.sigil {width:96vw;height:220px;margin-bottom:8px}.circle {width:175px}.circle-inner {width:128px}.eye {width:55px;height:55px}.ability {font-size:11px;letter-spacing:.18em}.subtitle {font-size:10px;letter-spacing:.06em}h1 {font-size:58px}.sigil-caption {bottom:18px;font-size:9px}.ritual {padding-inline:12px}.phase-status {margin-top:20px}}
@media(max-height:650px){.scene-top {padding-block:12px}.sigil {height:170px;margin:0 0 6px}.circle {width:155px}.circle-inner {width:120px}.sigil-caption {display:none}h1 {font-size:58px}.subtitle {margin-top:8px}.phase-status {margin-top:14px}.preview-actions {margin-top:12px}.scene-footer {padding-block:12px}}
@media(max-height:430px){.chapter,.character,.scene-footer,.subtitle {display:none}.scene-top {padding-block:6px}.sigil {height:85px;margin:0 0 -3px}.circle {width:82px}.circle-inner {width:60px}.eye {width:38px;height:38px}.eye span {font-size:17px}.ability {margin-bottom:4px;font-size:10px}h1 {font-size:38px}.phase-status {margin-top:7px}.progress {margin-top:5px}.preview-actions {margin-top:7px}.preview-actions a,.preview-actions button {padding:6px 12px;min-height:32px}}
</style>
