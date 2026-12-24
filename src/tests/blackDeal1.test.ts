import { describe } from 'vitest'
import { bossSpecs } from '../missions/boss'
import { afterSpecs, dealtSpecs, playDeal } from './blackPlay'

/** 판마다 다른 문제: a file for each deal, so that they run side by side. */
describe('블랙기업 하드 업무 · 2번째 판', () => playDeal(1, [...dealtSpecs, ...bossSpecs, ...afterSpecs]))
