import { computed } from 'vue'
import { chatState } from './useChat'
import { BABY_DEVICE_ID } from '../utils/helpers'
import { isLoggedIn } from './useAuth'

const DEFAULT_NODES = [
  { id: 'desktop', type: 'desktop' },
  { id: 'notebook', type: 'notebook' },
  { id: 'phone', type: 'phone' },
  { id: BABY_DEVICE_ID, type: 'baby' },
]

export function useSync() {
  const displayNodes = computed(() => {
    const now = Date.now()
    const nodes = []
    const rawData = chatState.rawData.value
    const defaultIds = DEFAULT_NODES.map(n => n.id)
    const loggedIn = isLoggedIn()

    DEFAULT_NODES.forEach(def => {
      // 私有设备（宝宝手机）仅登录后可见
      if (def.id === BABY_DEVICE_ID && !loggedIn) return
      const deviceId = def.id
      const lastSeenTs = rawData.lastSeen[deviceId] || 0
      let statusText = rawData.devices[deviceId] || (Object.keys(rawData.lastSeen).length ? '系统离线' : '状态未知')
      const extra = rawData.extra[deviceId] || {}

      if (statusText.includes('http')) {
        try { const u = new URL(statusText); statusText = 'Browsing: ' + u.hostname } catch (e) { /* ignore */ }
      }

      nodes.push({
        ...def,
        status: statusText,
        extra,
        isOnline: (now - lastSeenTs) < 600000,
        lastUpdate: rawData.times[deviceId] || '',
      })
    })

    Object.keys(rawData.devices).forEach(deviceId => {
      if (defaultIds.includes(deviceId)) return
      // 未登录时不展示私有设备（防 token 失效后残留旧同步数据）
      if (deviceId === BABY_DEVICE_ID && !loggedIn) return
      const lastSeenTs = rawData.lastSeen[deviceId] || 0
      if ((now - lastSeenTs) < 259200000) {
        let statusText = rawData.devices[deviceId] || '系统在线'
        if (statusText.includes('http')) {
          try { const u = new URL(statusText); statusText = 'Browsing: ' + u.hostname } catch (e) { /* ignore */ }
        }
        nodes.push({
          id: deviceId,
          type: 'unknown',
          status: statusText,
          extra: rawData.extra[deviceId] || {},
          isOnline: (now - lastSeenTs) < 600000,
          lastUpdate: rawData.times[deviceId] || '',
        })
      }
    })

    return nodes
  })

  return { displayNodes, rawData: chatState.rawData, getDeviceName: chatState.getDeviceName }
}
