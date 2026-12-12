<script setup lang="ts">
import { computed, ref } from 'vue'
import { DEFAULT_BASE, RULES, absPath, chart, fmt, numericColumns, readTable } from '../../spc/engine'
import type { Chart } from '../../spc/engine'
import { mainWorkspace } from '../../game/workspaces'
import { logCommand } from '../../terminal/workspace'

/**
 * 공정 관리도: an I-MR control chart over one CSV column, with up to two conditions (tool, chamber…).
 * The same engine as the terminal's `spc`; every chart drawn here is logged as that `spc …` line.
 */
defineProps<{ active: boolean }>()
const ws = mainWorkspace

const path = ref('~/edu-spc/thickness.csv')
const columns = ref<string[]>([])
const numeric = ref<string[]>([])
const rows = ref<Record<string, string>[]>([])
const col = ref('')
const label = ref('')
const conds = ref<{ col: string; val: string }[]>([
  { col: '', val: '' },
  { col: '', val: '' },
])
const base = ref(DEFAULT_BASE)
const result = ref<Chart | null>(null)
const error = ref('')
const loaded = ref('')

const values = (c: string) => [...new Set(rows.value.map((r) => r[c] ?? ''))].filter(Boolean).slice(0, 60)

async function load() {
  error.value = ''
  result.value = null
  const file = absPath(ws.cwd, path.value.trim())
  try {
    const t = await readTable(ws.disk, file)
    columns.value = t.columns
    rows.value = t.rows
    numeric.value = numericColumns(t.columns, t.rows)
    col.value = numeric.value[0] ?? ''
    label.value = t.columns[0] ?? ''
    conds.value = [
      { col: '', val: '' },
      { col: '', val: '' },
    ]
    loaded.value = file
  } catch {
    columns.value = []
    loaded.value = ''
    error.value = `${path.value}: 파일이 없어요`
  }
}

const quote = (a: string) => (/^[\w./:=~@,-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)

async function draw() {
  error.value = ''
  const where = conds.value.filter((c) => c.col && c.val).map((c) => [c.col, c.val] as [string, string])
  const args = [path.value.trim(), col.value, ...where.flatMap(([k, v]) => ['--where', `${k}=${v}`])]
  if (base.value !== DEFAULT_BASE) args.push('--base', String(base.value))
  if (label.value && label.value !== columns.value[0]) args.push('--label', label.value)
  logCommand(ws, ['spc', ...args].map(quote).join(' '), 'shell')
  try {
    result.value = await chart(ws.disk, {
      file: loaded.value,
      col: col.value,
      where,
      base: base.value,
      label: label.value,
    })
  } catch (e) {
    result.value = null
    error.value = (e as Error).message
  }
  await ws.afterChange()
}

// ── the picture ──────────────────────────────────────────────────────────────────────
const W = 900
const H = 300
const PAD = { l: 64, r: 16, t: 14, b: 28 }

const geo = computed(() => {
  const c = result.value
  if (!c) return null
  const lo = Math.min(c.lcl, ...c.values)
  const hi = Math.max(c.ucl, ...c.values)
  const span = hi - lo || 1
  const y0 = lo - span * 0.08
  const y1 = hi + span * 0.08
  const n = c.values.length
  const x = (i: number) => PAD.l + (n <= 1 ? 0 : (i * (W - PAD.l - PAD.r)) / (n - 1))
  const y = (v: number) => PAD.t + ((y1 - v) * (H - PAD.t - PAD.b)) / (y1 - y0)
  const bad = new Set(c.violations.map((v) => v.at))
  const pattern = new Set<number>()
  if (c.first) for (let i = c.first.from; i <= c.first.at; i++) pattern.add(i)
  return {
    x,
    y,
    line: c.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''),
    points: c.values.map((v, i) => ({ cx: x(i), cy: y(v), bad: bad.has(i), pattern: pattern.has(i), i })),
    baseEnd: x(c.base - 1),
    ticks: [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i),
  }
})

const sigmaLines = computed(() => {
  const c = result.value
  if (!c) return []
  return [1, 2, -1, -2].map((k) => c.center + k * c.sigma)
})
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">공정 관리도</strong>
      <span class="ver">I-MR · ±3σ</span>
      <input
        v-model="path"
        class="path"
        aria-label="CSV 파일"
        placeholder="~/edu-spc/thickness.csv"
        @keyup.enter="load"
      />
      <button class="primary" @click="load">불러오기</button>
    </header>

    <div v-if="columns.length" class="controls">
      <label
        >열
        <select v-model="col" aria-label="관리할 열">
          <option v-for="c in numeric" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
      <label v-for="(c, i) in conds" :key="i"
        >조건 {{ i + 1 }}
        <select v-model="c.col" :aria-label="`조건 ${i + 1} 열`" @change="c.val = ''">
          <option value="">없음</option>
          <option v-for="k in columns" :key="k" :value="k">{{ k }}</option>
        </select>
        <select v-if="c.col" v-model="c.val" :aria-label="`조건 ${i + 1} 값`">
          <option value="">고르기</option>
          <option v-for="v in values(c.col)" :key="v" :value="v">{{ v }}</option>
        </select>
      </label>
      <label
        >기준 구간
        <input v-model.number="base" type="number" min="2" class="short" aria-label="기준 구간" />
      </label>
      <label
        >점 이름
        <select v-model="label" aria-label="점 이름 열">
          <option v-for="k in columns" :key="k" :value="k">{{ k }}</option>
        </select>
      </label>
      <button class="primary" :disabled="!col" @click="draw">그리기</button>
    </div>

    <div class="body">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-else-if="!columns.length" class="empty">
        CSV 파일을 불러와서 숫자 열 하나를 골라 그려요. 터미널의 spc 와 같아요.
      </p>
      <p v-else-if="!result" class="empty">
        {{ rows.length }}줄 · 열 {{ columns.length }}개. 장비 · 챔버가 섞여 있으면 조건으로 나눠 그려요.
      </p>

      <template v-if="result && geo">
        <p class="sum" aria-label="관리 한계">
          점 {{ result.values.length }}개 · 기준 처음 {{ result.base }}개 · CL {{ fmt(result.center) }} · σ
          {{ fmt(result.sigma) }} · UCL {{ fmt(result.ucl) }} · LCL {{ fmt(result.lcl) }}
        </p>
        <svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="관리도 그림" class="chart">
          <rect :x="PAD.l" :y="PAD.t" :width="geo.baseEnd - PAD.l" :height="H - PAD.t - PAD.b" class="base" />
          <line
            v-for="(v, i) in sigmaLines"
            :key="i"
            :x1="PAD.l"
            :x2="W - PAD.r"
            :y1="geo.y(v)"
            :y2="geo.y(v)"
            class="zone"
          />
          <line :x1="PAD.l" :x2="W - PAD.r" :y1="geo.y(result.ucl)" :y2="geo.y(result.ucl)" class="limit" />
          <line :x1="PAD.l" :x2="W - PAD.r" :y1="geo.y(result.lcl)" :y2="geo.y(result.lcl)" class="limit" />
          <line :x1="PAD.l" :x2="W - PAD.r" :y1="geo.y(result.center)" :y2="geo.y(result.center)" class="center" />
          <text :x="PAD.l - 6" :y="geo.y(result.ucl) + 4" class="axis">UCL</text>
          <text :x="PAD.l - 6" :y="geo.y(result.center) + 4" class="axis">CL</text>
          <text :x="PAD.l - 6" :y="geo.y(result.lcl) + 4" class="axis">LCL</text>
          <path :d="geo.line" class="trace" />
          <template v-for="p in geo.points" :key="p.i">
            <rect v-if="p.bad" :x="p.cx - 4" :y="p.cy - 4" width="8" height="8" class="bad" />
            <circle v-else :cx="p.cx" :cy="p.cy" :r="p.pattern ? 3.6 : 2.6" :class="p.pattern ? 'pat' : 'pt'" />
          </template>
          <text v-for="t in geo.ticks" :key="t" :x="geo.x(t)" :y="H - 8" class="tick">{{ result.labels[t] }}</text>
        </svg>
        <p class="legend">
          옅은 칸: 기준 구간 · 검은 네모: 규칙에 걸린 점 · 굵은 점: 처음 벗어난 패턴 · 가는 선: ±1σ · ±2σ
        </p>

        <p v-if="!result.violations.length" class="ok">이상 없음: 모든 점이 관리 상태예요.</p>
        <template v-else>
          <p class="first" aria-label="처음 벗어난 곳">
            처음 벗어난 곳: 규칙 {{ result.first!.rule }} ({{ RULES[result.first!.rule] }}) ·
            {{ result.first!.at + 1 }}번째 {{ result.labels[result.first!.at] }} 에서 알았고, 패턴은
            {{ result.first!.from + 1 }}번째 <strong>{{ result.labels[result.first!.from] }}</strong> 부터예요.
          </p>
          <table aria-label="이상 목록">
            <thead>
              <tr>
                <th>규칙</th>
                <th>뜻</th>
                <th>알게 된 점</th>
                <th>값</th>
                <th>패턴 시작</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(v, i) in result.violations.slice(0, 30)" :key="i">
                <td>{{ v.rule }}</td>
                <td>{{ RULES[v.rule] }}</td>
                <td>{{ v.at + 1 }} · {{ result.labels[v.at] }}</td>
                <td>{{ fmt(result.values[v.at]!) }}</td>
                <td>{{ v.from + 1 }} · {{ result.labels[v.from] }}</td>
              </tr>
            </tbody>
          </table>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.ui {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
header,
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
}
header {
  background: #f3f9fd;
}
label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
}
.logo {
  font-size: 16px;
}
.ver {
  color: var(--muted);
}
.path {
  flex: 1;
  min-width: 0;
}
select,
button,
input {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: #111418;
  font: inherit;
}
.short {
  width: 64px;
}
button {
  cursor: pointer;
}
button.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px;
}
.empty,
.legend {
  color: var(--muted);
}
.error {
  color: #111418;
  font-weight: 600;
}
.sum,
.first {
  margin: 0 0 8px;
}
.chart {
  width: 100%;
  max-width: 900px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.base {
  fill: #eef7fd;
}
.zone {
  stroke: #dfe3e8;
  stroke-width: 1;
}
.limit {
  stroke: #111418;
  stroke-width: 1;
  stroke-dasharray: 5 4;
}
.center {
  stroke: #111418;
  stroke-width: 1.2;
}
.trace {
  fill: none;
  stroke: #9fb0bf;
  stroke-width: 1;
}
.pt {
  fill: #5bb4e5;
}
.pat {
  fill: #2a86c2;
}
.bad {
  fill: #111418;
}
.axis {
  fill: #5b6470;
  font-size: 11px;
  text-anchor: end;
}
.tick {
  fill: #5b6470;
  font-size: 11px;
  text-anchor: middle;
}
.ok {
  font-weight: 600;
}
table {
  border-collapse: collapse;
  margin-top: 6px;
}
th,
td {
  padding: 4px 10px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
th {
  color: var(--muted);
  font-weight: 500;
}
</style>
