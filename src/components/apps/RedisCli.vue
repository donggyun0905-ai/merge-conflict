<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { PROMPT, runLine, splitArgs, withRedis } from '../../redis/cli'
import { humanBytes, newSession } from '../../redis/engine'
import type { RedisType } from '../../redis/engine'
import type { Workspace } from '../../terminal/workspace'

/**
 * The Redis console: a redis-cli prompt on the left, the keys on the right.
 * It talks to the same server as `redis-cli` in the terminal (the data lives on the workspace disk).
 */

const props = defineProps<{ active: boolean; workspace?: Workspace }>()
const ws = props.workspace ?? mainWorkspace
const session = newSession()

interface Line {
  id: number
  kind: 'in' | 'out' | 'note'
  text: string
}
interface KeyRow {
  key: string
  type: RedisType
  ttl: number
  bytes: number
}

const lines = ref<Line[]>([
  { id: 0, kind: 'note', text: 'Redis 7 콘솔 · 127.0.0.1:6379 · HELP 로 명령 목록, ↑/↓ 로 이전 명령' },
])
const input = ref('')
const busy = ref(false)
const keys = ref<KeyRow[]>([])
const memory = ref({ used: 0, max: 0, policy: 'noeviction' })
const history: string[] = []
let historyAt = -1
let nextId = 1
const box = ref<HTMLInputElement | null>(null)
const log = ref<HTMLElement | null>(null)
const inMulti = computed(() => !!session.multi)

const HELP = [
  '문자열  SET GET MSET MGET INCR INCRBY DECR APPEND STRLEN GETDEL GETEX SETNX SETEX',
  '키      DEL EXISTS TYPE KEYS SCAN RENAME EXPIRE TTL PTTL PERSIST DBSIZE FLUSHDB',
  '리스트  LPUSH RPUSH LPOP RPOP LRANGE LLEN LINDEX LPOS LREM LTRIM LSET LINSERT LMOVE RPOPLPUSH',
  '해시    HSET HGET HMGET HGETALL HDEL HEXISTS HLEN HKEYS HVALS HINCRBY HSCAN',
  '셋      SADD SREM SMEMBERS SISMEMBER SCARD SINTER SUNION SDIFF SINTERSTORE SSCAN',
  '정렬셋  ZADD ZINCRBY ZSCORE ZRANK ZREVRANK ZRANGE ZREVRANGE ZRANGEBYSCORE ZCOUNT ZREM ZPOPMIN ZPOPMAX ZSCAN',
  '스트림  XADD XLEN XRANGE XREVRANGE XREAD XDEL XTRIM',
  '그룹    XGROUP CREATE · XREADGROUP · XACK · XPENDING · XCLAIM · XINFO',
  '트랜잭션 MULTI EXEC DISCARD WATCH UNWATCH',
  '서버    PING INFO MEMORY USAGE CONFIG GET/SET maxmemory · maxmemory-policy',
]

const typeLabel: Record<RedisType, string> = {
  string: 'str',
  list: 'list',
  hash: 'hash',
  set: 'set',
  zset: 'zset',
  stream: 'stream',
}

/** The command that shows a key's whole value, by type. */
function viewCommand(k: KeyRow): string {
  const q = /[\s"']/.test(k.key) || !k.key ? `"${k.key.replace(/["\\]/g, '\\$&')}"` : k.key
  switch (k.type) {
    case 'string':
      return `GET ${q}`
    case 'list':
      return `LRANGE ${q} 0 -1`
    case 'hash':
      return `HGETALL ${q}`
    case 'set':
      return `SMEMBERS ${q}`
    case 'zset':
      return `ZRANGE ${q} 0 -1 WITHSCORES`
    case 'stream':
      return `XRANGE ${q} - +`
  }
}

async function refresh() {
  const out = await withRedis(ws.disk, (r) => ({
    keys: r
      .keys()
      .sort()
      .slice(0, 300)
      .map((key) => ({ key, type: r.typeOf(key) as RedisType, ttl: r.ttlOf(key), bytes: r.memoryOf(key) ?? 0 })),
    memory: { used: r.usedMemory(), max: r.maxmemory, policy: r.policy as string },
  }))
  keys.value = out.keys
  memory.value = out.memory
}

function push(kind: Line['kind'], text: string) {
  lines.value.push({ id: nextId++, kind, text })
  if (lines.value.length > 600) lines.value.splice(0, lines.value.length - 600)
}

async function submit(text = input.value) {
  const line = text.trim()
  input.value = ''
  historyAt = -1
  if (!line || busy.value) return
  history.push(line)
  push('in', line)
  const name = splitArgs(line)?.[0]?.toLowerCase()
  if (name === 'help') {
    HELP.forEach((h) => push('note', h))
  } else if (name === 'clear') {
    lines.value = []
  } else {
    busy.value = true
    ws.onCommand?.(line, 'redis')
    try {
      for (const out of await runLine(ws.disk, line, session)) push('out', out)
    } finally {
      busy.value = false
    }
    await ws.afterChange()
  }
  await refresh()
  await nextTick()
  log.value?.scrollTo({ top: log.value.scrollHeight })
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

const memPercent = computed(() =>
  memory.value.max ? Math.min(100, Math.round((memory.value.used / memory.value.max) * 100)) : 0,
)

function ttlText(ttl: number) {
  if (ttl < 0) return ''
  if (ttl < 60) return `${ttl}s`
  if (ttl < 3600) return `${Math.floor(ttl / 60)}m`
  return `${Math.floor(ttl / 3600)}h`
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void refresh()
  timer = setInterval(() => {
    if (props.active) void refresh()
  }, 1000)
  if (props.active) box.value?.focus()
})
onBeforeUnmount(() => clearInterval(timer))
watch(
  () => props.active,
  (on) => {
    if (on) void nextTick(() => box.value?.focus())
  },
)

defineExpose({ submit })
</script>

<template>
  <div class="redis">
    <section class="console" @click="box?.focus()">
      <div ref="log" class="log" role="log" aria-live="polite">
        <div v-for="l in lines" :key="l.id" :class="['line', l.kind]">
          <template v-if="l.kind === 'in'"
            ><span class="prompt">{{ PROMPT }}</span> {{ l.text }}</template
          >
          <template v-else>{{ l.text }}</template>
        </div>
      </div>
      <form class="entry" @submit.prevent="submit()">
        <label for="redis-input" class="prompt">{{ PROMPT }}{{ inMulti ? '(TX)' : '' }}</label>
        <input
          id="redis-input"
          ref="box"
          v-model="input"
          autocomplete="off"
          spellcheck="false"
          :disabled="busy"
          @keydown="onKey"
        />
      </form>
    </section>

    <aside class="side" aria-label="키 목록">
      <header>
        <strong>키 {{ keys.length }}개</strong>
        <span class="policy">{{ memory.policy }}</span>
      </header>
      <div class="mem" :title="`used_memory ${memory.used} / maxmemory ${memory.max || '제한 없음'}`">
        <div class="mem-text">
          <span>메모리 {{ humanBytes(memory.used) }}</span>
          <span>{{ memory.max ? `/ ${humanBytes(memory.max)}` : '제한 없음' }}</span>
        </div>
        <div class="bar"><span :class="{ full: memPercent >= 90 }" :style="{ width: `${memPercent}%` }" /></div>
      </div>
      <p v-if="!keys.length" class="empty">아직 키가 없어요. <code>SET hello world</code> 로 시작해 보세요.</p>
      <ul v-else class="keys">
        <li v-for="k in keys" :key="k.key">
          <button :title="viewCommand(k)" @click="submit(viewCommand(k))">
            <span :class="['type', k.type]">{{ typeLabel[k.type] }}</span>
            <span class="name">{{ k.key }}</span>
            <span v-if="k.ttl >= 0" class="ttl" :title="`TTL ${k.ttl}초`">{{ ttlText(k.ttl) }}</span>
          </button>
        </li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.redis {
  display: grid;
  grid-template-columns: 1fr 250px;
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
  word-break: break-all;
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
  display: grid;
  grid-template-rows: auto auto 1fr;
  min-height: 0;
  border-left: 1px solid var(--line);
  background: #fff;
}
.side header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 12px 14px 6px;
}
.policy {
  font-family: var(--mono);
  font-size: 11px;
  color: var(--muted);
}
.mem {
  padding: 0 14px 10px;
  border-bottom: 1px solid var(--line);
}
.mem-text {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
}
.bar {
  height: 6px;
  margin-top: 4px;
  border-radius: 3px;
  background: #e4f2fb;
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: #2f8fd0;
  transition: width 0.3s;
}
.bar span.full {
  background: #111418;
}
.empty {
  margin: 0;
  padding: 14px;
  color: var(--muted);
}
.keys {
  margin: 0;
  padding: 4px 0;
  list-style: none;
  overflow-y: auto;
}
.keys button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 14px;
  border: 0;
  background: none;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.keys button:hover {
  background: #f3f9fd;
}
.keys button:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: -2px;
}
.type {
  flex: none;
  width: 44px;
  padding: 1px 0;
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
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--mono);
}
.ttl {
  flex: none;
  font-family: var(--mono);
  font-size: 11px;
  color: var(--muted);
}
</style>
