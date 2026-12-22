import { computed, ref } from 'vue'
import { balance } from '../config/balance'
import { DAILY_DIR, dailyById, dailyPool } from '../data/daily'
import type { DailyTemplate } from '../data/daily'
import { chapterFor } from '../data/chapterFor'
import type { Workspace } from '../terminal/workspace'
import { clearStack, dailyReady, layOut, problemOf, queueDaily } from './daily'
import { addMastery, masteryOf } from './mastery'
import { note, store } from './store'
import { on } from './events'
import { addWeak, easeWeak } from './weak'
import { stackById } from '../data/stacks'

/**
 * 비슷한 문제: one extra daily problem of a chosen chapter, taken from the 약한 곳 card at any time.
 * It is practice: a little mastery and no money, it does not count for the day's set, and like
 * the others it is gone the next morning.
 */
export const DRILLS_PER_DAY = 5

const chapterOf = (t: DailyTemplate) => chapterFor(t.stack, t.title, problemOf(t.id, 1).hint, t.chapter)

/** Every problem by the chapter that teaches it (made once: 400 problems do not change). */
let byChapter: Map<string, DailyTemplate[]> | null = null
let countedPool = 0
export function problemsOf(chapter: string): DailyTemplate[] {
  if (!byChapter || countedPool !== dailyPool.length) {
    byChapter = new Map()
    countedPool = dailyPool.length
    for (const t of dailyPool) {
      const id = chapterOf(t)
      if (id) byChapter.set(id, [...(byChapter.get(id) ?? []), t])
    }
  }
  return byChapter.get(chapter) ?? []
}
export const chapterOfProblem = (id: string) => (dailyById[id] ? chapterOf(dailyById[id]) : undefined)

export const drill = computed(() => {
  const d = store.drill
  const t = d.day === store.career.day && d.id ? dailyById[d.id] : undefined
  return t ? { ...d, template: t, problem: problemOf(t.id, d.seed), dir: `${DAILY_DIR}/${t.dir}` } : null
})

const today = () => (store.daily.day === store.career.day ? store.daily.items : [])
const SHARED = ['sql', 'redis', 'mongo', 'kafka']

/** Why no problem can be laid out for this chapter now, or null. */
export function drillBlocker(chapter: string): string | null {
  const all = problemsOf(chapter)
  if (!all.length) return '이 장은 손으로 푸는 문제가 아직 없어요'
  if (store.drill.day === store.career.day && store.drill.count >= DRILLS_PER_DAY)
    return `비슷한 문제는 하루 ${DRILLS_PER_DAY}개까지예요. 내일 또 해요`
  // Two problems of one database would share its daily_* tables or keys.
  const busy = today().find(
    (i) => !i.done && SHARED.includes(dailyById[i.id]?.stack ?? '') && dailyById[i.id]!.stack === all[0]!.stack,
  )
  if (busy) return `오늘의 문제 「${dailyById[busy.id]!.title}」 를 먼저 풀어 주세요 (같은 DB 를 써요)`
  return null
}

/** Pick one: not today's, not seen before if possible, then the level closest to the stack's mastery. */
export function pickDrill(chapter: string): DailyTemplate | null {
  const taken = new Set([...today().map((i) => i.id), store.drill.id])
  const left = problemsOf(chapter).filter((t) => !taken.has(t.id))
  const pool = left.length ? left : problemsOf(chapter)
  const wanted = (t: DailyTemplate) => {
    const m = masteryOf(t.stack)
    const level = m < balance.daily.levelAt[0]! ? 1 : m < balance.daily.levelAt[1]! ? 2 : 3
    return Math.abs(t.level - level)
  }
  const last = (t: DailyTemplate) => store.daily.last[t.id] ?? -1
  return [...pool].sort((a, b) => last(a) - last(b) || wanted(a) - wanted(b))[0] ?? null
}

export const laying = ref(false)
export async function startDrill(ws: Workspace, chapter: string): Promise<boolean> {
  if (laying.value || drillBlocker(chapter)) return false
  const t = pickDrill(chapter)
  if (!t) return false
  laying.value = true
  const day = store.career.day
  const count = store.drill.day === day ? store.drill.count + 1 : 1
  const seed = day * 1000 + count
  const before = store.drill.day === day ? dailyById[store.drill.id] : undefined
  store.daily.last[t.id] = day
  await queueDaily(async () => {
    await clearStack(ws, [t, before])
    await layOut(ws, t, problemOf(t.id, seed))
  })
  store.drill = { day, count, chapter, id: t.id, seed, done: false }
  laying.value = false
  return true
}

/** After every command at work, with the day's own problems. */
export async function checkDrill(ws: Workspace) {
  await dailyReady()
  const d = drill.value
  if (!d || d.done) return
  const ok = await d.problem.check({ ws, dir: d.dir }).catch(() => false)
  if (!ok || store.drill.id !== d.template.id || store.drill.done) return
  store.drill.done = true
  easeWeak(store.drill.chapter)
  const gained = addMastery(d.template.stack, (balance.daily.mastery[d.template.level] ?? 0) / 2)
  note(
    'angel',
    `비슷한 문제 통과 · ${d.template.title} · ${stackById[d.template.stack].name} +${gained.toFixed(1).replace(/\.0$/, '')}`,
  )
}

export function installDrillRules() {
  on('daily.missed', ({ templateId }) => addWeak(chapterOfProblem(templateId), 'daily'))
  on('daily.solved', ({ templateId }) => easeWeak(chapterOfProblem(templateId)))
}
