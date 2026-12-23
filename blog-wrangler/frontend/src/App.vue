<script setup>
import { onMounted, onBeforeUnmount, ref, nextTick, defineAsyncComponent } from 'vue'
import { ArrowUp, ArrowUpRight, Eye } from '@lucide/vue'
import DesktopDecor from './components/DesktopDecor.vue'
import MusicPlayer from './components/MusicPlayer.vue'
import { imageCredits } from '../media/library'
import StatusHeader from './components/StatusHeader.vue'
import Panorama from './components/Panorama.vue'
import DeviceCards from './components/DeviceCards.vue'
import DailyBrief from './components/DailyBrief.vue'
import OnlineUsers from './components/OnlineUsers.vue'
import ChatPanel from './components/ChatPanel.vue'
import HistoryPanel from './components/HistoryPanel.vue'
import SleepCharts from './components/SleepCharts.vue'
import ResourcePanel from './components/ResourcePanel.vue'
import SettingsDialog from './components/SettingsDialog.vue'
import TabPresence from './components/TabPresence.vue'

import { chatState } from './composables/useChat'
import { useHeartbeat } from './composables/useHeartbeat'
import { quotaWarning } from './composables/requests'
import { useAuth } from './composables/useAuth'
import { useAi } from './composables/useAi'
import { gameMap, light } from './composables/theme'
import { spriteGameUrl } from './game-entry'
import { createScarletTint } from './scarlet/theme'

const ScarletEntry = defineAsyncComponent(() => import('./components/ScarletEntry.vue'))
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
const ai = useAi()
const settings = ref(null)
const openSettings = tab => settings.value?.open(tab)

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
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', resume)
  resume()
  hb.start()
  auth.restoreLogin(ai)
  ai.loadDailySummary()
})

onBeforeUnmount(() => {
  tint?.restore()
  if (gameMap) return
  pause()
  window.removeEventListener('keydown', onEscape)
  document.removeEventListener('visibilitychange', resume)
  window.removeEventListener('pagehide', pause)
  window.removeEventListener('pageshow', resume)
  hb.stop()
})
</script>

<template>
  <DesktopDecor :zen="zen" :busy="scarletActive || gameMap" />
  <button v-if="zen" class="btn restore" ref="restore" @click="toggleZen"><Eye/>还原界面</button>
  <div class="workspace" :class="{'zen-hidden':zen}" :inert="gameMap || zen || scarletActive">
    <a class="skip" href="#devices">跳至设备状态</a>
    <StatusHeader @zen="toggleZen" @settings="openSettings" />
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
      <ResourcePanel v-if="!gameMap" />
    </main>
    <footer class="shell space">
      <a href="https://yiyongtaott.github.io/.yyt/" class="inline">© FlandreTiamat <ArrowUpRight /></a>
      <a :href="imageCredits" class="credits">Kiki · Tyson Tan · CC BY-SA 4.0</a>
      <a class="inline" href="#overview">回到顶部 <ArrowUp /></a>
    </footer>
    <MusicPlayer @settings="openSettings" />
    <SettingsDialog v-if="!gameMap" ref="settings" />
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
