<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { mainWorkspace } from '../game/workspaces'
import { displayPath } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'

const props = defineProps<{ workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace

const text = ref('')
const saved = ref('')
const notice = ref('')
const dirty = computed(() => text.value !== saved.value)

watch(
  () => ws.openFilePath,
  async (path) => {
    if (!path) return
    let content: string
    try {
      content = await ws.disk.readText(path)
    } catch {
      ws.openFilePath = null // file no longer exists (e.g. after a reset)
      return
    }
    text.value = content
    saved.value = content
    notice.value = ''
  },
  { immediate: true },
)

async function save() {
  if (!ws.openFilePath) return
  await ws.disk.writeText(ws.openFilePath, text.value)
  saved.value = text.value
  notice.value = '저장했습니다'
  setTimeout(() => (notice.value = ''), 1500)
  ws.onSave?.()
  await ws.afterChange()
}

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    save()
  } else if (e.key === 'Tab') {
    e.preventDefault()
    const el = e.target as HTMLTextAreaElement
    const { selectionStart: start, selectionEnd: end } = el
    text.value = text.value.slice(0, start) + '    ' + text.value.slice(end)
    requestAnimationFrame(() => el.setSelectionRange(start + 4, start + 4))
  }
}
</script>

<template>
  <div v-if="ws.openFilePath" class="editor">
    <div class="bar">
      <span class="file">{{ displayPath(ws.openFilePath) }}<span v-if="dirty" class="dot"> ●</span></span>
      <span class="notice">{{ notice }}</span>
      <button :disabled="!dirty" @click="save">저장 (Ctrl+S)</button>
    </div>
    <textarea v-model="text" spellcheck="false" @keydown="onKeydown" />
  </div>
  <div v-else class="empty">
    <p>열린 파일이 없어요.</p>
    <p>터미널에서 <code>code &lt;파일&gt;</code> 로 파일을 열어보세요.</p>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}
.bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px 8px 16px;
  background: var(--surface-2);
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}
.file {
  font-family: var(--mono);
}
.dot {
  color: var(--warn);
}
.notice {
  margin-left: auto;
  color: var(--ok);
}
button {
  padding: 6px 14px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
}
button:disabled {
  background: var(--line);
  color: var(--faint);
  cursor: default;
}
textarea {
  flex: 1;
  padding: 14px 16px;
  border: 0;
  outline: none;
  resize: none;
  background: var(--surface);
  color: var(--text);
  font-family: var(--mono);
  font-size: 14px;
  line-height: 1.6;
  tab-size: 4;
}
.empty {
  display: grid;
  place-content: center;
  height: 100%;
  text-align: center;
  color: var(--muted);
  background: var(--surface-2);
}
code {
  font-family: var(--mono);
  color: var(--code);
}
</style>
