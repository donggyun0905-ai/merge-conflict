import { checkDoc, sectionsOf, templateByKind } from '../docs/check'
import { diagramTemplates, installTemplates } from '../docs/files'
import { nodesLabelled, reaches, render } from '../docs/mermaid'
import type { Diagram } from '../docs/mermaid'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 미들 업무 · 회사 문서 1: 일 매출 집계 파이프라인 설계 문서 (Design Doc) + 구조도. At a real data
 * team nothing is built before the design is reviewed: 1) the architecture as a Mermaid picture
 * (Kafka → 원본 → Spark → DW → 대시보드, areas as subgraphs); 2) the design doc from the template,
 * linking the picture, `doccheck` clean; 3) the reviewer's comment (재처리 · 실패 알림) answered in
 * 위험과 대응. Judged from the files, so the app and the terminal both pass.
 */
export const DESIGN_DIR = `${HOME}/design/daily-sales`
export const DESIGN_REQUEST = `${DESIGN_DIR}/request.txt`
export const DESIGN_ARCH = `${DESIGN_DIR}/architecture.mmd`
export const DESIGN_ARCH_SVG = `${DESIGN_DIR}/architecture.svg`
export const DESIGN_DOC = `${DESIGN_DIR}/design.md`

const REQUEST_TEXT = `[요청] 일 매출 집계 파이프라인 설계 문서 (한결)

지금: 재무팀이 매일 아침 주문 DB 에서 엑셀로 내려받아 손으로 합쳐요.
  - 9시 회의 전에 못 끝나는 날이 한 주에 두세 번.
  - 주문 DB (운영) 에 큰 쿼리가 돌아서 아침마다 주문 API 가 느려져요.

만들 것: 주문 이벤트를 Kafka 로 받아 원본 저장소에 쌓고, 새벽에 Spark 배치로 집계해
DW (스타 스키마, fact_daily_sales) 에 넣고, 대시보드가 DW 를 읽어요.

목표로 적어 줄 것 (숫자로):
  - 매일 06:00 전에 어제 매출이 대시보드에 보일 것
  - 하루 주문 200만 건을 30분 안에 집계
  - 운영 주문 DB 에는 쿼리 0개 (Kafka 로만 받음)

이번엔 안 함: 실시간 (분 단위) 매출, 환불 정산.

산출물 (리뷰는 데이터팀 윤성호 님):
  - 구조도: ~/design/daily-sales/architecture.mmd 와 그림 architecture.svg
  - 설계 문서: ~/design/daily-sales/design.md (설계 문서 템플릿, 설계 칸에 구조도 링크)
`

async function prepare(disk: Disk) {
  await installTemplates(disk)
  await disk.mkdirp(DESIGN_DIR)
  await disk.writeText(DESIGN_REQUEST, REQUEST_TEXT)
}

const read = (ws: Workspace, path: string) => ws.disk.readText(path).catch(() => null)

/** What is still missing in the pipeline's picture (null: nothing). */
export function pipelineProblem(c: Diagram): string | null {
  if (c.type !== 'flowchart') return '구조도는 `flowchart LR` 로 그려요.'
  for (const w of ['주문 API', 'Kafka', '원본', 'Spark', 'DW', '대시보드'])
    if (!nodesLabelled(c, w).length) return `"${w}" 상자가 없어요 (request.txt 의 구성 요소마다 하나).`
  if (c.groups.length < 2)
    return '영역을 `subgraph` 로 둘 이상 묶어요 (예: 서비스 · 수집 · 처리 · 분석). 리뷰어가 경계를 한눈에 봐요.'
  for (const w of ['원본', 'DW'])
    if (!nodesLabelled(c, w).some((n) => n.shape === 'db')) return `저장소 "${w}" 는 원통 \`x[(${w})]\` 으로 그려요.`
  const chain = ['주문 API', 'Kafka', '원본', 'Spark', 'DW', '대시보드']
  for (let i = 0; i + 1 < chain.length; i++)
    if (!reaches(c, chain[i]!, chain[i + 1]!))
      return `화살표를 따라가면 ${chain[i]} → ${chain[i + 1]} 로 이어져야 해요 (데이터가 흐르는 방향).`
  return null
}

async function archRead(ws: Workspace) {
  const text = await read(ws, DESIGN_ARCH)
  if (text === null) return null
  const r = render(text)
  if ('error' in r) return { problem: `그림 글에 문법 오류가 있어요: ${r.error.message}` }
  const svg = await read(ws, DESIGN_ARCH_SVG)
  return { problem: pipelineProblem(r.diagram), fresh: svg === r.svg }
}

const body = (doc: string, name: string) => sectionsOf(doc).find((s) => s.name === name)?.body ?? ''

/** The design doc's own gaps beyond the template's rules (null: none). */
export function designProblem(doc: string): string | null {
  const review = checkDoc(doc)
  if (review.kind !== 'design')
    return '설계 문서 템플릿 (`~/templates/design.md`) 으로 시작해요: 첫 줄 `# 설계 문서: …`.'
  if (!review.ok) {
    const f = review.findings[0]!
    return `검토에 걸린 곳: [${f.section}] ${f.text}`
  }
  if (!/\d/.test(body(doc, '목표')))
    return '목표에 숫자가 없어요. request.txt 의 06:00 · 200만 건 · 30분 · 쿼리 0개를 적어요.'
  if (!/architecture\.(mmd|svg)/.test(body(doc, '설계')))
    return '설계 칸에 구조도를 링크해요: `![구조도](architecture.svg)` 또는 `architecture.mmd`.'
  return null
}

/** The reviewer's comment: re-running a day must not double it, and a failure must reach someone. */
export function reviewProblem(doc: string): string | null {
  const risks = body(doc, '위험과 대응')
  if (!/재처리|다시 돌|backfill|멱등|덮어/i.test(risks))
    return '윤성호 님 코멘트: 배치가 실패해서 같은 날을 다시 돌리면요? 위험과 대응에 "재처리 → 그 날짜 파티션을 덮어쓰기 (중복 없음)" 를 적어요.'
  if (!/알림|모니터링|on_failure|슬랙|Slack/i.test(risks))
    return '윤성호 님 코멘트: 새벽에 실패하면 누가 알아요? 위험과 대응에 "실패 → 담당자에게 알림" 을 적어요.'
  return null
}

const reviewed = (ws: Workspace) => ranCommand(ws, ['shell'], /(?:^|&&|;)\s*doccheck\b.*design\.md/)

const tplText = (file: string) => diagramTemplates.find((t) => t.file === file)!.text

export const PIPELINE_ARCH = `flowchart LR
  subgraph svc [서비스]
    api[주문 API]
  end
  subgraph ingest [수집]
    kafka[Kafka orders 토픽] --> raw[(원본 저장소 S3)]
  end
  subgraph proc [처리]
    spark[Spark 일 집계 배치]
  end
  subgraph serve [분석]
    dw[(DW fact_daily_sales)] --> dash[대시보드]
  end
  api --> kafka
  raw --> spark --> dw
`

export const PIPELINE_DOC = `# 설계 문서: 일 매출 집계 파이프라인

- 작성자: 나
- 리뷰어: 윤성호
- 상태: 리뷰 중

## 배경

재무팀이 매일 아침 운영 주문 DB 에서 엑셀로 내려받아 손으로 합쳐요. 한 주에 두세 번은 9시 회의 전에 못 끝나고, 큰 쿼리 때문에 아침마다 주문 API 가 느려져요.

## 목표

- 매일 06:00 전에 어제 매출이 대시보드에 보인다
- 하루 주문 200만 건을 30분 안에 집계한다
- 운영 주문 DB 쿼리 0개 (Kafka 로만 받는다)

목표 아님: 실시간 (분 단위) 매출, 환불 정산.

## 설계

![구조도](architecture.svg) (원본: architecture.mmd)

1. 주문 API 가 주문 이벤트를 Kafka orders 토픽에 보낸다.
2. 수집기가 토픽을 원본 저장소 (S3, 날짜 파티션) 에 쌓는다.
3. 새벽 5시 Spark 배치가 어제 파티션을 읽어 집계한다.
4. 결과를 DW 의 fact_daily_sales 에 넣고, 대시보드가 DW 를 읽는다.

## 고려한 다른 방법

- 복제 DB 에서 바로 집계: 지금 규모는 되지만 주문이 늘면 복제 지연이 커져 고르지 않음
- 실시간 스트리밍 집계 (Flink): 이번 목표는 하루 한 번이라 운영 비용이 너무 큼

## 위험과 대응

- Kafka 지연으로 어제 이벤트가 늦게 도착 → 배치 전에 지연 (lag) 을 확인하고 기다림
- 배치 실패 후 재처리 → 그 날짜 파티션을 덮어쓰기 (같은 날을 다시 돌려도 중복 없음)
- 새벽 실패를 아무도 모름 → 실패하면 담당자에게 알림, 06:00 에 대시보드 날짜 모니터링
`

/** The template filled up to the review: the reviewer's two points not answered yet. */
export const PIPELINE_DOC_DRAFT = PIPELINE_DOC.replace(
  /## 위험과 대응[\s\S]*$/,
  '## 위험과 대응\n\n- Kafka 지연으로 어제 이벤트가 늦게 도착 → 배치 전에 지연 (lag) 을 확인하고 기다림\n',
)

export const pipelineDesignDoc: MissionDef = {
  id: 'pipeline-design-doc',
  title: '일 매출 파이프라인: 설계 문서와 구조도로 리뷰 받기',
  summary:
    '요청 (~/design/daily-sales/request.txt) 을 읽고 구조도 (architecture.mmd · .svg) 와 설계 문서 (design.md) 를 써서 리뷰를 받는다. 리뷰 코멘트를 반영해 다시 검토를 통과시킨다.',
  rank: '미들',
  skill: '설계 문서 · 구조도 · Spark · Kafka',
  service: '데이터 플랫폼',
  from: 'angel',
  chapter: 'doc-diagram',
  names: [
    '~/design/daily-sales/architecture.mmd',
    '~/design/daily-sales/architecture.svg',
    '~/design/daily-sales/design.md',
  ],
  parSeconds: 1200,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'arch',
      label: '구조도: 주문 API → Kafka → 원본 → Spark → DW → 대시보드, 영역 2개 이상, 저장소는 원통, 그림 저장',
      hint: '`cp ~/templates/architecture.mmd ~/design/daily-sales/` 로 시작해 상자 · 화살표 · `subgraph` 를 고치고 `mmdc -i architecture.mmd -o architecture.svg`. 원본 저장소와 DW 는 `raw[(원본 저장소)]` 처럼 원통.',
      gui: '바탕화면 **문서 작업실** → `다이어그램` 탭 → 그림 템플릿 "구조도", 저장할 곳 `~/design/daily-sales/architecture.mmd` → `만들기` → 상자 · 화살표 · 묶음 더하기 → `그림 저장 (mmdc)`.',
      async check(ws) {
        const r = await archRead(ws)
        return !!r && !r.problem && !!r.fresh
      },
      async stuck(ws) {
        const r = await archRead(ws)
        if (!r) return null
        if (r.problem) return r.problem
        return '그림 글은 됐어요. `mmdc -i architecture.mmd -o architecture.svg` 로 그림을 (다시) 만들어요.'
      },
    },
    {
      id: 'doc',
      label: '설계 문서: 템플릿을 채우고 (목표에 숫자, 설계 칸에 구조도 링크) doccheck 통과',
      hint: '`cp ~/templates/design.md ~/design/daily-sales/design.md` → 배경 · 목표 (숫자 + "목표 아님") · 설계 (구조도 링크와 순서) · 고려한 다른 방법 · 위험과 대응 → `doccheck design.md`.',
      gui: '문서 작업실 → `문서` 탭 → 문서 템플릿 "설계 문서", 저장할 곳 `~/design/daily-sales/design.md` → `만들기` → 칸마다 채우고 `저장` → `검토 받기`.',
      async check(ws) {
        const doc = await read(ws, DESIGN_DOC)
        return doc !== null && !designProblem(doc) && (await reviewed(ws))
      },
      async stuck(ws) {
        const doc = await read(ws, DESIGN_DOC)
        if (doc === null) return null
        return designProblem(doc) ?? '문서는 됐어요. `doccheck design.md` 로 검토를 받아요 (앱: `검토 받기`).'
      },
    },
    {
      id: 'review',
      label: '리뷰 코멘트 반영: 위험과 대응에 재처리 (중복 없음) 와 실패 알림',
      hint: '위험과 대응에 "배치 실패 후 재처리 → 그 날짜 파티션을 덮어쓰기 (중복 없음)" 와 "새벽 실패 → 담당자에게 알림" 을 더하고 다시 `doccheck design.md`.',
      gui: '문서 작업실 → design.md 의 "위험과 대응" 칸에 두 줄을 더하고 `저장` → `검토 받기`.',
      async check(ws) {
        const doc = await read(ws, DESIGN_DOC)
        return doc !== null && !designProblem(doc) && !reviewProblem(doc)
      },
      async stuck(ws) {
        const doc = await read(ws, DESIGN_DOC)
        if (doc === null) return null
        return designProblem(doc) ?? reviewProblem(doc)
      },
    },
  ],

  solution: [
    {
      title: '요청 읽고 구조도 그리기',
      commands: [
        'cat ~/design/daily-sales/request.txt',
        'cp ~/templates/architecture.mmd ~/design/daily-sales/architecture.mmd',
      ],
      edit: { file: DESIGN_ARCH, find: tplText('architecture.mmd'), replace: PIPELINE_ARCH },
      text: '구조도는 "누가 무엇을 어디에 넣고 누가 읽는지" 예요. 영역 (subgraph) 은 팀이나 시스템 경계, 원통은 데이터가 머무는 곳이에요.',
    },
    {
      title: '그림 만들기',
      commands: ['cd ~/design/daily-sales', 'mmdc -i architecture.mmd -o architecture.svg'],
      text: 'Mermaid 글은 Git 에 두고, 그림은 거기서 만들어요. 글이 바뀌면 그림도 다시.',
    },
    {
      title: '설계 문서 쓰고 검토 받기',
      commands: ['cp ~/templates/design.md ~/design/daily-sales/design.md'],
      edit: { file: DESIGN_DOC, find: templateByKind.design.text, replace: PIPELINE_DOC_DRAFT },
      text: '리뷰어가 가장 먼저 보는 곳은 목표 (숫자) 와 고려한 다른 방법이에요. "왜 이걸 골랐나" 가 없으면 리뷰가 길어져요.',
    },
    {
      title: '검토',
      commands: ['doccheck design.md'],
      text: '템플릿 규칙을 통과하면 사람 리뷰로 가요.',
    },
    {
      title: '리뷰 코멘트 반영',
      commands: ['doccheck design.md'],
      edit: { file: DESIGN_DOC, find: PIPELINE_DOC_DRAFT, replace: PIPELINE_DOC },
      text: '데이터 파이프라인 리뷰에서 늘 나오는 두 질문: 다시 돌려도 안전한가 (멱등), 실패하면 누가 아는가 (알림).',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '일 매출 집계를 자동으로 바꾸려고요. 만들기 전에 설계 문서부터! ~/design/daily-sales/request.txt 에 요청 정리해 뒀어요. 구조도도 같이요.',
        prompt: 'a-design-doc',
      },
      {
        from: 'sungho',
        text: '리뷰는 제가 봐요. 구조도는 데이터가 흐르는 방향대로, 저장소는 원통으로 그려 주세요. 링크 걸린 그림이 있으면 리뷰가 반으로 줄어요.',
      },
    ],
    steps: {
      arch: [{ from: 'sungho', text: '구조도 좋아요. 배치가 운영 DB 를 안 읽는 게 한눈에 보이네요. 이제 문서로.' }],
      doc: [
        {
          from: 'sungho',
          text: '리뷰 코멘트 두 개 남겼어요. 1) 배치가 실패해서 같은 날을 다시 돌리면 중복되지 않나요? 2) 새벽에 실패하면 누가 알아요? 위험과 대응에 답해 주세요.',
        },
      ],
    },
    complete: [
      { from: 'sungho', text: 'LGTM. 승인했어요. 이 문서대로 만들면 돼요.' },
      {
        from: 'angel',
        text: '실제 회사에선 이렇게 리뷰 통과한 설계 문서가 있어야 일정이 잡혀요. 나중에 "왜 이렇게 만들었지?" 싶을 때 다시 보는 곳도 여기고요.',
      },
    ],
    prompts: {
      'a-design-doc': [
        {
          text: '요청부터 읽고 구조도를 먼저 그린 다음 문서를 쓰겠습니다.',
          effects: { angel: 3 },
          reactions: [{ from: 'angel', text: '좋아요. 그림이 있으면 글이 짧아져요.' }],
        },
        {
          text: '설계 문서 없이 바로 Spark 코드부터 짜면 안 될까요?',
          effects: { angel: -1 },
          reactions: [
            {
              from: 'angel',
              text: '코드를 다 짜고 구조가 틀렸다는 리뷰를 받으면 더 오래 걸려요. 문서는 짧게라도 먼저!',
            },
          ],
        },
      ],
    },
  },
}
