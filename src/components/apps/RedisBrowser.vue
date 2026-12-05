<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { formatReply, withRedis } from '../../redis/cli'
import { humanBytes, newSession } from '../../redis/engine'
import type { RedisType, Reply } from '../../redis/engine'
import type { Workspace } from '../../terminal/workspace'

/**
 * The key browser, laid out the way GUI clients such as Redis Insight do it: filter by type and
 * pattern, page through the keyspace with SCAN, and open a key to read and edit its value.
 * Every click runs a real Redis command, shown at the bottom, so the GUI teaches the CLI too.
 */

const props = defineProps<{ ws: Workspace; active: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const session = newSession()

interface KeyRow {
  key: string
  type: RedisType
  ttl: number
  bytes: number
}
type Detail =
  | { type: 'string'; value: string }
  | { type: 'list'; value: string[] }
  | { type: 'hash'; value: [string, string][] }
  | { type: 'set'; value: string[] }
  | { type: 'zset'; value: [string, number][] }
  | { type: 'stream'; value: { id: string; fields: string[] }[] }

const TYPES: { id: RedisType | ''; label: string }[] = [
  { id: '', label: '모든 자료형' },
  { id: 'string', label: 'String' },
  { id: 'hash', label: 'Hash' },
  { id: 'list', label: 'List' },
  { id: 'set', label: 'Set' },
  { id: 'zset', label: 'Sorted Set' },
  { id: 'stream', label: 'Stream' },
]
const typeShort: Record<RedisType, string> = {
  string: 'STR',
  hash: 'HASH',
  list: 'LIST',
  set: 'SET',
  zset: 'ZSET',
  stream: 'STREAM',
}

const filterType = ref<RedisType | ''>('')
const pattern = ref('')
const rows = ref<KeyRow[]>([])
const cursor = ref('0')
const scanned = ref(0)
const total = ref(0)
const memory = ref({ used: 0, max: 0 })
const selected = ref<string | null>(null)
const detail = ref<Detail | null>(null)
const meta = ref<{ ttl: number; bytes: number } | null>(null)
const log = ref<{ id: number; cmd: string; out: string; error: boolean }[]>([])
const error = ref('')
const confirmDelete = ref(false)
let logId = 0

/** How a word is typed at redis-cli (quotes when it has spaces or quotes). */
const word = (s: string) => (/^[^\s"']+$/.test(s) ? s : `"${s.replace(/["\\]/g, '\\$&')}"`)

/** Run commands in one go; each is logged with its reply. False if one failed. */
async function run(...cmds: string[][]): Promise<boolean> {
  error.value = ''
  const replies = await withRedis(props.ws.disk, (r) => cmds.map((argv) => [argv, r.run(argv, session)] as const))
  let ok = true
  for (const [argv, reply] of replies) {
    const out = formatReply(reply).join(' ')
    log.value.push({ id: ++logId, cmd: argv.map(word).join(' '), out, error: reply.t === 'error' })
    if (reply.t === 'error') {
      ok = false
      error.value = reply.v
    }
  }
  if (log.value.length > 30) log.value.splice(0, log.value.length - 30)
  props.ws.onCommand?.(cmds.map((c) => c.join(' ')).join('; '), 'redis')
  await props.ws.afterChange()
  emit('changed')
  return ok
}

/** SCAN from the start (filters changed) or one page further. */
async function scan(more = false) {
  const from = more ? cursor.value : '0'
  const argv = ['SCAN', from, 'MATCH', pattern.value.trim() || '*', 'COUNT', '200']
  if (filterType.value) argv.push('TYPE', filterType.value)
  const out = await withRedis(props.ws.disk, (r) => {
    const reply = r.run(argv, session) as Extract<Reply, { t: 'array' }>
    const next = (reply.v[0] as { v: string }).v
    const keys = (reply.v[1] as { v: { v: string }[] }).v.map((x) => x.v)
    return {
      next,
      rows: keys.map((key) => ({
        key,
        type: r.typeOf(key) as RedisType,
        ttl: r.ttlOf(key),
        bytes: r.memoryOf(key) ?? 0,
      })),
      total: r.keys().length,
      memory: { used: r.usedMemory(), max: r.maxmemory },
    }
  })
  rows.value = more ? [...rows.value, ...out.rows] : out.rows
  scanned.value = out.next === '0' ? out.total : Number(out.next)
  cursor.value = out.next
  total.value = out.total
  memory.value = out.memory
  log.value.push({
    id: ++logId,
    cmd: argv.map(word).join(' '),
    out: `키 ${out.rows.length}개, 다음 커서 ${out.next}`,
    error: false,
  })
}

async function open(key: string) {
  selected.value = key
  confirmDelete.value = false
  error.value = ''
  const got = await withRedis(props.ws.disk, (r) => ({
    type: r.typeOf(key),
    raw: r.view(key) as Record<string, unknown> | null,
    ttl: r.ttlOf(key),
    bytes: r.memoryOf(key) ?? 0,
  }))
  if (!got.raw || got.type === 'none') {
    detail.value = null
    meta.value = null
    return
  }
  meta.value = { ttl: got.ttl, bytes: got.bytes }
  const raw = got.raw
  switch (got.type) {
    case 'string':
      detail.value = { type: 'string', value: raw.string as string }
      draft.text = raw.string as string
      break
    case 'list':
      detail.value = { type: 'list', value: raw.list as string[] }
      break
    case 'hash':
      detail.value = { type: 'hash', value: Object.entries(raw.hash as Record<string, string>) }
      break
    case 'set':
      detail.value = { type: 'set', value: raw.set as string[] }
      break
    case 'zset':
      detail.value = { type: 'zset', value: raw.zset as [string, number][] }
      break
    case 'stream': {
      const s = raw.stream as { entries: string[][] }
      detail.value = { type: 'stream', value: s.entries.map(([id, ...fields]) => ({ id: id!, fields })) }
      break
    }
  }
  draft.name = key
  draft.ttl = got.ttl >= 0 ? String(got.ttl) : ''
}

/** Re-read the list row and the open key after a change. */
async function after() {
  const key = selected.value
  await scan()
  if (!key) return
  if (await exists(key)) await open(key)
  else {
    selected.value = null
    detail.value = null
  }
}
const exists = (key: string) => withRedis(props.ws.disk, (r) => r.typeOf(key) !== 'none')

// ---- editing ----

const draft = reactive({ name: '', ttl: '', text: '', field: '', value: '', score: '', edit: -1, editValue: '' })

function resetRowDraft() {
  draft.field = ''
  draft.value = ''
  draft.score = ''
  draft.edit = -1
  draft.editValue = ''
}

async function rename() {
  const from = selected.value
  if (!from || !draft.name.trim() || draft.name === from) return
  if (await run(['RENAME', from, draft.name.trim()])) {
    selected.value = draft.name.trim()
    await after()
  }
}

async function applyTtl() {
  const key = selected.value
  if (!key) return
  const t = draft.ttl.trim()
  const ok = t === '' || t === '-1' ? await run(['PERSIST', key]) : await run(['EXPIRE', key, t])
  if (ok) await after()
}

async function remove() {
  const key = selected.value
  if (!key) return
  if (await run(['DEL', key])) {
    selected.value = null
    detail.value = null
    confirmDelete.value = false
    await scan()
  }
}

async function saveString() {
  if (selected.value && (await run(['SET', selected.value, draft.text, 'KEEPTTL']))) await after()
}

async function addRow() {
  const key = selected.value
  const d = detail.value
  if (!key || !d) return
  let cmd: string[] | null = null
  if (d.type === 'hash' && draft.field) cmd = ['HSET', key, draft.field, draft.value]
  if (d.type === 'list' && draft.value) cmd = [draft.field === 'head' ? 'LPUSH' : 'RPUSH', key, draft.value]
  if (d.type === 'set' && draft.value) cmd = ['SADD', key, draft.value]
  if (d.type === 'zset' && draft.value) cmd = ['ZADD', key, draft.score || '0', draft.value]
  if (d.type === 'stream' && draft.field) cmd = ['XADD', key, '*', draft.field, draft.value]
  if (cmd && (await run(cmd))) {
    resetRowDraft()
    await after()
  }
}

async function saveRow(i: number) {
  const key = selected.value
  const d = detail.value
  if (!key || !d) return
  let cmd: string[] | null = null
  if (d.type === 'hash') cmd = ['HSET', key, d.value[i]![0], draft.editValue]
  if (d.type === 'list') cmd = ['LSET', key, String(i), draft.editValue]
  if (d.type === 'zset') cmd = ['ZADD', key, 'XX', draft.editValue, d.value[i]![0]]
  if (cmd && (await run(cmd))) {
    resetRowDraft()
    await after()
  }
}

async function deleteRow(i: number) {
  const key = selected.value
  const d = detail.value
  if (!key || !d) return
  let cmd: string[] | null = null
  if (d.type === 'hash') cmd = ['HDEL', key, d.value[i]![0]]
  if (d.type === 'list') cmd = ['LREM', key, '1', d.value[i]!]
  if (d.type === 'set') cmd = ['SREM', key, d.value[i]!]
  if (d.type === 'zset') cmd = ['ZREM', key, d.value[i]![0]]
  if (d.type === 'stream') cmd = ['XDEL', key, d.value[i]!.id]
  if (cmd && (await run(cmd))) await after()
}

function startEdit(i: number, current: string) {
  draft.edit = i
  draft.editValue = current
}

// ---- new key ----

const adding = ref(false)
const fresh = reactive({ type: 'string' as RedisType, key: '', ttl: '', a: '', b: '' })
const FRESH_LABELS: Record<RedisType, [string, string | null]> = {
  string: ['값', null],
  hash: ['필드', '값'],
  list: ['원소', null],
  set: ['멤버', null],
  zset: ['멤버', '점수'],
  stream: ['필드', '값'],
}
const freshLabels = computed(() => FRESH_LABELS[fresh.type])

async function createKey() {
  const k = fresh.key.trim()
  if (!k) return
  const t = fresh.ttl.trim()
  const cmds: string[][] = []
  if (fresh.type === 'string') cmds.push(t ? ['SET', k, fresh.a, 'EX', t] : ['SET', k, fresh.a])
  if (fresh.type === 'hash') cmds.push(['HSET', k, fresh.a, fresh.b])
  if (fresh.type === 'list') cmds.push(['RPUSH', k, fresh.a])
  if (fresh.type === 'set') cmds.push(['SADD', k, fresh.a])
  if (fresh.type === 'zset') cmds.push(['ZADD', k, fresh.b || '0', fresh.a])
  if (fresh.type === 'stream') cmds.push(['XADD', k, '*', fresh.a, fresh.b])
  if (t && fresh.type !== 'string') cmds.push(['EXPIRE', k, t])
  if (await run(...cmds)) {
    adding.value = false
    Object.assign(fresh, { key: '', ttl: '', a: '', b: '' })
    selected.value = k
    await after()
  }
}

// ---- display ----

const memPercent = computed(() =>
  memory.value.max ? Math.min(100, Math.round((memory.value.used / memory.value.max) * 100)) : 0,
)
function ttlText(ttl: number) {
  if (ttl < 0) return '없음'
  if (ttl < 60) return `${ttl}초`
  if (ttl < 3600) return `${Math.floor(ttl / 60)}분`
  if (ttl < 86400) return `${Math.floor(ttl / 3600)}시간`
  return `${Math.floor(ttl / 86400)}일`
}
const lengthText = computed(() => {
  const d = detail.value
  if (!d) return ''
  if (d.type === 'string') return `${new TextEncoder().encode(d.value).length}바이트`
  return `${d.value.length}개`
})

watch([filterType], () => void scan())
watch(
  () => props.active,
  (on) => {
    if (on) void after()
  },
)
onMounted(() => void scan())
defineExpose({ scan, open })
</script>

<template>
  <div class="browser">
    <div class="toolbar">
      <select v-model="filterType" aria-label="자료형으로 거르기">
        <option v-for="t in TYPES" :key="t.id" :value="t.id">{{ t.label }}</option>
      </select>
      <form class="search" @submit.prevent="scan()">
        <input v-model="pattern" placeholder="키 패턴 (예: user:*)" aria-label="키 패턴" spellcheck="false" />
        <button type="submit">찾기</button>
      </form>
      <button class="add" @click="adding = !adding">+ 키 추가</button>
      <div class="mem" :title="`used_memory ${memory.used} / maxmemory ${memory.max || '제한 없음'}`">
        <span>{{ humanBytes(memory.used) }}{{ memory.max ? ` / ${humanBytes(memory.max)}` : '' }}</span>
        <div class="bar"><span :class="{ full: memPercent >= 90 }" :style="{ width: `${memPercent}%` }" /></div>
      </div>
    </div>

    <form v-if="adding" class="new" @submit.prevent="createKey">
      <select v-model="fresh.type" aria-label="새 키 자료형">
        <option v-for="t in TYPES.slice(1)" :key="t.id" :value="t.id">{{ t.label }}</option>
      </select>
      <input v-model="fresh.key" placeholder="키 이름" aria-label="키 이름" spellcheck="false" />
      <input v-model="fresh.ttl" class="short" placeholder="TTL(초)" aria-label="TTL 초" inputmode="numeric" />
      <input v-model="fresh.a" :placeholder="freshLabels[0]!" :aria-label="freshLabels[0]!" spellcheck="false" />
      <input
        v-if="freshLabels[1]"
        v-model="fresh.b"
        :placeholder="freshLabels[1]"
        :aria-label="freshLabels[1]"
        spellcheck="false"
      />
      <button type="submit" class="primary">만들기</button>
    </form>

    <div class="panes">
      <section class="list" aria-label="키 목록">
        <div class="list-head">
          <span>전체 {{ total }}개 키 · {{ Math.min(scanned, total) }}개 훑음</span>
          <button v-if="cursor !== '0'" class="link" @click="scan(true)">더 훑기 (SCAN)</button>
        </div>
        <p v-if="!rows.length" class="empty">
          맞는 키가 없어요. 패턴을 바꾸거나 <strong>+ 키 추가</strong>로 만들어 보세요.
        </p>
        <table v-else>
          <thead>
            <tr>
              <th>자료형</th>
              <th>키</th>
              <th>TTL</th>
              <th>크기</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in rows"
              :key="r.key"
              :class="{ on: r.key === selected }"
              tabindex="0"
              @click="open(r.key)"
              @keydown.enter="open(r.key)"
            >
              <td>
                <span :class="['type', r.type]">{{ typeShort[r.type] }}</span>
              </td>
              <td class="key">{{ r.key }}</td>
              <td class="num">{{ ttlText(r.ttl) }}</td>
              <td class="num">{{ humanBytes(r.bytes) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="detail" aria-label="키 내용">
        <p v-if="!selected || !detail" class="empty">왼쪽에서 키를 고르면 값을 보고 고칠 수 있어요.</p>
        <template v-else>
          <header>
            <span :class="['type', detail.type]">{{ typeShort[detail.type] }}</span>
            <form class="name" @submit.prevent="rename">
              <input v-model="draft.name" aria-label="키 이름 바꾸기" spellcheck="false" />
              <button v-if="draft.name !== selected" type="submit">이름 바꾸기</button>
            </form>
            <button v-if="!confirmDelete" class="danger" @click="confirmDelete = true">삭제</button>
            <span v-else class="confirm">
              지울까요?
              <button class="danger" @click="remove">삭제</button>
              <button @click="confirmDelete = false">취소</button>
            </span>
          </header>
          <div class="facts">
            <span>{{ lengthText }}</span>
            <span>{{ humanBytes(meta?.bytes ?? 0) }}</span>
            <form class="ttl" @submit.prevent="applyTtl">
              <label for="redis-ttl">TTL</label>
              <input id="redis-ttl" v-model="draft.ttl" placeholder="없음" inputmode="numeric" />
              <span>초</span>
              <button type="submit">적용</button>
            </form>
          </div>

          <div v-if="detail.type === 'string'" class="string">
            <textarea v-model="draft.text" aria-label="값" spellcheck="false" />
            <button class="primary" :disabled="draft.text === detail.value" @click="saveString">저장</button>
          </div>

          <table v-else class="values">
            <thead>
              <tr v-if="detail.type === 'hash'">
                <th>필드</th>
                <th>값</th>
                <th />
              </tr>
              <tr v-else-if="detail.type === 'list'">
                <th>#</th>
                <th>원소</th>
                <th />
              </tr>
              <tr v-else-if="detail.type === 'set'">
                <th>멤버</th>
                <th />
              </tr>
              <tr v-else-if="detail.type === 'zset'">
                <th>멤버</th>
                <th>점수</th>
                <th />
              </tr>
              <tr v-else>
                <th>ID</th>
                <th>필드</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <template v-if="detail.type === 'hash'">
                <tr v-for="([f, v], i) in detail.value" :key="f">
                  <td class="key">{{ f }}</td>
                  <td>
                    <input
                      v-if="draft.edit === i"
                      v-model="draft.editValue"
                      aria-label="새 값"
                      @keydown.enter="saveRow(i)"
                    />
                    <template v-else>{{ v }}</template>
                  </td>
                  <td class="acts">
                    <button v-if="draft.edit === i" @click="saveRow(i)">저장</button>
                    <button v-else @click="startEdit(i, v)">수정</button>
                    <button class="danger" @click="deleteRow(i)">삭제</button>
                  </td>
                </tr>
              </template>
              <template v-else-if="detail.type === 'list'">
                <tr v-for="(v, i) in detail.value" :key="i">
                  <td class="num">{{ i }}</td>
                  <td>
                    <input
                      v-if="draft.edit === i"
                      v-model="draft.editValue"
                      aria-label="새 값"
                      @keydown.enter="saveRow(i)"
                    />
                    <template v-else>{{ v }}</template>
                  </td>
                  <td class="acts">
                    <button v-if="draft.edit === i" @click="saveRow(i)">저장</button>
                    <button v-else @click="startEdit(i, v)">수정</button>
                    <button class="danger" @click="deleteRow(i)">삭제</button>
                  </td>
                </tr>
              </template>
              <template v-else-if="detail.type === 'set'">
                <tr v-for="(v, i) in detail.value" :key="v">
                  <td>{{ v }}</td>
                  <td class="acts"><button class="danger" @click="deleteRow(i)">삭제</button></td>
                </tr>
              </template>
              <template v-else-if="detail.type === 'zset'">
                <tr v-for="([m, sc], i) in detail.value" :key="m">
                  <td>{{ m }}</td>
                  <td class="num">
                    <input
                      v-if="draft.edit === i"
                      v-model="draft.editValue"
                      aria-label="새 점수"
                      @keydown.enter="saveRow(i)"
                    />
                    <template v-else>{{ sc }}</template>
                  </td>
                  <td class="acts">
                    <button v-if="draft.edit === i" @click="saveRow(i)">저장</button>
                    <button v-else @click="startEdit(i, String(sc))">수정</button>
                    <button class="danger" @click="deleteRow(i)">삭제</button>
                  </td>
                </tr>
              </template>
              <template v-else>
                <tr v-for="(e, i) in detail.value" :key="e.id">
                  <td class="key">{{ e.id }}</td>
                  <td>
                    <span v-for="j in e.fields.length / 2" :key="j" class="pair">
                      {{ e.fields[(j - 1) * 2] }}={{ e.fields[(j - 1) * 2 + 1] }}
                    </span>
                  </td>
                  <td class="acts"><button class="danger" @click="deleteRow(i)">삭제</button></td>
                </tr>
              </template>
            </tbody>
          </table>

          <form v-if="detail.type !== 'string'" class="add-row" @submit.prevent="addRow">
            <template v-if="detail.type === 'hash' || detail.type === 'stream'">
              <input v-model="draft.field" placeholder="필드" aria-label="필드" spellcheck="false" />
              <input v-model="draft.value" placeholder="값" aria-label="값" spellcheck="false" />
            </template>
            <template v-else-if="detail.type === 'list'">
              <select v-model="draft.field" aria-label="넣을 위치">
                <option value="tail">뒤에 (RPUSH)</option>
                <option value="head">앞에 (LPUSH)</option>
              </select>
              <input v-model="draft.value" placeholder="원소" aria-label="원소" spellcheck="false" />
            </template>
            <template v-else-if="detail.type === 'zset'">
              <input v-model="draft.value" placeholder="멤버" aria-label="멤버" spellcheck="false" />
              <input v-model="draft.score" class="short" placeholder="점수" aria-label="점수" inputmode="decimal" />
            </template>
            <input v-else v-model="draft.value" placeholder="멤버" aria-label="멤버" spellcheck="false" />
            <button type="submit">추가</button>
          </form>
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </section>
    </div>

    <footer class="log" aria-label="실행한 Redis 명령">
      <p class="log-title">이 화면이 실행한 명령</p>
      <ol>
        <li v-for="l in log.slice(-3)" :key="l.id" :class="{ error: l.error }">
          <code>{{ l.cmd }}</code> <span>→ {{ l.out }}</span>
        </li>
      </ol>
    </footer>
  </div>
</template>

<style scoped>
.browser {
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
.toolbar,
.new {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
}
.new {
  background: #f3f9fd;
  flex-wrap: wrap;
}
select,
input,
textarea {
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
  background: #fff;
}
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
button:focus-visible,
tr:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: 1px;
}
.new input {
  width: 130px;
}
.short {
  width: 80px !important;
}
.search {
  display: flex;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.search input {
  flex: 1;
  min-width: 0;
  font-family: var(--mono);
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
  opacity: 0.45;
  cursor: default;
}
button.primary,
.add {
  border-color: #111418;
  background: #111418;
  color: #fff;
}
button.danger {
  color: #111418;
  border-color: #111418;
}
button.link {
  border: 0;
  padding: 0;
  color: #1d6fa5;
  text-decoration: underline;
}
.mem {
  display: grid;
  gap: 3px;
  width: 140px;
  font-size: 11px;
  color: var(--muted);
  text-align: right;
}
.bar {
  height: 5px;
  border-radius: 3px;
  background: #e4f2fb;
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: #2f8fd0;
}
.bar span.full {
  background: #111418;
}
.panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  min-height: 0;
}
.list,
.detail {
  min-height: 0;
  overflow-y: auto;
}
.list {
  border-right: 1px solid var(--line);
}
.list-head {
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  color: var(--muted);
  font-size: 12px;
}
table {
  width: 100%;
  border-collapse: collapse;
}
th {
  position: sticky;
  top: 0;
  padding: 4px 12px;
  background: #fff;
  border-bottom: 1px solid var(--line);
  text-align: left;
  font-weight: 600;
  font-size: 11px;
  color: var(--muted);
}
td {
  padding: 5px 12px;
  border-bottom: 1px solid #eef3f7;
  vertical-align: middle;
}
.list tbody tr {
  cursor: pointer;
}
.list tbody tr:hover {
  background: #f3f9fd;
}
.list tbody tr.on {
  background: #e4f2fb;
}
.key {
  font-family: var(--mono);
  word-break: break-all;
}
.num {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}
.type {
  display: inline-block;
  min-width: 46px;
  padding: 1px 4px;
  border-radius: 4px;
  font-family: var(--mono);
  font-size: 10px;
  text-align: center;
  background: #e4f2fb;
  color: #1d6fa5;
}
.type.zset,
.type.stream {
  background: #111418;
  color: #8fcdf0;
}
.detail header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 6px;
}
.name {
  display: flex;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.name input {
  flex: 1;
  min-width: 0;
  font-family: var(--mono);
  font-weight: 700;
  border-color: transparent;
}
.name input:hover,
.name input:focus {
  border-color: var(--line);
}
.confirm {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}
.facts {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 12px 10px;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
}
.ttl {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.ttl input {
  width: 70px;
  font-family: var(--mono);
}
.string {
  display: grid;
  gap: 8px;
  padding: 12px;
  justify-items: end;
}
.string textarea {
  width: 100%;
  min-height: 120px;
  font-family: var(--mono);
  resize: vertical;
}
.values td input {
  width: 100%;
  font-family: var(--mono);
}
.acts {
  width: 1%;
  white-space: nowrap;
  text-align: right;
}
.acts button {
  padding: 2px 8px;
  font-size: 12px;
}
.pair {
  display: inline-block;
  margin-right: 8px;
  font-family: var(--mono);
}
.add-row {
  display: flex;
  gap: 6px;
  padding: 10px 12px;
}
.add-row input {
  flex: 1;
  min-width: 0;
}
.empty {
  margin: 0;
  padding: 16px 12px;
  color: var(--muted);
}
.error {
  margin: 0;
  padding: 8px 12px;
  color: #111418;
  font-family: var(--mono);
  font-size: 12px;
  background: #e4f2fb;
  border-left: 3px solid #111418;
}
.log {
  padding: 6px 12px 8px;
  border-top: 1px solid var(--line);
  background: #0e1217;
  color: #dbe9f4;
  font-family: var(--mono);
  font-size: 11px;
}
.log-title {
  margin: 0 0 2px;
  color: #6f8597;
}
.log ol {
  margin: 0;
  padding: 0;
  list-style: none;
  min-height: 3.9em;
}
.log li {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.log code {
  color: #8fcdf0;
}
.log li.error span {
  color: #fff;
  text-decoration: underline;
}
</style>
