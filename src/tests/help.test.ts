import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { bosses } from '../data/messages'
import { departments, deptById, expertFor, staff, staffById } from '../data/staff'
import { askAngelForHint, failedTries, isAttempt, noteTry, revealed, stepKey, stuckOn } from '../game/help'
import { initialProgress, store, totalUnread, unreadIn } from '../game/store'
import { answer, ask, questionsFor } from '../game/colleagues'
import { assign, markStep } from '../game/work'
import { missionById } from '../missions'

const DUST = 'commute-dust-grade'

beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, banner: null, examOpen: false, typing: null })
})

describe('무엇을 "시도"로 세나', () => {
  it('둘러보기는 세지 않고, 바꾸려는 명령만 센다', () => {
    for (const look of [
      'ls',
      'cd commute-app',
      'cat src/DustGrade.java',
      'git status',
      'git log --oneline',
      'grep x a',
    ])
      expect(isAttempt(look, 'shell'), look).toBe(false)
    for (const tryIt of ['git commit -m "x"', 'git push origin fix', 'git switch -c fix/a', 'python3 a.py', 'rm a.log'])
      expect(isAttempt(tryIt, 'shell'), tryIt).toBe(true)
    expect(isAttempt('echo hi > a.txt', 'shell')).toBe(true)
    expect(isAttempt('git add .', 'shell')).toBe(false) // staging is on the way to a commit
    expect(isAttempt('SELECT * FROM members', 'sql')).toBe(false)
    expect(isAttempt('UPDATE members SET grade = 1', 'sql')).toBe(true)
    expect(isAttempt('', 'save')).toBe(true)
  })
})

describe('한결 팀장 힌트', () => {
  it('지금 막힌 단계의 힌트를 메신저로 준다 (첫 단계엔 그 분야 전문가도 알려 줌)', async () => {
    assign(DUST)
    const def = missionById[DUST]!
    expect(stuckOn.value?.step.id).toBe(def.steps[0]!.id)
    expect(await askAngelForHint()).toBe(true)
    const angel = store.messages.filter((m) => m.from === 'angel' && !m.mine).map((m) => m.text)
    expect(angel).toContain(def.steps[0]!.hint)
    expect(angel.at(-1)).toContain(expertFor(def.skill).name)
    expect(store.messages.some((m) => m.from === 'angel' && m.mine)).toBe(true)
  })

  it('업무가 없으면 힌트를 줄 게 없다', async () => {
    expect(stuckOn.value).toBeNull()
    expect(await askAngelForHint()).toBe(false)
  })
})

describe('계속 틀리면 마도진 실장이 답을 알려 준다', () => {
  it(`같은 단계에서 ${balance.help.revealAfter}번 헛손질하면 풀이 전체 + 호감도 크게 감소, 한 번만`, async () => {
    assign(DUST)
    const def = missionById[DUST]!
    const before = store.affinity.devil
    for (let i = 1; i < balance.help.revealAfter; i++) await noteTry(stepKey(), true)
    expect(failedTries.value).toBe(balance.help.revealAfter - 1)
    expect(revealed(DUST)).toBe(false)

    await noteTry(stepKey(), true)
    expect(revealed(DUST)).toBe(true)
    expect(store.affinity.devil).toBe(before - balance.help.revealPenalty)
    const devil = store.messages.filter((m) => m.from === 'devil' && !m.system).map((m) => m.text)
    for (const s of def.solution) expect(devil.some((t) => t.includes(s.title))).toBe(true)
    expect(devil.some((t) => t.includes('`git push origin fix/dust-grade`'))).toBe(true)

    const count = store.messages.length
    for (let i = 0; i < balance.help.revealAfter; i++) await noteTry(stepKey(), true)
    expect(store.messages.length).toBe(count) // 두 번은 안 알려 줌
  })

  it('둘러보기나 진도가 나간 시도는 세지 않는다', async () => {
    assign(DUST)
    await noteTry(stepKey(), false)
    expect(failedTries.value).toBe(0)
    const at = stepKey()
    markStep(0)
    await noteTry(at, true) // 이 시도로 다음 단계로 넘어감
    expect(failedTries.value).toBe(0)
    await noteTry(stepKey(), true)
    expect(failedTries.value).toBe(1)
    expect(revealed(DUST)).toBe(false)
  })
})

describe('회사 사람들', () => {
  it('모두 있는 부서에 속하고, 두 상사는 메신저 이름과 같다', () => {
    for (const s of staff) expect(deptById[s.dept], s.id).toBeTruthy()
    for (const d of departments)
      expect(
        staff.some((s) => s.dept === d.id),
        d.id,
      ).toBe(true)
    expect(staffById.angel).toMatchObject({ name: bosses.angel.name, title: bosses.angel.title })
    expect(staffById.devil).toMatchObject({ name: bosses.devil.name, title: bosses.devil.title })
  })

  it('업무 분야마다 물어볼 전문가가 있다', () => {
    expect(expertFor('Git').id).toBe('yuna')
    expect(expertFor('SQL').id).toBe('sungho')
    expect(expertFor('Linux').id).toBe('taesik')
    expect(expertFor('Python · Git').id).toBe('haneul')
    expect(expertFor('Python · Linux · 보안').id).toBe('bora')
  })
})

describe('동료와 메신저 대화', () => {
  it('상사 방에는 동료 질문이 없고, 동료 방엔 역할 · 수다가 있다', () => {
    expect(questionsFor('angel')).toEqual([])
    expect(questionsFor('yuna').map((q) => q.topic)).toEqual(['role', 'chat'])
  })

  it('업무 중이면 그 분야 전문가는 힌트를, 다른 사람은 전문가를 알려 준다', async () => {
    assign(DUST)
    const expert = expertFor(missionById[DUST]!.skill)
    const other = expert.id === 'taesik' ? 'bora' : 'taesik'
    expect(questionsFor(expert.id)[0]?.topic).toBe('work')
    await ask(expert.id, 'work')
    const said = store.messages.filter((m) => m.from === expert.id)
    expect(said[0]?.mine).toBe(true)
    expect(said[1]?.text).toContain(stuckOn.value!.step.hint)
    expect(answer(other, 'work')).toContain(expert.name)
    expect(unreadIn(expert.id)).toBe(1)
    expect(totalUnread()).toBeGreaterThanOrEqual(1)
  })

  it('수다는 돌아가며 나온다', async () => {
    const talk = staffById.haneul.talk!
    await ask('haneul', 'chat')
    await ask('haneul', 'chat')
    const replies = store.messages.filter((m) => m.from === 'haneul' && !m.mine).map((m) => m.text)
    expect(replies).toEqual([talk[0], talk[1]])
  })
})
