import { computed, ref, watch } from 'vue'
import { light } from './composables/theme'
import { mascotImage, selectedWallpaperId, selectWallpaper, wallpapers } from '../media/library'
import { gameMap, snapshot } from './composables/theme'

export const MASCOT_IMG = mascotImage
const offset = ref(0)
const rotation = computed(() => wallpapers.value)
const targetWallpaper = computed(() => {
  if (gameMap) return snapshot?.media?.wallpaper
  const fixed = rotation.value.find(item => item.id === selectedWallpaperId.value)
  return fixed?.url || rotation.value[(Number(light.value) + offset.value) % rotation.value.length]?.url
})
// Decode the next image before swapping the src so switching never shows a blank/dark background.
export const wallpaper = ref(targetWallpaper.value)
let switchToken = 0
watch(targetWallpaper, async next => {
  const token = ++switchToken
  if (!next || next === wallpaper.value) return
  if (gameMap) { wallpaper.value = next; return }
  try {
    const image = new Image()
    image.src = next
    if (image.decode) await image.decode()
    else await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject })
  } catch { return }
  if (token === switchToken) wallpaper.value = next
})
export function nextWallpaper() {
  const items = rotation.value
  if (!items.length) return
  const current = items.findIndex(item => item.id === selectedWallpaperId.value)
  const fallback = (Number(light.value) + offset.value) % items.length
  const base = current === -1 ? fallback : current
  selectWallpaper(items[(base + 1) % items.length].id, true)
}
