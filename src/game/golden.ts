import { computed } from 'vue'
import { balance } from '../config/balance'
import { ANSWER, DAILY_DIR, Rand, dailyById, dailyPool, hashSeed } from '../data/daily'
import type { DailyProblem, DailyTemplate } from '../data/daily'
import { clearDailyData } from '../data/daily/data'
import { dropDailyTables } from '../data/daily/sql'
import { goldenById, goldenEvents } from '../data/golden'
import type { GoldenEvent, RushPart, RushProblem, RushTemplate } from '../data/golden'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { difficulty } from '../missions/difficulty'
import { openBelow } from '../os/windows'
import { displayPath } from '../terminal/io'
import { isContestDay } from './contest'
import { clearStack, dailyDir, layOut, levelFor, openStacks, problemOf, queueDaily, removeTree } from './daily'
import { quietMoment } from './discipline'
import { chapterOfProblem } from './drill'
import { emit, on } from './events'
import { golden, rushTempo } from './goldenState'
import type { GoldenGrade, GoldenItem, GoldenResult } from './goldenState'
import { workingNow } from './leave'
import { addMastery, masteryOf } from './mastery'
import { onPath } from './path'
import { isReviewDay } from './review'
import { sfx } from './sound'
import { note, store } from './store'
import { terminalBridge } from './terminalBridge'
import { earn, won } from './wallet'
import { addWeak, easeWeak } from './weak'
import { inTraining } from './work'
import { mainWorkspace } from './workspaces'

/**
 * 골든 타임: something breaks and five short problems have to be solved before the real seconds run out.
 * Two of the five are problems the player has met before (복습). They are judged like the 오늘의 문제: the
 * terminal and the answer box write the same answer.txt. Nothing is lost by failing; what was left goes to
 * 약한 곳. It comes about once a week from 주니어 on, at a quiet moment, and can be passed over.
 */
const G = balance.golden
const SLOTS: (RushPart | 'review')[] = ['find', 'damage', 'review', 'review', 'act']

const rushById: Record<string, RushTemplate> = Object.fromEntries(
  goldenEvents.flatMap((e) => e.problems.map((p) => [p.id, p])),
)
const templateOf = (id: string): RushTemplate | DailyTemplate => (rushById[id] ?? dailyById[id])!
const made = new Map<string, RushProblem>()
function problemFor(item: GoldenItem): RushProblem {
  if (item.review) {
    const p = problemOf(item.id, item.seed)
    return answersInFile(p) ? { ...p, ask: '답' } : p
  }
  const key = `${item.id}:${item.seed}`
  if (!made.has(key)) made.set(key, rushById[item.id]!.make(new Rand(item.seed)))
  return made.get(key)!
}

/** Room for the panel at the top of the desktop (px). */
const PANEL = 214

/** The one line that solves it, or null when it takes more than that. */
function oneLine(p: DailyProblem): string | null {
  if (!Array.isArray(p.solve) || p.solve.length !== 1) return null
  const step = p.solve[0]!
  return 'sh' in step ? step.sh : 'sql' in step ? step.sql : null
}
const answersInFile = (p: DailyProblem) => /> answer\.txt$/.test(oneLine(p) ?? '')

/** Too slow to start for a race against seconds. */
const SLOW = ['python', 'duck']
/** A review problem is one command, and not a long one. */
const LONGEST = 90
const shortIds = new Map<string, boolean>()
export function shortEnough(t: DailyTemplate): boolean {
  if (SLOW.includes(t.stack)) return false
  let ok = shortIds.get(t.id)
  if (ok === undefined) {
    const p = problemOf(t.id, 1)
    const line = oneLine(p)
    // No seconds to look a table up: the text names it (the daily ones may leave that to the player).
    const named = t.stack !== 'sql' || (p.text.match(/daily_\w+/g) ?? []).some((n) => line?.includes(n))
    ok = !!line && line.length <= LONGEST && !line.includes('\n') && !/python|duckdb/.test(line) && named
    shortIds.set(t.id, ok)
  }
  return ok
}

const today = () => (store.daily.day === store.career.day ? store.daily.items : [])

/** Problems to take again: met before first, then the player's weak chapters, then chance. */
export function pickReviews(rnd: Rand, count: number): DailyTemplate[] {
  const open = openStacks(store.career.rank)
  const drill = store.drill.day === store.career.day ? store.drill : null
  const todays = new Set([...today().map((i) => i.id), drill?.id])
  // The day's unsolved problems keep their tables and keys: nothing else of that stack is laid out.
  const busy = new Set([
    ...today()
      .filter((i) => !i.done)
      .map((i) => dailyById[i.id]?.stack),
    drill && !drill.done ? dailyById[drill.id]?.stack : undefined,
  ])
  const pool = rnd.shuffle(
    dailyPool.filter(
      (t) =>
        open.includes(t.stack) &&
        t.level <= levelFor(masteryOf(t.stack)) &&
        !todays.has(t.id) &&
        !busy.has(t.stack) &&
        shortEnough(t),
    ),
  )
  const rank = (t: DailyTemplate) =>
    (store.daily.last[t.id] !== undefined ? 100 : 0) + (store.weak[chapterOfProblem(t.id) ?? '']?.points ?? 0)
  const out: DailyTemplate[] = []
  for (const t of pool.sort((a, b) => rank(b) - rank(a))) {
    if (out.length === count) break
    // Two of one stack would share their tables (and be the same kind of work twice).
    if (!out.some((o) => o.stack === t.stack || o.dir === t.dir)) out.push(t)
  }
  return out
}

/** The five problems of one rush, in order. */
export function pickRush(e: GoldenEvent, seed: number): GoldenItem[] {
  const rnd = new Rand(seed)
  const open = openStacks(store.career.rank)
  const reviews = pickReviews(rnd, SLOTS.filter((s) => s === 'review').length)
  const chosen: { id: string; review: boolean }[] = []
  for (const slot of SLOTS) {
    const review = slot === 'review' ? reviews.shift() : undefined
    if (review) {
      chosen.push({ id: review.id, review: true })
      continue
    }
    const own = e.problems.filter((p) => open.includes(p.stack) && !chosen.some((c) => c.id === p.id))
    // Nothing to take again (every stack is busy today): one more of the event's own.
    const fits = slot === 'review' ? own.filter((p) => p.part !== 'act') : own.filter((p) => p.part === slot)
    const from = fits.length ? fits : own
    if (from.length) chosen.push({ id: rnd.pick(from).id, review: false })
  }
  return chosen.map((c, i) => ({ ...c, seed: hashSeed(`${seed}:${i}:${c.id}`), state: 'todo' as const }))
}

export const goldenEvent = computed(() => goldenById[golden.eventId] ?? null)
export const goldenNow = computed(() => {
  const item = golden.items[golden.at]
  if (!item) return null
  const template = templateOf(item.id)
  return { item, template, problem: problemFor(item), dir: dailyDir(template) }
})

export const goldenSeconds = () => (difficulty.now === 'easy' ? G.easySeconds : G.seconds)
export const goldenMost = SLOTS.length * G.cash * 3

/** What a finished rush pays: each solved problem, times speed and streak once all of them are done. */
export function goldenResult(solved: number, all: number, leftShare: number, streak: number) {
  const base = solved * G.cash
  const whole = solved === all && all > 0
  const speed = whole ? Math.min(1, leftShare / G.fullSpeedAt) : 0
  const run = whole && all > 1 ? Math.max(0, streak - 1) / (all - 1) : 0
  const times = 1 + speed + run
  const grade: GoldenGrade = whole ? (times >= 2.5 ? 'S' : 'A') : solved * 2 > all ? 'B' : 'C'
  return { grade, base, speed, streak: run, pay: Math.round((base * times) / 1000) * 1000 }
}

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** Can one come at this minute? (the day's own minute is decided apart) */
export function goldenDue(): boolean {
  const { day, rank } = store.career
  if (onPath('founder') || onPath('black') || inTraining()) return false
  if (rankIndex(rank) < rankIndex('junior')) return false
  if (store.lastIncidentDay === day || isContestDay(day) || isReviewDay(day) || store.review.due) return false
  return day - store.golden.lastDay >= G.everyDays
}
/** The minute of the day it comes: a different one each time, the same after a reload. */
export const goldenMinute = (day: number) => new Rand(hashSeed(`${store.daily.salt}:${day}:golden`)).int(G.from, G.to)

export function offerGolden(id = goldenEvents[store.golden.count % goldenEvents.length]!.id): boolean {
  if (golden.phase !== 'idle' || !goldenById[id]) return false
  store.golden.lastDay = store.career.day
  golden.eventId = id
  golden.result = null
  golden.items = []
  golden.phase = 'offer'
  emit('golden.offered', { id })
  return true
}

export function passGolden() {
  if (golden.phase !== 'offer') return
  golden.phase = 'idle'
  note('taesik', '이번 건은 저희가 볼게요. 하던 일 계속하세요.')
}

/** Where the terminal was before, to go back to. */
let cameFrom = ''
let timer: ReturnType<typeof setInterval> | undefined

export async function startGolden(seed = hashSeed(`${store.daily.salt}:${store.career.day}:${store.golden.count}`)) {
  const e = goldenEvent.value
  if (golden.phase !== 'offer' || !e) return
  Object.assign(golden, {
    phase: 'ready',
    items: pickRush(e, seed),
    at: 0,
    total: goldenSeconds(),
    left: goldenSeconds(),
    countdown: 3,
    streak: 0,
    bestStreak: 0,
    gauge: 60,
    hint: false,
    slipped: false,
    lost: { n: 0, seconds: 0 },
  })
  store.golden.count++
  cameFrom = store.cwd
  store.view = 'computer'
  // Below the panel with the clock (GoldenTime.vue).
  openBelow('terminal', PANEL)
  const laid = queueDaily(async () => {
    await clearOwn()
    for (const item of golden.items) {
      const t = templateOf(item.id)
      if (item.review) await clearStack(mainWorkspace, [t])
      // One that cannot be laid out must not take the ones after it along.
      await layOut(mainWorkspace, t, problemFor(item)).catch((e: unknown) =>
        console.error('골든 타임 준비 실패', item.id, e),
      )
    }
  })
  for (; golden.countdown > 0; golden.countdown--) {
    sfx('tick')
    await wait(800)
  }
  await laid
  golden.phase = 'run'
  goTo()
  runTimer()
}

let wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
let runTimer = () => {
  let last = Date.now()
  clearInterval(timer)
  timer = setInterval(() => {
    const now = Date.now()
    const passed = (now - last) / 1000
    last = now
    if (!document.hidden) passSeconds(passed)
  }, 100)
}
/** Tests count the seconds themselves. */
export function useGoldenClock(w: typeof wait, run: () => void) {
  wait = w
  runTimer = run
}

/** Real seconds go by. */
export function passSeconds(seconds: number) {
  if (golden.phase !== 'run') return
  const before = Math.ceil(golden.left)
  golden.left = Math.max(0, golden.left - seconds)
  golden.gauge = Math.max(8, golden.gauge - (seconds * 130) / golden.total)
  const after = Math.ceil(golden.left)
  if (after < before && after <= 10 && after > 0) sfx('tick')
  if (golden.left <= 0) void finishGolden()
}
function takeSeconds(seconds: number) {
  golden.lost = { n: golden.lost.n + 1, seconds }
  passSeconds(seconds)
}

/** Move the terminal to the problem in hand, the way a person would (cd). */
function goTo() {
  const now = goldenNow.value
  if (now) void moveTerminal(now.dir)
}
async function moveTerminal(dir: string) {
  await terminalBridge.type?.(`cd ${displayPath(dir)}`)
  // No terminal on screen (or one still starting): it opens there.
  if (store.cwd !== dir) store.cwd = dir
}

let checking = false
/** After every command at work, and after the answer box. True once the problem in hand is right. */
export async function checkGolden(): Promise<boolean> {
  const now = goldenNow.value
  if (golden.phase !== 'run' || !now || checking) return false
  checking = true
  const ok = await now.problem.check({ ws: mainWorkspace, dir: now.dir }).catch(() => false)
  checking = false
  // The time may have run out, or the problem been skipped, while it was looked at.
  if (!ok || golden.phase !== 'run' || goldenNow.value?.item !== now.item) return false
  now.item.state = 'solved'
  golden.streak = golden.slipped ? 0 : golden.streak + 1
  golden.bestStreak = Math.max(golden.bestStreak, golden.streak)
  golden.gauge = Math.min(99, golden.gauge + 16)
  const chapter = now.template.chapter ?? chapterOfProblem(now.item.id)
  easeWeak(chapter)
  addMastery(now.template.stack, (balance.daily.mastery[now.template.level] ?? 0) * G.masteryShare)
  emit('golden.solved', { problemId: now.item.id, streak: golden.streak })
  next()
  return true
}

/** The answer box: the same answer.txt the terminal would write. */
export async function answerGolden(text: string): Promise<boolean> {
  const now = goldenNow.value
  if (golden.phase !== 'run' || !now?.problem.ask || !text.trim()) return false
  await mainWorkspace.disk.writeText(`${now.dir}/${ANSWER}`, `${text.trim()}\n`)
  const ok = await checkGolden()
  if (!ok && golden.phase === 'run' && goldenNow.value?.item === now.item) {
    golden.streak = 0
    golden.slipped = true
    emit('golden.wrong', {})
    takeSeconds(G.wrongSeconds)
  }
  return ok
}

export function hintGolden() {
  if (golden.phase !== 'run' || golden.hint) return
  golden.hint = true
  golden.slipped = true
  golden.streak = 0
  takeSeconds(G.hintSeconds)
}

export function skipGolden() {
  const now = goldenNow.value
  if (golden.phase !== 'run' || !now) return
  now.item.state = 'skipped'
  golden.streak = 0
  next()
}

function next() {
  golden.hint = false
  golden.slipped = false
  golden.at++
  if (golden.at >= golden.items.length) void finishGolden()
  else goTo()
}

export async function finishGolden() {
  if (golden.phase !== 'run') return
  clearInterval(timer)
  const solved = golden.items.filter((i) => i.state === 'solved').length
  const all = golden.items.length
  const r = goldenResult(solved, all, golden.left / golden.total, golden.bestStreak)
  const missed = golden.items.filter((i) => i.state !== 'solved')
  for (const i of missed) addWeak(templateOf(i.id).chapter ?? chapterOfProblem(i.id), 'golden')
  const best = store.golden.best
  const record = r.pay > best.pay
  if (record) store.golden.best = { grade: r.grade, pay: r.pay, left: Math.floor(golden.left) }
  if (solved === all) {
    store.golden.cleared++
    golden.gauge = 100
  }
  const result: GoldenResult = {
    ...r,
    solved,
    left: Math.floor(golden.left),
    record,
    missed: missed.map((i) => templateOf(i.id).title),
  }
  golden.result = result
  golden.phase = 'result'
  const title = goldenEvent.value!.title
  if (r.pay) earn(r.pay, `긴급 대응 수당 · ${title}`)
  note('taesik', `골든 타임 「${title}」 ${r.grade} 등급 · ${solved}/${all}${r.pay ? ` · +${won(r.pay)}` : ''}`)
  emit('golden.finished', { id: golden.eventId, grade: r.grade })
  await moveTerminal(cameFrom || store.cwd)
  await queueDaily(clearRush)
}

/** Close the card at the end: back to the day where it stopped. */
export function closeGolden() {
  if (golden.phase !== 'result') return
  golden.phase = 'idle'
}

/** The events' own folders, tables and keys. */
async function clearOwn() {
  for (const t of Object.values(rushById)) await removeTree(mainWorkspace.disk, `${DAILY_DIR}/${t.dir}`)
  await dropDailyTables(mainWorkspace.db, 'rush')
  await clearDailyData(mainWorkspace.disk, { redis: true }, 'rush')
}
async function clearRush() {
  await clearOwn()
  await clearStack(
    mainWorkspace,
    golden.items.filter((i) => i.review).map((i) => dailyById[i.id]),
  )
}

export function installGoldenRules() {
  on('clock.tick', ({ minute }) => {
    if (golden.phase !== 'idle' || minute < goldenMinute(store.career.day) || minute > G.to + 30) return
    if (!goldenDue() || !workingNow(minute) || !quietMoment()) return
    if (store.boss.id && store.boss.id === store.work.current && store.boss.lostDay === null) return
    offerGolden()
  })
}

export { golden, rushTempo }
