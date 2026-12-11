<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ALLOCATABLE, KUBE_VERSION, NODES, age, kubectl, memText, snapshot } from '../../k8s/engine'
import type { JobView, K8sState, PodView } from '../../k8s/engine'
import { mainWorkspace } from '../../game/workspaces'
import { logCommand } from '../../terminal/workspace'

/**
 * A small Lens: the company dev cluster by namespace (pods, deployments, jobs, cronjobs, secrets,
 * nodes, events), a pod's describe and logs, and the buttons that apply YAML, scale, delete, run a
 * CronJob now and change memory. Every button runs the same `kubectl …` line as the terminal and
 * logs it. Pod states move with the clock, so the lists refresh every two seconds while open.
 */
const props = defineProps<{ active: boolean }>()
const ws = mainWorkspace
type Tab = 'pods' | 'deploy' | 'jobs' | 'cron' | 'secrets' | 'nodes' | 'events'
const tab = ref<Tab>('pods')
const ns = ref('default')
const state = ref<K8sState | null>(null)
const pods = ref<PodView[]>([])
const jobs = ref<JobView[]>([])
const now = ref(Date.now())
const busy = ref(false)
const output = ref('')
const detail = ref('')
const logs = ref('')

const yamlPath = ref('~/edu-k8s/web.yaml')
const pickedPod = ref('')
const pickedDeploy = ref('')
const pickedJob = ref('')
const pickedCron = ref('')
const replicas = ref(3)
const reqMem = ref('')
const limMem = ref('')
const jobName = ref('')
const secretName = ref('')
const secretKey = ref('password')
const secretValue = ref('')

async function refresh() {
  const snap = await snapshot(ws.disk)
  state.value = snap.state
  pods.value = snap.pods
  jobs.value = snap.jobs
  now.value = snap.now
}

let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  void refresh()
  timer = setInterval(() => props.active && !busy.value && void refresh(), 2000)
})
onUnmounted(() => timer && clearInterval(timer))
watch(
  () => props.active,
  (on) => on && void refresh(),
)

const quote = (a: string) => (/^[\w./:=~@,-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)

/** Run one kubectl line like the terminal would: logged, output shown, missions checked. */
async function run(args: string[], show: 'output' | 'detail' | 'logs' = 'output') {
  busy.value = true
  const line = `kubectl ${args.map(quote).join(' ')}`
  logCommand(ws, line, 'shell')
  try {
    const r = await kubectl(ws.disk, args, ws.cwd)
    const text = r.out + (r.code && show === 'output' ? `\n(종료 코드 ${r.code})` : '')
    if (show === 'output') output.value = `$ ${line}\n${text}`
    else if (show === 'detail') detail.value = text
    else logs.value = text
    await refresh()
    await ws.afterChange()
  } finally {
    busy.value = false
  }
}

const nsArgs = computed(() => ['-n', ns.value])
const inNs = computed(() => pods.value.filter((p) => p.ns === ns.value))
const deploys = computed(() => state.value?.deployments.filter((d) => d.ns === ns.value) ?? [])
const jobList = computed(() => jobs.value.filter((j) => j.job.ns === ns.value))
const crons = computed(() => state.value?.cronjobs.filter((c) => c.ns === ns.value) ?? [])
const secrets = computed(() => state.value?.secrets.filter((c) => c.ns === ns.value) ?? [])
const events = computed(() =>
  [...(state.value?.events ?? []), ...pods.value.flatMap((p) => p.events)]
    .filter((e) => e.ns === ns.value && e.at <= now.value)
    .sort((a, b) => b.at - a.at)
    .slice(0, 40),
)

async function openPod(name: string) {
  pickedPod.value = name
  tab.value = 'pods'
  await run(['describe', 'pod', name, ...nsArgs.value], 'detail')
  await run(['logs', name, ...nsArgs.value], 'logs')
}
const previousLogs = () => run(['logs', pickedPod.value, '--previous', ...nsArgs.value], 'logs')

function pickDeploy(name: string) {
  pickedDeploy.value = name
  const d = deploys.value.find((x) => x.name === name)
  if (!d) return
  replicas.value = d.replicas
  reqMem.value = d.spec.reqMem ? memText(d.spec.reqMem) : ''
  limMem.value = d.spec.limMem ? memText(d.spec.limMem) : ''
}

function pickCron(name: string) {
  pickedCron.value = name
  const c = crons.value.find((x) => x.name === name)
  if (!c) return
  reqMem.value = c.spec.reqMem ? memText(c.spec.reqMem) : ''
  limMem.value = c.spec.limMem ? memText(c.spec.limMem) : ''
  const n = jobs.value.filter((j) => j.job.from === name).length + 1
  jobName.value = `${name}-manual-${n}`
}

function setResources(kind: 'deploy' | 'cronjob', name: string) {
  const args = ['set', 'resources', `${kind}/${name}`]
  if (limMem.value.trim()) args.push(`--limits=memory=${limMem.value.trim()}`)
  if (reqMem.value.trim()) args.push(`--requests=memory=${reqMem.value.trim()}`)
  void run([...args, ...nsArgs.value])
}

function openNodes() {
  tab.value = 'nodes'
  void run(['get', 'nodes'], 'detail')
}

const statusClass = (s: string) =>
  s === 'Running' || s === 'Completed' || s === 'Complete' ? 'ok' : s === 'Pending' ? 'wait' : 'bad'
const jobOf = (name: string) => jobList.value.find((j) => j.job.name === name)
const usedOn = (node: string) =>
  pods.value
    .filter((p) => p.node === node && (p.phase === 'Running' || p.phase === 'Pending'))
    .reduce((a, p) => a + p.spec.reqMem, 0)
</script>

<template>
  <div class="ui">
    <header>
      <strong class="logo">Kubernetes</strong>
      <span class="ver">corp-dev · {{ KUBE_VERSION }}</span>
      <label>
        네임스페이스
        <select v-model="ns" aria-label="네임스페이스">
          <option v-for="n in state?.namespaces ?? ['default', 'data']" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <span class="sep" />
      <input v-model="yamlPath" class="path" aria-label="YAML 파일" placeholder="~/edu-k8s/web.yaml" />
      <button class="primary" :disabled="busy" @click="run(['apply', '-f', yamlPath])">적용 (apply)</button>
      <button :disabled="busy" @click="run(['delete', '-f', yamlPath])">파일로 지우기</button>
    </header>
    <nav role="tablist">
      <button
        v-for="[id, label] in [
          ['pods', `파드 ${inNs.length}`],
          ['deploy', `디플로이먼트 ${deploys.length}`],
          ['jobs', `잡 ${jobList.length}`],
          ['cron', `크론잡 ${crons.length}`],
          ['secrets', `시크릿 ${secrets.length}`],
          ['nodes', '노드'],
          ['events', '이벤트'],
        ] as [Tab, string][]"
        :key="id"
        role="tab"
        :aria-selected="tab === id"
        :class="{ on: tab === id }"
        @click="id === 'nodes' ? openNodes() : (tab = id)"
      >
        {{ label }}
      </button>
    </nav>

    <div class="body">
      <section class="list">
        <table v-if="tab === 'pods'" aria-label="파드 목록">
          <thead>
            <tr>
              <th>이름</th>
              <th>준비</th>
              <th>상태</th>
              <th>재시작</th>
              <th>나이</th>
              <th>노드</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in inNs" :key="p.name" :class="{ on: pickedPod === p.name }" @click="openPod(p.name)">
              <td>
                <button class="link" @click.stop="openPod(p.name)">{{ p.name }}</button>
              </td>
              <td>{{ p.ready ? 1 : 0 }}/1</td>
              <td :class="statusClass(p.status)">{{ p.status }}</td>
              <td>{{ p.restarts }}</td>
              <td>{{ age(p.created, now) }}</td>
              <td>{{ p.node ?? '-' }}</td>
            </tr>
          </tbody>
        </table>

        <table v-else-if="tab === 'deploy'" aria-label="디플로이먼트 목록">
          <thead>
            <tr>
              <th>이름</th>
              <th>준비</th>
              <th>이미지</th>
              <th>메모리 (요청 / 한도)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in deploys" :key="d.name" :class="{ on: pickedDeploy === d.name }" @click="pickDeploy(d.name)">
              <td>
                <button class="link" @click.stop="pickDeploy(d.name)">{{ d.name }}</button>
              </td>
              <td>{{ inNs.filter((p) => p.owner === d.name && p.ready).length }}/{{ d.replicas }}</td>
              <td class="mono">{{ d.spec.image.replace('registry.corp.local/', '') }}</td>
              <td>
                {{ d.spec.reqMem ? memText(d.spec.reqMem) : '-' }} / {{ d.spec.limMem ? memText(d.spec.limMem) : '-' }}
              </td>
            </tr>
          </tbody>
        </table>

        <table v-else-if="tab === 'jobs'" aria-label="잡 목록">
          <thead>
            <tr>
              <th>이름</th>
              <th>상태</th>
              <th>실패</th>
              <th>나이</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="j in jobList"
              :key="j.job.name"
              :class="{ on: pickedJob === j.job.name }"
              @click="pickedJob = j.job.name"
            >
              <td>
                <button class="link" @click.stop="pickedJob = j.job.name">{{ j.job.name }}</button>
              </td>
              <td :class="statusClass(j.status)">{{ j.status }}</td>
              <td>{{ j.failed }}</td>
              <td>{{ age(j.job.created, now) }}</td>
            </tr>
          </tbody>
        </table>

        <table v-else-if="tab === 'cron'" aria-label="크론잡 목록">
          <thead>
            <tr>
              <th>이름</th>
              <th>시간표</th>
              <th>이미지</th>
              <th>메모리 (요청 / 한도)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in crons" :key="c.name" :class="{ on: pickedCron === c.name }" @click="pickCron(c.name)">
              <td>
                <button class="link" @click.stop="pickCron(c.name)">{{ c.name }}</button>
              </td>
              <td class="mono">{{ c.schedule }}</td>
              <td class="mono">{{ c.spec.image.replace('registry.corp.local/', '') }}</td>
              <td>
                {{ c.spec.reqMem ? memText(c.spec.reqMem) : '-' }} / {{ c.spec.limMem ? memText(c.spec.limMem) : '-' }}
              </td>
            </tr>
          </tbody>
        </table>

        <div v-else-if="tab === 'secrets'">
          <table aria-label="시크릿 목록">
            <thead>
              <tr>
                <th>이름</th>
                <th>키</th>
                <th>나이</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="x in secrets" :key="x.name">
                <td>{{ x.name }}</td>
                <td>{{ Object.keys(x.data).join(', ') }}</td>
                <td>{{ age(x.created, now) }}</td>
              </tr>
            </tbody>
          </table>
          <h3>새 시크릿 (값은 클러스터에만, YAML · Git 에는 이름만)</h3>
          <div class="row">
            <input v-model="secretName" aria-label="시크릿 이름" placeholder="이름" />
            <input v-model="secretKey" aria-label="시크릿 키" placeholder="키" class="short" />
            <input v-model="secretValue" aria-label="시크릿 값" placeholder="값" type="password" />
            <button
              class="primary"
              :disabled="busy || !secretName || !secretKey"
              @click="
                run([
                  'create',
                  'secret',
                  'generic',
                  secretName,
                  `--from-literal=${secretKey}=${secretValue}`,
                  ...nsArgs,
                ])
              "
            >
              만들기
            </button>
          </div>
        </div>

        <div v-else-if="tab === 'nodes'">
          <table aria-label="노드 목록">
            <thead>
              <tr>
                <th>노드</th>
                <th>상태</th>
                <th>요청된 메모리 / 줄 수 있는 메모리</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="n in NODES" :key="n">
                <td>{{ n }}</td>
                <td class="ok">Ready</td>
                <td>
                  <span class="meter"
                    ><i :style="{ width: `${Math.min(100, (usedOn(n) / ALLOCATABLE) * 100)}%` }"
                  /></span>
                  {{ memText(usedOn(n)) }} / {{ memText(ALLOCATABLE) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <table v-else aria-label="이벤트">
          <thead>
            <tr>
              <th>언제</th>
              <th>종류</th>
              <th>이유</th>
              <th>대상</th>
              <th>내용</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(e, i) in events" :key="i">
              <td>{{ age(e.at, now) }}</td>
              <td :class="e.type === 'Warning' ? 'bad' : ''">{{ e.type }}</td>
              <td>{{ e.reason }}</td>
              <td class="mono">{{ e.object }}</td>
              <td class="msg">{{ e.message }}</td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="
            tab !== 'nodes' &&
            tab !== 'events' &&
            tab !== 'secrets' &&
            !(tab === 'pods' ? inNs : tab === 'deploy' ? deploys : tab === 'jobs' ? jobList : crons).length
          "
          class="empty"
        >
          {{ ns }} 네임스페이스에 없어요. 위 칸에 YAML 파일 경로를 쓰고 적용해요.
        </p>
      </section>

      <section class="side">
        <template v-if="tab === 'pods' && pickedPod">
          <div class="row">
            <b>{{ pickedPod }}</b>
            <button :disabled="busy" @click="previousLogs">죽기 전 로그 (--previous)</button>
            <button :disabled="busy" @click="run(['delete', 'pod', pickedPod, ...nsArgs])">파드 지우기 (delete)</button>
          </div>
          <pre class="text" aria-label="파드 상태">{{ detail }}</pre>
          <h3>로그</h3>
          <pre class="text" aria-label="파드 로그">{{ logs || '(출력 없음)' }}</pre>
        </template>

        <template v-else-if="tab === 'deploy' && pickedDeploy">
          <b>{{ pickedDeploy }}</b>
          <div class="row">
            <label
              >파드 수 <input v-model.number="replicas" type="number" min="0" class="short" aria-label="파드 수"
            /></label>
            <button
              class="primary"
              :disabled="busy"
              @click="run(['scale', `deploy/${pickedDeploy}`, `--replicas=${replicas}`, ...nsArgs])"
            >
              늘리기 · 줄이기 (scale)
            </button>
          </div>
          <div class="row">
            <label>요청 <input v-model="reqMem" class="short" aria-label="메모리 요청" placeholder="256Mi" /></label>
            <label>한도 <input v-model="limMem" class="short" aria-label="메모리 한도" placeholder="512Mi" /></label>
            <button :disabled="busy" @click="setResources('deploy', pickedDeploy)">
              메모리 바꾸기 (set resources)
            </button>
          </div>
          <div class="row">
            <button :disabled="busy" @click="run(['rollout', 'restart', `deploy/${pickedDeploy}`, ...nsArgs])">
              다시 띄우기 (restart)
            </button>
            <button :disabled="busy" @click="run(['rollout', 'undo', `deploy/${pickedDeploy}`, ...nsArgs])">
              이전 버전으로 (undo)
            </button>
            <button :disabled="busy" @click="run(['rollout', 'history', `deploy/${pickedDeploy}`, ...nsArgs])">
              기록
            </button>
          </div>
        </template>

        <template v-else-if="tab === 'jobs' && pickedJob && jobOf(pickedJob)">
          <div class="row">
            <b>{{ pickedJob }}</b>
            <button :disabled="busy" @click="run(['describe', 'job', pickedJob, ...nsArgs])">자세히</button>
            <button :disabled="busy" @click="run(['delete', 'job', pickedJob, ...nsArgs])">잡 지우기</button>
          </div>
          <p class="meta">
            시도마다 파드가 하나 (backoffLimit {{ jobOf(pickedJob)!.job.backoffLimit }} 번까지 다시). 메모리 요청
            {{ memText(jobOf(pickedJob)!.job.spec.reqMem) }} / 한도 {{ memText(jobOf(pickedJob)!.job.spec.limMem) }}
          </p>
          <ul class="pods">
            <li v-for="p in jobOf(pickedJob)!.pods" :key="p.name">
              <button class="link" @click="openPod(p.name)">{{ p.name }}</button>
              <span :class="statusClass(p.status)">{{ p.status }}</span>
              <span>{{ age(p.created, now) }}</span>
            </li>
          </ul>
        </template>

        <template v-else-if="tab === 'cron' && pickedCron">
          <b>{{ pickedCron }}</b>
          <div class="row">
            <input v-model="jobName" aria-label="잡 이름" />
            <button
              class="primary"
              :disabled="busy || !jobName"
              @click="run(['create', 'job', jobName, `--from=cronjob/${pickedCron}`, ...nsArgs])"
            >
              지금 한 번 실행 (create job)
            </button>
          </div>
          <div class="row">
            <label>요청 <input v-model="reqMem" class="short" aria-label="메모리 요청" placeholder="384Mi" /></label>
            <label>한도 <input v-model="limMem" class="short" aria-label="메모리 한도" placeholder="512Mi" /></label>
            <button :disabled="busy" @click="setResources('cronjob', pickedCron)">메모리 바꾸기 (set resources)</button>
          </div>
        </template>

        <pre v-else-if="tab === 'nodes'" class="text" aria-label="노드">{{ detail }}</pre>
        <p v-else class="empty">왼쪽에서 하나를 고르면 자세한 것과 버튼이 나와요.</p>

        <pre v-if="output" class="out" aria-label="명령 결과">{{ output }}</pre>
      </section>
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
header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: #f3f9fd;
}
header label {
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
.sep {
  width: 1px;
  height: 20px;
  background: var(--line);
}
.path {
  flex: 1;
  min-width: 0;
}
nav {
  display: flex;
  gap: 4px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
}
nav button.on {
  border-color: var(--accent);
  background: var(--sky-soft);
  font-weight: 600;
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
button.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  text-align: left;
}
button:disabled {
  cursor: default;
  opacity: 0.6;
}
button:focus-visible,
input:focus-visible,
select:focus-visible {
  outline: 2px solid var(--sky-strong);
}
.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 460px;
  flex: 1;
  min-height: 0;
}
.list,
.side {
  min-height: 0;
  overflow: auto;
  padding: 8px 12px;
}
.list {
  border-right: 1px solid var(--line);
}
.side {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
table {
  width: 100%;
  border-collapse: collapse;
}
th,
td {
  padding: 4px 6px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
th {
  color: var(--muted);
  font-weight: 400;
  font-size: 12px;
}
tbody tr {
  cursor: pointer;
}
tr.on {
  background: var(--sky-soft);
}
td.msg {
  white-space: normal;
}
.ok {
  color: var(--ink);
}
.wait {
  color: var(--muted);
}
.bad {
  font-weight: 700;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.row label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
}
input.short {
  width: 80px;
}
h3 {
  margin: 8px 0 2px;
  font-size: 13px;
}
.meta,
.empty {
  margin: 0;
  color: var(--muted);
}
.text,
.out {
  margin: 0;
  padding: 8px;
  overflow: auto;
  border-radius: 6px;
  background: var(--term-bg);
  color: #e4f2fb;
  font-family: var(--mono);
  font-size: 12px;
  font-variant-ligatures: none;
  white-space: pre-wrap;
}
.text {
  max-height: 300px;
}
.out {
  max-height: 160px;
}
.pods {
  margin: 0;
  padding: 0;
  list-style: none;
}
.pods li {
  display: flex;
  gap: 10px;
  padding: 3px 0;
  border-bottom: 1px solid var(--line);
}
.meter {
  display: inline-block;
  width: 80px;
  height: 8px;
  margin-right: 6px;
  border-radius: 4px;
  background: var(--line);
  vertical-align: middle;
}
.meter i {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: var(--sky-strong);
}
</style>
