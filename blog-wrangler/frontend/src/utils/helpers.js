// All dashboard timestamps share the same date boundary as the activity reports.
export function formatBeijing(timestamp) {
  if (!timestamp) return ''
  const date = new Date(Number(timestamp) + 8 * 3600000)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0,19).replace('T',' ').replaceAll('-','/')
}

export function displayValue(value) {
  if (value == null || /^(?:unknown|未检测到电池|n\/a|-)$/i.test(String(value).trim())) return '—'
  return String(value).trim() || '—'
}

/**
 * 格式化持续时长 (ms → 可读字符串)
 */
export function fmtDuration(ms) {
  ms = ms || 0
  const s = Math.round(ms / 1000)
  if (s < 60) return s + 's'
  const m = Math.round(s / 60)
  if (m < 60) return m + 'm'
  const h = Math.floor(m / 60)
  return h + 'h' + (m % 60) + 'm'
}

/**
 * 格式化历史记录中的持续时长（中文）
 */
export function fmtHistoryDuration(row) {
  if (!row) return '持续 0 秒'
  let ms = Number(row.duration_ms || 0)
  if (!ms && row.started_at && row.recorded_at) {
    ms = Math.max(0, Number(row.recorded_at) - Number(row.started_at))
  }
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  if (totalSeconds < 60) return '持续 ' + totalSeconds + ' 秒'
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) return seconds ? ('持续 ' + minutes + ' 分 ' + seconds + ' 秒') : ('持续 ' + minutes + ' 分钟')
  const hours = Math.floor(minutes / 60)
  const remainMinutes = minutes % 60
  return remainMinutes ? ('持续 ' + hours + ' 小时 ' + remainMinutes + ' 分钟') : ('持续 ' + hours + ' 小时')
}

/**
 * 设备名称映射
 */
export const DEFAULT_PUBLIC_DEVICES = ['desktop', 'notebook', 'phone']
// 私有/绑定设备：仅登录后可见（账号的“宝宝手机”），固定为第 4 台设备
// 与 blog-wrangler/src/worker-core.js 的 PRIVATE_DEVICE.id 保持一致
export const BABY_DEVICE_ID = '宝宝手机'
// Device colors stay fixed even when filters or usage rankings change.
export function getDeviceColor(id) {
  return ({ notebook: '#fb923c', phone: '#60a5fa', desktop: '#4ade80', [BABY_DEVICE_ID]: '#a78bfa' })[id] || '#94a3b8'
}
export function getDeviceName(id) {
  const map = { desktop: '台式电脑', notebook: '笔记本电脑', phone: '手机', [BABY_DEVICE_ID]: '宝宝手机' }
  return map[id] || (id && id.length > 10 ? id.substring(0, 8) + '...' : id || '未知')
}

/**
 * 设备代号（单字，用于 AI prompt 紧凑表示）
 */
export function devCode(id) {
  return ({ desktop: '台', notebook: '笔', phone: '机', [BABY_DEVICE_ID]: '宝' })[id] || id
}

/**
 * 随机生成 session ID
 */
export function generateSessionId() {
  return 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11)
}

export const API_BASE = window.location.origin
