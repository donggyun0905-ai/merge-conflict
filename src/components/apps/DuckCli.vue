<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { splitStatements } from '../../duck/session'
import type { DuckSession } from '../../duck/session'
import type { Workspace } from '../../terminal/workspace'

/**
 * The duckdb CLI: `D ` prompt, statements end with `;` (Enter before that continues on a `‣ ` line),
 * dot commands like .tables and .mode. Same database as the notebook tab.
 */

const props = defineProps<{ ws: Workspace; active: boolean; session: DuckSession | null }>()
const emit = defineEmits<{ changed: [] }>()

interface Line {
  id: number
  kind: 'in' | 'more' | 'out' | 'note'
  text: string
}
const lines = ref<Line[]>([])
const input = ref('')
const pending = ref<string[]>([])
const busy = ref(false)
const history: string[] = []
let historyAt = -1
let nextId = 0
const box = ref<HTMLInputElement | null>(null)
const log = ref<HTMLElement | null>(null)

const push = (kind: Line['kind'], text: string) => {
  lines.value.push({ id: nextId++, kind, text })
  if (lines.value.length > 1500) lines.value.splice(0, lines.value.length - 1500)
}

watch(
  () => props.session,
  (s) => {
    if (!s || lines.value.length) return
    push('note', `DuckDB ${s.version}`)
    push('note', 'Enter ".help" for usage hints.')
    push('note', 'Connected to a transient in-memory database.')
  },
  { immediate: true },
)

/** Statement complete: a dot command, or SQL whose last statement ends with `;`. */
function complete(text: string) {
  const t = text.trim()
  if (t.startsWith('.')) return true
  if (!t.endsWith(';')) return false
  // The `;` must not be inside a string: re-splitting must not leave a tail.
  const parts = splitStatements(t)
  return parts.length > 0 && splitStatements(`${t} SELECT`).at(-1) === 'SELECT'
}

async function submit(text = input.value) {
  const s = props.session
  input.value = ''
  historyAt = -1
  if (!s || busy.value) return
  const first = !pending.value.length
  if (!text.trim() && first) return
  push(first ? 'in' : 'more', text)
  pending.value.push(text)
  const all = pending.value.join('\n')
  if (!complete(all)) return
  pending.value = []
  history.push(all.replace(/\n/g, ' '))
  if (all.trim() === '.clear') {
    lines.value = []
    return
  }
  busy.value = true
  try {
    for (const l of await s.run(all)) push('out', l)
  } finally {
    busy.value = false
  }
  props.ws.onCommand?.(all, 'duck')
  // Reads count too (a 기초 교육 step can be a SELECT), as after any terminal command.
  await props.ws.afterChange()
  if (/^\s*(COPY|CREATE|INSERT|UPDATE|DELETE|DROP|ALTER)\b/im.test(all)) emit('changed')
  await nextTick()
  log.value?.scrollTo({ top: log.value.scrollHeight })
  box.value?.focus()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (!history.length) return
    e.preventDefault()
    const at = historyAt < 0 ? history.length : historyAt
    historyAt = Math.min(history.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)))
    input.value = history[historyAt] ?? ''
    if (historyAt >= history.length) historyAt = -1
  } else if (e.key === 'c' && e.ctrlKey && pending.value.length) {
    e.preventDefault()
    pending.value = []
    push('note', '^C')
  }
}

onMounted(() => {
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
  <section class="console" @click="box?.focus()">
    <div ref="log" class="log" role="log" aria-live="polite">
      <p v-if="!session" class="line note">DuckDB 불러오는 중… (처음 한 번만 조금 걸려요)</p>
      <div v-for="l in lines" :key="l.id" :class="['line', l.kind]">
        <template v-if="l.kind === 'in'"><span class="prompt">D</span> {{ l.text }}</template>
        <template v-else-if="l.kind === 'more'"><span class="prompt">‣</span> {{ l.text }}</template>
        <template v-else>{{ l.text }}</template>
      </div>
    </div>
    <form class="entry" @submit.prevent="submit()">
      <label for="duck-input" class="prompt">{{ pending.length ? '‣' : 'D' }}</label>
      <input
        id="duck-input"
        ref="box"
        v-model="input"
        autocomplete="off"
        spellcheck="false"
        :disabled="busy || !session"
        @keydown="onKey"
      />
    </form>
  </section>
</template>

<style scoped>
.console {
  display: grid;
  grid-template-rows: 1fr auto;
  height: 100%;
  min-height: 0;
  background: #0e1217;
  color: #dbe9f4;
  font-family: var(--mono);
  font-size: 12.5px;
}
.log {
  overflow: auto;
  /* Fonts whose box-drawing characters are half width, so duckbox tables line up. */
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', 'Malgun Gothic', monospace;
  padding: 12px 14px 4px;
  white-space: pre;
  line-height: 1.35;
}
.line {
  margin: 0;
}
.line.note {
  color: #6f8597;
}
.line.in,
.line.more {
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
</style>
