<script setup lang="ts">
import { roomName } from '../../data/staff'
import GameIcon from '../GameIcon.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { store } from '../../game/store'
import { hardReady } from '../../game/hard'
import { mainWorkspace } from '../../game/workspaces'
import { runSql } from '../../sql/console'
import type { SqlResult } from '../../sql/db'
import { cell, shownResult } from '../../sql/format'
import { explainSqlError } from '../../sql/explain'
import RichText from '../RichText.vue'
import type { Workspace } from '../../terminal/workspace'

const props = defineProps<{
  workspace?: Workspace
  /** Statements typed and run one after another when it opens (the reference books' examples). */
  script?: string[]
  /** The name in the table list. */
  dbLabel?: string
}>()
const emit = defineEmits<{ scriptDone: [] }>()
const ws = props.workspace ?? mainWorkspace
/** The company DB needs permission; practice copies are always open. */
const unlocked = computed(() => !!props.workspace || store.flags.dbAccess)

const MAX_ROWS = 200

const sql = ref(props.script?.length ? '' : 'SELECT count(*) FROM members;')
const busy = ref(false)
const error = ref<string | null>(null)
const why = computed(() => (error.value ? explainSqlError(error.value) : null))
const result = ref<SqlResult | null>(null)
const ran = ref(0)
const tables = ref<{ name: string; rows: number }[]>([])
const historyAt = ref(-1)

async function loadTables() {
  try {
    const list = await ws.db.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name NOT LIKE '\\_%' ORDER BY table_name`,
    )
    tables.value = await Promise.all(
      list.map(async ({ name }) => {
        const [row] = await ws.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${name}"`)
        return { name, rows: row?.n ?? 0 }
      }),
    )
  } catch {
    tables.value = []
  }
}

async function run() {
  if (busy.value || !sql.value.trim()) return
  busy.value = true
  const out = await runSql(ws, sql.value)
  busy.value = false
  ran.value += 1
  historyAt.value = -1
  error.value = out.error
  // Show the last statement that returned columns, else the last one.
  result.value = shownResult(out.results)
  await loadTables()
}

function peek(table: string) {
  sql.value = `SELECT * FROM ${table} LIMIT 50;`
  void run()
}

/** Ctrl/⌘+Enter runs; Alt+↑/↓ walks through the history. */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    void run()
  } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault()
    const h = ws.sqlHistory
    if (!h.length) return
    const at = historyAt.value < 0 ? h.length : historyAt.value
    const next = Math.min(h.length - 1, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)))
    historyAt.value = next
    sql.value = h[next] ?? sql.value
  }
}

// A hard or company job lays its tables out (hard_*): show them without a click on ↻.
watch(
  () => store.hard.active,
  async () => {
    await hardReady()
    if (unlocked.value) await loadTables()
  },
)

const input = ref<HTMLTextAreaElement | null>(null)
onMounted(async () => {
  // Opened to write a query: the example in the box is selected, so typing replaces it.
  if (!props.script && !props.workspace) input.value?.select()
  if (unlocked.value) await loadTables()
  if (!props.script?.length) return
  // Type each statement as a person would, then run it and leave the result up for a moment.
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
  for (const [i, statement] of props.script.entries()) {
    if (i) await pause(1400)
    sql.value = ''
    for (const ch of statement) {
      sql.value += ch
      await pause(12)
    }
    await pause(250)
    await run()
  }
  emit('scriptDone')
})
</script>

<template>
  <div v-if="!unlocked" class="locked">
    <div class="lock"><GameIcon name="lock" :size="40" /></div>
    <p class="title">DB 접근 권한이 없습니다</p>
    <p>바탕화면 <b>그룹웨어</b> 의 <b>권한 신청</b> 탭에서 DB 읽기 권한을 신청하고 승인을 받으면 열려요.</p>
    <p class="sub">DB 읽기 승인: 데이터팀 {{ roomName('sungho') }} (DBA) · 운영 쓰기 승인: {{ roomName('devil') }}</p>
  </div>

  <div v-else class="sql">
    <aside class="side">
      <p class="side-title">
        {{ props.dbLabel ?? (props.workspace ? '연습용 DB' : 'dativus-prod') }}
        <button class="refresh" title="새로고침" @click="loadTables">↻</button>
      </p>
      <ul>
        <li v-for="t in tables" :key="t.name">
          <button :title="`SELECT * FROM ${t.name}`" @click="peek(t.name)">
            <span>▦ {{ t.name }}</span>
            <small>{{ t.rows }}</small>
          </button>
        </li>
        <li v-if="!tables.length" class="empty">DB 연결 중…</li>
      </ul>
    </aside>

    <section class="main">
      <div class="editor">
        <textarea ref="input" v-model="sql" spellcheck="false" placeholder="SQL을 입력하세요" @keydown="onKey" />
        <div class="bar">
          <small>Ctrl+Enter 실행 · Alt+↑↓ 이전 쿼리</small>
          <button class="run" :disabled="busy" @click="run">
            <GameIcon v-if="!busy" name="play" /> {{ busy ? '실행 중…' : '실행' }}
          </button>
        </div>
      </div>

      <div class="output">
        <p v-if="error" class="error"><GameIcon name="warn" /> {{ error }}</p>
        <p v-if="why" class="why"><RichText :text="why" /></p>
        <template v-if="!error && result">
          <template v-if="result.columns.length">
            <p class="meta">
              {{ result.rows.length }}행<span v-if="result.rows.length > MAX_ROWS"> (앞 {{ MAX_ROWS }}행만 표시)</span>
            </p>
            <div class="grid">
              <table>
                <thead>
                  <tr>
                    <th v-for="c in result.columns" :key="c">{{ c }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, i) in result.rows.slice(0, MAX_ROWS)" :key="i">
                    <td v-for="c in result.columns" :key="c" :class="{ null: row[c] == null }">{{ cell(row[c]) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <p v-else class="ok">✓ 완료 · {{ result.affected }}행 영향</p>
        </template>
        <p v-else-if="!ran" class="meta">쿼리를 실행하면 결과가 여기에 나와요. 왼쪽 테이블을 누르면 미리보기.</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.locked {
  display: grid;
  place-content: center;
  gap: 4px;
  height: 100%;
  padding: 24px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
}
.locked p {
  margin: 0;
}
.lock {
  font-size: 36px;
  margin-bottom: 6px;
}
.title {
  color: var(--text);
  font-weight: 700;
  font-size: 16px;
}
.sub {
  margin-top: 8px !important;
  font-size: 12px;
  color: var(--faint);
}

.sql {
  display: flex;
  height: 100%;
  min-height: 0;
  background: var(--surface);
  font-size: 13px;
}
.side {
  width: 210px;
  flex: none;
  padding: 10px 8px;
  border-right: 1px solid var(--line);
  background: var(--surface-2);
  overflow-y: auto;
}
.side-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 4px 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}
.refresh {
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
}
.side ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.side li button {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 7px;
  background: none;
  font: inherit;
  font-family: var(--mono);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.side li button:hover {
  background: var(--sky-soft);
}
.side li button span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.side small {
  margin-left: 6px;
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}
.side .empty {
  padding: 6px 8px;
  color: var(--faint);
  font-size: 12px;
}
.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.editor {
  display: flex;
  flex-direction: column;
  border-bottom: 1px solid var(--line);
}
textarea {
  height: 120px;
  padding: 10px 12px;
  border: 0;
  outline: none;
  resize: vertical;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.5;
  background: var(--term-bg);
  color: #e8eef4;
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--surface-2);
}
.bar small {
  color: var(--faint);
}
.run {
  padding: 6px 14px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.run:disabled {
  opacity: 0.6;
}
.output {
  flex: 1;
  min-height: 0;
  padding: 10px 12px;
  overflow: auto;
}
.meta {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
}
.error {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--devil-soft);
  color: var(--devil);
  font-family: var(--mono);
  font-size: 12px;
}
.why {
  margin: 8px 0 0;
  font-size: 13px;
}
.ok {
  margin: 0;
  color: var(--ok);
  font-weight: 600;
}
.grid {
  overflow: auto;
}
table {
  border-collapse: collapse;
  font-family: var(--mono);
  font-size: 12px;
}
th,
td {
  padding: 4px 10px;
  border: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
th {
  position: sticky;
  top: 0;
  background: var(--sky-soft);
}
td.null {
  color: var(--faint);
  font-style: italic;
}
</style>
