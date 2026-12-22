import { box, edge, ids, rows, rowY } from './helpers'
import type { DiagramDef } from './types'

/** Ranking inside each station without losing a row. */
const sqlWindow: DiagramDef = {
  id: 'sql-window',
  title: '줄을 남긴 채 순위 붙이기',
  width: 640,
  height: 330,
  nodes: [
    {
      id: 'q',
      kind: 'code',
      x: 16,
      y: 10,
      lines: ['row_number() OVER (', '  PARTITION BY station', '  ORDER BY pm10 DESC)'],
    },
    box('h', 260, 10, 260, '역 · id · pm10', { h: 28, tone: 'dark' }),
    ...rows('r', 260, 48, 260, ['강남 · 1 · 80', '판교 · 2 · 95', '강남 · 3 · 130', '판교 · 4 · 60', '강남 · 5 · 90']),
  ],
  steps: [
    { say: '제보 5줄이에요. **역마다** 미세먼지가 높은 순서로 번호를 붙일 거예요.', glow: ['h'] },
    {
      say: '`PARTITION BY station`: 같은 역끼리 한 묶음으로 봐요. 줄은 그대로 5줄이에요.',
      lines: { node: 'q', lines: [2] },
      move: [
        { id: 'r3', y: rowY(48, 1) },
        { id: 'r5', y: rowY(48, 2) },
        { id: 'r2', y: rowY(48, 3) + 14 },
        { id: 'r4', y: rowY(48, 4) + 14 },
      ],
      tone: [
        { id: 'r2', tone: 'sky' },
        { id: 'r4', tone: 'sky' },
      ],
    },
    {
      say: '`ORDER BY pm10 DESC`: **묶음 안에서만** 큰 값부터 줄을 세워요.',
      lines: { node: 'q', lines: [3] },
      move: [
        { id: 'r3', y: rowY(48, 0) },
        { id: 'r5', y: rowY(48, 1) },
        { id: 'r1', y: rowY(48, 2) },
      ],
    },
    {
      say: '묶음마다 1 부터 번호가 붙어요. 판교에서 다시 1 이 돼요.',
      lines: { node: 'q', lines: [1] },
      add: [
        box('hn', 540, 10, 60, 'rn', { h: 28, tone: 'dark' }),
        ...[1, 2, 3, 1, 2].map((n, i) =>
          box(`n${i + 1}`, 540, rowY(48, i) + (i > 2 ? 14 : 0), 60, String(n), { h: 28, tone: 'sky' }),
        ),
      ],
      glow: ['n1', 'n4'],
    },
    {
      say: '바깥에서 `WHERE rn = 1`. 역마다 최고 제보의 **id 까지** 그대로 남아요.',
      remove: ['r5', 'r1', 'r4', 'n2', 'n3', 'n5'],
      glow: ['r3', 'r2', 'n1', 'n4'],
    },
    {
      say: '`GROUP BY` 였다면 역과 최고치만 남아요. **어느 제보였는지는** 알 수 없어요.',
      add: [
        box('g', 16, 230, 200, 'GROUP BY 의 결과', { h: 28, tone: 'dark' }),
        box('g1', 16, 264, 95, '강남 · 130', { h: 28 }),
        box('g2', 121, 264, 95, '판교 · 95', { h: 28 }),
      ],
      dim: ['r3', 'r2', 'n1', 'n4'],
    },
  ],
}

/** Named steps, then a recursive query growing one row at a time. */
const sqlCte: DiagramDef = {
  id: 'sql-cte',
  title: 'WITH: 단계에 이름 붙이기, 그리고 재귀',
  width: 640,
  height: 290,
  nodes: [
    box('src', 20, 30, 150, 'commute_reports', { tone: 'dark' }),
    box('daily', 240, 30, 150, 'daily: 날짜별 평균'),
    box('all', 240, 110, 150, 'overall: 전체 평균'),
    box('out', 460, 70, 160, '평균보다 나쁜 날', { tone: 'sky' }),
    edge('e1', 'src', 'daily'),
    edge('e2', 'daily', 'all'),
    edge('e3', 'daily', 'out'),
    edge('e4', 'all', 'out'),
  ],
  steps: [
    {
      say: '첫 단계 `daily`: 원본에서 날짜별 평균을 만들고 이름을 붙여요.',
      token: { along: ['src', 'daily'] },
      glow: ['daily'],
    },
    {
      say: '다음 단계 `overall` 은 `daily` 를 **표처럼** 다시 읽어요.',
      token: { along: ['daily', 'all'] },
      glow: ['all'],
    },
    {
      say: '마지막 SELECT 가 둘을 비교해요. 위에서 아래로 읽으면 끝이에요.',
      token: { along: ['all', 'out'] },
      glow: ['daily', 'all', 'out'],
    },
    {
      say: '**재귀**는 달라요. 시작 줄 하나를 만들고, 자기 결과를 다시 읽어요.',
      remove: ['src', 'daily', 'all', 'out', 'e1', 'e2', 'e3', 'e4'],
      add: [
        {
          id: 'q',
          kind: 'code',
          x: 20,
          y: 30,
          lines: [
            'WITH RECURSIVE days AS (',
            "  SELECT date '2026-11-01'",
            '  UNION ALL',
            '  SELECT day + 1 FROM days',
            "  WHERE day < '2026-11-04'",
            ')',
          ],
        },
        box('d1', 400, 30, 160, '11-01', { h: 34, tone: 'sky' }),
      ],
      lines: { node: 'q', lines: [2] },
    },
    {
      say: '방금 나온 줄에 하루를 더해 다음 줄을 만들어요.',
      lines: { node: 'q', lines: [4] },
      add: [box('d2', 400, 90, 160, '11-02', { h: 34 }), edge('f1', 'd1', 'd2')],
      token: { along: ['d1', 'd2'] },
    },
    {
      say: '새 줄이 나오는 동안 되풀이해요. 몇 번인지 미리 몰라도 돼요.',
      lines: { node: 'q', lines: [4] },
      add: [
        box('d3', 400, 150, 160, '11-03', { h: 34 }),
        box('d4', 400, 210, 160, '11-04', { h: 34 }),
        edge('f2', 'd2', 'd3'),
        edge('f3', 'd3', 'd4'),
      ],
      token: { along: ['d2', 'd3', 'd4'] },
    },
    {
      say: '조건이 거짓이면 새 줄이 없어요. **그래서 멈춰요.** 조건이 없으면 끝나지 않아요.',
      lines: { node: 'q', lines: [5] },
      tone: [{ id: 'd4', tone: 'dark' }],
      glow: ['d4'],
    },
  ],
}

/** Three ways a database joins two tables. */
const sqlPlan: DiagramDef = {
  id: 'sql-plan',
  title: '같은 JOIN, 세 가지 방식',
  width: 640,
  height: 330,
  nodes: [
    box('ha', 20, 16, 170, '제보 (member_id)', { h: 28, tone: 'dark' }),
    ...rows('a', 20, 54, 170, ['제보 1 · 회원 3', '제보 2 · 회원 1', '제보 3 · 회원 3', '제보 4 · 회원 2']),
    box('hb', 450, 16, 170, '회원 (id)', { h: 28, tone: 'dark' }),
    ...rows('b', 450, 54, 170, ['회원 1', '회원 2', '회원 3', '회원 4']),
    {
      id: 'n',
      kind: 'bar',
      x: 20,
      y: 236,
      w: 480,
      value: 0,
      max: 220000,
      label: '제보 20만 줄일 때 회원을 찾아가는 횟수',
    },
  ],
  steps: [
    { say: '제보의 회원 번호로 회원을 찾아 이어요. 방식은 세 가지예요.', glow: ['ha', 'hb'] },
    {
      say: '**Nested Loop**: 제보 한 줄마다 회원을 찾아가요. 한두 줄이면 제일 빨라요.',
      token: { along: ['a1', 'b3'] },
      glow: ['a1', 'b3'],
      add: [box('m', 230, 104, 180, '한 줄마다 찾기', { tone: 'sky' })],
    },
    {
      say: '하지만 제보가 20만 줄이면 **20만 번** 찾아가야 해요.',
      token: { along: ['a2', 'b1'], count: 3 },
      bars: [{ id: 'n', value: 200000 }],
      tone: [{ id: 'm', tone: 'warn' }],
    },
    {
      say: '**Hash Join**: 작은 쪽 (회원) 을 한 번 읽어 해시 표를 만들어요.',
      relabel: [{ id: 'm', label: '해시 표: 번호 → 회원' }],
      tone: [{ id: 'm', tone: 'dark' }],
      token: { along: ['b2', 'm'], count: 3 },
      bars: [{ id: 'n', value: 0 }],
    },
    {
      say: '그다음 큰 쪽을 한 번 훑으며 해시 표에서 바로 꺼내요. **각 표를 한 번씩**만 읽어요.',
      token: { along: ['a2', 'm'], count: 4 },
      glow: ['m'],
    },
    {
      say: '**Merge Join**: 양쪽을 번호 순으로 놓고 지퍼처럼 맞춰요.',
      relabel: [
        { id: 'm', label: '나란히 내려가기' },
        { id: 'a1', label: '제보 2 · 회원 1' },
        { id: 'a2', label: '제보 4 · 회원 2' },
        { id: 'a3', label: '제보 1 · 회원 3' },
        { id: 'a4', label: '제보 3 · 회원 3' },
      ],
      tone: [{ id: 'm', tone: 'sky' }],
      glow: ['a1', 'b1'],
    },
    {
      say: '정렬이 이미 돼 있으면 (인덱스) 싸요. 고르는 건 DB, 확인은 `EXPLAIN` 이에요.',
      glow: [...ids('a', 4), 'b1', 'b2', 'b3'],
    },
  ],
}

/** Two sessions on a time line: what each isolation level sees. */
const sqlIsolation: DiagramDef = {
  id: 'sql-isolation',
  title: '같은 질문을 두 번: 격리 수준마다 다른 답',
  width: 640,
  height: 300,
  nodes: [
    box('ha', 20, 16, 260, '리포트 (READ COMMITTED)', { h: 32, tone: 'dark' }),
    box('hb', 360, 16, 260, '주문 처리', { h: 32, tone: 'dark' }),
  ],
  steps: [
    {
      say: '리포트가 매출을 읽어요. 지금은 100 이에요.',
      add: [box('a1', 20, 64, 260, 'SELECT sum → 100', { h: 34 })],
      glow: ['a1'],
    },
    {
      say: '그사이 다른 트랜잭션이 주문을 넣고 **COMMIT** 했어요.',
      add: [box('b1', 360, 108, 260, 'INSERT 50 · COMMIT', { h: 34, tone: 'sky' })],
      glow: ['b1'],
    },
    {
      say: '리포트가 다시 읽으니 150. **문장마다 새로** 보기 때문이에요. 합계가 안 맞아요.',
      add: [box('a2', 20, 152, 260, 'SELECT sum → 150', { h: 34, tone: 'warn' })],
      token: { along: ['b1', 'a2'] },
    },
    {
      say: '`REPEATABLE READ` 로 다시 해 봐요. 처음 읽을 때 **사진**을 찍어요.',
      remove: ['a2', 'b1'],
      relabel: [{ id: 'ha', label: '리포트 (REPEATABLE READ)' }],
      add: [box('snap', 20, 230, 260, '사진: 매출 100', { h: 34 })],
      token: { along: ['a1', 'snap'] },
    },
    {
      say: '이번에도 그사이 주문이 들어와 **COMMIT** 됐어요.',
      add: [box('b2', 360, 108, 260, 'INSERT 50 · COMMIT', { h: 34, tone: 'sky' })],
      glow: ['b2'],
    },
    {
      say: '리포트는 사진을 봐요. 또 100. **끝까지 같은 시점**이라 숫자가 맞아요.',
      add: [box('a3', 20, 152, 260, 'SELECT sum → 100', { h: 34, tone: 'sky' })],
      token: { along: ['snap', 'a3'] },
      glow: ['a3', 'snap'],
    },
    {
      say: '주문 처리는 기다리지 않았어요. 옛 판과 새 판이 **함께** 있으니까요 (MVCC).',
      add: [box('now', 360, 230, 260, '지금: 매출 150', { h: 34 })],
      glow: ['snap', 'now'],
    },
  ],
}

/** A deadlock, and the same work with one lock order. */
const sqlLocks: DiagramDef = {
  id: 'sql-locks',
  title: '교착이 생기는 순서, 안 생기는 순서',
  width: 640,
  height: 280,
  nodes: [
    box('A', 20, 50, 150, '송금 A: 1 → 2', { h: 44 }),
    box('B', 20, 170, 150, '송금 B: 2 → 1', { h: 44 }),
    box('r1', 440, 50, 170, '1번 계좌', { h: 44 }),
    box('r2', 440, 170, 170, '2번 계좌', { h: 44 }),
  ],
  steps: [
    { say: '송금 둘이 동시에 시작해요. 계좌 두 줄을 차례로 잠가야 해요.', glow: ['A', 'B'] },
    {
      say: 'A 는 1번을, B 는 2번을 먼저 잠갔어요. 여기까지는 괜찮아요.',
      add: [edge('l1', 'A', 'r1', { label: '잠금' }), edge('l2', 'B', 'r2', { label: '잠금' })],
      relabel: [
        { id: 'r1', label: '1번 계좌 (A 가 잠금)' },
        { id: 'r2', label: '2번 계좌 (B 가 잠금)' },
      ],
      tone: [
        { id: 'r1', tone: 'sky' },
        { id: 'r2', tone: 'sky' },
      ],
    },
    {
      say: 'A 는 2번을, B 는 1번을 기다려요. **서로 상대가 놓기만** 기다려요.',
      add: [edge('w1', 'A', 'r2', { dashed: true }), edge('w2', 'B', 'r1', { dashed: true })],
      tone: [
        { id: 'A', tone: 'warn' },
        { id: 'B', tone: 'warn' },
      ],
    },
    {
      say: '1초 뒤 DB 가 알아채고 하나를 취소해요: `deadlock detected`. A 는 끝나요.',
      remove: ['l2', 'w2', 'w1'],
      add: [edge('l3', 'A', 'r2')],
      relabel: [
        { id: 'B', label: 'B 취소됨' },
        { id: 'r2', label: '2번 계좌 (A 가 잠금)' },
      ],
      tone: [{ id: 'A', tone: 'plain' }],
    },
    {
      say: '예방: **둘 다 작은 번호부터** 잠가요. 처음부터 다시 볼게요.',
      remove: ['l3', 'l1'],
      relabel: [
        { id: 'B', label: '송금 B: 1 먼저' },
        { id: 'r1', label: '1번 계좌' },
        { id: 'r2', label: '2번 계좌' },
      ],
      tone: [
        { id: 'B', tone: 'plain' },
        { id: 'r1', tone: 'plain' },
        { id: 'r2', tone: 'plain' },
      ],
      glow: ['A', 'B'],
    },
    {
      say: 'A 가 1번을 잠그면 B 는 1번 앞에서 기다려요. **2번은 비어 있어요.**',
      add: [edge('k1', 'A', 'r1', { label: '잠금' }), edge('k2', 'B', 'r1', { dashed: true })],
      relabel: [{ id: 'r1', label: '1번 계좌 (A 가 잠금)' }],
      tone: [{ id: 'r1', tone: 'sky' }],
    },
    {
      say: 'A 는 2번까지 잠그고 끝내요. 그다음 B 차례예요. 고리가 생기지 않아요.',
      add: [edge('k3', 'A', 'r2')],
      relabel: [{ id: 'r2', label: '2번 계좌 (A 가 잠금)' }],
      tone: [{ id: 'r2', tone: 'sky' }],
      glow: ['A'],
    },
  ],
}

/** One wide table split so that each fact is written once. */
const sqlNormalize: DiagramDef = {
  id: 'sql-normalize',
  title: '한 사실은 한 곳에만',
  width: 640,
  height: 300,
  nodes: [
    box('h', 20, 16, 600, '주문 · 고객 · 고객 주소 · 상품 · 판매 가격', { h: 28, tone: 'dark' }),
    ...rows('w', 20, 54, 600, [
      '101 · 김민준 · 서울 · 우산 · 9,900',
      '102 · 김민준 · 서울 · 텀블러 · 15,000',
      '103 · 이서연 · 부산 · 우산 · 9,900',
    ]),
  ],
  steps: [
    { say: '한 표에 다 적었어요. 김민준의 주소가 **두 줄**에 있어요.', glow: ['w1', 'w2'] },
    {
      say: '이사해서 한 줄만 고치면? 같은 사람의 주소가 **둘**이 돼요.',
      relabel: [{ id: 'w1', label: '101 · 김민준 · 대구 · 우산 · 9,900' }],
      tone: [
        { id: 'w1', tone: 'warn' },
        { id: 'w2', tone: 'warn' },
      ],
    },
    {
      say: '주소는 **고객이** 정해요. 고객 표로 떼어 내요.',
      relabel: [
        { id: 'h', label: '주문 · 고객 번호 · 상품 · 판매 가격' },
        { id: 'w1', label: '101 · 고객 1 · 우산 · 9,900' },
        { id: 'w2', label: '102 · 고객 1 · 텀블러 · 15,000' },
        { id: 'w3', label: '103 · 고객 2 · 우산 · 9,900' },
      ],
      tone: [
        { id: 'w1', tone: 'plain' },
        { id: 'w2', tone: 'plain' },
      ],
      add: [
        box('hc', 20, 184, 280, '고객: 번호 · 이름 · 주소', { h: 28, tone: 'dark' }),
        ...rows('c', 20, 220, 280, ['1 · 김민준 · 대구', '2 · 이서연 · 부산'], { tone: 'sky' }),
      ],
    },
    { say: '이제 주소는 한 줄만 고치면 돼요. 어긋날 곳이 없어요.', glow: ['c1'] },
    {
      say: '상품 이름도 **상품이** 정해요. 상품 표로 떼어 내요.',
      relabel: [
        { id: 'h', label: '주문 · 고객 번호 · 상품 번호 · 판매 가격' },
        { id: 'w1', label: '101 · 고객 1 · 상품 3 · 9,900' },
        { id: 'w2', label: '102 · 고객 1 · 상품 4 · 15,000' },
        { id: 'w3', label: '103 · 고객 2 · 상품 3 · 9,900' },
      ],
      add: [
        box('hp', 340, 184, 280, '상품: 번호 · 이름 · 지금 가격', { h: 28, tone: 'dark' }),
        ...rows('p', 340, 220, 280, ['3 · 우산 · 9,900', '4 · 텀블러 · 15,000'], { tone: 'sky' }),
      ],
    },
    {
      say: '우산 값이 올라도 주문의 **판매 가격은 그대로**. 그때 얼마였는지는 다른 사실이에요.',
      relabel: [{ id: 'p1', label: '3 · 우산 · 11,000' }],
      glow: ['p1', 'w1', 'w3'],
    },
  ],
}

export const sqlAdvancedDiagrams: DiagramDef[] = [sqlWindow, sqlCte, sqlPlan, sqlIsolation, sqlLocks, sqlNormalize]
