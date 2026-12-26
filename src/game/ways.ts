import { balance } from '../config/balance'
import { forkById, forkEnd, forkScene, forks, hellForks } from '../data/ways'
import type { Fork, Way } from '../data/ways'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { addBond } from './bond'
import { isContestDay } from './contest'
import { afterCut } from './cutscene'
import { on } from './events'
import { createNote, updateNote } from './notes'
import { onPath } from './path'
import { isReviewDay } from './review'
import type { SceneResult } from './scene'
import { adjustAffinity, note, say, store } from './store'
import { earn, won } from './wallet'

/**
 * 갈림길 (data/ways.ts): once in a while two colleagues want two different, both sensible things. The
 * next day a message tells how it is going, some days later a scene how it went and how the other way
 * would have. Both ways end with the same question and the same note: nothing is missed by choosing.
 */
const F = balance.forks
const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** The forks of the company the player is at. */
export const forksHere = () => (onPath('black') ? hellForks : forks)

export const nextFork = (): Fork | null =>
  forksHere().find((f) => !store.forks.taken[f.id] && rankIndex(store.career.rank) >= rankIndex(f.rank)) ?? null

const queued = (id: string) => store.discipline.queue.some((c) => c.type === 'cut' && c.id === id)

export function startFork(): boolean {
  const f = nextFork()
  if (!f || store.forks.open || queued(forkScene(f.id))) return false
  store.forks.lastDay = store.career.day
  store.discipline.queue.push({ type: 'cut', id: forkScene(f.id) })
  return true
}

export function endFork(): boolean {
  const o = store.forks.open
  if (!o || queued(forkEnd(o.id))) return false
  store.discipline.queue.push({ type: 'cut', id: forkEnd(o.id), arg: o.pick })
  return true
}

const closer = (way: Way) => {
  const { who } = way
  if (who === 'angel' || who === 'devil') adjustAffinity(who, F.bond)
  else addBond(who, F.bond, false)
}

/** Skipped without choosing: the first way. */
function chosen(f: Fork, r: SceneResult) {
  const way = f.ways.find((w) => r.picked.includes(w.id)) ?? f.ways[0]
  store.forks.taken[f.id] = way.id
  store.forks.open = { id: f.id, pick: way.id, day: store.career.day }
  closer(way)
  note(way.who, `갈림길 · ${f.title} · ${way.label}`)
}

function ended(f: Fork, r: SceneResult) {
  if (store.forks.open?.id !== f.id) return
  const took = f.ways.find((w) => w.id === store.forks.open!.pick) ?? f.ways[0]
  store.forks.open = null
  if (r.picked.includes('right')) {
    earn(F.cash, `갈림길 · ${f.title}`)
    note(took.who, `어느 때 어느 길인지 알게 됐어요 · +${won(F.cash)}`)
  }
  for (const w of f.ways) closer(w)
  const n = createNote('blank')
  if (typeof n === 'string') return
  const right = f.ways[f.check.right]
  updateNote(n.id, {
    title: `갈림길: ${f.title}`,
    body: [
      `내가 고른 길: ${took.label}`,
      '',
      ...f.ways.flatMap((w) => [`## ${w.label}`, '', `- 알맞을 때: ${w.fits}`, `- 치르는 값: ${w.costs}`, '']),
      '## 이럴 땐',
      '',
      `${f.check.ask}`,
      `→ ${right.label}. ${f.check.because}`,
      '',
      `- 앞으로 지킬 것: ${f.habit}`,
      '',
      '#갈림길',
    ].join('\n'),
  })
  note(took.who, `개발 노트에 저장했어요 · 갈림길: ${f.title}`)
}

export function forkMorning(day: number) {
  if (onPath('founder')) return
  const o = store.forks.open
  if (o) {
    const way = forkById[o.id]?.ways.find((w) => w.id === o.pick)
    if (day === o.day + 1 && way) say(way.who, way.next)
    if (day >= o.day + F.endDays) endFork()
    return
  }
  if (day < F.fromDay || day - store.forks.lastDay < (onPath('black') ? F.hellEveryDays : F.everyDays)) return
  if (rankIndex(store.career.rank) < rankIndex('junior') || isReviewDay(day) || isContestDay(day)) return
  startFork()
}

export function installWaysRules() {
  for (const f of [...forks, ...hellForks]) {
    afterCut[forkScene(f.id)] = (r) => chosen(f, r)
    afterCut[forkEnd(f.id)] = (r) => ended(f, r)
  }
  on('day.started', ({ day }) => forkMorning(day))
}
