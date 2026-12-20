import {
  currentRows,
  isCurrentAncestor,
  parseTime,
  readCatalog,
  readIcebergLog,
  seedIcebergTable,
  snapshotIdFor,
} from '../../iceberg/engine'
import type { IcebergTable } from '../../iceberg/engine'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Iceberg (시니어, before `iceberg-rollback`, docs/GAPS_PLAN.md G-6e-2): a practice
 * table with two commits. See its snapshots, add a row (a third), read an older snapshot, delete
 * rows on purpose and roll the delete back, then add a column without rewriting a file. Only
 * `lake.edu_visits` is touched.
 */
export const EDU_TABLE = 'edu_visits'
export const EDU_KEY = `lake.${EDU_TABLE}`
export const TRINO = 'trino --catalog iceberg --schema lake'
/** The practice table's snapshot ids, in commit order (they are stable: see snapshotIdFor). */
export const EDU_SNAP = [0, 1, 2, 3].map((n) => snapshotIdFor('lake', EDU_TABLE, n))

async function prepare(disk: Disk) {
  await seedIcebergTable(
    disk,
    {
      schema: 'lake',
      name: EDU_TABLE,
      columns: [
        ['visit_id', 'bigint'],
        ['dt', 'date'],
        ['store', 'varchar'],
      ],
      partitionBy: ['dt'],
    },
    [
      {
        at: parseTime('2026-03-05 03:10')!,
        rows: [
          [1, '2026-03-02', '판교점'],
          [2, '2026-03-02', '강남점'],
          [3, '2026-03-02', '판교점'],
        ],
      },
      {
        at: parseTime('2026-03-06 03:10')!,
        rows: [
          [4, '2026-03-03', '강남점'],
          [5, '2026-03-03', '판교점'],
        ],
      },
    ],
  )
}

const table = async (ws: Workspace): Promise<IcebergTable | null> =>
  (await readCatalog(ws.disk)).tables[EDU_KEY] ?? null
const ran = async (ws: Workspace, re: RegExp) => (await readIcebergLog(ws.disk)).some((q) => q.ok && re.test(q.sql))

const stores = async (ws: Workspace) => (await currentRows(ws.disk, EDU_KEY)).map((r) => String(r.store))

async function inserted(ws: Workspace) {
  const t = await table(ws)
  return !!t && t.snapshots.filter((x) => x.operation === 'append').length >= 3
}

/** A delete was made and rolled back: it is in the table's snapshots but not in the current line. */
async function rolledBack(ws: Workspace) {
  const t = await table(ws)
  if (!t) return false
  const del = t.snapshots.find((x) => x.operation === 'delete')
  if (!del) return false
  if (isCurrentAncestor(t, del.id)) return false
  return (await stores(ws)).includes('강남점')
}

export const icebergTraining: MissionDef = {
  id: 'edu-iceberg-basics',
  title: '기초 교육: Iceberg 스냅샷과 타임 트래블',
  summary: `연습 표 lake.${EDU_TABLE} 의 스냅샷을 보고, 한 줄 넣고, 옛 스냅샷을 읽고, 일부러 지운 것을 rollback_to_snapshot 으로 되돌린 뒤 열을 하나 더한다.`,
  rank: '시니어',
  skill: 'Iceberg · Trino · SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'iceberg',
  names: [EDU_TABLE],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'snapshots',
      label: '표의 스냅샷 보기',
      hint: `\`${TRINO}\` 로 들어가서 \`SELECT committed_at, snapshot_id, operation FROM "${EDU_TABLE}$snapshots";\``,
      gui: '터미널 앱에서 trino 프롬프트를 열어요 (Iceberg 는 따로 앱이 없어요). 프롬프트 안에서는 따옴표를 셸이 건드리지 않아요.',
      check: (ws) => ran(ws, new RegExp(`${EDU_TABLE}\\$snapshots`, 'i')),
    },
    {
      id: 'insert',
      label: '한 줄 넣기 (스냅샷이 하나 더)',
      hint: `\`INSERT INTO ${EDU_TABLE} VALUES (6, DATE '2026-03-03', '정자점');\` → 다시 $snapshots`,
      gui: 'trino 프롬프트에서 같은 INSERT.',
      check: inserted,
    },
    {
      id: 'travel',
      label: '옛 스냅샷 읽기 (타임 트래블)',
      hint: `$snapshots 의 첫 snapshot_id 로 \`SELECT * FROM ${EDU_TABLE} FOR VERSION AS OF <id>;\` (3줄)`,
      gui: "trino 프롬프트에서 FOR VERSION AS OF <id> 또는 FOR TIMESTAMP AS OF TIMESTAMP '… Asia/Seoul'.",
      check: (ws) => ran(ws, /\bfor\s+(version|timestamp)\s+as\s+of\b/i),
    },
    {
      id: 'rollback',
      label: '일부러 지우고 rollback_to_snapshot 으로 되돌리기',
      hint: `\`DELETE FROM ${EDU_TABLE} WHERE store = '강남점';\` → $snapshots 에서 delete 바로 앞 id → \`CALL iceberg.system.rollback_to_snapshot('lake', '${EDU_TABLE}', <id>);\``,
      gui: 'trino 프롬프트에서 DELETE, $snapshots, CALL 순서로.',
      check: rolledBack,
      async stuck(ws) {
        const t = await table(ws)
        if (
          t?.snapshots.some((x) => x.operation === 'delete') &&
          !(await rolledBack(ws)) &&
          (await stores(ws)).includes('강남점')
        )
          return '다시 INSERT 해서 채웠네요. 데이터는 같아도 delete 스냅샷이 아직 현재 줄기에 있어요. rollback_to_snapshot 으로 delete 앞을 가리켜요.'
        return null
      },
    },
    {
      id: 'column',
      label: '열 하나 더하기 (파일은 그대로)',
      hint: `\`ALTER TABLE ${EDU_TABLE} ADD COLUMN channel varchar;\` → \`SELECT * FROM ${EDU_TABLE};\` (옛 줄의 channel 은 NULL) → \`SELECT count(*) FROM "${EDU_TABLE}$files";\``,
      gui: 'trino 프롬프트에서 같은 ALTER TABLE.',
      check: async (ws) => !!(await table(ws))?.fields.some((f) => f.name === 'channel'),
    },
  ],

  solution: [
    {
      title: '스냅샷',
      commands: [`${TRINO} --execute 'SELECT committed_at, snapshot_id, operation FROM "${EDU_TABLE}$snapshots"'`],
      text: '스냅샷은 그때 표를 이루던 파일 목록 전체예요. 커밋 하나에 스냅샷 하나.',
    },
    {
      title: '넣기',
      commands: [`${TRINO} --execute "INSERT INTO ${EDU_TABLE} VALUES (6, DATE '2026-03-03', '정자점')"`],
      text: '파일을 고치지 않고 새 파일을 더한 스냅샷 (append) 이 생겨요.',
    },
    {
      title: '옛 스냅샷 읽기',
      commands: [`${TRINO} --execute 'SELECT count(*) FROM ${EDU_TABLE} FOR VERSION AS OF ${EDU_SNAP[0]}'`],
      text: "첫 커밋 때는 3줄만 있었어요. 시각으로도 돼요: FOR TIMESTAMP AS OF TIMESTAMP '2026-03-05 12:00:00 Asia/Seoul'.",
    },
    {
      title: '지우고 되돌리기',
      commands: [
        `${TRINO} --execute "DELETE FROM ${EDU_TABLE} WHERE store = '강남점'"`,
        `${TRINO} --execute 'SELECT snapshot_id, operation FROM "${EDU_TABLE}$snapshots" ORDER BY committed_at'`,
        `${TRINO} --execute "CALL iceberg.system.rollback_to_snapshot('lake', '${EDU_TABLE}', ${EDU_SNAP[2]})"`,
      ],
      text: 'delete 바로 앞 (내가 넣은 append) 스냅샷 id 를 CALL 에 넣어요. 되돌리기는 새 스냅샷이 아니라 "현재" 표시를 옮겨요 ($history 에 남아요).',
    },
    {
      title: '열 더하기',
      commands: [`${TRINO} --execute 'ALTER TABLE ${EDU_TABLE} ADD COLUMN channel varchar'`],
      text: '열에는 id 가 있어서 이름을 바꾸거나 더해도 옛 파일을 다시 쓰지 않아요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '다음 일 전에 Iceberg 교육이에요. {{haneul}} 님이 해 줄 거예요.' },
      {
        from: 'haneul',
        text: `연습 표 lake.${EDU_TABLE} 를 만들어 뒀어요. \`${TRINO}\` 로 들어가서 "${EDU_TABLE}$snapshots" 부터 봐요. 셸에서 --execute 로 쓰면 $ 때문에 작은따옴표로 감싸야 해요.`,
      },
    ],
    steps: {
      snapshots: [{ from: 'haneul', text: '커밋이 두 번이라 스냅샷도 둘이죠? 한 줄 넣어 봐요.' }],
      insert: [{ from: 'haneul', text: '셋이 됐어요. 이제 맨 처음 스냅샷을 읽어 봐요. 그때 표가 그대로 나와요.' }],
      travel: [{ from: 'haneul', text: '이번엔 일부러 사고를 내요. 강남점을 지우고, 지우기 전으로 되돌려요.' }],
      rollback: [{ from: 'haneul', text: '돌아왔죠? 마지막으로 열 하나만 더해 봐요.' }],
    },
    complete: [
      {
        from: 'haneul',
        text: 'Iceberg 교육 끝! 스냅샷 = 파일 목록, 타임 트래블 = 옛 목록 읽기, 되돌리기 = 현재 표시 옮기기. 다음 일에서 바로 써요.',
      },
    ],
  },
}
