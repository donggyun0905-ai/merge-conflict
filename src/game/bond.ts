import { computed } from 'vue'
import { balance } from '../config/balance'
import { coworkerIds, farewells, helpRequestById, helpRequests, isCoworker, stackExpert } from '../data/bond'
import type { CoworkerId } from '../data/bond'
import { Rand, hashSeed } from '../data/daily/rand'
import { hardById } from '../data/hard'
import { expertFor, roomName } from '../data/staff'
import { missionById } from '../missions'
import { isTraining } from '../missions/onboarding'
import { emit, on } from './events'
import { activeHard } from './hard'
import { nextHint, stuckOn } from './help'
import { missionStacks } from './mastery'
import { awayAllDay } from './officeLife'
import { voiceOf } from '../data/voices'
import { note, say, sayMine, stamp, store, voiced } from './store'

/**
 * 동료 호감도 (0 ~ 100 for each colleague; the two bosses keep their own affinity).
 * Grows: work done in their field (missions, daily problems, hard work), team dinners and company
 * events, answering their questions in the messenger, chatting.
 * Gives: a second, deeper hint from the expert; one tip on hard work; a line in the ending; the
 * people gallery remembers the best it got.
 */

const B = balance.bond

export const bondOf = (id: CoworkerId): number => Math.round(store.bond.level[id] ?? B.start)

/** Change one colleague's bond (kept within 0 ~ 100). `tell`: say so in their room. Returns the change. */
export function addBond(id: CoworkerId, delta: number, tell = true): number {
  const before = store.bond.level[id] ?? B.start
  // At 100 it stays: nothing takes it down again (8-1).
  if (delta < 0 && before >= 100) return 0
  const after = Math.min(100, Math.max(0, before + delta))
  store.bond.level[id] = after
  const moved = after - before
  if (moved && tell) note(id, `${roomName(id)} 호감도 ${moved > 0 ? '+' : '−'}${Math.abs(Math.round(moved * 10) / 10)}`)
  if (moved) emit('bond.changed', { id, before, after })
  return moved
}

/** The player's own team (서비스개발팀), for a team dinner. */
export const SERVICE_TEAM: CoworkerId[] = ['park', 'seojun']

/** Everyone together (dinners, company events). */
export function addBondAll(delta: number, ids: readonly CoworkerId[] = coworkerIds) {
  for (const id of ids) addBond(id, delta, false)
}

/** Bond for a finished mission: a 기초 교육 counts less (its teacher is the field's expert). */
const missionBond = (missionId: string) => (isTraining(missionId) ? B.training : B.mission)

/** The colleague who knows a mission's field best (the one the messenger sends you to). */
export function expertOfMission(missionId: string): CoworkerId | null {
  const def = missionById[missionId]
  if (!def) return null
  const e = expertFor(def.skill).id
  if (isCoworker(e)) return e
  const [stack] = missionStacks(def)
  return stack ? stackExpert[stack] : null
}

/** Everyone, closest first (the address book and the ending). */
export const bondList = computed(() =>
  coworkerIds.map((id) => ({ id, value: bondOf(id) })).sort((a, b) => b.value - a.value),
)

/** Saves from before 동료 호감도: count the missions already finished, as if it had been there. */
export function seedBond() {
  if (store.bond.seeded) return
  store.bond.seeded = true
  for (const id of Object.keys(store.records)) {
    const who = expertOfMission(id)
    if (who) addBond(who, missionBond(id), false)
  }
}

// ── 도움 요청: a colleague asks a quick question in the messenger ──

/** The question waiting in a colleague's room (only today's). */
export const openRequest = computed(() => {
  const ask = store.bond.ask
  if (!ask || ask.day !== store.career.day) return null
  return helpRequestById[ask.id] ?? null
})

/** Maybe a colleague asks for help this morning (the same day always gives the same answer). */
export function maybeAskForHelp(day: number) {
  if (day < B.helpFromDay) return
  const rnd = new Rand(hashSeed(`bond:${store.daily.salt}:${day}`))
  if (rnd.next() >= B.helpChance) return
  // Only someone who came in today asks (7-3: 외근 · 휴가 days send nothing).
  const left = helpRequests.filter((r) => !store.bond.asked.includes(r.id) && !awayAllDay(r.from, day))
  if (!left.length) return
  const r = left[rnd.int(0, left.length - 1)]!
  store.bond.ask = { id: r.id, day }
  // Arrives with the morning (no reading time taken: the player has not opened it yet).
  store.messages.push({ from: r.from, time: stamp(), text: voiced(r.from, r.ask) })
}

/** The player picks an answer to the open question. */
export async function answerRequest(choice: number): Promise<boolean> {
  const r = openRequest.value
  if (!r || store.typing) return false
  store.bond.ask = null
  store.bond.asked.push(r.id)
  sayMine(r.from, r.choices[choice] ?? '')
  store.typing = r.from
  await new Promise((done) => setTimeout(done, 700))
  store.typing = null
  const right = choice === r.answer
  say(r.from, right ? r.thanks : r.wrong)
  addBond(r.from, right ? B.helpRight : B.helpWrong)
  return true
}

// ── What a good bond gives ──

/**
 * The expert's answer about the step you are stuck on. Past `deepHintAt` they add the first command
 * they would type (from the model answer's matching part).
 */
export function expertHint(id: CoworkerId): string | null {
  const at = stuckOn.value
  if (!at) return null
  const v = voiceOf(id)
  const base = v.hint(nextHint() ?? at.step.hint)
  if (bondOf(id) < B.deepHintAt) return base
  const sol = at.mission.solution
  const part = sol[Math.min(sol.length - 1, Math.floor((at.index * sol.length) / at.mission.steps.length))]
  const first = part?.commands?.[0] ?? part?.sql?.[0]?.replace(/\s+/g, ' ').trim()
  if (!part) return base
  return `${base} ${first ? v.tip(first) : v.look(part.title)} ${v.secret}`
}

/** The colleague who can give one tip on the hard work you are on, if they like you enough. */
export const hardHelper = computed<CoworkerId | null>(() => {
  const m = activeHard.value
  if (!m || store.bond.hardHelped.includes(m.id)) return null
  const who = stackExpert[m.stack]
  return bondOf(who) >= B.hardHelpAt ? who : null
})

/** One tip on the first unfinished step of the hard work (once per mission). */
export function hardTip(): string | null {
  const m = activeHard.value
  const who = hardHelper.value
  if (!m || !who) return null
  const i = m.steps.findIndex((_, k) => !store.hard.done[k])
  const step = m.steps[i]
  const first = step?.solve[0]
  if (!step || !first) return null
  store.bond.hardHelped.push(m.id)
  const how =
    'sh' in first
      ? `\`${first.sh}\` 부터 해 보세요`
      : 'sql' in first
        ? `\`${first.sql.replace(/\s+/g, ' ').trim()}\` 부터 돌려 보세요`
        : `${first.edit.file} 파일에서 \`${first.edit.find}\` 부분을 보세요`
  return voiceOf(who).hard(step.label, how)
}

/** Colleagues close enough to say goodbye in the ending, closest first. */
export function farewellsForEnding(): { id: CoworkerId; name: string; text: string }[] {
  return bondList.value
    .filter((b) => b.value >= B.farewellAt)
    .slice(0, B.farewellMax)
    .map((b) => ({ id: b.id, name: roomName(b.id), text: farewells[b.id] }))
}

export function installBondRules() {
  on('mission.completed', ({ missionId }) => {
    seedBond()
    const who = expertOfMission(missionId)
    if (who) addBond(who, missionBond(missionId))
  })
  on('daily.solved', ({ stack }) => addBond(stackExpert[stack], B.daily, false))
  on('shop.bought', ({ itemId }) => {
    if (itemId === 'dinner-team') addBondAll(B.dinnerTeam, SERVICE_TEAM)
    if (itemId === 'dinner-all') addBondAll(B.dinnerAll)
  })
  on('hard.cleared', ({ id }) => {
    const m = hardById[id]
    if (m) addBond(stackExpert[m.stack], B.hardCleared)
  })
  on('day.started', ({ day }) => {
    seedBond()
    store.bond.today = { day, talked: [] }
    maybeAskForHelp(day)
  })
}

/** Chatting (fixed topics or own words): a little, once a day per colleague. */
export function chatted(id: string, own: boolean) {
  if (!isCoworker(id)) return
  if (store.bond.today.day !== store.career.day) store.bond.today = { day: store.career.day, talked: [] }
  const key = `${id}:${own ? 'own' : 'topic'}`
  if (store.bond.today.talked.includes(key)) return
  store.bond.today.talked.push(key)
  // Own words (the AI chat) are written by the player; the fixed topics are small talk (1-1).
  if (own) addBond(id, B.aiChat, false)
  else addCasualBond(id, B.chat)
}

/** Today's 점심 · 카페 · 탕비실 record (started again on a new day; older saves start it empty). */
export function breaksToday() {
  const b = store.breaks
  if (!b || b.day !== store.career.day)
    store.breaks = { day: store.career.day, lunch: false, pantry: 0, met: false, casual: 0 }
  return store.breaks
}

/**
 * 호감도 from café · lunch · pantry · small talk: all of them together give at most
 * `balance.bond.casualPerDay` a day (학습 원칙 1-1). Returns what was given.
 */
export function addCasualBond(id: string, amount = 1, tell = false): number {
  if (!isCoworker(id)) return 0
  const today = breaksToday()
  const room = B.casualPerDay - today.casual
  if (room <= 0) return 0
  const moved = addBond(id, Math.min(room, amount), tell)
  if (moved > 0) today.casual += moved
  return moved
}
