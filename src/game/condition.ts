import { computed } from 'vue'
import { balance } from '../config/balance'
import { on } from './events'
import { post, store } from './store'
import { spend } from './wallet'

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
    strain += minute >= balance.workEnd ? 2 : 1
    if (strain >= balance.fatigueMinutesPerPoint) {
      strain = 0
      adjustCondition(-1)
    }
  })

  // A night's sleep: the later you go to bed, the less you recover.
  on('night.slept', ({ bedtime }) => {
    const lateHours = Math.max(0, bedtime - balance.bedtime) / 60
    adjustCondition(balance.overnightRecovery - lateHours * balance.lateNightPenaltyPerHour)
    store.condition.coffeeToday = 0
    strain = 0
  })

  on('day.started', () => {
    const level = levelOf(store.condition.value)
    // Said first thing in the morning, before the day's messages.
    if (level === 'exhausted')
      post({ from: 'angel', at: '09:01', text: '얼굴이 너무 안 좋아요… 오늘은 무리하지 말아요.' })
    else if (level === 'tired') post({ from: 'angel', at: '09:01', text: '어제 늦게까지 했어요? 피곤해 보여요 ☕' })
  })
}
