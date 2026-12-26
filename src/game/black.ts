import { effort } from '../missions/effort'
import { missionById } from '../missions'
import { balance } from '../config/balance'
import { bossByMission, halfBossFor } from '../data/bosses'
import { blackTexts, returnScene, returnTexts, HELL } from '../data/black'
import { paths } from '../data/paths'
import { rankById, ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { on } from './events'
import { cannotEnter, enterPath, onPath, returnToCto } from './path'
import { adjustAffinity, note, say, stamp, store } from './store'
import { watch } from 'vue'
import { blackLeadTexts, cast } from '../data/blackCast'
import {
  allTraining,
  blackExtra,
  blackPool,
  blackReview,
  blackTrack,
  blackTrackUpTo,
  movedDown,
  rankTrack,
  swapPairs,
  withReview,
  workBefore,
} from '../data/campaign'
import { deal, DEALS } from '../missions/black/deal'
import { recordScene } from './gallery'
import { playScene } from './scene'
import type { PlayOptions } from './scene'

/**
 * 블랙기업 루트: how a slot gets there, and what is harder once it is.
 *
 * - The new-game mode puts a slot on it from the first morning as a 경력직 (`startBlack`): 미들 from
 *   Day 1, without the 기초 교육 and the intern and junior work. The basics stay in the 기록실 (optional).
 * - On the CTO path, 마도진's affinity at `balance.black.warnAt` or below brings one warning
 *   (한결, and the rumour from a coworker); at 0 the transfer scene is queued, and after it the
 *   slot is on the path for good (`transferToSubsidiary`).
 * - On the path: lower pay, the day ends later, the PC wears you down faster, emergencies come
 *   closer together; handed-out work gets the black variant (blackVariant.ts), the path has its
 *   own work (src/missions/black) and ends at 블랙기업 CTO (ending.ts).
 * - The way back (G-9e): from `balance.black.exitRank`, once that rank's black work is done, the
 *   interview work `black-exit-interview` comes; after it 본사 makes an offer (portal), and taking
 *   it puts the slot back on the CTO path for good (`returnToHq`).
 */

const B = () => balance.black

export const onBlack = () => onPath('black')

/** When the working day ends: later at the subsidiary. */
export const workEnd = () => (onBlack() ? B().workEnd : balance.workEnd)

/** How fast work at the PC wears the player down (1 = normal). */
export const fatigueRate = () => (onBlack() ? B().fatigueRate : 1)

/** Days between emergencies. */
export const incidentGapDays = () => (onBlack() ? B().incidentGapDays : balance.incidents.gapDays)

// ── Deadlines (블랙 변형: 제한 시간) ──

/** Now, counted in minutes from Day 0 (so a deadline survives the night). */
export const nowAbs = () => store.career.day * 1440 + store.clock

/**
 * A mission handed out at the subsidiary has a deadline by its size (`steps`, without the handover):
 * `limitMinutes`, or days for the long ones. Elsewhere there is none.
 */
export function startDeadline(steps: number) {
  const limit = steps >= B().longSteps ? Math.floor(steps / B().stepsPerDay) * 1440 : B().limitMinutes
  store.work.deadline = store.work.black ? nowAbs() + limit : null
  store.work.late = false
}

/** Today's work is not due before tomorrow: going home with it open is fine. */
export const dueLater = () => (store.work.deadline ?? 0) >= (store.career.day + 1) * 1440

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** "13:20까지", "내일 10:00까지", "마감 지남" for the ticket; null without a deadline. */
export function dueText(): { text: string; late: boolean } | null {
  const due = store.work.deadline
  if (due === null || due === undefined || store.work.completed) return null
  if (store.work.late) return { text: '마감 지남', late: true }
  const day = Math.floor(due / 1440)
  const when = day === store.career.day ? '' : day === store.career.day + 1 ? '내일 ' : `Day ${day} `
  return { text: `${when}${hhmm(due % 1440)}까지`, late: false }
}

/** From CTO on, the player outranks 마도진: he speaks politely (as in the CTO work's own lines). */
const asCto = () => store.career.rank === 'cto'

/** The deadline passed with the work still open: 마도진 notices, once per mission. */
export function checkDeadline() {
  const due = store.work.deadline
  if (
    due === null ||
    due === undefined ||
    store.work.late ||
    !store.work.current ||
    store.work.completed ||
    nowAbs() < due
  )
    return
  store.work.late = true
  say(
    'devil',
    asCto()
      ? 'CTO님, 마감 지났습니다. 끝나시면 알려 주십쇼.'
      : '마감 지났어. 여기선 마감이 곧 평가야. 끝내고 바로 보고해.',
  )
  adjustAffinity('devil', -B().latePenalty)
}

/** What 마도진 adds when the subsidiary hands out work: the deadline and the extra step (null elsewhere). */
export function blackAssignLine(missionId: string): string | null {
  if (!store.work.black || store.work.current !== missionId) return null
  const due = dueText()
  const by = due ? `${due.text} ${asCto() ? '끝내 주십쇼.' : '끝내.'} ` : ''
  // Its own long work has no handover step (game/work.ts asHandedOut).
  if (/^(black|boss|hell)-/.test(missionId) && store.work.done.length >= B().longSteps) return by.trim() || null
  return `${by}끝나면 ~/handover/${missionId}.md 인수인계 문서도 ${asCto() ? '채워서 체크해 두십쇼. 전임자가 하다 말았습니다.' : '채워서 체크해 둬. 전임자가 하다 말았어.'}`
}

// ── 한결's hints: once a day there ──

/** Why 한결 cannot give another hint today, or null if she can (`step`: the next part of today's is fine). */
export function hintRefused(step: string, more: boolean): string | null {
  if (!onBlack() || store.black.hintDay !== store.career.day || (more && store.black.hintFor === step)) return null
  return '오늘은 제가 더 도와드리기 어려워요… 실장님이 자회사 일엔 하루 한 번만 거들라고 하셔서요. 위키랑 레퍼런스 책을 같이 봐요.'
}

/** A hint was given (counts toward today's one on the black path). */
export function hintGiven(step: string) {
  if (!onBlack()) return
  store.black.hintDay = store.career.day
  store.black.hintFor = step
}

/** A salary as the subsidiary pays it (rounded to 10,000 won). */
export const blackPay = (salary: number) => Math.round((salary * B().salaryRate) / 10_000) * 10_000

/** The lowest salary of a rank on this slot's path. */
export const rankFloor = (rank: keyof typeof rankById) =>
  onBlack() ? blackPay(rankById[rank].salary) : rankById[rank].salary

/** First words, as written (not passed through that person's voice again). */
function greet(from: 'angel' | 'devil', text: string) {
  store.messages.push({ from, time: stamp(), text })
}

const DEAL_KEY = 'merge-conflict-hell-deal'
const USUAL_DEAL_KEY = 'merge-conflict-deal'

/** The deal after the last one kept under `key` in this browser (`start` when there is none), kept in turn. */
function nextDeal(key: string, start: number): number {
  try {
    const last = Number.parseInt(localStorage.getItem(key) ?? '', 10)
    const n = (Number.isNaN(last) ? start : last + 1) % DEALS
    localStorage.setItem(key, String(n))
    return n
  } catch {
    // No storage in this browser.
    return start
  }
}

/**
 * 판마다 다른 문제: which numbers this slot's work is dealt with (missions/black/deal.ts). The next one
 * after the last game at the subsidiary in this browser, so that playing again is not from memory.
 */
function dealNext() {
  store.black.deal = nextDeal(DEAL_KEY, 0)
}

/**
 * The same for a new game at 본사 (the lead's building jobs so far). The first one is any deal:
 * a player from before this has seen the first numbers. The slot keeps it for good, a transfer included, since
 * the job in hand was laid out with it.
 */
export function dealUsual(random: () => number = Math.random) {
  store.black.deal = nextDeal(USUAL_DEAL_KEY, Math.floor(random() * DEALS))
  store.black.dealt = true
}

const HELD_KEY = 'merge-conflict-held'

/** Which work this browser's games were given or not, kept under `key`: how many times each. */
function readTimes(key: string): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, number> | null) ?? {}
  } catch {
    // Nothing kept, or not readable: every job counts as new.
    return {}
  }
}

function keepTimes(key: string, times: Record<string, number>) {
  try {
    localStorage.setItem(key, JSON.stringify(times))
  } catch {
    // Not kept: the next game draws without knowing.
  }
}

/**
 * 판마다 섞기 for a new game at 본사: of each pair in `swapPairs`, the one this browser's games were held back
 * more often is given now, so two games in a row see both.
 */
export function holdUsual(random: () => number = Math.random) {
  const times = readTimes(HELD_KEY)
  store.black.held = Object.values(swapPairs)
    .flat()
    .map(([a, b]) => {
      const more = (times[a] ?? 0) - (times[b] ?? 0)
      return more > 0 || (more === 0 && random() < 0.5) ? b : a
    })
  for (const id of store.black.held) times[id] = (times[id] ?? 0) + 1
  keepTimes(HELD_KEY, times)
}

/** Work of the usual career this game does not hand out: nothing waits for it. */
export const heldBack = (id: string) => !onBlack() && !!store.black?.held?.includes(id)

const DRAWN_KEY = 'merge-conflict-hell-drawn'

/**
 * 판마다 다른 업무 (2026-12-24 사용자 결정): of all the jobs a rank has here, this slot is given as many as
 * before the 하드 100. Those the games in this browser were given least are picked first, so a few games see them all.
 */
export function drawWork(random: () => number = Math.random) {
  const times = readTimes(DRAWN_KEY)
  const drawn: Partial<Record<RankId, string[]>> = {}
  for (const { id: rank } of ranks) {
    const count = blackTrack[rank]?.length
    if (!count || !blackExtra[rank]) continue
    drawn[rank] = blackPool(rank)
      .map((id) => ({ id, key: (times[id] ?? 0) + random() }))
      .sort((a, b) => a.key - b.key)
      .slice(0, count)
      .map((x) => x.id)
    for (const id of drawn[rank]) times[id] = (times[id] ?? 0) + 1
    // The rank begins with the easier ones (난이도 흐름, 2026-12-24 사용자 결정).
    drawn[rank].sort((a, b) => effort(missionById[a]!) - effort(missionById[b]!))
  }
  store.black.drawn = drawn
  keepTimes(DRAWN_KEY, times)
}

/** The subsidiary's own work this slot is given at a rank (a save from before the draw: the first list). */
export const ownWork = (rank: RankId): string[] => store.black?.drawn?.[rank] ?? blackTrack[rank] ?? []

/** Work this slot was not given, up to its rank: it can be taken in the 기록실. */
export const undrawnWork = (id: string) =>
  onBlack()
    ? !blackWork('cto').includes(id) &&
      (blackTrackUpTo(store.career.rank, B().startRank, blackPool).includes(id) || missedHalfBoss(id))
    : heldBack(id) && ranks.slice(0, rankIndex(store.career.rank) + 1).some((r) => rankTrack[r.id]?.includes(id))

/** A 중간 보스 of a rank this slot had passed before there was one: it can still be fought in the 기록실. */
const missedHalfBoss = (id: string) => {
  const boss = bossByMission[id]
  return !!boss?.half && !store.records[id] && rankIndex(boss.rank) < rankIndex(store.career.rank)
}

/** Pay cut and the first words, once the slot is on the path. */
function arrive(how: 'start' | 'transfer') {
  cast.black = true
  if (!store.black.dealt) dealNext()
  drawWork()
  store.wallet.salary = blackPay(store.wallet.salary)
  note('devil', `${HELL} 소속 · 연봉 ${Math.round(store.wallet.salary / 10_000).toLocaleString('ko-KR')}만 원`)
  if (how === 'transfer') {
    store.affinity.devil = B().afterTransfer
    greet('devil', blackTexts.transferDevil)
    greet('angel', blackLeadTexts.transfer)
  } else {
    greet('devil', blackTexts.startDevil)
    greet('angel', blackLeadTexts.start)
  }
}

/** This slot started as a 경력직 (it stays one back at 본사): no 기초 교육, no intern or junior work. */
export const careerHire = () => !!store.black?.career

/** A 기초 교육 this slot can take in the 기록실 whenever it likes, never handed out. */
export const optionalTraining = (id: string) => careerHire() && allTraining.includes(id)

/** What this slot may take in the 기록실 without having been given it. */
export const optionalWork = (id: string) => optionalTraining(id) || undrawnWork(id)

/** Work from before a 경력직 slot's rank, which it never gets: what waits for that work need not wait here. */
export const skippedByCareer = (id: string) =>
  careerHire() && (optionalTraining(id) || workBefore(B().startRank).includes(id))

/**
 * Work this slot is never handed: what waits for it (an emergency) need not wait. At the subsidiary
 * that is also the usual career's work from 미들 up, but for the few review jobs.
 */
export const neverGiven = (id: string) =>
  skippedByCareer(id) ||
  heldBack(id) ||
  (onBlack() &&
    Object.keys(blackReview).some(
      (r) => rankTrack[r as RankId]!.includes(id) && !blackReview[r as RankId]!.includes(id),
    ))

/** A rank's work in the order it is handed out here: at the subsidiary its own, with some review. */
export function trackOf(rank: RankId): string[] {
  const usual = [...(movedDown[rank] ?? []), ...(rankTrack[rank] ?? [])].filter((id) => !heldBack(id))
  if (!onBlack()) return usual
  const review = blackReview[rank]
  if (!review) return [...blackWork(rank), ...usual]
  const own = ownWork(rank)
  const track = withReview(own, review)
  // The 중간 보스 waits half way: not part of the draw, and nothing for a save already past this rank.
  const half = halfBossFor(rank)
  if (half) track.splice(track.indexOf(own[Math.ceil(own.length / 2) - 1]!) + 1, 0, half.missionId)
  return [...blackWork(rank).filter((id) => !own.includes(id)), ...track]
}

/** The black-only work this slot is given up to `rank`. */
export const blackWork = (rank: RankId) => blackTrackUpTo(rank, careerHire() ? B().startRank : 'intern', ownWork)

/** A new game in 블랙기업 mode: the slot is on the path from Day 1, as a 경력직 미들. */
export function startBlack(): boolean {
  if (!enterPath('black', 'start')) return false
  store.black.career = true
  store.career.rank = B().startRank
  store.wallet.salary = rankById[B().startRank].salary
  // The access requests are part of the training it skips.
  store.flags.dbAccess = true
  arrive('start')
  return true
}

/** After the transfer scene: the slot moves to the subsidiary, for good. */
export function transferToSubsidiary(): boolean {
  store.black.transfer = false
  if (!enterPath('black', 'transfer')) return false
  arrive('transfer')
  return true
}

/** Whether 마도진's affinity can still send this slot away (CTO path, path open). */
const canBeSent = () => paths.black.playable && !cannotEnter('black')

export function installBlackRules() {
  on('clock.tick', checkDeadline)
  // The subsidiary's people are on whenever the slot is on the path (a loaded save included).
  watch(onBlack, (black) => (cast.black = black), { immediate: true, flush: 'sync' })
  watch(
    () => store.black?.deal ?? 0,
    (n) => (deal.now = n),
    { immediate: true, flush: 'sync' },
  )

  on('affinity.changed', ({ boss }) => {
    if (boss !== 'devil' || !canBeSent()) return
    const a = store.affinity.devil
    if (a <= B().warnAt && !store.black.warned) {
      store.black.warned = true
      say('angel', blackTexts.warnAngel)
      say('park', blackTexts.warnRumor)
    }
    if (a <= 0 && !store.black.transfer) {
      store.black.transfer = true
      store.discipline.queue.push({ type: 'transfer' })
    }
  })
}

// ── 본사로 돌아가는 길 (G-9e) ──

export const EXIT_MISSION = 'black-exit-interview'

const rankIndex = (id: string) => ranks.findIndex((r) => r.id === id)

/** The interview work is due: on the path, at the exit rank or above, with the black work so far done. */
export function exitInterviewDue(): boolean {
  if (!onBlack() || store.records[EXIT_MISSION]) return false
  if (rankIndex(store.career.rank) < rankIndex(B().exitRank) || store.career.rank === 'cto') return false
  return blackWork(store.career.rank).every((id) => store.records[id])
}

/** Why 본사's offer cannot be talked about today, or null if it can. */
export function returnBlocker(): string | null {
  if (!onBlack()) return '지옥회사 루트에서만 있어요.'
  if (!store.records[EXIT_MISSION]) return '이직 면접 업무를 먼저 끝내요.'
  if (store.career.rank === 'cto') return 'CTO 가 된 뒤에는 옮기지 않아요.'
  const stay = store.black.stayDay ?? null
  if (stay !== null && store.career.day - stay < B().offerAgainDays)
    return `얼마 전 남기로 했어요. Day ${stay + B().offerAgainDays}부터 다시 이야기할 수 있어요.`
  return null
}

/** Back to 본사: the CTO path again, 본사 pay for the rank, the subsidiary's people gone. */
export function returnToHq(): boolean {
  if (returnBlocker() || !returnToCto()) return false
  store.wallet.salary = Math.max(
    Math.round(store.wallet.salary / B().salaryRate / 10_000) * 10_000,
    rankById[store.career.rank].salary,
  )
  note('angel', `본사 데이터플랫폼팀 · 연봉 ${Math.round(store.wallet.salary / 10_000).toLocaleString('ko-KR')}만 원`)
  store.affinity.devil = B().afterReturn
  store.work.deadline = null
  store.work.late = false
  store.work.black = false
  say('devil', returnTexts.devil)
  say('angel', returnTexts.welcome)
  return true
}

/** The talk with 본사 HR: going back (asked twice) or staying (asked again some days later). */
export async function askToReturn(opts: PlayOptions = {}): Promise<boolean> {
  if (returnBlocker()) return false
  const r = await playScene(returnScene(store.profile.name), opts)
  recordScene('black-return', store.career.day, store.career.rank)
  if (r.picked.includes('confirm')) return returnToHq()
  store.black.stayDay = store.career.day
  if (r.picked.includes('stay')) greet('angel', returnTexts.stayAngel)
  return false
}
