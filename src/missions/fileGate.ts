import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 미들 · Linux, after `log-archive-cron`: the shell script that stands in front of a batch. Partner files go
 * straight into the load, bad ones too: check.sh sees only empty files, breaks on a name with a space and never
 * fails, and run.sh loads whatever it said. The checks run both scripts on files the player has not seen.
 */
export const GATE = `${HOME}/file-gate`

const facts = () => ({
  head: perDeal('store_id,day,amount', 'shop,date,sales', 'branch,day,total', 'code,ymd,won'),
  /** The header a partner sends by mistake (two columns the other way round). */
  swapped: perDeal('store_id,amount,day', 'shop,sales,date', 'branch,total,day', 'code,won,ymd'),
  /** Today's file that must not go in, and what is wrong with it. */
  bad: perDeal('busan.csv', 'jeju.csv', 'daegu.csv', 'ulsan.csv'),
  why: perDeal('minus', 'head', 'empty', 'minus') as 'minus' | 'head' | 'empty',
  spaced: perDeal('강남 2호.csv', '홍대 본점.csv', '판교 1호.csv', '부평 2호.csv'),
})

const rows = (head: string, amounts: number[]) =>
  [head, ...amounts.map((a, i) => `S${String(i + 1).padStart(2, '0')},2026-05-1${i % 10},${a}`)].join('\n') + '\n'
const broken = (why: 'minus' | 'head' | 'empty') => {
  const f = facts()
  return why === 'empty'
    ? ''
    : why === 'head'
      ? `${f.swapped}\nS01,42000,2026-05-10\nS02,18000,2026-05-11\n`
      : rows(f.head, [42000, -18000, 7000])
}

const CHECK = `#!/bin/bash
# 쓰는 법: ./check.sh <폴더>
for f in $1/*.csv; do
  if [ ! -s $f ]; then
    echo "$f: 비었음"
  fi
done
`
const LOAD = `#!/bin/bash
# <폴더> 의 매출 파일을 loaded.csv 에 넣는다 (첫 줄은 빼고)
for f in "$1"/*.csv; do
  tail -n +2 "$f" >> loaded.csv
done
echo "넣음: $1"
`
const RUN = `#!/bin/bash
# 매일 06:00 에 cron 이 부른다
./check.sh inbox
./load.sh inbox
`

export const goodCheck = () => `#!/bin/bash
# 쓰는 법: ./check.sh <폴더>
bad=0
for f in "$1"/*.csv; do
  if [ ! -s "$f" ]; then
    echo "$f: 비었음"
    bad=1
  elif [ "$(head -1 "$f")" != "${facts().head}" ]; then
    echo "$f: 첫 줄이 다름"
    bad=1
  elif cut -d, -f3 "$f" | grep -q '^-'; then
    echo "$f: 0보다 작은 금액"
    bad=1
  fi
done
exit $bad
`
export const GOOD_RUN = RUN.replace('./check.sh inbox\n', 'set -e\n./check.sh inbox\n')

const readme = () => {
  const f = facts()
  return `# 매출 파일 문지기

매일 05:30 에 매장 매출 파일이 inbox/ 에 와요. 06:00 에 run.sh 가 check.sh 로 보고 load.sh 로 넣어요.

지난주에 빈 파일과 칸이 뒤바뀐 파일이 그대로 들어갔어요. **나쁜 파일이 하나라도 있으면 아무것도 넣지 않아야 해요.**

## check.sh <폴더> 가 할 일
폴더의 .csv 를 하나씩 보고, 나쁜 파일은 **파일 이름과 까닭을 한 줄** 로 말해요. 좋은 파일은 말하지 않아요.
1. 비었다
2. 첫 줄이 \`${f.head}\` 가 아니다
3. 셋째 칸 (금액) 이 0보다 작은 줄이 있다

나쁜 파일이 하나라도 있으면 **종료 코드 1**, 모두 좋으면 0. 파일 이름에 빈칸이 있을 수 있어요.

## 다시 받은 파일
resend/ 에 있어요. 나쁜 파일은 지우지 말고 hold/ 로 옮겨 둬요.
`
}

const GOOD = () =>
  [3, 2, 4].map((n, k) =>
    rows(
      facts().head,
      Array.from({ length: n }, (_, i) => 9000 + k * 700 + i * 1300),
    ),
  )
/** What loaded.csv holds when today went well: seoul · the one with a space · the one sent again. */
const RESENT = () => rows(facts().head, [42000, 18000, 7000])

async function prepare(disk: Disk) {
  if (await disk.exists(`${GATE}/README.md`)) return
  const f = facts()
  const [seoul, spaced] = GOOD()
  for (const d of ['inbox', 'resend', 'hold']) await disk.mkdirp(`${GATE}/${d}`)
  await disk.writeText(`${GATE}/README.md`, readme())
  for (const [name, text] of [
    ['check.sh', CHECK],
    ['load.sh', LOAD],
    ['run.sh', RUN],
  ] as const) {
    await disk.writeText(`${GATE}/${name}`, text)
    await disk.pfs.chmod(`${GATE}/${name}`, 0o755)
  }
  await disk.writeText(`${GATE}/inbox/seoul.csv`, seoul!)
  await disk.writeText(`${GATE}/inbox/${f.spaced}`, spaced!)
  await disk.writeText(`${GATE}/inbox/${f.bad}`, broken(f.why))
  await disk.writeText(`${GATE}/resend/${f.bad}`, RESENT())
}

const text = (disk: Disk, name: string) => disk.readText(`${GATE}/${name}`).catch(() => '')

/** Run a line in a folder of its own with the player's scripts and these files; nothing of it stays. */
async function tryOut(disk: Disk, line: string, files: Record<string, string>) {
  const { createShell } = await import('../terminal/shell')
  const { plainText } = await import('../terminal/io')
  const dir = '/tmp/.file-gate-try'
  const clear = async (path: string) => {
    if (!(await disk.exists(path))) return
    for (const n of await disk.pfs.readdir(path)) {
      if (await disk.isDir(`${path}/${n}`)) await clear(`${path}/${n}`)
      else await disk.pfs.unlink(`${path}/${n}`)
    }
    await disk.pfs.rmdir(path)
  }
  await clear(dir)
  await disk.mkdirp(`${dir}/inbox`)
  for (const name of ['check.sh', 'load.sh', 'run.sh']) {
    await disk.writeText(`${dir}/${name}`, await text(disk, name))
    await disk.pfs.chmod(`${dir}/${name}`, 0o755)
  }
  for (const [name, body] of Object.entries(files)) await disk.writeText(`${dir}/inbox/${name}`, body)
  let out = ''
  const shell = createShell({ write: (t) => (out += t), clear: () => {} }, {
    ...{ disk, db: null!, sqlHistory: [], pythonRuns: [], cwd: dir, openFilePath: null, pushes: [] },
    practice: true,
    openFile: () => {},
    afterChange: async () => {},
    commandLog: [],
  } as Workspace)
  const { code } = await shell.exec(line)
  const loaded = await disk.readText(`${dir}/loaded.csv`).catch(() => '')
  await clear(dir)
  return { code, out: plainText(out), loaded }
}

/** What check.sh and run.sh still get wrong, tried on files of our own (null: right). */
async function trial(disk: Disk): Promise<{ check: string | null; run: string | null }> {
  const { head } = facts()
  const good = { 'a.csv': rows(head, [100, 200]), '서면 3호.csv': rows(head, [50]) }
  const bad: Record<string, [string, string]> = {
    'p-empty.csv': ['', '빈 파일'],
    'q-head.csv': [broken('head'), '첫 줄이 다른 파일'],
    'r-minus.csv': [broken('minus'), '0보다 작은 금액이 있는 파일'],
  }
  const check = async (): Promise<string | null> => {
    const fine = await tryOut(disk, './check.sh inbox', good)
    if (/인수가 너무|그런 파일/.test(fine.out))
      return '이름에 빈칸이 있는 파일에서 깨져요. `"$1"/*.csv` 와 `"$f"` 처럼 큰따옴표로 감싸요.'
    if (/구문 오류|명령을 찾을 수|단항|정수 표현식/.test(fine.out))
      return `check.sh 가 이렇게 말해요: ${fine.out.trim().split('\n')[0]}`
    if (/\.csv/.test(fine.out)) return '좋은 파일만 있는 폴더인데 나쁘다고 말해요. 조건을 다시 봐요.'
    if (fine.code !== 0) return `좋은 파일만 있는데 종료 코드가 ${fine.code} 이에요. 끝에서 0 이어야 해요.`
    for (const [name, [body, what]] of Object.entries(bad)) {
      const r = await tryOut(disk, './check.sh inbox', { ...good, [name]: body })
      if (!r.out.includes(name)) return `${what}을 못 잡아요. README 의 세 가지를 다시 봐요.`
      if (/a\.csv|서면/.test(r.out)) return '좋은 파일까지 말해요. 나쁜 파일만 말해야 해요.'
      if (r.code !== 1)
        return `${what}이 있어도 종료 코드가 ${r.code} 이에요. 나쁜 것을 보면 \`bad=1\` 로 적어 두고, 다 본 다음 \`exit $bad\`.`
    }
    const all = Object.fromEntries(Object.entries(bad).map(([n, [b]]) => [n, b]))
    const r = await tryOut(disk, './check.sh inbox', all)
    if (!Object.keys(bad).every((n) => r.out.includes(n)))
      return '나쁜 파일이 여럿이면 처음 하나에서 멈춰요. 끝까지 보고 모두 말한 다음 exit 해요.'
    return null
  }
  const wrong = await check()
  if (wrong) return { check: wrong, run: null }
  const stop = await tryOut(disk, './run.sh', { ...good, 'q-head.csv': bad['q-head.csv']![0] })
  if (stop.loaded) return { check: null, run: 'check.sh 가 1 로 끝나도 load.sh 가 돌아요. `set -e` 나 `&&` 로 막아요.' }
  if (stop.code === 0)
    return { check: null, run: '넣지는 않는데 run.sh 가 0 으로 끝나요. 그러면 cron 도 성공한 줄 알아요.' }
  const go = await tryOut(disk, './run.sh', good)
  const lines = go.loaded.split('\n').filter(Boolean).length
  return { check: null, run: go.code === 0 && lines === 3 ? null : '좋은 파일만 있을 때는 넣어야 해요.' }
}

/** The scripts are tried again only when one of them changed. */
let tried: { key: string; result: Promise<{ check: string | null; run: string | null }> } | null = null
async function verdict(ws: Workspace) {
  const texts = await Promise.all(['check.sh', 'run.sh', 'load.sh'].map((n) => text(ws.disk, n)))
  const key = [facts().head, ...texts].join('\0')
  if (tried?.key !== key) tried = { key, result: trial(ws.disk) }
  return tried.result
}

const checks = async (ws: Workspace) => (await verdict(ws)).check === null
const blocks = async (ws: Workspace) => {
  const v = await verdict(ws)
  return v.check === null && v.run === null
}
const sortedLines = (t: string) => t.split('\n').filter(Boolean).sort().join('\n')
async function todayIn(ws: Workspace) {
  const f = facts()
  const want = [...GOOD().slice(0, 2), RESENT()].map((t) => t.split('\n').slice(1).join('\n')).join('\n')
  const held = await text(ws.disk, `hold/${f.bad}`)
  return (
    (await ws.disk.exists(`${GATE}/hold/${f.bad}`)) &&
    held === broken(f.why) &&
    sortedLines(await text(ws.disk, 'loaded.csv')) === sortedLines(want)
  )
}

export const fileGate: MissionDef = dealtMission(() => {
  const f = facts()
  return {
    id: 'file-gate-script',
    title: '나쁜 파일은 들이지 마세요',
    summary:
      '아침마다 오는 매출 파일을 넣기 전에 셸 스크립트가 본다. 빈 파일 · 다른 머리줄 · 음수 금액을 잡고, 하나라도 나쁘면 배치를 멈추게 만든다. if · for · 종료 코드 · set -e.',
    rank: '미들',
    skill: 'Linux',
    service: 'Dativus',
    from: 'devil',
    chapter: 'linux-cron',
    names: ['~/file-gate/check.sh', '~/file-gate/run.sh', 'loaded.csv'],
    parSeconds: 900,
    parCommands: 12,

    setup: prepare,
    prepareWork: prepare,

    steps: [
      {
        id: 'check',
        label: 'check.sh 가 나쁜 파일 셋 (비었음 · 첫 줄 · 음수) 을 말하고 종료 코드 1 로 끝나게',
        hint: `\`cd ~/file-gate\` → \`cat README.md check.sh\` → \`./check.sh inbox; echo $?\`. 빈칸 든 이름은 \`"$1"/*.csv\` · \`"$f"\` 로 감싸요. 첫 줄은 \`[ "$(head -1 "$f")" != "${f.head}" ]\`, 음수는 \`elif cut -d, -f3 "$f" | grep -q '^-'; then\`. 나쁘면 \`bad=1\`, 맨 끝에 \`exit $bad\`.`,
        gui: '**코드** 앱에서 `~/file-gate/check.sh` 를 고치고 저장해요. 돌려 보는 것은 **터미널** 에서 `cd ~/file-gate` → `./check.sh inbox; echo $?`.',
        check: checks,
        stuck: async (ws) => ((await text(ws.disk, 'check.sh')) === CHECK ? null : (await verdict(ws)).check),
      },
      {
        id: 'block',
        label: 'run.sh: check.sh 가 1 이면 load.sh 를 돌리지 않고, run.sh 도 실패로 끝나게',
        hint: '`cat run.sh`. 지금은 check.sh 가 뭐라 하든 다음 줄로 가요. 첫머리에 `set -e` 를 넣거나 `./check.sh inbox && ./load.sh inbox` 로 이어요.',
        gui: '**코드** 앱에서 `~/file-gate/run.sh` 의 `./check.sh inbox` 윗줄에 `set -e` 를 넣고 저장해요.',
        check: blocks,
        stuck: async (ws) => ((await text(ws.disk, 'run.sh')) === RUN ? null : (await verdict(ws)).run),
      },
      {
        id: 'today',
        label: `오늘 파일: 나쁜 것은 hold/ 로, 다시 받은 것을 inbox/ 로, 그리고 run.sh 로 넣기`,
        hint: `\`./run.sh\` 가 말한 파일을 옮겨요: \`mv inbox/${f.bad} hold/\` → \`cp resend/${f.bad} inbox/\` → \`./run.sh\` → \`cat loaded.csv\`.`,
        gui: `**터미널** 에서 \`mv inbox/${f.bad} hold/\` → \`cp resend/${f.bad} inbox/\` → \`./run.sh\`.`,
        check: async (ws) => (await blocks(ws)) && (await todayIn(ws)),
        async stuck(ws) {
          if (!(await ws.disk.exists(`${GATE}/loaded.csv`))) return null
          if (await ws.disk.exists(`${GATE}/hold/${f.bad}`))
            return (await text(ws.disk, `hold/${f.bad}`)) !== broken(f.why)
              ? 'hold/ 에는 처음 온 나쁜 파일을 그대로 둬요. 다시 받은 것은 resend/ 에 있어요.'
              : 'loaded.csv 가 오늘 파일 셋과 달라요. 두 번 넣었거나 나쁜 파일이 이미 들어갔어요. `rm loaded.csv` 한 다음 `./run.sh` 를 한 번만 돌려요.'
          return ranCommand(ws, ['shell'], /run\.sh/)
            ? '나쁜 파일이 이미 들어갔어요. `rm loaded.csv` 로 비우고, 나쁜 파일을 hold/ 로 옮긴 다음 다시 넣어요.'
            : null
        },
      },
    ],

    solution: [
      {
        title: '지금 모습 보기',
        commands: ['cd ~/file-gate', 'cat README.md check.sh run.sh', './check.sh inbox; echo $?'],
        text: '이름에 빈칸이 든 파일에서 깨지고, 무엇을 보든 0 으로 끝난다.',
      },
      {
        title: '세 가지를 보고 종료 코드로 말하기',
        edit: { file: `${GATE}/check.sh`, find: CHECK, replace: goodCheck() },
        text: '바로 exit 하지 않고 bad 에 적어 두면, 나쁜 파일이 여럿이어도 한 번에 다 알려 준다.',
      },
      {
        title: '돌려 보기',
        commands: ['./check.sh inbox; echo $?'],
        text: '나쁜 파일 이름과 1.',
      },
      {
        title: '문을 닫기',
        edit: { file: `${GATE}/run.sh`, find: './check.sh inbox\n', replace: 'set -e\n./check.sh inbox\n' },
        text: 'set -e: 한 줄이라도 실패하면 거기서 끝난다. run.sh 도 1 로 끝나서 cron 과 알림이 안다.',
      },
      {
        title: '막히는지 보고, 바꿔 넣기',
        commands: ['./run.sh', `mv inbox/${f.bad} hold/`, `cp resend/${f.bad} inbox/`, './run.sh', 'cat loaded.csv'],
        text: '나쁜 원본은 지우지 않고 hold/ 에 남긴다. 보낸 쪽에 보여 줄 증거다.',
      },
    ],

    story: {
      assign: [
        {
          from: 'devil',
          text: '매출 표에 빈 매장이 있고, 금액 칸에 날짜가 들어가 있다. 파일이 이상하면 넣지를 말아야지. ~/file-gate 봐.',
          prompt: 'd-file-gate',
        },
        {
          from: 'sungho',
          text: 'check.sh 는 제가 급하게 만든 거라 빈 파일만 봐요. 그리고 뭘 찾아도 다음 줄로 그냥 넘어가요… 규칙은 README 에 적어 뒀어요.',
        },
      ],
      steps: {
        check: [
          {
            from: 'sungho',
            text: '오, 다 잡네요. 그런데 run.sh 를 보세요. check.sh 가 1 로 끝나도 그다음 줄이 돌아요.',
          },
        ],
        block: [
          { from: 'sungho', text: '이제 막혀요! 오늘 온 것 중 하나가 걸렸을 거예요. 다시 받은 건 resend/ 에 있어요.' },
        ],
      },
      complete: [
        { from: 'devil', text: '오늘은 표가 멀쩡하네.' },
        {
          from: 'sungho',
          text: '늦게 넣는 건 고칠 수 있는데, 잘못 넣은 건 찾는 데만 며칠 걸려요. 다음 배치에도 이 문지기를 세울게요.',
        },
      ],
      prompts: {
        'd-file-gate': [
          {
            text: '하나라도 이상하면 아무것도 넣지 않고 실패로 끝나게 하겠습니다.',
            effects: { devil: 5 },
            reactions: [{ from: 'devil', text: '그래. 조용히 넘어가는 게 제일 나빠.' }],
          },
          {
            text: '이상한 파일은 그냥 지우고 나머지만 넣을까요?',
            effects: { devil: -3 },
            reactions: [{ from: 'devil', text: '지우면 뭐가 잘못됐는지 누가 아냐. 남겨 둬.' }],
          },
        ],
      },
    },
  }
})
