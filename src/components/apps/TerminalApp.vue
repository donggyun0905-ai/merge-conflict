<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { displayPath } from '../../terminal/io'
import { terminalBridge } from '../../game/terminalBridge'
import { shellWord } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'
import TerminalPane from '../TerminalPane.vue'

/**
 * The terminal with a folder panel beside it, the way file panels sit next to the shell in
 * terminal apps such as Warp or MobaXterm. The panel follows the terminal's current folder, and
 * every button types the command it stands for into the terminal (pwd · ls · cd · mkdir · echo > ·
 * cat), so clicking teaches the same commands and is judged the same way.
 */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const term = ref<InstanceType<typeof TerminalPane> | null>(null)

/** Open or closed, kept while the page lives (closing the window keeps it). */
const panelOpen = ref(panelState.open)
watch(panelOpen, (v) => (panelState.open = v))

interface Entry {
  name: string
  dir: boolean
  hidden: boolean
}
const cwd = ref(ws.cwd)
const entries = ref<Entry[]>([])
const showHidden = ref(false)
const busy = ref(false)
const newFolder = ref('')
const newFile = ref({ name: '', text: '' })
const fileOpen = ref(false)

async function read() {
  cwd.value = ws.cwd
  const names = await ws.disk.pfs.readdir(ws.cwd).catch(() => [] as string[])
  const out: Entry[] = []
  for (const name of names) {
    const st = await ws.disk.pfs.stat(`${ws.cwd === '/' ? '' : ws.cwd}/${name}`).catch(() => null)
    if (st) out.push({ name, dir: st.isDirectory(), hidden: name.startsWith('.') })
  }
  entries.value = out.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
}

/** Type a command into the terminal, then look at the folder again. */
async function type(cmd: string) {
  if (busy.value || !term.value) return
  busy.value = true
  try {
    await term.value.type(cmd)
  } finally {
    busy.value = false
  }
  await read()
}

const word = (s: string) => shellWord(s.trim())
/** Text for echo: in double quotes, the way people write it, unless it has characters the shell would read. */
const echoText = (s: string) => (/["$`\\]/.test(s) ? shellWord(s) : `"${s}"`)

async function toggleHidden() {
  showHidden.value = !showHidden.value
  await type(showHidden.value ? 'ls -a' : 'ls')
}
async function makeFolder() {
  const name = newFolder.value.trim()
  if (!name) return
  newFolder.value = ''
  await type(`mkdir ${word(name)}`)
}
async function makeFile() {
  const name = newFile.value.name.trim()
  if (!name) return
  await type(`echo ${echoText(newFile.value.text)} > ${word(name)}`)
  newFile.value = { name: '', text: '' }
  fileOpen.value = false
}
const open = (e: Entry) => type(e.dir ? `cd ${word(e.name)}` : `cat ${word(e.name)}`)

// The terminal can change folder by itself (typed cd): follow it while the window is in front.
let timer: ReturnType<typeof setInterval> | undefined
watch(
  () => props.active && panelOpen.value,
  (on) => {
    clearInterval(timer)
    if (!on) return
    void read()
    timer = setInterval(() => {
      if (!busy.value && (ws.cwd !== cwd.value || !entries.value.length)) void read()
    }, 800)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearInterval(timer))

// The work terminal lets the game type into it (골든 타임).
if (ws === mainWorkspace) {
  const bridge = async (cmd: string) => {
    await term.value?.type(cmd)
    await read()
  }
  onMounted(() => (terminalBridge.type = bridge))
  onBeforeUnmount(() => {
    if (terminalBridge.type === bridge) terminalBridge.type = null
  })
}

defineExpose({ type })
</script>

<script lang="ts">
const panelState = { open: true }
</script>

<template>
  <div class="tapp" :class="{ withPanel: panelOpen }">
    <TerminalPane ref="term" :active="active" :workspace="workspace" @ran="read" />
    <button
      class="toggle"
      :aria-pressed="panelOpen"
      :title="panelOpen ? '폴더 패널 닫기' : '폴더 패널 열기'"
      @click="panelOpen = !panelOpen"
    >
      {{ panelOpen ? '폴더 ▸' : '◂ 폴더' }}
    </button>
    <aside v-if="panelOpen" class="panel" aria-label="폴더 패널">
      <header>
        <p class="label">지금 폴더</p>
        <p class="where" :title="cwd">{{ displayPath(cwd) }}</p>
        <div class="row">
          <button :disabled="busy" title="pwd" @click="type('pwd')">위치 (pwd)</button>
          <button :disabled="busy" title="ls" @click="type('ls')">목록 (ls)</button>
        </div>
        <div class="row">
          <button :disabled="busy || cwd === '/'" title="cd .." @click="type('cd ..')">위로 (cd ..)</button>
          <button :disabled="busy" title="cd ~" @click="type('cd ~')">홈 (cd ~)</button>
        </div>
        <label class="check">
          <input type="checkbox" :checked="showHidden" :disabled="busy" @change="toggleHidden" />
          숨은 파일 보기 (ls -a)
        </label>
      </header>

      <ul class="list">
        <li v-for="e in entries.filter((x) => showHidden || !x.hidden)" :key="e.name">
          <button
            class="entry"
            :class="{ dir: e.dir, hidden: e.hidden }"
            :disabled="busy"
            :title="e.dir ? `cd ${e.name}` : `cat ${e.name}`"
            @click="open(e)"
          >
            <span class="ic">{{ e.dir ? '▸' : '·' }}</span>
            <span class="name">{{ e.name }}{{ e.dir ? '/' : '' }}</span>
            <span class="what">{{ e.dir ? '들어가기' : '읽기' }}</span>
          </button>
        </li>
        <li v-if="!entries.some((x) => showHidden || !x.hidden)" class="empty">빈 폴더예요.</li>
      </ul>

      <footer>
        <form class="make" @submit.prevent="makeFolder">
          <input v-model="newFolder" placeholder="새 폴더 이름" aria-label="새 폴더 이름" spellcheck="false" />
          <button :disabled="busy || !newFolder.trim()" type="submit">만들기 (mkdir)</button>
        </form>
        <button v-if="!fileOpen" class="wide" :disabled="busy" @click="fileOpen = true">+ 새 파일 (echo &gt;)</button>
        <form v-else class="file" @submit.prevent="makeFile">
          <input v-model="newFile.name" placeholder="파일 이름 (예: hello.txt)" aria-label="새 파일 이름" />
          <input v-model="newFile.text" placeholder="넣을 한 줄" aria-label="파일 내용" />
          <div class="row">
            <button type="button" @click="fileOpen = false">취소</button>
            <button :disabled="busy || !newFile.name.trim()" type="submit">만들기</button>
          </div>
        </form>
        <p class="note">버튼은 왼쪽 터미널에 명령을 대신 쳐 줘요. 같은 명령을 직접 쳐도 돼요.</p>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.tapp {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  background: var(--term-bg, #0e1217);
}
.tapp.withPanel {
  grid-template-columns: minmax(0, 1fr) 220px;
}
.toggle {
  position: absolute;
  top: 6px;
  right: 8px;
  z-index: 2;
  padding: 2px 8px;
  border: 1px solid #2a3440;
  border-radius: 5px;
  background: #151b22;
  color: #8fcdf0;
  font-size: 11px;
  cursor: pointer;
}
.withPanel .toggle {
  right: 228px;
}
.panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 0;
  border-left: 1px solid #222a33;
  background: #121820;
  color: #d6e2ec;
  font-size: 12px;
}
header,
footer {
  display: grid;
  gap: 6px;
  padding: 10px;
}
header {
  border-bottom: 1px solid #222a33;
}
footer {
  border-top: 1px solid #222a33;
}
.label {
  margin: 0;
  color: #7d8b98;
  font-size: 11px;
}
.where {
  margin: 0;
  overflow: hidden;
  color: #8fcdf0;
  font-family: 'D2Coding', Consolas, monospace;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
button {
  padding: 4px 6px;
  border: 1px solid #2a3440;
  border-radius: 5px;
  background: #1a222c;
  color: #e8eef4;
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: #8fcdf0;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid #8fcdf0;
  outline-offset: 1px;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #c9d6e1;
}
.list {
  margin: 0;
  padding: 4px 0;
  overflow: auto;
  list-style: none;
}
.entry {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 5px 10px;
  border: 0;
  border-radius: 0;
  background: none;
  text-align: left;
}
.entry:hover:not(:disabled) {
  background: #1d2a36;
}
.entry .ic {
  width: 10px;
  color: #7d8b98;
}
.entry .name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-family: 'D2Coding', Consolas, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.entry.dir .name {
  color: #8fcdf0;
}
.entry.hidden .name {
  color: #7d8b98;
}
.entry .what {
  color: #7d8b98;
  font-size: 10.5px;
  visibility: hidden;
}
.entry:hover .what {
  visibility: visible;
}
.empty {
  padding: 8px 10px;
  color: #7d8b98;
}
input {
  min-width: 0;
  padding: 4px 6px;
  border: 1px solid #2a3440;
  border-radius: 5px;
  background: #0e1217;
  color: #fff;
  font: inherit;
  font-size: 11.5px;
}
.make {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px;
}
.file {
  display: grid;
  gap: 4px;
}
.note {
  margin: 0;
  color: #7d8b98;
  font-size: 10.5px;
  line-height: 1.4;
}
</style>
