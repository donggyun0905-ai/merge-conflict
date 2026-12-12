import { BOND_LEVELS, bondSceneId, bondStories, isBondPerson } from '../data/cutscenes/bond'
import type { BondLevel, BondPerson } from '../data/cutscenes/bond'
import { staffById } from '../data/staff'
import { addBond, bondOf } from './bond'
import { afterCut } from './cutscene'
import { receiveDesk } from './desk'
import { on } from './events'
import { addMastery } from './mastery'
import { createNote, updateNote } from './notes'
import { onPath } from './path'
import type { SceneResult } from './scene'
import { adjustAffinity, note, say, store } from './store'

/**
 * 인연 장면 (STAGE8_PLAN.md 8-1): when someone's 호감도 first reaches 50, 80 or 100, their scene
 * goes into the scene queue (it plays at a quiet moment). Saves from before: one missed scene a
 * day, from the second day. On the 창업 path there is no office: a message comes instead.
 *
 * After the 80 story, the guess counts; after 100, a title and a gift for the desk.
 */

const key = (person: BondPerson, level: BondLevel) => `${person}-${level}`

/** Where someone's 호감도 is now (the bosses' affinity, colleagues' 동료 호감도). */
export function closeness(person: BondPerson): number {
  return person === 'angel' || person === 'devil' ? store.affinity[person] : bondOf(person)
}

/** What the 80 guess gives: the right one a little 호감도 and practice, a wrong one some practice. */
export const BOND80 = { rightBond: 2, rightMastery: 3, wrongMastery: 1 }

/** Messages on the 창업 path, where the old team is not around. */
const letters: Record<BondLevel, string> = {
  50: '요즘 어떻게 지내요? 회사는 여전해요. 가끔 생각나서 연락해요.',
  80: '창업 준비는 잘돼요? 저도 예전에 큰 실수 하나 하고 많이 배웠어요. 언제 밥 한번 먹으면서 얘기해 줄게요.',
  100: '당신이 만든 회사, 저는 계속 응원하고 있어요. 힘들 때 꼭 연락해요.',
}

/** Queue (or, on the 창업 path, send) this scene unless it already came. */
function offer(person: BondPerson, level: BondLevel): boolean {
  const k = key(person, level)
  if (store.bondScenes.includes(k)) return false
  store.bondScenes.push(k)
  if (onPath('founder')) say(person, letters[level])
  else store.discipline.queue.push({ type: 'cut', id: bondSceneId(person, level) })
  return true
}

/**
 * No 인연 scene before this day: the Day 1 trainings alone (+2 each to the same teacher) and the first
 * job took 최유나 past 50 by lunch on the first day. A level reached earlier comes on this morning
 * instead (catchUp, one a day).
 */
export const BOND_SCENES_FROM_DAY = 3

/** Each level passed going from `before` to `after` brings its scene. */
export function crossed(person: BondPerson, before: number, after: number) {
  if (store.career.day < BOND_SCENES_FROM_DAY) return
  for (const level of BOND_LEVELS) if (before < level && after >= level) offer(person, level)
}

/** One scene a save missed (it was past the level before scenes existed), lowest first. */
export function catchUp(): boolean {
  for (const level of BOND_LEVELS)
    for (const person of Object.keys(bondStories) as BondPerson[])
      if (closeness(person) >= level && offer(person, level)) return true
  return false
}

/** The 80 story was played: count the guess and keep the story in the notes. */
function after80(person: BondPerson, result: SceneResult) {
  const story = bondStories[person]
  const right = result.picked.includes('right')
  if (right) {
    if (person === 'angel' || person === 'devil') adjustAffinity(person, BOND80.rightBond)
    else addBond(person, BOND80.rightBond)
  }
  const got = addMastery(story.stack, right ? BOND80.rightMastery : BOND80.wrongMastery)
  if (got > 0) note(person, `숙련도 +${Math.round(got * 10) / 10}`)
  const made = createNote('blank')
  if (typeof made === 'string') return
  const title = `인연: ${staffById[person].name}의 사고 이야기`
  updateNote(made.id, {
    title,
    body: [
      `## ${story.lesson.topic}`,
      '',
      story.lesson.story,
      '',
      `- 그 뒤로 지키는 것: ${story.lesson.habit}`,
      ...(story.lesson.reference ? [`- 레퍼런스: ${story.lesson.reference}`] : []),
      `- 들은 날: Day ${store.career.day}`,
      '',
      '#인연',
    ].join('\n'),
  })
  note(person, `개발 노트에 저장했어요 · ${title}`)
}

/** 인연 100: a title and a thing for the desk. */
function after100(person: BondPerson) {
  const { title, gift } = bondStories[person]
  if (!store.titles.includes(title)) store.titles.push(title)
  receiveDesk(gift.id)
  note(person, `칭호 「${title}」 · 책상에 둘 「${gift.name}」 을 받았어요`)
}

// ── 인연 100: what it keeps giving ──

const week = (day = store.career.day) => Math.floor((day - 1) / 5)

/** A colleague at 100 can look at the step together once a week. */
export function canLookTogether(id: string): boolean {
  if (!isBondPerson(id) || id === 'angel' || id === 'devil') return false
  if (closeness(id) < 100) return false
  return store.bondPerks.together[id] !== week()
}

/** Use this week's look-together with `id`. */
export function useLookTogether(id: string) {
  store.bondPerks.together[id] = week()
}

/** 마도진 at 100 adds this to one salary review (once). */
export const DEVIL_RAISE = 2

/** The one-time raise, if it is due now (and marks it used). */
export function takeDevilRaise(): number {
  if (store.affinity.devil < 100 || store.bondPerks.devilRaise) return 0
  store.bondPerks.devilRaise = true
  return DEVIL_RAISE
}

export function installBondSceneRules() {
  for (const person of Object.keys(bondStories) as BondPerson[]) {
    afterCut[bondSceneId(person, 80)] = (r) => after80(person, r)
    afterCut[bondSceneId(person, 100)] = () => after100(person)
  }
  on('bond.changed', ({ id, before, after }) => {
    if (isBondPerson(id)) crossed(id, before, after)
  })
  on('affinity.changed', ({ boss, before }) => {
    if (before !== undefined) crossed(boss, before, store.affinity[boss])
  })
  on('day.started', ({ day }) => {
    if (day >= BOND_SCENES_FROM_DAY) catchUp()
  })
}
