import { checkDoc, sectionsOf, tableRows, templateByKind } from '../../docs/check'
import { installTemplates } from '../../docs/files'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 회사 문서 1: 계획서와 회의록 (주니어 끝). Real teams write before they build: a
 * project plan from the company template (배경 · 목표 in numbers · 범위 and 범위 밖 · 일정 with
 * owners and dates · 위험 with 대응), reviewed with `doccheck` (the 문서 작업실 app's 검토 받기),
 * then minutes of the kick-off meeting with decisions and who does what by when.
 */
export const EDU_DOCS_DIR = `${HOME}/edu-docs`
export const REQUEST = `${EDU_DOCS_DIR}/request.txt`
export const MEETING = `${EDU_DOCS_DIR}/meeting.txt`
export const PLAN_DOC = `${EDU_DOCS_DIR}/plan.md`
export const MINUTES_DOC = `${EDU_DOCS_DIR}/minutes.md`

const REQUEST_TEXT = `[요청] 주문 일 집계 자동화 계획서 부탁해요 (한결)

지금:
- 매일 아침 박지훈 대리가 주문 DB 에서 어제 주문을 뽑아 엑셀로 집계해요. 2시간쯤 걸려요.
- 박 대리가 휴가면 집계가 안 나와요. 지난달에 두 번 10시가 넘어서 나왔고, 한 번은 숫자가 틀렸어요.
- 대표님은 9시 회의 전에 어제 매출 · 주문 수 · 취소율을 보고 싶어 해요.

바라는 것:
- 매일 새벽 배치가 자동으로 집계해서 9시 전에 대시보드에 보이게.
- 손으로 하는 집계 0분.

이번에는 안 해도 되는 것:
- 실시간 (분 단위) 집계, 지난 1년치 다시 계산.

일정: 3월 2일 시작, 3월 20일까지 첫 버전. 쿼리는 윤성호 님, 배치 서버는 오태식 님이 도와줄 거예요.
걱정: 새벽에 주문 DB 를 오래 읽으면 서비스가 느려질 수 있어요.
`

const MEETING_TEXT = `(킥오프 회의 메신저 기록, 3월 2일 10:00, 회의실 B)

한결: 오늘은 주문 일 집계 자동화 시작 회의예요. 안건은 집계 시각이랑 어디서 읽을지.
윤성호: 원본 DB 말고 읽기 전용 복제 DB 에서 읽으면 서비스 영향이 없어요.
오태식: 배치는 새벽 5시에 돌리면 9시 전에 충분해요.
한결: 그럼 그렇게 정해요. 복제 DB 에서, 새벽 5시.
윤성호: 집계 쿼리 초안은 제가 3월 6일까지 만들게요.
오태식: 배치 서버 예약 작업은 3월 9일까지 걸어 둘게요.
한결: 좋아요. 회의록은 신입이 정리해서 올려 줘요.
`

async function prepare(disk: Disk) {
  await installTemplates(disk)
  await disk.mkdirp(EDU_DOCS_DIR)
  await disk.writeText(REQUEST, REQUEST_TEXT)
  await disk.writeText(MEETING, MEETING_TEXT)
  for (const f of [PLAN_DOC, MINUTES_DOC]) if (await disk.exists(f)) await disk.pfs.unlink(f)
}

const read = (ws: Workspace, path: string) => ws.disk.readText(path).catch(() => null)
const reviewed = (ws: Workspace, file: string) => ranCommand(ws, ['shell'], new RegExp(`^\\s*doccheck\\b.*${file}`))

/** What the reviewer still says about the title, the lines under it, 배경 and 목표. */
async function headFindings(ws: Workspace) {
  const doc = await read(ws, PLAN_DOC)
  if (!doc) return null
  return checkDoc(doc).findings.filter((f) => f.section === null || f.section === '배경' || f.section === '목표')
}

export const PLAN_FILLED = `# 프로젝트 계획서: 주문 일 집계 자동화

- 작성자: 신입
- 작성일: 2026-03-02
- 상태: 초안

## 배경

매일 아침 박지훈 대리가 엑셀로 어제 주문을 2시간씩 손으로 집계해요. 휴가면 집계가 안 나오고, 지난달에 두 번 10시가 넘었고 한 번은 숫자가 틀렸어요.

## 목표

매일 9시 전에 어제 매출 · 주문 수 · 취소율이 대시보드에 보인다. 손으로 하는 집계 2시간 → 0분.

## 범위

새벽 배치로 어제 주문을 집계해 대시보드에 올린다.

범위 밖: 실시간 (분 단위) 집계, 지난 1년치 다시 계산.

## 일정

| 단계 | 기간 | 담당 |
| ---- | ---- | ---- |
| 집계 쿼리 | 03-02 ~ 03-06 | 윤성호 |
| 배치 예약 | 03-09 ~ 03-13 | 오태식 |
| 대시보드 · 검증 | 03-16 ~ 03-20 | 신입 |

## 위험과 대응

- 새벽에 주문 DB 를 오래 읽어 서비스가 느려짐 → 읽기 전용 복제 DB 에서 읽기
`

export const MINUTES_FILLED = `# 회의록: 주문 일 집계 자동화 킥오프

- 일시: 2026-03-02 10:00
- 참석자: 한결, 윤성호, 오태식, 신입

## 안건

- 집계 시각
- 어디서 읽을지

## 결정

- 읽기 전용 복제 DB 에서 읽는다
- 배치는 새벽 5시

## 할 일

| 할 일 | 담당 | 기한 |
| ----- | ---- | ---- |
| 집계 쿼리 초안 | 윤성호 | 03-06 |
| 배치 서버 예약 작업 | 오태식 | 03-09 |
`

export const docPlanTraining: MissionDef = {
  id: 'edu-doc-plan',
  title: '기초 교육: 회사 문서 1 (계획서 · 회의록)',
  summary:
    '요청 메모 ~/edu-docs/request.txt 를 읽고 회사 템플릿으로 프로젝트 계획서를 쓴 뒤 검토 (doccheck) 를 통과하고, 킥오프 회의 기록으로 회의록을 정리한다.',
  rank: '주니어',
  skill: '문서 작업 · 일정',
  service: '기초 교육',
  from: 'angel',
  chapter: 'doc-plan',
  names: ['~/templates/plan.md', '~/edu-docs/plan.md', '~/templates/minutes.md', '~/edu-docs/minutes.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'new',
      label: '템플릿으로 새 계획서 만들기: ~/edu-docs/plan.md',
      hint: '`cd ~/edu-docs` → `cat request.txt` 로 요청을 읽고, `doccheck --templates` 로 템플릿을 본 뒤 `cp ~/templates/plan.md plan.md`. 회사 문서는 빈 종이가 아니라 팀 템플릿에서 시작해요.',
      gui: '바탕화면 **문서 작업실** 앱 → 위 `새 문서` 에서 템플릿 `프로젝트 계획서`, 저장할 곳 `~/edu-docs/plan.md` → `만들기`. 앱이 터미널과 같은 `cp` 를 대신 쳐요.',
      check: async (ws) => {
        const doc = await read(ws, PLAN_DOC)
        return !!doc && doc.startsWith('# 프로젝트 계획서:')
      },
    },
    {
      id: 'why',
      label: '제목 · 작성자 · 작성일 · 배경 · 목표 채우기 (목표는 숫자로)',
      hint: '`code plan.md` 로 열어 괄호와 TODO 를 요청 메모 내용으로 바꾸고 저장해요. 목표는 "빠르게" 가 아니라 "9시 전", "2시간 → 0분" 처럼 숫자로.',
      gui: '문서 작업실에서 plan.md 를 열면 섹션마다 칸이 있어요. 왼쪽 `이 폴더` 의 `request.txt` 를 누르면 오른쪽에 요청 메모가 보여요. 제목 · 작성자 · 작성일 · 배경 · 목표 칸을 채우고 `저장`.',
      check: async (ws) => (await headFindings(ws))?.length === 0,
      async stuck(ws) {
        const f = await headFindings(ws)
        return f?.[0] ? `계획서 ${f[0].section ? `${f[0].section} ` : '맨 위 '}에서 걸려요: ${f[0].text}` : null
      },
    },
    {
      id: 'review',
      label: '범위 · 일정 · 위험까지 채우고 검토 통과 (doccheck plan.md)',
      hint: '범위 아래 "범위 밖:" 에 하지 않을 것, 일정 표는 단계마다 기간 (03-02 ~ 03-06 처럼) 과 담당, 위험엔 "→ 대응". 저장하고 `doccheck plan.md` 가 "검토 통과" 라고 할 때까지 고쳐요.',
      gui: '문서 작업실 아래 `검토 받기` (= `doccheck plan.md`). 걸린 곳이 섹션 옆에 표시되고, 눌러서 바로 고쳐요. "검토 통과" 가 나올 때까지.',
      check: async (ws) => {
        const doc = await read(ws, PLAN_DOC)
        return !!doc && checkDoc(doc).ok && reviewed(ws, 'plan\\.md')
      },
      async stuck(ws) {
        const doc = await read(ws, PLAN_DOC)
        if (!doc) return null
        const r = checkDoc(doc)
        if (r.ok) return '문서는 다 됐어요. `doccheck plan.md` (앱: `검토 받기`) 로 검토를 받아요.'
        const f = r.findings[0]!
        return `${f.section ? `[${f.section}] ` : ''}${f.text}`
      },
    },
    {
      id: 'minutes',
      label: '킥오프 회의록 ~/edu-docs/minutes.md: 결정과 할 일 (담당 · 기한), 검토 통과',
      hint: '`cat meeting.txt` → `cp ~/templates/minutes.md minutes.md` → 참석자 · 안건 · 결정 · 할 일 표를 채우고 `doccheck minutes.md`. 할 일은 회의에서 맡은 두 사람 모두.',
      gui: '문서 작업실 `새 문서` → 템플릿 `회의록`, `~/edu-docs/minutes.md` → `만들기`. 왼쪽 `meeting.txt` 를 보며 칸을 채우고 `검토 받기`.',
      check: async (ws) => {
        const doc = await read(ws, MINUTES_DOC)
        if (!doc || !checkDoc(doc).ok || !reviewed(ws, 'minutes\\.md')) return false
        const todo = sectionsOf(doc).find((s) => s.name === '할 일')
        return tableRows(todo?.body ?? '').rows.filter((r) => r.some((c) => c)).length >= 2
      },
      async stuck(ws) {
        const doc = await read(ws, MINUTES_DOC)
        if (!doc) return null
        const r = checkDoc(doc)
        if (!r.ok) {
          const f = r.findings[0]!
          return `${f.section ? `[${f.section}] ` : ''}${f.text}`
        }
        const todo = sectionsOf(doc).find((s) => s.name === '할 일')
        if (tableRows(todo?.body ?? '').rows.filter((row) => row.some((c) => c)).length < 2)
          return '회의에서 일을 맡은 사람이 둘이에요 (윤성호 · 오태식). 할 일 표에 두 줄 모두 적고 다시 검토 받아요.'
        return '회의록은 다 됐어요. `doccheck minutes.md` (앱: `검토 받기`) 로 검토를 받아요.'
      },
    },
  ],

  solution: [
    {
      title: '요청 읽고 템플릿에서 시작',
      commands: ['cd ~/edu-docs', 'cat request.txt', 'doccheck --templates', 'cp ~/templates/plan.md plan.md'],
      text: '회사 문서는 팀 템플릿에서 시작한다. 모두 같은 순서로 쓰니 읽는 사람이 필요한 곳을 바로 찾는다.',
    },
    {
      title: '계획서 채우기',
      edit: { file: PLAN_DOC, find: templateByKind.plan.text, replace: PLAN_FILLED },
      text: '배경 (왜) → 목표 (숫자로) → 범위와 범위 밖 → 일정 (기간 · 담당) → 위험과 대응.',
    },
    {
      title: '검토 받기',
      commands: ['doccheck plan.md'],
      text: '리뷰어가 먼저 보는 곳: 목표에 숫자, 범위 밖, 담당 없는 일정, 대응 없는 위험.',
    },
    {
      title: '회의록',
      commands: ['cat meeting.txt', 'cp ~/templates/minutes.md minutes.md'],
      text: '회의록은 대화를 받아 적는 게 아니라 정한 것 (결정) 과 누가 언제까지 (할 일) 를 남긴다.',
    },
    {
      title: '회의록 채우기',
      edit: { file: MINUTES_DOC, find: templateByKind.minutes.text, replace: MINUTES_FILLED },
      text: '할 일마다 담당 한 명과 기한. 회의가 끝나고 실제로 움직이게 하는 칸이다.',
    },
    { title: '회의록 검토', commands: ['doccheck minutes.md'], text: '올리기 전에 검토를 통과시킨다.' },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '미들이 되면 코드보다 문서를 먼저 쓰는 일이 많아져요. 오늘은 회사 문서 교육이에요. {{cto}} 님이 직접 해 주신대요!',
      },
      {
        from: 'cto',
        text: '반가워요. 회사에서는 만들기 전에 **계획서**로 왜 · 무엇을 · 언제까지 · 누가를 먼저 맞춰요. `~/edu-docs/request.txt` 요청을 읽고 `~/templates/plan.md` 템플릿에서 시작해 봐요.',
      },
    ],
    steps: {
      new: [
        {
          from: 'cto',
          text: '좋아요. 맨 위와 배경 · 목표부터. 목표는 꼭 **숫자**로: "빨리" 는 끝났는지 알 수가 없어요.',
        },
      ],
      why: [
        {
          from: 'cto',
          text: '나머지는 범위 · 일정 · 위험. 다 쓰면 `doccheck plan.md` 로 검토를 받아요. 제가 리뷰할 때 보는 것과 같아요.',
        },
      ],
      review: [
        {
          from: 'cto',
          text: '통과! 계획서가 정해지면 킥오프 회의를 해요. `meeting.txt` 가 그 기록인데, 회의록으로 정리해 줄래요?',
        },
      ],
    },
    complete: [
      {
        from: 'cto',
        text: '잘했어요. 계획서는 "약속", 회의록은 "정한 것과 할 일". 다음엔 같은 일을 흐름도 · 구조도로 그려 볼 거예요.',
      },
    ],
  },
}
