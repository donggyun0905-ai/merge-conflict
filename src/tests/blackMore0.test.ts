import { describe } from 'vitest'
import { moreSpecs } from '../missions/black/more'
import { playDeal } from './blackPlay'

/** 하드 100 (docs/HELL100_PLAN.md): the added jobs in the first deal. */
describe('하드 100, 판 0', () => playDeal(0, moreSpecs))
