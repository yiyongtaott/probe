<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { ChevronDown, ListMusic, Music2, Pause, Play, SkipBack, SkipForward, Volume2 } from '@lucide/vue'

// Media stays on the publisher's server; nothing is proxied or stored by the Worker.
const tracks = [
  { title:'Dreams Become Real', mood:'幻想夜航', url:'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Dreams%20Become%20Real.mp3' },
  { title:'Easy Lemon', mood:'午后物语', url:'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Easy%20Lemon.mp3' },
]
const audio = ref(null)
const index = ref(0)
const track = computed(() => tracks[index.value])
const playing = ref(false)
const loading = ref(false)
const expanded = ref(false)
const folded = ref(false)
const started = ref(false)
const current = ref(0)
const duration = ref(0)
const error = ref('')
const volume = ref(.5)
try {
  const saved = Number(localStorage.getItem('probe-music-volume') ?? .5)
  if (Number.isFinite(saved)) volume.value = Math.max(0, Math.min(1, saved))
} catch { /* Browser storage is optional. */ }
let operation = 0
function time(value) {
  const seconds = Math.max(0, Math.floor(value || 0))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
async function play() {
  const attempt = ++operation
  error.value = ''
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
function toggle() {
  if (playing.value || loading.value) {
    operation++
    audio.value?.pause()
    loading.value = false
  } else play()
}
async function select(value, autoplay = true) {
  operation++
  audio.value?.pause()
  loading.value = false
  playing.value = false
  current.value = duration.value = 0
  error.value = ''
  index.value = (value + tracks.length) % tracks.length
  await nextTick()
  // Selecting a new track is a user action, or follows an already playing track.
  if (autoplay) play()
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
onBeforeUnmount(() => { operation++; audio.value?.pause() })
</script>

<template>
  <aside class="music-dock" :class="{ folded, playing }" aria-label="星夜音乐播放器">
    <audio ref="audio" :src="started ? track.url : undefined" preload="none"
      @playing="playing = true; loading = false" @pause="playing = false"
      @waiting="loading = true" @loadedmetadata="metadata" @durationchange="metadata"
      @timeupdate="current = audio.currentTime" @ended="select(index + 1)" @error="failed" />
    <div v-if="expanded && !folded" id="music-playlist" class="playlist">
      <div class="playlist-heading"><span>✧ 星夜放送 · PLAYLIST</span><span>{{ tracks.length }} 首</span></div>
      <button v-for="(item, i) in tracks" :key="item.url" class="track" :class="{ selected: i === index }"
        :aria-current="i === index ? 'true' : undefined" @click="select(i)">
        <span class="track-number">0{{ i + 1 }}</span><span>{{ item.title }}<small>{{ item.mood }} · Kevin MacLeod</small></span><Music2 />
      </button>
      <p class="credit">Music by <a href="https://incompetech.com/" target="_blank" rel="noopener noreferrer">Kevin MacLeod</a> ·
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
    </div>
    <div class="music-bar">
      <button class="record" :aria-label="folded ? '展开音乐播放器' : '收起音乐播放器'" :aria-expanded="!folded" @click="folded = !folded">
        <span class="vinyl"><Music2 /></span><span class="spark" aria-hidden="true">✦</span>
      </button>
      <div v-if="!folded" class="song-info"><span class="station">星夜放送 <span aria-hidden="true">✧</span> {{ track.mood }}</span>
        <strong>{{ track.title }}</strong><span class="artist">Kevin MacLeod</span></div>
      <div class="transport">
        <button v-if="!folded" aria-label="上一首" @click="select(index - 1)"><SkipBack /></button>
        <button class="music-play" :aria-label="playing || loading ? '暂停音乐' : '播放音乐'" @click="toggle"><Pause v-if="playing || loading"/><Play v-else /></button>
        <button v-if="!folded" aria-label="下一首" @click="select(index + 1)"><SkipForward /></button>
      </div>
      <div v-if="!folded" class="timeline"><input aria-label="播放进度" type="range" min="0" :max="duration || 1" step="1" :value="current" :disabled="!duration" @input="seek" />
        <span>{{ time(current) }} / {{ time(duration) }}</span></div>
      <label v-if="!folded" class="volume"><Volume2 /><input aria-label="音量" type="range" min="0" max="1" step="0.05" :value="volume" @input="setVolume" /></label>
      <button v-if="!folded" class="list-toggle" aria-label="歌单" aria-controls="music-playlist" :aria-expanded="expanded" @click="expanded = !expanded"><ListMusic /></button>
      <button v-if="!folded" class="collapse" aria-label="收起音乐播放器" @click="folded = true"><ChevronDown /></button>
    </div>
    <p v-if="error" class="message" role="status">{{ error }}</p>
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
.station {font-size:10px;color:var(--accent);letter-spacing:.1em}.artist {font-size:11px;color:var(--muted)}
.transport {display:flex;align-items:center;gap:2px}.transport button,.list-toggle,.collapse {display:grid;place-items:center;width:36px;height:40px;border-radius:12px}.transport button:hover,.list-toggle:hover,.collapse:hover {background:var(--tint)}
.transport .music-play {width:42px;height:42px;background:var(--accent);color:var(--accent-ink);border-radius:50%;box-shadow:0 3px 14px var(--accent-glow)}
.timeline {width:140px;display:flex;flex-direction:column;align-items:center;gap:4px}.timeline span {font:10px var(--mono);color:var(--muted)}
input[type=range] {appearance:auto;accent-color:var(--accent);border:0;padding:0;background:transparent;height:18px;width:100%;cursor:pointer}
.volume {display:flex;align-items:center;gap:8px;width:92px}.volume svg {color:var(--muted)}
.playlist {padding:18px 18px 10px;border-bottom:1px solid var(--line)}.playlist-heading {display:flex;justify-content:space-between;font:11px var(--mono);color:var(--accent);margin-bottom:12px}
.track {display:flex;width:100%;align-items:center;text-align:left;gap:12px;padding:10px;border-radius:12px}.track:hover,.track.selected {background:var(--tint)}.track>span:nth-child(2) {flex:1}.track small {display:block;color:var(--muted);font-size:11px}.track-number {color:var(--accent);font:12px var(--mono)}.track svg {color:var(--accent)}
.credit {font-size:10px;color:var(--muted);margin:10px}.credit a {text-decoration:underline}.message {padding:0 16px 10px;font-size:12px;color:var(--accent)}
.folded {left:16px;transform:none;width:auto}.folded .music-bar {gap:8px;padding:8px 12px}.folded .record {width:42px;height:42px}.folded .vinyl {width:38px;height:38px}.folded .message {max-width:180px}
@keyframes spin {to {transform:rotate(360deg)}}
@media(max-width:700px){.volume,.collapse {display:none}.timeline {width:100px}.music-bar {gap:8px;padding:10px}.song-info strong {font-size:12px}}
@media(max-width:480px){.timeline {display:none}.music-dock {width:calc(100% - 20px);bottom:calc(10px + env(safe-area-inset-bottom))}.music-dock.folded {width:auto;left:10px}.station {font-size:9px}.record {width:42px;height:42px}.vinyl {width:40px;height:40px}.transport button {width:30px}.list-toggle {width:30px}.music-bar {gap:6px}}
@media(prefers-reduced-motion:reduce){.vinyl {animation:none}}
</style>
