import { DEFAULT_REP, fsckSummary, readState, saveState, seedFile } from '../hdfs/engine'
import type { HdfsState } from '../hdfs/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 긴급 (시니어, after `hdfs-small-files`): DataNode dn3's disk died 40 minutes ago. HDFS copied every
 * block that still had a copy, but the night's order file was put with replication 1 (to save space)
 * and its only copies were on dn3: fsck says CORRUPT, the morning report can't read it. Put it back
 * from the order DB's export, and raise every replication-1 file under /data to 3 so it can't happen
 * again (one more is still at 1, alive only by luck).
 */
export const ONCALL = `${HOME}/oncall/hdfs`
export const BACKUP = `${ONCALL}/orders_2026-03-15.csv`
export const LOST = '/data/raw/orders/2026-03-15.csv'
export const LUCKY = '/data/raw/payments/2026-03-15.csv'
export const DEAD_NODE = 'dn3'

function orders(day: number, n: number) {
  const lines = ['order_id,user_id,amount,status']
  for (let i = 0; i < n; i++)
    lines.push(
      `${day}${String(i + 1).padStart(4, '0')},u${(i * 37 + day) % 900},${(1 + ((i * 13 + day) % 40)) * 1000},PAID`,
    )
  return lines.join('\n') + '\n'
}

export const lostText = () => orders(315, 24)
const paymentsText = () =>
  [
    'payment_id,order_id,method',
    ...Array.from({ length: 20 }, (_, i) => `p${i + 1},315${String(i + 1).padStart(4, '0')},card`),
  ].join('\n') + '\n'

const README = `# 긴급: HDFS 데이터노드 dn3 디스크 고장

- 07:50 dn3 의 디스크가 고장 나서 꺼졌어요 (교체는 오후).
- 08:30 매출 리포트 배치가 실패: /data/raw/orders/2026-03-15.csv 를 못 읽음 (BlockMissingException)
- 야간 수집이 디스크를 아끼려고 어젯밤 파일 몇 개를 복제 1 (-D dfs.replication=1) 로 올렸대요.
- 주문 DB 에서 다시 뽑은 3/15 주문: ~/oncall/hdfs/orders_2026-03-15.csv (원본과 같아요)

## 할 일
1. 리포트가 읽을 수 있게 /data 를 다시 HEALTHY 로 (hdfs fsck /data)
2. 다음 고장에 또 잃지 않게: /data 아래 복제가 3 보다 적은 파일을 모두 3 으로
`

export function seedOutage(s: HdfsState, now: number) {
  for (const p of Object.keys(s.files)) if (p.startsWith('/data/raw/')) delete s.files[p]
  for (let d = 10; d <= 14; d++) {
    seedFile(s, `/data/raw/orders/2026-03-${d}.csv`, orders(300 + d, 24), DEFAULT_REP, now - 86_400_000 * (15 - d))
    seedFile(s, `/data/raw/payments/2026-03-${d}.csv`, paymentsText(), DEFAULT_REP, now - 86_400_000 * (15 - d))
  }
  seedFile(s, LOST, lostText(), 1, now - 6 * 3600_000)
  seedFile(s, LUCKY, paymentsText(), 1, now - 6 * 3600_000)
  // Where the night put them: the lost file only on dn3, the lucky one only on dn5.
  for (const b of s.files[LOST]!.blocks) b.locs = [DEAD_NODE]
  for (const b of s.files[LUCKY]!.blocks) b.locs = ['dn5']
  // Every other block keeps a copy on dn3 too when it had one; HDFS re-copies those once dn3 is declared dead.
  for (const n of s.nodes) n.downAt = n.name === DEAD_NODE ? now - 40 * 60_000 : null
}

async function prepare(disk: Disk) {
  if (await disk.exists(BACKUP)) return
  await disk.mkdirp(ONCALL)
  await disk.writeText(BACKUP, lostText())
  await disk.writeText(`${ONCALL}/README.md`, README)
  const s = await readState(disk)
  seedOutage(s, Date.now())
  await saveState(disk, s)
}

async function healthy(ws: Workspace) {
  const s = await readState(ws.disk)
  const f = s.files[LOST]
  return !!f && f.text === lostText() && fsckSummary(s, '/data', Date.now()).status === 'HEALTHY'
}

async function protectedAll(ws: Workspace) {
  if (!(await healthy(ws))) return false
  const s = await readState(ws.disk)
  return fsckSummary(s, '/data', Date.now()).lowRep.length === 0
}

/** When time runs out, 오태식 puts the file back from the export and sets replication 3. */
export async function recoverHdfsDatanode(disk: Disk) {
  await prepare(disk)
  const s = await readState(disk)
  const now = Date.now()
  delete s.files[LOST]
  seedFile(s, LOST, lostText(), DEFAULT_REP, now)
  for (const p of Object.keys(s.files))
    if (p.startsWith('/data/') && s.files[p]!.rep < DEFAULT_REP) s.files[p]!.rep = DEFAULT_REP
  await saveState(disk, s)
}

const H = 'hdfs dfs'

export const hdfsDatanode: MissionDef = {
  id: 'hdfs-datanode-down',
  title: '긴급: 데이터노드 고장, 읽을 수 없는 주문 파일',
  summary:
    'HDFS 데이터노드 dn3 디스크가 고장 났다. 대부분은 HDFS 가 알아서 다시 복제했지만 복제 1 로 올린 3/15 주문 파일은 블록을 잃었다. 주문 DB 에서 뽑은 파일로 되살리고, 복제 1 인 파일을 모두 3 으로 올린다.',
  rank: '시니어',
  skill: 'Hadoop · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'hdfs-blocks',
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'restore',
      label: '3/15 주문 파일을 되살려 hdfs fsck /data 가 HEALTHY',
      hint: `\`cat ~/oncall/hdfs/README.md\` → \`hdfs dfsadmin -report\` (Dead datanodes) → \`hdfs fsck /data\` (CORRUPT 파일) → \`hdfs fsck ${LOST} -files -blocks -locations\` → 블록이 모두 dn3 에만 있었어요. \`${H} -put -f ~/oncall/hdfs/orders_2026-03-15.csv ${LOST}\` → \`hdfs fsck /data\`.`,
      gui: `**HDFS** 앱 \`개요\` · \`데이터노드\` 탭으로 상황을 보고, \`파일\` 탭 /data/raw/orders 에서 3/15 파일을 눌러 블록을 봐요. 올릴 파일 칸에 백업 경로 → \`덮어쓰기\` 를 켜고 \`올리기\`.`,
      check: healthy,
      async stuck(ws) {
        const s = await readState(ws.disk)
        const f = s.files[LOST]
        if (!f)
          return `${LOST} 를 지우기만 했어요. 리포트가 읽을 파일이 없어요. ~/oncall/hdfs 의 주문 파일을 그 자리에 -put 해요.`
        if (f.text !== lostText()) return '되살린 파일 내용이 주문 DB 에서 뽑은 것과 달라요.'
        const sum = fsckSummary(s, '/data', Date.now())
        if (sum.status === 'CORRUPT') return `아직 CORRUPT 파일이 있어요: ${sum.corruptFiles.join(', ')}`
        return null
      },
    },
    {
      id: 'protect',
      label: '/data 아래 복제가 3 보다 적은 파일을 모두 3 으로',
      hint: `\`${H} -ls -R /data\` 의 두 번째 칸 (복제 수) 이 1 인 파일을 찾아 \`${H} -setrep -w 3 경로\`. 폴더를 주면 그 아래 모두: \`${H} -setrep -w 3 /data/raw\`.`,
      gui: 'HDFS 앱 `파일` 탭에서 복제 수 1 인 파일 (또는 /data/raw 폴더) 을 고르고 복제 수 3 → `복제 수 바꾸기`.',
      check: protectedAll,
      async stuck(ws) {
        if (!(await healthy(ws))) return null
        const low = fsckSummary(await readState(ws.disk), '/data', Date.now()).lowRep
        if (low.length)
          return `아직 복제가 3 보다 적은 파일: ${low.join(', ')}. 지금은 살아 있어도 그 노드가 죽으면 잃어요.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '상황 보기',
      commands: [
        'cat ~/oncall/hdfs/README.md',
        'hdfs dfsadmin -report | head -8',
        'hdfs fsck /data',
        `hdfs fsck ${LOST} -files -blocks -locations`,
      ],
      text: 'dn3 가 Dead. 다른 블록은 남은 복제본에서 다시 복제돼 HEALTHY 지만, 복제 1 로 올린 파일은 유일한 복사본이 dn3 에 있었다.',
    },
    {
      title: '되살리기',
      commands: [`${H} -put -f ${BACKUP} ${LOST}`, 'hdfs fsck /data'],
      text: '원천 (주문 DB) 에서 다시 뽑을 수 있었기에 살렸다. 원천이 없는 데이터였다면 영영 잃었다.',
    },
    {
      title: '다시는',
      commands: [`${H} -ls -R /data/raw`, `${H} -setrep -w 3 /data/raw`, `${H} -ls /data/raw/payments`],
      text: '복제 1 은 디스크를 아끼는 대신 노드 하나만 죽어도 잃는다는 뜻이다. 야간 수집의 -D dfs.replication=1 도 지우게 한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '긴급. 하둡 노드 하나 디스크가 나갔고 9시 매출 리포트가 실패했다. ~/oncall/hdfs/README.md',
        prompt: 'd-hdfs-dn',
      },
      { from: 'taesik', text: 'dn3 는 오후에 디스크 교체해요. HDFS 는 3벌이라 보통은 괜찮은데… fsck 부터 봐요.' },
    ],
    steps: {
      restore: [{ from: 'devil', text: '리포트 돌았다. 그런데 왜 이런 일이 생겼는지, 또 안 생기게 해.' }],
    },
    complete: [
      { from: 'devil', text: '야간 수집 담당한테 복제 1 쓰지 말라고 전했다. 잘했어.' },
      {
        from: 'taesik',
        text: '노드는 언젠가 죽어요. 그래서 3벌이에요. 복제 수를 낮추는 건 "이 파일은 잃어도 된다" 는 뜻이에요.',
      },
    ],
    prompts: {
      'd-hdfs-dn': [
        {
          text: 'fsck 로 잃은 파일을 찾고, 원천에서 다시 올린 뒤 복제 수도 점검하겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 리포트가 먼저야.' }],
        },
        {
          text: 'dn3 디스크 교체될 때까지 기다리면 되지 않을까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '고장 난 디스크의 블록이 돌아온다는 보장이 있어? 오후까지 리포트 없이?' }],
        },
      ],
    },
  },
}
