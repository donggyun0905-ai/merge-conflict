import { BYTES_PER_OBJECT, HDFS_HOME, readState, saveState, seedFile } from '../hdfs/engine'
import type { HdfsState } from '../hdfs/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (데이터 플랫폼): the web log collector wrote one tiny file per minute into HDFS, and the
 * NameNode is running out of heap (every file and block is an object in its memory). Merge each day's
 * part files into one file and delete the parts for real (the trash still counts).
 */
export const LOG_ROOT = '/data/logs/web'
export const DAYS = ['2026-03-01', '2026-03-02', '2026-03-03']
export const PARTS = 120
export const NOTE_DIR = `${HOME}/hdfs-logs`
const TRASH_ROOT = `${HDFS_HOME}/.Trash`

export const merged = (day: string) => `${LOG_ROOT}/${day}.log`
export const dayDir = (day: string) => `${LOG_ROOT}/${day}`
const part = (i: number) => `part-${String(i).padStart(5, '0')}.log`

/** The lines of one part file: a minute of web log. */
export function partText(day: string, i: number) {
  const paths = ['/home', '/search?q=coat', '/cart', '/order', '/my/orders']
  const hh = String(Math.floor((i * 12) / 60)).padStart(2, '0')
  const mm = String((i * 12) % 60).padStart(2, '0')
  const a = paths[(i * 3 + day.length) % paths.length]!
  const b = paths[(i * 7 + 1) % paths.length]!
  return `${day}T${hh}:${mm}:05 GET ${a} 200\n${day}T${hh}:${mm}:41 GET ${b} 200\n`
}

export function dayLines(day: string) {
  return Array.from({ length: PARTS }, (_, i) => partText(day, i))
    .join('')
    .split('\n')
    .filter(Boolean)
}

const README = `# 웹 로그 HDFS 정리 요청 (데이터플랫폼팀)

- 웹 로그 수집기가 12분마다 작은 파일을 하나씩 /data/logs/web/<날짜>/part-*.log 로 써 왔어요.
- NameNode 힙 경보: 파일 · 폴더 · 블록 하나하나가 NameNode 메모리를 써요 (하나에 약 150바이트).
  파일이 수천만 개가 되면 NameNode 가 멈춰요. 지금부터 날짜마다 한 파일로 바꿔요.

## 할 일
1. 날짜마다 part 파일을 하나로 합쳐 /data/logs/web/<날짜>.log 로 (3/1 · 3/2 · 3/3)
   - 줄이 하나도 빠지거나 겹치면 안 돼요.
2. 원래 날짜 폴더는 지우기. 휴지통에 남아 있어도 NameNode 메모리를 그대로 써요.
`

export async function seedLogs(s: HdfsState, now: number) {
  for (const p of Object.keys(s.files)) if (p.startsWith(LOG_ROOT + '/') || p.startsWith(TRASH_ROOT)) delete s.files[p]
  s.dirs = s.dirs.filter((d) => !d.startsWith(LOG_ROOT + '/') && !d.startsWith(TRASH_ROOT))
  for (const day of DAYS)
    for (let i = 0; i < PARTS; i++) seedFile(s, `${dayDir(day)}/${part(i)}`, partText(day, i), 3, now - 86_400_000)
}

async function prepare(disk: Disk) {
  await disk.mkdirp(NOTE_DIR)
  await disk.writeText(`${NOTE_DIR}/README.md`, README)
  const s = await readState(disk)
  await seedLogs(s, Date.now())
  await saveState(disk, s)
}

const sameLines = (text: string, want: string[]) => {
  const got = text.split('\n').filter(Boolean)
  return got.length === want.length && [...got].sort().join('\n') === [...want].sort().join('\n')
}

async function mergedOk(ws: Workspace) {
  const s = await readState(ws.disk)
  return DAYS.every((d) => {
    const f = s.files[merged(d)]
    return !!f && sameLines(f.text, dayLines(d))
  })
}

const leftovers = (s: HdfsState) =>
  Object.keys(s.files).filter((p) =>
    DAYS.some((d) => p.startsWith(dayDir(d) + '/') || (p.includes(`/.Trash/`) && p.includes(dayDir(d) + '/'))),
  )

async function cleaned(ws: Workspace) {
  if (!(await mergedOk(ws))) return false
  const s = await readState(ws.disk)
  return !leftovers(s).length
}

/** NameNode objects under the log folder (and its trash): what the alert is about. */
export function logObjects(s: HdfsState) {
  const files = Object.keys(s.files).filter((p) => p.startsWith(LOG_ROOT + '/') || p.startsWith(TRASH_ROOT))
  const blocks = files.reduce((a, p) => a + s.files[p]!.blocks.length, 0)
  const dirs = s.dirs.filter((d) => d.startsWith(LOG_ROOT + '/') || d.startsWith(TRASH_ROOT)).length
  return { files: files.length, blocks, dirs, bytes: (files.length + blocks + dirs) * BYTES_PER_OBJECT }
}

const H = 'hdfs dfs'
const D = DAYS[0]!

export const hdfsSmallFiles: MissionDef = {
  id: 'hdfs-small-files',
  title: 'HDFS 작은 파일 정리 (NameNode 메모리 경보)',
  summary:
    '웹 로그 수집기가 12분마다 작은 파일을 HDFS 에 써서 NameNode 메모리 경보가 울렸다. 날짜마다 part 파일을 한 파일로 합치고, 원래 폴더는 휴지통에 남지 않게 지운다.',
  rank: '시니어',
  skill: 'Hadoop · Linux',
  service: 'Dativus',
  from: 'devil',
  chapter: 'hdfs-blocks',
  names: DAYS.map(merged),
  parSeconds: 900,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'merge',
      label: '날짜마다 part 파일을 /data/logs/web/<날짜>.log 하나로',
      hint: `\`cat ~/hdfs-logs/README.md\` → \`${H} -count ${LOG_ROOT}\` → 날짜마다 \`${H} -cat ${dayDir(D)}/* | ${H} -put - ${merged(D)}\` (또는 \`${H} -getmerge ${dayDir(D)} ~/${D}.log\` 로 받아 -put). \`${H} -cat ${merged(D)} | wc -l\` 로 줄 수 (${PARTS * 2}) 확인.`,
      gui: `**HDFS** 앱 \`파일\` 탭에서 ${LOG_ROOT} 로 가서 날짜 폴더를 고르고 \`폴더 합쳐 올리기\` (합칠 파일 이름 ${merged(D)} …).`,
      check: mergedOk,
      async stuck(ws) {
        const s = await readState(ws.disk)
        for (const d of DAYS) {
          const f = s.files[merged(d)]
          if (!f) continue
          const n = f.text.split('\n').filter(Boolean).length
          const want = PARTS * 2
          if (n !== want)
            return `${merged(d)} 가 ${n}줄이에요 (원래 ${want}줄). ${n > want ? '두 번 합쳤거나 다른 날짜가 섞였어요. -put -f 로 다시 써요.' : '빠진 part 가 있어요. 폴더의 * 전부를 합쳐요.'}`
          if (!sameLines(f.text, dayLines(d))) return `${merged(d)} 에 다른 날짜의 줄이 섞였어요.`
        }
        return null
      },
    },
    {
      id: 'clean',
      label: '원래 날짜 폴더 지우기 (휴지통에도 남지 않게)',
      hint: `\`${H} -rm -r -skipTrash ${dayDir(D)}\` … 세 날짜 모두. 이미 휴지통으로 보냈으면 \`${H} -expunge\`. \`${H} -count ${LOG_ROOT}\` 로 파일 수 확인.`,
      gui: 'HDFS 앱에서 날짜 폴더를 고르고 `휴지통 건너뛰기` 를 켠 채 `지우기`. 이미 휴지통에 있으면 `휴지통 비우기`.',
      check: cleaned,
      async stuck(ws) {
        if (!(await mergedOk(ws))) return null
        const s = await readState(ws.disk)
        const left = leftovers(s)
        if (left.some((p) => p.includes('/.Trash/')))
          return `휴지통에 part 파일 ${left.filter((p) => p.includes('/.Trash/')).length}개가 남았어요. 휴지통도 NameNode 메모리를 써요: \`${H} -expunge\`.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '얼마나 많은가',
      commands: [
        'cat ~/hdfs-logs/README.md',
        `${H} -count ${LOG_ROOT}`,
        `${H} -ls ${dayDir(D)} | head -3`,
        'hdfs dfsadmin -report | head -6',
      ],
      text: `날짜마다 ${PARTS}개, 파일 하나에 블록 하나. 파일 · 블록 · 폴더가 모두 NameNode 메모리의 객체다.`,
    },
    {
      title: '날짜마다 합치기',
      commands: DAYS.map((d) => `${H} -cat ${dayDir(d)}/* | ${H} -put - ${merged(d)}`).concat([
        `${H} -cat ${merged(D)} | wc -l`,
      ]),
      text: '-cat 에 * 를 주면 이름 순서로 이어 붙인다. -put - 는 표준 입력을 파일로 쓴다.',
    },
    {
      title: '원본 지우기',
      commands: DAYS.map((d) => `${H} -rm -r -skipTrash ${dayDir(d)}`).concat([`${H} -count ${LOG_ROOT}`]),
      text: '파일이 수백 개에서 3개로. 수집기는 다음 스프린트에 하루 한 파일 (또는 Parquet 로 압축) 로 쓰게 바꾼다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'NameNode 힙 경보가 울렸다. 웹 로그가 작은 파일 수만 개래. ~/hdfs-logs/README.md 보고 오늘 정리해.',
        prompt: 'd-hdfs-small',
      },
      {
        from: 'jiyoon',
        text: '작은 파일은 HDFS 의 가장 흔한 병이에요. 데이터 양이 아니라 파일 수가 문제예요. 날짜마다 하나로 합쳐요.',
      },
    ],
    steps: {
      merge: [{ from: 'jiyoon', text: '합친 파일 줄 수 맞네요. 이제 원본을 지워요. 휴지통에 남으면 소용없어요.' }],
    },
    complete: [
      { from: 'devil', text: '힙 경보 꺼졌다. 수집기 고치는 건 다음 스프린트에 넣어.' },
      {
        from: 'jiyoon',
        text: 'HDFS 는 큰 파일을 적게 두는 게 좋아요. Spark 로 쓸 때도 파티션이 너무 많으면 작은 파일이 쏟아져요. coalesce 기억나죠?',
      },
    ],
    prompts: {
      'd-hdfs-small': [
        {
          text: '날짜마다 합친 뒤 줄 수를 맞춰 보고, 원본은 휴지통에 남지 않게 지우겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 줄 수 꼭 맞춰.' }],
        },
        {
          text: '오래된 로그니까 그냥 다 지우면 안 될까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '보안 감사에 1년 보관이야. 지우는 게 아니라 합치는 거다.' }],
        },
      ],
    },
  },
}
