import { describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { cutsceneById } from '../data/cutscenes'
import { bondPeople, bondSceneId, BOND_LEVELS } from '../data/cutscenes/bond'
import { dailyPools } from '../data/cutscenes/daily'
import { dinnerVariants, promoRanks, promoSceneId } from '../data/cutscenes/events'
import { encodeMeeting } from '../data/cutscenes/meeting'
import { cutCtx } from '../game/cutscene'
import type { CutsceneVariant } from '../game/cutscene'
import type { SceneDef } from '../game/scene'

/**
 * 학습 원칙 4번 (STAGE8_PLAN.md 1-1): over a run, the time spent watching cutscenes stays under 10%
 * of the time spent studying (game time at the PC, in real seconds).
 *
 * How long a scene takes to watch (a reader who reads every line, nobody skips):
 * - a line: 1 s to click on + reading at 12 Korean characters a second;
 * - a choice: 4 s; a picture: 3 s (looked at); anything else on stage (entering, places): 0.5 s.
 *
 * A heavy player, 200 working days (40 weeks):
 * - every daily pool every day (lunch, café, pantry, meeting someone at the pantry): the first time
 *   a variant plays it is long, after that short (the setting is on by default);
 * - every Monday's weekly meeting; all 39 인연 scenes; 5 promotions; a contest won every month (10)
 *   and 4 capstones; a team dinner every 10 days (20); a hotel night every week (40, no short version);
 *   three moves and a housewarming every week for the last 20 weeks (8-7); a 2세 first day (8-10).
 * - Study: 6 hours at the PC a day (lunch, breaks and meetings taken out of the 9 hours).
 */

const READ_CHARS_PER_SECOND = 12

function watchSeconds(def: SceneDef): number {
  let s = 0
  const walk = (steps: SceneDef['steps']) => {
    for (const step of steps) {
      if ('say' in step) s += 1 + step.text.length / READ_CHARS_PER_SECOND
      else if ('choose' in step) {
        s += 4
        // The longest answer, to be safe.
        let most = 0
        for (const c of step.choose) {
          const before = s
          walk(c.then)
          most = Math.max(most, s - before)
          s = before
        }
        s += most
      } else if ('art' in step) s += 3
      else s += 0.5
    }
  }
  walk(def.steps)
  return s
}

const DAYS = 200
const STUDY_SECONDS = DAYS * 6 * 60 * (balance.msPerGameMinute / 1000)

/** A pool played `times` times, going round its variants: long the first time each, short after. */
function poolSeconds(list: CutsceneVariant[], times: number, extra: Parameters<typeof cutCtx>[0] = {}): number {
  const c = { ...cutCtx(), ...extra }
  const usual = list.filter((v) => !v.rare)
  let total = 0
  for (let i = 0; i < times; i++) {
    const v = usual[i % usual.length]!
    const def = i < usual.length || !v.short ? v.long(c) : v.short(c)
    total += watchSeconds(def)
  }
  return total
}

describe('컷신 시간 (학습 원칙 4번)', () => {
  it('무거운 플레이 200일: 컷신 시간이 공부 시간의 10% 를 넘지 않아요', () => {
    const company = { with: 'park' as const, also: 'yuna' as const, menu: 'gukbap' }
    const parts = {
      lunch: poolSeconds(dailyPools.lunch, DAYS, company),
      cafe: poolSeconds(dailyPools.cafe, DAYS, { with: 'bora' }),
      pantry: poolSeconds(dailyPools.pantry, DAYS),
      pantryMeet: poolSeconds(dailyPools['pantry-meet'], DAYS, { with: 'haneul' }),
      meeting:
        watchSeconds(
          cutsceneById['weekly-meeting']!(
            encodeMeeting({ day: 6, week: ['a · 회식', 'b · 회의', 'c · 주급'], mate: 'park' }),
          ),
        ) +
        (DAYS / 5 - 1) *
          watchSeconds(
            cutsceneById['weekly-meeting']!(
              encodeMeeting({ day: 6, week: ['a · 회식', 'b · 회의', 'c · 주급'], mate: 'park', short: true }),
            ),
          ),
      bond: bondPeople.reduce(
        (sum, p) => sum + BOND_LEVELS.reduce((s, l) => s + watchSeconds(cutsceneById[bondSceneId(p, l)]!()), 0),
        0,
      ),
      promo: promoRanks.reduce((s, r) => s + watchSeconds(cutsceneById[promoSceneId(r)]!()), 0),
      contest: 10 * watchSeconds(cutsceneById['contest-first']!()),
      capstone: 4 * watchSeconds(cutsceneById['capstone-award']!('rank=1')),
      dinner: poolSeconds(
        dinnerVariants.filter((v) => v.id !== 'dinner-black'),
        DAYS / 10,
        { menu: 'team' },
      ),
      vacation: (DAYS / 5) * watchSeconds(cutsceneById['vacation-hotel']!('who=park')),
      // 8-7: three moves, and guests over every week for the last half (from 리드, 20 times).
      moving: ['move-officetel', 'move-tworoom', 'move-apartment'].reduce(
        (s, id) => s + watchSeconds(cutsceneById[id]!()),
        0,
      ),
      housewarming: 20 * watchSeconds(cutsceneById.housewarming!('who=park,yuna,seojun')),
      // 8-10: a run started as the next generation begins with the first-day scene.
      heir: watchSeconds(cutsceneById['heir-first-day']!('parent=%EA%B9%80&gen=2&path=cto')),
    }
    const total = Object.values(parts).reduce((a, b) => a + b, 0)
    const share = total / STUDY_SECONDS
    // Written down in STAGE8_PLAN.md 8-4 so later PRs know how much room is left.
    expect(share, JSON.stringify({ share, total, parts })).toBeLessThan(0.1)
  })

  it('짧은 판은 긴 판보다 짧아요 (반복 장면을 줄이는 게 이 규칙의 핵심)', () => {
    for (const list of [...Object.values(dailyPools), dinnerVariants])
      for (const v of list) {
        if (!v.short) continue
        const c = { ...cutCtx(), with: 'park' as const, menu: 'gukbap' }
        expect(watchSeconds(v.short(c)), v.id).toBeLessThan(watchSeconds(v.long(c)))
      }
  })
})
