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

/** One tap of a card, for the hidden cases of 환승 할인 정산. */
const ride = (card: string, at: number, day = '2026-12-04') => ({ card, at, day, fare: 1450 })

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
  {
    id: 'transfer-fares',
    title: '환승 할인 정산',
    summary: '교통카드 기록에서 환승을 가려 카드마다 낼 돈을 셈하고, 한도를 넘은 만큼 돌려주는 기능.',
    module: 'transfer_fares',
    template: `"""맑은 출근길 · 환승 할인 정산 (캡스톤)"""


def parse(line):
    """탑승 한 줄 'C1,2026-12-04 08:12,1450' → {'card': 'C1', 'at': 492, 'day': '2026-12-04', 'fare': 1450}.

    at 은 그날 0시부터 몇 분인지. 빈 줄, 칸이 3개가 아닌 줄, 요금이 숫자가 아닌 줄은 None.
    """
${TODO}


def totals(rows, window=30):
    """카드마다 낼 돈을 [카드, 금액] 목록으로 (카드 이름순).

    같은 카드가 같은 날 바로 앞 탑승에서 window 분 안에 (딱 window 분도) 다시 타면 환승이라 0원이다.
    환승한 탑승도 다음 환승의 "바로 앞 탑승" 이 된다. rows 는 시간 순서가 아닐 수 있다.
    """
${TODO}


def refunds(bills, cap):
    """totals 의 결과에서 cap 원을 넘은 카드와 넘은 금액을 [카드, 금액] 목록으로.

    많이 돌려줄 카드부터, 같으면 카드 이름순. 없으면 빈 목록.
    """
${TODO}
`,
    tests: `"""환승 할인 정산 테스트. 실행: python3 test_transfer_fares.py"""
from transfer_fares import parse, refunds, totals

first = parse('C1,2026-12-04 08:12,1450')
assert first == {'card': 'C1', 'at': 492, 'day': '2026-12-04', 'fare': 1450}
rows = [first, parse('C1,2026-12-04 08:35,1450'), parse('C1,2026-12-04 18:00,1450')]
assert totals(rows) == [['C1', 2900]]
assert refunds([['C1', 2900]], 2000) == [['C1', 900]]
print('OK')
`,
    readme: `# 캡스톤: 환승 할인 정산

\`capstone/transfer_fares.py\` 의 세 함수를 완성해 주세요. 설명(docstring)에 규칙이 있어요.

- \`parse(line)\` · \`totals(rows, window=30)\` · \`refunds(bills, cap)\`

## 심사
- 기능 60점: 숨겨진 테스트 케이스 (섞인 순서 · 이어지는 환승 · 날이 바뀌는 때 포함)
- 코드 품질 25점: 함수 설명, 줄 길이 100자 이하, TODO · print 남기지 않기, 테스트 추가
- 발표 15점: 내 설계를 설명하는 질문 3개

## 제출
브랜치(main 말고)에 커밋해서 push 한 뒤, 포털의 캡스톤 카드에서 제출해요. 가장 최근 push 가 심사돼요.
`,
    hidden: [
      {
        fn: 'parse',
        args: ['C1,2026-12-04 08:12,1450'],
        expected: { card: 'C1', at: 492, day: '2026-12-04', fare: 1450 },
      },
      {
        fn: 'parse',
        args: ['C22,2026-12-05 00:05,1250'],
        expected: { card: 'C22', at: 5, day: '2026-12-05', fare: 1250 },
      },
      { fn: 'parse', args: [''], expected: null },
      { fn: 'parse', args: ['C1,2026-12-04 08:12'], expected: null },
      { fn: 'parse', args: ['C1,2026-12-04 08:12,무료'], expected: null },
      { fn: 'totals', args: [[]], expected: [] },
      {
        fn: 'totals',
        args: [[ride('B', 500), ride('A', 480)]],
        expected: [
          ['A', 1450],
          ['B', 1450],
        ],
      },
      // 딱 30분은 환승, 31분은 새로 탄 것.
      { fn: 'totals', args: [[ride('A', 480), ride('A', 510)]], expected: [['A', 1450]] },
      { fn: 'totals', args: [[ride('A', 480), ride('A', 511)]], expected: [['A', 2900]] },
      // 환승이 이어진다: 480 → 505 → 530.
      { fn: 'totals', args: [[ride('A', 480), ride('A', 505), ride('A', 530)]], expected: [['A', 1450]] },
      // 섞인 순서.
      { fn: 'totals', args: [[ride('A', 530), ride('A', 480), ride('A', 505)]], expected: [['A', 1450]] },
      // 날이 바뀌면 환승이 아니다.
      { fn: 'totals', args: [[ride('A', 490), ride('A', 500, '2026-12-05')]], expected: [['A', 2900]] },
      { fn: 'totals', args: [[ride('A', 480), ride('A', 500)], 10], expected: [['A', 2900]] },
      {
        fn: 'refunds',
        args: [
          [
            ['A', 5000],
            ['B', 9000],
            ['C', 3000],
          ],
          4000,
        ],
        expected: [
          ['B', 5000],
          ['A', 1000],
        ],
      },
      {
        fn: 'refunds',
        args: [
          [
            ['B', 5000],
            ['A', 5000],
          ],
          4000,
        ],
        expected: [
          ['A', 1000],
          ['B', 1000],
        ],
      },
      { fn: 'refunds', args: [[['A', 4000]], 4000], expected: [] },
    ],
    reference: `"""맑은 출근길 · 환승 할인 정산 (캡스톤)"""


def parse(line):
    """탑승 한 줄을 dict 로. 형식이 틀리면 None."""
    parts = line.strip().split(',')
    if len(parts) != 3 or not parts[2].isdigit():
        return None
    day, clock = parts[1].split(' ')
    hour, minute = clock.split(':')
    return {'card': parts[0], 'at': int(hour) * 60 + int(minute), 'day': day, 'fare': int(parts[2])}


def totals(rows, window=30):
    """카드마다 낼 돈. 바로 앞 탑승에서 window 분 안이면 환승이라 0원."""
    bills, last = {}, {}
    for r in sorted(rows, key=lambda r: (r['day'], r['at'])):
        before = last.get(r['card'])
        transfer = before and before['day'] == r['day'] and r['at'] - before['at'] <= window
        bills[r['card']] = bills.get(r['card'], 0) + (0 if transfer else r['fare'])
        last[r['card']] = r
    return [[card, bills[card]] for card in sorted(bills)]


def refunds(bills, cap):
    """cap 원을 넘은 카드와 넘은 금액 (많은 것부터, 같으면 이름순)."""
    over = [[card, won - cap] for card, won in bills if won > cap]
    return sorted(over, key=lambda b: (-b[1], b[0]))
`,
    presentation: [
      {
        question: 'totals 에서 먼저 정렬한 까닭은 무엇인가요?',
        choices: [
          '정렬하면 합계가 더 정확해져서',
          '환승은 바로 앞 탑승과 견줘야 하는데, 기록이 시간 순서로 온다는 보장이 없어서',
          '카드 이름순으로 내보내야 해서',
        ],
        answer: 1,
        explain: '단말기마다 늦게 보내는 기록이 있어요. 순서를 믿는 코드는 섞여 들어온 날 조용히 틀려요.',
      },
      {
        question: '정류장 단말기가 같은 탑승을 두 번 보내면 지금 코드는 어떻게 되나요?',
        choices: [
          '두 번째는 0분 뒤의 환승으로 보여 0원이지만, 탑승 수를 세는 통계는 틀려진다',
          '오류가 나서 멈춘다',
          '요금을 두 번 받는다',
        ],
        answer: 0,
        explain:
          '돈은 우연히 맞아요. 우연에 기대지 말고, 탑승마다 고유 번호를 받아 겹친 것을 먼저 걷어 내는 게 좋아요.',
      },
      {
        question: '환승 시간 30분을 코드 안에 바로 적지 않고 window 로 받은 까닭은요?',
        choices: [
          '인자가 많을수록 좋은 함수라서',
          '실행이 빨라져서',
          '정책이 바뀌거나 밤에는 60분일 때 함수를 고치지 않고, 테스트에서도 짧은 값으로 확인할 수 있어서',
        ],
        answer: 2,
        explain: '바뀔 만한 숫자는 밖에서 받아요. 기본값이 있으니 평소에는 신경 쓰지 않아도 되고요.',
      },
    ],
  },
]

export const capstoneThemeById = Object.fromEntries(capstoneThemes.map((t) => [t.id, t])) as Record<
  string,
  CapstoneTheme
>
