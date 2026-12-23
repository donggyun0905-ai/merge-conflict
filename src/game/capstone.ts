import { reactive } from 'vue'
import { balance } from '../config/balance'
import { capstoneThemes } from '../data/capstone'
import type { CapstoneTheme } from '../data/capstone'
import { rivals } from '../data/contest'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { fileInCommit } from '../missions/helpers'
import { runPython } from '../python/runner'
import type { Disk } from '../terminal/fs'
import { branchExists, commitToBranch } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import { emit, on } from './events'
import { adjustAffinity, note, say, store } from './store'
import { onPath } from './path'
import type { CapstoneRecord } from './store'
import { earn, won } from './wallet'
import { mainWorkspace } from './workspaces'

const K = balance.capstone

/** Where the kit goes and submissions are read from (tests swap in their own). */
let override: Workspace | null = null
const ws = () => override ?? mainWorkspace
export function useCapstoneWorkspace(w: Workspace | null) {
  override = w
}

// ── Schedule ──

/** First day of the round open on `day` (scheduled, or opened from the dev panel), or null. */
export function roundOn(day: number): number | null {
  const forced = store.capstone.forcedStart
  if (forced !== null && day >= forced && day < forced + K.days) return forced
  if (day < K.firstDay) return null
  const start = K.firstDay + Math.floor((day - K.firstDay) / K.everyDays) * K.everyDays
  return day < start + K.days ? start : null
}

/** The next scheduled round starting on or after `day`. */
export function nextRound(day: number): number {
  if (day <= K.firstDay) return K.firstDay
  return K.firstDay + Math.ceil((day - K.firstDay) / K.everyDays) * K.everyDays
}

const rankIndex = (id: RankId) => ranks.findIndex((r) => r.id === id)
export const eligible = () => !onPath('founder') && rankIndex(store.career.rank) >= rankIndex(K.minRank)

export const themeFor = (round: number): CapstoneTheme =>
  capstoneThemes[Math.max(0, Math.floor((round - K.firstDay) / K.everyDays)) % capstoneThemes.length]!

export const kitBranch = (t: CapstoneTheme) => `capstone/${t.id}`
export const modulePath = (t: CapstoneTheme) => `capstone/${t.module}.py`
export const testPath = (t: CapstoneTheme) => `capstone/test_${t.module}.py`

export const recordFor = (round: number) => store.capstone.history.find((h) => h.round === round) ?? null

/** The starter kit, as a branch from main (left alone if it is already there).
 * Without a main yet there is nothing to branch from: the next morning or the portal card lays it out. */
export async function prepareKit(disk: Disk, theme: CapstoneTheme) {
  if (await branchExists(disk, kitBranch(theme))) return
  if (!(await branchExists(disk, 'main'))) return
  await commitToBranch(disk, {
    branch: kitBranch(theme),
    files: {
      'capstone/README.md': theme.readme,
      [modulePath(theme)]: theme.template,
      [testPath(theme)]: theme.tests,
    },
    message: `chore: 캡스톤 대회 키트 — ${theme.title}`,
    author: { name: '사내 기술위원회', email: 'tech-committee@dativus.example' },
    isoDate: '2026-12-01T09:00:00+09:00',
  })
}

// ── Judging ──

export interface Submission {
  branch: string
  oid: string
  code: string
  tests: string
}

/** The latest push (not main) carrying a changed module. */
export async function findSubmission(w: Workspace, theme: CapstoneTheme): Promise<Submission | null> {
  for (const p of [...w.pushes].reverse()) {
    if (p.branch === 'main') continue
    const code = await fileInCommit(w, p.oid, modulePath(theme))
    if (code === null || code === theme.template) continue
    return { branch: p.branch, oid: p.oid, code, tests: (await fileInCommit(w, p.oid, testPath(theme))) ?? '' }
  }
  return null
}

const asserts = (text: string) => (text.match(/^\s*assert\b/gm) ?? []).length

export interface QualityCheck {
  label: string
  ok: boolean
}

export function qualityChecks(theme: CapstoneTheme, code: string, tests: string): QualityCheck[] {
  const lines = code.split('\n')
  const documented = lines.every((line, i) => {
    if (!/^\s*def\s/.test(line)) return true
    const next = lines.slice(i + 1).find((l) => l.trim())
    return !!next && /^\s*("""|''')/.test(next)
  })
  return [
    { label: '함수마다 설명(docstring)', ok: documented },
    { label: '한 줄 100자 이하', ok: lines.every((l) => [...l].length <= 100) },
    { label: 'TODO · NotImplementedError 남기지 않기', ok: !/TODO|NotImplementedError/.test(code) },
    { label: '디버깅용 print 남기지 않기', ok: !/^\s*print\(/m.test(code) },
    { label: `테스트 추가 (assert ${asserts(theme.tests)}개 → 더 많이)`, ok: asserts(tests) > asserts(theme.tests) },
  ]
}

const judgeScript = (theme: CapstoneTheme) => `import importlib, json, sys
sys.path.insert(0, '/tmp/capstone/sub')
CASES = json.loads(${JSON.stringify(JSON.stringify(theme.hidden))})
try:
    mod = importlib.import_module(${JSON.stringify(theme.module)})
except BaseException as e:
    print(json.dumps({'error': f'{type(e).__name__}: {e}'}))
    sys.exit(0)
passed = 0
for case in CASES:
    try:
        got = getattr(mod, case['fn'])(*case['args'])
        if json.loads(json.dumps(got)) == case['expected']:
            passed += 1
    except BaseException:
        pass
print(json.dumps({'passed': passed, 'total': len(CASES)}))
`

export interface FunctionResult {
  passed: number
  total: number
  error?: string
}

/** Run the hidden cases against the submitted module (in Python, beside the player's disk). */
export async function judgeFunction(w: Workspace, theme: CapstoneTheme, code: string): Promise<FunctionResult> {
  const total = theme.hidden.length
  const r = await runPython(w.disk, {
    argv: ['/tmp/capstone/judge.py'],
    cwd: '/tmp/capstone',
    extraFiles: [
      { path: `/tmp/capstone/sub/${theme.module}.py`, text: code },
      { path: '/tmp/capstone/judge.py', text: judgeScript(theme) },
    ],
    timeoutMs: 15_000,
  })
  if (r.timedOut) return { passed: 0, total, error: '시간 초과 — 끝나지 않는 반복문이 있어요.' }
  try {
    const out = JSON.parse(r.stdout.trim().split('\n').at(-1) ?? '') as { passed?: number; error?: string }
    if (out.error) return { passed: 0, total, error: out.error }
    return { passed: out.passed ?? 0, total }
  } catch {
    return { passed: 0, total, error: r.stderr.trim().split('\n').at(-1) || '심사 프로그램을 실행하지 못했어요.' }
  }
}

function seeded(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h ^= h >>> 13
    return (h >>> 0) / 4294967296
  }
}

export function rivalScores(round: number) {
  return rivals.map((r) => {
    const rand = seeded(`capstone-${round}-${r.name}`)
    const score = Math.max(0, Math.min(100, Math.round(r.skill * 100 + (rand() - 0.5) * 24)))
    return { name: r.name, team: r.team, score }
  })
}

export interface Standing {
  name: string
  team: string
  score: number
  me?: boolean
}

// ── The presentation room ──

export const capstone = reactive({
  phase: 'idle' as 'idle' | 'present' | 'judging' | 'result',
  round: 0,
  themeId: '',
  submission: null as Submission | null,
  answers: [] as (number | null)[],
  functionResult: null as FunctionResult | null,
  quality: [] as QualityCheck[],
  record: null as CapstoneRecord | null,
  standings: [] as Standing[],
})

/** Why the player can't hand in right now, or null. */
export async function cannotSubmit(): Promise<string | null> {
  const round = roundOn(store.career.day)
  if (round === null) return '지금은 캡스톤 대회 기간이 아니에요.'
  if (!eligible()) return '캡스톤 대회는 주니어부터 참가할 수 있어요.'
  if (recordFor(round)) return '이번 대회는 이미 제출했어요.'
  if (store.home.at || store.examOpen) return '지금은 발표장에 갈 수 없어요.'
  if (!(await findSubmission(ws(), themeFor(round))))
    return `아직 올린 결과물이 없어요. ${modulePath(themeFor(round))} 을 고쳐 브랜치에 커밋하고 push 하세요.`
  return null
}

/** Go to the presentation: the latest pushed work is what gets judged. */
export async function openCapstone(): Promise<string | null> {
  const why = await cannotSubmit()
  if (why) return why
  const round = roundOn(store.career.day)!
  const theme = themeFor(round)
  Object.assign(capstone, {
    phase: 'present',
    round,
    themeId: theme.id,
    submission: await findSubmission(ws(), theme),
    answers: theme.presentation.map(() => null),
    functionResult: null,
    quality: [],
    record: null,
    standings: [],
  })
  store.examOpen = true
  return null
}

/** Answer the presentation questions, then everything is judged and ranked. */
export async function submitCapstone() {
  const theme = themeFor(capstone.round)
  const sub = capstone.submission
  if (capstone.phase !== 'present' || !sub || capstone.answers.some((a) => a === null)) return
  capstone.phase = 'judging'
  const fn = await judgeFunction(ws(), theme, sub.code)
  const quality = qualityChecks(theme, sub.code, sub.tests)
  const correct = theme.presentation.filter((q, i) => capstone.answers[i] === q.answer).length
  const W = K.weights
  const parts = {
    function: Math.round((W.function * fn.passed) / fn.total),
    quality: Math.round((W.quality * quality.filter((q) => q.ok).length) / quality.length),
    presentation: Math.round((W.presentation * correct) / theme.presentation.length),
  }
  const score = parts.function + parts.quality + parts.presentation
  const field: Standing[] = [...rivalScores(capstone.round), { name: '나', team: '서비스팀', score, me: true }]
  const standings = field.sort((a, b) => b.score - a.score || (a.me ? -1 : b.me ? 1 : 0))
  const rank = standings.findIndex((s) => s.me) + 1
  const prize = K.prizes[rank - 1] ?? 0
  const record: CapstoneRecord = {
    round: capstone.round,
    theme: theme.id,
    day: store.career.day,
    ...parts,
    score,
    rank,
    field: standings.length,
    prize,
  }
  store.capstone.history.push(record)
  for (const [boss, d] of Object.entries(K.joinAffinity)) adjustAffinity(boss as 'angel' | 'devil', d)
  if (rank === 1) for (const [boss, d] of Object.entries(K.winAffinity)) adjustAffinity(boss as 'angel' | 'devil', d)
  if (prize) {
    earn(prize, `캡스톤 대회 ${['대상', '우수상', '장려상'][rank - 1]}`)
    note('angel', `캡스톤 대회 ${['대상', '우수상', '장려상'][rank - 1]} · 상금 ${won(prize)}`)
  }
  Object.assign(capstone, { phase: 'result', functionResult: fn, quality, record, standings })
  emit('capstone.finished', { round: record.round, rank, prize })
}

/** Leave the presentation room (an hour has passed). */
export function closeCapstone() {
  if (capstone.phase !== 'result') return
  const rank = capstone.record?.rank ?? 0
  capstone.phase = 'idle'
  store.examOpen = false
  store.clock = Math.min(balance.lastMinute, store.clock + K.gameMinutes)
  if (rank === 1) {
    say('devil', '대상이라고? …발표 들었다. 경계값까지 챙겼더라. 진급 심사 때 기억해 둘게.')
    say('angel', '대상 축하해요!! 기술위원회에서도 칭찬 자자해요')
  } else if (rank <= K.prizes.length) {
    say('angel', '수상 축하해요! 며칠 동안 고생 많았어요')
    say('devil', '나쁘지 않아. 숨겨진 테스트에서 뭐가 틀렸는지는 꼭 찾아봐.')
  } else {
    say('angel', '끝까지 만들어 낸 것만으로도 멋져요. 다음 대회 땐 테스트를 더 많이 써 봐요!')
    say('devil', '심사표 봤다. 기능이 안 돌면 발표는 소용없어.')
  }
}

/** Lay out the open round's kit if the player can take part (safe to call any time). */
export async function ensureKit() {
  const round = roundOn(store.career.day)
  if (round !== null && eligible()) await prepareKit(ws().disk, themeFor(round))
}

/** Dev panel: open a round starting today and lay out its kit. */
export async function forceCapstone() {
  store.capstone.forcedStart = store.career.day
  await prepareKit(ws().disk, themeFor(store.career.day))
}

export function installCapstoneRules() {
  on('day.started', ({ day }) => {
    if (!eligible()) return
    const next = nextRound(day)
    if (next - day === K.announceDaysBefore) {
      note(
        'angel',
        `기술위원회(위원장 ${store.career.rank === 'cto' ? '당신' : '백도윤 CTO'}): Day ${next} 부터 ${K.days}일간 캡스톤 대회 · 대상 ${won(K.prizes[0]!)}`,
      )
      say(
        'angel',
        `${K.announceDaysBefore}일 뒤에 캡스톤 대회가 열려요! ${K.days}일 동안 작은 기능을 만들어 제출하는 대회예요. 주제는 그날 공개돼요`,
      )
    }
    const round = roundOn(day)
    if (round === null || recordFor(round)) return
    const theme = themeFor(round)
    if (day === round) {
      void prepareKit(ws().disk, theme)
      say(
        'angel',
        `캡스톤 대회 시작! 주제는 「${theme.title}」. \`git switch ${kitBranch(theme)}\` 로 키트를 받아 capstone/README.md 부터 읽어 봐요. Day ${round + K.days - 1} 퇴근 전까지 push 하고 포털에서 제출해요.`,
      )
    } else {
      void prepareKit(ws().disk, theme)
      if (day === round + K.days - 1)
        say('devil', '캡스톤 오늘 마감이다. push 안 하면 제출도 없어. 퇴근 전에 포털에서 내.')
    }
  })
}
