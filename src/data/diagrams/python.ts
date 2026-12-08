import { rows } from './helpers'
import type { DiagramDef, DNode } from './types'

const frame = (id: string, y: number, label: string): DNode => ({ id, kind: 'box', x: 16, y, w: 250, h: 36, label })

/** Calls stack up; the error comes back down and leaves the Traceback lines (read from the bottom). */
const pythonTraceback: DiagramDef = {
  id: 'python-traceback',
  title: '호출 스택과 Traceback',
  width: 640,
  height: 290,
  nodes: [],
  steps: [
    {
      cmd: 'python3 batch/daily_stats.py',
      say: '파일을 실행하면 맨 바깥 `<module>` 부터 시작해요.',
      add: [frame('f1', 236, '<module> · 33번 줄')],
      glow: ['f1'],
    },
    {
      say: '`summarize(...)` 를 부르면 그 위에 **한 칸 쌓여요** (호출 스택).',
      add: [frame('f2', 172, 'summarize() · 25번 줄'), { id: 'e1', kind: 'edge', from: 'f1', to: 'f2' }],
      glow: ['f2'],
    },
    {
      say: "맨 위 칸에서 빈 글자 `''` 를 숫자로 바꾸려다 **에러**가 나요.",
      add: [
        { ...frame('f3', 108, "int('')"), tone: 'warn' } as DNode,
        { id: 'e2', kind: 'edge', from: 'f2', to: 'f3' },
      ],
      glow: ['f3'],
    },
    {
      say: '에러는 칸을 하나씩 거슬러 내려오며 **Traceback** 줄을 남겨요.',
      token: { along: ['f3', 'f2', 'f1'] },
      tone: [
        { id: 'f2', tone: 'warn' },
        { id: 'f1', tone: 'warn' },
      ],
      add: rows(
        't',
        290,
        20,
        334,
        [
          'Traceback (most recent call last):',
          'File "daily_stats.py", line 33, in <module>',
          'File "daily_stats.py", line 25, in summarize',
        ],
        { h: 26, gap: 4 },
      ),
    },
    {
      say: '그래서 **맨 아래 줄**이 에러 종류 · 이유, 바로 위가 문제 난 내 코드 줄이에요.',
      add: [
        {
          id: 't4',
          kind: 'box',
          x: 290,
          y: 110,
          w: 334,
          h: 26,
          label: "ValueError: invalid literal for int(): ''",
          tone: 'warn',
        },
      ],
      glow: ['t4', 't3'],
    },
    {
      say: '빈 값은 `continue` 로 건너뛰어요. 0 으로 넣으면 평균이 틀어져요.',
      add: [
        {
          id: 'fix',
          kind: 'code',
          x: 290,
          y: 160,
          lines: ["delay = row['delay_min'].strip()", 'if not delay:', '    continue', 'total += int(delay)'],
        },
      ],
      lines: { node: 'fix', lines: [2, 3] },
    },
  ],
}

const seg = (id: string, x: number, w: number, label: string): DNode => ({
  id,
  kind: 'box',
  x,
  y: 140,
  w,
  h: 30,
  label,
})
const grp = (id: string, x: number, w: number, label: string): DNode => ({
  id,
  kind: 'box',
  x,
  y: 180,
  w,
  h: 26,
  label,
  tone: 'sky',
})

/** A regex walks along a log line; each ( ) catches a group. */
const pythonText: DiagramDef = {
  id: 'python-text',
  title: '정규식이 로그 한 줄을 잡는 모습',
  width: 640,
  height: 270,
  nodes: [
    {
      id: 're',
      kind: 'code',
      x: 16,
      y: 10,
      lines: [
        String.raw`m = re.search(r'(GET|POST) (\S+) \d{3} \((\d+)ms\)', line)`,
        'if m is None:',
        '    return None',
        "path = m.group(2).split('?')[0]",
        'ms = int(m.group(3))',
      ],
    },
    seg('s1', 16, 60, 'GET'),
    seg('s2', 86, 200, '/api/commute?day=1'),
    seg('s3', 296, 60, '200'),
    seg('s4', 366, 90, '(812ms)'),
  ],
  steps: [
    {
      say: '로그 한 줄에서 필요한 부분만 뽑을 땐 **정규식** (`re`) 을 써요.',
      lines: { node: 're', lines: [1] },
      glow: ['s1', 's2', 's3', 's4'],
    },
    {
      say: '`(GET|POST)`: GET 또는 POST. 괄호로 감싸서 **그룹 1** 이에요.',
      lines: { node: 're', lines: [1] },
      add: [grp('g1', 16, 60, 'group(1)')],
      tone: [{ id: 's1', tone: 'sky' }],
    },
    {
      say: '`(\\S+)`: 공백이 아닌 글자 덩어리. **그룹 2** 예요.',
      add: [grp('g2', 86, 200, 'group(2)')],
      tone: [{ id: 's2', tone: 'sky' }],
    },
    {
      say: '`\\d{3}` 는 숫자 세 개. 괄호가 없으니 그룹이 아니에요.',
      glow: ['s3'],
    },
    {
      say: '`\\(` `\\)` 는 진짜 괄호 글자, 안쪽 `(\\d+)` 가 **그룹 3** 이에요.',
      add: [grp('g3', 366, 90, 'group(3)')],
      tone: [{ id: 's4', tone: 'sky' }],
    },
    {
      say: '`group(2)` 는 `?` 뒤를 자르고, `group(3)` 은 숫자로. 안 맞는 줄이면 `None`.',
      lines: { node: 're', lines: [2, 3, 4, 5] },
      relabel: [
        { id: 'g2', label: '/api/commute' },
        { id: 'g3', label: '812' },
      ],
      glow: ['g2', 'g3'],
    },
    {
      cmd: 'python3 test_slow_report.py',
      say: '함께 온 **테스트**가 약속이에요. 통과할 때까지 코드를 고쳐요.',
      add: [
        {
          id: 'test',
          kind: 'box',
          x: 16,
          y: 224,
          w: 440,
          h: 30,
          label: '테스트 통과 (테스트를 고치면 반칙)',
          tone: 'sky',
        },
      ],
      glow: ['test'],
    },
  ],
}

const svc = (id: string, y: number, label: string): DNode => ({ id, kind: 'box', x: 500, y, w: 124, h: 34, label })

/** try → except → fallback, the code and the flow side by side. */
const pythonFallback: DiagramDef = {
  id: 'python-fallback',
  title: 'try · except 로 폴백',
  width: 640,
  height: 280,
  nodes: [
    {
      id: 'code',
      kind: 'code',
      x: 16,
      y: 20,
      lines: [
        'try:',
        "    return groq_chat(q), 'groq'",
        'except ProviderError:',
        '    pass',
        'try:',
        "    return ollama_chat(q), 'ollama'",
        'except ProviderError:',
        "    return BUSY, 'none'",
      ],
    },
    { id: 'req', kind: 'box', x: 340, y: 100, w: 110, h: 34, label: '질문', tone: 'dark' },
    svc('groq', 20, 'Groq (외부)'),
    svc('ollama', 100, 'Ollama (사내)'),
    svc('busy', 180, '안내: 잠시 뒤에'),
    { id: 'e1', kind: 'edge', from: 'req', to: 'groq' },
    { id: 'e2', kind: 'edge', from: 'req', to: 'ollama', dashed: true },
    { id: 'e3', kind: 'edge', from: 'req', to: 'busy', dashed: true },
  ],
  steps: [
    {
      say: '`try:` 안에서 외부 API (Groq) 를 먼저 불러요.',
      lines: { node: 'code', lines: [1, 2] },
      token: { along: ['req', 'groq'] },
      glow: ['groq'],
    },
    {
      say: '외부 API 가 실패하면 `except ProviderError:` 로 와요. 서비스는 안 죽어요.',
      lines: { node: 'code', lines: [3, 4] },
      relabel: [{ id: 'groq', label: 'Groq: 실패' }],
      tone: [{ id: 'groq', tone: 'warn' }],
    },
    {
      say: '**폴백**: 사내 서버 (Ollama) 로. 조금 느려도 멈추는 것보다 나아요.',
      lines: { node: 'code', lines: [5, 6] },
      token: { along: ['req', 'ollama'] },
      tone: [{ id: 'ollama', tone: 'sky' }],
      glow: ['ollama'],
    },
    {
      say: '둘 다 실패하면 에러 대신 **안내**를 돌려줘요.',
      lines: { node: 'code', lines: [7, 8] },
      relabel: [{ id: 'ollama', label: 'Ollama: 실패' }],
      tone: [
        { id: 'ollama', tone: 'warn' },
        { id: 'busy', tone: 'sky' },
      ],
      token: { along: ['req', 'busy'] },
    },
    {
      say: '`except:` 로 다 잡으면 버그까지 삼켜요. **예상한 실패만** 잡아요.',
      add: [
        {
          id: 'bad',
          kind: 'box',
          x: 330,
          y: 232,
          w: 294,
          h: 30,
          label: 'except: pass → 무슨 일인지 아무도 모름',
          tone: 'warn',
        },
      ],
      lines: { node: 'code', lines: [3, 7] },
      glow: ['bad'],
    },
  ],
}

/** A token bucket: requests take tokens, an empty bucket answers 429, tokens refill. */
const tokenRow = (n: number): DNode => ({
  id: `k${n}`,
  kind: 'box',
  x: 212,
  y: 38 + (n - 1) * 26,
  w: 156,
  h: 22,
  label: '토큰',
  tone: 'sky',
})
const pythonRateLimit: DiagramDef = {
  id: 'python-rate-limit',
  title: '토큰 버킷으로 요청 제한',
  width: 640,
  height: 300,
  nodes: [
    { id: 'client', kind: 'box', x: 16, y: 40, w: 120, h: 36, label: '고객 A' },
    {
      id: 'bucket',
      kind: 'box',
      x: 200,
      y: 10,
      w: 180,
      h: 140,
      label: '고객 A 의 버킷 (4개)',
      tone: 'muted',
      top: true,
    },
    tokenRow(1),
    tokenRow(2),
    tokenRow(3),
    tokenRow(4),
    { id: 'api', kind: 'box', x: 470, y: 40, w: 150, h: 36, label: 'API' },
    {
      id: 'code',
      kind: 'code',
      x: 16,
      y: 165,
      lines: [
        'tokens = min(cap, tokens + (now - last) * rate)',
        'last = now',
        'if tokens >= 1:',
        '    tokens -= 1',
        '    return True',
        'return False',
      ],
    },
  ],
  steps: [
    { say: '고객마다 **버킷**이 있고, 토큰이 최대 `capacity` 개 들어 있어요.', glow: ['bucket'] },
    {
      say: '요청 하나에 토큰 하나. 토큰이 있으면 통과해요.',
      token: { along: ['client', 'bucket', 'api'] },
      remove: ['k4'],
      lines: { node: 'code', lines: [3, 4, 5] },
    },
    {
      say: '한꺼번에 쏟아지면 토큰이 금방 떨어져요.',
      token: { along: ['client', 'bucket', 'api'], count: 3 },
      remove: ['k3', 'k2', 'k1'],
      lines: { node: 'code', lines: [3, 4, 5] },
    },
    {
      say: '토큰이 없으면 **거절** (HTTP 429). 다른 고객의 버킷은 그대로예요.',
      add: [
        { id: 'r429', kind: 'box', x: 470, y: 110, w: 150, h: 36, label: '429 Too Many', tone: 'warn' },
        { id: 'e', kind: 'edge', from: 'bucket', to: 'r429' },
      ],
      token: { along: ['client', 'bucket', 'r429'] },
      lines: { node: 'code', lines: [6] },
      glow: ['r429'],
    },
    {
      say: '토큰은 초마다 `refill_per_sec` 개씩 다시 차요. 가득 차면 더 안 쌓여요.',
      add: [tokenRow(1), tokenRow(2)],
      lines: { node: 'code', lines: [1, 2] },
      glow: ['k1', 'k2'],
    },
    {
      say: '`capacity` 는 잠깐 몰려도 되는 양, `refill_per_sec` 은 평소 허용 속도예요.',
      token: { along: ['client', 'bucket', 'api'] },
      remove: ['k2'],
      lines: { node: 'code', lines: [3, 4, 5] },
    },
  ],
}

export const pythonDiagrams: DiagramDef[] = [pythonTraceback, pythonText, pythonFallback, pythonRateLimit]
