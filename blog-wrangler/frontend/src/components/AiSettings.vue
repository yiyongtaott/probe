<script setup>
import { reactive, ref, watch } from 'vue'
import { Check, RefreshCw } from '@lucide/vue'
import { useAuth } from '../composables/useAuth'
import { useAi } from '../composables/useAi'

const { authToken, restoring } = useAuth()
const ai = useAi()
const cfModels = ['@cf/qwen/qwen2.5-coder-32b-instruct','@cf/meta/llama-3.1-8b-instruct','@cf/qwen/qwq-32b']
const defaults = { cf:cfModels[0], openai:'gpt-4o-mini', google:'gemini-1.5-flash' }
const draft = reactive({})
const models = ref([])
const busy = ref('')
const error = ref('')
const saved = ref(false)
let operation = 0

function reset() {
  operation++
  busy.value = error.value = ''
  saved.value = false
  models.value = []
  draft.provider = ai.aiProvider.value
  draft.model = ai.aiModel.value
  draft.baseUrl = ai.aiBaseUrl.value
  draft.apiKey = ai.aiApiKey.value
}
watch([authToken,restoring], reset, {immediate:true})
function changeProvider() {
  draft.model = defaults[draft.provider]
  draft.baseUrl = draft.apiKey = ''
  if (draft.provider === ai.aiProvider.value) reset()
  models.value = []
}
async function submit(action) {
  if (busy.value) return
  const current = ++operation
  busy.value = action
  saved.value = false
  error.value = ''
  try {
    if (action === 'models') {
      if (!draft.apiKey) {
        error.value = '请先填写 API Key。'
        return
      }
      const list = await ai.fetchModels(draft)
      if (current !== operation) return
      models.value = list
      if (list.length && !list.includes(draft.model)) draft.model = list[0]
      if (!list.length) error.value = '暂未获取到模型，可手动填写。'
    } else {
      await ai.saveAiConfig({...draft}, authToken.value)
      if (current === operation) saved.value = true
    }
  } catch {
    if (current === operation) error.value = action === 'models' ? '获取模型失败，请检查地址和密钥。' : '未能保存配置，请稍后再试。'
  } finally {
    if (current === operation) busy.value = ''
  }
}
</script>

<template>
  <p v-if="restoring" class="state loading" role="status">读取设置中…</p>
  <form v-else @submit.prevent="submit('save')" @input="saved=false;error=''">
    <fieldset :disabled="!!busy">
      <label>AI 提供方
        <select v-model="draft.provider" @change="changeProvider">
          <option value="cf">Cloudflare Workers AI</option>
          <option value="openai">OpenAI 协议</option>
          <option value="google">Google 协议</option>
        </select>
      </label>
      <label v-if="draft.provider==='cf'">模型
        <select v-model="draft.model">
          <option v-for="m of cfModels" :key="m" :value="m">{{m.split('/').at(-1)}}</option>
          <option v-if="draft.model && !cfModels.includes(draft.model)" :value="draft.model">{{draft.model}}</option>
        </select>
      </label>
      <template v-else>
        <label>Base URL
          <input v-model.trim="draft.baseUrl" type="url" :placeholder="draft.provider==='openai'?'https://api.openai.com/v1':'https://generativelanguage.googleapis.com/v1beta'">
        </label>
        <label>API Key<input v-model.trim="draft.apiKey" type="password" autocomplete="off" required></label>
        <div>
          <label for="model">模型</label>
          <div class="space choices">
            <input id="model" v-model.trim="draft.model" list="ai-model-list" required>
            <datalist id="ai-model-list"><option v-for="m in models" :key="m" :value="m"/></datalist>
            <button type="button" class="btn" @click="submit('models')"><RefreshCw :class="{spinning:busy==='models'}"/>获取模型</button>
          </div>
        </div>
      </template>
      <span class="description">{{ authToken ? '配置随账号同步' : '配置仅保存在此浏览器' }}
        <template v-if="ai.aiUsageToday.value[draft.provider]!=null"> · 今日已用 {{ai.aiUsageToday.value[draft.provider]}} 次</template>
      </span>
      <p class="error" v-if="error" role="alert">{{error}}</p>
      <button class="btn primary" type="submit">
        <Check v-if="saved" />{{busy==='save'?'保存中…':saved?'已保存':'保存设置'}}
      </button>
    </fieldset>
  </form>
</template>

<style scoped>
fieldset,label {display:grid;gap:7px;border:0;min-width:0;margin:0;padding:0}
fieldset {gap:15px;color:var(--soft);font-size:13px}
select,input {font-size:15px;color:var(--text);padding-block:10px;width:100%}
.choices {margin-top:7px;gap:8px}
.choices input {flex:auto}
.btn {min-height:42px}
</style>
