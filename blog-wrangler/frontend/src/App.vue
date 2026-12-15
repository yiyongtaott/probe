<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { ArrowUp, ArrowUpRight } from '@lucide/vue'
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

import { chatState } from './composables/useChat'
import { useHeartbeat } from './composables/useHeartbeat'
import { quotaWarning } from './composables/requests'
import { useAuth } from './composables/useAuth'
import { useAi } from './composables/useAi'
import { gameMap } from './composables/theme'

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
function resume() {
  if (document.hidden) return pause()
  if (syncTimer) return
  chatState.syncAllData()
  syncTimer = setInterval(() => chatState.syncAllData(), 10000)
}

onMounted(() => {
  if (gameMap) {
    chatState.syncAllData()
    ai.loadDailySummary()
    return
  }
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', resume)
  resume()
  hb.start()
  auth.restoreLogin(ai)
  ai.loadDailySummary()
})

onBeforeUnmount(() => {
  if (gameMap) return
  pause()
  document.removeEventListener('visibilitychange', resume)
  window.removeEventListener('pagehide', pause)
  window.removeEventListener('pageshow', resume)
  hb.stop()
})
</script>

<template>
  <a class="skip" href="#devices">跳至设备状态</a>
  <StatusHeader @settings="openSettings" />
  <main class="shell">
    <Panorama />
    <p v-if="quotaWarning" role="alert" class="notice">{{ quotaWarning }}</p>
    <DeviceCards />
    <DailyBrief />
    <HistoryPanel @settings="openSettings" />
    <SleepCharts />
    <div v-if="!gameMap" class="community section" id="visitors">
      <OnlineUsers @settings="openSettings" />
      <ChatPanel @settings="openSettings" />
    </div>
    <ResourcePanel v-if="!gameMap" />
  </main>
  <footer class="shell space">
    <a href="https://yiyongtaott.github.io/.yyt/" class="inline">© FlandreTiamat <ArrowUpRight /></a>
    <a class="inline" href="#overview">回到顶部 <ArrowUp /></a>
  </footer>
  <SettingsDialog v-if="!gameMap" ref="settings" />
</template>

<style scoped>
.skip {position:fixed;z-index:100;top:-100px;left:16px;padding:10px 16px;background:var(--surface);border-radius:9px}
.skip:focus {top:12px}
.community {display:grid;grid-template-columns:minmax(0,1.18fr) minmax(0,1fr);gap:var(--gap)}
footer {padding-block:24px 38px;color:var(--muted);font-size:13px}
footer a {padding-block:6px}
footer a:hover {color:var(--accent)}
footer svg.lucide {width:15px;height:15px}
@media(max-width:980px){.community{grid-template-columns:100%}}
@media(max-width:760px){footer {padding-bottom:calc(90px + env(safe-area-inset-bottom))}}
</style>
