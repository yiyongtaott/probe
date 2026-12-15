<script setup>
import { ref, nextTick, watch } from 'vue'
import { MessageSquare, SendHorizontal, ArrowDown, Pencil } from '@lucide/vue'
import { chatState } from '../composables/useChat'
import { useHeartbeat } from '../composables/useHeartbeat'
import { formatBeijing, getDeviceName, getDeviceColor } from '../utils/helpers'

defineEmits(['settings'])
const { userName, sessionId, isOnline } = useHeartbeat()
const {
  chatMessages, realtimeMessages, chatInput, newMessageCount, logContainerRef, sending, sendError,
  sendChatMessage, handleScroll, scrollToBottom,
} = chatState
const showChat = ref(true)
const timeline = ref(null)
const input = ref(null)
const time = ms => formatBeijing(ms).slice(5,16)

function showLatest() {
  if (timeline.value) timeline.value.scrollTop = timeline.value.scrollHeight
}
watch(realtimeMessages, () => { if(!showChat.value) nextTick(showLatest) })
watch(showChat, value => nextTick(value ? scrollToBottom : showLatest))
function send() {
  if (!showChat.value) return
  sendChatMessage(userName.value, sessionId.value, isOnline.value)
  input.value?.focus()
}
</script>

<template>
  <section class="chat" aria-labelledby="chat-heading">
    <div class="space section-heading">
      <h2 class="title" id="chat-heading"><MessageSquare />聊天室</h2>
      <div class="tabs inline">
        <button :aria-pressed="showChat" @click="showChat=true">消息</button>
        <button :aria-pressed="!showChat" @click="showChat=false">设备动态</button>
      </div>
    </div>
    <div class="panel">
      <div v-show="showChat" class="conversation scrollable" ref="logContainerRef" @scroll="handleScroll" role="log" aria-label="聊天消息" tabindex="0">
        <p v-if="!chatMessages.length" class="state">还没有消息</p>
        <article v-for="item in chatMessages" :key="item.id" :class="{own:item.sessionId && item.sessionId===sessionId}">
          <div class="byline inline">
            <strong class="ellipsis">{{item.user || '访客'}}</strong>
            <time>{{time(item.timestamp)}}</time>
          </div>
          <p>{{item.message}}</p>
        </article>
      </div>
      <div v-show="!showChat" class="conversation scrollable" ref="timeline" aria-label="设备动态" tabindex="0">
        <p v-if="!realtimeMessages.length" class="state">暂无动态</p>
        <div v-for="item in realtimeMessages" :key="item.device+'-'+item.timestamp" class="event">
          <div class="space">
            <strong class="device-key" :style="{'--device':getDeviceColor(item.device)}">{{getDeviceName(item.device)}}</strong>
            <time>{{time(item.timestamp)}}</time>
          </div>
          <p>{{item.status}}</p>
        </div>
      </div>
      <div v-if="showChat" class="composer">
        <div class="space">
          <button class="inline identity" @click="$emit('settings','profile')"><Pencil/><span class="ellipsis">{{userName}}</span></button>
          <button v-if="newMessageCount" class="text-action" @click="scrollToBottom"><ArrowDown/>{{newMessageCount}} 条新消息</button>
        </div>
        <form class="space" @submit.prevent="send">
          <input ref="input" v-model="chatInput" aria-label="消息" :placeholder="isOnline?'写条消息…':'等待连接…'"
            @keydown.enter="e=>{if(e.isComposing || e.keyCode===229)e.preventDefault()}" />
          <button class="btn primary" type="submit" :disabled="!isOnline || !chatInput.trim() || sending">
            <SendHorizontal/>{{sending?'发送中':'发送'}}
          </button>
        </form>
        <p v-if="sendError" role="alert" class="error">{{sendError}}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chat {min-width:0;display:flex;flex-direction:column}
.section-heading {min-height:36px}
.tabs {background:var(--raised);border-radius:10px;padding:3px;gap:4px}
.tabs button {padding:5px 12px;font-size:12px;font-weight:500;border-radius:8px;color:var(--muted)}
.tabs [aria-pressed=true] {color:var(--accent);background:var(--surface);box-shadow:var(--shadow)}
.panel {display:flex;flex-direction:column;gap:14px;min-height:390px;height:0;flex:1 0 390px}
.conversation {min-height:0;flex:1 1 0px;padding-right:10px;margin-right:-10px;overflow-wrap:anywhere;scrollbar-gutter:stable}
article {display:flex;align-items:flex-start;flex-direction:column;gap:6px}
article+article {margin-top:16px}
.byline {font-size:12px;max-width:100%;color:var(--muted);gap:11px}
.byline strong {color:var(--soft)}
time {white-space:nowrap;font-size:11px;color:var(--muted)}
article p {background:var(--raised);border-radius:4px 13px 13px 13px;padding:9px 13px;max-width:89%;white-space:pre-wrap}
.own {align-items:flex-end}
.own p {background:var(--tint);border-radius:13px 4px 13px 13px}
.own .byline strong {color:var(--accent)}
.event {padding:12px 0}
.event+.event {border-top:1px solid var(--line)}
.event p {color:var(--soft);margin-top:5px}
.composer {padding-top:12px;border-top:1px solid var(--line)}
.composer .identity {font-size:13px;color:var(--muted)}
.identity svg.lucide {width:14px;height:14px}
.identity:hover {color:var(--accent)}
.text-action {white-space:nowrap;flex:none}
form {margin-top:10px}
form input {flex:1}
.error {margin-top:7px;font-size:13px}
@media(max-width:980px) {.panel{min-height:430px;flex-basis:430px}}
@media(max-width:760px) {
  form {gap:8px}
  form .btn svg.lucide {display:none}
  form input {scroll-margin-bottom:90px}
  .section-heading {min-height:32px}
}
</style>
