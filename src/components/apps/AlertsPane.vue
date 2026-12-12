<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { parseAm, readAm, receiversFor } from '../../metrics/alertmanager'
import { RULES_DIR, evalRules, readLoaded, readRuleFiles } from '../../metrics/rules'
import type { RuleStatus } from '../../metrics/rules'
import { allSeries, nowSec, readEnv } from '../../metrics/series'
import { seriesName, showValue } from '../../metrics/promql'
import { plainText } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import type { Workspace } from '../../terminal/workspace'

/**
 * 문서 작업실 · 알림 (Prometheus 의 Alerts 화면처럼): the rules Prometheus has loaded, each one
 * inactive · pending · firing with its alerts and how many times it fired in the last hour, and the
 * receiver Alertmanager would send each alert to. 다시 읽기 · 검사 run curl · promtool in the shell.
 */
const props = defineProps<{ active: boolean; ws: Workspace }>()
const ws = props.ws

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)
const lastCommand = ref('')
const output = ref('')
const statuses = ref<RuleStatus[]>([])
const loadedAt = ref(0)
const unsaved = ref(false)
const routing = ref<((labels: Record<string, string>) => string) | null>(null)
const routeError = ref('')

async function refresh() {
  const loaded = await readLoaded(ws.disk)
  loadedAt.value = loaded.time
  statuses.value = evalRules(allSeries(await readEnv(ws.disk)), nowSec(), loaded.rules)
  const onDisk = await readRuleFiles(ws.disk)
  unsaved.value = JSON.stringify(onDisk.rules) !== JSON.stringify(loaded.rules)
  try {
    const c = parseAm(await readAm(ws.disk))
    routing.value = (l) => receiversFor(c, l).join(', ')
    routeError.value = ''
  } catch (e) {
    routing.value = null
    routeError.value = (e as Error).message
  }
}
onMounted(refresh)
watch(
  () => props.active,
  (a) => a && void refresh(),
)

async function run(line: string) {
  buffer = ''
  await shell.run(line)
  lastCommand.value = line
  output.value = plainText(buffer).replace(/\r/g, '').trimEnd()
  await refresh()
}
const reload = () => run('curl -s -X POST -w "%{http_code}\\n" http://prometheus:9090/-/reload')
const check = () => run(`promtool check rules ${RULES_DIR}/*.yml`)
const ago = (s: number) => {
  const m = Math.round((nowSec() - s) / 60)
  return m < 1 ? '방금' : `${m}분 전부터`
}
const stateName = { inactive: '정상', pending: '대기 (Pending)', firing: '울림 (Firing)' }
</script>

<template>
  <section class="pane" :aria-hidden="!active">
    <div class="top">
      <button class="primary" @click="reload">규칙 다시 읽기</button>
      <button @click="check">규칙 검사</button>
      <span class="muted">
        규칙 폴더 <code>{{ RULES_DIR }}</code>
        <template v-if="loadedAt"> · 마지막으로 읽은 때 {{ new Date(loadedAt).toLocaleTimeString('ko-KR') }}</template>
      </span>
      <span v-if="unsaved" class="notice">파일이 바뀌었어요. 다시 읽어야 Prometheus 에 들어가요.</span>
    </div>
    <div class="body">
      <p v-if="lastCommand" class="muted">
        <code>{{ lastCommand }}</code>
      </p>
      <pre v-if="output" class="mono out">{{ output }}</pre>
      <p v-if="!statuses.length" class="muted">
        읽은 규칙이 없어요. <code>{{ RULES_DIR }}</code> 에 규칙 파일 (.yml) 을 두고 "규칙 다시 읽기" 를 눌러요.
      </p>
      <p v-if="routeError" class="notice">alertmanager.yml 오류: {{ routeError }}</p>
      <article v-for="s in statuses" :key="s.rule.file + s.rule.alert" :class="['rule', s.state]">
        <header>
          <strong>{{ s.rule.alert }}</strong>
          <span class="state">{{ stateName[s.state] }}</span>
          <span class="muted">지난 1시간 {{ s.firings }}번 울림</span>
          <span v-if="s.rule.labels.severity" class="tag">severity={{ s.rule.labels.severity }}</span>
        </header>
        <code class="expr">{{ s.rule.expr }}</code>
        <span class="muted small"
          >for: {{ s.rule.for ? `${s.rule.for / 60}m` : '없음 (바로 울림)' }} · {{ s.rule.group }}</span
        >
        <p v-if="s.error" class="notice">{{ s.error }}</p>
        <table v-if="s.alerts.length">
          <tbody>
            <tr v-for="a in s.alerts" :key="seriesName(a.labels)">
              <td class="mono">{{ seriesName(a.labels) }}</td>
              <td>{{ a.state === 'firing' ? '울림' : '대기' }} · {{ ago(a.activeAt) }}</td>
              <td class="mono num">{{ showValue(a.value) }}</td>
              <td v-if="routing && a.state === 'firing'">→ {{ routing(a.labels) }}</td>
            </tr>
          </tbody>
        </table>
      </article>
    </div>
  </section>
</template>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.top {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
}
button {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
button.primary {
  border-color: #2f8fd0;
  background: #e4f2fb;
}
button:focus-visible {
  outline: 2px solid #2f8fd0;
}
.body {
  overflow: auto;
  padding: 10px 14px;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
.out {
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  white-space: pre-wrap;
}
code {
  padding: 0 4px;
  border-radius: 4px;
  background: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
}
.rule {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-left: 4px solid #ccc;
  border-radius: 6px;
  background: #fff;
}
.rule.pending {
  border-left-color: #7fc4ef;
}
.rule.firing {
  border-left-color: #111;
}
.rule header {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: baseline;
}
.rule.firing .state {
  font-weight: 700;
}
.expr {
  align-self: flex-start;
}
.tag {
  padding: 0 6px;
  border: 1px solid #2f8fd0;
  border-radius: 10px;
  font-size: 11px;
}
table {
  border-collapse: collapse;
}
td {
  padding: 2px 8px;
  border-top: 1px solid var(--line);
  white-space: nowrap;
}
td.mono {
  white-space: normal;
}
.num {
  text-align: right;
}
.notice {
  font-weight: 600;
}
.muted {
  color: var(--muted);
}
.small {
  font-size: 11px;
}
</style>
