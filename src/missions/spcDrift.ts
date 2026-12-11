import { forgetRuns } from '../spc/engine'
import { DRIFT_TOOL, cvdAnswer, cvdRows, toCsv } from '../spc/fabData'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 긴급 (시니어, after `spc-yield-rootcause`): 한빛반도체's night shift saw a CVD thickness point
 * beyond 3σ. The customer must hold every lot that may be off: on the drifting tool only, and from
 * where the drift began (a run rule fires lots before the 3σ point), not just after the alarm.
 */
export const CVD_DIR = `${HOME}/oncall/cvd`
export const CVD_FILE = `${CVD_DIR}/cvd_thickness.csv`
export const HOLD = `${CVD_DIR}/hold_lots.txt`

const README = `# 긴급: 한빛반도체 CVD 두께 3σ 알람

- 새벽 6시, 야간조가 CVD 막 두께 (thickness, Å) 가 관리 한계를 넘은 로트를 봤어요.
- 데이터: cvd_thickness.csv (3/13 ~ 3/14, 장비 CVD-01 ~ 03 이 번갈아 처리, 로트당 1점)
- 고객사 품질팀이 9시 회의 전에 **출하를 멈출 (hold) 로트 목록**을 달래요.
  - 너무 적으면 불량이 고객에게 나가요. 너무 많으면 멀쩡한 로트를 버려요.

## 내야 할 것
hold_lots.txt: 멈출 로트 번호를 한 줄에 하나씩
`

async function prepare(disk: Disk) {
  if (await disk.exists(CVD_FILE)) return
  await disk.mkdirp(CVD_DIR)
  await disk.writeText(CVD_FILE, toCsv(cvdRows()))
  await disk.writeText(`${CVD_DIR}/README.md`, README)
  await forgetRuns(disk, CVD_FILE)
}

async function held(ws: Workspace) {
  const text = await ws.disk.readText(HOLD).catch(() => null)
  if (text === null) return null
  return [...new Set(text.split(/[\s,]+/).filter(Boolean))]
}

async function holdOk(ws: Workspace) {
  const got = await held(ws)
  if (!got) return false
  const want = new Set(cvdAnswer().hold)
  return got.length === want.size && got.every((l) => want.has(l))
}

/** When time runs out, 김하늘 sends the list from the run rule. */
export async function recoverSpcDrift(disk: Disk) {
  await prepare(disk)
  await disk.writeText(HOLD, cvdAnswer().hold.join('\n') + '\n')
}

const K = 'spc cvd_thickness.csv thickness'

export const spcDrift: MissionDef = {
  id: 'spc-cvd-drift',
  title: '긴급: CVD 두께 알람, 멈출 로트 정하기',
  summary:
    '한빛반도체 CVD 막 두께가 관리 한계를 넘었다. 9시 회의 전에 출하를 멈출 로트 목록을 낸다. 문제 장비만, 그리고 3σ 를 넘은 때가 아니라 두께가 오르기 시작한 때부터.',
  rank: '시니어',
  skill: '통계 · 장애 대응',
  service: '한빛반도체',
  from: 'devil',
  chapter: 'spc-stats',
  parSeconds: 600,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'hold',
      label: '멈출 로트 목록 ~/oncall/cvd/hold_lots.txt',
      hint: `\`cd ~/oncall/cvd\` → \`cat README.md\` → \`${K} --label lot\` 로 전체를 보고, 장비마다 \`--where tool=CVD-01\` … 로 나눠 그려요. 문제 장비의 "처음 벗어난 곳" 의 **시작 로트부터** 끝까지를 hold_lots.txt 에 (pandas 로 그 장비 행을 골라 lot 열을 써도 돼요).`,
      gui: '**공정 관리도** 앱 → `~/oncall/cvd/cvd_thickness.csv` → 조건 tool 을 바꿔 가며 `그리기` → 문제 장비의 이상 목록에서 시작 로트를 보고, **코드** 앱으로 hold_lots.txt 를 써요.',
      check: holdOk,
      async stuck(ws) {
        const got = await held(ws)
        if (!got?.length) return null
        const a = cvdAnswer()
        const want = new Set(a.hold)
        const mine = new Set(
          cvdRows()
            .filter((r) => r.tool === DRIFT_TOOL)
            .map((r) => r.lot),
        )
        const other = got.filter((l) => !mine.has(l))
        if (other.length)
          return `${DRIFT_TOOL} 가 아닌 로트가 ${other.length}개 있어요. 다른 장비는 관리 상태예요. 장비마다 따로 그려 봐요.`
        const late = new Set(a.late)
        if (got.every((l) => late.has(l)) && got.length < want.size)
          return `3σ 를 넘은 뒤만 골랐어요 (${got.length}개). 그 전에 규칙 ${a.first.rule} 이 먼저 울렸어요. 두께는 그 패턴의 첫 로트부터 이미 올라가고 있었어요.`
        const extra = got.filter((l) => !want.has(l)).length
        const missing = [...want].filter((l) => !got.includes(l)).length
        if (extra) return `시작보다 앞의 로트 ${extra}개가 들어 있어요. 그때는 관리 상태였어요.`
        if (missing) return `빠진 로트가 ${missing}개 있어요. 시작 로트부터 마지막 로트까지 모두예요.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '전체를 보고 장비별로',
      commands: [
        'cd ~/oncall/cvd',
        'cat README.md',
        `${K} --label lot`,
        `${K} --where tool=CVD-01 --label lot`,
        `${K} --where tool=${DRIFT_TOOL} --label lot`,
        `${K} --where tool=CVD-03 --label lot`,
      ],
      text: `${DRIFT_TOOL} 만 이상이 있다. 3σ 를 넘기 전에 규칙 2 (9개 연속 위) 가 먼저 울렸고, 그 패턴은 ${cvdAnswer().hold[0]} 부터다.`,
    },
    {
      title: '목록 쓰기',
      commands: [
        `python3 -c "import pandas as pd; df = pd.read_csv('cvd_thickness.csv'); m = df[df.tool == '${DRIFT_TOOL}']; lots = m['lot'].tolist(); i = lots.index('${cvdAnswer().hold[0]}'); open('hold_lots.txt', 'w').write('\\n'.join(lots[i:]) + '\\n')"`,
        'wc -l hold_lots.txt',
      ],
      text: '3σ 알람 뒤 로트만 멈추면 그 전에 이미 두꺼워진 로트가 고객에게 나간다. 관리도의 규칙은 이걸 일찍 잡으려고 있다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '긴급. 한빛반도체 CVD 두께 알람. 9시 회의 전에 멈출 로트 목록 달래. ~/oncall/cvd/README.md',
        prompt: 'd-spc-drift',
      },
      { from: 'haneul', text: '알람 난 로트만 멈추면 안 돼요. 관리도에서 언제부터 이상했는지 봐요.' },
    ],
    complete: [
      { from: 'devil', text: '고객사가 그 목록으로 멈췄어. 재측정해 보니 딱 그 로트들부터 두꺼웠대.' },
      {
        from: 'haneul',
        text: '3σ 는 마지막 경보예요. 9개 연속 한쪽, 6개 연속 상승 같은 규칙이 먼저 알려 줘요. 멈출 범위는 알람이 아니라 패턴의 시작부터예요.',
      },
    ],
    prompts: {
      'd-spc-drift': [
        {
          text: '장비별 관리도로 언제부터 이상이었는지 보고 목록 드리겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 9시 전에.' }],
        },
        {
          text: '알람 난 로트 하나만 멈추면 되지 않을까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '그 앞 로트는 괜찮다는 근거가 있어?' }],
        },
      ],
    },
  },
}
