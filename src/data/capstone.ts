/**
 * The capstone project contest: over a few days, build a small Python feature from a starter kit,
 * push it, then present it. Judged on function (hidden cases), code quality and the presentation.
 */

export interface CapstoneCase {
  /** Function in the module to call. */
  fn: string
  args: unknown[]
  /** Compared as JSON (tuples count as lists). */
  expected: unknown
}

export interface PresentationQuestion {
  question: string
  choices: string[]
  answer: number
  explain: string
}

export interface CapstoneTheme {
  id: string
  title: string
  summary: string
  /** Python module name; the kit puts it at capstone/<module>.py. */
  module: string
  /** The starter module, with TODO bodies. */
  template: string
  /** The starter tests the player is expected to add to. */
  tests: string
  readme: string
  /** Graded only (never shown). */
  hidden: CapstoneCase[]
  /** A correct module: tests make sure it scores full marks on function. */
  reference: string
  presentation: PresentationQuestion[]
}

const TODO = `    # TODO
    raise NotImplementedError`

export const capstoneThemes: CapstoneTheme[] = [
  {
    id: 'departure',
    title: '출근 출발 알림',
    summary: '도착해야 할 시각과 이동 시간으로 출발 시각을 알려 주고, 날씨에 맞는 준비물을 챙겨 주는 기능.',
    module: 'departure',
    template: `"""맑은 출근길 · 출근 출발 알림 (캡스톤)"""


def leave_time(arrive_by, travel_min, buffer_min=5):
    """도착 시각('HH:MM')에서 이동 시간과 여유 시간을 빼 출발 시각('HH:MM')을 돌려준다.

    예) leave_time('09:00', 35) → '08:20'
    자정 앞으로 넘어가면 전날 시각이다: leave_time('00:10', 30) → '23:35'
    """
${TODO}


def advice(pm10, rain):
    """미세먼지(PM10)와 비 여부로 챙길 것 목록을 돌려준다 (아래 순서대로).

    - pm10 81 이상: '마스크'
    - pm10 151 이상: '마스크' 다음에 '실외 이동 줄이기'
    - 비가 오면: '우산'
    해당 없으면 빈 목록.
    """
${TODO}
`,
    tests: `"""출근 출발 알림 테스트. 실행: python3 test_departure.py"""
from departure import advice, leave_time

assert leave_time('09:00', 35) == '08:20'
assert advice(30, False) == []
assert advice(90, True) == ['마스크', '우산']
print('OK')
`,
    readme: `# 캡스톤: 출근 출발 알림

\`capstone/departure.py\` 의 두 함수를 완성해 주세요. 설명(docstring)에 규칙이 있어요.

- \`leave_time(arrive_by, travel_min, buffer_min=5)\`
- \`advice(pm10, rain)\`

## 심사
- 기능 60점: 숨겨진 테스트 케이스 (경계값 포함)
- 코드 품질 25점: 함수 설명, 줄 길이 100자 이하, TODO · print 남기지 않기, 테스트 추가
- 발표 15점: 내 설계를 설명하는 질문 3개

## 제출
브랜치(main 말고)에 커밋해서 push 한 뒤, 포털의 캡스톤 카드에서 제출해요. 가장 최근 push 가 심사돼요.
`,
    hidden: [
      { fn: 'leave_time', args: ['09:00', 35], expected: '08:20' },
      { fn: 'leave_time', args: ['09:00', 35, 0], expected: '08:25' },
      { fn: 'leave_time', args: ['08:05', 0, 5], expected: '08:00' },
      { fn: 'leave_time', args: ['10:00', 60, 15], expected: '08:45' },
      { fn: 'leave_time', args: ['00:10', 30], expected: '23:35' },
      { fn: 'leave_time', args: ['07:30', 125, 5], expected: '05:20' },
      { fn: 'advice', args: [30, false], expected: [] },
      { fn: 'advice', args: [80, false], expected: [] },
      { fn: 'advice', args: [81, false], expected: ['마스크'] },
      { fn: 'advice', args: [150, true], expected: ['마스크', '우산'] },
      { fn: 'advice', args: [151, false], expected: ['마스크', '실외 이동 줄이기'] },
      { fn: 'advice', args: [200, true], expected: ['마스크', '실외 이동 줄이기', '우산'] },
      { fn: 'advice', args: [0, true], expected: ['우산'] },
    ],
    reference: `"""맑은 출근길 · 출근 출발 알림 (캡스톤)"""


def leave_time(arrive_by, travel_min, buffer_min=5):
    """도착 시각에서 이동 · 여유 시간을 빼 출발 시각('HH:MM')을 돌려준다."""
    hours, minutes = map(int, arrive_by.split(':'))
    total = (hours * 60 + minutes - travel_min - buffer_min) % (24 * 60)
    return f'{total // 60:02d}:{total % 60:02d}'


def advice(pm10, rain):
    """미세먼지와 비 여부로 챙길 것 목록을 돌려준다."""
    items = []
    if pm10 >= 81:
        items.append('마스크')
    if pm10 >= 151:
        items.append('실외 이동 줄이기')
    if rain:
        items.append('우산')
    return items
`,
    presentation: [
      {
        question: "leave_time('00:10', 30) 이 '23:35' 가 되게 한 방법은?",
        choices: [
          '분으로 바꿔 계산한 뒤 하루(1440분)로 나눈 나머지를 쓴다',
          '음수가 나오면 0으로 바꾼다',
          '시와 분을 따로 빼고 음수면 무시한다',
          '그런 경우는 없다고 가정한다',
        ],
        answer: 0,
        explain: '시각은 하루를 도는 값이라 % 1440 으로 감싸면 자정 앞뒤가 자연스럽게 이어져요.',
      },
      {
        question: 'advice 의 81, 151 같은 기준값을 어떻게 다루는 게 좋을까?',
        choices: [
          '코드 곳곳에 숫자를 그대로 쓴다',
          '이름 있는 상수로 빼서 한 곳에서 바꿀 수 있게 한다',
          '사용자에게 매번 물어본다',
          '랜덤으로 정한다',
        ],
        answer: 1,
        explain: '기준은 바뀌어요(환경부 기준 개정 등). 상수로 이름을 붙이면 읽기 쉽고 고치기 쉬워요.',
      },
      {
        question: '숨겨진 테스트에서 떨어지지 않으려면 무엇을 테스트에 더해야 할까?',
        choices: [
          '이미 있는 테스트를 지운다',
          '경계값: 80과 81, 150과 151, 자정 넘어가기, 여유 시간 0',
          '아무 값이나 많이',
          '테스트는 필요 없다',
        ],
        answer: 1,
        explain: '버그는 경계에 숨어요. "딱 기준값" 과 "기준 바로 아래" 를 둘 다 확인해요.',
      },
    ],
  },
  {
    id: 'station-report',
    title: '역별 혼잡 제보 요약',
    summary: '제보 로그를 읽어 가장 혼잡한 역과 가장 붐비는 시간대를 뽑는 기능.',
    module: 'station_report',
    template: `"""맑은 출근길 · 역별 혼잡 제보 요약 (캡스톤)"""


def parse(line):
    """제보 한 줄 '2026-12-04 08:12,강남,혼잡' → {'hour': 8, 'station': '강남', 'level': '혼잡'}.

    빈 줄이나 칸이 3개가 아닌 줄은 None.
    """
${TODO}


def busiest(rows, n):
    """parse 한 결과 목록에서 level 이 '혼잡' 인 제보가 많은 역 이름을 n개 돌려준다.

    많은 순서, 같으면 역 이름 가나다순. 제보가 없으면 빈 목록.
    """
${TODO}


def peak_hour(rows):
    """제보(level 상관없이)가 가장 많은 시(hour). 같으면 이른 시각. 제보가 없으면 None."""
${TODO}
`,
    tests: `"""역별 혼잡 제보 요약 테스트. 실행: python3 test_station_report.py"""
from station_report import busiest, parse, peak_hour

assert parse('2026-12-04 08:12,강남,혼잡') == {'hour': 8, 'station': '강남', 'level': '혼잡'}
rows = [parse('2026-12-04 08:12,강남,혼잡'), parse('2026-12-04 08:40,잠실,보통')]
assert busiest(rows, 1) == ['강남']
assert peak_hour(rows) == 8
print('OK')
`,
    readme: `# 캡스톤: 역별 혼잡 제보 요약

\`capstone/station_report.py\` 의 세 함수를 완성해 주세요. 설명(docstring)에 규칙이 있어요.

- \`parse(line)\` · \`busiest(rows, n)\` · \`peak_hour(rows)\`

## 심사
- 기능 60점: 숨겨진 테스트 케이스 (이상한 줄 · 동점 포함)
- 코드 품질 25점: 함수 설명, 줄 길이 100자 이하, TODO · print 남기지 않기, 테스트 추가
- 발표 15점: 내 설계를 설명하는 질문 3개

## 제출
브랜치(main 말고)에 커밋해서 push 한 뒤, 포털의 캡스톤 카드에서 제출해요. 가장 최근 push 가 심사돼요.
`,
    hidden: [
      { fn: 'parse', args: ['2026-12-04 08:12,강남,혼잡'], expected: { hour: 8, station: '강남', level: '혼잡' } },
      { fn: 'parse', args: ['2026-12-04 18:59,판교,보통'], expected: { hour: 18, station: '판교', level: '보통' } },
      { fn: 'parse', args: [''], expected: null },
      { fn: 'parse', args: ['2026-12-04 08:12,강남'], expected: null },
      { fn: 'parse', args: ['2026-12-04 08:12,강남,혼잡,추가'], expected: null },
      {
        fn: 'busiest',
        args: [
          [
            { hour: 8, station: '잠실', level: '혼잡' },
            { hour: 8, station: '강남', level: '혼잡' },
            { hour: 9, station: '강남', level: '혼잡' },
            { hour: 9, station: '판교', level: '보통' },
            { hour: 9, station: '판교', level: '보통' },
          ],
          2,
        ],
        expected: ['강남', '잠실'],
      },
      {
        fn: 'busiest',
        args: [
          [
            { hour: 8, station: '잠실', level: '혼잡' },
            { hour: 8, station: '강남', level: '혼잡' },
          ],
          5,
        ],
        expected: ['강남', '잠실'],
      },
      { fn: 'busiest', args: [[], 3], expected: [] },
      {
        fn: 'busiest',
        args: [[{ hour: 7, station: '여의도', level: '보통' }], 1],
        expected: [],
      },
      {
        fn: 'peak_hour',
        args: [
          [
            { hour: 9, station: '강남', level: '보통' },
            { hour: 8, station: '잠실', level: '혼잡' },
            { hour: 9, station: '판교', level: '혼잡' },
          ],
        ],
        expected: 9,
      },
      {
        fn: 'peak_hour',
        args: [
          [
            { hour: 9, station: '강남', level: '보통' },
            { hour: 7, station: '잠실', level: '혼잡' },
          ],
        ],
        expected: 7,
      },
      { fn: 'peak_hour', args: [[]], expected: null },
    ],
    reference: `"""맑은 출근길 · 역별 혼잡 제보 요약 (캡스톤)"""
from collections import Counter


def parse(line):
    """제보 한 줄을 dict 로. 형식이 틀리면 None."""
    parts = line.strip().split(',')
    if len(parts) != 3:
        return None
    when, station, level = parts
    return {'hour': int(when.split(' ')[1].split(':')[0]), 'station': station, 'level': level}


def busiest(rows, n):
    """'혼잡' 제보가 많은 역 n개 (같으면 이름순)."""
    counts = Counter(r['station'] for r in rows if r['level'] == '혼잡')
    return [name for name, _ in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]]


def peak_hour(rows):
    """제보가 가장 많은 시 (같으면 이른 시각)."""
    counts = Counter(r['hour'] for r in rows)
    if not counts:
        return None
    return min(counts, key=lambda h: (-counts[h], h))
`,
    presentation: [
      {
        question: 'busiest 에서 "많은 순, 같으면 이름순" 정렬을 한 번에 하는 방법은?',
        choices: [
          '정렬 키를 (-개수, 이름) 튜플로 준다',
          '이름순으로 정렬하고 끝',
          '개수순으로 정렬하고 끝',
          '두 번 섞는다',
        ],
        answer: 0,
        explain: '튜플은 앞 칸부터 비교돼요. 개수에 - 를 붙이면 큰 수가 먼저, 같으면 이름이 비교돼요.',
      },
      {
        question: 'parse 가 이상한 줄에 None 을 돌려주게 한 이유는?',
        choices: [
          '에러로 프로그램 전체를 멈추려고',
          '나쁜 줄 하나 때문에 전체 요약이 죽지 않게, 호출하는 쪽이 걸러낼 수 있게',
          '속도가 빨라서',
          '이유 없음',
        ],
        answer: 1,
        explain: '입력은 항상 더러워요. 한 줄의 문제를 전체 장애로 키우지 않는 게 핵심이에요.',
      },
      {
        question: '제보 수를 셀 때 쓴 도구로 가장 알맞은 것은?',
        choices: ['collections.Counter', '중첩 for 문으로 매번 전체를 다시 세기', '정규식', 'time.sleep'],
        answer: 0,
        explain: 'Counter 는 "몇 번 나왔나" 를 한 번에 세 줘요. 읽기도 쉽고 빨라요.',
      },
    ],
  },
]

export const capstoneThemeById = Object.fromEntries(capstoneThemes.map((t) => [t.id, t])) as Record<
  string,
  CapstoneTheme
>
