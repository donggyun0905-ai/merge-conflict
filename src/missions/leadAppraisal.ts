import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * 리드 업무 (docs/GAPS_PLAN.md G-9c-4): write 이서준's quarterly review. 마도진's memo judges by
 * feeling and by last week ("장애 낸 사람, 열정 부족, 미달"). The lead counts the quarter's work log
 * (summary.py, with tests), then writes a review where every point cites a work item from more than
 * one month, the shortfall is a real late item, the outage the postmortem traced to the system is
 * not held against the person, and the grade follows the evidence. Judged by the test run and the
 * document.
 */
export const DIR = `${HOME}/appraisal`
export const LOG = `${DIR}/worklog.csv`
export const SCRIPT = `${DIR}/summary.py`
export const TEST = `${DIR}/test_summary.py`
export const DRAFT = `${DIR}/memo-from-devil.md`
export const TEMPLATE = `${HOME}/templates/appraisal.md`
export const DOC = `${DIR}/APPRAISAL.md`

/** id, date, kind, title, due, done. W-07 was six days late; W-11 is the outage (system cause). */
export const LOG_ROWS: [string, string, string, string, string, string][] = [
  ['W-01', '2026-01-06', 'pr', '버스 도착 API 페이징', '2026-01-09', '2026-01-08'],
  ['W-02', '2026-01-13', 'review', '박지훈 PR 리뷰 (캐시 키)', '', ''],
  ['W-03', '2026-01-20', 'bug', '미세먼지 등급 경계값 버그', '2026-01-21', '2026-01-21'],
  ['W-04', '2026-01-27', 'doc', '신입 개발 환경 문서', '', ''],
  ['W-05', '2026-02-03', 'pr', '즐겨찾기 삭제 API', '2026-02-06', '2026-02-05'],
  ['W-06', '2026-02-10', 'review', '최유나 PR 리뷰 (권한)', '', ''],
  ['W-07', '2026-02-17', 'pr', '정류장 검색 자동완성', '2026-02-20', '2026-02-26'],
  ['W-08', '2026-02-24', 'bug', '버스 시간 시간대 버그', '2026-02-25', '2026-02-25'],
  ['W-09', '2026-03-03', 'pr', '계약 테스트 추가 (test_bus.sh)', '2026-03-06', '2026-03-05'],
  ['W-10', '2026-03-09', 'review', '오태식 PR 리뷰 (배포 스크립트)', '', ''],
  ['W-11', '2026-03-12', 'incident', 'gateway 설정 배포 장애 (회고: 리뷰 규칙 · 값 검증 없음)', '', ''],
  ['W-12', '2026-03-16', 'pr', '설정 되돌리기 버튼 (회고 액션)', '2026-03-26', ''],
]
export const LATE = ['W-07']
export const OUTAGE = 'W-11'
const csv = () => ['id,date,kind,title,due,done', ...LOG_ROWS.map((r) => r.join(','))].join('\n') + '\n'
const monthOf = new Map(LOG_ROWS.map((r) => [r[0], r[1].slice(5, 7)]))

const TODO = `def summarize(rows):
    """종류별 건수와, 기한보다 늦게 끝난 일의 id 목록.

    rows: [{'id': 'W-01', 'kind': 'pr', 'due': '2026-01-09', 'done': '2026-01-08', ...}, ...]
    늦음 = due 와 done 이 둘 다 있고 done 이 due 보다 뒤 (날짜는 YYYY-MM-DD 라 글자 비교로 됨).
    돌려주는 값: ({'pr': 2, ...}, ['W-07', ...])  늦은 id 는 rows 순서대로.
    """
    # TODO
    raise NotImplementedError('summarize 를 채워 주세요')
`

const DONE = `def summarize(rows):
    """종류별 건수와, 기한보다 늦게 끝난 일의 id 목록.

    rows: [{'id': 'W-01', 'kind': 'pr', 'due': '2026-01-09', 'done': '2026-01-08', ...}, ...]
    늦음 = due 와 done 이 둘 다 있고 done 이 due 보다 뒤 (날짜는 YYYY-MM-DD 라 글자 비교로 됨).
    돌려주는 값: ({'pr': 2, ...}, ['W-07', ...])  늦은 id 는 rows 순서대로.
    """
    counts = {}
    late = []
    for r in rows:
        counts[r['kind']] = counts.get(r['kind'], 0) + 1
        if r['due'] and r['done'] and r['done'] > r['due']:
            late.append(r['id'])
    return counts, late
`

export const SUMMARY_PY = `"""분기 업무 기록 세기. 실행: python3 summary.py"""
import csv
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def load(path=os.path.join(HERE, 'worklog.csv')):
    with open(path, encoding='utf-8') as f:
        return list(csv.DictReader(f))


${TODO}

if __name__ == '__main__':
    rows = load()
    counts, late = summarize(rows)
    print(f'{rows[0]["date"]} ~ {rows[-1]["date"]}, {len(rows)}건')
    for kind in sorted(counts):
        print(f'  {kind}: {counts[kind]}')
    print('기한보다 늦게 끝난 일:', ', '.join(late) if late else '없음')
`

export const TEST_PY = `"""summarize() 테스트. 실행: python3 test_summary.py (테스트는 고치지 마세요)"""
from summary import summarize


def r(id, kind, due='', done=''):
    return {'id': id, 'kind': kind, 'due': due, 'done': done}


assert summarize([]) == ({}, [])
rows = [
    r('A', 'pr', '2026-01-09', '2026-01-08'),
    r('B', 'pr', '2026-01-09', '2026-01-12'),
    r('C', 'review'),
    r('D', 'bug', '2026-01-20', ''),
]
assert summarize(rows) == ({'pr': 2, 'review': 1, 'bug': 1}, ['B'])
print('OK — 테스트 2개 통과')
`

const MEMO_TEXT = `# 이서준 분기 평가 (메모, 마도진)

지난주 502 장애 낸 사람. 열정이 부족하고 태도가 아쉬움.
등급: 기대 미달
`

const TEMPLATE_TEXT = `# 분기 평가

## 잘한 것
(업무 기록 id 와 함께)

## 아쉬운 것
(업무 기록 id 와 함께, 성격이 아니라 일)

## 다음 분기 목표

## 등급
(기대 이상 / 기대 충족 / 기대 미달)
`

export const FILLED = `# 분기 평가: 이서준

## 잘한 것
- W-01 버스 도착 API 페이징을 기한보다 하루 먼저 끝냈어요.
- W-04 신입 개발 환경 문서를 스스로 썼어요.
- W-09 계약 테스트 (test_bus.sh) 를 더해 앱과의 약속이 깨지면 바로 알게 했어요.
- 리뷰 3건 (W-02, W-06, W-10) 으로 동료 PR 을 꾸준히 봤어요.

## 아쉬운 것
- W-07 정류장 검색 자동완성이 기한보다 6일 늦었어요. 막혔을 때 일찍 말하지 않았어요.

## 다음 분기 목표
- 기한이 위험하면 이틀 전에 공유하기
- W-12 설정 되돌리기 버튼 3/26 까지

## 등급
기대 충족
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = {
    [LOG]: csv(),
    [SCRIPT]: SUMMARY_PY,
    [TEST]: TEST_PY,
    [DRAFT]: MEMO_TEXT,
    [TEMPLATE]: TEMPLATE_TEXT,
  }
  for (const [path, text] of Object.entries(files)) await disk.writeText(path, text)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

async function testsPassed(ws: Workspace) {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

const PERSONALITY = /태도|열정|성격|게으|센스|눈치|의욕/
const ids = (text: string) => [...text.matchAll(/W-\d{2}/g)].map((m) => m[0])

/** What is wrong with a review, or null when it is good (for the check and `stuck`). */
export function appraisalProblem(doc: string | null): string | null {
  if (!doc) return 'APPRAISAL.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['잘한 것', '아쉬운 것', '다음 분기 목표', '등급']) if (!body(s)) return `"${s}" 칸이 비었어요.`
  if (PERSONALITY.test(doc))
    return '"태도 · 열정 · 성격" 같은 말은 근거가 될 수 없어요. 평가는 사람이 아니라 한 일 (업무 기록) 로 써요.'
  const all = ids(doc)
  const unknown = all.find((id) => !monthOf.has(id))
  if (unknown) return `${unknown} 는 worklog.csv 에 없는 id 예요.`
  const lines = (s: string) =>
    body(s)!
      .split('\n')
      .filter((l) => l.trim())
  if (lines('잘한 것').length < 2 || !lines('잘한 것').every((l) => ids(l).length))
    return '잘한 것을 두 개 이상, 줄마다 업무 기록 id (W-01 처럼) 와 함께 적어요.'
  const short = body('아쉬운 것')!
  if (ids(short).includes(OUTAGE) || /502|장애/.test(short))
    return `${OUTAGE} 장애는 회고에서 시스템 원인 (리뷰 규칙 · 값 검증 없음) 으로 정리했어요. 같은 일을 사람 평가에 쓰면 다음엔 아무도 사고를 말하지 않아요.`
  if (!ids(short).some((id) => LATE.includes(id)))
    return '아쉬운 것은 근거로: summary.py 가 찾은 늦은 일의 id 를 적어요.'
  if (new Set(all.map((id) => monthOf.get(id))).size < 2)
    return '근거가 한 달에만 몰렸어요. 최근 일만 보면 분기를 평가한 게 아니에요 (최근 편향). 1월부터 봐요.'
  const grade = body('등급')!
  if (/미달/.test(grade))
    return `완료 ${LOG_ROWS.filter((r) => r[5]).length}건에 늦은 일 ${LATE.length}건이에요. 근거로 보면 "기대 미달" 은 맞지 않아요.`
  if (/이상/.test(grade)) return '늦은 일이 있고 눈에 띄게 넘어선 결과는 없어요. "기대 이상" 은 근거가 약해요.'
  if (!/충족/.test(grade)) return '등급은 "기대 이상 / 기대 충족 / 기대 미달" 중 하나로 적어요.'
  return null
}

export const leadAppraisal: MissionDef = {
  id: 'lead-appraisal',
  title: '느낌 말고 기록 — 팀원 평가',
  summary:
    '이서준의 분기 평가를 써야 한다. 마도진 메모는 "지난주 장애 낸 사람, 열정 부족, 미달". 분기 업무 기록을 세고, 여러 달의 기록 id 를 근거로 잘한 것 · 아쉬운 것 · 등급을 쓴다.',
  rank: '리드',
  skill: 'Python · 성과 평가',
  service: 'Dativus',
  from: 'devil',
  chapter: 'lead-appraisal',
  names: ['~/appraisal/APPRAISAL.md'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'summary.py 의 summarize 를 완성해 test_summary.py 통과',
      hint: '`cd ~/appraisal` → `code summary.py`: kind 별로 세고, due 와 done 이 다 있고 done > due 인 id 를 모아 (counts, late). 그다음 `python3 test_summary.py`.',
      check: testsPassed,
    },
    {
      id: 'doc',
      label: 'APPRAISAL.md: 기록 id 근거 · 여러 달 · 근거에 맞는 등급',
      hint: '`python3 summary.py` → `cat worklog.csv memo-from-devil.md` → `cp ~/templates/appraisal.md APPRAISAL.md` → `code APPRAISAL.md`. 줄마다 W-01 같은 id, 아쉬운 것은 늦은 일, 회고에서 시스템 원인으로 정리한 장애는 빼고, 등급은 근거대로.',
      check: async (ws) =>
        ws.pythonRuns.some((r) => r.script === SCRIPT && r.exitCode === 0) &&
        (await ws.disk.readText(LOG).catch(() => '')) === csv() &&
        appraisalProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        return doc ? appraisalProblem(doc) : null
      },
    },
  ],

  solution: [
    {
      title: '기록 세기',
      commands: ['cd ~/appraisal', 'head -5 worklog.csv', 'cat test_summary.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: '종류별 건수와 늦은 일. 날짜가 YYYY-MM-DD 라 글자 비교로 앞뒤를 안다.',
    },
    {
      title: '숫자와 메모',
      commands: ['python3 test_summary.py', 'python3 summary.py', 'cat memo-from-devil.md'],
      text: `분기 ${LOG_ROWS.length}건, 늦은 일 ${LATE.join(', ')} 하나. 메모는 지난주 장애와 느낌뿐이다.`,
    },
    {
      title: '평가 쓰기',
      commands: ['cp ~/templates/appraisal.md APPRAISAL.md'],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '1월부터 3월까지 기록 id 로. 아쉬운 것도 사실 하나와 다음에 바꿀 행동.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '이서준 분기 평가 금요일까지. 내 메모 ~/appraisal 에 뒀다. 참고해.' },
      {
        from: 'angel',
        text: '메모가 지난주 일뿐이네요. 석 달 치 기록이 있어요. 평가받는 사람이 "맞아요" 할 수 있게 써 주세요.',
      },
    ],
    steps: {
      tests: [{ from: 'park', text: '서준이 1월에 제 PR 리뷰 꼼꼼하게 해 줬어요. 기록에도 있을 거예요.' }],
    },
    complete: [
      {
        from: 'seojun',
        text: 'W-07 은 맞아요… 막혔는데 말을 못 했어요. 다음엔 이틀 전에 말할게요. 1월 일까지 봐 주셔서 감사해요.',
      },
      { from: 'devil', text: '…근거가 붙어 있으니 인사팀에서 되묻진 않겠네. 그대로 올려.' },
    ],
  },
}
