import { BIG_DAY, IMAGES, memText, readState, saveState, snapshot } from '../k8s/engine'
import type { K8sState, PodSpec } from '../k8s/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { CJ, IMAGE, NS, PASSWORD, RUN_DATE, SECRET } from './k8sCronJob'
import type { MissionDef } from './types'

/**
 * Emergency (after `k8s-cronjob-deploy`): last night was the spring sale, ten times the visits.
 * The nightly batch Job for 3월 10일 was OOMKilled three times and gave up (BackoffLimitExceeded),
 * so the 9 AM report has no numbers. Read why (describe: OOMKilled, exit 137), run the day again
 * with a memory limit that fits (a Job can't be edited: delete and apply, or a new name), and raise
 * the CronJob's memory so the next big day doesn't fail the same way.
 */
export const ONCALL = `${HOME}/oncall`
export const JOB = `${CJ}-0310`
export const JOB_FILE = `${ONCALL}/${JOB}.yaml`
/** Memory the batch needs on the sale day (Mi). */
export const BIG_USE = IMAGES[IMAGE]!.mem({ RUN_DATE: BIG_DAY, DB_PASSWORD: PASSWORD })

const SPEC: PodSpec = {
  container: 'batch',
  image: IMAGE,
  env: [
    { name: 'RUN_DATE', value: RUN_DATE },
    { name: 'DB_PASSWORD', secret: { name: SECRET, key: 'password' } },
  ],
  reqMem: 384,
  limMem: 512,
  reqCpu: '',
  limCpu: '',
  restartPolicy: 'Never',
}

export const JOB_YAML = `# Airflow 가 3월 10일 치로 만든 Job (밤 2시). 다시 돌리려면 이 파일을 고쳐서 써요.
apiVersion: batch/v1
kind: Job
metadata:
  name: ${JOB}
  namespace: ${NS}
spec:
  backoffLimit: 2
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: batch
          image: ${IMAGE}
          env:
            - name: RUN_DATE
              value: "${BIG_DAY}"
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: ${SECRET}
                  key: password
          resources:
            requests:
              memory: 384Mi
            limits:
              memory: 512Mi
`

const NOTE = `# 긴급: 방문 수 리포트 3월 10일 치가 비어 있음

- 9시 리포트에 어제 (3/10, 봄 세일) 방문 수가 없어요. 마케팅팀이 세일 성과 보고에 써야 해요.
- 밤 2시 배치 Job: ${JOB} (네임스페이스 ${NS})
- 어제는 세일이라 방문이 평소의 10배였어요.
- Job 원본: ~/oncall/${JOB}.yaml
- 노드 한 대가 파드에게 줄 수 있는 메모리는 7Gi 예요 (kubectl describe node).
`

export function seedOom(s: K8sState, now: number) {
  s.secrets = s.secrets.filter((x) => !(x.ns === NS && x.name === SECRET))
  s.secrets.push({ ns: NS, name: SECRET, created: now - 86_400_000 * 3, labels: {}, data: { password: PASSWORD } })
  s.cronjobs = s.cronjobs.filter((c) => !(c.ns === NS && c.name === CJ))
  s.cronjobs.push({
    ns: NS,
    name: CJ,
    created: now - 86_400_000 * 3,
    labels: {},
    schedule: '0 2 * * *',
    spec: SPEC,
    backoffLimit: 2,
  })
  s.jobs = s.jobs.filter((j) => !(j.ns === NS && (j.name === JOB || j.from === CJ)))
  s.jobs.push({
    ns: NS,
    name: JOB,
    created: now - 6 * 3600_000,
    labels: {},
    spec: { ...SPEC, env: [{ name: 'RUN_DATE', value: BIG_DAY }, SPEC.env[1]!] },
    backoffLimit: 2,
    from: CJ,
  })
}

async function prepare(disk: Disk) {
  if (await disk.exists(JOB_FILE)) return
  await disk.mkdirp(ONCALL)
  await disk.writeText(JOB_FILE, JOB_YAML)
  await disk.writeText(`${ONCALL}/README.md`, NOTE)
  const s = await readState(disk)
  seedOom(s, Date.now())
  await saveState(disk, s)
}

const bigJobs = async (ws: Workspace) =>
  (await snapshot(ws.disk)).jobs.filter(
    (j) => j.job.ns === NS && j.job.spec.env.some((e) => e.name === 'RUN_DATE' && e.value === BIG_DAY),
  )

async function rerun(ws: Workspace) {
  return (await bigJobs(ws)).some((j) => j.status === 'Complete')
}

async function cronRaised(ws: Workspace) {
  const c = (await readState(ws.disk)).cronjobs.find((x) => x.ns === NS && x.name === CJ)
  return !!c && c.spec.limMem >= BIG_USE && c.spec.reqMem > 0 && c.spec.reqMem <= 7168
}

/** When time runs out, 오태식 raises the memory and runs the day again. */
export async function recoverK8sOom(disk: Disk) {
  await prepare(disk)
  const s = await readState(disk)
  const c = s.cronjobs.find((x) => x.ns === NS && x.name === CJ)
  if (c) c.spec = { ...c.spec, reqMem: 1536, limMem: 2048 }
  const now = Date.now()
  s.jobs.push({
    ns: NS,
    name: `${JOB}-retry-oncall`,
    created: now,
    labels: {},
    spec: { ...SPEC, reqMem: 1536, limMem: 2048, env: [{ name: 'RUN_DATE', value: BIG_DAY }, SPEC.env[1]!] },
    backoffLimit: 2,
    from: CJ,
  })
  await saveState(disk, s)
}

const K = 'kubectl -n data'

export const k8sOom: MissionDef = {
  id: 'k8s-oom-batch',
  title: '긴급: 세일 다음 날 배치가 OOMKilled',
  summary:
    '봄 세일로 방문이 10배였던 3월 10일 치 배치 Job 이 OOMKilled 로 세 번 죽고 멈췄다. 9시 리포트가 비어 있다. 원인을 읽고, 맞는 메모리로 그날을 다시 돌리고, 다음 큰 날에 또 죽지 않게 CronJob 의 메모리도 올린다.',
  rank: '시니어',
  skill: 'Kubernetes · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'k8s-pods',
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'rerun',
      label: '3월 10일 치를 맞는 메모리로 다시 돌려 Complete',
      hint: `\`cat ~/oncall/README.md\` → \`${K} get jobs\` · \`${K} get pods\` → \`${K} describe pod -l job-name=${JOB}\` (Last State: OOMKilled, Exit Code 137 = 메모리 한도 초과). ~/oncall/${JOB}.yaml 의 limits 를 2Gi, requests 를 1536Mi 로 → Job 은 고칠 수 없으니 \`${K} delete job ${JOB}\` → \`kubectl apply -f ~/oncall/${JOB}.yaml\`.`,
      gui: `Kubernetes 앱 네임스페이스 data → \`잡\` 탭에서 ${JOB} 의 파드를 눌러 상태 (OOMKilled) 를 보고, **코드** 앱으로 ~/oncall/${JOB}.yaml 의 메모리를 고쳐 저장 → \`잡\` 탭에서 \`잡 지우기\` → \`YAML 파일\` 칸에 그 경로 → \`적용 (apply)\`.`,
      check: rerun,
      async stuck(ws) {
        const jobs = await bigJobs(ws)
        const last = jobs.at(-1)
        // The night's own Job (hours old) is what the README explains; only a rerun gets a hint.
        if (!last || last.status === 'Complete' || last.job.created < Date.now() - 3600_000) return null
        const pod = last.pods.at(-1)
        if (pod?.status === 'Pending')
          return `requests ${memText(last.job.spec.reqMem)} 를 받아 줄 노드가 없어요 (노드마다 7Gi). requests 는 실제로 쓰는 만큼 (약 ${Math.round(BIG_USE)}Mi) 이면 돼요.`
        if (last.job.spec.limMem && last.job.spec.limMem < BIG_USE)
          return `limits ${memText(last.job.spec.limMem)} 로는 또 OOMKilled 예요. 세일 날은 약 ${Math.round(BIG_USE)}Mi 를 써요 (kubectl top 이나 OOMKilled 가 난 한도로 짐작). 2Gi 정도로.`
        return null
      },
    },
    {
      id: 'cron',
      label: '다음 큰 날도 버티게 CronJob 의 메모리 올리기',
      hint: `\`${K} set resources cronjob/${CJ} --limits=memory=2Gi --requests=memory=1536Mi\` (또는 ~/visits-batch/k8s/cronjob.yaml 을 고쳐 apply). 손으로 고친 것은 YAML 에도 남겨야 다음 apply 때 되돌아가지 않아요.`,
      gui: `Kubernetes 앱 \`크론잡\` 탭에서 ${CJ} → 메모리 requests 1536Mi · limits 2Gi → \`메모리 바꾸기 (set resources)\`.`,
      check: cronRaised,
    },
  ],

  solution: [
    {
      title: '무엇이 죽었나',
      commands: [
        'cat ~/oncall/README.md',
        `${K} get jobs`,
        `${K} get pods`,
        `${K} describe pod -l job-name=${JOB}`,
        `${K} logs job/${JOB}`,
      ],
      text: 'Last State: Terminated, Reason: OOMKilled, Exit Code: 137. 컨테이너가 limits (512Mi) 를 넘어 커널이 죽였다. 세일 날은 줄이 10배라 한 번에 메모리로 읽으면 1.4Gi 가 넘는다.',
    },
    {
      title: '메모리 올리기',
      edit: {
        file: JOB_FILE,
        find: '            requests:\n              memory: 384Mi\n            limits:\n              memory: 512Mi',
        replace: '            requests:\n              memory: 1536Mi\n            limits:\n              memory: 2Gi',
      },
      text: 'requests 는 실제 쓰는 만큼, limits 는 그보다 조금 여유. 노드가 줄 수 있는 7Gi 를 넘기면 Pending 이 된다.',
    },
    {
      title: '다시 돌리기',
      commands: [`${K} delete job ${JOB}`, `kubectl apply -f ${JOB_FILE}`, `${K} get jobs`, `${K} logs job/${JOB}`],
      text: 'Job 은 만든 뒤 고칠 수 없다 (field is immutable). 지우고 다시 만든다.',
    },
    {
      title: '다음을 막기',
      commands: [
        `${K} set resources cronjob/${CJ} --limits=memory=2Gi --requests=memory=1536Mi`,
        `${K} describe cronjob ${CJ}`,
      ],
      text: '오늘 고친 것을 CronJob 에도. 근본적으로는 파일을 나눠 읽게 (chunk) 코드를 고치는 일을 다음 스프린트에 올린다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '긴급. 9시 리포트에 어제 세일 날 방문 수가 없다. 마케팅이 10시에 보고야. ~/oncall/README.md',
        prompt: 'd-k8s-oom',
      },
      { from: 'angel', text: '배치 Job 이 세 번 죽고 멈췄대요. 파드가 왜 죽었는지는 describe 에 남아 있어요.' },
    ],
    steps: {
      rerun: [{ from: 'devil', text: '리포트 채워졌다. 내일 또 이러면 곤란해. CronJob 도 고쳐.' }],
    },
    complete: [
      { from: 'devil', text: '마케팅 보고 들어갔다. 세일 같은 큰 날은 미리 알려 달라고 해 뒀어.' },
      {
        from: 'angel',
        text: 'Exit Code 137 · OOMKilled 는 "메모리 한도를 넘었다" 예요. 한도를 올리는 건 응급처치, 코드를 나눠 읽게 고치는 게 근본 해결이에요.',
      },
    ],
    prompts: {
      'd-k8s-oom': [
        {
          text: '죽은 파드의 상태부터 보고, 3월 10일 치를 먼저 다시 돌리겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 리포트가 먼저다.' }],
        },
        {
          text: 'Job 을 그대로 한 번 더 돌려 볼까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '세 번 죽은 걸 네 번째로? 왜 죽었는지부터 봐.' }],
        },
      ],
    },
  },
}
