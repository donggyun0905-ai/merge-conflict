<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { errorText } from '../../mongo/engine'
import type { FindOptions, IndexDef, Mongo } from '../../mongo/engine'
import { withMongo } from '../../mongo/shell'
import { ObjectId, inspect, inspectLine, isPlainObject } from '../../mongo/values'
import type { Doc } from '../../mongo/values'
import type { Workspace } from '../../terminal/workspace'

/**
 * The collection explorer, laid out the way GUI clients such as MongoDB Compass do it: pick a
 * collection on the left, then work in three tabs. Documents (query bar, edit, insert, explain),
 * Aggregations (a stage-by-stage pipeline builder with previews) and Indexes.
 * Every action is the same call the shell makes, and the mongosh line for it is shown underneath.
 */

const props = defineProps<{ ws: Workspace; active: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const PAGE = 20

interface CollRow {
  name: string
  docs: number
}
const tree = ref<{ db: string; colls: CollRow[] }[]>([])
const at = ref<{ db: string; coll: string } | null>(null)
const tab = ref<'docs' | 'agg' | 'idx'>('docs')
const error = ref('')
const shellLine = ref('')

const ident = (c: string) => (/^[A-Za-z_]\w*$/.test(c) ? `db.${c}` : `db.getCollection('${c}')`)
const collExpr = computed(() => (at.value ? ident(at.value.coll) : 'db'))

/** Run something against the server; errors land in the message bar. */
async function server<T>(fn: (m: Mongo) => T): Promise<T | undefined> {
  error.value = ''
  try {
    return await withMongo(props.ws.disk, fn)
  } catch (e) {
    error.value = errorText(e)
    return undefined
  }
}

/** A write: run it, tell the game, refresh what is on screen. */
async function write(line: string, fn: (m: Mongo) => unknown): Promise<boolean> {
  shellLine.value = line
  const ok = (await server((m) => (fn(m), true))) === true
  if (!ok) return false
  props.ws.onCommand?.(line, 'mongo')
  await props.ws.afterChange()
  emit('changed')
  await refreshTree()
  return true
}

async function refreshTree() {
  const t = await server((m) =>
    m.databases().map((db) => ({
      db,
      colls: m.collections(db).map((name) => ({ name, docs: m.docs(db, name).length })),
    })),
  )
  if (t) tree.value = t
  if (at.value && !t?.some((d) => d.db === at.value!.db && d.colls.some((c) => c.name === at.value!.coll)))
    at.value = null
}

async function choose(db: string, coll: string) {
  at.value = { db, coll }
  Object.assign(query, { filter: '', projection: '', sort: '', skip: '', limit: '' })
  stages.value = [{ id: ++stageId, op: '$match', body: '{ }', on: true }]
  aggResult.value = null
  explain.value = null
  await find()
  await loadIndexes()
}

// ---- documents ----

const query = reactive({ filter: '', projection: '', sort: '', skip: '', limit: '' })
const showOptions = ref(false)
const docs = ref<Doc[]>([])
const page = ref(0)
const total = ref(0)
const explain = ref<Doc | null>(null)

const pageDocs = computed(() => docs.value.slice(page.value * PAGE, page.value * PAGE + PAGE))

/** The query bar as find() options, parsed with the shell's own parser. */
function options(m: Mongo): FindOptions {
  const asDoc = (text: string, what: string): Doc | undefined => {
    const v = m.value(text, null)
    if (v === null) return undefined
    if (!isPlainObject(v)) throw new Error(`${what} 칸에는 { ... } 문서를 넣어 주세요`)
    return v
  }
  const num = (text: string) => (text.trim() ? Math.max(0, Math.floor(Number(text)) || 0) : undefined)
  return {
    filter: asDoc(query.filter, '필터'),
    projection: asDoc(query.projection, '프로젝션'),
    sort: asDoc(query.sort, '정렬'),
    skip: num(query.skip),
    limit: num(query.limit),
  }
}

function findLine(q: FindOptions, explainIt = false) {
  let s = `${collExpr.value}.find(${inspectLine(q.filter ?? {})}${q.projection ? `, ${inspectLine(q.projection)}` : ''})`
  if (q.sort) s += `.sort(${inspectLine(q.sort)})`
  if (q.skip) s += `.skip(${q.skip})`
  if (q.limit) s += `.limit(${q.limit})`
  return explainIt ? `${s}.explain('executionStats')` : s
}

async function find() {
  const c = at.value
  if (!c) return
  explain.value = null
  const out = await server((m) => {
    const q = options(m)
    return { q, docs: m.findDocs(c.db, c.coll, q), total: m.docs(c.db, c.coll).length }
  })
  if (!out) return
  docs.value = out.docs
  total.value = out.total
  page.value = 0
  shellLine.value = findLine(out.q)
}

async function runExplain() {
  const c = at.value
  if (!c) return
  const out = await server((m) => {
    const q = options(m)
    return { q, plan: m.explainFind(c.db, c.coll, q) }
  })
  if (!out) return
  explain.value = out.plan
  shellLine.value = findLine(out.q, true)
}

function reset() {
  Object.assign(query, { filter: '', projection: '', sort: '', skip: '', limit: '' })
  void find()
}

/** The plan as a list of stages, innermost last (what Compass draws as a tree). */
const planStages = computed(() => {
  const out: { stage: string; note: string }[] = []
  let p = (explain.value?.queryPlanner as Doc | undefined)?.winningPlan as Doc | undefined
  while (p) {
    const note =
      p.stage === 'IXSCAN'
        ? `인덱스 ${String(p.indexName)} ${inspectLine(p.keyPattern)}`
        : p.stage === 'COLLSCAN'
          ? '컬렉션의 문서를 처음부터 끝까지 읽음'
          : p.stage === 'SORT'
            ? `메모리에서 정렬 ${inspectLine(p.sortPattern)}`
            : p.stage === 'LIMIT'
              ? `${String(p.limitAmount)}개까지`
              : '인덱스가 가리킨 문서를 가져옴'
    out.push({ stage: String(p.stage), note })
    p = p.inputStage as Doc | undefined
  }
  return out
})
const stats = computed(() => explain.value?.executionStats as Doc | undefined)
const usedIndex = computed(() => planStages.value.find((s) => s.stage === 'IXSCAN'))

// editing one document
const editing = ref<number | null>(null)
const editText = ref('')
const deleting = ref<number | null>(null)

function startEdit(i: number) {
  editing.value = i
  deleting.value = null
  editText.value = inspect(pageDocs.value[i])
}

async function saveEdit(i: number) {
  const c = at.value
  const before = pageDocs.value[i]
  if (!c || !before) return
  let line = ''
  const ok = await write(`${collExpr.value}.replaceOne({ _id: ${inspectLine(before._id)} }, …)`, (m) => {
    const next = m.value(editText.value)
    if (!isPlainObject(next)) throw new Error('문서는 { ... } 모양이어야 해요')
    const { _id, ...rest } = next
    if (_id !== undefined && inspectLine(_id) !== inspectLine(before._id))
      throw new Error('_id 는 바꿀 수 없어요 (MongoDB 도 같아요). 새 _id 로 쓰려면 복제하세요')
    line = `${collExpr.value}.replaceOne({ _id: ${inspectLine(before._id)} }, ${inspectLine(rest)})`
    m.callColl(c.db, c.coll, 'replaceOne', [{ _id: before._id }, rest])
  })
  if (ok) {
    shellLine.value = line
    editing.value = null
    await reload()
  }
}

async function removeDoc(i: number) {
  const c = at.value
  const d = pageDocs.value[i]
  if (!c || !d) return
  const line = `${collExpr.value}.deleteOne({ _id: ${inspectLine(d._id)} })`
  if (await write(line, (m) => m.callColl(c.db, c.coll, 'deleteOne', [{ _id: d._id }]))) {
    deleting.value = null
    await reload()
  }
}

/** Re-run the current query (keeping the last write on the mongosh line), staying on the same page if it still exists. */
async function reload() {
  const p = page.value
  const line = shellLine.value
  await find()
  shellLine.value = line
  page.value = Math.min(p, Math.max(0, Math.ceil(docs.value.length / PAGE) - 1))
  if (tab.value === 'idx') await loadIndexes()
}

// inserting
const inserting = ref(false)
const insertText = ref('')

function openInsert(from?: Doc) {
  inserting.value = true
  editing.value = null
  if (from) {
    const { _id, ...rest } = from
    void _id
    insertText.value = inspect(rest)
  } else insertText.value = '{\n  \n}'
}

async function insert() {
  const c = at.value
  if (!c) return
  let line = ''
  const ok = await write(`${collExpr.value}.insertOne(…)`, (m) => {
    const v = m.value(insertText.value)
    if (Array.isArray(v)) {
      line = `${collExpr.value}.insertMany(${inspectLine(v)})`
      m.callColl(c.db, c.coll, 'insertMany', [v])
    } else {
      line = `${collExpr.value}.insertOne(${inspectLine(v)})`
      m.callColl(c.db, c.coll, 'insertOne', [v])
    }
  })
  if (ok) {
    shellLine.value = line
    inserting.value = false
    await reload()
    page.value = Math.max(0, Math.ceil(docs.value.length / PAGE) - 1)
  }
}

// ---- aggregations ----

const OPS = [
  '$match',
  '$group',
  '$sort',
  '$project',
  '$limit',
  '$skip',
  '$unwind',
  '$lookup',
  '$count',
  '$addFields',
  '$out',
]
const TEMPLATES: Record<string, string> = {
  $match: '{ status: "paid" }',
  $group: '{ _id: "$status", n: { $sum: 1 } }',
  $sort: '{ n: -1 }',
  $project: '{ _id: 0, name: 1 }',
  $limit: '10',
  $skip: '10',
  $unwind: '"$items"',
  $lookup: '{ from: "users", localField: "userId", foreignField: "_id", as: "user" }',
  $count: '"total"',
  $addFields: '{ total: { $multiply: ["$price", "$qty"] } }',
  $out: '"report"',
}
interface Stage {
  id: number
  op: string
  body: string
  on: boolean
}
let stageId = 0
const stages = ref<Stage[]>([{ id: ++stageId, op: '$match', body: '{ }', on: true }])
const previews = ref<Record<number, { n: number; sample: string[] } | { error: string }>>({})
const aggResult = ref<Doc[] | null>(null)

function addStage() {
  stages.value.push({ id: ++stageId, op: '$group', body: TEMPLATES.$group!, on: true })
  void preview()
}
function removeStage(i: number) {
  stages.value.splice(i, 1)
  void preview()
}
function moveStage(i: number, by: number) {
  const j = i + by
  if (j < 0 || j >= stages.value.length) return
  const [s] = stages.value.splice(i, 1)
  stages.value.splice(j, 0, s!)
  void preview()
}
function changeOp(s: Stage) {
  s.body = TEMPLATES[s.op] ?? '{ }'
  void preview()
}

/** The enabled stages as a real pipeline. */
function pipeline(m: Mongo, upTo = Infinity): Doc[] {
  return stages.value.filter((s, i) => s.on && i <= upTo).map((s) => ({ [s.op]: m.value(s.body, {}) }))
}

const aggLine = computed(() => {
  const body = stages.value.filter((s) => s.on).map((s) => `{ ${s.op}: ${s.body.replace(/\s+/g, ' ').trim() || '{}'} }`)
  return `${collExpr.value}.aggregate([ ${body.join(', ')} ])`
})

/** What comes out of each stage: a count and the first few documents. $out is not previewed. */
async function preview() {
  const c = at.value
  if (!c) return
  const out = await withMongo(props.ws.disk, (m) => {
    const res: Record<number, { n: number; sample: string[] } | { error: string }> = {}
    stages.value.forEach((s, i) => {
      if (!s.on) return
      if (s.op === '$out') {
        res[s.id] = { n: -1, sample: [] }
        return
      }
      try {
        const docs = m.callColl(c.db, c.coll, 'aggregate', [pipeline(m, i).filter((x) => !('$out' in x))]) as Doc[]
        res[s.id] = { n: docs.length, sample: docs.slice(0, 3).map(inspectLine) }
      } catch (e) {
        res[s.id] = { error: errorText(e) }
      }
    })
    return res
  })
  previews.value = out
}

async function runAggregate() {
  const c = at.value
  if (!c) return
  let result: Doc[] = []
  const writes = stages.value.some((s) => s.on && s.op === '$out')
  const go = (m: Mongo) => {
    const r = m.callColl(c.db, c.coll, 'aggregate', [pipeline(m)])
    result = Array.isArray(r) ? (r as Doc[]) : []
  }
  if (writes) {
    if (!(await write(aggLine.value, go))) return
  } else {
    shellLine.value = aggLine.value
    if ((await server((m) => (go(m), true))) !== true) return
    props.ws.onCommand?.(aggLine.value, 'mongo')
  }
  aggResult.value = result
}

// ---- indexes ----

const indexes = ref<IndexDef[]>([])
const fresh = reactive({ fields: [{ name: '', dir: 1 as 1 | -1 }], unique: false })
const dropping = ref<string | null>(null)

async function loadIndexes() {
  const c = at.value
  if (!c) return
  const out = await server((m) => m.indexes(c.db, c.coll))
  if (out) indexes.value = out
}

async function createIndex() {
  const c = at.value
  const fields = fresh.fields.filter((f) => f.name.trim())
  if (!c || !fields.length) return
  const keys = Object.fromEntries(fields.map((f) => [f.name.trim(), f.dir]))
  const opts = fresh.unique ? { unique: true } : undefined
  const line = `${collExpr.value}.createIndex(${inspectLine(keys)}${opts ? `, ${inspectLine(opts)}` : ''})`
  if (await write(line, (m) => m.callColl(c.db, c.coll, 'createIndex', opts ? [keys, opts] : [keys]))) {
    Object.assign(fresh, { fields: [{ name: '', dir: 1 }], unique: false })
    await loadIndexes()
  }
}

async function dropIndex(name: string) {
  const c = at.value
  if (!c) return
  if (await write(`${collExpr.value}.dropIndex('${name}')`, (m) => m.callColl(c.db, c.coll, 'dropIndex', [name]))) {
    dropping.value = null
    await loadIndexes()
  }
}

// ---- display ----

/** One field of a document, the way Compass lists them: name, value, a type hint. */
function fields(d: Doc) {
  return Object.entries(d).map(([k, v]) => ({
    k,
    v: inspectLine(v),
    t:
      v === null
        ? 'null'
        : Array.isArray(v)
          ? 'array'
          : v instanceof Date
            ? 'date'
            : v instanceof ObjectId
              ? 'oid'
              : typeof v,
  }))
}

watch(tab, (t) => {
  if (t === 'agg') void preview()
  if (t === 'idx') void loadIndexes()
})
watch(
  () => props.active,
  (on) => {
    if (on) void refreshTree().then(() => (at.value ? reload() : undefined))
  },
)
onMounted(async () => {
  await refreshTree()
  const first = tree.value.find((d) => d.colls.length)
  if (first) await choose(first.db, first.colls[0]!.name)
})
defineExpose({ choose, find, refreshTree })
</script>

<template>
  <div class="explorer">
    <nav class="side" aria-label="데이터베이스와 컬렉션">
      <p v-if="!tree.length" class="empty">데이터베이스가 없어요. mongosh 탭에서 insertOne 으로 문서를 넣어 보세요.</p>
      <div v-for="d in tree" :key="d.db" class="db">
        <p class="db-name">{{ d.db }}</p>
        <button
          v-for="c in d.colls"
          :key="c.name"
          :class="['coll', { on: at?.db === d.db && at?.coll === c.name }]"
          @click="choose(d.db, c.name)"
        >
          <span>{{ c.name }}</span>
          <span class="count">{{ c.docs }}</span>
        </button>
      </div>
    </nav>

    <section v-if="!at" class="main empty">왼쪽에서 컬렉션을 고르세요.</section>
    <section v-else class="main">
      <header class="ns">
        <strong>{{ at.db }}.{{ at.coll }}</strong>
        <div class="tabs" role="tablist">
          <button role="tab" :aria-selected="tab === 'docs'" @click="tab = 'docs'">문서</button>
          <button role="tab" :aria-selected="tab === 'agg'" @click="tab = 'agg'">집계</button>
          <button role="tab" :aria-selected="tab === 'idx'" @click="tab = 'idx'">인덱스</button>
        </div>
      </header>

      <!-- documents -->
      <div v-if="tab === 'docs'" class="pane">
        <form class="querybar" @submit.prevent="find">
          <div class="row">
            <label for="mongo-filter">필터</label>
            <input id="mongo-filter" v-model="query.filter" placeholder="{ status: 'paid' }" spellcheck="false" />
            <button type="button" class="link" :aria-expanded="showOptions" @click="showOptions = !showOptions">
              옵션
            </button>
            <button type="button" @click="reset">초기화</button>
            <button type="button" @click="runExplain">Explain</button>
            <button type="submit" class="primary">찾기</button>
          </div>
          <div v-if="showOptions" class="row opts">
            <label for="mongo-project">프로젝션</label>
            <input id="mongo-project" v-model="query.projection" placeholder="{ name: 1 }" spellcheck="false" />
            <label for="mongo-sort">정렬</label>
            <input id="mongo-sort" v-model="query.sort" placeholder="{ createdAt: -1 }" spellcheck="false" />
            <label for="mongo-skip">건너뛰기</label>
            <input id="mongo-skip" v-model="query.skip" class="num" inputmode="numeric" placeholder="0" />
            <label for="mongo-limit">최대</label>
            <input id="mongo-limit" v-model="query.limit" class="num" inputmode="numeric" placeholder="0" />
          </div>
        </form>

        <div v-if="explain" class="explain" aria-label="실행 계획">
          <div class="explain-head">
            <strong>실행 계획</strong>
            <button class="link" @click="explain = null">닫기</button>
          </div>
          <dl class="summary">
            <div>
              <dt>돌려준 문서</dt>
              <dd>{{ stats?.nReturned }}</dd>
            </div>
            <div>
              <dt>살펴본 인덱스 키</dt>
              <dd>{{ stats?.totalKeysExamined }}</dd>
            </div>
            <div>
              <dt>살펴본 문서</dt>
              <dd>{{ stats?.totalDocsExamined }}</dd>
            </div>
          </dl>
          <p v-if="usedIndex" class="verdict">인덱스를 썼어요: {{ usedIndex.note }}</p>
          <p v-else class="verdict warn">
            인덱스 없이 컬렉션 전체를 읽었어요 (COLLSCAN). 필터의 필드로 인덱스를 만들면 살펴볼 문서가 줄어요.
          </p>
          <ol class="stages">
            <li v-for="s in planStages" :key="s.stage + s.note">
              <code>{{ s.stage }}</code> <span>{{ s.note }}</span>
            </li>
          </ol>
        </div>

        <div class="doc-bar">
          <button @click="openInsert()">+ 문서 추가</button>
          <span class="muted">
            {{ docs.length ? `${page * PAGE + 1}–${Math.min(docs.length, (page + 1) * PAGE)}` : 0 }} / 결과
            {{ docs.length }}개 (컬렉션 {{ total }}개)
          </span>
          <span class="pager">
            <button :disabled="page === 0" aria-label="이전 쪽" @click="page--">‹</button>
            <button :disabled="(page + 1) * PAGE >= docs.length" aria-label="다음 쪽" @click="page++">›</button>
          </span>
        </div>

        <form v-if="inserting" class="editor" @submit.prevent="insert">
          <p class="muted">문서 하나는 { ... }, 여러 개는 [ { ... }, { ... } ]. _id 를 빼면 ObjectId 가 붙어요.</p>
          <textarea v-model="insertText" aria-label="넣을 문서" spellcheck="false" rows="6" />
          <div class="actions">
            <button type="button" @click="inserting = false">취소</button>
            <button type="submit" class="primary">넣기</button>
          </div>
        </form>

        <ul class="docs">
          <li v-for="(d, i) in pageDocs" :key="inspectLine(d._id) + i" class="doc">
            <template v-if="editing === i">
              <textarea
                v-model="editText"
                aria-label="문서 고치기"
                spellcheck="false"
                :rows="Math.min(16, editText.split('\n').length + 1)"
              />
              <div class="actions">
                <button @click="editing = null">취소</button>
                <button class="primary" @click="saveEdit(i)">바꾸기</button>
              </div>
            </template>
            <template v-else>
              <dl>
                <div v-for="f in fields(d)" :key="f.k">
                  <dt>{{ f.k }}</dt>
                  <dd :class="f.t" :title="f.v">{{ f.v }}</dd>
                </div>
              </dl>
              <div class="doc-acts">
                <button @click="startEdit(i)">수정</button>
                <button @click="openInsert(d)">복제</button>
                <button v-if="deleting !== i" @click="deleting = i">삭제</button>
                <span v-else class="confirm">
                  지울까요?
                  <button class="danger" @click="removeDoc(i)">삭제</button>
                  <button @click="deleting = null">취소</button>
                </span>
              </div>
            </template>
          </li>
        </ul>
        <p v-if="!docs.length" class="empty">맞는 문서가 없어요.</p>
      </div>

      <!-- aggregations -->
      <div v-else-if="tab === 'agg'" class="pane">
        <ol class="pipeline">
          <li v-for="(s, i) in stages" :key="s.id" :class="['stage', { off: !s.on }]">
            <div class="stage-head">
              <span class="muted">{{ i + 1 }}</span>
              <select v-model="s.op" aria-label="단계 연산자" @change="changeOp(s)">
                <option v-for="o in OPS" :key="o" :value="o">{{ o }}</option>
              </select>
              <label class="toggle"><input v-model="s.on" type="checkbox" @change="preview" /> 켜기</label>
              <span class="grow" />
              <button aria-label="위로" :disabled="i === 0" @click="moveStage(i, -1)">↑</button>
              <button aria-label="아래로" :disabled="i === stages.length - 1" @click="moveStage(i, 1)">↓</button>
              <button aria-label="단계 지우기" @click="removeStage(i)">×</button>
            </div>
            <div class="stage-body">
              <textarea v-model="s.body" :aria-label="`${s.op} 내용`" spellcheck="false" rows="3" @change="preview" />
              <div class="preview" aria-live="polite">
                <template v-if="!s.on"><span class="muted">꺼진 단계</span></template>
                <template v-else-if="previews[s.id] && 'error' in previews[s.id]!">
                  <span class="bad">{{ (previews[s.id] as { error: string }).error }}</span>
                </template>
                <template v-else-if="previews[s.id] && (previews[s.id] as { n: number }).n < 0">
                  <span class="muted">실행하면 결과를 이 컬렉션에 씁니다</span>
                </template>
                <template v-else-if="previews[s.id]">
                  <span class="muted">이 단계 뒤 문서 {{ (previews[s.id] as { n: number }).n }}개</span>
                  <code v-for="(x, j) in (previews[s.id] as { sample: string[] }).sample" :key="j">{{ x }}</code>
                </template>
              </div>
            </div>
          </li>
        </ol>
        <div class="actions left">
          <button @click="addStage">+ 단계 추가</button>
          <button class="primary" @click="runAggregate">실행</button>
        </div>
        <div v-if="aggResult" class="agg-result">
          <p class="muted">결과 {{ aggResult.length }}개</p>
          <code v-for="(d, i) in aggResult.slice(0, 50)" :key="i">{{ inspectLine(d) }}</code>
        </div>
      </div>

      <!-- indexes -->
      <div v-else class="pane">
        <table class="idx">
          <thead>
            <tr>
              <th>이름</th>
              <th>키</th>
              <th>속성</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="ix in indexes" :key="ix.name">
              <td class="mono">{{ ix.name }}</td>
              <td class="mono">{{ inspectLine(Object.fromEntries(ix.key)) }}</td>
              <td>{{ ix.unique || ix.name === '_id_' ? 'UNIQUE' : '' }}</td>
              <td class="acts">
                <template v-if="ix.name !== '_id_'">
                  <button v-if="dropping !== ix.name" @click="dropping = ix.name">삭제</button>
                  <span v-else class="confirm">
                    <button class="danger" @click="dropIndex(ix.name)">삭제</button>
                    <button @click="dropping = null">취소</button>
                  </span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
        <form class="new-index" @submit.prevent="createIndex">
          <strong>인덱스 만들기</strong>
          <div v-for="(f, i) in fresh.fields" :key="i" class="row">
            <input v-model="f.name" placeholder="필드 (예: status)" :aria-label="`필드 ${i + 1}`" spellcheck="false" />
            <select v-model="f.dir" :aria-label="`필드 ${i + 1} 방향`">
              <option :value="1">1 (오름차순)</option>
              <option :value="-1">-1 (내림차순)</option>
            </select>
          </div>
          <div class="row">
            <button type="button" class="link" @click="fresh.fields.push({ name: '', dir: 1 })">
              + 필드 더 (복합 인덱스)
            </button>
            <label class="toggle"><input v-model="fresh.unique" type="checkbox" /> unique</label>
            <span class="grow" />
            <button type="submit" class="primary">만들기</button>
          </div>
        </form>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <footer class="shell-line" aria-label="같은 일을 하는 mongosh 명령">
        <span>mongosh 로는</span>
        <code>{{ tab === 'agg' ? aggLine : shellLine || `${collExpr}.find({})` }}</code>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.explorer {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
.side {
  overflow-y: auto;
  padding: 8px 0;
  border-right: 1px solid var(--line);
  background: #f3f9fd;
}
.db-name {
  margin: 8px 12px 2px;
  font-weight: 700;
}
.coll {
  display: flex;
  justify-content: space-between;
  width: 100%;
  padding: 4px 12px 4px 22px;
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.coll:hover {
  background: #e4f2fb;
}
.coll.on {
  background: #111418;
  color: #fff;
}
.count {
  font-family: var(--mono);
  font-size: 11px;
  opacity: 0.7;
}
.main {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto 1fr auto auto;
  min-height: 0;
}
.main.empty {
  display: block;
}
.ns {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 14px 0;
  border-bottom: 1px solid var(--line);
}
.ns strong {
  font-family: var(--mono);
}
.tabs {
  display: flex;
}
.tabs button {
  padding: 8px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: none;
}
.tabs button[aria-selected='true'] {
  border-bottom-color: #2f8fd0;
  font-weight: 700;
}
.pane {
  min-width: 0;
  overflow-y: auto;
  min-height: 0;
  padding: 10px 14px;
}
input,
select,
textarea {
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
  background: #fff;
}
textarea {
  width: 100%;
  font-family: var(--mono);
  font-size: 12px;
  resize: vertical;
}
button {
  padding: 5px 10px;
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
button.danger {
  border-color: #111418;
}
button.link {
  border: 0;
  padding: 0 4px;
  background: none;
  color: #1d6fa5;
  text-decoration: underline;
}
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
button:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: 1px;
}
.querybar {
  display: grid;
  gap: 6px;
  margin-bottom: 10px;
}
.row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.querybar input {
  flex: 1;
  min-width: 0;
  font-family: var(--mono);
}
.querybar input.num {
  flex: 0 0 60px;
}
.querybar label {
  color: var(--muted);
  font-size: 12px;
}
.opts {
  padding-left: 0;
}
.explain {
  margin-bottom: 10px;
  padding: 10px 12px;
  border: 1px solid #7cc4f0;
  border-radius: 8px;
  background: #f3f9fd;
}
.explain-head {
  display: flex;
  justify-content: space-between;
}
.summary {
  display: flex;
  gap: 24px;
  margin: 8px 0;
}
.summary dt {
  font-size: 11px;
  color: var(--muted);
}
.summary dd {
  margin: 0;
  font-family: var(--mono);
  font-size: 20px;
  font-weight: 700;
}
.verdict {
  margin: 0 0 6px;
}
.verdict.warn {
  padding-left: 8px;
  border-left: 3px solid #111418;
}
.stages {
  margin: 0;
  padding-left: 18px;
}
.stages code {
  font-weight: 700;
}
.doc-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.pager {
  margin-left: auto;
  display: flex;
  gap: 4px;
}
.muted {
  color: var(--muted);
  font-size: 12px;
}
.editor {
  margin-bottom: 10px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.editor p {
  margin: 0 0 6px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 6px;
}
.actions.left {
  justify-content: flex-start;
}
.docs {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.doc {
  position: relative;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.doc:hover {
  border-color: #7cc4f0;
}
.doc dl {
  margin: 0;
  font-family: var(--mono);
  font-size: 12px;
}
.doc dl div {
  display: flex;
  gap: 8px;
}
.doc dt {
  flex: none;
  font-weight: 700;
}
.doc dt::after {
  content: ':';
}
.doc dd {
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.doc dd.string {
  color: #1d6fa5;
}
.doc dd.oid,
.doc dd.date {
  color: #5d6b78;
}
.doc-acts {
  position: absolute;
  top: 6px;
  right: 8px;
  display: none;
  gap: 4px;
}
.doc:hover .doc-acts,
.doc:focus-within .doc-acts {
  display: flex;
}
.doc-acts button {
  padding: 2px 8px;
  font-size: 12px;
}
.confirm {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}
.pipeline {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  margin: 0 0 10px;
  padding: 0;
  list-style: none;
}
.stage {
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.stage.off {
  opacity: 0.55;
}
.stage-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--line);
  background: #f3f9fd;
  border-radius: 8px 8px 0 0;
}
.stage-head select {
  font-family: var(--mono);
  font-weight: 700;
}
.stage-head button {
  padding: 1px 7px;
}
.grow {
  flex: 1;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}
.stage-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
  padding: 8px;
}
.preview,
.agg-result {
  display: grid;
  align-content: start;
  gap: 3px;
  min-width: 0;
}
.preview code,
.agg-result code {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 11px;
}
.bad {
  font-family: var(--mono);
  font-size: 12px;
  text-decoration: underline;
}
.idx {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 14px;
}
.idx th {
  padding: 4px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  font-size: 11px;
  color: var(--muted);
}
.idx td {
  padding: 6px 8px;
  border-bottom: 1px solid #eef3f7;
}
.mono {
  font-family: var(--mono);
}
.acts {
  text-align: right;
}
.new-index {
  display: grid;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.new-index input {
  flex: 1;
  font-family: var(--mono);
}
.empty {
  margin: 0;
  padding: 16px 12px;
  color: var(--muted);
}
.error {
  margin: 0;
  padding: 8px 14px;
  font-family: var(--mono);
  font-size: 12px;
  background: #e4f2fb;
  border-left: 3px solid #111418;
}
.shell-line {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 7px 14px;
  background: #0e1217;
  color: #6f8597;
  font-size: 11px;
}
.shell-line span {
  flex: none;
  white-space: nowrap;
}
.shell-line code {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #8fcdf0;
  font-family: var(--mono);
}
</style>
