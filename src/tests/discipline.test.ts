import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { accidentDefs } from '../data/accidents'
import type { AccidentKind } from '../data/accidents'
import { LETTER_PENALTY, SCOLD_EFFECT, praiseScene, scoldEffect, scoldScene, scoldTexts } from '../data/discipline'
import type { ScoldKind } from '../data/discipline'
import { incidentById } from '../data/incidents'
import { report } from '../game/accidents'
import { clockRunning } from '../game/clock'
import {
  closeLetter,
  letter,
  letterOverdue,
  openLetterIfDue,
  playNextCall,
  quietMoment,
  shortFields,
  submitLetter,
} from '../game/discipline'
import { emit } from '../game/events'
import { performance } from '../game/review'
import { installRules } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import type { SceneDef, SceneStep } from '../game/scene'
import { initialProgress, store } from '../game/store'
import { requestClockOut } from '../game/visits'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Play whatever comes on stage, taking choice `picks[n]` at the n-th choice (else the first). */
async function drive<T>(run: Promise<T>, picks: number[] = []): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  let n = 0
  for (let i = 0; i < 2000 && !done; i++) {
    await tick()
    if (stage.choices) choose(picks[n++] ?? 0)
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

/** Every choice label along all paths (to find the quiz). */
function choicesIn(steps: SceneStep[]): string[][] {
  const out: string[][] = []
  for (const s of steps)
    if ('choose' in s) {
      out.push(s.choose.map((c) => c.id))
      for (const c of s.choose) out.push(...choicesIn(c.then))
    }
  return out
}

const play = (def: SceneDef) => import('../game/scene').then(({ playScene }) => playScene(def, { delay: instant }))

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), {
    title: false,
    introSeen: true,
    visit: null,
    banner: null,
    incident: null,
    view: 'office',
    paused: false,
  })
  store.clock = 10 * 60
  letter.open = false
})

describe('꾸중 장면', () => {
  it('사고마다 대사와 복구 퀴즈가 있고, 끝까지 재생된다', async () => {
    for (const kind of Object.keys(scoldTexts) as ScoldKind[]) {
      const def = scoldScene(kind, 'members', { again: false, letter: false })
      expect(def.music).toBe('scold')
      const quiz = choicesIn(def.steps).find((ids) => ids.includes('quiz-right'))!
      expect(quiz, kind).toHaveLength(3)
      expect(quiz.indexOf('quiz-right'), kind).toBe(scoldTexts[kind].quiz.rightAt)
      // Explain, then the right answer.
      const r = await drive(play(def), [1, scoldTexts[kind].quiz.rightAt])
      expect(r.picked, kind).toEqual(['explain', 'quiz-right'])
    }
  })

  it('고른 말에 따라 실장 호감도가 다르게 깎이고, 같은 사고 반복은 더 깎인다', () => {
    expect(scoldEffect(['apologize'], false)).toBe(SCOLD_EFFECT.apologize)
    expect(scoldEffect(['explain', 'quiz-right'], false)).toBe(SCOLD_EFFECT.explainRight)
    expect(scoldEffect(['explain', 'quiz-wrong-1'], false)).toBe(SCOLD_EFFECT.explainWrong)
    expect(scoldEffect(['excuse'], false)).toBe(SCOLD_EFFECT.excuse)
    expect(scoldEffect(['excuse'], true)).toBe(SCOLD_EFFECT.excuse + SCOLD_EFFECT.again)
    // Explaining well is the best way out, an excuse the worst.
    expect(SCOLD_EFFECT.explainRight).toBeGreaterThan(SCOLD_EFFECT.apologize)
    expect(SCOLD_EFFECT.excuse).toBeLessThan(SCOLD_EFFECT.explainWrong)
  })

  it('큰 사고는 실장실로, 중간 사고는 두 번째부터, 작은 사고는 메신저만', () => {
    report('ignored-task', '업무')
    report('main-push', 'main')
    expect(store.discipline.queue).toEqual([])
    store.career.day = 2
    report('main-push', 'main')
    expect(store.discipline.queue).toEqual([
      { type: 'scold', kind: 'main-push', target: 'main', again: true, letter: false },
    ])
    report('db-wipe', 'members')
    expect(store.discipline.queue[1]).toMatchObject({ kind: 'db-wipe', again: false, letter: false })
  })

  it('조용할 때만 부른다: 장애 · 방문 · 집에서는 기다린다', async () => {
    report('db-drop', 'members')
    store.incident = { id: 'db-delete', startedAt: 600, deadline: 800, done: [] }
    expect(quietMoment()).toBe(false)
    expect(await playNextCall({ delay: instant })).toBe(false)
    expect(store.discipline.queue).toHaveLength(1)
    store.incident = null
    const devil = store.affinity.devil
    const clock = store.clock
    expect(await drive(playNextCall({ delay: instant }), [2])).toBe(true)
    expect(store.affinity.devil).toBe(devil + SCOLD_EFFECT.excuse)
    expect(store.clock).toBe(clock + 20)
    expect(store.discipline.scolds).toBe(1)
    expect(store.discipline.queue).toEqual([])
  })
})

describe('시말서', () => {
  /** Three big accidents on three days: the third asks for a 시말서. */
  async function thirdBigAccident() {
    const kinds: AccidentKind[] = ['db-wipe', 'secret-commit', 'db-mass-change']
    for (const [i, kind] of kinds.entries()) {
      store.career.day = i + 1
      report(kind, 'members')
      expect(accidentDefs[kind].weight).toBe('big')
      await drive(playNextCall({ delay: instant }))
    }
  }

  it('세 번째 큰 사고 뒤에 시말서를 쓴다 (시계가 멈추고, 짧으면 낼 수 없다)', async () => {
    await thirdBigAccident()
    expect(store.discipline.letterDue).toEqual({ kind: 'db-mass-change', target: 'members', day: 3 })
    // Not on the spot: first the player can bring back what broke.
    expect(letter.open).toBe(false)
    openLetterIfDue()
    expect(letter.open).toBe(true)
    expect(clockRunning()).toBe(false)
    expect(submitLetter()).toBe(false)
    letter.text = {
      what: '10시에 운영 DB 에서 UPDATE 를 실행했어요.',
      why: 'WHERE 조건을 빼먹고 확인 없이 실행했어요.',
      fix: 'backup.members 에서 원래 값을 되돌렸어요.',
      prevent: '짧음',
    }
    expect(shortFields()).toEqual(['prevent'])
    expect(submitLetter()).toBe(false)
    letter.text.prevent = 'BEGIN 안에서 SELECT 로 행 수를 먼저 확인할게요.'
    expect(submitLetter()).toBe(true)
    expect(letter.open).toBe(false)
    expect(store.discipline.letterDue).toBeNull()
    expect(store.discipline.letters).toHaveLength(1)
    expect(store.discipline.letters[0]!.text.prevent).toContain('BEGIN')
    expect(store.review.quarter.letters).toBe(1)
  })

  it('퇴근 전까지 낸다: 먼저 고치다가 퇴근하려 하면 시말서가 열린다', async () => {
    await thirdBigAccident()
    expect(letterOverdue()).toBe(false)
    openLetterIfDue()
    letter.text.what = '10시에 운영 DB 에서 UPDATE 를 실행했어요.'
    expect(closeLetter()).toBe(true)
    expect(letter.open).toBe(false)
    expect(clockRunning()).toBe(true)
    // Writing again keeps what was there.
    openLetterIfDue()
    expect(letter.text.what).toContain('UPDATE')
    closeLetter()
    const day = store.career.day
    requestClockOut()
    expect(letter.open).toBe(true)
    expect(store.home.at).toBe(false)
    expect(store.career.day).toBe(day)
    expect(store.messages.at(-1)?.text).toContain('시말서는 내고 퇴근')
  })

  it('다음 날까지 안 냈으면 늦은 시말서라 미룰 수 없다', async () => {
    await thirdBigAccident()
    store.career.day += 1
    expect(letterOverdue()).toBe(true)
    openLetterIfDue()
    expect(closeLetter()).toBe(false)
    expect(letter.open).toBe(true)
  })

  it('이번 분기 평가에서 감점된다 (예전 저장은 0장)', () => {
    const before = performance()
    expect(before.letters).toBe(0)
    store.review.quarter.letters = 1
    expect(performance().letters).toBe(-LETTER_PENALTY)
    delete (store.review.quarter as { letters?: number }).letters
    expect(performance().letters === 0).toBe(true)
  })
})

describe('칭찬 장면', () => {
  const DB = incidentById['db-delete']!

  it('장애를 제한 시간의 절반 안에 끝내면 팀장이 자리로 와서 칭찬한다', async () => {
    emit('incident.started', { incidentId: DB.id })
    store.clock += 15
    emit('incident.resolved', { incidentId: DB.id })
    expect(store.discipline.queue).toEqual([{ type: 'praise', work: expect.any(String), minutes: 15 }])
    const angel = store.affinity.angel
    await drive(playNextCall({ delay: instant }))
    expect(store.affinity.angel).toBe(angel + 3)
  })

  it('오래 걸리면 칭찬은 없다', () => {
    emit('incident.started', { incidentId: DB.id })
    store.clock += DB.limitMinutes
    emit('incident.resolved', { incidentId: DB.id })
    expect(store.discipline.queue).toEqual([])
  })

  it('칭찬 장면도 끝까지 재생된다', async () => {
    const r = await drive(play(praiseScene('회원 DB 복구', 12)), [1])
    expect(r.picked).toEqual(['wiki'])
  })
})
