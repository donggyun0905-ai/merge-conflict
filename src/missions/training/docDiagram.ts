import { diagramTemplates, installTemplates } from '../../docs/files'
import { linked, nodesLabelled, reaches, render } from '../../docs/mermaid'
import type { Flowchart, Sequence } from '../../docs/mermaid'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 회사 문서 2: 흐름도 · 구조도 · 시퀀스 (주니어 끝, 오태식). Teams draw with Mermaid text
 * (GitHub · Notion · Confluence turn it into a picture), so a diagram lives in Git next to the code.
 * Three pictures of the same 주문 일 집계 project: the night batch's flow (with a branch), the
 * system's structure (areas as subgraphs, DBs as cylinders) and the login calls in order.
 * Each step is judged from the .mmd file and the .svg that `mmdc` made from it (it must be current).
 */
export const EDU_DIAGRAM_DIR = `${HOME}/edu-diagram`
export const FLOW_MMD = `${EDU_DIAGRAM_DIR}/batch-flow.mmd`
export const ARCH_MMD = `${EDU_DIAGRAM_DIR}/architecture.mmd`
export const SEQ_MMD = `${EDU_DIAGRAM_DIR}/login-seq.mmd`
const svgOf = (mmd: string) => mmd.replace(/\.mmd$/, '.svg')

const BATCH_TXT = `새벽 집계 배치가 하는 일 (오태식 메모)

1. 새벽 5시에 시작
2. 복제 DB 에서 어제 주문을 읽는다
3. 주문이 하나도 없으면? 이상한 날이니 담당자에게 알림을 보내고 끝
4. 있으면 매출을 집계해서 daily_sales 표에 저장
5. 대시보드를 새로 고친다
`

const SERVERS_TXT = `주문 서비스 구성 (구조도로 그려 주세요)

[서비스] 사용자 → 웹 서버 → 주문 API → 주문 DB
[데이터] 주문 DB 는 복제 DB 로 실시간 복제돼요
[배치]   배치 서버가 새벽에 복제 DB 를 읽어 집계하고, 대시보드에 올려요

DB 는 원통 모양 [( )] 으로, 영역은 subgraph 로 묶어요.
`

const LOGIN_TXT = `로그인할 때 오가는 것 (시퀀스 다이어그램으로)

1. 사용자가 앱에서 로그인을 누른다
2. 앱이 API 에 POST /login
3. API 가 DB 에서 회원을 찾는다 → DB 가 회원 정보를 돌려준다
4. API 가 Redis 에 세션을 저장한다
5. API 가 앱에 200 + 토큰을 돌려준다 → 앱이 홈 화면을 보여 준다
`

async function prepare(disk: Disk) {
  await installTemplates(disk)
  await disk.mkdirp(EDU_DIAGRAM_DIR)
  await disk.writeText(`${EDU_DIAGRAM_DIR}/batch.txt`, BATCH_TXT)
  await disk.writeText(`${EDU_DIAGRAM_DIR}/servers.txt`, SERVERS_TXT)
  await disk.writeText(`${EDU_DIAGRAM_DIR}/login.txt`, LOGIN_TXT)
  for (const f of [FLOW_MMD, ARCH_MMD, SEQ_MMD])
    for (const p of [f, svgOf(f)]) if (await disk.exists(p)) await disk.pfs.unlink(p)
}

type Read = { problem: string } | { chart: Flowchart | Sequence; fresh: boolean }

/** The diagram in a .mmd file, and whether its .svg was drawn from what the file says now. */
async function readDiagram(ws: Workspace, mmd: string): Promise<Read | null> {
  const text = await ws.disk.readText(mmd).catch(() => null)
  if (text === null) return null
  const r = render(text)
  if ('error' in r) return { problem: `${mmd.replace(HOME, '~')} ${r.error.message}` }
  const svg = await ws.disk.readText(svgOf(mmd)).catch(() => null)
  return { chart: r.diagram, fresh: svg === r.svg }
}

/** What is still missing in the night batch's flow (null: nothing). */
export function flowProblem(c: Flowchart | Sequence): string | null {
  if (c.type !== 'flowchart') return '흐름도는 `flowchart TD` 로 시작해요.'
  for (const w of ['읽', '집계', '알림', '대시보드'])
    if (!nodesLabelled(c, w).length) return `"${w}" 가 들어간 상자가 없어요. batch.txt 의 단계마다 상자 하나씩.`
  const branch = c.nodes.find(
    (n) => n.shape === 'diamond' && c.edges.filter((e) => e.from === n.id && e.label).length >= 2,
  )
  if (!branch)
    return '갈림길은 마름모 `q{주문이 있나?}` 로, 나가는 화살표 두 개에 `-->|있음|` · `-->|없음|` 라벨을 붙여요.'
  if (!reaches(c, '읽', '집계') || !reaches(c, '집계', '대시보드'))
    return '화살표를 따라가면 읽기 → 집계 → 대시보드 순서가 이어져야 해요.'
  return null
}

export function archProblem(c: Flowchart | Sequence): string | null {
  if (c.type !== 'flowchart') return '구조도도 `flowchart LR` 로 그려요.'
  for (const w of ['사용자', '웹', 'API', '주문 DB', '복제', '배치', '대시보드'])
    if (!nodesLabelled(c, w).length) return `"${w}" 상자가 없어요 (servers.txt).`
  if (c.groups.length < 2) return '영역을 `subgraph 이름 [제목]` … `end` 로 둘 이상 묶어요 (서비스 · 데이터 · 배치).'
  if (c.nodes.filter((n) => n.shape === 'db').length < 2)
    return 'DB 는 원통 `db[(주문 DB)]` 으로 그려요 (주문 DB · 복제 DB).'
  if (!reaches(c, '사용자', '주문 DB')) return '사용자 → 웹 → API → 주문 DB 로 화살표가 이어져야 해요.'
  if (!linked(c, '주문 DB', '복제')) return '주문 DB 와 복제 DB 를 화살표로 이어요 (복제).'
  if (!linked(c, '배치', '복제')) return '배치 서버는 원본이 아니라 복제 DB 를 읽어요. 둘을 이어요.'
  if (!reaches(c, '배치', '대시보드')) return '배치 → 대시보드 로 이어져야 해요.'
  return null
}

export function seqProblem(c: Flowchart | Sequence): string | null {
  if (c.type !== 'sequence') return '시퀀스 다이어그램은 `sequenceDiagram` 으로 시작해요.'
  for (const w of ['사용자', '앱', 'API', 'DB', 'Redis'])
    if (!c.participants.some((p) => p.label.includes(w) || p.id.includes(w)))
      return `참가자 "${w}" 가 없어요 (participant ${w} 또는 actor).`
  const msgs = c.items.filter((i) => i.t === 'msg')
  if (msgs.length < 6) return `메시지가 ${msgs.length}개예요. login.txt 의 요청 · 응답을 모두 (6개 이상).`
  if (msgs.filter((m) => m.reply).length < 2) return '돌아오는 응답은 점선 `-->>` 로 써요 (DB → API, API → 앱 …).'
  return null
}

function stepCheck(mmd: string, problem: (c: Flowchart | Sequence) => string | null) {
  return {
    check: async (ws: Workspace) => {
      const r = await readDiagram(ws, mmd)
      return !!r && 'chart' in r && !problem(r.chart) && r.fresh
    },
    stuck: async (ws: Workspace) => {
      const r = await readDiagram(ws, mmd)
      if (!r) return null
      if ('problem' in r) return `그림 글에 문법 오류가 있어요: ${r.problem}`
      const p = problem(r.chart)
      if (p) return p
      const name = mmd.slice(mmd.lastIndexOf('/') + 1)
      return `그림 글은 다 됐어요. \`mmdc -i ${name} -o ${name.replace('.mmd', '.svg')}\` 로 그림 파일을 (다시) 만들어요 (앱: \`그림 저장\`).`
    },
  }
}

export const FLOW_FILLED = `flowchart TD
  start([새벽 5시]) --> read[복제 DB 에서 어제 주문 읽기]
  read --> q{주문이 있나?}
  q -->|없음| alert[담당자에게 알림] --> stop([끝])
  q -->|있음| agg[매출 집계] --> save[(daily_sales 저장)]
  save --> dash[대시보드 새로 고침]
`

export const ARCH_FILLED = `flowchart LR
  user([사용자]) --> web
  subgraph svc [서비스]
    web[웹 서버] --> api[주문 API]
  end
  subgraph data [데이터]
    db[(주문 DB)] -->|복제| replica[(복제 DB)]
  end
  subgraph batchArea [배치]
    batch[배치 서버] --> dash[대시보드]
  end
  api --> db
  batch -->|새벽 읽기| replica
`

export const SEQ_FILLED = `sequenceDiagram
  actor U as 사용자
  participant App as 앱
  participant API
  participant DB
  participant Redis
  U->>App: 로그인 누름
  App->>API: POST /login
  API->>DB: 회원 찾기
  DB-->>API: 회원 정보
  API->>Redis: 세션 저장
  API-->>App: 200 + 토큰
  App-->>U: 홈 화면
`

const tpl = (file: string) => `~/templates/${file}`
const tplText = (file: string) => diagramTemplates.find((t) => t.file === file)!.text
const MMDC = (name: string) => `mmdc -i ${name}.mmd -o ${name}.svg`
const flowStep = stepCheck(FLOW_MMD, flowProblem)
const archStep = stepCheck(ARCH_MMD, archProblem)
const seqStep = stepCheck(SEQ_MMD, seqProblem)

export const docDiagramTraining: MissionDef = {
  id: 'edu-doc-diagram',
  title: '기초 교육: 회사 문서 2 (흐름도 · 구조도 · 시퀀스)',
  summary:
    '~/edu-diagram 의 메모 세 개를 Mermaid 로 그린다: 새벽 배치 흐름도 (갈림길), 주문 서비스 구조도 (영역 · DB), 로그인 시퀀스 다이어그램. mmdc 로 그림 파일까지.',
  rank: '주니어',
  skill: '흐름도 · 구조도 · Linux 서버',
  service: '기초 교육',
  from: 'angel',
  chapter: 'doc-diagram',
  names: [
    '~/templates/flowchart.mmd',
    '~/edu-diagram/batch-flow.mmd',
    '~/edu-diagram/architecture.mmd',
    '~/edu-diagram/login-seq.mmd',
  ],
  parSeconds: 720,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'flow',
      label: '새벽 배치 흐름도 ~/edu-diagram/batch-flow.mmd (갈림길 포함) → batch-flow.svg',
      hint: `\`cd ~/edu-diagram\` → \`cat batch.txt\` → \`cp ${tpl('flowchart.mmd')} batch-flow.mmd\` → \`code batch-flow.mmd\` 로 단계마다 상자, "주문이 있나?" 는 마름모 \`q{…}\` 에 \`-->|있음|\` · \`-->|없음|\`. 저장하고 \`${MMDC('batch-flow')}\`.`,
      gui: '바탕화면 **문서 작업실** → 위 `다이어그램` 탭 → `새 그림` 에서 `흐름도`, `~/edu-diagram/batch-flow.mmd` → `만들기`. 아래 `상자 더하기` (모양: 마름모) · `화살표 더하기` (라벨) 로 채우면 오른쪽에 바로 그려져요. `그림 저장 (mmdc)`.',
      ...flowStep,
    },
    {
      id: 'arch',
      label: '주문 서비스 구조도 ~/edu-diagram/architecture.mmd (영역 묶음 · DB 원통) → architecture.svg',
      hint: `\`cat servers.txt\` → \`cp ${tpl('architecture.mmd')} architecture.mmd\`. \`flowchart LR\`, 영역은 \`subgraph svc [서비스]\` … \`end\`, DB 는 \`db[(주문 DB)]\`. 배치 서버는 복제 DB 를 읽어요. \`${MMDC('architecture')}\`.`,
      gui: '다이어그램 탭 `새 그림` → `구조도`, `~/edu-diagram/architecture.mmd`. `상자 더하기` 모양 `저장소 (DB)` 로 원통, `묶음 더하기` 에서 상자를 골라 영역으로. `그림 저장 (mmdc)`.',
      ...archStep,
    },
    {
      id: 'seq',
      label: '로그인 시퀀스 다이어그램 ~/edu-diagram/login-seq.mmd → login-seq.svg',
      hint: `\`cat login.txt\` → \`cp ${tpl('sequence.mmd')} login-seq.mmd\`. 참가자 사용자 · 앱 · API · DB · Redis, 요청은 \`A->>B: 글\`, 응답은 점선 \`B-->>A: 글\`. \`${MMDC('login-seq')}\`.`,
      gui: '다이어그램 탭 `새 그림` → `시퀀스 다이어그램`, `~/edu-diagram/login-seq.mmd`. `참가자 더하기` 로 다섯, `메시지 더하기` 에서 보내는 쪽 · 받는 쪽 · 글 (응답이면 `응답 (점선)` 체크). `그림 저장 (mmdc)`.',
      ...seqStep,
    },
  ],

  solution: [
    {
      title: '흐름도 시작',
      commands: ['cd ~/edu-diagram', 'cat batch.txt', `cp ${tpl('flowchart.mmd')} batch-flow.mmd`],
      text: '흐름도는 위에서 아래로 (TD). 둥근 상자 ([ ]) 는 시작 · 끝, 네모는 할 일, 마름모는 갈림길.',
    },
    {
      title: '흐름도 채우기',
      edit: { file: FLOW_MMD, find: tplText('flowchart.mmd'), replace: FLOW_FILLED },
      text: '갈림길에서 나가는 화살표엔 꼭 라벨 (있음 · 없음). 안 그러면 어느 쪽이 어느 경우인지 몰라요.',
    },
    { title: '흐름도 그림', commands: [MMDC('batch-flow')], text: 'mmdc 가 문법을 검사하고 그림 파일을 만들어요.' },
    {
      title: '구조도',
      commands: ['cat servers.txt', `cp ${tpl('architecture.mmd')} architecture.mmd`],
      text: '구조도는 왼쪽에서 오른쪽 (LR). 같은 영역은 subgraph 로 묶고, 저장소는 원통.',
    },
    {
      title: '구조도 채우기',
      edit: { file: ARCH_MMD, find: tplText('architecture.mmd'), replace: ARCH_FILLED },
      text: '데이터가 흐르는 방향으로 화살표.',
    },
    {
      title: '구조도 그림',
      commands: [MMDC('architecture')],
      text: '배치가 원본 대신 복제 DB 를 읽는 게 한눈에 보여요.',
    },
    {
      title: '시퀀스',
      commands: ['cat login.txt', `cp ${tpl('sequence.mmd')} login-seq.mmd`],
      text: '시퀀스 다이어그램은 시간 순서: 위에서 아래로 메시지가 오가요.',
    },
    {
      title: '시퀀스 채우기',
      edit: { file: SEQ_MMD, find: tplText('sequence.mmd'), replace: SEQ_FILLED },
      text: '요청은 실선 ->>, 응답은 점선 -->>.',
    },
    {
      title: '시퀀스 그림',
      commands: [MMDC('login-seq')],
      text: '로그인이 느리면 어느 화살표에서 시간이 드는지 이 그림으로 찾아요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '계획서 다음은 그림이에요. 서버를 제일 잘 아는 {{taesik}} 님이 흐름도 · 구조도를 알려 줄 거예요.',
      },
      {
        from: 'taesik',
        text: '우리는 그림도 글로 그려요. **Mermaid** 라고, GitHub 랑 위키가 글을 그림으로 바꿔 줘요. 그래서 코드랑 같이 Git 에 들어가요. `~/edu-diagram/batch.txt` 부터 흐름도로 그려 봐요.',
      },
    ],
    steps: {
      flow: [
        {
          from: 'taesik',
          text: '좋아요. 이번엔 구조도. 서버 · DB 가 어떻게 이어지는지 `servers.txt` 를 보고, 영역은 subgraph 로 묶어요.',
        },
      ],
      arch: [
        {
          from: 'taesik',
          text: '마지막은 시퀀스 다이어그램. 로그인할 때 누가 누구를 부르는지 순서대로. 응답은 점선이에요.',
        },
      ],
    },
    complete: [
      {
        from: 'taesik',
        text: '흐름도는 "순서와 갈림길", 구조도는 "무엇이 어디에 있고 데이터가 어디로", 시퀀스는 "누가 누구를 언제". 장애 회의 때 이 세 장이 있으면 말이 반으로 줄어요.',
      },
    ],
  },
}
