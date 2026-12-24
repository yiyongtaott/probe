<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Bell, Coffee, Music2, Pause, Play, RotateCcw } from '@lucide/vue'
import OverlayDialog from './OverlayDialog.vue'

const key = 'probe-focus-v1'
let saved = {}
try { saved = JSON.parse(localStorage.getItem(key) || '{}') } catch { /* optional storage */ }
const focusPresets = [15, 25, 50, 90]
const breakPresets = [5, 10, 15]
const MIN_MINUTES = 1
const MAX_MINUTES = 240
const validMinutes = value => Number.isFinite(Number(value)) && Number(value) >= MIN_MINUTES && Number(value) <= MAX_MINUTES
const savedFocus = Number(saved.focusDuration ?? saved.duration)
const focusDuration = ref(validMinutes(savedFocus) ? Math.round(savedFocus) : 25)
const breakDuration = ref(validMinutes(saved.breakDuration) ? Math.round(Number(saved.breakDuration)) : 5)
const phase = ref(saved.phase === 'break' ? 'break' : 'focus')
const duration = ref(phase.value === 'break' ? breakDuration.value : focusDuration.value)
const customMinutes = ref(duration.value)
const remaining = ref(Number.isFinite(Number(saved.remaining)) ? Math.max(0, Math.min(Number(saved.remaining), duration.value * 60000)) : duration.value * 60000)
const running = ref(false)
const finished = ref(saved.finished === true)
const task = ref(typeof saved.task === 'string' ? saved.task.slice(0, 80) : '')
const sessions = ref(Array.isArray(saved.sessions)
  ? saved.sessions.filter(item => item && typeof item.date === 'string' && Number.isFinite(Number(item.minutes))).slice(-60)
  : [])
const deadline = ref(0)
const notifyEnabled = ref(saved.notifyEnabled === true)
const status = ref('')
const dialog = ref(null)
let timer
const presets = computed(() => phase.value === 'break' ? breakPresets : focusPresets)
watch(duration, value => { customMinutes.value = value })

const total = computed(() => duration.value * 60000)
const progress = computed(() => Math.max(0, Math.min(1, 1 - remaining.value / Math.max(total.value, 1))))
const timeLabel = computed(() => {
  const seconds = Math.max(0, Math.ceil(remaining.value / 1000))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
})
const stateLabel = computed(() => {
  if (running.value) return phase.value === 'break' ? '休息中' : '专注中'
  if (finished.value) return phase.value === 'break' ? '休息结束' : '已完成'
  if (remaining.value < total.value) return '已暂停'
  return phase.value === 'break' ? '准备休息' : '准备开始'
})
const todayKey = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
const today = ref(todayKey())
const todaySessions = computed(() => sessions.value.filter(item => item.date === today.value))
const todayMinutes = computed(() => todaySessions.value.reduce((sum, item) => sum + Number(item.minutes || 0), 0))

function save() {
  try {
    localStorage.setItem(key, JSON.stringify({
      phase: phase.value, focusDuration: focusDuration.value, breakDuration: breakDuration.value,
      duration: duration.value, remaining: remaining.value, running: running.value,
      deadline: deadline.value, finished: finished.value, notifyEnabled: notifyEnabled.value,
      task: task.value, sessions: sessions.value.slice(-60),
    }))
  } catch { /* Browser storage is optional. */ }
}
function clearTimer() {
  clearInterval(timer)
  timer = null
}
function tick() {
  if (!running.value) return
  remaining.value = Math.max(0, deadline.value - Date.now())
  if (remaining.value > 0) return
  complete()
}
function complete() {
  clearTimer()
  running.value = false
  finished.value = true
  remaining.value = 0
  today.value = todayKey()
  const wasBreak = phase.value === 'break'
  if (!wasBreak) {
    sessions.value = [...sessions.value.slice(-59), {
      date: todayKey(), minutes: duration.value, task: task.value, at: Date.now(),
    }]
  }
  status.value = wasBreak ? '休息结束，可以开始下一轮专注。' : '专注完成，已计入今日统计。'
  save()
  if (notifyEnabled.value && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(wasBreak ? '休息结束' : '专注结束', {
        body: wasBreak ? '准备好后开始下一轮专注。' : (task.value ? `「${task.value}」完成，休息一下。` : '休息一下，回来继续。'),
        icon: '/probe.svg',
      })
    } catch { /* Notifications are optional. */ }
  }
}
function startTicker() {
  clearTimer()
  timer = setInterval(tick, 500)
}
function start() {
  if (finished.value || remaining.value <= 0) remaining.value = total.value
  finished.value = false
  running.value = true
  deadline.value = Date.now() + remaining.value
  status.value = ''
  startTicker()
  save()
}
function pause() {
  if (!running.value) return
  remaining.value = Math.max(0, deadline.value - Date.now())
  running.value = false
  clearTimer()
  save()
}
function reset() {
  clearTimer()
  running.value = false
  finished.value = false
  remaining.value = total.value
  deadline.value = 0
  status.value = ''
  save()
}
function setDuration(minutes) {
  const value = Math.round(Number(minutes))
  if (!validMinutes(value)) return
  if (phase.value === 'break') breakDuration.value = value
  else focusDuration.value = value
  duration.value = value
  reset()
}
function applyCustom() {
  if (customMinutes.value === '' || customMinutes.value == null) {
    customMinutes.value = duration.value
    return
  }
  const value = Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, Math.round(Number(customMinutes.value))))
  if (!Number.isFinite(value)) {
    customMinutes.value = duration.value
    return
  }
  customMinutes.value = value
  if (value !== duration.value) setDuration(value)
}
function startBreak() {
  phase.value = 'break'
  duration.value = breakDuration.value
  reset()
  status.value = '休息一下，准备好再开始。'
}
function startNextFocus() {
  phase.value = 'focus'
  duration.value = focusDuration.value
  reset()
}
async function toggleNotify() {
  if (notifyEnabled.value) {
    notifyEnabled.value = false
    status.value = '完成通知已关闭。'
    save()
    return
  }
  if (!('Notification' in window)) {
    status.value = '此浏览器不支持系统通知，计时结束时会显示页面提示。'
    return
  }
  if (Notification.permission === 'denied') {
    status.value = '浏览器已拒绝通知权限，请在站点设置中允许通知。'
    return
  }
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (permission === 'granted') {
    notifyEnabled.value = true
    status.value = '专注结束时会发送系统通知。'
    save()
  } else {
    status.value = '未获得通知权限，计时结束时会显示页面提示。'
  }
}
function playMusic() {
  window.dispatchEvent(new Event('probe:play-music'))
  status.value = '已请求播放星夜电台。'
}
async function open() {
  today.value = todayKey()
  await nextTick()
  dialog.value.open()
}
onMounted(() => {
  if (saved.running && Number(saved.deadline) > Date.now()) {
    running.value = true
    finished.value = false
    deadline.value = Number(saved.deadline)
    remaining.value = Math.max(0, deadline.value - Date.now())
    startTicker()
  } else if (saved.running) {
    complete()
  }
})
onBeforeUnmount(clearTimer)
watch(task, save)
defineExpose({ open })
</script>

<template>
  <OverlayDialog ref="dialog" class="focus-dialog" title="专注计时">
    <div class="focus-content">
      <p class="description">选一个专注或休息时长。计时只在此浏览器中运行，不上传任何记录。</p>
      <label class="focus-task">这次要专注什么
        <input v-model.trim="task" maxlength="80" placeholder="例如：整理项目文档（可选）" autocomplete="off">
      </label>
      <div class="presets" role="group" :aria-label="phase === 'break' ? '休息时长' : '专注时长'">
        <button v-for="minutes in presets" :key="minutes" class="btn small" :class="{ primary: duration === minutes }"
          :aria-pressed="duration === minutes" @click="setDuration(minutes)">{{ minutes }} 分钟</button>
      </div>
      <div class="custom-duration">
        <label for="focus-custom-minutes">自定义时长</label>
        <input id="focus-custom-minutes" type="number" :min="MIN_MINUTES" :max="MAX_MINUTES" step="1"
          v-model.number="customMinutes" aria-label="自定义时长（分钟）" @change="applyCustom" @keydown.enter.prevent="applyCustom">
        <span>分钟（{{ MIN_MINUTES }}–{{ MAX_MINUTES }}）</span>
      </div>
      <div class="focus-ring" role="timer" :aria-label="`${stateLabel}，剩余 ${timeLabel}`">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle class="focus-track" cx="60" cy="60" r="50" pathLength="100" />
          <circle class="focus-value" cx="60" cy="60" r="50" pathLength="100" :stroke-dasharray="`${progress * 100} 100`" />
        </svg>
        <div>
          <strong>{{ timeLabel }}</strong>
          <span class="focus-status">{{ stateLabel }}</span>
        </div>
      </div>
      <div class="focus-actions">
        <button class="btn primary" @click="running ? pause() : start()">
          <Pause v-if="running" /><Play v-else />{{ running ? '暂停' : phase === 'break' ? (finished ? '重新休息' : '开始休息') : '开始专注' }}
        </button>
        <button class="btn" @click="reset"><RotateCcw />重置</button>
        <button class="btn" @click="playMusic"><Music2 />播放音乐</button>
        <button v-if="finished && phase === 'focus'" class="btn primary" @click="startBreak"><Coffee />开始 {{ breakDuration }} 分钟休息</button>
        <button v-else-if="finished && phase === 'break'" class="btn primary" @click="startNextFocus"><Play />开始下一轮专注</button>
      </div>
      <p class="focus-stats" role="status">今日完成 {{ todaySessions.length }} 次 · {{ todayMinutes }} 分钟</p>
      <button class="text-action notify" :aria-pressed="notifyEnabled" @click="toggleNotify">
        <Bell />{{ notifyEnabled ? '完成通知已开启' : '开启完成通知' }}
      </button>
      <p v-if="status" class="description" role="status">{{ status }}</p>
      <p class="hint">倒计时归零时：计时停止并标记完成；专注阶段计入今日完成次数和分钟数，休息阶段不计入；已开启且浏览器允许时会发送系统通知。不会自动开始下一轮，也不会停止音乐。关闭页面不会后台响铃，重新打开后会按截止时间补记完成。</p>
    </div>
  </OverlayDialog>
</template>

<style scoped>
.focus-dialog {--dialog-width:460px}
.focus-content {display:grid;gap:16px}
.focus-task {display:grid;gap:6px;font-size:13px;color:var(--soft)}
.focus-task input {width:100%}
.presets {display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.custom-duration {display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}
.custom-duration input {width:86px;text-align:center}
.presets .btn {justify-content:center;padding-inline:4px}
.focus-ring {position:relative;width:min(230px,68vw);aspect-ratio:1;margin:2px auto;display:grid;place-items:center}
.focus-ring svg {position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);fill:none;stroke-width:8}
.focus-ring .focus-track {stroke:var(--track)}
.focus-ring .focus-value {stroke:var(--accent);stroke-linecap:round;transition:stroke-dasharray .25s linear}
.focus-ring div {display:grid;place-items:center;gap:2px}
.focus-ring strong {font:700 clamp(34px,10vw,48px)/1 var(--mono);letter-spacing:-.06em}
.focus-ring span {font-size:12px;color:var(--muted)}
.focus-actions {display:flex;flex-wrap:wrap;gap:8px}
.focus-actions .btn {flex:1;justify-content:center}
.focus-stats {font:11px var(--mono);color:var(--muted);text-align:center}
.notify {justify-self:start;font-size:12px}
.hint {font-size:11px;color:var(--muted)}
@media(prefers-reduced-motion:reduce) {
  .focus-ring .focus-value {transition:none}
}
</style>
