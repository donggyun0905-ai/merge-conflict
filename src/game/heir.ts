import { balance } from '../config/balance'
import { generationTitleSource, parentWords } from '../data/heir'
import type { Parent } from '../data/heir'
import { cast } from '../data/blackCast'
import { defaultLook } from '../data/looks'
import { eventTitles } from '../data/titles'
import { watch } from 'vue'
import { on } from './events'
import { floatText } from './fx'
import { stuckOn } from './help'
import { randomFrom } from './officeLife'
import { active } from './slots'
import { initialProgress, store } from './store'
import type { Progress } from './store'

/**
 * 2세 (STAGE8_PLAN.md 8-10): after an ending, the player can hand the slot to their child.
 *
 * - The child starts over (intern, Day 1, missions, mastery, 호감도, certificates, a fresh disk),
 *   with what the family kept: half the cash left after the cost, the home and its deposit, the
 *   desk, the PC, the clothes, the titles and achievements (with their coupons), the shares, and
 *   the companies bought into (8-11: their jobs open again for the child).
 * - The parent stays as the family's 고문: a word some mornings, a family tip once a week (the
 *   commands of the part the child is on, like a colleague at 인연 100).
 * - Starting over needs a fresh disk and database, so the kept part waits in storage over the
 *   reload (`prepareHeir` → the slot is wiped → `takePendingHeir` → `applyHeir`).
 */

const H = () => balance.heir

/** The legacy of this slot (saves from before 8-10 have none: the first generation). */
export const legacy = () => store.legacy ?? { generation: 1, parents: [], tipWeek: -1, word: null }
export const generation = () => legacy().generation ?? 1
/** The parent (the player before), or null in the first generation. */
export const parent = (): Parent | null => legacy().parents?.at(-1) ?? null

/** Why the next generation cannot start now, or null. */
export function heirBlocker(): string | null {
  if (!store.ending?.seen) return '엔딩을 본 뒤에 열려요.'
  if (store.incident) return '장애가 끝난 뒤에 해요.'
  if (store.wallet.cash < H().cost)
    return `${(H().cost / 10_000).toLocaleString('ko-KR')}만 원이 있어야 해요 (지금 ${Math.floor(store.wallet.cash / 10_000).toLocaleString('ko-KR')}만 원).`
  return null
}

/** The child's cash: half of what is left after the cost. */
export const heirCash = (cash: number) => Math.floor((Math.max(0, cash - H().cost) * H().cashShare) / 1000) * 1000

/**
 * What the child keeps from `p`, as a whole new start (pure: the same save gives the same start).
 * Everything not here starts over from `initialProgress()`.
 */
export function inherit(p: Progress, name: string): Progress {
  const fresh = initialProgress()
  const before = p.legacy ?? fresh.legacy
  const gen = (before.generation ?? 1) + 1
  const me: Parent = {
    name: p.profile.name ?? '이름 없는 개발자',
    look: { ...p.look },
    path: p.path.id,
    rank: p.career.rank,
    day: p.career.day,
  }
  const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
  const titles = copy(p.titles ?? [])
  const source = generationTitleSource(gen)
  const title = eventTitles.find((t) => t.source === source)
  if (title && !titles.includes(title.name)) titles.push(title.name)
  // Days start over: anything that remembers a day is set back so it does not wait for an old day.
  const stocks = copy(p.stocks ?? fresh.stocks)
  if (stocks.day !== null) stocks.day = 0
  stocks.shock = {}
  stocks.insider = false
  const owned = Object.fromEntries(Object.keys(p.shop?.owned ?? {}).map((id) => [id, 1]))
  // The companies (8-11) stay in the family: the stakes, and owned ones as owned from day 1.
  const held = copy(p.companies ?? fresh.companies)
  const companies = {
    stake: held.stake ?? {},
    owned: Object.fromEntries(Object.keys(held.owned ?? {}).map((id) => [id, 1])),
    paidDay: 0,
  }
  return {
    ...fresh,
    profile: { name },
    // The child has their own face (the mirror is there); the clothes bought stay bought.
    look: { ...defaultLook },
    introSeen: true,
    wallet: { ...fresh.wallet, cash: heirCash(p.wallet.cash) },
    house: { ...copy(p.house ?? fresh.house), movedDay: null, invitedDay: null },
    desk: { ...copy(p.desk ?? fresh.desk), plants: {} },
    pc: copy(p.pc ?? fresh.pc),
    shop: { ...fresh.shop, owned, hinted: true },
    titles,
    titleWorn: title ? title.id : (p.titleWorn ?? null),
    coupons: copy(p.coupons ?? []),
    achievements: copy(p.achievements ?? {}),
    achievementsData: copy(p.achievementsData ?? fresh.achievementsData),
    secretScenes: copy(p.secretScenes ?? []),
    stocks,
    companies,
    prefs: copy(p.prefs ?? fresh.prefs),
    legacy: { generation: gen, parents: [...copy(before.parents ?? []), me], tipWeek: -1, word: null },
  }
}

// ── Over the reload ──

const KEY = () => `${active.save}:heir`

/** Keep the child's start for after the reload (the caller then wipes the slot). False if blocked. */
export function prepareHeir(name: string): boolean {
  if (heirBlocker() || !name.trim()) return false
  const p = JSON.parse(
    JSON.stringify(Object.fromEntries(Object.keys(initialProgress()).map((k) => [k, store[k as keyof Progress]]))),
  ) as Progress
  localStorage.setItem(KEY(), JSON.stringify(inherit(p, name.trim().slice(0, 12))))
  return true
}

/** The start kept before the reload, taken once. */
export function takePendingHeir(): Progress | null {
  const raw = localStorage.getItem(KEY())
  if (!raw) return null
  localStorage.removeItem(KEY())
  try {
    return JSON.parse(raw) as Progress
  } catch {
    return null
  }
}

/** Put the child's start in place (before the first morning). */
export function applyHeir(p: Progress) {
  Object.assign(store, p)
}

/** The first-day scene's details: the parent's name, the generation, how the parent ended. */
export function heirArg(): string {
  const p = parent()
  const q = (k: string, v: string | number) => `${k}=${encodeURIComponent(String(v))}`
  return [
    q('parent', p?.name ?? ''),
    q('gen', generation()),
    q('path', p?.path ?? 'cto'),
    q('rank', p?.rank ?? 'cto'),
  ].join('&')
}

// ── The 고문: a word some mornings, a family tip once a week ──

const week = (day = store.career.day) => Math.floor((day - 1) / H().tipEveryDays)

/** The family tip can be asked for now (a second generation or later, stuck on a step, once a week). */
export function tipBlocker(): string | null {
  if (!parent()) return '고문이 없어요.'
  if (legacy().tipWeek === week()) return '이번 주 비법은 이미 들었어요.'
  if (!stuckOn.value) return '지금 하는 업무 단계가 없어요.'
  return null
}

/** The family tip: every command of the part the child is on, in order (once a week). */
export function familyTip(): string | null {
  if (tipBlocker()) return null
  const at = stuckOn.value!
  store.legacy.tipWeek = week()
  const sol = at.mission.solution
  const part = sol[Math.min(sol.length - 1, Math.floor((at.index * sol.length) / at.mission.steps.length))]
  const lines = (part?.commands ?? part?.sql ?? []).map((c) => `\`${c.replace(/\s+/g, ' ').trim()}\``)
  if (!part) return `집안 비법: ${at.step.hint}`
  return lines.length
    ? `집안 비법 · 「${part.title}」 은 이 순서였어: ${lines.join(' → ')}`
    : `집안 비법 · 「${part.title}」 부터 차근차근. ${at.step.hint}`
}

/** The parent's word on `day`, if they say one that morning (about one morning in three). */
export function wordOn(day: number, p: Parent | null = parent()): string | null {
  if (!p || day < 2) return null
  const random = randomFrom(`heir-word:${generation()}:${day}`)
  if (random() > 1 / 3) return null
  const lines = parentWords[p.path] ?? parentWords.cto
  return lines[Math.floor(random() * lines.length)]!
}

export function installHeirRules() {
  // Years later: 이서준 is a 선임 in the children's time.
  watch(
    () => generation() > 1,
    (later) => (cast.later = later),
    { immediate: true, flush: 'sync' },
  )
  on('day.started', ({ day }) => {
    const p = parent()
    const word = wordOn(day, p)
    if (!p || !word) return
    store.legacy.word = word
    floatText(`고문 ${p.name}: ${word}`, 'up')
  })
}
