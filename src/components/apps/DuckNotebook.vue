<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import type { DuckResult } from '../../duck/backend'
import { LAKE } from '../../duck/lake'
import { changesData, splitStatements } from '../../duck/session'
import type { DuckSession } from '../../duck/session'
import type { Workspace } from '../../terminal/workspace'

/**
 * The analysis notebook, laid out the way the DuckDB local UI (`duckdb -ui`) does it: databases and
 * files on the left, SQL cells in the middle, and a column explorer on the right that profiles the
 * selected cell's result with DuckDB's own SUMMARIZE.
 */

const props = defineProps<{ ws: Workspace; active: boolean; session: DuckSession | null }>()
const emit = defineEmits<{ changed: [] }>()

interface Cell {
  id: number
  sql: string
  running: boolean
  result: DuckResult | null
  note: string
  error: string
  ms: number | null
  /** The statement the result came from (the column explorer profiles it). */
  last: string
}

const STARTER = [
  `-- 데이터 레이크의 파일을 서버에 올리지 않고 바로 SQL 로 읽어요\nFROM '${LAKE}/orders.csv' LIMIT 100;`,
  `SELECT category, count(*) AS orders, sum(amount) AS revenue\nFROM '${LAKE}/orders.csv'\nWHERE status = 'paid'\nGROUP BY category\nORDER BY revenue DESC;`,
  `-- 날짜별 폴더(하이브 파티션)를 한 번에 읽기\nSELECT dt, count(*) AS events, count(DISTINCT user_id) AS users\nFROM read_csv('${LAKE}/events/*/*.csv', hive_partitioning = true)\nGROUP BY dt\nORDER BY dt;`,
]

/** Cells live as long as the game page (closing the window keeps them). */
const books = new Map<string, Cell[]>()
let cellId = 0
const blank = (sql: string): Cell => ({
  id: ++cellId,
  sql,
  running: false,
  result: null,
  note: '',
  error: '',
  ms: null,
  last: '',
})

const cells = ref<Cell[]>(books.get(props.ws.disk.name) ?? STARTER.map(blank))
books.set(props.ws.disk.name, cells.value)
const selected = ref<number | null>(null)

async function run(cell: Cell) {
  const s = props.session
  if (!s || cell.running || !cell.sql.trim()) return
  selected.value = cell.id
  cell.running = true
  cell.error = ''
  cell.note = ''
  const started = performance.now()
  try {
    const ran = await s.exec(cell.sql)
    const shown = [...ran].reverse().find((r) => !r.changes) ?? null
    cell.result = shown?.result ?? null
    cell.last = shown?.sql ?? ''
    const changed = ran.filter((r) => r.changes)
    if (changed.length) cell.note = changed.map((r) => describeChange(r.sql)).join(' · ')
    if (changed.length) emit('changed')
    props.ws.onCommand?.(cell.sql, 'duck')
    // Reads count too (a 기초 교육 step can be a SELECT), as after any terminal command.
    await props.ws.afterChange()
  } catch (e) {
    cell.error = e instanceof Error ? e.message : String(e)
    cell.result = null
  } finally {
    cell.ms = performance.now() - started
    cell.running = false
  }
  await nextTick()
  document.querySelector(`[data-cell="${cell.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  await refreshTables()
  if (selected.value === cell.id) void explore(cell)
}

function describeChange(sql: string): string {
  const m = /^\s*(\w+)(?:\s+(?:OR\s+REPLACE\s+)?(\w+))?/i.exec(sql)
  const verb = (m?.[1] ?? '').toUpperCase()
  if (verb === 'COPY') {
    const to = /\bTO\s+'([^']+)'/i.exec(sql)?.[1]
    return to ? `파일로 씀: ${to}` : 'COPY 완료'
  }
  if (verb === 'CREATE') return `${(m?.[2] ?? '').toUpperCase()} 만듦`
  return `${verb} 완료`
}

function addCell(sql = '', after?: number) {
  const c = blank(sql)
  const at = after === undefined ? cells.value.length : cells.value.findIndex((x) => x.id === after) + 1
  cells.value.splice(at, 0, c)
  selected.value = c.id
  return c
}

function removeCell(id: number) {
  const i = cells.value.findIndex((c) => c.id === id)
  if (i >= 0) cells.value.splice(i, 1)
  if (selected.value === id) selected.value = null
}

function onKey(e: KeyboardEvent, cell: Cell) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    void run(cell)
  }
}

// ---- left panel: tables and files ----

const tables = ref<Awaited<ReturnType<DuckSession['tables']>>>([])
const files = ref<{ path: string; size: number }[]>([])
const openTable = ref<string | null>(null)
const tableRows = ref<Record<string, string>>({})

async function refreshTables() {
  if (!props.session) return
  tables.value = await props.session.tables()
}

async function refreshFiles() {
  const out: { path: string; size: number }[] = []
  const disk = props.ws.disk
  const walk = async (dir: string) => {
    if (!(await disk.isDir(dir))) return
    for (const name of (await disk.pfs.readdir(dir)).sort()) {
      const p = `${dir}/${name}`
      if (await disk.isDir(p)) await walk(p)
      else if (/\.(csv|tsv|parquet|json|jsonl|ndjson)$/i.test(name))
        out.push({ path: p, size: (await disk.pfs.stat(p)).size })
    }
  }
  await walk(LAKE)
  files.value = out
}

async function toggleTable(name: string) {
  openTable.value = openTable.value === name ? null : name
  if (openTable.value && props.session && !tableRows.value[name]) {
    const [r] = await props.session.exec(`SELECT count(*) FROM "${name.replace(/"/g, '""')}"`)
    tableRows.value[name] = r?.result.rows[0]?.[0] ?? '?'
  }
}

function queryFile(path: string) {
  void run(addCell(`FROM '${path}' LIMIT 100;`))
}
function queryTable(name: string) {
  void run(addCell(`FROM ${/^[a-z_][a-z0-9_]*$/.test(name) ? name : `"${name}"`} LIMIT 100;`))
}

const size = (n: number) =>
  n < 1024 ? `${n}B` : n < 1048576 ? `${(n / 1024).toFixed(1)}K` : `${(n / 1048576).toFixed(1)}M`
/** The lake as a tree: each folder once, then its files indented. */
const tree = computed(() => {
  const out: { key: string; label: string; depth: number; file?: { path: string; size: number } }[] = []
  const seen = new Set<string>()
  for (const f of files.value) {
    const parts = f.path.slice(LAKE.length + 1).split('/')
    parts.slice(0, -1).forEach((_, d) => {
      const dir = parts.slice(0, d + 1).join('/')
      if (!seen.has(dir)) out.push({ key: dir, label: `${parts[d]}/`, depth: d })
      seen.add(dir)
    })
    out.push({ key: f.path, label: parts.at(-1)!, depth: parts.length - 1, file: f })
  }
  return out
})

// ---- right panel: column explorer ----

interface ColumnProfile {
  name: string
  type: string
  nullPct: string
  distinct: string
  min: string | null
  max: string | null
  avg: string | null
  top: { v: string; n: number }[]
}
const explorer = reactive<{ cell: number | null; busy: boolean; cols: ColumnProfile[]; rows: number; error: string }>({
  cell: null,
  busy: false,
  cols: [],
  rows: 0,
  error: '',
})

const selectedCell = computed(() => cells.value.find((c) => c.id === selected.value) ?? null)

/** Profile a cell's result with SUMMARIZE (what the column explorer shows), plus top values. */
async function explore(cell: Cell) {
  const s = props.session
  explorer.cell = cell.id
  explorer.cols = []
  explorer.error = ''
  if (!s || !cell.result || !cell.last || !/^\s*(SELECT|WITH|FROM|\()/i.test(cell.last)) return
  explorer.busy = true
  try {
    const [sum] = await s.exec(`SUMMARIZE ${cell.last}`)
    const r = sum!.result
    const at = (n: string) => r.columns.findIndex((c) => c.name === n)
    const cols: ColumnProfile[] = r.rows.slice(0, 12).map((row) => ({
      name: row[at('column_name')] ?? '',
      type: row[at('column_type')] ?? '',
      nullPct: row[at('null_percentage')] ?? '0',
      distinct: row[at('approx_unique')] ?? '?',
      min: row[at('min')] ?? null,
      max: row[at('max')] ?? null,
      avg: row[at('avg')] ?? null,
      top: [],
    }))
    explorer.rows = Number(r.rows[0]?.[at('count')] ?? 0)
    for (const c of cols) {
      if (c.type !== 'VARCHAR' && c.type !== 'BOOLEAN') continue
      if (Number(c.distinct) > 30) continue
      const q = `SELECT "${c.name.replace(/"/g, '""')}"::VARCHAR, count(*) FROM (${cell.last}) GROUP BY 1 ORDER BY 2 DESC LIMIT 5`
      const [t] = await s.exec(q)
      c.top = t!.result.rows.map((x) => ({ v: x[0] ?? 'NULL', n: Number(x[1]) }))
    }
    if (explorer.cell === cell.id) explorer.cols = cols
  } catch (e) {
    explorer.error = e instanceof Error ? e.message.split('\n')[0]! : String(e)
  } finally {
    explorer.busy = false
  }
}

function select(cell: Cell) {
  if (selected.value === cell.id) return
  selected.value = cell.id
  void explore(cell)
}

const isNum = (t: string) => /INT|DOUBLE|FLOAT|DECIMAL|REAL|NUMERIC/.test(t)

watch(
  () => props.session,
  async (s) => {
    if (!s) return
    await refreshTables()
    await refreshFiles()
    const first = cells.value[0]
    if (first && !first.result && !first.error) await run(first)
  },
  { immediate: true },
)
watch(
  () => props.active,
  (on) => {
    if (on) void refreshTables().then(refreshFiles)
  },
)
onMounted(() => void refreshFiles())

defineExpose({ cells, run, addCell, statements: splitStatements, changesData })
</script>

<template>
  <div class="nb">
    <aside class="left" aria-label="데이터베이스와 파일">
      <p class="head">데이터베이스</p>
      <p class="db">memory <span class="muted">메모리</span></p>
      <p v-if="!tables.length" class="empty">테이블이 없어요. CREATE TABLE t AS FROM '파일' 로 만들어 보세요.</p>
      <div v-for="t in tables" :key="t.name" class="tbl">
        <button class="row" :aria-expanded="openTable === t.name" @click="toggleTable(t.name)">
          <span class="kind">{{ t.kind === 'view' ? 'V' : 'T' }}</span>
          <span class="name">{{ t.name }}</span>
        </button>
        <div v-if="openTable === t.name" class="tbl-info">
          <p class="muted">{{ tableRows[t.name] ?? '…' }}행 · 열 {{ t.columns.length }}개</p>
          <p v-for="c in t.columns" :key="c.name" class="col">
            <span>{{ c.name }}</span><span class="muted">{{ c.type }}</span>
          </p>
          <button class="link" @click="queryTable(t.name)">새 셀에서 보기</button>
        </div>
      </div>
      <p class="head">
        파일 <span class="muted">{{ LAKE }}</span>
      </p>
      <template v-for="n in tree" :key="n.key">
        <button
          v-if="n.file"
          class="row file"
          :style="{ paddingLeft: `${18 + n.depth * 12}px` }"
          :title="`${n.file.path} (새 셀에서 읽기)`"
          @click="queryFile(n.file.path)"
        >
          <span class="name">{{ n.label }}</span>
          <span class="muted">{{ size(n.file.size) }}</span>
        </button>
        <p v-else class="dir" :style="{ paddingLeft: `${18 + n.depth * 12}px` }">{{ n.label }}</p>
      </template>
    </aside>

    <main class="cells" aria-label="노트북">
      <p v-if="!session" class="loading">DuckDB 불러오는 중… (처음 한 번만 조금 걸려요)</p>
      <section
        v-for="(c, i) in cells"
        :key="c.id"
        :class="['cell', { on: selected === c.id }]"
        :data-cell="c.id"
        @click="select(c)"
      >
        <div class="cell-bar">
          <span class="muted">[{{ i + 1 }}]</span>
          <button class="primary" :disabled="!session || c.running" @click.stop="run(c)">
            {{ c.running ? '실행 중' : '실행' }}
          </button>
          <span class="muted">Ctrl+Enter</span>
          <span class="grow" />
          <span v-if="c.ms !== null && !c.running" class="muted">{{ (c.ms / 1000).toFixed(3) }}초</span>
          <button aria-label="아래에 셀 추가" @click.stop="addCell('', c.id)">+</button>
          <button aria-label="셀 지우기" @click.stop="removeCell(c.id)">×</button>
        </div>
        <textarea
          v-model="c.sql"
          :aria-label="`셀 ${i + 1} SQL`"
          spellcheck="false"
          :rows="Math.max(2, c.sql.split('\n').length)"
          @keydown="onKey($event, c)"
          @focus="select(c)"
        />
        <pre v-if="c.error" class="error" role="alert">{{ c.error }}</pre>
        <p v-if="c.note" class="note">{{ c.note }}</p>
        <div v-if="c.result && c.result.columns.length" class="grid-wrap">
          <pre v-if="c.result.columns[0]?.name === 'explain_key'" class="plan">{{
            c.result.rows.map((r) => r[1]).join('\n')
          }}</pre>
          <table v-else class="grid">
            <thead>
              <tr>
                <th v-for="col in c.result.columns" :key="col.name">
                  {{ col.name }}<span class="type">{{ col.type }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, r) in c.result.rows.slice(0, 200)" :key="r">
                <td v-for="(v, k) in row" :key="k" :class="{ num: c.result.numeric[k], nil: v === null }">
                  {{ v ?? 'NULL' }}
                </td>
              </tr>
            </tbody>
          </table>
          <p class="muted count">
            {{ c.result.rows.length.toLocaleString() }}행{{ c.result.rows.length > 200 ? ' (200행만 표시)' : '' }}
          </p>
        </div>
      </section>
      <button class="add" @click="addCell()">+ SQL 셀</button>
    </main>

    <aside class="right" aria-label="열 탐색기">
      <p class="head">열 탐색기</p>
      <p v-if="!selectedCell || !selectedCell.result" class="empty">
        셀을 실행하면 결과의 열마다 요약이 나와요 (SUMMARIZE).
      </p>
      <p v-else-if="explorer.busy" class="empty">요약하는 중…</p>
      <p v-else-if="explorer.error" class="empty">{{ explorer.error }}</p>
      <p v-else-if="!explorer.cols.length" class="empty">SELECT 결과만 요약해요.</p>
      <template v-else>
        <p class="muted">{{ explorer.rows.toLocaleString() }}행</p>
        <div v-for="col in explorer.cols" :key="col.name" class="prof">
          <p class="prof-head">
            <strong>{{ col.name }}</strong><span class="muted">{{ col.type }}</span>
          </p>
          <p class="facts">
            <span>고유값 ~{{ col.distinct }}</span>
            <span>NULL {{ col.nullPct }}%</span>
          </p>
          <p v-if="isNum(col.type) || col.type.startsWith('TIMESTAMP') || col.type === 'DATE'" class="range">
            {{ col.min }} ~ {{ col.max
            }}<template v-if="col.avg && isNum(col.type)"> · 평균 {{ Number(col.avg).toFixed(1) }}</template>
          </p>
          <ul v-if="col.top.length" class="top">
            <li v-for="t in col.top" :key="t.v">
              <span class="v">{{ t.v }}</span>
              <span class="bar"><span :style="{ width: `${Math.round((t.n / explorer.rows) * 100)}%` }" /></span>
              <span class="muted">{{ t.n }}</span>
            </li>
          </ul>
        </div>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.nb {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 230px;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
.left,
.right {
  overflow-y: auto;
  padding: 8px 0;
  background: #f3f9fd;
}
.left {
  border-right: 1px solid var(--line);
}
.right {
  border-left: 1px solid var(--line);
  padding: 8px 10px;
}
.head {
  margin: 10px 12px 4px;
  font-weight: 700;
}
.right .head {
  margin: 2px 0 6px;
}
.db {
  margin: 0 12px 4px;
  font-family: var(--mono);
}
.muted {
  color: var(--muted);
  font-size: 11px;
  font-weight: 400;
}
.empty {
  margin: 4px 12px;
  color: var(--muted);
  font-size: 12px;
}
.right .empty {
  margin: 4px 0;
}
.row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 3px 12px 3px 18px;
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.row:hover {
  background: #e4f2fb;
}
.row .name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--mono);
  font-size: 12px;
}
.dir {
  margin: 0;
  padding: 3px 12px;
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
}
.kind {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 3px;
  background: #111418;
  color: #8fcdf0;
  font-size: 10px;
  font-weight: 700;
}
.tbl-info {
  padding: 2px 12px 6px 40px;
}
.tbl-info p {
  margin: 0 0 2px;
}
.col {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-family: var(--mono);
  font-size: 11px;
}
.cells {
  overflow-y: auto;
  min-height: 0;
  padding: 12px 14px;
}
.loading {
  margin: 0 0 10px;
  padding: 8px 10px;
  border-left: 3px solid #2f8fd0;
  background: #f3f9fd;
}
.cell {
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
}
.cell.on {
  border-color: #2f8fd0;
  box-shadow: 0 0 0 1px #2f8fd0;
}
.cell-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  background: #f3f9fd;
  border-bottom: 1px solid var(--line);
}
.grow {
  flex: 1;
}
button {
  padding: 3px 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: #7cc4f0;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button.primary {
  border-color: #111418;
  background: #111418;
  color: #fff;
}
button.link {
  padding: 0;
  border: 0;
  background: none;
  color: #1d6fa5;
  text-decoration: underline;
  font-size: 12px;
}
button:focus-visible,
textarea:focus-visible,
.row:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: 1px;
}
textarea {
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  font-family: var(--mono);
  font-size: 12.5px;
  line-height: 1.5;
  resize: vertical;
  background: #fff;
}
textarea:focus-visible {
  outline-offset: -2px;
}
.error {
  margin: 0;
  padding: 8px 10px;
  border-top: 1px solid var(--line);
  border-left: 3px solid #111418;
  background: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
.note {
  margin: 0;
  padding: 6px 10px;
  border-top: 1px solid var(--line);
  font-size: 12px;
}
.grid-wrap {
  border-top: 1px solid var(--line);
  max-height: 320px;
  overflow: auto;
}
.grid {
  border-collapse: collapse;
  font-family: var(--mono);
  font-size: 12px;
}
.grid th {
  position: sticky;
  top: 0;
  padding: 4px 10px;
  background: #fff;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
.type {
  display: block;
  color: var(--muted);
  font-size: 10px;
  font-weight: 400;
}
.grid td {
  padding: 3px 10px;
  border-bottom: 1px solid #eef3f7;
  white-space: nowrap;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.grid td.num {
  text-align: right;
}
.grid td.nil {
  color: var(--muted);
}
.count {
  margin: 0;
  padding: 4px 10px;
}
.plan {
  margin: 0;
  /* Fonts whose box-drawing characters are half width, so duckbox tables line up. */
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', 'Malgun Gothic', monospace;
  padding: 8px 10px;
  font-size: 11px;
  line-height: 1.25;
}
.add {
  width: 100%;
  padding: 8px;
  border-style: dashed;
  color: var(--muted);
}
.prof {
  padding: 8px 0;
  border-top: 1px solid var(--line);
}
.prof p {
  margin: 0;
}
.prof-head {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-family: var(--mono);
}
.facts {
  display: flex;
  gap: 10px;
  color: var(--muted);
  font-size: 11px;
}
.range {
  font-family: var(--mono);
  font-size: 11px;
}
.top {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}
.top li {
  display: grid;
  grid-template-columns: 70px 1fr auto;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}
.top .v {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--mono);
}
.bar {
  height: 6px;
  background: #e4f2fb;
  border-radius: 3px;
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: #2f8fd0;
}
</style>
