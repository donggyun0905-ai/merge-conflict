import {
  APP_EVENTS,
  EVENT_DAYS,
  keyOf,
  readMetastore,
  readQueryLog,
  forgetTable,
  seedAppEvents,
} from '../../hive/engine'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Hive · Trino (docs/GAPS_PLAN.md G-6a, 미들, before `hive-partition-scan`), taught by
 * 김하늘: app events already sit in HDFS by day (`dt=…/`). Look at the folders, describe them as an
 * external table, see that it is empty until the partitions are registered (MSCK REPAIR), read one
 * day only (pruning: 1 of 5 partitions), check the plan with EXPLAIN, and run the same table on
 * Trino. Judged by the metastore, the engine's query log and the command log.
 */
export const TABLE = 'app_events'
const KEY = keyOf(TABLE)
export const DAY = '2026-03-04'
export const HIVE_URL_ARG = '-u jdbc:hive2://hive:10000'

export const CREATE_SQL = `CREATE EXTERNAL TABLE ${TABLE} (user_id INT, event STRING, station STRING, ts TIMESTAMP) PARTITIONED BY (dt STRING) ROW FORMAT DELIMITED FIELDS TERMINATED BY ',' LOCATION 'hdfs://${APP_EVENTS}' TBLPROPERTIES ('skip.header.line.count'='1')`

async function prepare(disk: Disk) {
  await seedAppEvents(disk)
  await forgetTable(disk, TABLE)
}

async function table(ws: Workspace) {
  return (await readMetastore(ws.disk)).tables[KEY] ?? null
}
const scansOf = async (ws: Workspace, engine?: 'hive' | 'trino') =>
  (await readQueryLog(ws.disk))
    .filter((q) => q.ok && (!engine || q.engine === engine))
    .flatMap((q) => q.scans.filter((sc) => sc.table === KEY))

export const hiveTraining: MissionDef = {
  id: 'edu-hive-basics',
  title: '기초 교육: HDFS 위의 표 (Hive · Trino)',
  summary:
    'HDFS 의 날짜 폴더 (/warehouse/app_events/dt=…) 를 Hive 외부 표로 만들고, MSCK REPAIR 로 파티션을 등록한 뒤, 하루치만 읽는 쿼리 (파티션 가지치기) 를 EXPLAIN 으로 확인하고, 같은 표를 Trino 로 조회한다.',
  rank: '미들',
  skill: 'Hive · Trino · SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'hive-partitions',
  names: [APP_EVENTS, TABLE],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'look',
      label: `HDFS 의 ${APP_EVENTS} 폴더 보기`,
      hint: `\`hdfs dfs -ls ${APP_EVENTS}\`. 날짜마다 \`dt=2026-03-0X\` 폴더가 있어요. 표의 \`dt\` 열은 파일 안이 아니라 이 폴더 이름에 있어요.`,
      gui: `**HDFS** 앱 \`파일\` 탭에서 위치 \`${APP_EVENTS}\`. (Hive · Trino 는 아직 터미널에서만 써요.)`,
      check: async (ws) => ranCommand(ws, ['shell'], /hdfs dfs -ls\b.*\/warehouse\/app_events/),
    },
    {
      id: 'create',
      label: `외부 표 ${TABLE} 만들기 (dt 로 파티션)`,
      hint: `\`beeline ${HIVE_URL_ARG}\` 로 붙고 CREATE EXTERNAL TABLE … PARTITIONED BY (dt STRING) … LOCATION 'hdfs://${APP_EVENTS}' TBLPROPERTIES ('skip.header.line.count'='1'); (위키 "Hive · Trino" 장에 통째로 있어요). 열은 user_id INT, event STRING, station STRING, ts TIMESTAMP.`,
      gui: `터미널 앱에서 \`beeline ${HIVE_URL_ARG}\` → 위키 장의 CREATE EXTERNAL TABLE 문을 붙여 넣고 끝에 \`;\`.`,
      check: async (ws) => {
        const t = await table(ws)
        return (
          !!t &&
          t.location === APP_EVENTS &&
          t.partitionKeys.map((k) => k.name).join() === 'dt' &&
          t.columns.length === 4
        )
      },
      stuck: async (ws) => {
        const t = await table(ws)
        if (!t) return null
        if (t.columns.some((c) => c.name === 'dt'))
          return 'dt 를 일반 열에도 넣었어요. dt 는 PARTITIONED BY 에만 써요. DROP TABLE 하고 다시 만들어요 (외부 표라 데이터는 안 지워져요).'
        if (!t.partitionKeys.length) return 'PARTITIONED BY (dt STRING) 이 빠졌어요. DROP TABLE 하고 다시 만들어요.'
        return null
      },
    },
    {
      id: 'repair',
      label: '파티션 등록하기 (MSCK REPAIR TABLE)',
      hint: `먼저 \`SELECT count(*) FROM ${TABLE};\` 를 쳐 보면 0 이에요. 메타스토어가 아직 폴더를 몰라서요. \`MSCK REPAIR TABLE ${TABLE};\` → \`SHOW PARTITIONS ${TABLE};\` 로 5개.`,
      gui: `터미널 앱 (beeline 안) 에서 \`MSCK REPAIR TABLE ${TABLE};\` → \`SHOW PARTITIONS ${TABLE};\`.`,
      check: async (ws) => ((await table(ws))?.partitions.length ?? 0) >= EVENT_DAYS.length,
    },
    {
      id: 'prune',
      label: `${DAY} 하루치만 읽어 이벤트 종류별로 세기 (파티션 1개)`,
      hint: `\`SELECT event, count(*) FROM ${TABLE} WHERE dt = '${DAY}' GROUP BY event;\`. 결과 위 INFO 줄에 \`파티션 1/5\` 가 나오면 가지치기가 된 거예요.`,
      gui: `터미널 앱 (beeline 안) 에서 위 쿼리. INFO 줄의 파티션 수를 봐요.`,
      check: async (ws) => (await scansOf(ws)).some((sc) => sc.partitions === 1 && sc.total >= EVENT_DAYS.length),
      stuck: async (ws) =>
        (await scansOf(ws)).some((sc) => sc.partitions === sc.total && sc.total > 1)
          ? "전부 읽었어요 (파티션 5/5). WHERE 에 dt 를 그대로 비교해요: dt = '2026-03-04'. 함수를 씌우면 (substr(dt…)) 다 읽어요."
          : null,
    },
    {
      id: 'explain',
      label: 'EXPLAIN 으로 읽을 파티션 수 미리 보기',
      hint: `\`EXPLAIN SELECT * FROM ${TABLE} WHERE dt = '${DAY}';\` → \`partitions: 1 of 5\`. 조건을 빼고도 한 번 보세요.`,
      gui: `터미널 앱 (beeline 안) 에서 \`EXPLAIN SELECT * FROM ${TABLE} WHERE dt = '${DAY}';\`.`,
      check: async (ws) =>
        ranCommand(ws, ['shell'], /\b(beeline|trino)\b.*\bexplain\b|^\[(beeline|trino)\] explain\b/i),
    },
    {
      id: 'trino',
      label: '같은 표를 Trino 로 조회하기',
      hint: `\`!quit\` 로 beeline 을 나와서 \`trino --catalog hive --schema default --execute "SELECT count(*) FROM ${TABLE}"\`. 메타스토어를 같이 써서 표를 다시 만들 필요가 없어요.`,
      gui: `터미널 앱 (내 PC) 에서 \`trino --catalog hive --schema default --execute "SELECT count(*) FROM ${TABLE}"\`.`,
      check: async (ws) => (await scansOf(ws, 'trino')).length > 0,
    },
  ],

  solution: [
    {
      title: '폴더 보기',
      commands: [`hdfs dfs -ls ${APP_EVENTS}`],
      text: '데이터는 이미 HDFS 에 날짜 폴더로 있다. Hive 표는 이 위에 설명 (스키마) 만 붙인다.',
    },
    {
      title: '외부 표',
      commands: [`beeline ${HIVE_URL_ARG}`, `${CREATE_SQL};`, `SELECT count(*) FROM ${TABLE};`],
      text: 'EXTERNAL 표는 지워도 데이터가 남는다. 만든 직후에는 파티션이 0개라 count 가 0 이다.',
    },
    {
      title: '파티션 등록',
      commands: [`MSCK REPAIR TABLE ${TABLE};`, `SHOW PARTITIONS ${TABLE};`],
      text: 'MSCK REPAIR 는 dt=… 폴더를 찾아 메타스토어에 등록한다. 매일 적재가 끝나면 이걸 (또는 ADD PARTITION) 해야 새 날짜가 조회된다.',
    },
    {
      title: '가지치기 · EXPLAIN',
      commands: [
        `SELECT event, count(*) FROM ${TABLE} WHERE dt = '${DAY}' GROUP BY event;`,
        `EXPLAIN SELECT * FROM ${TABLE} WHERE dt = '${DAY}';`,
        '!quit',
      ],
      text: '파티션 열을 그대로 비교하면 그 폴더만 읽는다. EXPLAIN 으로 실행 전에 몇 개 파티션을 읽을지 본다.',
    },
    {
      title: 'Trino',
      commands: [`trino --catalog hive --schema default --execute "SELECT count(*) FROM ${TABLE}"`],
      text: 'Trino 는 같은 메타스토어의 표를 읽는다. 큰 배치는 Hive, 사람이 기다리는 분석은 Trino 로 하는 회사가 많다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '하둡에 쌓인 데이터는 SQL 로 봐요. Hive 랑 Trino 요. {{haneul}} 님이 매일 쓰는 거라 직접 알려 준대요!',
      },
      {
        from: 'haneul',
        text: '앱 이벤트가 HDFS 에 날짜 폴더로 쌓여 있어요. 그 위에 표를 하나 만들어 봐요. 파일은 안 옮기고 설명만 붙이는 거예요.',
      },
    ],
    steps: {
      create: [{ from: 'haneul', text: '이제 count(*) 해 보세요. 0 일 거예요. 왜 그런지 알아요?' }],
      repair: [
        {
          from: 'haneul',
          text: '그거예요. 폴더가 있어도 등록 전에는 없는 거예요. 매일 배치 끝에 이걸 빼먹는 사람이 많아요.',
        },
      ],
      prune: [{ from: 'haneul', text: '파티션 1/5. 1년치 표면 1/365 이에요. 이게 파티션을 나누는 이유예요.' }],
    },
    complete: [
      {
        from: 'haneul',
        text: '외부 표, MSCK REPAIR, dt 조건, EXPLAIN. 내일 제 리포트 쿼리 하나 봐 줘요. 1년치를 다 읽고 있거든요.',
      },
    ],
  },
}
