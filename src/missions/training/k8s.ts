import { readState, saveState, snapshot } from '../../k8s/engine'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Kubernetes (시니어, before `k8s-cronjob-deploy`): look at the cluster's nodes, apply a
 * Deployment from YAML, scale it to three pods, delete one and watch it come back, then read a
 * pod's logs and description. Judged by the small cluster's state, so `kubectl …` in the terminal
 * and the Kubernetes app's buttons count the same.
 */
export const EDU_K8S_DIR = `${HOME}/edu-k8s`
export const WEB_FILE = `${EDU_K8S_DIR}/web.yaml`
export const DEPLOY = 'edu-web'

export const WEB_YAML = `# 기초 교육: 웹 서버 Deployment (파드를 몇 개 띄울지 · 어떤 이미지로)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${DEPLOY}
  labels:
    app: ${DEPLOY}
spec:
  replicas: 2                 # 파드 몇 개
  selector:
    matchLabels:
      app: ${DEPLOY}
  template:                   # 파드 하나의 모양
    metadata:
      labels:
        app: ${DEPLOY}
    spec:
      containers:
        - name: web
          image: registry.corp.local/edu/hello-web:1.0   # 사내 레지스트리의 이미지
          resources:
            requests:
              memory: 64Mi    # 이만큼은 꼭 필요 (자리 잡을 때 봄)
            limits:
              memory: 128Mi   # 이보다 더 쓰면 OOMKilled
`

async function rmTree(disk: Disk, dir: string) {
  if (!(await disk.isDir(dir))) return
  for (const f of await disk.pfs.readdir(dir)) {
    const p = `${dir}/${f}`
    if (await disk.isDir(p)) await rmTree(disk, p)
    else await disk.pfs.unlink(p)
  }
  await disk.pfs.rmdir(dir)
}

async function prepare(disk: Disk) {
  await rmTree(disk, EDU_K8S_DIR)
  await disk.mkdirp(EDU_K8S_DIR)
  await disk.writeText(WEB_FILE, WEB_YAML)
  // Taken again: no edu-web left in the cluster.
  const s = await readState(disk)
  s.deployments = s.deployments.filter((d) => !(d.ns === 'default' && d.name === DEPLOY))
  s.pods = s.pods.filter((p) => !(p.ns === 'default' && p.owner === DEPLOY))
  s.events = s.events.filter((e) => !(e.ns === 'default' && e.object.startsWith(`pod/${DEPLOY}-`)))
  await saveState(disk, s)
}

const looked = async (ws: Workspace) => ranCommand(ws, ['shell'], /^kubectl\s+get\s+(nodes|node|no)\b/)

async function running(ws: Workspace, n: number) {
  const { state, pods } = await snapshot(ws.disk)
  const d = state.deployments.find((x) => x.ns === 'default' && x.name === DEPLOY)
  const ready = pods.filter((p) => p.ns === 'default' && p.owner === DEPLOY && p.ready)
  return !!d && d.replicas === n && ready.length === n
}

async function applied(ws: Workspace) {
  const { state, pods } = await snapshot(ws.disk)
  return (
    state.deployments.some((x) => x.ns === 'default' && x.name === DEPLOY) &&
    pods.filter((p) => p.ns === 'default' && p.owner === DEPLOY && p.ready).length >= 2
  )
}

async function healed(ws: Workspace) {
  const s = await readState(ws.disk)
  const killed = s.events.some(
    (e) => e.ns === 'default' && e.reason === 'Killing' && e.object.startsWith(`pod/${DEPLOY}-`),
  )
  return killed && (await running(ws, 3))
}

const read = async (ws: Workspace) =>
  ranCommand(ws, ['shell'], new RegExp(`^kubectl\\s+(logs|describe\\s+(pod|po|pods))\\b.*${DEPLOY}`))

const K = 'kubectl'

export const k8sTraining: MissionDef = {
  id: 'edu-k8s-basics',
  title: '기초 교육: Kubernetes 파드와 Deployment',
  summary:
    '회사 개발 클러스터의 노드를 보고, ~/edu-k8s/web.yaml 로 Deployment 를 띄운 뒤, 파드를 3개로 늘리고, 하나를 지워 다시 살아나는 것을 보고, 파드의 로그와 상태를 읽는다.',
  rank: '시니어',
  skill: 'Kubernetes · Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'k8s-pods',
  names: ['~/edu-k8s/web.yaml', `deployment/${DEPLOY}`],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'nodes',
      label: '클러스터의 노드 보기',
      hint: `\`${K} get nodes\`. 회사 개발 클러스터 (corp-dev) 에는 일하는 서버 (노드) 가 3대 있어요. \`${K} describe node worker-1\` 로 한 대가 파드에게 줄 수 있는 메모리 (Allocatable) 도 봐요.`,
      gui: '바탕화면 **Kubernetes** 앱을 열고 `노드` 탭. 노드 3대와 줄 수 있는 메모리가 보여요.',
      check: looked,
    },
    {
      id: 'apply',
      label: `web.yaml 로 Deployment ${DEPLOY} 띄우기 (파드 2개)`,
      hint: `\`cat ~/edu-k8s/web.yaml\` → \`${K} apply -f ~/edu-k8s/web.yaml\` → \`${K} get pods\`. "파드 2개를 이 이미지로" 라고 원하는 상태를 적어 주면 클러스터가 그 상태를 맞춰요.`,
      gui: 'Kubernetes 앱 위 `YAML 파일` 칸에 ~/edu-k8s/web.yaml → `적용 (apply)`. `파드` 탭에 edu-web 파드 2개가 Running 으로 떠요.',
      check: applied,
    },
    {
      id: 'scale',
      label: '파드를 3개로 늘리기',
      hint: `\`${K} scale deploy/${DEPLOY} --replicas=3\` → \`${K} get deploy\`. 운영에서는 YAML 의 replicas 를 고쳐 다시 apply 하는 편이 기록이 남아 좋아요 (둘 다 돼요).`,
      gui: `Kubernetes 앱 \`디플로이먼트\` 탭에서 ${DEPLOY} → 파드 수 3 → \`늘리기 · 줄이기 (scale)\`.`,
      check: (ws) => running(ws, 3),
    },
    {
      id: 'heal',
      label: '파드 하나를 지우고 다시 살아나는 것 보기',
      hint: `\`${K} get pods\` 에서 이름 하나를 골라 \`${K} delete pod <이름>\` → 곧바로 \`${K} get pods\`. 지운 파드 대신 새 이름의 파드가 생겨 3개를 지켜요 (Deployment 가 "3개" 를 기억해서).`,
      gui: 'Kubernetes 앱 `파드` 탭에서 edu-web 파드 하나 → `파드 지우기 (delete)`. 목록에 새 파드가 바로 생겨요.',
      check: healed,
    },
    {
      id: 'read',
      label: 'edu-web 파드의 로그와 상태 읽기',
      hint: `\`${K} logs <파드 이름>\` 과 \`${K} describe pod <파드 이름>\`. describe 의 State · Restart Count · Events 가 장애 때 가장 먼저 보는 곳이에요.`,
      gui: 'Kubernetes 앱 `파드` 탭에서 edu-web 파드를 누르면 오른쪽에 상태 (describe) 와 로그가 나와요.',
      check: read,
    },
  ],

  solution: [
    {
      title: '노드',
      commands: [`${K} get nodes`, `${K} describe node worker-1`],
      text: '노드는 파드가 도는 서버. 한 대가 파드에게 줄 수 있는 메모리는 7Gi 다.',
    },
    {
      title: 'Deployment 띄우기',
      commands: ['cat ~/edu-k8s/web.yaml', `${K} apply -f ~/edu-k8s/web.yaml`, `${K} get pods`],
      text: 'YAML 은 "원하는 상태" 다. 클러스터가 그 상태가 되도록 파드를 만들고 노드에 앉힌다.',
    },
    {
      title: '늘리고, 지워 보기',
      commands: [
        `${K} scale deploy/${DEPLOY} --replicas=3`,
        `${K} get deploy`,
        `${K} delete $(kubectl get pods -o name -l app=${DEPLOY} | head -1)`,
      ],
      text: '파드를 지워도 Deployment 가 3개를 다시 맞춘다. 파드는 언제든 바뀌는 것, 이름에 기대지 않는다.',
    },
    {
      title: '로그와 상태',
      commands: [`${K} get pods`, `${K} logs deploy/${DEPLOY}`, `${K} describe pod -l app=${DEPLOY}`],
      text: 'describe 의 State · Last State · Restart Count · Events 를 읽는 것이 쿠버네티스 장애 대응의 시작이다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '배치를 클러스터에 올리는 일이 오기 전에 Kubernetes 교육이 있어요. {{taesik}} 님이 해 줄 거예요!',
      },
      {
        from: 'taesik',
        text: `Docker 가 "이미지 하나를 한 번" 이라면, 쿠버네티스는 "이 이미지로 파드 몇 개를 계속" 이에요. 서버 여러 대에 알아서 앉히고, 죽으면 다시 띄워요. 먼저 \`${K} get nodes\` 로 회사 개발 클러스터를 봐요.`,
      },
    ],
    steps: {
      nodes: [{ from: 'taesik', text: `이제 ~/edu-k8s/web.yaml 을 읽어 보고 \`${K} apply -f ~/edu-k8s/web.yaml\`.` }],
      apply: [
        {
          from: 'taesik',
          text: `파드 2개가 떴죠. 손님이 늘었다 치고 3개로: \`${K} scale deploy/${DEPLOY} --replicas=3\``,
        },
      ],
      scale: [{ from: 'taesik', text: '이제 파드 하나를 일부러 지워 봐요. 서버가 죽은 것과 비슷한 상황이에요.' }],
      heal: [
        {
          from: 'taesik',
          text: `새 이름으로 바로 다시 떴죠? 마지막으로 파드 하나의 \`${K} logs\` 와 \`${K} describe pod\` 를 읽어 봐요.`,
        },
      ],
    },
    complete: [
      {
        from: 'taesik',
        text: 'Kubernetes 기초 끝! YAML 로 원하는 상태를 적고 apply, 상태는 get · describe · logs. 파드는 언제든 죽고 다시 떠요. 그래서 requests · limits 같은 메모리 설정이 중요해요. 다음 일에서 바로 써요.',
      },
    ],
  },
}
