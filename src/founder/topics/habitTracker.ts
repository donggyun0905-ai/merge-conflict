import type { PyTopic } from '../types'

const TODO = `    # TODO
    raise NotImplementedError`

const reference = `"""습관 트래커: 연속 일수와 주간 리포트."""
from datetime import date, timedelta


def _days(days):
    """'YYYY-MM-DD' 목록을 날짜 집합으로. 형식이 틀리면 ValueError."""
    out = set()
    for d in days:
        if not isinstance(d, str) or len(d) != 10:
            raise ValueError(f'날짜 형식이 아니에요: {d!r}')
        out.add(date.fromisoformat(d))
    return out


def current_streak(days, today):
    """오늘(오늘 안 했으면 어제)부터 거꾸로 이어서 한 날 수."""
    done = _days(days)
    day = _days([today]).pop()
    if day not in done:
        day -= timedelta(days=1)
    count = 0
    while day in done:
        count += 1
        day -= timedelta(days=1)
    return count


def longest_streak(days):
    """기록 전체에서 가장 길게 이어진 날 수."""
    done = sorted(_days(days))
    best = run = 0
    prev = None
    for d in done:
        run = run + 1 if prev is not None and d - prev == timedelta(days=1) else 1
        best = max(best, run)
        prev = d
    return best


def weekly_report(log, week_start):
    """주 시작일부터 7일 동안 습관마다 한 날 수와 달성률(%). 달성률 높은 순, 같으면 이름 순."""
    start = _days([week_start]).pop()
    week = {start + timedelta(days=i) for i in range(7)}
    rows = []
    for habit, days in log.items():
        done = len(_days(days) & week)
        rows.append({'habit': habit, 'done': done, 'rate': round(100 * done / 7)})
    return sorted(rows, key=lambda r: (-r['rate'], r['habit']))
`

export const habitTracker: PyTopic = {
  id: 'habit-tracker',
  lang: 'python',
  title: '생활 코치 습관 트래커',
  summary: '습관 기록으로 지금 이어 가는 날 수 · 최장 기록 · 주간 달성률 리포트를 내주는 라이브러리.',
  like: 'Life Coach',
  tag: '습관트래커',
  module: 'habits',
  codeFile: 'habits.py',
  testsFile: 'test_habits.py',
  readme: '# 생활 코치 습관 트래커\n',
  spec: `# SPEC: 생활 코치 습관 트래커

\`habits.py\` 에 아래 세 함수를 만들어요. 이름과 인자는 바꾸지 마세요(채점이 이 이름으로 불러요).

- 날짜는 모두 \`'YYYY-MM-DD'\` 문자열이에요. 형식이 틀리거나 없는 날짜(\`'2026-02-30'\`)면 \`ValueError\`.
- 같은 날을 여러 번 적어도 하루로 쳐요.

## current_streak(days, today) -> int

습관을 한 날 목록으로, 지금 이어 가고 있는 날 수를 돌려줘요.

- 오늘 했으면 오늘부터, 오늘 아직 안 했으면 어제부터 거꾸로 세요.
- 하루라도 비면 거기서 끝이에요.

\`\`\`python
current_streak(['2026-03-01', '2026-03-02', '2026-03-03'], '2026-03-03')   # 3
current_streak(['2026-03-01', '2026-03-02'], '2026-03-03')                 # 2 (어제까지)
\`\`\`

## longest_streak(days) -> int

기록 전체에서 가장 길게 이어진 날 수. 기록이 없으면 0.

\`\`\`python
longest_streak(['2026-03-01', '2026-03-02', '2026-03-05'])   # 2
\`\`\`

## weekly_report(log, week_start) -> list[dict]

\`log\` 는 \`{습관 이름: 한 날 목록}\` 이에요. \`week_start\` 부터 7일(그날 포함) 동안의 리포트를 돌려줘요.

- 습관마다 \`{'habit': 이름, 'done': 한 날 수, 'rate': 달성률}\`.
- 달성률 = \`100 × done / 7\` 을 **반올림**한 정수.
- 순서: 달성률 높은 순, 같으면 이름 순.

\`\`\`python
weekly_report({'운동': ['2026-03-02', '2026-03-03', '2026-03-04']}, '2026-03-02')
# [{'habit': '운동', 'done': 3, 'rate': 43}]
\`\`\`
`,
  kitCode: `"""습관 트래커: 연속 일수와 주간 리포트."""


def current_streak(days, today):
    """오늘(오늘 안 했으면 어제)부터 거꾸로 이어서 한 날 수."""
${TODO}


def longest_streak(days):
    """기록 전체에서 가장 길게 이어진 날 수."""
${TODO}


def weekly_report(log, week_start):
    """주 시작일부터 7일 동안 습관마다 한 날 수와 달성률(%). 달성률 높은 순, 같으면 이름 순."""
${TODO}
`,
  kitTests: `from habits import longest_streak


def test_longest_streak_example():
    assert longest_streak(['2026-03-01', '2026-03-02']) == 2
`,
  reference,
  referenceTests: `import pytest

from habits import current_streak, longest_streak, weekly_report


def test_streak_counts_from_yesterday_when_not_done_today():
    assert current_streak(['2026-03-01', '2026-03-02'], '2026-03-03') == 2


def test_longest_streak():
    assert longest_streak(['2026-03-01', '2026-03-02', '2026-03-05']) == 2


def test_weekly_report_counts_a_day_once_within_seven_days():
    log = {'물': ['2026-03-02', '2026-03-02', '2026-03-09'], '운동': ['2026-03-02', '2026-03-03', '2026-03-04']}
    assert weekly_report(log, '2026-03-02') == [
        {'habit': '운동', 'done': 3, 'rate': 43},
        {'habit': '물', 'done': 1, 'rate': 14},
    ]


def test_weekly_report_ties_by_name():
    report = weekly_report({'b': ['2026-03-02'], 'a': ['2026-03-03']}, '2026-03-02')
    assert [r['habit'] for r in report] == ['a', 'b']


def test_bad_date():
    with pytest.raises(ValueError):
        current_streak(['2026-3-1'], '2026-03-03')
`,
  scenarios: [
    {
      id: 'b1',
      group: 'basic',
      fn: 'current_streak',
      args: [['2026-03-01', '2026-03-02', '2026-03-03'], '2026-03-03'],
      expected: 3,
    },
    {
      id: 'b2',
      group: 'basic',
      fn: 'current_streak',
      args: [['2026-03-01'], '2026-03-03'],
      expected: 0,
    },
    {
      id: 'b3',
      group: 'basic',
      fn: 'longest_streak',
      args: [['2026-03-01', '2026-03-02', '2026-03-05', '2026-03-06', '2026-03-07']],
      expected: 3,
    },
    {
      id: 'b4',
      group: 'basic',
      fn: 'weekly_report',
      args: [
        {
          운동: ['2026-03-02', '2026-03-03', '2026-03-08', '2026-03-09'],
          독서: ['2026-03-02', '2026-03-04', '2026-03-05', '2026-03-06'],
          명상: [],
        },
        '2026-03-02',
      ],
      expected: [
        {
          habit: '독서',
          done: 4,
          rate: 57,
        },
        {
          habit: '운동',
          done: 3,
          rate: 43,
        },
        {
          habit: '명상',
          done: 0,
          rate: 0,
        },
      ],
    },
    {
      id: 'b5',
      group: 'basic',
      fn: 'weekly_report',
      args: [
        {
          물: ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08'],
        },
        '2026-03-02',
      ],
      expected: [
        {
          habit: '물',
          done: 7,
          rate: 100,
        },
      ],
    },
    {
      id: 'b6',
      group: 'basic',
      fn: 'longest_streak',
      args: [['2026-03-10']],
      expected: 1,
    },
    {
      id: 'e1',
      group: 'edge',
      fn: 'current_streak',
      args: [['2026-03-01', '2026-03-02'], '2026-03-03'],
      expected: 2,
    },
    {
      id: 'e2',
      group: 'edge',
      fn: 'current_streak',
      args: [['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-01'], '2026-03-01'],
      expected: 3,
    },
    {
      id: 'e3',
      group: 'edge',
      fn: 'longest_streak',
      args: [[]],
      expected: 0,
    },
    {
      id: 'e4',
      group: 'edge',
      fn: 'weekly_report',
      args: [
        {
          물: ['2026-03-02', '2026-03-02'],
        },
        '2026-03-02',
      ],
      expected: [
        {
          habit: '물',
          done: 1,
          rate: 14,
        },
      ],
    },
    {
      id: 'e5',
      group: 'edge',
      fn: 'weekly_report',
      args: [
        {
          b: ['2026-03-02'],
          a: ['2026-03-03'],
        },
        '2026-03-02',
      ],
      expected: [
        {
          habit: 'a',
          done: 1,
          rate: 14,
        },
        {
          habit: 'b',
          done: 1,
          rate: 14,
        },
      ],
    },
    {
      id: 'e6',
      group: 'edge',
      fn: 'weekly_report',
      args: [
        {
          운동: ['2026-03-01', '2026-03-09'],
        },
        '2026-03-02',
      ],
      expected: [
        {
          habit: '운동',
          done: 0,
          rate: 0,
        },
      ],
    },
    {
      id: 'f1',
      group: 'failure',
      fn: 'current_streak',
      args: [['2026-3-1'], '2026-03-03'],
      raises: 'ValueError',
    },
    {
      id: 'f2',
      group: 'failure',
      fn: 'longest_streak',
      args: [['2026-02-30']],
      raises: 'ValueError',
    },
    {
      id: 'f3',
      group: 'failure',
      fn: 'weekly_report',
      args: [
        {
          x: [],
        },
        '03/02',
      ],
      raises: 'ValueError',
    },
  ],
  mutants: [
    {
      id: 'no-yesterday',
      desc: '오늘 아직 안 했으면 연속 일수를 0 으로 끊어요',
      find: '    if day not in done:\n        day -= timedelta(days=1)\n',
      replace: '',
    },
    {
      id: 'dup-days',
      desc: '같은 날 두 번 적으면 두 번 세요',
      find: 'len(_days(days) & week)',
      replace: 'len([d for d in days if date.fromisoformat(d) in week])',
    },
    {
      id: 'eight-days',
      desc: '한 주를 8일로 세요',
      find: 'range(7)',
      replace: 'range(8)',
    },
    {
      id: 'floor-rate',
      desc: '달성률을 반올림하지 않고 버려요 (42.9 → 42)',
      find: 'round(100 * done / 7)',
      replace: '100 * done // 7',
    },
    {
      id: 'no-name-order',
      desc: '달성률이 같으면 이름 순으로 놓지 않아요',
      find: "key=lambda r: (-r['rate'], r['habit'])",
      replace: "key=lambda r: -r['rate']",
    },
  ],
}
