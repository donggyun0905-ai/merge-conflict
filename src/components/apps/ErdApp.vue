<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { checkModel, describeRef } from '../../erd/check'
import { parseDbml, pkOf, toDbml } from '../../erd/dbml'
import type { ErdColumn, ErdModel, ErdRef, RefKind } from '../../erd/dbml'
import { BOX_W, HEAD_H, ROW_H, autoLayout, boxHeight, lineFor } from '../../erd/layout'
import type { Pos } from '../../erd/layout'
import { toSql } from '../../erd/sql'
import { HOME } from '../../terminal/fs'
import { displayPath, plainText, resolvePath } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import type { Workspace } from '../../terminal/workspace'

/**
 * ERD 편집기: DBML on the left (as dbdiagram.io), the drawing in the middle with crow's foot lines
 * (as ERDCloud: boxes to drag, a form to edit a table, lines drawn by clicking two columns), the
 * check and the SQL below. Importing, saving SQL and applying run the `erd` command in the shell, so
 * the terminal and the app are one engine and missions see the same thing.
 */
const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)

const NEW_FILE = `${HOME}/erd/new.dbml`
const path = ref(NEW_FILE)
const pathInput = ref(displayPath(NEW_FILE))
const text = ref('')
const saved = ref('')
const busy = ref(false)
const lastCommand = ref('')
const lastOutput = ref('')
const bottom = ref<'check' | 'sql'>('check')
const sqlOut = ref('')
const replace = ref(false)

/** Where each table was put, per file (kept while the game is open). */
const places = reactive<Record<string, Record<string, Pos>>>({})

const parsed = computed(() => parseDbml(text.value))
const model = computed<ErdModel>(() => parsed.value.model)
const findings = computed(() => checkModel(model.value, parsed.value.errors))
const parseOk = computed(() => !parsed.value.errors.length)
const dirty = computed(() => text.value !== saved.value)

const pos = computed<Record<string, Pos>>(() => autoLayout(model.value, places[path.value] ?? {}))
const lines = computed(() => model.value.refs.map((r) => lineFor(model.value, pos.value, r)).filter((l) => !!l))
const canvas = computed(() => {
  let w = 600
  let h = 360
  for (const t of model.value.tables) {
    const p = pos.value[t.name]
    if (!p) continue
    w = Math.max(w, p.x + BOX_W + 80)
    h = Math.max(h, p.y + boxHeight(t) + 40)
  }
  return { w, h }
})

/** Run one shell line and keep what it printed (shown at the bottom, like the terminal). */
async function run(line: string): Promise<string> {
  busy.value = true
  buffer = ''
  try {
    await shell.run(line)
  } finally {
    busy.value = false
  }
  const out = plainText(buffer).replace(/\r/g, '').trimEnd()
  lastCommand.value = line
  lastOutput.value = out
  return out
}

const word = (s: string) => (/^[\w./~-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`)

async function open(to = pathInput.value) {
  const p = resolvePath(to.trim() || '~', ws.cwd)
  if (!(await ws.disk.exists(p)) || (await ws.disk.isDir(p))) {
    lastCommand.value = `열기 ${displayPath(p)}`
    lastOutput.value = '그런 파일이 없어요. 새 파일이면 내용을 쓰고 저장하면 만들어져요.'
    path.value = p
    pathInput.value = displayPath(p)
    text.value = saved.value = ''
    return
  }
  path.value = p
  pathInput.value = displayPath(p)
  text.value = saved.value = await ws.disk.readText(p)
  selected.value = null
  lastCommand.value = `열기 ${displayPath(p)}`
  lastOutput.value = ''
}

async function save() {
  const p = resolvePath(pathInput.value.trim(), ws.cwd)
  if (!/\.dbml$/i.test(p)) {
    lastCommand.value = '저장'
    lastOutput.value = 'ERD 파일 이름은 .dbml 로 끝나요.'
    return false
  }
  await ws.disk.mkdirp(p.slice(0, p.lastIndexOf('/')))
  if (places[path.value] && p !== path.value) places[p] = places[path.value]!
  await ws.disk.writeText(p, text.value)
  path.value = p
  pathInput.value = displayPath(p)
  saved.value = text.value
  lastCommand.value = `저장 ${displayPath(p)}`
  lastOutput.value = ''
  ws.onSave?.()
  await ws.afterChange()
  return true
}

/** The company DB as DBML (`erd import`), into the editor; saved where the path box says. */
async function importDb() {
  const out = await run('erd import')
  if (!out.startsWith('//')) return
  text.value = out + '\n'
  if (pathInput.value === displayPath(NEW_FILE)) pathInput.value = '~/erd/company.dbml'
  saved.value = ''
  selected.value = null
}

function newFile() {
  path.value = NEW_FILE
  pathInput.value = displayPath(NEW_FILE)
  text.value = ''
  saved.value = ''
  selected.value = null
}

async function check() {
  if (dirty.value && !(await save())) return
  await run(`erd check ${word(displayPath(path.value))}`)
}

async function showSql() {
  bottom.value = 'sql'
}

const sqlTarget = ref('')
async function saveSql() {
  if (dirty.value && !(await save())) return
  const target = sqlTarget.value.trim() || displayPath(path.value).replace(/\.dbml$/i, '.sql')
  sqlTarget.value = target
  await run(`erd sql ${word(displayPath(path.value))} > ${word(target)}`)
  if (!lastOutput.value) lastOutput.value = `${target} 에 저장했어요.`
}

async function apply() {
  if (dirty.value && !(await save())) return
  await run(`erd apply${replace.value ? ' --replace' : ''} ${word(displayPath(path.value))}`)
}

watch(
  [model, parseOk],
  () => {
    sqlOut.value = parseOk.value ? toSql(model.value) : ''
  },
  { immediate: true },
)

onMounted(() => void open(pathInput.value))
watch(
  () => props.active,
  async (on) => {
    // Coming back to the window: pick up changes made in the terminal or the code editor.
    if (on && !dirty.value && (await ws.disk.exists(path.value))) {
      const now = await ws.disk.readText(path.value)
      if (now !== text.value) text.value = saved.value = now
    }
  },
)

// ---- drawing: drag boxes, pick a table or a line, draw a line by clicking two columns ----

type Selection = { kind: 'table'; name: string } | { kind: 'ref'; index: number } | null
const selected = ref<Selection>(null)
const linking = ref(false)
const linkFrom = ref<{ table: string; column: string } | null>(null)
const svg = ref<SVGSVGElement | null>(null)
let drag: { table: string; dx: number; dy: number; moved: boolean } | null = null

function point(e: PointerEvent) {
  const box = svg.value!.getBoundingClientRect()
  return { x: e.clientX - box.left, y: e.clientY - box.top }
}

function startDrag(e: PointerEvent, table: string) {
  if (linking.value) return
  const p = point(e)
  const at = pos.value[table]!
  drag = { table, dx: p.x - at.x, dy: p.y - at.y, moved: false }
  try {
    ;(e.target as Element).setPointerCapture(e.pointerId)
  } catch {
    /* a pointer the browser does not track (e.g. a synthetic event): dragging still follows the canvas */
  }
  selected.value = { kind: 'table', name: table }
}
function moveDrag(e: PointerEvent) {
  if (!drag) return
  const p = point(e)
  const all = (places[path.value] ??= { ...pos.value })
  all[drag.table] = { x: Math.max(0, Math.round(p.x - drag.dx)), y: Math.max(0, Math.round(p.y - drag.dy)) }
  drag.moved = true
}
function endDrag() {
  drag = null
}

/** Rewrite the DBML from an edited model (form edits): only when the text reads without errors. */
function edit(change: (m: ErdModel) => void): boolean {
  if (!parseOk.value) {
    lastCommand.value = '고치기'
    lastOutput.value = '왼쪽 글에 오류가 있어서 그림에서 고칠 수 없어요. 아래 검사의 오류부터 고쳐요.'
    return false
  }
  const m = parseDbml(text.value).model
  change(m)
  text.value = toDbml(m)
  return true
}

function clickColumn(table: string, column: string) {
  if (!linking.value) {
    selected.value = { kind: 'table', name: table }
    return
  }
  if (!linkFrom.value) {
    linkFrom.value = { table, column }
    return
  }
  const from = linkFrom.value
  linkFrom.value = null
  linking.value = false
  if (from.table === table && from.column === column) return
  edit((m) => {
    m.refs.push({
      from: { table: from.table, columns: [from.column] },
      to: { table, columns: [column] },
      kind: '>',
      line: 0,
    })
  })
  selected.value = { kind: 'ref', index: model.value.refs.length - 1 }
}

function toggleLink() {
  linking.value = !linking.value
  linkFrom.value = null
}

const selTable = computed(() =>
  selected.value?.kind === 'table'
    ? (model.value.tables.find((t) => t.name === (selected.value as { name: string }).name) ?? null)
    : null,
)
const selRef = computed<ErdRef | null>(() =>
  selected.value?.kind === 'ref' ? (model.value.refs[selected.value.index] ?? null) : null,
)

const TYPES = ['integer', 'bigint', 'varchar', 'text', 'boolean', 'numeric(10,2)', 'date', 'timestamp', 'uuid', 'jsonb']
const newTable = ref('')
const newCol = reactive({ name: '', type: 'integer', pk: false, notNull: true })

function addTable() {
  const name = newTable.value.trim()
  if (!name || model.value.tables.some((t) => t.name === name)) return
  const ok = edit((m) => {
    m.tables.push({
      name,
      columns: [{ name: 'id', type: 'integer', pk: true, increment: true, unique: false, notNull: true, line: 0 }],
      compositePk: [],
      uniques: [],
      line: 0,
    })
  })
  if (ok) {
    newTable.value = ''
    selected.value = { kind: 'table', name }
  }
}

function renameTable(to: string) {
  const t = selTable.value
  const name = to.trim()
  if (!t || !name || name === t.name || model.value.tables.some((x) => x.name === name)) return
  const old = t.name
  edit((m) => {
    m.tables.find((x) => x.name === old)!.name = name
    for (const r of m.refs) {
      if (r.from.table === old) r.from.table = name
      if (r.to.table === old) r.to.table = name
    }
  })
  const keep = places[path.value]
  if (keep?.[old]) keep[name] = keep[old]!
  selected.value = { kind: 'table', name }
}

function deleteTable() {
  const t = selTable.value
  if (!t) return
  edit((m) => {
    m.tables = m.tables.filter((x) => x.name !== t.name)
    m.refs = m.refs.filter((r) => r.from.table !== t.name && r.to.table !== t.name)
  })
  selected.value = null
}

/** Change one column of the selected table (a key column is not null by itself). */
function setColumn(column: string, patch: Partial<ErdColumn>) {
  const t = selTable.value
  if (!t) return
  edit((m) => {
    const tt = m.tables.find((x) => x.name === t.name)!
    // A composite key from `indexes` becomes [pk] on each of its columns, so it can be ticked one by one.
    for (const c of tt.compositePk) {
      const col = tt.columns.find((x) => x.name === c)
      if (col) col.pk = true
    }
    tt.compositePk = []
    const c = tt.columns.find((x) => x.name === column)!
    const old = c.name
    Object.assign(c, patch)
    if (patch.name !== undefined && patch.name !== old) {
      for (const r of m.refs) {
        if (r.from.table === tt.name) r.from.columns = r.from.columns.map((x) => (x === old ? c.name : x))
        if (r.to.table === tt.name) r.to.columns = r.to.columns.map((x) => (x === old ? c.name : x))
      }
    }
    // Two or more single [pk] columns read as one composite key: write it as indexes { (a, b) [pk] }.
    const pks = tt.columns.filter((x) => x.pk)
    if (pks.length > 1) {
      tt.compositePk = pks.map((x) => x.name)
      for (const x of pks) {
        x.pk = false
        x.notNull = true
      }
    }
  })
}

function deleteColumn(column: string) {
  const t = selTable.value
  if (!t) return
  edit((m) => {
    const tt = m.tables.find((x) => x.name === t.name)!
    tt.columns = tt.columns.filter((c) => c.name !== column)
    tt.compositePk = tt.compositePk.filter((c) => c !== column)
    m.refs = m.refs.filter(
      (r) =>
        !(r.from.table === tt.name && r.from.columns.includes(column)) &&
        !(r.to.table === tt.name && r.to.columns.includes(column)),
    )
  })
}

function addColumn() {
  const t = selTable.value
  const name = newCol.name.trim()
  if (!t || !name || t.columns.some((c) => c.name === name)) return
  const ok = edit((m) => {
    const tt = m.tables.find((x) => x.name === t.name)!
    tt.columns.push({
      name,
      type: newCol.type.trim() || 'integer',
      pk: false,
      increment: false,
      unique: false,
      notNull: newCol.notNull,
      line: 0,
    })
  })
  if (!ok) return
  if (newCol.pk) setColumn(name, { pk: true, notNull: true })
  newCol.name = ''
  newCol.pk = false
}

const isPk = (table: string, column: string) => {
  const t = model.value.tables.find((x) => x.name === table)
  return !!t && pkOf(t).includes(column)
}
const isFk = (table: string, column: string) =>
  model.value.refs.some((r) => r.kind !== '<>' && r.from.table === table && r.from.columns.includes(column))

function setRef(patch: Partial<Pick<ErdRef, 'kind' | 'onDelete'>>) {
  if (selected.value?.kind !== 'ref') return
  const i = selected.value.index
  edit((m) => {
    const r = m.refs[i]
    if (!r) return
    if (patch.kind) r.kind = patch.kind
    if ('onDelete' in patch) {
      if (patch.onDelete) r.onDelete = patch.onDelete
      else delete r.onDelete
    }
  })
}
function deleteRef() {
  if (selected.value?.kind !== 'ref') return
  const i = selected.value.index
  edit((m) => {
    m.refs.splice(i, 1)
  })
  selected.value = null
}
const KINDS: { id: RefKind; label: string }[] = [
  { id: '>', label: 'N:1 (>) 여러 줄이 하나를 가리킴' },
  { id: '-', label: '1:1 (-)' },
  { id: '<>', label: 'N:M (<>) 다대다' },
]

const errorCount = computed(() => findings.value.filter((f) => f.level === 'error').length)
</script>

<template>
  <div class="erd" :class="{ linking }">
    <header>
      <strong class="logo">ERD</strong>
      <input v-model="pathInput" class="path" aria-label="파일 경로" spellcheck="false" @keydown.enter="open()" />
      <button :disabled="busy" @click="open()">열기</button>
      <button :disabled="busy" @click="save">저장{{ dirty ? ' *' : '' }}</button>
      <button :disabled="busy" @click="newFile">새 파일</button>
      <span class="sep" />
      <button :disabled="busy" title="erd import" @click="importDb">DB 에서 가져오기</button>
      <button :class="{ on: linking }" :aria-pressed="linking" @click="toggleLink">관계 잇기</button>
      <input
        v-model="newTable"
        class="small"
        placeholder="새 표 이름"
        aria-label="새 표 이름"
        @keydown.enter="addTable"
      />
      <button @click="addTable">+ 표</button>
    </header>
    <p v-if="linking" class="banner">
      {{
        linkFrom
          ? `${linkFrom.table}.${linkFrom.column} → 이제 가리킬 표의 열 (보통 id) 을 누르세요`
          : 'FK 열 (여러 쪽, 예: orders.customer_id) 을 먼저 누르세요'
      }}
    </p>

    <div class="main">
      <textarea
        v-model="text"
        class="src"
        spellcheck="false"
        aria-label="DBML"
        placeholder="Table users {&#10;  id integer [pk, increment]&#10;}&#10;&#10;Ref: orders.user_id > users.id"
      />

      <div class="canvas" @pointermove="moveDrag" @pointerup="endDrag" @pointerleave="endDrag">
        <svg
          ref="svg"
          :width="canvas.w"
          :height="canvas.h"
          role="img"
          aria-label="ERD 그림"
          @click.self="selected = null"
        >
          <g
            v-for="(l, i) in lines"
            :key="`l${i}`"
            :data-kind="l.ref.kind"
            class="rel"
            :class="{ on: selRef === l.ref }"
            @click="selected = { kind: 'ref', index: model.refs.indexOf(l.ref) }"
          >
            <path :d="l.d" class="hit" />
            <path :d="l.d" class="line" :stroke-dasharray="l.dashed ? '5 4' : undefined" />
            <path v-for="(m, j) in l.marks" :key="j" :d="m" class="mark" />
            <circle v-for="(c, j) in l.circles" :key="`c${j}`" :cx="c.x" :cy="c.y" r="4" class="ring" />
          </g>
          <g
            v-for="t in model.tables"
            :key="t.name"
            class="table"
            :class="{ on: selTable?.name === t.name, nopk: !pkOf(t).length }"
            :transform="`translate(${pos[t.name]?.x ?? 0},${pos[t.name]?.y ?? 0})`"
          >
            <rect :width="BOX_W" :height="boxHeight(t)" rx="6" class="body" />
            <rect :width="BOX_W" :height="HEAD_H" rx="6" class="head" @pointerdown="startDrag($event, t.name)" />
            <text x="10" y="19" class="title" @pointerdown="startDrag($event, t.name)">{{ t.name }}</text>
            <g
              v-for="(c, i) in t.columns"
              :key="c.name"
              class="col"
              :class="{ from: linkFrom?.table === t.name && linkFrom.column === c.name }"
              :transform="`translate(0,${HEAD_H + 3 + i * ROW_H})`"
              @click.stop="clickColumn(t.name, c.name)"
            >
              <rect :width="BOX_W" :height="ROW_H" class="row" />
              <text x="8" y="15" class="key">{{ isPk(t.name, c.name) ? 'PK' : isFk(t.name, c.name) ? 'FK' : '' }}</text>
              <text x="34" y="15" :class="{ strong: isPk(t.name, c.name) }">
                {{ c.name }}{{ c.notNull || isPk(t.name, c.name) ? '' : '?' }}
              </text>
              <text :x="BOX_W - 8" y="15" class="type">{{ c.type }}</text>
            </g>
          </g>
        </svg>
        <p v-if="!model.tables.length" class="empty">
          왼쪽에 DBML 을 쓰거나, 위에서 파일을 열거나, <b>DB 에서 가져오기</b> 를 눌러요.
        </p>
      </div>

      <aside class="props">
        <template v-if="selTable">
          <h3>표</h3>
          <label
            >이름 <input :value="selTable.name" @change="renameTable(($event.target as HTMLInputElement).value)"
          /></label>
          <table class="cols">
            <thead>
              <tr>
                <th>열</th>
                <th>타입</th>
                <th title="기본 키">PK</th>
                <th title="not null">NN</th>
                <th title="unique">UQ</th>
                <th title="자동 증가 (increment)">AI</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in selTable.columns" :key="c.name">
                <td>
                  <input
                    :value="c.name"
                    @change="setColumn(c.name, { name: ($event.target as HTMLInputElement).value.trim() || c.name })"
                  />
                </td>
                <td>
                  <input
                    :value="c.type"
                    list="erd-types"
                    @change="setColumn(c.name, { type: ($event.target as HTMLInputElement).value.trim() || c.type })"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    :checked="isPk(selTable.name, c.name)"
                    :aria-label="`${c.name} PK`"
                    @change="setColumn(c.name, { pk: ($event.target as HTMLInputElement).checked })"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    :checked="c.notNull || isPk(selTable.name, c.name)"
                    :aria-label="`${c.name} not null`"
                    @change="setColumn(c.name, { notNull: ($event.target as HTMLInputElement).checked })"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    :checked="c.unique"
                    :aria-label="`${c.name} unique`"
                    @change="setColumn(c.name, { unique: ($event.target as HTMLInputElement).checked })"
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    :checked="c.increment"
                    :aria-label="`${c.name} 자동 증가`"
                    @change="setColumn(c.name, { increment: ($event.target as HTMLInputElement).checked })"
                  />
                </td>
                <td><button class="x" :aria-label="`${c.name} 열 지우기`" @click="deleteColumn(c.name)">×</button></td>
              </tr>
            </tbody>
          </table>
          <div class="add">
            <input v-model="newCol.name" placeholder="열 이름" aria-label="새 열 이름" @keydown.enter="addColumn" />
            <input v-model="newCol.type" list="erd-types" aria-label="새 열 타입" />
            <label><input v-model="newCol.pk" type="checkbox" /> PK</label>
            <label><input v-model="newCol.notNull" type="checkbox" /> NN</label>
            <button @click="addColumn">+ 열</button>
          </div>
          <button class="danger" @click="deleteTable">표 지우기</button>
          <datalist id="erd-types">
            <option v-for="t in TYPES" :key="t" :value="t" />
          </datalist>
        </template>
        <template v-else-if="selRef">
          <h3>관계</h3>
          <p class="desc">{{ describeRef(model, selRef) }}</p>
          <label>
            종류
            <select
              :value="selRef.kind"
              @change="setRef({ kind: ($event.target as HTMLSelectElement).value as RefKind })"
            >
              <option v-for="k in KINDS" :key="k.id" :value="k.id">{{ k.label }}</option>
            </select>
          </label>
          <label>
            지울 때
            <select
              :value="selRef.onDelete ?? ''"
              @change="setRef({ onDelete: ($event.target as HTMLSelectElement).value || undefined })"
            >
              <option value="">막기 (기본)</option>
              <option value="cascade">같이 지우기 (cascade)</option>
              <option value="set null">비우기 (set null)</option>
            </select>
          </label>
          <button class="danger" @click="deleteRef">관계 지우기</button>
        </template>
        <template v-else>
          <h3>읽는 법</h3>
          <ul class="legend">
            <li><b>PK</b> 기본 키 · <b>FK</b> 외래 키 · 이름 뒤 <b>?</b> 는 비어도 됨</li>
            <li>까마귀발 쪽이 <b>여럿 (N)</b>, 막대 쪽이 <b>하나 (1)</b></li>
            <li>막대 둘 <b>||</b> 필수 · 동그라미 <b>o</b> 선택</li>
            <li>실선: FK 가 PK 의 일부 (식별) · 점선: 비식별</li>
          </ul>
          <p class="desc">표를 누르면 열을 고치고, 선을 누르면 관계를 고쳐요. 머리를 끌면 옮겨져요.</p>
        </template>
      </aside>
    </div>

    <footer>
      <nav>
        <button :class="{ on: bottom === 'check' }" @click="bottom = 'check'">
          검사 {{ errorCount ? `오류 ${errorCount}` : ''
          }}{{ findings.length - errorCount ? ` 경고 ${findings.length - errorCount}` : '' }}
        </button>
        <button :class="{ on: bottom === 'sql' }" @click="showSql">SQL</button>
        <span class="sep" />
        <button :disabled="busy" title="erd check" @click="check">검사 실행</button>
      </nav>
      <div v-if="bottom === 'check'" class="panel">
        <p v-if="!findings.length" class="ok">
          문제 없음 · 표 {{ model.tables.length }}개 · 관계 {{ model.refs.length }}개
        </p>
        <ul v-else class="findings">
          <li v-for="(f, i) in findings" :key="i" :class="f.level">
            <b>{{ f.level === 'error' ? '오류' : '경고' }}</b> {{ f.line ? `${f.line}줄` : '' }} {{ f.message }}
          </li>
        </ul>
      </div>
      <div v-else class="panel sql">
        <pre>{{ sqlOut || '글에 오류가 있어 SQL 을 만들 수 없어요.' }}</pre>
        <div class="sql-actions">
          <input v-model="sqlTarget" placeholder="~/erd/V1__이름.sql" aria-label="SQL 파일 경로" />
          <button :disabled="busy || !!errorCount" title="erd sql 파일 > 파일.sql" @click="saveSql">
            SQL 파일로 저장
          </button>
          <label><input v-model="replace" type="checkbox" /> 같은 이름 연습 표 지우고 다시</label>
          <button :disabled="busy || !!errorCount" class="primary" title="erd apply" @click="apply">DB 에 적용</button>
        </div>
      </div>
      <p v-if="lastCommand" class="cli">
        <code>{{ lastCommand }}</code>
        <span v-if="lastOutput">{{ lastOutput.split('\n').slice(-3).join(' · ') }}</span>
      </p>
    </footer>
  </div>
</template>

<style scoped>
.erd {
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
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
  background: #f3f9fd;
}
.logo {
  font-size: 15px;
  margin-right: 4px;
}
.path {
  flex: 1;
  min-width: 160px;
  font-family: var(--mono);
}
.small {
  width: 110px;
}
.sep {
  width: 1px;
  height: 20px;
  background: var(--line);
}
input,
select,
button {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
}
button {
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button.on,
button.primary {
  border-color: #111418;
  background: #111418;
  color: #fff;
}
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible {
  outline: 2px solid #2f8fd0;
}
.banner {
  margin: 0;
  padding: 6px 12px;
  background: #e4f2fb;
  font-weight: 600;
}
.main {
  display: grid;
  grid-template-columns: minmax(220px, 30%) minmax(0, 1fr) 270px;
  flex: 1;
  min-height: 0;
}
.src {
  resize: none;
  border: 0;
  border-right: 1px solid var(--line);
  border-radius: 0;
  padding: 10px;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.5;
  background: #fbfdff;
}
.canvas {
  position: relative;
  overflow: auto;
  background-color: #fff;
  background-image: radial-gradient(#d7e6f0 1px, transparent 1px);
  background-size: 16px 16px;
}
.empty {
  position: absolute;
  top: 40%;
  left: 0;
  right: 0;
  text-align: center;
  color: var(--muted);
}
.table .body {
  fill: #fff;
  stroke: #111418;
}
.table.on .body {
  stroke: #2f8fd0;
  stroke-width: 2;
}
.table.nopk .head {
  fill: #5a6570;
}
.table .head {
  fill: #111418;
  cursor: grab;
}
.table .title {
  fill: #fff;
  font-weight: 700;
  font-size: 13px;
  cursor: grab;
  user-select: none;
}
.col {
  cursor: pointer;
}
.col .row {
  fill: transparent;
}
.col:hover .row,
.linking .col:hover .row {
  fill: #e4f2fb;
}
.col.from .row {
  fill: #8fcdf0;
}
.col text {
  font-size: 12px;
  fill: #111418;
  user-select: none;
}
.col .key {
  font-size: 10px;
  font-weight: 700;
  fill: #2f8fd0;
}
.col .strong {
  font-weight: 700;
}
.col .type {
  text-anchor: end;
  fill: #5a6570;
  font-family: var(--mono);
  font-size: 11px;
}
.rel {
  cursor: pointer;
}
.rel .hit {
  stroke: transparent;
  stroke-width: 10;
  fill: none;
}
.rel .line,
.rel .mark {
  stroke: #111418;
  stroke-width: 1.4;
  fill: none;
}
.rel .ring {
  fill: #fff;
  stroke: #111418;
  stroke-width: 1.4;
}
.rel.on .line,
.rel.on .mark,
.rel.on .ring {
  stroke: #2f8fd0;
  stroke-width: 2.2;
}
.props {
  overflow-y: auto;
  padding: 0 10px 10px;
  border-left: 1px solid var(--line);
}
.props h3 {
  margin: 10px 0 6px;
  font-size: 13px;
}
.props label {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
.props label input,
.props label select {
  flex: 1;
  min-width: 0;
}
.cols {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 6px;
}
.cols th {
  color: var(--muted);
  font-weight: 600;
  font-size: 11px;
  text-align: left;
}
.cols td {
  padding: 1px;
}
.cols td input:not([type='checkbox']) {
  width: 100%;
  padding: 2px 4px;
  font-size: 12px;
}
.cols td:nth-child(2) input {
  font-family: var(--mono);
}
.x {
  padding: 0 6px;
}
.add {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  margin-bottom: 10px;
}
.add input:not([type='checkbox']) {
  width: 92px;
  padding: 2px 4px;
}
.add label {
  margin: 0;
}
.danger {
  border-color: #111418;
}
.desc {
  color: var(--muted);
  line-height: 1.5;
}
.legend {
  margin: 0;
  padding-left: 16px;
  line-height: 1.7;
}
footer {
  border-top: 1px solid var(--line);
}
footer nav {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 10px 0;
}
.panel {
  max-height: 132px;
  overflow-y: auto;
  padding: 6px 12px;
}
.ok {
  margin: 0;
  font-weight: 600;
}
.findings {
  margin: 0;
  padding: 0;
  list-style: none;
  line-height: 1.6;
}
.findings .warn b {
  color: #5a6570;
}
.findings .error b {
  color: #111418;
  text-decoration: underline;
}
.sql pre {
  margin: 0 0 6px;
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
.sql-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.sql-actions input:not([type='checkbox']) {
  width: 220px;
  font-family: var(--mono);
}
.cli {
  margin: 0;
  padding: 4px 12px 6px;
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cli code {
  margin-right: 8px;
  padding: 0 4px;
  border-radius: 4px;
  background: #e4f2fb;
  color: #111418;
  font-family: var(--mono);
}
</style>
