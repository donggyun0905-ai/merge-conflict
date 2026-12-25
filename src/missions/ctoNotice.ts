import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * CTO 업무 (docs/GAPS_PLAN.md G-9d-2): the 출근길 app was down for over two hours on a weekday
 * morning. The CTO writes the public notice. The request log gives the window and how many users
 * were hit (impact.py, with tests); the internal postmortem gives the real cause (our own DB
 * migration locked a table). 마도진's draft says "일시적인 지연" and blames the cloud provider. The
 * notice apologises plainly, gives the numbers, owns the cause, names no employee, and promises
 * prevention with dates and a compensation. Judged by the test run and the notice.
 */
export const DIR = `${HOME}/notice`
export const LOG = `${DIR}/requests.csv`
export const SCRIPT = `${DIR}/impact.py`
export const TEST = `${DIR}/test_impact.py`
export const DRAFT = `${DIR}/draft-from-devil.md`
export const POSTMORTEM = `${DIR}/postmortem-internal.md`
export const TEMPLATE = `${HOME}/templates/notice.md`
export const DOC = `${DIR}/NOTICE.md`

export const FIRST = '07:41'
export const LAST = '09:55'
const START = 7 * 60 + 30
const END = 10 * 60 + 5
const PER_MINUTE = 6
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const rows = (): [string, string, number][] => {
  const out: [string, string, number][] = []
  let i = 0
  for (let m = START; m <= END; m++)
    for (let k = 0; k < PER_MINUTE; k++, i++) {
      const down = m >= 7 * 60 + 41 && m <= 9 * 60 + 55
      // While down most requests fail; a few hit a cached page and get 200.
      out.push([`u${(i * 7919) % 400}`, hhmm(m), down && i % 5 !== 0 ? 503 : 200])
    }
  return out
}
export const USERS = new Set(
  rows()
    .filter((r) => r[2] >= 500)
    .map((r) => r[0]),
).size
export const FAILED = rows().filter((r) => r[2] >= 500).length
const csv = () => ['user,minute,status', ...rows().map((r) => r.join(','))].join('\n') + '\n'

const TODO = `def impact(rows):
    """5xx 가 난 첫 분, 마지막 분, 실패를 한 번이라도 겪은 이용자 수, 실패 요청 수.

    rows: [{'user': 'u12', 'minute': '07:41', 'status': 503}, ...] (시간 순)
    status 가 500 이상이면 실패. 실패가 없으면 None.
    이용자는 같은 사람이 여러 번 실패해도 한 명.
    """
    # TODO
    raise NotImplementedError('impact 를 채워 주세요')
`

const DONE = `def impact(rows):
    """5xx 가 난 첫 분, 마지막 분, 실패를 한 번이라도 겪은 이용자 수, 실패 요청 수.

    rows: [{'user': 'u12', 'minute': '07:41', 'status': 503}, ...] (시간 순)
    status 가 500 이상이면 실패. 실패가 없으면 None.
    이용자는 같은 사람이 여러 번 실패해도 한 명.
    """
    bad = [r for r in rows if r['status'] >= 500]
    if not bad:
        return None
    return (bad[0]['minute'], bad[-1]['minute'], len(set(r['user'] for r in bad)), len(bad))
`

export const IMPACT_PY = `"""장애 영향 세기. 실행: python3 impact.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def load(path=os.path.join(HERE, 'requests.csv')):
    with open(path, encoding='utf-8') as f:
        return [{'user': r['user'], 'minute': r['minute'], 'status': int(r['status'])} for r in csv.DictReader(f)]


${TODO}

if __name__ == '__main__':
    result = impact(load())
    if result is None:
        print('실패 없음')
    else:
        first, last, users, failed = result
        print(f'{first} ~ {last}, 이용자 {users}명, 실패 요청 {failed}건')
`

export const TEST_PY = `"""impact() 테스트. 실행: python3 test_impact.py (테스트는 고치지 마세요)"""
from impact import impact


def r(user, minute, status):
    return {'user': user, 'minute': minute, 'status': status}


assert impact([r('a', '07:00', 200)]) is None
rows = [r('a', '07:00', 200), r('a', '07:01', 503), r('b', '07:01', 502), r('a', '07:02', 503), r('c', '07:03', 200)]
assert impact(rows) == ('07:01', '07:02', 2, 3)
print('OK — 테스트 2개 통과')
`

const DRAFT_TEXT = `# 서비스 이용 안내 (초안, 마도진)

오늘 오전 일시적인 서비스 지연이 있었습니다.
외부 클라우드 업체의 문제로 일부 이용자께서 불편을 겪으셨습니다.
현재는 정상 이용 가능합니다.
`

const POSTMORTEM_TEXT = `# 사내 회고 (대외비)

- 07:40 운영 DB 마이그레이션 시작 (routes 표에 열 추가, 표 잠금이 걸리는 방식)
- 07:41 경로 조회가 잠금을 기다리다 시간 초과, 앱 전체 503
- 09:20 마이그레이션 중단 결정, 09:55 잠금 풀림 · 정상화
- 원인: 출근 시간대에 잠금이 걸리는 마이그레이션을 운영에 바로 적용 (잠금 없는 방식 · 시간대 규칙 · 사전 리허설 없음)
- 클라우드 쪽 장애는 없었음 (상태 페이지 확인)
- 개인정보 유출 없음
`

const TEMPLATE_TEXT = `# 서비스 장애 안내

## 무슨 일이 있었나요

## 영향

## 원인

## 재발 방지

## 보상

## 문의
`

export const FILLED = `# 서비스 장애 안내

## 무슨 일이 있었나요
오늘 오전 ${FIRST} 부터 ${LAST} 까지 출근길 앱을 쓸 수 없었습니다. 가장 필요하신 출근 시간에 불편을 드려 진심으로 죄송합니다.

## 영향
- ${FIRST} ~ ${LAST} (2시간 14분)
- 이용자 ${USERS}명이 경로 · 버스 도착 조회에 실패했습니다.
- 개인정보 유출은 없었습니다.

## 원인
저희가 출근 시간대에 데이터베이스 구조를 바꾸는 작업을 하면서, 경로 조회가 멈추는 방식을 확인 없이 적용했습니다. 저희 작업 절차의 문제입니다.

## 재발 방지
- 출근 · 퇴근 시간대에는 데이터베이스 변경을 하지 않습니다 (4월 1일부터).
- 모든 데이터베이스 변경은 조회를 멈추지 않는 방식으로, 미리 연습한 뒤 적용합니다 (4월 30일까지).

## 보상
영향받은 모든 이용자께 프리미엄 1개월을 드립니다 (4월 7일까지 자동 적용).

## 문의
앱 설정 > 고객센터
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [LOG]: csv(),
    [SCRIPT]: IMPACT_PY,
    [TEST]: TEST_PY,
    [DRAFT]: DRAFT_TEXT,
    [POSTMORTEM]: POSTMORTEM_TEXT,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

const STAFF = [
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
const SOFTEN = /일시적|일부 이용자|지연이 있었|불편을 겪으셨/
const BLAME = /외부|클라우드 업체|협력사|업체의 문제/
const DATE = /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|\d{4}-\d{2}-\d{2}/

/** What is wrong with the public notice, or null when it is good (for the check and `stuck`). */
export function noticeProblem(doc: string | null): string | null {
  if (!doc) return 'NOTICE.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['무슨 일이 있었나요', '영향', '원인', '재발 방지', '보상', '문의'])
    if (!body(s)) return `"${s}" 칸이 비었어요.`
  if (!/죄송|사과/.test(doc)) return '사과가 없어요. 먼저 분명하게 사과해요 ("죄송합니다").'
  if (SOFTEN.test(doc))
    return '"일시적인 지연 · 일부 이용자" 는 2시간 넘게 앱 전체가 멈춘 일을 줄여 말하는 표현이에요. 있는 그대로 써요.'
  const impact = body('영향')!
  if (!impact.includes(FIRST) || !impact.includes(LAST)) return `영향에 시각 (${FIRST} ~ ${LAST}) 을 적어요.`
  if (!impact.replace(/,/g, '').includes(String(USERS)))
    return '영향에 실패를 겪은 이용자 수 (python3 impact.py) 를 적어요.'
  if (!/유출/.test(impact))
    return '개인정보 유출이 있었는지 없었는지를 영향에 적어요. 이용자가 가장 먼저 묻는 것이에요.'
  if (BLAME.test(body('원인')!))
    return '클라우드 쪽 장애는 없었어요 (postmortem-internal.md). 원인은 우리 작업이었다고 인정해요.'
  if (!/저희|우리|당사/.test(body('원인')!))
    return '원인을 "저희" 의 일로 써요. 주어가 없는 원인은 책임을 피하는 것처럼 읽혀요.'
  if (STAFF.some((p) => doc.includes(p))) return '대외 공지에 직원 이름은 쓰지 않아요. 책임은 회사가 져요.'
  const fixes = body('재발 방지')!
    .split('\n')
    .filter((l) => l.trim())
  if (fixes.length < 2) return '재발 방지를 두 가지 이상 적어요.'
  if (!fixes.every((l) => DATE.test(l)))
    return '재발 방지마다 언제부터 · 언제까지를 적어요. 기한 없는 약속은 믿기 어려워요.'
  return null
}

export const ctoNotice: MissionDef = {
  id: 'cto-outage-notice',
  title: '[CTO] 대외 공지: 줄이지 않고, 탓하지 않고',
  summary:
    '출근 시간에 앱이 2시간 넘게 멈췄다. 이용자에게 내는 장애 공지를 CTO 가 쓴다. 요청 기록으로 시간과 영향받은 이용자 수를 세고, "일시적 지연 · 외부 업체 탓" 초안 대신 사과 · 숫자 · 우리 원인 · 기한 있는 재발 방지 · 보상을 담는다.',
  rank: 'CTO',
  skill: 'Python · 장애 대응',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'cto-outage-notice',
  names: ['~/notice/NOTICE.md'],
  parSeconds: 660,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'impact.py 의 impact 를 완성해 test_impact.py 통과',
      hint: '`cd ~/notice` → `code impact.py`: status 500 이상만 골라 (첫 분, 마지막 분, 이용자 수 (set), 실패 수). 없으면 None. 그다음 `python3 test_impact.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'NOTICE.md: 사과 · 시각과 이용자 수 · 우리 원인 · 기한 있는 재발 방지 · 보상',
      hint: '`python3 impact.py` → `cat postmortem-internal.md draft-from-devil.md` → `cp ~/templates/notice.md NOTICE.md` → `code NOTICE.md`. "일시적 · 일부 · 외부 업체" 는 빼고, 직원 이름도 빼고, 재발 방지마다 날짜.',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        (await ws.disk.readText(LOG).catch(() => '')) === csv() &&
        noticeProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        return doc ? noticeProblem(doc) : null
      },
    },
  ],

  solution: [
    {
      title: '영향 세기',
      commands: ['cd ~/notice', 'head -5 requests.csv', 'cat test_impact.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '실패한 요청만 골라 첫 분 · 마지막 분, 이용자는 set 으로 한 번씩.',
    },
    {
      title: '숫자와 사실',
      commands: [
        'python3 test_impact.py',
        'python3 impact.py',
        'cat postmortem-internal.md',
        'cat draft-from-devil.md',
      ],
      text: `${FIRST} ~ ${LAST}, 이용자 ${USERS}명. 클라우드는 멀쩡했고 원인은 우리 마이그레이션이다.`,
    },
    {
      title: '공지 쓰기',
      commands: ['cp ~/templates/notice.md NOTICE.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '줄여 말하거나 남 탓을 하면 두 번째 사과문을 쓰게 된다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'CTO님, 공지 초안 써 뒀습니다. ~/notice. "일시적 지연" 정도로 가시죠. 클라우드 탓으로 돌리면 조용히 지나갑니다.',
      },
      {
        from: 'angel',
        text: '앱 리뷰에 "출근길에 두 시간 먹통" 이 계속 올라와요. 이용자들은 이미 다 알고 있어요.',
      },
    ],
    steps: {
      tests: [
        {
          from: 'angel',
          text: '사내 회고 보셨어요? 클라우드 상태 페이지는 그날 내내 정상이었대요.',
        },
      ],
    },
    complete: [
      {
        from: 'angel',
        text: '공지 댓글에 "솔직해서 오히려 믿음이 간다" 가 제일 위에 있어요. 보상 문의도 고객센터가 다 받고 있어요.',
      },
      { from: 'devil', text: '…클라우드 탓으로 썼으면 업체가 반박 공지를 냈을 겁니다. 이번엔 CTO님이 맞았습니다.' },
    ],
  },
}
