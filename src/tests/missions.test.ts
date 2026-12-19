import { describe, expect, it } from 'vitest'
import { missions } from '../missions'
import { runSql } from '../sql/console'
import { freshDisk, letCronRun, passedSteps, testWorkspace } from './helpers'

// Every mission must be solvable by following its own walkthrough,
// and must not count as done before the player does anything.
// Generous timeout: the first database (PGlite) and Python (Pyodide) start-ups are slow while other files run alongside.
describe.each(missions.map((m) => [m.id, m] as const))('미션 %s', { timeout: 30_000 }, (_, def) => {
  it('시작 상태에서는 아무 단계도 통과하지 않는다', async () => {
    const disk = freshDisk()
    await def.setup(disk)
    const { ws } = testWorkspace(disk)
    await def.setupDb?.(ws.db)
    expect(await passedSteps(def, ws)).toBe(0)
  })

  it('풀이대로 하면 모든 단계를 순서대로 통과한다', async () => {
    const disk = freshDisk()
    await def.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await def.setupDb?.(ws.db)

    let progress = 0
    for (const step of def.solution) {
      if (step.waitMinutes) await letCronRun(ws, step.waitMinutes)
      for (const cmd of step.commands ?? []) await shell.run(cmd)
      for (const sql of step.sql ?? []) {
        const { error } = await runSql(ws, sql)
        expect(error, `"${step.title}" 단계의 SQL 오류`).toBeNull()
      }
      if (step.edit) {
        const text = await disk.readText(step.edit.file)
        expect(text, `"${step.title}" 단계의 수정 대상이 파일에 없음`).toContain(step.edit.find)
        await disk.writeText(step.edit.file, text.replace(step.edit.find, step.edit.replace))
      }
      const now = await passedSteps(def, ws)
      expect(now, `"${step.title}" 이후 진행이 뒤로 감`).toBeGreaterThanOrEqual(progress)
      progress = now
    }

    expect(progress, `터미널 출력:\n${output.join('')}`).toBe(def.steps.length)
  })

  it('풀이에 쓰인 명령은 모두 셸이 아는 명령이다', async () => {
    const disk = freshDisk()
    await def.setup(disk)
    const { shell, output } = testWorkspace(disk)
    for (const step of def.solution) for (const cmd of step.commands ?? []) await shell.run(cmd)
    expect(output.join('')).not.toContain('명령을 찾을 수 없습니다')
  })
})
