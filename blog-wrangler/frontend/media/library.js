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
let saved = []
try { if(!gameMap) saved = JSON.parse(localStorage.getItem(key) || '[]') } catch { /* optional storage */ }
export const customMedia = ref(Array.isArray(saved) ? saved.slice(0,100).filter(item =>
  item && ['image','music'].includes(item.kind) && typeof item.id === 'string' && typeof item.title === 'string' && httpsUrl(item.url)
).map(item => ({id:item.id,kind:item.kind,title:item.title.slice(0,120),artist:String(item.artist || '').slice(0,120),url:httpsUrl(item.url)})) : [])
const defaults = catalog.music.map(item => ({...item,url:httpsUrl(item.url)})).filter(item => item.url)
export const musicTracks = computed(() => [...defaults, ...customMedia.value.filter(item => item.kind === 'music')])
export const images = computed(() => [...defaultImages, ...customMedia.value.filter(item => item.kind === 'image')])
export const selectedImage = ref('')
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
  if (kind === 'image') selectedImage.value = source
  return warning
}
export function removeMedia(id) {
  const item = customMedia.value.find(item => item.id === id)
  if (!item) return
  if (selectedImage.value === item.url) selectedImage.value = ''
  customMedia.value = customMedia.value.filter(item => item.id !== id)
  if (item.local) URL.revokeObjectURL(item.url)
  return save()
}
