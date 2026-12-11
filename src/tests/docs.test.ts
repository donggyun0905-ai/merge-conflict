import { describe, expect, it } from 'vitest'
import { checkDoc, docTemplates, joinDoc, kindOf, reviewLines, splitDoc, templateByKind } from '../docs/check'
import { installTemplates, templatePath } from '../docs/files'
import { MINUTES_DOC, MINUTES_FILLED, PLAN_DOC, PLAN_FILLED, docPlanTraining } from '../missions/training/docPlan'
import { expertOfMission } from '../game/bond'
import { appsFor } from '../os/windows'
import { rankTrack } from '../data/campaign'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const fill = (doc: string, find: string, replace: string) => {
  expect(doc).toContain(find)
  return doc.replace(find, replace)
}

describe('문서 검토 엔진 (docs/check.ts)', () => {
  it('빈 템플릿은 어느 것도 통과하지 않고, 안 채운 줄을 짚어요', () => {
    for (const t of docTemplates) {
      expect(kindOf(t.text)).toBe(t.kind)
      const r = checkDoc(t.text)
      expect(r.ok, t.kind).toBe(false)
      expect(r.findings.some((f) => f.line === 1)).toBe(true) // 제목
    }
  })

  it('채운 계획서 · 회의록은 통과해요', () => {
    expect(checkDoc(PLAN_FILLED)).toMatchObject({ kind: 'plan', ok: true, findings: [] })
    expect(checkDoc(MINUTES_FILLED)).toMatchObject({ kind: 'minutes', ok: true })
  })

  it('리뷰어가 보는 것: 숫자 없는 목표 · 범위 밖 · 담당 없는 일정 · 날짜 아닌 기간 · 대응 없는 위험', () => {
    const say = (doc: string) => checkDoc(doc).findings.map((f) => `${f.section}: ${f.text}`)
    expect(say(fill(PLAN_FILLED, '매일 9시 전에', '빠르게')).join()).not.toMatch(/목표/)
    const noNumber = PLAN_FILLED.replace(/## 목표\n\n.*\n/, '## 목표\n\n집계를 빠르게 자동으로 만든다.\n')
    expect(say(noNumber)).toEqual([expect.stringMatching(/^목표: 목표에 숫자가 없어요/)])
    expect(say(fill(PLAN_FILLED, '범위 밖: 실시간 (분 단위) 집계, 지난 1년치 다시 계산.\n', ''))).toEqual([
      expect.stringMatching(/^범위: 하지 않는 것/),
    ])
    expect(
      say(fill(PLAN_FILLED, '| 배치 예약 | 03-09 ~ 03-13 | 오태식 |', '| 배치 예약 | 03-09 ~ 03-13 |  |')),
    ).toEqual([expect.stringMatching(/^일정: .*담당/)])
    expect(say(fill(PLAN_FILLED, '03-09 ~ 03-13', '다음 주'))).toEqual([
      expect.stringMatching(/^일정: "기간" 칸은 날짜/),
    ])
    expect(say(fill(PLAN_FILLED, ' → 읽기 전용 복제 DB 에서 읽기', ''))).toEqual([
      expect.stringMatching(/^위험과 대응: 위험마다 대응/),
    ])
    expect(say(fill(PLAN_FILLED, '## 위험과 대응', '## 위험'))[0]).toMatch(/"## 위험과 대응" 섹션이 없어요/)
    expect(say(fill(MINUTES_FILLED, '한결, 윤성호, 오태식, 신입', '한결'))).toEqual([
      expect.stringMatching(/참석자는 쉼표로/),
    ])
  })

  it('템플릿이 아닌 문서는 첫 줄을 알려 줘요', () => {
    expect(checkDoc('# 아무 메모\n\n내용').findings[0]!.text).toMatch(/첫 줄을 템플릿 제목으로/)
  })

  it('섹션 칸 편집기의 자르기 · 붙이기는 글을 그대로 되돌려요', () => {
    for (const doc of [
      PLAN_FILLED,
      MINUTES_FILLED,
      ...docTemplates.map((t) => t.text),
      '## 바로 섹션\n\n본문',
      '제목만',
    ])
      expect(joinDoc(splitDoc(doc))).toBe(doc)
    const p = splitDoc(templateByKind.plan.text)
    expect(p.sections.map((s) => s.name)).toEqual(['배경', '목표', '범위', '일정', '위험과 대응'])
    p.sections[0]!.body = '\n\n바꿈\n'
    expect(joinDoc(p)).toContain('## 배경\n\n바꿈\n\n## 목표')
  })

  it('검토 결과 글 (doccheck 출력) 은 파일:줄 [섹션] 모양이에요', () => {
    expect(reviewLines('plan.md', checkDoc(PLAN_FILLED))).toEqual(['검토 통과: 프로젝트 계획서 (plan.md)'])
    const lines = reviewLines('plan.md', checkDoc(templateByKind.plan.text))
    expect(lines[0]).toMatch(/^plan\.md:1 {2}제목을 채워요/)
    expect(lines.at(-1)).toMatch(/^고칠 곳 \d+개$/)
  })
})

describe('doccheck 명령', () => {
  it('--templates 는 ~/templates 에 템플릿을 깔고 목록을 보여 줘요', async () => {
    const disk = freshDisk()
    const { shell, output } = testWorkspace(disk)
    await shell.run('doccheck --templates')
    for (const t of docTemplates) expect(await disk.readText(templatePath(t.file))).toBe(t.text)
    expect(output.join('')).toContain('프로젝트 계획서')
  })

  it('파일을 검토하고, 없는 파일은 진짜 셸처럼 말해요', async () => {
    const disk = freshDisk()
    await installTemplates(disk)
    const { shell, output } = testWorkspace(disk)
    await shell.run('cp ~/templates/plan.md plan.md')
    await shell.run('doccheck plan.md nope.md')
    const out = output.join('')
    expect(out).toContain('plan.md:1')
    expect(out).toContain('doccheck: nope.md: 그런 파일이 없습니다')
  })
})

describe('기초 교육: 회사 문서 1 (계획서 · 회의록)', { timeout: 30_000 }, () => {
  it('주니어 순번 끝 (그림 교육 앞) 에 오고, 문서 작업실은 주니어 PC 부터 있어요', () => {
    expect(rankTrack.junior?.slice(-2)).toEqual([docPlanTraining.id, 'edu-doc-diagram'])
    expect(appsFor('junior').map((a) => a.id)).toContain('docs')
    expect(appsFor('intern').map((a) => a.id)).not.toContain('docs')
  })

  it('가르치는 사람은 CTO (설계 문서를 리뷰하는 사람)', () => {
    expect(expertOfMission(docPlanTraining.id)).toBe('cto')
  })

  it('검토 (doccheck) 를 받지 않으면 다 채워도 통과하지 않아요', async () => {
    const disk = freshDisk()
    await docPlanTraining.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await shell.run('cp ~/templates/plan.md ~/edu-docs/plan.md')
    expect(await passedSteps(docPlanTraining, ws)).toBe(1)
    await disk.writeText(PLAN_DOC, PLAN_FILLED)
    expect(await passedSteps(docPlanTraining, ws)).toBe(2)
    expect(await docPlanTraining.steps[2]!.stuck!(ws)).toMatch(/doccheck plan\.md/)
    await shell.run('doccheck ~/edu-docs/plan.md')
    expect(await passedSteps(docPlanTraining, ws)).toBe(3)
  })

  it('목표에 숫자가 없으면 2단계에서 그 이유를 말해 줘요', async () => {
    const disk = freshDisk()
    await docPlanTraining.setup(disk)
    const { ws } = testWorkspace(disk)
    await disk.writeText(PLAN_DOC, PLAN_FILLED.replace(/## 목표\n\n.*\n/, '## 목표\n\n집계를 빠르게.\n'))
    expect(await passedSteps(docPlanTraining, ws)).toBe(1)
    expect(await docPlanTraining.steps[1]!.stuck!(ws)).toMatch(/숫자/)
  })

  it('회의록 할 일이 한 줄뿐이면 두 사람 모두 적으라고 해요', async () => {
    const disk = freshDisk()
    await docPlanTraining.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await disk.writeText(PLAN_DOC, PLAN_FILLED)
    await disk.writeText(MINUTES_DOC, MINUTES_FILLED.replace('| 배치 서버 예약 작업 | 오태식 | 03-09 |\n', ''))
    await shell.run('doccheck ~/edu-docs/plan.md ~/edu-docs/minutes.md')
    expect(await passedSteps(docPlanTraining, ws)).toBe(3)
    expect(await docPlanTraining.steps[3]!.stuck!(ws)).toMatch(/두 줄/)
  })

  it('다시 받으면 내 문서가 지워지고 새로 시작해요 (템플릿은 그대로)', async () => {
    const disk = freshDisk()
    await docPlanTraining.setup(disk)
    await disk.writeText(PLAN_DOC, PLAN_FILLED)
    await docPlanTraining.prepareWork!(disk)
    expect(await disk.exists(PLAN_DOC)).toBe(false)
    expect(await disk.exists(templatePath('plan.md'))).toBe(true)
  })
})
