import { computed } from 'vue'
import { balance } from '../config/balance'
import { ANSWER, DAILY_DIR, Rand, dailyById, dailyPool, hashSeed } from '../data/daily'
import type { DailyProblem, DailyTemplate } from '../data/daily'
import { clearDailyData } from '../data/daily/data'
import { dropDailyTables } from '../data/daily/sql'
import { goldenById, goldenEvents, hellEvents } from '../data/golden'
import { duelById, duelId, hellRivals, mateById, mates, rivalById, rivals } from '../data/golden/friends'
import type { GoldenEvent, RushPart, RushProblem, RushTemplate } from '../data/golden'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { difficulty } from '../missions/difficulty'
import { openBelow } from '../os/windows'
import { displayPath } from '../terminal/io'
import { addBond } from './bond'
import { adjustCondition } from './condition'
import { isContestDay } from './contest'
import { clearStack, dailyDir, layOut, levelFor, openStacks, problemOf, queueDaily, removeTree } from './daily'
import { quietMoment } from './discipline'
import { chapterOfProblem } from './drill'
import { emit, on } from './events'
import { golden, rushTempo } from './goldenState'
import type { GoldenGrade, GoldenItem, GoldenMode, GoldenResult } from './goldenState'
import { workingNow } from './leave'
import { askExtra, countLevel, levelPay } from './level'
import type { EventKind, EventLevel } from './level'
import { addMastery, masteryOf } from './mastery'
import type { CoworkerId } from '../data/bond'
import { onPath } from './path'
import { isReviewDay } from './review'
import { sfx } from './sound'
import { adjustAffinity, note, store } from './store'
import { terminalBridge } from './terminalBridge'
import { earn, spend, won } from './wallet'
import { addWeak, easeWeak } from './weak'
import { inTraining } from './work'
import { mainWorkspace } from './workspaces'

/**
 * 골든 타임: something breaks and five short problems have to be solved before the real seconds run out.
 * Two of the five are problems the player has met before (복습). They are judged like the 오늘의 문제: the
 * terminal and the answer box write the same answer.txt. Nothing is lost by failing; what was left goes to
 * 약한 곳. It comes about once a week from 주니어 on, at a quiet moment, and can be passed over.
 * In 지옥회사 it is 지옥의 2분 instead: harder problems, less time, and failing or refusing has a price.
 */
const G = balance.golden
const SLOTS: (RushPart | 'review')[] = ['find', 'damage', 'review', 'review', 'act']
const DUEL: typeof SLOTS = ['review', 'review', 'review']
/** 이어달리기: the colleague shows this many first. */
const SHOWN = 2

const rushById: Record<string, RushTemplate> = Object.fromEntries(
  [...goldenEvents, ...hellEvents].flatMap((e) => e.problems.map((p) => [p.id, p])),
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
    // 지옥의 2분 asks the hardest ones the player can be given.
    (golden.hell ? t.level * 1000 : 0) +
    (store.daily.last[t.id] !== undefined ? 100 : 0) +
    (store.weak[chapterOfProblem(t.id) ?? '']?.points ?? 0)
  const out: DailyTemplate[] = []
  for (const t of pool.sort((a, b) => rank(b) - rank(a))) {
    if (out.length === count) break
    // Two of one stack would share their tables (and be the same kind of work twice).
    if (!out.some((o) => o.stack === t.stack || o.dir === t.dir)) out.push(t)
  }
  return out
}

/** The five problems of one rush, in order. */
export function pickRush(e: GoldenEvent, seed: number, slots = SLOTS): GoldenItem[] {
  const rnd = new Rand(seed)
  const open = openStacks(store.career.rank)
  const reviews = pickReviews(rnd, slots.filter((s) => s === 'review').length)
  const chosen: { id: string; review: boolean }[] = []
  for (const slot of slots) {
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

export const goldenEvent = computed(() => goldenById[golden.eventId] ?? duelById[golden.eventId] ?? null)
export const goldenNow = computed(() => {
  const item = golden.items[golden.at]
  if (!item) return null
  const template = templateOf(item.id)
  return { item, template, problem: problemFor(item), dir: dailyDir(template) }
})

/** The numbers of the rush in hand: 지옥의 2분 has its own. */
const rules = () => (golden.hell ? G.hell : G)
const usualSeconds = () => (difficulty.now === 'easy' ? rules().easySeconds : rules().seconds)
/** 어렵게 is the same for everyone, whatever the 난이도 of the hints. */
export function goldenSeconds(level: EventLevel = golden.level): number {
  if (level === 'normal') return usualSeconds()
  const { hard, extra } = balance.level
  const seconds = level === 'hard' ? rules().seconds * hard.time : usualSeconds() * extra.time
  return Math.round(seconds / 10) * 10
}
/** Which failures in a row count for the rush in hand. */
const kind = (): EventKind => (golden.hell ? 'hell' : golden.mode === 'duel' ? 'duel' : 'rush')
export const extraOffered = computed(() => askExtra(kind()))
export function pickLevel(level: EventLevel) {
  if (golden.phase !== 'offer' || (level === 'extra' && !extraOffered.value)) return
  golden.level = level
}
/** For each solved problem, and for being first. */
export const goldenCash = () => rules().cash * levelPay(golden.level)
/** The time left as a share of the usual time: more seconds do not make a rush pay more. */
function leftShare(): number {
  const usual = golden.level === 'extra' ? usualSeconds() : golden.total
  return Math.max(0, usual - (golden.total - golden.left)) / usual
}
export const hintSeconds = () => rules().hintSeconds
export const goldenMost = () => SLOTS.length * goldenCash() * 3

/** What a finished rush pays: each solved problem, times speed and streak once all of them are done. */
export function goldenResult(solved: number, all: number, leftShare: number, streak: number) {
  const base = solved * goldenCash()
  const whole = solved === all && all > 0
  const speed = whole ? Math.min(1, leftShare / G.fullSpeedAt) : 0
  const run = whole && all > 1 ? Math.max(0, streak - 1) / (all - 1) : 0
  const times = 1 + speed + run
  const grade: GoldenGrade = whole ? (times >= 2.5 ? 'S' : 'A') : solved * 2 > all ? 'B' : 'C'
  return { grade, base, speed, streak: run, pay: Math.round((base * times) / 1000) * 1000 }
}

/** 영혼 내기: a race for money both ways (지옥회사). */
export const betting = computed(() => !!rivalById[golden.eventId]?.bet)
export const duelPrize = () => (betting.value ? G.hell.betCash : G.duelCash) * levelPay(golden.level)

/** A race: what you solved, and more for being first. No multiplying. */
function duelResult(solved: number, first: boolean, prize: number) {
  const base = solved * goldenCash()
  const grade: GoldenGrade = first ? 'A' : solved > 1 ? 'B' : 'C'
  return { grade, base, speed: 0, streak: 0, pay: base + (first ? prize : 0) }
}

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** Can one come at this minute? (the day's own minute is decided apart) */
export function goldenDue(): boolean {
  return !onPath('black') && calmDay() && store.career.day - store.golden.lastDay >= G.everyDays
}
/** 지옥의 2분 today? Emergencies come every day there, so one of those does not keep it away. */
export function hellDue(): boolean {
  const { day, rank } = store.career
  return (
    onPath('black') &&
    !inTraining() &&
    rankIndex(rank) >= rankIndex('junior') &&
    day >= G.hell.everyDays &&
    day - store.hellRush.lastDay >= G.hell.everyDays &&
    !isContestDay(day) &&
    !isReviewDay(day) &&
    !store.review.due
  )
}
/** An ordinary working day at the office, with room for one. */
function calmDay(): boolean {
  const { day, rank } = store.career
  if (onPath('founder') || inTraining()) return false
  if (rankIndex(rank) < rankIndex('junior')) return false
  if (store.lastIncidentDay === day || isContestDay(day) || isReviewDay(day) || store.review.due) return false
  return true
}
/** 대결 or 이어달리기 today? Never close to a 골든 타임 alone, so the two do not pile up. */
export function friendDue(): boolean {
  const { day } = store.career
  // 영혼 내기: on a day without a 지옥의 2분, and only after the first of those.
  if (onPath('black')) {
    const { lastDay, count } = store.hellRush
    return count > 0 && day > lastDay && day - store.duels.lastDay >= G.hell.betDays && calmDay()
  }
  const { lastDay, count } = store.golden
  return count > 0 && day - store.duels.lastDay >= G.friendDays && day - lastDay >= G.friendGap && calmDay()
}
/** The minute of the day it comes: a different one each time, the same after a reload. */
export const goldenMinute = (day: number) => new Rand(hashSeed(`${store.daily.salt}:${day}:golden`)).int(G.from, G.to)

export function offerGolden(id = goldenEvents[store.golden.count % goldenEvents.length]!.id): boolean {
  if (golden.phase !== 'idle' || !goldenById[id]) return false
  store.golden.lastDay = store.career.day
  open(id, 'rush', '')
  return true
}

/** 마도진's call: the events of 지옥회사 in turn. */
export function offerHell(id = hellEvents[store.hellRush.count % hellEvents.length]!.id): boolean {
  if (golden.phase !== 'idle' || !hellEvents.some((e) => e.id === id)) return false
  store.hellRush.lastDay = store.career.day
  open(id, 'rush', 'devil', true)
  return true
}

/** 대결 and 이어달리기 come in turns, each time with the next colleague. */
export function offerFriend(mode: GoldenMode = store.duels.count % 2 ? 'relay' : 'duel'): boolean {
  if (golden.phase !== 'idle') return false
  const n = store.duels.count++
  const turn = Math.floor(n / 2)
  store.duels.lastDay = store.career.day
  if (onPath('black')) {
    const r = hellRivals[n % hellRivals.length]!
    open(duelId(r), 'duel', r.who)
    return true
  }
  if (mode === 'duel') {
    const r = rivals[turn % rivals.length]!
    open(duelId(r), 'duel', r.who)
  } else
    open(goldenEvents[(store.golden.count + 2) % goldenEvents.length]!.id, 'relay', mates[turn % mates.length]!.who)
  return true
}

function open(id: string, mode: GoldenMode, mate: string, hell = false) {
  Object.assign(golden, { eventId: id, mode, mate, hell, rival: [], level: 'normal' })
  golden.result = null
  golden.items = []
  golden.phase = 'offer'
  emit('golden.offered', { id })
}

export function passGolden() {
  if (golden.phase !== 'offer') return
  golden.phase = 'idle'
  if (golden.hell) {
    adjustAffinity('devil', -G.hell.refuse)
    return note('devil', '못 하겠다고? 기억해 둘게.')
  }
  if (golden.mode === 'duel') return note(golden.mate as CoworkerId, '다음에 한 판 해요!')
  note('taesik', '이번 건은 저희가 볼게요. 하던 일 계속하세요.')
}

function itemsFor(e: GoldenEvent, seed: number): GoldenItem[] {
  if (golden.mode === 'duel') return pickRush(e, seed, DUEL)
  const items = pickRush(e, seed)
  return golden.mode === 'relay' ? items.map((i, at) => ({ ...i, shown: at < SHOWN })) : items
}

/** When the other one has each problem done: about their pace, quicker against a higher rank. */
export function rivalTimes(seed: number): number[] {
  const rnd = new Rand(hashSeed(`${seed}:rival`))
  const pace = rivalById[golden.eventId]?.pace ?? 50
  const rank = Math.max(0, rankIndex(store.career.rank) - rankIndex('junior'))
  const each = pace * (1 - 0.06 * rank) * (goldenSeconds() / G.seconds)
  let at = 0
  return DUEL.map(() => (at += (each * rnd.int(80, 120)) / 100))
}
/** Seconds since the start, and how many the other one has done by now. */
export const rivalDone = computed(() => golden.rival.filter((s) => s <= golden.total - golden.left).length)

/** 이어달리기: seen how the colleague did it, on to the next. */
export function watchNext() {
  const now = goldenNow.value
  if (golden.phase !== 'run' || !now?.item.shown) return
  now.item.state = 'solved'
  golden.gauge = Math.min(99, golden.gauge + 10)
  next()
}

/** Where this rush is counted. */
const book = () => (golden.hell ? store.hellRush : store.golden)

/** Where the terminal was before, to go back to. */
let cameFrom = ''
let timer: ReturnType<typeof setInterval> | undefined

export async function startGolden(seed = hashSeed(`${store.daily.salt}:${store.career.day}:${store.golden.count}`)) {
  const e = goldenEvent.value
  if (golden.phase !== 'offer' || !e) return
  Object.assign(golden, {
    phase: 'ready',
    items: itemsFor(e, seed),
    rival: golden.mode === 'duel' ? rivalTimes(seed) : [],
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
  if (golden.mode === 'rush') book().count++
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
  // Nobody hurries you while a colleague shows how.
  if (golden.phase !== 'run' || goldenNow.value?.item.shown) return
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
  if (!now) return
  void moveTerminal(now.dir).then(async () => {
    if (now.item.shown) await showHow(now.problem.hint)
  })
}
/** The colleague's command, typed in the terminal for you to see what it prints. */
async function showHow(hint: string) {
  const command = /`([^`]+)`/.exec(hint)?.[1]
  if (command) await terminalBridge.type?.(command)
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
  if (golden.phase !== 'run' || !now || now.item.shown || checking) return false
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
    takeSeconds(rules().wrongSeconds)
  }
  return ok
}

export function hintGolden() {
  if (golden.phase !== 'run' || golden.hint) return
  golden.hint = true
  golden.slipped = true
  golden.streak = 0
  takeSeconds(rules().hintSeconds)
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
  // What a colleague showed is not yours to be paid for.
  const mine = golden.items.filter((i) => !i.shown)
  const solved = mine.filter((i) => i.state === 'solved').length
  const all = mine.length
  const duel = golden.mode === 'duel'
  const won1st = duel && solved === all && golden.total - golden.left < golden.rival[golden.rival.length - 1]!
  const r = duel ? duelResult(solved, won1st, duelPrize()) : goldenResult(solved, all, leftShare(), golden.bestStreak)
  const missed = golden.items.filter((i) => i.state !== 'solved')
  for (const i of missed) addWeak(templateOf(i.id).chapter ?? chapterOfProblem(i.id), 'golden')
  const best = book().best
  const record = golden.mode === 'rush' && r.pay > best.pay
  if (record) book().best = { grade: r.grade, pay: r.pay, left: Math.floor(golden.left) }
  if (won1st) store.duels.wins++
  if (golden.mode !== 'rush') addBond(golden.mate as CoworkerId, G.friendBond)
  if (solved === all) {
    if (golden.mode === 'rush') book().cleared++
    golden.gauge = 100
  }
  const cost = golden.hell ? hellEnd(solved, solved === all) : null
  countLevel(kind(), golden.level, golden.hell ? !!cost : duel ? !won1st : r.grade === 'C')
  const stake = betting.value && !won1st ? Math.min(G.hell.bet, Math.max(0, store.wallet.cash)) : 0
  if (stake) spend(stake, '영혼 내기 · 잃은 판돈')
  const result: GoldenResult = {
    ...r,
    solved,
    left: Math.floor(golden.left),
    record,
    cost,
    won: duel ? won1st : null,
    stake,
    missed: missed.map((i) => templateOf(i.id).title),
  }
  golden.result = result
  golden.phase = 'result'
  const title = goldenEvent.value!.title
  if (r.pay) earn(r.pay, `${betting.value ? '영혼 내기' : duel ? '한 판 대결' : '긴급 대응 수당'} · ${title}`)
  if (duel)
    note(
      golden.mate as CoworkerId,
      `${won1st ? '이겼어요' : '졌어요'} · ${solved}/${all}${r.pay ? ` · +${won(r.pay)}` : ''}`,
    )
  else
    note(
      golden.hell ? 'devil' : 'taesik',
      `${golden.hell ? '지옥의 2분' : '골든 타임'} 「${title}」 ${r.grade} 등급 · ${solved}/${all}${r.pay ? ` · +${won(r.pay)}` : ''}`,
    )
  emit('golden.finished', { id: golden.eventId, grade: r.grade })
  await moveTerminal(cameFrom || store.cwd)
  await queueDaily(clearRush)
}

/** Close the card at the end: back to the day where it stopped. */
export function closeGolden() {
  if (golden.phase !== 'result') return
  golden.phase = 'idle'
}

/** What 지옥의 2분 leaves behind: 마도진 a little pleased, or a price (never more money than there is). */
function hellEnd(solved: number, whole: boolean): GoldenResult['cost'] {
  if (whole) adjustAffinity('devil', G.hell.cleared)
  if (solved >= G.hell.pass) return null
  const { fail } = G.hell
  const cost = { ...fail, won: Math.min(fail.won, Math.max(0, store.wallet.cash)) }
  store.hellRush.failed++
  if (cost.won) spend(cost.won, '감봉 · 지옥의 2분')
  adjustCondition(-fail.condition)
  adjustAffinity('devil', -fail.affinity)
  return cost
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
    const hell = hellDue()
    const friend = !hell && !goldenDue() && friendDue()
    if ((!hell && !goldenDue() && !friend) || !workingNow(minute) || !quietMoment()) return
    if (store.boss.id && store.boss.id === store.work.current && store.boss.lostDay === null) return
    if (hell) offerHell()
    else if (friend) offerFriend()
    else offerGolden()
  })
}

export { golden, mateById, rushTempo }
