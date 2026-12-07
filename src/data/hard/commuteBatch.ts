import { rand } from '../bank/kit'
import type { HardMission } from './types'

/**
 * Mid · Python: the nightly commute batch prints nonsense. Three modules each have a bug their
 * tests catch; fix them one by one, run the batch for the real report, and ship it with a tag.
 */
const r = rand(5150)
const LINES = ['2호선', '1호선', '5호선', '신분당선']
interface Ride {
  id: string
  line: string
  minutes: number
}
const raw: Ride[] = []
for (let i = 0; i < 30; i++) raw.push({ id: `R${String(101 + i)}`, line: r.pick(LINES), minutes: 5 + r.int(0, 70) })
// Bad rows the cleaner must drop: a zero, a negative, a three-hour-plus glitch, and two repeats.
raw.splice(4, 0, { id: 'R900', line: '2호선', minutes: 0 })
raw.splice(11, 0, { id: 'R901', line: '1호선', minutes: -7 })
raw.splice(19, 0, { id: 'R902', line: '5호선', minutes: 240 })
raw.splice(23, 0, { ...raw[2]!, minutes: raw[2]!.minutes + 3 })
raw.splice(27, 0, { ...raw[9]! })

const kept: Ride[] = []
const seen = new Set<string>()
for (const x of raw) {
  if (x.minutes < 1 || x.minutes > 180 || seen.has(x.id)) continue
  seen.add(x.id)
  kept.push(x)
}
const byLine = new Map<string, Ride[]>()
for (const x of kept) byLine.set(x.line, [...(byLine.get(x.line) ?? []), x])
const REPORT =
  'line,rides,total,longest\n' +
  [...byLine.keys()]
    .sort()
    .map((l) => {
      const xs = byLine.get(l)!
      return `${l},${xs.length},${xs.reduce((a, b) => a + b.minutes, 0)},${Math.max(...xs.map((x) => x.minutes))}`
    })
    .join('\n') +
  '\n'

const DATA = `"""어젯밤 통근 기록 (id,노선,분)."""
RIDES = """${raw.map((x) => `${x.id},${x.line},${x.minutes}`).join('\n')}
"""
`

const PARSE_BUG = `    ride_id, line_name, minutes = line.strip().split(';')
    return {'id': ride_id, 'line': line_name, 'minutes': minutes}`
const PARSE_FIX = `    ride_id, line_name, minutes = line.strip().split(',')
    return {'id': ride_id, 'line': line_name, 'minutes': int(minutes)}`
const PARSE = `def parse_line(line):
    """'R101,2호선,23' -> {'id': 'R101', 'line': '2호선', 'minutes': 23}"""
${PARSE_BUG}
`

const CLEAN_BUG = `    out = []
    for r in rides:
        if r['minutes'] < 0:
            continue
        out.append(r)
    return out`
const CLEAN_FIX = `    out = []
    seen = set()
    for r in rides:
        if not 1 <= r['minutes'] <= 180 or r['id'] in seen:
            continue
        seen.add(r['id'])
        out.append(r)
    return out`
const CLEAN = `def clean(rides):
    """분이 1~180 인 기록만, 같은 id 는 처음 것만 남긴다."""
${CLEAN_BUG}
`

const AGG_BUG = `        a['total'] = r['minutes']
        a['longest'] = min(a['longest'], r['minutes'])`
const AGG_FIX = `        a['total'] += r['minutes']
        a['longest'] = max(a['longest'], r['minutes'])`
const AGG = `def aggregate(rides):
    """노선별 {'rides': 건수, 'total': 분 합, 'longest': 가장 긴 분} 을 노선 이름 순으로."""
    result = {}
    for r in rides:
        a = result.setdefault(r['line'], {'rides': 0, 'total': 0, 'longest': 0})
        a['rides'] += 1
${AGG_BUG}
    return dict(sorted(result.items()))
`

const RUN = `"""밤마다 도는 통근 배치. 실행: python3 run.py"""
from aggregate import aggregate
from clean import clean
from data import RIDES
from parse import parse_line

rides = clean([parse_line(l) for l in RIDES.strip().split('\\n')])
print('line,rides,total,longest')
for line, a in aggregate(rides).items():
    print(f"{line},{a['rides']},{a['total']},{a['longest']}")
`

const TEST_PARSE = `"""parse.py 테스트. 실행: python3 test_parse.py (테스트는 고치지 마세요)"""
from parse import parse_line

assert parse_line('R101,2호선,23\\n') == {'id': 'R101', 'line': '2호선', 'minutes': 23}, '쉼표로 나누고 분은 숫자로'
assert parse_line('R7,신분당선,5') == {'id': 'R7', 'line': '신분당선', 'minutes': 5}
print('OK — parse')
`
const TEST_CLEAN = `"""clean.py 테스트. 실행: python3 test_clean.py (테스트는 고치지 마세요)"""
from clean import clean

r = lambda i, m: {'id': i, 'line': '2호선', 'minutes': m}
got = clean([r('a', 10), r('b', 0), r('c', -3), r('d', 181), r('a', 12), r('e', 180), r('f', 1)])
assert [x['id'] for x in got] == ['a', 'e', 'f'], '1~180 분만, 같은 id 는 처음 것만'
assert got[0]['minutes'] == 10
print('OK — clean')
`
const TEST_AGG = `"""aggregate.py 테스트. 실행: python3 test_aggregate.py (테스트는 고치지 마세요)"""
from aggregate import aggregate

r = lambda line, m: {'id': 'x', 'line': line, 'minutes': m}
got = aggregate([r('2호선', 10), r('1호선', 4), r('2호선', 30), r('2호선', 20)])
assert list(got) == ['1호선', '2호선'], '노선 이름 순'
assert got['2호선'] == {'rides': 3, 'total': 60, 'longest': 30}, '합은 더하고, 가장 긴 건 max'
assert got['1호선'] == {'rides': 1, 'total': 4, 'longest': 4}
print('OK — aggregate')
`

const FILES = {
  'data.py': DATA,
  'parse.py': PARSE,
  'clean.py': CLEAN,
  'aggregate.py': AGG,
  'run.py': RUN,
  'test_parse.py': TEST_PARSE,
  'test_clean.py': TEST_CLEAN,
  'test_aggregate.py': TEST_AGG,
}
const BRANCH = 'fix/commute-batch'
const TAG = 'v1.4.1'
const fixed = {
  'parse.py': PARSE.replace(PARSE_BUG, PARSE_FIX),
  'clean.py': CLEAN.replace(CLEAN_BUG, CLEAN_FIX),
  'aggregate.py': AGG.replace(AGG_BUG, AGG_FIX),
}
const onRef = (ref: string) => Object.entries(fixed).map(([file, equals]) => ({ git: { ref, file, equals } }))

export const commuteBatch: HardMission = {
  id: 'commute-batch',
  title: '밤새 돈 통근 배치가 엉터리 숫자를 냈다',
  rank: 'mid',
  stack: 'python',
  minMastery: 30,
  from: 'haneul',
  brief:
    '오… 이번 건 진짜 안 좋아요. 맑은 출근길 노선별 통근 리포트가 엉망이에요. 배치는 parse → clean → aggregate 세 모듈로 돌고, 모듈마다 테스트가 있어요(테스트는 고치지 마세요). 하나씩 고치고, 진짜 리포트를 뽑고, 브랜치로 올려 main 에 태그까지 달아 주세요.',
  files: FILES,
  setup: [{ git: { commits: [{ message: 'feat: 통근 리포트 배치', files: FILES }] } }],
  steps: [
    {
      label: 'test_parse.py 통과',
      check: [{ pythonPass: 'test_parse.py' }],
      solve: [{ edit: { file: 'parse.py', find: PARSE_BUG, replace: PARSE_FIX } }, { sh: 'python3 test_parse.py' }],
    },
    {
      label: 'test_clean.py 통과',
      check: [{ pythonPass: 'test_clean.py' }],
      solve: [{ edit: { file: 'clean.py', find: CLEAN_BUG, replace: CLEAN_FIX } }, { sh: 'python3 test_clean.py' }],
    },
    {
      label: 'test_aggregate.py 통과',
      check: [{ pythonPass: 'test_aggregate.py' }],
      solve: [{ edit: { file: 'aggregate.py', find: AGG_BUG, replace: AGG_FIX } }, { sh: 'python3 test_aggregate.py' }],
    },
    {
      label: 'run.py 결과를 report.csv 로',
      check: [{ file: 'report.csv', equals: REPORT }],
      solve: [{ sh: 'python3 run.py > report.csv' }],
    },
    {
      label: `세 모듈 수정을 ${BRANCH} 브랜치에 커밋`,
      check: onRef(BRANCH),
      solve: [
        { sh: `git switch -c ${BRANCH}` },
        { sh: 'git add parse.py clean.py aggregate.py' },
        { sh: 'git commit -m "fix: 통근 배치 파싱 · 정제 · 집계 버그"' },
      ],
    },
    {
      label: 'main 에 머지',
      check: onRef('main'),
      solve: [{ sh: 'git switch main' }, { sh: `git merge ${BRANCH}` }],
    },
    {
      label: `main 에 ${TAG} 태그`,
      check: Object.entries(fixed).map(([file, equals]) => ({ git: { ref: TAG, file, equals } })),
      solve: [{ sh: `git tag ${TAG}` }],
    },
  ],
  prize: 1_200_000,
  mastery: 10,
  badge: '배치 수리공',
  done: '테스트가 왜 있는지 보여 준 셈이에요. 셋 다 한 줄짜리 버그였는데, 리포트 전체를 틀리게 만들었죠.',
}
