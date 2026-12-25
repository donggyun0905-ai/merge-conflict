<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { mainWorkspace } from '../game/workspaces'
import { displayPath, resolvePath } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'

const props = defineProps<{ workspace?: Workspace; active?: boolean }>()
const ws = props.workspace ?? mainWorkspace

const text = ref('')
const saved = ref('')
const notice = ref('')
const dirty = computed(() => text.value !== saved.value)
/** The file on disk is no longer what was opened, and there are unsaved edits here. */
const changedOnDisk = ref(false)
const area = ref<HTMLTextAreaElement | null>(null)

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
    show(content)
    notice.value = ''
    await nextTick()
    area.value?.setSelectionRange(0, 0)
    if (props.active) area.value?.focus()
  },
  { immediate: true },
)

function show(content: string) {
  text.value = content
  saved.value = content
  changedOnDisk.value = false
}

/**
 * Follow the disk: `git switch`, `git restore` or a script can change the open file. Without this
 * the old text stays on screen, and saving it writes yesterday's branch over today's.
 */
async function followDisk(force = false) {
  const path = ws.openFilePath
  if (!path) return
  const now = await ws.disk.readText(path).catch(() => null)
  if (path !== ws.openFilePath) return
  if (now === null) {
    if (!dirty.value) ws.openFilePath = null
  } else if (force || (now !== saved.value && !dirty.value)) show(now)
  else changedOnDisk.value = now !== saved.value && now !== text.value
}
const timer = setInterval(() => void followDisk(), 1500)
onBeforeUnmount(() => clearInterval(timer))

watch(
  () => props.active,
  async (active) => {
    if (!active) return
    await followDisk()
    // `code 파일` in the terminal: what is typed next belongs here, not at the prompt.
    setTimeout(() => {
      const el = document.activeElement
      if (props.active && !el?.closest('.editor')) area.value?.focus()
    })
  },
  { immediate: true },
)

/** Open a file by path, from the terminal's folder; a new name makes an empty file (like `code 새파일`). */
const openName = ref('')
const openError = ref('')
/** The folder a new file's path names and that is not there: offered to be made (a typo should not make one). */
const missingFolder = ref('')
async function openByName() {
  const name = openName.value.trim()
  if (!name) return
  const path = resolvePath(name, ws.cwd)
  openError.value = ''
  missingFolder.value = ''
  if (await ws.disk.isDir(path)) {
    openError.value = '폴더예요. 파일 이름까지 써요.'
    return
  }
  if (!(await ws.disk.exists(path))) {
    const parent = path.slice(0, path.lastIndexOf('/')) || '/'
    if (!(await ws.disk.isDir(parent))) {
      openError.value = `${displayPath(parent)} 폴더가 없어요.`
      missingFolder.value = parent
      return
    }
    await ws.disk.writeText(path, '')
    // Shown before the game looks at the disk (that can take a second): text typed meanwhile must not
    // land in the file that was open before.
    openName.value = ''
    ws.openFile(path)
    await ws.afterChange()
    return
  }
  openName.value = ''
  ws.openFile(path)
}

async function makeFolder() {
  await ws.disk.mkdirp(missingFolder.value)
  await openByName()
}

async function save() {
  if (!ws.openFilePath) return
  saved.value = text.value
  changedOnDisk.value = false
  await ws.disk.writeText(ws.openFilePath, text.value)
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
      <form class="open" @submit.prevent="openByName">
        <input v-model="openName" aria-label="열 파일" placeholder="다른 파일 열기 · 새 파일" spellcheck="false" />
      </form>
      <button :disabled="!dirty" @click="save">저장 (Ctrl+S)</button>
    </div>
    <p v-if="openError" class="err">
      {{ openError }}
      <button v-if="missingFolder" class="reread" @click="makeFolder">폴더 만들고 열기</button>
    </p>
    <p v-if="changedOnDisk" class="err">
      터미널에서 이 파일이 바뀌었어요 (브랜치 이동 등). 저장하면 지금 글로 덮어써요.
      <button class="reread" @click="followDisk(true)">바뀐 파일 다시 읽기</button>
    </p>
    <textarea ref="area" v-model="text" spellcheck="false" @keydown="onKeydown" />
  </div>
  <div v-else class="empty">
    <p>열린 파일이 없어요.</p>
    <form class="open" @submit.prevent="openByName">
      <input v-model="openName" aria-label="열 파일" placeholder="~/git-practice/hello.txt" spellcheck="false" />
      <button :disabled="!openName.trim()">열기 · 새 파일</button>
    </form>
    <p v-if="openError" class="err">
      {{ openError }}
      <button v-if="missingFolder" class="reread" @click="makeFolder">폴더 만들고 열기</button>
    </p>
    <p>
      파일 경로를 쓰면 열고, 없는 이름이면 빈 파일을 만들어요 (터미널 폴더 기준). 터미널에서는
      <code>code &lt;파일&gt;</code>.
    </p>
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
.open {
  display: flex;
  gap: 6px;
}
.open input {
  min-width: 0;
  width: 220px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  font-family: var(--mono);
  font-size: 12px;
}
.err {
  margin: 4px 16px;
  color: var(--warn);
  font-size: 12px;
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
