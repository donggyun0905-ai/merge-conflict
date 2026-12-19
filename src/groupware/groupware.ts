import type { Disk } from '../terminal/fs'
import { LEGAL_PASS, legalCourseById, legalCourses } from '../data/legalTraining'
import type { LegalCourse } from '../data/legalTraining'
import { CHANGE_HELP, changeCommand } from './change'

/**
 * 그룹웨어 (docs/GAPS_PLAN.md G-2a): the company's intranet on the first morning. Three things HR
 * asks of every new hire before any work: sign in with the temporary password and set your own,
 * read and agree to the security pledge, and connect to the company network over VPN.
 *
 * The state lives on the PC's disk, so the app (GroupwareApp.vue), the terminal (`vpn`) and the
 * training's checks all read the same file. The password itself is never written: only its hash,
 * the way a real account system keeps it.
 */

export const GW_FILE = '/var/lib/mc/groupware.json'
/** The account HR made: the 사번 is the ID. */
export const ACCOUNT_ID = 'dtv26030201'
/** The temporary password on the welcome mail (it only works until the first change). */
export const TEMP_PASSWORD = 'Welcome!0302'
export const VPN_GATEWAY = 'vpn.dativus.example'
export const VPN_IP = '10.20.31.57'

export interface PledgeItem {
  id: string
  title: string
  text: string
}

/** 정보보안 서약서: each item is agreed on its own, then the whole pledge. */
export const PLEDGE: PledgeItem[] = [
  {
    id: 'data',
    title: '회사 자료는 회사 안에서만',
    text: '소스 코드 · 고객 데이터 · 설계 문서를 개인 메일, 개인 클라우드, USB 로 옮기지 않아요. 밖에서 일할 때는 VPN 으로 회사 PC 에 들어와요.',
  },
  {
    id: 'account',
    title: '계정은 나만 써요',
    text: '비밀번호와 OTP 를 동료에게도 알려 주지 않아요. 자리를 비울 때는 화면을 잠가요 (Windows + L).',
  },
  {
    id: 'privacy',
    title: '개인정보는 필요한 만큼만',
    text: '업무에 필요한 고객 정보만 보고, 화면 캡처나 메신저로 퍼뜨리지 않아요. 운영 DB 조회는 권한을 신청해서 받아요.',
  },
  {
    id: 'report',
    title: '사고는 바로 알려요',
    text: '비밀번호를 잘못 올렸거나 수상한 메일을 눌렀으면 숨기지 말고 바로 보안팀 강보라 님에게 알려요. 빨리 알릴수록 피해가 작아요.',
  },
  {
    id: 'after',
    title: '퇴사 뒤에도 지켜요',
    text: '회사를 떠난 뒤에도 일하면서 알게 된 비밀은 지켜요. 계정과 장비는 마지막 날 반납해요.',
  },
]

export interface GroupwareState {
  /** Hash of the password the player set; null while only the temporary one works. */
  passwordHash: string | null
  passwordChangedAt: number | null
  /** Pledge items ticked so far, and when the whole pledge was signed. */
  pledgeChecked: string[]
  pledgeAgreedAt: number | null
  vpn: { connected: boolean; since: number | null }
  /** Wrong passwords in a row (the account locks at 5, like a real one). */
  failures: number
  /** Signed in to the groupware (the app and `gw` share the session). */
  signedIn: boolean
  /** 권한 신청 (G-2b): every request sent, approved or not, oldest first. */
  requests: AccessRequest[]
  /**
   * 법정 의무교육 (G-2c): every finished attempt. `year` is the game year, stamped by the game when it
   * next looks (the terminal does not know the date); null until then.
   */
  legal: LegalAttempt[]
  /**
   * 연차 · 반차 신청 (G-2e): sent from the app or `gw leave request`. The terminal does not know today's
   * date, so a request waits (pending) until the game looks and the 팀장 answers (game/leave.ts).
   */
  leave: LeaveRequest[]
}

export type LeaveHalf = 'am' | 'pm'

export interface LeaveRequest {
  /** The day off, as YYYY-MM-DD. */
  date: string
  /** null: a whole day; am / pm: 오전 · 오후 반차. */
  half: LeaveHalf | null
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  note: string
  at: number
}

export interface LegalAttempt {
  course: LegalCourse['id']
  score: number
  passed: boolean
  year: number | null
}

/** What can be asked for (docs/GAPS_PLAN.md G-2b). */
export type AccessKind = 'db-read' | 'db-write'

export interface AccessDef {
  kind: AccessKind
  title: string
  /** The system the grant opens. */
  target: string
  approver: string
  /** Longest period that is approved (least privilege: write access is for days, not months). */
  maxDays: number
  /** A word the reason must name (which table is changed), with what to say when it is missing. */
  mustName?: { word: RegExp; why: string }
}

export const ACCESS: Record<AccessKind, AccessDef> = {
  'db-read': {
    kind: 'db-read',
    title: 'DB 읽기 권한 (SELECT)',
    target: '운영 DB commute (읽기 전용 계정)',
    approver: '데이터팀 윤성호 책임',
    maxDays: 90,
  },
  'db-write': {
    kind: 'db-write',
    title: '운영 DB 쓰기 권한 (INSERT · UPDATE · DELETE)',
    target: '운영 DB commute (쓰기 계정, 기한이 지나면 자동 회수)',
    approver: '마도진 실장',
    maxDays: 7,
    mustName: { word: /reports/i, why: '어느 테이블을 바꾸는지 (reports) 사유에 써야 해요.' },
  },
}

export interface AccessRequest {
  kind: AccessKind
  reason: string
  days: number
  status: 'approved' | 'rejected'
  /** The approver's answer. */
  note: string
  at: number
}

const fresh = (): GroupwareState => ({
  passwordHash: null,
  passwordChangedAt: null,
  pledgeChecked: [],
  pledgeAgreedAt: null,
  vpn: { connected: false, since: null },
  failures: 0,
  signedIn: false,
  requests: [],
  legal: [],
  leave: [],
})

export async function readGroupware(disk: Disk): Promise<GroupwareState> {
  try {
    return { ...fresh(), ...(JSON.parse(await disk.readText(GW_FILE)) as Partial<GroupwareState>) }
  } catch {
    return fresh()
  }
}

export async function saveGroupware(disk: Disk, s: GroupwareState) {
  await disk.mkdirp(GW_FILE.slice(0, GW_FILE.lastIndexOf('/')))
  await disk.writeText(GW_FILE, JSON.stringify(s))
}

/** Start over (the training's practice disk). */
export const resetGroupware = (disk: Disk) => saveGroupware(disk, fresh())

/** A salted FNV-1a hash: enough for a game, and the point is that the password is not stored. */
export function hashPassword(pw: string): string {
  let h = 0x811c9dc5
  for (const ch of `${ACCOUNT_ID}:${pw}`) {
    h ^= ch.codePointAt(0)!
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `fnv1a$${ACCOUNT_ID}$${h.toString(16).padStart(8, '0')}`
}

export const MAX_FAILURES = 5

/** Why a new password is refused, or null if it is fine (the company's password rule). */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return '10자 이상이어야 해요.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw))
    return '영문 · 숫자 · 특수문자를 모두 넣어야 해요.'
  if (pw === TEMP_PASSWORD) return '임시 비밀번호와 같은 건 쓸 수 없어요.'
  if (pw.toLowerCase().includes(ACCOUNT_ID.toLowerCase())) return '사번 (아이디) 이 들어가면 안 돼요.'
  if (/(.)\1\1/.test(pw)) return '같은 글자를 세 번 연달아 쓸 수 없어요.'
  if (/1234|abcd|qwer|password/i.test(pw)) return '1234 · qwer · password 처럼 흔한 글자는 안 돼요.'
  return null
}

/** Does this password open the account right now (the temporary one until it was changed)? */
function opens(s: GroupwareState, pw: string): boolean {
  return s.passwordHash ? hashPassword(pw) === s.passwordHash : pw === TEMP_PASSWORD
}

export type Result = { ok: true; message: string } | { ok: false; message: string }

/** Sign in with the current password: counts failures, and locks the account at five. */
async function signIn(disk: Disk, s: GroupwareState, id: string, pw: string): Promise<Result> {
  if (s.failures >= MAX_FAILURES)
    return { ok: false, message: '계정이 잠겼어요. 인사팀 (나은비) 에게 잠금 해제를 부탁해요.' }
  if (id.trim() !== ACCOUNT_ID || !opens(s, pw)) {
    s.failures += 1
    await saveGroupware(disk, s)
    const left = MAX_FAILURES - s.failures
    return {
      ok: false,
      message:
        left > 0 ? `아이디나 비밀번호가 맞지 않아요. (${left}번 더 틀리면 잠겨요)` : '5번 틀려서 계정이 잠겼어요.',
    }
  }
  s.failures = 0
  return { ok: true, message: '' }
}

/** Sign in to the groupware. With the temporary password the only way on is changing it. */
export async function login(disk: Disk, id: string, pw: string): Promise<Result & { mustChange?: boolean }> {
  const s = await readGroupware(disk)
  const signed = await signIn(disk, s, id, pw)
  if (!signed.ok) return signed
  s.signedIn = true
  await saveGroupware(disk, s)
  return s.passwordHash
    ? { ok: true, message: `${ACCOUNT_ID} 로 로그인했어요.` }
    : { ok: true, mustChange: true, message: '임시 비밀번호로 로그인했어요. 처음 로그인이라 비밀번호를 바꿔야 해요.' }
}

export async function logout(disk: Disk) {
  const s = await readGroupware(disk)
  s.signedIn = false
  await saveGroupware(disk, s)
}

/** Set a new password (signed in already, so the current one was just typed). */
export async function changePassword(disk: Disk, next: string, again: string, now = Date.now()): Promise<Result> {
  const s = await readGroupware(disk)
  if (!s.signedIn) return { ok: false, message: '먼저 로그인해요 (임시 비밀번호는 입사 안내 메일에 있어요).' }
  if (next !== again) return { ok: false, message: '새 비밀번호 두 칸이 서로 달라요.' }
  const problem = passwordProblem(next)
  if (problem) return { ok: false, message: `새 비밀번호: ${problem}` }
  if (s.passwordHash && hashPassword(next) === s.passwordHash)
    return { ok: false, message: '지금 비밀번호와 다른 걸 써야 해요.' }
  s.passwordHash = hashPassword(next)
  s.passwordChangedAt = now
  await saveGroupware(disk, s)
  return { ok: true, message: '비밀번호를 바꿨어요. 이제 임시 비밀번호는 안 돼요.' }
}

export async function tickPledge(disk: Disk, item: string, on: boolean) {
  const s = await readGroupware(disk)
  if (s.pledgeAgreedAt) return
  s.pledgeChecked = on ? [...new Set([...s.pledgeChecked, item])] : s.pledgeChecked.filter((x) => x !== item)
  await saveGroupware(disk, s)
}

export async function signPledge(disk: Disk, now = Date.now()): Promise<Result> {
  const s = await readGroupware(disk)
  if (!s.signedIn || !s.passwordHash)
    return { ok: false, message: '먼저 그룹웨어에 로그인하고 임시 비밀번호를 바꿔야 서명할 수 있어요.' }
  if (s.pledgeAgreedAt) return { ok: true, message: '이미 서명했어요.' }
  const missing = PLEDGE.filter((p) => !s.pledgeChecked.includes(p.id))
  if (missing.length)
    return { ok: false, message: `아직 안 읽은 항목이 있어요: ${missing.map((p) => p.title).join(', ')}` }
  s.pledgeAgreedAt = now
  await saveGroupware(disk, s)
  return { ok: true, message: '정보보안 서약에 서명했어요. 사내망 (VPN) 권한이 열렸어요.' }
}

export async function connectVpn(disk: Disk, id: string, pw: string, now = Date.now()): Promise<Result> {
  const s = await readGroupware(disk)
  if (s.vpn.connected) return { ok: true, message: `이미 연결돼 있어요 (${VPN_IP}).` }
  if (!s.passwordHash)
    return { ok: false, message: '임시 비밀번호로는 VPN 에 들어갈 수 없어요. 그룹웨어에서 먼저 바꿔요.' }
  const signed = await signIn(disk, s, id, pw)
  if (!signed.ok) return signed
  if (!s.pledgeAgreedAt) {
    await saveGroupware(disk, s)
    return { ok: false, message: 'VPN 권한이 아직 없어요. 정보보안 서약에 먼저 서명해요.' }
  }
  s.vpn = { connected: true, since: now }
  await saveGroupware(disk, s)
  return { ok: true, message: `${VPN_GATEWAY} 에 연결했어요. 사내 IP ${VPN_IP}` }
}

/** Why a request would be turned down, or null if the approver signs it. */
export function accessProblem(kind: AccessKind, reason: string, days: number): string | null {
  const def = ACCESS[kind]
  if (reason.trim().length < 10) return '사유가 너무 짧아요. 무엇을 왜 하는지 한 줄로 써 주세요.'
  if (!Number.isInteger(days) || days < 1) return '기한 (며칠 쓸지) 을 1 이상으로 정해 주세요.'
  if (days > def.maxDays)
    return `${def.title} 은 최대 ${def.maxDays}일이에요. 필요한 만큼만 받는 게 규칙이에요 (최소 권한).`
  if (def.mustName && !def.mustName.word.test(reason)) return def.mustName.why
  return null
}

/** Send a request: the approver answers right away (approved, or turned down with why). */
export async function requestAccess(
  disk: Disk,
  kind: AccessKind,
  reason: string,
  days: number,
  now = Date.now(),
): Promise<Result> {
  const def = ACCESS[kind]
  if (!def) return { ok: false, message: `그런 권한은 없어요: ${kind}` }
  const s = await readGroupware(disk)
  const problem = accessProblem(kind, reason, days)
  const req: AccessRequest = {
    kind,
    reason: reason.trim(),
    days,
    status: problem ? 'rejected' : 'approved',
    note: problem ? `${def.approver} 반려: ${problem}` : `${def.approver} 승인: ${days}일 동안 ${def.target}`,
    at: now,
  }
  s.requests = [...s.requests, req]
  await saveGroupware(disk, s)
  return { ok: !problem, message: req.note }
}

/** The latest approved request of this kind, if any. */
export const approved = (s: GroupwareState, kind: AccessKind) =>
  [...s.requests].reverse().find((r) => r.kind === kind && r.status === 'approved') ?? null

export interface LegalResult {
  score: number
  passed: boolean
  /** The questions answered wrong, with why. */
  wrong: { q: string; why: string }[]
}

/** Hand in one course's answers (indexes into each question's choices). */
export async function takeLegal(disk: Disk, course: LegalCourse['id'], answers: number[]): Promise<LegalResult | null> {
  const def = legalCourseById[course]
  if (!def) return null
  const wrong = def.questions.filter((q, i) => answers[i] !== q.answer).map((q) => ({ q: q.q, why: q.why }))
  const score = def.questions.length - wrong.length
  const passed = score >= LEGAL_PASS
  const s = await readGroupware(disk)
  s.legal = [...s.legal, { course, score, passed, year: null }]
  await saveGroupware(disk, s)
  return { score, passed, wrong }
}

/** Courses passed in `year` (null: attempts the game has not dated yet count as this year). */
export function legalPassed(s: GroupwareState, year: number): Set<LegalCourse['id']> {
  return new Set(s.legal.filter((a) => a.passed && (a.year === year || a.year === null)).map((a) => a.course))
}

/** Date undated attempts with the game year; true if anything changed. */
export function stampLegal(s: GroupwareState, year: number): boolean {
  let changed = false
  for (const a of s.legal)
    if (a.year === null) {
      a.year = year
      changed = true
    }
  return changed
}

export const LEAVE_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Send a leave request; the 팀장 answers when the game next looks. */
export async function requestLeave(
  disk: Disk,
  date: string,
  half: LeaveHalf | null,
  reason: string,
  now = Date.now(),
): Promise<Result> {
  if (!LEAVE_DATE.test(date)) return { ok: false, message: `날짜는 YYYY-MM-DD 로 써요 (예: 2026-03-16).` }
  const s = await readGroupware(disk)
  if (s.leave.some((l) => l.date === date && (l.status === 'pending' || l.status === 'approved')))
    return { ok: false, message: `${date} 은 이미 신청했어요.` }
  s.leave = [
    ...s.leave,
    { date, half, reason: reason.trim(), status: 'pending', note: '결재 대기 (팀장 한결)', at: now },
  ]
  await saveGroupware(disk, s)
  return { ok: true, message: `${date} ${leaveKind(half)} 신청을 올렸어요. 팀장 결재를 기다려요.` }
}

/** Take back a request that is waiting or approved (a day already past cannot be, the game refuses it). */
export async function cancelLeave(disk: Disk, date: string): Promise<Result> {
  const s = await readGroupware(disk)
  const l = s.leave.find((x) => x.date === date && (x.status === 'pending' || x.status === 'approved'))
  if (!l) return { ok: false, message: `${date} 에 취소할 신청이 없어요.` }
  l.status = 'cancelled'
  l.note = '내가 취소'
  await saveGroupware(disk, s)
  return { ok: true, message: `${date} 신청을 취소했어요.` }
}

export const leaveKind = (half: LeaveHalf | null) =>
  half === 'am' ? '오전 반차' : half === 'pm' ? '오후 반차' : '연차'
const LEAVE_STATUS: Record<LeaveRequest['status'], string> = {
  pending: '대기',
  approved: '승인',
  rejected: '반려',
  cancelled: '취소',
}

/** HR unlocks a locked account (the app's button; a real company asks for ID on the phone). */
export async function unlockAccount(disk: Disk): Promise<Result> {
  const s = await readGroupware(disk)
  s.failures = 0
  await saveGroupware(disk, s)
  return { ok: true, message: '나은비 매니저가 잠금을 풀어 줬어요. 비밀번호는 그대로예요.' }
}

export async function disconnectVpn(disk: Disk): Promise<Result> {
  const s = await readGroupware(disk)
  if (!s.vpn.connected) return { ok: true, message: '연결돼 있지 않아요.' }
  s.vpn = { connected: false, since: null }
  await saveGroupware(disk, s)
  return { ok: true, message: 'VPN 연결을 끊었어요.' }
}

const clock = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const VPN_HELP = [
  '사용법: vpn status | vpn connect -u <사번> --password-stdin | vpn disconnect',
  "  비밀번호는 명령줄에 쓰지 않고 표준 입력으로 넘겨요: echo '내비밀번호' | vpn connect -u " +
    ACCOUNT_ID +
    ' --password-stdin',
].join('\n')

/**
 * `vpn`: the terminal side of the same connection (like `openconnect` or a company's VPN CLI).
 * The password comes from stdin (`--password-stdin`, as `docker login` takes it), never as an argument.
 */
export async function vpnCommand(
  disk: Disk,
  args: string[],
  stdin: string | null,
  now = Date.now(),
): Promise<{ out: string; err: string; code: number }> {
  const sub = args[0]
  if (!sub || sub === '-h' || sub === '--help') return { out: VPN_HELP, err: '', code: sub ? 0 : 2 }
  if (sub === 'status') {
    const s = await readGroupware(disk)
    return s.vpn.connected
      ? { out: `연결됨: ${VPN_GATEWAY}\n사내 IP: ${VPN_IP}\n연결 시각: ${clock(s.vpn.since ?? now)}`, err: '', code: 0 }
      : { out: '연결 안 됨', err: '', code: 1 }
  }
  if (sub === 'disconnect') return { out: (await disconnectVpn(disk)).message, err: '', code: 0 }
  if (sub === 'connect') {
    if (args.includes('-p') || args.includes('--password') || args.some((a) => a.startsWith('--password=')))
      return {
        out: '',
        err: 'vpn: 비밀번호를 명령줄에 쓰면 셸 기록 (history) 에 남아요. --password-stdin 으로 넘겨요.',
        code: 2,
      }
    const u = args.indexOf('-u')
    const id = u >= 0 ? (args[u + 1] ?? '') : ''
    if (!id) return { out: '', err: `vpn: 사번이 없어요 (-u ${ACCOUNT_ID})`, code: 2 }
    if (!args.includes('--password-stdin'))
      return { out: '', err: 'vpn: 비밀번호를 받을 곳이 없어요. --password-stdin 을 붙이고 파이프로 넘겨요.', code: 2 }
    const pw = (stdin ?? '').replace(/\r?\n$/, '')
    const r = await connectVpn(disk, id, pw, now)
    return r.ok ? { out: r.message, err: '', code: 0 } : { out: '', err: `vpn: ${r.message}`, code: 1 }
  }
  return { out: '', err: `vpn: 모르는 명령 '${sub}'\n${VPN_HELP}`, code: 2 }
}

type Out = { out: string; err: string; code: number }
const ok = (out: string): Out => ({ out, err: '', code: 0 })
const fail = (err: string, code = 1): Out => ({ out: '', err: `gw: ${err}`, code })
const firstLine = (stdin: string | null) => (stdin ?? '').split(/\r?\n/)[0] ?? ''

export const GW_HELP = [
  '사용법: gw <명령>   (바탕화면 그룹웨어 앱과 같은 계정이에요)',
  `  gw login -u <사번> --password-stdin   로그인 (예: echo '${TEMP_PASSWORD}' | gw login -u ${ACCOUNT_ID} --password-stdin)`,
  '  gw passwd --stdin                     새 비밀번호로 바꾸기 (표준 입력으로 새 비밀번호)',
  '  gw status                             내 계정 · 서약 · VPN 상태',
  '  gw pledge                             정보보안 서약 항목 보기',
  '  gw pledge read <항목>                 항목 읽기 (읽은 항목에 표시)',
  '  gw pledge sign                        다 읽고 서명하기',
  '  gw access                             내 권한 신청 목록',
  "  gw access request <db-read|db-write> --days N --reason '사유'   권한 신청 (승인자가 바로 답해요)",
  '  gw edu                                법정 의무교육 과목 보기',
  '  gw edu <과목>                         문제 보기 · gw edu <과목> --answers 1,3,2,1,2 로 제출',
  '  gw leave                              내 연차 · 반차 신청 목록',
  "  gw leave request <YYYY-MM-DD> [--half am|pm] [--reason '…']   연차 (반차) 신청, 팀장이 결재해요",
  '  gw leave cancel <YYYY-MM-DD>          신청 취소',
  ...CHANGE_HELP,
  '  gw unlock                             잠긴 계정 풀어 달라고 인사팀에 요청',
  '  gw logout                             로그아웃',
].join('\n')

/** `gw`: the groupware from the terminal (same state as the app, as a company's internal CLI would be). */
export async function gwCommand(disk: Disk, args: string[], stdin: string | null, now = Date.now()): Promise<Out> {
  const [sub, ...rest] = args
  if (!sub || sub === 'help' || sub === '-h' || sub === '--help') return { out: GW_HELP, err: '', code: sub ? 0 : 2 }
  if (sub === 'login') {
    if (rest.includes('-p') || rest.includes('--password'))
      return fail('비밀번호를 명령줄에 쓰면 셸 기록에 남아요. --password-stdin 으로 넘겨요.', 2)
    const u = rest.indexOf('-u')
    const id = u >= 0 ? (rest[u + 1] ?? '') : ''
    if (!id) return fail(`사번이 없어요 (-u ${ACCOUNT_ID})`, 2)
    if (!rest.includes('--password-stdin')) return fail('--password-stdin 을 붙이고 비밀번호를 파이프로 넘겨요.', 2)
    const r = await login(disk, id, firstLine(stdin))
    return r.ok
      ? ok(r.mustChange ? `${r.message}\n다음: echo '새비밀번호' | gw passwd --stdin` : r.message)
      : fail(r.message)
  }
  if (sub === 'logout') {
    await logout(disk)
    return ok('로그아웃했어요.')
  }
  if (sub === 'passwd') {
    if (!rest.includes('--stdin')) return fail('--stdin 을 붙이고 새 비밀번호를 파이프로 넘겨요.', 2)
    const next = firstLine(stdin)
    const r = await changePassword(disk, next, next, now)
    return r.ok ? ok(r.message) : fail(r.message)
  }
  if (sub === 'unlock') return ok((await unlockAccount(disk)).message)
  if (sub === 'edu') {
    const s = await readGroupware(disk)
    const [course] = rest
    if (!course) {
      const latest = Math.max(0, ...s.legal.map((a) => a.year ?? 0))
      const passed = new Set(
        s.legal.filter((a) => a.passed && (a.year === null || a.year === latest)).map((a) => a.course),
      )
      return ok(
        [
          `법정 의무교육 (해마다 한 번, 과목마다 ${LEGAL_PASS}/5 이상이면 이수)`,
          ...legalCourses.map((c) => `  [${passed.has(c.id) ? 'x' : ' '}] ${c.id.padEnd(11)} ${c.title}`),
          '문제 보기: gw edu <과목>',
        ].join('\n'),
      )
    }
    const def = legalCourseById[course as LegalCourse['id']]
    if (!def) return fail(`그런 과목이 없어요. 과목: ${legalCourses.map((c) => c.id).join(' ')}`, 2)
    const a = rest.indexOf('--answers')
    if (a < 0)
      return ok(
        [
          `${def.title} · ${def.basis}`,
          ...def.questions.flatMap((q, i) => [`${i + 1}. ${q.q}`, ...q.choices.map((c, j) => `   ${j + 1}) ${c}`)]),
          `제출: gw edu ${def.id} --answers ${def.questions.map(() => 'N').join(',')}`,
        ].join('\n'),
      )
    const answers = (rest[a + 1] ?? '').split(',').map((x) => Number(x.trim()) - 1)
    if (answers.length !== def.questions.length || answers.some((x) => !Number.isInteger(x) || x < 0))
      return fail(`답을 ${def.questions.length}개, 쉼표로 이어 써요 (예: --answers 1,3,2,1,2)`, 2)
    const r = (await takeLegal(disk, def.id, answers))!
    const lines = [
      `${def.title}: ${r.score}/${def.questions.length} · ${r.passed ? '이수' : `미이수 (${LEGAL_PASS}개 이상 맞혀야 해요, 다시 볼 수 있어요)`}`,
    ]
    for (const w of r.wrong) lines.push(`  틀림: ${w.q}\n        ${w.why}`)
    return r.passed ? ok(lines.join('\n')) : { out: lines.join('\n'), err: '', code: 1 }
  }
  if (sub === 'access') {
    const s = await readGroupware(disk)
    const [act, kind] = rest
    if (!act) {
      if (!s.requests.length) return ok("신청한 권한이 없어요. 예: gw access request db-read --days 90 --reason '…'")
      return ok(
        s.requests
          .map(
            (r) =>
              `${r.status === 'approved' ? '승인' : '반려'}  ${r.kind.padEnd(8)} ${r.days}일  ${r.reason}\n      ${r.note}`,
          )
          .join('\n'),
      )
    }
    if (act !== 'request') return fail(`모르는 명령 'access ${act}'`, 2)
    if (kind !== 'db-read' && kind !== 'db-write')
      return fail('권한 종류: db-read (DB 읽기) · db-write (운영 DB 쓰기)', 2)
    const d = rest.indexOf('--days')
    const r = rest.indexOf('--reason')
    if (d < 0 || r < 0) return fail("--days 와 --reason 을 같이 써요 (예: --days 3 --reason '…')", 2)
    const res = await requestAccess(disk, kind, rest[r + 1] ?? '', Number(rest[d + 1]), now)
    return res.ok ? ok(res.message) : fail(res.message)
  }
  if (sub === 'change' || sub === 'freeze') return changeCommand(disk, sub, rest, now)
  if (sub === 'leave') {
    const [act, date] = rest
    if (!act) {
      const s = await readGroupware(disk)
      if (!s.leave.length) return ok("신청한 연차가 없어요. 예: gw leave request 2026-03-16 --reason '병원'")
      return ok(
        s.leave
          .map((l) => `${LEAVE_STATUS[l.status]}  ${l.date}  ${leaveKind(l.half)}  ${l.reason || '-'}\n      ${l.note}`)
          .join('\n'),
      )
    }
    if (act === 'cancel') {
      if (!date) return fail('날짜를 주세요. 예) gw leave cancel 2026-03-16', 2)
      const r = await cancelLeave(disk, date)
      return r.ok ? ok(r.message) : fail(r.message)
    }
    if (act !== 'request') return fail(`모르는 명령 'leave ${act}'`, 2)
    if (!date) return fail('날짜를 주세요. 예) gw leave request 2026-03-16', 2)
    const h = rest.indexOf('--half')
    const half = h >= 0 ? rest[h + 1] : null
    if (half !== null && half !== 'am' && half !== 'pm') return fail('--half 는 am (오전) 이나 pm (오후) 이에요.', 2)
    const r = rest.indexOf('--reason')
    const res = await requestLeave(disk, date, half, r >= 0 ? (rest[r + 1] ?? '') : '', now)
    return res.ok ? ok(res.message) : fail(res.message)
  }
  if (sub === 'status') {
    const s = await readGroupware(disk)
    return ok(
      [
        `계정: ${ACCOUNT_ID}${s.failures >= MAX_FAILURES ? ' (잠김)' : ''}${s.signedIn ? ' · 로그인됨' : ''}`,
        `비밀번호: ${s.passwordHash ? '내가 바꾼 비밀번호' : '임시 비밀번호 (바꿔야 해요)'}`,
        `정보보안 서약: ${s.pledgeAgreedAt ? '서명함' : `안 함 (읽은 항목 ${s.pledgeChecked.length}/${PLEDGE.length})`}`,
        `VPN: ${s.vpn.connected ? `연결됨 (${VPN_IP})` : '연결 안 됨'}`,
      ].join('\n'),
    )
  }
  if (sub === 'pledge') {
    const s = await readGroupware(disk)
    const [act, item] = rest
    if (!act)
      return ok(
        [
          '정보보안 서약서 (항목마다 gw pledge read <항목> 으로 읽어요)',
          ...PLEDGE.map((p) => `  [${s.pledgeChecked.includes(p.id) ? 'x' : ' '}] ${p.id.padEnd(8)} ${p.title}`),
          s.pledgeAgreedAt ? '서명 완료' : '다 읽었으면: gw pledge sign',
        ].join('\n'),
      )
    if (act === 'read') {
      const p = PLEDGE.find((x) => x.id === item)
      if (!p) return fail(`그런 항목이 없어요. 항목: ${PLEDGE.map((x) => x.id).join(' ')}`, 2)
      await tickPledge(disk, p.id, true)
      return ok(`${p.title}\n${p.text}`)
    }
    if (act === 'sign') {
      const r = await signPledge(disk, now)
      return r.ok ? ok(r.message) : fail(r.message)
    }
    return fail(`모르는 명령 'pledge ${act}'`, 2)
  }
  return fail(`모르는 명령 '${sub}'\n${GW_HELP}`, 2)
}
