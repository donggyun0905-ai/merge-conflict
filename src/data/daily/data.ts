import { withKafka } from '../../kafka/engine'
import { newMongoSession } from '../../mongo/engine'
import { withMongo } from '../../mongo/shell'
import { withRedis } from '../../redis/cli'
import type { Redis } from '../../redis/engine'
import type { Disk } from '../../terminal/fs'
import { ANSWER, answerIs } from './types'
import type { DailyTemplate } from './types'

/**
 * Data-platform problems (senior): Redis keys under daily:*, the Mongo database `daily`, Kafka
 * topics named daily-*, and CSV files read with DuckDB. Each morning clears the day before.
 */
const SERVICES = ['bus', 'login', 'coupon', 'map', 'notice', 'push']
export const MONGO_DB = 'daily'

const ttl = (r: Redis, key: string) => {
  const reply = r.run(['TTL', key])
  return reply.t === 'int' ? Number(reply.v) : -2
}

/** Yesterday's daily data in Redis, Mongo and Kafka goes away. */
export async function clearDailyData(
  disk: Disk,
  which: { redis?: boolean; mongo?: boolean; kafka?: boolean },
  /** Keys `<prefix>:*`, the Mongo database `<prefix>`, topics `<prefix>-*`. */
  prefix = 'daily',
) {
  if (which.redis)
    await withRedis(disk, (r) => {
      const keys = r.keys().filter((k) => k.startsWith(`${prefix}:`))
      if (keys.length) r.run(['DEL', ...keys])
    })
  if (which.mongo)
    await withMongo(disk, (m) => {
      if (m.collections(prefix).length) m.run('db.dropDatabase()', newMongoSession(prefix))
    })
  if (which.kafka)
    await withKafka(disk, (k) => {
      for (const t of k.topicNames(false)) if (t.startsWith(`${prefix}-`)) k.deleteTopic(t)
      for (const g of k.groupIds()) if (g.startsWith(`${prefix}-`) && !k.group(g).members.length) k.deleteGroup(g)
    })
}

const redisDelete: DailyTemplate = {
  id: 'redis-delete-pattern',
  stack: 'redis',
  level: 1,
  title: '한 서비스 캐시만 비우기',
  dir: 'redis-delete',
  make(r) {
    const [target, ...others] = r.sample(SERVICES, 3) as [string, ...string[]]
    const mine = Array.from({ length: r.int(4, 8) }, (_, i) => `daily:cache:${target}:${100 + i * 7 + r.int(0, 5)}`)
    const keep = others.flatMap((s) => Array.from({ length: r.int(2, 4) }, (_, i) => `daily:cache:${s}:${200 + i}`))
    return {
      text: `${target} 서비스 캐시(daily:cache:${target}:*) ${mine.length}개를 지워 주세요. 다른 서비스 캐시는 남겨요. FLUSHALL 은 안 돼요.`,
      hint: `redis-cli --scan --pattern "daily:cache:${target}:*" 로 키를 찾고, | xargs -I{} redis-cli DEL {} 로 하나씩 지워요.`,
      async setup(c) {
        await withRedis(c.ws.disk, (rd) => {
          for (const k of [...mine, ...keep]) rd.run(['SET', k, '{"cached":true}'])
        })
      },
      check: (c) =>
        withRedis(c.ws.disk, (rd) => {
          const keys = new Set(rd.keys())
          return mine.every((k) => !keys.has(k)) && keep.every((k) => keys.has(k))
        }),
      solve: [{ sh: `redis-cli --scan --pattern "daily:cache:${target}:*" | xargs -I{} redis-cli DEL {}` }],
    }
  },
}

const redisExpire: DailyTemplate = {
  id: 'redis-expire-sessions',
  stack: 'redis',
  level: 2,
  title: '만료 없는 세션에 TTL',
  dir: 'redis-expire',
  make(r) {
    const minutes = r.pick([10, 15, 20, 30])
    const sessions = Array.from({ length: r.int(4, 7) }, (_, i) => `daily:session:u${1000 + i * 37 + r.int(0, 30)}`)
    const configs = ['daily:config:feature-flags', 'daily:config:banner']
    return {
      text: `로그인 세션 키(daily:session:*)에 만료가 빠졌어요. 모두 ${minutes}분(${minutes * 60}초) 안에 만료되게 해 주세요. 설정 키(daily:config:*)는 만료되면 안 돼요.`,
      hint: 'redis-cli TTL 키 가 -1 이면 만료가 없어요. --scan 으로 세션 키만 찾아 xargs 로 EXPIRE 키 초 를 걸어요.',
      async setup(c) {
        await withRedis(c.ws.disk, (rd) => {
          for (const k of sessions) rd.run(['SET', k, '{"user":1}'])
          for (const k of configs) rd.run(['SET', k, '{"on":true}'])
        })
      },
      check: (c) =>
        withRedis(c.ws.disk, (rd) => {
          const okSessions = sessions.every((k) => {
            const t = ttl(rd, k)
            return t > 0 && t <= minutes * 60
          })
          return okSessions && configs.every((k) => ttl(rd, k) === -1)
        }),
      solve: [{ sh: `redis-cli --scan --pattern "daily:session:*" | xargs -I{} redis-cli EXPIRE {} ${minutes * 60}` }],
    }
  },
}

const mongoUpdate: DailyTemplate = {
  id: 'mongo-cancel-orders',
  stack: 'mongo',
  level: 1,
  title: '탈퇴 회원 주문 취소',
  dir: 'mongo-cancel',
  make(r) {
    const users = [11, 12, 13, 14, 15, 16]
    const target = r.pick(users)
    const orders = Array.from({ length: r.int(10, 16) }, (_, i) => ({
      orderId: 5000 + i,
      userId: i < 3 ? target : r.pick(users),
      status: i === 0 ? 'pending' : r.pick(['paid', 'pending', 'pending']),
    }))
    const want = orders.map((o) => (o.userId === target && o.status === 'pending' ? 'cancelled' : o.status))
    const n = want.filter((s) => s === 'cancelled').length
    return {
      text: `userId ${target} 회원이 탈퇴했어요. daily DB 의 orders 에서 그 회원의 pending 주문 ${n}건을 status "cancelled" 로 바꿔 주세요. paid 주문은 그대로예요.`,
      hint: `mongosh daily --eval '…' 로 실행해요. updateMany({조건}, {$set: {status: "cancelled"}}). 조건에 userId 와 status 둘 다 넣어요.`,
      async setup(c) {
        await withMongo(c.ws.disk, (m) => m.seed(MONGO_DB, 'orders', orders))
      },
      check: (c) =>
        withMongo(c.ws.disk, (m) => {
          const docs = m.docs(MONGO_DB, 'orders') as { orderId: number; status: string }[]
          return (
            docs.length === orders.length &&
            orders.every((o, i) => docs.find((d) => d.orderId === o.orderId)?.status === want[i])
          )
        }),
      solve: [
        {
          sh: `mongosh daily --eval 'db.orders.updateMany({userId: ${target}, status: "pending"}, {$set: {status: "cancelled"}})'`,
        },
      ],
    }
  },
}

const mongoIndex: DailyTemplate = {
  id: 'mongo-compound-index',
  stack: 'mongo',
  level: 2,
  title: '최근 이벤트 조회 인덱스',
  dir: 'mongo-index',
  make(r) {
    const field = r.pick(['userId', 'deviceId'] as const)
    const docs = Array.from({ length: r.int(20, 40) }, (_, i) => ({
      [field]: r.int(1, 9),
      at: 1772755200000 + i * 60000,
      type: r.pick(['open', 'tap', 'close']),
    }))
    return {
      text: `daily DB 의 events 를 "${field} 하나의 최근 이벤트 순" 으로 자주 찾아요: find({${field}: 3}).sort({at: -1}). 이 조회에 맞는 복합 인덱스를 만들어 주세요.`,
      hint: '같음 조건(E) 다음 정렬(S): createIndex({필드: 1, at: -1}). explain() 으로 IXSCAN 인지 확인해요.',
      async setup(c) {
        await withMongo(c.ws.disk, (m) => m.seed(MONGO_DB, 'events', docs))
      },
      check: (c) =>
        withMongo(c.ws.disk, (m) =>
          m.indexes(MONGO_DB, 'events').some((i) => i.key.map(([f]) => f).join(',') === `${field},at`),
        ),
      solve: [{ sh: `mongosh daily --eval 'db.events.createIndex({${field}: 1, at: -1})'` }],
    }
  },
}

const kafkaRetention: DailyTemplate = {
  id: 'kafka-retention',
  stack: 'kafka',
  level: 2,
  title: '토픽 보관 기간 줄이기',
  dir: 'kafka-retention',
  make(r) {
    const topic = `daily-${r.pick(['clicks', 'page-views', 'gps', 'search-log'])}`
    const hours = r.pick([6, 12, 24, 48, 72])
    const ms = hours * 3_600_000
    return {
      text: `${topic} 토픽이 기본값(7일)만큼 쌓여 디스크를 많이 써요. 이 토픽만 보관 기간을 ${hours}시간으로 줄여 주세요.`,
      hint: 'kafka-configs.sh --bootstrap-server localhost:9092 --alter --entity-type topics --entity-name 토픽 --add-config retention.ms=밀리초. 1시간은 3600000 이에요.',
      async setup(c) {
        await withKafka(c.ws.disk, (k) => {
          k.createTopic(topic, 3, 3)
          k.produce(
            topic,
            Array.from({ length: 30 }, (_, i) => ({ key: `u${i % 7}`, value: `{"n":${i}}` })),
          )
        })
      },
      check: (c) =>
        withKafka(
          c.ws.disk,
          (k) => k.topicNames(false).includes(topic) && k.config(topic, 'retention.ms') === String(ms),
        ),
      solve: [
        {
          sh: `kafka-configs.sh --bootstrap-server localhost:9092 --alter --entity-type topics --entity-name ${topic} --add-config retention.ms=${ms}`,
        },
      ],
    }
  },
}

const duckTopRegion: DailyTemplate = {
  id: 'duck-top-region',
  stack: 'duck',
  level: 2,
  title: '매출 1위 지역',
  dir: 'duck-region',
  make(r) {
    const regions = r.sample(['seoul', 'busan', 'incheon', 'daegu', 'gwangju', 'daejeon'], r.int(4, 6))
    const totals = r.sample(
      Array.from({ length: 30 }, (_, i) => (20 + i * 3) * 1000),
      regions.length,
    )
    const rows: string[] = []
    regions.forEach((reg, i) => {
      let left = totals[i]!
      while (left > 0) {
        const amount = Math.min(left, r.int(2, 9) * 1000)
        rows.push(`${reg},${amount}`)
        left -= amount
      }
    })
    const best = regions[totals.indexOf(Math.max(...totals))]!
    return {
      text: `sales.csv(열: region,amount)에서 매출 합계가 가장 큰 지역을 ${ANSWER} 에 적어 주세요.`,
      hint: `duckdb -csv -c "SELECT … FROM 'sales.csv' GROUP BY region ORDER BY sum(amount) DESC LIMIT 1" > ${ANSWER}`,
      files: { 'sales.csv': 'region,amount\n' + r.shuffle(rows).join('\n') + '\n' },
      check: (c) => answerIs(c, best),
      solve: [
        {
          sh: `duckdb -csv -c "SELECT region FROM 'sales.csv' GROUP BY region ORDER BY sum(amount) DESC LIMIT 1" > ${ANSWER}`,
        },
      ],
    }
  },
}

export const dataTemplates = [redisDelete, redisExpire, mongoUpdate, mongoIndex, kafkaRetention, duckTopRegion]
