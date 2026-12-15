<script setup>
import VisitorAvatar from './VisitorAvatar.vue'
import { formatBeijing } from '../utils/helpers'

defineProps({ visitor:{type:Object, required:true}, live:Boolean })
const states = { foreground:'前台', background:'后台', unknown:'状态未知' }
const labels = { visitFg:'本次前台观察', visitBg:'本次后台观察', fg:'累计前台观察', bg:'累计后台观察' }
function clock(ms) {
  if (ms == null) return '—'
  const seconds = Math.max(0,Math.floor(ms/1000))
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}
</script>

<template>
  <div class="visitor-row">
    <div class="identity">
      <VisitorAvatar :id="visitor.id || visitor.hash" :version="visitor.avatarVersion" :preset="visitor.preset" />
      <div class="profile">
        <div class="inline">
          <strong class="ellipsis" :title="visitor.userName">&lt;{{visitor.userName}}&gt;</strong>
          <span v-if="visitor.isSelf" class="self">本机</span>
        </div>
        <div v-if="visitor.ip" class="ip">
          {{visitor.ip}}<div v-if="visitor.ip.includes(':') && visitor.ipv4">最近 IPv4 {{visitor.ipv4}}</div>
        </div>
      </div>
      <span v-if="live" class="status-pill" :class="{live:visitor.state==='foreground'}">
        <i class="dot"></i>{{states[visitor.state] || states.unknown}}
      </span>
      <time v-else class="description">[{{formatBeijing(visitor.lastSeen).slice(5,19)}}]</time>
    </div>
    <dl class="times">
      <div v-for="(label,key) in labels" :key="key">
        <dt>{{label}}</dt>
        <dd class="tabular">{{clock(visitor.times?.[key])}}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.visitor-row {padding:10px 0}
.visitor-row + .visitor-row {border-top:1px solid var(--line)}
.identity {display:flex;gap:11px;align-items:center}
.profile strong {font:600 13px var(--mono);color:var(--accent-arch)}
.profile {flex:1;min-width:0}
.profile .inline {max-width:100%}
.self {font-size:11px;color:var(--accent);white-space:nowrap}
.ip {color:var(--muted);font-size:12px;overflow-wrap:anywhere}
.times {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:7px 0 0 51px}
dt {color:var(--muted);font-size:12px;white-space:nowrap}
dd {color:var(--soft);font-size:14px;font-weight:600;margin-top:1px;letter-spacing:.01em}
@media(max-width:1130px) { .times {margin-left:0} }
@media(max-width:500px) {
  .times {grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px}
  .times div {display:flex;align-items:center;justify-content:space-between;gap:4px}
  dt {font-size:11px}
  dd {font-size:12px}
  .identity {gap:8px}
  time {font-size:11px}
}
@media(max-width:373px) {
  .times div {display:block}
}
</style>
