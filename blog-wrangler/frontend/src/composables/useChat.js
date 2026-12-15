import { gameMap, snapshot } from './theme'
import { nextTick, ref, watch } from 'vue'
import { request, paused, retryDelay } from './requests'
import { API_BASE, formatBeijing } from '../utils/helpers'
import { authHeaders, authState } from './useAuth'

const chatInput = ref('')
const chatMessages = ref([])
const realtimeMessages = ref([])
const newMessageCount = ref(0)
const lastSyncTime = ref('')
const syncFailed = ref(false)
const sending = ref(false)
const sendError = ref('')
const logContainerRef = ref(null)
const emptyDevices = () => ({ devices: {}, times: {}, lastSeen: {}, extra: {} })
const rawData = ref(emptyDevices())
const { authToken } = authState()
let syncing = false, refreshPending = false, retryAt = 0, failures = 0, lastMsgId = 0

watch(authToken, () => {
  rawData.value = emptyDevices()
  lastSyncTime.value = ''
  realtimeMessages.value = []
  retryAt = 0
  syncAllData()
}, { flush: 'sync' })

function applyDevices(next) {
  const prev = rawData.value
  for (const [id, status] of Object.entries(next.devices)) {
    if (prev.devices[id] === status) continue
    realtimeMessages.value.push({ device:id, status, timestamp:next.lastSeen[id] })
  }
  realtimeMessages.value = realtimeMessages.value.sort((a,b) => a.timestamp-b.timestamp).slice(-60)
  rawData.value = next
}

function atBottom(el) {
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight <= 36
}

function scrollToBottom() {
  const el = logContainerRef.value
  if (el) el.scrollTop = el.scrollHeight
  newMessageCount.value = 0
}

function handleScroll() {
  if (atBottom(logContainerRef.value)) newMessageCount.value = 0
}

function applyMessages(batch) {
  const incoming = batch.filter(msg => msg.id > lastMsgId).sort((a,b) => a.id-b.id)
  if (!incoming.length) return
  const follow = !lastMsgId || atBottom(logContainerRef.value)
  lastMsgId = incoming.at(-1).id
  chatMessages.value = [...chatMessages.value, ...incoming].slice(-100)
  if (follow) nextTick(scrollToBottom)
  else newMessageCount.value += incoming.length
}

async function syncAllData() {
  if ((!gameMap && document.hidden) || paused() || Date.now() < retryAt) return
  if (syncing) {
    refreshPending = true
    return
  }
  syncing = true
  const token = authToken.value
  try {
    const res = await request(API_BASE + '/api/sync?light=1&since=' + lastMsgId, { headers: authHeaders() })
    if (!res.ok) throw new Error('Sync failed')
    const data = await res.json()
    if (token !== authToken.value) return
    applyDevices(data.deviceData)
    applyMessages(data.chatHistory || [])
    failures = 0
    syncFailed.value = false
    lastSyncTime.value = formatBeijing(snapshot?.at || Date.now()).slice(11)
  } catch {
    if (token !== authToken.value) return
    syncFailed.value = true
    retryAt = Date.now() + retryDelay(++failures)
  } finally {
    syncing = false
    if (refreshPending) {
      refreshPending = false
      syncAllData()
    }
  }
}

async function sendChatMessage(userName, sessionId, isOnline) {
  const message = chatInput.value.trim()
  if (!message || !isOnline || sending.value) return
  sending.value = true
  sendError.value = ''
  try {
    const res = await request(API_BASE + '/api/chat', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ user:userName, message, sessionId })
    })
    if (!res.ok) throw new Error('Send failed')
    if (message === chatInput.value.trim()) chatInput.value = ''
    await syncAllData()
    scrollToBottom()
  } catch {
    sendError.value = '消息未发送，请重试。'
  } finally {
    sending.value = false
  }
}

export const chatState = {
  chatInput, chatMessages, realtimeMessages, newMessageCount, rawData,
  lastSyncTime, syncFailed, sending, sendError, logContainerRef,
  syncAllData, sendChatMessage, scrollToBottom, handleScroll,
}
