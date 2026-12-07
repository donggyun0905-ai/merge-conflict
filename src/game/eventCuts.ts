import { isCoworker } from '../data/bond'
import { dinnerVariants, promoRanks, promoSceneId } from '../data/cutscenes/events'
import type { DinnerKind, PromoRank, VacationKind } from '../data/cutscenes/events'
import { floorPeople } from '../data/officeLife'
import { onFounder } from './founder'
import { adjustCondition } from './condition'
import { afterCut, cutCtx, pickVariant, rememberVariant, shortScenes } from './cutscene'
import { on } from './events'
import { awayAllDay, randomFrom } from './officeLife'
import { sceneSeen } from './scene'
import { adjustAffinity, store } from './store'

/**
 * 이벤트 컷신 (STAGE8_PLAN.md 8-4): when the thing happens, its scene goes in the queue.
 *
 * | 일              | 장면                                         | 언제                       |
 * | --------------- | -------------------------------------------- | -------------------------- |
 * | 진급            | `promo-<rank>` (그림)                        | 진급하자마자               |
 * | 사내 대회 1~3등 | `contest-first` (그림) / `contest-podium`    | 결과 창을 닫으면           |
 * | 캡스톤          | `capstone-award` (입상, 그림) / `-result`    | 결과 창을 닫으면           |
 * | 회식            | 묶음 `dinner` (자회사는 `dinner-black`)      | 그날 퇴근해서 집에 오면    |
 * | 호캉스 · 제주   | `vacation-hotel` / `vacation-trip` (그림)    | 다음 날 아침               |
 */

const pending = () => store.eventCuts

const cut = (id: string, arg?: string, home = false) =>
  store.discipline.queue.push({ type: 'cut', id, ...(arg ? { arg } : {}), ...(home ? { home } : {}) })

/** A team dinner's scene from the `dinner` pool, played at home that evening. */
export function queueDinner(kind: DinnerKind): boolean {
  const c = cutCtx({ menu: kind })
  const v = pickVariant('dinner', dinnerVariants, c)
  if (!v) return false
  rememberVariant('dinner', v.id, dinnerVariants.length, c.day)
  const short = !!v.short && shortScenes() && sceneSeen(v.id)
  cut(v.id, `kind=${kind}${short ? '&short=1' : ''}`, true)
  return true
}

/** Who asks about the holiday: a colleague from the floor who came in today (none for the founder). */
function asker(day: number): string {
  if (onFounder()) return 'none'
  const here = floorPeople.filter((id) => isCoworker(id) && !awayAllDay(id, day))
  return here[Math.floor(randomFrom(`vacation-who:${day}`)() * here.length)] ?? 'none'
}

export function installEventCutRules() {
  on('career.promoted', ({ to }) => {
    if ((promoRanks as string[]).includes(to)) cut(promoSceneId(to as PromoRank))
  })

  on('contest.finished', ({ rank }) => {
    if (rank === 1) cut('contest-first')
    else if (rank === 2 || rank === 3) cut('contest-podium', `rank=${rank}`)
  })

  on('capstone.finished', ({ rank, prize }) => {
    if (prize > 0) cut('capstone-award', `rank=${rank}`)
    else cut('capstone-result')
  })

  on('shop.bought', ({ itemId }) => {
    const day = store.career.day
    if (itemId === 'dinner-team' || itemId === 'dinner-all') {
      const kind: DinnerKind = itemId === 'dinner-all' ? 'all' : 'team'
      // Bought in the evening at home (remote work): it is tonight, so it plays now.
      if (store.home.at) queueDinner(kind)
      else pending().dinner = { day, kind }
    }
    if (itemId === 'hotel' || itemId === 'trip') pending().vacation = { day, kind: itemId as VacationKind }
  })

  on('day.ended', ({ day }) => {
    const d = pending().dinner
    if (!d) return
    pending().dinner = null
    if (d.day === day) queueDinner(d.kind)
  })

  on('day.started', ({ day }) => {
    const v = pending().vacation
    if (!v || v.day >= day) return
    pending().vacation = null
    cut(`vacation-${v.kind}`, `who=${asker(day)}`)
  })

  // The subsidiary's 2차: going along costs the next morning, an excuse costs 마도진's mood.
  afterCut['dinner-black'] = (r) => {
    if (r.picked.includes('go')) {
      adjustCondition(-8)
      adjustAffinity('devil', 1)
    } else if (r.picked.includes('excuse')) adjustAffinity('devil', -1)
  }
}
