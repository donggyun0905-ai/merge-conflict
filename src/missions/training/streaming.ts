import { removeTree } from '../../data/team/common'
import { DUST_TOPIC, seedDust } from '../../kafka/dust'
import { readStreamRuns, droppedIn } from '../../spark/streams'
import type { StreamRun } from '../../spark/streams'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Spark 스트리밍 (docs/GAPS_PLAN.md G-6b, 시니어, before `late-events-watermark`), taught
 * by 서지윤: read the fine-dust topic as a stream, count it in 10-minute windows, add a watermark and
 * see the late 08:4x readings dropped, write finished windows to CSV with a checkpoint, and run it
 * again to see it resume. Judged by what the small PySpark logs per query (`spark/streams.ts`).
 */
export const DIR = `${HOME}/edu-stream`
export const APP = `${DIR}/dust.py`
export const OUT = `${DIR}/out`
export const CHK = `${DIR}/chk`

export const STARTER = `# 미세먼지 측정값 스트리밍 연습 (서지윤)
# 돌리기: cd ~/edu-stream && spark-submit dust.py
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("dust-stream").getOrCreate()

raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "${DUST_TOPIC}")
       .option("startingOffsets", "earliest")
       .option("maxOffsetsPerTrigger", 30)   # 한 배치에 30건씩: 배치가 여러 번 돌아요
       .load())

schema = "station STRING, pm10 INT, ts TIMESTAMP"
events = raw.select(F.from_json(F.col("value").cast("string"), schema).alias("e")).select("e.*")

q = (events.writeStream
     .outputMode("append")
     .format("console")
     .trigger(availableNow=True)
     .start())
q.awaitTermination()
`

async function prepare(disk: Disk) {
  await seedDust(disk)
  await disk.mkdirp(DIR)
  await disk.writeText(APP, STARTER)
  await removeTree(disk, OUT)
  await removeTree(disk, CHK)
}

const runs = async (ws: Workspace) => (await readStreamRuns(ws.disk)).filter((r) => r.topic === DUST_TOPIC)
const any = async (ws: Workspace, ok: (r: StreamRun) => boolean) => (await runs(ws)).some(ok)
const windowed = (r: StreamRun) => r.agg && r.window === 600
const csvRun = (r: StreamRun) => r.sink === 'csv' && !!r.path && r.batches.length > 0

export const streamingTraining: MissionDef = {
  id: 'edu-streaming-basics',
  title: '기초 교육: Spark 스트리밍 (창 · 워터마크 · 체크포인트)',
  summary:
    'Kafka 토픽 dust-readings 를 Spark Structured Streaming 으로 읽어 10분 창마다 정류장별로 세고, 워터마크로 늦게 온 데이터가 버려지는 것을 보고, 끝난 창을 체크포인트와 함께 CSV 로 쓴 뒤 다시 돌려 이어지는 것을 확인한다.',
  rank: '시니어',
  skill: 'Spark 스트리밍 · Kafka',
  service: '기초 교육',
  from: 'angel',
  chapter: 'spark-streaming',
  names: [DUST_TOPIC, '~/edu-stream/dust.py'],
  parSeconds: 600,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'topic',
      label: `토픽 ${DUST_TOPIC} 의 메시지 몇 개 보기`,
      hint: `\`kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic ${DUST_TOPIC} --from-beginning --max-messages 5\`. 값은 JSON 이고 \`ts\` 가 측정한 시각 (이벤트 시각) 이에요.`,
      gui: `**Kafka** 앱에서 토픽 \`${DUST_TOPIC}\` 의 메시지를 봐요. (스트리밍 잡은 터미널에서 돌려요.)`,
      check: async (ws) => ranCommand(ws, ['shell'], new RegExp(`kafka-console-consumer.*${DUST_TOPIC}`)),
    },
    {
      id: 'stream',
      label: 'dust.py 그대로 돌려 마이크로 배치 보기',
      hint: '`cd ~/edu-stream && spark-submit dust.py`. `Batch: 0`, `Batch: 1` … 로 30건씩 나와요. 스트리밍 DataFrame 에 `.count()` 나 `.show()` 를 하면 안 되고 `writeStream.start()` 로 돌려요.',
      gui: '터미널 앱에서 `cd ~/edu-stream` → `spark-submit dust.py`.',
      check: async (ws) => any(ws, (r) => r.sink === 'console' && r.batches.length >= 2),
    },
    {
      id: 'window',
      label: '10분 창 · 정류장별로 세기 (outputMode complete)',
      hint: '`code ~/edu-stream/dust.py` 에서 `counts = events.groupBy(F.window("ts", "10 minutes"), "station").count()` 를 만들고 `counts.writeStream.outputMode("complete")…` 로 바꿔요. 마지막 배치에 08:40 창의 mapo 3건이 보여요.',
      gui: '**코드** 앱에서 `~/edu-stream/dust.py` 를 고치고 터미널에서 `spark-submit dust.py`.',
      check: async (ws) => any(ws, (r) => windowed(r) && r.mode === 'complete' && r.batches.length > 0),
      stuck: async (ws) =>
        (await any(ws, (r) => r.agg && r.window !== 600))
          ? '창 크기를 "10 minutes" 로 해요: F.window("ts", "10 minutes").'
          : null,
    },
    {
      id: 'watermark',
      label: '워터마크 10분 + append: 늦게 온 08:4x 3건이 버려지는 것 보기',
      hint: '집계 전에 `events = events.withWatermark("ts", "10 minutes")`, 그리고 `outputMode("append")`. 끝에 `print(sum(p["stateOperators"][0]["numRowsDroppedByWatermark"] for p in q.recentProgress))` 를 넣으면 3 이 나와요.',
      gui: '**코드** 앱에서 dust.py 에 withWatermark 를 넣고 append 로 바꿔 터미널에서 다시 돌려요.',
      check: async (ws) => any(ws, (r) => windowed(r) && !!r.watermark && r.mode === 'append' && droppedIn(r) > 0),
      stuck: async (ws) => {
        if (await any(ws, (r) => windowed(r) && !r.watermark && r.mode === 'append'))
          return '워터마크 없이 append 는 안 돼요. 언제 창이 끝났는지 모르니까요. withWatermark 를 groupBy 앞에 넣어요.'
        if (await any(ws, (r) => windowed(r) && !!r.watermark && droppedIn(r) === 0 && r.batches.length <= 1))
          return '배치가 하나뿐이면 워터마크가 아직 0 이라 아무것도 안 버려요. maxOffsetsPerTrigger 30 을 남겨 둬요.'
        return null
      },
    },
    {
      id: 'sink',
      label: '끝난 창을 CSV 로 쓰기 (checkpointLocation 과 함께)',
      hint: '창 열을 풀어서 `counts.select(F.col("window.start").alias("start"), "station", "count")` → `.writeStream.outputMode("append").format("csv").option("header", True).option("path", "out").option("checkpointLocation", "chk")`. `ls out chk/offsets chk/commits` 로 확인해요.',
      gui: '**코드** 앱에서 sink 를 csv 로 바꾸고 터미널에서 돌린 뒤 `ls ~/edu-stream/out`.',
      check: async (ws) =>
        (await any(ws, (r) => windowed(r) && csvRun(r) && !!r.watermark)) &&
        (await ws.disk.exists(`${CHK}/commits/0`)) &&
        (await ws.disk.isDir(OUT)) &&
        (await ws.disk.pfs.readdir(OUT)).some((f) => f.endsWith('.csv')),
      stuck: async (ws) =>
        (await any(ws, (r) => windowed(r) && csvRun(r) && r.checkpoint !== CHK))
          ? '체크포인트를 ~/edu-stream/chk 에 둬요: .option("checkpointLocation", "chk") (cd ~/edu-stream 에서 돌리면).'
          : null,
    },
    {
      id: 'resume',
      label: '같은 체크포인트로 다시 돌려 이어지는 것 보기',
      hint: '한 번 더 `spark-submit dust.py`. 새 데이터가 없으니 배치가 안 돌고, `chk/commits` 의 마지막 번호에서 이어요. 체크포인트를 지우면 처음부터 다시 읽어 같은 창을 또 써요.',
      gui: '터미널 앱에서 `spark-submit dust.py` 를 한 번 더.',
      check: async (ws) => any(ws, (r) => r.checkpoint === CHK && r.resumed !== null),
    },
  ],

  solution: [
    {
      title: '토픽 보기',
      commands: [
        `kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic ${DUST_TOPIC} --from-beginning --max-messages 5`,
      ],
      text: '값은 JSON 이다. ts 는 측정한 시각이고, Kafka 에 도착한 시각 (timestamp) 과 다를 수 있다.',
    },
    {
      title: '스트림 그대로',
      commands: ['cd ~/edu-stream', 'spark-submit dust.py'],
      edit: {
        file: APP,
        find: `q = (events.writeStream
     .outputMode("append")`,
        replace: `counts = events.groupBy(F.window("ts", "10 minutes"), "station").count()
q = (counts.writeStream
     .outputMode("complete")`,
      },
      text: '스트리밍은 새로 온 데이터를 마이크로 배치로 나눠 처리한다. 연습용 Spark 는 토픽에 있는 것을 다 처리하고 멈춘다 (availableNow). 다음은 10분 창으로 센다.',
    },
    {
      title: '10분 창',
      commands: ['spark-submit dust.py'],
      edit: {
        file: APP,
        find: `counts = events.groupBy(F.window("ts", "10 minutes"), "station").count()
q = (counts.writeStream
     .outputMode("complete")
     .format("console")`,
        replace: `events = events.withWatermark("ts", "10 minutes")
counts = events.groupBy(F.window("ts", "10 minutes"), "station").count()
q = (counts.select(F.col("window.start").alias("start"), "station", "count")
     .writeStream
     .outputMode("append")
     .format("csv").option("header", True)
     .option("path", "out").option("checkpointLocation", "chk")`,
      },
      text: 'complete 는 매 배치 모든 창을 다시 쓴다. 늦게 온 08:4x 도 세진다. 다음은 워터마크를 넣고 끝난 창만 CSV 로 쓴다.',
    },
    {
      title: '워터마크 · CSV',
      commands: ['spark-submit dust.py', 'ls out chk/commits'],
      text: '워터마크 = 본 것 중 가장 늦은 시각 − 10분. 그보다 이른 데이터는 버리고, 워터마크가 지난 창만 append 로 한 번 쓴다. 파일 싱크는 체크포인트가 꼭 있어야 한다.',
    },
    {
      title: '이어 하기',
      commands: ['spark-submit dust.py', 'ls chk/commits'],
      text: '체크포인트의 offsets · commits 를 읽고 마지막 배치 다음부터 한다. 새 데이터가 없으면 아무 배치도 돌지 않는다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '실시간 집계는 Spark 스트리밍으로 해요. Kafka 를 맡은 {{jiyoon}} 님이 알려 준대요!',
      },
      {
        from: 'jiyoon',
        text: '측정소 세 곳의 미세먼지 값이 dust-readings 토픽으로 들어와요. 이걸 10분마다 세는 잡을 만들어 봐요. 한 곳은 네트워크가 끊겼다가 밀린 걸 늦게 보냈어요.',
      },
    ],
    steps: {
      stream: [{ from: 'jiyoon', text: '배치가 여러 번 돌죠? 스트리밍은 끝없는 표를 조금씩 잘라 처리하는 거예요.' }],
      window: [
        {
          from: 'jiyoon',
          text: '08:40 창에 mapo 3건 보여요? 09:29 까지 다 받은 다음에 도착한 거예요. 이걸 언제까지 기다려 줄지가 워터마크예요.',
        },
      ],
      watermark: [
        { from: 'jiyoon', text: '10분 넘게 늦은 3건은 버렸어요. 대신 Spark 가 창을 영원히 들고 있지 않아도 돼요.' },
      ],
    },
    complete: [
      {
        from: 'jiyoon',
        text: '창, 워터마크, 체크포인트. 다음 주에 대시보드 잡 하나 같이 봐요. 늦게 오는 데이터 때문에 숫자가 이상하대요.',
      },
    ],
  },
}
