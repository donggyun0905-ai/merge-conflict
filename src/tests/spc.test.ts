import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import { HOLD, spcDrift as drift } from '../missions/spcDrift'
import { BY_TOOL, LOTS, REPORT, answer, spcYield as job } from '../missions/spcYield'
import { ANSWER, BY_CHAMBER, chamberB, spcTraining as edu } from '../missions/training/spc'
import { appsFor } from '../os/windows'
import { analyze, limits, violations } from '../spc/engine'
import { CVD_DRIFT_FROM, EDU_DRIFT_FROM, cvdAnswer, cvdRows, eduRows } from '../spc/fabData'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'
import type { MissionDef } from '../missions/types'

async function ready(def?: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def?.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, run }
}

describe('관리도 엔진', () => {
  it('σ 는 이동범위 평균 / 1.128, 규칙 1 · 2 · 3 과 패턴 시작', () => {
    const l = limits([10, 12, 10, 12, 10], 5)
    expect(l.center).toBeCloseTo(10.8)
    expect(l.sigma).toBeCloseTo(2 / 1.128)
    const flat = { center: 0, sigma: 1, ucl: 3, lcl: -3, base: 2 }
    expect(violations([0, 4, 0], flat)).toEqual([{ rule: 1, at: 1, from: 1 }])
    expect(violations([1, 0.5, 1, 0.5, 1, 0.5, 1, 0.5, 1], flat)).toEqual([{ rule: 2, at: 8, from: 0 }])
    expect(violations([-2, -1.5, -1, -0.5, -0.2, -0.1], flat)).toEqual([{ rule: 3, at: 5, from: 0 }])
  })

  it('만든 데이터: 드리프트는 3σ 보다 규칙 2 가 먼저, 다른 장비 · 챔버는 관리 상태', () => {
    const b = analyze(
      eduRows()
        .filter((r) => r.chamber === 'B')
        .map((r) => r.thickness),
    )
    expect(b.first?.rule).not.toBe(1)
    expect(Math.abs(b.first!.from - EDU_DRIFT_FROM)).toBeLessThanOrEqual(3)
    expect(
      analyze(
        eduRows()
          .filter((r) => r.chamber === 'A')
          .map((r) => r.thickness),
      ).violations,
    ).toEqual([])
    const c = cvdAnswer()
    expect(c.first.rule).not.toBe(1)
    expect(Math.abs(c.first.from - CVD_DRIFT_FROM)).toBeLessThanOrEqual(4)
    expect(c.late.length).toBeLessThan(c.hold.length)
    for (const t of ['CVD-01', 'CVD-03'])
      expect(
        analyze(
          cvdRows()
            .filter((r) => r.tool === t)
            .map((r) => r.thickness),
        ).violations,
      ).toEqual([])
  })

  it('터미널 spc: 조건 · 기준 구간 · 오류', async () => {
    const t = await ready(edu)
    await t.run('cd ~/edu-spc')
    const out = await t.run('spc thickness.csv thickness --where chamber=B')
    expect(out).toContain('관리도 (I-MR) · thickness.csv · thickness · chamber=B')
    expect(out).toContain(`패턴은`)
    expect(out).toContain(chamberB().from)
    expect(await t.run('spc thickness.csv chamber')).toContain('숫자가 아니에요')
    expect(await t.run('spc thickness.csv nope')).toContain("'nope' 열이 없어요")
    expect(await t.run('spc thickness.csv thickness --where chamber=Z')).toContain('조건에 맞는 줄이 없어요')
    expect(await t.run('spc thickness.csv thickness --base 10')).toContain('기준 구간: 처음 10개')
    expect(await t.run('spc')).toContain('사용법')
  })

  it('공정 관리도 앱은 시니어부터', () => {
    expect(appsFor('mid').map((a) => a.id)).not.toContain('spc')
    expect(appsFor('senior').map((a) => a.id)).toContain('spc')
  })
})

describe('연습용 pandas', { timeout: 120_000 }, () => {
  it('read_csv · groupby · describe · corr · 조건 · to_csv 가 pandas 처럼 출력된다', async () => {
    const t = await ready()
    const d = t.ws.disk
    await d.mkdirp(HOME)
    await d.writeText(`${HOME}/p.csv`, 'k,x,y\na,1,2\nb,2,4.5\na,3,6\nb,,8\n')
    await d.writeText(
      `${HOME}/p.py`,
      [
        'import pandas as pd',
        'df = pd.read_csv("p.csv")',
        'print(df)',
        'print(df.groupby("k")["y"].mean())',
        'print(round(df["x"].corr(df["y"]), 4))',
        'print(len(df[(df.k == "a") & (df.y > 3)]))',
        'df.groupby("k", as_index=False)["y"].sum().to_csv("g.csv", index=False)',
        'print(pd.__version__)',
        'try:\n    if df.x > 1: pass\nexcept ValueError as e:\n    print("E", str(e)[:12])',
      ].join('\n') + '\n',
    )
    const out = await t.run('python3 p.py')
    expect(out).toContain('   k    x    y\n0  a  1.0  2.0\n1  b  2.0  4.5\n2  a  3.0  6.0\n3  b  NaN  8.0')
    expect(out).toContain('k\na    4.00\nb    6.25\nName: y, dtype: float64')
    expect(out).toContain('0.9897')
    expect(out).toContain('\n1\n')
    expect(out).toContain('2.2.3')
    expect(out).toContain('E Series 의 참/거')
    expect(await d.readText(`${HOME}/g.csv`)).toBe('k,y\na,8.0\nb,12.5\n')
  })
})

describe('통계 교육', { timeout: 120_000 }, () => {
  it('요약이 틀리면 알려 주고, 규칙이 울린 웨이퍼를 쓰면 패턴 시작을 알려 준다', async () => {
    const t = await ready(edu)
    await t.run('cd ~/edu-spc')
    await t.run('python3 summary.py')
    expect(await passedSteps(edu, t.ws)).toBe(0)
    expect(await edu.steps[0]!.stuck!(t.ws)).toContain('groupby')
    expect(await t.ws.disk.exists(BY_CHAMBER)).toBe(true)
    await t.run(`echo ${chamberB().at} > ${ANSWER}`)
    expect(await edu.steps[3]!.stuck!(t.ws)).toContain('패턴')
  })
})

describe('식각 불량 업무', { timeout: 120_000 }, () => {
  it('장비별만 묶거나 rf_power · 전체 기울기를 쓰면 이유를 알려 준다', async () => {
    const t = await ready(job)
    await t.run('cd ~/hanbit')
    await t.run(
      `python3 -c "import pandas as pd; df = pd.read_csv('etch_lots.csv'); df.groupby('tool', as_index=False)['defects'].mean().to_csv('out/defects_by_tool.csv', index=False)"`,
    )
    expect(await job.steps[0]!.stuck!(t.ws)).toContain('챔버')
    await t.run('spc etch_lots.csv temp --where tool=ETCH-03')
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('chamber=B')
    await t.ws.disk.writeText(REPORT, 'cause=rf_power\nslope=0.02\nr=0.03\n')
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('rf_power')
    await t.ws.disk.writeText(REPORT, 'cause=temp\nslope=1.4712\nr=0.77\n')
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('전체 데이터')
    expect(answer().r).toBeGreaterThan(0.9)
    expect(LOTS).toContain('hanbit')
    expect(BY_TOOL).toContain('out/')
  })
})

describe('CVD 긴급', () => {
  it('3σ 뒤만 · 다른 장비 로트를 넣으면 이유를 알려 준다', async () => {
    const t = await ready(drift)
    const a = cvdAnswer()
    await t.ws.disk.writeText(HOLD, a.late.join('\n'))
    expect(await drift.steps[0]!.stuck!(t.ws)).toContain('3σ')
    await t.ws.disk.writeText(HOLD, [...a.hold, cvdRows()[0]!.lot].join('\n'))
    expect(await drift.steps[0]!.stuck!(t.ws)).toContain('아닌 로트')
    await t.ws.disk.writeText(HOLD, a.hold.join('\n'))
    expect(await passedSteps(drift, t.ws)).toBe(1)
  })

  it('업무 순서: 교육 → 업무 (시니어 · 데이터 플랫폼)', () => {
    expect(trainingBefore['spc-yield-rootcause']).toEqual(['edu-spc-basics'])
    expect(rankTrack.senior).toContain('spc-yield-rootcause')
    expect(dataPlatformMissions).toEqual(expect.arrayContaining(['spc-yield-rootcause', 'spc-cvd-drift']))
    expect(missionById['edu-spc-basics']).toBe(edu)
  })
})
