import { IMAGES, memText, readState, saveState, snapshot } from '../k8s/engine'
import type { CronJob, K8sState } from '../k8s/engine'
import { REGISTRY } from '../docker/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * Senior work after the Kubernetes 기초 교육 (and the Docker image work): the visits batch moves
 * onto the company cluster as a CronJob. The draft YAML a teammate left uses the `latest` tag
 * (not in the registry), writes the DB password in plain text, and sets no memory. Put the password
 * in a Secret, pin the image, set requests and limits, apply, and run it once by hand.
 */
export const NS = 'data'
export const CJ = 'visits-nightly'
export const K8S_DIR = `${HOME}/visits-batch/k8s`
export const CJ_FILE = `${K8S_DIR}/cronjob.yaml`
export const SECRET = 'visits-db'
export const IMAGE = `${REGISTRY}/data/visits-batch:1.4.0`
export const PASSWORD = 'visits-2026!'
export const RUN_DATE = '2026-03-09'
/** What the batch uses on a normal day (Mi): the limit must cover it. */
export const NORMAL_USE = IMAGES[IMAGE]!.mem({ RUN_DATE, DB_PASSWORD: PASSWORD })

export const DRAFT = `# 방문 수 야간 배치: 매일 새벽 2시 (초안, 서지훈 작성 중 휴가)
apiVersion: batch/v1
kind: CronJob
metadata:
  name: ${CJ}
  namespace: ${NS}
spec:
  schedule: "0 2 * * *"
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: batch
              image: ${REGISTRY}/data/visits-batch:latest
              env:
                - name: RUN_DATE
                  value: "${RUN_DATE}"   # 운영에서는 Airflow 가 날짜를 넣어 Job 을 만들어요
                - name: DB_PASSWORD
                  value: "${PASSWORD}"
              # TODO: resources (requests · limits)
`

const README = `# 방문 수 배치 → 쿠버네티스 CronJob

팀장 메모
- 이미지는 지난번에 올린 ${IMAGE} (latest 는 레지스트리에 없음, 쓰지 말 것)
- 비밀번호는 YAML 에 쓰지 말고 Secret ${SECRET} (키: password) 로. 이 YAML 은 Git 에 올라가요.
- 메모리는 꼭 정하기: 평소 하루 치는 약 ${Math.round(NORMAL_USE)}Mi 써요 (docker 로 돌려 본 값). requests 는 그 정도, limits 는 여유 있게.
- 올리고 나면 새벽 2시를 기다리지 말고 한 번 손으로 돌려 확인: kubectl create job --from=cronjob/${CJ}
`

async function prepare(disk: Disk) {
  await disk.mkdirp(K8S_DIR)
  await disk.writeText(CJ_FILE, DRAFT)
  await disk.writeText(`${K8S_DIR}/README.md`, README)
  const s = await readState(disk)
  clearData(s)
  await saveState(disk, s)
}

/** The data namespace without this work's objects (taken again starts clean). */
export function clearData(s: K8sState) {
  s.cronjobs = s.cronjobs.filter((c) => !(c.ns === NS && c.name === CJ))
  s.jobs = s.jobs.filter((j) => !(j.ns === NS && (j.from === CJ || j.name.startsWith(CJ))))
  s.secrets = s.secrets.filter((x) => !(x.ns === NS && x.name === SECRET))
}

const cron = async (ws: Workspace) => (await readState(ws.disk)).cronjobs.find((c) => c.ns === NS && c.name === CJ)

async function secretOk(ws: Workspace) {
  const s = await readState(ws.disk)
  return s.secrets.some((x) => x.ns === NS && x.name === SECRET && x.data.password === PASSWORD)
}

const plainPassword = (c: CronJob) => c.spec.env.some((e) => e.name === 'DB_PASSWORD' && e.value !== undefined)
const fromSecret = (c: CronJob) =>
  c.spec.env.some((e) => e.name === 'DB_PASSWORD' && e.secret?.name === SECRET && e.secret.key === 'password')
const sized = (c: CronJob) => c.spec.reqMem > 0 && c.spec.limMem >= NORMAL_USE && c.spec.reqMem <= c.spec.limMem

export function cronProblem(c: CronJob | undefined): string | null {
  if (!c) return null
  if (c.spec.image !== IMAGE)
    return `이미지가 \`${c.spec.image}\` 예요. latest 는 레지스트리에 없어요 (파드가 ImagePullBackOff). \`${IMAGE}\` 로 고정해요.`
  if (plainPassword(c))
    return '비밀번호가 YAML 에 그대로 있어요. Git 에 올라가면 누구나 봐요. `valueFrom.secretKeyRef` 로 Secret 을 가리켜요.'
  if (!fromSecret(c)) return `DB_PASSWORD 가 Secret ${SECRET} 의 password 키를 가리키지 않아요.`
  if (!c.spec.reqMem || !c.spec.limMem)
    return 'resources 의 requests · limits memory 를 정해요. 안 정하면 노드 메모리를 다 쓸 수도 있어요.'
  if (c.spec.limMem < NORMAL_USE)
    return `limits ${memText(c.spec.limMem)} 는 평소 하루 치 (${Math.round(NORMAL_USE)}Mi) 보다 작아요. 돌리면 OOMKilled.`
  return null
}

async function cronOk(ws: Workspace) {
  const c = await cron(ws)
  return !!c && !cronProblem(c) && sized(c)
}

async function ranOnce(ws: Workspace) {
  if (!(await cronOk(ws))) return false
  const { jobs } = await snapshot(ws.disk)
  return jobs.some((j) => j.job.ns === NS && j.job.from === CJ && j.status === 'Complete')
}

const K = 'kubectl -n data'

export const k8sCronJob: MissionDef = {
  id: 'k8s-cronjob-deploy',
  title: '야간 배치를 쿠버네티스 CronJob 으로',
  summary:
    '방문 수 배치를 회사 클러스터의 CronJob 으로 올린다. 초안 YAML 의 latest 태그 · 평문 비밀번호 · 빠진 메모리 설정을 고쳐 Secret 과 함께 apply 하고, 손으로 한 번 돌려 Complete 를 확인한다.',
  rank: '시니어',
  skill: 'Kubernetes · Linux · 보안',
  service: 'Dativus',
  from: 'devil',
  chapter: 'k8s-pods',
  names: ['~/visits-batch/k8s/cronjob.yaml', `secret/${SECRET}`, `cronjob/${CJ}`],
  parSeconds: 900,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'secret',
      label: `비밀번호를 Secret ${SECRET} (키 password) 로 만들기`,
      hint: `\`cat ~/visits-batch/k8s/README.md\` → \`${K} create secret generic ${SECRET} --from-literal=password='${PASSWORD}'\` → \`${K} get secrets\`. Secret 은 클러스터 안에만 있고 Git 에는 안 올라가요.`,
      gui: `Kubernetes 앱 네임스페이스 data → \`시크릿\` 탭 → 이름 ${SECRET}, 키 password, 값 ${PASSWORD} → \`만들기\`.`,
      check: secretOk,
    },
    {
      id: 'cronjob',
      label:
        'CronJob YAML 을 고쳐 apply (⟦이미지 1.4.0 · Secret 으로 비밀번호 · 메모리¦이미지 1.4.0 · 비밀번호는 파일에 적지 않기 · 죽지 않을 메모리⟧)',
      hint: `\`code ~/visits-batch/k8s/cronjob.yaml\`: image 를 \`${IMAGE}\`, DB_PASSWORD 는 \`valueFrom: { secretKeyRef: { name: ${SECRET}, key: password } }\`, TODO 자리에 \`resources: { requests: { memory: 384Mi }, limits: { memory: 512Mi } }\` → \`kubectl apply -f ~/visits-batch/k8s/cronjob.yaml\`.`,
      gui: '**코드** 앱으로 ~/visits-batch/k8s/cronjob.yaml 을 고쳐 저장 → Kubernetes 앱 `YAML 파일` 칸에 그 경로 → `적용 (apply)` → `크론잡` 탭에서 확인.',
      check: cronOk,
      async stuck(ws) {
        return cronProblem(await cron(ws))
      },
    },
    {
      id: 'run',
      label: '새벽을 기다리지 말고 한 번 손으로 돌려 Complete 확인',
      hint: `\`${K} create job ${CJ}-manual-1 --from=cronjob/${CJ}\` → 몇 초 뒤 \`${K} get jobs\` · \`${K} logs job/${CJ}-manual-1\`. 실패하면 \`${K} describe pod -l job-name=${CJ}-manual-1\`.`,
      gui: `Kubernetes 앱 \`크론잡\` 탭에서 ${CJ} → \`지금 한 번 실행 (create job)\` → \`잡\` 탭에서 Complete 를 기다려요.`,
      check: ranOnce,
      async stuck(ws) {
        const { jobs } = await snapshot(ws.disk)
        const last = jobs.filter((j) => j.job.ns === NS && j.job.from === CJ).at(-1)
        if (!last || last.status === 'Complete') return null
        const pod = last.pods.at(-1)
        if (pod?.status === 'ImagePullBackOff' || pod?.status === 'ErrImagePull')
          return '파드가 이미지를 못 받아요. CronJob 의 image 를 고쳐 apply 한 뒤, 새 이름으로 다시 create job 해요 (Job 은 만들 때의 설정을 그대로 써요).'
        if (pod?.status === 'CreateContainerConfigError')
          return 'Secret 을 못 찾아요. 이름 (visits-db) 과 키 (password), 네임스페이스 (data) 를 확인해요.'
        if (pod?.lastExit?.reason === 'OOMKilled')
          return '메모리 한도를 넘어 OOMKilled. limits 를 올리고 다시 apply, 새 이름으로 create job.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '초안 읽기',
      commands: ['cd ~/visits-batch/k8s', 'cat README.md', 'cat cronjob.yaml'],
      text: 'latest 태그, 평문 비밀번호, 메모리 설정 없음. 셋 다 리뷰에서 막히는 것들이다.',
    },
    {
      title: '비밀번호는 Secret 으로',
      commands: [`${K} create secret generic ${SECRET} --from-literal=password='${PASSWORD}'`, `${K} get secrets`],
      text: 'Secret 은 클러스터에만 있다. YAML 에는 이름만 적는다.',
    },
    {
      title: '이미지 고정',
      edit: { file: CJ_FILE, find: `${REGISTRY}/data/visits-batch:latest`, replace: IMAGE },
      text: 'latest 는 언제 무엇이 올지 모른다. 레지스트리에 올린 버전을 그대로 쓴다.',
    },
    {
      title: 'Secret 가리키기',
      edit: {
        file: CJ_FILE,
        find: `                  value: "${PASSWORD}"`,
        replace: `                  valueFrom:\n                    secretKeyRef:\n                      name: ${SECRET}\n                      key: password`,
      },
      text: 'valueFrom.secretKeyRef: 파드가 뜰 때 Secret 의 값을 환경 변수로 넣는다.',
    },
    {
      title: '메모리 정하기',
      edit: {
        file: CJ_FILE,
        find: '              # TODO: resources (requests · limits)',
        replace:
          '              resources:\n                requests:\n                  memory: 384Mi\n                limits:\n                  memory: 512Mi',
      },
      text: 'requests 는 자리 잡을 때 보는 값 (평소 사용량), limits 는 넘으면 죽는 선 (여유 있게).',
    },
    {
      title: '올리고 한 번 돌리기',
      commands: [
        `kubectl apply -f ${CJ_FILE}`,
        `${K} get cronjobs`,
        `${K} create job ${CJ}-manual-1 --from=cronjob/${CJ}`,
        `${K} get pods`,
      ],
      text: '손으로 만든 Job 이 Complete 가 되면 새벽에도 같은 설정으로 돈다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '방문 수 배치, 이제 클러스터에서 매일 새벽 돌린다. 초안 YAML 은 ~/visits-batch/k8s 에 있어. 리뷰 통과할 수준으로 고쳐서 오늘 올려.',
        prompt: 'd-k8s-cron',
      },
      {
        from: 'taesik',
        text: '초안에 리뷰에서 늘 걸리는 세 가지가 다 있네요. README 먼저 읽어 봐요.',
      },
    ],
    steps: {
      secret: [
        { from: 'taesik', text: '좋아요. 이제 YAML 에서 그 Secret 을 가리키고, 이미지 · 메모리도 고쳐서 apply.' },
      ],
      cronjob: [{ from: 'taesik', text: '올라갔네요. 새벽까지 기다리지 말고 create job --from 으로 한 번 돌려 봐요.' }],
    },
    complete: [
      { from: 'devil', text: 'Complete 확인했다. 내일 아침 리포트는 이걸로 간다.' },
      { from: 'taesik', text: '버전 고정 · Secret · requests 와 limits. 클러스터에 올리는 모든 YAML 의 기본이에요.' },
    ],
    prompts: {
      'd-k8s-cron': [
        {
          text: 'YAML 을 리뷰 기준대로 고치고, 한 번 돌려 확인한 뒤 보고드리겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 돌려 본 결과까지.' }],
        },
        {
          text: '초안대로 일단 올리고 문제 생기면 고칠까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '비밀번호가 Git 에 남는 건 "나중에" 가 없어. 지금 고쳐.' }],
        },
      ],
    },
  },
}
