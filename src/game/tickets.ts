import { bosses } from '../data/messages'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { missionById } from '../missions'
import { isTraining } from '../missions/onboarding'
import { closeTicket, everIn, openTicket, setKeyRule } from '../tickets/tracker'
import { on } from './events'
import { onPath } from './path'
import { say, store } from './store'
import { mainWorkspace } from './workspaces'

/**
 * 이슈 트래커 (docs/GAPS_PLAN.md G-2d): every job handed out at work is also a ticket on the team's
 * board (tickets/tracker.ts, on the work PC's disk). The game opens it when the job is assigned and
 * the 팀장 closes it (완료) when the job is done. From 주니어 on, commits carry the ticket key (the PR
 * review checks it) and a finished job's ticket should have been moved to 리뷰 first; when it was not,
 * 최유나 says so once (the work still counts).
 */

const rankIndex = (id: RankId) => ranks.findIndex((r) => r.id === id)
export const keyRuleOn = () => rankIndex(store.career.rank) >= rankIndex('junior')

/** Jobs only: the 입사 교육 have their own practice ticket, and the founder has no team board. */
const tracked = (missionId: string) => !isTraining(missionId) && !onPath('founder') && !!missionById[missionId]

export async function ticketAssigned(missionId: string) {
  const disk = mainWorkspace.disk
  await setKeyRule(disk, keyRuleOn())
  if (!tracked(missionId)) return
  const def = missionById[missionId]!
  await openTicket(disk, {
    missionId,
    title: def.title,
    reporter: bosses[def.from].name,
    priority: def.from === 'devil' ? '높음' : '보통',
  })
}

let remindedReview = false

export async function ticketCompleted(missionId: string) {
  if (!tracked(missionId)) return
  const before = await closeTicket(mainWorkspace.disk, missionId)
  if (!before || !keyRuleOn() || everIn(before, 'review') || remindedReview) return
  remindedReview = true
  say(
    'yuna',
    `${before.key} 가 리뷰를 거치지 않고 완료됐습니다. 다음부터는 다 하면 이슈 트래커에서 리뷰로 옮기세요. ticket move ${before.key} 리뷰.`,
  )
}

/**
 * One change to the board at a time: several jobs can be handed out in the same moment (a morning's
 * queue), and parallel writes to the same file would race (and race on making its folder). A failed
 * write never breaks the day: the board is a view of the work, not the work.
 */
let queue: Promise<void> = Promise.resolve()
const later = (job: () => Promise<void>) => {
  queue = queue.then(job).catch(() => {})
  return queue
}

/** Wait for the board to catch up (tests). */
export const ticketsSettled = () => queue

export function installTicketRules() {
  on('mission.assigned', ({ missionId }) => void later(() => ticketAssigned(missionId)))
  on('mission.completed', ({ missionId }) => void later(() => ticketCompleted(missionId)))
}
