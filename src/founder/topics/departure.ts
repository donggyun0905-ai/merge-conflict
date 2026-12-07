import type { PyTopic } from '../types'

const TODO = `    # TODO
    raise NotImplementedError`

const reference = `"""출근길 출발 알리미: 언제 나가고, 무엇을 챙기고, 어느 버스를 탈지."""


def _minutes(hhmm):
    """'HH:MM' 을 자정부터 지난 분으로 바꾼다. 형식이 틀리면 ValueError."""
    parts = hhmm.split(':') if isinstance(hhmm, str) else []
    if len(parts) != 2 or not all(len(p) == 2 and p.isdigit() for p in parts):
        raise ValueError(f'시각 형식이 아니에요: {hhmm!r}')
    hour, minute = int(parts[0]), int(parts[1])
    if hour > 23 or minute > 59:
        raise ValueError(f'없는 시각이에요: {hhmm!r}')
    return hour * 60 + minute


def leave_time(arrive_by, travel_min, buffer_min=5):
    """도착 시각에서 이동 시간과 여유 시간을 빼 출발 시각('HH:MM')을 돌려준다."""
    if travel_min < 0 or buffer_min < 0:
        raise ValueError('분은 0 이상이어야 해요')
    start = (_minutes(arrive_by) - travel_min - buffer_min) % 1440
    return f'{start // 60:02d}:{start % 60:02d}'


def pack(pm10, rain_pct, temp_c):
    """날씨에 맞는 준비물 목록: 우산 · 마스크 · 장갑 · 물 순서."""
    if not 0 <= rain_pct <= 100:
        raise ValueError('강수 확률은 0~100 이에요')
    items = []
    if rain_pct >= 60:
        items.append('우산')
    if pm10 > 80:
        items.append('마스크')
    if temp_c <= 0:
        items.append('장갑')
    if temp_c >= 30:
        items.append('물')
    return items


def pick_bus(arrivals, walk_min):
    """정류장까지 걷는 동안 떠나지 않는 버스 중 가장 빨리 오는 것(분). 없으면 None."""
    catchable = [a for a in arrivals if a >= walk_min]
    return min(catchable) if catchable else None
`

export const departure: PyTopic = {
  id: 'departure',
  lang: 'python',
  title: '출근길 출발 알리미',
  summary: '도착 시각 · 날씨 · 버스 도착 정보로 출발 시각과 준비물, 탈 버스를 알려 주는 라이브러리.',
  like: '맑은 출근길',
  tag: '출근길알리미',
  module: 'departure',
  codeFile: 'departure.py',
  testsFile: 'test_departure.py',
  readme: '# 출근길 출발 알리미\n',
  spec: `# SPEC: 출근길 출발 알리미

\`departure.py\` 에 아래 세 함수를 만들어요. 이름과 인자는 바꾸지 마세요(채점이 이 이름으로 불러요).
파일을 나누거나 도우미 함수를 더 만드는 건 자유예요.

## leave_time(arrive_by, travel_min, buffer_min=5) -> str

도착해야 할 시각 \`'HH:MM'\` 에서 이동 시간과 여유 시간(분)을 빼서 출발 시각 \`'HH:MM'\` 을 돌려줘요.

- 자정 앞으로 넘어가면 전날 시각이에요.
- 시각은 두 자리 \`HH:MM\` 만 받아요. 형식이 틀리거나 없는 시각이면 \`ValueError\`.
- 분이 음수면 \`ValueError\`.

\`\`\`python
leave_time('09:00', 35)        # '08:20'
leave_time('08:30', 20, 10)    # '08:00'
\`\`\`

## pack(pm10, rain_pct, temp_c) -> list[str]

준비물 목록. 이 순서로, 해당하는 것만 넣어요.

| 준비물 | 언제 |
| --- | --- |
| 우산 | 강수 확률 60% 이상 |
| 마스크 | 미세먼지(pm10) 80 초과 |
| 장갑 | 기온 0도 이하 |
| 물 | 기온 30도 이상 |

- 강수 확률이 0~100 밖이면 \`ValueError\`.

\`\`\`python
pack(120, 80, -3)              # ['우산', '마스크', '장갑']
\`\`\`

## pick_bus(arrivals, walk_min) -> int | None

버스 도착 예정(분) 목록과 정류장까지 걷는 시간(분)으로, 탈 수 있는 버스 중 가장 빨리 오는 것을 돌려줘요.
걷는 시간과 똑같이 도착하는 버스는 탈 수 있어요. 탈 수 있는 버스가 없으면 \`None\`.

\`\`\`python
pick_bus([12, 3, 7], 5)        # 7
\`\`\`
`,
  kitCode: `"""출근길 출발 알리미: 언제 나가고, 무엇을 챙기고, 어느 버스를 탈지."""


def leave_time(arrive_by, travel_min, buffer_min=5):
    """도착 시각에서 이동 시간과 여유 시간을 빼 출발 시각('HH:MM')을 돌려준다."""
${TODO}


def pack(pm10, rain_pct, temp_c):
    """날씨에 맞는 준비물 목록: 우산 · 마스크 · 장갑 · 물 순서."""
${TODO}


def pick_bus(arrivals, walk_min):
    """정류장까지 걷는 동안 떠나지 않는 버스 중 가장 빨리 오는 것(분). 없으면 None."""
${TODO}
`,
  kitTests: `from departure import leave_time


def test_leave_time_example():
    assert leave_time('09:00', 35) == '08:20'
`,
  reference,
  referenceTests: `import pytest

from departure import leave_time, pack, pick_bus


def test_leave_time_basic():
    assert leave_time('09:00', 35) == '08:20'
    assert leave_time('08:30', 20, 10) == '08:00'


def test_leave_time_crosses_midnight():
    assert leave_time('00:10', 30) == '23:35'


def test_leave_time_rejects_bad_format():
    with pytest.raises(ValueError):
        leave_time('9:00', 10)


def test_pack_boundaries():
    assert pack(80, 60, 30) == ['우산', '물']
    assert pack(81, 59, 0) == ['마스크', '장갑']


def test_pick_bus_boundaries():
    assert pick_bus([5, 2], 5) == 5
    assert pick_bus([1, 2], 5) is None
`,
  scenarios: [
    { id: 'b1', group: 'basic', fn: 'leave_time', args: ['09:00', 35], expected: '08:20' },
    { id: 'b2', group: 'basic', fn: 'leave_time', args: ['08:30', 20, 10], expected: '08:00' },
    { id: 'b3', group: 'basic', fn: 'pack', args: [30, 10, 15], expected: [] },
    { id: 'b4', group: 'basic', fn: 'pack', args: [120, 80, -3], expected: ['우산', '마스크', '장갑'] },
    { id: 'b5', group: 'basic', fn: 'pick_bus', args: [[12, 3, 7], 5], expected: 7 },
    { id: 'b6', group: 'basic', fn: 'pick_bus', args: [[4, 9], 2], expected: 4 },
    { id: 'e1', group: 'edge', fn: 'leave_time', args: ['00:10', 30], expected: '23:35' },
    { id: 'e2', group: 'edge', fn: 'leave_time', args: ['07:00', 0, 0], expected: '07:00' },
    { id: 'e3', group: 'edge', fn: 'pack', args: [80, 60, 30], expected: ['우산', '물'] },
    { id: 'e4', group: 'edge', fn: 'pick_bus', args: [[5, 2], 5], expected: 5 },
    { id: 'e5', group: 'edge', fn: 'pick_bus', args: [[1, 2], 5], expected: null },
    { id: 'e6', group: 'edge', fn: 'pick_bus', args: [[], 3], expected: null },
    { id: 'f1', group: 'failure', fn: 'leave_time', args: ['9:00', 10], raises: 'ValueError' },
    { id: 'f2', group: 'failure', fn: 'leave_time', args: ['25:00', 10], raises: 'ValueError' },
    { id: 'f3', group: 'failure', fn: 'pack', args: [10, 101, 10], raises: 'ValueError' },
  ],
  mutants: [
    { id: 'no-wrap', desc: '자정을 넘기면 전날로 돌아가지 않아요', find: ' % 1440', replace: '' },
    {
      id: 'no-buffer',
      desc: '여유 시간을 빼지 않아요',
      find: '- travel_min - buffer_min)',
      replace: '- travel_min)',
    },
    {
      id: 'rain-over',
      desc: '강수 확률 60% 딱 맞을 때 우산을 빼먹어요',
      find: 'rain_pct >= 60',
      replace: 'rain_pct > 60',
    },
    {
      id: 'bus-strict',
      desc: '걷는 시간과 같은 때 오는 버스를 놓쳐요',
      find: 'a >= walk_min',
      replace: 'a > walk_min',
    },
    {
      id: 'no-format',
      desc: "'9:00' 같은 틀린 형식을 막지 않아요",
      find: "        raise ValueError(f'시각 형식이 아니에요: {hhmm!r}')",
      replace: '        return 0',
    },
  ],
}
