import { computed, ref } from 'vue'
import { light } from './composables/theme'

// Paths are relative to public/. The first two entries are the dark and light defaults.
export const WALLPAPERS = [
  '/wallpapers/twilight.webp',
  '/wallpapers/daylight.webp',
  '/wallpapers/winter.webp',
]
export const MASCOT_IMG = '/wallpapers/mascot.webp'
const offset = ref(0)
export const wallpaper = computed(() => WALLPAPERS[(Number(light.value) + offset.value) % WALLPAPERS.length])
export function nextWallpaper() {
  offset.value = (offset.value + 1) % WALLPAPERS.length
}
