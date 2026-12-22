import { box, edge, ids, rows } from './helpers'
import type { DiagramDef, DNode, Tone } from './types'

/** A row of cells, ids `${prefix}0` … (array index from 0). */
const cells = (prefix: string, x: number, y: number, labels: (string | number)[], w = 48, tone?: Tone): DNode[] =>
  labels.map((l, i) => box(`${prefix}${i}`, x + i * (w + 6), y, w, String(l), { h: 36, ...(tone ? { tone } : {}) }))
const paint = (list: string[], tone: Tone) => list.map((id) => ({ id, tone }))

/** How work grows with the input. */
const bigo: DiagramDef = {
  id: 'algo-bigo',
  title: '입력이 커지면 일은 얼마나 늘까',
  width: 640,
  height: 250,
  nodes: [
    box('n', 20, 14, 160, 'N = 10', { h: 32, tone: 'dark' }),
    { id: 'a', kind: 'bar', x: 20, y: 84, w: 500, value: 10, max: 100, label: 'O(N): 한 번 훑기' },
    { id: 'b', kind: 'bar', x: 20, y: 144, w: 500, value: 33, max: 100, label: 'O(N log N): 정렬' },
    { id: 'c', kind: 'bar', x: 20, y: 204, w: 500, value: 100, max: 100, label: 'O(N²): 두 겹 반복문' },
  ],
  steps: [
    { say: 'N 이 10 이면 10번, 33번, 100번. 셋 다 눈 깜짝할 사이예요.', glow: ['n'] },
    {
      say: 'N 이 1,000 이면? 막대는 두 겹 반복문을 기준으로 한 **비율**이에요.',
      relabel: [
        { id: 'n', label: 'N = 1,000' },
        { id: 'a', label: 'O(N): 1천 번' },
        { id: 'b', label: 'O(N log N): 1만 번쯤' },
        { id: 'c', label: 'O(N²): 100만 번' },
      ],
      bars: [
        { id: 'a', value: 0.1 },
        { id: 'b', value: 1 },
      ],
    },
    {
      say: 'N 이 10만이면 두 겹은 **100억 번**. 천만 번에 1초면 15분이 넘어요.',
      relabel: [
        { id: 'n', label: 'N = 100,000' },
        { id: 'a', label: 'O(N): 10만 번 (0.01초)' },
        { id: 'b', label: 'O(N log N): 170만 번 (0.2초)' },
        { id: 'c', label: 'O(N²): 100억 번 (약 17분)' },
      ],
      bars: [
        { id: 'a', value: 0.001 },
        { id: 'b', value: 0.017 },
      ],
      glow: ['n'],
    },
    { say: '컴퓨터를 두 배 빠른 것으로 바꿔도 8분. **방법**을 바꿔야 해요.', glow: ['n'] },
  ],
}

/** From a key straight to its slot, and two keys in one slot. */
const hash: DiagramDef = {
  id: 'algo-hash',
  title: '해시 표: 몇 번 칸인지 계산해서 가기',
  width: 640,
  height: 280,
  nodes: [
    box('k', 20, 110, 130, '"강남"', { tone: 'sky' }),
    box('f', 220, 110, 130, '해시 → 2번 칸', { tone: 'dark' }),
    ...rows('s', 440, 30, 90, ['0번', '1번', '2번', '3번', '4번', '5번'], { tone: 'muted' }),
    edge('e1', 'k', 'f'),
  ],
  steps: [
    { say: '"강남" 을 적어 둘 거예요. 해시 함수가 이름을 **칸 번호**로 바꿔요.', token: { along: ['k', 'f'] } },
    {
      say: '2번 칸에 바로 넣어요. 다른 칸은 보지 않아요.',
      token: { along: ['k', 'f', 's3'] },
      add: [box('v1', 536, 98, 90, '강남: 3', { h: 28, tone: 'sky' })],
      glow: ['s3', 'v1'],
    },
    {
      say: '찾을 때도 같은 계산이에요. 100만 개가 있어도 **한 번에** 2번 칸으로 가요.',
      token: { along: ['k', 'f', 's3'] },
      glow: ['v1'],
    },
    {
      say: '"잠실" 은 5번 칸. 순서는 상관없이 흩어져요. 그래서 **범위 찾기는 못 해요.**',
      relabel: [
        { id: 'k', label: '"잠실"' },
        { id: 'f', label: '해시 → 5번 칸' },
      ],
      token: { along: ['k', 'f', 's6'] },
      add: [box('v2', 536, 200, 90, '잠실: 1', { h: 28, tone: 'sky' })],
    },
    {
      say: '**충돌**: "판교" 도 2번이면 그 칸에 이어 놓고, 그 안에서만 비교해요.',
      relabel: [
        { id: 'k', label: '"판교"' },
        { id: 'f', label: '해시 → 2번 칸' },
      ],
      token: { along: ['k', 'f', 's3'] },
      add: [box('v3', 536, 132, 90, '판교: 1', { h: 28, tone: 'warn' })],
      glow: ['s3'],
    },
  ],
}

/** Brackets on a stack, then the same three things in a queue. */
const stackQueue: DiagramDef = {
  id: 'algo-stack-queue',
  title: '스택으로 괄호 짝 맞추기, 그리고 큐',
  width: 640,
  height: 280,
  nodes: [
    ...cells('c', 40, 20, ['{', '[', '(', ')', ']', '}']),
    box('st', 440, 20, 150, '스택', { h: 240, tone: 'muted', top: true }),
  ],
  steps: [
    { say: '괄호를 왼쪽부터 읽어요. 여는 괄호는 스택에 쌓아요.', glow: ['c0'] },
    {
      say: '`{` `[` `(` 가 차례로 쌓였어요. 맨 위는 **마지막에 연** `(` 예요.',
      add: [
        box('s1', 465, 210, 100, '{', { h: 34 }),
        box('s2', 465, 168, 100, '[', { h: 34 }),
        box('s3', 465, 126, 100, '(', { h: 34 }),
      ],
      tone: paint(['c0', 'c1', 'c2'], 'sky'),
      glow: ['s3'],
    },
    {
      say: '`)` 를 만났어요. 맨 위 `(` 와 짝이니 꺼내요.',
      remove: ['s3'],
      tone: paint(['c3'], 'sky'),
      glow: ['c2', 'c3', 's2'],
    },
    {
      say: '`]` 도 맨 위 `[` 와 짝, `}` 도 짝. 스택이 **비었으니** 모두 맞아요.',
      remove: ['s2', 's1'],
      tone: paint(['c4', 'c5'], 'sky'),
      glow: ['st'],
    },
    {
      say: '**큐**는 반대예요. 먼저 줄 선 것이 먼저 나가요.',
      remove: [...['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], 'st'],
      add: [
        ...cells('q', 200, 110, ['작업 1', '작업 2', '작업 3'], 80),
        box('out', 40, 108, 110, '나가는 곳', { tone: 'dark' }),
        box('in', 500, 108, 110, '들어오는 곳', { tone: 'dark' }),
      ],
      glow: ['q0'],
    },
    {
      say: '작업 1 이 나가고, 새 작업은 맨 뒤로. 기다린 순서가 지켜져요.',
      remove: ['q0'],
      move: [
        { id: 'q1', x: 200 },
        { id: 'q2', x: 286 },
      ],
      add: [box('q3', 372, 110, 80, '작업 4', { h: 36, tone: 'sky' })],
      token: { along: ['q1', 'out'] },
    },
  ],
}

/** Popping the smallest from a heap and repairing it. */
const heap: DiagramDef = {
  id: 'algo-heap',
  title: '힙: 가장 작은 것을 꺼내고 다시 맞추기',
  width: 640,
  height: 270,
  nodes: [
    box('a', 260, 20, 60, '1', { tone: 'sky' }),
    box('b', 150, 100, 60, '3'),
    box('c', 370, 100, 60, '2'),
    box('d', 90, 190, 60, '7'),
    box('e', 210, 190, 60, '5'),
    box('f', 330, 190, 60, '9'),
    edge('ab', 'a', 'b'),
    edge('ac', 'a', 'c'),
    edge('bd', 'b', 'd'),
    edge('be', 'b', 'e'),
    edge('cf', 'c', 'f'),
  ],
  steps: [
    { say: '규칙은 하나예요. **부모가 자식보다 작다.** 그래서 맨 위가 가장 작아요.', glow: ['a'] },
    {
      say: '1 을 꺼내요. 빈 맨 위에 **맨 끝**의 9 를 올려요.',
      relabel: [{ id: 'a', label: '9' }],
      remove: ['f', 'cf'],
      add: [box('out', 500, 20, 110, '꺼냄: 1', { tone: 'dark' })],
      tone: [{ id: 'a', tone: 'warn' }],
    },
    {
      say: '9 는 자식 3 · 2 보다 커요. **더 작은** 2 와 자리를 바꿔요.',
      relabel: [
        { id: 'a', label: '2' },
        { id: 'c', label: '9' },
      ],
      tone: [
        { id: 'a', tone: 'sky' },
        { id: 'c', tone: 'warn' },
      ],
      glow: ['a', 'c'],
    },
    {
      say: '9 아래에 자식이 없으니 끝. 나머지는 건드리지도 않았어요.',
      tone: [{ id: 'c', tone: 'plain' }],
      glow: ['a'],
      dim: ['b', 'd', 'e'],
    },
    {
      say: '내려간 횟수는 나무의 **높이**만큼. 100만 개라도 스무 층이에요.',
      glow: ['a', 'c'],
    },
  ],
}

/** The shortest window with sum ≥ 7 on [2, 3, 1, 2, 4, 3]. */
const twoPointers: DiagramDef = {
  id: 'algo-two-pointers',
  title: '합이 7 이상인 가장 짧은 구간',
  width: 640,
  height: 220,
  nodes: [
    ...cells('a', 60, 60, [2, 3, 1, 2, 4, 3], 70),
    box('sum', 60, 140, 200, '합 0', { tone: 'dark' }),
    box('best', 300, 140, 200, '가장 짧은 길이: 아직'),
  ],
  steps: [
    {
      say: '오른쪽을 넓혀요: 2 + 3 + 1 + 2 = **8**. 7 이상이 됐어요. 길이 4.',
      tone: paint(['a0', 'a1', 'a2', 'a3'], 'sky'),
      relabel: [
        { id: 'sum', label: '합 8' },
        { id: 'best', label: '가장 짧은 길이: 4' },
      ],
    },
    {
      say: '되는 동안 왼쪽을 줄여요. 2 를 빼면 6. 모자라니 멈춰요.',
      tone: paint(['a0'], 'plain'),
      relabel: [{ id: 'sum', label: '합 6' }],
      glow: ['a0'],
    },
    {
      say: '4 를 더하면 10. **처음부터 다시 더하지 않았어요.**',
      tone: paint(['a4'], 'sky'),
      relabel: [{ id: 'sum', label: '합 10' }],
      glow: ['a4'],
    },
    {
      say: '3 을 빼도 7 이라 돼요. 길이 3. 1 까지 빼면 6 이라 멈춰요.',
      tone: paint(['a1', 'a2'], 'plain'),
      relabel: [
        { id: 'sum', label: '합 6' },
        { id: 'best', label: '가장 짧은 길이: 3' },
      ],
      glow: ['a1', 'a2'],
    },
    {
      say: '3 을 더하면 9, 2 를 빼면 7. `4 + 3` 만으로 돼요. **길이 2.**',
      tone: [...paint(['a5'], 'sky'), ...paint(['a3'], 'plain')],
      relabel: [
        { id: 'sum', label: '합 7' },
        { id: 'best', label: '가장 짧은 길이: 2' },
      ],
      glow: ['a4', 'a5'],
    },
    {
      say: '두 끝은 **앞으로만** 갔어요. 6칸이면 많아야 12번, 그래서 O(N) 이에요.',
      glow: ids('a', 5),
    },
  ],
}

/** Binary search on the answer: the smallest daily capacity. */
const binarySearch: DiagramDef = {
  id: 'algo-binary-search',
  title: '답을 반으로 좁히기: 가장 작은 처리량',
  width: 640,
  height: 230,
  nodes: [
    ...cells('v', 20, 70, [10, 11, 12, 13, 14, 15, 16, 17, 18], 60),
    box('q', 20, 14, 330, '파일 7 · 2 · 5 · 10 · 8 을 3일 안에', { h: 32, tone: 'dark' }),
    box('ans', 20, 150, 330, '하루에 X 만큼 옮기면 되나?'),
  ],
  steps: [
    { say: '"가장 작은 처리량은?" 대신 "**X 면 되나?**" 를 물어요.', glow: ['ans'] },
    {
      say: '가운데 14 부터. 7+2+5, 10, 8 로 **3일. 된다!** 더 큰 값은 볼 필요가 없어요.',
      relabel: [{ id: 'ans', label: 'X = 14: 3일 → 된다' }],
      tone: paint(['v4', 'v5', 'v6', 'v7', 'v8'], 'sky'),
      glow: ['v4'],
    },
    {
      say: '남은 10 ~ 14 의 가운데 12. 7+2, 5, 10, 8 로 **4일. 안 된다.**',
      relabel: [{ id: 'ans', label: 'X = 12: 4일 → 안 된다' }],
      tone: paint(['v0', 'v1', 'v2'], 'muted'),
      glow: ['v2'],
    },
    {
      say: '13 도 4일이라 안 돼요. 남은 것은 14 하나, **그게 답**이에요.',
      relabel: [{ id: 'ans', label: 'X = 13: 4일 → 안 된다' }],
      tone: paint(['v3'], 'muted'),
      glow: ['v4'],
    },
    {
      say: '안 됨과 됨의 **경계**를 찾은 거예요. 후보가 100만 개라도 스무 번이면 돼요.',
      relabel: [{ id: 'ans', label: '답: 14' }],
      glow: ['v3', 'v4'],
    },
  ],
}

/** BFS as a wave, then why weights need Dijkstra. */
const graph: DiagramDef = {
  id: 'algo-graph',
  title: 'BFS 는 물결처럼, 비용이 다르면 다익스트라',
  width: 640,
  height: 270,
  nodes: [
    box('a', 30, 110, 90, 'A'),
    box('b', 210, 40, 90, 'B'),
    box('c', 210, 180, 90, 'C'),
    box('d', 390, 40, 90, 'D'),
    box('z', 520, 110, 100, '도착', { tone: 'dark' }),
    edge('ab', 'a', 'b'),
    edge('ac', 'a', 'c'),
    edge('bd', 'b', 'd'),
    edge('dz', 'd', 'z'),
    edge('cz', 'c', 'z'),
  ],
  steps: [
    {
      say: 'A 에서 출발해요. 큐에 A 를 넣고 거리 0 이라고 적어요.',
      relabel: [{ id: 'a', label: 'A · 0' }],
      tone: paint(['a'], 'sky'),
    },
    {
      say: 'A 와 이어진 B · C 를 **모두** 봐요. 거리 1.',
      token: { along: ['a', 'b'] },
      relabel: [
        { id: 'b', label: 'B · 1' },
        { id: 'c', label: 'C · 1' },
      ],
      tone: paint(['b', 'c'], 'sky'),
    },
    {
      say: '그다음 거리 2. C 에서 **도착에 처음 닿았어요.** 처음 닿은 길이 가장 짧아요.',
      token: { along: ['a', 'c', 'z'] },
      relabel: [
        { id: 'd', label: 'D · 2' },
        { id: 'z', label: '도착 · 2' },
      ],
      tone: paint(['d'], 'sky'),
      glow: ['z'],
    },
    {
      say: '이번엔 회선마다 **지연 시간**이 있어요. 거친 수가 적다고 빠른 게 아니에요.',
      remove: ['ab', 'ac', 'bd', 'dz', 'cz'],
      add: [
        edge('ab2', 'a', 'b', { label: '2' }),
        edge('ac2', 'a', 'c', { label: '1' }),
        edge('bd2', 'b', 'd', { label: '3' }),
        edge('dz2', 'd', 'z', { label: '2' }),
        edge('cz2', 'c', 'z', { label: '20' }),
      ],
      relabel: [
        { id: 'a', label: 'A · 0' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
        { id: 'd', label: 'D' },
        { id: 'z', label: '도착' },
      ],
      tone: paint(['b', 'c', 'd'], 'plain'),
    },
    {
      say: '지금까지 **가장 가까운 곳**부터 꺼내요: C 1, B 2, D 5. 도착은 우선 21.',
      relabel: [
        { id: 'c', label: 'C · 1' },
        { id: 'b', label: 'B · 2' },
        { id: 'd', label: 'D · 5' },
        { id: 'z', label: '도착 · 21?' },
      ],
      tone: paint(['b', 'c', 'd'], 'sky'),
    },
    {
      say: 'D 를 거치면 7. 더 짧으니 **고쳐 적어요.** 세 번 거친 길이 이겼어요.',
      token: { along: ['a', 'b', 'd', 'z'] },
      relabel: [{ id: 'z', label: '도착 · 7' }],
      glow: ['z'],
    },
  ],
}

/** Choosing, undoing, pruning on the 3 × 3 job costs from the text. */
const backtrack: DiagramDef = {
  id: 'algo-backtrack',
  title: '고르고, 되돌리고, 일찍 접기',
  width: 640,
  height: 300,
  nodes: [
    box('t', 20, 14, 250, '시간: [4 2 8] [4 3 7] [3 1 6]', { h: 32, tone: 'dark' }),
    box('best', 400, 14, 220, '지금까지 최소: 없음', { h: 32 }),
    box('r', 270, 66, 100, '0', { h: 34 }),
  ],
  steps: [
    { say: '세 사람에게 일 셋을 나눠요. 왼쪽부터 다 해 볼게요.', glow: ['r'] },
    {
      say: '1번 일, 2번 일, 3번 일 순서로 고르면 4 + 3 + 6 = **13**.',
      add: [
        box('a', 60, 126, 130, '1번 일: 4', { h: 34, tone: 'sky' }),
        box('a1', 20, 186, 110, '2번: 7', { h: 34, tone: 'sky' }),
        box('a2', 20, 246, 110, '3번: 13', { h: 34, tone: 'sky' }),
        edge('ra', 'r', 'a'),
        edge('aa1', 'a', 'a1'),
        edge('a12', 'a1', 'a2'),
      ],
      relabel: [{ id: 'best', label: '지금까지 최소: 13' }],
    },
    {
      say: '돌아와서 **되돌리고** 다른 것을 골라요. 4 + 7 = 11, 여기에 1 을 더해 12.',
      add: [
        box('a3', 150, 186, 110, '3번: 11', { h: 34, tone: 'sky' }),
        box('a4', 150, 246, 110, '2번: 12', { h: 34, tone: 'sky' }),
        edge('aa3', 'a', 'a3'),
        edge('a34', 'a3', 'a4'),
      ],
      tone: paint(['a1', 'a2'], 'plain'),
      relabel: [{ id: 'best', label: '지금까지 최소: 12' }],
      glow: ['best'],
    },
    {
      say: '2번 일 2 로 시작: 2 + 4 + 6 = 12. 최소와 같으니 그대로예요.',
      add: [
        box('b', 290, 126, 130, '2번 일: 2', { h: 34, tone: 'sky' }),
        box('b1', 290, 186, 130, '1번: 6 → 12', { h: 34, tone: 'sky' }),
        edge('rb', 'r', 'b'),
        edge('bb1', 'b', 'b1'),
      ],
      tone: paint(['a', 'a3', 'a4'], 'plain'),
    },
    {
      say: '3번 일 8 로 시작해 8 + 4 = **12**. 벌써 최소 이상이라 더 안 내려가요.',
      add: [
        box('c', 480, 126, 130, '3번 일: 8', { h: 34 }),
        box('c1', 480, 186, 130, '1번: 12 → 접기', { h: 34, tone: 'warn' }),
        edge('rc', 'r', 'c'),
        edge('cc1', 'c', 'c1'),
      ],
      glow: ['c1'],
    },
    { say: '이것이 **가지치기**예요. 답은 그대로인데 볼 곳이 크게 줄어요. 답은 12.', glow: ['best', 'c1'] },
  ],
}

/** One row of the knapsack table: two of the jobs from the text. */
const dp: DiagramDef = {
  id: 'algo-dp',
  title: '표를 채우며 답 적어 두기',
  width: 640,
  height: 240,
  nodes: [
    box('h', 20, 14, 420, '시간 j 까지 썼을 때 최대 가치', { h: 32, tone: 'dark' }),
    ...cells('i', 20, 60, [0, 1, 2, 3, 4, 5, 6, 7], 56, 'muted'),
    ...cells('v', 20, 102, [0, 0, 0, 0, 0, 0, 0, 0], 56),
    box('job', 20, 170, 330, '배치 없음', { h: 36 }),
  ],
  steps: [
    { say: '아무 배치도 안 돌리면 가치는 모두 0 이에요. 여기서 시작해요.', glow: ids('v', 7) },
    {
      say: '4분짜리 (가치 8). 4분 이상 있으면 돌릴 수 있어요.',
      relabel: [
        { id: 'job', label: '배치: 4분 · 가치 8' },
        ...['v4', 'v5', 'v6', 'v7'].map((id) => ({ id, label: '8' })),
      ],
      tone: paint(['v4', 'v5', 'v6', 'v7'], 'sky'),
    },
    {
      say: '3분짜리 (가치 6). **7분 칸**부터: 안 돌리면 8, 돌리면 4분 칸의 8 + 6 = 14.',
      relabel: [
        { id: 'job', label: '배치: 3분 · 가치 6' },
        { id: 'v7', label: '14' },
      ],
      token: { along: ['v4', 'v7'] },
      glow: ['v4', 'v7'],
    },
    {
      say: '왼쪽으로 가며 채워요. 4 · 5 · 6분은 8 이 더 크고, 3분 칸은 6 이에요.',
      relabel: [{ id: 'v3', label: '6' }],
      tone: paint(['v3'], 'sky'),
      glow: ['v3'],
    },
    {
      say: '6분짜리 (가치 13) 도 봐요. 6분 칸은 13, 7분 칸은 13 보다 **14 가 커서 그대로**.',
      relabel: [
        { id: 'job', label: '배치: 6분 · 가치 13' },
        { id: 'v6', label: '13' },
      ],
      glow: ['v6', 'v7'],
    },
    {
      say: '맨 끝 칸이 답: 14. 배치 N개 × 시간 K 칸, 모든 조합을 보지 않았어요.',
      glow: ['v7'],
    },
  ],
}

export const algorithmDiagrams: DiagramDef[] = [
  bigo,
  hash,
  stackQueue,
  heap,
  twoPointers,
  binarySearch,
  graph,
  backtrack,
  dp,
]
