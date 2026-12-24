import { removeTree } from '../data/team/common'
import { withKafka } from '../kafka/engine'
import { droppedIn, readStreamRuns, rowsIn } from '../spark/streams'
import type { StreamRun } from '../spark/streams'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (데이터 플랫폼, docs/GAPS_PLAN.md G-6b): 서지윤's live fine-dust dashboard counts mapo
 * low. The mapo station's LTE modem buffers and sends each reading about 20 minutes late, and the
 * streaming job's watermark is 5 minutes, so almost every mapo reading is dropped as late. Reproduce
 * it, measure the lateness (Kafka arrival time vs. the event time `ts`), raise the delay enough (but
 * not to hours: the state grows), and reprocess from the start with a new checkpoint and output
 * folder: the old checkpoint resumes after the dropped rows, and the old file sink's metadata would
 * skip the batches it already has. Judged by the queries the small PySpark logs and the new output.
 */
export const TOPIC = 'dust-live'
export const JOBS = `${HOME}/stream-jobs`
export const APP = `${JOBS}/dust_live.py`
export const OUT_V1 = `${JOBS}/out/dust_live`
export const CHK_V1 = `${JOBS}/chk/dust_live`
export const LATENESS = `${JOBS}/lateness.txt`
/** Minutes the new modem holds a reading back. */
export const lateMin = () => perDeal(20, 15, 30, 25)
/** A watermark that waits a little longer than that. */
const enough = () => lateMin() + 5
const STATIONS = ['jongno', 'gangnam', 'mapo']
const BASE = Date.UTC(2026, 2, 6, 9, 0)

const pad = (n: number) => String(n).padStart(2, '0')
const at = (m: number) => `2026-03-06 09:${pad(m)}:00`
export const livePm10 = (station: number, m: number) => 25 + station * 15 + (m % 5) * 4

/** In arrival order (one partition): jongno and gangnam on time, mapo 20 minutes late. */
export function liveRecords() {
  const out: { k: string; v: string; t: number }[] = []
  for (let a = 0; a < 60 + lateMin(); a++) {
    for (const [i, station] of STATIONS.entries()) {
      const m = station === 'mapo' ? a - lateMin() : a
      if (m < 0 || m >= 60) continue
      out.push({
        k: station,
        v: JSON.stringify({ station, pm10: livePm10(i, m), ts: at(m) }),
        t: BASE + a * 60_000 + i * 1000,
      })
    }
  }
  return out
}

export const JOB = `# 실시간 미세먼지 대시보드 잡 (서지윤)
# 10분마다 측정소별 측정 수 · 평균. 대시보드는 out/dust_live 의 CSV 를 읽어요.
# 돌리기: cd ~/stream-jobs && spark-submit dust_live.py
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("dust-live").getOrCreate()

raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "${TOPIC}")
       .option("startingOffsets", "earliest")
       .option("maxOffsetsPerTrigger", 20)
       .load())

schema = "station STRING, pm10 INT, ts TIMESTAMP"
events = raw.select(F.from_json(F.col("value").cast("string"), schema).alias("e")).select("e.*")

agg = (events.withWatermark("ts", "5 minutes")
       .groupBy(F.window("ts", "10 minutes"), "station")
       .agg(F.count("*").alias("readings"), F.avg("pm10").alias("avg_pm10")))

q = (agg.select(F.col("window.start").alias("start"), "station", "readings", "avg_pm10")
     .writeStream.outputMode("append")
     .format("csv").option("header", True)
     .option("path", "out/dust_live")
     .option("checkpointLocation", "chk/dust_live")
     .trigger(availableNow=True)
     .start())
q.awaitTermination()

dropped = sum(p["stateOperators"][0]["numRowsDroppedByWatermark"] for p in q.recentProgress)
print("batches", len(q.recentProgress), "dropped by watermark", dropped)
`

const README = `# mapo 측정소만 숫자가 이상해요 (서지윤)

대시보드의 10분 측정 수: jongno 10, gangnam 10, mapo 0 ~ 2.
mapo 측정기는 1분마다 잘 측정하고 있대요 (현장 확인함).
지난달 mapo 에 LTE 모뎀을 바꿨는데, 그때부터인 것 같아요.

잡: ~/stream-jobs/dust_live.py (토픽 ${TOPIC})
- 고친 다음에는 처음부터 다시 처리해야 대시보드가 맞아요.
- 워터마크를 몇 시간씩 잡으면 안 돼요. 상태 (state) 가 커져서 지난번에 OOM 났어요.
- 늦는 정도를 재서 ~/stream-jobs/lateness.txt 에 분 단위 숫자로 남겨 주세요.
`

async function prepare(disk: Disk) {
  await withKafka(disk, (k) => {
    if (k.topicNames().includes(TOPIC)) k.deleteTopic(TOPIC)
    k.createTopic(TOPIC, 1, 3, { 'retention.ms': '-1' })
    k.topic(TOPIC).parts[0]!.recs.push(...liveRecords())
    k.dirty = true
  })
  await disk.mkdirp(JOBS)
  await disk.writeText(APP, JOB)
  await disk.writeText(`${JOBS}/README.md`, README)
  await removeTree(disk, `${JOBS}/out`)
  await removeTree(disk, `${JOBS}/chk`)
  if (await disk.exists(LATENESS)) await disk.writeText(LATENESS, '')
}

const runs = async (ws: Workspace) => (await readStreamRuns(ws.disk)).filter((r) => r.topic === TOPIC)
const delayOk = (r: StreamRun) => !!r.watermark && r.watermark[1] >= lateMin() * 60 && r.watermark[1] <= 2 * 3600

/** A full reprocess: new checkpoint and output, nothing dropped, every record read. */
const reprocessed = (r: StreamRun) =>
  delayOk(r) &&
  r.resumed === null &&
  r.checkpoint !== CHK_V1 &&
  r.sink === 'csv' &&
  !!r.path &&
  r.path !== OUT_V1 &&
  droppedIn(r) === 0 &&
  rowsIn(r) === r.available

async function fixedRun(ws: Workspace) {
  return (await runs(ws)).find(reprocessed) ?? null
}

async function outputText(disk: Disk, dir: string) {
  if (!(await disk.isDir(dir))) return ''
  const files = (await disk.pfs.readdir(dir)).filter((f) => f.endsWith('.csv')).sort()
  return (await Promise.all(files.map((f) => disk.readText(`${dir}/${f}`)))).join('')
}

export const lateEventsWatermark: MissionDef = dealtMission(() => ({
  id: 'late-events-watermark',
  title: '대시보드에서 mapo 만 숫자가 모자란다',
  summary:
    '실시간 미세먼지 집계 잡 (Spark Structured Streaming) 에서 mapo 측정소 값이 거의 다 빠진다. ⟦모뎀이 바뀐 뒤 데이터가 늦게 도착해서 워터마크 (5분) 에 걸려 버려지고 있다. 늦는 정도를 재고, 워터마크를 알맞게 늘리고, 새 체크포인트로 처음부터 다시 처리한다.¦왜 빠지는지 재고, 하나도 안 버려지게 고쳐 처음부터 다시 처리한다.⟧',
  rank: '시니어',
  skill: 'Spark 스트리밍 · Kafka',
  service: 'Dativus',
  from: 'angel',
  chapter: 'spark-streaming',
  names: ['~/stream-jobs/dust_live.py', '~/stream-jobs/lateness.txt', TOPIC],
  parSeconds: 900,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'reproduce',
      label: '잡을 그대로 돌려 워터마크에 버려지는 줄 수 보기',
      hint: '`cat ~/stream-jobs/README.md` → `cd ~/stream-jobs && spark-submit dust_live.py`. 끝 줄 `dropped by watermark` 가 0 이 아니에요. `cat out/dust_live/*.csv` 로 mapo 측정 수도 봐요.',
      check: async (ws) => (await runs(ws)).some((r) => r.checkpoint === CHK_V1 && droppedIn(r) > 0),
    },
    {
      id: 'lateness',
      label: 'mapo 데이터가 몇 분 늦게 오는지 재서 lateness.txt 에',
      hint: '스트림의 `timestamp` 열이 Kafka 에 도착한 시각, `ts` 가 측정한 시각이에요. 잠깐 다른 파일 (예: `peek.py`) 에 `raw.select("timestamp", F.from_json(F.col("value").cast("string"), schema).alias("e")).select("timestamp", "e.*")` 를 console 로 써서 mapo 줄을 보거나, `kafka-console-consumer.sh … --topic dust-live --from-beginning --property print.timestamp=true --max-messages 70`. 몇 분인지 `echo 숫자 > ~/stream-jobs/lateness.txt`.',
      check: async (ws) =>
        (await ws.disk.exists(LATENESS)) &&
        new RegExp(`(^|\\D)${lateMin()}(\\D|$)`).test(await ws.disk.readText(LATENESS)),
      stuck: async (ws) => {
        if (!(await ws.disk.exists(LATENESS))) return null
        const n = Number((await ws.disk.readText(LATENESS)).match(/\d+/)?.[0])
        if (!n) return null
        return n < lateMin()
          ? `${n}분보다 더 늦어요. mapo 의 같은 측정값이 도착한 시각 (timestamp) 과 측정 시각 (ts) 을 몇 줄 비교해 봐요.`
          : `${n}분은 너무 길어요. jongno 처럼 제때 오는 곳과 비교하지 말고 mapo 만 봐요: 도착 − 측정.`
      },
    },
    {
      id: 'fix',
      label:
        '⟦워터마크를 늘리고 새 체크포인트 · 새 출력으로 처음부터 다시 처리 (버려지는 줄 0)¦버려지는 줄이 0 이 되게 고치고, 처음부터 다시 처리⟧',
      hint: `\`code ~/stream-jobs/dust_live.py\`: \`withWatermark("ts", "5 minutes")\` 를 늦는 시간 이상 (예: "${enough()} minutes", 몇 시간은 안 돼요) 으로, 그리고 \`out/dust_live\` → \`out/dust_live_v2\`, \`chk/dust_live\` → \`chk/dust_live_v2\`. 다시 \`spark-submit dust_live.py\` 해서 \`dropped by watermark 0\`.`,
      check: async (ws) => !!(await fixedRun(ws)),
      stuck: async (ws) => {
        const last = (await runs(ws))[0]
        if (!last || (last.checkpoint === CHK_V1 && last.resumed === null && !delayOk(last))) return null
        if (last.watermark && last.watermark[1] > 2 * 3600)
          return '워터마크가 너무 길어요. 그만큼 창을 상태로 들고 있어서 메모리가 커지고, 결과도 그만큼 늦게 나와요. 늦는 시간보다 조금 크게 잡아요.'
        if (last.watermark && last.watermark[1] < lateMin() * 60)
          return `아직 버려지는 줄이 있어요. mapo 는 ${lateMin()}분 늦게 와요. 워터마크 지연을 그보다 크게 해요.`
        if (last.resumed !== null)
          return '체크포인트가 이어져서 이미 버린 데이터는 다시 안 읽어요 (새 배치 없음). 체크포인트 폴더를 새 이름 (chk/dust_live_v2) 으로 바꿔 처음부터 다시 처리해요. 예전 폴더를 지우지 말고 새로 만들어요.'
        if (last.path === OUT_V1)
          return '출력 폴더가 예전 그대로예요. 파일 싱크는 out/dust_live/_spark_metadata 에 이미 쓴 배치 번호가 있어서 같은 번호의 배치를 건너뛰어요. 출력도 새 폴더 (out/dust_live_v2) 로 해요.'
        return null
      },
    },
    {
      id: 'output',
      label: '새 출력에서 mapo 09:00 창의 측정 수가 10 인지 확인',
      hint: '`cat ~/stream-jobs/out/dust_live_v2/*.csv | grep mapo`. 09:00 · 09:10 · 09:20 창에 readings 10. 뒤쪽 창은 워터마크가 아직 안 지나서 다음 데이터가 오면 나와요. 대시보드가 새 폴더를 읽게 바꾸는 건 지윤 님이 해요.',
      check: async (ws) => {
        const r = await fixedRun(ws)
        if (!r?.path) return false
        const text = await outputText(ws.disk, r.path)
        return /2026-03-06 09:00:00,mapo,10,/.test(text) && ranCommand(ws, ['shell'], /\bcat\b.*\.csv|\bgrep\b.*mapo/)
      },
    },
  ],

  solution: [
    {
      title: '재현',
      commands: [
        'cat ~/stream-jobs/README.md',
        'cd ~/stream-jobs',
        'spark-submit dust_live.py',
        'cat out/dust_live/*.csv',
      ],
      text: 'dropped by watermark 가 0 이 아니고 mapo 측정 수가 0 ~ 2 다. 데이터는 왔는데 늦게 와서 버려졌다.',
    },
    {
      title: '얼마나 늦나',
      commands: [
        'kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic dust-live --from-beginning --property print.timestamp=true --max-messages 70',
        `echo ${lateMin()} > ~/stream-jobs/lateness.txt`,
      ],
      edit: {
        file: APP,
        find: `agg = (events.withWatermark("ts", "5 minutes")`,
        replace: `agg = (events.withWatermark("ts", "${enough()} minutes")`,
      },
      text: `mapo 의 09:00 측정값이 09:${lateMin()} 에 도착한다 (CreateTime 이 측정 시각보다 ${lateMin()}분 뒤). 워터마크 5분이면 그보다 늦은 것은 다 버려진다. 지연은 늦는 시간보다 조금 크게 (${enough()}분). 너무 크면 상태가 커지고 결과가 늦다.`,
    },
    {
      title: '같은 체크포인트로 돌려 보기',
      commands: ['spark-submit dust_live.py'],
      edit: {
        file: APP,
        find: `     .option("path", "out/dust_live")
     .option("checkpointLocation", "chk/dust_live")`,
        replace: `     .option("path", "out/dust_live_v2")
     .option("checkpointLocation", "chk/dust_live_v2")`,
      },
      text: '체크포인트가 마지막 배치 다음부터 이어서 새 배치가 없다. 버린 데이터는 돌아오지 않는다. 그래서 새 체크포인트 · 새 출력 폴더로 earliest 부터 다시 처리한다 (예전 폴더는 되돌릴 때를 위해 남긴다).',
    },
    {
      title: '처음부터 다시 처리',
      commands: ['spark-submit dust_live.py', 'cat out/dust_live_v2/*.csv'],
      text: 'dropped by watermark 0, mapo 의 창마다 측정 수 10. 대시보드를 새 폴더로 옮긴다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '지윤 님 실시간 대시보드에서 mapo 측정소만 숫자가 모자라대요. ~/stream-jobs/README.md 를 봐 주세요!',
      },
      {
        from: 'jiyoon',
        text: '측정기는 멀쩡하대요. 데이터도 토픽에 다 들어와 있어요. 그런데 집계에서는 사라져요.',
      },
    ],
    steps: {
      reproduce: [{ from: 'jiyoon', text: '버려진 게 이렇게 많았어요? 워터마크 5분… 제가 예전에 잡은 값이에요.' }],
      lateness: [
        { from: 'jiyoon', text: `${lateMin()}분이요. 새 모뎀이 모아서 보내는 설정이었네요. 통신팀에도 알려 둘게요.` },
      ],
      fix: [
        { from: 'jiyoon', text: '버려진 게 0. 예전 체크포인트는 지우지 말고 둬요. 뭔가 잘못되면 되돌아갈 수 있게요.' },
      ],
    },
    complete: [
      { from: 'jiyoon', text: '대시보드를 새 폴더로 옮겼어요. mapo 도 10 이에요. 고마워요!' },
      { from: 'angel', text: '늦게 오는 데이터는 버그가 아니라 현실이에요. 얼마나 기다릴지 정하는 게 워터마크예요.' },
    ],
  },
}))
