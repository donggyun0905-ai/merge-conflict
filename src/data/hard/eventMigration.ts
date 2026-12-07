import { rand, sum, top } from '../bank/kit'
import type { HardMission } from './types'

/**
 * Lead · analytics SQL + MongoDB: the event log is moving from MongoDB to files read with DuckDB.
 * Check the numbers in the export, write the daily report, and leave Mongo clean and complete
 * for the services still reading it.
 */
const r = rand(2468)
const DAYS = ['2026-04-06', '2026-04-07', '2026-04-08', '2026-04-09']
const TYPES = ['view', 'view', 'view', 'cart', 'purchase']
interface Ev {
  id: number
  day: string
  user: number
  type: string
  amount: number
}
const events: Ev[] = Array.from({ length: 64 }, (_, i) => {
  const type = r.pick(TYPES)
  return {
    id: 5001 + i,
    day: DAYS[Math.floor(i / 16)]!,
    user: 201 + r.int(0, 9),
    type,
    amount: type === 'purchase' ? r.int(5, 120) * 1000 : 0,
  }
})
const purchases = events.filter((e) => e.type === 'purchase')
const spent = new Map<number, number>()
for (const e of purchases) spent.set(e.user, (spent.get(e.user) ?? 0) + e.amount)
const TOP_USER = top([...spent.keys()], (u) => spent.get(u)!)
const REPORT =
  'day,purchases,revenue\n' +
  DAYS.map((d) => {
    const xs = purchases.filter((e) => e.day === d)
    return `${d},${xs.length},${sum(xs.map((e) => e.amount))}`
  }).join('\n') +
  '\n'

// Mongo still has the old field name `ts`, three QA test events, and lost three real ones.
const lost = [events[9]!, events[33]!, events[50]!]
/** Checks of the earlier steps leave these out, so putting them back later does not undo them. */
const LOST_IDS = lost.map((e) => e.id)
const doc = (e: Ev) => ({ eventId: e.id, ts: e.day, userId: e.user, type: e.type, amount: e.amount })
const mongoDocs = [
  ...events.filter((e) => !lost.includes(e)).map(doc),
  ...[1, 2, 3].map((n) => ({ eventId: 9900 + n, ts: DAYS[0], userId: 0, type: 'test', amount: 0 })),
]
const insert = lost
  .map((e) => `{eventId: ${e.id}, at: "${e.day}", userId: ${e.user}, type: "${e.type}", amount: ${e.amount}}`)
  .join(', ')
const m = (q: string) => ({ sh: `mongosh hard --eval '${q}'` })
const DUCK = (sql: string, out: string) => ({ sh: `duckdb -csv -c "${sql}" > ${out}` })

export const eventMigration: HardMission = {
  id: 'event-migration',
  title: '이벤트 로그 이관, 숫자가 하나도 안 틀려야 한다',
  rank: 'lead',
  stack: 'duck',
  minMastery: 30,
  from: 'jiyoon',
  brief:
    '빨리 설명할게요! 이벤트 로그를 MongoDB(hard.events)에서 파일(events.csv, DuckDB 로 읽음)로 옮기는 중이에요. 내보낸 파일이 정본이에요. 파일로 숫자를 확인하고 리포트를 만든 다음, 아직 Mongo 를 읽는 서비스를 위해 Mongo 쪽도 정본과 같게 정리해 주세요. 답 파일은 answers/ 에 둬요.',
  files: {
    'events.csv':
      'event_id,day,user_id,type,amount\n' +
      events.map((e) => `${e.id},${e.day},${e.user},${e.type},${e.amount}`).join('\n') +
      '\n',
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  setup: [{ mongo: { coll: 'events', docs: mongoDocs } }],
  steps: [
    {
      label: 'events.csv 의 구매(purchase) 금액 합 → answers/revenue.txt',
      check: [{ answer: String(sum(purchases.map((e) => e.amount))), file: 'answers/revenue.txt' }],
      solve: [DUCK("SELECT sum(amount) FROM 'events.csv' WHERE type = 'purchase'", 'answers/revenue.txt')],
    },
    {
      label: '구매 금액이 가장 큰 user_id → answers/top-user.txt',
      check: [{ answer: String(TOP_USER), file: 'answers/top-user.txt' }],
      solve: [
        DUCK(
          "SELECT user_id FROM 'events.csv' WHERE type = 'purchase' GROUP BY user_id ORDER BY sum(amount) DESC LIMIT 1",
          'answers/top-user.txt',
        ),
      ],
    },
    {
      label: '날짜별 리포트 report.csv: 머리줄 day,purchases,revenue, 날짜 순',
      check: [{ file: 'report.csv', equals: REPORT }],
      solve: [
        DUCK(
          "SELECT day, count(*) AS purchases, sum(amount) AS revenue FROM 'events.csv' WHERE type = 'purchase' GROUP BY day ORDER BY day",
          'report.csv',
        ),
      ],
    },
    {
      label: 'Mongo 의 QA 테스트 이벤트(type test) 삭제',
      check: [
        { mongo: { coll: 'events', filter: { type: 'test' }, count: 0 } },
        { mongo: { coll: 'events', filter: { eventId: { $nin: LOST_IDS } }, count: events.length - lost.length } },
      ],
      solve: [m('db.events.deleteMany({type: "test"})')],
    },
    {
      label: 'Mongo 의 옛 필드 ts 를 at 으로 이름 바꾸기',
      check: [
        { mongo: { coll: 'events', filter: { ts: { $exists: true } }, count: 0 } },
        {
          mongo: {
            coll: 'events',
            filter: { at: { $exists: true }, eventId: { $nin: LOST_IDS } },
            count: events.length - lost.length,
          },
        },
      ],
      solve: [m('db.events.updateMany({}, {$rename: {ts: "at"}})')],
    },
    {
      label: 'Mongo 에 빠진 이벤트를 채워 정본과 같은 수로 (필드: eventId · at · userId · type · amount)',
      check: [
        { mongo: { coll: 'events', filter: {}, count: events.length } },
        ...lost.map((e) => ({
          mongo: {
            coll: 'events',
            filter: { eventId: e.id, at: e.day, userId: e.user, type: e.type, amount: e.amount },
            count: 1,
          },
        })),
      ],
      solve: [m(`db.events.insertMany([${insert}])`)],
    },
    {
      label: '"한 사람의 최근 이벤트" 조회용 인덱스 { userId: 1, at: -1 }',
      check: [{ mongoIndex: { coll: 'events', fields: ['userId', 'at'] } }],
      solve: [m('db.events.createIndex({userId: 1, at: -1})')],
    },
  ],
  prize: 2_500_000,
  mastery: 12,
  badge: '이관 장인',
  done: '정본을 먼저 정하고, 숫자로 확인하고, 그다음에 옮겼어요. 이관은 그 순서가 전부예요. 팀에 공유할게요.',
}
