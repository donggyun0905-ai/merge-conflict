import { hashSeed } from '../daily/types'
import { duckBank, kafkaBank, mongoBank, redisBank } from './data'
import { gitBank } from './git'
import { linuxBank } from './linux'
import { pythonBank } from './python'
import { sqlBank } from './sql'
import type { BankProblem } from './types'

export type { BankProblem } from './types'

/** Every problem written for the bank, bundled with the game (and synced to D1). */
export const bankProblems: BankProblem[] = [
  ...linuxBank,
  ...gitBank,
  ...sqlBank,
  ...pythonBank,
  ...redisBank,
  ...mongoBank,
  ...kafkaBank,
  ...duckBank,
]

/** Changes whenever any problem changes: D1 is synced again when it differs. */
export const BANK_VERSION = hashSeed(JSON.stringify(bankProblems)).toString(36)
