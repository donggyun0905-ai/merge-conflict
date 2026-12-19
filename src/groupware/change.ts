import type { Disk } from '../terminal/fs'

/**
 * 배포 승인 · 코드 프리즈 (docs/GAPS_PLAN.md G-2e): before a release goes to 운영, a 변경 요청서
 * (change request) says what changes, what it touches and how to undo it; 마도진 approves it. In the
 * weeks the business cannot afford a bad release (a holiday, a sales event) the code is frozen: only a
 * hotfix may go out, and only with a request that says so.
 *
 * Same state file pattern as the groupware: the app (groupware 배포 승인 tab), the terminal
 * (`gw change`) and later the CD job (G-3d, `deployAllowed`) all read `/var/lib/mc/changes.json`.
 * The terminal does not know the game date, so the game writes today's freeze into the file.
 */

export const CHANGES_FILE = '/var/lib/mc/changes.json'
export const APPROVER = '마도진 실장'

export interface Freeze {
  /** First and last frozen day, YYYY-MM-DD. */
  from: string
  to: string
  why: string
}

/** The frozen weeks (the working days just before; 추석 2026-09-24~26, 설날 2027-02-06~09). */
export const FREEZES: Freeze[] = [
  { from: '2026-09-21', to: '2026-09-23', why: '추석 연휴 앞 (트래픽이 몰리고 연휴에는 고칠 사람이 없어요)' },
  { from: '2026-11-23', to: '2026-11-27', why: '블랙프라이데이 주간 (쇼핑 · 결제가 가장 많은 주예요)' },
  { from: '2027-02-01', to: '2027-02-05', why: '설 연휴 앞 (트래픽이 몰리고 연휴에는 고칠 사람이 없어요)' },
]

export const freezeOn = (iso: string): Freeze | null => FREEZES.find((f) => f.from <= iso && iso <= f.to) ?? null

export interface ChangeRequest {
  id: string
  what: string
  impact: string
  rollback: string
  /** A hotfix: the only kind that may go out in a freeze. */
  hotfix: boolean
  status: 'approved' | 'rejected'
  note: string
  /** The game day it was asked (null until the game dates it). */
  date: string | null
  at: number
}

export interface ChangeState {
  requests: ChangeRequest[]
  /** Today's freeze, written by the game each morning (the terminal has no calendar). */
  today: string | null
  freeze: Freeze | null
  /** The freeze calendar was looked at (`gw freeze` or the app's 배포 승인 tab). */
  seenFreeze: boolean
}

const fresh = (): ChangeState => ({ requests: [], today: null, freeze: null, seenFreeze: false })

/** The freeze calendar was looked at. */
export async function noteFreezeSeen(disk: Disk) {
  const s = await readChanges(disk)
  if (s.seenFreeze) return
  s.seenFreeze = true
  await saveChanges(disk, s)
}

export async function readChanges(disk: Disk): Promise<ChangeState> {
  try {
    return { ...fresh(), ...(JSON.parse(await disk.readText(CHANGES_FILE)) as Partial<ChangeState>) }
  } catch {
    return fresh()
  }
}

export async function saveChanges(disk: Disk, s: ChangeState) {
  await disk.mkdirp(CHANGES_FILE.slice(0, CHANGES_FILE.lastIndexOf('/'))).catch(() => {})
  await disk.writeText(CHANGES_FILE, JSON.stringify(s))
}

/** The game tells the file what day it is (and whether it is frozen). */
export async function setToday(disk: Disk, iso: string) {
  const s = await readChanges(disk)
  const freeze = freezeOn(iso)
  if (s.today === iso && JSON.stringify(s.freeze) === JSON.stringify(freeze)) return
  s.today = iso
  s.freeze = freeze
  await saveChanges(disk, s)
}

/** A rollback that names how: revert, the previous version or image, a flag, a restore. */
const HOW = /revert|롤백|rollback|되돌|이전 버전|이전 이미지|플래그|flag|복구|restore/i

/** Why 마도진 would turn it down, or null. */
export function changeProblem(
  r: Pick<ChangeRequest, 'what' | 'impact' | 'rollback' | 'hotfix'>,
  freeze: Freeze | null,
): string | null {
  if (r.what.trim().length < 10) return '무엇을 바꾸는지 한 줄로 구체적으로 써 주세요 (10자 이상).'
  if (r.impact.trim().length < 10) return '영향 (어느 서비스 · 누가 · 언제) 을 써 주세요 (10자 이상).'
  if (!r.rollback.trim()) return '되돌리기 방법이 없어요. 문제가 생기면 어떻게 되돌리는지 써 주세요.'
  if (!HOW.test(r.rollback))
    return '되돌리기 방법이 구체적이지 않아요. 예) 이전 커밋으로 revert 후 재배포, 이전 이미지 태그로 롤백.'
  if (freeze && !r.hotfix)
    return `코드 프리즈 기간이에요 (${freeze.from} ~ ${freeze.to}, ${freeze.why}). 핫픽스만 나가요.`
  if (freeze && !/장애|오류|에러|버그|실패|hotfix|핫픽스/i.test(r.what))
    return '프리즈 중 핫픽스는 장애 · 버그를 고치는 것만이에요. 무엇을 고치는지 써 주세요.'
  return null
}

export type Result = { ok: boolean; message: string; id?: string }

/** Send a change request: 마도진 answers right away. */
export async function requestChange(
  disk: Disk,
  r: Pick<ChangeRequest, 'what' | 'impact' | 'rollback' | 'hotfix'>,
  now = Date.now(),
): Promise<Result> {
  const s = await readChanges(disk)
  const problem = changeProblem(r, s.freeze)
  const id = `CHG-${String(s.requests.length + 1).padStart(3, '0')}`
  s.requests.push({
    id,
    what: r.what.trim(),
    impact: r.impact.trim(),
    rollback: r.rollback.trim(),
    hotfix: r.hotfix,
    status: problem ? 'rejected' : 'approved',
    note: problem ? `${APPROVER} 반려: ${problem}` : `${APPROVER} 승인${r.hotfix ? ' (핫픽스)' : ''}`,
    date: s.today,
    at: now,
  })
  await saveChanges(disk, s)
  return { ok: !problem, message: `${id} ${problem ? `반려: ${problem}` : '승인됐어요. 배포해도 돼요.'}`, id }
}

/**
 * May a release go to 운영 today (the CD job, G-3d)? Needs a change request approved today, and in a
 * freeze a hotfix one.
 */
export function deployAllowed(s: ChangeState): { ok: boolean; why: string } {
  const today = s.requests.filter((r) => r.status === 'approved' && r.date === s.today)
  if (s.freeze && !today.some((r) => r.hotfix))
    return { ok: false, why: `코드 프리즈 (${s.freeze.from} ~ ${s.freeze.to}): 승인된 핫픽스 변경 요청이 없어요.` }
  if (!today.length) return { ok: false, why: '오늘 승인된 변경 요청이 없어요 (gw change request).' }
  return { ok: true, why: `${today.at(-1)!.id} 승인됨` }
}

type Out = { out: string; err: string; code: number }
const ok = (out: string): Out => ({ out, err: '', code: 0 })
const fail = (err: string, code = 1): Out => ({ out: '', err: `gw: ${err}`, code })

export const CHANGE_HELP = [
  '  gw change                             내 변경 요청 목록 · 오늘 코드 프리즈인지',
  "  gw change request --what '…' --impact '…' --rollback '…' [--hotfix]   변경 요청서 (마도진 승인)",
  '  gw freeze                             코드 프리즈 일정',
]

const arg = (rest: string[], flag: string) => {
  const i = rest.indexOf(flag)
  return i >= 0 ? (rest[i + 1] ?? '') : ''
}

/** `gw change …` and `gw freeze`. */
export async function changeCommand(disk: Disk, sub: string, rest: string[], now = Date.now()): Promise<Out> {
  if (sub === 'freeze') await noteFreezeSeen(disk)
  const s = await readChanges(disk)
  if (sub === 'freeze')
    return ok(
      [
        s.freeze ? `오늘은 코드 프리즈예요: ${s.freeze.why}. 핫픽스만 배포해요.` : '오늘은 코드 프리즈가 아니에요.',
        '코드 프리즈 일정:',
        ...FREEZES.map((f) => `  ${f.from} ~ ${f.to}  ${f.why}`),
      ].join('\n'),
    )
  const [act] = rest
  if (!act) {
    const lines = [
      s.freeze ? `오늘은 코드 프리즈예요 (${s.freeze.to} 까지). 핫픽스만.` : '오늘은 코드 프리즈가 아니에요.',
    ]
    if (!s.requests.length)
      lines.push("변경 요청이 없어요. 예: gw change request --what '…' --impact '…' --rollback '…'")
    for (const r of s.requests)
      lines.push(
        `${r.id}  ${r.status === 'approved' ? '승인' : '반려'}${r.hotfix ? ' · 핫픽스' : ''}  ${r.what}\n      ${r.note}`,
      )
    return ok(lines.join('\n'))
  }
  if (act !== 'request') return fail(`모르는 명령 'change ${act}'`, 2)
  if (!rest.includes('--what') || !rest.includes('--impact') || !rest.includes('--rollback'))
    return fail("--what · --impact · --rollback 을 모두 써요. 예) --rollback '이전 커밋으로 revert 후 재배포'", 2)
  const r = await requestChange(
    disk,
    {
      what: arg(rest, '--what'),
      impact: arg(rest, '--impact'),
      rollback: arg(rest, '--rollback'),
      hotfix: rest.includes('--hotfix'),
    },
    now,
  )
  return r.ok ? ok(r.message) : fail(r.message)
}
