<script setup>
import { nextTick, ref, watch } from 'vue'
import { LogOut, UserRound, Camera, Sparkles, ShieldCheck, Check, Mail, Palette } from '@lucide/vue'
import { useAuth } from '../composables/useAuth'
import { useHeartbeat } from '../composables/useHeartbeat'
import { useAi } from '../composables/useAi'
import OverlayDialog from './OverlayDialog.vue'
import AiSettings from './AiSettings.vue'
import MediaSettings from './MediaSettings.vue'
import EmailSettings from './EmailSettings.vue'
import AppearanceSettings from './AppearanceSettings.vue'

const auth = useAuth()
const { authName, authUser, authPass, authToken, authLoading, authStatus, authDevice } = auth
const hb = useHeartbeat()
const { userName, sessionId, profileError, profileBusy } = hb
const ai = useAi()
const dialog = ref(null)
const active = ref('')
const nickname = ref('')
const feedback = ref('')
const tabs = [
  { name:'account', label:'账号', icon:UserRound },
  { name:'profile', label:'昵称与头像', icon:Camera },
  { name:'appearance', label:'外观', icon:Palette },
  { name:'ai', label:'AI 模型', icon:Sparkles },
  { name:'media', label:'图片与音乐', icon:Camera },
  { name:'email', label:'邮箱提醒', icon:Mail },
]
function select(tab) {
  active.value = tab
  authStatus.value = ''
  profileError.value = feedback.value = ''
  nickname.value = userName.value
  authPass.value = ''
}
async function open(tab = 'account') {
  select(tab)
  await nextTick()
  dialog.value.open()
}
async function login() {
  await auth.login(ai)
  if (authToken.value) dialog.value.close()
}
function logout() {
  auth.logout()
  dialog.value.close()
}
async function changeProfile(operation, message) {
  feedback.value = ''
  if (await operation) feedback.value = message
}
function upload(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) changeProfile(hb.uploadAvatar(file), '头像已更新')
}
watch(userName, (value, old) => { if (nickname.value === old) nickname.value = value })
defineExpose({ open })
</script>

<template>
  <OverlayDialog title="个人设置" ref="dialog" @close="select('')">
    <div class="options">
      <button v-for="tab of tabs" :key="tab.name" class="inline" :aria-pressed="active===tab.name" @click="select(tab.name)">
        <component :is="tab.icon"/>{{tab.label}}
      </button>
    </div>
    <template v-if="active==='account'">
      <div v-if="authToken" class="fields">
        <div class="profile-block inline">
          <ShieldCheck />
          <div>
            <h3>{{ authName || authUser }}</h3>
            <p v-if="authDevice" class="description">已绑定 {{authDevice}}</p>
          </div>
        </div>
        <button class="btn" @click="logout"><LogOut />退出登录</button>
      </div>
      <form v-else class="fields" @submit.prevent="login">
        <label>账号<input v-model.trim="authUser" required name="username" autocomplete="username" /></label>
        <label>密码<input v-model="authPass" required name="password" type="password" autocomplete="current-password" /></label>
        <p class="error" v-if="authStatus" role="alert">{{authStatus}}</p>
        <button type="submit" class="btn primary" :disabled="authLoading">{{authLoading?'登录中…':'登录'}}</button>
      </form>
    </template>
    <div v-if="active==='profile'" class="fields">
      <form class="fields" @submit.prevent="changeProfile(hb.saveUserName(nickname),'昵称已保存')">
        <label>昵称<input v-model.trim="nickname" aria-label="昵称" maxlength="40" required autocomplete="nickname" /></label>
        <button class="btn primary" :disabled="!sessionId || !nickname.trim() || profileBusy">保存昵称</button>
      </form>
      <h3>选择头像</h3>
      <div class="presets">
        <button v-for="(icon,i) in ['🌙','🌸','🦊','🐱','🌊','⭐','🍀','🪐']" :key="i"
          :disabled="!sessionId || profileBusy" :aria-label="'选择头像 '+(i+1)"
          @click="changeProfile(hb.selectPreset(i),'头像已更新')">{{icon}}</button>
      </div>
      <label class="upload btn" :class="{disabled:!sessionId || profileBusy}">
        <Camera />上传头像
        <input :disabled="!sessionId || profileBusy" type="file" accept="image/png,image/jpeg,image/webp" @change="upload" />
      </label>
      <p class="description">JPEG、PNG 或 WebP，最大 5 MB</p>
      <p v-if="profileError" class="error" role="alert">{{profileError}}</p>
      <p v-else-if="feedback" class="inline success" role="status"><Check />{{feedback}}</p>
    </div>
    <AiSettings v-if="active==='ai'" />
    <AppearanceSettings v-if="active==='appearance'" />
    <MediaSettings v-if="active==='media'" />
    <EmailSettings v-if="active==='email'" />
  </OverlayDialog>
</template>

<style scoped>
.options {display:flex;flex-wrap:wrap;background:var(--recess);padding:4px;border-radius:13px;gap:4px;margin-bottom:21px}
.options button {flex:auto;justify-content:center;padding:9px 2px;font-weight:600;font-size:13px;color:var(--muted);border-radius:9px}
.options svg.lucide {width:16px;height:16px}
.options [aria-pressed=true] {color:var(--accent);background:var(--raised);box-shadow:var(--shadow)}
.fields,.fields label:not(.upload) {display:grid;gap:16px;min-width:0}
.fields label:not(.upload) {gap:7px;color:var(--soft);font-size:13px}
.fields input {color:var(--text);font-size:16px}
.fields .btn {min-height:44px;font-size:14px}
.profile-block {gap:16px;overflow-wrap:anywhere;padding-block:12px}
.profile-block svg.lucide {color:var(--green);width:32px;height:32px}
h3 {margin-bottom:-4px}
.presets {display:grid;grid-template-columns:repeat(8,1fr);gap:6px}
.presets button {font-size:22px;border-radius:50%;aspect-ratio:1;background:var(--raised);border:1px solid var(--edge)}
.presets button:hover {border-color:var(--accent)}
.upload {position:relative;cursor:pointer}
.upload:focus-within {outline:2px solid var(--accent)}
.upload.disabled {opacity:.5}
.upload input {position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}
.success {color:var(--green)}
@media(max-width:430px){.presets{grid-template-columns:repeat(4,1fr)}.presets button {aspect-ratio:auto;border-radius:14px;min-height:48px}}
@media(max-width:350px){.options svg.lucide {display:none}}
</style>
