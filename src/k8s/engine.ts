import { parseAllDocuments, stringify } from 'yaml'
import { REGISTRY, hex, readState as readDocker } from '../docker/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'

/**
 * A small Kubernetes for the work PC (the company's dev cluster, three worker nodes): kubectl
 * apply of real YAML (Deployment, CronJob, Job, ConfigMap, Secret), pods that are scheduled by
 * their memory requests, pull images from the company registry, and are OOMKilled when they use
 * more than their memory limit. Nothing runs in the background: a pod's state is worked out from
 * its spec and how long ago it started (restarts and back-off grow with the clock), so the
 * terminal (`kubectl …`) and the Kubernetes app (which call `kubectl()` below) always agree.
 *
 * Simplifications: one container per pod, no services or networking, rollouts swap all pods at
 * once, a CronJob only runs when a Job is made from it (`kubectl create job --from=cronjob/…`),
 * and what an image does is a profile (memory, logs) instead of a real program.
 */
export const KUBE_VERSION = 'v1.31.4'
export const STATE_FILE = '/var/lib/mc/k8s.json'
export const NODES = ['worker-1', 'worker-2', 'worker-3']
/** Memory a node gives to pods (Mi), after the system's own share. */
export const ALLOCATABLE = 7168
const NODE_TOTAL = 8192
const NODE_SYSTEM = 1024

// ─── What images do ──────────────────────────────────────────────────────────────────────────

export interface Profile {
  kind: 'server' | 'batch'
  /** Memory the container uses (Mi), given its environment. */
  mem: (env: Record<string, string>) => number
  /** Logs of a run; `killed` when the run was OOMKilled part way. */
  logs: (env: Record<string, string>, killed: boolean) => string[]
  /** A batch's exit code when it is not killed. */
  exit?: (env: Record<string, string>) => number
}

/** The sale day (봄 세일): ten times the visits of a normal day. */
export const BIG_DAY = '2026-03-10'
export const batchRows = (date: string | undefined) => (date === BIG_DAY ? 1_920_000 : 186_000)

const VISITS: Profile = {
  kind: 'batch',
  mem: (env) => 140 + Math.round(batchRows(env.RUN_DATE) / 1500),
  exit: (env) => (!env.RUN_DATE || !env.DB_PASSWORD ? 1 : 0),
  logs: (env, killed) => {
    if (!env.RUN_DATE) return ['RUN_DATE 가 없어요 (-e RUN_DATE=날짜)']
    if (!env.DB_PASSWORD) return ['DB_PASSWORD 가 없어요: 실행할 때 넘겨요 (-e 또는 --env-file)']
    const rows = batchRows(env.RUN_DATE)
    const head = [
      `DB 연결 준비 (비밀번호 ${env.DB_PASSWORD.length}자)`,
      `/data/raw/${env.RUN_DATE}.csv 읽는 중 (${rows.toLocaleString('en-US')}줄, 한 번에 메모리로)`,
    ]
    return killed
      ? head
      : [...head, `${env.RUN_DATE}: 페이지 5개, 방문 ${Math.round(rows * 25.4).toLocaleString('en-US')}`]
  },
}

const web = (mem: number, ver: string): Profile => ({
  kind: 'server',
  mem: () => mem,
  logs: () => [`hello-web ${ver} listening on :8080`, 'GET /healthz 200 1ms', 'GET /healthz 200 1ms'],
})

const cached = (ver: string, base: number): Profile => ({
  kind: 'server',
  mem: (env) => base + (Number(env.CACHE_MB) || 0),
  logs: (env, killed) => [
    `pay-api ${ver} starting`,
    `cache: ${Number(env.CACHE_MB) || 0}MB 를 미리 채우는 중 (CACHE_MB)`,
    ...(killed ? [] : ['ready on :8080', 'POST /pay 200 31ms']),
  ],
})

export const IMAGES: Record<string, Profile> = {
  [`${REGISTRY}/edu/hello-web:1.0`]: web(38, '1.0'),
  [`${REGISTRY}/edu/hello-web:2.0`]: web(41, '2.0'),
  [`${REGISTRY}/data/visits-batch:1.4.0`]: VISITS,
  [`${REGISTRY}/data/report-api:2.3.1`]: {
    kind: 'server',
    mem: () => 210,
    logs: () => ['report-api 2.3.1 started (port 8080)', 'GET /reports/daily 200 42ms'],
  },
  // 지옥회사 (missions/black/tools*.ts): a server whose cache is as big as its settings say.
  [`${REGISTRY}/black/pay-api:3.1.0`]: cached('3.1.0', 90),
  [`${REGISTRY}/black/pay-api:3.2.0`]: cached('3.2.0', 140),
  [`${REGISTRY}/black/sleepy:1.0`]: web(48, '1.0'),
}

const PUSHED: Profile = { kind: 'server', mem: () => 64, logs: () => ['started'] }

async function profileOf(disk: Disk, image: string): Promise<Profile | null> {
  const ref = image.includes(':') ? image : `${image}:latest`
  if (IMAGES[ref]) return IMAGES[ref]!
  const d = await readDocker(disk)
  return d.registry[ref] ? PUSHED : null
}

/** Kubernetes-style random-looking names ("7d9f8c6b5", "x2k9p"): a hash, spread over its alphabet. */
export function nameHash(text: string, len: number): string {
  const ABC = 'bcdfghjklmnpqrstvwxz2456789'
  let out = ''
  for (let seed = 0; out.length < len; seed++) {
    let h = 0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
    h ^= h >>> 16
    h = Math.imul(h, 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
    let n = h >>> 0
    for (let k = 0; k < 5 && out.length < len; k++) {
      out += ABC[n % ABC.length]
      n = Math.floor(n / ABC.length)
    }
  }
  return out
}

// ─── Objects ─────────────────────────────────────────────────────────────────────────────────

export interface EnvVar {
  name: string
  value?: string
  secret?: { name: string; key: string }
  configMap?: { name: string; key: string }
}

export interface PodSpec {
  container: string
  image: string
  env: EnvVar[]
  /** Mi; 0 = not set. */
  reqMem: number
  limMem: number
  reqCpu: string
  limCpu: string
  restartPolicy: 'Always' | 'Never' | 'OnFailure'
}

interface Meta {
  ns: string
  name: string
  created: number
  labels: Record<string, string>
}

export interface Deployment extends Meta {
  replicas: number
  spec: PodSpec
  revision: number
  history: { revision: number; spec: PodSpec; cause: string }[]
}

export interface PodRecord {
  ns: string
  name: string
  owner: string
  revision: number
  created: number
}

export interface CronJob extends Meta {
  schedule: string
  spec: PodSpec
  backoffLimit: number
}

export interface Job extends Meta {
  spec: PodSpec
  backoffLimit: number
  from?: string
}

export interface KEvent {
  ns: string
  at: number
  type: 'Normal' | 'Warning'
  reason: string
  object: string
  message: string
}

export interface K8sState {
  deployments: Deployment[]
  pods: PodRecord[]
  cronjobs: CronJob[]
  jobs: Job[]
  configmaps: (Meta & { data: Record<string, string> })[]
  secrets: (Meta & { data: Record<string, string> })[]
  events: KEvent[]
  namespaces: string[]
  seq: number
}

const empty = (): K8sState => ({
  deployments: [],
  pods: [],
  cronjobs: [],
  jobs: [],
  configmaps: [],
  secrets: [],
  events: [],
  namespaces: ['default', 'data', 'kube-system'],
  seq: 0,
})

export async function readState(disk: Disk): Promise<K8sState> {
  if (!(await disk.exists(STATE_FILE))) return empty()
  try {
    return { ...empty(), ...(JSON.parse(await disk.readText(STATE_FILE)) as K8sState) }
  } catch {
    return empty()
  }
}

export async function saveState(disk: Disk, s: K8sState) {
  await disk.mkdirp(STATE_FILE.slice(0, STATE_FILE.lastIndexOf('/')))
  await disk.writeText(STATE_FILE, JSON.stringify(s))
}

// ─── Units, ages ─────────────────────────────────────────────────────────────────────────────

/** "512Mi" · "1Gi" · "1.5Gi" · "500M" · "2048Ki" → Mi. NaN when it is not a memory size. */
export function parseMem(v: string | number | undefined): number {
  if (v === undefined || v === '') return 0
  const m = /^(\d+(?:\.\d+)?)\s*(Ki|Mi|Gi|Ti|K|M|G|T|k)?$/.exec(String(v).trim())
  if (!m) return NaN
  const n = Number(m[1])
  const unit = m[2] ?? ''
  const f: Record<string, number> = {
    '': 1 / 1048576,
    Ki: 1 / 1024,
    Mi: 1,
    Gi: 1024,
    Ti: 1048576,
    k: 1000 / 1048576,
    K: 1000 / 1048576,
    M: 1e6 / 1048576,
    G: 1e9 / 1048576,
    T: 1e12 / 1048576,
  }
  return n * f[unit]!
}

export const memText = (mi: number) => (mi >= 1024 && mi % 1024 === 0 ? `${mi / 1024}Gi` : `${Math.round(mi)}Mi`)

export function age(then: number, now: number): string {
  const s = Math.max(0, Math.floor((now - then) / 1000))
  if (s < 120) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 10) return `${m}m${s % 60 ? `${s % 60}s` : ''}`
  if (m < 180) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

// ─── Pods: what they are doing now ───────────────────────────────────────────────────────────

export interface PodView {
  ns: string
  name: string
  owner: string
  ownerKind: 'Deployment' | 'Job'
  spec: PodSpec
  created: number
  node: string | null
  status: string
  ready: boolean
  restarts: number
  /** Last time it was killed (for "Last State" and restart ages). */
  lastExit: { reason: string; code: number; at: number } | null
  phase: 'Pending' | 'Running' | 'Succeeded' | 'Failed'
  usage: number
  logs: string[]
  previous: string[] | null
  events: KEvent[]
  env: Record<string, string>
  envNote: Record<string, string>
}

const RUN_SECS = 4
const BATCH_SECS = 3
const backoff = (k: number) => Math.min(10 * 2 ** k, 300)

interface Ctx {
  s: K8sState
  profiles: Map<string, Profile | null>
  now: number
}

function resolveEnv(s: K8sState, ns: string, spec: PodSpec) {
  const env: Record<string, string> = {}
  const note: Record<string, string> = {}
  let missing: string | null = null
  for (const e of spec.env) {
    if (e.value !== undefined) {
      env[e.name] = e.value
      note[e.name] = e.value
    } else if (e.secret) {
      const sec = s.secrets.find((x) => x.ns === ns && x.name === e.secret!.name)
      note[e.name] = `<set to the key '${e.secret.key}' in secret '${e.secret.name}'>  Optional: false`
      if (!sec) missing ??= `secret "${e.secret.name}" not found`
      else if (sec.data[e.secret.key] === undefined)
        missing ??= `couldn't find key ${e.secret.key} in Secret ${ns}/${e.secret.name}`
      else env[e.name] = sec.data[e.secret.key]!
    } else if (e.configMap) {
      const cm = s.configmaps.find((x) => x.ns === ns && x.name === e.configMap!.name)
      note[e.name] = `<set to the key '${e.configMap.key}' of config map '${e.configMap.name}'>  Optional: false`
      if (!cm) missing ??= `configmap "${e.configMap.name}" not found`
      else env[e.name] = cm.data[e.configMap.key] ?? ''
    }
  }
  return { env, note, missing }
}

/** Every pod there is now (deployment pods and job attempts), scheduled onto nodes in age order. */
function allPods(c: Ctx): PodView[] {
  const out: PodView[] = []
  const nodeUse = new Map(NODES.map((n) => [n, 0]))
  const place = (req: number, name: string): string | null => {
    const order = [...NODES].sort(
      (a, b) => nodeUse.get(a)! - nodeUse.get(b)! || hex(name + a).localeCompare(hex(name + b)),
    )
    for (const n of order)
      if (nodeUse.get(n)! + req <= ALLOCATABLE) {
        nodeUse.set(n, nodeUse.get(n)! + req)
        return n
      }
    return null
  }
  const base = (
    ns: string,
    name: string,
    owner: string,
    ownerKind: PodView['ownerKind'],
    spec: PodSpec,
    created: number,
  ) => {
    const { env, note, missing } = resolveEnv(c.s, ns, spec)
    const view: PodView = {
      ns,
      name,
      owner,
      ownerKind,
      spec,
      created,
      node: null,
      status: 'Pending',
      ready: false,
      restarts: 0,
      lastExit: null,
      phase: 'Pending',
      usage: 0,
      logs: [],
      previous: null,
      events: [],
      env,
      envNote: note,
    }
    const ev = (at: number, type: KEvent['type'], reason: string, message: string, from = 'kubelet') =>
      view.events.push({ ns, at, type, reason, object: `pod/${name}`, message: from === 'kubelet' ? message : message })
    const node = place(spec.reqMem, name)
    if (!node) {
      const need = memText(spec.reqMem)
      ev(
        created,
        'Warning',
        'FailedScheduling',
        `0/${NODES.length} nodes are available: ${NODES.length} Insufficient memory. preemption: 0/${NODES.length} nodes are available: ${NODES.length} No preemption victims found for incoming pod. (요청 ${need}, 노드마다 줄 수 있는 메모리 ${memText(ALLOCATABLE)})`,
      )
      return { view, ok: false }
    }
    view.node = node
    ev(created, 'Normal', 'Scheduled', `Successfully assigned ${ns}/${name} to ${node}`)
    const prof = c.profiles.get(spec.image)
    if (!prof) {
      const back = c.now - created > 15_000
      view.status = back ? 'ImagePullBackOff' : 'ErrImagePull'
      ev(
        created + 1000,
        'Warning',
        'Failed',
        `Failed to pull image "${spec.image}": rpc error: code = NotFound desc = failed to pull and unpack image "${spec.image}": not found`,
      )
      if (back) ev(created + 15_000, 'Normal', 'BackOff', `Back-off pulling image "${spec.image}"`)
      return { view, ok: false }
    }
    ev(created + 1000, 'Normal', 'Pulled', `Container image "${spec.image}" already present on machine`)
    if (missing) {
      view.status = 'CreateContainerConfigError'
      ev(created + 1500, 'Warning', 'Failed', `Error: ${missing}`)
      return { view, ok: false }
    }
    return { view, ok: true, prof }
  }

  // Deployment pods: servers that restart on their own.
  for (const p of [...c.s.pods].sort((a, b) => a.created - b.created)) {
    const d = c.s.deployments.find((x) => x.ns === p.ns && x.name === p.owner)
    if (!d) continue
    const spec = d.history.find((h) => h.revision === p.revision)?.spec ?? d.spec
    const r = base(p.ns, p.name, d.name, 'Deployment', spec, p.created)
    out.push(r.view)
    if (!r.ok || !r.prof) continue
    const v = r.view
    const use = r.prof.mem(v.env)
    const oom = spec.limMem > 0 && use > spec.limMem
    v.phase = 'Running'
    v.logs = r.prof.logs(v.env, oom)
    v.events.push({
      ns: p.ns,
      at: p.created + 1500,
      type: 'Normal',
      reason: 'Started',
      object: `pod/${p.name}`,
      message: `Started container ${spec.container}`,
    })
    if (!oom) {
      v.status = 'Running'
      v.ready = true
      v.usage = use
      continue
    }
    // Start, run a few seconds, get killed, wait the back-off, start again…
    let t = p.created + 2000
    let k = 0
    while (t + RUN_SECS * 1000 <= c.now) {
      const killed = t + RUN_SECS * 1000
      v.lastExit = { reason: 'OOMKilled', code: 137, at: killed }
      k++
      t = killed + backoff(k - 1) * 1000
    }
    v.restarts = k
    v.previous = k ? v.logs : null
    const running = k === 0 || c.now >= t
    v.status = running
      ? k === 0
        ? 'Running'
        : 'Running'
      : c.now - v.lastExit!.at < 2000
        ? 'OOMKilled'
        : 'CrashLoopBackOff'
    v.usage = running ? Math.min(use, spec.limMem) : 0
    if (k)
      v.events.push({
        ns: p.ns,
        at: v.lastExit!.at,
        type: 'Warning',
        reason: 'BackOff',
        object: `pod/${p.name}`,
        message: `Back-off restarting failed container ${spec.container} in pod ${p.name}_${p.ns}(${hex(p.name, 8)}-…) (컨테이너가 메모리 한도 ${memText(spec.limMem)} 를 넘어 OOMKilled, 재시작 ${k}번)`,
      })
  }

  // Job attempts: a new pod after each failure, until backoffLimit failures.
  for (const j of [...c.s.jobs].sort((a, b) => a.created - b.created)) {
    let t = j.created
    for (let attempt = 0; attempt <= j.backoffLimit; attempt++) {
      if (t > c.now) break
      const name = `${j.name}-${nameHash(`${j.name}#${attempt}#${j.created}`, 5)}`
      const r = base(j.ns, name, j.name, 'Job', j.spec, t)
      out.push(r.view)
      if (!r.ok || !r.prof) break
      const v = r.view
      const use = r.prof.mem(v.env)
      const oom = j.spec.limMem > 0 && use > j.spec.limMem
      const code = oom ? 137 : (r.prof.exit?.(v.env) ?? 0)
      // A good run finishes at once (no clock to wait on); a failing one takes a few seconds to die.
      const end = t + (oom ? RUN_SECS : code === 0 ? 0 : BATCH_SECS) * 1000
      v.events.push({
        ns: j.ns,
        at: t + 1500,
        type: 'Normal',
        reason: 'Started',
        object: `pod/${name}`,
        message: `Started container ${j.spec.container}`,
      })
      v.logs = r.prof.logs(v.env, oom)
      if (c.now < end) {
        v.status = 'Running'
        v.phase = 'Running'
        v.ready = true
        v.usage = Math.min(use, j.spec.limMem || use)
        break
      }
      if (code === 0) {
        v.status = 'Completed'
        v.phase = 'Succeeded'
        break
      }
      v.phase = 'Failed'
      v.status = oom ? 'OOMKilled' : 'Error'
      v.lastExit = { reason: oom ? 'OOMKilled' : 'Error', code, at: end }
      t = end + backoff(attempt) * 1000
    }
  }
  return out
}

export interface JobView {
  job: Job
  status: 'Running' | 'Complete' | 'Failed'
  succeeded: number
  failed: number
  pods: PodView[]
  finished: number | null
}

function jobViews(c: Ctx, pods: PodView[]): JobView[] {
  return c.s.jobs.map((j) => {
    const mine = pods.filter((p) => p.ownerKind === 'Job' && p.owner === j.name && p.ns === j.ns)
    const failed = mine.filter((p) => p.phase === 'Failed').length
    const done = mine.find((p) => p.phase === 'Succeeded')
    const status = done ? 'Complete' : failed > j.backoffLimit ? 'Failed' : 'Running'
    const finished = done
      ? done.created + BATCH_SECS * 1000
      : status === 'Failed'
        ? (mine.at(-1)?.lastExit?.at ?? null)
        : null
    return { job: j, status, succeeded: done ? 1 : 0, failed, pods: mine, finished }
  })
}

/** Everything as it is now: for the app and for missions. */
export async function snapshot(disk: Disk, now = Date.now()) {
  const s = await readState(disk)
  const c = await ctx(disk, s, now)
  const pods = allPods(c)
  return { state: s, pods, jobs: jobViews(c, pods), now }
}

async function ctx(disk: Disk, s: K8sState, now: number): Promise<Ctx> {
  const profiles = new Map<string, Profile | null>()
  const specs = [
    ...s.deployments.flatMap((d) => [d.spec, ...d.history.map((h) => h.spec)]),
    ...s.jobs.map((j) => j.spec),
  ]
  for (const sp of specs) if (!profiles.has(sp.image)) profiles.set(sp.image, await profileOf(disk, sp.image))
  return { s, profiles, now }
}

// ─── YAML → objects ──────────────────────────────────────────────────────────────────────────

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v))

class Invalid extends Error {}

function podSpecOf(template: Obj, where: string): PodSpec {
  const spec = obj(template.spec)
  const containers = arr(spec.containers)
  if (!containers.length) throw new Invalid(`${where}.spec.containers: Required value`)
  const c = obj(containers[0])
  if (!c.name) throw new Invalid(`${where}.spec.containers[0].name: Required value`)
  if (!c.image) throw new Invalid(`${where}.spec.containers[0].image: Required value`)
  const res = obj(c.resources)
  const req = obj(res.requests)
  const lim = obj(res.limits)
  const reqMem = parseMem(str(req.memory))
  const limMem = parseMem(str(lim.memory))
  for (const [k, v, raw] of [
    ['requests', reqMem, req.memory],
    ['limits', limMem, lim.memory],
  ] as const)
    if (Number.isNaN(v))
      throw new Invalid(
        `${where}.spec.containers[0].resources.${k}.memory: Invalid value: "${str(raw)}": 메모리는 512Mi · 1Gi 처럼 써요`,
      )
  if (limMem && reqMem > limMem)
    throw new Invalid(
      `${where}.spec.containers[0].resources.requests: Invalid value: "${str(req.memory)}": must be less than or equal to memory limit of ${str(lim.memory)}`,
    )
  const env: EnvVar[] = arr(c.env).map((e) => {
    const o = obj(e)
    const from = obj(o.valueFrom)
    const sk = obj(from.secretKeyRef)
    const ck = obj(from.configMapKeyRef)
    if (sk.name) return { name: str(o.name), secret: { name: str(sk.name), key: str(sk.key) } }
    if (ck.name) return { name: str(o.name), configMap: { name: str(ck.name), key: str(ck.key) } }
    return { name: str(o.name), value: str(o.value) }
  })
  const rp = str(spec.restartPolicy) || 'Always'
  return {
    container: str(c.name),
    image: str(c.image),
    env,
    reqMem: reqMem || 0,
    limMem: limMem || 0,
    reqCpu: str(req.cpu),
    limCpu: str(lim.cpu),
    restartPolicy: rp as PodSpec['restartPolicy'],
  }
}

const sameSpec = (a: PodSpec, b: PodSpec) => JSON.stringify(a) === JSON.stringify(b)

function specToYaml(sp: PodSpec): Obj {
  const resources: Obj = {}
  if (sp.reqMem || sp.reqCpu)
    resources.requests = {
      ...(sp.reqMem ? { memory: memText(sp.reqMem) } : {}),
      ...(sp.reqCpu ? { cpu: sp.reqCpu } : {}),
    }
  if (sp.limMem || sp.limCpu)
    resources.limits = {
      ...(sp.limMem ? { memory: memText(sp.limMem) } : {}),
      ...(sp.limCpu ? { cpu: sp.limCpu } : {}),
    }
  return {
    containers: [
      {
        name: sp.container,
        image: sp.image,
        ...(sp.env.length
          ? {
              env: sp.env.map((e) =>
                e.secret
                  ? { name: e.name, valueFrom: { secretKeyRef: e.secret } }
                  : e.configMap
                    ? { name: e.name, valueFrom: { configMapKeyRef: e.configMap } }
                    : { name: e.name, value: e.value },
              ),
            }
          : {}),
        resources,
      },
    ],
    restartPolicy: sp.restartPolicy,
  }
}

// ─── kubectl ─────────────────────────────────────────────────────────────────────────────────

export interface KubectlOut {
  out: string
  code: number
}

function table(head: string[], rows: string[][]): string {
  const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)) + 3)
  return [head, ...rows].map((r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i]!))).join('')).join('\n')
}

const KINDS: Record<string, string> = {
  po: 'pods',
  pod: 'pods',
  pods: 'pods',
  deploy: 'deployments',
  deployment: 'deployments',
  deployments: 'deployments',
  'deployment.apps': 'deployments',
  job: 'jobs',
  jobs: 'jobs',
  'job.batch': 'jobs',
  cj: 'cronjobs',
  cronjob: 'cronjobs',
  cronjobs: 'cronjobs',
  cm: 'configmaps',
  configmap: 'configmaps',
  configmaps: 'configmaps',
  secret: 'secrets',
  secrets: 'secrets',
  no: 'nodes',
  node: 'nodes',
  nodes: 'nodes',
  ev: 'events',
  event: 'events',
  events: 'events',
  ns: 'namespaces',
  namespace: 'namespaces',
  namespaces: 'namespaces',
  all: 'all',
}

const SINGULAR: Record<string, string> = {
  pods: 'pod',
  deployments: 'deployment.apps',
  jobs: 'job.batch',
  cronjobs: 'cronjob.batch',
  configmaps: 'configmap',
  secrets: 'secret',
}

interface Flags {
  ns: string
  all: boolean
  out: string | null
  selector: [string, string] | null
  files: string[]
  rest: string[]
  opts: Record<string, string>
  bools: Set<string>
}

function parseFlags(args: string[], defaultNs: string): Flags {
  const f: Flags = {
    ns: defaultNs,
    all: false,
    out: null,
    selector: null,
    files: [],
    rest: [],
    opts: {},
    bools: new Set(),
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    const take = () => {
      const eq = a.indexOf('=')
      return eq > 0 ? a.slice(eq + 1) : (args[++i] ?? '')
    }
    const key = a.split('=')[0]!
    if (key === '-n' || key === '--namespace') f.ns = take()
    else if (a === '-A' || a === '--all-namespaces') f.all = true
    else if (key === '-o' || key === '--output') f.out = take()
    else if (key === '-l' || key === '--selector') {
      const [k, v] = take().split('=')
      f.selector = [k ?? '', v ?? '']
    } else if (key === '-f' || key === '--filename') f.files.push(take())
    else if (
      [
        '--replicas',
        '--limits',
        '--requests',
        '--from',
        '--from-literal',
        '--from-file',
        '--tail',
        '--to-revision',
        '-c',
        '--container',
        '--since',
      ].includes(key)
    )
      f.opts[key] = f.opts[key] !== undefined && key.startsWith('--from-') ? `${f.opts[key]}\n${take()}` : take()
    else if (a.startsWith('-')) f.bools.add(a)
    else f.rest.push(a)
  }
  if (f.out?.startsWith('-o')) f.out = f.out.slice(2)
  return f
}

const USAGE = `kubectl controls the Kubernetes cluster manager.

이 PC 의 연습용 kubectl 이 아는 명령 (회사 개발 클러스터, 노드 3대):
  get nodes · get pods [-n data] [-o wide] · get deploy · get jobs · get cronjobs · get events
  describe pod|deploy|job|node 이름      자세히 (State · Last State · Events 를 봐요)
  logs 파드 [--previous]                 출력 (--previous: 죽기 전 컨테이너)
  apply -f 파일.yaml · delete pod|deploy|job 이름 · delete -f 파일.yaml
  scale deploy/이름 --replicas=3
  rollout status|history|undo|restart deploy/이름
  set resources deploy/이름|cronjob/이름 --limits=memory=1Gi --requests=memory=512Mi
  create secret generic 이름 --from-literal=키=값 (--from-file=키=파일) · create job 이름 --from=cronjob/이름
  top pods · top nodes
  version`

/** kubectl's default namespace on the work PC (the kubeconfig context's). */
export const DEFAULT_NS = 'default'

/** "deploy/web" or "deploy web" → [kind, name] (kind normalised). */
function target(rest: string[]): [string, string] | null {
  if (!rest.length) return null
  if (rest[0]!.includes('/')) {
    const [k, n] = rest[0]!.split('/')
    return KINDS[k!] ? [KINDS[k!]!, n ?? ''] : null
  }
  return KINDS[rest[0]!] ? [KINDS[rest[0]!]!, rest[1] ?? ''] : null
}

const notFound = (kind: string, name: string) => ({
  out: `Error from server (NotFound): ${kind === 'pods' ? 'pods' : kind === 'deployments' ? 'deployments.apps' : kind === 'jobs' ? 'jobs.batch' : kind === 'cronjobs' ? 'cronjobs.batch' : kind} "${name}" not found`,
  code: 1,
})

function newPods(s: K8sState, d: Deployment, n: number, now: number) {
  for (let i = 0; i < n; i++) {
    s.seq++
    const rs = nameHash(`${d.name}#${d.revision}#${JSON.stringify(d.spec)}`, 10)
    const id = nameHash(`${d.name}#${s.seq}`, 5)
    s.pods.push({
      ns: d.ns,
      name: `${d.name}-${rs}-${id}`,
      owner: d.name,
      revision: d.revision,
      created: now + i * 300,
    })
  }
}

function rollTo(s: K8sState, d: Deployment, spec: PodSpec, cause: string, now: number) {
  d.revision++
  d.spec = spec
  d.history = [...d.history, { revision: d.revision, spec, cause }].slice(-10)
  s.pods = s.pods.filter((p) => !(p.ns === d.ns && p.owner === d.name))
  newPods(s, d, d.replicas, now)
}

function event(s: K8sState, e: KEvent) {
  s.events = [...s.events, e].slice(-200)
}

async function apply(disk: Disk, s: K8sState, f: Flags, cwd: string, now: number, del: boolean): Promise<KubectlOut> {
  const lines: string[] = []
  for (const file of f.files) {
    const path = file.startsWith('/')
      ? file
      : file.startsWith('~/')
        ? HOME + file.slice(1)
        : `${cwd}/${file}`.replace(/\/\.\//g, '/')
    if (!(await disk.exists(path)))
      return { out: [...lines, `error: the path "${file}" does not exist`].join('\n'), code: 1 }
    const docs = parseAllDocuments(await disk.readText(path))
    for (const doc of Array.isArray(docs) ? docs : [docs]) {
      if (doc.errors.length)
        return {
          out: [...lines, `error: error parsing ${file}: ${doc.errors[0]!.message.split('\n')[0]}`].join('\n'),
          code: 1,
        }
      const o = obj(doc.toJSON())
      if (!Object.keys(o).length) continue
      const kind = str(o.kind)
      const meta = obj(o.metadata)
      const name = str(meta.name)
      const ns = str(meta.namespace) || f.ns
      if (!name)
        return {
          out: [...lines, `error: error validating "${file}": metadata.name: Required value`].join('\n'),
          code: 1,
        }
      if (!s.namespaces.includes(ns))
        return { out: [...lines, `Error from server (NotFound): namespaces "${ns}" not found`].join('\n'), code: 1 }
      const labels = Object.fromEntries(Object.entries(obj(meta.labels)).map(([k, v]) => [k, str(v)]))
      try {
        if (del) {
          const k = KINDS[kind.toLowerCase()] ?? ''
          const r = await remove(s, k, ns, name, now)
          lines.push(r.out)
          continue
        }
        if (kind === 'Deployment') {
          const spec = obj(o.spec)
          const ps = podSpecOf(obj(spec.template), 'spec.template')
          const replicas = spec.replicas === undefined ? 1 : Number(spec.replicas)
          const d = s.deployments.find((x) => x.ns === ns && x.name === name)
          if (!d) {
            const nd: Deployment = {
              ns,
              name,
              created: now,
              labels,
              replicas,
              spec: ps,
              revision: 1,
              history: [{ revision: 1, spec: ps, cause: 'kubectl apply' }],
            }
            s.deployments.push(nd)
            newPods(s, nd, replicas, now)
            event(s, {
              ns,
              at: now,
              type: 'Normal',
              reason: 'ScalingReplicaSet',
              object: `deployment/${name}`,
              message: `Scaled up replica set to ${replicas}`,
            })
            lines.push(`deployment.apps/${name} created`)
          } else {
            let changed = false
            if (!sameSpec(d.spec, ps)) {
              rollTo(s, d, ps, 'kubectl apply', now)
              changed = true
            }
            if (d.replicas !== replicas) {
              scaleTo(s, d, replicas, now)
              changed = true
            }
            lines.push(`deployment.apps/${name} ${changed ? 'configured' : 'unchanged'}`)
          }
        } else if (kind === 'CronJob') {
          const spec = obj(o.spec)
          const jt = obj(obj(spec.jobTemplate).spec)
          const ps = podSpecOf(obj(jt.template), 'spec.jobTemplate.spec.template')
          if (ps.restartPolicy === 'Always')
            throw new Invalid(
              'spec.jobTemplate.spec.template.spec.restartPolicy: Required value: valid values: "OnFailure", "Never"',
            )
          const cj = s.cronjobs.find((x) => x.ns === ns && x.name === name)
          const next: CronJob = {
            ns,
            name,
            created: cj?.created ?? now,
            labels,
            schedule: str(spec.schedule),
            spec: ps,
            backoffLimit: jt.backoffLimit === undefined ? 6 : Number(jt.backoffLimit),
          }
          if (!next.schedule) throw new Invalid('spec.schedule: Required value')
          if (cj) Object.assign(cj, next)
          else s.cronjobs.push(next)
          lines.push(
            `cronjob.batch/${name} ${cj ? (JSON.stringify(cj) === JSON.stringify(next) ? 'unchanged' : 'configured') : 'created'}`,
          )
        } else if (kind === 'Job') {
          const spec = obj(o.spec)
          const ps = podSpecOf(obj(spec.template), 'spec.template')
          if (ps.restartPolicy === 'Always')
            throw new Invalid('spec.template.spec.restartPolicy: Required value: valid values: "OnFailure", "Never"')
          const backoffLimit = spec.backoffLimit === undefined ? 6 : Number(spec.backoffLimit)
          const j = s.jobs.find((x) => x.ns === ns && x.name === name)
          if (j) {
            if (!sameSpec(j.spec, ps))
              return {
                out: [
                  ...lines,
                  `The Job "${name}" is invalid: spec.template: Invalid value: core.PodTemplateSpec{…}: field is immutable`,
                  'hint: Job 은 한 번 만들면 고칠 수 없어요. kubectl delete job 으로 지우고 다시 apply 해요.',
                ].join('\n'),
                code: 1,
              }
            lines.push(`job.batch/${name} unchanged`)
          } else {
            s.jobs.push({ ns, name, created: now, labels, spec: ps, backoffLimit })
            lines.push(`job.batch/${name} created`)
          }
        } else if (kind === 'ConfigMap' || kind === 'Secret') {
          const raw = obj(kind === 'Secret' && o.stringData ? o.stringData : o.data)
          const data = Object.fromEntries(
            Object.entries(raw).map(([k, v]) => [k, kind === 'Secret' && !o.stringData ? safeAtob(str(v)) : str(v)]),
          )
          const list = kind === 'Secret' ? s.secrets : s.configmaps
          const old = list.find((x) => x.ns === ns && x.name === name)
          if (old) {
            const same = JSON.stringify(old.data) === JSON.stringify(data)
            old.data = data
            lines.push(`${kind.toLowerCase()}/${name} ${same ? 'unchanged' : 'configured'}`)
          } else {
            list.push({ ns, name, created: now, labels, data })
            lines.push(`${kind.toLowerCase()}/${name} created`)
          }
        } else {
          return {
            out: [
              ...lines,
              `error: resource mapping not found for name: "${name}" namespace: "${ns}" from "${file}": no matches for kind "${kind}"\nhint: 이 연습용 클러스터는 Deployment · CronJob · Job · ConfigMap · Secret 을 알아요`,
            ].join('\n'),
            code: 1,
          }
        }
      } catch (e) {
        if (e instanceof Invalid)
          return { out: [...lines, `The ${kind} "${name}" is invalid: ${e.message}`].join('\n'), code: 1 }
        throw e
      }
    }
  }
  return { out: lines.join('\n'), code: 0 }
}

function safeAtob(v: string): string {
  try {
    return decodeURIComponent(escape(atob(v)))
  } catch {
    return v
  }
}

function scaleTo(s: K8sState, d: Deployment, n: number, now: number) {
  const mine = s.pods.filter((p) => p.ns === d.ns && p.owner === d.name)
  if (n > mine.length) newPods(s, d, n - mine.length, now)
  else {
    const drop = new Set(mine.slice(n).map((p) => p.name))
    s.pods = s.pods.filter((p) => !drop.has(p.name))
  }
  d.replicas = n
  event(s, {
    ns: d.ns,
    at: now,
    type: 'Normal',
    reason: 'ScalingReplicaSet',
    object: `deployment/${d.name}`,
    message: `Scaled ${n > mine.length ? 'up' : 'down'} replica set to ${n}`,
  })
}

async function remove(s: K8sState, kind: string, ns: string, name: string, now: number): Promise<KubectlOut> {
  if (kind === 'pods') {
    const p = s.pods.find((x) => x.ns === ns && x.name === name)
    if (p) {
      const d = s.deployments.find((x) => x.ns === ns && x.name === p.owner)!
      s.pods = s.pods.filter((x) => x !== p)
      event(s, {
        ns,
        at: now,
        type: 'Normal',
        reason: 'Killing',
        object: `pod/${name}`,
        message: `Stopping container (deleted by kubectl)`,
      })
      // The ReplicaSet notices one missing and makes a new one at once.
      newPods(s, d, 1, now)
      event(s, {
        ns,
        at: now,
        type: 'Normal',
        reason: 'SuccessfulCreate',
        object: `replicaset/${d.name}`,
        message: `Created pod: ${s.pods.at(-1)!.name} (지운 파드 ${name} 대신)`,
      })
      return { out: `pod "${name}" deleted`, code: 0 }
    }
    const j = s.jobs.find((x) => x.ns === ns && name.startsWith(x.name + '-'))
    if (j)
      return {
        out: `pod "${name}" deleted\nhint: Job 의 파드는 지워도 Job 이 남아요. 다시 돌리려면 kubectl delete job ${j.name} 뒤 다시 만들어요.`,
        code: 0,
      }
    return notFound(kind, name)
  }
  if (kind === 'deployments') {
    if (!s.deployments.some((x) => x.ns === ns && x.name === name)) return notFound(kind, name)
    s.deployments = s.deployments.filter((x) => !(x.ns === ns && x.name === name))
    s.pods = s.pods.filter((p) => !(p.ns === ns && p.owner === name))
    return { out: `deployment.apps "${name}" deleted`, code: 0 }
  }
  for (const [k, key] of [
    ['jobs', 'jobs'],
    ['cronjobs', 'cronjobs'],
    ['configmaps', 'configmaps'],
    ['secrets', 'secrets'],
  ] as const) {
    if (kind !== k) continue
    const list = s[key] as Meta[]
    if (!list.some((x) => x.ns === ns && x.name === name)) return notFound(kind, name)
    ;(s[key] as Meta[]) = list.filter((x) => !(x.ns === ns && x.name === name))
    return { out: `${SINGULAR[kind]} "${name}" deleted`, code: 0 }
  }
  return { out: `error: the server doesn't have a resource type "${kind}"`, code: 1 }
}

function describePod(p: PodView, now: number): string {
  const sp = p.spec
  const L: string[] = [
    `Name:             ${p.name}`,
    `Namespace:        ${p.ns}`,
    `Node:             ${p.node ? `${p.node}/10.0.1.${11 + NODES.indexOf(p.node)}` : '<none>'}`,
    `Start Time:       ${new Date(p.created).toISOString()}`,
    `Labels:           ${p.ownerKind === 'Job' ? `job-name=${p.owner}` : `app=${p.owner}`}`,
    `Status:           ${p.phase}`,
    `Controlled By:    ${p.ownerKind === 'Job' ? `Job/${p.owner}` : `ReplicaSet/${p.name.split('-').slice(0, -1).join('-')}`}`,
    'Containers:',
    `  ${sp.container}:`,
    `    Image:          ${sp.image}`,
  ]
  const state =
    p.status === 'Completed'
      ? ['Terminated', '      Reason:       Completed', '      Exit Code:    0']
      : p.phase === 'Failed'
        ? ['Terminated', `      Reason:       ${p.lastExit!.reason}`, `      Exit Code:    ${p.lastExit!.code}`]
        : p.status === 'Running'
          ? ['Running']
          : p.status === 'Pending'
            ? ['Waiting', '      Reason:       (스케줄 안 됨: 아래 Events)']
            : ['Waiting', `      Reason:       ${p.status === 'OOMKilled' ? 'CrashLoopBackOff' : p.status}`]
  L.push(`    State:          ${state[0]}`, ...state.slice(1))
  if (p.lastExit && p.phase !== 'Failed')
    L.push(
      '    Last State:     Terminated',
      `      Reason:       ${p.lastExit.reason}`,
      `      Exit Code:    ${p.lastExit.code}`,
      `      Finished:     ${new Date(p.lastExit.at).toISOString()}`,
    )
  L.push(`    Ready:          ${p.ready ? 'True' : 'False'}`, `    Restart Count:  ${p.restarts}`)
  if (sp.limMem || sp.limCpu)
    L.push(
      '    Limits:',
      ...(sp.limCpu ? [`      cpu:     ${sp.limCpu}`] : []),
      ...(sp.limMem ? [`      memory:  ${memText(sp.limMem)}`] : []),
    )
  if (sp.reqMem || sp.reqCpu)
    L.push(
      '    Requests:',
      ...(sp.reqCpu ? [`      cpu:     ${sp.reqCpu}`] : []),
      ...(sp.reqMem ? [`      memory:  ${memText(sp.reqMem)}`] : []),
    )
  L.push('    Environment:')
  if (!Object.keys(p.envNote).length) L.push('      <none>')
  for (const [k, v] of Object.entries(p.envNote)) L.push(`      ${k}:  ${v}`)
  L.push('Events:')
  const evs = p.events.filter((e) => e.at <= now)
  if (!evs.length) L.push('  <none>')
  else
    L.push(
      table(
        ['  Type', 'Reason', 'Age', 'From', 'Message'],
        evs.map((e) => [
          `  ${e.type}`,
          e.reason,
          age(e.at, now),
          e.reason === 'Scheduled' || e.reason === 'FailedScheduling' ? 'default-scheduler' : 'kubelet',
          e.message,
        ]),
      ),
    )
  return L.join('\n')
}

/**
 * `kubectl <args>` against the disk: what the terminal prints and the exit code. The Kubernetes
 * app calls this too. `cwd` resolves `-f` paths.
 */
export async function kubectl(disk: Disk, args: string[], cwd: string, now = Date.now()): Promise<KubectlOut> {
  const s = await readState(disk)
  // Flags may come before the command: kubectl -n data get pods.
  const lead: string[] = []
  while (args[0] === '-n' || args[0] === '--namespace' || args[0]?.startsWith('--namespace=') || args[0] === '-A') {
    const a = args[0]!
    lead.push(...(a === '-n' || a === '--namespace' ? args.slice(0, 2) : [a]))
    args = args.slice(a === '-n' || a === '--namespace' ? 2 : 1)
  }
  const [sub, ...more] = args
  const rest = [...more, ...lead]
  const f = parseFlags(rest, DEFAULT_NS)
  const ns = f.ns
  const view = async () => {
    const c = await ctx(disk, s, now)
    const pods = allPods(c)
    return { pods, jobs: jobViews(c, pods) }
  }
  const inNs = <T extends { ns: string }>(xs: T[]) => (f.all ? xs : xs.filter((x) => x.ns === ns))
  let res: KubectlOut
  let write = false
  switch (sub) {
    case undefined:
    case 'help':
    case '--help':
      return { out: USAGE, code: 0 }
    case 'version':
      return {
        out: f.bools.has('--client')
          ? `Client Version: ${KUBE_VERSION}\nKustomize Version: v5.4.2`
          : `Client Version: ${KUBE_VERSION}\nKustomize Version: v5.4.2\nServer Version: ${KUBE_VERSION}`,
        code: 0,
      }
    case 'config':
      return {
        out:
          rest[0] === 'current-context'
            ? 'corp-dev'
            : rest[0] === 'get-contexts'
              ? table(['CURRENT', 'NAME', 'CLUSTER', 'NAMESPACE'], [['*', 'corp-dev', 'corp-dev', 'default']])
              : 'kubectl config current-context · get-contexts',
        code: 0,
      }
    case 'cluster-info':
      return { out: 'Kubernetes control plane is running at https://k8s-dev.corp.local:6443', code: 0 }
    case 'get': {
      const kind = KINDS[f.rest[0] ?? '']
      if (!kind)
        return {
          out: f.rest[0]
            ? `error: the server doesn't have a resource type "${f.rest[0]}"`
            : 'error: You must specify the type of resource to get.\n예: kubectl get pods',
          code: 1,
        }
      const name = f.rest[1]
      const v = await view()
      const wide = f.out === 'wide'
      const nsCol = f.all
      const pre = (x: { ns: string }) => (nsCol ? [x.ns] : [])
      const head = (h: string[]) => (nsCol ? ['NAMESPACE', ...h] : h)
      const sel = <T extends { owner?: string; name: string }>(xs: T[]) =>
        f.selector
          ? xs.filter(
              (x) =>
                (f.selector![0] === 'app' || f.selector![0] === 'job-name') && (x.owner ?? x.name) === f.selector![1],
            )
          : xs
      if (kind === 'nodes') {
        res = {
          out: table(
            ['NAME', 'STATUS', 'ROLES', 'AGE', 'VERSION', ...(wide ? ['INTERNAL-IP', 'OS-IMAGE'] : [])],
            NODES.map((n, i) => [
              n,
              'Ready',
              '<none>',
              '87d',
              KUBE_VERSION,
              ...(wide ? [`10.0.1.${11 + i}`, 'Ubuntu 24.04.1 LTS'] : []),
            ]),
          ),
          code: 0,
        }
        break
      }
      if (kind === 'namespaces') {
        res = {
          out: table(
            ['NAME', 'STATUS', 'AGE'],
            s.namespaces.map((n) => [n, 'Active', '87d']),
          ),
          code: 0,
        }
        break
      }
      if (kind === 'pods') {
        let pods = sel(inNs(v.pods))
        if (name) {
          pods = pods.filter((p) => p.name === name)
          if (!pods.length) return notFound('pods', name)
        }
        if (!pods.length) {
          res = { out: f.all ? 'No resources found' : `No resources found in ${ns} namespace.`, code: 0 }
          break
        }
        if (f.out === 'name') {
          res = { out: pods.map((p) => `pod/${p.name}`).join('\n'), code: 0 }
          break
        }
        if (f.out === 'yaml' && name) {
          const p = pods[0]!
          res = {
            out: stringify({
              apiVersion: 'v1',
              kind: 'Pod',
              metadata: { name: p.name, namespace: p.ns },
              spec: specToYaml(p.spec),
              status: { phase: p.phase },
            }).trimEnd(),
            code: 0,
          }
          break
        }
        res = {
          out: table(
            head(['NAME', 'READY', 'STATUS', 'RESTARTS', 'AGE', ...(wide ? ['NODE'] : [])]),
            pods.map((p) => [
              ...pre(p),
              p.name,
              `${p.ready ? 1 : 0}/1`,
              p.status,
              p.restarts ? `${p.restarts} (${age(p.lastExit!.at, now)} ago)` : '0',
              age(p.created, now),
              ...(wide ? [p.node ?? '<none>'] : []),
            ]),
          ),
          code: 0,
        }
        break
      }
      if (kind === 'deployments' || kind === 'all') {
        const ds = inNs(s.deployments).filter((d) => !name || d.name === name)
        if (name && !ds.length) return notFound('deployments', name)
        const rows = ds.map((d) => {
          const mine = v.pods.filter((p) => p.ownerKind === 'Deployment' && p.owner === d.name && p.ns === d.ns)
          return [
            ...pre(d),
            d.name,
            `${mine.filter((p) => p.ready).length}/${d.replicas}`,
            String(mine.filter((p) => p.spec === d.spec || sameSpec(p.spec, d.spec)).length),
            String(mine.filter((p) => p.ready).length),
            age(d.created, now),
            ...(wide ? [d.spec.container, d.spec.image] : []),
          ]
        })
        const out = rows.length
          ? table(
              head(['NAME', 'READY', 'UP-TO-DATE', 'AVAILABLE', 'AGE', ...(wide ? ['CONTAINERS', 'IMAGES'] : [])]),
              rows,
            )
          : ''
        if (kind === 'deployments') {
          res = { out: out || `No resources found in ${ns} namespace.`, code: 0 }
          break
        }
        const podsOut = (await kubectl(disk, ['get', 'pods', ...(f.all ? ['-A'] : ['-n', ns])], cwd, now)).out
        const jobsOut = (await kubectl(disk, ['get', 'jobs', ...(f.all ? ['-A'] : ['-n', ns])], cwd, now)).out
        res = {
          out:
            [podsOut, out, jobsOut].filter((x) => x && !x.startsWith('No resources')).join('\n\n') ||
            `No resources found in ${ns} namespace.`,
          code: 0,
        }
        break
      }
      if (kind === 'jobs') {
        const js = inNs(v.jobs.map((j) => ({ ...j, ns: j.job.ns }))).filter((j) => !name || j.job.name === name)
        if (name && !js.length) return notFound('jobs', name)
        res = {
          out: js.length
            ? table(
                head(['NAME', 'STATUS', 'COMPLETIONS', 'DURATION', 'AGE']),
                js.map((j) => [
                  ...pre(j),
                  j.job.name,
                  j.status,
                  `${j.succeeded}/1`,
                  age(j.job.created, j.finished ?? now),
                  age(j.job.created, now),
                ]),
              )
            : `No resources found in ${ns} namespace.`,
          code: 0,
        }
        break
      }
      if (kind === 'cronjobs') {
        const cs = inNs(s.cronjobs).filter((c) => !name || c.name === name)
        if (name && !cs.length) return notFound('cronjobs', name)
        res = {
          out: cs.length
            ? table(
                head(['NAME', 'SCHEDULE', 'TIMEZONE', 'SUSPEND', 'ACTIVE', 'LAST SCHEDULE', 'AGE']),
                cs.map((c) => {
                  const last = s.jobs.filter((j) => j.ns === c.ns && j.from === c.name).at(-1)
                  return [
                    ...pre(c),
                    c.name,
                    c.schedule,
                    'Asia/Seoul',
                    'False',
                    '0',
                    last ? age(last.created, now) : '<none>',
                    age(c.created, now),
                  ]
                }),
              )
            : `No resources found in ${ns} namespace.`,
          code: 0,
        }
        break
      }
      if (kind === 'configmaps' || kind === 'secrets') {
        const list = inNs(kind === 'secrets' ? s.secrets : s.configmaps).filter((c) => !name || c.name === name)
        if (name && !list.length) return notFound(kind, name)
        if (f.out === 'yaml' && name) {
          const c = list[0]!
          const data =
            kind === 'secrets'
              ? Object.fromEntries(Object.entries(c.data).map(([k, v]) => [k, btoa(unescape(encodeURIComponent(v)))]))
              : c.data
          res = {
            out: stringify({
              apiVersion: 'v1',
              kind: kind === 'secrets' ? 'Secret' : 'ConfigMap',
              metadata: { name: c.name, namespace: c.ns },
              data,
            }).trimEnd(),
            code: 0,
          }
          break
        }
        res = {
          out: list.length
            ? table(
                head(kind === 'secrets' ? ['NAME', 'TYPE', 'DATA', 'AGE'] : ['NAME', 'DATA', 'AGE']),
                list.map((c) => [
                  ...pre(c),
                  c.name,
                  ...(kind === 'secrets' ? ['Opaque'] : []),
                  String(Object.keys(c.data).length),
                  age(c.created, now),
                ]),
              )
            : `No resources found in ${ns} namespace.`,
          code: 0,
        }
        break
      }
      if (kind === 'events') {
        const evs = inNs([...s.events, ...v.pods.flatMap((p) => p.events)])
          .filter((e) => e.at <= now)
          .sort((a, b) => a.at - b.at)
          .slice(-40)
        res = {
          out: evs.length
            ? table(
                head(['LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE']),
                evs.map((e) => [...pre(e), age(e.at, now), e.type, e.reason, e.object, e.message]),
              )
            : `No resources found in ${ns} namespace.`,
          code: 0,
        }
        break
      }
      return { out: `error: the server doesn't have a resource type "${f.rest[0]}"`, code: 1 }
    }
    case 'describe': {
      const t = target(f.rest)
      if (!t)
        return {
          out: 'error: You must specify the type of resource to describe.\n예: kubectl describe pod 이름',
          code: 1,
        }
      const [kind, name] = t
      const v = await view()
      if (kind === 'pods') {
        const all = inNs(v.pods).filter((p) => !f.selector || p.owner === f.selector[1])
        // The exact name, or every pod whose name starts with it (`describe pod pay-api`), as kubectl does.
        const same = all.filter((p) => !name || p.name === name)
        const ps = same.length ? same : all.filter((p) => p.name.startsWith(name!))
        if (!ps.length) return notFound('pods', name)
        res = { out: ps.map((p) => describePod(p, now)).join('\n\n'), code: 0 }
        break
      }
      if (kind === 'nodes') {
        if (name && !NODES.includes(name))
          return { out: `Error from server (NotFound): nodes "${name}" not found`, code: 1 }
        const one = (n: string) => {
          const mine = v.pods.filter((p) => p.node === n && p.phase !== 'Succeeded' && p.phase !== 'Failed')
          const req = mine.reduce((a, p) => a + p.spec.reqMem, 0)
          const lim = mine.reduce((a, p) => a + p.spec.limMem, 0)
          return [
            `Name:               ${n}`,
            'Roles:              <none>',
            `Capacity:`,
            `  cpu:     4`,
            `  memory:  ${memText(NODE_TOTAL)}`,
            `Allocatable:`,
            `  cpu:     4`,
            `  memory:  ${memText(ALLOCATABLE)}`,
            'Non-terminated Pods:',
            table(
              ['  Namespace', 'Name', 'Memory Requests', 'Memory Limits'],
              mine.map((p) => [`  ${p.ns}`, p.name, memText(p.spec.reqMem), memText(p.spec.limMem)]),
            ),
            'Allocated resources:',
            `  memory  ${memText(req)} (${Math.round((req / ALLOCATABLE) * 100)}%)  ${memText(lim)} (${Math.round((lim / ALLOCATABLE) * 100)}%)`,
          ].join('\n')
        }
        // Without a name: every node, one after another.
        res = { out: (name ? [name] : NODES).map(one).join('\n\n'), code: 0 }
        break
      }
      if (kind === 'deployments') {
        const d = s.deployments.find((x) => x.ns === ns && x.name === name)
        if (!d) return notFound(kind, name)
        const mine = v.pods.filter((p) => p.ownerKind === 'Deployment' && p.owner === d.name && p.ns === d.ns)
        const sp = d.spec
        res = {
          out: [
            `Name:                   ${d.name}`,
            `Namespace:              ${d.ns}`,
            `Replicas:               ${d.replicas} desired | ${mine.length} updated | ${mine.length} total | ${mine.filter((p) => p.ready).length} available | ${mine.filter((p) => !p.ready).length} unavailable`,
            'StrategyType:           RollingUpdate',
            'Pod Template:',
            `  Containers:`,
            `   ${sp.container}:`,
            `    Image:      ${sp.image}`,
            `    Limits:     ${sp.limMem ? `memory: ${memText(sp.limMem)}` : '<none>'}`,
            `    Requests:   ${sp.reqMem ? `memory: ${memText(sp.reqMem)}` : '<none>'}`,
            `Annotations:            deployment.kubernetes.io/revision: ${d.revision}`,
          ].join('\n'),
          code: 0,
        }
        break
      }
      if (kind === 'jobs') {
        const j = v.jobs.find((x) => x.job.ns === ns && x.job.name === name)
        if (!j) return notFound(kind, name)
        const sp = j.job.spec
        const L = [
          `Name:             ${j.job.name}`,
          `Namespace:        ${j.job.ns}`,
          ...(j.job.from ? [`Controlled By:    CronJob/${j.job.from}`] : []),
          `Backoff Limit:    ${j.job.backoffLimit}`,
          `Pods Statuses:    ${j.pods.filter((p) => p.phase === 'Running').length} Active / ${j.succeeded} Succeeded / ${j.failed} Failed`,
          'Pod Template:',
          `  Containers:`,
          `   ${sp.container}:`,
          `    Image:      ${sp.image}`,
          `    Limits:     ${sp.limMem ? `memory: ${memText(sp.limMem)}` : '<none>'}`,
          `    Requests:   ${sp.reqMem ? `memory: ${memText(sp.reqMem)}` : '<none>'}`,
          'Events:',
        ]
        const evs = j.pods.map((p) => ({
          at: p.created,
          reason: 'SuccessfulCreate',
          msg: `Created pod: ${p.name}`,
          type: 'Normal',
        }))
        if (j.status === 'Failed')
          evs.push({
            at: j.finished ?? now,
            reason: 'BackoffLimitExceeded',
            msg: 'Job has reached the specified backoff limit',
            type: 'Warning',
          })
        if (j.status === 'Complete')
          evs.push({ at: j.finished ?? now, reason: 'Completed', msg: 'Job completed', type: 'Normal' })
        L.push(
          table(
            ['  Type', 'Reason', 'Age', 'From', 'Message'],
            evs.map((e) => [`  ${e.type}`, e.reason, age(e.at, now), 'job-controller', e.msg]),
          ),
        )
        res = { out: L.join('\n'), code: 0 }
        break
      }
      if (kind === 'cronjobs') {
        const c = s.cronjobs.find((x) => x.ns === ns && x.name === name)
        if (!c) return notFound(kind, name)
        res = {
          out: [
            `Name:                          ${c.name}`,
            `Namespace:                     ${c.ns}`,
            `Schedule:                      ${c.schedule}`,
            `Backoff Limit:                 ${c.backoffLimit}`,
            `  Image:      ${c.spec.image}`,
            `  Limits:     ${c.spec.limMem ? `memory: ${memText(c.spec.limMem)}` : '<none>'}`,
            `  Requests:   ${c.spec.reqMem ? `memory: ${memText(c.spec.reqMem)}` : '<none>'}`,
          ].join('\n'),
          code: 0,
        }
        break
      }
      return { out: `error: 이 연습용 kubectl 은 pod · deploy · job · cronjob · node 를 describe 해요`, code: 1 }
    }
    case 'logs': {
      const t = f.rest[0]?.includes('/') ? target(f.rest) : (['pods', f.rest[0] ?? ''] as [string, string])
      if (!t || !t[1]) return { out: "error: expected 'logs [-f] [-p] (POD | TYPE/NAME) [-c CONTAINER]'.", code: 1 }
      const v = await view()
      const pods = inNs(v.pods)
      const pod =
        t[0] === 'pods'
          ? pods.find((p) => p.name === t[1])
          : pods
              .filter(
                (p) => p.owner === t[1] && (t[0] === 'jobs' ? p.ownerKind === 'Job' : p.ownerKind === 'Deployment'),
              )
              .at(-1)
      if (!pod)
        return t[0] === 'pods' ? notFound('pods', t[1]) : { out: `error: ${t[0]}/${t[1]} 의 파드가 없어요`, code: 1 }
      const prev = f.bools.has('-p') || f.bools.has('--previous')
      if (prev) {
        if (!pod.previous)
          return {
            out: `Error from server (BadRequest): previous terminated container "${pod.spec.container}" in pod "${pod.name}" not found`,
            code: 1,
          }
        res = { out: pod.previous.join('\n'), code: 0 }
        break
      }
      if (['Pending', 'ErrImagePull', 'ImagePullBackOff', 'CreateContainerConfigError'].includes(pod.status))
        return {
          out: `Error from server (BadRequest): container "${pod.spec.container}" in pod "${pod.name}" is waiting to start: ${pod.status === 'Pending' ? 'ContainerCreating' : pod.status === 'CreateContainerConfigError' ? 'CreateContainerConfigError' : 'trying and failing to pull image'}`,
          code: 1,
        }
      const tail = f.opts['--tail'] ? Number(f.opts['--tail']) : 0
      res = { out: (tail > 0 ? pod.logs.slice(-tail) : pod.logs).join('\n'), code: 0 }
      break
    }
    case 'apply':
    case 'delete': {
      if (f.files.length) {
        res = await apply(disk, s, f, cwd, now, sub === 'delete')
        write = res.code === 0 || sub === 'apply'
        break
      }
      if (sub === 'apply') return { out: 'error: must specify one of -f and -k', code: 1 }
      const t = target(f.rest)
      if (!t)
        return {
          out: 'error: resource(s) were provided, but no name was specified\n예: kubectl delete pod 이름',
          code: 1,
        }
      const names = f.rest[0]!.includes('/') ? [t[1], ...f.rest.slice(1)] : f.rest.slice(1)
      const outs: string[] = []
      let code = 0
      for (const n of names) {
        const r = await remove(s, t[0], ns, n, now)
        outs.push(r.out)
        code ||= r.code
      }
      res = { out: outs.join('\n'), code }
      write = true
      break
    }
    case 'scale': {
      const t = target(f.rest)
      const n = Number(f.opts['--replicas'])
      if (!t || f.opts['--replicas'] === undefined || !Number.isInteger(n) || n < 0)
        return {
          out: 'error: --replicas=COUNT 와 deploy/이름 이 필요해요\n예: kubectl scale deploy/edu-web --replicas=3',
          code: 1,
        }
      const d = s.deployments.find((x) => x.ns === ns && x.name === t[1])
      if (t[0] !== 'deployments' || !d) return notFound(t[0], t[1])
      scaleTo(s, d, n, now)
      res = { out: `deployment.apps/${d.name} scaled`, code: 0 }
      write = true
      break
    }
    case 'rollout': {
      const [op, ...more] = f.rest
      const t = target(more)
      const d = t && s.deployments.find((x) => x.ns === ns && x.name === t[1])
      if (!t || t[0] !== 'deployments' || !d)
        return t
          ? notFound(t[0], t[1])
          : { out: 'error: required resource not specified\n예: kubectl rollout status deploy/이름', code: 1 }
      if (op === 'status') {
        const v = await view()
        const mine = v.pods.filter((p) => p.ownerKind === 'Deployment' && p.owner === d.name && p.ns === d.ns)
        const ok = mine.filter((p) => p.ready).length
        res =
          ok >= d.replicas
            ? { out: `deployment "${d.name}" successfully rolled out`, code: 0 }
            : {
                out: `Waiting for deployment "${d.name}" rollout to finish: ${ok} of ${d.replicas} updated replicas are available...\nerror: timed out waiting for the condition (파드 상태는 kubectl get pods 로)`,
                code: 1,
              }
        break
      }
      if (op === 'history') {
        res = {
          out:
            `deployment.apps/${d.name}\n` +
            table(
              ['REVISION', 'CHANGE-CAUSE'],
              d.history.map((h) => [
                String(h.revision),
                `${h.cause} (${h.spec.image}${h.spec.limMem ? `, limit ${memText(h.spec.limMem)}` : ''})`,
              ]),
            ),
          code: 0,
        }
        break
      }
      if (op === 'undo') {
        const want = f.opts['--to-revision'] ? Number(f.opts['--to-revision']) : (d.history.at(-2)?.revision ?? 0)
        const h = d.history.find((x) => x.revision === want)
        if (!h) return { out: `error: unable to find specified revision ${want} in history`, code: 1 }
        rollTo(s, d, h.spec, `rollout undo (revision ${want})`, now)
        res = { out: `deployment.apps/${d.name} rolled back`, code: 0 }
        write = true
        break
      }
      if (op === 'restart') {
        s.pods = s.pods.filter((p) => !(p.ns === d.ns && p.owner === d.name))
        newPods(s, d, d.replicas, now)
        res = { out: `deployment.apps/${d.name} restarted`, code: 0 }
        write = true
        break
      }
      return { out: `error: unknown command "rollout ${op ?? ''}"`, code: 1 }
    }
    case 'set': {
      const [what, ...more] = f.rest
      const t = target(more)
      if (!t) return { out: 'error: 예: kubectl set resources deploy/이름 --limits=memory=1Gi', code: 1 }
      const holder =
        t[0] === 'deployments'
          ? s.deployments.find((x) => x.ns === ns && x.name === t[1])
          : t[0] === 'cronjobs'
            ? s.cronjobs.find((x) => x.ns === ns && x.name === t[1])
            : undefined
      if (t[0] === 'jobs')
        return {
          out: `The Job "${t[1]}" is invalid: spec.template: Invalid value: core.PodTemplateSpec{…}: field is immutable\nhint: Job 은 고칠 수 없어요. CronJob 이나 YAML 을 고치고 Job 을 다시 만들어요.`,
          code: 1,
        }
      if (!holder) return notFound(t[0], t[1])
      const sp: PodSpec = { ...holder.spec }
      if (what === 'resources') {
        for (const [flag, kind] of [
          ['--limits', 'lim'],
          ['--requests', 'req'],
        ] as const) {
          const v = f.opts[flag]
          if (!v) continue
          for (const part of v.split(',')) {
            const [k, val] = part.split('=')
            if (k === 'memory') {
              const mi = parseMem(val)
              if (!mi || Number.isNaN(mi))
                return { out: `error: invalid memory quantity "${val ?? ''}" (예: 512Mi, 1Gi)`, code: 1 }
              if (kind === 'lim') sp.limMem = mi
              else sp.reqMem = mi
            } else if (k === 'cpu') {
              if (kind === 'lim') sp.limCpu = val ?? ''
              else sp.reqCpu = val ?? ''
            }
          }
        }
        if (sp.limMem && sp.reqMem > sp.limMem)
          return {
            out: `error: requests memory ${memText(sp.reqMem)} 가 limits ${memText(sp.limMem)} 보다 커요 (must be less than or equal to memory limit)`,
            code: 1,
          }
      } else if (what === 'image') {
        const pair = more.find((m) => m.includes('='))
        if (!pair) return { out: 'error: 예: kubectl set image deploy/이름 컨테이너=이미지:태그', code: 1 }
        sp.image = pair.split('=')[1] ?? sp.image
      } else return { out: `error: unknown command "set ${what ?? ''}"`, code: 1 }
      if ('replicas' in holder) rollTo(s, holder, sp, `kubectl set ${what}`, now)
      else holder.spec = sp
      res = {
        out: `${t[0] === 'deployments' ? 'deployment.apps' : 'cronjob.batch'}/${t[1]} ${what === 'image' ? 'image' : 'resource requirements'} updated`,
        code: 0,
      }
      write = true
      break
    }
    case 'create': {
      const [what, ...more] = f.rest
      if (what === 'secret') {
        const name = more[1]
        if (more[0] !== 'generic' || !name)
          return { out: 'error: 예: kubectl create secret generic 이름 --from-literal=키=값', code: 1 }
        if (s.secrets.some((x) => x.ns === ns && x.name === name))
          return { out: `error: failed to create secret secrets "${name}" already exists`, code: 1 }
        const data: Record<string, string> = {}
        for (const lit of (f.opts['--from-literal'] ?? '').split('\n').filter(Boolean)) {
          const eq = lit.indexOf('=')
          if (eq > 0) data[lit.slice(0, eq)] = lit.slice(eq + 1)
        }
        // --from-file=파일 (the key is its name) · --from-file=키=파일
        for (const item of (f.opts['--from-file'] ?? '').split('\n').filter(Boolean)) {
          const eq = item.indexOf('=')
          const file = item.slice(eq + 1)
          const path = file.startsWith('/') ? file : file.startsWith('~/') ? HOME + file.slice(1) : `${cwd}/${file}`
          if (!(await disk.exists(path)))
            return { out: `error: error reading ${file}: no such file or directory`, code: 1 }
          data[eq > 0 ? item.slice(0, eq) : file.split('/').at(-1)!] = await disk.readText(path)
        }
        s.secrets.push({ ns, name, created: now, labels: {}, data })
        res = { out: `secret/${name} created`, code: 0 }
        write = true
        break
      }
      if (what === 'job') {
        const name = more[0]
        const from = f.opts['--from'] ?? ''
        const cjName = from.replace(/^(cronjob|cj|cronjobs)\//, '')
        const cj = s.cronjobs.find((x) => x.ns === ns && x.name === cjName)
        if (!name || !from) return { out: 'error: 예: kubectl create job 이름 --from=cronjob/크론잡이름', code: 1 }
        if (!cj) return notFound('cronjobs', cjName)
        if (s.jobs.some((x) => x.ns === ns && x.name === name))
          return { out: `error: failed to create job: jobs.batch "${name}" already exists`, code: 1 }
        s.jobs.push({
          ns,
          name,
          created: now,
          labels: {},
          spec: { ...cj.spec },
          backoffLimit: cj.backoffLimit,
          from: cj.name,
        })
        res = { out: `job.batch/${name} created`, code: 0 }
        write = true
        break
      }
      if (what === 'namespace' || what === 'ns') {
        const name = more[0]
        if (!name) return { out: 'error: 예: kubectl create namespace 이름', code: 1 }
        if (s.namespaces.includes(name))
          return { out: `Error from server (AlreadyExists): namespaces "${name}" already exists`, code: 1 }
        s.namespaces.push(name)
        res = { out: `namespace/${name} created`, code: 0 }
        write = true
        break
      }
      return {
        out: '이 연습용 kubectl 은 create secret generic · create job --from=cronjob/… · create namespace 를 알아요. 나머지는 YAML 로 apply 해요.',
        code: 1,
      }
    }
    case 'top': {
      const v = await view()
      if (f.rest[0] === 'nodes' || f.rest[0] === 'node' || f.rest[0] === 'no') {
        res = {
          out: table(
            ['NAME', 'CPU(cores)', 'CPU(%)', 'MEMORY(bytes)', 'MEMORY(%)'],
            NODES.map((n) => {
              const used = NODE_SYSTEM + v.pods.filter((p) => p.node === n).reduce((a, p) => a + p.usage, 0)
              return [
                n,
                `${180 + Math.round(used / 20)}m`,
                `${Math.round((180 + used / 20) / 40)}%`,
                `${Math.round(used)}Mi`,
                `${Math.round((used / NODE_TOTAL) * 100)}%`,
              ]
            }),
          ),
          code: 0,
        }
        break
      }
      if (f.rest[0] !== 'pods' && f.rest[0] !== 'pod' && f.rest[0] !== 'po')
        return { out: 'error: 예: kubectl top pods · kubectl top nodes', code: 1 }
      const pods = inNs(v.pods).filter((p) => p.phase === 'Running' && p.usage > 0)
      res = {
        out: pods.length
          ? table(
              ['NAME', 'CPU(cores)', 'MEMORY(bytes)'],
              pods.map((p) => [p.name, `${2 + (p.usage % 7)}m`, `${Math.round(p.usage)}Mi`]),
            )
          : `No resources found in ${ns} namespace.`,
        code: 0,
      }
      break
    }
    default:
      return { out: `error: unknown command "${sub}" for "kubectl"\nRun 'kubectl --help' for usage.`, code: 1 }
  }
  if (write) await saveState(disk, s)
  return res
}
