import { computed, reactive } from 'vue'
import { balance } from '../config/balance'
import { contestProblemById, contestProblems, rivals } from '../data/contest'
import type { ContestProblem, Level } from '../data/contest'
import { judge } from '../contest/judge'
import type { ContestLang, JudgeResult } from '../contest/judge'
import { contestPy } from '../data/contestPy'
import { emit, on } from './events'
import { adjustAffinity, note, say, store } from './store'
import { onPath } from './path'
import { staffLabel } from '../data/staff'
import { earn, won } from './wallet'

const C = balance.contest

/** A company event: not for someone who has left (창업자 루트). */
export const isContestDay = (day: number) =>
  !onPath('founder') && day >= C.firstDay && (day - C.firstDay) % C.everyDays === 0

/** The next contest on or after `day`. */
export function nextContestDay(day: number): number {
  if (day <= C.firstDay) return C.firstDay
  return C.firstDay + Math.ceil((day - C.firstDay) / C.everyDays) * C.everyDays
}

/** Already took part in today's contest. */
export const enteredToday = () => store.contest.history.some((h) => h.day === store.career.day)

/** The contest can be started now (today's, not yet taken, at the office). */
export function canEnter(): boolean {
  return isContestDay(store.career.day) && !enteredToday() && !store.home.at && !store.examOpen
}

// ── Deterministic randomness: the same day always gives the same problems and rivals ──
function seeded(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

const LEVELS: Level[] = ['easy', 'medium', 'hard']

/** One problem of each level for the contest on `day`. */
export function problemsFor(day: number): ContestProblem[] {
  const rand = seeded(`contest-${day}`)
  return LEVELS.map((level) => {
    const pool = contestProblems.filter((p) => p.level === level)
    return pool[Math.floor(rand() * pool.length)]!
  })
}

export function rivalScores(day: number): { name: string; team: string; score: number }[] {
  return rivals.map((r) => {
    const rand = seeded(`rival-${day}-${r.name}`)
    const chance: Record<Level, number> = {
      easy: Math.min(0.97, r.skill + 0.35),
      medium: r.skill,
      hard: Math.max(0.03, r.skill - 0.35),
    }
    const score = LEVELS.reduce((sum, level) => {
      const full = rand() < chance[level]
      const partial = [0, 1 / 3, 2 / 3][Math.floor(rand() * 3)]!
      return sum + Math.floor(C.points[level] * (full ? 1 : partial))
    }, 0)
    return { name: r.name, team: r.team, score }
  })
}

// ── The contest in progress ──

export interface ProblemState {
  /** The code in the editor, in the contest's current language. */
  code: string
  /** Each language's code, kept when the player switches language. */
  drafts: Record<ContestLang, string>
  /** Last run of the sample cases. */
  sample: JudgeResult | null
  /** Best submission: cases passed out of all. */
  passed: number
  total: number
  submitted: boolean
  busy: boolean
}

export interface Standing {
  name: string
  team: string
  score: number
  me?: boolean
}

export const contest = reactive({
  phase: 'idle' as 'idle' | 'coding' | 'result',
  lang: 'py' as ContestLang,
  day: 0,
  problems: [] as string[],
  states: {} as Record<string, ProblemState>,
  startedAt: 0,
  standings: [] as Standing[],
  rank: 0,
  prize: 0,
})

export const secondsLeft = () => Math.max(0, Math.ceil(C.seconds - (Date.now() - contest.startedAt) / 1000))

/** The starting code of a problem in a language. */
export const templateFor = (id: string, lang: ContestLang) =>
  lang === 'py' ? (contestPy[id]?.template ?? '') : (contestProblemById[id]?.template ?? '')

/** The language the player last chose (Python unless they picked JavaScript). */
export const preferredLang = (): ContestLang => store.contest.lang ?? 'py'

/** Switch every problem's editor to another language; each language keeps its own code. */
export function setLang(lang: ContestLang) {
  if (contest.lang === lang) return
  for (const s of Object.values(contest.states)) {
    s.drafts[contest.lang] = s.code
    s.code = s.drafts[lang]
    s.sample = null
  }
  contest.lang = lang
  store.contest.lang = lang
}

export function problemScore(id: string): number {
  const p = contestProblemById[id]
  const s = contest.states[id]
  if (!p || !s || !s.total) return 0
  return Math.floor((C.points[p.level] * s.passed) / s.total)
}

export const myScore = computed(() => contest.problems.reduce((sum, id) => sum + problemScore(id), 0))

/** Start today's contest; `force` skips the schedule (dev panel). */
export function startContest(force = false) {
  if (contest.phase !== 'idle' || store.examOpen) return
  if (!force && !canEnter()) return
  const problems = problemsFor(store.career.day)
  const lang = preferredLang()
  Object.assign(contest, {
    phase: 'coding',
    lang,
    day: store.career.day,
    problems: problems.map((p) => p.id),
    states: Object.fromEntries(
      problems.map((p) => [
        p.id,
        {
          code: templateFor(p.id, lang),
          drafts: { js: templateFor(p.id, 'js'), py: templateFor(p.id, 'py') },
          sample: null,
          passed: 0,
          total: 0,
          submitted: false,
          busy: false,
        },
      ]),
    ),
    startedAt: Date.now(),
    standings: [],
    rank: 0,
    prize: 0,
  })
  store.examOpen = true
}

/** Try the sample cases (not graded). */
export async function runSamples(id: string) {
  const p = contestProblemById[id]
  const s = contest.states[id]
  if (!p || !s || s.busy || contest.phase !== 'coding') return
  s.busy = true
  s.sample = await judge(s.code, p.samples, undefined, contest.lang)
  s.busy = false
}

/** Grade against every case; the best submission counts. */
export async function submitProblem(id: string) {
  const p = contestProblemById[id]
  const s = contest.states[id]
  if (!p || !s || s.busy || contest.phase !== 'coding') return
  s.busy = true
  const cases = [...p.samples, ...p.hidden]
  const r = await judge(s.code, cases, undefined, contest.lang)
  const passed = r.cases.filter((c) => c.ok).length
  s.sample = { compileError: r.compileError, cases: r.cases.slice(0, p.samples.length) }
  s.total = cases.length
  s.passed = Math.max(s.passed, passed)
  s.submitted = true
  s.busy = false
}

/** Hand in: rank against coworkers, pay prizes. */
export function finishContest() {
  if (contest.phase !== 'coding') return
  const score = myScore.value
  const field: Standing[] = [...rivalScores(contest.day), { name: '나', team: '서비스팀', score, me: true }]
  // Ties go to the player (handed in on time is enough).
  const standings = field.sort((a, b) => b.score - a.score || (a.me ? -1 : b.me ? 1 : 0))
  const rank = standings.findIndex((s) => s.me) + 1
  const prize = C.prizes[rank - 1] ?? 0
  Object.assign(contest, { phase: 'result', standings, rank, prize })

  store.contest.history.push({ day: contest.day, score, rank, field: standings.length, prize })
  for (const [boss, d] of Object.entries(C.joinAffinity)) adjustAffinity(boss as 'angel' | 'devil', d)
  if (prize) {
    earn(prize, `사내 코딩 대회 ${rank}위`)
    for (const [boss, d] of Object.entries(C.podiumAffinity)) adjustAffinity(boss as 'angel' | 'devil', d)
    note('angel', `사내 코딩 대회 ${rank}위 · 상금 ${won(prize)}`)
  }
  emit('contest.finished', { day: contest.day, score, rank })
}

/** Leave the contest room (two hours have passed). */
export function closeContest() {
  if (contest.phase !== 'result') return
  contest.phase = 'idle'
  store.examOpen = false
  store.clock = Math.min(balance.lastMinute, store.clock + C.gameMinutes)
  const { rank, prize } = store.contest.history.at(-1) ?? { rank: 0, prize: 0 }
  if (rank === 1) {
    say('devil', '1등? …코드 봤다. 깔끔하더라. 상금으로 팀 커피 쏴.')
    say('angel', '대박!! 인턴 1등은 처음이래요')
  } else if (prize) {
    say('angel', `${rank}등 축하해요! 상금도 받았네요`)
    say('devil', '나쁘지 않아. 다음엔 1등 해.')
  } else {
    say('angel', '참가한 것만으로도 멋져요! 문제는 위키랑 기록실로 계속 연습해요.')
    say('devil', '순위 봤다. 알고리즘 공부 좀 해.')
  }
}

export function installContestRules() {
  on('day.started', ({ day }) => {
    if (!onPath('founder') && nextContestDay(day) - day === C.announceDaysBefore) {
      note('angel', `${staffLabel('eunbi')}: Day ${nextContestDay(day)} 사내 코딩 대회 · 1위 상금 ${won(C.prizes[0]!)}`)
      say(
        'angel',
        `${C.announceDaysBefore}일 뒤에 사내 코딩 대회가 있어요! 알고리즘 3문제 (Python · 자바스크립트 중 골라요), 참가는 자유예요`,
      )
    }
    if (isContestDay(day)) {
      say(
        'angel',
        `오늘 사내 코딩 대회 날이에요! 업무 포털에서 참가할 수 있어요. 제한 시간 ${C.seconds / 60}분, Python 이나 자바스크립트로 풀어요.`,
      )
    }
  })
}
