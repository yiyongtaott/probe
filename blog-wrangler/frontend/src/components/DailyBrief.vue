<script setup>
import WindowCard from './WindowCard.vue'
import { computed,onBeforeUnmount,ref } from 'vue'
import { Sparkles, ArrowUpRight, Check, Copy } from '@lucide/vue'
import { useAi } from '../composables/useAi'
import { formatBeijing } from '../utils/helpers'
import OverlayDialog from './OverlayDialog.vue'
import SummaryText from './SummaryText.vue'

const { dailySummary:report, dailyLoading, dailyError, loadDailySummary } = useAi()
const full = ref(null)
const copied = ref(false)
let copiedTimer
const preview = computed(() => {
  const lines = report.value?.summary.split(/\r?\n/).map(s=>s.trim().replace(/\*\*|^#{1,6}\s+|^[-*+]\s+/g,'')).filter(Boolean) || []
  return lines.find(line => line.length >= 26) || lines[0]
})
const range = computed(() => {
  if (!report.value) return ''
  return [report.value.start_ms,report.value.end_ms].map(t => formatBeijing(t).slice(5,16)).join(' – ')
})
async function copy() {
  if (!report.value) return
  try {
    await navigator.clipboard.writeText(report.value.summary)
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 2000)
  } catch {
    copied.value = false
  }
}
onBeforeUnmount(() => clearTimeout(copiedTimer))
</script>

<template>
  <WindowCard path="~/ai/daily-digest.md" class="brief enter" aria-labelledby="daily-heading">
    <div class="panel">
      <div class="space">
        <div class="heading">
          <h2 class="title" id="daily-heading"><Sparkles />每日总结</h2>
          <time v-if="report" class="description">{{range}}</time>
        </div>
        <button v-if="report" class="text-action" @click="full.open()">阅读全文 <ArrowUpRight /></button>
      </div>
      <div v-if="dailyLoading" class="placeholder" role="status" aria-label="正在读取总结"></div>
      <p v-else-if="dailyError" class="description" role="alert">每日总结暂时无法显示 <button class="text-action" @click="loadDailySummary">重新加载</button></p>
      <p v-else-if="report" class="excerpt">{{ preview }}</p>
      <p v-else class="description">暂无每日总结</p>
    </div>
    <OverlayDialog ref="full" title="每日总结" style="--dialog-width:680px">
      <template v-if="report">
        <time class="description">{{range}} · 北京时间</time>
        <SummaryText :text="report.summary" />
        <div class="brief-actions">
          <button class="btn small" @click="copy">
            <component :is="copied ? Check : Copy" />{{ copied ? '已复制' : '复制全文' }}
          </button>
        </div>
      </template>
    </OverlayDialog>
  </WindowCard>
</template>

<style scoped>
.brief {margin-top:var(--gap);
  background-image:linear-gradient(105deg,var(--tint),transparent 68%);animation-delay:.12s}
.brief > .panel {padding-block:16px}
.heading {display:flex;gap:15px;align-items:center}
.placeholder {height:26px;margin-top:10px;display:grid;align-items:center}
.placeholder::after {content:"";border-radius:6px;background:var(--track);height:11px;width:76%}
h2 {font-size:17px}
.title svg.lucide {width:19px;height:19px}
.description {font-size:12px}
p {margin-top:10px}
.excerpt {line-height:1.85;color:var(--soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.text-action {white-space:nowrap;flex:none}
.report {margin-top:16px}
.brief-actions {margin-top:16px;display:flex;justify-content:flex-end}
@media(max-width:600px){
  .heading {flex-direction:column;align-items:start;gap:6px}
  .space {align-items:start}
  .text-action {margin-top:3px}
  h2 {font-size:16px}
  .excerpt {font-size:13px;-webkit-line-clamp:3}
  .placeholder {height:68px;gap:12px}
  .placeholder::before {content:"";border-radius:6px;background:var(--track);height:11px;width:95%}
}
</style>
