import { reactive, watch } from 'vue'
import { balance } from '../config/balance'
import { accidentDefs } from '../data/accidents'
import type { AccidentKind } from '../data/accidents'
import {
  LETTER_FROM,
  LETTER_MIN,
  PRAISE_EFFECT,
  letterFields,
  praiseScene,
  scoldEffect,
  scoldScene,
  scoldTexts,
} from '../data/discipline'
import type { LetterFieldId, ScoldKind } from '../data/discipline'
import { incidentById } from '../data/incidents'
import { companyEventById } from '../data/calendar'
import { cutsceneById } from '../data/cutscenes'
import { recordScene } from './gallery'
import { afterCut } from './cutscene'
import { applyEvent } from './calendar'
import { transferScene } from '../data/black'
import { transferToSubsidiary } from './black'
import { missionById } from '../missions'
import { ending } from './ending'
import { on } from './events'
import { golden } from './goldenState'
import { playScene, stage } from './scene'
import type { SceneResult } from './scene'
import { adjustAffinity, say, stamp, store } from './store'

/**
 * What follows an accident or a job well done: a big accident (or the same medium one again) gets
 * the player called to the 실장's office; from the third big one a 시말서 is due as well. An
 * emergency fixed in half its time brings the 팀장 to the desk. Scenes wait for a quiet moment
 * (not during an emergency, a visit, an exam or at home) and are remembered in the save.
 */

/** A scene waiting to be played. */
export type Call =
  | { type: 'scold'; kind: ScoldKind; target: string; again: boolean; letter: boolean }
  | { type: 'praise'; work: string; minutes: number }
  | { type: 'event'; id: string }
  /** 마도진's affinity reached 0: the player is sent to the subsidiary (블랙기업 루트). */
  | { type: 'transfer' }
  /**
   * A cutscene from data/cutscenes (`arg` goes to its builder); it then stays in the album.
   * `home`: an evening scene (a team dinner), played once the player is home instead of at work.
   */
  | { type: 'cut'; id: string; arg?: string; home?: boolean }

/** A finished 시말서. */
export interface LetterRecord {
  day: number
  at: string
  kind: AccidentKind
  target: string
  text: Record<LetterFieldId, string>
}

/** The 시말서 form on screen (the clock stops while it is open). */
export const letter = reactive({
  open: false,
  text: { what: '', why: '', fix: '', prevent: '' } as Record<LetterFieldId, string>,
})

const isScoldKind = (kind: AccidentKind): kind is ScoldKind => kind in scoldTexts

/** Nothing else is on screen or going on: a scene can start. */
export function quietMoment(): boolean {
  return (
    !store.title &&
    store.introSeen &&
    !store.paused &&
    !store.visit &&
    !store.banner &&
    !store.examOpen &&
    !store.bookOpen &&
    !store.incident &&
    !store.calendar.weekend &&
    !store.home.at &&
    store.view !== 'home' &&
    !stage.scene &&
    !letter.open &&
    !ending.open &&
    golden.phase === 'idle'
  )
}

/** The same quiet, at home in the evening (for evening scenes: a team dinner on the way home). */
export function quietAtHome(): boolean {
  return (
    !store.title &&
    store.introSeen &&
    !store.paused &&
    !store.visit &&
    !store.banner &&
    !store.examOpen &&
    !store.bookOpen &&
    !store.incident &&
    store.view === 'home' &&
    !stage.scene &&
    !letter.open &&
    !ending.open
  )
}

/** Whether this call can play now: evening scenes at home, everything else at work. */
const canPlay = (call: Call) =>
  call.type === 'cut' && call.home ? quietAtHome() : quietMoment() && !(isBond(call) && bondTooSoon())

/** Two people getting closer on the same morning must not come one right after the other. */
export const BOND_GAP_MINUTES = 150
const isBond = (call: Call) => call.type === 'cut' && call.id.startsWith('bond-')
const nowAt = () => store.career.day * 1440 + store.clock
const bondTooSoon = () => {
  const last = store.discipline.bondAt ?? null
  return last !== null && nowAt() - last < BOND_GAP_MINUTES
}

/** A 시말서 is waiting to be handed in. */
export const letterWaiting = () => !!store.discipline.letterDue

/** The 시말서 was asked for on an earlier day (saves from before the day was kept count as late). */
export function letterOverdue(): boolean {
  const due = store.discipline.letterDue
  return !!due && (due.day ?? 0) < store.career.day
}

let draftFor = ''

/** Open the 시말서 form if one is due (what was written before is kept). */
export function openLetterIfDue() {
  const due = store.discipline.letterDue
  if (!due || letter.open) return
  const key = `${due.kind}:${due.target}:${due.day ?? 0}`
  if (draftFor !== key) letter.text = { what: '', why: '', fix: '', prevent: '' }
  draftFor = key
  letter.open = true
}

/** Put the form away to fix things first (only while it isn't late). */
export function closeLetter(): boolean {
  if (letterOverdue()) return false
  letter.open = false
  return true
}

/** Leaving with a 시말서 still due: the 실장 wants it first. Returns whether leaving was stopped. */
export function letterBlocksLeaving(): boolean {
  if (!letterWaiting()) return false
  say('devil', '시말서는 내고 퇴근해.')
  openLetterIfDue()
  return true
}

/** The sections still too short to hand in. */
export const shortFields = () =>
  letterFields.filter((f) => letter.text[f.id].trim().length < LETTER_MIN).map((f) => f.id)

/** Hand in the 시말서: it goes in the record and costs points in this quarter's review. */
export function submitLetter(): boolean {
  const due = store.discipline.letterDue
  if (!due || shortFields().length) return false
  const text = { ...letter.text }
  for (const k of Object.keys(text) as LetterFieldId[]) text[k] = text[k].trim()
  store.discipline.letters.push({
    day: store.career.day,
    at: `Day ${store.career.day} ${stamp()}`,
    kind: due.kind,
    target: due.target,
    text,
  })
  store.review.quarter.letters = (store.review.quarter.letters ?? 0) + 1
  store.discipline.letterDue = null
  draftFor = ''
  letter.open = false
  say('devil', '시말서 받았다. 쓴 대로 하는지 지켜볼 거야. 이번 분기 평가에 반영된다.')
  return true
}

/**
 * After a scold scene: the 실장's mood and the time it took. A 시말서 is asked for by the end of the
 * day, not on the spot, so the player can first bring back what broke (and write what they did).
 */
function afterScold(call: Extract<Call, { type: 'scold' }>, result: SceneResult) {
  store.discipline.scolds += 1
  adjustAffinity('devil', scoldEffect(result.picked, call.again))
  store.clock = Math.min(balance.lastMinute, store.clock + 20)
  if (call.letter) {
    store.discipline.letterDue = { kind: call.kind, target: call.target, day: store.career.day }
  }
}

/** Play the next waiting scene if this is a quiet moment. Returns whether one was played. */
export async function playNextCall(opts?: Parameters<typeof playScene>[1]): Promise<boolean> {
  // What just happened (praise, a scolding) comes before a chat in the pantry.
  const now = store.discipline.queue.findIndex((c) => !isBond(c) && canPlay(c))
  const at = now >= 0 ? now : store.discipline.queue.findIndex(canPlay)
  if (at < 0) return false
  const [call] = store.discipline.queue.splice(at, 1)
  if (!call) return false
  if (call.type === 'scold') {
    const result = await playScene(scoldScene(call.kind, call.target, call), opts)
    afterScold(call, result)
  } else if (call.type === 'praise') {
    await playScene(praiseScene(call.work, call.minutes), opts)
    store.discipline.praised = (store.discipline.praised ?? 0) + 1
    adjustAffinity('angel', PRAISE_EFFECT)
  } else if (call.type === 'cut') {
    if (isBond(call)) store.discipline.bondAt = nowAt()
    const make = cutsceneById[call.id]
    if (make) {
      const result = await playScene(make(call.arg), opts)
      recordScene(call.id, store.career.day, store.career.rank)
      afterCut[call.id]?.(result)
    }
  } else if (call.type === 'transfer') {
    await playScene(transferScene(store.profile.name), opts)
    recordScene('black-transfer', store.career.day, store.career.rank)
    transferToSubsidiary()
  } else {
    const ev = companyEventById[call.id]
    if (ev) {
      await playScene(ev.scene, opts)
      recordScene(ev.scene.id, store.career.day, store.career.rank)
      applyEvent(call.id)
    }
  }
  return true
}

/** Big accidents so far (the one just reported included). */
const bigAccidents = () => store.accidents.log.filter((r) => accidentDefs[r.kind].weight === 'big').length

export function installDisciplineRules() {
  on('accident.happened', ({ kind, target, weight, count }) => {
    if (!isScoldKind(kind) || weight === 'small') return
    // A medium one is a quiet word the first time; the office the second.
    if (weight === 'medium' && count < 2) return
    const letter = weight === 'big' && bigAccidents() >= LETTER_FROM
    store.discipline.queue.push({ type: 'scold', kind, target, again: count >= 2, letter })
  })

  on('incident.started', ({ incidentId }) => {
    store.discipline.incidentAt = { id: incidentId, at: store.clock }
  })
  on('incident.resolved', ({ incidentId }) => {
    const start = store.discipline.incidentAt
    store.discipline.incidentAt = null
    const def = incidentById[incidentId]
    if (!def || start?.id !== incidentId) return
    const minutes = Math.max(1, store.clock - start.at)
    if (minutes > def.limitMinutes / 2) return
    store.discipline.queue.push({ type: 'praise', work: missionById[def.missionId]?.title ?? '장애', minutes })
  })
  on('incident.failed', () => {
    store.discipline.incidentAt = null
  })
}

/** In the running game: play waiting scenes when things calm down, and open a 시말서 left from an earlier day. */
export function setupDiscipline() {
  let busy = false
  const tryNext = async () => {
    if (busy) return
    busy = true
    try {
      // A moment for the messenger lines to land before the call.
      await new Promise((r) => setTimeout(r, 1500))
      while (await playNextCall());
      if (quietMoment() && letterOverdue()) openLetterIfDue()
    } finally {
      busy = false
    }
  }
  watch(
    () => [store.discipline.queue.filter(canPlay).length, letterOverdue(), quietMoment(), quietAtHome()] as const,
    ([n, late, quiet, home]) => {
      if ((quiet && (n || late)) || (home && n)) void tryNext()
    },
    { immediate: true },
  )
}
