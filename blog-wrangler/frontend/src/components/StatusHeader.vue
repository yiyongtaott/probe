<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { UserRound, Sun, Moon, ArrowUpRight, Image, Eye, LayoutGrid, History, ChartNoAxesCombined, MoonStar, UsersRound, Cloud, MessagesSquare, Contact } from '@lucide/vue'
import { authState } from '../composables/useAuth'
import { light, gameMap } from '../composables/theme'
import { chatState } from '../composables/useChat'
import { useSync } from '../composables/useSync'
import { nextWallpaper } from '../desktop'

defineEmits(['settings','zen'])
const { displayNodes } = useSync()
const { lastSyncTime, syncFailed } = chatState
const live = computed(() => displayNodes.value.filter(d => d.isOnline).length)
const { authToken, authName } = authState()
const links = computed(() => [
  { id:'overview', label:'Monitor', name:'概览', icon:LayoutGrid },
  { id:'history', label:'History', name:'历史', icon:History },
  { id:'statistics', label:'Stats', name:'统计', icon:ChartNoAxesCombined },
  { id:'sleep', label:'Sleep', name:'睡眠', icon:MoonStar },
  { id:'visitors', label:'Visitors', name:'访客', icon:UsersRound },
  { id:'chat', label:'Chat', name:'聊天', icon:MessagesSquare },
  { id:'about', label:'About', name:'档案', icon:Contact },
  ...(authToken.value ? [{ id:'resources', label:'CF', name:'资源', icon:Cloud }] : []),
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
    const hash = location.hash.slice(1)
    const sections = links.value.map(({id}) => ({
      id, top:document.getElementById(id)?.getBoundingClientRect().top ?? Infinity,
    }))
    const chosen = sections.find(s => s.id === hash)
    const threshold = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 4
    // Chat and visitors share a row on desktop. About shares the overview window.
    if (chosen && (Math.abs(chosen.top - threshold) < 8 || (atBottom && chosen.top >= threshold - 10 && chosen.top < innerHeight) ||
      (chosen.id === 'about' && window.scrollY < 8))) {
      active.value = hash
      return
    }
    const here = sections.filter(s => s.id !== 'about' && (s.top <= threshold || atBottom))
    active.value = here.sort((a,b) => b.top-a.top)[0]?.id || 'overview'
  })
}
onMounted(() => {
  window.addEventListener('scroll', markSection, { passive:true })
  window.addEventListener('resize', markSection)
  window.addEventListener('hashchange',markSection)
  observer = new ResizeObserver(markSection)
  observer.observe(document.body)
  markSection()
})
onUnmounted(() => {
  window.removeEventListener('scroll', markSection)
  window.removeEventListener('resize', markSection)
  window.removeEventListener('hashchange',markSection)
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <header class="masthead">
    <div class="bar">
      <a class="logo" href="#overview" aria-label="FLandre.Sys 概览">FLandre.Sys</a>
      <nav aria-label="主导航">
        <a v-for="(item,index) in links" :key="item.id" :href="'#'+item.id"
          :aria-current="active===item.id ? 'location' : undefined" :title="item.name" class="inline">
          <component :is="item.icon" /><span class="number">0{{index+1}}</span><span class="label">{{item.label}}</span><span class="cn">{{item.name}}</span>
        </a>
      </nav>
      <div v-if="!gameMap" class="actions inline">
        <a href="#devices" class="counter inline" :class="{live:live && !syncFailed}" title="在线设备" aria-label="在线设备">
          <i class="dot"/>{{ !lastSyncTime || syncFailed ? '—' : live+'/'+displayNodes.length }}
        </a>
        <button class="icon-btn quiet" title="切换壁纸" aria-label="切换壁纸" @click="nextWallpaper"><Image/></button>
        <button id="zen-toggle" class="icon-btn quiet" title="赏图" aria-label="赏图" @click="$emit('zen')"><Eye/></button>
        <button class="icon-btn quiet" :title="toggleLabel" :aria-label="toggleLabel" @click="toggleTheme">
          <Sun v-if="!light" /><Moon v-else />
        </button>
        <a class="icon-btn quiet home" href="https://yiyongtaott.github.io/.yyt/" title="返回首页" aria-label="返回首页"><ArrowUpRight /></a>
        <button class="btn account" @click="$emit('settings','account')" :aria-label="authToken ? '账号设置' : '登录'">
          <UserRound /><span class="ellipsis">{{ authToken ? (authName || '账号') : '登录' }}</span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.masthead {position:sticky;top:12px;z-index:15;margin:0 auto var(--gap);width:min(1420px,100% - 36px)}
.bar {height:var(--bar);display:flex;align-items:center;justify-content:space-between;gap:12px;
  background:var(--top);border:var(--border-subtle);backdrop-filter:var(--frost);border-radius:12px;
  padding:0 12px 0 18px;box-shadow:var(--shadow);font:600 13px/1.4 var(--mono)}
.logo {font-size:17px;white-space:nowrap;letter-spacing:-.04em}
nav {display:flex;gap:3px;color:var(--muted)}
nav a {border-radius:9px;gap:5px;padding:8px 10px;justify-content:center}
nav a:not([aria-current]):hover {color:var(--text);background:var(--raised)}
nav [aria-current] {color:var(--accent-ink);background:var(--accent);box-shadow:0 0 14px -5px var(--accent-glow)}
.number {font-size:11px}
nav a:not([aria-current]) .number {color:var(--accent-arch)}
nav svg,.cn {display:none}
.actions {gap:2px}
.counter {padding:6px 10px;background:var(--raised);border-radius:12px;margin-right:7px}
.counter.live {color:var(--green);background:var(--green-soft)}
.actions .icon-btn {width:34px;height:34px;min-height:34px}
.account {max-width:100px;min-height:34px;padding:6px 10px;margin-left:6px}
@media(max-width:1330px) {nav a {padding:8px 6px}.bar{font-size:12px}}
@media(max-width:1160px) {
  nav a {gap:4px}
  .label {display:none}
  .cn {display:block}
}
@media(max-width:1010px) {
  .number {display:none}
  nav a {padding:9px 8px}
  .bar {padding:0 9px;gap:5px}
  .account span {display:none}
}
@media(max-width:881px) {
  .masthead {width:calc(100% - 20px)}
  .bar {flex-wrap:wrap;height:auto;padding:5px 8px;gap:2px;min-height:var(--bar)}
  nav {order:3;width:100%;justify-content:space-between}
  nav a {padding:5px 0;flex:1;font-size:12px;min-height:34px}
  nav svg.lucide {display:block;width:15px;height:15px}
  .account {margin-left:2px;padding:5px 7px}
  .logo {font-size:15px}
  .counter {margin-right:0;padding:5px 7px}
}
@media(max-width:574px) {
  nav svg.lucide {display:none}
  .actions {gap:0}
  .home {display:none}
}
@media(max-width:375px) {
  .bar {padding-inline:5px}
  .logo {font-size:13px}
  .actions .icon-btn,.account {width:30px}
  .counter {gap:4px;padding:5px;font-size:11px}
  nav {gap:1px}
}
</style>
