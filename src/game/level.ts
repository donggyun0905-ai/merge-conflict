import { balance } from '../config/balance'
import { store } from './store'

/**
 * 이벤트의 난이도 (2026-12-26 사용자 결정): nothing gets harder or easier by itself. The player picks
 * `hard` when an event starts, and after two failures in a row is only asked whether to have it easier
 * (`extra`). The work itself, its checks and hints never change. Failing at `hard` is not counted: the
 * usual one is easier already.
 */
export type EventLevel = 'normal' | 'hard' | 'extra'
export type EventKind = 'rush' | 'hell' | 'duel' | 'trial'

const L = balance.level

/** Failed often enough in a row to be asked. */
export const askExtra = (kind: EventKind): boolean => store.slump[kind] >= L.ask

export function countLevel(kind: EventKind, level: EventLevel, failed: boolean) {
  if (!failed) store.slump[kind] = 0
  else if (level !== 'hard') store.slump[kind]++
}

/** What everything won is multiplied by. */
export const levelPay = (level: EventLevel) => (level === 'hard' ? L.hard.pay : 1)
