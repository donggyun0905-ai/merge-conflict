import { balance } from '../config/balance'
import { homeActivities, homeActivityById, statNames } from '../data/home'
import type { HomeActivity, StatId } from '../data/home'
import { sleep } from './career'
import { adjustCondition, decorSleepBonus } from './condition'
import { houseSleepBonus, invite, inviteBlocker, livesIn } from './house'
import { WORKROOM_BONUS } from '../data/homes'
import { emit, on } from './events'
import { adjustAffinity, say, store } from './store'
import { spend, won } from './wallet'
import { hasOpenWork } from './work'
import { pagedTonight } from './oncall'

/** Activities offered tonight. */
export function availableActivities(): HomeActivity[] {
  return homeActivities.filter((a) => (!a.needsOpenWork || hasOpenWork()) && (!a.house || livesIn(a.house)))
}

/** Why an activity can't be done right now, or null. */
export function blockedReason(a: HomeActivity): string | null {
  if (!store.home.at) return '집이 아니에요.'
  if (!a.remoteWork && store.home.did.includes(a.id)) return '오늘 밤엔 이미 했어요.'
  if (store.clock + a.minutes > balance.lastMinute) return '자정이 넘어가요.'
  if (a.cost && store.wallet.cash < a.cost) return '잔액이 부족해요.'
  if (a.id === 'invite') return inviteBlocker()
  return null
}

/** Do an evening activity. Returns why not, or null when done. */
export function doActivity(id: string): string | null {
  const a = homeActivityById[id]
  if (!a) return '없는 활동이에요.'
  const blocked = blockedReason(a)
  if (blocked) return blocked
  if (a.remoteWork) {
    store.view = 'computer'
  } else {
    if (a.cost && !spend(a.cost, a.label)) return '잔액이 부족해요.'
    // Guests over (아파트): the housewarming scene plays tonight.
    if (a.id === 'invite') invite()
    store.home.did.push(a.id)
    if (a.condition) adjustCondition(a.condition)
    for (const [stat, n] of Object.entries(activityStats(a)) as [StatId, number][]) store.stats[stat] += n
    store.clock += a.minutes
  }
  emit('home.activity', { activityId: a.id })
  return null
}

/** What an activity adds to the stats here (the work room in a 투룸 adds to a side project). */
export function activityStats(a: HomeActivity): Partial<Record<StatId, number>> {
  const stats = { ...a.stats }
  if (a.id === 'side-project' && livesIn('tworoom')) stats.portfolio = (stats.portfolio ?? 0) + WORKROOM_BONUS
  return stats
}

/** One line describing what an activity does, e.g. "60분 · 컨디션 +8". */
export function activityEffects(a: HomeActivity): string {
  const parts: string[] = []
  if (a.minutes) parts.push(a.minutes >= 60 && a.minutes % 60 === 0 ? `${a.minutes / 60}시간` : `${a.minutes}분`)
  if (a.condition) parts.push(`컨디션 ${a.condition > 0 ? '+' : '−'}${Math.abs(a.condition)}`)
  for (const [stat, n] of Object.entries(activityStats(a)) as [StatId, number][]) parts.push(`${statNames[stat]} +${n}`)
  if (a.cost) parts.push(won(a.cost))
  return parts.join(' · ')
}

/** Condition regained if the player went to bed at `bedtime`. */
export function sleepRecovery(bedtime = store.clock): number {
  const lateHours = Math.max(0, bedtime - balance.bedtime) / 60
  return Math.round(
    balance.overnightRecovery - lateHours * balance.lateNightPenaltyPerHour + decorSleepBonus() + houseSleepBonus(),
  )
}

export function installHomeRules() {
  // Work finished from home earns a grudging nod.
  on('mission.completed', () => {
    // A night on-call page (game/oncall.ts) is the job, not overtime.
    if (!store.home.at || pagedTonight()) return
    say('devil', '…집에서까지 했어? 확인했어. 내일은 근무 시간에 끝내.')
    adjustAffinity('devil', balance.remoteWorkBonus)
  })

  // Falling asleep at midnight whatever you were doing.
  on('clock.tick', ({ minute }) => {
    if (store.home.at && minute >= balance.lastMinute) sleep()
  })
}
