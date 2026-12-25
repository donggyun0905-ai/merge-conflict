import { forgetRuns, readState } from '../spc/engine'
import { badChamber, badRows, badTool, defectsByTool, etchRows, fit, pmDay, toCsv } from '../spc/fabData'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import { dealtMission } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (데이터 플랫폼): 한빛반도체's etch defects went up this month. With pandas, find which
 * tool and chamber (groupby), confirm it on a control chart, then find which process variable moves
 * with defects inside that chamber (corr) and how much (regression slope = cov / var). The trap:
 * across all tools, rf_power also correlates with defects, because higher-RF tools run dirtier.
 */
export const FAB_DIR = `${HOME}/hanbit`
export const LOTS = `${FAB_DIR}/etch_lots.csv`
export const OUT = `${FAB_DIR}/out`
export const BY_TOOL = `${OUT}/defects_by_tool.csv`
export const REPORT = `${OUT}/report.txt`
export const VARS = ['rf_power', 'pressure', 'temp', 'cd']

const readme = () => `# 한빛반도체 식각 (ETCH) 불량 분석 요청

- 3월 들어 식각 뒤 검사 불량 (defects, 웨이퍼당 결함 수) 이 늘었어요.
- 데이터: etch_lots.csv (3/1 ~ 3/12, 장비 4대 × 챔버 A · B, 하루 4로트씩)
  - rf_power (W) · pressure (mTorr) · temp (°C, 척 온도) · cd (nm, 패턴 폭) · defects
  - 센서가 빠진 칸 · 검사를 못 한 로트가 몇 개 있어요 (빈칸)
- 3월 ${pmDay()}일에 장비 몇 대가 정기 점검 (PM) 을 받았어요.

## 내야 할 것 (out/ 폴더)
1. defects_by_tool.csv: 장비 (tool) · 챔버 (chamber) 별 평균 불량. 열 이름: tool, chamber, defects
2. 문제 장비 · 챔버의 관리도를 spc 나 공정 관리도 앱으로 확인
3. report.txt: 그 챔버 안에서 불량과 가장 관계있는 공정 변수와 회귀 기울기
     cause=변수 이름
     slope=그 변수가 1 오를 때 늘어나는 불량 수 (최소제곱 기울기)
     r=상관계수
`

async function prepare(disk: Disk) {
  await disk.mkdirp(OUT)
  await disk.writeText(LOTS, toCsv(etchRows() as unknown as Record<string, string | number>[]))
  await disk.writeText(`${FAB_DIR}/README.md`, readme())
  for (const f of [BY_TOOL, REPORT]) if (await disk.exists(f)) await disk.pfs.unlink(f)
  await forgetRuns(disk, LOTS)
}

export function answer() {
  const bad = badRows()
  const f = fit(
    bad.map((r) => r.temp),
    bad.map((r) => r.defects),
  )
  return { cause: 'temp', slope: f.slope, r: f.r }
}

async function byTool(ws: Workspace) {
  const text = await ws.disk.readText(BY_TOOL).catch(() => null)
  return text === null ? null : readCsv(text)
}

async function grouped(ws: Workspace) {
  const rows = await byTool(ws)
  if (!rows) return false
  const want = defectsByTool()
  return (
    rows.length === want.size &&
    rows.every((r) => {
      const w = want.get(`${r.tool}/${r.chamber}`)
      return w !== undefined && Math.abs(Number(r.defects) - w) < 0.01
    })
  )
}

const isBad = (where: [string, string][]) =>
  where.some(([k, v]) => k === 'tool' && v === badTool()) &&
  where.some(([k, v]) => k === 'chamber' && v === badChamber())

async function charted(ws: Workspace) {
  return (await readState(ws.disk)).runs.some(
    (r) => r.file === LOTS && isBad(r.where) && [...VARS, 'defects'].includes(r.col),
  )
}

function parseReport(text: string) {
  const m = new Map<string, string>()
  for (const line of text.split('\n')) {
    const eq = line.indexOf('=')
    if (eq > 0) m.set(line.slice(0, eq).trim().toLowerCase(), line.slice(eq + 1).trim())
  }
  return m
}

async function report(ws: Workspace) {
  const text = await ws.disk.readText(REPORT).catch(() => null)
  return text === null ? null : parseReport(text)
}

async function reported(ws: Workspace) {
  const r = await report(ws)
  if (!r) return false
  const a = answer()
  const slope = Number(r.get('slope'))
  const rr = Number(r.get('r'))
  return (
    r.get('cause') === a.cause && Math.abs(slope - a.slope) <= Math.abs(a.slope) * 0.03 && Math.abs(rr - a.r) <= 0.02
  )
}

const K = 'spc etch_lots.csv'

export const spcYield: MissionDef = dealtMission(() => ({
  id: 'spc-yield-rootcause',
  title: '한빛반도체 식각 불량 원인 찾기',
  summary:
    '고객사 한빛반도체의 식각 불량이 늘었다. pandas 로 장비 · 챔버별 평균 불량을 내고, 문제 챔버를 관리도로 확인한 뒤, 그 챔버 안에서 불량과 함께 움직이는 공정 변수와 회귀 기울기를 보고서로 낸다.',
  rank: '시니어',
  skill: 'Python · 통계',
  service: '한빛반도체',
  from: 'devil',
  chapter: 'spc-stats',
  names: ['~/hanbit/out/defects_by_tool.csv', '~/hanbit/out/report.txt'],
  parSeconds: 1200,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'group',
      label: '장비 · 챔버별 평균 불량을 out/defects_by_tool.csv 로',
      hint: '`cd ~/hanbit` → `cat README.md` → Python 으로 `df = pd.read_csv("etch_lots.csv")` → `df.groupby(["tool", "chamber"], as_index=False)["defects"].mean().to_csv("out/defects_by_tool.csv", index=False)`.',
      gui: '**Python** 앱 노트북에서 위 코드를 셀로 실행. 결과 표에서 혼자 높은 줄을 찾아요.',
      check: grouped,
      async stuck(ws) {
        const rows = await byTool(ws)
        if (!rows) return null
        if (rows.length === 4)
          return '장비별 4줄이에요. 한 장비 안에서도 챔버 A · B 가 따로 움직여요. groupby(["tool", "chamber"]) 로 8줄.'
        if (!rows.every((r) => r.tool && r.chamber && r.defects !== undefined))
          return '열 이름이 tool, chamber, defects 여야 해요. as_index=False (또는 reset_index()) 와 to_csv(..., index=False).'
        return '숫자가 달라요. 빈칸 (검사 못 한 로트) 은 빼고 평균을 내요. pandas 의 mean() 은 빈칸을 알아서 빼요.'
      },
    },
    {
      id: 'chart',
      label: `${badTool()} 챔버 ${badChamber()} 의 관리도 확인`,
      hint: `\`${K} temp --where tool=${badTool()} --where chamber=${badChamber()} --label lot\` (defects · cd 도 그려 봐요). 언제부터 벗어났는지가 원인의 단서예요.`,
      gui: `**공정 관리도** 앱 → \`~/hanbit/etch_lots.csv\` 불러오기 → 조건 tool=${badTool()}, chamber=${badChamber()} → 열을 바꿔 가며 \`그리기\`.`,
      check: charted,
      async stuck(ws) {
        const runs = (await readState(ws.disk)).runs.filter((r) => r.file === LOTS)
        if (runs.some((r) => r.where.some(([k, v]) => k === 'tool' && v === badTool()) && !isBad(r.where)))
          return `${badTool()} 의 챔버 둘이 섞여 있어요. --where chamber=${badChamber()} 도 더해요.`
        if (runs.some((r) => !r.where.length))
          return '장비 4대 · 챔버 8개가 한 줄에 섞여 있어요. --where 로 문제 장비 · 챔버만.'
        return null
      },
    },
    {
      id: 'report',
      label: '불량과 관계있는 변수 · 회귀 기울기 · 상관계수를 out/report.txt 로',
      hint: `\`bad = df[(df.tool == "${badTool()}") & (df.chamber == "${badChamber()}")]\` → 변수마다 \`bad["defects"].corr(bad[변수])\` → 가장 큰 변수로 \`slope = bad["defects"].cov(bad[변수]) / bad[변수].var()\` → report.txt 에 cause= · slope= · r= 세 줄.`,
      gui: 'Python 앱 노트북에서 상관 · 기울기를 계산하고, **코드** 앱으로 `~/hanbit/out/report.txt` 에 세 줄을 써서 저장.',
      check: reported,
      async stuck(ws) {
        const r = await report(ws)
        if (!r) return null
        const a = answer()
        const cause = r.get('cause')
        if (cause === 'rf_power') {
          const all = etchRows()
          const rf = fit(
            all.map((x) => x.rf_power),
            all.map((x) => x.defects),
          ).r
          if (rf >= 0.1)
            return `전체 데이터로는 rf_power 도 불량과 상관 (r ${rf.toFixed(2)}) 이 있어 보여요. RF 가 높은 장비가 원래 조금 더 지저분할 뿐이에요. 문제 챔버 안에서만 계산하면 rf_power 는 거의 0 이에요.`
        }
        if (cause && cause !== a.cause)
          return `${cause} 는 문제 챔버 안에서 불량과 상관이 약해요. 변수 넷의 corr 를 모두 비교해요.`
        const slope = Number(r.get('slope'))
        const all = etchRows()
        const whole = fit(
          all.map((x) => x.temp),
          all.map((x) => x.defects),
        )
        if (Math.abs(slope - whole.slope) < 0.05)
          return `기울기를 전체 데이터로 냈어요 (${whole.slope.toFixed(2)}). ${badTool()} 챔버 ${badChamber()} 만 골라서 내요.`
        if (!Number.isFinite(slope) || Math.abs(slope - a.slope) > Math.abs(a.slope) * 0.03)
          return '기울기가 달라요. 최소제곱 기울기 = cov(불량, 변수) / var(변수). 순서가 바뀌면 (변수 / 불량) 다른 값이에요.'
        return 'r= 줄을 봐요: 같은 행에서 불량과 그 변수의 corr 예요.'
      },
    },
  ],

  solution: [
    {
      title: '요청 읽기',
      commands: ['cd ~/hanbit', 'cat README.md', 'head -3 etch_lots.csv'],
      text: `장비 4대 × 챔버 2개. 3월 ${pmDay()}일에 PM 이 있었다.`,
    },
    {
      title: '장비 · 챔버별 평균',
      commands: [
        `python3 -c "import pandas as pd; df = pd.read_csv('etch_lots.csv'); g = df.groupby(['tool', 'chamber'], as_index=False)['defects'].mean(); print(g); g.to_csv('out/defects_by_tool.csv', index=False)"`,
      ],
      text: `${badTool()} 챔버 ${badChamber()} 만 평균 불량이 5 를 넘는다. 같은 장비의 챔버 ${badChamber() === 'A' ? 'B' : 'A'} 는 오히려 가장 낮다.`,
    },
    {
      title: '관리도',
      commands: [
        `${K} temp --where tool=${badTool()} --where chamber=${badChamber()} --label lot`,
        `${K} defects --where tool=${badTool()} --where chamber=${badChamber()} --label lot`,
      ],
      text: `3월 ${pmDay()}일 PM 직후부터 척 온도가 계속 오른다. 불량도 같은 때부터.`,
    },
    {
      title: '상관과 회귀',
      commands: [
        `python3 -c "import pandas as pd; df = pd.read_csv('etch_lots.csv'); bad = df[(df.tool == '${badTool()}') & (df.chamber == '${badChamber()}')]; [print(c, round(bad['defects'].corr(bad[c]), 3)) for c in ['rf_power', 'pressure', 'temp', 'cd']]; s = bad['defects'].cov(bad['temp']) / bad['temp'].var(); r = bad['defects'].corr(bad['temp']); open('out/report.txt', 'w').write('cause=temp\\nslope=%.4f\\nr=%.4f\\n' % (s, r))"`,
        'cat out/report.txt',
      ],
      text: `챔버 안에서는 temp 만 r 0.9 넘게 움직인다. 기울기는 "온도 1도에 결함 약 ${answer().slope.toFixed(1)}개". PM 때 척 온도 보정이 틀어졌을 가능성을 고객사에 보고한다.`,
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '한빛반도체에서 식각 불량이 늘었다고 원인 좀 보래. 우리가 만드는 수율 분석 서비스의 첫 고객이야. 데이터는 ~/hanbit. 오늘 안에 근거 있는 답 줘.',
        prompt: 'd-spc-yield',
      },
      {
        from: 'haneul',
        text: '교육 때처럼 먼저 묶어 보고 (groupby), 문제 챔버는 관리도로, 원인은 그 챔버 안에서만 상관을 봐요. 전체로 보면 속기 쉬워요.',
      },
    ],
    steps: {
      group: [
        { from: 'haneul', text: `${badTool()} 챔버 ${badChamber()} 가 혼자 높네요. 언제부터인지 관리도로 봐요.` },
      ],
      chart: [
        { from: 'haneul', text: 'PM 직후부터 벗어났죠. 이제 그 챔버 안에서 어떤 변수가 불량과 같이 움직이는지 봐요.' },
      ],
    },
    complete: [
      { from: 'devil', text: '고객사에 보냈다. 척 온도 보정 다시 하고 불량 돌아왔대. 첫 고객한테 점수 땄어.' },
      {
        from: 'haneul',
        text: '상관은 원인이 아니라 단서예요. 그래서 "언제부터" (관리도) 와 "무엇이 바뀌었나" (PM) 를 같이 봐야 해요. 전체 데이터의 rf_power 처럼 섞여서 생긴 상관을 조심해요.',
      },
    ],
    prompts: {
      'd-spc-yield': [
        {
          text: '장비 · 챔버별로 나눠 보고, 관리도와 상관으로 근거를 붙여 보고드리겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 숫자로.' }],
        },
        {
          text: '전체 데이터로 상관이 제일 큰 변수를 찾으면 될까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '장비마다 설정이 다른데 다 섞어서? 하늘 씨한테 물어봐.' }],
        },
      ],
    },
  },
}))
