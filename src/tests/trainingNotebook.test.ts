import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { expertOfMission } from '../game/bond'
import { missionById } from '../missions'
import { isTraining } from '../missions/onboarding'
import { AVERAGE_PY, EDU_PY_DIR } from '../missions/training/python'
import {
  GLUED,
  REPORT_PY,
  VISITS_CSV,
  pageTotals,
  pythonNotebookTraining as def,
  totalsIn,
} from '../missions/training/pythonNotebook'
import { logCommand } from '../terminal/workspace'
import type { CommandKind } from '../terminal/workspace'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

/** Lines the Python app leaves (notebook cells, python3 tab). */
function cells(ws: ReturnType<typeof testWorkspace>['ws'], lines: string[], kind: CommandKind = 'python') {
  for (const l of lines) logCommand(ws, l, kind)
}

const NOTEBOOK_REPORT = `# %%
import csv

def page_totals(path):
    totals = {}
    for row in csv.DictReader(open(path, encoding="utf-8")):
        totals[row["page"]] = totals.get(row["page"], 0) + int(row["visits"])
    return totals

# %%
print(page_totals("visits.csv"))
`

describe('기초 교육: Python 2 (노트북)', { timeout: 60_000 }, () => {
  it('챗봇 업무 앞에, 김하늘이 가르친다', () => {
    expect(trainingBefore['chatbot-llm-fallback']).toEqual([def.id])
    expect(isTraining(def.id)).toBe(true)
    expect(missionById[def.id]).toBe(def)
    expect(expertOfMission(def.id)).toBe('haneul')
    const lines = [...def.story.assign.slice(1), ...Object.values(def.story.steps ?? {}).flat(), ...def.story.complete]
    expect(lines.every((l) => l.from === 'haneul')).toBe(true)
  })

  it('합계: home 358 · map 157 · ranking 96', () => {
    expect([...pageTotals()]).toEqual([
      ['home', 358],
      ['map', 157],
      ['ranking', 96],
    ])
    expect(totalsIn("{'home': 358, 'map': 157, 'ranking': 96}")).toBe(true)
    expect(totalsIn('home 358\nmap 157\nranking 96')).toBe(true)
    expect(totalsIn(`{'home': '${GLUED}', 'map': '456052'}`)).toBe(false)
  })

  it('1차 Python 교육 파일은 그대로 두고 visits.csv 만 만든다', async () => {
    const t = testWorkspace(freshDisk())
    await t.ws.disk.mkdirp(EDU_PY_DIR)
    await t.ws.disk.writeText(AVERAGE_PY, '내 풀이')
    await def.setup(t.ws.disk)
    expect(await t.ws.disk.readText(AVERAGE_PY)).toBe('내 풀이')
    expect(await t.ws.disk.exists(VISITS_CSV)).toBe(true)
  })

  it('노트북 셀 (GUI) 로도 1~3단계를 지난다', async () => {
    const { ws } = await ready()
    cells(ws, ['visits = [120, 95, 143]\nsum(visits)'])
    expect(await passedSteps(def, ws)).toBe(1)
    cells(ws, ['totals = {"home": 0, "map": 0}\ntotals["home"] += 120'])
    expect(await passedSteps(def, ws)).toBe(2)
    cells(ws, ['path = "/home/intern/edu-python/visits.csv"', 'import csv\nrows = list(csv.DictReader(open(path)))'])
    expect(await passedSteps(def, ws)).toBe(3)
  })

  it('노트북에서 저장하고, 그 파일을 모두 실행해도 통과한다', async () => {
    const { ws } = await ready()
    cells(ws, ['visits = [1]', 'd = {"a": 1}', 'open("visits.csv")'])
    await ws.disk.writeText(REPORT_PY, NOTEBOOK_REPORT)
    expect(await passedSteps(def, ws)).toBe(4)
    ws.pythonRuns.push({ script: REPORT_PY, exitCode: 0, output: "{'home': 358, 'map': 157, 'ranking': 96}\n" })
    expect(await passedSteps(def, ws)).toBe(5)
  })

  it('저장한 파일을 터미널에서 실행하면 통과한다', async () => {
    const t = await ready()
    cells(t.ws, ['visits = [1]', 'd = {"a": 1}', 'open("visits.csv")'])
    await t.ws.disk.writeText(REPORT_PY, NOTEBOOK_REPORT)
    await t.shell.run('cd ~/edu-python')
    await t.shell.run('python3 visits_report.py')
    expect(await passedSteps(def, t.ws)).toBe(5)
  })

  it('폴더 밖에서 실행하면 cd 를, int() 없이 더하면 int() 를 알려 준다', async () => {
    const t = await ready()
    cells(t.ws, ['visits = [1]', 'd = {"a": 1}', 'open("visits.csv")'])
    await t.ws.disk.writeText(REPORT_PY, NOTEBOOK_REPORT)
    const run = def.steps.find((s) => s.id === 'run')!

    await t.shell.run('python3 edu-python/visits_report.py')
    expect(await passedSteps(def, t.ws)).toBe(4)
    expect(await run.stuck!(t.ws)).toContain('cd ~/edu-python')

    await t.ws.disk.writeText(REPORT_PY, NOTEBOOK_REPORT.replace('int(row["visits"])', 'row["visits"]'))
    await t.shell.run('cd ~/edu-python')
    await t.shell.run('python3 visits_report.py')
    expect(await passedSteps(def, t.ws)).toBe(4)
    expect(await run.stuck!(t.ws)).toContain('int(')

    t.ws.pythonRuns.push({ script: REPORT_PY, exitCode: 0, output: `{'home': '${GLUED}'}` })
    expect(await run.stuck!(t.ws)).toContain(GLUED)
  })

  it('def 없이 저장하거나 출력 합계가 틀리면 통과하지 못한다', async () => {
    const { ws } = await ready()
    cells(ws, ['visits = [1]', 'd = {"a": 1}', 'open("visits.csv")'])
    await ws.disk.writeText(REPORT_PY, 'print(open("visits.csv").read())\n')
    expect(await passedSteps(def, ws)).toBe(3)
    await ws.disk.writeText(REPORT_PY, NOTEBOOK_REPORT)
    ws.pythonRuns.push({ script: REPORT_PY, exitCode: 0, output: "{'home': 120}" })
    expect(await passedSteps(def, ws)).toBe(4)
  })

  it('다시 받으면 예전 visits_report.py 는 지워진다', async () => {
    const { ws } = await ready()
    await ws.disk.writeText(REPORT_PY, NOTEBOOK_REPORT)
    await def.setup(ws.disk)
    expect(await ws.disk.exists(REPORT_PY)).toBe(false)
  })
})
