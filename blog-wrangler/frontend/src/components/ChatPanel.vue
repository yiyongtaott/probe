<script setup>
import WindowCard from './WindowCard.vue'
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
const time = ms => formatBeijing(ms).slice(11,19)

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
  <WindowCard path="~/tty/chat.log" id="chat" class="chat" aria-labelledby="chat-heading">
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
          <time :title="formatBeijing(item.timestamp)">[{{time(item.timestamp)}}]</time>
          <strong>&lt;{{item.user || '访客'}}&gt;</strong> : <p>{{item.message}}</p>
        </article>
      </div>
      <div v-show="!showChat" class="conversation scrollable" ref="timeline" aria-label="设备动态" tabindex="0">
        <p v-if="!realtimeMessages.length" class="state">暂无动态</p>
        <div v-for="item in realtimeMessages" :key="item.device+'-'+item.timestamp" class="event">
          <div class="space">
            <strong class="device-key" :style="{'--device':getDeviceColor(item.device)}">{{getDeviceName(item.device)}}</strong>
            <time :title="formatBeijing(item.timestamp)">[{{time(item.timestamp)}}]</time>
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
            maxlength="500" autocomplete="off"
            @keydown.enter="e=>{if(e.isComposing || e.keyCode===229)e.preventDefault()}" />
          <button class="btn primary" type="submit" :disabled="!isOnline || !chatInput.trim() || sending">
            <SendHorizontal/>{{sending?'发送中':'发送'}}
          </button>
        </form>
        <p v-if="sendError" role="alert" class="error">{{sendError}}</p>
      </div>
    </div>
  </WindowCard>
</template>

<style scoped>
.chat {min-width:0;display:flex;flex-direction:column}
.section-heading {min-height:36px}
.tabs {background:var(--raised);border-radius:10px;padding:3px;gap:4px}
.tabs button {padding:5px 12px;font-size:12px;font-weight:500;border-radius:8px;color:var(--muted)}
.tabs [aria-pressed=true] {color:var(--accent);background:var(--surface);box-shadow:var(--shadow)}
.panel {display:flex;flex-direction:column;gap:14px;min-height:390px;height:0;flex:1 0 390px}
.conversation {min-height:0;flex:1 1 0px;padding-right:10px;margin-right:-10px;overflow-wrap:anywhere;scrollbar-gutter:stable}
article {font:13px/1.8 var(--mono);padding:6px 0}
article + article {border-top:1px dashed var(--line)}
article strong {color:var(--accent-arch);margin-left:6px}
time {white-space:nowrap;font-size:11px;color:var(--muted)}
article p {display:inline;white-space:pre-wrap}
.own strong {color:var(--accent)}
.event {padding:9px 0;font:13px/1.65 var(--mono);color:var(--warn)}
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
