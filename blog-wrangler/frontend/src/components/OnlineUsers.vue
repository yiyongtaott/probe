<script setup>
import WindowCard from './WindowCard.vue'
import { computed } from 'vue'
import { UsersRound, RefreshCw, UserRoundPen } from '@lucide/vue'
import { useHeartbeat } from '../composables/useHeartbeat'
import VisitorRow from './VisitorRow.vue'
defineEmits(['settings'])
const {
  onlineCount,onlineUserList,visitorStats,isOnline,statsLoading,statsError,fetchVisitorStats,
} = useHeartbeat()
// A currently connected visitor already has a live row, including all four counters.
const recent = computed(() => visitorStats.value.recentVisitors.filter(v =>
  !onlineUserList.value.some(u=>u.id===v.hash || u.members?.some(m=>m.id===v.hash) || (v.groupId && u.groupId===v.groupId))
))
</script>

<template>
  <WindowCard path="~/net/visitors.sock" aria-labelledby="visitors-heading">
    <div class="space section-heading">
      <h2 class="title" id="visitors-heading"><UsersRound />访客</h2>
      <button class="text-action" @click="$emit('settings','profile')"><UserRoundPen />我的昵称与头像</button>
    </div>
    <div class="panel visitor-panel">
      <div class="metrics">
        <div><span>在线访客</span><strong>{{onlineCount}}</strong></div>
        <div><span>今日访客</span><strong>{{visitorStats.todayVisitors ?? '—'}}</strong></div>
        <div><span>累计访客</span><strong>{{visitorStats.totalVisitors ?? '—'}}</strong></div>
      </div>
      <div class="people scrollable">
        <p v-if="!onlineUserList.length" class="state">{{isOnline ? '暂无在线访客' : '在线状态未知'}}</p>
        <VisitorRow v-for="v in onlineUserList" :key="v.id" :visitor="v" live />
        <div class="space recent-heading">
          <h3>最近活跃访客 <span class="description">24 小时</span></h3>
          <button class="icon-btn quiet small" aria-label="刷新最近活跃访客" :disabled="statsLoading" @click="fetchVisitorStats()">
            <RefreshCw :class="{spinning:statsLoading}"/>
          </button>
        </div>
        <p v-if="statsError" role="alert" class="state">最近访客暂时无法显示</p>
        <p v-else-if="!recent.length && statsLoading" class="state loading">加载中…</p>
        <p v-else-if="!recent.length" class="state">暂无其他访客</p>
        <VisitorRow v-for="v in recent" :key="v.hash" :visitor="v" />
      </div>
    </div>
  </WindowCard>
</template>

<style scoped>
.wm {min-width:0;display:flex;flex-direction:column}
.section-heading {min-height:36px}
.visitor-panel {flex:auto;padding-bottom:10px;min-height:0}
.metrics {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:8px;padding-bottom:19px;border-bottom:1px solid var(--line)}
.metrics div {display:flex;flex-direction:column;gap:2px;align-items:center}
.metrics div+div {border-left:1px solid var(--edge)}
.metrics span {color:var(--muted);font-size:12px}
.metrics strong {font-size:26px;line-height:1.35;letter-spacing:-.045em}
.metrics div:first-child strong {color:var(--green)}
.people {max-height:395px;padding-right:9px;margin-right:-10px}
.recent-heading {border-top:1px solid var(--line);padding-top:10px;margin-top:3px}
.recent-heading h3 {font-size:14px}
.recent-heading span {font-size:12px;margin-left:4px}
.state {min-height:85px}
@media(max-width:760px){.section-heading{min-height:32px}.metrics strong{font-size:23px}.people{max-height:435px}}
</style>
