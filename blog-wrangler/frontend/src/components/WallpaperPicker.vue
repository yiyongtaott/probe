<script setup>
import { computed, nextTick, ref } from 'vue'
import { Check, RotateCw, Shuffle, Star } from '@lucide/vue'
import OverlayDialog from './OverlayDialog.vue'
import { wallpaper } from '../desktop'
import {
  clearWallpaper,
  autoRotate,
  favoriteWallpaperIds,
  setAutoRotate,
  selectWallpaper,
  selectedWallpaperId,
  toggleWallpaperFavorite,
  WALLPAPER_ROTATION_MS,
  wallpapers,
} from '../../media/library'

const dialog = ref(null)
const favoritesOnly = ref(false)
const visible = computed(() => favoritesOnly.value
  ? wallpapers.value.filter(item => favoriteWallpaperIds.value.includes(item.id))
  : wallpapers.value)
const fixed = computed(() => !!selectedWallpaperId.value)
const favoriteCount = computed(() => favoriteWallpaperIds.value.length)
const current = computed(() => wallpapers.value.find(item => item.url === wallpaper.value)?.id || '')

function isFavorite(id) { return favoriteWallpaperIds.value.includes(id) }
function pick(id) { selectWallpaper(id) }
function random() {
  const choices = wallpapers.value.filter(item => item.id !== current.value)
  if (choices.length) selectWallpaper(choices[Math.floor(Math.random() * choices.length)].id)
}
function followTheme() {
  clearWallpaper()
  favoritesOnly.value = false
}
async function open() {
  await nextTick()
  dialog.value.open()
}
defineExpose({ open })
</script>

<template>
  <OverlayDialog ref="dialog" class="wallpaper-dialog" title="壁纸与收藏">
    <div class="wallpaper-picker">
      <p class="description">
        选择喜欢的画面，或让壁纸跟随深浅主题。收藏与固定选择会保存在此浏览器。
      </p>
      <div class="toolbar">
        <button class="btn small" :class="{ primary: !fixed }" :aria-pressed="!fixed" @click="followTheme">
          <Check v-if="!fixed" />跟随主题
        </button>
        <button class="btn small" @click="random"><Shuffle />换一张</button>
        <button class="btn small" :aria-pressed="autoRotate" @click="setAutoRotate(!autoRotate)">
          <RotateCw />自动轮换
        </button>
        <button class="btn small" :aria-pressed="favoritesOnly" @click="favoritesOnly = !favoritesOnly">
          <Star :fill="favoritesOnly ? 'currentColor' : 'none'" />只看收藏{{ favoriteCount ? ` (${favoriteCount})` : '' }}
        </button>
      </div>
      <p class="status" role="status">
        {{ autoRotate ? `自动轮换已开启：每 ${WALLPAPER_ROTATION_MS / 1000} 秒切换一张，页面隐藏时暂停。`
          : fixed ? '当前使用固定壁纸，刷新后仍会保留。'
          : '当前跟随主题：浅色使用白昼，深色使用星夜。' }}
      </p>
      <div v-if="visible.length" class="wallpaper-grid">
        <article v-for="item in visible" :key="item.id" class="wallpaper-card" :class="{ active: item.id === current }">
          <button class="preview" :aria-label="'设为壁纸：' + item.title" :aria-pressed="item.id === current" @click="pick(item.id)">
            <img :src="item.url" alt="" loading="lazy" decoding="async">
            <span v-if="item.id === current" class="current-badge">当前</span>
          </button>
          <div class="caption">
            <div class="caption-text">
              <strong>{{ item.title }}</strong>
              <small>{{ item.local ? '本次页面的本地图片' : item.custom ? '我的图片' : item.role ? '主题默认' : '内置壁纸' }}</small>
            </div>
            <button class="star" :class="{ chosen: isFavorite(item.id) }" :aria-label="(isFavorite(item.id) ? '取消收藏 ' : '收藏 ') + item.title"
              :aria-pressed="isFavorite(item.id)" @click="toggleWallpaperFavorite(item.id)">
              <Star :fill="isFavorite(item.id) ? 'currentColor' : 'none'" />
            </button>
          </div>
        </article>
      </div>
      <p v-else class="empty">还没有收藏的壁纸。点击图片右下角的星标即可收藏。</p>
      <p class="privacy">个人图片仍可在「个人设置 → 图片与音乐」中添加；本地文件只存在于本次页面。</p>
    </div>
  </OverlayDialog>
</template>

<style scoped>
.wallpaper-dialog {--dialog-width:620px}
.wallpaper-picker {display:grid;gap:14px}
.toolbar {display:flex;flex-wrap:wrap;gap:8px}
.toolbar .btn {flex:1;justify-content:center}
.toolbar .btn[aria-pressed=true]:not(.primary) {border-color:var(--accent);color:var(--accent);background:var(--tint)}
.status {font-size:12px;color:var(--muted)}
.wallpaper-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.wallpaper-card {min-width:0;border:1px solid var(--edge);border-radius:14px;overflow:hidden;background:var(--raised);transition:border-color .16s,transform .16s}
.wallpaper-card.active {border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),0 8px 22px var(--accent-glow)}
.preview {position:relative;display:block;width:100%;aspect-ratio:16/10;overflow:hidden;background:var(--recess)}
.preview img {width:100%;height:100%;object-fit:cover;transition:transform .35s}
.preview:hover img {transform:scale(1.04)}
.current-badge {position:absolute;left:8px;bottom:8px;padding:3px 7px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font:600 10px/1.4 var(--mono)}
.caption {display:flex;align-items:center;gap:6px;padding:9px 8px 9px 12px}
.caption-text {display:grid;min-width:0;flex:1}
.caption strong {overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
.caption small {color:var(--muted);font-size:10px}
.star {display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:50%;color:var(--muted)}
.star:hover {background:var(--tint);color:var(--accent)}
.star.chosen {color:var(--accent)}
.empty {padding:24px 12px;border:1px dashed var(--edge);border-radius:14px;text-align:center;color:var(--muted);font-size:13px}
.privacy {font-size:11px;color:var(--muted)}
@media(max-width:430px) {
  .wallpaper-grid {grid-template-columns:repeat(2,minmax(0,1fr))}
  .wallpaper-grid {gap:9px}
  .caption {padding-left:9px}
  .toolbar .btn {flex:1 1 40%}
}
@media(prefers-reduced-motion:reduce) {
  .preview img,.wallpaper-card {transition:none}
}
</style>
