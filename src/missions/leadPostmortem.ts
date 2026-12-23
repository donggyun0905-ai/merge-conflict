import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * 리드 업무 (docs/GAPS_PLAN.md G-9c-2): run the postmortem of last week's 502 outage. A minute log
 * of requests and errors gives the impact (impact.py, with tests); 마도진's draft blames a person
 * ("이서준 씨의 실수"). The lead writes a blameless postmortem: impact in numbers, the system cause
 * (a config change nobody and nothing checked), what went well, and action items with an owner and
 * a date each. Judged by the test run and the document.
 */
export const DIR = `${HOME}/postmortem`
export const LOG = `${DIR}/requests.csv`
export const SCRIPT = `${DIR}/impact.py`
export const TEST = `${DIR}/test_impact.py`
export const DRAFT = `${DIR}/draft-from-devil.md`
export const TEMPLATE = `${HOME}/templates/postmortem.md`
export const DOC = `${DIR}/POSTMORTEM.md`

/** 13:55 … 14:35, errors from 14:02 to 14:24 (23 minutes). */
const START = 13 * 60 + 55
export const FIRST_ERROR = '14:02'
export const LAST_ERROR = '14:24'
export const MINUTES = 23
const rows = (): [string, number, number][] =>
  Array.from({ length: 41 }, (_, i) => {
    const m = START + i
    const hhmm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    const total = 400 + ((i * 37) % 60)
    const bad = m >= 14 * 60 + 2 && m <= 14 * 60 + 24
    // A few 5xx a minute is normal noise; the outage is most requests failing.
    const errors = bad ? Math.round(total * (0.6 + ((i * 13) % 30) / 100)) : 0
    return [hhmm, total, errors]
  })
export const ERRORS = rows().reduce((a, [, , e]) => a + e, 0)
const csv = () => ['minute,total,errors', ...rows().map((r) => r.join(','))].join('\n') + '\n'

const TODO = `def impact(rows):
    """에러가 난 첫 분, 마지막 분, 몇 분 동안이었나, 실패한 요청 수.

    rows: [{'minute': '14:02', 'total': 431, 'errors': 300}, ...] (시간 순)
    에러가 0 보다 큰 분만 셈. 하나도 없으면 None.
    돌려주는 값: (첫 분, 마지막 분, 분 수, 실패 요청 합)
    """
    # TODO
    raise NotImplementedError('impact 를 채워 주세요')
`

const DONE = `def impact(rows):
    """에러가 난 첫 분, 마지막 분, 몇 분 동안이었나, 실패한 요청 수.

    rows: [{'minute': '14:02', 'total': 431, 'errors': 300}, ...] (시간 순)
    에러가 0 보다 큰 분만 셈. 하나도 없으면 None.
    돌려주는 값: (첫 분, 마지막 분, 분 수, 실패 요청 합)
    """
    bad = [r for r in rows if r['errors'] > 0]
    if not bad:
        return None
    return (bad[0]['minute'], bad[-1]['minute'], len(bad), sum(r['errors'] for r in bad))
`

export const IMPACT_PY = `"""장애 영향 세기. 실행: python3 impact.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def load(path=os.path.join(HERE, 'requests.csv')):
    with open(path, encoding='utf-8') as f:
        return [{'minute': r['minute'], 'total': int(r['total']), 'errors': int(r['errors'])} for r in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    result = impact(load())
    if result is None:
        print('에러 없음')
    else:
        first, last, minutes, errors = result
        print(f'{first} ~ {last}, {minutes}분, 실패한 요청 {errors}건')
`

export const TEST_PY = `"""impact() 테스트. 실행: python3 test_impact.py (테스트는 고치지 마세요)"""
from impact import impact


def r(minute, errors):
    return {'minute': minute, 'total': 100, 'errors': errors}


assert impact([r('10:00', 0), r('10:01', 0)]) is None
assert impact([r('10:00', 0), r('10:01', 5), r('10:02', 7), r('10:03', 0)]) == ('10:01', '10:02', 2, 12)
assert impact([r('09:59', 1)]) == ('09:59', '09:59', 1, 1)
print('OK — 테스트 3개 통과')
`

const DRAFT_TEXT = `# 3/12 502 장애 (초안, 마도진)

이서준 씨의 실수로 timeout 설정이 0 으로 배포됨. 부주의한 배포였음.
재발 방지: 이서준 씨 배포 권한 회수, 배포 전 팀장 확인.
`

const TIMELINE = `# 3/12 장애 타임라인 (채팅 기록에서)

13:58 이서준: gateway 설정 PR (timeout 값 단위 정리) 머지, 리뷰어 없음 (설정 저장소는 리뷰 규칙이 없음)
14:01 배포 파이프라인이 설정을 바로 적용 (설정 값 검증 단계 없음, timeout: 0 이 그대로 나감)
14:02 502 시작 (출근길 앱 길찾기 실패)
14:09 오태식: 알림 받음. 대시보드에서 502 확인
14:15 박지훈: 14:01 배포가 의심된다고 말함
14:20 이서준: 직접 되돌리기 시작 (설정 저장소엔 되돌리기 버튼이 없어 손으로 PR)
14:25 복구 확인
`

const TEMPLATE_TEXT = `# 장애 회고

## 요약
(무슨 일이 있었나, 한두 줄)

## 영향
(언제부터 언제까지, 몇 분, 실패한 요청 수)

## 타임라인
(시각과 일어난 일)

## 원인
(사람이 아니라 시스템: 무엇이 이 실수를 막지 못했나)

## 잘한 것

## 액션 아이템
(할 일 · 담당 · 기한)
`

export const FILLED = `# 장애 회고

## 요약
3/12 gateway 설정 배포로 timeout 이 0 이 되어 출근길 앱 길찾기가 502 로 실패했어요.

## 영향
${FIRST_ERROR} ~ ${LAST_ERROR}, ${MINUTES}분, 실패한 요청 ${ERRORS}건

## 타임라인
- 13:58 설정 PR 머지 (리뷰 없음)
- 14:01 파이프라인이 바로 적용
- 14:02 502 시작
- 14:09 알림 확인
- 14:15 배포가 의심됨
- 14:25 되돌려 복구

## 원인
설정 저장소에는 리뷰 규칙이 없고, 배포 파이프라인에 설정 값 검증 단계가 없어서 timeout: 0 이 그대로 나갔어요. 되돌리기도 손으로 해야 해서 오래 걸렸어요.

## 잘한 것
- 알림 7분 만에 확인, 배포 시각과 바로 연결

## 액션 아이템
- 설정 저장소에 리뷰 필수 규칙 (담당 최유나, 3/19)
- 파이프라인에 설정 값 검증 (timeout > 0) 단계 (담당 오태식, 3/26)
- 설정 되돌리기 버튼 (한 번에 이전 버전) (담당 이서준, 3/26)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [LOG]: csv(),
    [SCRIPT]: IMPACT_PY,
    [TEST]: TEST_PY,
    [DRAFT]: DRAFT_TEXT,
    [`${DIR}/timeline.md`]: TIMELINE,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

const PEOPLE = [
  '마도진',
  '한결',
  '박지훈',
  '이서준',
  '최유나',
  '윤성호',
  '김하늘',
  '오태식',
  '강보라',
  '서지윤',
  '문재현',
]
const BLAME = /실수|부주의|탓|잘못한|권한 회수|책임자/
const DATE = /\d{1,2}\s*\/\s*\d{1,2}|\d{4}-\d{2}-\d{2}|\d{1,2}\s*월\s*\d{1,2}\s*일/

/** What is wrong with a postmortem, or null when it is good (for the check and `stuck`). */
export function postmortemProblem(doc: string | null): string | null {
  if (!doc) return 'POSTMORTEM.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['요약', '영향', '원인', '잘한 것', '액션 아이템'])
    if (!body(s)) return `\`POSTMORTEM.md\` 에 "${s}" 칸이 없거나 비었어요. 틀은 \`~/templates/postmortem.md\` 예요.`
  const impact = body('영향')!
  if (!impact.includes(FIRST_ERROR) || !impact.includes(LAST_ERROR) || !new RegExp(`\\b${MINUTES}\\s*분`).test(impact))
    return `영향에 시각 (${FIRST_ERROR} ~ ${LAST_ERROR}) 과 분 수를 impact.py 결과대로 적어요.`
  if (!impact.replace(/,/g, '').includes(String(ERRORS))) return '영향에 실패한 요청 수 (impact.py 결과) 를 적어요.'
  if (BLAME.test(doc))
    return '"실수 · 부주의 · 권한 회수" 같은 말이 남아 있어요. 비난 없는 회고는 사람이 아니라 막지 못한 시스템을 봐요.'
  const cause = body('원인')!
  if (PEOPLE.some((p) => cause.includes(p)))
    return '원인에 사람 이름이 있어요. "누가" 가 아니라 "무엇이 막지 못했나" (리뷰 규칙 · 검증 단계) 를 적어요.'
  if (!/리뷰|검증|확인 단계|자동|테스트/.test(cause))
    return '원인에 시스템이 빠졌어요: 설정 저장소에 리뷰 규칙이 없고, 파이프라인에 값 검증이 없었어요 (timeline.md).'
  const actions = body('액션 아이템')!
    .split('\n')
    .filter((l) => l.trim())
  if (actions.length < 2) return '액션 아이템을 두 개 이상 적어요.'
  if (!actions.every((l) => PEOPLE.some((p) => l.includes(p)) && DATE.test(l)))
    return '액션 아이템마다 담당 (이름) 과 기한 (날짜) 을 붙여요. 담당 없는 할 일은 아무도 안 해요.'
  return null
}

export const leadPostmortem: MissionDef = {
  id: 'lead-postmortem',
  title: '누구 탓이 아니라 무엇 탓 — 장애 회고',
  summary:
    '지난주 23분짜리 502 장애의 회고를 맡았다. 분 단위 요청 기록으로 영향을 세고, 사람을 탓한 초안 대신 막지 못한 시스템과 담당 · 기한이 있는 액션 아이템으로 비난 없는 회고를 쓴다.',
  rank: '리드',
  skill: 'Python · 장애 회고',
  service: 'Dativus',
  from: 'devil',
  chapter: 'lead-postmortem',
  names: ['~/postmortem/POSTMORTEM.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'impact.py 의 impact 를 완성해 test_impact.py 통과',
      hint: '`cd ~/postmortem` → `code impact.py`: errors > 0 인 분만 골라 (첫 분, 마지막 분, 분 수, errors 합). 없으면 None. 그다음 `python3 test_impact.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'POSTMORTEM.md: 영향 · 시스템 원인 · 담당과 기한이 있는 액션',
      hint: '`python3 impact.py` → `cat timeline.md draft-from-devil.md` → `cp ~/templates/postmortem.md POSTMORTEM.md` → `code POSTMORTEM.md`. 원인엔 사람 이름 대신 "무엇이 막지 못했나", 액션마다 (담당 이름, 날짜).',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        (await ws.disk.readText(LOG).catch(() => '')) === csv() &&
        postmortemProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        if (!doc) return null
        return (
          postmortemProblem(doc) ?? '회고는 좋아요. 숫자가 기록과 맞는지 `python3 impact.py` 를 돌려서 확인해 봐요.'
        )
      },
    },
  ],

  solution: [
    {
      title: '영향 세기',
      commands: ['cd ~/postmortem', 'head -5 requests.csv', 'cat test_impact.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '에러가 난 분만 골라 첫 분 · 마지막 분 · 분 수 · 합.',
    },
    {
      title: '숫자와 기록',
      commands: ['python3 test_impact.py', 'python3 impact.py', 'cat timeline.md', 'cat draft-from-devil.md'],
      text: `${FIRST_ERROR} ~ ${LAST_ERROR}, ${MINUTES}분. 초안은 사람을 탓하지만, 기록을 보면 리뷰 규칙도 값 검증도 되돌리기 버튼도 없었다.`,
    },
    {
      title: '회고 쓰기',
      commands: ['cp ~/templates/postmortem.md POSTMORTEM.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '같은 실수를 누가 해도 막히게 만드는 게 액션 아이템. 담당과 기한이 없으면 아무도 안 한다.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '지난주 502 회고 네가 진행해. 내가 초안 써 놨다. ~/postmortem.' },
      {
        from: 'angel',
        text: '초안 봤어요… 사람 이름부터 나오네요. 그러면 다음엔 아무도 사고를 말하지 않아요. 시스템을 봐 주세요.',
      },
    ],
    steps: {
      tests: [
        { from: 'taesik', text: '숫자 나왔으면 timeline.md 랑 같이 봐요. 그날 설정 저장소엔 리뷰 규칙이 없었어요.' },
      ],
    },
    complete: [
      {
        from: 'seojun',
        text: '회고 읽었어요… 제 이름이 원인에 없어서, 솔직히 울 뻔했어요. 되돌리기 버튼 제가 만들게요.',
      },
      { from: 'devil', text: '…액션에 날짜 박혀 있는 건 좋다. 3/26 에 확인한다.' },
    ],
  },
}
