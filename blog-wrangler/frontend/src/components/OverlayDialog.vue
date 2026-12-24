<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { X } from '@lucide/vue'
defineProps({ title: { type:String, required:true } })
const emit = defineEmits(['close'])
const dialog = ref(null)
function open() { if (!dialog.value.open) dialog.value.showModal() }
function close() { if (dialog.value.open) dialog.value.close() }
onBeforeUnmount(() => dialog.value?.close())
defineExpose({ open, close })
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @close="emit('close')" @click.self="close">
    <div class="sheet">
      <header class="space">
        <h2>{{ title }}</h2>
        <button class="quiet icon-btn" autofocus aria-label="关闭" @click="close"><X /></button>
      </header>
      <div class="content scrollable">
        <slot />
      </div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {color:var(--text);background:transparent;padding:0;border:none;width:min(var(--dialog-width,460px),100% - 2 * var(--gutter));
  margin:auto;max-width:none;max-height:none;overflow:visible}
dialog::backdrop {background:#04061ab8;backdrop-filter:blur(5px)}
.sheet {border:1px solid var(--edge);border-radius:20px;max-height:85vh;max-height:85dvh;display:flex;flex-direction:column;overflow:hidden;
  background:var(--surface);box-shadow:var(--lift)}
dialog[open] .sheet {animation:appear .18s ease-out both}
header {padding:16px var(--pad) 10px}
header .icon-btn {margin-right:-6px}
.content {padding:8px var(--pad) var(--pad);overscroll-behavior:contain}
@media(max-width:540px) {
  dialog {width:100%;margin:auto 0 0}
  .sheet {border-radius:22px 22px 0 0;max-height:92vh;max-height:92dvh}
  .content {padding-bottom:calc(24px + env(safe-area-inset-bottom))}
}
</style>
