<script setup>
import WindowCard from './WindowCard.vue'
import { wallpaper, MASCOT_IMG } from '../desktop'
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
  <WindowCard id="overview" class="hero" aria-label="概览">
    <div id="about" class="profile">
      <div v-if="!gameMap" class="avatar"><img :src="MASCOT_IMG" alt=""></div>
      <div class="identity">
        <h1>FlandreTiamat</h1>
        <span class="alias">Lilith</span>
      </div>
      <div class="landscape" aria-hidden="true">
        <Transition name="art"><img :key="wallpaper" :src="gameMap ? snapshot.image : wallpaper" alt=""></Transition>
      </div>
    </div>
    <div class="meta">
      <span class="signal inline" :class="{ready:lastSyncTime && !syncFailed}">
        <i class="dot"></i>
        {{ gameMap ? 'Probe' : syncFailed ? '同步中断' : lastSyncTime ? '实时同步' : '正在同步' }}
      </span>
      <span class="inline date"><CalendarDays />{{ date }}</span>
      <a v-if="!gameMap" class="inline" href="#visitors"><UsersRound />{{ onlineCount==='—' ? '访客' : onlineCount+' 人在线' }}<ChevronRight /></a>
      <a v-if="!gameMap" class="play inline" :href="gameUrl" target="_blank" rel="noopener noreferrer"
        aria-label="摧毁本站，在新标签页打开 Sprite Fusion 游戏" title="在新标签页打开 Sprite Fusion 游戏">
        <Gamepad2 />摧毁本站<ArrowUpRight />
      </a>
    </div>
  </WindowCard>
</template>

<style scoped>
.hero {overflow:hidden}
.profile {display:flex;align-items:center;position:relative;isolation:isolate;font:500 14px/1.5 var(--mono);padding:36px 4%;gap:26px;min-height:182px}
.avatar {position:relative;width:110px;height:110px;flex:none;overflow:hidden;border-radius:50%;background:linear-gradient(135deg,#453961,#f38ba8);
  border:2px solid var(--accent);animation:halo 4s ease-in-out infinite;box-shadow:0 0 20px var(--accent-glow)}
.avatar img {position:absolute;width:265%;top:-50%;left:-70%;transition:transform .35s}
.avatar:hover img {transform:rotate(-7deg) scale(1.08)}
@keyframes halo {50%{box-shadow:0 0 0 6px var(--tint),0 0 30px var(--accent-glow)}}
h1 {font-size:clamp(24px,3vw,38px);letter-spacing:-.04em}
.alias {color:var(--accent);letter-spacing:.08em}
.landscape {position:absolute;inset:0 0 0 43%;overflow:hidden;z-index:-1;mask-image:linear-gradient(90deg,transparent,#000 44%)}
.landscape img {position:absolute;width:100%;height:100%;object-fit:cover;object-position:36% 36%;transform:scaleX(-1)}
.art-enter-active,.art-leave-active {transition:opacity .65s}
.art-enter-from,.art-leave-to {opacity:0}
.meta {border-top:var(--border-subtle);background:var(--titlebar);padding:8px var(--pad);display:flex;align-items:center;gap:24px;font:500 12px/1.6 var(--mono);color:var(--soft)}
.meta svg.lucide {width:15px;height:15px;color:var(--accent-arch)}
.meta a:hover {color:var(--accent)}
.meta a svg:last-child {width:13px}
.signal {color:var(--warn)}
.ready {color:var(--green)}
.play {margin-left:auto;color:var(--accent);padding:4px 9px;background:var(--tint);border-radius:7px}
.play:hover {box-shadow:0 0 0 1px var(--accent)}
.play svg.lucide {color:inherit}
[data-map] .landscape img {transform:none}
@media(max-width:800px){
  .profile {padding:104px var(--pad) 16px;gap:14px}
  .landscape {inset:0 0 auto;height:140px;mask-image:linear-gradient(0deg,transparent,#000 50%)}
  .landscape img {object-position:38% 32%}
  .avatar {width:clamp(64px,20vw,82px);height:auto;aspect-ratio:1}
  .identity {padding-top:16px}
  h1 {font-size:clamp(20px,6vw,28px)}
  .alias {font-size:12px}
  .meta {gap:12px;flex-wrap:wrap}
  .date {order:4;width:100%}
}
@media(max-width:420px){
  .meta {font-size:11px;gap:8px}
  .meta .inline {gap:4px}
  .play {padding:5px}
}
</style>
