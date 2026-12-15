import { computed, ref } from 'vue'
import { light } from './composables/theme'
import { images, darkImage, lightImage, mascotImage, selectedImage } from '../media/library'
import { gameMap, snapshot } from './composables/theme'

export const MASCOT_IMG = mascotImage
const offset = ref(0)
const rotation = computed(() => [...new Set([darkImage, lightImage, ...images.value.map(item => item.url)].filter(Boolean))])
export const wallpaper = computed(() => gameMap ? snapshot?.media?.wallpaper : selectedImage.value || rotation.value[(Number(light.value) + offset.value) % rotation.value.length])
export function nextWallpaper() {
  selectedImage.value = ''
  offset.value = (offset.value + 1) % rotation.value.length
}
