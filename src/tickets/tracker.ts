import type { Disk } from '../terminal/fs'

/**
 * 이슈 트래커 (docs/GAPS_PLAN.md G-2d): the team's Jira-like board. Every job the player is handed
 * also becomes a ticket with a key (`DTV-101`), a status (할 일 → 진행 중 → 리뷰 → 완료), who asked,
 * a priority and comments. The portal's work card stays; the ticket is the same work as the team
 * tracks it.
 *
 * The state lives on the PC's disk, so the app (IssueApp.vue), the terminal (`ticket`) and the
 * training's checks all read the same file. The game opens a ticket when it hands out a job and
 * closes it (완료) when the job is done: 완료 is the 팀장's move, not the player's.
 */

export const TICKETS_FILE = '/var/lib/mc/tickets.json'
export const PROJECT = 'DTV'
/** The first job ticket's number (DTV-100 is the training's practice ticket). */
const FIRST = 101

export type TicketStatus = 'todo' | 'doing' | 'review' | 'done'
export const STATUSES: TicketStatus[] = ['todo', 'doing', 'review', 'done']
export const STATUS_LABEL: Record<TicketStatus, string> = {
  todo: '할 일',
  doing: '진행 중',
  review: '리뷰',
  done: '완료',
}
export type Priority = '높음' | '보통' | '낮음'

export interface TicketComment {
  who: string
  text: string
  at: number
}

export interface Ticket {
  key: string
  /** The job (mission id) it tracks; null for a ticket made by hand. */
  missionId: string | null
  title: string
  reporter: string
  assignee: string
  priority: Priority
  status: TicketStatus
  comments: TicketComment[]
  /** Statuses it has been in, oldest first (the board's history line, and "was it ever in 리뷰"). */
  history: { status: TicketStatus; at: number }[]
  created: number
}

export interface TrackerState {
  tickets: Ticket[]
  /** From 주니어 on a commit to the team repo must carry a ticket key (the PR review checks it). */
  keyRule: boolean
}

const fresh = (): TrackerState => ({ tickets: [], keyRule: false })

export async function readTracker(disk: Disk): Promise<TrackerState> {
  try {
    return { ...fresh(), ...(JSON.parse(await disk.readText(TICKETS_FILE)) as Partial<TrackerState>) }
  } catch {
    return fresh()
  }
}

export async function saveTracker(disk: Disk, s: TrackerState) {
  // Another writer may make the folder in the same moment (EEXIST): it is there either way.
  await disk.mkdirp(TICKETS_FILE.slice(0, TICKETS_FILE.lastIndexOf('/'))).catch(() => {})
  await disk.writeText(TICKETS_FILE, JSON.stringify(s))
}

export const ME = '나'
/** `DTV-104`: a ticket key anywhere in a text (commit message, branch name). */
export const KEY_RE = new RegExp(`\\b${PROJECT}-\\d+\\b`)
export const keysIn = (text: string) => [...text.matchAll(new RegExp(KEY_RE.source, 'g'))].map((m) => m[0])

const nextKey = (s: TrackerState) => {
  const nums = s.tickets.map((t) => Number(t.key.split('-')[1])).filter((n) => n >= FIRST)
  return `${PROJECT}-${nums.length ? Math.max(...nums) + 1 : FIRST}`
}

export interface NewTicket {
  missionId: string | null
  title: string
  reporter: string
  priority?: Priority
  /** A fixed key (the training's practice ticket); otherwise the next number. */
  key?: string
}

/** Open a ticket for a job (one open ticket per job: handing the same job out again reuses it). */
export async function openTicket(disk: Disk, t: NewTicket, now = Date.now()): Promise<Ticket> {
  const s = await readTracker(disk)
  const same = s.tickets.find(
    (x) => x.status !== 'done' && ((t.key && x.key === t.key) || (t.missionId && x.missionId === t.missionId)),
  )
  if (same) return same
  const ticket: Ticket = {
    key: t.key ?? nextKey(s),
    missionId: t.missionId,
    title: t.title,
    reporter: t.reporter,
    assignee: ME,
    priority: t.priority ?? '보통',
    status: 'todo',
    comments: [],
    history: [{ status: 'todo', at: now }],
    created: now,
  }
  s.tickets = [...s.tickets.filter((x) => x.key !== ticket.key), ticket]
  await saveTracker(disk, s)
  return ticket
}

export const findTicket = (s: TrackerState, key: string) =>
  s.tickets.find((t) => t.key.toLowerCase() === key.trim().toLowerCase())

/** The open ticket for a job, if any. */
export const ticketFor = (s: TrackerState, missionId: string) =>
  [...s.tickets].reverse().find((t) => t.missionId === missionId)

/** `진행중`, `진행 중`, `doing`, `review`, … to a status. */
export function parseStatus(word: string): TicketStatus | null {
  const w = word.replace(/\s+/g, '').toLowerCase()
  if (['할일', 'todo', 'to-do', 'open'].includes(w)) return 'todo'
  if (['진행중', 'doing', 'inprogress', 'in-progress', 'progress'].includes(w)) return 'doing'
  if (['리뷰', '리뷰중', 'review', 'inreview', 'in-review'].includes(w)) return 'review'
  if (['완료', 'done', 'closed'].includes(w)) return 'done'
  return null
}

export type Result = { ok: true; message: string } | { ok: false; message: string }

/** The player moves a ticket. 완료 is not theirs to set: the 팀장 closes it when the work is accepted. */
export async function moveTicket(disk: Disk, key: string, to: TicketStatus, now = Date.now()): Promise<Result> {
  const s = await readTracker(disk)
  const t = findTicket(s, key)
  if (!t) return { ok: false, message: `${key} 티켓이 없어요.` }
  if (t.status === 'done') return { ok: false, message: `${t.key} 는 이미 완료됐어요.` }
  if (to === 'done') return { ok: false, message: '완료는 팀장이 확인하고 옮겨요. 다 했으면 리뷰로 옮겨요.' }
  if (t.status === to) return { ok: true, message: `${t.key} 는 이미 ${STATUS_LABEL[to]} 이에요.` }
  t.status = to
  t.history.push({ status: to, at: now })
  await saveTracker(disk, s)
  return { ok: true, message: `${t.key} → ${STATUS_LABEL[to]}` }
}

export async function commentTicket(
  disk: Disk,
  key: string,
  text: string,
  who = ME,
  now = Date.now(),
): Promise<Result> {
  const body = text.trim()
  if (!body) return { ok: false, message: '댓글 내용이 비었어요.' }
  const s = await readTracker(disk)
  const t = findTicket(s, key)
  if (!t) return { ok: false, message: `${key} 티켓이 없어요.` }
  t.comments.push({ who, text: body, at: now })
  await saveTracker(disk, s)
  return { ok: true, message: `${t.key} 에 댓글을 달았어요.` }
}

/** The game closes a job's ticket when the job is done. Returns the ticket as it was (or null). */
export async function closeTicket(disk: Disk, missionId: string, now = Date.now()): Promise<Ticket | null> {
  const s = await readTracker(disk)
  const t = ticketFor(s, missionId)
  if (!t || t.status === 'done') return null
  const before = { ...t, history: [...t.history] }
  t.status = 'done'
  t.history.push({ status: 'done', at: now })
  await saveTracker(disk, s)
  return before
}

export const everIn = (t: Ticket, status: TicketStatus) => t.history.some((h) => h.status === status)

export async function setKeyRule(disk: Disk, on: boolean) {
  const s = await readTracker(disk)
  if (s.keyRule === on) return
  s.keyRule = on
  await saveTracker(disk, s)
}

type Out = { out: string; err: string; code: number }
const ok = (out: string): Out => ({ out, err: '', code: 0 })
const fail = (err: string, code = 1): Out => ({ out: '', err: `ticket: ${err}`, code })

export const TICKET_HELP = [
  '사용법: ticket <명령>   (바탕화면 이슈 트래커 앱과 같은 보드예요)',
  '  ticket list [--all]                 내 티켓 (--all 은 완료도)',
  '  ticket view <키>                    티켓 자세히 (댓글 · 지나온 상태)',
  '  ticket move <키> <할일|진행중|리뷰>  상태 옮기기 (완료는 팀장이 옮겨요)',
  "  ticket comment <키> '내용'          댓글 달기",
  `  커밋 메시지에 티켓 키를 넣어요: git commit -m 'fix: ${PROJECT}-104 버스 캐시 시간 수정'`,
].join('\n')

const pad = (s: string, n: number) =>
  s + ' '.repeat(Math.max(0, n - [...s].reduce((w, c) => w + (c > 'ᄀ' ? 2 : 1), 0)))
const clock = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function listText(s: TrackerState, all: boolean): string {
  const rows = s.tickets.filter((t) => all || t.status !== 'done')
  if (!rows.length) return all ? '티켓이 없어요.' : '열린 티켓이 없어요. (완료까지 보려면 --all)'
  const head = `${pad('키', 9)}${pad('상태', 8)}${pad('우선', 6)}제목`
  return [
    head,
    ...rows.map((t) => `${pad(t.key, 9)}${pad(STATUS_LABEL[t.status], 8)}${pad(t.priority, 6)}${t.title}`),
  ].join('\n')
}

export function viewText(t: Ticket): string {
  return [
    `${t.key}  ${t.title}`,
    `상태: ${STATUS_LABEL[t.status]}   우선순위: ${t.priority}   담당: ${t.assignee}   요청: ${t.reporter}`,
    `지나온 상태: ${t.history.map((h) => STATUS_LABEL[h.status]).join(' → ')}`,
    t.comments.length ? '댓글:' : '댓글: 없음',
    ...t.comments.map((c) => `  [${clock(c.at)}] ${c.who}: ${c.text}`),
  ].join('\n')
}

/** `ticket`: the board from the terminal (same state as the app, like `jira` or `gh issue`). */
export async function ticketCommand(disk: Disk, args: string[], now = Date.now()): Promise<Out> {
  const [sub, ...rest] = args
  if (!sub || sub === 'help' || sub === '-h' || sub === '--help')
    return { out: TICKET_HELP, err: '', code: sub ? 0 : 2 }
  if (sub === 'list' || sub === 'ls') return ok(listText(await readTracker(disk), rest.includes('--all')))
  if (sub === 'view' || sub === 'show') {
    if (!rest[0]) return fail('키를 주세요. 예) ticket view DTV-101', 2)
    const t = findTicket(await readTracker(disk), rest[0])
    return t ? ok(viewText(t)) : fail(`${rest[0]} 티켓이 없어요.`)
  }
  if (sub === 'move') {
    const [key, ...word] = rest
    if (!key || !word.length) return fail('사용법: ticket move <키> <할일|진행중|리뷰>', 2)
    const to = parseStatus(word.join(''))
    if (!to) return fail(`모르는 상태 '${word.join(' ')}' (할일 · 진행중 · 리뷰)`, 2)
    const r = await moveTicket(disk, key, to, now)
    return r.ok ? ok(r.message) : fail(r.message)
  }
  if (sub === 'comment') {
    const [key, ...text] = rest
    if (!key || !text.length) return fail("사용법: ticket comment <키> '내용'", 2)
    const r = await commentTicket(disk, key, text.join(' '), ME, now)
    return r.ok ? ok(r.message) : fail(r.message)
  }
  return fail(`모르는 명령 '${sub}'\n${TICKET_HELP}`, 2)
}
