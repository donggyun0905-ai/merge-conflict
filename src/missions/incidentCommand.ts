import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** A company-wide outage where the lead commands instead of typing fixes. */
export const INC_DIR = `${HOME}/incident/INC-1207`
export const ALERTS = `${INC_DIR}/alerts.log`
export const CHAT = `${INC_DIR}/chat.log`
export const ONCALL = `${INC_DIR}/oncall.md`
export const TEMPLATE = `${HOME}/templates/incident-status.md`
export const STATUS = `${INC_DIR}/STATUS.md`

const ALERTS_TEXT = `10:02:11 [WARN]  commute-api  p95 응답 시간 4,800ms (평소 120ms)
10:02:40 [ERROR] commute-api  db: connection pool exhausted (50/50 in use)
10:03:05 [ERROR] commute-db   lock wait timeout on table reports (blocked by pid 4182)
10:03:06 [INFO]  commute-db   pid 4182: UPDATE reports SET ... (running 21m, started by batch/daily_stats)
10:04:30 [WARN]  commute-api  restart #1 by parkjh
10:04:52 [WARN]  commute-api  restart #2 by taesik
10:05:10 [WARN]  commute-api  restart #3 by seojun
10:05:40 [ERROR] commute-api  db: connection pool exhausted (50/50 in use)
10:06:02 [ERROR] app          출근길 지연 조회 실패율 38%
`

const CHAT_TEXT = `10:03 박지훈: API 느려요 일단 재시작할게요
10:04 오태식: 저도 서버 재시작 해 볼게요
10:05 이서준: 앱 리뷰에 "안 돼요" 쏟아지는데 저도 재시작 눌러 봤어요...
10:05 김하늘: 혹시 제 배치 때문일까요? 아침에 reports 정리 배치 돌렸는데
10:06 박지훈: 재시작해도 그대로예요 ㅠ 한 번 더 할까요?
10:06 한결: 다들 각자 하지 말고 한 명이 정리해 줘요. 리드님?
`

const ONCALL_TEXT = `# 오늘 온콜 (12월 7일)

| 분야 | 담당 |
| --- | --- |
| 서버 · 재시작 | 인프라팀 오태식 |
| DB · 락 · 쿼리 | 데이터팀 윤성호 |
| 배치 | 데이터팀 김하늘 |
| 앱 · API 코드 | 서비스개발팀 박지훈 |
| 공지 · 고객센터 연락 | 서비스개발팀 이서준 |
`

export const TEMPLATE_TEXT = `# 장애 상황 공유: INC-1207

## 상황
(지금 사용자가 겪는 일 · 영향 · 추정 원인)

## 역할
(지휘 / 원인 조사 / 복구 / 소통 — 각각 한 사람씩 이름으로)

## 지시
(지금 당장 모두가 할 일과 하지 말 일)

## 다음 업데이트
(몇 시 몇 분에 다시 공유하나)
`

const FILLED = `# 장애 상황 공유: INC-1207

## 상황
10:02 부터 출근길 지연 조회 실패율 38%. API 가 DB 커넥션을 다 써 버렸고, 원인은 reports 테이블을 21분째 잡고 있는 정리 배치(pid 4182)의 락으로 보임.

## 역할
- 지휘: 나 (리드)
- 원인 조사: 윤성호 책임 — pid 4182 락 확인, 필요하면 해당 쿼리 중단
- 복구: 오태식 책임 — 락이 풀린 뒤 commute-api 재시작은 오태식 책임 한 명만
- 소통: 이서준 — 앱 공지 · 고객센터에 상황 공유, 30분마다 갱신

## 지시
- 지금부터 각자 재시작 중지. 재시작은 오태식 책임만 합니다.
- 김하늘님은 배치를 다시 돌리지 말고 윤성호 책임에게 무엇을 돌렸는지 공유해 주세요.
- 이 채널 밖에서 따로 결정하지 않기.

## 다음 업데이트
10:30
`

const ROLE_OWNERS: [RegExp, string][] = [
  [/원인/, '윤성호'],
  [/복구/, '오태식'],
  [/소통|공지/, '이서준'],
]

/** Every role has the right person, someone commands, nobody else restarts, and there's a time for the next update. */
export function statusOk(doc: string | null): boolean {
  if (!doc) return false
  const situation = sectionBody(doc, '상황')
  const roles = sectionBody(doc, '역할')
  const orders = sectionBody(doc, '지시')
  const next = sectionBody(doc, '다음 업데이트')
  if (!situation || !roles || !orders || !next) return false
  const lines = roles.split('\n')
  if (!lines.some((l) => /지휘/.test(l))) return false
  for (const [role, name] of ROLE_OWNERS) {
    const line = lines.find((l) => role.test(l))
    if (!line || !line.includes(name)) return false
  }
  if (!/재시작/.test(orders) || !/중지|멈|금지|하지\s*마|말아|않/.test(orders)) return false
  if (!/(락|lock|배치|4182)/i.test(situation)) return false
  return /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(next)
}

async function prepare(disk: Disk) {
  await disk.mkdirp(INC_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [ALERTS]: ALERTS_TEXT,
    [CHAT]: CHAT_TEXT,
    [ONCALL]: ONCALL_TEXT,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

async function statusShared(ws: Workspace): Promise<boolean> {
  return statusOk(await ws.disk.readText(STATUS).catch(() => null))
}

export const incidentCommand: MissionDef = {
  id: 'lead-incident-command',
  title: '[긴급] 다들 재시작만 누르고 있다 — 장애 지휘',
  summary:
    '출근길 앱이 멈췄는데 세 명이 각자 서버를 재시작하고 있다. 리드는 직접 고치지 않는다. 원인을 짚고, 역할을 나누고, 상황을 한 곳에 공유한다.',
  rank: '리드',
  skill: '장애 지휘',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'incident-command',
  names: ['~/incident/INC-1207/STATUS.md'],
  parSeconds: 480,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'status',
      label: '상황 공유 STATUS.md (원인 추정 · 역할 · 재시작 중지 · 다음 업데이트 시각)',
      hint: '`cd ~/incident/INC-1207` → `cat alerts.log` · `cat chat.log` · `cat oncall.md`. `cp ~/templates/incident-status.md STATUS.md` → `code STATUS.md`. ⟦원인은 락(pid 4182)을 쥔 배치. 원인 조사는 DB 온콜, 복구(재시작)는 서버 온콜 한 명, 소통은 공지 담당. 지시엔 "각자 재시작 중지", 다음 업데이트엔 시각(예: 10:30).¦가장 시끄러운 줄이 아니라 가장 먼저 시작된 줄이 원인이에요. 역할은 온콜 표의 분야대로 한 사람씩, 지시엔 지금 모두가 멈춰야 할 것부터, 다음 업데이트엔 시각을.⟧',
      check: statusShared,
    },
  ],

  solution: [
    {
      title: '무슨 일인지 보기',
      commands: ['cd ~/incident/INC-1207', 'cat alerts.log', 'cat chat.log', 'cat oncall.md'],
      text: 'API 가 아니라 DB 락이 원인: 아침 정리 배치(pid 4182)가 reports 를 21분째 잡고 있다. 재시작은 소용이 없고, 세 명이 동시에 눌러 더 나빠지고 있다.',
    },
    {
      title: '상황 공유',
      commands: ['cp ~/templates/incident-status.md STATUS.md'],
      edit: { file: STATUS, find: TEMPLATE_TEXT, replace: FILLED },
      text: '지휘는 직접 고치지 않는다. 원인 조사 · 복구 · 소통을 온콜표대로 한 사람씩, 하지 말 일(각자 재시작)을 분명히, 다음 업데이트 시각을 약속한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '출근길 앱 조회가 터졌다. 채널 봐라, 다들 재시작 버튼만 누르고 있어. 넌 고치지 마. 지휘해. ~/incident/INC-1207',
      },
      {
        from: 'angel',
        text: '경보 · 채팅 · 오늘 온콜표가 다 그 폴더에 있어요. 상황 공유 양식은 ~/templates/incident-status.md 예요',
      },
    ],
    complete: [
      {
        from: 'devil',
        text: '…윤성호가 배치 쿼리 끊고, 오태식이 한 번 재시작해서 살았다. 아무도 같은 일을 두 번 안 했어. 그게 지휘야.',
      },
      { from: 'angel', text: '채널이 조용해졌어요. 다들 뭘 해야 하는지 알았대요' },
    ],
  },
}
