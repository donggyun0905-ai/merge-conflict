import { AM_CONF, parseAm, receiversFor } from '../../metrics/alertmanager'
import { RULES_DIR, evalRule, readLoaded } from '../../metrics/rules'
import { allSeries, nowSec } from '../../metrics/series'
import { readState as readHdfs, saveState as saveHdfs, seedDirs, seedFile } from '../../hdfs/engine'
import { forgetTable, keyOf, readMetastore, saveMetastore } from '../../hive/engine'
import { ALLOCATABLE, NODES, readState as readK8s, snapshot } from '../../k8s/engine'
import type { Workspace } from '../../terminal/workspace'
import { ANSWERS, csv, edit, fixCode, job, lookUp, range, repo, saveWork, sh, sum, two, writeDoc } from './parts'
import { HELL_NS, seedHell, spec } from './toolsSenior1'

/** 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14), 리드 첫 묶음: 밤 파이프라인 · 모니터링 · 클러스터 용량. */

const BS = '--bootstrap-server localhost:9092'
const BEE = 'beeline -u jdbc:hive2://hive:10000'
const TRINO = 'trino --catalog hive --schema default --execute'

// ── 1. Kafka → Spark → HDFS → Hive: "끝" 이라고 찍히는데 창고가 비었다 ──

export const emptyWarehouse = job((pick) => {
  const MONTH = pick('2026-04', '2026-05', '2026-06', '2026-07')
  const first = pick(11, 6, 18, 23)
  const days = range(3).map((i) => `${MONTH}-${two(first + i)}`)
  const old = `${MONTH}-${two(first - 1)}`
  const TOPIC = 'black-night'
  const TABLE = 'black_night'
  const LOC = `/warehouse/${TABLE}`
  const APP = 'black-night'
  const PER = 14
  const base = pick(3100, 4200, 5300, 6400)
  const unit = pick(700, 900, 1300, 1900)
  // From this record on the shop app calls the amount `total`.
  const newAt = pick(17, 23, 26, 14)
  const shops = pick(['가로수', '세로수'], ['낮점', '밤점'], ['강북', '강남'], ['역전', '시장'])
  const orders = range(days.length * PER).map((i) => ({
    id: base + i,
    at: `${days[Math.floor(i / PER)]}T${two(9 + (i % PER))}:10:00`,
    shop: shops[(i * 3) % 5 < 3 ? 0 : 1]!,
    // A free order now and then: 0 is an amount too.
    amount: i % 11 === 5 ? 0 : unit * (1 + ((i * 7) % 6)),
  }))
  const loaded = Math.floor(newAt / 10) * 10
  const total = (shop: string) => sum(orders.filter((o) => o.shop === shop).map((o) => o.amount))
  const SCHEMA_BUG = `SCHEMA = "id INT, at STRING, shop STRING, amount INT"
`
  const SCHEMA_FIX = `SCHEMA = "id INT, at STRING, shop STRING, amount INT, total INT"
`
  const CLEAN_BUG = `    return int(row['amount'])
`
  const CLEAN_FIX = `    for name in ('amount', 'total'):
        if row.get(name) is not None:
            return int(row[name])
    raise ValueError(f'금액이 없어요: {row}')
`
  const DIFF_BUG = `    return [d for d in warehouse if warehouse[d] != kafka.get(d)]
`
  const DIFF_FIX = `    return sorted(d for d in kafka.keys() | warehouse.keys() if kafka.get(d, 0) != warehouse.get(d, 0))
`
  const full = async (ws: Workspace) => {
    const t = (await readMetastore(ws.disk)).tables[keyOf(TABLE)]
    if (!t) return false
    const files = (await readHdfs(ws.disk)).files
    return days.every((d) => {
      if (!t.partitions.includes(`dt=${d}`)) return false
      const lines = Object.keys(files)
        .filter((f) => f.startsWith(`${LOC}/dt=${d}/`))
        .flatMap((f) => files[f]!.text.split('\n').filter((l) => l && !l.startsWith('id,')))
      const want = orders.filter((o) => o.at.startsWith(d)).map((o) => `${o.id},${o.shop},${o.amount}`)
      return lines.length === want.length && want.every((w) => lines.includes(w))
    })
  }
  const stops = (text: string) =>
    /^\s*set -[a-z]*e/m.test(text) ||
    text
      .split('\n')
      .filter((l) => /^(spark-submit|hdfs dfs -put)/.test(l.trim()))
      .every((l) => /\|\| exit [1-9]|&&/.test(l))
  return {
    id: 'black-empty-warehouse',
    title: '"끝" 이라고 찍히는데 창고가 비었다',
    summary:
      'Kafka 의 주문을 Spark 가 파일로, 스크립트가 HDFS 로, Hive 가 표로 보여 주는 밤 작업. 아침마다 "끝" 이 찍히는데 주문이 모자란다. 어디서 끊겼는지 앞에서부터 짚어 가며 고치고, 다음에는 스스로 멈추게 한다.',
    rank: 'lead',
    skill: 'Kafka · Spark · Hive',
    chapter: 'hive-partitions',
    culture: '파이프라인은 양 끝의 줄 수를 세어 본 다음에야 끝난다',
    names: [TOPIC, 'load.sh', 'clean.py', TABLE],
    order: '아침마다 "끝" 이라고 메일이 와. 끝났다는데 뭘 더 봐? 숫자가 모자라면 손님이 덜 온 거겠지.',
    advice:
      '긴 파이프라인은 앞에서부터 줄 수를 세면서 내려오면 끊긴 곳이 나와요. Kafka 몇 건, 파일 몇 줄, Hive 몇 줄. 그리고 셸 스크립트는 한 줄이 실패해도 다음 줄로 넘어가요. set -e 를 적기 전까지는요.',
    done: [
      '손님이 덜 온 게 아니었어? 나 그래서 어제 매장 둘을 닫으라고 했는데. 전화 좀 하고 올게.',
      '고친 것보다 멈추게 만든 게 더 커요. 이제 이 작업은 틀리면 조용하지 않아요.',
    ],
    files: {
      ...ANSWERS,
      'test_clean.py': `"""clean.py 테스트. 실행: python3 test_clean.py (테스트는 고치지 마세요)"""
from clean import SCHEMA, amount_of

row = lambda **kw: {'id': 1, 'at': 'x', 'shop': 'y', 'amount': None, 'total': None, **kw}
assert 'total' in SCHEMA and 'amount' in SCHEMA, 'Spark 는 SCHEMA 에 적힌 이름만 읽어요'
assert amount_of(row(amount=500)) == 500, '옛 이름'
assert amount_of(row(total=700)) == 700, '새 이름'
assert amount_of(row(amount=0)) == 0 and amount_of(row(total=0)) == 0, '0원도 금액이에요'
try:
    amount_of(row())
except ValueError:
    pass
else:
    raise AssertionError('금액이 아예 없으면 0원으로 넘기지 말고 ValueError')
print('OK — clean')
`,
      'test_compare.py': `"""compare.py 테스트. 실행: python3 test_compare.py (테스트는 고치지 마세요)"""
from compare import different

assert different({'a': 3, 'b': 4}, {'a': 3, 'b': 4}) == []
assert different({'a': 3, 'b': 4}, {'a': 3, 'b': 2}) == ['b'], '모자란 날'
assert different({'a': 3, 'b': 4}, {'a': 3}) == ['b'], '통째로 없는 날이 제일 큰 문제예요'
assert different({'a': 3}, {'a': 3, 'c': 1}) == ['c'], '창고에만 있는 날도'
print('OK — compare')
`,
    },
    setup: [
      repo('feat: 밤 작업', {
        '.gitignore': 'out/\nchk/\nanswers/\n__pycache__/\n*.txt\n',
        'load.sh': `# 밤 작업: Kafka → 파일 → HDFS → Hive
spark-submit live.py
hdfs dfs -mkdir -p ${LOC}
hdfs dfs -put -f out/* ${LOC}/
${BEE} -e 'MSCK REPAIR TABLE ${TABLE}'
echo "끝"
`,
        'clean.py': `"""Kafka 에서 온 주문 한 건을 다듬기."""

${SCHEMA_BUG}

def amount_of(row):
${CLEAN_BUG}`,
        'compare.py': `"""날마다 Kafka 와 창고의 줄 수 ({날짜: 줄 수}) 를 견주어 다른 날을 돌려줌."""


def different(kafka, warehouse):
${DIFF_BUG}`,
        'live.py': `"""Kafka ${TOPIC} 의 새 주문을 out/dt=날짜/ 로. 실행: spark-submit live.py"""
import os

from pyspark.sql import SparkSession, functions as F

from clean import SCHEMA, amount_of

spark = SparkSession.builder.appName("${APP}").getOrCreate()
raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "${TOPIC}")
       .option("startingOffsets", "earliest")
       .option("maxOffsetsPerTrigger", 10)
       .load())
rows = raw.select(F.from_json(F.col("value").cast("string"), SCHEMA).alias("e")).select("e.*")


def save(df, batch):
    days = {}
    for r in (r.asDict() for r in df.collect()):
        days.setdefault(r['at'][:10], []).append(f"{r['id']},{r['shop']},{amount_of(r)}\\n")
    for day, lines in days.items():
        os.makedirs(f'out/dt={day}', exist_ok=True)
        with open(f'out/dt={day}/batch-{batch}.csv', 'w', encoding='utf-8') as f:
            f.writelines(['id,shop,amount\\n'] + lines)


query = (rows.writeStream
         .foreachBatch(save)
         .option("checkpointLocation", "chk")
         .trigger(availableNow=True)
         .start())
query.awaitTermination()
print("묶음", len(query.recentProgress), "개 처리")
`,
      }),
      {
        kafka: {
          topic: TOPIC,
          partitions: 1,
          records: orders.map((o, i) => ({
            key: null,
            partition: 0,
            value: JSON.stringify(i < newAt ? o : { id: o.id, at: o.at, shop: o.shop, total: o.amount }),
          })),
        },
      },
      {
        prepare: async (disk) => {
          const s = await readHdfs(disk)
          for (const p of Object.keys(s.files)) if (p.startsWith(`${LOC}/`)) delete s.files[p]
          s.dirs = s.dirs.filter((d) => d !== LOC && !d.startsWith(`${LOC}/`))
          seedDirs(s, LOC)
          seedFile(
            s,
            `${LOC}/dt=${old}/batch-0.csv`,
            csv(
              'id,shop,amount',
              range(PER).map((i) => [base - PER + i, shops[i % 2]!, unit * (1 + (i % 4))]),
            ),
            3,
            Date.now(),
          )
          await saveHdfs(disk, s)
          await forgetTable(disk, TABLE)
          const meta = await readMetastore(disk)
          meta.tables[keyOf(TABLE)] = {
            db: 'default',
            name: TABLE,
            columns: [
              { name: 'id', type: 'int' },
              { name: 'shop', type: 'string' },
              { name: 'amount', type: 'int' },
            ],
            partitionKeys: [{ name: 'dt', type: 'string' }],
            location: LOC,
            delimiter: ',',
            header: true,
            partitions: [`dt=${old}`],
          }
          await saveMetastore(disk, meta)
        },
      },
    ],
    steps: [
      lookUp(
        `밤 작업을 돌리고 (bash load.sh), ${days[0]} 부터 Kafka 에는 있는데 Hive 표 ${TABLE} 에 없는 주문의 수`,
        'missing.txt',
        [orders.length - loaded],
        {
          sh: [
            'bash load.sh',
            `kafka-console-consumer.sh ${BS} --topic ${TOPIC} --from-beginning --timeout-ms 3000 > all.txt`,
            'wc -l all.txt',
            `${TRINO} "SELECT dt, count(*) AS n FROM ${TABLE} WHERE dt >= '${days[0]}' GROUP BY dt ORDER BY dt"`,
          ],
        },
        '마지막 줄은 여전히 "끝" 이다. 스크립트가 끝났다는 말이지 일이 끝났다는 말이 아니다.',
      ),
      lookUp(
        'Spark 를 죽인 첫 주문의 id (all.txt 에서 필드 이름이 바뀐 첫 건)',
        'first.txt',
        [orders[newAt]!.id],
        { sh: [`grep -v '"amount"' all.txt | head -1`] },
        '주문 앱이 말없이 amount 를 total 로 바꿨다. 이름 하나에 사흘치가 멈췄다.',
      ),
      fixCode(
        '⟦옛 이름 (amount) 과 새 이름 (total) 을 모두 읽고, 둘 다 없으면 ValueError¦필드 이름이 바뀐 주문에서 죽는다⟧',
        'clean.py',
        'test_clean.py',
        `${SCHEMA_BUG}

def amount_of(row):
${CLEAN_BUG}`,
        `${SCHEMA_FIX}

def amount_of(row):
${CLEAN_FIX}`,
        'SCHEMA 에 `total INT` 를 더하고, `is not None` 으로 있는 쪽을 골라요. `or` 로 고르면 0원이 사라져요.',
        '이미 Kafka 에 쌓인 옛 주문이 있으니 바꾸는 것이 아니라 둘 다 읽어야 한다.',
      ),
      {
        label:
          '⟦load.sh 가 한 줄이라도 실패하면 거기서 멈추게 (set -e) 고치고¦load.sh 는 앞이 실패해도 "끝" 을 찍는다. 거기서 멈추게 고치고⟧, 다시 돌려 사흘치를 모두 싣기',
        hint: '맨 위 (주석 다음) 에 `set -e` 를 한 줄. 체크포인트 (chk) 덕에 `bash load.sh` 는 멈춘 묶음부터 이어 가요.',
        check: [{ state: async (ws, dir) => stops(await ws.disk.readText(`${dir}/load.sh`)) && (await full(ws)) }],
        solve: [
          edit('load.sh', 'spark-submit live.py', 'set -e\nspark-submit live.py'),
          sh('bash load.sh'),
          sh(`${TRINO} "SELECT dt, count(*) AS n FROM ${TABLE} WHERE dt >= '${days[0]}' GROUP BY dt ORDER BY dt"`),
        ],
        note: '이제 Spark 가 지면 "끝" 이 안 찍힌다. 안 찍힌 "끝" 은 누군가 본다.',
      },
      fixCode(
        '⟦한쪽에만 있는 날까지 찾기¦창고에 아예 없는 날은 모른다⟧',
        'compare.py',
        'test_compare.py',
        DIFF_BUG,
        DIFF_FIX,
        '두 dict 의 날짜를 합쳐서 (`kafka.keys() | warehouse.keys()`) 없는 쪽은 0 으로 견줘요.',
        '창고에 있는 날만 돌면, 통째로 빠진 날은 비교조차 하지 않는다.',
      ),
      lookUp(
        `사흘 동안 ${shops[0]} 매장의 진짜 매출`,
        'sales.txt',
        [total(shops[0]!)],
        {
          sh: [
            `${TRINO} "SELECT shop, sum(amount) AS total FROM ${TABLE} WHERE dt BETWEEN '${days[0]}' AND '${days[2]}' GROUP BY shop"`,
          ],
        },
        '모자란 숫자로 매장을 닫을 뻔했다. 정정한 숫자를 먼저 보낸다.',
      ),
      saveWork(
        ['load.sh', 'clean.py', 'compare.py'],
        'fix: 밤 작업이 틀리면 멈추게',
        '주문 앱 팀에는 필드 이름을 바꾸기 전에 알려 달라고 한다. 받는 쪽도 둘 다 읽을 준비를 해 둔다.',
      ),
    ],
  }
})

// ── 2. Prometheus · Alertmanager: 새벽 세 시에 개발 서버가 부른다 ──

export const alertRoutes = job((pick) => {
  const [LE, SHARE] = pick(['0.25', 80], ['0.5', 97], ['0.1', 30], ['1', 99])
  // Between the usual share and the share while the public bus API is slow.
  const FLOOR = pick(60, 80, 20, 70)
  const TEAMS = pick(['pay', 'order'], ['stock', 'delivery'], ['ticket', 'gate'], ['wallet', 'coupon'])
  const FOR = pick('10m', '5m', '15m', '10m')
  const FILE = `${RULES_DIR}/black.yml`
  const RATIO = (window: string) =>
    `sum(rate(http_request_duration_seconds_bucket{route="/api/bus",le="${LE}"}[${window}])) / sum(rate(http_request_duration_seconds_count{route="/api/bus"}[${window}]))`
  const RULE_BUG = `        expr: http_request_duration_seconds_bucket{route="/api/bus",le="${LE}"} / http_request_duration_seconds_count{route="/api/bus"} < ${FLOOR}
        labels:
          severity: page
`
  const RULE_FIX = `        expr: ${RATIO('5m')} < ${FLOOR / 100}
        for: ${FOR}
        labels:
          severity: page
          team: ${TEAMS[0]}
`
  const ROUTES_BUG = `  routes: []
`
  const ROUTES_FIX = `  routes:
    - matchers: ['env="dev"']
      receiver: nobody
    - matchers: ['severity="page"']
      receiver: audit-log
      continue: true
    - matchers: ['severity="page"', 'team="${TEAMS[0]}"']
      receiver: ${TEAMS[0]}-pager
    - matchers: ['severity="page"', 'team="${TEAMS[1]}"']
      receiver: ${TEAMS[1]}-pager
`
  const cases: [Record<string, string>, string[]][] = [
    [{ severity: 'page', team: TEAMS[0]!, env: 'prod' }, ['audit-log', `${TEAMS[0]}-pager`]],
    [{ severity: 'page', team: TEAMS[1]!, env: 'prod' }, ['audit-log', `${TEAMS[1]}-pager`]],
    [{ severity: 'page', team: TEAMS[0]!, env: 'dev' }, ['nobody']],
    [{ severity: 'warning', team: TEAMS[1]!, env: 'dev' }, ['nobody']],
    [{ severity: 'warning', team: TEAMS[0]!, env: 'prod' }, ['chat']],
  ]
  const routed = async (ws: Workspace, dir: string) => {
    try {
      const c = parseAm(await ws.disk.readText(`${dir}/alertmanager.yml`))
      // A page of a team nobody wrote down must still reach a person.
      const lost = receiversFor(c, { severity: 'page', team: 'new-team', env: 'prod' })
      return (
        cases.every(([labels, to]) => receiversFor(c, labels).sort().join() === [...to].sort().join()) &&
        lost.some((r) => r !== 'nobody' && r !== 'audit-log')
      )
    } catch {
      return false
    }
  }
  const good = async (ws: Workspace) => {
    const rules = (await readLoaded(ws.disk)).rules.filter((r) => r.file === FILE)
    const slow = rules.filter((r) => r.expr.includes('/api/bus') && r.expr.includes(LE))
    const now = nowSec()
    const quiet = (r: (typeof rules)[number]) => {
      const st = evalRule(allSeries({ apiUp: true, busSlow: false }), now, r)
      return !st.error && st.state === 'inactive' && st.firings === 0
    }
    const fires = (r: (typeof rules)[number]) =>
      evalRule(allSeries({ apiUp: true, busSlow: true }), now, r).state === 'firing'
    return slow.some(
      (r) => r.for >= 300 && r.labels.severity === 'page' && r.labels.team === TEAMS[0] && quiet(r) && fires(r),
    )
  }
  return {
    id: 'black-alert-routes',
    title: '새벽 세 시에 개발 서버가 부른다',
    summary:
      '모든 알림이 모두에게 간다. 개발 서버 알림에 새벽마다 깨고, 정작 느려진 API 는 규칙이 틀려 늘 울린다. ⟦규칙은 비율로 고치고, 알림은 팀마다 제 주인에게만 가게 길을 나눈다.¦깨야 할 때, 깨야 할 사람만 깨게 한다.⟧',
    rank: 'lead',
    skill: 'Prometheus · Alertmanager · Linux',
    chapter: 'incident-alerts',
    culture: '알림 하나에는 주인 하나. 할 일이 없는 알림은 사람을 깨우지 않는다',
    names: ['black.yml', 'alertmanager.yml', FILE],
    order: '알림은 다 같이 받아야지. 우리는 한 팀이잖아. 새벽 세 시에 전 직원이 함께 깨는 거야. 뭉클하지 않아?',
    advice:
      '모두에게 가는 알림은 아무도 안 봐요. 심각도와 팀 라벨로 길을 나누고, 어디에도 안 걸리는 알림은 기본 받는 곳으로 가게 남겨 둬요. 길은 amtool 로 미리 시험할 수 있어요. 새벽에 시험하지 말고요.',
    done: [
      '새벽 세 시에 나만 안 깼어. 조금 서운하네. 다들 그동안 이런 기분이었어?',
      '규칙은 무엇이 나쁜지, 길은 누가 일어날지. 둘을 따로 두면 사람이 바뀌어도 규칙은 그대로예요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('feat: 알림', {
        '.gitignore': 'answers/\n',
        'black.yml': `# 지옥회사 알림 규칙. 고치면: promtool check rules black.yml → sudo 없이 cp black.yml ${FILE} → reload
groups:
  - name: black
    rules:
      - alert: BusApiSlow
${RULE_BUG}        annotations:
          summary: "버스 API 에서 ${LE}초 안에 끝나는 요청이 줄었어요"
`,
        'alertmanager.yml': `# 알림을 누구에게 보낼지. 시험: amtool config routes test --config.file=alertmanager.yml severity=page team=…
route:
  receiver: chat
  group_by: ['alertname']
${ROUTES_BUG}
receivers:
  - name: chat
  - name: nobody
  - name: audit-log
  - name: ${TEAMS[0]}-pager
  - name: ${TEAMS[1]}-pager
`,
        'ROUTES.md': `# 알림이 가야 할 곳

| 알림 | 받는 곳 |
| env=dev (심각도와 상관없이) | nobody |
| severity=page, team=${TEAMS[0]} | ${TEAMS[0]}-pager 와 audit-log 둘 다 |
| severity=page, team=${TEAMS[1]} | ${TEAMS[1]}-pager 와 audit-log 둘 다 |
| 그 밖의 모두 (warning) | chat |
| severity=page 인데 모르는 팀 | 사람이 보는 곳 (chat) 에도 꼭 |
`,
      }),
      { prepare: (disk) => disk.mkdirp(RULES_DIR) },
    ],
    steps: [
      lookUp(
        `평소에 버스 API (/api/bus) 요청 가운데 ${LE}초 안에 끝나는 것은 몇 % (반올림한 정수, 최근 5분)`,
        'share.txt',
        [SHARE],
        { sh: [`promtool query instant http://prometheus:9090 '100 * ${RATIO('5m')}'`] },
        '히스토그램의 le 칸은 "그 시간 안에 끝난 수" 다. 전체 수로 나누면 약속 (SLO) 을 지킨 비율이 된다.',
      ),
      {
        label: `black.yml 의 BusApiSlow 고치기: ⟦최근 5분 비율이 ${FLOOR}% 밑으로 ${FOR} 넘게 이어지면¦지금은 늘 울린다. ${LE}초 안에 끝난 비율이 최근 5분에 ${FLOOR}% 밑이고 그게 ${FOR} 넘게 이어질 때만⟧, severity: page, team: ${TEAMS[0]} → Prometheus 가 읽게 하기`,
        hint: `카운터는 rate(…[5m]) 로, 라벨이 다른 둘은 sum(…) 으로 묶어 나눠요. 비율은 0~1 이라 \`< ${FLOOR / 100}\`. \`promtool check rules black.yml\` 다음 \`cp black.yml ${FILE}\`, \`curl -X POST http://prometheus:9090/-/reload\``,
        check: [{ state: good }],
        solve: [
          edit('black.yml', RULE_BUG, RULE_FIX),
          sh('promtool check rules black.yml'),
          sh(`cp black.yml ${FILE}`),
          sh('curl -X POST http://prometheus:9090/-/reload'),
        ],
        note: '처음 규칙은 라벨 (le) 이 안 맞아 나눗셈의 답이 아예 없었다. 답이 없는 규칙은 영원히 조용하다.',
      },
      lookUp(
        `지금 설정이면 개발 서버 알림 (severity=page team=${TEAMS[1]} env=dev) 이 가는 곳`,
        'dev.txt',
        ['chat'],
        {
          sh: [`amtool config routes test --config.file=alertmanager.yml severity=page team=${TEAMS[1]} env=dev`],
        },
        '지금은 무엇이든 chat 하나로 간다. 그래서 진짜 page 도 채팅에 묻힌다.',
      ),
      {
        label:
          'alertmanager.yml 의 길 나누기: ROUTES.md 의 표대로 (개발 서버는 아무도 안 깨우고, page 는 팀과 기록 둘 다)',
        hint: `routes 는 위에서부터 처음 맞는 하나로 가요. 개발 (\`env="dev"\` → nobody) 을 맨 위에, audit-log 에는 \`continue: true\` 를 줘야 다음 길도 봐요. \`amtool config routes test --config.file=alertmanager.yml severity=page team=${TEAMS[0]} env=prod\` 로 표의 줄마다 시험해요. 모르는 팀의 page 도 사람에게 가는지까지.`,
        check: [{ state: routed }],
        solve: [
          edit(
            'alertmanager.yml',
            ROUTES_BUG,
            `${ROUTES_FIX}    - matchers: ['severity="page"']
      receiver: chat
`,
          ),
          sh('amtool check-config alertmanager.yml'),
          ...cases.map(([l]) =>
            sh(
              `amtool config routes test --config.file=alertmanager.yml severity=${l.severity} team=${l.team} env=${l.env}`,
            ),
          ),
          sh('amtool config routes test --config.file=alertmanager.yml severity=page team=new-team env=prod'),
        ],
        note: 'continue 로 기록에 보낸 뒤 맞는 팀이 없으면 거기서 끝난다. 마지막에 "그 밖의 page" 길을 두지 않으면 새 팀의 장애는 기록에만 남는다.',
      },
      writeDoc(
        'ONCALL.md 에 BusApiSlow 가 울렸을 때 볼 것: 뜻 · 첫 확인 · 누구에게',
        'ONCALL.md',
        [
          `뜻: 버스 API 요청 가운데 ${LE}초 안에 끝나는 비율이 ${FLOOR}% 밑이다`,
          '첫 확인: 공공 버스 API 가 느린지, 5xx 비율, 최근 배포',
          `누구에게: ${TEAMS[0]} 팀 당직`,
        ],
        ['뜻:', '첫 확인:', `누구에게: ${TEAMS[0]}`],
        '세 줄.',
        '새벽에 깬 사람은 생각이 느리다. 처음 볼 것 세 가지를 낮에 적어 둔다.',
      ),
      saveWork(
        ['black.yml', 'alertmanager.yml', 'ONCALL.md'],
        'fix: 알림마다 주인 하나',
        `알림 설정도 코드다. ${AM_CONF} 에 직접 고치면 누가 왜 바꿨는지 남지 않는다.`,
      ),
    ],
  }
})

// ── 3. Kubernetes: 노드 하나가 꺼지면 ──

export const nodeDown = job((pick) => {
  const names = pick(
    ['pay', 'order', 'search', 'mail', 'report'],
    ['ticket', 'gate', 'seat', 'push', 'stats'],
    ['stock', 'cart', 'rank', 'sms', 'export'],
    ['coupon', 'wallet', 'feed', 'notice', 'audit'],
  )
  const shift = pick(0, -20, -10, -34)
  const IMAGE = 'registry.corp.local/black/pay-api:3.1.0'
  const up = (mb: number, by: number) => Math.ceil((mb * by) / 10 / 64) * 64
  // [replicas, request now, limit now, MB used now, the week's highest MB]
  const shape: [number, number, number, number, number][] = [
    [4, 2048, 4096, 390, 520],
    [3, 3072, 4096, 790, 900],
    [2, 1536, 4096, 1190, 1420],
    [6, 512, 1024, 210, 260],
    [2, 0, 0, 990, 1230],
  ]
  const apps = shape.map(([replicas, req, lim, now, peak], i) => ({
    name: names[i]!,
    replicas,
    req,
    lim,
    now: now + shift,
    peak: peak + shift * 2,
  }))
  const plan = apps.map((a) => ({ ...a, want: up(a.peak, 12), cap: up(a.peak, 15) }))
  const TWO = ALLOCATABLE * (NODES.length - 1)
  const left = TWO - sum(plan.map((a) => a.want * a.replicas))
  const waste = [...apps].sort((a, b) => (b.req - b.peak) * b.replicas - (a.req - a.peak) * a.replicas)
  const bare = apps.find((a) => a.req === 0)!
  const week = range(28).flatMap((k) =>
    apps.map((a, i) => [
      `${['월', '화', '수', '목', '금', '토', '일'][Math.floor(k / 4)]} ${two((k % 4) * 6)}:00`,
      a.name,
      k === (i * 5 + 9) % 28 ? a.peak : a.now - 30 + ((k * 13 + i * 7) % 61),
    ]),
  )
  const K = `kubectl -n ${HELL_NS}`
  const PLAN_BUG = `    use = sum(week) / len(week)
    return int(use), int(use)
`
  const PLAN_FIX = `    def up(mb):
        return int(-(-mb // 64)) * 64

    peak = max(week)
    return up(peak * 12 / 10), up(peak * 15 / 10)
`
  const applied = async (ws: Workspace) => {
    const ds = (await readK8s(ws.disk)).deployments.filter((d) => d.ns === HELL_NS)
    const pods = (await snapshot(ws.disk)).pods.filter((p) => p.ns === HELL_NS)
    return plan.every((a) => {
      const d = ds.find((x) => x.name === a.name)
      const mine = pods.filter((p) => p.owner === a.name)
      return (
        d?.spec.reqMem === a.want &&
        d.spec.limMem === a.cap &&
        d.replicas === a.replicas &&
        mine.length === a.replicas &&
        mine.every((p) => p.ready && p.spec.reqMem === a.want)
      )
    })
  }
  return {
    id: 'black-node-down',
    title: '노드 하나가 꺼지면 다 같이 꺼진다',
    summary:
      '클러스터가 꽉 찼다고 파드가 안 뜨는데, 실제 메모리는 반도 안 쓴다. ⟦한 주의 실제 사용량으로 앱마다 달라는 만큼 (requests) 을 다시 정해, 노드 하나가 꺼져도 모두 뜰 자리를 만든다.¦노드 하나가 꺼져도 모두 뜰 자리를 만든다.⟧',
    rank: 'lead',
    skill: 'Kubernetes · Python',
    chapter: 'k8s-pods',
    culture: '자리는 느낌이 아니라 한 주의 최고값으로 정하고, 노드 하나 몫을 비워 둔다',
    names: ['week.csv', 'plan.py'],
    order: 'requests 를 전부 0 으로 하면 다 뜨잖아. 달라는 게 없으면 거절할 것도 없지. 사람도 그렇게 뽑았어.',
    advice: `requests 가 0 인 파드는 자리가 모자랄 때 제일 먼저 쫓겨나요. 반대로 넉넉히 적은 앱은 안 쓰는 자리를 막고요. week.csv 의 최고값에 조금 얹으면 둘 다 풀려요. ${bare.name} 를 특히 보세요.`,
    done: [
      '노드를 하나 꺼 봤는데 아무 일도 안 일어났어. 재미없네. 두 개 꺼 봐도 돼?',
      '평균으로 정하면 붐비는 시간에 죽고, 겁으로 정하면 자리가 없어요. 최고값에 여유를 얹는 게 약속이에요.',
    ],
    files: {
      ...ANSWERS,
      'week.csv': csv('at,app,mb', week),
      'test_plan.py': `"""plan.py 테스트. 실행: python3 test_plan.py (테스트는 고치지 마세요)"""
from plan import sizes

assert sizes([100, 640, 120]) == (768, 960), '평균이 아니라 최고값의 1.2배와 1.5배'
assert sizes([500]) == (640, 768), '64Mi 단위로 올림 (600 → 640, 750 → 768)'
assert sizes([800, 700]) == (960, 1216)
assert all(isinstance(x, int) for x in sizes([333])), '정수로'
print('OK — plan')
`,
    },
    setup: [
      repo('feat: 자리 계획', {
        '.gitignore': 'answers/\n__pycache__/\nplan.sh\n',
        'plan.py': `"""한 주의 사용량 (week.csv) 으로 앱마다 requests · limits (Mi) 정하기. 실행: python3 plan.py > plan.sh"""
import csv


def sizes(week):
    """(requests, limits): 최고값의 1.2배와 1.5배를 64Mi 단위로 올림."""
${PLAN_BUG}

if __name__ == '__main__':
    use = {}
    for row in csv.DictReader(open('week.csv', encoding='utf-8')):
        use.setdefault(row['app'], []).append(int(row['mb']))
    for app, week in use.items():
        req, lim = sizes(week)
        print(f'${K} set resources deploy/{app} --requests=memory={req}Mi --limits=memory={lim}Mi')
`,
      }),
      {
        prepare: (disk) =>
          seedHell(
            disk,
            apps.map((a) => ({
              name: a.name,
              replicas: a.replicas,
              history: [
                {
                  spec: spec('app', IMAGE, a.req, a.lim, [{ name: 'CACHE_MB', value: String(a.now - 90) }]),
                  cause: '첫 배포',
                },
              ],
            })),
          ),
      },
    ],
    steps: [
      lookUp(
        '자리가 없어 안 뜬 (Pending) 파드가 있는 앱',
        'pending.txt',
        [names[3]!],
        {
          sh: [`${K} get pods`, 'kubectl describe nodes | grep -A6 "Allocated resources"', 'kubectl top nodes'],
          hint: `\`${K} get pods\` 의 STATUS, 그리고 \`kubectl describe nodes\` (잡아 둔 자리) 와 \`kubectl top nodes\` (진짜 쓰는 양) 를 견줘요.`,
        },
        '노드는 달라는 만큼 (requests) 으로 꽉 찼는데 실제로는 반도 안 쓴다.',
      ),
      lookUp(
        '달라고만 하고 안 쓰는 자리가 가장 큰 앱 ((지금 requests − week.csv 최고값) × 파드 수)',
        'waste.txt',
        [waste[0]!.name],
        {
          sh: [
            'kubectl describe nodes',
            ...apps.map((a) => `grep ,${a.name}, week.csv | cut -d, -f3 | sort -n | tail -1`),
          ],
          hint: `\`kubectl describe nodes\` 의 파드별 Memory Requests 와, 앱마다 \`grep ,앱, week.csv | cut -d, -f3 | sort -n | tail -1\` (한 주 최고값) 을 견줘요.`,
        },
        '만든 사람이 겁이 나서 크게 적어 둔 숫자를 아무도 다시 보지 않았다.',
      ),
      fixCode(
        'requests 는 최고값의 1.2배, limits 는 1.5배, 64Mi 단위로 올림',
        'plan.py',
        'test_plan.py',
        PLAN_BUG,
        PLAN_FIX,
        '`max(week)` 로 최고값을 잡고, 올림은 `-(-x // 64) * 64` 또는 math.ceil. 정수로 돌려줘요.',
        '평균은 조용한 새벽까지 넣은 숫자다. 붐비는 시간에 평균만큼만 주면 그때 죽는다.',
      ),
      {
        label: '계획대로 다섯 앱의 requests · limits 를 바꾸고, 파드가 모두 뜬 것 보기 (파드 수는 그대로)',
        hint: `\`python3 plan.py > plan.sh\`, \`cat plan.sh\` 로 읽어 보고 \`bash plan.sh\`, \`${K} get pods\``,
        check: [{ state: applied }],
        solve: [sh('python3 plan.py > plan.sh'), sh('cat plan.sh'), sh('bash plan.sh'), sh(`${K} get pods`)],
        note: `requests 가 0 이던 ${bare.name} 는 늘었고 나머지는 줄었다. 줄이기만 하는 일이 아니라 맞추는 일이다.`,
      },
      lookUp(
        `노드 하나가 꺼져 둘만 남으면 (노드마다 ${ALLOCATABLE}Mi) 남는 자리는 몇 Mi (${TWO} − 다섯 앱의 requests × 파드 수 합)`,
        'left.txt',
        [left],
        { sh: ['cat plan.sh', `${K} get deploy`] },
        '0 보다 크니 하나가 꺼져도 모두 옮겨 뜰 수 있다. 처음에는 노드 셋으로도 모자랐다.',
      ),
      writeDoc(
        'CAPACITY.md 에 규칙: requests 기준 · 비워 둘 몫 · 다시 보는 때',
        'CAPACITY.md',
        [
          'requests: 한 주 최고값의 1.2배, 64Mi 단위',
          '비워 둘 몫: 노드 하나가 꺼져도 모두 뜰 만큼',
          '다시 보는 때: 석 달마다, 그리고 새 버전이 메모리를 더 쓸 때',
        ],
        ['requests:', '비워 둘 몫:', '다시 보는 때:'],
        '세 줄.',
        '규칙이 없으면 다음 사람도 겁나는 만큼 적는다.',
      ),
      saveWork(
        ['plan.py', 'CAPACITY.md'],
        'feat: 쓰는 만큼 자리 잡기',
        'week.csv 만 새로 받으면 석 달 뒤에 또 돌릴 수 있다.',
      ),
    ],
  }
})

export const toolsLead1 = [emptyWarehouse, alertRoutes, nodeDown]
