<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { Search } from '@lucide/vue'
import OverlayDialog from './OverlayDialog.vue'

const props = defineProps({ actions: { type: Array, default: () => [] } })
const dialog = ref(null)
const input = ref(null)
const query = ref('')
const active = ref(0)
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return props.actions
  return props.actions.filter(action => `${action.label} ${action.hint || ''}`.toLowerCase().includes(needle))
})
watch(filtered, () => { active.value = 0 })
watch(active, async () => {
  await nextTick()
  document.getElementById('command-option-' + active.value)?.scrollIntoView({ block: 'nearest' })
})

function run(action) {
  if (!action) return
  dialog.value.close()
  action.run?.()
}
function onKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    active.value = Math.min(active.value + 1, Math.max(0, filtered.value.length - 1))
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    active.value = Math.max(0, active.value - 1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    run(filtered.value[active.value])
  }
}
async function open() {
  query.value = ''
  active.value = 0
  await nextTick()
  dialog.value.open()
  input.value?.focus()
}
defineExpose({ open })
</script>

<template>
  <OverlayDialog ref="dialog" class="command-dialog" title="命令面板">
    <div class="command-content">
      <label class="command-search">
        <Search />
        <span class="sr-only">搜索命令</span>
        <input ref="input" v-model="query" role="combobox" :aria-expanded="filtered.length ? 'true' : 'false'"
          :aria-controls="filtered.length ? 'command-list' : undefined"
          aria-autocomplete="list" :aria-activedescendant="filtered.length ? 'command-option-' + active : undefined"
          type="search" placeholder="搜索页面、工具或操作…" autocomplete="off" @keydown="onKeydown">
      </label>
      <div v-if="filtered.length" id="command-list" class="command-list" role="listbox" aria-label="可用命令">
        <button v-for="(action, i) in filtered" :id="'command-option-' + i" :key="action.id" class="command-item"
          :class="{ active: i === active }" role="option" :aria-selected="i === active"
          @mouseenter="active = i" @click="run(action)">
          <component :is="action.icon" />
          <span>{{ action.label }}</span>
          <small v-if="action.hint">{{ action.hint }}</small>
        </button>
      </div>
      <p v-else class="state" role="status">没有匹配的命令，试试「壁纸」「专注」或「主题」。</p>
      <p class="command-hint"><kbd>↑</kbd><kbd>↓</kbd> 选择 · <kbd>Enter</kbd> 执行 · <kbd>Esc</kbd> 关闭</p>
    </div>
  </OverlayDialog>
</template>

<style scoped>
.command-dialog {--dialog-width:520px}
.command-content {display:grid;gap:10px}
.command-search {display:flex;align-items:center;gap:8px;padding:0 12px;border:1px solid var(--edge);border-radius:11px;background:var(--recess);color:var(--muted)}
.command-search:focus-within {border-color:var(--accent);box-shadow:0 0 0 3px var(--tint)}
.command-search svg.lucide {width:17px;height:17px}
.command-search input {width:100%;border:0;background:transparent;padding:11px 0;font-size:15px;min-height:0}
.command-search input:focus-visible {outline:none;box-shadow:none}
.command-list {display:grid;gap:3px;max-height:min(52vh,360px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.command-item {display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:10px;text-align:left;font-size:13px}
.command-item:hover,.command-item.active {background:var(--tint);color:var(--accent)}
.command-item svg.lucide {width:17px;height:17px;flex:none}
.command-item span {flex:1;min-width:0;overflow-wrap:anywhere}
.command-item small {color:var(--muted);font:10px var(--mono);white-space:nowrap}
.command-hint {font-size:11px;color:var(--muted);text-align:right}
kbd {padding:1px 5px;border:1px solid var(--edge);border-radius:4px;background:var(--raised);font:10px var(--mono)}
@media(max-width:480px) {
  .command-item small {display:none}
  .command-hint {text-align:left}
}
</style>
