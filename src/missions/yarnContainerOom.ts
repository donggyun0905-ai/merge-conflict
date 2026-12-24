import { readCsvOutput } from '../spark/history'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import { freshYarn, readYarn, saveYarn, seedApp } from '../yarn/engine'
import type { YarnApp, YarnState } from '../yarn/engine'
import type { MissionDef } from './types'

/**
 * 긴급 (시니어, docs/GAPS_PLAN.md G-11c-2, after `spark-slow-join`): the 03:10 Spark batch
 * `station-hourly` on YARN failed. Since a station's firmware update it sends every second, so the
 * task that collects that station's readings holds half the data off-heap and YARN kills its
 * container (memoryOverhead 409MB by default for 4g). Find the failed app, read why in its logs,
 * raise spark.executor.memoryOverhead, then the rerun waits in ACCEPTED: your own notebook session
 * from Friday still holds 20 of the queue's 32 cores. Kill it and rerun. Judged by the YARN state,
 * the command log and the output folder.
 */
export const JOB_DIR = `${HOME}/batch/station-hourly`
export const JOB_PY = `${JOB_DIR}/job.py`
export const RUN_SH = `${JOB_DIR}/run.sh`
export const READINGS = `${JOB_DIR}/data/readings.csv`
export const OUT = `${JOB_DIR}/out/hourly`
export const APP = 'station-hourly'
export const NOTEBOOK = 'intern-notebook'
export const HOT = '강남구'
const STATIONS = ['강남구', '마포구', '송파구', '은평구', '종로구', '중구', '용산구', '성동구', '광진구', '동작구']
export const ROWS = 16_000
/** Off-heap the hot station's task needs (pyspark shim: 300MB + 0.1MB a row, its 8,000 rows). */
export const NEED_MB = 300 + (ROWS / 2) * 0.1

export function readingRows() {
  return Array.from({ length: ROWS }, (_, i) => ({
    station: i % 2 === 0 ? HOT : STATIONS[1 + ((i >> 1) % (STATIONS.length - 1))]!,
    hour: (i >> 3) % 24,
    pm10: 20 + ((i * 37) % 130),
  }))
}

/** station → readings (what the job's output has a row for). */
export function perStation(): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of readingRows()) m.set(r.station, (m.get(r.station) ?? 0) + 1)
  return m
}

const JOB_SRC = `"""측정소별 시간대 값 모으기 (매일 03:10, YARN 큐 dataplatform). 실행: bash run.sh"""
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("${APP}").getOrCreate()
readings = spark.read.csv("data/readings.csv", header=True, inferSchema=True)

# 측정소마다 그날 값을 모두 모아 (collect_list) 다음 단계 (시간대 그래프) 로 넘겨요
hourly = readings.groupBy("station").agg(F.collect_list("pm10").alias("values"), F.count("*").alias("n"))
hourly.select("station", "n").coalesce(1).write.mode("overwrite").csv("out/hourly", header=True)
spark.stop()
`

export const RUN_LINE =
  'spark-submit --master yarn --queue dataplatform --name station-hourly --num-executors 8 --executor-cores 2 --executor-memory 4g job.py'
export const RUN_FIXED =
  'spark-submit --master yarn --queue dataplatform --name station-hourly --num-executors 8 --executor-cores 2 --executor-memory 4g --conf spark.executor.memoryOverhead=2g job.py'

const RUN_SRC = `# 스케줄러가 매일 03:10 에 돌려요
cd ~/batch/station-hourly
${RUN_LINE}
`

const README = `# 긴급: station-hourly 배치 실패 (03:10)

- 알림: BatchJobFailed · station-hourly · YARN 큐 dataplatform
- 아침 9시 반 대시보드가 이 배치 결과 (out/hourly) 를 읽어요. 그 전에 다시 돌려 주세요.
- 어제까지는 잘 돌았어요. 바뀐 건 강남구 측정소 펌웨어 업데이트 (1초마다 보내요) 뿐이에요.

볼 것
  yarn application -list -appStates FAILED
  yarn logs -applicationId <앱 id>
  yarn queue -status dataplatform
`

const KILL_LOG = (
  id: string,
) => `Container: container_1771000000000_${id.slice(-4)}_01_000001 on node-01.dativus.internal:8041
LogAggregationType: AGGREGATED
=======================================================================
LogType:stderr
26/03/16 03:10:04 INFO SparkContext: Running Spark version 3.5.3
26/03/16 03:10:05 INFO YarnClientImpl: Submitted application ${id}
26/03/16 03:10:41 WARN TaskSetManager: Lost task 117.0 in stage 1.0 (TID 1117) (node-05.dativus.internal executor 3): ExecutorLostFailure (executor 3 exited caused by one of the running tasks) Reason: Container killed by YARN for exceeding physical memory limits. 5.1 GB of 4.4 GB physical memory used. Consider boosting spark.executor.memoryOverhead.
26/03/16 03:10:58 ERROR cluster.YarnScheduler: Lost executor 5 on node-02.dativus.internal: Container killed by YARN for exceeding physical memory limits. 5.1 GB of 4.4 GB physical memory used. Consider boosting spark.executor.memoryOverhead.
26/03/16 03:11:20 ERROR TaskSetManager: Task 117 in stage 1.0 failed 4 times; aborting job
Traceback (most recent call last):
  File "/home/intern/batch/station-hourly/job.py", line 10, in <module>
pyspark.sql.session.SparkException: Job aborted due to stage failure: Task 117 in stage 1.0 failed 4 times, most recent failure: Lost task 117.3 in stage 1.0 (TID 1417) (node-07.dativus.internal executor 6): ExecutorLostFailure (executor 6 exited caused by one of the running tasks) Reason: Container killed by YARN for exceeding physical memory limits. 5.1 GB of 4.4 GB physical memory used. Consider boosting spark.executor.memoryOverhead.
End of LogType:stderr`

const DAY = 86_400_000

function seed(s: YarnState, now: number) {
  const base = { type: 'SPARK', final: 'UNDEFINED' as const, diagnostics: '', logs: '', finished: null }
  // Yesterday's good run, the night's failure, then what holds the queue now.
  seedApp(s, {
    ...base,
    name: APP,
    user: 'intern',
    queue: 'dataplatform',
    state: 'FINISHED',
    final: 'SUCCEEDED',
    vcores: 17,
    memoryMb: 8 * (4096 + 409) + 1408,
    started: now - DAY - 6 * 3_600_000,
    finished: now - DAY - 6 * 3_600_000 + 60_000,
    executorMb: 4096,
    overheadMb: 409,
  })
  const failed = seedApp(s, {
    ...base,
    name: APP,
    user: 'intern',
    queue: 'dataplatform',
    state: 'FAILED',
    final: 'FAILED',
    vcores: 17,
    memoryMb: 8 * (4096 + 409) + 1408,
    started: now - 6 * 3_600_000,
    finished: now - 6 * 3_600_000 + 76_000,
    executorMb: 4096,
    overheadMb: 409,
  })
  failed.diagnostics =
    'User application exited with status 1. Container killed by YARN for exceeding physical memory limits. 5.1 GB of 4.4 GB physical memory used. Consider boosting spark.executor.memoryOverhead.'
  failed.logs = KILL_LOG(failed.id)
  seedApp(s, {
    ...base,
    name: NOTEBOOK,
    user: 'intern',
    queue: 'dataplatform',
    state: 'RUNNING',
    vcores: 20,
    memoryMb: 10 * 9216 + 1408,
    started: now - 3 * DAY,
  })
  seedApp(s, {
    ...base,
    name: 'mart-hourly',
    user: 'jiyoon',
    queue: 'dataplatform',
    state: 'RUNNING',
    vcores: 4,
    memoryMb: 2 * 4505 + 1408,
    started: now - 20 * 60_000,
  })
  return failed
}

async function prepare(disk: Disk) {
  await disk.mkdirp(`${JOB_DIR}/data`)
  await disk.writeText(
    READINGS,
    'station,hour,pm10\n' +
      readingRows()
        .map((r) => `${r.station},${r.hour},${r.pm10}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(JOB_PY, JOB_SRC)
  await disk.writeText(RUN_SH, RUN_SRC)
  await disk.writeText(`${JOB_DIR}/README.md`, README)
  if (await disk.isDir(OUT)) {
    for (const f of await disk.pfs.readdir(OUT)) await disk.pfs.unlink(`${OUT}/${f}`)
    await disk.pfs.rmdir(OUT)
  }
  const s = freshYarn()
  seed(s, Date.now())
  await saveYarn(disk, s)
}

/** When time runs out: 오태식 raises the overhead, kills the notebook and reruns. */
export async function recoverYarnOom(disk: Disk) {
  await prepare(disk)
  await disk.writeText(RUN_SH, RUN_SRC.replace(RUN_LINE, RUN_FIXED))
  const s = await readYarn(disk)
  for (const a of s.apps)
    if (a.name === NOTEBOOK) Object.assign(a, { state: 'KILLED', final: 'KILLED', finished: Date.now() })
  await saveYarn(disk, s)
}

// ── checks ──────────────────────────────────────────────────────────────────────────

const mine = (s: YarnState) => s.apps.filter((a) => a.name === APP)
/** Apps of the job the player submitted (after the two seeded ones). */
const reruns = (s: YarnState): YarnApp[] => mine(s).slice(2)

const foundFailed = async (ws: Workspace) =>
  ranCommand(
    ws,
    ['shell'],
    /\byarn\s+(application|app)\s+(.*-list.*-appStates\s+\S*(FAILED|ALL)|-status\s+application_)/i,
  )
const readLogs = async (ws: Workspace) =>
  ranCommand(ws, ['shell'], /\byarn\s+logs\b.*-applicationId\s+(application_|["']?\$)/)
const fixedMemory = async (ws: Workspace) => reruns(await readYarn(ws.disk)).some((a) => (a.overheadMb ?? 0) >= NEED_MB)
const freedQueue = async (ws: Workspace) =>
  (await readYarn(ws.disk)).apps.some((a) => a.name === NOTEBOOK && a.state === 'KILLED')

async function rerunOk(ws: Workspace) {
  const last = reruns(await readYarn(ws.disk)).at(-1)
  if (!last || last.state !== 'FINISHED') return false
  const out = await readCsvOutput(ws.disk, OUT)
  const want = perStation()
  return !!out && out.rows.length === want.size && out.rows.every((r) => Number(r.n) === want.get(r.station ?? ''))
}

const Q = 'bash run.sh'

export const yarnContainerOom: MissionDef = {
  id: 'yarn-container-oom',
  title: '긴급: 새벽 배치가 YARN 에서 죽었다',
  summary:
    '03:10 Spark 배치 station-hourly 가 YARN 에서 실패했다. ⟦로그를 보면 컨테이너가 메모리 초과로 죽었다 (강남구 측정소가 1초마다 보내면서 한 태스크가 데이터 절반을 든다). memoryOverhead 를 늘려 다시 돌리면 이번엔 ACCEPTED 에서 멈춘다: 지난주 연 내 노트북 세션이 큐 코어 32개 중 20개를 쥐고 있다. 그걸 끄고 다시 돌린다.¦로그에서 왜 죽었는지 찾아 고치고 다시 돌린다. 한 번 더 막힐 수도 있다.⟧',
  rank: '시니어',
  skill: 'Spark · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'yarn-resources',
  names: ['~/batch/station-hourly/run.sh', '~/batch/station-hourly/out'],
  parSeconds: 600,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'find',
      label: '실패한 앱 찾기 (yarn application)',
      hint: '`cat ~/batch/station-hourly/README.md` → `yarn application -list -appStates FAILED` → 앱 id 로 `yarn application -status <id>` (Diagnostics).',
      gui: '**Spark UI** 앱 → 위쪽 `YARN` → FAILED 인 station-hourly 줄의 `상태`.',
      check: foundFailed,
    },
    {
      id: 'logs',
      label: '로그에서 죽은 이유 보기 (yarn logs)',
      hint: '`yarn logs -applicationId <id> | grep -i killed` → `Container killed by YARN for exceeding physical memory limits … Consider boosting spark.executor.memoryOverhead`.',
      gui: 'Spark UI 앱 `YARN` 에서 그 앱의 `로그`.',
      check: readLogs,
    },
    {
      id: 'memory',
      label: `memoryOverhead 를 늘려 다시 보내기 (태스크 하나에 약 ${Math.ceil(NEED_MB)}MB)`,
      hint: `\`cd ~/batch/station-hourly\` → \`code run.sh\` 에서 spark-submit 에 \`--conf spark.executor.memoryOverhead=2g\` 를 더하고 → \`${Q}\`. 4g 실행기의 기본 overhead 는 409MB (10%) 예요.`,
      check: fixedMemory,
      async stuck(ws) {
        const last = reruns(await readYarn(ws.disk)).at(-1)
        if (last?.state === 'FAILED')
          return `다시 돌렸지만 또 메모리 초과예요 (overhead ${last.overheadMb}MB). 강남구 태스크는 약 ${Math.ceil(NEED_MB)}MB 가 필요해요. 2g 로 올려요.`
        if (last?.state === 'ACCEPTED')
          return '큐가 차서 기다리는 중이에요. 그래도 그대로 돌면 또 죽어요. 먼저 run.sh 에 memoryOverhead 를 넣고 다시 보내요.'
        return null
      },
    },
    {
      id: 'queue',
      label: '큐를 쥐고 있는 내 노트북 세션 끄기',
      hint: `다시 보낸 앱이 ACCEPTED 예요. \`yarn queue -status dataplatform\` (코어 24 / 32) → \`yarn application -list\` 에서 사용자 intern 인 ${NOTEBOOK} (지난 금요일부터 RUNNING, 코어 20) → \`yarn application -kill <그 id>\`. 지윤 님 mart-hourly 는 남의 앱이라 못 꺼요.`,
      gui: `Spark UI 앱 \`YARN\` 에서 ${NOTEBOOK} 줄의 \`kill\`.`,
      check: freedQueue,
    },
    {
      id: 'rerun',
      label: '다시 돌려 FINISHED, 결과 out/hourly',
      hint: `\`${Q}\` → \`(state: FINISHED)\` → \`cat out/hourly/part-*\` (측정소 ${perStation().size}곳).`,
      check: rerunOk,
      async stuck(ws) {
        const last = reruns(await readYarn(ws.disk)).at(-1)
        if (last?.state === 'ACCEPTED') return '마지막 실행이 ACCEPTED 예요. 큐에 자리를 만든 다음 다시 `bash run.sh`.'
        if (last?.state === 'FAILED')
          return '마지막 실행이 FAILED 예요. memoryOverhead 를 넣은 줄로 돌렸는지 run.sh 를 봐요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '무엇이 실패했나',
      commands: [
        'cat ~/batch/station-hourly/README.md',
        'yarn application -list -appStates FAILED',
        'yarn application -status application_1771000000000_0002',
      ],
      text: 'Diagnostics 에 Container killed by YARN … memoryOverhead. YARN 이 컨테이너를 죽였다는 뜻이다 (Spark 의 OutOfMemoryError 와 다르다).',
    },
    {
      title: '로그',
      commands: ['yarn logs -applicationId application_1771000000000_0002 | grep -i killed'],
      text: '컨테이너 = 실행기 힙 (4g) + overhead (기본 10%, 409MB). collect_list 는 한 측정소의 값을 모두 들고 있어서, 1초마다 보내는 강남구 태스크가 overhead 를 넘었다.',
    },
    {
      title: 'overhead 늘리기',
      commands: ['cd ~/batch/station-hourly'],
      edit: { file: RUN_SH, find: RUN_LINE, replace: RUN_FIXED },
      text: '파티션을 늘려도 한 측정소는 한 태스크라 소용없다. 그 태스크가 들 만큼 overhead 를 준다.',
    },
    {
      title: '다시 보내기',
      commands: [Q, 'yarn queue -status dataplatform', 'yarn application -list'],
      text: 'ACCEPTED. 큐 최대 32코어 중 24 를 쓰는 중이라 17코어 요청이 못 들어간다. 지난주 노트북 세션 (코어 20) 이 아직 살아 있다.',
    },
    {
      title: '노트북 끄기',
      commands: ['yarn application -kill application_1771000000000_0003'],
      text: '쓰지 않는 세션은 꼭 끈다. 남의 앱 (mart-hourly) 은 권한이 없어 못 끈다.',
    },
    {
      title: '다시 돌리기',
      commands: [Q, 'cat out/hourly/part-*'],
      text: 'FINISHED. 남은 ACCEPTED 앱이 있으면 yarn application -kill 로 정리한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '새벽 station-hourly 배치 죽었어. 9시 반 대시보드 전에 살려. ~/batch/station-hourly/README.md.',
      },
      { from: 'taesik', text: 'YARN 에서 죽은 거면 yarn logs 부터 봐요. Spark 로그만 보면 이유가 안 나와요.' },
    ],
    steps: {
      logs: [{ from: 'taesik', text: '컨테이너 메모리 초과네요. 힙이 아니라 overhead 쪽이에요.' }],
      memory: [{ from: 'taesik', text: 'ACCEPTED 에서 안 움직이죠? 큐가 꽉 찼어요. 누가 쥐고 있나 봐요.' }],
      queue: [{ from: 'devil', text: '금요일 교육 때 연 노트북을 사흘째 켜 뒀다고? 다음부턴 끄고 가.' }],
    },
    complete: [
      { from: 'taesik', text: '대시보드 시간 안에 들어왔어요. 강남구 펌웨어는 1분 평균으로 보내게 요청해 둘게요.' },
      { from: 'devil', text: '됐어. 로그 → 원인 → 큐까지 순서대로 잘 봤네.' },
    ],
  },
}
