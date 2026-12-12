<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { produceLines, runKafkaTool, splitArgs, toolName } from '../../kafka/cli'
import type { ProducerSpec } from '../../kafka/cli'
import { KAFKA_VERSION, withKafka } from '../../kafka/engine'
import type { Workspace } from '../../terminal/workspace'

/**
 * A shell on the kafka-1 broker, where the bin/kafka-*.sh tools are. The console producer works
 * the real way here: a `>` prompt where each line is a message, until Ctrl+C or Ctrl+D.
 */

const props = defineProps<{ ws: Workspace; active: boolean }>()

interface Line {
  id: number
  kind: 'in' | 'out' | 'note' | 'msg'
  text: string
}
const PROMPT = '[appuser@kafka-1 ~]$'
const lines = ref<Line[]>([])
const input = ref('')
const busy = ref(false)
const producer = ref<ProducerSpec | null>(null)
let produced = 0
const history: string[] = []
let historyAt = -1
let nextId = 0
const box = ref<HTMLInputElement | null>(null)
const log = ref<HTMLElement | null>(null)

const push = (kind: Line['kind'], text: string) => {
  for (const t of text.split('\n')) lines.value.push({ id: nextId++, kind, text: t })
  if (lines.value.length > 1500) lines.value.splice(0, lines.value.length - 1500)
}

push('note', `Kafka ${KAFKA_VERSION} 브로커 kafka-1 에 접속했어요. help 를 입력하면 쓸 수 있는 명령이 나와요.`)

const HELP = [
  'kafka-topics.sh --bootstrap-server localhost:9092 --list',
  'kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic orders',
  'kafka-topics.sh --bootstrap-server localhost:9092 --create --topic payments --partitions 3 --replication-factor 3',
  'kafka-console-producer.sh --bootstrap-server localhost:9092 --topic payments --property parse.key=true --property key.separator=:',
  'kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic orders --from-beginning --max-messages 5',
  'kafka-consumer-groups.sh --bootstrap-server localhost:9092 --list',
  'kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group click-aggregator',
  'kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group settlement-batch --reset-offsets --topic orders --to-earliest --dry-run',
  'kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --describe',
  '(echo "키:값" | kafka-console-producer.sh ... 처럼 파이프도 돼요. clear 로 화면 지우기)',
]

async function runLine(text: string) {
  const line = text.trim()
  if (!line) return
  if (line === 'clear') {
    lines.value = []
    return
  }
  if (line === 'help') return push('out', HELP.join('\n'))
  // `echo ... | tool` and `printf ... | tool`: the left side becomes stdin.
  let stdin: string | null = null
  let cmd = line
  const pipe = line.indexOf(' | ')
  if (pipe >= 0) {
    const left = splitArgs(line.slice(0, pipe))
    cmd = line.slice(pipe + 3)
    if (left[0] === 'echo') stdin = `${left.slice(1).join(' ')}\n`
    else if (left[0] === 'printf') stdin = (left[1] ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t')
    else return push('out', `${left[0]}: 이 서버에서는 echo · printf 만 파이프로 넘길 수 있어요`)
  }
  const [name, ...args] = splitArgs(cmd)
  const tool = toolName(name ?? '')
  if (!tool) return push('out', `bash: ${name}: command not found`)
  const result = await runKafkaTool(props.ws.disk, tool, args, stdin)
  const shown = [...result.lines, ...(result.err ?? [])]
  if (shown.length) push('out', shown.join('\n'))
  props.ws.onCommand?.(line, 'kafka')
  if (result.producer) {
    producer.value = result.producer
    produced = 0
  }
}

async function submit(text = input.value) {
  input.value = ''
  historyAt = -1
  if (busy.value) return
  busy.value = true
  try {
    if (producer.value) {
      push('msg', text)
      const out = await withKafka(props.ws.disk, (k) => produceLines(k, producer.value!, [text], produced + 1))
      produced++
      if (out.length) {
        push('out', out.join('\n'))
        producer.value = null
      }
    } else {
      push('in', text)
      if (text.trim()) history.push(text)
      await runLine(text)
    }
    // As after a terminal command: the work is checked again (topics, messages, offsets).
    await props.ws.afterChange()
  } finally {
    busy.value = false
  }
  await nextTick()
  log.value?.scrollTo({ top: log.value.scrollHeight })
  box.value?.focus()
}

function onKey(e: KeyboardEvent) {
  if (producer.value && e.ctrlKey && (e.key === 'c' || e.key === 'd')) {
    e.preventDefault()
    push('note', e.key === 'c' ? '^C' : '')
    producer.value = null
    return
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (!history.length || producer.value) return
    e.preventDefault()
    const at = historyAt < 0 ? history.length : historyAt
    historyAt = Math.min(history.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1)))
    input.value = history[historyAt] ?? ''
    if (historyAt >= history.length) historyAt = -1
  } else if (e.key === 'c' && e.ctrlKey && input.value) {
    e.preventDefault()
    push('in', `${input.value}^C`)
    input.value = ''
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
      <div v-for="l in lines" :key="l.id" :class="['line', l.kind]">
        <template v-if="l.kind === 'in'"
          ><span class="prompt">{{ PROMPT }}</span> {{ l.text }}</template
        >
        <template v-else-if="l.kind === 'msg'"><span class="prompt">&gt;</span>{{ l.text }}</template>
        <template v-else>{{ l.text }}</template>
      </div>
    </div>
    <p v-if="producer" class="hint">{{ producer.topic }} 에 보낼 메시지를 한 줄씩 입력해요. 끝내려면 Ctrl+C</p>
    <form class="entry" @submit.prevent="submit()">
      <label for="kafka-input" class="prompt">{{ producer ? '>' : PROMPT }}</label>
      <input
        id="kafka-input"
        ref="box"
        v-model="input"
        autocomplete="off"
        spellcheck="false"
        :disabled="busy"
        @keydown="onKey"
      />
    </form>
  </section>
</template>

<style scoped>
.console {
  display: grid;
  grid-template-rows: 1fr auto auto;
  height: 100%;
  min-height: 0;
  background: #0e1217;
  color: #dbe9f4;
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', 'Malgun Gothic', monospace;
  font-size: 12.5px;
}
.log {
  overflow: auto;
  padding: 12px 14px 4px;
  white-space: pre;
  tab-size: 8;
  line-height: 1.35;
}
.line {
  margin: 0;
  min-height: 1.35em;
}
.line.note {
  color: #6f8597;
}
.line.in,
.line.msg {
  color: #fff;
}
.prompt {
  color: #8fcdf0;
}
.hint {
  margin: 0;
  padding: 4px 14px;
  color: #111418;
  background: #8fcdf0;
  font-size: 12px;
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
