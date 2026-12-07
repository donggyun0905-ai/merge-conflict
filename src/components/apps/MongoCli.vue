<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { newMongoSession } from '../../mongo/engine'
import { runMongoLine, withMongo } from '../../mongo/shell'
import type { Workspace } from '../../terminal/workspace'

/**
 * The Mongo shell: a mongosh prompt on the left, databases and collections on the right.
 * Same server as `mongosh --eval` in the terminal (the data lives on the workspace disk).
 */

const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const session = newMongoSession()

interface Line {
  id: number
  kind: 'in' | 'out' | 'note'
  text: string
  db?: string
}
interface CollRow {
  name: string
  docs: number
  indexes: string[]
}

const lines = ref<Line[]>([
  {
    id: 0,
    kind: 'note',
    text: 'mongosh 2 · MongoDB 7 (mongodb://127.0.0.1:27017) · help 로 명령 목록, ↑/↓ 로 이전 명령',
  },
])
const input = ref('')
const busy = ref(false)
const db = ref(session.db)
const tree = ref<{ db: string; colls: CollRow[] }[]>([])
const history: string[] = []
let historyAt = -1
let nextId = 1
const box = ref<HTMLInputElement | null>(null)
const log = ref<HTMLElement | null>(null)

const HELP = [
  'show dbs · show collections · use <DB>        데이터베이스 둘러보기',
  'db.<컬렉션>.insertOne({ ... }) · insertMany([ ... ])',
  'db.<컬렉션>.find({ 조건 }, { 필드: 1 }).sort({ 필드: -1 }).limit(10)',
  'db.<컬렉션>.findOne · countDocuments · distinct("필드")',
  'db.<컬렉션>.updateOne / updateMany({ 조건 }, { $set: { ... } }, { upsert: true })',
  'db.<컬렉션>.deleteOne / deleteMany({ 조건 }) · replaceOne',
  'db.<컬렉션>.aggregate([ { $match }, { $group }, { $sort }, { $lookup }, { $out } ])',
  'db.<컬렉션>.createIndex({ 필드: 1 }, { unique: true }) · getIndexes() · dropIndex("이름")',
  '  옵션: { sparse: true } · { expireAfterSeconds: 초 } (TTL) · { partialFilterExpression: { ... } }',
  'db.<컬렉션>.bulkWrite([ { insertOne: … }, { updateOne: … }, { deleteOne: … } ]) · findOneAndReplace · stats()',
  'db.createCollection("이름", { validator: { $jsonSchema: { required: [...], properties: { ... } } } })',
  'db.runCommand({ collMod: "이름", validator: { ... } }) · db.getCollectionInfos()     검증 규칙',
  'db.<컬렉션>.find({ ... }).explain("executionStats")     IXSCAN 인지 COLLSCAN 인지',
  'it    결과가 20개를 넘으면 다음 20개',
]

async function refresh() {
  tree.value = await withMongo(ws.disk, (m) => {
    const names = new Set([...m.databases(), session.db])
    return [...names].sort().map((d) => ({
      db: d,
      colls: m.collections(d).map((c) => ({
        name: c,
        docs: m.docs(d, c).length,
        indexes: m.indexes(d, c).map((i) => i.name),
      })),
    }))
  })
}

function push(kind: Line['kind'], text: string, at?: string) {
  lines.value.push({ id: nextId++, kind, text, db: at })
  if (lines.value.length > 800) lines.value.splice(0, lines.value.length - 800)
}

async function submit(text = input.value) {
  const line = text.trim()
  input.value = ''
  historyAt = -1
  if (!line || busy.value) return
  history.push(line)
  push('in', line, session.db)
  if (/^help\s*(\(\s*\))?;?$/.test(line)) {
    HELP.forEach((h) => push('note', h))
  } else if (/^(cls|clear)\s*;?$/.test(line)) {
    lines.value = []
  } else {
    busy.value = true
    ws.onCommand?.(line, 'mongo')
    try {
      for (const out of await runMongoLine(ws.disk, line, session)) push('out', out)
    } finally {
      busy.value = false
      db.value = session.db
    }
    await ws.afterChange()
  }
  await refresh()
  await nextTick()
  log.value?.scrollTo({ top: log.value.scrollHeight })
  box.value?.focus()
}

/** Click a collection: switch to its database if needed, then list it. */
async function open(d: string, c: string) {
  if (d !== session.db) await submit(`use ${d}`)
  await submit(/^[A-Za-z_][\w]*$/.test(c) ? `db.${c}.find()` : `db.getCollection('${c}').find()`)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (!history.length) return
    e.preventDefault()
    const at = historyAt < 0 ? history.length : historyAt
    historyAt = Math.min(history.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)))
    input.value = history[historyAt] ?? ''
    if (historyAt >= history.length) historyAt = -1
  } else if (e.key === 'l' && e.ctrlKey) {
    e.preventDefault()
    lines.value = []
  }
}

onMounted(() => {
  void refresh()
  if (props.active) box.value?.focus()
})
watch(
  () => props.active,
  (on) => {
    if (on) void nextTick(() => box.value?.focus())
  },
)

defineExpose({ submit })
</script>

<template>
  <div class="mongo">
    <section class="console" @click="box?.focus()">
      <div ref="log" class="log" role="log" aria-live="polite">
        <div v-for="l in lines" :key="l.id" :class="['line', l.kind]">
          <template v-if="l.kind === 'in'"
            ><span class="prompt">{{ l.db }}&gt;</span> {{ l.text }}</template
          >
          <template v-else>{{ l.text }}</template>
        </div>
      </div>
      <form class="entry" @submit.prevent="submit()">
        <label for="mongo-input" class="prompt">{{ db }}&gt;</label>
        <input
          id="mongo-input"
          ref="box"
          v-model="input"
          autocomplete="off"
          spellcheck="false"
          :disabled="busy"
          @keydown="onKey"
        />
      </form>
    </section>

    <aside class="side" aria-label="데이터베이스와 컬렉션">
      <section v-for="t in tree" :key="t.db" class="db">
        <h3 :class="{ now: t.db === db }">{{ t.db }}</h3>
        <p v-if="!t.colls.length" class="empty">컬렉션 없음 · <code>db.이름.insertOne({ })</code> 로 만들어져요</p>
        <ul v-else>
          <li v-for="c in t.colls" :key="c.name">
            <button :title="`${t.db}.${c.name} 문서 보기`" @click="open(t.db, c.name)">
              <span class="name">{{ c.name }}</span>
              <span class="count">{{ c.docs }}</span>
            </button>
            <p class="idx">{{ c.indexes.join(' · ') }}</p>
          </li>
        </ul>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.mongo {
  display: grid;
  grid-template-columns: 1fr 240px;
  height: 100%;
  min-height: 0;
  font-size: 13px;
}
.console {
  display: grid;
  grid-template-rows: 1fr auto;
  min-height: 0;
  background: #0e1217;
  color: #dbe9f4;
  font-family: var(--mono);
}
.log {
  overflow-y: auto;
  padding: 12px 14px 4px;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.5;
}
.line.note {
  color: #6f8597;
}
.line.in {
  color: #fff;
}
.prompt {
  color: #8fcdf0;
}
.entry {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px 12px;
}
.entry input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #fff;
  font: inherit;
}
.entry:focus-within .prompt {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.side {
  min-height: 0;
  overflow-y: auto;
  border-left: 1px solid var(--line);
  background: #fff;
  padding: 8px 0;
}
.db h3 {
  margin: 6px 14px 4px;
  font-size: 12px;
  font-family: var(--mono);
  color: var(--muted);
}
.db h3.now {
  color: #111418;
}
.db h3.now::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 6px;
  border-radius: 50%;
  background: #2f8fd0;
  vertical-align: middle;
}
.db ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.db button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 4px 14px 0 26px;
  border: 0;
  background: none;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.db button:hover {
  background: #f3f9fd;
}
.db button:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: -2px;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--mono);
}
.count {
  flex: none;
  padding: 0 6px;
  border-radius: 8px;
  background: #e4f2fb;
  color: #1d6fa5;
  font-size: 11px;
  font-family: var(--mono);
}
.idx {
  margin: 0;
  padding: 0 14px 4px 26px;
  font-family: var(--mono);
  font-size: 10px;
  color: var(--muted);
}
.empty {
  margin: 0;
  padding: 0 14px 6px 26px;
  font-size: 12px;
  color: var(--muted);
}
</style>
