<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { checkDoc, docTemplates, joinDoc, splitDoc, templateByKind } from '../../docs/check'
import type { DocKind, DocParts, DocReview } from '../../docs/check'
import { installTemplates, templatePath } from '../../docs/files'
import { mainWorkspace } from '../../game/workspaces'
import { HOME } from '../../terminal/fs'
import { displayPath, plainText, resolvePath } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import { shellWord } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'
import MdView from '../notes/MdView.vue'
import DiagramPane from './DiagramPane.vue'
import DashboardPane from './DashboardPane.vue'
import ExplorePane from './ExplorePane.vue'
import AlertsPane from './AlertsPane.vue'
import LogsPane from './LogsPane.vue'

/**
 * 문서 작업실 (Confluence · Notion 처럼): a company document made from a template, one box per section,
 * a preview, and 검토 받기. Every file action is a shell line (`cp` for a new document, `doccheck` for the
 * review) run in the same shell as the terminal, so missions judge both the same way.
 */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)
const lastCommand = ref('')
const lastOutput = ref('')
const busy = ref(false)

async function run(line: string): Promise<string> {
  busy.value = true
  buffer = ''
  try {
    await shell.run(line)
  } finally {
    busy.value = false
  }
  lastCommand.value = line
  lastOutput.value = plainText(buffer).replace(/\r/g, '').trimEnd()
  return lastOutput.value
}

// ── The open document ──
const path = ref<string | null>(null)
const text = ref('')
const saved = ref('')
const review = ref<DocReview | null>(null)
const notice = ref('')
const view = ref<'form' | 'raw'>('form')
/** 문서 (계획서 · 회의록 …) or 다이어그램 (Mermaid). */
const tab = ref<'doc' | 'diagram' | 'dashboard' | 'explore' | 'logs' | 'alerts'>('doc')
/** The dashboard tab loads DuckDB: mount it the first time it is opened, then keep it. */
const dashboardSeen = ref(false)
watch(tab, (t) => t === 'dashboard' && (dashboardSeen.value = true))
const dirty = computed(() => text.value !== saved.value)

const parts = computed<DocParts>(() => splitDoc(text.value))
function setHead(v: string) {
  text.value = joinDoc({ ...parts.value, head: v })
}
function setBody(i: number, v: string) {
  const p = splitDoc(text.value)
  p.sections[i]!.body = '\n' + v
  text.value = joinDoc(p)
}
const bodyOf = (b: string) => b.replace(/^\n/, '')

/** Live review marks while typing (the official review is 검토 받기). */
const live = computed(() => checkDoc(text.value))
const sectionMarks = computed(() => {
  const m = new Map<string, string>()
  for (const f of live.value.findings) if (f.section && !m.has(f.section)) m.set(f.section, f.text)
  return m
})
const headMark = computed(() => live.value.findings.find((f) => f.section === null)?.text ?? '')
const kindTitle = computed(() => (live.value.kind ? templateByKind[live.value.kind].title : '알 수 없는 문서'))

async function open(p: string) {
  const to = resolvePath(p.trim(), ws.cwd)
  if (!(await ws.disk.exists(to)) || (await ws.disk.isDir(to))) {
    notice.value = `${displayPath(to)}: 그런 파일이 없어요.`
    return
  }
  path.value = to
  text.value = saved.value = await ws.disk.readText(to)
  review.value = null
  notice.value = ''
  ref_.value = null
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

/** Save, then `doccheck <파일>` (the reviewer); its findings show by the sections. */
async function askReview() {
  if (!path.value) return
  if (dirty.value) await save()
  await run(`doccheck ${shellWord(displayPath(path.value))}`)
  review.value = checkDoc(saved.value)
}

// ── New from a template ──
const newKind = ref<DocKind>('plan')
const newPath = ref('~/edu-docs/plan.md')
watch(newKind, (k) => {
  const dir = newPath.value.includes('/') ? newPath.value.slice(0, newPath.value.lastIndexOf('/')) : '~'
  newPath.value = `${dir}/${templateByKind[k].file}`
})
async function create() {
  const dest = resolvePath(newPath.value.trim(), ws.cwd)
  if (await ws.disk.exists(dest)) {
    notice.value = `${displayPath(dest)} 가 이미 있어요. 그 문서를 열었어요.`
    await open(dest)
    return
  }
  const parent = dest.slice(0, dest.lastIndexOf('/')) || '/'
  // A path typed here should just work: make the folder first, as the terminal would.
  if (!(await ws.disk.exists(parent))) await run(`mkdir -p ${shellWord(displayPath(parent))}`)
  if (!(await ws.disk.isDir(parent))) {
    notice.value = `${displayPath(parent)} 폴더가 없어요.`
    return
  }
  await installTemplates(ws.disk)
  await run(`cp ${displayPath(templatePath(templateByKind[newKind.value].file))} ${shellWord(displayPath(dest))}`)
  await open(dest)
}

// ── The document's folder: other documents and reference files (요청 메모 · 회의 기록) ──
const folder = ref<{ name: string; path: string; doc: boolean }[]>([])
const ref_ = ref<{ name: string; text: string } | null>(null)
async function listFolder() {
  const dir = path.value ? path.value.slice(0, path.value.lastIndexOf('/')) : HOME
  const names = (await ws.disk.pfs.readdir(dir).catch(() => [] as string[])) as string[]
  const out: typeof folder.value = []
  for (const name of [...names].sort()) {
    const p = `${dir}/${name}`
    if (name.startsWith('.') || (await ws.disk.isDir(p))) continue
    if (/\.(md|txt|csv)$/.test(name)) out.push({ name, path: p, doc: name.endsWith('.md') })
  }
  folder.value = out
}
async function pick(f: { name: string; path: string; doc: boolean }) {
  if (f.doc) return open(f.path)
  ref_.value = { name: f.name, text: await ws.disk.readText(f.path) }
}

const openName = ref('')
onMounted(async () => {
  await installTemplates(ws.disk)
  if (!path.value && (await ws.disk.isDir(`${HOME}/edu-docs`))) newPath.value = '~/edu-docs/plan.md'
  await listFolder()
})
watch(
  () => props.active,
  async (on) => {
    if (!on || !path.value || dirty.value) return
    // Picked up changes made in the terminal or the code app.
    const now = await ws.disk.readText(path.value).catch(() => null)
    if (now !== null && now !== saved.value) text.value = saved.value = now
    await listFolder()
  },
)

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void save()
  }
}
</script>

<template>
  <div class="ui" @keydown="onKeydown">
    <header>
      <strong class="logo">문서 작업실</strong>
      <nav class="tabs">
        <button :class="{ on: tab === 'doc' }" @click="tab = 'doc'">문서</button>
        <button :class="{ on: tab === 'diagram' }" @click="tab = 'diagram'">다이어그램</button>
        <button :class="{ on: tab === 'dashboard' }" @click="tab = 'dashboard'">대시보드</button>
        <button :class="{ on: tab === 'explore' }" @click="tab = 'explore'">탐색</button>
        <button :class="{ on: tab === 'logs' }" @click="tab = 'logs'">로그</button>
        <button :class="{ on: tab === 'alerts' }" @click="tab = 'alerts'">알림</button>
      </nav>
      <label v-show="tab === 'doc'" class="new">
        <span>새 문서</span>
        <select v-model="newKind" aria-label="문서 템플릿">
          <option v-for="t in docTemplates" :key="t.kind" :value="t.kind">{{ t.title }}</option>
        </select>
        <input v-model="newPath" aria-label="문서 저장할 곳" spellcheck="false" />
        <button :disabled="busy" @click="create">만들기</button>
      </label>
      <form v-show="tab === 'doc'" class="open" @submit.prevent="openName && open(openName)">
        <input v-model="openName" placeholder="문서 경로 열기 (예: ~/edu-docs/plan.md)" spellcheck="false" />
        <button>열기</button>
      </form>
    </header>

    <DiagramPane v-show="tab === 'diagram'" :active="active && tab === 'diagram'" :ws="ws" />
    <DashboardPane
      v-if="tab === 'dashboard' || dashboardSeen"
      v-show="tab === 'dashboard'"
      :active="active && tab === 'dashboard'"
      :ws="ws"
    />
    <ExplorePane v-show="tab === 'explore'" :active="active && tab === 'explore'" :ws="ws" />
    <LogsPane v-if="tab === 'logs'" :active="active && tab === 'logs'" :ws="ws" />
    <AlertsPane v-if="tab === 'alerts'" :active="active && tab === 'alerts'" :ws="ws" />
    <div v-show="tab === 'doc'" class="body">
      <aside>
        <h3>이 폴더</h3>
        <button
          v-for="f in folder"
          :key="f.path"
          :class="['file', { on: f.path === path || f.name === ref_?.name }]"
          @click="pick(f)"
        >
          {{ f.name }}<small v-if="!f.doc"> 참고</small>
        </button>
        <p v-if="!folder.length" class="muted">문서가 없어요. 위 <code>새 문서</code> 로 만들어요.</p>
        <h3>템플릿</h3>
        <p v-for="t in docTemplates" :key="t.kind" class="tpl">
          <strong>{{ t.title }}</strong> {{ t.when }}
        </p>
      </aside>

      <main v-if="path">
        <div class="bar">
          <span class="kind">{{ kindTitle }}</span>
          <code>{{ displayPath(path) }}</code>
          <span v-if="dirty" class="muted">고친 곳 있음</span>
          <span class="grow" />
          <button :class="{ on: view === 'form' }" @click="view = 'form'">섹션 칸</button>
          <button :class="{ on: view === 'raw' }" @click="view = 'raw'">원문 (Markdown)</button>
          <button @click="save">저장</button>
          <button class="primary" :disabled="busy" @click="askReview">검토 받기</button>
        </div>
        <div v-if="view === 'form'" class="form">
          <section v-if="parts.head !== null">
            <h4>
              맨 위 (제목 · 작성자 · 날짜)<em v-if="headMark" class="mark">{{ headMark }}</em>
            </h4>
            <textarea
              :value="parts.head"
              :rows="Math.max(3, parts.head.split('\n').length)"
              spellcheck="false"
              @input="setHead(($event.target as HTMLTextAreaElement).value)"
            />
          </section>
          <section v-for="(s, i) in parts.sections" :key="i">
            <h4>
              {{ s.name }}<em v-if="sectionMarks.get(s.name)" class="mark">{{ sectionMarks.get(s.name) }}</em
              ><em v-else class="ok">채움</em>
            </h4>
            <textarea
              :value="bodyOf(s.body)"
              :rows="Math.max(3, bodyOf(s.body).split('\n').length)"
              spellcheck="false"
              @input="setBody(i, ($event.target as HTMLTextAreaElement).value)"
            />
          </section>
        </div>
        <textarea v-else v-model="text" class="raw" spellcheck="false" />
        <p v-if="notice" class="notice">{{ notice }}</p>
      </main>
      <main v-else class="empty">
        <p>
          위 <code>새 문서</code> 에서 템플릿과 저장할 곳을 고르고 <code>만들기</code>, 또는 왼쪽에서 문서를 골라요.
        </p>
        <p class="muted">
          터미널에서는 <code>doccheck --templates</code> · <code>cp ~/templates/plan.md 폴더/</code> ·
          <code>doccheck 문서.md</code>.
        </p>
        <p v-if="notice" class="notice">{{ notice }}</p>
      </main>

      <aside class="right">
        <template v-if="ref_">
          <h3>참고: {{ ref_.name }} <button class="x" @click="ref_ = null">닫기</button></h3>
          <pre>{{ ref_.text }}</pre>
        </template>
        <template v-else-if="review">
          <h3>검토 결과</h3>
          <p v-if="review.ok" class="pass">검토 통과</p>
          <ul v-else class="findings">
            <li v-for="(f, i) in review.findings" :key="i">
              <strong v-if="f.section">[{{ f.section }}]</strong> {{ f.text }}
            </li>
          </ul>
        </template>
        <template v-if="path">
          <h3>미리보기</h3>
          <MdView :src="text" class="preview" />
        </template>
      </aside>
    </div>

    <footer v-if="lastCommand && tab === 'doc'">
      <code>$ {{ lastCommand }}</code>
      <pre>{{ lastOutput }}</pre>
    </footer>
  </div>
</template>

<style scoped>
.ui {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: #f3f9fd;
}
.logo {
  font-size: 15px;
}
.tabs {
  display: flex;
  gap: 4px;
}
.new,
.open {
  display: flex;
  align-items: center;
  gap: 6px;
}
.open {
  flex: 1;
  min-width: 220px;
}
.open input {
  flex: 1;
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
button:disabled {
  opacity: 0.5;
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
  grid-template-columns: 190px minmax(0, 1fr) 300px;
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
.kind {
  font-weight: 600;
}
.grow {
  flex: 1;
}
.form {
  overflow-y: auto;
  padding: 8px 12px;
}
section {
  margin-bottom: 10px;
}
h4 {
  display: flex;
  gap: 8px;
  align-items: baseline;
  margin: 0 0 4px;
  font-size: 13px;
}
.mark {
  color: #111418;
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
  padding: 0 6px;
  border-left: 3px solid #111418;
}
.ok {
  color: #2f8fd0;
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
}
textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
}
.raw {
  flex: 1;
  margin: 8px 12px;
  width: auto;
  resize: none;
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
.pass {
  margin: 0;
  padding: 6px 8px;
  border-radius: 6px;
  background: #e4f2fb;
  color: #1d6fa5;
  font-weight: 600;
}
.findings {
  margin: 0;
  padding-left: 16px;
}
.findings li {
  margin-bottom: 4px;
}
.preview {
  font-size: 12px;
}
.x {
  padding: 0 6px;
  font-size: 11px;
}
footer {
  max-height: 110px;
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
