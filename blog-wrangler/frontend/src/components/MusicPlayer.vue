<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronDown, ListMusic, Music2, Pause, Play, Repeat, Repeat1, Search, Settings2, Shuffle, SkipBack, SkipForward, Star, Timer, Volume2 } from '@lucide/vue'

import { musicTracks as tracks } from '../../media/library'
defineEmits(['settings'])
const audio = ref(null)
function readStorage(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
const savedSelection = readStorage('probe-music-selected')
const selectedId = ref(tracks.value.find(item => item.id === savedSelection)?.id || tracks.value[0]?.id)
const index = computed(() => Math.max(0, tracks.value.findIndex(item => item.id === selectedId.value)))
const track = computed(() => tracks.value[index.value] || tracks.value[0])
const query = ref('')
const favoritesOnly = ref(false)
const favoriteTrackIds = ref((() => {
  try {
    const saved = JSON.parse(readStorage('probe-music-favorites') || '[]')
    return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []
  } catch { return [] }
})())
favoriteTrackIds.value = [...new Set(favoriteTrackIds.value)].filter(id => tracks.value.some(item => item.id === id))
const visibleTracks = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return tracks.value
    .map((item, position) => ({ item, position }))
    .filter(({ item }) => (!favoritesOnly.value || favoriteTrackIds.value.includes(item.id))
      && (!needle || [item.title, item.artist, item.mood].some(value => String(value || '').toLowerCase().includes(needle))))
})
const favoriteCount = computed(() => favoriteTrackIds.value.filter(id => tracks.value.some(item => item.id === id)).length)
const playing = ref(false)
const loading = ref(false)
const expanded = ref(false)
const folded = ref(false)
const started = ref(false)
const current = ref(0)
const duration = ref(0)
const error = ref('')
const volume = ref(.5)
const loopMode = ref(['all','one','off'].includes(readStorage('probe-music-loop')) ? readStorage('probe-music-loop') : 'all')
const loopLabel = computed(() => ({all:'列表循环', one:'单曲循环', off:'不循环'})[loopMode.value])
const shuffle = ref(readStorage('probe-music-shuffle') === '1')
const shuffleQueue = ref(shuffle.value ? shuffledRemaining() : [])
const sleepChoice = ref('')
const sleepMode = ref('')
const sleepDeadline = ref(0)
const sleepRemaining = ref(0)
const sleepEnded = ref(false)
let sleepTimer
try {
  const saved = Number(localStorage.getItem('probe-music-volume') ?? .5)
  if (Number.isFinite(saved)) volume.value = Math.max(0, Math.min(1, saved))
} catch { /* Browser storage is optional. */ }
let operation = 0
function time(value) {
  const seconds = Math.max(0, Math.floor(value || 0))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
const sleepLabel = computed(() => {
  if (sleepMode.value === 'track') return '本曲结束后暂停'
  if (sleepMode.value === 'minutes') return `睡眠 ${time(Math.ceil(sleepRemaining.value / 1000))}`
  return ''
})
async function play() {
  const attempt = ++operation
  error.value = ''
  sleepEnded.value = false
  started.value = true
  loading.value = true
  await nextTick()
  if (attempt !== operation || !audio.value) return
  audio.value.volume = volume.value
  try { await audio.value.play() }
  catch (e) {
    if (attempt === operation && e.name !== 'AbortError') {
      error.value = '音源暂时不可用，请重试或切换曲目'
      loading.value = false
    }
  }
}
function pause() {
  operation++
  audio.value?.pause()
  loading.value = false
}
function toggle() {
  if (playing.value || loading.value) pause()
  else play()
}
function shuffledRemaining() {
  const indices = tracks.value.map((_, position) => position).filter(position => position !== index.value)
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[indices[i], indices[j]] = [indices[j], indices[i]]
  }
  return indices
}
function nextIndex(wrap = true) {
  if (!shuffle.value) return index.value + 1
  if (!shuffleQueue.value.length) {
    if (!wrap) return null
    shuffleQueue.value = shuffledRemaining()
  }
  const next = shuffleQueue.value.shift()
  return next == null ? null : next
}
async function select(value, autoplay = true, keepQueue = false) {
  if (!tracks.value.length) return
  operation++
  audio.value?.pause()
  loading.value = false
  playing.value = false
  current.value = duration.value = 0
  error.value = ''
  sleepEnded.value = false
  selectedId.value = tracks.value[(value + tracks.value.length) % tracks.value.length].id
  if (shuffle.value && !keepQueue) shuffleQueue.value = shuffledRemaining()
  await nextTick()
  if (audio.value?.readyState >= 1) {
    audio.value.currentTime = 0
    metadata()
  }
  // Selecting a new track is a user action, or follows an already playing track.
  if (autoplay) play()
}
function selectById(id, autoplay = true) {
  const position = tracks.value.findIndex(item => item.id === id)
  if (position !== -1) select(position, autoplay)
}
function nextTrack() {
  const position = nextIndex(true)
  if (position != null) select(position, true, true)
}
function toggleShuffle() {
  shuffle.value = !shuffle.value
  shuffleQueue.value = shuffle.value ? shuffledRemaining() : []
  try { localStorage.setItem('probe-music-shuffle', shuffle.value ? '1' : '0') } catch { /* optional */ }
}
function isFavorite(id) { return favoriteTrackIds.value.includes(id) }
function toggleFavorite(id) {
  favoriteTrackIds.value = isFavorite(id)
    ? favoriteTrackIds.value.filter(item => item !== id)
    : [...favoriteTrackIds.value, id]
  try { localStorage.setItem('probe-music-favorites', JSON.stringify(favoriteTrackIds.value)) } catch { /* optional */ }
}
function seek(event) {
  if (audio.value && duration.value) audio.value.currentTime = Number(event.target.value)
}
function setVolume(event) {
  volume.value = Number(event.target.value)
  if (audio.value) audio.value.volume = volume.value
  try { localStorage.setItem('probe-music-volume', String(volume.value)) } catch { /* optional */ }
}
function metadata() {
  duration.value = Number.isFinite(audio.value.duration) ? audio.value.duration : 0
}
function failed() {
  loading.value = playing.value = false
  error.value = '音源暂时不可用，请重试或切换曲目'
}
function cycleLoop() {
  const order = ['all','one','off']
  loopMode.value = order[(order.indexOf(loopMode.value) + 1) % order.length]
  try { localStorage.setItem('probe-music-loop', loopMode.value) } catch { /* optional */ }
}
function stopSleep(message = false) {
  clearInterval(sleepTimer)
  sleepTimer = null
  sleepMode.value = ''
  sleepDeadline.value = sleepRemaining.value = 0
  sleepChoice.value = ''
  if (message) sleepEnded.value = true
}
function tickSleep() {
  if (sleepMode.value !== 'minutes') return
  sleepRemaining.value = Math.max(0, sleepDeadline.value - Date.now())
  if (sleepRemaining.value <= 0) {
    pause()
    stopSleep(true)
  }
}
function updateSleep() {
  const choice = sleepChoice.value
  stopSleep(false)
  sleepChoice.value = choice
  sleepEnded.value = false
  if (choice === 'track') {
    sleepMode.value = 'track'
    return
  }
  const minutes = Number(choice)
  if (!minutes) return
  sleepMode.value = 'minutes'
  sleepDeadline.value = Date.now() + minutes * 60000
  sleepRemaining.value = sleepDeadline.value - Date.now()
  tickSleep()
  sleepTimer = setInterval(tickSleep, 1000)
}
function ended() {
  if (sleepMode.value === 'track') {
    pause()
    stopSleep(true)
    return
  }
  if (loopMode.value === 'one') {
    if (audio.value) audio.value.currentTime = 0
    play()
    return
  }
  if (loopMode.value === 'off' && !shuffle.value && index.value === tracks.value.length - 1) {
    playing.value = false
    loading.value = false
    current.value = duration.value
    return
  }
  const position = nextIndex(loopMode.value === 'all')
  if (position == null) {
    playing.value = false
    loading.value = false
    current.value = duration.value
    return
  }
  select(position, true, true)
}
function updateMediaSession() {
  if (!('mediaSession' in navigator) || !track.value) return
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.value.title, artist: track.value.artist, album: '星夜放送',
    })
  } catch { /* Optional browser integration. */ }
}
function setupMediaSession() {
  if (!('mediaSession' in navigator)) return
  const set = (action, handler) => {
    try { navigator.mediaSession.setActionHandler(action, handler) } catch { /* unsupported action */ }
  }
  set('play', () => play())
  set('pause', () => pause())
  set('previoustrack', () => select(index.value - 1))
  set('nexttrack', () => select(index.value + 1))
  set('seekto', details => {
    if (audio.value && Number.isFinite(details.seekTime)) audio.value.currentTime = details.seekTime
  })
}
function playFromFocus() {
  if (!playing.value && !loading.value) play()
}
function toggleFromCommand() {
  toggle()
}
watch(selectedId, value => {
  try { localStorage.setItem('probe-music-selected', value || '') } catch { /* optional */ }
})
watch(() => tracks.value.map(item => item.id).join('|'), () => {
  if (!tracks.value.some(item => item.id === selectedId.value)) selectedId.value = tracks.value[0]?.id || ''
  if (shuffle.value) shuffleQueue.value = shuffledRemaining()
  const ids = new Set(tracks.value.map(item => item.id))
  if (favoriteTrackIds.value.some(id => !ids.has(id))) {
    favoriteTrackIds.value = favoriteTrackIds.value.filter(id => ids.has(id))
    try { localStorage.setItem('probe-music-favorites', JSON.stringify(favoriteTrackIds.value)) } catch { /* optional */ }
  }
})
watch(() => track.value?.url, () => { operation++; audio.value?.pause(); started.value = playing.value = loading.value = false; current.value = duration.value = 0; error.value = '' })
watch(() => track.value?.id, updateMediaSession, { immediate:true })
watch(playing, value => {
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.playbackState = value ? 'playing' : 'paused' } catch { /* optional */ }
  }
})
onMounted(() => {
  setupMediaSession()
  window.addEventListener('probe:play-music', playFromFocus)
  window.addEventListener('probe:toggle-music', toggleFromCommand)
})
onBeforeUnmount(() => {
  operation++
  audio.value?.pause()
  clearInterval(sleepTimer)
  window.removeEventListener('probe:play-music', playFromFocus)
  window.removeEventListener('probe:toggle-music', toggleFromCommand)
  if ('mediaSession' in navigator) {
    for (const action of ['play','pause','previoustrack','nexttrack','seekto']) {
      try { navigator.mediaSession.setActionHandler(action, null) } catch { /* optional */ }
    }
  }
})
</script>

<template>
  <aside v-if="track" class="music-dock" :class="{ folded, playing }" aria-label="星夜音乐播放器">
    <audio ref="audio" :src="started ? track.url : undefined" preload="none"
      @playing="playing = true; loading = false" @pause="playing = false"
      @waiting="loading = true" @loadedmetadata="metadata" @durationchange="metadata"
      @timeupdate="current = audio.currentTime" @ended="ended" @error="failed" />
    <div v-if="expanded && !folded" id="music-playlist" class="playlist">
      <div class="playlist-heading"><span>✧ 星夜放送 · {{ tracks.length }} 首</span>
        <button class="manage" aria-label="管理图片与音乐" @click="expanded = false; $emit('settings','media')"><Settings2 />管理资源</button>
      </div>
      <div class="playlist-tools">
        <button class="tool" :aria-label="'循环模式：' + loopLabel" :title="'循环模式：' + loopLabel" @click="cycleLoop">
          <Repeat1 v-if="loopMode === 'one'" /><Repeat v-else /><span>循环：{{ loopLabel }}</span>
        </button>
        <button class="tool" :aria-pressed="shuffle" :aria-label="'随机播放：' + (shuffle ? '开启' : '关闭')" @click="toggleShuffle">
          <Shuffle /><span>随机：{{ shuffle ? '开启' : '关闭' }}</span>
        </button>
        <button class="tool" :aria-pressed="favoritesOnly" @click="favoritesOnly = !favoritesOnly">
          <Star :fill="favoritesOnly ? 'currentColor' : 'none'" /><span>只看收藏{{ favoriteCount ? ` (${favoriteCount})` : '' }}</span>
        </button>
        <label class="tool sleep-tool">
          <Timer /><span class="sr-only">睡眠定时</span>
          <select aria-label="睡眠定时" :value="sleepChoice" @change="sleepChoice = $event.target.value; updateSleep()">
            <option value="">定时关闭</option>
            <option value="15">15 分钟后</option>
            <option value="30">30 分钟后</option>
            <option value="60">60 分钟后</option>
            <option value="90">90 分钟后</option>
            <option value="track">本曲结束后</option>
          </select>
        </label>
      </div>
      <label v-if="tracks.length > 7" class="playlist-search">
        <Search /><span class="sr-only">搜索歌单</span>
        <input v-model.trim="query" type="search" placeholder="搜索标题或歌手" autocomplete="off">
      </label>
      <div v-for="{ item, position } in visibleTracks" :key="item.id" class="track-row" :class="{ selected: item.id === selectedId }">
        <button class="track" :aria-current="item.id === selectedId ? 'true' : undefined" @click="selectById(item.id)">
          <span class="track-number">{{ String(position + 1).padStart(2, '0') }}</span><span>{{ item.title }}<small>{{ item.mood }} · {{ item.artist }}</small></span><Music2 />
        </button>
        <button class="track-star" :class="{ chosen: isFavorite(item.id) }"
          :aria-label="(isFavorite(item.id) ? '取消收藏 ' : '收藏 ') + item.title" :aria-pressed="isFavorite(item.id)"
          @click="toggleFavorite(item.id)">
          <Star :fill="isFavorite(item.id) ? 'currentColor' : 'none'" />
        </button>
      </div>
      <p v-if="!visibleTracks.length" class="empty-search" role="status">
        {{ favoritesOnly ? '还没有收藏的曲目，点击曲目右侧的星标即可收藏。' : '没有匹配的曲目，试试其他标题或歌手。' }}
      </p>
      <p class="credit">{{ track.title }} ·
        <a v-if="track.creditUrl" :href="track.creditUrl" target="_blank" rel="noopener noreferrer">{{ track.artist }}</a><span v-else>{{track.artist}}</span>
        <template v-if="track.licenseUrl"> · <a :href="track.licenseUrl" target="_blank" rel="noopener noreferrer">{{track.license}}</a></template>
      </p>
    </div>
    <div class="music-bar">
      <button class="record" :aria-label="folded ? '展开音乐播放器' : '收起音乐播放器'" :aria-expanded="!folded" @click="folded = !folded">
        <span class="vinyl"><Music2 /></span><span class="spark" aria-hidden="true">✦</span>
      </button>
      <div v-if="!folded" class="song-info">
        <strong>{{ track.title }}</strong><span class="artist">{{ track.artist }}</span>
        <span v-if="sleepLabel" class="sleep-badge"><Timer />{{ sleepLabel }}</span></div>
      <div class="transport">
        <button v-if="!folded" aria-label="上一首" @click="select(index - 1)"><SkipBack /></button>
        <button class="music-play" :aria-label="playing || loading ? '暂停音乐' : '播放音乐'" @click="toggle"><Pause v-if="playing || loading"/><Play v-else /></button>
        <button v-if="!folded" aria-label="下一首" @click="nextTrack"><SkipForward /></button>
      </div>
      <div v-if="!folded" class="timeline"><input aria-label="播放进度" type="range" min="0" :max="duration || 1" step="1" :value="current" :disabled="!duration" @input="seek" />
        <span>{{ time(current) }} / {{ time(duration) }}</span></div>
      <label v-if="!folded" class="volume"><Volume2 /><input aria-label="音量" type="range" min="0" max="1" step="0.05" :value="volume" @input="setVolume" /></label>
      <button v-if="!folded" class="list-toggle" aria-label="歌单" aria-controls="music-playlist" :aria-expanded="expanded" @click="expanded = !expanded"><ListMusic /></button>
      <button v-if="!folded" class="collapse" aria-label="收起音乐播放器" @click="folded = true"><ChevronDown /></button>
    </div>
    <p v-if="error" class="message" role="status">{{ error }}</p>
    <p v-else-if="sleepEnded" class="message" role="status">睡眠定时已结束，音乐已暂停</p>
    <p v-else-if="loading && !folded" class="message" role="status">正在连接星夜电台…</p>
  </aside>
</template>

<style scoped>
.music-dock {position:fixed;bottom:calc(16px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:25;width:min(860px,calc(100% - 32px));border:1px solid color-mix(in srgb,var(--accent) 36%,var(--edge));border-radius:22px;background:var(--glass-bg);backdrop-filter:var(--frost);box-shadow:var(--lift),0 0 28px var(--accent-glow);color:var(--text)}
.music-bar {display:flex;align-items:center;gap:14px;padding:12px 16px;background:linear-gradient(110deg,var(--tint),transparent 55%);border-radius:22px}
.record {position:relative;flex:none;width:52px;height:52px;display:grid;place-items:center}
.vinyl {display:grid;place-items:center;width:48px;height:48px;border-radius:50%;border:2px solid var(--accent);background:repeating-radial-gradient(circle,var(--surface) 0 3px,var(--edge) 4px 5px);box-shadow:0 0 14px var(--accent-glow);animation:spin 12s linear infinite;animation-play-state:paused}
.vinyl svg {background:var(--accent);color:var(--accent-ink);padding:4px;width:26px;height:26px;border-radius:50%}
.playing .vinyl {animation-play-state:running}.spark {position:absolute;right:-2px;top:-5px;color:var(--accent);font-size:22px}
.song-info {display:flex;flex-direction:column;min-width:0;flex:1}.song-info strong {overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
.artist {font-size:11px;color:var(--muted)}
.transport {display:flex;align-items:center;gap:2px}.transport button,.list-toggle,.collapse {display:grid;place-items:center;width:36px;height:40px;border-radius:12px}.transport button:hover,.list-toggle:hover,.collapse:hover {background:var(--tint)}
.transport .music-play {width:42px;height:42px;background:var(--accent);color:var(--accent-ink);border-radius:50%;box-shadow:0 3px 14px var(--accent-glow)}
.timeline {width:140px;display:flex;flex-direction:column;align-items:center;gap:4px}.timeline span {font:10px var(--mono);color:var(--muted)}
input[type=range] {appearance:auto;accent-color:var(--accent);border:0;padding:0;background:transparent;height:18px;width:100%;cursor:pointer}
.volume {display:flex;align-items:center;gap:8px;width:92px}.volume svg {color:var(--muted)}
.playlist {padding:12px 18px 10px;border-bottom:1px solid var(--line);max-height:55vh;max-height:min(55dvh,calc(100dvh - 180px));overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}.playlist-heading {display:flex;align-items:center;justify-content:space-between;gap:8px;font:11px var(--mono);color:var(--accent);margin-bottom:8px}
.playlist-tools {display:flex;flex-wrap:wrap;gap:7px;margin-bottom:8px}
.tool {display:inline-flex;align-items:center;gap:6px;padding:7px 9px;border:1px solid var(--edge);border-radius:9px;background:var(--raised);font:12px var(--sans);color:var(--soft)}
.tool:hover {border-color:var(--accent);color:var(--accent)}
.tool svg.lucide {width:15px;height:15px}
.sleep-tool {padding-block:0}
.sleep-tool select {border:0;background:transparent;padding:7px 0;min-height:0;width:auto;max-width:132px;font:12px var(--sans);color:inherit}
.sleep-tool select:focus-visible {outline:2px solid var(--accent);outline-offset:2px;box-shadow:none}
.sleep-badge {display:inline-flex;align-items:center;gap:4px;color:var(--accent);font:10px var(--mono);margin-top:2px}
.sleep-badge svg.lucide {width:12px;height:12px}
.playlist-search {display:flex;align-items:center;gap:7px;margin-bottom:8px;padding:0 10px;border:1px solid var(--edge);border-radius:10px;background:var(--recess);color:var(--muted)}
.playlist-search svg.lucide {width:15px;height:15px}
.playlist-search input {width:100%;border:0;background:transparent;padding:8px 0;font-size:13px;min-height:0}
.playlist-search input:focus-visible {box-shadow:none;outline:none}
.playlist-search:focus-within {border-color:var(--accent);box-shadow:0 0 0 3px var(--tint)}
.empty-search {padding:18px 8px;text-align:center;color:var(--muted);font-size:12px}
.manage {display:inline-flex;align-items:center;gap:5px;padding:8px;border-radius:8px;font:12px var(--sans);white-space:nowrap}.manage:hover {background:var(--tint)}.manage svg.lucide {width:14px;height:14px}
.track-row {display:flex;align-items:center;gap:2px;border-radius:12px;padding-right:4px}
.track-row:hover,.track-row.selected {background:var(--tint)}
.track {display:flex;flex:1;min-width:0;align-items:center;text-align:left;gap:12px;padding:10px;border-radius:12px}.track>span:nth-child(2) {flex:1;min-width:0;overflow-wrap:anywhere}.track small {display:block;color:var(--muted);font-size:11px}.track-number {color:var(--accent);font:12px var(--mono)}.track svg {color:var(--accent)}
.track-star {display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:50%;color:var(--muted)}
.track-star:hover {background:var(--raised);color:var(--accent)}
.track-star.chosen {color:var(--accent)}
.credit {font-size:10px;color:var(--muted);margin:10px}.credit a {text-decoration:underline}.message {padding:0 16px 10px;font-size:12px;color:var(--accent)}
.folded {left:16px;transform:none;width:auto}.folded .music-bar {gap:8px;padding:8px 12px}.folded .record {width:42px;height:42px}.folded .vinyl {width:38px;height:38px}.folded .message {max-width:180px}
@keyframes spin {to {transform:rotate(360deg)}}
@media(max-width:700px){.volume,.collapse {display:none}.timeline {width:100px}.music-bar {gap:8px;padding:10px}.song-info strong {font-size:12px}}
@media(max-width:480px){.timeline {display:none}.music-dock {width:calc(100% - 20px);bottom:calc(10px + env(safe-area-inset-bottom))}.music-dock.folded {width:auto;left:10px}.record {width:42px;height:42px}.vinyl {width:40px;height:40px}.transport button {width:30px}.list-toggle {width:30px}.music-bar {gap:6px}}
@media(prefers-reduced-motion:reduce){.vinyl {animation:none}}
</style>
