import { ref } from 'vue'

export const light = ref(document.documentElement.dataset.theme === 'light')
export const gameMap = !!document.documentElement.dataset.map
export const snapshot = gameMap ? JSON.parse(document.getElementById('probe-map')?.textContent || '{}') : null
