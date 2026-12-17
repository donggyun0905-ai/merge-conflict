import { balance } from '../config/balance'
import { planFor } from '../data/campaign'
import { dateOfDay, dayOfDate, dateLabel } from '../data/calendar'
import { readGroupware, saveGroupware, leaveKind } from '../groupware/groupware'
import type { LeaveRequest } from '../groupware/groupware'
import type { Workspace } from '../terminal/workspace'
import { adjustCondition } from './condition'
import { on } from './events'
import { onPath } from './path'
import { post, store } from './store'

/**
 * 연차 · 반차 (docs/GAPS_PLAN.md G-2e): days off asked for on the groupware (or `gw leave`). The 팀장
 * answers when the game next looks: a working day from tomorrow on, not a day with planned work or a
 * quarterly review, and within the quarter's days (a half day counts 0.5). On a whole day off no work
 * is handed out and no emergency comes; on a half day the emergency only comes in the half at work.
 * Either way the body rests (condition). Paid leave: no money changes.
 */

const quarterOf = (day: number) => {
  const d = dateOfDay(day)
  return `${d.year}-${Math.floor((d.month - 1) / 3)}`
}
const amount = (half: LeaveRequest['half']) => (half ? 0.5 : 1)

/** Days off already granted in the quarter of `day`. */
export function usedInQuarter(day: number): number {
  const q = quarterOf(day)
  return Object.entries(store.leave.days)
    .filter(([d]) => quarterOf(Number(d)) === q)
    .reduce((n, [, kind]) => n + (kind === 'full' ? 1 : 0.5), 0)
}

/** Why the 팀장 would say no, or null. */
export function leaveProblem(day: number | null, half: LeaveRequest['half'], today = store.career.day): string | null {
  if (day === null) return '그날은 주말이거나 입사 전이에요. 평일을 골라요.'
  if (day <= today) return '연차는 하루 전까지 신청해요. 내일부터 고를 수 있어요.'
  if (planFor(day).missions.length) return '그날은 정해진 업무가 있는 날이에요. 다른 날로 해요.'
  if (day % balance.review.everyDays === 0) return '그날은 분기 평가 날이에요.'
  if (store.leave.days[day]) return '그날은 이미 쉬기로 했어요.'
  const left = balance.leave.perQuarter - usedInQuarter(day)
  if (left < amount(half)) return `이번 분기 연차를 다 썼어요 (분기마다 ${balance.leave.perQuarter}일).`
  return null
}

/** Answer waiting requests, and drop cancelled days from the save. */
export async function syncLeave(ws: Workspace) {
  const s = await readGroupware(ws.disk)
  if (!s.leave.length) return
  let changed = false
  for (const l of s.leave) {
    const day = dayOfDate(l.date)
    if (l.status === 'cancelled' && day !== null && day > store.career.day && store.leave.days[day]) {
      delete store.leave.days[day]
      continue
    }
    if (l.status !== 'pending') continue
    changed = true
    const problem = leaveProblem(day, l.half)
    if (problem) {
      l.status = 'rejected'
      l.note = `한결 반려: ${problem}`
    } else {
      l.status = 'approved'
      l.note = `한결 승인: ${dateLabel(dateOfDay(day!))} ${leaveKind(l.half)}`
      store.leave.days[day!] = l.half ?? 'full'
      post({ from: 'angel', text: `${dateLabel(dateOfDay(day!))} ${leaveKind(l.half)} 결재했어요. 푹 쉬어요!` })
    }
  }
  if (changed) await saveGroupware(ws.disk, s)
}

export const offToday = (day = store.career.day) => store.leave.days[day] ?? null

/** At work this minute (a half day off is the morning or the afternoon away). */
export function workingNow(minute: number, day = store.career.day): boolean {
  const off = offToday(day)
  if (off === 'full') return false
  if (off === 'am') return minute >= 13 * 60
  if (off === 'pm') return minute < 13 * 60
  return true
}

export function installLeaveRules() {
  on('day.started', ({ day }) => {
    const off = offToday(day)
    if (!off || onPath('founder')) return
    adjustCondition(off === 'full' ? balance.leave.restFull : balance.leave.restHalf)
    post({
      from: 'angel',
      at: '09:00',
      text:
        off === 'full'
          ? '오늘은 연차예요. 새 업무는 없어요. 급한 일은 팀이 볼게요, 푹 쉬어요!'
          : off === 'am'
            ? '오전 반차 잘 쉬었어요? 오후부터 같이 해요.'
            : '오후 반차예요. 오전만 하고 들어가요.',
    })
  })
}
