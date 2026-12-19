<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { parquetCli } from '../../parquet/inspect'
import { HOME } from '../../terminal/fs'
import { logCommand } from '../../terminal/workspace'
import { ME, queueCores, readYarn, usedCores, yarnCli } from '../../yarn/engine'
import type { YarnState } from '../../yarn/engine'
import { SPARK_EVENT_DIR } from '../../python/pysparkShim'
import { durationText, readSparkApps, stageStats } from '../../spark/history'
import type { SparkAppLog } from '../../spark/history'

/**
 * Spark UI (history server): the jobs each PySpark app ran, their stages, and how many rows each task
 * handled. A task far bigger than the median is skew. The same log is a file: `cat ~/.spark-events/*.jsonl`.
 */
const props = defineProps<{ active: boolean }>()
const apps = ref<SparkAppLog[]>([])
const appId = ref('')
const jobId = ref<number | null>(null)

async function load() {
  apps.value = await readSparkApps(mainWorkspace.disk)
  if (!apps.value.some((a) => a.id === appId.value)) appId.value = apps.value[0]?.id ?? ''
}
onMounted(load)
watch(
  () => props.active,
  (on) => on && void load(),
)

const app = computed(() => apps.value.find((a) => a.id === appId.value) ?? null)
const job = computed(() => app.value?.jobs.find((j) => j.job === jobId.value) ?? null)
watch(appId, () => (jobId.value = app.value?.jobs.at(-1)?.job ?? null))

/** Parquet 보기: the terminal's `parquet meta` (parquet/inspect.ts) on a file or folder. */
const pqOpen = ref(false)
const pqPath = ref('~/edu-parquet/lake')
const pqOut = ref('')
async function pqMeta() {
  const path = pqPath.value.trim()
  if (!path) return
  const ws = mainWorkspace
  const r = await parquetCli(ws.disk, ['meta', path.replace(/^~(?=\/|$)/, HOME)], ws.cwd || HOME)
  logCommand(ws, `parquet meta ${path}`, 'shell')
  pqOut.value = r.out || r.err
}

/** YARN: the cluster's applications and queues (yarn/engine.ts, the same as the terminal's `yarn`). */
const yarnOpen = ref(false)
const yarn = ref<YarnState | null>(null)
const yarnPick = ref('')
const yarnText = ref('')
async function loadYarn() {
  yarn.value = await readYarn(mainWorkspace.disk)
}
async function yarnShow(id: string, what: 'status' | 'logs') {
  yarnPick.value = id
  const args = what === 'status' ? ['application', '-status', id] : ['logs', '-applicationId', id]
  const r = await yarnCli(mainWorkspace.disk, args)
  logCommand(mainWorkspace, `yarn ${args.join(' ')}`, 'shell')
  yarnText.value = r.out || r.err
}
async function yarnKill(id: string) {
  const r = await yarnCli(mainWorkspace.disk, ['application', '-kill', id])
  logCommand(mainWorkspace, `yarn application -kill ${id}`, 'shell')
  yarnText.value = r.out || r.err
  await loadYarn()
}
watch(yarnOpen, (on) => on && void loadYarn())

const when = (t: number) => new Date(t * 1000).toLocaleTimeString('ko-KR', { hour12: false })
const bytes = (n: number) =>
  n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MiB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KiB` : `${n} B`
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">Spark</strong>
      <span class="ver">3.5.3 · 히스토리 서버</span>
      <select v-model="appId" aria-label="애플리케이션">
        <option v-if="!apps.length" value="">실행한 앱 없음</option>
        <option v-for="a in apps" :key="a.id" :value="a.id">
          {{ a.name }} ({{ a.id }}) · 잡 {{ a.jobs.length }}개
        </option>
      </select>
      <button @click="load">새로 고침</button>
      <button :class="{ on: pqOpen }" :aria-pressed="pqOpen" @click="pqOpen = !pqOpen">Parquet 보기</button>
      <button :class="{ on: yarnOpen }" :aria-pressed="yarnOpen" @click="yarnOpen = !yarnOpen">YARN</button>
    </header>

    <section v-if="yarnOpen && yarn" class="pq yarn">
      <p class="queues">
        <span v-for="q in yarn.queues" :key="q.name"
          >큐 {{ q.name }}: 코어 {{ usedCores(yarn, q.name) }} / {{ queueCores(q) }}</span
        >
        <button @click="loadYarn">새로 고침</button>
      </p>
      <table v-if="yarn.apps.length">
        <thead>
          <tr>
            <th>앱 id</th>
            <th>이름</th>
            <th>사용자</th>
            <th>큐</th>
            <th>상태</th>
            <th>코어</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in [...yarn.apps].reverse()" :key="a.id" :class="{ on: a.id === yarnPick }">
            <td>{{ a.id }}</td>
            <td>{{ a.name }}</td>
            <td>{{ a.user }}</td>
            <td>{{ a.queue }}</td>
            <td>{{ a.state }}{{ a.final !== 'UNDEFINED' && a.final !== a.state ? ` (${a.final})` : '' }}</td>
            <td>{{ a.vcores }}</td>
            <td class="acts">
              <button @click="yarnShow(a.id, 'status')">상태</button>
              <button @click="yarnShow(a.id, 'logs')">로그</button>
              <button v-if="a.user === ME && (a.state === 'RUNNING' || a.state === 'ACCEPTED')" @click="yarnKill(a.id)">
                kill
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else class="empty">
        클러스터에 앱이 없어요. <code>spark-submit --master yarn …</code> 으로 보내면 여기 남아요.
      </p>
      <pre v-if="yarnText">{{ yarnText }}</pre>
    </section>

    <section v-if="pqOpen" class="pq">
      <form @submit.prevent="pqMeta">
        <input v-model="pqPath" aria-label="Parquet 파일이나 폴더" placeholder="~/edu-parquet/lake" />
        <button type="submit">parquet meta</button>
      </form>
      <pre v-if="pqOut">{{ pqOut }}</pre>
      <p v-else class="empty">
        파일이나 폴더 경로를 넣고 parquet meta 를 누르면 행 그룹 · 열마다 크기 · min/max 가 보여요 (터미널의
        <code>parquet meta</code> 와 같아요).
      </p>
    </section>

    <p v-if="!apps.length" class="empty">
      아직 실행한 Spark 앱이 없어요. 터미널에서 <code>spark-submit 앱.py</code> 로 실행하면 잡마다 여기에 남아요 (로그
      파일: <code>{{ SPARK_EVENT_DIR.replace('/home/intern', '~') }}</code>).
    </p>

    <div v-else-if="app" class="body">
      <section class="jobs">
        <h3>잡 (Jobs)</h3>
        <table>
          <thead>
            <tr>
              <th>잡</th>
              <th>액션</th>
              <th>스테이지</th>
              <th>태스크</th>
              <th>시간</th>
              <th>시각</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="j in [...app.jobs].reverse()"
              :key="j.job"
              :class="{ on: j.job === jobId }"
              @click="jobId = j.job"
            >
              <td>{{ j.job }}</td>
              <td>{{ j.action }}</td>
              <td>{{ j.stages.length }}</td>
              <td>{{ j.stages.reduce((n, s) => n + s.tasks.length, 0) }}</td>
              <td>{{ j.ms === undefined ? '-' : durationText(j.ms) }}</td>
              <td>{{ when(j.time) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="job" class="stages">
        <h3>
          잡 {{ job.job }} 의 스테이지 · {{ job.action }}
          <span v-if="job.executors" class="slots"
            >· 실행기 {{ job.executors }}개 × 코어 {{ job.cores }}개 = 동시에 태스크 {{ job.executors * job.cores! }}개
            · {{ durationText(job.ms ?? 0) }}</span
          >
        </h3>
        <article v-for="s in job.stages" :key="s.id" class="stage" :class="{ skew: stageStats(s).skewed }">
          <div class="s-head">
            <b>스테이지 {{ s.id }}</b>
            <span class="plan">{{ s.name }}</span>
          </div>
          <div class="nums">
            <span>태스크 {{ s.tasks.length }}개</span>
            <span v-if="s.ms !== undefined">시간 {{ durationText(s.ms) }}</span>
            <span v-if="s.taskMs?.length"
              >태스크 시간 중앙 {{ durationText(stageStats({ tasks: s.taskMs }).median) }} · 최대
              {{ durationText(stageStats({ tasks: s.taskMs }).max) }}</span
            >
            <span>빈 태스크 {{ stageStats(s).empty }}</span>
            <span
              >줄 수 최소 {{ stageStats(s).min }} · 중앙 {{ stageStats(s).median }} · 최대 {{ stageStats(s).max }}</span
            >
            <span v-if="s.input !== undefined">입력 {{ bytes(s.input) }}</span>
            <span v-if="s.filesTotal">파일 {{ s.files }} / {{ s.filesTotal }}</span>
            <span v-if="s.rowGroupsTotal">행 그룹 {{ s.rowGroups }} / {{ s.rowGroupsTotal }}</span>
            <span v-if="s.shuffleWrite">셔플 쓰기 {{ bytes(s.shuffleWrite) }}</span>
            <span v-if="stageStats(s).skewed" class="warn"
              >쏠림: 가장 큰 태스크가 중앙값의 {{ stageStats(s).ratio }}배</span
            >
          </div>
          <div class="bars" :aria-label="`스테이지 ${s.id} 태스크별 줄 수`">
            <span
              v-for="(n, i) in s.tasks.slice(0, 200)"
              :key="i"
              class="bar"
              :class="{ hot: stageStats(s).skewed && n === stageStats(s).max }"
              :style="{ height: `${stageStats(s).max ? Math.max(2, (n / stageStats(s).max) * 48) : 2}px` }"
              :title="`태스크 ${i}: ${n}줄`"
            />
          </div>
        </article>
        <p class="help">
          막대 하나가 태스크 하나 (파티션 하나) 예요. 스테이지는 셔플 (Exchange) 에서 나뉘어요. 한 태스크만 길면 그 키에
          데이터가 몰린 거예요 (쏠림): 소금 (salt) 을 붙여 나눠 집계하거나, 작은 쪽을 broadcast 로 조인해요.
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.slots {
  font-weight: normal;
  color: var(--muted);
}
.pq {
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  max-height: 50%;
  overflow: auto;
}
.yarn table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 6px;
}
.yarn th,
.yarn td {
  padding: 3px 6px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
.yarn tr.on td {
  background: #eef7fd;
}
.queues {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin: 0;
}
.acts button {
  padding: 2px 6px;
}
.pq form {
  display: flex;
  gap: 8px;
}
.pq input {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font: inherit;
}
.pq pre {
  margin: 8px 0 0;
  font-size: 12px;
  white-space: pre;
}
button.on {
  background: #dff1fc;
}
.ui {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: #f3f9fd;
}
.logo {
  font-size: 16px;
}
.ver {
  color: var(--muted);
}
select {
  flex: 1;
  min-width: 0;
}
select,
button {
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
}
button {
  cursor: pointer;
}
button:focus-visible,
select:focus-visible {
  outline: 2px solid #2f8fd0;
}
.empty {
  padding: 16px;
  color: var(--muted);
}
code {
  padding: 0 4px;
  border-radius: 4px;
  background: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
}
.body {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  flex: 1;
  min-height: 0;
}
.jobs {
  overflow-y: auto;
  border-right: 1px solid var(--line);
}
.stages {
  overflow-y: auto;
  padding: 0 12px 12px;
}
h3 {
  margin: 10px 12px 6px;
  font-size: 13px;
}
.stages h3 {
  margin: 10px 0 6px;
}
table {
  width: 100%;
  border-collapse: collapse;
}
th,
td {
  padding: 4px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
th {
  color: var(--muted);
  font-weight: 600;
}
tbody tr {
  cursor: pointer;
}
tbody tr.on {
  background: #e4f2fb;
}
.stage {
  margin-bottom: 8px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.stage.skew {
  border-color: #111418;
}
.s-head {
  display: flex;
  gap: 8px;
  align-items: baseline;
}
.plan {
  color: var(--muted);
  font-family: var(--mono);
  font-size: 12px;
}
.nums {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 4px 0 6px;
  color: var(--muted);
  font-size: 12px;
}
.warn {
  color: #111418;
  font-weight: 700;
}
.bars {
  display: flex;
  align-items: flex-end;
  gap: 1px;
  height: 50px;
  overflow: hidden;
}
.bar {
  flex: 1 1 0;
  min-width: 1px;
  max-width: 24px;
  background: #8fcdf0;
}
.bar.hot {
  background: #111418;
}
.help {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
</style>
