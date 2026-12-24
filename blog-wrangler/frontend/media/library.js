import { computed, ref } from 'vue'
import catalog from './catalog.json'
import { gameMap, snapshot } from '../src/composables/theme'

const imageFiles = import.meta.glob('./images/*.{png,jpg,jpeg,webp,gif,avif}', { eager:true, query:'?url', import:'default' })
const imageUrl = value => imageFiles['./images/' + value] || httpsUrl(value)
export function httpsUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : '' } catch { return '' }
}
export const defaultImages = Object.entries(imageFiles)
  .filter(([path]) => path !== './images/' + catalog.images.mascot)
  .map(([path,url]) => ({id:path,title:path.split('/').pop(),url}))
export const darkImage = imageUrl(catalog.images.dark)
export const lightImage = imageUrl(catalog.images.light)
export const mascotImage = gameMap ? snapshot?.media?.mascot : imageUrl(catalog.images.mascot)
export { default as imageCredits } from './images/credits.txt?url'
const key = 'probe-personal-media-v1'
const wallpaperKey = 'probe-wallpaper-v1'
let saved = []
try { if(!gameMap) saved = JSON.parse(localStorage.getItem(key) || '[]') } catch { /* optional storage */ }
export const customMedia = ref(Array.isArray(saved) ? saved.slice(0,100).filter(item =>
  item && ['image','music'].includes(item.kind) && typeof item.id === 'string' && typeof item.title === 'string' && httpsUrl(item.url)
).map(item => ({id:item.id,kind:item.kind,title:item.title.slice(0,120),artist:String(item.artist || '').slice(0,120),url:httpsUrl(item.url)})) : [])
const defaults = catalog.music.map(item => ({...item,url:httpsUrl(item.url)})).filter(item => item.url)
export const musicTracks = computed(() => [...defaults, ...customMedia.value.filter(item => item.kind === 'music')])

const wallpaperTitles = { twilight:'星夜', daylight:'白昼', winter:'冬夜' }
function imageTitle(id) {
  const name = id.split('/').pop()?.replace(/\.[^.]+$/, '') || '壁纸'
  return wallpaperTitles[name] || name
}
export const wallpapers = computed(() => {
  const result = []
  const seen = new Set()
  function add(item) {
    if (!item.url || seen.has(item.url)) return
    seen.add(item.url)
    result.push(item)
  }
  // The theme defaults come first so the automatic rotation keeps its
  // historical dark -> light -> extra artwork order.
  add({ id:'theme-dark', title:'默认 · 星夜', url:darkImage, role:'dark' })
  add({ id:'theme-light', title:'默认 · 白昼', url:lightImage, role:'light' })
  for (const item of defaultImages) add({ id:item.id, title:imageTitle(item.id), url:item.url })
  for (const item of customMedia.value.filter(item => item.kind === 'image')) {
    add({ id:item.id, title:item.title, url:item.url, custom:true, local:!!item.local })
  }
  return result
})

let savedWallpaper = {}
try { if (!gameMap) savedWallpaper = JSON.parse(localStorage.getItem(wallpaperKey) || '{}') } catch { /* optional storage */ }
export const selectedWallpaperId = ref(typeof savedWallpaper.selected === 'string' ? savedWallpaper.selected : '')
export const favoriteWallpaperIds = ref(Array.isArray(savedWallpaper.favorites) ? savedWallpaper.favorites.filter(id => typeof id === 'string') : [])
export const WALLPAPER_ROTATION_MS = 15000
export const autoRotate = ref(savedWallpaper.autoRotate !== false)
function reconcileWallpaper() {
  const ids = new Set(wallpapers.value.map(item => item.id))
  favoriteWallpaperIds.value = [...new Set(favoriteWallpaperIds.value)].filter(id => ids.has(id))
  if (selectedWallpaperId.value && !ids.has(selectedWallpaperId.value)) selectedWallpaperId.value = ''
}
reconcileWallpaper()

function saveWallpaper() {
  try {
    const fixed = wallpapers.value.find(item => item.id === selectedWallpaperId.value)
    localStorage.setItem(wallpaperKey, JSON.stringify({
      selected: fixed && !fixed.local ? fixed.id : '',
      favorites: favoriteWallpaperIds.value.filter(id => {
        const item = wallpapers.value.find(wallpaper => wallpaper.id === id)
        return item && !item.local
      }),
      autoRotate: autoRotate.value,
    }))
  } catch { /* Browser storage is optional. */ }
}
export function selectWallpaper(id, keepAuto = false) {
  if (!wallpapers.value.some(item => item.id === id)) return
  selectedWallpaperId.value = id
  if (!keepAuto) autoRotate.value = false
  saveWallpaper()
}
export function clearWallpaper() {
  selectedWallpaperId.value = ''
  autoRotate.value = false
  saveWallpaper()
}
export function setAutoRotate(value) {
  autoRotate.value = !!value
  saveWallpaper()
}
export function toggleWallpaperFavorite(id) {
  if (!wallpapers.value.some(item => item.id === id)) return
  const index = favoriteWallpaperIds.value.indexOf(id)
  if (index === -1) favoriteWallpaperIds.value = [...favoriteWallpaperIds.value, id]
  else favoriteWallpaperIds.value = favoriteWallpaperIds.value.filter(item => item !== id)
  saveWallpaper()
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(customMedia.value.filter(item => !item.local))) }
  catch { return '已添加，但浏览器无法保存；刷新后需要重新添加。' }
  return ''
}
export function addMedia({kind,title,artist,url,file}) {
  if (customMedia.value.length >= 100) throw new Error('最多添加 100 个资源，请先移除不用的资源')
  if (!['image','music'].includes(kind)) throw new Error('请选择资源类型')
  if (file && !(kind === 'image' ? file.type.startsWith('image/') : file.type.startsWith('audio/'))) throw new Error('文件类型与资源类型不匹配')
  const source = file ? URL.createObjectURL(file) : httpsUrl(url)
  if (!source) throw new Error('请输入有效的 HTTPS 资源直链')
  const item = {id:crypto.randomUUID(),kind,title:(title || file?.name || '我的资源').slice(0,120),artist:(artist || '我的音乐').slice(0,120),url:source,local:!!file}
  customMedia.value.push(item)
  const warning = save()
  if (kind === 'image') selectWallpaper(item.id)
  return warning
}
export function removeMedia(id) {
  const item = customMedia.value.find(item => item.id === id)
  if (!item) return
  if (selectedWallpaperId.value === item.id) selectedWallpaperId.value = ''
  favoriteWallpaperIds.value = favoriteWallpaperIds.value.filter(item => item !== id)
  customMedia.value = customMedia.value.filter(item => item.id !== id)
  if (item.local) URL.revokeObjectURL(item.url)
  saveWallpaper()
  return save()
}
