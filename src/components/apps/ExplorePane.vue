<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { PromQLError, range, seriesName, showValue } from '../../metrics/promql'
import { PROM_URL, RETENTION, allSeries, nowSec, readEnv } from '../../metrics/series'
import type { Labels } from '../../metrics/series'
import { plainText } from '../../terminal/io'
import { createShell } from '../../terminal/shell'
import { shellWord } from '../../terminal/gitView'
import type { Workspace } from '../../terminal/workspace'

/**
 * 문서 작업실 · 탐색 (Grafana Explore 처럼): a PromQL box, the result table and a line graph of the
 * last 15 minutes or hour. 실행 runs `promtool query instant` in the shell (the same engine and query
 * log as the terminal), the graph is the same expression evaluated over time.
 */
const props = defineProps<{ active: boolean; ws: Workspace }>()
const ws = props.ws

let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, ws)

const expr = ref('up')
const span = ref(900)
const names = ref<string[]>([])
const output = ref('')
const lastCommand = ref('')
const error = ref('')
const busy = ref(false)
const lines = ref<{ labels: Labels; points: [number, number][] }[]>([])

onMounted(async () => {
  const series = allSeries(await readEnv(ws.disk))
  names.value = [...new Set(series.map((s) => s.labels.__name__!))].sort()
})

async function run() {
  const e = expr.value.trim()
  if (!e || busy.value) return
  busy.value = true
  error.value = ''
  buffer = ''
  const line = `promtool query instant ${PROM_URL} ${shellWord(e)}`
  try {
    await shell.run(line)
    lastCommand.value = line
    output.value = plainText(buffer).replace(/\r/g, '').trimEnd()
    const now = nowSec()
    try {
      const series = allSeries(await readEnv(ws.disk))
      lines.value = range(series, now, e, now - span.value, now, span.value <= 900 ? 15 : 60).slice(0, 8)
    } catch (err) {
      lines.value = []
      if (err instanceof PromQLError) error.value = err.message
      else throw err
    }
  } finally {
    busy.value = false
  }
}

const rows = computed(() =>
  output.value
    .split('\n')
    .map((l) => l.match(/^(.*) => (\S+) @\[/))
    .filter((m) => !!m)
    .map((m) => ({ series: m![1]!, value: m![2]! })),
)

const W = 620
const H = 200
const PAD = { l: 52, r: 10, t: 10, b: 22 }
const chart = computed(() => {
  const pts = lines.value.flatMap((l) => l.points).filter(([, v]) => Number.isFinite(v))
  if (!pts.length) return null
  const t0 = Math.min(...pts.map(([t]) => t))
  const t1 = Math.max(...pts.map(([t]) => t))
  const max = Math.max(...pts.map(([, v]) => v), 0) || 1
  const min = Math.min(...pts.map(([, v]) => v), 0)
  const x = (t: number) => PAD.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r)
  const y = (v: number) => H - PAD.b - ((v - min) / (max - min || 1)) * (H - PAD.t - PAD.b)
  return {
    max,
    min,
    y,
    paths: lines.value.map((l) =>
      l.points
        .filter(([, v]) => Number.isFinite(v))
        .map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`)
        .join(' '),
    ),
  }
})
const tones = ['#2f8fd0', '#111', '#7fc4ef', '#666', '#1b5f8f', '#999', '#a9d8f5', '#333']
const tick = (v: number) =>
  Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : showValue(Math.round(v * 1000) / 1000)
const EXAMPLES = [
  'up',
  'rate(http_requests_total[5m])',
  'sum by (route) (rate(http_requests_total[5m]))',
  'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))',
]
const pick = (e: string) => {
  expr.value = e
  void run()
}
</script>

<template>
  <section class="pane" :aria-hidden="!active">
    <div class="top">
      <label class="q">
        <span>PromQL</span>
        <input v-model="expr" spellcheck="false" placeholder="rate(http_requests_total[5m])" @keydown.enter="run" />
      </label>
      <select v-model.number="span" aria-label="그래프 범위">
        <option :value="900">최근 15분</option>
        <option :value="RETENTION">최근 1시간</option>
      </select>
      <button class="primary" :disabled="busy" @click="run">실행</button>
    </div>
    <div class="body">
      <aside>
        <h3>지표 이름</h3>
        <button v-for="n in names" :key="n" class="name" :title="n" @click="pick(n)">{{ n }}</button>
        <h3>예시</h3>
        <button v-for="e in EXAMPLES" :key="e" class="name" :title="e" @click="pick(e)">{{ e }}</button>
      </aside>
      <div class="result">
        <p v-if="lastCommand" class="muted">
          <code>{{ lastCommand }}</code>
        </p>
        <svg v-if="chart" :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="시간에 따른 값">
          <line
            v-for="g in [0, 0.5, 1]"
            :key="g"
            :x1="PAD.l"
            :x2="W - PAD.r"
            :y1="chart.y(chart.min + (chart.max - chart.min) * g)"
            :y2="chart.y(chart.min + (chart.max - chart.min) * g)"
            class="gridline"
          />
          <text
            v-for="g in [0, 0.5, 1]"
            :key="`t${g}`"
            :x="PAD.l - 4"
            :y="chart.y(chart.min + (chart.max - chart.min) * g) + 3"
            class="ytick"
          >
            {{ tick(chart.min + (chart.max - chart.min) * g) }}
          </text>
          <path
            v-for="(d, i) in chart.paths"
            :key="i"
            :d="d"
            :stroke="tones[i % tones.length]"
            fill="none"
            stroke-width="1.6"
          />
        </svg>
        <p v-if="error" class="error">{{ error }}</p>
        <table v-if="rows.length">
          <thead>
            <tr>
              <th />
              <th>시계열</th>
              <th>값</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in rows" :key="r.series">
              <td><span class="swatch" :style="{ background: i < 8 ? tones[i] : '#ccc' }" /></td>
              <td class="mono">{{ r.series }}</td>
              <td class="mono num">{{ r.value }}</td>
            </tr>
          </tbody>
        </table>
        <pre v-else-if="output" class="mono">{{ output }}</pre>
        <p v-else class="muted">
          지표 이름을 누르거나 PromQL 을 쓰고 실행해요. 회사 Prometheus 는 <code>{{ PROM_URL }}</code>, 최근 1시간이
          있어요. 위키 "모니터링" 장에 함수가 있어요.
        </p>
        <p v-if="lines.length && seriesName(lines[0]!.labels)" class="muted small">
          그래프는 위 식을 시간마다 계산한 값이에요 (최대 8줄).
        </p>
      </div>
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
svg {
  width: 100%;
  max-width: 720px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.gridline {
  stroke: #e5e5e5;
}
.ytick {
  fill: var(--muted);
  font-size: 10px;
  text-anchor: end;
}
table {
  margin-top: 10px;
  border-collapse: collapse;
}
th,
td {
  padding: 3px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.num {
  text-align: right;
}
.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
}
.error {
  color: #111;
  font-weight: 600;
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
