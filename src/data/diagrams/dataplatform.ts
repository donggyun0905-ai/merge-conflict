import { box, edge, rowY } from './helpers'
import type { DiagramDef, DNode } from './types'

/** Miss → DB, keep with a TTL, hit, stale value, invalidate. */
const redisCache: DiagramDef = {
  id: 'redis-cache',
  title: '캐시: TTL 과 무효화',
  width: 640,
  height: 260,
  nodes: [
    box('app', 16, 110, 110, '앱', { tone: 'dark' }),
    box('redis', 200, 20, 210, 'Redis: 비어 있음'),
    box('db', 200, 200, 210, 'DB: 3분 뒤 도착'),
    edge('e-r', 'app', 'redis'),
    edge('e-d', 'app', 'db'),
    { id: 'ttl', kind: 'bar', x: 440, y: 44, w: 140, value: 0, max: 30, label: 'TTL (초)' },
  ],
  steps: [
    {
      say: '처음엔 Redis 에 없어요 (**miss**). 느린 DB 에서 가져와요.',
      token: { along: ['app', 'redis', 'app', 'db'] },
      glow: ['db'],
    },
    {
      cmd: `SET bus:arrival:101 '{"bus":"146","min":3}' EX 30`,
      say: '가져온 값을 Redis 에 **30초** 동안 둬요 (`EX 30`).',
      token: { along: ['db', 'app', 'redis'] },
      relabel: [{ id: 'redis', label: 'Redis: 3분 뒤 도착' }],
      tone: [{ id: 'redis', tone: 'sky' }],
      bars: [{ id: 'ttl', value: 30 }],
    },
    {
      say: '다음 조회는 Redis 에서 바로 (**hit**). DB 는 쉬어요.',
      token: { along: ['app', 'redis'], count: 3 },
      glow: ['redis'],
      dim: ['db'],
      bars: [{ id: 'ttl', value: 18 }],
    },
    {
      say: '원본이 바뀌어도 캐시는 몰라요. TTL 동안은 **옛 값**이 보여요.',
      relabel: [{ id: 'db', label: 'DB: 1분 뒤 도착' }],
      tone: [{ id: 'redis', tone: 'warn' }],
      glow: ['db', 'redis'],
      bars: [{ id: 'ttl', value: 12 }],
    },
    {
      cmd: 'DEL bus:arrival:101',
      say: '원본을 바꿀 때 캐시를 **지우면** (무효화) 다음 조회가 새 값을 가져와요.',
      relabel: [{ id: 'redis', label: 'Redis: 비어 있음' }],
      tone: [{ id: 'redis', tone: 'plain' }],
      bars: [{ id: 'ttl', value: 0 }],
      token: { along: ['app', 'redis', 'app', 'db'] },
    },
    {
      cmd: 'TTL bus:arrival:101',
      say: '`-2` 는 키 없음, `-1` 은 만료 없음. 보통은 지우기 + TTL 을 **둘 다** 써요.',
      relabel: [{ id: 'redis', label: 'Redis: 1분 뒤 도착' }],
      tone: [{ id: 'redis', tone: 'sky' }],
      bars: [{ id: 'ttl', value: 30 }],
      token: { along: ['db', 'app', 'redis'] },
    },
  ],
}

/** COLLSCAN → IXSCAN + SORT → ESR compound index without SORT; drop the prefix index. */
const mongoIndex: DiagramDef = {
  id: 'mongo-index',
  title: 'COLLSCAN · IXSCAN · 복합 인덱스',
  width: 640,
  height: 270,
  nodes: [
    {
      id: 'q',
      kind: 'code',
      x: 16,
      y: 16,
      lines: ['db.messages.find({ userId: 42 })', '  .sort({ sentAt: -1 }).limit(20)'],
    },
    box('plan', 330, 21, 290, 'COLLSCAN: 컬렉션 전체', { tone: 'warn' }),
    { id: 'docs', kind: 'bar', x: 330, y: 110, w: 220, value: 120000, max: 120000, label: '읽은 문서 수' },
  ],
  steps: [
    {
      cmd: "explain('executionStats')",
      say: '`explain` 의 **COLLSCAN** 은 컬렉션 전체를 다 읽었다는 뜻이에요.',
      glow: ['plan', 'docs'],
    },
    {
      cmd: 'db.messages.createIndex({ userId: 1 })',
      say: 'userId 인덱스가 생기면 **IXSCAN**: 42 인 문서만 찾아가요.',
      add: [
        box('i1', 16, rowY(96, 0), 250, 'userId 41 · 3/02', { h: 28 }),
        box('i2', 16, rowY(96, 1), 250, 'userId 42 · 3/01', { h: 28 }),
        box('i3', 16, rowY(96, 2), 250, 'userId 42 · 3/07', { h: 28 }),
        box('i4', 16, rowY(96, 3), 250, 'userId 42 · 3/04', { h: 28 }),
        box('i5', 16, rowY(96, 4), 250, 'userId 43 · 3/05', { h: 28 }),
        box('ix1', 330, 170, 220, 'userId_1', { h: 32 }),
      ],
      relabel: [{ id: 'plan', label: 'IXSCAN → SORT' }],
      tone: [{ id: 'plan', tone: 'plain' }],
      bars: [{ id: 'docs', value: 1200 }],
      glow: ['i2', 'i3', 'i4'],
    },
    {
      say: '그런데 날짜 순서가 뒤섞여서 **SORT** 단계가 메모리에서 다시 정렬해요.',
      tone: [{ id: 'plan', tone: 'warn' }],
      glow: ['i2', 'i3', 'i4', 'plan'],
    },
    {
      cmd: 'db.messages.createIndex({ userId: 1, sentAt: -1 })',
      say: '**ESR**: 같다 (userId) → 정렬 (sentAt). 인덱스 안에서 이미 정렬돼 있어요.',
      move: [
        { id: 'i3', y: rowY(96, 1) },
        { id: 'i4', y: rowY(96, 2) },
        { id: 'i2', y: rowY(96, 3) },
      ],
      add: [box('ix2', 330, 214, 220, 'userId_1_sentAt_-1', { h: 32, tone: 'sky' })],
      glow: ['ix2'],
    },
    {
      say: '**SORT** 가 사라지고 limit 만큼만 읽어요.',
      relabel: [{ id: 'plan', label: 'IXSCAN → LIMIT (SORT 없음)' }],
      tone: [{ id: 'plan', tone: 'sky' }],
      bars: [{ id: 'docs', value: 20 }],
      glow: ['plan', 'docs'],
    },
    {
      cmd: "db.messages.dropIndex('userId_1')",
      say: '새 인덱스의 앞부분과 같은 `userId_1` 은 쓰기 비용만 들어요. 지워요.',
      relabel: [{ id: 'ix1', label: 'userId_1: 지움' }],
      tone: [{ id: 'ix1', tone: 'muted' }],
      glow: ['ix1'],
    },
  ],
}

const slot = (i: number) => rowY(48, i)
const member = (id: string, i: number, label: string): DNode => box(id, 28, slot(i), 276, label, { h: 28 })

/** A sorted set stays in score order; ZINCRBY reorders, ZUNIONSTORE sums days into a week. */
const redisZset: DiagramDef = {
  id: 'redis-zset',
  title: 'Sorted Set 랭킹',
  width: 640,
  height: 270,
  nodes: [
    box('day', 16, 16, 300, 'walk:day:2026-03-02', { h: 180, top: true }),
    member('u3', 0, 'user:3   9,100'),
    member('u9', 1, 'user:9   7,400'),
    member('u5', 2, 'user:5   4,050'),
  ],
  steps: [
    { say: '**ZSET** 은 멤버마다 점수가 있고, 늘 **점수 순서**로 놓여요.', glow: ['day'] },
    {
      cmd: 'ZINCRBY walk:day:2026-03-02 3200 user:17',
      say: '`ZINCRBY` 는 점수를 더해요. 없던 멤버면 새로 들어가요.',
      add: [member('u17', 3, 'user:17   3,200')],
      glow: ['u17'],
    },
    {
      cmd: 'ZINCRBY walk:day:2026-03-02 4500 user:17',
      say: '점수가 오르면 순위도 바로 바뀌어요. DB 에서 매번 정렬할 필요가 없어요.',
      relabel: [{ id: 'u17', label: 'user:17   7,700' }],
      move: [
        { id: 'u17', y: slot(1) },
        { id: 'u9', y: slot(2) },
        { id: 'u5', y: slot(3) },
      ],
      glow: ['u17'],
    },
    {
      cmd: 'ZREVRANGE walk:day:2026-03-02 0 9 WITHSCORES',
      say: '`ZREVRANGE 0 9` 는 높은 순 1~10위, `ZREVRANK` 는 내 순위 (0 부터).',
      add: [box('rank', 360, 48, 260, 'ZREVRANK user:17 → 1', { h: 32, tone: 'sky' })],
      glow: ['u3', 'u17', 'u9', 'u5'],
    },
    {
      cmd: 'ZUNIONSTORE walk:week:2026-W10 5 walk:day:2026-03-02 …',
      say: '날짜 키 여러 개를 합치면 주간 랭킹. 같은 멤버는 **점수 합**이에요.',
      add: [
        box('week', 360, 100, 264, 'walk:week:2026-W10', { h: 112, top: true }),
        box('w17', 372, 132, 240, 'user:17   31,200', { h: 28 }),
        box('w3', 372, 166, 240, 'user:3   28,000', { h: 28 }),
        edge('e-w', 'day', 'week', { label: 'SUM' }),
      ],
      token: { along: ['day', 'week'], count: 3 },
      glow: ['week'],
    },
    {
      cmd: 'EXPIRE walk:day:2026-03-02 691200',
      say: '기간이 끝난 키는 쓸모없어요. `EXPIRE` 로 수명을 정해 메모리를 지켜요.',
      relabel: [{ id: 'day', label: 'walk:day:2026-03-02 (8일 뒤 지움)' }],
      tone: [{ id: 'day', tone: 'muted' }],
      glow: ['day'],
    },
  ],
}

const doc = (id: string, i: number, label: string): DNode => box(id, 28, rowY(48, i, 28, 8), 296, label, { h: 28 })

/** Count shapes, back up, migrate with $rename/$set, then catch the typo shape the first pass missed. */
const mongoMigration: DiagramDef = {
  id: 'mongo-migration',
  title: '섞인 문서 모양을 새 모양으로',
  width: 640,
  height: 250,
  nodes: [
    box('coll', 16, 16, 320, 'members', { h: 200, top: true }),
    doc('m1', 0, '{ name, phone }'),
    doc('m2', 1, '{ name, phone }'),
    doc('m3', 2, '{ name, tel }'),
    { ...doc('m4', 3, '{ profile, contact, v: 2 }'), tone: 'sky' } as DNode,
  ],
  steps: [
    {
      say: '문서마다 모양이 달라도 저장돼요. 시간이 지나면 **옛 · 새 · 오타** 모양이 섞여요.',
      glow: ['m3'],
    },
    {
      cmd: 'db.members.countDocuments({ schemaVersion: { $exists: false } })',
      say: '먼저 **모양별로 세요**. `$exists` 로 버전이 없는 옛 문서만 골라요.',
      add: [box('count', 370, 48, 250, 'schemaVersion 없음: 3', { h: 32 })],
      glow: ['m1', 'm2', 'm3', 'count'],
    },
    {
      cmd: "db.members.aggregate([{ $out: 'members_backup_0306' }])",
      say: '이관 전에 통째로 **백업**해요. 날짜를 붙여 이름이 안 겹치게.',
      add: [box('backup', 370, 100, 250, 'members_backup_0306', { tone: 'dark' }), edge('e-b', 'coll', 'backup')],
      token: { along: ['coll', 'backup'], count: 3 },
    },
    {
      cmd: "updateMany(…, { $rename: { name: 'profile.name', phone: 'contact.phone' } … })",
      say: '`$rename` 로 필드를 옮기고 `$set` 으로 schemaVersion 을 2로.',
      relabel: [
        { id: 'm1', label: '{ profile, contact, v: 2 }' },
        { id: 'm2', label: '{ profile, contact, v: 2 }' },
        { id: 'm3', label: '{ profile, tel, v: 2 }' },
        { id: 'count', label: 'schemaVersion 없음: 0' },
      ],
      tone: [
        { id: 'm1', tone: 'sky' },
        { id: 'm2', tone: 'sky' },
        { id: 'm3', tone: 'sky' },
      ],
    },
    {
      cmd: 'db.members.countDocuments({ tel: { $exists: true } })',
      say: '`tel` 오타 문서는 `phone` 규칙에 안 걸려 **빠졌어요**. 모양을 세서 알아챘어요.',
      relabel: [{ id: 'count', label: 'tel 있음: 1' }],
      tone: [{ id: 'm3', tone: 'warn' }],
      glow: ['m3', 'count'],
    },
    {
      cmd: "updateMany({ tel: { $exists: true } }, { $rename: { tel: 'contact.phone' } })",
      say: '빠진 모양은 따로 한 번 더. 끝나면 모양별 개수를 **다시** 세요.',
      relabel: [
        { id: 'm3', label: '{ profile, contact, v: 2 }' },
        { id: 'count', label: 'tel 있음: 0' },
      ],
      tone: [{ id: 'm3', tone: 'sky' }],
      glow: ['m3'],
    },
  ],
}

/** Two servers race for one coupon; SET NX PX; expiry; deleting someone else's lock; Lua; SADD. */
const redisLock: DiagramDef = {
  id: 'redis-lock',
  title: '분산 락으로 한 번만 발급',
  width: 640,
  height: 250,
  nodes: [
    box('a', 16, 30, 140, '서버 A'),
    box('b', 16, 190, 140, '서버 B'),
    box('lock', 250, 110, 190, 'lock:coupon: 비어 있음'),
    box('coupon', 480, 110, 140, '쿠폰 1장 남음', { tone: 'sky' }),
    edge('e-a', 'a', 'lock'),
    edge('e-b', 'b', 'lock'),
    edge('e-c', 'lock', 'coupon'),
  ],
  steps: [
    {
      say: '락이 없으면 A · B 가 둘 다 "남았네" 보고 발급해서 **두 번** 나가요.',
      token: { along: ['a', 'coupon'] },
      relabel: [{ id: 'coupon', label: '쿠폰: 2번 나감' }],
      tone: [{ id: 'coupon', tone: 'warn' }],
    },
    {
      cmd: 'SET lock:coupon <A 토큰> NX PX 3000',
      say: '`NX`: 아무도 안 잡았을 때만. A 가 잡았어요. 3초 뒤엔 저절로 풀려요.',
      relabel: [
        { id: 'lock', label: 'lock: A (3초)' },
        { id: 'coupon', label: '쿠폰 1장 남음' },
      ],
      tone: [
        { id: 'lock', tone: 'sky' },
        { id: 'coupon', tone: 'sky' },
      ],
      token: { along: ['a', 'lock'] },
    },
    {
      cmd: 'SET lock:coupon <B 토큰> NX PX 3000',
      say: 'B 도 잡으려 하지만 이미 있어서 **실패**. 기다렸다 다시 해요.',
      token: { along: ['b', 'lock'] },
      tone: [{ id: 'b', tone: 'muted' }],
    },
    {
      say: 'A 가 너무 오래 걸리면 `PX 3000` 이 지나 락이 **저절로** 풀려요.',
      relabel: [{ id: 'lock', label: 'lock: 비어 있음' }],
      tone: [{ id: 'lock', tone: 'plain' }],
      glow: ['lock'],
    },
    {
      cmd: 'DEL lock:coupon',
      say: '그새 B 가 잡았는데 A 가 그냥 `DEL` 하면 **B 의 락**을 지워 버려요.',
      relabel: [{ id: 'lock', label: 'lock: B → A 가 지움' }],
      tone: [
        { id: 'lock', tone: 'warn' },
        { id: 'b', tone: 'plain' },
      ],
      token: { along: ['a', 'lock'] },
    },
    {
      say: '그래서 토큰이 **내 것일 때만** 지워요. 읽고 비교하고 지우기를 Lua 로 한 번에.',
      add: [
        { id: 'lua', kind: 'code', x: 250, y: 176, lines: ['if get(KEYS[1]) == ARGV[1]', 'then del(KEYS[1]) else 0'] },
      ],
      relabel: [{ id: 'lock', label: 'lock: B (그대로)' }],
      tone: [{ id: 'lock', tone: 'sky' }],
      glow: ['lua'],
    },
    {
      cmd: 'SADD coupon:issued user:7',
      say: '받은 사람은 Set 에 기록해요. 같은 멤버는 두 번 안 들어가요.',
      add: [
        box('issued', 480, 30, 140, 'issued (Set)', { tone: 'sky' }),
        edge('e-i', 'coupon', 'issued', { dashed: true }),
      ],
      glow: ['issued'],
    },
  ],
}

const rule = (id: string, i: number, label: string): DNode => box(id, 232, rowY(48, i, 32, 10), 196, label, { h: 32 })

/** A file goes through rule checks before the lake; counts per rule, including zeros, go back as a report. */
const dataQuality: DiagramDef = {
  id: 'data-quality',
  title: '넣기 전에 검사',
  width: 640,
  height: 260,
  nodes: [
    box('file', 16, 110, 160, 'orders_0307.csv', { tone: 'dark' }),
    box('gate', 220, 16, 220, '검사 규칙', { h: 228, top: true }),
    rule('q1', 0, '중복: ?'),
    rule('q2', 1, '범위 (amount ≤ 0): ?'),
    rule('q3', 2, '빈 값 (user_id): ?'),
    rule('q4', 3, '허용 값 (status): ?'),
    box('lake', 490, 110, 134, '레이크', { tone: 'muted' }),
    edge('e-f', 'file', 'gate'),
    edge('e-l', 'gate', 'lake'),
  ],
  steps: [
    {
      say: '밖에서 온 파일은 레이크에 **넣기 전에** 검사해요. 들어가면 퍼져요.',
      token: { along: ['file', 'gate'] },
      glow: ['gate'],
    },
    {
      cmd: "SUMMARIZE SELECT * FROM 'orders_0307.csv';",
      say: '`SUMMARIZE` 로 열마다 최솟값 · 최댓값 · NULL 비율부터 봐요.',
      glow: ['file'],
    },
    {
      cmd: 'SELECT count(*) - count(DISTINCT order_id) …',
      say: '규칙마다 **몇 줄**이 걸리는지 세요. 125 − 120 = 중복 5줄.',
      relabel: [{ id: 'q1', label: '중복: 5' }],
      tone: [{ id: 'q1', tone: 'warn' }],
      glow: ['q1'],
    },
    {
      cmd: '… WHERE amount <= 0 UNION ALL … WHERE user_id IS NULL',
      say: '음수 금액 2줄, 빈 user_id 0줄, 이상한 status 1줄.',
      relabel: [
        { id: 'q2', label: '범위 (amount ≤ 0): 2' },
        { id: 'q3', label: '빈 값 (user_id): 0' },
        { id: 'q4', label: '허용 값 (status): 1' },
      ],
      tone: [
        { id: 'q2', tone: 'warn' },
        { id: 'q4', tone: 'warn' },
      ],
    },
    {
      say: '0 인 규칙도 남겨요. "검사해서 문제없음" 과 "검사 안 함" 은 달라요.',
      tone: [{ id: 'q3', tone: 'sky' }],
      glow: ['q3'],
    },
    {
      say: '걸린 줄은 조용히 지우지 말고, 몇 줄을 왜 뺐는지 보낸 쪽에 알려요.',
      add: [box('report', 490, 200, 134, '보고서', { tone: 'sky' }), edge('e-r', 'gate', 'report')],
      token: { along: ['gate', 'report'] },
      glow: ['report'],
    },
  ],
}

const task = (n: number, value: number) => ({
  id: `t${n}`,
  kind: 'bar' as const,
  x: 16,
  y: 40 + (n - 1) * 50,
  w: 300,
  value,
  max: 41,
  label: `태스크 ${n} (분)`,
})

/** One hot key makes one task the long pole; salting spreads it and a two-step sum keeps the answer. */
const batchSkew: DiagramDef = {
  id: 'batch-skew',
  title: '쏠린 태스크와 소금 치기',
  width: 640,
  height: 240,
  nodes: [task(1, 5), task(2, 6), task(3, 41), task(4, 5), box('k', 420, 30, 200, 'user 7 → 태스크 3', { h: 36 })],
  steps: [
    { say: '같은 키는 **같은 태스크**로 가요. user 7 이 이벤트의 3분의 1이에요.', glow: ['t3', 'k'] },
    {
      say: '전체는 **가장 느린 태스크**를 기다려요. 41분짜리 하나 때문에 41분.',
      add: [box('total', 420, 86, 200, '전체: 41분', { h: 36, tone: 'warn' })],
      glow: ['t3', 'total'],
    },
    {
      say: '태스크를 늘려도 user 7 은 한 곳에 모여요. 그 하나는 **줄지 않아요**.',
      relabel: [{ id: 'total', label: '태스크 ×4: 여전히 41분' }],
      glow: ['k'],
    },
    {
      cmd: 'CASE WHEN user_id = 7 THEN event_id % 8 ELSE hash(user_id) % 8 END',
      say: '**소금**: 몰린 키만 event_id 로 조각내 여러 태스크에 흩어요.',
      bars: [
        { id: 't1', value: 15 },
        { id: 't2', value: 16 },
        { id: 't3', value: 14 },
        { id: 't4', value: 15 },
      ],
      relabel: [
        { id: 'k', label: 'user 7 → 태스크 1~4' },
        { id: 'total', label: '전체: 16분' },
      ],
      tone: [{ id: 'total', tone: 'sky' }],
    },
    {
      say: '집계는 두 단계: (키, 조각) 별로 세고, 조각을 빼고 다시 더해요. 답은 같아요.',
      add: [
        {
          id: 'sum',
          kind: 'code',
          x: 380,
          y: 150,
          lines: ['GROUP BY user_id, salt → n', 'GROUP BY user_id → sum(n)'],
        },
      ],
      glow: ['sum'],
    },
  ],
}

const sales = (id: string, i: number, label: string, tone?: 'warn' | 'sky' | 'muted'): DNode =>
  box(id, 252, rowY(48, i, 30, 8), 360, label, { h: 30, ...(tone ? { tone } : {}) })

/** Append doubles a re-run day; overwriting the day's folder makes re-runs safe; the date is an argument. */
const backfill: DiagramDef = {
  id: 'backfill',
  title: '덧붙이기 vs 날짜 덮어쓰기',
  width: 640,
  height: 240,
  nodes: [
    box('job', 16, 100, 200, '배치 (3월 4일 치)', { tone: 'dark' }),
    box('lake', 240, 16, 384, 'daily_sales', { h: 200, top: true }),
    sales('d3', 0, '03-03 매출 98만'),
    edge('e-j', 'job', 'lake'),
  ],
  steps: [
    { say: '**백필**: 지난 날을 다시 계산해요. 실패한 날, 로직을 고친 뒤의 과거.', glow: ['job'] },
    {
      say: '결과를 덧붙이는 (append) 배치로 3월 4일을 돌리면 한 줄이 생겨요.',
      add: [sales('a1', 1, '03-04 매출 120만')],
      token: { along: ['job', 'lake'] },
      glow: ['a1'],
    },
    {
      say: '다시 돌리면 **같은 날이 두 번**. 그날 매출이 두 배가 돼요.',
      add: [sales('a2', 2, '03-04 매출 120만', 'warn')],
      tone: [{ id: 'a1', tone: 'warn' }],
      relabel: [{ id: 'lake', label: 'daily_sales (03-04 합계 240만)' }],
      token: { along: ['job', 'lake'] },
    },
    {
      cmd: "COPY (… = DATE '2026-03-04' …) TO 'daily_sales/dt=2026-03-04/part-0.csv'",
      say: '**멱등**: 날짜 폴더의 파일을 통째로 덮어쓰면 몇 번 돌려도 같아요.',
      remove: ['a1', 'a2'],
      add: [sales('f4', 1, 'dt=2026-03-04/part-0.csv · 120만', 'sky')],
      relabel: [
        { id: 'lake', label: 'daily_sales/' },
        { id: 'd3', label: 'dt=2026-03-03/part-0.csv · 98만' },
      ],
      token: { along: ['job', 'f4'] },
    },
    {
      say: '다시 돌려도 그 파일만 바뀌어요. 다른 날은 그대로예요.',
      token: { along: ['job', 'f4'], count: 2 },
      glow: ['f4'],
      dim: ['d3'],
    },
    {
      cmd: 'python3 daily.py --dt 2026-03-04',
      say: '날짜는 **인자로** 받아요. 코드 안에서 "오늘" 을 구하면 지난날을 못 돌려요.',
      relabel: [{ id: 'job', label: 'daily.py --dt 2026-03-04' }],
      glow: ['job'],
    },
  ],
}

const msg = (n: number): DNode => box(`m${n}`, 16 + (n - 1) * 80, 40, 70, `pay-${n}`, { h: 32 })

/** Process → commit gives duplicates after a crash; an idempotency key in the same transaction absorbs them. */
const exactlyOnce: DiagramDef = {
  id: 'exactly-once',
  title: '적어도 한 번 + 멱등 키',
  width: 640,
  height: 270,
  nodes: [
    msg(1),
    msg(2),
    msg(3),
    msg(4),
    box('off', 16, 84, 70, '커밋', { h: 24, tone: 'sky' }),
    box('cons', 400, 60, 150, '컨슈머', { tone: 'dark' }),
    box('ledger', 380, 170, 240, '청구: 없음', { h: 32 }),
  ],
  steps: [
    {
      say: '컨슈머는 처리한 뒤 오프셋을 **커밋**해요. 다음엔 그 뒤부터 읽어요.',
      token: { along: ['m1', 'cons', 'ledger'] },
      relabel: [{ id: 'ledger', label: '청구: pay-1' }],
      move: [{ id: 'off', x: 96 }],
    },
    {
      say: 'pay-2 를 처리하고 커밋하기 **전에** 재시작되면?',
      token: { along: ['m2', 'cons', 'ledger'] },
      relabel: [
        { id: 'ledger', label: '청구: pay-1, pay-2' },
        { id: 'cons', label: '컨슈머: 재시작' },
      ],
      tone: [{ id: 'cons', tone: 'warn' }],
    },
    {
      say: '커밋된 곳부터 다시 읽어 pay-2 를 **또** 받아요 (적어도 한 번).',
      token: { along: ['m2', 'cons', 'ledger'] },
      relabel: [
        { id: 'ledger', label: '청구: pay-1, pay-2, pay-2' },
        { id: 'cons', label: '컨슈머' },
      ],
      tone: [
        { id: 'cons', tone: 'dark' },
        { id: 'ledger', tone: 'warn' },
      ],
    },
    {
      say: '커밋을 먼저 하면 반대로 죽을 때 메시지가 **빠져요** (많아야 한 번).',
      glow: ['off'],
    },
    {
      say: '**멱등 키**: 처리한 payment_id 를 적어 두고, 이미 있으면 건너뛰어요.',
      relabel: [{ id: 'ledger', label: '청구: pay-1, pay-2' }],
      tone: [{ id: 'ledger', tone: 'plain' }],
      add: [box('done', 380, 210, 240, 'processed: pay-1, pay-2', { h: 32, tone: 'sky' })],
      token: { along: ['m2', 'cons', 'done'] },
      move: [{ id: 'off', x: 176 }],
      glow: ['done'],
    },
    {
      say: '기록과 청구는 **같은 트랜잭션**에. 따로 쓰면 하나만 성공할 때 또 어긋나요.',
      add: [box('tx', 366, 134, 268, 'DB 트랜잭션', { h: 118, top: true })],
      glow: ['tx'],
    },
  ],
}

const key = (id: string, i: number, label: string): DNode => box(id, 16, rowY(96, i, 30, 10), 330, label, { h: 30 })

/** Memory fills with a TTL-less key; noeviction refuses writes; find the key, pick a policy, add TTLs. */
const redisMemory: DiagramDef = {
  id: 'redis-memory',
  title: '메모리가 차면 Redis 는?',
  width: 640,
  height: 240,
  nodes: [
    { id: 'mem', kind: 'bar', x: 16, y: 44, w: 300, value: 60, max: 100, label: 'used_memory / maxmemory (%)' },
    key('k1', 0, 'session:* (TTL 없음, 지우면 안 됨)'),
    key('k2', 1, 'cache:* (TTL 10분)'),
    key('k3', 2, 'tmp:export:* (TTL 없음)'),
    box('policy', 400, 28, 220, 'policy: noeviction'),
  ],
  steps: [
    {
      cmd: 'INFO memory',
      say: 'Redis 는 전부 메모리에 둬요. `maxmemory` 에 닿으면 **정책**대로 행동해요.',
      glow: ['mem', 'policy'],
    },
    {
      say: '일회성 작업이 만료 없는 큰 키를 남겨 꽉 찼어요.',
      bars: [{ id: 'mem', value: 100 }],
      tone: [{ id: 'k3', tone: 'warn' }],
    },
    {
      cmd: 'SET cache:bus:1 …',
      say: '기본값 **noeviction** 은 아무것도 안 버리고 **쓰기를 거절**해요.',
      add: [box('oom', 400, 96, 220, 'OOM command not allowed', { tone: 'warn' })],
      glow: ['oom'],
    },
    {
      cmd: 'MEMORY USAGE tmp:export:2026-02:1',
      say: '`MEMORY USAGE` 로 범인을 찾아요. 일회성 키인데 TTL 이 없어요.',
      relabel: [{ id: 'k3', label: 'tmp:export:… 2.1GB (TTL 없음)' }],
      glow: ['k3'],
    },
    {
      cmd: 'CONFIG SET maxmemory-policy volatile-lru',
      say: '캐시와 영구 키가 섞였으면 **volatile-lru**: TTL 있는 키 중 오래된 것부터.',
      relabel: [{ id: 'policy', label: 'policy: volatile-lru' }],
      tone: [
        { id: 'policy', tone: 'sky' },
        { id: 'k2', tone: 'muted' },
      ],
      remove: ['oom'],
      glow: ['k2'],
    },
    {
      cmd: 'DEL tmp:export:2026-02:1',
      say: '`allkeys-lru` 면 세션까지 버려요. 범인은 지우고, 다음엔 **TTL** 을 붙여요.',
      remove: ['k3'],
      tone: [{ id: 'k2', tone: 'plain' }],
      bars: [{ id: 'mem', value: 55 }],
      glow: ['k1'],
    },
  ],
}

const seg = (n: number): DNode => box(`s${n}`, 16 + (n - 1) * 90, 50, 80, `3/0${n}`, { h: 36 })

/** Segments are deleted by age, not by reading; -1 fills the disk; too short skips a slow group ahead. */
const kafkaRetention: DiagramDef = {
  id: 'kafka-retention',
  title: '보존 기간과 디스크',
  width: 640,
  height: 210,
  nodes: [
    seg(1),
    seg(2),
    seg(3),
    seg(4),
    seg(5),
    box('ret', 480, 48, 144, 'retention: 7일'),
    { id: 'disk', kind: 'bar', x: 16, y: 140, w: 300, value: 40, max: 100, label: '디스크 (%)' },
  ],
  steps: [
    { say: 'Kafka 는 읽어도 안 지워요. **보존 기간**이 지난 세그먼트부터 지워요.', glow: ['s1', 'ret'] },
    {
      cmd: 'kafka-configs.sh … --entity-name clicks --describe',
      say: '디스크 = 들어오는 양 × 보존 기간. `-1` 이면 **영원히** 쌓여요.',
      relabel: [{ id: 'ret', label: 'retention: -1' }],
      tone: [{ id: 'ret', tone: 'warn' }],
      bars: [{ id: 'disk', value: 95 }],
      glow: ['disk'],
    },
    {
      say: '정할 땐 "가장 늦게 읽는 그룹이 언제 읽나" + 여유. 밤 배치는 3/04 를 읽어요.',
      add: [box('g', 400, 150, 224, '야간 배치 그룹: 3/04', { h: 36 }), edge('e-g', 'g', 's4', { dashed: true })],
      glow: ['g'],
    },
    {
      cmd: 'kafka-configs.sh … --alter --add-config retention.ms=86400000',
      say: '1일로 너무 짧게 줄이면 읽기 전에 지워져요. 오프셋이 **앞으로 튀어요**.',
      remove: ['s1', 's2', 's3', 's4', 'e-g'],
      add: [edge('e-g2', 'g', 's5', { dashed: true })],
      relabel: [
        { id: 'ret', label: 'retention: 1일' },
        { id: 'g', label: '야간 배치: 3/05 로 튐' },
      ],
      tone: [
        { id: 'ret', tone: 'plain' },
        { id: 'g', tone: 'warn' },
      ],
      bars: [{ id: 'disk', value: 15 }],
    },
    {
      cmd: 'kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --all-groups',
      say: '토픽을 지우기 전엔 읽는 그룹이 없는지 봐요. 지운 데이터는 안 돌아와요.',
      glow: ['g'],
    },
  ],
}

const lane = (id: string, y: number, label: string, tone?: 'sky' | 'muted' | 'dark'): DNode =>
  box(id, 16, y, 250, label, { h: 44, ...(tone ? { tone } : {}) })

/** Turn "real time" into who needs it within how many seconds; size partitions from throughput. */
const streamingDesign: DiagramDef = {
  id: 'streaming-design',
  title: '스트리밍 · 마이크로 배치 · 배치',
  width: 640,
  height: 270,
  nodes: [
    lane('stream', 20, '스트리밍: 초 단위', 'dark'),
    lane('micro', 80, '마이크로 배치: 분 단위'),
    lane('batch', 140, '배치: 시간 ~ 하루'),
    box('ask', 330, 20, 290, '"실시간으로 보여 주세요"', { h: 44 }),
  ],
  steps: [
    { say: '"실시간" 은 느낌이에요. **누가, 몇 초 안에** 봐야 하는지로 바꿔요.', glow: ['ask'] },
    {
      say: '버스 지연 알림은 몇 초가 중요해요. 그것만 스트리밍으로.',
      relabel: [{ id: 'ask', label: '버스 지연 알림: 5초 안' }],
      add: [edge('e1', 'ask', 'stream')],
      glow: ['stream'],
    },
    {
      say: '나머지 (일간 리포트) 는 싸고 다시 돌리기 쉬운 배치로 둬요.',
      add: [box('rep', 330, 140, 290, '일간 리포트: 내일 아침', { h: 44 }), edge('e2', 'rep', 'batch')],
      glow: ['batch'],
    },
    {
      say: '파티션 수 ≥ 최대 처리량 ÷ 컨슈머 하나의 처리량.',
      add: [{ id: 'calc', kind: 'code', x: 16, y: 200, lines: ['5,400 ÷ 1,000 = 5.4', '→ 컨슈머 6 → 파티션 6 이상'] }],
      glow: ['calc'],
    },
    {
      cmd: 'kafka-topics.sh … --create --topic bus.delay --partitions 6',
      say: '파티션보다 많은 컨슈머는 놀아요. 결정과 숫자 근거는 **ADR** 로 남겨요.',
      add: [box('adr', 330, 210, 290, 'ADR: 상황 · 결정 · 근거 · 대가', { h: 44, tone: 'sky' })],
      glow: ['adr'],
    },
  ],
}

export const dataplatformDiagrams: DiagramDef[] = [
  redisCache,
  mongoIndex,
  redisZset,
  mongoMigration,
  redisLock,
  dataQuality,
  batchSkew,
  backfill,
  exactlyOnce,
  redisMemory,
  kafkaRetention,
  streamingDesign,
]
