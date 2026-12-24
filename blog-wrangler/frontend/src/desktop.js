import { computed, ref } from 'vue'
import { light } from './composables/theme'
import { mascotImage, selectedWallpaperId, selectWallpaper, wallpapers } from '../media/library'
import { gameMap, snapshot } from './composables/theme'

export const MASCOT_IMG = mascotImage
const offset = ref(0)
const rotation = computed(() => wallpapers.value)
export const wallpaper = computed(() => {
  if (gameMap) return snapshot?.media?.wallpaper
  const fixed = rotation.value.find(item => item.id === selectedWallpaperId.value)
  return fixed?.url || rotation.value[(Number(light.value) + offset.value) % rotation.value.length]?.url
})
export function nextWallpaper() {
  const items = rotation.value
  if (!items.length) return
  const current = items.findIndex(item => item.id === selectedWallpaperId.value)
  const fallback = (Number(light.value) + offset.value) % items.length
  const base = current === -1 ? fallback : current
  selectWallpaper(items[(base + 1) % items.length].id, true)
}
