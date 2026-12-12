import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { render } from '../docs/mermaid'
import {
  ceoOpsDashboard,
  OPS_DASH,
  OPS_DASH_FILLED,
  OPS_WEEKLY,
  OPS_WEEKLY_FILLED,
  opsExpected,
} from '../missions/ceoOpsDashboard'
import {
  DESIGN_ARCH,
  DESIGN_ARCH_SVG,
  DESIGN_DOC,
  PIPELINE_ARCH,
  PIPELINE_DOC,
  PIPELINE_DOC_DRAFT,
  pipelineDesignDoc,
  pipelineProblem,
} from '../missions/pipelineDesignDoc'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

describe('회사 문서 업무 1: 설계 문서 + 구조도 (미들)', { timeout: 60_000 }, () => {
  const M = pipelineDesignDoc

  it('미들 순번 마지막', () => {
    expect(rankTrack.mid?.at(-1)).toBe(M.id)
  })

  it('구조도는 흐름 방향 · 영역 · 원통을 보고, 빠진 것을 말해 줘요', () => {
    const ok = render(PIPELINE_ARCH)
    expect('diagram' in ok && pipelineProblem(ok.diagram)).toBeNull()
    const backwards = render(PIPELINE_ARCH.replace('raw --> spark --> dw', 'spark --> raw\n  spark --> dw'))
    expect('diagram' in backwards && pipelineProblem(backwards.diagram)).toMatch(/원본 → Spark/)
    const flat = render(PIPELINE_ARCH.replace('dw[(DW fact_daily_sales)]', 'dw[DW fact_daily_sales]'))
    expect('diagram' in flat && pipelineProblem(flat.diagram)).toMatch(/원통/)
  })

  it('그림을 다시 안 그리면 · 리뷰 코멘트를 안 고치면 거기서 멈춰요', async () => {
    const disk = freshDisk()
    await disk.mkdirp('/home/intern')
    await M.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await disk.writeText(DESIGN_ARCH, PIPELINE_ARCH)
    expect(await passedSteps(M, ws)).toBe(0)
    expect(await M.steps[0]!.stuck!(ws)).toMatch(/mmdc/)
    await shell.run('cd ~/design/daily-sales && mmdc -i architecture.mmd -o architecture.svg')
    expect(await disk.exists(DESIGN_ARCH_SVG)).toBe(true)
    expect(await passedSteps(M, ws)).toBe(1)

    await disk.writeText(
      DESIGN_DOC,
      PIPELINE_DOC_DRAFT.replace('![구조도](architecture.svg) (원본: architecture.mmd)', '아래 순서'),
    )
    await shell.run('doccheck design.md')
    expect(await passedSteps(M, ws)).toBe(1)
    expect(await M.steps[1]!.stuck!(ws)).toMatch(/링크/)
    await disk.writeText(DESIGN_DOC, PIPELINE_DOC_DRAFT)
    expect(await passedSteps(M, ws)).toBe(2)
    expect(await M.steps[2]!.stuck!(ws)).toMatch(/다시 돌리면/)
    await disk.writeText(DESIGN_DOC, PIPELINE_DOC)
    expect(await passedSteps(M, ws)).toBe(3)
  })
})

describe('회사 문서 업무 2: 대표 현황판 + 주간 보고 (시니어)', { timeout: 60_000 }, () => {
  const M = ceoOpsDashboard

  it('시니어 순번에 있고, 데이터는 성공률 95 밑', () => {
    expect(rankTrack.senior).toContain(M.id)
    const e = opsExpected()
    expect(e.successRate).toBeLessThan(95)
    expect(e.qualityFailed).toBe(3)
  })

  it('성공률 기준선 방향이 틀리면 알려 주고, 보고의 숫자가 대시보드와 달라도 알려 줘요', async () => {
    const disk = freshDisk()
    await disk.mkdirp('/home/intern')
    await M.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await disk.writeText(OPS_DASH, OPS_DASH_FILLED.replace('"above": false', '"above": true'))
    expect(await passedSteps(M, ws)).toBe(0)
    expect(await M.steps[0]!.stuck!(ws)).toMatch(/above: false/)
    await disk.writeText(OPS_DASH, OPS_DASH_FILLED)
    expect(await passedSteps(M, ws)).toBe(1)
    await shell.run('cd ~/ops && dash check platform.json')
    expect(await passedSteps(M, ws)).toBe(2)

    await disk.writeText(OPS_WEEKLY, OPS_WEEKLY_FILLED.replace(/배치 성공률 [\d.]+%/, '배치 성공률 99%'))
    await shell.run('doccheck weekly.md')
    expect(await passedSteps(M, ws)).toBe(2)
    expect(await M.steps[2]!.stuck!(ws)).toMatch(/그대로/)
    await disk.writeText(OPS_WEEKLY, OPS_WEEKLY_FILLED)
    expect(await passedSteps(M, ws)).toBe(3)
  })
})
