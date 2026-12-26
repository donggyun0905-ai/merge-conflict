import { beforeEach, describe, expect, it, vi } from 'vitest'
import { balance } from '../config/balance'
import { cutsceneById } from '../data/cutscenes'
import { TRIAL, trialById, trialCases } from '../data/hellTrials'
import { afterCut } from '../game/cutscene'
import { choose, advance, playScene, stage } from '../game/scene'
import { initialProgress, store } from '../game/store'
import { callTrial, installTrialRules, knownTrial, nextTrial, trialDue } from '../game/trial'
import { examDb, tryQuery } from '../sql/db'

const T = balance.trial
installTrialRules()
beforeEach(() => {
  Object.assign(store, initialProgress())
  store.path.id = 'black'
  store.career.rank = 'mid'
  store.career.day = 33
})
const judge = (picked: string[]) => afterCut[TRIAL]!({ id: TRIAL, picked, skipped: false })
const say = (id: string, right: boolean) => `${trialById[id]!.guilty === right ? 'guilty' : 'innocent'}:${id}`

describe('재판에 오르는 코드', () => {
  it('유죄와 무죄가 한쪽으로 기울지 않는다', () => {
    const guilty = trialCases.filter((c) => c.guilty).length / trialCases.length
    expect(guilty).toBeGreaterThan(0.4)
    expect(guilty).toBeLessThan(0.65)
    expect(Object.keys(trialById)).toHaveLength(trialCases.length)
  })

  it.each(trialCases.filter((c) => c.proof).map((c) => [c.title, c] as const))(
    '%s: 실제로 돌려도 판결이 맞다',
    async (_, c) => {
      const rows = async (sql: string) => {
        const { result, error } = await tryQuery(examDb, `${c.proof!.setup}\n${sql}`)
        expect(error).toBeFalsy()
        return JSON.stringify(result!.rows.map((r) => Object.values(r).map(String)))
      }
      expect((await rows(c.code)) !== (await rows(c.proof!.right))).toBe(c.guilty)
    },
  )
})

describe('재판', () => {
  it('지옥회사에서, 다른 일이 없는 날에만 열린다', () => {
    expect(trialDue()).toBe(true)
    store.hellRush.lastDay = 33
    expect(trialDue()).toBe(false)
    store.hellRush.lastDay = 0
    store.side.id = 'hell-gates'
    expect(trialDue()).toBe(false)
    store.side.id = ''
    callTrial()
    expect(trialDue()).toBe(false)
    store.trials.lastDay = 0
    store.path.id = 'cto'
    expect(trialDue()).toBe(false)
  })

  it('모두 맞히면 더 받고, 틀린 것은 노트에 남아 다음에 다시 불려 온다', () => {
    const [a, b, c] = nextTrial().map((x) => x.id) as [string, string, string]
    const cash = store.wallet.cash
    judge([say(a, true), say(b, true), say(c, false)])
    expect(store.wallet.cash - cash).toBe(2 * T.cash)
    expect(store.notes.items[0]!.title).toContain(trialById[c]!.title)
    const next = nextTrial().map((x) => x.id)
    expect(next).toContain(c)
    expect(next).not.toContain(a)
    judge(next.map((id) => say(id, true)))
    expect(store.wallet.cash - cash).toBe(2 * T.cash + 3 * T.cash + T.allCash)
    expect(nextTrial().map((x) => x.id)).not.toContain(c)
  })

  it('장면: 코드가 걸린 채로 판결을 고르고, 고른 것이 남는다', async () => {
    const done = playScene(cutsceneById[TRIAL]!('or-and,self-join'), { delay: async () => {} })
    for (let i = 0; i < 200 && stage.scene; i++) {
      await Promise.resolve()
      if (stage.choices) {
        if (stage.choices[0]!.id !== 'level:normal') expect(stage.board?.code).toBeTruthy()
        choose(0)
      } else advance()
    }
    expect((await done).picked).toEqual(['level:normal', 'guilty:or-and', 'guilty:self-join'])
    expect(stage.board).toBeNull()
  })

  it('어렵게: 시간 안에 판결하지 못하면 오판이고, 수당은 더 많다', async () => {
    vi.useFakeTimers()
    const done = playScene(cutsceneById[TRIAL]!('or-and,self-join'), { delay: async () => {} })
    for (let i = 0; i < 400 && stage.scene; i++) {
      await Promise.resolve()
      if (stage.choices?.[0]!.id === 'level:normal') choose(1)
      else if (stage.choices?.[0]!.id === 'guilty:or-and') choose(0)
      else if (stage.choices) {
        expect(stage.limit).toBeTruthy()
        vi.advanceTimersByTime(T.hardSeconds * 1000 + 200)
      } else advance()
    }
    vi.useRealTimers()
    const { picked } = await done
    // self-join is innocent: saying nothing is not the same as saying so.
    expect(picked).toEqual(['level:hard', 'guilty:or-and', 'late:self-join'])
    expect(stage.limit).toBeNull()
    const cash = store.wallet.cash
    judge(picked)
    expect(store.trials.seen['self-join']!.right).toBe(false)
    expect(store.wallet.cash - cash).toBe(T.cash * balance.level.hard.pay)
  })

  it('두 번 연속 많이 틀리면 익숙한 분야로 할지 묻기만 한다', () => {
    const wrong = () => judge(['level:normal', ...nextTrial().map((x) => say(x.id, false))])
    const called = () => {
      callTrial()
      return (store.discipline.queue.at(-1) as { arg: string }).arg.split('|')
    }
    wrong()
    expect(called()).toHaveLength(1)
    wrong()
    store.mastery.level.git = 90
    const [usual, known] = called()
    expect(usual).toBe(
      nextTrial()
        .map((c) => c.id)
        .join(','),
    )
    expect(known!.split(',')).toEqual(knownTrial().map((c) => c.id))
    expect(knownTrial()[0]!.stack).toBe('git')
    const first = cutsceneById[TRIAL]!(`${usual}|${known}`).steps.flatMap((s) => ('choose' in s ? [s.choose] : []))
    expect(first[0]!.map((c) => c.id)).toEqual(['level:normal', 'level:hard', 'level:extra'])
    judge(nextTrial().map((x) => say(x.id, true)))
    expect(called()).toHaveLength(1)
  })
})
