import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { LOG_DIR, ensureServer } from '../terminal/server'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

export const TOOL_DIR = `${HOME}/tools/slow_report`
export const SCRIPT = `${TOOL_DIR}/slow_report.py`
export const TEST = `${TOOL_DIR}/test_slow_report.py`
export const LOG = `${LOG_DIR}/access-1205.log`
export const REPORT = `${HOME}/slow-endpoints.csv`

type Endpoint = [method: string, path: string, query: string, base: number, spread: number]

const USUAL: Endpoint[] = [
  ['GET', '/api/commute', '?station=강남', 40, 60],
  ['GET', '/api/me/reports', '', 90, 80],
  ['POST', '/api/reports', '', 600, 400],
  ['GET', '/api/bus/arrivals', '?station=판교', 1200, 900],
  ['GET', '/api/dust', '?region=서울', 70, 50],
]

/** The API that is slowest in this game, how slow, and what 악마 과장 makes of it. */
const slowest = () =>
  perDeal(
    {
      path: '/api/bus/arrivals',
      base: 1200,
      spread: 900,
      why: '외부 버스 API 호출',
      said: '버스 도착 API가 1등이네. 외부 API는 캐시 걸자.',
    },
    {
      path: '/api/me/reports',
      base: 1500,
      spread: 700,
      why: '제보 전체 조회',
      said: '내 제보 목록이 1등이네. 전부 한 번에 읽지 말고 나눠 주자.',
    },
    {
      path: '/api/dust',
      base: 1700,
      spread: 800,
      why: '외부 미세먼지 API 호출',
      said: '미세먼지 API가 1등이네. 한 시간에 한 번 바뀌는 값이야. 캐시 걸자.',
    },
    {
      path: '/api/commute',
      base: 1350,
      spread: 950,
      why: '출근길 계산',
      said: '출근길 API가 1등이네. 사람들이 제일 많이 여는 화면이야. 거기부터 고치자.',
    },
  )

const endpoints = (): Endpoint[] =>
  USUAL.map(([method, path, query, base, spread]) => {
    const slow = slowest()
    if (path === slow.path) return [method, path, query, slow.base, slow.spread]
    // The bus API is quick in the games where another one is the slowest.
    return [method, path, query, path === '/api/bus/arrivals' ? 260 : base + perDeal(0, 13, 21, 8), spread]
  })

/** Today's access log: requests with their response times, and some lines that are not requests. */
export function accessLog(): string {
  const lines: string[] = []
  const calls = endpoints()
  for (let i = 0; i < perDeal(120, 140, 110, 155); i++) {
    const t = `2026-12-05 ${String(8 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:${String((i * 17) % 60).padStart(2, '0')}`
    if (i % 9 === 4) {
      lines.push(`${t} WARN  BusApiClient - slow response ${2000 + ((i * 31) % 900)}ms (station=판교)`)
      continue
    }
    const [method, path, query, base, spread] = calls[(i * 7) % calls.length]!
    const ms = base + ((i * 37) % spread)
    const status = method === 'POST' ? 201 : 200
    lines.push(`${t} INFO  ApiController - ${method} ${path}${query} ${status} (${ms}ms)`)
  }
  return lines.join('\n') + '\n'
}

export interface ReportRow {
  path: string
  count: number
  avg: number
  max: number
}

/** The report the finished script prints: per path, slowest average first. */
export function expectedReport(): ReportRow[] {
  const times = new Map<string, number[]>()
  for (const line of accessLog().split('\n')) {
    const m = line.match(/(GET|POST|PUT|DELETE) (\S+) \d{3} \((\d+)ms\)/)
    if (!m) continue
    const path = m[2]!.split('?')[0]!
    times.set(path, [...(times.get(path) ?? []), Number(m[3])])
  }
  return [...times]
    .map(([path, ms]) => ({
      path,
      count: ms.length,
      avg: ms.reduce((a, b) => a + b, 0) / ms.length,
      max: Math.max(...ms),
    }))
    .sort((a, b) => b.avg - a.avg)
}

const TODO = `    # TODO: 여기를 채우세요
    raise NotImplementedError('parse_line 을 아직 안 만들었어요')
`

const DONE = `    m = re.search(r'(GET|POST|PUT|DELETE) (\\S+) \\d{3} \\((\\d+)ms\\)', line)
    if m is None:
        return None
    path = m.group(2).split('?')[0]
    return path, int(m.group(3))
`

export const SCRIPT_PY = `"""접속 로그에서 API별 응답 시간을 모아, 평균이 느린 순서로 CSV를 출력한다.

사용법: python3 slow_report.py <로그 파일>
"""
import re  # 정규식: 글자 패턴 찾기
import sys
from collections import defaultdict


def parse_line(line):
    """로그 한 줄 → (경로, 응답 시간 ms). 요청 줄이 아니면 None.

    예) '2026-12-05 08:00:13 INFO  ApiController - GET /api/commute?station=강남 200 (53ms)'
        → ('/api/commute', 53)
    물음표(?) 뒤의 검색 조건은 떼어 낸다.
    """
${TODO}

def summarize(lines):
    times = defaultdict(list)
    for line in lines:
        parsed = parse_line(line)
        if parsed is None:
            continue
        path, ms = parsed
        times[path].append(ms)
    rows = []
    for path, ms_list in times.items():
        rows.append((path, len(ms_list), round(sum(ms_list) / len(ms_list)), max(ms_list)))
    rows.sort(key=lambda r: r[2], reverse=True)
    return rows


def main():
    if len(sys.argv) < 2:
        print('사용법: python3 slow_report.py <로그 파일>', file=sys.stderr)
        sys.exit(2)
    with open(sys.argv[1], encoding='utf-8') as f:
        rows = summarize(f)
    print('path,count,avg_ms,max_ms')
    for row in rows:
        print(','.join(str(v) for v in row))


if __name__ == '__main__':
    main()
`

export const TEST_PY = `"""parse_line 테스트. 실행: python3 test_slow_report.py"""
from slow_report import parse_line


def check(line, expected):
    got = parse_line(line)
    assert got == expected, f'parse_line({line!r})\\n  기대: {expected!r}\\n  결과: {got!r}'


check('2026-12-05 08:00:13 INFO  ApiController - GET /api/commute?station=강남 200 (53ms)', ('/api/commute', 53))
check('2026-12-05 08:01:02 INFO  ApiController - POST /api/reports 201 (812ms)', ('/api/reports', 812))
check('2026-12-05 08:02:40 INFO  ApiController - GET /api/me/reports 200 (4012ms)', ('/api/me/reports', 4012))
check('2026-12-05 08:03:11 WARN  BusApiClient - slow response 2890ms (station=판교)', None)
check('', None)
print('OK: parse_line 테스트 5개 모두 통과')
`

async function prepare(disk: Disk) {
  await ensureServer(disk)
  await disk.mkdirp(TOOL_DIR)
  if (!(await disk.exists(LOG))) await disk.writeText(LOG, accessLog())
  if (!(await disk.exists(SCRIPT))) await disk.writeText(SCRIPT, SCRIPT_PY)
  if (!(await disk.exists(TEST))) await disk.writeText(TEST, TEST_PY)
}

/** The tests were run (unchanged) and passed. */
async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  return (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
}

async function reportOk(ws: Workspace): Promise<boolean> {
  let text: string
  try {
    text = await ws.disk.readText(REPORT)
  } catch {
    return false
  }
  const lines = text.trim().split('\n')
  const want = expectedReport()
  if (lines[0]?.trim() !== 'path,count,avg_ms,max_ms' || lines.length !== want.length + 1) return false
  return want.every((w, i) => {
    const [path, count, avg, max] = lines[i + 1]!.split(',')
    return path === w.path && Number(count) === w.count && Math.abs(Number(avg) - w.avg) <= 1 && Number(max) === w.max
  })
}

export const slowReport: MissionDef = dealtMission(() => ({
  id: 'slow-endpoint-report',
  title: '느린 API 순위 리포트 만들기 (Python)',
  summary: '반쯤 만든 파이썬 도구의 빈 함수를 채워 테스트를 통과시키고, 오늘 로그로 느린 API 순위를 뽑는다.',
  rank: '미들',
  skill: 'Python · Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'python-text',
  names: ['~/slow-endpoints.csv'],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'parse_line 을 채워 test_slow_report.py 통과시키기',
      hint: "`cd ~/tools/slow_report` → `code slow_report.py` 로 TODO 를 채우고 `python3 test_slow_report.py`. `re.search(r'(GET|POST) (\\S+) \\d{3} \\((\\d+)ms\\)', line)` 처럼 괄호로 필요한 부분만 뽑아요. 테스트 파일은 고치면 안 돼요.",
      check: testsPassed,
    },
    {
      id: 'report',
      label: '오늘 로그로 리포트를 뽑아 ~/slow-endpoints.csv 로 저장',
      hint: '`python3 slow_report.py /var/log/commute-api/access-1205.log > ~/slow-endpoints.csv` — print 한 내용이 그대로 파일로 가요.',
      check: reportOk,
    },
  ],

  solution: [
    {
      title: '먼저 테스트부터',
      commands: ['cd ~/tools/slow_report', 'cat test_slow_report.py', 'python3 test_slow_report.py'],
      edit: { file: SCRIPT, find: TODO, replace: DONE },
      text: 'NotImplementedError 로 실패한다. 테스트가 "무엇을 만들어야 하는지"를 알려 준다: 요청 줄이면 (경로, ms), 아니면 None. 정규식의 괄호 그룹으로 메서드 · 경로 · 시간을 뽑고, 경로는 ? 앞까지만.',
    },
    {
      title: '테스트 통과 확인',
      commands: ['python3 test_slow_report.py'],
      text: '"OK" 가 나오면 parse_line 이 약속대로 동작한다. 테스트를 고쳐서 통과시키는 건 반칙.',
    },
    {
      title: '리포트 뽑기',
      commands: [
        'python3 slow_report.py /var/log/commute-api/access-1205.log > ~/slow-endpoints.csv',
        'cat ~/slow-endpoints.csv',
      ],
      text: `맨 위가 가장 느린 API — ${slowest().path} (${slowest().why}). 파이썬이 print 한 것도 셸의 \`>\` 로 파일에 저장할 수 있다.`,
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '매주 "어떤 API가 느린지" 손으로 세고 있더라. 그만해. ~/tools/slow_report 에 반쯤 만든 도구 있어. 빈 함수 채우고, 오늘 로그(/var/log/commute-api/access-1205.log)로 순위 뽑아서 ~/slow-endpoints.csv 로 줘.',
      },
      {
        from: 'angel',
        text: '테스트 파일(test_slow_report.py)이 같이 있어요. 먼저 돌려 보면 뭘 만들어야 하는지 알려 줄 거예요. 테스트를 통과시키는 게 목표예요',
      },
    ],
    steps: {
      tests: [{ from: 'angel', text: '테스트 통과! 이제 진짜 로그로 돌려서 파일로 저장해요.' }],
    },
    complete: [
      { from: 'devil', text: `${slowest().said} 다음 회의 안건이다.` },
      { from: 'angel', text: '반복되는 일을 코드로 바꾸는 것, 그게 미들의 힘이에요' },
    ],
  },
}))
