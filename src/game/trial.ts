import { balance } from '../config/balance'
import { Rand, hashSeed } from '../data/daily/rand'
import { TRIAL, TRIAL_SIZE, trialById, trialCases } from '../data/hellTrials'
import type { TrialCase } from '../data/hellTrials'
import { isContestDay } from './contest'
import { afterCut } from './cutscene'
import { quietMoment } from './discipline'
import { on } from './events'
import { workingNow } from './leave'
import { askExtra, countLevel, levelPay } from './level'
import type { EventLevel } from './level'
import { addMastery, masteryOf } from './mastery'
import { createNote, updateNote } from './notes'
import { onPath } from './path'
import { isReviewDay } from './review'
import type { SceneResult } from './scene'
import { adjustAffinity, note, store } from './store'
import { earn, won } from './wallet'
import { inTraining } from './work'

/**
 * 염라현의 재판 (data/hellTrials.ts): in 지옥회사, on an afternoon when nothing else has come, three
 * pieces of code to call guilty or not. What was judged wrong is called again before anything new
 * comes round a second time, and its reason goes into the 개발 노트.
 */
const T = balance.trial

/** Every case in the order it is called: wrong before (not today's), then never seen, then the ones seen longest ago. */
function inTurn(): TrialCase[] {
  const { seen } = store.trials
  const turn = new Rand(hashSeed(`${store.daily.salt}:trial`)).shuffle([...trialCases])
  const again = turn.filter((c) => seen[c.id] && !seen[c.id]!.right).slice(0, 1)
  const fresh = turn.filter((c) => !seen[c.id])
  const old = turn.filter((c) => seen[c.id]?.right).sort((a, b) => seen[a.id]!.day - seen[b.id]!.day)
  return [...new Set([...again, ...fresh, ...old])]
}
export const nextTrial = () => inTurn().slice(0, TRIAL_SIZE)
/** The ones of the subjects the player knows best, new or wrong before if there are enough. */
export function knownTrial(): TrialCase[] {
  const all = inTurn()
  const open = all.filter((c) => !store.trials.seen[c.id]?.right)
  return (open.length < TRIAL_SIZE ? all : open)
    .sort((a, b) => masteryOf(b.stack) - masteryOf(a.stack))
    .slice(0, TRIAL_SIZE)
}

/** Has anything else happened today? */
function calm(): boolean {
  const { day } = store.career
  const came = [store.hellRush.lastDay, store.duels.lastDay, store.lastIncidentDay, store.forks.lastDay]
  return !came.includes(day) && !store.side.id && !store.teach.id && !store.incident
}

export function trialDue(): boolean {
  const { day, rank } = store.career
  return (
    onPath('black') &&
    rank !== 'intern' &&
    !inTraining() &&
    day >= T.fromDay &&
    day - store.trials.lastDay >= T.everyDays &&
    !isContestDay(day) &&
    !isReviewDay(day) &&
    calm()
  )
}

export function callTrial() {
  store.trials.lastDay = store.career.day
  const ids = (cases: TrialCase[]) => cases.map((c) => c.id).join(',')
  const arg = ids(nextTrial()) + (askExtra('trial') ? `|${ids(knownTrial())}` : '')
  store.discipline.queue.push({ type: 'cut', id: TRIAL, arg })
}

function judged({ picked }: SceneResult) {
  const rulings = picked.flatMap((p) => {
    const [said, id] = p.split(':') as [string, string]
    const c = trialById[id]
    return c ? [{ c, right: said !== 'late' && (said === 'guilty') === c.guilty }] : []
  })
  const level = (picked.find((p) => p.startsWith('level:'))?.slice(6) ?? 'normal') as EventLevel
  if (!rulings.length) return
  const { day } = store.career
  for (const { c, right } of rulings) {
    store.trials.seen[c.id] = { day, right }
    if (right) addMastery(c.stack, T.mastery)
  }
  store.trials.count++
  const good = rulings.filter((r) => r.right).length
  const all = good === rulings.length
  const pay = (good * T.cash + (all ? T.allCash : 0)) * levelPay(level)
  countLevel('trial', level, good * 2 < rulings.length)
  if (pay) earn(pay, '염라현의 재판')
  adjustAffinity('devil', all ? T.affinity : good ? 0 : -T.affinity)
  note('cto', `재판 · ${rulings.length}건 가운데 ${good}건이 옳은 판결${pay ? ` · +${won(pay)}` : ''}`)
  const wrong = rulings.filter((r) => !r.right)
  if (!wrong.length) return
  const n = createNote('blank')
  if (typeof n === 'string') return
  updateNote(n.id, {
    title: `오판 기록: ${wrong.map((r) => r.c.title).join(', ')}`,
    body: [
      ...wrong.flatMap(({ c }) => [
        `## ${c.title}: ${c.guilty ? '유죄' : '무죄'}`,
        '',
        `하려던 일: ${c.meant}`,
        '',
        '```',
        c.code,
        '```',
        '',
        c.because,
        '',
      ]),
      '#재판',
    ].join('\n'),
  })
}

export function installTrialRules() {
  afterCut[TRIAL] = judged
  on('clock.tick', ({ minute }) => {
    if (minute < T.at || minute > T.at + 120 || !trialDue() || !workingNow(minute) || !quietMoment()) return
    callTrial()
  })
}
