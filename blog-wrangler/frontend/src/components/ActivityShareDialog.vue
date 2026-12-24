<script setup>
import { computed, nextTick, ref } from 'vue'
import { Copy, Download, Share2 } from '@lucide/vue'
import OverlayDialog from './OverlayDialog.vue'
import { fmtDuration, formatBeijing, getDeviceColor, getDeviceName } from '../utils/helpers'

const props = defineProps({ stats: { type: Object, default: null } })
const dialog = ref(null)
const preview = ref('')
const status = ref('')
const busy = ref(false)
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

const deviceRows = computed(() => {
  const devices = props.stats?.devices || {}
  const total = Object.values(devices).reduce((sum, value) => sum + Number(value || 0), 0)
  return Object.entries(devices).filter(([, value]) => value > 0)
    .map(([device, value]) => ({ device, value, share: value / Math.max(total, 1) }))
    .sort((a, b) => b.value - a.value)
})
const total = computed(() => deviceRows.value.reduce((sum, row) => sum + row.value, 0))
const apps = computed(() => Object.entries(props.stats?.appsByDevice || {})
  .flatMap(([device, entries]) => Object.entries(entries).map(([name, value]) => ({ name, device, value })))
  .sort((a, b) => b.value - a.value)
  .slice(0, 5))
const period = computed(() => {
  if (!props.stats) return ''
  return `${formatBeijing(props.stats.start).slice(0, 10)} – ${formatBeijing(props.stats.end).slice(0, 10)}`
})
const filename = computed(() => `flandre-activity-${formatBeijing(props.stats?.end).slice(0, 10).replaceAll('/', '-') || 'report'}.png`)
const summaryText = computed(() => {
  const lines = [
    `FLandre.Sys · 跨设备活动报告`,
    period.value,
    `总时长：${fmtDuration(total.value)}`,
    ...deviceRows.value.map(row => `${getDeviceName(row.device)}：${fmtDuration(row.value)}`),
  ]
  if (apps.value.length) {
    lines.push('', '常用应用：')
    for (const row of apps.value) lines.push(`${row.name}（${getDeviceName(row.device)}）：${fmtDuration(row.value)}`)
  }
  lines.push('', 'https://flandretiamat.dpdns.org/')
  return lines.join('\n')
})

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}
function clipText(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text
  let value = text
  while (value.length && ctx.measureText(value + '…').width > width) value = value.slice(0, -1)
  return value + '…'
}
function render() {
  if (!props.stats || !total.value) return ''
  const width = 1080, height = 1350
  const target = document.createElement('canvas')
  target.width = width
  target.height = height
  const ctx = target.getContext('2d')
  if (!ctx) return ''

  const gradient = ctx.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, '#171827')
  gradient.addColorStop(0.55, '#11131f')
  gradient.addColorStop(1, '#1c1625')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(860, 120, 20, 860, 120, 520)
  glow.addColorStop(0, 'rgba(243,139,168,0.22)')
  glow.addColorStop(1, 'rgba(243,139,168,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#f38ba8'
  ctx.font = '600 28px "JetBrains Mono", monospace'
  ctx.fillText('FLANDRE.SYS / PROBE', 72, 92)
  ctx.fillStyle = '#f2f4ff'
  ctx.font = '700 68px "Noto Sans SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('跨设备活动报告', 68, 184)
  ctx.fillStyle = '#a6adc8'
  ctx.font = '400 28px "JetBrains Mono", monospace'
  ctx.fillText(period.value, 72, 238)

  roundRect(ctx, 72, 294, 936, 188, 28)
  ctx.fillStyle = 'rgba(49,49,71,0.72)'
  ctx.fill()
  ctx.fillStyle = '#a6adc8'
  ctx.font = '400 26px "Noto Sans SC", sans-serif'
  ctx.fillText('总活动时长', 108, 350)
  ctx.fillStyle = '#f38ba8'
  ctx.font = '700 72px "JetBrains Mono", monospace'
  ctx.fillText(fmtDuration(total.value), 104, 434)

  ctx.fillStyle = '#cdd6f4'
  ctx.font = '600 30px "Noto Sans SC", sans-serif'
  ctx.fillText('设备分布', 72, 552)
  let y = 602
  for (const row of deviceRows.value.slice(0, 4)) {
    ctx.fillStyle = '#f2f4ff'
    ctx.font = '500 27px "Noto Sans SC", sans-serif'
    ctx.fillText(getDeviceName(row.device), 72, y)
    ctx.fillStyle = '#a6adc8'
    ctx.font = '400 24px "JetBrains Mono", monospace'
    ctx.fillText(fmtDuration(row.value), 360, y)
    roundRect(ctx, 72, y + 14, 936, 14, 7)
    ctx.fillStyle = 'rgba(205,214,244,0.12)'
    ctx.fill()
    roundRect(ctx, 72, y + 14, Math.max(14, 936 * row.share), 14, 7)
    ctx.fillStyle = getDeviceColor(row.device)
    ctx.fill()
    y += 78
  }

  ctx.fillStyle = '#cdd6f4'
  ctx.font = '600 30px "Noto Sans SC", sans-serif'
  ctx.fillText('常用应用 / 窗口', 72, 912)
  y = 958
  if (!apps.value.length) {
    ctx.fillStyle = '#a6adc8'
    ctx.font = '400 25px "Noto Sans SC", sans-serif'
    ctx.fillText('所选时段暂无应用记录', 72, y)
  }
  for (const [i, row] of apps.value.entries()) {
    ctx.fillStyle = i < 3 ? '#f38ba8' : '#6c7086'
    ctx.font = '600 24px "JetBrains Mono", monospace'
    ctx.fillText(String(i + 1).padStart(2, '0'), 72, y)
    ctx.fillStyle = '#f2f4ff'
    ctx.font = '500 25px "Noto Sans SC", sans-serif'
    ctx.fillText(clipText(ctx, row.name, 590), 128, y)
    ctx.fillStyle = getDeviceColor(row.device)
    ctx.beginPath()
    ctx.arc(748, y - 8, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#a6adc8'
    ctx.font = '400 23px "JetBrains Mono", monospace'
    ctx.fillText(fmtDuration(row.value), 920, y)
    y += 58
  }

  ctx.fillStyle = 'rgba(205,214,244,0.18)'
  ctx.fillRect(72, 1260, 936, 1)
  ctx.fillStyle = '#a6adc8'
  ctx.font = '400 22px "JetBrains Mono", monospace'
  ctx.fillText('flandretiamat.dpdns.org', 72, 1306)
  ctx.textAlign = 'right'
  ctx.fillText('生成于 ' + formatBeijing(Date.now()).slice(0, 16), 1008, 1306)
  ctx.textAlign = 'left'
  return target.toDataURL('image/png')
}
async function open() {
  await nextTick()
  dialog.value.open()
  busy.value = true
  status.value = ''
  try {
    await document.fonts.ready
    preview.value = render()
    if (!preview.value) status.value = '当前没有可生成的活动数据。'
  } catch {
    status.value = '分享卡片生成失败，请稍后重试。'
  } finally {
    busy.value = false
  }
}
function download() {
  if (!preview.value) return
  const link = document.createElement('a')
  link.href = preview.value
  link.download = filename.value
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  status.value = '已生成 PNG 下载。'
}
async function copySummary() {
  try {
    await navigator.clipboard.writeText(summaryText.value)
    status.value = '已复制文字摘要。'
  } catch {
    status.value = '浏览器未允许复制，请手动选择摘要文字。'
  }
}
async function share() {
  if (!preview.value) return
  try {
    const blob = await (await fetch(preview.value)).blob()
    const file = new File([blob], filename.value, { type: 'image/png' })
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      status.value = '当前浏览器不支持分享图片文件，请下载 PNG。'
      return
    }
    await navigator.share({ files: [file], title: 'FLandre.Sys 活动分享卡片', text: summaryText.value })
    status.value = '已打开系统分享。'
  } catch (error) {
    if (error?.name !== 'AbortError') status.value = '系统分享未完成，请下载 PNG。'
  }
}
defineExpose({ open })
</script>

<template>
  <OverlayDialog ref="dialog" class="share-dialog" title="活动分享卡片">
    <div class="share-content">
      <p class="description">只包含当前筛选范围内的设备与应用统计，在浏览器本地绘制，不会上传任何数据。</p>
      <p v-if="busy" class="state loading" role="status">正在绘制分享卡片…</p>
      <p v-else-if="!preview" class="state" role="status">{{ status || '当前没有可生成的活动数据。' }}</p>
      <img v-else class="share-preview" :src="preview" :alt="'活动分享卡片：' + period" decoding="async">
      <div class="share-actions">
        <button class="btn primary" :disabled="!preview" @click="download"><Download />下载 PNG</button>
        <button v-if="canShare" class="btn" :disabled="!preview" @click="share"><Share2 />分享</button>
        <button class="btn" :disabled="!preview" @click="copySummary"><Copy />复制摘要</button>
      </div>
      <p v-if="status" class="description" role="status">{{ status }}</p>
      <details v-if="preview" class="summary-text">
        <summary>查看文字摘要</summary>
        <pre>{{ summaryText }}</pre>
      </details>
    </div>
  </OverlayDialog>
</template>

<style scoped>
.share-dialog {--dialog-width:560px}
.share-content {display:grid;gap:14px}
.share-preview {width:100%;height:auto;border:1px solid var(--edge);border-radius:14px;box-shadow:var(--lift);background:var(--recess)}
.share-actions {display:flex;flex-wrap:wrap;gap:8px}
.share-actions .btn {flex:1;justify-content:center}
.summary-text {border:1px solid var(--edge);border-radius:12px;padding:10px 12px;background:var(--recess)}
.summary-text summary {cursor:pointer;color:var(--accent);font-size:12px;font-weight:600}
.summary-text pre {margin:10px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font:11px/1.7 var(--mono);color:var(--soft)}
</style>
