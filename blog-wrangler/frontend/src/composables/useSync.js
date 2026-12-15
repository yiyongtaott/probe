import { snapshot } from './theme'
import { computed } from 'vue'
import { chatState } from './useChat'
import { BABY_DEVICE_ID, DEFAULT_PUBLIC_DEVICES, formatBeijing } from '../utils/helpers'
import { isLoggedIn } from './useAuth'

function statusLabel(value) {
  if (!value || value === 'unknown') return '暂无活动'
  if (/^https?:\/\//i.test(value)) {
    try { return new URL(value).hostname } catch {}
  }
  return value
}

const displayNodes = computed(() => {
  const now = snapshot?.at || Date.now()
  const {devices, lastSeen, extra, times} = chatState.rawData.value
  const ids = [...DEFAULT_PUBLIC_DEVICES]
  if (isLoggedIn()) ids.push(BABY_DEVICE_ID)
  for (const id of Object.keys(devices)) {
    if (id !== BABY_DEVICE_ID && !ids.includes(id) && now-lastSeen[id]<259200000) ids.push(id)
  }
  return ids.map(id => {
    const seen = Number(lastSeen[id])
    const unknown = !seen || chatState.syncFailed.value
    return {
      id,
      type: id === BABY_DEVICE_ID ? 'baby' : DEFAULT_PUBLIC_DEVICES.includes(id) ? id : 'unknown',
      status: statusLabel(devices[id]),
      extra: extra[id] || {},
      unknown,
      isOnline: !unknown && now - seen < 600000,
      lastUpdate: seen ? formatBeijing(seen) : times[id] || '',
    }
  })
})

export function useSync() {
  return { displayNodes }
}
