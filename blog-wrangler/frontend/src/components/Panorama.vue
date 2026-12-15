<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { CalendarDays, UsersRound, ChevronRight, Gamepad2, ArrowUpRight } from '@lucide/vue'
import { useHeartbeat } from '../composables/useHeartbeat'
import { chatState } from '../composables/useChat'
import { light, gameMap, snapshot } from '../composables/theme'

const gameUrl = computed(() => {
  const url = new URL('https://destroy.spritefusion.com/x?from=badge')
  url.searchParams.set('url', 'flandretiamat.dpdns.org/map-' + (light.value ? 'light' : 'dark'))
  return url.href
})

const { onlineCount } = useHeartbeat()
const { lastSyncTime, syncFailed } = chatState
const now = ref(snapshot?.at || Date.now())
const dateFormat = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai', year:'numeric',month:'long',day:'numeric',weekday:'long'})
const date = computed(() => dateFormat.format(now.value))
let timer
function tick() {
  clearInterval(timer)
  if (document.hidden) return
  now.value = Date.now()
  timer = setInterval(() => { now.value = Date.now() }, 60000)
}
onMounted(() => {
  if (gameMap) return
  tick()
  document.addEventListener('visibilitychange', tick)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', tick)
})
</script>

<template>
  <section id="overview" class="hero" aria-label="概览">
    <div class="landscape pixel" aria-hidden="true">
      <img v-if="gameMap" :src="snapshot.image" alt="" width="600" height="136">
      <i class="beacon"></i><i class="star"></i><i class="star second"></i><i class="star third"></i>
      <i class="reflection"></i><i class="reflection far"></i>
    </div>
    <div class="intro enter">
      <p class="signal inline" :class="{ready:lastSyncTime && !syncFailed}">
        <span class="dot"></span>
        {{ gameMap ? 'Probe' : syncFailed ? '同步中断' : lastSyncTime ? '实时同步' : '正在同步' }}
      </p>
      <h1>FlandreTiamat</h1>
      <div class="meta">
        <span class="inline"><CalendarDays />{{ date }}</span>
        <span v-if="!gameMap" class="divider"></span>
        <a v-if="!gameMap" class="inline" href="#visitors"><UsersRound />{{ onlineCount==='—' ? '访客' : onlineCount+' 人在线' }}<ChevronRight /></a>
      </div>
    </div>
    <!-- /x hides the default Wikipedia form before the game script reads the map URL. -->
    <a v-if="!gameMap" class="play inline" :href="gameUrl"
      target="_blank" rel="noopener noreferrer" aria-label="摧毁本站，在新标签页打开 Sprite Fusion 游戏"
      title="在新标签页打开 Sprite Fusion 游戏">
      <Gamepad2 />摧毁本站<ArrowUpRight />
    </a>
  </section>
</template>

<style scoped>
.hero {position:relative;isolation:isolate;background:#161b3b;border-radius:22px;margin-top:24px;overflow:hidden;color:white;
  width:100%;aspect-ratio:600/130;display:flex;align-items:center;box-shadow:var(--shadow)}
.landscape {position:absolute;z-index:-2;right:0;top:50%;transform:translateY(-50%);width:100%;height:auto;aspect-ratio:600/136;
  background:url('../assets/twilight.png') center / 100% 100% no-repeat}
[data-theme=light] .landscape {background-image:url('../assets/daylight.png')}
[data-theme=light] .hero {background-color:#47769e}
.hero::after {content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#080b21b0 0%,#0c113579 39%,transparent 63%);
  border-radius:inherit;box-shadow:inset 0 0 0 1px #c2c3ff20}
[data-theme=light] .hero::after {background:linear-gradient(90deg,#081830b3,#101c4575 41%,transparent 62%)}
.intro {padding:26px 4%;text-shadow:0 1px 4px #081124aa}
.signal {background:#13193399;border-radius:16px;border:1px solid #d0d6ff2b;padding:4px 11px;font-size:12px;letter-spacing:.08em;gap:9px}
.signal .dot {background:#ffcb86}
.ready .dot {background:#76f6c5;box-shadow:0 0 0 3px #5bffbb27}
h1 {font:600 clamp(50px,5.25vw,73px)/1.14 var(--brand);margin:8px 0 14px;letter-spacing:-.04em;text-shadow:0 4px 0 #23254bbf}
.meta {display:flex;gap:16px;align-items:center;font-weight:500;font-size:14px;color:#f1efff}
.meta a:hover {color:#a7ffdb}
.meta a svg:last-child {width:14px;margin-left:-3px}
.meta svg.lucide {width:16px;height:16px}
.divider {height:12px;width:1px;background:#c0c9fb70}
.play {position:absolute;right:22px;bottom:20px;min-height:44px;padding:0 14px;gap:8px;
  font-size:14px;font-weight:600;color:white;background:#131933e6;border:1px solid #ffffff57;
  border-radius:13px;box-shadow:0 3px 0 #08112480;transition:background .16s,transform .16s}
.play svg:first-child {width:22px;height:22px;color:#8fffd3}
.play svg:last-child {width:15px;height:15px}
.play:hover,.play:focus-visible {background:#263359;transform:translateY(-2px)}
.play:active {transform:translateY(1px)}
@media(max-width:760px){
  .play {right:12px;top:8px;bottom:auto;padding:0 10px;gap:5px;font-size:12px}
}
[data-map] .hero .landscape {background-image:none}
.landscape i {position:absolute}
.landscape img {width:100%;height:100%;display:block}
.beacon {left:83%;top:7.35%;width:3px;height:3px;background:#ffca72;box-shadow:0 0 9px 3px #ff784a;animation:blink 4s ease infinite}
.star {top:14%;left:56%;width:4px;height:4px;background:#fff9d1;animation:blink 4.5s ease-in-out infinite;box-shadow:0 0 6px #fff7b6}
.star::before,.star::after {content:"";position:absolute;inset:-4px 1px;background:#fffacf}
.star::after {inset:1px -3px}
.second {left:74%;top:28%;animation-delay:-1s}
.third {left:37%;top:23%;animation-delay:-3s}
.reflection {left:61.5%;top:75%;height:2px;width:3%;background:#fff6cb;animation:shimmer 3s steps(8) infinite}
.far {top:86%;left:64%;width:2.7%;animation-delay:-1s}
[data-theme=light] .star {display:none}
@keyframes blink {0%,30%,100%{opacity:.08}65%{opacity:1}}
@keyframes shimmer {0%,100%{opacity:.15;transform:translateX(-14px) scaleX(.5)}50%{opacity:.88;transform:translateX(12px)}}
@media(max-width:980px){
  .hero {min-height:0;aspect-ratio:4}
  .landscape {width:111%;right:-5%}
  h1 {font-size:5.9vw}
  .intro {padding-block:18px}
  .meta {font-size:12px;gap:10px}
}
@media(max-width:760px){
  .hero {margin-top:16px;aspect-ratio:auto;min-height:185px;border-radius:var(--round)}
  .landscape {width:830px;right:-75px}
  .intro {padding:20px 22px}
  h1 {font-size:clamp(36px,7.6vw,48px)}
}
@media(max-width:600px){
  .hero {align-items:flex-end;min-height:215px}
  .landscape {width:990px;right:calc(14% - 168px)}
  .hero::after,[data-theme=light] .hero::after {
    background:linear-gradient(0deg,#090f29f2 0%,#101637b5 30%,transparent 56%)
  }
  .intro {padding:18px 20px;width:100%}
  h1 {font-size:clamp(37px,10.6vw,54px);margin:5px 0 10px}
  .signal {position:absolute;top:15px;left:16px;font-size:11px}
  .intro.enter {animation:none}
  .meta {gap:10px}
  .meta .inline {gap:5px}
  .meta svg.lucide {width:14px;height:14px}
}
@media(max-width:385px) {
  .intro {padding:16px}
  .hero {min-height:196px}
  .landscape {width:910px;right:calc(14% - 155px)}
  .meta {gap:7px;font-size:11px}
  .meta a svg:last-child {display:none}
}
</style>
