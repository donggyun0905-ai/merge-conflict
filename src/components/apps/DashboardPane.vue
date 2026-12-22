<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  DashboardError,
  PANEL_TYPES,
  breaches,
  panelTypeName,
  parseDashboard,
  series,
  showNumber,
  statValue,
} from '../../docs/dashboard'
import type { Dashboard, Panel, PanelType } from '../../docs/dashboard'
import { runDashboard } from '../../docs/dashRun'
import type { DashboardRun } from '../../docs/dashRun'
import { installTemplates, templatePath } from '../../docs/files'
import { displayPath, plainText, resolvePath } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import { shellWord } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'

/**
 * 문서 작업실 · 대시보드 (Grafana 처럼): one card per panel (title · chart type · SQL · unit · threshold)
 * that writes the dashboard JSON, and the panels drawn from their query results on save. 검사 runs
 * `dash check` in the shell, the same check the terminal and the missions use.
 */
const props = defineProps<{ active: boolean; ws: Workspace }>()
const ws = props.ws

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)
const lastCommand = ref('')
const lastOutput = ref('')
const busy = ref(false)
async function runLine(line: string) {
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
const raw = ref(false)
const dirty = computed(() => text.value !== saved.value)
const run = ref<DashboardRun | null>(null)
const running = ref(false)

/** The file as a dashboard (null while the JSON is broken: then only the raw editor is offered). */
const parsed = computed<{ d: Dashboard } | { error: string }>(() => {
  try {
    return { d: parseDashboard(text.value) }
  } catch (e) {
    return { error: e instanceof DashboardError ? e.message : String(e) }
  }
})
const dash = computed(() => ('d' in parsed.value ? parsed.value.d : null))

const write = (d: Dashboard) => {
  text.value = JSON.stringify(d, null, 2) + '\n'
}
function edit(i: number, change: Partial<Panel>) {
  if (!dash.value) return
  const d: Dashboard = JSON.parse(JSON.stringify(dash.value))
  Object.assign(d.panels[i]!, change)
  for (const p of d.panels) if (!p.unit) delete p.unit
  write(d)
}
function setThreshold(i: number, value: string, above: boolean) {
  const v = value.trim() === '' ? null : Number(value)
  if (!dash.value) return
  const d: Dashboard = JSON.parse(JSON.stringify(dash.value))
  if (v === null || Number.isNaN(v)) delete d.panels[i]!.threshold
  else d.panels[i]!.threshold = { value: v, above }
  write(d)
}
function setTitle(t: string) {
  if (dash.value) write({ ...dash.value, title: t })
}
function addPanel() {
  if (!dash.value) return
  write({ ...dash.value, panels: [...dash.value.panels, { title: '새 패널', type: 'stat', sql: 'SELECT 1' }] })
}
function removePanel(i: number) {
  if (dash.value) write({ ...dash.value, panels: dash.value.panels.filter((_, k) => k !== i) })
}

async function refresh() {
  if (!path.value) return
  running.value = true
  try {
    run.value = await runDashboard(ws.disk, path.value)
  } finally {
    running.value = false
  }
}

async function open(p: string) {
  const to = resolvePath(p.trim(), ws.cwd)
  if (!(await ws.disk.exists(to)) || (await ws.disk.isDir(to))) {
    notice.value = `${displayPath(to)}: 그런 파일이 없어요.`
    return
  }
  path.value = to
  text.value = saved.value = await ws.disk.readText(to)
  notice.value = ''
  run.value = null
  await refresh()
}

async function save() {
  if (!path.value) return
  await ws.disk.writeText(path.value, text.value)
  saved.value = text.value
  notice.value = '저장했어요'
  setTimeout(() => (notice.value = ''), 1500)
  ws.onSave?.()
  await refresh()
  await ws.afterChange()
}

async function check() {
  if (!path.value) return
  if (dirty.value) await save()
  await runLine(`dash check ${shellWord(displayPath(path.value))}`)
}

const newPath = ref('~/edu-dash/dashboard.json')
async function create() {
  const dest = resolvePath(newPath.value.trim(), ws.cwd)
  if (await ws.disk.exists(dest)) {
    notice.value = `${displayPath(dest)} 가 이미 있어요. 그 대시보드를 열었어요.`
    return open(dest)
  }
  const parent = dest.slice(0, dest.lastIndexOf('/')) || '/'
  // A path typed here should just work: make the folder first, as the terminal would.
  if (!(await ws.disk.exists(parent))) await runLine(`mkdir -p ${shellWord(displayPath(parent))}`)
  if (!(await ws.disk.isDir(parent))) {
    notice.value = `${displayPath(parent)} 폴더가 없어요.`
    return
  }
  await installTemplates(ws.disk)
  await runLine(`cp ${displayPath(templatePath('dashboard.json'))} ${shellWord(displayPath(dest))}`)
  await open(dest)
}
const openName = ref('')

onMounted(() => installTemplates(ws.disk))
watch(
  () => props.active,
  async (on) => {
    if (!on || !path.value || dirty.value) return
    const now = await ws.disk.readText(path.value).catch(() => null)
    if (now !== null && now !== saved.value) text.value = saved.value = now
    await refresh()
  },
)

// ── Drawing ──
const W = 320
const H = 150
const PAD = { l: 44, r: 10, t: 12, b: 26 }
function chart(p: Panel, i: number) {
  const r = run.value?.panels[i]
  if (!r?.result || r.error || r.problem) return null
  const s = series(r.result)
  const max = Math.max(1, ...s.map((d) => d.y), p.threshold?.value ?? 0) * 1.1
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max)
  const step = (W - PAD.l - PAD.r) / Math.max(1, p.type === 'barchart' ? s.length : s.length - 1)
  return {
    s,
    max,
    y,
    x: (k: number) => PAD.l + (p.type === 'barchart' ? step * k + step * 0.15 : step * k),
    bw: step * 0.7,
    line: s.map((d, k) => `${k ? 'L' : 'M'}${(PAD.l + step * k).toFixed(1)},${y(d.y).toFixed(1)}`).join(' '),
    every: Math.ceil(s.length / 6),
  }
}
const typeOptions = PANEL_TYPES.map((t) => ({ id: t as PanelType, label: panelTypeName[t] }))
const short = (s: string) => (s.length > 6 && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(5, 10) : s)
const tick = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)))
defineExpose({ open })
</script>

<template>
  <div class="pane">
    <div class="top">
      <label class="new">
        <span>새 대시보드</span>
        <input v-model="newPath" aria-label="대시보드 저장할 곳" spellcheck="false" />
        <button :disabled="busy" @click="create">만들기</button>
      </label>
      <form class="open" @submit.prevent="openName && open(openName)">
        <input v-model="openName" placeholder="대시보드 열기 (예: ~/edu-dash/dashboard.json)" spellcheck="false" />
        <button>열기</button>
      </form>
    </div>

    <div v-if="path" class="body">
      <section class="editor">
        <div class="bar">
          <code>{{ displayPath(path) }}</code>
          <span v-if="dirty" class="muted">고친 곳 있음</span>
          <span class="grow" />
          <button :class="{ on: raw }" @click="raw = !raw">원문 (JSON)</button>
          <button @click="save">저장</button>
          <button class="primary" :disabled="busy" @click="check">검사 (dash check)</button>
        </div>
        <textarea v-if="raw || !dash" v-model="text" class="raw" spellcheck="false" aria-label="대시보드 JSON" />
        <p v-if="'error' in parsed" class="error">{{ parsed.error }}</p>
        <div v-if="dash && !raw" class="cards">
          <label class="dtitle">
            대시보드 제목
            <input
              :value="dash.title"
              aria-label="대시보드 제목"
              @input="setTitle(($event.target as HTMLInputElement).value)"
            />
          </label>
          <div v-for="(p, i) in dash.panels" :key="i" class="card">
            <div class="row">
              <input
                :value="p.title"
                :aria-label="`패널 ${i + 1} 제목`"
                @input="edit(i, { title: ($event.target as HTMLInputElement).value })"
              />
              <select
                :value="p.type"
                :aria-label="`패널 ${i + 1} 종류`"
                @change="edit(i, { type: ($event.target as HTMLSelectElement).value as PanelType })"
              >
                <option v-for="o in typeOptions" :key="o.id" :value="o.id">{{ o.label }}</option>
              </select>
              <button class="x" @click="removePanel(i)">지우기</button>
            </div>
            <textarea
              :value="p.sql"
              :aria-label="`패널 ${i + 1} SQL`"
              rows="3"
              spellcheck="false"
              @input="edit(i, { sql: ($event.target as HTMLTextAreaElement).value })"
            />
            <div class="row small">
              <label>
                단위
                <input
                  :value="p.unit ?? ''"
                  :aria-label="`패널 ${i + 1} 단위`"
                  class="unit"
                  @input="edit(i, { unit: ($event.target as HTMLInputElement).value })"
                />
              </label>
              <label>
                기준선
                <input
                  :value="p.threshold?.value ?? ''"
                  :aria-label="`패널 ${i + 1} 기준선`"
                  class="unit"
                  inputmode="decimal"
                  @change="setThreshold(i, ($event.target as HTMLInputElement).value, p.threshold?.above ?? true)"
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  :checked="p.threshold?.above ?? true"
                  :disabled="!p.threshold"
                  :aria-label="`패널 ${i + 1} 넘으면 경고`"
                  @change="
                    setThreshold(i, String(p.threshold?.value ?? ''), ($event.target as HTMLInputElement).checked)
                  "
                />
                넘으면 경고 (끄면: 밑돌면 경고)
              </label>
            </div>
          </div>
          <button @click="addPanel">패널 더하기</button>
        </div>
        <p v-if="notice" class="notice">{{ notice }}</p>
      </section>

      <section class="view">
        <h3>
          {{ run?.dashboard?.title || '미리 보기' }}
          <small>{{ running ? '실행 중…' : dirty ? '저장하면 다시 그려요' : '저장한 내용' }}</small>
        </h3>
        <p v-if="run?.error" class="error">{{ run.error }}</p>
        <div class="grid">
          <article v-for="(r, i) in run?.panels ?? []" :key="i" :class="['panel', r.panel.type]">
            <h4>{{ r.panel.title }}</h4>
            <p v-if="r.error" class="error">쿼리 오류: {{ r.error }}</p>
            <p v-else-if="r.problem" class="error">{{ r.problem }}</p>
            <template v-else-if="r.result">
              <div v-if="r.panel.type === 'stat'" class="stat">
                <strong :class="{ bad: statValue(r.result) !== null && breaches(r.panel, statValue(r.result)!) }">
                  {{ statValue(r.result) === null ? '-' : showNumber(statValue(r.result)!, r.panel.unit) }}
                </strong>
                <span v-if="r.panel.threshold" class="muted">
                  기준 {{ showNumber(r.panel.threshold.value, r.panel.unit) }}
                  {{ statValue(r.result) !== null && breaches(r.panel, statValue(r.result)!) ? '· 경고' : '· 정상' }}
                </span>
              </div>
              <table v-else-if="r.panel.type === 'table'">
                <thead>
                  <tr>
                    <th v-for="c in r.result.columns" :key="c.name">{{ c.name }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, k) in r.result.rows.slice(0, 8)" :key="k">
                    <td v-for="(v, j) in row" :key="j">{{ v ?? 'NULL' }}</td>
                  </tr>
                </tbody>
              </table>
              <svg v-else-if="chart(r.panel, i)" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="r.panel.title">
                <template v-for="c in [chart(r.panel, i)!]" :key="c.max">
                  <line
                    v-for="g in [0, 0.5, 1]"
                    :key="g"
                    :x1="PAD.l"
                    :x2="W - PAD.r"
                    :y1="c.y(c.max * g)"
                    :y2="c.y(c.max * g)"
                    class="gridline"
                  />
                  <text v-for="g in [0, 0.5, 1]" :key="`t${g}`" :x="PAD.l - 4" :y="c.y(c.max * g) + 3" class="ytick">
                    {{ tick(c.max * g) }}
                  </text>
                  <path v-if="r.panel.type === 'timeseries'" :d="c.line" class="series" />
                  <template v-if="r.panel.type === 'timeseries'">
                    <circle v-for="(d, k) in c.s" :key="k" :cx="c.x(k)" :cy="c.y(d.y)" r="2.5" class="dot">
                      <title>{{ d.x }}: {{ showNumber(d.y, r.panel.unit) }}</title>
                    </circle>
                  </template>
                  <template v-else>
                    <rect
                      v-for="(d, k) in c.s"
                      :key="k"
                      :x="c.x(k)"
                      :y="c.y(Math.max(0, d.y))"
                      :width="c.bw"
                      :height="Math.max(0, c.y(0) - c.y(Math.max(0, d.y)))"
                      rx="2"
                      class="bar"
                    >
                      <title>{{ d.x }}: {{ showNumber(d.y, r.panel.unit) }}</title>
                    </rect>
                  </template>
                  <text
                    v-for="(d, k) in c.s"
                    v-show="r.panel.type === 'barchart' || k % c.every === 0"
                    :key="`x${k}`"
                    :x="c.x(k) + (r.panel.type === 'barchart' ? c.bw / 2 : 0)"
                    :y="H - 8"
                    class="xtick"
                  >
                    {{ short(d.x) }}
                  </text>
                  <template v-if="r.panel.threshold">
                    <line
                      :x1="PAD.l"
                      :x2="W - PAD.r"
                      :y1="c.y(r.panel.threshold.value)"
                      :y2="c.y(r.panel.threshold.value)"
                      class="limit"
                    />
                    <text :x="W - PAD.r" :y="c.y(r.panel.threshold.value) - 4" class="limit-label">
                      기준 {{ showNumber(r.panel.threshold.value, r.panel.unit) }}
                    </text>
                  </template>
                </template>
              </svg>
            </template>
          </article>
        </div>
      </section>
    </div>
    <div v-else class="empty">
      <p>위 <code>새 대시보드</code> 로 템플릿에서 만들거나 <code>열기</code> 로 대시보드 JSON 을 열어요.</p>
      <p class="muted">
        터미널: <code>cp ~/templates/dashboard.json 폴더/</code> · <code>dash show 대시보드.json</code> ·
        <code>dash check 대시보드.json</code>
      </p>
      <p v-if="notice" class="notice">{{ notice }}</p>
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
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
}
.new,
.open {
  display: flex;
  align-items: center;
  gap: 6px;
}
.open {
  flex: 1;
  min-width: 240px;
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
  font-weight: 400;
}
.body {
  display: grid;
  grid-template-columns: minmax(360px, 42%) minmax(0, 1fr);
  flex: 1;
  min-height: 0;
}
.editor {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--line);
}
.bar button {
  white-space: nowrap;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--line);
}
.grow {
  flex: 1;
}
.raw {
  flex: 1;
  margin: 8px 10px;
  resize: none;
}
.cards {
  overflow-y: auto;
  padding: 8px 10px;
}
.dtitle {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  font-weight: 600;
}
.dtitle input {
  flex: 1;
}
.card {
  margin-bottom: 10px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
.row > input:first-child {
  flex: 1;
}
.row.small {
  margin: 6px 0 0;
  font-size: 12px;
}
.unit {
  width: 64px;
}
.card textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
}
.x {
  font-size: 12px;
}
.error {
  margin: 4px 10px;
  padding: 4px 8px;
  border-left: 3px solid #111418;
  background: #f3f9fd;
  font-size: 12px;
}
.notice {
  margin: 4px 10px;
  color: #2f8fd0;
}
.view {
  overflow-y: auto;
  padding: 0 12px 12px;
  background: #f7fbfe;
}
h3 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 10px 0 8px;
  font-size: 14px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 10px;
}
.panel {
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
}
.panel h4 {
  margin: 0 0 6px;
  font-size: 13px;
}
.panel .error {
  margin: 0;
}
.stat strong {
  display: block;
  font-size: 30px;
  color: #1d6fa5;
}
.stat strong.bad {
  color: #111418;
  text-decoration: underline 3px #111418;
}
svg {
  display: block;
  width: 100%;
}
.gridline {
  stroke: #e3e9ee;
}
.ytick {
  font-size: 9px;
  text-anchor: end;
  fill: #6b7785;
}
.xtick {
  font-size: 9px;
  text-anchor: middle;
  fill: #6b7785;
}
.series {
  fill: none;
  stroke: #2f8fd0;
  stroke-width: 2;
}
.dot {
  fill: #2f8fd0;
}
.bar {
  fill: #2f8fd0;
}
.limit {
  stroke: #111418;
  stroke-dasharray: 4 3;
}
.limit-label {
  font-size: 9px;
  text-anchor: end;
  fill: #111418;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
th,
td {
  padding: 2px 6px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.empty {
  padding: 16px;
}
pre {
  margin: 0;
  white-space: pre-wrap;
  font-family: var(--mono);
  font-size: 12px;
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
