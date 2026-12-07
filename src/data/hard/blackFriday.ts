import { rand } from '../bank/kit'
import type { HardMission } from './types'

/**
 * Senior · Redis + Kafka: the night before the big sale. Caches that never expire, stock and
 * sales still in CSV files, a checkout lock, a topic too narrow for the traffic, a missing DLQ
 * and leftover load-test topics.
 */
const r = rand(1129)
const SKUS = Array.from({ length: 9 }, (_, i) => `SKU-${String(301 + i)}`)
const stock = SKUS.map((sku) => ({ sku, qty: 20 + r.int(0, 180) }))
const sales = SKUS.map((sku, i) => ({ sku, sold: 100 + i * 37 + r.int(0, 30) }))
const top3 = [...sales].sort((a, b) => b.sold - a.sold).slice(0, 3)
if (new Set(sales.map((s) => s.sold)).size !== sales.length) throw new Error('하드 업무 데이터: 판매량이 겹쳐요')

const CACHE = [1, 2, 3, 4, 5].map((n) => `hard:cache:product:${n}`)
const TMP = ['hard-tmp-load1', 'hard-tmp-load2']
const KT = 'kafka-topics.sh --bootstrap-server localhost:9092'
const KC = 'kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics'
const DLQ = 'hard-orders-dlq'

export const blackFriday: HardMission = {
  id: 'black-friday',
  title: '블랙프라이데이 전날 밤',
  rank: 'senior',
  stack: 'redis',
  minMastery: 35,
  from: 'jaehyun',
  brief:
    '음… 천천히 들어 봐요. 내일 오전 10시 대규모 할인이 열려요. 트래픽이 평소의 스무 배예요. 캐시 · 재고 · 판매 랭킹 · 결제 잠금(Redis)과 주문 토픽(Kafka)을 오늘 밤 안에 준비해 주세요. 재고와 판매량은 stock.csv · sales.csv 에 있어요. 키는 hard:*, 토픽은 hard-* 예요.',
  files: {
    'stock.csv': 'sku,qty\n' + stock.map((s) => `${s.sku},${s.qty}`).join('\n') + '\n',
    'sales.csv': 'sku,sold\n' + sales.map((s) => `${s.sku},${s.sold}`).join('\n') + '\n',
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  setup: [
    { redis: [...CACHE.map((k) => ['SET', k, '{"price":0}']), ['SET', 'hard:config:sale', 'on']] },
    { kafka: { topic: 'hard-orders', partitions: 3, records: [{ key: 'o1', value: '{"sku":"SKU-301"}' }] } },
    { kafka: { topic: TMP[0]!, partitions: 1 } },
    { kafka: { topic: TMP[1]!, partitions: 1 } },
  ],
  steps: [
    {
      label: '상품 캐시 hard:cache:product:* 가 모두 10분(600초) 안에 만료되게 (설정 키는 그대로)',
      check: [
        ...CACHE.map((key) => ({ redis: { key, ttlMax: 600 } })),
        { redis: { key: 'hard:config:sale', persist: true } },
      ],
      solve: [{ sh: 'redis-cli --scan --pattern "hard:cache:product:*" | xargs -I{} redis-cli EXPIRE {} 600' }],
    },
    {
      label: 'stock.csv 의 재고를 해시 hard:stock 에 (필드 sku, 값 수량)',
      check: [
        { redisCmd: { cmd: ['HLEN', 'hard:stock'], reply: String(stock.length) } },
        ...stock.map((s) => ({ redisCmd: { cmd: ['HGET', 'hard:stock', s.sku], reply: String(s.qty) } })),
      ],
      solve: [{ sh: "awk -F, 'NR>1 {print $1, $2}' stock.csv | xargs redis-cli HSET hard:stock" }],
    },
    {
      label: 'sales.csv 로 판매 랭킹 정렬 집합 hard:rank:sales (점수는 판매량)',
      check: [
        { redisCmd: { cmd: ['ZCARD', 'hard:rank:sales'], reply: String(sales.length) } },
        ...sales.map((s) => ({ redisCmd: { cmd: ['ZSCORE', 'hard:rank:sales', s.sku], reply: String(s.sold) } })),
      ],
      solve: [{ sh: "awk -F, 'NR>1 {print $2, $1}' sales.csv | xargs redis-cli ZADD hard:rank:sales" }],
    },
    {
      label: '판매 1~3위 sku 를 순서대로 answers/top3.txt 에 한 줄씩',
      check: [{ file: 'answers/top3.txt', equals: top3.map((s) => s.sku).join('\n') + '\n' }],
      solve: [{ sh: 'redis-cli ZREVRANGE hard:rank:sales 0 2 > answers/top3.txt' }],
    },
    {
      label: '결제 잠금 hard:lock:checkout: 값 batch, 비어 있을 때만, 30초 뒤 자동 해제',
      check: [{ redis: { key: 'hard:lock:checkout', value: 'batch', ttlMax: 30 } }],
      solve: [{ sh: 'redis-cli SET hard:lock:checkout batch NX EX 30' }],
    },
    {
      label: 'hard-orders 토픽 파티션을 12개로',
      check: [{ kafka: { topic: 'hard-orders', partitions: 12 } }],
      solve: [{ sh: `${KT} --alter --topic hard-orders --partitions 12` }],
    },
    {
      label: `실패한 주문을 받을 ${DLQ} 토픽(파티션 3, 보관 7일 = 604800000ms)`,
      check: [{ kafka: { topic: DLQ, partitions: 3, config: 'retention.ms', value: '604800000' } }],
      solve: [
        { sh: `${KT} --create --topic ${DLQ} --partitions 3 --replication-factor 3` },
        { sh: `${KC} --entity-name ${DLQ} --alter --add-config retention.ms=604800000` },
      ],
    },
    {
      label: '부하 시험 때 만든 hard-tmp-* 토픽 정리 (hard-orders 는 남김)',
      check: [...TMP.map((topic) => ({ kafka: { topic, absent: true } })), { kafka: { topic: 'hard-orders' } }],
      solve: TMP.map((t) => ({ sh: `${KT} --delete --topic ${t}` })),
    },
  ],
  prize: 1_800_000,
  mastery: 11,
  badge: '트래픽 조련사',
  done: '캐시 만료, 재고, 잠금, 토픽까지 하룻밤에 다 챙겼네요. 내일 10시에 그래프 같이 봐요. 커피는 제가 살게요.',
}
