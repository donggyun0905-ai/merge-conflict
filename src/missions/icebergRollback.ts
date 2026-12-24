import {
  currentRows,
  isCurrentAncestor,
  parseTime,
  readCatalog,
  readIcebergLog,
  seedIcebergTable,
  snapshotIdFor,
} from '../iceberg/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (docs/GAPS_PLAN.md G-6e-2): the nightly sales load ran twice (a retry after a
 * timeout) and appended 2026-03-05 again, so yesterday's sales doubled on the CEO dashboard. After
 * it, the early rows of 2026-03-06 were loaded and must stay. Find the bad snapshot, compare with
 * time travel, write its id, roll the table back to before it, then put the 03-06 rows back from
 * the snapshot that had them (rollback alone loses them). Judged by the query log, the file and
 * the table's current snapshot and rows.
 */
export const TABLE = 'store_sales'
export const KEY = `lake.${TABLE}`
export const DIR = `${HOME}/oncall/iceberg`
export const TRINO = 'trino --catalog iceberg --schema lake'
/** The days loaded before 03-04 (none, or up to three of them): the bad commit is not always the third. */
const earlier = () => ['2026-03-01', '2026-03-02', '2026-03-03'].slice(3 - perDeal(0, 2, 1, 3))
/** Snapshot ids in commit order: the earlier days, 03-04 load, 03-05 load, the bad retry, 03-06 early rows. */
export const snaps = () => Array.from({ length: earlier().length + 4 }, (_, n) => snapshotIdFor('lake', TABLE, n))
const good = () => snaps().at(-3)!
export const bad = () => snaps().at(-2)!
const last = () => snaps().at(-1)!
/** Won, a little different in each game. */
const won = (n: number) => n + perDeal(0, 17000, 32000, 9000)
const COUNT = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱']
const NTH = ['', '첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째']
/** A KST time of the story morning (see icebergNow). */
const at = (t: string) => parseTime(t)!

const day5 = (): [number, string, string, number, string][] => [
  [11, '2026-03-05', '판교점', won(182000), 'L0305'],
  [12, '2026-03-05', '강남점', won(251000), 'L0305'],
  [13, '2026-03-05', '정자점', won(97000), 'L0305'],
  [14, '2026-03-05', '판교점', won(64000), 'L0305'],
]

const README = `# 어제 매출이 두 배로 보여요 (경영 대시보드)

표: iceberg.lake.${TABLE} (Trino: ${TRINO})
- 매일 03:10 쯤 정산 배치가 전날 매출을 append 해요 (load_id = L<날짜>)
- 오늘 새벽 배치가 타임아웃 뒤 재시도 (L0305-retry) 했다는 알림이 있었어요
- 그 뒤에 3/6 아침 매출 (L0306-early) 도 들어왔어요. 이건 지우면 안 돼요

할 일
1. 스냅샷 기록 ("${TABLE}$snapshots") 에서 잘못된 커밋 찾기
2. 그 앞 스냅샷과 지금을 비교 (FOR VERSION AS OF) 해서 확인
3. 잘못된 스냅샷 id 를 ${DIR}/cause.txt 에
4. 표를 잘못된 커밋 앞으로 되돌리고 (rollback_to_snapshot), 3/6 아침 매출은 다시 살리기
   (expire_snapshots 는 하지 마세요: 옛 스냅샷이 있어야 되돌릴 수 있어요)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.writeText(`${DIR}/README.md`, README)
  if (await disk.exists(`${DIR}/cause.txt`)) await disk.pfs.unlink(`${DIR}/cause.txt`)
  await seedIcebergTable(
    disk,
    {
      schema: 'lake',
      name: TABLE,
      columns: [
        ['sale_id', 'bigint'],
        ['dt', 'date'],
        ['store', 'varchar'],
        ['amount', 'integer'],
        ['load_id', 'varchar'],
      ],
      partitionBy: ['dt'],
    },
    [
      ...earlier().map((dt, i) => ({
        at: at(`2026-03-0${Number(dt.slice(8)) + 1} 03:10`),
        rows: ['판교점', '강남점', '정자점'].map((store, j) => [
          100 + i * 10 + j,
          dt,
          store,
          won(90000 + ((i * 7 + j * 5) % 11) * 13000),
          `L03${dt.slice(8)}`,
        ]),
      })),
      {
        at: at('2026-03-05 03:10'),
        rows: [
          [1, '2026-03-04', '판교점', won(171000), 'L0304'],
          [2, '2026-03-04', '강남점', won(238000), 'L0304'],
          [3, '2026-03-04', '정자점', won(102000), 'L0304'],
        ],
      },
      { at: at('2026-03-06 03:10'), rows: day5() },
      { at: at('2026-03-06 03:40'), rows: day5().map((r) => [r[0], r[1], r[2], r[3], 'L0305-retry']) },
      {
        at: at('2026-03-06 08:20'),
        rows: [
          [21, '2026-03-06', '판교점', won(43000), 'L0306-early'],
          [22, '2026-03-06', '강남점', won(58000), 'L0306-early'],
        ],
      },
    ],
  )
}

const ran = async (ws: Workspace, re: RegExp) => (await readIcebergLog(ws.disk)).some((q) => q.ok && re.test(q.sql))

async function counts(ws: Workspace) {
  const rows = await currentRows(ws.disk, KEY)
  const by = (dt: string) => rows.filter((r) => r.dt === dt).length
  return {
    d4: by('2026-03-04'),
    d5: by('2026-03-05'),
    d6: by('2026-03-06'),
    retry: rows.filter((r) => String(r.load_id).includes('retry')).length,
  }
}

async function badGone(ws: Workspace) {
  const t = (await readCatalog(ws.disk)).tables[KEY]
  return !!t && t.snapshots.some((x) => x.id === bad()) && !isCurrentAncestor(t, bad())
}

async function fixed(ws: Workspace) {
  if (!(await badGone(ws))) return false
  const c = await counts(ws)
  return c.d4 === 3 && c.d5 === 4 && c.d6 === 2 && c.retry === 0
}

export const icebergRollback: MissionDef = dealtMission(() => ({
  id: 'iceberg-rollback',
  title: '두 번 들어간 매출 되돌리기',
  summary:
    '새벽 정산 배치의 재시도로 3/5 매출이 Iceberg 표에 두 번 들어갔다. 스냅샷 기록에서 잘못된 커밋을 찾아 타임 트래블로 확인하고, 그 앞으로 되돌린 뒤 그 뒤에 들어온 3/6 아침 매출을 다시 살린다.',
  rank: '시니어',
  skill: 'Iceberg · Trino · SQL',
  service: 'Dativus',
  from: 'devil',
  chapter: 'iceberg',
  names: [TABLE, '~/oncall/iceberg/cause.txt'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'snapshots',
      label: '스냅샷 기록에서 잘못된 커밋 찾기',
      hint: `\`cat ~/oncall/iceberg/README.md\` → \`${TRINO} --execute 'SELECT committed_at, snapshot_id, operation, summary FROM "${TABLE}$snapshots" ORDER BY committed_at'\``,
      check: (ws) => ran(ws, new RegExp(`${TABLE}\\$(snapshots|history)`, 'i')),
    },
    {
      id: 'compare',
      label: '잘못된 커밋 앞과 지금을 비교 (타임 트래블)',
      hint: `\`SELECT dt, count(*), sum(amount) FROM ${TABLE} FOR VERSION AS OF <앞 id> GROUP BY dt\` 와 FOR VERSION 없이 한 번`,
      check: (ws) => ran(ws, new RegExp(`${TABLE}\\s+for\\s+(version|timestamp)\\s+as\\s+of`, 'i')),
    },
    {
      id: 'cause',
      label: '잘못된 스냅샷 id 를 cause.txt 에',
      hint: '`echo <id> > ~/oncall/iceberg/cause.txt` (summary 에 added-records=4 인 두 번째 3/5 커밋)',
      check: async (ws) => (await ws.disk.readText(`${DIR}/cause.txt`).catch(() => '')).includes(bad()),
      async stuck(ws) {
        const t = (await ws.disk.readText(`${DIR}/cause.txt`).catch(() => '')).trim()
        if (t && snaps().some((id) => t.includes(id)))
          return '그 스냅샷은 정상 커밋이에요. load_id 가 L0305-retry 인 줄을 넣은 커밋을 찾아요 (FOR VERSION AS OF 로 하나씩 세어 봐요).'
        return null
      },
    },
    {
      id: 'fix',
      label: '잘못된 커밋 앞으로 되돌리고, 3/6 아침 매출은 살리기',
      hint: `\`CALL iceberg.system.rollback_to_snapshot('lake', '${TABLE}', <잘못된 커밋 앞 id>)\` → \`INSERT INTO ${TABLE} SELECT * FROM ${TABLE} FOR VERSION AS OF <맨 마지막 id> WHERE dt = DATE '2026-03-06'\``,
      check: fixed,
      async stuck(ws) {
        const c = await counts(ws)
        if ((await badGone(ws)) && c.d6 === 0)
          return '되돌리기는 잘 됐는데 그 뒤에 들어온 3/6 아침 매출 2줄도 같이 사라졌어요. 맨 마지막 스냅샷을 FOR VERSION AS OF 로 읽어 그 날짜만 다시 INSERT 해요.'
        if (!(await badGone(ws)) && c.retry === 0 && c.d5 === 4)
          return 'DELETE 로 숫자는 맞췄지만 잘못된 커밋이 아직 표의 줄기에 남아 있어요. 이번 일은 rollback_to_snapshot 으로 그 앞을 가리키는 거예요 (감사 기록에 "되돌림" 이 남아요).'
        if (c.d6 > 2) return '3/6 매출이 두 번 들어갔어요. 다시 되돌리고 한 번만 넣어요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '찾기',
      commands: [
        'cat ~/oncall/iceberg/README.md',
        `${TRINO} --execute 'SELECT committed_at, snapshot_id, operation, summary FROM "${TABLE}$snapshots" ORDER BY committed_at'`,
      ],
      text: `append ${COUNT[snaps().length]}. ${NTH[snaps().length - 1]}가 3/5 를 또 넣은 재시도 (added-records=4, total 이 ${earlier().length * 3 + 11} 로).`,
    },
    {
      title: '비교',
      commands: [
        `${TRINO} --execute 'SELECT dt, count(*), sum(amount) FROM ${TABLE} FOR VERSION AS OF ${good()} GROUP BY dt ORDER BY dt'`,
        `${TRINO} --execute 'SELECT dt, load_id, count(*) FROM ${TABLE} GROUP BY dt, load_id ORDER BY dt'`,
      ],
      text: '앞 스냅샷의 3/5 는 4줄, 지금은 8줄 (L0305 와 L0305-retry).',
    },
    {
      title: '원인 적기',
      commands: [`echo ${bad()} > ~/oncall/iceberg/cause.txt`],
      text: '되돌리기 전에 어느 커밋이 문제였는지 남겨요.',
    },
    {
      title: '되돌리고 살리기',
      commands: [
        `${TRINO} --execute "CALL iceberg.system.rollback_to_snapshot('lake', '${TABLE}', ${good()})"`,
        `${TRINO} --execute "INSERT INTO ${TABLE} SELECT * FROM ${TABLE} FOR VERSION AS OF ${last()} WHERE dt = DATE '2026-03-06'"`,
        `${TRINO} --execute 'SELECT dt, count(*) FROM ${TABLE} GROUP BY dt ORDER BY dt'`,
      ],
      text: '되돌리면 그 뒤 커밋 (3/6 아침) 도 줄기에서 빠져요. 옛 스냅샷의 파일은 그대로라 FOR VERSION AS OF 로 읽어 다시 넣으면 돼요. 3/4 3줄, 3/5 4줄, 3/6 2줄.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '어제 매출이 두 배로 찍혔다. 대표님 보시기 전에 고쳐. ~/oncall/iceberg/README.md.' },
      {
        from: 'jiyoon',
        text: '새벽 배치가 재시도했다는 알림이 있었어요. Iceberg 표라서 스냅샷 기록이 다 남아 있을 거예요.',
      },
    ],
    steps: {
      snapshots: [
        {
          from: 'haneul',
          text: `append 가 ${COUNT[snaps().length]}이네요? 3/5 가 두 번 같아요. 앞 스냅샷이랑 비교해 봐요.`,
        },
      ],
      compare: [{ from: 'jiyoon', text: 'L0305-retry 가 그대로 4줄 더 들어갔네요. 그 커밋 id 를 적어 두세요.' }],
      cause: [
        {
          from: 'haneul',
          text: '되돌릴 때 조심! 그 뒤에 3/6 아침 데이터가 들어왔어요. 되돌리면 그것도 같이 빠져요.',
        },
      ],
    },
    complete: [
      { from: 'devil', text: '숫자 맞다. 재시도가 같은 날을 또 넣지 않게 배치도 고쳐 둬.' },
      { from: 'jiyoon', text: '적재를 "그 날짜 덮어쓰기" 로 바꾸면 재시도해도 안전해요. 다음 스프린트에 넣을게요.' },
    ],
  },
}))
