<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { fromPercentScript, kernel, restartKernel, runInKernel, toPercentScript } from '../../python/kernel'
import { HOME } from '../../terminal/fs'
import { resolvePath } from '../../terminal/io'
import { logCommand, notePythonRun } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'

/**
 * The notebook, laid out the way Jupyter does it: code cells with In [n] numbers, their printed
 * output and the value of the last line as Out [n], and a variable list on the right. A notebook
 * saves as a .py file with `# %%` cell markers (what VS Code and Jupytext open as a notebook).
 */

const props = defineProps<{ ws: Workspace; active: boolean }>()

interface Cell {
  id: number
  code: string
  running: boolean
  /** In [n] of its last run (null: never run). */
  n: number | null
  stdout: string
  stderr: string
  result: string | null
  ms: number | null
}

const STARTER = [
  `# 데이터 레이크의 CSV 를 표준 라이브러리로 읽어요\nimport csv\nrows = list(csv.DictReader(open('/srv/lake/orders.csv')))\nlen(rows)`,
  `# 마지막 줄의 값은 Out 으로 보여요\nrows[0]`,
  `from collections import Counter\npaid = [r for r in rows if r['status'] == 'paid']\nby_category = Counter()\nfor r in paid:\n    by_category[r['category']] += int(r['amount'])\nby_category.most_common(3)`,
]

/** Cells live as long as the game page (closing the window keeps them). */
const books = new Map<string, Cell[]>()
let cellId = 0
const blank = (code: string): Cell => ({
  id: ++cellId,
  code,
  running: false,
  n: null,
  stdout: '',
  stderr: '',
  result: null,
  ms: null,
})

const cells = ref<Cell[]>(books.get(props.ws.disk.name) ?? STARTER.map(blank))
books.set(props.ws.disk.name, cells.value)
const selected = ref<number | null>(cells.value[0]?.id ?? null)
const fileName = ref(`${HOME}/notebook.py`)
const message = ref('')
/** The .py file the cells were opened from (열기 · 저장): like Jupyter, cells run in its folder. */
const openedFrom = ref<string | null>(null)
const cellCwd = () => (openedFrom.value ? openedFrom.value.slice(0, openedFrom.value.lastIndexOf('/')) : props.ws.cwd)

async function run(cell: Cell) {
  if (cell.running) return
  selected.value = cell.id
  cell.running = true
  const started = performance.now()
  try {
    const r = await runInKernel(props.ws.disk, cellCwd(), cell.code)
    cell.stdout = r.stdout
    cell.stderr = r.stderr
    cell.result = r.cell?.result ?? null
    cell.n = r.cell?.n ?? null
    logCommand(props.ws, cell.code, 'python')
    await props.ws.afterChange()
    return r.exitCode === 0
  } finally {
    cell.ms = performance.now() - started
    cell.running = false
  }
}

/** The cells still read exactly as the file they came from (nothing edited since 열기 · 저장). */
async function asFile(): Promise<string | null> {
  const path = openedFrom.value
  if (!path) return null
  const text: unknown = await props.ws.disk.readText(path).catch(() => null)
  if (typeof text !== 'string') return null
  const want = fromPercentScript(text).map((c) => c.trim())
  const have = cells.value.map((c) => c.code.trim())
  return want.length === have.length && want.every((c, i) => c === have[i]) ? path : null
}

/**
 * 모두 실행: top to bottom, stopping at the first error. When the cells are a .py file as it is
 * on disk, that is running the file (`python3 file.py`), and it counts as such.
 */
async function runAll() {
  const file = await asFile()
  let ok = true
  let output = ''
  for (const c of cells.value) {
    ok = !!(await run(c))
    output += c.stdout + c.stderr
    if (!ok) break
  }
  if (!file) return
  notePythonRun(props.ws, file, ok ? 0 : 1, output)
  await props.ws.afterChange()
}

function addCell(code = '', after?: number) {
  const c = blank(code)
  const at = after === undefined ? cells.value.length : cells.value.findIndex((x) => x.id === after) + 1
  cells.value.splice(at, 0, c)
  selected.value = c.id
  void nextTick(() => document.querySelector<HTMLTextAreaElement>(`[data-py-cell="${c.id}"] textarea`)?.focus())
  return c
}

function removeCell(id: number) {
  const i = cells.value.findIndex((c) => c.id === id)
  if (i >= 0) cells.value.splice(i, 1)
}

function move(id: number, by: number) {
  const i = cells.value.findIndex((c) => c.id === id)
  const j = i + by
  if (j < 0 || j >= cells.value.length) return
  const [c] = cells.value.splice(i, 1)
  cells.value.splice(j, 0, c!)
}

function clearOutputs() {
  for (const c of cells.value) Object.assign(c, { stdout: '', stderr: '', result: null, n: null, ms: null })
}

function restart() {
  restartKernel()
  clearOutputs()
}

/** Shift+Enter: run and go to the next cell (a new one at the end), Ctrl+Enter: run and stay. */
async function onKey(e: KeyboardEvent, cell: Cell) {
  if (e.key !== 'Enter' || !(e.shiftKey || e.ctrlKey || e.metaKey)) {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault()
      const t = e.target as HTMLTextAreaElement
      const at = t.selectionStart
      cell.code = cell.code.slice(0, at) + '    ' + cell.code.slice(t.selectionEnd)
      void nextTick(() => t.setSelectionRange(at + 4, at + 4))
    }
    return
  }
  e.preventDefault()
  await run(cell)
  if (e.shiftKey) {
    const i = cells.value.findIndex((c) => c.id === cell.id)
    const next = cells.value[i + 1] ?? addCell()
    selected.value = next.id
    await nextTick()
    document.querySelector<HTMLTextAreaElement>(`[data-py-cell="${next.id}"] textarea`)?.focus()
  }
}

/**
 * 커널 정보: which Python the notebook runs on, asked the way you would at the prompt
 * (`import sys; sys.version`). Jupyter shows the same under Help → About / the kernel name.
 */
const VERSION_CODE = 'import sys; sys.version'
async function kernelInfo() {
  const r = await runInKernel(props.ws.disk, cellCwd(), VERSION_CODE)
  const v = (r.cell?.result ?? r.stdout).replace(/^'|'$/g, '').trim()
  message.value = r.exitCode === 0 ? `커널: Python ${v}  (python3 탭에서 ${VERSION_CODE} 와 같아요)` : r.stderr
  logCommand(props.ws, VERSION_CODE, 'python')
  await props.ws.afterChange()
}

const rows = (code: string) => Math.max(2, Math.min(18, code.split('\n').length))

/** The file box as a full path (`~/…` and paths from the terminal's folder work as in the shell). */
const filePath = () => resolvePath(fileName.value.trim(), props.ws.cwd)

async function save() {
  const path = filePath()
  if (!path.endsWith('.py')) return (message.value = '파일 이름은 .py 로 끝나야 해요.')
  await props.ws.disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
  await props.ws.disk.writeText(path, toPercentScript(cells.value.map((c) => c.code)))
  openedFrom.value = path
  message.value = `${path} 로 저장했어요. 터미널에서 python3 ${path.slice(path.lastIndexOf('/') + 1)} 로 한 번에 실행할 수 있어요.`
  await props.ws.afterChange()
}

async function open() {
  const path = filePath()
  const text: unknown = await props.ws.disk.readText(path).catch(() => null)
  if (typeof text !== 'string') return (message.value = `${path} 파일이 없어요.`)
  cells.value.splice(0, cells.value.length, ...fromPercentScript(text).map(blank))
  if (!cells.value.length) cells.value.push(blank(''))
  openedFrom.value = path
  message.value = `${path} 를 열었어요 (셀 ${cells.value.length}개).`
}

watch(
  () => props.active,
  (on) => {
    if (on) message.value = ''
  },
)
</script>

<template>
  <div class="nb">
    <section class="main">
      <header class="bar">
        <button class="primary" :disabled="kernel.busy" @click="runAll">모두 실행</button>
        <button @click="restart">커널 다시 시작</button>
        <button @click="clearOutputs">출력 지우기</button>
        <button :disabled="kernel.busy" title="import sys; sys.version" @click="kernelInfo">커널 정보 (버전)</button>
        <span class="grow" />
        <label for="py-file" class="muted">파일</label>
        <input id="py-file" v-model="fileName" spellcheck="false" />
        <button @click="open">열기</button>
        <button @click="save">.py 로 저장</button>
      </header>
      <p v-if="kernel.loading" class="status">Python 불러오는 중… (처음 한 번만 조금 걸려요)</p>
      <p v-if="kernel.note" class="status note" role="status">{{ kernel.note }}</p>
      <p v-if="message" class="status" role="status">{{ message }}</p>

      <ol class="cells">
        <li
          v-for="(c, i) in cells"
          :key="c.id"
          :data-py-cell="c.id"
          :class="['cell', { on: selected === c.id, running: c.running }]"
          @click="selected = c.id"
        >
          <div class="in">
            <span class="prompt">In [{{ c.running ? '*' : (c.n ?? ' ') }}]:</span>
            <textarea
              v-model="c.code"
              :rows="rows(c.code)"
              spellcheck="false"
              :aria-label="`셀 ${i + 1} 코드`"
              @keydown="onKey($event, c)"
            />
            <div class="cell-acts">
              <button :disabled="c.running" aria-label="이 셀 실행" @click.stop="run(c)">실행</button>
              <button :disabled="i === 0" aria-label="위로" @click.stop="move(c.id, -1)">↑</button>
              <button :disabled="i === cells.length - 1" aria-label="아래로" @click.stop="move(c.id, 1)">↓</button>
              <button aria-label="아래에 셀 추가" @click.stop="addCell('', c.id)">+</button>
              <button aria-label="셀 지우기" @click.stop="removeCell(c.id)">×</button>
            </div>
          </div>
          <div v-if="c.stdout || c.stderr || c.result !== null" class="out">
            <pre v-if="c.stdout" class="stdout">{{ c.stdout.replace(/\n$/, '') }}</pre>
            <pre v-if="c.stderr" class="stderr">{{ c.stderr.replace(/\n$/, '') }}</pre>
            <div v-if="c.result !== null" class="result">
              <span class="prompt">Out[{{ c.n }}]:</span>
              <pre>{{ c.result }}</pre>
            </div>
          </div>
          <p v-if="c.ms !== null && !c.running" class="ms">{{ (c.ms / 1000).toFixed(2) }}초</p>
        </li>
      </ol>
      <button class="add" @click="addCell()">+ 코드 셀</button>
      <p class="muted keys">Shift+Enter 실행하고 다음 셀로 · Ctrl+Enter 실행 · Tab 들여쓰기</p>
    </section>

    <aside class="vars" aria-label="변수">
      <p class="head">변수 <span class="muted">(커널에 있는 것)</span></p>
      <p v-if="!kernel.vars.length" class="muted">셀을 실행하면 만든 변수가 여기 보여요.</p>
      <table v-else>
        <thead>
          <tr>
            <th>이름</th>
            <th>타입</th>
            <th>크기</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="v in kernel.vars" :key="v.name">
            <tr>
              <td class="mono">{{ v.name }}</td>
              <td>
                <span class="badge">{{ v.type }}</span>
              </td>
              <td class="mono">{{ v.size ?? '' }}</td>
            </tr>
            <tr class="preview">
              <td colspan="3" :title="v.preview">{{ v.preview }}</td>
            </tr>
          </template>
        </tbody>
      </table>
    </aside>
  </div>
</template>

<style scoped>
.nb {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 240px;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
.main {
  overflow-y: auto;
  min-width: 0;
  padding: 0 14px 14px;
}
.bar {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 -14px 8px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--line);
  background: #fff;
}
.bar input {
  width: 200px;
  font-family: var(--mono);
}
.grow {
  flex: 1;
}
input,
textarea {
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
  background: #fff;
}
button {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
  cursor: pointer;
  white-space: nowrap;
}
button:hover:not(:disabled) {
  border-color: #7cc4f0;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button.primary {
  border-color: #111418;
  background: #111418;
  color: #fff;
}
input:focus-visible,
textarea:focus-visible,
button:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: 1px;
}
.status {
  margin: 0 0 8px;
  padding: 6px 10px;
  background: #f3f9fd;
  font-size: 12px;
}
.status.note {
  border-left: 3px solid #111418;
}
.cells {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cell {
  position: relative;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-left: 3px solid transparent;
  border-radius: 6px;
}
.cell.on {
  border-color: var(--line);
  border-left-color: #2f8fd0;
}
.cell.running {
  border-left-color: #111418;
}
.in {
  display: grid;
  grid-template-columns: 62px minmax(0, 1fr);
  align-items: start;
}
.prompt {
  padding-top: 6px;
  color: #1d6fa5;
  font-family: var(--mono);
  font-size: 11px;
}
.in textarea {
  width: 100%;
  background: #f7fbfe;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.5;
  resize: vertical;
}
.cell-acts {
  position: absolute;
  top: 4px;
  right: 12px;
  display: none;
  gap: 3px;
}
.cell.on .cell-acts,
.cell:hover .cell-acts {
  display: flex;
}
.cell-acts button {
  padding: 1px 7px;
  font-size: 11px;
}
.out {
  display: grid;
  gap: 4px;
  margin: 6px 0 0 62px;
}
pre {
  margin: 0;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--mono);
  font-size: 12px;
}
.stderr {
  padding: 6px 8px;
  border-left: 3px solid #111418;
  background: #eef6fc;
}
.result {
  display: grid;
  grid-template-columns: 0 minmax(0, 1fr);
}
.result .prompt {
  position: relative;
  left: -62px;
  width: 58px;
  padding-top: 0;
}
.ms {
  margin: 2px 0 0 62px;
  color: var(--muted);
  font-size: 10px;
}
.add {
  margin-top: 10px;
}
.keys {
  margin: 8px 0 0;
}
.muted {
  color: var(--muted);
  font-size: 11px;
  font-weight: 400;
}
.vars {
  overflow-y: auto;
  padding: 8px 10px;
  border-left: 1px solid var(--line);
  background: #f3f9fd;
}
.head {
  margin: 2px 0 6px;
  font-weight: 700;
}
.vars table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 12px;
}
.vars th {
  padding: 3px 4px;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
  font-weight: 400;
  text-align: left;
}
.vars td {
  padding: 3px 4px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vars th:nth-child(1) {
  width: 42%;
}
.vars th:nth-child(3) {
  width: 18%;
}
.vars tr.preview td {
  padding: 0 4px 5px;
  overflow: hidden;
  border-bottom: 1px solid #e4eef6;
  color: #5d6b78;
  font-family: var(--mono);
  font-size: 11px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.mono {
  font-family: var(--mono);
}
.badge {
  padding: 0 5px;
  border: 1px solid #7cc4f0;
  border-radius: 4px;
  background: #e4f2fb;
  font-family: var(--mono);
  font-size: 11px;
}
</style>
