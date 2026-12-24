import { describe, expect, it } from 'vitest'
import { missions } from '../missions'
import { blackVariant, handoverDone, handoverPath, handoverTemplate, placeHandover } from '../missions/blackVariant'
import { runSql } from '../sql/console'
import { freshDisk, letCronRun, passedSteps, testWorkspace } from './helpers'

describe('인수인계 문서 판정', () => {
  const ticked = ['- [x] 원인: 캐시 만료 없음', '- [x] 조치: TTL 설정', '- [X] 확인: TTL 30 확인'].join('\n')

  it('세 항목을 모두 쓰고 체크해야 통과', () => {
    expect(handoverDone(null)).toBe(false)
    expect(handoverDone(handoverTemplate({ title: '업무' }))).toBe(false)
    expect(handoverDone(ticked)).toBe(true)
    expect(handoverDone(ticked.replace('TTL 설정', ''))).toBe(false) // ticked but empty
    expect(handoverDone(`${ticked}\n- [ ] 남은 일:`)).toBe(false) // something left unticked
    expect(handoverDone(ticked.replace('- [x] 원인: 캐시 만료 없음', '- [ ] 원인: 캐시 만료 없음'))).toBe(false)
  })

  it('이미 있는 문서는 다시 놓지 않는다 (플레이어가 쓴 것을 지우지 않음)', async () => {
    const disk = freshDisk()
    const def = missions[0]!
    await placeHandover(disk, def)
    await disk.writeText(handoverPath(def.id), ticked)
    await placeHandover(disk, def)
    expect(await disk.readText(handoverPath(def.id))).toBe(ticked)
  })
})

// Every mission's black variant must also be solved by its own model answer, and the extra step
// must not pass before the player fills the checklist.
describe.each(missions.map((m) => [m.id, blackVariant(m)] as const))('블랙 변형 %s', { timeout: 30_000 }, (_, def) => {
  it('인수인계 단계가 마지막에 붙고, 풀이대로 하면 모든 단계를 통과한다', async () => {
    const disk = freshDisk()
    await def.setup(disk)
    await def.prepareWork?.(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await def.setupDb?.(ws.db)
    expect(def.steps.at(-1)?.id).toBe('black-handover')
    expect(await def.steps.at(-1)!.check(ws)).toBe(false)

    for (const step of def.solution) {
      if (step.waitMinutes) await letCronRun(ws, step.waitMinutes)
      for (const cmd of step.commands ?? []) await shell.run(cmd)
      for (const sql of step.sql ?? []) {
        const { error } = await runSql(ws, sql)
        expect(error, `"${step.title}" 단계의 SQL 오류`).toBeNull()
      }
      if (step.edit) {
        const text = await disk.readText(step.edit.file)
        await disk.writeText(
          step.edit.file,
          text.replace(step.edit.find, () => step.edit!.replace),
        )
      }
    }
    expect(await passedSteps(def, ws), `터미널 출력:\n${output.join('')}`).toBe(def.steps.length)
  })
})
