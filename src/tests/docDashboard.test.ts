import { describe, expect, it } from 'vitest'
import { DashboardError, fitProblem, parseDashboard } from '../docs/dashboard'
import type { DuckResult } from '../duck/backend'
import { DASH_FILE, DASH_FILLED, docDashboardTraining, expected } from '../missions/training/docDashboard'
import { expertOfMission } from '../game/bond'
import { trainingBefore } from '../data/campaign'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const T = docDashboardTraining
const res = (cols: [string, string][], rows: (string | null)[][], numeric: boolean[]): DuckResult => ({
  columns: cols.map(([name, type]) => ({ name, type })),
  rows,
  numeric,
})

describe('대시보드 파일 · 패널 종류 맞추기', () => {
  it('JSON 이 틀리면 줄 근처를, 빠진 칸은 패널 번호와 함께', () => {
    expect(() => parseDashboard('{ "panels": [ { "title": "a", } ] }')).toThrow(DashboardError)
    expect(() => parseDashboard('{ "panels": [ { "title": "a", "type": "pie", "sql": "x" } ] }')).toThrow(
      /stat · timeseries/,
    )
    expect(() => parseDashboard('{ "panels": [ { "type": "stat", "sql": "x" } ] }')).toThrow(/패널 1: "title"/)
    const d = parseDashboard(DASH_FILLED)
    expect(d.panels.map((p) => p.type)).toEqual(['stat', 'timeseries', 'barchart', 'stat'])
    expect(d.panels[3]!.threshold).toEqual({ value: 5, above: true })
  })

  it('숫자 패널은 1줄, 날짜엔 선, 분류엔 막대', () => {
    const byDay = res(
      [
        ['d', 'date'],
        ['n', 'int64'],
      ],
      [
        ['2026-03-01', '3'],
        ['2026-03-02', '4'],
      ],
      [false, true],
    )
    const byCat = res(
      [
        ['c', 'varchar'],
        ['n', 'int64'],
      ],
      [
        ['a', '3'],
        ['b', '4'],
      ],
      [false, true],
    )
    expect(fitProblem('stat', byDay)).toMatch(/숫자 하나/)
    expect(fitProblem('timeseries', byDay)).toBeNull()
    expect(fitProblem('barchart', byDay)).toMatch(/timeseries/)
    expect(fitProblem('barchart', byCat)).toBeNull()
    expect(fitProblem('timeseries', byCat)).toMatch(/barchart/)
    expect(fitProblem('table', byCat)).toBeNull()
  })
})

describe('기초 교육: 회사 문서 3 (대시보드)', { timeout: 60_000 }, () => {
  it('마트 백필 업무 앞에 오고, 서지윤이 가르쳐요', () => {
    expect(trainingBefore['mart-backfill-idempotent']).toEqual([T.id])
    expect(expertOfMission(T.id)).toBe('jiyoon')
  })

  it('dash show · check 가 패널 값을 글로 보여 주고, 검사 없이는 마지막 단계가 안 열려요', async () => {
    const disk = freshDisk()
    await T.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await disk.writeText(DASH_FILE, DASH_FILLED)
    expect(await passedSteps(T, ws)).toBe(2)
    await shell.run('cd ~/edu-dash && dash show dashboard.json')
    const out = output.join('')
    expect(out).toContain(`${expected().yesterday.toLocaleString('ko-KR')}원`)
    expect(out).toContain('기준 5%')
    await shell.run('dash check dashboard.json')
    expect(output.join('')).toContain('검사 통과: 패널 4개')
    expect(await passedSteps(T, ws)).toBe(3)
  })

  it('막대로 그린 일별 주문 수 · 취소까지 더한 어제 매출은 이유를 말해 줘요', async () => {
    const disk = freshDisk()
    await T.setup(disk)
    const { ws } = testWorkspace(disk)
    await disk.writeText(DASH_FILE, DASH_FILLED.replace(" AND status = 'paid'\"", '"'))
    expect(await passedSteps(T, ws)).toBe(0)
    expect(await T.steps[0]!.stuck!(ws)).toMatch(/paid/)
    await disk.writeText(DASH_FILE, DASH_FILLED.replace('"type": "timeseries"', '"type": "barchart"'))
    expect(await passedSteps(T, ws)).toBe(1)
    expect(await T.steps[1]!.stuck!(ws)).toMatch(/timeseries/)
  })
})
