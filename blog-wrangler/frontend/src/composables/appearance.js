import { ref } from 'vue'
import { gameMap, light } from './theme'

const validModes = ['dark', 'light', 'system']
const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null
function readMode() {
  try {
    const saved = localStorage.getItem('probe_theme_mode')
    if (validModes.includes(saved)) return saved
    return localStorage.getItem('probe_theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}
export const themeMode = ref(readMode())
function resolve(mode) {
  if (mode !== 'system') return mode
  return media?.matches ? 'light' : 'dark'
}
export function applyTheme(mode = themeMode.value) {
  if (gameMap) return
  const resolved = resolve(mode)
  light.value = resolved === 'light'
  document.documentElement.dataset.theme = resolved
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = resolved === 'light' ? '#f3f5fc' : '#0d101c'
  try {
    localStorage.setItem('probe_theme', resolved)
    localStorage.setItem('probe_theme_mode', mode)
  } catch { /* Browser storage is optional. */ }
}
export function setThemeMode(mode) {
  if (!validModes.includes(mode)) return
  themeMode.value = mode
  applyTheme(mode)
}
export function toggleTheme() {
  setThemeMode(light.value ? 'dark' : 'light')
}
export function initAppearance() {
  if (gameMap) return
  applyTheme()
  media?.addEventListener?.('change', () => {
    if (themeMode.value === 'system') applyTheme('system')
  })
}
