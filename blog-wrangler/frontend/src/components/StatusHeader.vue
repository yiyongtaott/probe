<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  LayoutGrid, History, ChartNoAxesCombined, MoonStar, UsersRound, Cloud,
  UserRound, Sun, Moon, ArrowUpRight,
} from '@lucide/vue'
import { authState } from '../composables/useAuth'
import { light, gameMap } from '../composables/theme'

defineEmits(['settings'])
const { authToken, authName } = authState()
const links = computed(() => [
  { id:'overview', label:'概览', icon:LayoutGrid },
  { id:'history', label:'历史', icon:History },
  { id:'statistics', label:'统计', icon:ChartNoAxesCombined },
  { id:'sleep', label:'睡眠', icon:MoonStar },
  { id:'visitors', label:'访客', icon:UsersRound },
  ...(authToken.value ? [{ id:'resources', label:'资源', icon:Cloud }] : []),
].filter(link => !gameMap || ['overview','history','statistics','sleep'].includes(link.id)))
const active = ref('overview')
const toggleLabel = computed(() => light.value ? '切换到深色' : '切换到浅色')
function toggleTheme() {
  light.value = !light.value
  const theme = light.value ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name=theme-color]').content = light.value ? '#f3f5fc' : '#0d101c'
  try { localStorage.setItem('probe_theme', theme) } catch {}
}

let frame, observer
function markSection() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
    const section = [...links.value].reverse().find(link => {
      const el = document.getElementById(link.id)
      return el && (atBottom || el.getBoundingClientRect().top <= 110)
    })
    active.value = section?.id || 'overview'
  })
}
onMounted(() => {
  window.addEventListener('scroll', markSection, { passive:true })
  window.addEventListener('resize', markSection)
  observer = new ResizeObserver(markSection)
  observer.observe(document.body)
  markSection()
})
onUnmounted(() => {
  window.removeEventListener('scroll', markSection)
  window.removeEventListener('resize', markSection)
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <header class="masthead">
    <div class="shell bar">
      <a class="logo inline" href="#overview" aria-label="Probe 概览">
        <img class="pixel" width="34" height="34" src="/probe.svg" alt="">Probe
      </a>
      <nav aria-label="主导航">
        <a v-for="item in links" :key="item.id" :href="'#'+item.id"
          :aria-current="active===item.id ? 'location' : undefined" class="inline">
          <component :is="item.icon" />{{item.label}}
        </a>
      </nav>
      <div v-if="!gameMap" class="actions inline">
        <a class="inline home" href="https://yiyongtaott.github.io/.yyt/" aria-label="返回首页">
          <span>首页</span><ArrowUpRight />
        </a>
        <button class="icon-btn quiet" :title="toggleLabel" :aria-label="toggleLabel" @click="toggleTheme">
          <Sun v-if="!light" /><Moon v-else />
        </button>
        <button class="btn account" @click="$emit('settings','account')" :aria-label="authToken ? '账号设置' : '登录'">
          <UserRound /><span class="ellipsis">{{ authToken ? (authName || '账号') : '登录' }}</span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.masthead {position:sticky;top:0;z-index:15;background:var(--top);border-bottom:1px solid var(--line)}
.bar {height:var(--bar);display:flex;align-items:center;justify-content:space-between;gap:24px}
.logo {font:700 30px/1 var(--brand);letter-spacing:-1.1px;gap:10px}
nav {display:flex;gap:5px;align-items:stretch;color:var(--muted);height:100%}
nav a {position:relative;padding-inline:15px;justify-content:center;font-weight:600}
nav a:hover,.home:hover {color:var(--text)}
nav [aria-current] {color:var(--accent)}
nav [aria-current]::after {content:"";position:absolute;bottom:0;left:12px;right:12px;background:var(--accent);height:3px;border-radius:4px 4px 0 0}
.home {gap:2px;color:var(--muted);font-size:13px;white-space:nowrap;padding:8px 12px 8px 0}
.home svg.lucide {width:16px;height:16px}
.actions {gap:8px}
.account {max-width:132px}
@media(min-width:761px){.masthead{backdrop-filter:blur(14px)}}
@media(max-width:1050px){
  .bar {gap:10px}
  nav {gap:1px}
  nav a {padding-inline:10px}
  .home {padding-right:2px}
  .actions {gap:4px}
}
@media(min-width:761px) and (max-width:925px){
  nav svg.lucide,.home span {display:none}
  nav a {padding-inline:11px}
}
@media(max-width:760px){
  .logo {font-size:26px;gap:7px}
  .logo img {width:29px;height:29px}
  nav {position:fixed;z-index:15;bottom:0;left:0;right:0;gap:0;background:var(--top);backdrop-filter:blur(18px);
    height:auto;padding:6px 9px calc(6px + env(safe-area-inset-bottom));
    border-top:1px solid var(--edge);box-shadow:0 -5px 18px #0609180b}
  nav a {flex:1;flex-direction:column;gap:3px;padding:4px 2px;font-size:11px;min-height:49px;border-radius:11px}
  nav svg.lucide {width:20px;height:20px}
  nav [aria-current] {background:var(--tint)}
  nav [aria-current]::after {display:none}
  .account {min-height:35px;padding:6px 11px;max-width:104px}
  .actions {gap:5px}
}
@media(max-width:398px){
  .home span {display:none}
  .home {min-width:28px;justify-content:center}
  .home svg.lucide {width:18px;height:18px}
}
</style>
