import { computed } from 'vue'
import { balance } from '../config/balance'
import { on } from './events'
import { post, store } from './store'
import { fatigueRate, workEnd } from './black'
import { MOOD_LAMP_CUT, moodLampOn } from './desk'
import { spend } from './wallet'
import { houseSleepBonus, livesIn } from './house'
import { shopItems } from '../data/shop'

/** Condition each piece of home decor adds to a night's sleep. */
export const DECOR_SLEEP = 2
/** Gear can take at most this share of the PC's wear away. */
const MAX_FATIGUE_CUT = 0.35

const owns = (id: string) => store.shop?.owned[id] !== undefined

/** Share of the PC's wear taken away by gear bought at the mall. */
export function fatigueCut(): number {
  const cut = shopItems.reduce((sum, i) => sum + (owns(i.id) ? (i.effect.fatigueCut ?? 0) : 0), 0)
  return Math.min(MAX_FATIGUE_CUT, cut)
}

/** Extra condition from a night's sleep in a room with decor (what needs a bigger home stays packed). */
export function decorSleepBonus(): number {
  return shopItems.filter((i) => i.effect.decor && owns(i.id) && (!i.house || livesIn(i.house))).length * DECOR_SLEEP
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)))

export function adjustCondition(delta: number) {
  store.condition.value = clamp(store.condition.value + delta)
}

export type ConditionLevel = 'good' | 'ok' | 'tired' | 'exhausted'

export function levelOf(value: number): ConditionLevel {
  if (value < balance.exhaustedBelow) return 'exhausted'
  if (value < balance.tiredBelow) return 'tired'
  if (value < 60) return 'ok'
  return 'good'
}

export const conditionLevel = computed(() => levelOf(store.condition.value))

export const levelName: Record<ConditionLevel, string> = {
  good: '쌩쌩',
  ok: '보통',
  tired: '피곤',
  exhausted: '녹초',
}

/** Minutes worked toward the next point of fatigue (runtime only). */
let strain = 0

/** Buy a coffee at the café downstairs. Returns why not, or null when done. */
export function buyCoffee(): string | null {
  const c = balance.coffee
  if (store.condition.coffeeToday >= c.maxPerDay) return `오늘은 커피를 ${c.maxPerDay}잔이나 마셨어요.`
  if (!spend(c.price, '아메리카노')) return '잔액이 부족해요.'
  store.condition.coffeeToday += 1
  adjustCondition(c.condition)
  store.clock = Math.min(balance.lastMinute, store.clock + c.minutes)
  return null
}

export function installConditionRules() {
  // Working at the PC wears you down, faster after hours.
  on('clock.tick', ({ minute }) => {
    if (store.view !== 'computer') return
    // After hours twice as fast; the mood lamp on the desk (8-5) takes a little off that.
    const late = minute >= workEnd() ? 2 * (1 - (moodLampOn() ? MOOD_LAMP_CUT : 0)) : 1
    strain += late * (1 - fatigueCut()) * fatigueRate()
    if (strain >= balance.fatigueMinutesPerPoint) {
      strain = 0
      adjustCondition(-1)
    }
  })

  // A night's sleep: the later you go to bed, the less you recover.
  on('night.slept', ({ bedtime }) => {
    const lateHours = Math.max(0, bedtime - balance.bedtime) / 60
    adjustCondition(
      balance.overnightRecovery - lateHours * balance.lateNightPenaltyPerHour + decorSleepBonus() + houseSleepBonus(),
    )
    store.condition.coffeeToday = 0
    strain = 0
  })

  on('day.started', () => {
    const level = levelOf(store.condition.value)
    // Said first thing in the morning, before the day's messages.
    if (level === 'exhausted')
      post({ from: 'angel', at: '09:01', text: '얼굴이 너무 안 좋아요… 오늘은 무리하지 말아요.' })
    else if (level === 'tired') post({ from: 'angel', at: '09:01', text: '어제 늦게까지 했어요? 피곤해 보여요' })
  })
}
