<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { diagramTemplates, installTemplates, templatePath } from '../../docs/files'
import { render } from '../../docs/mermaid'
import type { Diagram, Shape } from '../../docs/mermaid'
import { HOME } from '../../terminal/fs'
import { displayPath, plainText, resolvePath } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import { shellWord } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'

/**
 * 문서 작업실 · 다이어그램: Mermaid text on the left, the picture on the right as you type (the
 * same parser and layout `mmdc` uses). The builder buttons only add lines to the text, so what the
 * player clicks is what a teammate reads in Git. 그림 저장 runs `mmdc -i … -o ….svg` in the shell.
 */
const props = defineProps<{ active: boolean; ws: Workspace }>()
const ws = props.ws

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)
const lastCommand = ref('')
const lastOutput = ref('')
const busy = ref(false)
async function run(line: string) {
  busy.value = true
  buffer = ''
  try {
    await shell.run(line)
  } finally {
    busy.value = false
  }
  lastCommand.value = line
  lastOutput.value = plainText(buffer).replace(/\r/g, '').trimEnd()
}

const path = ref<string | null>(null)
const text = ref('')
const saved = ref('')
const notice = ref('')
const dirty = computed(() => text.value !== saved.value)

const result = computed(() => render(text.value))
/** The last picture that parsed, kept on screen while the text is mid-edit. */
const lastGood = ref<{ svg: string; diagram: Diagram } | null>(null)
watch(
  result,
  (r) => {
    if (!('error' in r)) lastGood.value = { svg: r.svg, diagram: r.diagram }
  },
  { immediate: true },
)
const error = computed(() => ('error' in result.value ? result.value.error : null))
const picture = computed(() =>
  lastGood.value ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lastGood.value.svg)}` : '',
)
const diagram = computed(() => lastGood.value?.diagram ?? null)
const nodeIds = computed(() => (diagram.value?.type === 'flowchart' ? diagram.value.nodes.map((n) => n.id) : []))
const people = computed(() => (diagram.value?.type === 'sequence' ? diagram.value.participants.map((p) => p.id) : []))

async function open(p: string) {
  const to = resolvePath(p.trim(), ws.cwd)
  if (!(await ws.disk.exists(to)) || (await ws.disk.isDir(to))) {
    notice.value = `${displayPath(to)}: 그런 파일이 없어요.`
    return
  }
  path.value = to
  text.value = saved.value = await ws.disk.readText(to)
  lastGood.value = null
  notice.value = ''
  refFile.value = null
  await listFolder()
}

async function save() {
  if (!path.value) return
  await ws.disk.writeText(path.value, text.value)
  saved.value = text.value
  notice.value = '저장했어요'
  setTimeout(() => (notice.value = ''), 1500)
  ws.onSave?.()
  await ws.afterChange()
}

const svgPath = computed(() => (path.value ? path.value.replace(/\.mmd$/, '') + '.svg' : ''))
/** Save, then `mmdc -i <그림>.mmd -o <그림>.svg`. */
async function draw() {
  if (!path.value) return
  if (dirty.value) await save()
  await run(`mmdc -i ${shellWord(displayPath(path.value))} -o ${shellWord(displayPath(svgPath.value))}`)
}

// ── New from a template ──
type Kind = (typeof diagramTemplates)[number]['kind']
const newKind = ref<Kind>('flow')
const newPath = ref('~/edu-diagram/batch-flow.mmd')
const defaultName: Record<Kind, string> = { flow: 'batch-flow.mmd', arch: 'architecture.mmd', seq: 'login-seq.mmd' }
watch(newKind, (k) => {
  const dir = newPath.value.includes('/') ? newPath.value.slice(0, newPath.value.lastIndexOf('/')) : '~'
  newPath.value = `${dir}/${defaultName[k]}`
})
async function create() {
  const dest = resolvePath(newPath.value.trim(), ws.cwd)
  if (await ws.disk.exists(dest)) {
    notice.value = `${displayPath(dest)} 가 이미 있어요. 그 그림을 열었어요.`
    return open(dest)
  }
  const parent = dest.slice(0, dest.lastIndexOf('/')) || '/'
  // A path typed here should just work: make the folder first, as the terminal would.
  if (!(await ws.disk.exists(parent))) await run(`mkdir -p ${shellWord(displayPath(parent))}`)
  if (!(await ws.disk.isDir(parent))) {
    notice.value = `${displayPath(parent)} 폴더가 없어요.`
    return
  }
  await installTemplates(ws.disk)
  const t = diagramTemplates.find((x) => x.kind === newKind.value)!
  await run(`cp ${displayPath(templatePath(t.file))} ${shellWord(displayPath(dest))}`)
  await open(dest)
}

// ── Builders: each adds Mermaid lines to the text ──
const SHAPES: { id: Shape; label: string; wrap: [string, string] }[] = [
  { id: 'rect', label: '네모 (할 일)', wrap: ['[', ']'] },
  { id: 'stadium', label: '둥근 (시작 · 끝)', wrap: ['([', '])'] },
  { id: 'diamond', label: '마름모 (갈림길)', wrap: ['{', '}'] },
  { id: 'db', label: '저장소 (DB)', wrap: ['[(', ')]'] },
  { id: 'round', label: '둥근 네모', wrap: ['(', ')'] },
]
const append = (lines: string[]) => {
  text.value = text.value.replace(/\n*$/, '\n') + lines.join('\n') + '\n'
}
const safeId = (s: string) => s.trim().replace(/[^\p{L}\p{N}_-]/gu, '_')

const boxId = ref('')
const boxText = ref('')
const boxShape = ref<Shape>('rect')
function addBox() {
  const id = safeId(boxId.value) || `n${nodeIds.value.length + 1}`
  const [a, b] = SHAPES.find((s) => s.id === boxShape.value)!.wrap
  append([`  ${id}${a}${boxText.value.trim() || id}${b}`])
  boxId.value = boxText.value = ''
}
const edgeFrom = ref('')
const edgeTo = ref('')
const edgeLabel = ref('')
const edgeDotted = ref(false)
function addEdge() {
  if (!edgeFrom.value || !edgeTo.value) return
  const op = edgeDotted.value ? '-.->' : '-->'
  append([`  ${edgeFrom.value} ${op}${edgeLabel.value.trim() ? `|${edgeLabel.value.trim()}|` : ''} ${edgeTo.value}`])
  edgeLabel.value = ''
}
const groupId = ref('')
const groupTitle = ref('')
const groupPick = ref<string[]>([])
function addGroup() {
  if (!groupPick.value.length) return
  const id = safeId(groupId.value) || `g${(diagram.value?.type === 'flowchart' ? diagram.value.groups.length : 0) + 1}`
  append([`  subgraph ${id} [${groupTitle.value.trim() || id}]`, ...groupPick.value.map((n) => `    ${n}`), '  end'])
  groupId.value = groupTitle.value = ''
  groupPick.value = []
}
const personId = ref('')
const personName = ref('')
const personActor = ref(false)
function addPerson() {
  const id = safeId(personId.value)
  if (!id) return
  const line = `  ${personActor.value ? 'actor' : 'participant'} ${id}${personName.value.trim() ? ` as ${personName.value.trim()}` : ''}`
  // Participants go right under the first line, so they stand in the order they were added.
  const lines = text.value.split('\n')
  let at = 1
  while (at < lines.length && /^\s*(participant|actor|%%|autonumber)/.test(lines[at]!)) at++
  lines.splice(at, 0, line)
  text.value = lines.join('\n')
  personId.value = personName.value = ''
}
const msgFrom = ref('')
const msgTo = ref('')
const msgText = ref('')
const msgReply = ref(false)
function addMessage() {
  if (!msgFrom.value || !msgTo.value || !msgText.value.trim()) return
  append([`  ${msgFrom.value}${msgReply.value ? '-->>' : '->>'}${msgTo.value}: ${msgText.value.trim()}`])
  msgText.value = ''
}

// ── Folder ──
const folder = ref<{ name: string; path: string; mmd: boolean }[]>([])
const refFile = ref<{ name: string; text: string } | null>(null)
async function listFolder() {
  const dir = path.value ? path.value.slice(0, path.value.lastIndexOf('/')) : HOME
  const names = (await ws.disk.pfs.readdir(dir).catch(() => [] as string[])) as string[]
  const out: typeof folder.value = []
  for (const name of [...names].sort()) {
    const p = `${dir}/${name}`
    if (name.startsWith('.') || (await ws.disk.isDir(p))) continue
    if (/\.(mmd|txt)$/.test(name)) out.push({ name, path: p, mmd: name.endsWith('.mmd') })
  }
  folder.value = out
}
async function pick(f: { name: string; path: string; mmd: boolean }) {
  if (f.mmd) return open(f.path)
  refFile.value = { name: f.name, text: await ws.disk.readText(f.path) }
}

onMounted(async () => {
  await installTemplates(ws.disk)
  await listFolder()
})
watch(
  () => props.active,
  async (on) => {
    if (!on || !path.value || dirty.value) return
    const now = await ws.disk.readText(path.value).catch(() => null)
    if (now !== null && now !== saved.value) text.value = saved.value = now
    await listFolder()
  },
)
defineExpose({ open })
</script>

<template>
  <div class="pane">
    <div class="top">
      <label class="new">
        <span>새 그림</span>
        <select v-model="newKind" aria-label="그림 템플릿">
          <option v-for="t in diagramTemplates" :key="t.kind" :value="t.kind">{{ t.title }}</option>
        </select>
        <input v-model="newPath" aria-label="그림 저장할 곳" spellcheck="false" />
        <button :disabled="busy" @click="create">만들기</button>
      </label>
    </div>
    <div class="body">
      <aside>
        <h3>이 폴더</h3>
        <button
          v-for="f in folder"
          :key="f.path"
          :class="['file', { on: f.path === path || f.name === refFile?.name }]"
          @click="pick(f)"
        >
          {{ f.name }}<small v-if="!f.mmd"> 참고</small>
        </button>
        <p v-if="!folder.length" class="muted">그림이 없어요. 위 <code>새 그림</code> 으로 만들어요.</p>
        <h3>템플릿</h3>
        <p v-for="t in diagramTemplates" :key="t.kind" class="tpl">
          <strong>{{ t.title }}</strong> {{ t.when }}
        </p>
      </aside>

      <main v-if="path">
        <div class="bar">
          <code>{{ displayPath(path) }}</code>
          <span v-if="dirty" class="muted">고친 곳 있음</span>
          <span class="grow" />
          <button @click="save">저장</button>
          <button class="primary" :disabled="busy" @click="draw">그림 저장 (mmdc)</button>
        </div>
        <textarea v-model="text" class="src" spellcheck="false" aria-label="Mermaid 글" />
        <p v-if="error" class="error">줄 {{ error.line }}: {{ error.reason }}</p>

        <div v-if="diagram?.type === 'flowchart' || (!diagram && /^\s*(flowchart|graph)/.test(text))" class="build">
          <div class="row">
            <strong>상자</strong>
            <input v-model="boxId" placeholder="이름 (영문 · 숫자)" aria-label="상자 이름" />
            <input v-model="boxText" placeholder="글" aria-label="상자 글" />
            <select v-model="boxShape" aria-label="상자 모양">
              <option v-for="s in SHAPES" :key="s.id" :value="s.id">{{ s.label }}</option>
            </select>
            <button @click="addBox">상자 더하기</button>
          </div>
          <div class="row">
            <strong>화살표</strong>
            <select v-model="edgeFrom" aria-label="화살표 시작">
              <option value="" disabled>어디서</option>
              <option v-for="n in nodeIds" :key="n" :value="n">{{ n }}</option>
            </select>
            <select v-model="edgeTo" aria-label="화살표 끝">
              <option value="" disabled>어디로</option>
              <option v-for="n in nodeIds" :key="n" :value="n">{{ n }}</option>
            </select>
            <input v-model="edgeLabel" placeholder="라벨 (있음 · 없음)" aria-label="화살표 라벨" />
            <label><input v-model="edgeDotted" type="checkbox" /> 점선</label>
            <button @click="addEdge">화살표 더하기</button>
          </div>
          <div class="row">
            <strong>묶음</strong>
            <input v-model="groupId" placeholder="이름" aria-label="묶음 이름" />
            <input v-model="groupTitle" placeholder="제목 (서비스 · 데이터)" aria-label="묶음 제목" />
            <label v-for="n in nodeIds" :key="n" class="pick"
              ><input v-model="groupPick" type="checkbox" :value="n" /> {{ n }}</label
            >
            <button @click="addGroup">묶음 더하기</button>
          </div>
        </div>
        <div v-else-if="diagram?.type === 'sequence'" class="build">
          <div class="row">
            <strong>참가자</strong>
            <input v-model="personId" placeholder="이름 (영문)" aria-label="참가자 이름" />
            <input v-model="personName" placeholder="보이는 이름" aria-label="보이는 이름" />
            <label><input v-model="personActor" type="checkbox" /> 사람 (actor)</label>
            <button @click="addPerson">참가자 더하기</button>
          </div>
          <div class="row">
            <strong>메시지</strong>
            <select v-model="msgFrom" aria-label="보내는 쪽">
              <option value="" disabled>보내는 쪽</option>
              <option v-for="p in people" :key="p" :value="p">{{ p }}</option>
            </select>
            <select v-model="msgTo" aria-label="받는 쪽">
              <option value="" disabled>받는 쪽</option>
              <option v-for="p in people" :key="p" :value="p">{{ p }}</option>
            </select>
            <input v-model="msgText" placeholder="글 (POST /login)" aria-label="메시지 글" />
            <label><input v-model="msgReply" type="checkbox" /> 응답 (점선)</label>
            <button @click="addMessage">메시지 더하기</button>
          </div>
        </div>
        <p v-if="notice" class="notice">{{ notice }}</p>
      </main>
      <main v-else class="empty">
        <p>
          위 <code>새 그림</code> 에서 흐름도 · 구조도 · 시퀀스를 골라 <code>만들기</code>, 또는 왼쪽에서 .mmd 를
          골라요.
        </p>
        <p class="muted">
          터미널: <code>cp ~/templates/flowchart.mmd 폴더/</code> · <code>mmdc -i 그림.mmd -o 그림.svg</code>
        </p>
        <p v-if="notice" class="notice">{{ notice }}</p>
      </main>

      <aside class="right">
        <template v-if="refFile">
          <h3>참고: {{ refFile.name }} <button class="x" @click="refFile = null">닫기</button></h3>
          <pre>{{ refFile.text }}</pre>
        </template>
        <h3 v-if="path">그림 <small v-if="error">(오류: 마지막으로 그려진 그림)</small></h3>
        <img v-if="path && picture" :src="picture" alt="그림 미리보기" class="pic" />
      </aside>
    </div>
    <footer v-if="lastCommand">
      <code>$ {{ lastCommand }}</code>
      <pre>{{ lastOutput }}</pre>
    </footer>
  </div>
</template>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.top {
  display: flex;
  gap: 8px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
}
.new {
  display: flex;
  align-items: center;
  gap: 6px;
}
input,
select,
button,
textarea {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
}
input,
textarea {
  font-family: var(--mono);
  font-size: 12px;
}
button {
  cursor: pointer;
}
button.on,
button.primary {
  border-color: #2f8fd0;
  background: #e4f2fb;
}
:is(button, input, select, textarea):focus-visible {
  outline: 2px solid #2f8fd0;
}
code {
  padding: 0 4px;
  border-radius: 4px;
  background: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
}
.muted,
small {
  color: var(--muted);
}
.body {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr) minmax(300px, 40%);
  flex: 1;
  min-height: 0;
}
aside {
  overflow-y: auto;
  padding: 0 10px 10px;
  border-right: 1px solid var(--line);
}
aside.right {
  border-right: 0;
  border-left: 1px solid var(--line);
}
h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0 6px;
  font-size: 12px;
}
.file {
  display: block;
  width: 100%;
  margin-bottom: 4px;
  text-align: left;
}
.tpl {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
}
.tpl strong {
  display: block;
  color: #111418;
}
main {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
main.empty {
  padding: 16px;
}
.bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--line);
}
.grow {
  flex: 1;
}
.src {
  flex: 1;
  min-height: 140px;
  margin: 8px 12px 4px;
  resize: none;
}
.error {
  margin: 0 12px 4px;
  padding: 4px 8px;
  border-left: 3px solid #111418;
  background: #f3f9fd;
}
.build {
  padding: 4px 12px 8px;
  border-top: 1px solid var(--line);
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}
.row strong {
  width: 52px;
}
.row input:not([type='checkbox']) {
  width: 130px;
}
.pick {
  font-size: 12px;
}
.notice {
  margin: 4px 12px;
  color: #2f8fd0;
}
pre {
  margin: 0;
  white-space: pre-wrap;
  font-family: var(--mono);
  font-size: 12px;
}
.pic {
  display: block;
  max-width: 100%;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.x {
  padding: 0 6px;
  font-size: 11px;
}
footer {
  max-height: 90px;
  overflow-y: auto;
  padding: 6px 12px;
  border-top: 1px solid var(--line);
  background: #0e1217;
  color: #e4f2fb;
}
footer code {
  background: transparent;
  color: #8fcdf0;
}
</style>
