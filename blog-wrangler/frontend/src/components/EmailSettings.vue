<script setup>
import { reactive, ref, watch } from 'vue'
import { Check, Mail } from '@lucide/vue'
import { useAuth } from '../composables/useAuth'
import { request } from '../composables/requests'
import { API_BASE } from '../utils/helpers'

const { authToken, authHeaders, restoring } = useAuth()
const draft = reactive({ enabled:true, recipient:'2314063607@qq.com' })
const defaultRecipient = ref('2314063607@qq.com')
const loading = ref(false)
const busy = ref(false)
const saved = ref(false)
const error = ref('')
let generation = 0

function reset() {
  generation++
  loading.value = false
  busy.value = false
  saved.value = false
  error.value = ''
  draft.enabled = true
  draft.recipient = defaultRecipient.value
}

async function load() {
  if (!authToken.value) return reset()
  const current = ++generation
  loading.value = true
  saved.value = false
  error.value = ''
  try {
    const response = await request(API_BASE + '/api/user/email-config', { headers: authHeaders() })
    if (!response.ok) throw new Error()
    const data = await response.json()
    if (current !== generation || !authToken.value) return
    draft.enabled = data.enabled !== false
    draft.recipient = data.recipient || defaultRecipient.value
    if (data.defaultRecipient) defaultRecipient.value = data.defaultRecipient
  } catch {
    if (current === generation) error.value = '读取邮箱提醒设置失败，请稍后再试。'
  } finally {
    if (current === generation) loading.value = false
  }
}

async function save() {
  if (busy.value || !authToken.value) return
  const recipient = draft.recipient.trim()
  if (!/^[^\s@<>"]{1,64}@[^\s@<>"]+\.[^\s@<>"]+$/.test(recipient)) {
    error.value = '请输入有效的接收邮箱。'
    return
  }
  const current = ++generation
  busy.value = true
  saved.value = false
  error.value = ''
  try {
    const response = await request(API_BASE + '/api/user/email-config', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type':'application/json' },
      body: JSON.stringify({ enabled: draft.enabled, recipient }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw Object.assign(new Error(), { message: data.error || '' })
    if (current !== generation) return
    draft.enabled = data.enabled !== false
    draft.recipient = data.recipient || recipient
    saved.value = true
  } catch (failure) {
    if (current === generation) error.value = failure?.message || '未能保存邮箱提醒设置，请稍后再试。'
  } finally {
    if (current === generation) busy.value = false
  }
}

watch([authToken, restoring], ([token, isRestoring]) => {
  if (isRestoring) return
  if (!token) return reset()
  void load()
}, { immediate:true })
</script>

<template>
  <div class="email-settings">
    <div v-if="!authToken" class="email-guide">
      <Mail />
      <p>登录账号后，可以在这里配置访客访问时的邮件提醒。</p>
    </div>
    <p v-else-if="restoring || loading" class="state loading" role="status">读取设置中…</p>
    <form v-else class="fields" @submit.prevent="save" @input="saved=false;error=''">
      <fieldset :disabled="!!busy">
        <label class="toggle">
          <input v-model="draft.enabled" type="checkbox" name="email-enabled">
          <span>有新访客访问网站时发送邮件提醒</span>
        </label>
        <label>接收邮箱
          <input v-model.trim="draft.recipient" type="email" name="email-recipient" maxlength="254"
            autocomplete="email" :placeholder="defaultRecipient" required>
        </label>
        <p class="description">
          通过 Resend 发送到上面的邮箱，默认发送到 {{ defaultRecipient }}。同一访客 30 分钟内只会提醒一次。
        </p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-else-if="saved" class="inline success" role="status"><Check />邮箱提醒设置已保存</p>
        <button class="btn primary" type="submit" :disabled="busy">
          <Check v-if="saved" />{{ busy ? '保存中…' : saved ? '已保存' : '保存设置' }}
        </button>
      </fieldset>
    </form>
  </div>
</template>

<style scoped>
.email-settings {display:grid;gap:16px;min-width:0}
.email-guide {display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--edge);border-radius:14px;background:var(--recess);color:var(--muted);font-size:13px}
.email-guide svg.lucide {color:var(--accent);width:22px;height:22px;flex:none}
fieldset {display:grid;gap:15px;border:0;min-width:0;margin:0;padding:0;color:var(--soft);font-size:13px}
label:not(.toggle) {display:grid;gap:7px}
input[type=email] {font-size:15px;color:var(--text);padding-block:10px;width:100%}
.toggle {display:flex;align-items:center;gap:10px;cursor:pointer;color:var(--text);font-weight:600}
.toggle input {width:17px;height:17px;flex:none}
.description {font-size:12px;line-height:1.65;color:var(--muted)}
.success {color:var(--green);font-size:13px}
.btn {min-height:42px}
</style>
