import { ref } from 'vue'
import { gameMap, snapshot } from './theme'

export const quotaWarning = ref('')
let reset = 0
export const paused = () => Date.now() < reset
export const retryDelay = failures => Math.max(reset - Date.now(), Math.min(60000, 1500 * 2 ** Math.min(failures, 6)))

export async function request(url, options) {
  if (gameMap) {
    const path = new URL(url, location.href).pathname
    if ((options?.method || 'GET') !== 'GET' || !Object.hasOwn(snapshot, path)) {
      throw new Error('Unavailable in game snapshot')
    }
    return Response.json(snapshot[path])
  }
  const response = await fetch(url, options)
  if (!response.ok && (response.headers.get('X-D1-Quota') || /7500|daily .*limit/i.test(await response.clone().text()))) {
    reset = (Math.floor(Date.now() / 86400000) + 1) * 86400000
    quotaWarning.value = 'D1 今日读取额度已用尽，预计北京时间 08:00 恢复。当前显示最近一次成功获取的数据。'
    setTimeout(() => { if (!paused()) quotaWarning.value = '' }, reset - Date.now() + 1)
    throw new Error(quotaWarning.value)
  }
  return response
}

// Cache promises as well as completed pages. Replace the entire map on auth changes.
export function pageCache(limit = 40) {
  const entries = new Map()
  return {
    clear: () => entries.clear(),
    async get(key, load, ttl = 300000) {
      const old = entries.get(key)
      if (old?.until > Date.now()) return old.value
      if (entries.size >= limit) entries.delete(entries.keys().next().value)
      const item = { until: Date.now() + ttl, value: load() }
      entries.set(key, item)
      try {
        const result = await item.value
        if (result?.expiresAt) item.until = Math.min(item.until, result.expiresAt)
        return result
      } catch (error) {
        if (entries.get(key) === item) entries.delete(key)
        throw error
      }
    }
  }
}
