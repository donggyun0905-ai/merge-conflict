<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { airflowCli, loadDags, readAirflowState } from '../../airflow/state'
import type { AirflowState, DagInfo } from '../../airflow/state'
import { mainWorkspace } from '../../game/workspaces'
import { logCommand } from '../../terminal/workspace'

/**
 * The Airflow web UI, small: DAGs from ~/airflow/dags, the grid (a column per run date, a row per
 * task, a cell per task instance), a task's log, and the buttons that trigger a run, backfill a range
 * and clear a task. Every button runs the same `airflow …` command as the terminal and logs it.
 */
const props = defineProps<{ active: boolean }>()
const ws = mainWorkspace
const dags = ref<DagInfo[]>([])
const errors = ref<Record<string, string>>({})
const state = ref<AirflowState>({ dags: {} })
const dagId = ref('')
const picked = ref<{ ds: string; task: string } | null>(null)
const busy = ref(false)
const loaded = ref(false)
const output = ref('')
const runDate = ref('2026-03-10')
const fromDate = ref('2026-03-07')
const toDate = ref('2026-03-09')
const downstream = ref(true)
/** Backfill runs the days that already succeeded too (--reset-dagruns). */
const reset = ref(false)

async function load() {
  busy.value = true
  try {
    const r = await loadDags(ws.disk)
    dags.value = r.dags
    errors.value = r.errors
    state.value = await readAirflowState(ws.disk)
    if (!dags.value.some((d) => d.dag_id === dagId.value)) dagId.value = dags.value[0]?.dag_id ?? ''
  } finally {
    busy.value = false
    loaded.value = true
  }
}
onMounted(load)
watch(
  () => props.active,
  (on) => on && !busy.value && void load(),
)

const dag = computed(() => dags.value.find((d) => d.dag_id === dagId.value) ?? null)
const runs = computed(() => state.value.dags[dagId.value]?.runs ?? {})
const dates = computed(() => Object.keys(runs.value).sort().slice(-14))
const ti = computed(() => (picked.value ? runs.value[picked.value.ds]?.tasks[picked.value.task] : undefined))

async function cli(args: string[]) {
  if (busy.value) return
  busy.value = true
  const line = `airflow ${args.join(' ')}`
  logCommand(ws, line, 'shell')
  try {
    const r = await airflowCli(ws.disk, args)
    output.value = `$ ${line}\n${r.stdout}${r.stderr}`.trimEnd()
    state.value = await readAirflowState(ws.disk)
    await ws.afterChange()
  } finally {
    busy.value = false
  }
}

const trigger = () => cli(['dags', 'trigger', dagId.value, '-e', runDate.value])
const backfill = () =>
  cli([
    'dags',
    'backfill',
    dagId.value,
    '-s',
    fromDate.value,
    '-e',
    toDate.value,
    ...(reset.value ? ['--reset-dagruns'] : []),
  ])
/** A date in the header was pressed: the whole run of that day. */
const day = computed(() => (picked.value && !picked.value.task ? picked.value.ds : ''))
const clearDay = () => cli(['tasks', 'clear', dagId.value, '-s', day.value, '-e', day.value, '-y'])
function clear() {
  const p = picked.value
  if (!p) return
  void cli([
    'tasks',
    'clear',
    dagId.value,
    '-s',
    p.ds,
    '-e',
    p.ds,
    '-t',
    `^${p.task}$`,
    ...(downstream.value ? ['-d'] : []),
    '-y',
  ])
}

const NAMES: Record<string, string> = {
  success: '성공',
  failed: '실패',
  upstream_failed: '앞 작업 실패',
  skipped: '건너뜀',
  running: '실행 중',
}
const stateName = (s: string | null | undefined) => (s ? (NAMES[s] ?? s) : '아직 안 함')
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">Airflow</strong>
      <span class="ver">2.10.4</span>
      <select v-model="dagId" aria-label="DAG">
        <option v-if="!dags.length" value="">DAG 없음</option>
        <option v-for="d in dags" :key="d.dag_id" :value="d.dag_id">
          {{ d.dag_id }} · {{ d.schedule }} · dags/{{ d.file }}
        </option>
      </select>
      <button :disabled="busy" @click="load">{{ busy ? '처리 중…' : 'DAG 다시 읽기' }}</button>
    </header>

    <section v-if="Object.keys(errors).length" class="errors" aria-label="불러오지 못한 DAG">
      <b>불러오지 못한 DAG 파일 {{ Object.keys(errors).length }}개</b>
      <div v-for="(e, f) in errors" :key="f">
        <code>dags/{{ f }}</code>
        <pre>{{ e }}</pre>
      </div>
    </section>

    <p v-if="loaded && !dags.length" class="empty">
      DAG 가 없어요. <code>~/airflow/dags/</code> 에 DAG 파일 (.py) 을 두면 여기에 나와요.
    </p>

    <template v-else-if="dag">
      <div class="tools">
        <label>logical date <input v-model="runDate" type="date" aria-label="실행할 날짜" /></label>
        <button class="primary" :disabled="busy" @click="trigger">실행 (Trigger DAG)</button>
        <span class="sep" />
        <label>백필 <input v-model="fromDate" type="date" aria-label="백필 시작" /></label>
        <label>~ <input v-model="toDate" type="date" aria-label="백필 끝" /></label>
        <label><input v-model="reset" type="checkbox" /> 성공한 날도 다시</label>
        <button :disabled="busy" @click="backfill">백필 (Backfill)</button>
      </div>

      <div class="body">
        <section class="grid" aria-label="그리드">
          <table>
            <thead>
              <tr>
                <th>작업 \ 날짜</th>
                <th v-for="ds in dates" :key="ds" class="d">
                  <span :class="['run', runs[ds]?.state]" :title="`${ds} 실행: ${stateName(runs[ds]?.state)}`" />
                  <button
                    :class="['day', { on: day === ds }]"
                    :aria-label="`${ds} 실행 ${stateName(runs[ds]?.state)}`"
                    @click="picked = { ds, task: '' }"
                  >
                    {{ ds.slice(5) }}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in dag.tasks" :key="t.task_id">
                <th>
                  {{ t.task_id }}
                  <small
                    >{{ t.operator }}{{ t.retries ? ` · 재시도 ${t.retries}` : ''
                    }}{{ t.trigger_rule && t.trigger_rule !== 'all_success' ? ` · ${t.trigger_rule}` : '' }}</small
                  >
                </th>
                <td v-for="ds in dates" :key="ds">
                  <button
                    :class="[
                      'cell',
                      runs[ds]?.tasks[t.task_id]?.state ?? 'none',
                      { on: picked?.ds === ds && picked?.task === t.task_id },
                    ]"
                    :aria-label="`${t.task_id} ${ds} ${stateName(runs[ds]?.tasks[t.task_id]?.state)}`"
                    @click="picked = { ds, task: t.task_id }"
                  />
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="!dates.length" class="empty">아직 실행이 없어요. 날짜를 고르고 실행해 보세요.</p>
          <p class="legend">
            <span><i class="cell success" /> 성공</span>
            <span><i class="cell failed" /> 실패</span>
            <span><i class="cell upstream_failed" /> 앞 작업 실패</span>
            <span><i class="cell skipped" /> 건너뜀</span>
            <span><i class="cell none" /> 아직 안 함</span>
            <span>위에서 아래 순서로 돌아요 (위 작업이 끝나야 아래 작업).</span>
          </p>
        </section>

        <section class="side">
          <template v-if="picked && ti">
            <h3>{{ picked.task }} · {{ picked.ds }}</h3>
            <p class="meta">{{ stateName(ti.state) }} · 시도 {{ ti.try_number }}번 · {{ ti.duration.toFixed(2) }}초</p>
            <div class="clear">
              <label><input v-model="downstream" type="checkbox" /> 뒤 작업도 (Downstream)</label>
              <button :disabled="busy" @click="clear">지우고 다시 실행 (Clear)</button>
            </div>
            <pre class="log" aria-label="작업 로그">{{ ti.log || '(로그 없음)' }}</pre>
          </template>
          <template v-else-if="day">
            <h3>{{ day }} 실행</h3>
            <p class="meta">{{ stateName(runs[day]?.state) }} · 색은 맨 끝 작업들이 정해요</p>
            <div class="clear">
              <button :disabled="busy" @click="clearDay">이 날 전체 다시 실행 (Clear)</button>
            </div>
          </template>
          <p v-else class="empty">그리드의 칸을 누르면 그 작업의 로그가, 날짜를 누르면 그날 실행이 보여요.</p>
          <pre v-if="output" class="out" aria-label="명령 결과">{{ output }}</pre>
        </section>
      </div>
    </template>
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
.tools {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
}
header {
  background: #f3f9fd;
}
.tools {
  flex-wrap: wrap;
}
.logo {
  font-size: 16px;
}
.ver {
  color: var(--muted);
}
header select {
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
  font: inherit;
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
  cursor: default;
  opacity: 0.6;
}
button:focus-visible,
select:focus-visible,
input:focus-visible {
  outline: 2px solid var(--sky-strong);
}
.sep {
  width: 1px;
  height: 20px;
  background: var(--line);
}
.errors {
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--sky-soft);
}
.errors pre,
.log,
.out {
  margin: 4px 0 0;
  padding: 8px;
  overflow: auto;
  border-radius: 6px;
  background: var(--term-bg);
  color: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
.errors pre {
  max-height: 120px;
}
code {
  padding: 0 4px;
  border-radius: 4px;
  background: var(--sky-soft);
  font-family: var(--mono);
  font-size: 12px;
}
.empty {
  padding: 12px;
  color: var(--muted);
}
.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 380px;
  flex: 1;
  min-height: 0;
}
.grid {
  overflow: auto;
  padding: 8px 12px;
  border-right: 1px solid var(--line);
}
table {
  border-collapse: collapse;
}
th,
td {
  padding: 3px 4px;
  text-align: center;
  white-space: nowrap;
}
tbody th {
  padding-right: 12px;
  text-align: left;
  font-weight: 600;
}
tbody th small {
  display: block;
  color: var(--muted);
  font-weight: 400;
}
th.d {
  color: var(--muted);
  font-weight: 400;
  font-size: 11px;
}
.run {
  display: block;
  width: 22px;
  height: 6px;
  margin: 0 auto 2px;
  border-radius: 3px;
  background: var(--line);
}
.day {
  padding: 0 2px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 11px;
}
.day.on {
  background: var(--sky-soft);
  font-weight: 600;
}
.run.success {
  background: var(--sky-strong);
}
.run.failed {
  background: var(--accent);
}
.cell {
  display: inline-block;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: #fff;
  vertical-align: middle;
}
.cell.success {
  border-color: var(--sky-strong);
  background: var(--sky-strong);
}
.cell.failed {
  border-color: var(--accent);
  background: var(--accent);
}
.cell.upstream_failed {
  border-color: var(--faint);
  background: repeating-linear-gradient(45deg, #fff 0 3px, var(--faint) 3px 5px);
}
.cell.skipped {
  background: var(--accent-soft);
}
.cell.on {
  outline: 2px solid var(--sky);
  outline-offset: 1px;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin-top: 10px;
  color: var(--muted);
  font-size: 12px;
}
.legend .cell {
  width: 12px;
  height: 12px;
}
.side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  padding: 8px 12px;
}
h3 {
  margin: 4px 0;
  font-size: 13px;
}
.meta {
  margin: 0 0 6px;
  color: var(--muted);
}
.clear {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.log {
  flex: 1;
  min-height: 120px;
}
.out {
  max-height: 160px;
  margin-top: 8px;
}
</style>
