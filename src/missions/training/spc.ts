import { analyze, forgetRuns, readState } from '../../spc/engine'
import { eduRows, toCsv } from '../../spc/fabData'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'
import { readCsv } from '../dataQuality'

/**
 * 기초 교육 · 통계와 관리도 (시니어, before `spc-yield-rootcause`), taught by 김하늘: summarise a
 * fab's thickness data with pandas (groupby · mean · std), draw a control chart with `spc` (or the
 * 공정 관리도 app), split it by chamber, and name the wafer where chamber B's drift began. Judged by
 * the files written and the charts logged by spc/engine.ts, so the terminal and the apps both count.
 */
export const EDU_SPC_DIR = `${HOME}/edu-spc`
export const THICKNESS = `${EDU_SPC_DIR}/thickness.csv`
export const SUMMARY_PY = `${EDU_SPC_DIR}/summary.py`
export const BY_CHAMBER = `${EDU_SPC_DIR}/by_chamber.csv`
export const ANSWER = `${EDU_SPC_DIR}/answer.txt`

export const SUMMARY_TODO = 'by_chamber = df  # TODO'
export const SUMMARY_DONE = 'by_chamber = df.groupby("chamber")["thickness"].agg(["mean", "std"])'

const SUMMARY_SRC = `"""증착 두께 요약. 실행: python3 summary.py"""
import pandas as pd

df = pd.read_csv("thickness.csv")
print(df.head())
print(df.describe())

# 챔버(chamber)별로 묶어 두께(thickness)의 평균(mean)과 표준편차(std)를 구해요
${SUMMARY_TODO}

print(by_chamber)
by_chamber.to_csv("by_chamber.csv")
`

/** Chamber → mean thickness. */
export function chamberMeans() {
  const m = new Map<string, number[]>()
  for (const r of eduRows()) m.set(r.chamber, [...(m.get(r.chamber) ?? []), r.thickness])
  return new Map([...m].map(([k, xs]) => [k, xs.reduce((a, b) => a + b, 0) / xs.length]))
}

/** Chamber B's chart: where the rule fired and where the pattern began (wafer ids). */
export function chamberB() {
  const rows = eduRows().filter((r) => r.chamber === 'B')
  const f = analyze(rows.map((r) => r.thickness)).first!
  return { rule: f.rule, at: rows[f.at]!.wafer, from: rows[f.from]!.wafer }
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_SPC_DIR)
  await disk.writeText(THICKNESS, toCsv(eduRows()))
  await disk.writeText(SUMMARY_PY, SUMMARY_SRC)
  if (await disk.exists(BY_CHAMBER)) await disk.pfs.unlink(BY_CHAMBER)
  // Empty, so the 코드 app can open it.
  await disk.writeText(ANSWER, '')
  await forgetRuns(disk, THICKNESS)
}

async function byChamber(ws: Workspace) {
  const text = await ws.disk.readText(BY_CHAMBER).catch(() => null)
  return text === null ? null : readCsv(text)
}

async function summarised(ws: Workspace) {
  const rows = await byChamber(ws)
  if (!rows || rows.length !== 2) return false
  const want = chamberMeans()
  return rows.every((r) => {
    const w = want.get(r.chamber ?? '')
    return w !== undefined && Math.abs(Number(r.mean) - w) < 0.01 && Number(r.std) > 0
  })
}

const runs = async (ws: Workspace) => (await readState(ws.disk)).runs.filter((r) => r.file === THICKNESS)
const charted = async (ws: Workspace) => (await runs(ws)).some((r) => r.col === 'thickness')
const split = async (ws: Workspace) =>
  (await runs(ws)).some((r) => r.col === 'thickness' && r.where.some(([k, v]) => k === 'chamber' && v === 'B'))
const answered = async (ws: Workspace) =>
  ((await ws.disk.readText(ANSWER).catch(() => '')) ?? '').trim() === chamberB().from

export const spcTraining: MissionDef = {
  id: 'edu-spc-basics',
  title: '기초 교육: pandas 요약과 관리도',
  summary:
    '고객사 한빛반도체의 증착 두께 데이터 ~/edu-spc/thickness.csv 를 pandas 로 챔버별 평균 · 표준편차로 요약하고, 관리도 (spc) 를 그려 본 뒤, 챔버 B 만 따로 그려 두께가 오르기 시작한 웨이퍼를 찾는다.',
  rank: '시니어',
  skill: 'Python · 통계',
  service: '기초 교육',
  from: 'angel',
  chapter: 'spc-stats',
  names: ['~/edu-spc/summary.py', '~/edu-spc/by_chamber.csv', '~/edu-spc/answer.txt'],
  parSeconds: 540,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'pandas',
      label: '챔버별 두께 평균 · 표준편차를 ~/edu-spc/by_chamber.csv 로 (pandas groupby)',
      hint: `\`cd ~/edu-spc\` → \`code summary.py\` 에서 TODO 줄을 \`${SUMMARY_DONE}\` 로 바꾸고 저장 → \`python3 summary.py\` → \`cat by_chamber.csv\`.`,
      gui: '바탕화면 **Python** 앱 → `노트북` 탭 → 파일 칸에 `~/edu-spc/summary.py` → `열기` → TODO 줄을 groupby 줄로 고치고 `.py 로 저장` → `모두 실행`.',
      check: summarised,
      async stuck(ws) {
        const rows = await byChamber(ws)
        if (!rows) return null
        if (rows.length !== 2 || !rows.every((r) => r.chamber))
          return `by_chamber.csv 가 챔버별 두 줄이 아니에요 (${rows.length}줄). TODO 줄을 groupby("chamber") 로 바꿨는지 봐요.`
        if (!rows.every((r) => r.mean !== undefined && r.std !== undefined))
          return 'mean 과 std 두 열이 있어야 해요: .agg(["mean", "std"])'
        return null
      },
    },
    {
      id: 'chart',
      label: '두께 관리도 그려 보기 (spc)',
      hint: '`spc thickness.csv thickness`. 처음 25개로 중심선 (CL) 과 ±3σ 선 (UCL · LCL) 을 정하고, 규칙에 걸린 점을 알려 줘요.',
      gui: '바탕화면 **공정 관리도** 앱 → 파일 칸에 `~/edu-spc/thickness.csv` → `불러오기` → 열 `thickness` → `그리기`.',
      check: charted,
    },
    {
      id: 'split',
      label: '챔버 B 만 따로 관리도 그리기',
      hint: '`spc thickness.csv thickness --where chamber=B`. 두 챔버를 섞으면 한쪽의 변화가 묻혀요. 장비 · 챔버마다 따로 그리는 게 기본이에요.',
      gui: '공정 관리도 앱에서 조건 열 `chamber` · 값 `B` → `그리기`.',
      check: split,
    },
    {
      id: 'answer',
      label: '챔버 B 가 오르기 시작한 웨이퍼를 ~/edu-spc/answer.txt 에',
      hint: '챔버 B 관리도 아래 "처음 벗어난 곳" 에서 **패턴이 시작된** 웨이퍼 (… 부터) 를 `echo W000 > answer.txt` 처럼 써요.',
      gui: '공정 관리도 앱 아래 "처음 벗어난 곳" 의 시작 웨이퍼를 **코드** 앱으로 `~/edu-spc/answer.txt` 에 쓰고 저장.',
      check: answered,
      async stuck(ws) {
        const got = ((await ws.disk.readText(ANSWER).catch(() => '')) ?? '').trim()
        if (!got) return null
        const b = chamberB()
        if (got === b.at)
          return `${got} 는 규칙 ${b.rule} 에 걸린 점이에요. 9개 연속 한쪽은 9번째 점에서야 알 수 있지만, 두께는 그 9개의 첫 점부터 올라가고 있었어요. 패턴이 시작된 웨이퍼를 써요.`
        return `${got} 가 아니에요. 챔버 B 만 그린 관리도의 "처음 벗어난 곳" 을 봐요.`
      },
    },
  ],

  solution: [
    {
      title: 'pandas 로 요약',
      commands: ['cd ~/edu-spc', 'cat summary.py'],
      edit: { file: SUMMARY_PY, find: SUMMARY_TODO, replace: SUMMARY_DONE },
      text: 'read_csv 로 표를 읽고, groupby(열)[값].agg([...]) 로 묶어 계산한다. describe() 는 개수 · 평균 · 표준편차 · 사분위를 한 번에 보여 준다.',
    },
    {
      title: '실행',
      commands: ['python3 summary.py', 'cat by_chamber.csv'],
      text: '평균은 두 챔버가 비슷하다. 평균만 보면 문제가 안 보인다.',
    },
    {
      title: '관리도',
      commands: ['spc thickness.csv thickness', 'spc thickness.csv thickness --where chamber=B'],
      text: '관리도는 시간 순서대로 점을 찍고 중심선 ± 3σ 와 비교한다. 3σ 를 넘기 전에도 "9개 연속 한쪽" 같은 패턴이 먼저 알려 준다.',
    },
    {
      title: '시작점',
      commands: [`echo ${chamberB().from} > answer.txt`],
      text: '규칙이 울린 점이 아니라 패턴이 시작된 점부터가 영향받은 웨이퍼다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '데이터플랫폼팀이 한빛반도체 수율 분석을 맡았어요. 그 전에 통계 · 관리도 교육이 있어요. {{haneul}} 님이 해 줄 거예요!',
      },
      {
        from: 'haneul',
        text: '공장 데이터는 "평균이 괜찮은데 불량이 나는" 일이 많아요. 그래서 pandas 로 묶어 보고, 관리도로 시간 순서를 봐요. 먼저 ~/edu-spc/summary.py 의 TODO 를 채워서 챔버별로 요약해 봐요.',
      },
    ],
    steps: {
      pandas: [
        {
          from: 'haneul',
          text: '평균이 둘 다 500 근처죠? 평균만 보면 괜찮아 보여요. 이제 시간 순서대로 봐요: `spc thickness.csv thickness`',
        },
      ],
      chart: [
        {
          from: 'haneul',
          text: '두 챔버가 섞여 있어서 흐려요. 챔버 B 만 따로: `spc thickness.csv thickness --where chamber=B`',
        },
      ],
      split: [
        {
          from: 'haneul',
          text: '이제 보이죠? "처음 벗어난 곳" 에서 패턴이 시작된 웨이퍼를 answer.txt 에 써 주세요.',
        },
      ],
    },
    complete: [
      {
        from: 'haneul',
        text: '통계 기초 끝! pandas 로 묶고 (groupby), 관리도로 시간 순서를 보고, 장비 · 챔버마다 나눠요. 규칙이 울린 곳보다 패턴이 시작된 곳이 중요해요. 다음 일에서 회귀로 원인까지 찾아요.',
      },
    ],
  },
}
