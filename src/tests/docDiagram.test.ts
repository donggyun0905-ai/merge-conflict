import { describe, expect, it } from 'vitest'
import { diagramTemplates, installTemplates, templatePath } from '../docs/files'
import { render } from '../docs/mermaid'
import {
  ARCH_FILLED,
  ARCH_MMD,
  FLOW_FILLED,
  FLOW_MMD,
  SEQ_FILLED,
  SEQ_MMD,
  docDiagramTraining,
} from '../missions/training/docDiagram'
import { expertOfMission } from '../game/bond'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const T = docDiagramTraining

describe('mmdc 명령', () => {
  it('그림 파일을 만들고, 문법 오류는 줄 번호와 함께 (파일은 안 만듦)', async () => {
    const disk = freshDisk()
    const { shell, output } = testWorkspace(disk)
    await disk.mkdirp('/home/intern')
    await disk.writeText('/home/intern/a.mmd', 'flowchart TD\n  a[가] --> b[나]\n')
    await shell.run('mmdc -i a.mmd -o a.svg')
    expect(output.join('')).toContain('저장: a.svg (상자 2개 · 화살표 1개)')
    expect(await disk.readText('/home/intern/a.svg')).toContain('<svg')
    await disk.writeText('/home/intern/b.mmd', 'flowchart TD\n  a[가 --> b\n')
    await shell.run('mmdc -i b.mmd -o b.svg')
    expect(output.join('')).toContain('Error: Parse error on line 2')
    expect(await disk.exists('/home/intern/b.svg')).toBe(false)
    await shell.run('mmdc -i nope.mmd')
    expect(output.join('')).toContain(`Input file "nope.mmd" doesn't exist`)
  })

  it('템플릿 세 개는 그대로 그려져요', async () => {
    const disk = freshDisk()
    await installTemplates(disk)
    for (const t of diagramTemplates) {
      expect(await disk.readText(templatePath(t.file))).toBe(t.text)
      expect('svg' in render(t.text), t.file).toBe(true)
    }
  })
})

describe('기초 교육: 회사 문서 2 (흐름도 · 구조도 · 시퀀스)', { timeout: 30_000 }, () => {
  it('가르치는 사람은 서버 담당 오태식', () => {
    expect(expertOfMission(T.id)).toBe('taesik')
  })

  it('글만 쓰고 그림 (mmdc) 을 안 만들면, 또 글을 고친 뒤 다시 안 그리면 통과하지 않아요', async () => {
    const disk = freshDisk()
    await T.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await disk.writeText(FLOW_MMD, FLOW_FILLED)
    expect(await passedSteps(T, ws)).toBe(0)
    expect(await T.steps[0]!.stuck!(ws)).toMatch(/mmdc -i batch-flow\.mmd -o batch-flow\.svg/)
    await shell.run('cd ~/edu-diagram && mmdc -i batch-flow.mmd -o batch-flow.svg')
    expect(await passedSteps(T, ws)).toBe(1)
    await disk.writeText(FLOW_MMD, FLOW_FILLED + '  dash --> more[더]\n')
    expect(await passedSteps(T, ws)).toBe(0)
  })

  it('갈림길 라벨 · 영역 · DB 원통 · 응답 점선이 빠지면 무엇이 빠졌는지 말해 줘요', async () => {
    const disk = freshDisk()
    await T.setup(disk)
    const { ws } = testWorkspace(disk)
    await disk.writeText(FLOW_MMD, FLOW_FILLED.replace('-->|없음|', '-->').replace('-->|있음|', '-->'))
    expect(await T.steps[0]!.stuck!(ws)).toMatch(/마름모/)
    await disk.writeText(
      ARCH_MMD,
      ARCH_FILLED.replace('db[(주문 DB)]', 'db[주문 DB]').replace('replica[(복제 DB)]', 'replica[복제 DB]'),
    )
    expect(await T.steps[1]!.stuck!(ws)).toMatch(/원통/)
    await disk.writeText(ARCH_MMD, ARCH_FILLED.replace('batch -->|새벽 읽기| replica', 'batch --> db'))
    expect(await T.steps[1]!.stuck!(ws)).toMatch(/복제 DB 를 읽어요/)
    await disk.writeText(SEQ_MMD, SEQ_FILLED.replaceAll('-->>', '->>'))
    expect(await T.steps[2]!.stuck!(ws)).toMatch(/점선/)
    await disk.writeText(SEQ_MMD, 'sequenceDiagram\n  A->>B 글\n')
    expect(await T.steps[2]!.stuck!(ws)).toMatch(/문법 오류.*line 2/)
  })

  it('다시 받으면 내 그림이 지워져요', async () => {
    const disk = freshDisk()
    await T.setup(disk)
    await disk.writeText(FLOW_MMD, FLOW_FILLED)
    await T.prepareWork!(disk)
    expect(await disk.exists(FLOW_MMD)).toBe(false)
  })
})
