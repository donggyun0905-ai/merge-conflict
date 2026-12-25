import { computed } from 'vue'
import { balance } from '../config/balance'
import { DAILY_DIR, Rand, dailyById, dailyPool, hashSeed, stackMentor } from '../data/daily'
import type { DailyCtx, DailyProblem, DailyStep, DailyTemplate } from '../data/daily'
import { clearDailyData } from '../data/daily/data'
import { dropDailyTables } from '../data/daily/sql'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { stackById } from '../data/stacks'
import type { StackId } from '../data/stacks'
import type { StaffId } from '../data/staff'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { emit, on } from './events'
import { addMastery } from './mastery'
import { note, say, stamp, store } from './store'
import { earn, won } from './wallet'

/**
 * Daily missions (오늘의 문제). Each morning a few small problems are picked for the stacks
 * the player's rank works in, at a difficulty that follows the stack's mastery, never one given
 * in the last week. Coworkers send them in the messenger, the portal lists them, and the work PC
 * checks the result after every command. They are gone the next morning.
 */
const D = balance.daily

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** Stacks that are part of daily work at `rank` (and have templates). */
export function openStacks(rank: RankId): StackId[] {
  const at = rankIndex(rank)
  const withTemplates = new Set(dailyPool.map((t) => t.stack))
  return [...withTemplates].filter((s) => rankIndex(stackById[s].opens) <= at)
}

/** The difficulty that fits a mastery (0 ~ 100). */
export function levelFor(mastery: number): 1 | 2 | 3 {
  return mastery < D.levelAt[0]! ? 1 : mastery < D.levelAt[1]! ? 2 : 3
}

export interface PickInput {
  day: number
  rank: RankId
  /** Template id → the day it was last given. */
  last: Record<string, number>
  mastery: Partial<Record<StackId, number>>
  seed: number
}

/**
 * The problems for one day. A template given within `noRepeatDays`, or a bank problem given at
 * all, is never picked while another is free; among the rest, stacks not yet picked today come
 * first, then the source (bank or template, by `bankShare`), then the level closest to the stack's
 * mastery, then chance.
 */
export function pickDaily({ day, rank, last, mastery, seed }: PickInput): DailyTemplate[] {
  const rnd = new Rand(seed)
  const open = new Set(openStacks(rank))
  const pool = dailyPool.filter((t) => open.has(t.stack))
  const count = Math.min(D.perDay[rank] ?? 3, pool.length)
  const chosen: DailyTemplate[] = []
  const lastDay = (t: DailyTemplate) => last[t.id] ?? -Infinity
  for (let k = 0; k < count; k++) {
    const left = pool.filter((t) => !chosen.includes(t))
    const free = (t: DailyTemplate) => (t.bank ? last[t.id] === undefined : lastDay(t) <= day - D.noRepeatDays)
    let cands = left.filter(free)
    if (!cands.length) {
      const oldest = Math.min(...left.map(lastDay))
      cands = left.filter((t) => lastDay(t) === oldest)
    }
    const newStack = cands.filter((t) => !chosen.some((c) => c.stack === t.stack))
    if (newStack.length) cands = newStack
    const fromBank = cands.filter((t) => t.bank)
    if (fromBank.length && fromBank.length < cands.length)
      cands = rnd.next() < D.bankShare ? fromBank : cands.filter((t) => !t.bank)
    const miss = (t: DailyTemplate) => Math.abs(t.level - levelFor(mastery[t.stack] ?? 0))
    const best = Math.min(...cands.map(miss))
    chosen.push(rnd.pick(cands.filter((t) => miss(t) === best)))
  }
  return chosen
}

const itemSeed = (day: number, id: string) => hashSeed(`${store.daily.salt}:${day}:${id}`)

/** A template's problem for a seed (made again whenever needed: the same seed, the same problem). */
const made = new Map<string, DailyProblem>()
export function problemOf(id: string, seed: number): DailyProblem {
  const key = `${id}:${seed}`
  let p = made.get(key)
  if (!p) {
    p = dailyById[id]!.make(new Rand(seed))
    made.set(key, p)
    if (made.size > 64) made.delete(made.keys().next().value!)
  }
  return p
}

export const dailyDir = (t: DailyTemplate) => `${DAILY_DIR}/${t.dir}`
const ctxOf = (ws: Workspace, t: DailyTemplate): DailyCtx => ({ ws, dir: dailyDir(t) })

/** Today's problems for the portal card. */
export const dailyToday = computed(() =>
  store.daily.day === store.career.day
    ? store.daily.items.flatMap((item) => {
        // A server problem this browser no longer has (cleared storage, offline): left off the card.
        const t = dailyById[item.id]
        if (!t) return []
        return [{ ...item, template: t, problem: problemOf(item.id, item.seed), dir: dailyDir(t), mentor: mentorOf(t) }]
      })
    : [],
)

/** The streak still alive: today's or yesterday's full set continues it. */
export const dailyStreak = computed(() => {
  const d = store.daily
  return d.lastFullDay === d.day || (d.lastFullDay > 0 && d.lastFullDay === d.prevDay) ? d.streak : 0
})

const mentorOf = (t: DailyTemplate): StaffId => stackMentor[t.stack] ?? 'angel'

export async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

/** Lay out one problem's folder, files and data. */
export const layOut = (ws: Workspace, t: DailyTemplate, p: DailyProblem) => layAll(ws, dailyDir(t), p)

/** The same into any folder (a clue of the case book). */
export async function layAll(ws: Workspace, dir: string, p: Pick<DailyProblem, 'files' | 'setup'>) {
  await removeTree(ws.disk, dir)
  await ws.disk.mkdirp(dir)
  for (const [path, text] of Object.entries(p.files ?? {})) {
    const full = `${dir}/${path}`
    await ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await ws.disk.writeText(full, text)
  }
  await p.setup?.({ ws, dir })
}

/** Clear yesterday's problems (files, python runs, daily_* tables, daily data) for `stacks`. */
export async function clearDaily(ws: Workspace, stacks: StackId[]) {
  await removeTree(ws.disk, DAILY_DIR)
  const runs = ws.pythonRuns
  for (let i = runs.length - 1; i >= 0; i--) if (runs[i]!.script.startsWith(`${DAILY_DIR}/`)) runs.splice(i, 1)
  if (stacks.includes('sql')) await dropDailyTables(ws.db)
  await clearDailyData(ws.disk, {
    redis: stacks.includes('redis'),
    mongo: stacks.includes('mongo'),
    kafka: stacks.includes('kafka'),
  })
}

/** Clear only these problems (a 비슷한 문제 taken during the day): their folders, runs and shared data. */
export async function clearStack(ws: Workspace, templates: (DailyTemplate | undefined)[]) {
  for (const t of templates) {
    if (!t) continue
    await removeTree(ws.disk, dailyDir(t))
    const runs = ws.pythonRuns
    for (let i = runs.length - 1; i >= 0; i--) if (runs[i]!.script.startsWith(`${dailyDir(t)}/`)) runs.splice(i, 1)
    if (t.stack === 'sql') await dropDailyTables(ws.db)
    await clearDailyData(ws.disk, {
      redis: t.stack === 'redis',
      mongo: t.stack === 'mongo',
      kafka: t.stack === 'kafka',
    })
  }
}

/** Setting up the morning's problems; checks wait for it. */
let preparing: Promise<void> = Promise.resolve()
export const dailyReady = () => preparing
/** Lay something else out after whatever is being laid out now. */
export function queueDaily(work: () => Promise<void>): Promise<void> {
  preparing = preparing.then(work).catch((e: unknown) => console.error('문제 준비 실패', e))
  return preparing
}

/** Resolves once today's problems are laid out on the work PC. */
export const dailyPrepared = (): Promise<void> => preparing

/** Morning: pick today's problems, tell the player, and lay them out on the work PC. */
export function startDaily(day: number, ws: Workspace): Promise<void> {
  const d = store.daily
  if (day < D.fromDay || d.day === day) return preparing
  const before = d.items.map((i) => dailyById[i.id]?.stack).filter((s): s is StackId => !!s)
  // The extra problem of yesterday sits in the same folder and data.
  const extra = dailyById[store.drill.id]?.stack
  if (extra) before.push(extra)
  for (const i of d.items) if (!i.done) emit('daily.missed', { templateId: i.id })
  // Yesterday's set left unsolved: the run is over.
  if (d.lastFullDay !== d.day) d.streak = 0
  const picked = pickDaily({
    day,
    rank: store.career.rank,
    last: d.last,
    mastery: store.mastery.level,
    seed: hashSeed(`${d.salt}:${day}:pick`),
  })
  d.prevDay = d.day
  d.day = day
  d.items = picked.map((t) => ({ id: t.id, seed: itemSeed(day, t.id), done: false }))
  for (const t of picked) d.last[t.id] = day
  for (const t of picked) {
    const p = problemOf(t.id, itemSeed(day, t.id))
    store.messages.push({
      from: mentorOf(t),
      time: stamp(),
      text: `오늘의 문제 · ${t.title}\n${p.text}\n폴더: ~/daily/${t.dir}`,
    })
  }
  const stacks = [...new Set([...before, ...picked.map((t) => t.stack)])]
  const items = d.items.map((i) => ({ ...i }))
  preparing = preparing.then(async () => {
    try {
      await clearDaily(ws, stacks)
      for (const i of items) {
        const t = dailyById[i.id]
        if (t) await layOut(ws, t, problemOf(i.id, i.seed))
      }
    } catch (e) {
      console.error('오늘의 문제 준비 실패', e)
    }
  })
  return preparing
}

/** After every command at work: a problem whose result is now right is solved. */
export async function checkDaily(ws: Workspace) {
  await preparing
  const d = store.daily
  if (d.day !== store.career.day) return
  for (const item of d.items) {
    if (item.done) continue
    const t = dailyById[item.id]
    if (!t) continue
    const ok = await problemOf(item.id, item.seed)
      .check(ctxOf(ws, t))
      .catch(() => false)
    if (ok && !item.done) solved(item, t)
  }
}

function solved(item: { done: boolean }, t: DailyTemplate) {
  item.done = true
  const cash = D.cash[t.level] ?? 0
  const gained = addMastery(t.stack, D.mastery[t.level] ?? 0)
  earn(cash, `오늘의 문제 · ${t.title}`)
  const parts = [`${stackById[t.stack].name} +${gained.toFixed(1).replace(/\.0$/, '')}`, `+${won(cash)}`]
  note(mentorOf(t), `오늘의 문제 통과 · ${t.title} · ${parts.join(' · ')}`)
  emit('daily.solved', { templateId: t.id, stack: t.stack })
  const d = store.daily
  if (!d.items.every((i) => i.done)) return
  d.streak = d.lastFullDay > 0 && d.lastFullDay === d.prevDay ? d.streak + 1 : 1
  d.lastFullDay = d.day
  d.best = Math.max(d.best, d.streak)
  const bonus = D.streakRewards[d.streak]
  if (bonus) {
    earn(bonus, `오늘의 문제 ${d.streak}일 연속`)
    say('angel', `오늘의 문제를 ${d.streak}일 연속으로 다 풀었네요! 보너스 ${won(bonus)} 넣어 뒀어요.`)
  }
}

/** The steps that solve a problem (tests, and the dev panel). */
export async function solutionOf(ws: Workspace, id: string, seed: number): Promise<DailyStep[]> {
  const p = problemOf(id, seed)
  return typeof p.solve === 'function' ? p.solve(ctxOf(ws, dailyById[id]!)) : p.solve
}

export function installDailyRules(ws: () => Workspace) {
  on('day.started', ({ day }) => void startDaily(day, ws()))
}
