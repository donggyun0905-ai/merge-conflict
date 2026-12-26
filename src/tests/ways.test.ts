import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { cutsceneById } from '../data/cutscenes'
import { forkEnd, forkScene, forks, hellForks } from '../data/ways'
import { afterCut } from '../game/cutscene'
import { forkMorning, installWaysRules, nextFork } from '../game/ways'
import type { SceneStep } from '../game/scene'
import { initialProgress, store } from '../game/store'

const F = balance.forks
installWaysRules()
beforeEach(() => {
  Object.assign(store, initialProgress())
  store.career.rank = 'junior'
})
const says = (steps: SceneStep[]) => steps.flatMap((s) => ('say' in s ? [s.text] : []))
const queue = () => store.discipline.queue.map((c) => (c.type === 'cut' ? c.id : c.type))
const take = (id: string, picked: string[]) => {
  store.discipline.queue.length = 0
  afterCut[id]!({ id, picked, skipped: false })
}

describe('갈림길의 글', () => {
  it.each([...forks, ...hellForks].map((f) => [f.title, f] as const))(
    '%s: 두 길 모두 까닭 · 소식 · 결과 · 값이 있고, 끝에서 같은 것을 묻는다',
    (_, f) => {
      const [a, b] = f.ways
      expect(a.id).not.toBe(b.id)
      expect(a.who).not.toBe(b.who)
      for (const w of f.ways) for (const t of Object.values(w)) expect(String(t).length).toBeGreaterThan(1)
      const ends = f.ways.map((w) => cutsceneById[forkEnd(f.id)]!(w.id).steps)
      // Whichever way was taken: what happened there, what the other would have been, one same question.
      expect(says(ends[0]!)).toEqual(expect.arrayContaining([a.after, b.other, f.check.ask]))
      expect(says(ends[1]!)).toEqual(expect.arrayContaining([b.after, a.other, f.check.ask]))
      const labels = ends.map((e) => e.flatMap((s) => ('choose' in s ? s.choose.map((c) => [c.id, c.label]) : [])))
      expect(labels[0]).toEqual(labels[1])
    },
  )
})

describe('갈림길의 규칙', () => {
  it('고른 다음 날 소식이 오고, 3일 뒤 결과가 온다', () => {
    store.career.day = 12
    forkMorning(12)
    const f = nextFork()!
    expect(queue()).toEqual([forkScene(f.id)])
    take(forkScene(f.id), [f.ways[1].id])
    expect(store.forks.open).toMatchObject({ id: f.id, pick: f.ways[1].id })
    store.career.day = 13
    forkMorning(13)
    expect(store.messages.some((m) => m.text.includes(f.ways[1].next.slice(0, 12)))).toBe(true)
    expect(queue()).toEqual([])
    store.career.day = 12 + F.endDays
    forkMorning(store.career.day)
    expect(queue()).toEqual([forkEnd(f.id)])
    // Not queued twice while it waits.
    forkMorning(store.career.day + 1)
    expect(queue()).toHaveLength(1)
  })

  it('어느 길로 가도 노트에 두 길이 다 남고, 받는 것이 같다', () => {
    const bodies = [0, 1].map((n) => {
      Object.assign(store, initialProgress())
      store.career.rank = 'junior'
      const f = forks[0]!
      const cash = store.wallet.cash
      take(forkScene(f.id), [f.ways[n]!.id])
      take(forkEnd(f.id), ['right'])
      expect(store.wallet.cash - cash).toBe(F.cash)
      expect(store.forks.open).toBeNull()
      return store.notes.items
        .find((x) => x.title.startsWith('갈림길'))!
        .body.split('\n')
        .slice(1)
        .join('\n')
    })
    expect(bodies[0]).toBe(bodies[1])
    for (const w of forks[0]!.ways) expect(bodies[0]).toContain(w.fits)
  })

  it('지옥회사에는 그곳의 갈림길만 온다', () => {
    store.career.rank = 'lead'
    store.path.id = 'black'
    for (const f of hellForks) {
      expect(nextFork()).toBe(f)
      store.forks.taken[f.id] = f.ways[0].id
    }
    expect(nextFork()).toBeNull()
    store.path.id = 'cto'
    expect(forks).toContain(nextFork())
  })

  it('인턴에게는 오지 않고, 직급에 맞는 것이 하나씩 온다', () => {
    store.career.rank = 'intern'
    forkMorning(12)
    expect(queue()).toEqual([])
    store.career.rank = 'junior'
    for (const f of forks) if (f.rank === 'junior') store.forks.taken[f.id] = f.ways[0].id
    expect(nextFork()).toBeNull()
    store.career.rank = 'mid'
    expect(nextFork()!.rank).toBe('mid')
  })
})
