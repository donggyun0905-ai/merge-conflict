<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { kernel, restartKernel, runInKernel } from '../../python/kernel'
import { logCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'

/**
 * The interactive prompt, as `python3` with no file gives it: `>>>` for a statement, `...` while a
 * block (if/for/def …) or an open bracket goes on, and the value of an expression printed back.
 */

const props = defineProps<{ ws: Workspace; active: boolean }>()

type Line = { kind: 'in' | 'out' | 'err' | 'note'; text: string }
const lines = ref<Line[]>([
  { kind: 'note', text: 'Python 3 (브라우저 안 Pyodide) · 노트북과 같은 커널이에요. 블록은 빈 줄을 넣으면 실행돼요.' },
  { kind: 'note', text: 'exit() 대신 탭을 바꾸면 되고, 변수를 지우려면 %reset 을 쳐요.' },
])
const input = ref('')
const pending = ref<string[]>([])
const history: string[] = []
let back = -1
const box = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)

/** Whether the code so far needs more lines: a block opener or an unclosed bracket or string. */
function needsMore(code: string, last: string): boolean {
  if (/:\s*(#.*)?$/.test(last)) return true
  let depth = 0
  let quote = ''
  for (let i = 0; i < code.length; i++) {
    const ch = code[i]!
    if (quote) {
      if (code.startsWith(quote, i)) {
        i += quote.length - 1
        quote = ''
      } else if (ch === '\\') i++
      continue
    }
    if (ch === '#') {
      while (i < code.length && code[i] !== '\n') i++
      continue
    }
    if (code.startsWith('"""', i) || code.startsWith("'''", i)) {
      quote = code.slice(i, i + 3)
      i += 2
    } else if (ch === '"' || ch === "'") quote = ch
    else if ('([{'.includes(ch)) depth++
    else if (')]}'.includes(ch)) depth--
  }
  return depth > 0 || quote.length === 3 || /\\$/.test(last)
}

async function submit(text = input.value) {
  input.value = ''
  back = -1
  const inBlock = pending.value.length > 0
  lines.value.push({ kind: 'in', text: `${inBlock ? '...' : '>>>'} ${text}` })
  if (text.trim()) history.push(text)
  if (!inBlock && text.trim() === '%reset') {
    restartKernel()
    lines.value.push({ kind: 'note', text: '변수를 모두 지웠어요.' })
    return scroll()
  }
  if (!inBlock && /^(exit|quit)\(\)\s*$/.test(text.trim())) {
    lines.value.push({ kind: 'note', text: '이 창은 닫지 않아요. 노트북 탭으로 가거나 창을 닫으세요.' })
    return scroll()
  }
  const all = [...pending.value, text]
  const code = all.join('\n')
  // Inside a block, an empty line ends it; otherwise keep reading while it is incomplete.
  if ((inBlock && text.trim() !== '') || (!inBlock && needsMore(code, text))) {
    pending.value = all
    return scroll()
  }
  pending.value = []
  if (!code.trim()) return scroll()
  const r = await runInKernel(props.ws.disk, props.ws.cwd, code)
  if (r.stdout) lines.value.push({ kind: 'out', text: r.stdout.replace(/\n$/, '') })
  if (r.stderr) lines.value.push({ kind: 'err', text: r.stderr.replace(/\n$/, '') })
  if (r.cell?.result != null) lines.value.push({ kind: 'out', text: r.cell.result })
  if (kernel.note) lines.value.push({ kind: 'note', text: kernel.note })
  logCommand(props.ws, code, 'python')
  await props.ws.afterChange()
  scroll()
}

function scroll() {
  void nextTick(() => {
    if (box.value) box.value.scrollTop = box.value.scrollHeight
  })
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowUp' && history.length) {
    e.preventDefault()
    back = back < 0 ? history.length - 1 : Math.max(0, back - 1)
    input.value = history[back]!
  } else if (e.key === 'ArrowDown' && back >= 0) {
    e.preventDefault()
    back = back + 1 >= history.length ? -1 : back + 1
    input.value = back < 0 ? '' : history[back]!
  } else if (e.key === 'Tab') {
    e.preventDefault()
    input.value += '    '
  } else if (e.key === 'l' && e.ctrlKey) {
    e.preventDefault()
    lines.value = []
  } else if (e.key === 'c' && e.ctrlKey && pending.value.length) {
    e.preventDefault()
    pending.value = []
    lines.value.push({ kind: 'err', text: 'KeyboardInterrupt' })
    input.value = ''
  }
}

watch(
  () => props.active,
  (on) => {
    if (on) void nextTick(() => field.value?.focus())
  },
)
defineExpose({ submit })
</script>

<template>
  <div ref="box" class="repl" @click="field?.focus()">
    <pre v-for="(l, i) in lines" :key="i" :class="l.kind">{{ l.text }}</pre>
    <p v-if="kernel.loading" class="note">Python 불러오는 중… (처음 한 번만 조금 걸려요)</p>
    <form class="line" @submit.prevent="submit()">
      <span class="ps">{{ kernel.busy ? '' : pending.length ? '...' : '>>>' }}</span>
      <input
        ref="field"
        v-model="input"
        :disabled="kernel.busy"
        aria-label="파이썬 코드 한 줄"
        spellcheck="false"
        autocomplete="off"
        @keydown="onKey"
      />
    </form>
  </div>
</template>

<style scoped>
.repl {
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 10px 14px;
  background: #0e1217;
  color: #d8e4ee;
  font-family: var(--mono);
  font-size: 13px;
  cursor: text;
}
pre,
p {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font: inherit;
}
.in {
  color: #8fcdf0;
}
.err {
  color: #ffffff;
  text-decoration: underline;
  text-decoration-color: #5d6b78;
}
.note {
  color: #6f8597;
}
.line {
  display: flex;
  gap: 8px;
}
.ps {
  color: #8fcdf0;
}
input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: none;
  color: inherit;
  font: inherit;
}
</style>
