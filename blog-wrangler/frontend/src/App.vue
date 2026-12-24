<script setup>
import { computed, onMounted, onBeforeUnmount, ref, nextTick, defineAsyncComponent, watch } from 'vue'
import { ArrowUp, ArrowUpRight, Eye, LayoutGrid, History, ChartNoAxesCombined, MoonStar, UsersRound, MessagesSquare, Contact, Cloud, Image, Timer, Settings, Sun, Moon, PlayCircle, Share2, Palette, RotateCw } from '@lucide/vue'
import DesktopDecor from './components/DesktopDecor.vue'
import MusicPlayer from './components/MusicPlayer.vue'
import { imageCredits } from '../media/library'
import { autoRotate, WALLPAPER_ROTATION_MS, setAutoRotate } from '../media/library'
import StatusHeader from './components/StatusHeader.vue'
import Panorama from './components/Panorama.vue'
import DeviceCards from './components/DeviceCards.vue'
import DailyBrief from './components/DailyBrief.vue'
import OnlineUsers from './components/OnlineUsers.vue'
import ChatPanel from './components/ChatPanel.vue'
import HistoryPanel from './components/HistoryPanel.vue'
import SleepCharts from './components/SleepCharts.vue'
import TabPresence from './components/TabPresence.vue'
import FocusTimer from './components/FocusTimer.vue'

import { chatState } from './composables/useChat'
import { useHeartbeat } from './composables/useHeartbeat'
import { quotaWarning } from './composables/requests'
import { useAuth } from './composables/useAuth'
import { useAi } from './composables/useAi'
import { gameMap, light } from './composables/theme'
import { spriteGameUrl } from './game-entry'
import { createScarletTint } from './scarlet/theme'
import { nextWallpaper } from './desktop'
import { toggleTheme as switchTheme } from './composables/appearance'

const ScarletEntry = defineAsyncComponent(() => import('./components/ScarletEntry.vue'))
const ResourcePanel = defineAsyncComponent(() => import('./components/ResourcePanel.vue'))
const SettingsDialog = defineAsyncComponent(() => import('./components/SettingsDialog.vue'))
const WallpaperPicker = defineAsyncComponent(() => import('./components/WallpaperPicker.vue'))
const CommandPalette = defineAsyncComponent(() => import('./components/CommandPalette.vue'))
const scarletActive = ref(false), scarletLight = ref(false)
let tint, launcher
function beginScarlet() {
  if (gameMap || scarletActive.value) return
  launcher = document.activeElement
  scarletLight.value = light.value
  tint = createScarletTint(scarletLight.value)
  tint.apply(0)
  scarletActive.value = true
}
function tintScarlet(progress) { tint?.apply(progress) }
async function cancelScarlet() {
  scarletActive.value = false
  tint?.restore(); tint = null
  await nextTick()
  if (launcher?.isConnected) launcher.focus({preventScroll:true})
}
function enterGame() { location.assign(spriteGameUrl(scarletLight.value)) }

const zen = ref(false)
const restore = ref(null)
async function toggleZen() {
  zen.value = !zen.value
  await nextTick()
  const target = zen.value ? restore.value : document.getElementById('zen-toggle')
  target?.focus({preventScroll:true})
}

function onEscape(event) {
  if (scarletActive.value && event.key === 'Escape') return cancelScarlet()
  if (zen.value && event.key === 'Escape') toggleZen()
}

const hb = useHeartbeat()
const auth = useAuth()
const { authToken } = auth
const ai = useAi()
const settings = ref(null)
const showSettings = ref(false)
let settingsLoading = false
async function openSettings(tab) {
  showSettings.value = true
  if (settings.value) return settings.value.open(tab)
  if (settingsLoading) return
  settingsLoading = true
  await nextTick()
  for (let i = 0; i < 100 && !settings.value; i++) await new Promise(resolve => setTimeout(resolve, 20))
  settingsLoading = false
  settings.value?.open(tab)
}
const wallpapers = ref(null)
const showWallpapers = ref(false)
let wallpapersLoading = false
async function openWallpapers() {
  showWallpapers.value = true
  if (wallpapers.value) return wallpapers.value.open()
  if (wallpapersLoading) return
  wallpapersLoading = true
  await nextTick()
  for (let i = 0; i < 100 && !wallpapers.value; i++) await new Promise(resolve => setTimeout(resolve, 20))
  wallpapersLoading = false
  wallpapers.value?.open()
}
const focus = ref(null)
const openFocus = () => focus.value?.open()
const commandPalette = ref(null)
const showCommands = ref(false)
let commandsLoading = false
async function openCommands() {
  showCommands.value = true
  if (commandPalette.value) return commandPalette.value.open()
  if (commandsLoading) return
  commandsLoading = true
  await nextTick()
  for (let i = 0; i < 100 && !commandPalette.value; i++) await new Promise(resolve => setTimeout(resolve, 20))
  commandsLoading = false
  commandPalette.value?.open()
}
function onCommandKey(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    if (document.querySelector('dialog[open]')) return
    event.preventDefault()
    openCommands()
  }
}
const go = id => { location.hash = '#' + id }
const commands = computed(() => {
  const list = [
    { id:'overview', label:'跳至概览', hint:'页面', icon:LayoutGrid, run:()=>go('overview') },
    { id:'history', label:'跳至活动历史', hint:'页面', icon:History, run:()=>go('history') },
    { id:'statistics', label:'跳至活动统计', hint:'页面', icon:ChartNoAxesCombined, run:()=>go('statistics') },
    { id:'sleep', label:'跳至睡眠', hint:'页面', icon:MoonStar, run:()=>go('sleep') },
    { id:'visitors', label:'跳至访客', hint:'页面', icon:UsersRound, run:()=>go('visitors') },
    { id:'chat', label:'跳至聊天', hint:'页面', icon:MessagesSquare, run:()=>go('chat') },
    { id:'about', label:'跳至档案', hint:'页面', icon:Contact, run:()=>go('about') },
  ]
  if (authToken.value) list.push({ id:'resources', label:'跳至资源', hint:'页面', icon:Cloud, run:()=>go('resources') })
  list.push(
    { id:'wallpaper', label:'打开壁纸与收藏', hint:'工具', icon:Image, run:openWallpapers },
    { id:'wallpaper-rotate', label:autoRotate.value ? '暂停自动轮换' : '开启自动轮换', hint:'外观', icon:RotateCw, run:()=>setAutoRotate(!autoRotate.value) },
    { id:'focus', label:'打开专注计时', hint:'工具', icon:Timer, run:openFocus },
    { id:'share-card', label:'生成活动分享卡片', hint:'统计', icon:Share2, run:()=>window.dispatchEvent(new Event('probe:open-share-card')) },
    { id:'settings', label:'打开个人设置', hint:'工具', icon:Settings, run:()=>openSettings('account') },
    { id:'appearance', label:'打开外观设置', hint:'工具', icon:Palette, run:()=>openSettings('appearance') },
    { id:'media-settings', label:'打开图片与音乐设置', hint:'工具', icon:Image, run:()=>openSettings('media') },
    { id:'theme', label:light.value ? '切换为浅色主题' : '切换为深色主题', hint:'外观', icon:light.value ? Sun : Moon, run:switchTheme },
    { id:'zen', label:'切换赏图模式', hint:'外观', icon:Eye, run:toggleZen },
    { id:'music', label:'播放或暂停音乐', hint:'音乐', icon:PlayCircle, run:()=>window.dispatchEvent(new Event('probe:toggle-music')) },
  )
  return list
})

let syncTimer
function pause() {
  clearInterval(syncTimer)
  syncTimer = null
}
function resume(event) {
  if (event?.type === 'pageshow' && event.persisted) cancelScarlet()
  if (document.hidden) return pause()
  if (syncTimer) return
  chatState.syncAllData()
  syncTimer = setInterval(() => chatState.syncAllData(), 10000)
}

let wallpaperTimer
function syncWallpaperRotation() {
  clearInterval(wallpaperTimer)
  wallpaperTimer = null
  if (gameMap || !autoRotate.value) return
  wallpaperTimer = setInterval(() => {
    if (!document.hidden) nextWallpaper()
  }, WALLPAPER_ROTATION_MS)
}

onMounted(async () => {
  if (gameMap) {
    await Promise.all([chatState.syncAllData(),ai.loadDailySummary()])
    await nextTick()
    await document.fonts.ready
    await Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))
    document.documentElement.dataset.gameReady='true'
    document.documentElement.classList.remove('map-loading')
    return
  }
  window.addEventListener('keydown', onEscape)
  window.addEventListener('keydown', onCommandKey)
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', resume)
  resume()
  syncWallpaperRotation()
  hb.start()
  auth.restoreLogin(ai)
  ai.loadDailySummary()
})

onBeforeUnmount(() => {
  tint?.restore()
  if (gameMap) return
  pause()
  clearInterval(wallpaperTimer)
  window.removeEventListener('keydown', onEscape)
  window.removeEventListener('keydown', onCommandKey)
  document.removeEventListener('visibilitychange', resume)
  window.removeEventListener('pagehide', pause)
  window.removeEventListener('pageshow', resume)
  hb.stop()
})
watch(autoRotate, syncWallpaperRotation)
</script>

<template>
  <DesktopDecor :zen="zen" :busy="scarletActive || gameMap" />
  <button v-if="zen" class="btn restore" ref="restore" @click="toggleZen"><Eye/>还原界面</button>
  <div class="workspace" :class="{'zen-hidden':zen}" :inert="gameMap || zen || scarletActive">
    <a class="skip" href="#devices">跳至设备状态</a>
    <StatusHeader @zen="toggleZen" @settings="openSettings" @wallpapers="openWallpapers" @focus="openFocus" @command="openCommands" />
    <main class="shell">
      <Panorama @destroy="beginScarlet" />
      <p v-if="quotaWarning" role="alert" class="notice">{{ quotaWarning }}</p>
      <DeviceCards />
      <DailyBrief />
      <HistoryPanel @settings="openSettings" />
      <SleepCharts />
      <div class="community section" id="visitors">
        <OnlineUsers @settings="openSettings" />
        <ChatPanel @settings="openSettings" />
      </div>
      <ResourcePanel v-if="!gameMap && authToken" />
    </main>
    <footer class="shell space">
      <a href="https://yiyongtaott.github.io/.yyt/" class="inline">© FlandreTiamat <ArrowUpRight /></a>
      <a :href="imageCredits" class="credits">Kiki · Tyson Tan · CC BY-SA 4.0</a>
      <a class="inline" href="#overview">回到顶部 <ArrowUp /></a>
    </footer>
    <MusicPlayer @settings="openSettings" />
    <SettingsDialog v-if="!gameMap && showSettings" ref="settings" />
    <WallpaperPicker v-if="!gameMap && showWallpapers" ref="wallpapers" />
    <FocusTimer v-if="!gameMap" ref="focus" />
    <CommandPalette v-if="!gameMap && showCommands" ref="commandPalette" :actions="commands" />
  </div>
  <Teleport to="body">
    <ScarletEntry v-if="scarletActive" embedded :is-light="scarletLight" @progress="tintScarlet" @cancel="cancelScarlet" @complete="enterGame" />
  </Teleport>
  <TabPresence v-if="!gameMap" />
</template>

<style scoped>
.workspace {transition:opacity .32s;padding-top:12px}
.workspace[inert] {pointer-events:none}
.workspace.zen-hidden {opacity:0}
.restore {position:fixed;top:16px;right:16px;z-index:30;background:var(--top)}
:global(html:has(.restore)) {overflow:hidden}
:global(html:has(.inline-scene)) {overflow:hidden}
:global(.scarlet-tinting .workspace *) {transition:none!important;animation-play-state:paused!important}
:global(.scarlet-tinting .workspace) {--frost:none}

footer {flex-wrap:wrap}
.credits {font:11px var(--mono)}
@media(max-width:650px){.credits {order:3;width:100%}}
.skip {position:fixed;z-index:100;top:-100px;left:16px;padding:10px 16px;background:var(--surface);border-radius:9px}
.skip:focus {top:12px}
.community {display:grid;grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);gap:var(--gap)}
footer {padding-block:24px 130px;color:var(--muted);font-size:13px}
footer a {padding-block:6px}
footer a:hover {color:var(--accent)}
footer svg.lucide {width:15px;height:15px}
@media(max-width:980px){.community{grid-template-columns:100%}}
@media(max-width:760px){footer {padding-bottom:calc(130px + env(safe-area-inset-bottom))}}
</style>
