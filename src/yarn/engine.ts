import type { Disk } from '../terminal/fs'

/**
 * YARN, the company cluster's resource manager (docs/GAPS_PLAN.md G-11c). One JSON state file keeps
 * the queues (a share of the cluster's cores each), the applications (id, name, user, queue, state,
 * cores, memory, diagnostics) and their container logs. `spark-submit --master yarn` asks it for
 * room (`submit`), runs the practice Spark, then reports how the run ended (`finish`). The `yarn`
 * command and the Spark UI app's YARN view read and change the same state.
 */

export const YARN_STATE = '/var/lib/mc/yarn/state.json'
export const HADOOP_VERSION = '3.3.6'
export const CLUSTER_CORES = 64
export const CLUSTER_MB = 8 * 64 * 1024
/** yarn.scheduler.maximum-allocation-mb: the biggest container one executor can ask for. */
export const MAX_CONTAINER_MB = 16_384
export const ME = 'intern'
const RM = 'http://rm-01.dativus.internal:8088'

export type AppState = 'ACCEPTED' | 'RUNNING' | 'FINISHED' | 'FAILED' | 'KILLED'

export interface YarnApp {
  id: string
  name: string
  user: string
  queue: string
  type: string
  state: AppState
  final: 'UNDEFINED' | 'SUCCEEDED' | 'FAILED' | 'KILLED'
  /** Executors × cores (plus one for the driver while it runs). */
  vcores: number
  memoryMb: number
  started: number
  finished: number | null
  diagnostics: string
  logs: string
  /** What a Spark app asked for per executor (spark-submit), when known. */
  executorMb?: number
  overheadMb?: number
}

export interface YarnQueue {
  name: string
  /** Share of the cluster in %, and the most it may borrow. */
  capacity: number
  maxCapacity: number
}

export interface YarnState {
  clusterTs: number
  nextId: number
  queues: YarnQueue[]
  apps: YarnApp[]
}

export function freshYarn(): YarnState {
  return {
    clusterTs: 1_771_000_000_000,
    nextId: 1,
    queues: [
      { name: 'default', capacity: 30, maxCapacity: 50 },
      { name: 'dataplatform', capacity: 50, maxCapacity: 50 },
      { name: 'adhoc', capacity: 20, maxCapacity: 30 },
    ],
    apps: [],
  }
}

export async function readYarn(disk: Disk): Promise<YarnState> {
  try {
    return JSON.parse(await disk.readText(YARN_STATE)) as YarnState
  } catch {
    return freshYarn()
  }
}

export async function saveYarn(disk: Disk, s: YarnState) {
  await disk.mkdirp(YARN_STATE.slice(0, YARN_STATE.lastIndexOf('/')))
  await disk.writeText(YARN_STATE, JSON.stringify(s))
}

export const appId = (s: YarnState, n: number) => `application_${s.clusterTs}_${String(n).padStart(4, '0')}`

/** Most cores a queue may use. */
export const queueCores = (q: YarnQueue) => Math.floor((CLUSTER_CORES * q.maxCapacity) / 100)
/** Cores the queue's running apps hold. */
export const usedCores = (s: YarnState, queue: string) =>
  s.apps.filter((a) => a.queue === queue && a.state === 'RUNNING').reduce((n, a) => n + a.vcores, 0)

/** For setups: an application as if it had been submitted earlier. */
export function seedApp(s: YarnState, app: Omit<YarnApp, 'id'>): YarnApp {
  const full = { ...app, id: appId(s, s.nextId++) }
  s.apps.push(full)
  return full
}

/** '4g' · '4096m' · '512' (MB) → MB. */
export function mb(v: string | undefined, fallback: number): number {
  if (!v) return fallback
  const m = /^(\d+(?:\.\d+)?)\s*([kmgt]?)b?$/i.exec(v.trim())
  if (!m) return fallback
  const n = Number(m[1])
  const unit = m[2]!.toLowerCase()
  return Math.round(unit === 'g' ? n * 1024 : unit === 't' ? n * 1024 * 1024 : unit === 'k' ? n / 1024 : n)
}

export interface SubmitAsk {
  name: string
  queue: string
  executors: number
  cores: number
  executorMb: number
  overheadMb: number
}

/** What a Spark app asks YARN for: executors × cores, plus the driver's container. */
export const askCores = (a: SubmitAsk) => a.executors * a.cores + 1
export const askMb = (a: SubmitAsk) => a.executors * (a.executorMb + a.overheadMb) + 1024 + 384

/**
 * Ask for room. RUNNING when it fits the queue now, ACCEPTED (waiting) when the queue's running apps
 * hold too much, an error when the queue does not exist or one executor is bigger than any container.
 */
export function submit(s: YarnState, ask: SubmitAsk, now = Date.now()): { app?: YarnApp; error?: string } {
  const q = s.queues.find((x) => x.name === ask.queue)
  if (!q)
    return {
      error: `org.apache.hadoop.yarn.exceptions.YarnException: Failed to submit application to YARN : Application is submitted to an unknown queue: ${ask.queue} (큐: ${s.queues.map((x) => x.name).join(' · ')})`,
    }
  if (ask.executorMb + ask.overheadMb > MAX_CONTAINER_MB)
    return {
      error: `java.lang.IllegalArgumentException: Required executor memory (${ask.executorMb} MB), offHeap memory (0) MB, overhead (${ask.overheadMb} MB), and PySpark memory (0 MB) is above the max threshold (${MAX_CONTAINER_MB} MB) of this cluster! Please check the values of 'yarn.scheduler.maximum-allocation-mb' and/or 'yarn.nodemanager.resource.memory-mb'.`,
    }
  const fits = usedCores(s, q.name) + askCores(ask) <= queueCores(q)
  const app = seedApp(s, {
    name: ask.name,
    user: ME,
    queue: q.name,
    type: 'SPARK',
    state: fits ? 'RUNNING' : 'ACCEPTED',
    final: 'UNDEFINED',
    vcores: askCores(ask),
    memoryMb: askMb(ask),
    started: now,
    finished: null,
    diagnostics: fits
      ? ''
      : `[${stamp(now)}] Application is added to the scheduler and is not yet activated. Queue's AM resource limit exceeded. Details : AM Partition = <DEFAULT_PARTITION>; AM Resource Request = <memory:1408, vCores:1>; Queue Resource Limit for AM = <memory:${Math.round((CLUSTER_MB * q.maxCapacity) / 100)}, vCores:${queueCores(q)}>; User AM Resource Limit of the queue = <memory:0, vCores:0>; Queue AM Resource Usage = <memory:0, vCores:${usedCores(s, q.name)}>;`,
    logs: '',
    executorMb: ask.executorMb,
    overheadMb: ask.overheadMb,
  })
  return { app }
}

/** The run ended: FINISHED (SUCCEEDED) or FAILED with YARN's reason, and the containers' logs. */
export function finish(s: YarnState, id: string, ok: boolean, diagnostics: string, logs: string, now = Date.now()) {
  const app = s.apps.find((a) => a.id === id)
  if (!app) return
  app.state = ok ? 'FINISHED' : 'FAILED'
  app.final = ok ? 'SUCCEEDED' : 'FAILED'
  app.finished = now
  app.diagnostics = diagnostics
  app.logs = logs
}

/** Kill an app: only your own (or an admin's job, which you can't). */
export function kill(s: YarnState, id: string, now = Date.now()): { out: string; err: string; code: number } {
  const app = s.apps.find((a) => a.id === id)
  if (!app) return { out: '', err: `Application with id '${id}' doesn't exist in RM.`, code: 255 }
  if (app.state === 'FINISHED' || app.state === 'FAILED' || app.state === 'KILLED')
    return { out: `Application ${id} has already finished `, err: '', code: 0 }
  if (app.user !== ME)
    return {
      out: '',
      err: `org.apache.hadoop.yarn.exceptions.YarnException: java.security.AccessControlException: User ${ME} cannot perform operation MODIFY_APP on ${id} (앱 주인 ${app.user} 에게 부탁해요)`,
      code: 255,
    }
  app.state = 'KILLED'
  app.final = 'KILLED'
  app.finished = now
  app.diagnostics = `Application killed by user.`
  return {
    out: `Killing application ${id}\n${stamp(now)} INFO impl.YarnClientImpl: Killed application ${id}`,
    err: '',
    code: 0,
  }
}

function stamp(t: number) {
  const d = new Date(t + 9 * 3_600_000)
  return d.toISOString().replace('T', ' ').slice(0, 19).replace(/-/g, '/').slice(2)
}

const STATES: AppState[] = ['ACCEPTED', 'RUNNING', 'FINISHED', 'FAILED', 'KILLED']

function listText(s: YarnState, states: AppState[], types: string[]): string {
  const apps = s.apps.filter((a) => states.includes(a.state) && (!types.length || types.includes(a.type)))
  const head = `Total number of applications (application-types: [${types.join(', ')}], states: [${states.join(', ')}] and tags: []):${apps.length}`
  const cols = [
    'Application-Id',
    'Application-Name',
    'Application-Type',
    'User',
    'Queue',
    'State',
    'Final-State',
    'Progress',
    'Tracking-URL',
  ]
  const rows = apps.map((a) => [
    a.id,
    a.name,
    a.type,
    a.user,
    a.queue,
    a.state,
    a.final,
    a.state === 'RUNNING' ? '10%' : a.state === 'ACCEPTED' ? '0%' : '100%',
    a.state === 'RUNNING' ? `${RM}/proxy/${a.id}/` : 'N/A',
  ])
  return [head, [cols, ...rows].map((r) => r.join('\t')).join('\n')].join('\n')
}

function statusText(a: YarnApp): string {
  const secs = Math.round(((a.finished ?? Date.now()) - a.started) / 1000)
  return [
    'Application Report : ',
    `\tApplication-Id : ${a.id}`,
    `\tApplication-Name : ${a.name}`,
    `\tApplication-Type : ${a.type}`,
    `\tUser : ${a.user}`,
    `\tQueue : ${a.queue}`,
    `\tStart-Time : ${a.started}`,
    `\tFinish-Time : ${a.finished ?? 0}`,
    `\tProgress : ${a.state === 'RUNNING' ? '10%' : a.state === 'ACCEPTED' ? '0%' : '100%'}`,
    `\tState : ${a.state}`,
    `\tFinal-State : ${a.final}`,
    `\tTracking-URL : ${a.state === 'RUNNING' ? `${RM}/proxy/${a.id}/` : 'N/A'}`,
    `\tAggregate Resource Allocation : ${a.memoryMb * secs} MB-seconds, ${a.vcores * secs} vcore-seconds`,
    `\tDiagnostics : ${a.diagnostics}`,
  ].join('\n')
}

function queueText(s: YarnState, q: YarnQueue): string {
  const used = usedCores(s, q.name)
  return [
    'Queue Information : ',
    `Queue Name : ${q.name}`,
    '\tState : RUNNING',
    `\tCapacity : ${q.capacity.toFixed(1)}%`,
    `\tCurrent Capacity : ${((used / Math.max(1, Math.floor((CLUSTER_CORES * q.capacity) / 100))) * 100).toFixed(1)}%`,
    `\tMaximum Capacity : ${q.maxCapacity.toFixed(1)}%`,
    `\tVCores : 사용 ${used} / 최대 ${queueCores(q)}`,
    `\tRunning Apps : ${s.apps.filter((a) => a.queue === q.name && a.state === 'RUNNING').length}`,
    `\tPending Apps : ${s.apps.filter((a) => a.queue === q.name && a.state === 'ACCEPTED').length}`,
  ].join('\n')
}

const USAGE = `사용법: yarn <명령>
  application -list [-appStates RUNNING,ACCEPTED,FINISHED,FAILED,KILLED,ALL] [-appTypes SPARK]
  application -status <앱 id>
  application -kill <앱 id>
  logs -applicationId <앱 id>
  queue -status <큐 이름>
  version`

/** `yarn …`: the same state the Spark UI app's YARN view shows. */
export async function yarnCli(
  disk: Disk,
  args: string[],
  now = Date.now(),
): Promise<{ out: string; err: string; code: number }> {
  const s = await readYarn(disk)
  const [cmd, ...rest] = args
  const opt = (name: string) => {
    const i = rest.indexOf(name)
    return i >= 0 ? rest[i + 1] : undefined
  }
  const find = (id: string | undefined) => (id ? s.apps.find((a) => a.id === id) : undefined)
  const missing = (id: string | undefined) => ({
    out: '',
    err: id
      ? `Application with id '${id}' doesn't exist in RM or Timeline Server.`
      : '앱 id 를 주세요 (yarn application -list 로 찾아요)',
    code: 255,
  })
  switch (cmd) {
    case 'version':
      return {
        out: `Hadoop ${HADOOP_VERSION}\n(게임 안 연습용 YARN: 노드 8대 · 코어 ${CLUSTER_CORES}개)`,
        err: '',
        code: 0,
      }
    case 'application':
    case 'app': {
      if (rest.includes('-list')) {
        const raw = opt('-appStates')?.toUpperCase()
        const states = !raw
          ? (['ACCEPTED', 'RUNNING'] as AppState[])
          : raw === 'ALL'
            ? STATES
            : (raw.split(',').filter((x) => STATES.includes(x as AppState)) as AppState[])
        const types = (opt('-appTypes') ?? '')
          .split(',')
          .filter(Boolean)
          .map((t) => t.toUpperCase())
        return { out: listText(s, states, types), err: '', code: 0 }
      }
      if (rest.includes('-status')) {
        const a = find(opt('-status'))
        return a ? { out: statusText(a), err: '', code: 0 } : missing(opt('-status'))
      }
      if (rest.includes('-kill')) {
        const r = kill(s, opt('-kill') ?? '', now)
        if (r.code === 0) await saveYarn(disk, s)
        return r
      }
      return { out: '', err: USAGE, code: 1 }
    }
    case 'logs': {
      const id = opt('-applicationId')
      const a = find(id)
      if (!a) return missing(id)
      if (a.state === 'RUNNING' || a.state === 'ACCEPTED')
        return { out: '', err: `${id} 은 아직 끝나지 않았어요. 로그는 앱이 끝난 뒤 모여요 (log aggregation).`, code: 1 }
      return { out: a.logs || `(${id} 에 남은 컨테이너 로그가 없어요)`, err: '', code: 0 }
    }
    case 'queue': {
      const name = opt('-status')
      const q = s.queues.find((x) => x.name === name)
      if (!q)
        return {
          out: '',
          err: `Cannot get queue from RM by queueName = ${name ?? ''}, please check. (큐: ${s.queues.map((x) => x.name).join(' · ')})`,
          code: 255,
        }
      return { out: queueText(s, q), err: '', code: 0 }
    }
    default:
      return { out: '', err: USAGE, code: cmd ? 1 : 0 }
  }
}
