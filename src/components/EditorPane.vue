<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { store } from '../game/store'
import { checkMission } from '../game/mission'
import { readText, writeText } from '../terminal/fs'
import { displayPath } from '../terminal/io'

const text = ref('')
const saved = ref('')
const notice = ref('')
const dirty = computed(() => text.value !== saved.value)

watch(
  () => store.openFilePath,
  async (path) => {
    if (!path) return
    let content: string
    try {
      content = await readText(path)
    } catch {
      store.openFilePath = null // file no longer exists (e.g. after a reset)
      return
    }
    text.value = content
    saved.value = content
    notice.value = ''
  },
  { immediate: true },
)

async function save() {
  if (!store.openFilePath) return
  await writeText(store.openFilePath, text.value)
  saved.value = text.value
  notice.value = '저장했습니다'
  setTimeout(() => (notice.value = ''), 1500)
  await checkMission()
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
  <div v-if="store.openFilePath" class="editor">
    <div class="bar">
      <span class="file">{{ displayPath(store.openFilePath) }}<span v-if="dirty" class="dot"> ●</span></span>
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
}
.bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}
.file { font-family: var(--mono); }
.dot { color: var(--warn); }
.notice { margin-left: auto; color: var(--ok); }
button {
  padding: 5px 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--panel);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
button:disabled { opacity: 0.4; cursor: default; }
textarea {
  flex: 1;
  padding: 14px 16px;
  border: 0;
  outline: none;
  resize: none;
  background: var(--bg);
  color: var(--text);
  font-family: var(--mono);
  font-size: 14px;
  line-height: 1.6;
  tab-size: 4;
}
.empty {
  padding: 24px;
  color: var(--muted);
}
code {
  font-family: var(--mono);
  color: var(--accent);
}
</style>
