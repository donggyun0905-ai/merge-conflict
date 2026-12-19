<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { LOKI_URL } from '../../loki/engine'
import { plainText } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import { shellWord } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'

/**
 * 문서 작업실 · 로그 (Grafana 의 Loki 탐색처럼, docs/GAPS_PLAN.md G-5c-2): a LogQL box over every
 * server's logs. 실행 runs `logcli query` in the shell, so the terminal and this tab share the engine
 * (loki/engine.ts) and the query log the missions read.
 */
const props = defineProps<{ active: boolean; ws: Workspace }>()
const ws = props.ws

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)
async function sh(line: string) {
  buffer = ''
  await shell.run(line)
  return plainText(buffer).replace(/\r/g, '').trimEnd()
}

const query = ref('{job="nginx"}')
const since = ref('1h')
const output = ref('')
const lastCommand = ref('')
const busy = ref(false)
const hosts = ref<string[]>([])
const jobs = ref<string[]>([])

onMounted(async () => {
  hosts.value = (await sh('logcli labels host')).split('\n').filter(Boolean)
  jobs.value = (await sh('logcli labels job')).split('\n').filter(Boolean)
})

async function run() {
  const q = query.value.trim()
  if (!q || busy.value) return
  busy.value = true
  const line = `logcli query ${shellWord(q)} --since=${since.value} -q`
  try {
    output.value = await sh(line)
    lastCommand.value = line
  } finally {
    busy.value = false
  }
}

const EXAMPLES = [
  '{job="nginx"} |= " 502 "',
  '{host=~".+"} |~ "ERROR|FATAL"',
  'sum by (host) (count_over_time({host=~".+"} |~ "ERROR|FATAL" [5m]))',
]
const pick = (e: string) => {
  query.value = e
  void run()
}
const pickLabel = (name: string, value: string) => pick(`{${name}="${value}"}`)
</script>

<template>
  <section class="pane" :aria-hidden="!active">
    <div class="top">
      <label class="q">
        <span>LogQL</span>
        <input v-model="query" spellcheck="false" placeholder='{job="nginx"} |= " 502 "' @keydown.enter="run" />
      </label>
      <select v-model="since" aria-label="기간">
        <option value="15m">최근 15분</option>
        <option value="1h">최근 1시간</option>
        <option value="6h">최근 6시간</option>
        <option value="24h">최근 하루</option>
      </select>
      <button class="primary" :disabled="busy" @click="run">실행</button>
    </div>
    <div class="body">
      <aside>
        <h3>서버 (host)</h3>
        <button v-for="h in hosts" :key="h" class="name" @click="pickLabel('host', h)">{{ h }}</button>
        <h3>프로그램 (job)</h3>
        <button v-for="j in jobs" :key="j" class="name" @click="pickLabel('job', j)">{{ j }}</button>
        <h3>예시</h3>
        <button v-for="e in EXAMPLES" :key="e" class="name" :title="e" @click="pick(e)">{{ e }}</button>
      </aside>
      <div class="result">
        <p v-if="lastCommand" class="muted">
          <code>{{ lastCommand }}</code>
        </p>
        <pre v-if="output" class="mono">{{ output }}</pre>
        <p v-else class="muted">
          서버를 누르거나 LogQL 을 쓰고 실행해요. 회사 Loki 는 <code>{{ LOKI_URL }}</code>. 서버 로그는 기록된 하루치라,
          기간은 가장 새 줄부터 거꾸로 세요. 위키 "모니터링" 장에 문법이 있어요.
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
pre {
  white-space: pre-wrap;
  word-break: break-all;
}
.pane {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.top {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
}
.q {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
}
.q input {
  flex: 1;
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
input,
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
button {
  cursor: pointer;
}
button.primary {
  border-color: #2f8fd0;
  background: #e4f2fb;
}
:is(button, input, select):focus-visible {
  outline: 2px solid #2f8fd0;
}
.body {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  flex: 1;
  min-height: 0;
}
aside {
  overflow: auto;
  padding: 8px;
  border-right: 1px solid var(--line);
}
h3 {
  margin: 8px 0 4px;
  font-size: 12px;
  color: var(--muted);
}
.name {
  display: block;
  width: 100%;
  margin-bottom: 3px;
  overflow: hidden;
  border-color: transparent;
  font-family: var(--mono);
  font-size: 11px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.name:hover {
  background: #e4f2fb;
}
.result {
  overflow: auto;
  padding: 10px 14px;
}
code {
  padding: 0 4px;
  border-radius: 4px;
  background: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
}
.muted {
  color: var(--muted);
}
.small {
  font-size: 11px;
}
</style>
