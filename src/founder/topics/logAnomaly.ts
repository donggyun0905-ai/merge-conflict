import type { PyTopic } from '../types'

const TODO = `    # TODO
    raise NotImplementedError`

const reference = `"""로그 이상 탐지기: 접속 로그에서 시간대별 급증과 의심 IP 찾기."""
import re

LINE = re.compile(
    r'^(\\d{1,3}(?:\\.\\d{1,3}){3}) \\d{4}-\\d{2}-\\d{2}T(\\d{2}):\\d{2}:\\d{2}'
    r' (GET|POST|PUT|DELETE) (\\S+) (\\d{3})$'
)


def parse_line(line):
    """'IP 날짜T시:분:초 메서드 경로 상태' 한 줄을 사전으로. 형식이 틀리면 ValueError."""
    m = LINE.match(line.strip()) if isinstance(line, str) else None
    if not m:
        raise ValueError(f'로그 형식이 아니에요: {line!r}')
    ip, hour, method, path, status = m.groups()
    return {'ip': ip, 'hour': hour, 'method': method, 'path': path, 'status': int(status)}


def _entries(lines):
    """읽을 수 있는 줄만 골라 사전 목록으로."""
    out = []
    for line in lines:
        try:
            out.append(parse_line(line))
        except ValueError:
            continue
    return out


def hourly_counts(lines):
    """시('00'~'23')별 요청 수. 요청이 있는 시만, 시 순서로. 틀린 줄은 건너뛴다."""
    counts = {}
    for e in _entries(lines):
        counts[e['hour']] = counts.get(e['hour'], 0) + 1
    return dict(sorted(counts.items()))


def spikes(counts, factor=3):
    """요청 수가 시간대 중앙값의 factor 배 이상인 시 목록 (시 순서)."""
    if factor <= 1:
        raise ValueError('factor 는 1 보다 커야 해요')
    if not counts:
        return []
    values = sorted(counts.values())
    mid = len(values) // 2
    median = values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2
    return sorted(h for h, n in counts.items() if n >= factor * median)


def suspicious_ips(lines, limit=5):
    """401 · 403 응답을 limit 번 이상 받은 IP. 많은 순, 같으면 IP 순."""
    fails = {}
    for e in _entries(lines):
        if e['status'] in (401, 403):
            fails[e['ip']] = fails.get(e['ip'], 0) + 1
    return sorted((ip for ip, n in fails.items() if n >= limit), key=lambda ip: (-fails[ip], ip))
`

export const logAnomaly: PyTopic = {
  id: 'log-anomaly',
  lang: 'python',
  title: '로그 이상 탐지기',
  summary: '접속 로그를 읽어 시간대별 요청 수를 세고, 갑자기 몰린 시간대와 로그인 실패가 잦은 IP 를 찾는 라이브러리.',
  like: '사내 장애 업무',
  tag: '이상탐지',
  module: 'anomaly',
  codeFile: 'anomaly.py',
  testsFile: 'test_anomaly.py',
  readme: '# 로그 이상 탐지기\n',
  spec: `# SPEC: 로그 이상 탐지기

\`anomaly.py\` 에 아래 네 함수를 만들어요. 이름과 인자는 바꾸지 마세요(채점이 이 이름으로 불러요).

로그 한 줄의 모양:

\`\`\`
203.0.113.5 2026-03-02T09:15:02 GET /login 401
IP          날짜T시:분:초       메서드 경로 상태
\`\`\`

메서드는 GET · POST · PUT · DELETE 중 하나예요.

## parse_line(line) -> dict

한 줄을 \`{'ip', 'hour', 'method', 'path', 'status'}\` 로 읽어요.

- \`hour\` 는 두 자리 문자열(\`'09'\`), \`status\` 는 정수예요.
- 줄 앞뒤 공백 · 줄바꿈은 무시해요. 모양이 틀리면 \`ValueError\`.

\`\`\`python
parse_line('203.0.113.5 2026-03-02T09:15:02 GET /login 401')
# {'ip': '203.0.113.5', 'hour': '09', 'method': 'GET', 'path': '/login', 'status': 401}
\`\`\`

## hourly_counts(lines) -> dict

시(\`'00'\`~\`'23'\`)별 요청 수. 요청이 있는 시만 넣어요. **틀린 줄은 건너뛰어요**(오류 없이).

## spikes(counts, factor=3) -> list[str]

\`hourly_counts\` 결과에서 요청 수가 **시간대 중앙값의 factor 배 이상**인 시를 시 순서로 돌려줘요.

- 중앙값: 값을 정렬해 가운데 값. 개수가 짝수면 가운데 두 값의 평균.
- 비어 있으면 \`[]\`. factor 가 1 이하면 \`ValueError\`.

\`\`\`python
spikes({'09': 2, '10': 1, '11': 1, '12': 9})   # ['12']
\`\`\`

## suspicious_ips(lines, limit=5) -> list[str]

401 · 403 응답을 **limit 번 이상** 받은 IP. 많은 순, 같으면 IP 문자열 순. 틀린 줄은 건너뛰어요.
`,
  kitCode: `"""로그 이상 탐지기: 접속 로그에서 시간대별 급증과 의심 IP 찾기."""


def parse_line(line):
    """'IP 날짜T시:분:초 메서드 경로 상태' 한 줄을 사전으로. 형식이 틀리면 ValueError."""
${TODO}


def hourly_counts(lines):
    """시('00'~'23')별 요청 수. 요청이 있는 시만, 시 순서로. 틀린 줄은 건너뛴다."""
${TODO}


def spikes(counts, factor=3):
    """요청 수가 시간대 중앙값의 factor 배 이상인 시 목록 (시 순서)."""
${TODO}


def suspicious_ips(lines, limit=5):
    """401 · 403 응답을 limit 번 이상 받은 IP. 많은 순, 같으면 IP 순."""
${TODO}
`,
  kitTests: `from anomaly import parse_line


def test_parse_line_example():
    assert parse_line('1.1.1.1 2026-03-02T09:00:00 GET / 200')['status'] == 200
`,
  reference,
  referenceTests: `import pytest

from anomaly import hourly_counts, parse_line, spikes, suspicious_ips

OK = '10.0.0.1 2026-03-02T09:00:01 GET / 200'


def test_parse_line_strips_spaces():
    assert parse_line('  ' + OK + '\\n')['hour'] == '09'


def test_hourly_counts_skip_bad_lines():
    assert hourly_counts([OK, 'oops', OK]) == {'09': 2}


def test_spikes_even_median():
    assert spikes({'01': 1, '02': 1, '03': 4, '04': 6}, 2) == ['04']


def test_suspicious_ips_counts_403_and_limit():
    lines = ['1.1.1.1 2026-03-02T09:00:00 POST /login 403'] * 5
    assert suspicious_ips(lines) == ['1.1.1.1']


def test_bad_line():
    with pytest.raises(ValueError):
        parse_line('hello')
`,
  scenarios: [
    {
      id: 'b1',
      group: 'basic',
      fn: 'parse_line',
      args: ['203.0.113.5 2026-03-02T09:15:02 GET /login 401'],
      expected: {
        ip: '203.0.113.5',
        hour: '09',
        method: 'GET',
        path: '/login',
        status: 401,
      },
    },
    {
      id: 'b2',
      group: 'basic',
      fn: 'hourly_counts',
      args: [
        [
          '10.0.0.1 2026-03-02T09:00:01 GET / 200',
          '10.0.0.2 2026-03-02T09:10:00 GET /a 200',
          '10.0.0.1 2026-03-02T10:00:00 GET /b 200',
          'oops',
          '10.0.0.3 2026-03-02T03:00:00 GET / 200',
        ],
      ],
      expected: {
        '03': 1,
        '09': 2,
        '10': 1,
      },
    },
    {
      id: 'b3',
      group: 'basic',
      fn: 'spikes',
      args: [
        {
          '09': 2,
          '10': 1,
          '11': 1,
          '12': 9,
        },
      ],
      expected: ['12'],
    },
    {
      id: 'b4',
      group: 'basic',
      fn: 'spikes',
      args: [
        {
          '01': 3,
          '02': 1,
          '03': 1,
        },
      ],
      expected: ['01'],
    },
    {
      id: 'b5',
      group: 'basic',
      fn: 'suspicious_ips',
      args: [
        [
          '1.1.1.1 2026-03-02T09:00:00 POST /login 401',
          '1.1.1.1 2026-03-02T09:00:00 POST /login 401',
          '1.1.1.1 2026-03-02T09:00:00 POST /login 401',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
        ],
      ],
      expected: ['9.9.9.9', '2.2.2.2', '3.3.3.3'],
    },
    {
      id: 'b6',
      group: 'basic',
      fn: 'suspicious_ips',
      args: [
        [
          '1.1.1.1 2026-03-02T09:00:00 POST /login 401',
          '1.1.1.1 2026-03-02T09:00:00 POST /login 401',
          '1.1.1.1 2026-03-02T09:00:00 POST /login 401',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '2.2.2.2 2026-03-02T09:00:00 POST /login 403',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '3.3.3.3 2026-03-02T09:00:00 POST /login 401',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '4.4.4.4 2026-03-02T09:00:00 GET /admin 404',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
          '9.9.9.9 2026-03-02T09:00:00 POST /login 401',
        ],
        3,
      ],
      expected: ['9.9.9.9', '2.2.2.2', '3.3.3.3', '1.1.1.1'],
    },
    {
      id: 'e1',
      group: 'edge',
      fn: 'parse_line',
      args: ['  10.0.0.1 2026-03-02T23:00:00 POST /api/orders 201\n'],
      expected: {
        ip: '10.0.0.1',
        hour: '23',
        method: 'POST',
        path: '/api/orders',
        status: 201,
      },
    },
    {
      id: 'e2',
      group: 'edge',
      fn: 'hourly_counts',
      args: [[]],
      expected: {},
    },
    {
      id: 'e3',
      group: 'edge',
      fn: 'spikes',
      args: [
        {
          '01': 1,
          '02': 1,
          '03': 4,
          '04': 6,
        },
        2,
      ],
      expected: ['04'],
    },
    {
      id: 'e4',
      group: 'edge',
      fn: 'spikes',
      args: [{}],
      expected: [],
    },
    {
      id: 'e5',
      group: 'edge',
      fn: 'suspicious_ips',
      args: [
        [
          '5.5.5.5 2026-03-02T01:00:00 POST /login 401',
          '5.5.5.5 2026-03-02T01:00:00 POST /login 401',
          '5.5.5.5 2026-03-02T01:00:00 POST /login 401',
          '5.5.5.5 2026-03-02T01:00:00 POST /login 401',
          '5.5.5.5 2026-03-02T01:00:00 POST /login 401',
        ],
      ],
      expected: ['5.5.5.5'],
    },
    {
      id: 'f1',
      group: 'failure',
      fn: 'parse_line',
      args: ['hello'],
      raises: 'ValueError',
    },
    {
      id: 'f2',
      group: 'failure',
      fn: 'parse_line',
      args: ['1.1.1.1 2026-03-02 GET / 200'],
      raises: 'ValueError',
    },
    {
      id: 'f3',
      group: 'failure',
      fn: 'spikes',
      args: [
        {
          '01': 1,
        },
        1,
      ],
      raises: 'ValueError',
    },
  ],
  mutants: [
    {
      id: 'no-strip',
      desc: '줄 앞뒤 공백 · 줄바꿈이 있으면 읽지 못해요',
      find: 'LINE.match(line.strip())',
      replace: 'LINE.match(line)',
    },
    {
      id: 'only-401',
      desc: '403 응답은 의심으로 세지 않아요',
      find: '(401, 403)',
      replace: '(401,)',
    },
    {
      id: 'limit-strict',
      desc: 'limit 번 딱 맞게 실패한 IP 를 놓쳐요',
      find: 'n >= limit',
      replace: 'n > limit',
    },
    {
      id: 'even-median',
      desc: '시간대 수가 짝수일 때 중앙값을 잘못 구해요',
      find: '(values[mid - 1] + values[mid]) / 2',
      replace: 'values[mid]',
    },
    {
      id: 'bad-line-stops',
      desc: '틀린 줄 하나에 전체가 멈춰요',
      find: '            continue',
      replace: '            raise',
    },
  ],
}
