import git from 'isomorphic-git'
import { computed } from 'vue'
import { passes } from '../data/bank/run'
import type { BankCheck } from '../data/bank/types'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { staffById } from '../data/staff'
import type { StaffId } from '../data/staff'
import { teamById, teamProjects } from '../data/team'
import { loadDags, runsOf } from '../airflow/state'
import { checkDoc } from '../docs/check'
import { withKafka } from '../kafka/engine'
import { readCsvOutput } from '../spark/history'
import { parseMermaid, reaches } from '../docs/mermaid'
import { checkDbml } from '../erd/check'
import { CARD_STATES } from '../data/team/types'
import type { CardState, TeamCard, TeamCheck, TeamEvent, TeamProject } from '../data/team/types'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { color, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import { commitToBranch } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import { addBond } from './bond'
import { onFounder } from './founder'
import { addMastery } from './mastery'
import { note, say, store } from './store'
import { earn, won } from './wallet'

/**
 * 팀 프로젝트 (docs/TEAM_PROJECT_PLAN.md, TP-1): one project at a time from the portal, from
 * 주니어. The repository lives in ~/team/<repo>; the board (`board` command and the 팀 보드 app,
 * same functions) keeps the cards; the steps are judged in order after every command, like the
 * hard work, and each finished step lets the team move (a coworker's PR is merged into main).
 */
export const TEAM_DIR = `${HOME}/team`
export const teamFolder = (p: TeamProject) => `${TEAM_DIR}/${p.repo}`
const SERVED = ['/srv/staging', '/srv']

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** `founder`: a company project while on the 창업 루트; `company`: a 창업 project before it. */
export type TeamState = 'cleared' | 'active' | 'open' | 'rank' | 'busy' | 'founder' | 'company'

export function teamState(p: TeamProject): TeamState {
  const t = store.team
  if (t.active === p.id) return 'active'
  if (t.cleared[p.id]) return 'cleared'
  if (onFounder() !== !!p.founder) return p.founder ? 'company' : 'founder'
  if (!p.founder && rankIndex(store.career.rank) < rankIndex(p.rank)) return 'rank'
  if (t.active) return 'busy'
  return 'open'
}

/** A project as played with a role: the role's cards, branches, card and steps. */
export function withRole(p: TeamProject, role: string | null): TeamProject {
  const r = p.roles?.find((x) => x.card === role)
  return r ? { ...p, cards: r.cards, branches: r.branches, mine: r.card, steps: r.steps } : p
}

export const activeTeam = computed(() => {
  const p = store.team.active ? teamById[store.team.active] : undefined
  return p ? withRole(p, store.team.role) : null
})
export const teamBoard = computed(() => teamProjects.map((p) => ({ project: p, state: teamState(p) })))
/** The step the player is on (null when none is running). */
export const teamStepIndex = computed(() => {
  if (!activeTeam.value) return null
  const i = store.team.done.findIndex((d) => !d)
  return i < 0 ? null : i
})

/** The cards added during the sprint, as board cards. */
function extraCards(): TeamCard[] {
  return (store.team.extra ?? []).map((x) => ({
    id: x.id,
    title: x.title,
    role: x.kind === 'bug' ? '버그' : '다음 스프린트',
    owner: null,
    state: x.kind === 'bug' ? 'doing' : 'todo',
    branch: x.branch,
    pr: x.pr,
  }))
}
const isBacklog = (id: string) => (store.team.extra ?? []).some((x) => x.id === id && x.kind === 'backlog')

/** Where each card is now. */
export function cardsOf(p: TeamProject): (TeamCard & { mine: boolean })[] {
  return [...p.cards, ...extraCards()].map((c) => {
    const now = store.team.cards[c.id]
    const owner = now ? now.owner : c.owner
    return {
      ...c,
      owner: owner === 'me' ? null : (owner as StaffId | null),
      mine: owner === 'me',
      state: now?.state ?? c.state,
    }
  })
}

const author = (id: StaffId) => ({ name: staffById[id].name, email: `${id}@dativus.example` })
const ownerName = (c: { owner: StaffId | null; mine: boolean }) =>
  c.mine ? '나' : c.owner ? staffById[c.owner].name : '담당 없음'

// ── laying the repository out ──

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

let preparing: Promise<void> = Promise.resolve()
export const teamReady = () => preparing

/** The repository from scratch: main's first commit, then each coworker's branch on top of it. */
export async function layOutTeam(ws: Workspace, p: TeamProject) {
  const dir = teamFolder(p)
  const { disk } = ws
  const fs = disk.fs
  await removeTree(disk, dir)
  for (const root of SERVED) await removeTree(disk, `${root}/${p.repo}`)
  const runs = ws.pythonRuns
  for (let i = runs.length - 1; i >= 0; i--) if (runs[i]!.script.startsWith(`${dir}/`)) runs.splice(i, 1)
  const branches = new Set(p.cards.map((c) => c.branch))
  const fixes = `fix/${cardPrefix(p)}-`
  for (let i = ws.pushes.length - 1; i >= 0; i--) {
    const b = ws.pushes[i]!.branch
    if (branches.has(b) || b.startsWith(fixes)) ws.pushes.splice(i, 1)
  }

  if (p.dropSql) await ws.db.exec(p.dropSql)
  if (p.reset) await p.reset(ws)

  await disk.mkdirp(dir)
  await git.init({ fs, dir, defaultBranch: 'main' })
  for (const [path, text] of Object.entries(p.files)) {
    const full = `${dir}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
    await git.add({ fs, dir, filepath: path })
  }
  const lead = p.branches[p.branches.length - 1]?.by ?? p.mentor
  await git.commit({
    fs,
    dir,
    message: 'chore: 프로젝트 시작 (SPEC · 뼈대 · 테스트)',
    author: { ...author(lead), timestamp: 1772755200, timezoneOffset: -540 },
  })
  let minute = 0
  for (const b of p.branches) {
    const card = p.cards.find((c) => c.id === b.card)!
    for (const commit of b.commits)
      await commitToBranch(disk, {
        dir,
        branch: card.branch,
        from: 'main',
        files: commit.files,
        message: commit.message,
        author: author(b.by),
        isoDate: new Date((1772755200 + ++minute * 600) * 1000).toISOString(),
      })
  }
}

// ── starting, restarting, quitting ──

function teach(p: TeamProject) {
  const i = teamStepIndex.value
  if (i === null) return
  const s = p.steps[i]!
  say(p.mentor, `팀 프로젝트 ${i + 1}/${p.steps.length} · ${s.label}\n${s.teach}`)
}

function begin(ws: Workspace, p: TeamProject) {
  store.team.done = p.steps.map(() => false)
  store.team.cards = {}
  store.team.demo = null
  store.team.reviews = {}
  store.team.standup = null
  store.team.extra = []
  store.team.cut = []
  store.team.fixed = []
  store.team.hired = []
  preparing = preparing.then(async () => {
    try {
      await layOutTeam(ws, p)
    } catch (e) {
      console.error(`팀 프로젝트 준비 실패: ${p.id}`, e)
    }
  })
  return preparing
}

/** Take a project from the portal (with a role, if it has roles). False if it is not open. */
export function startTeam(ws: Workspace, id: string, role: string | null = null): boolean {
  const base = teamById[id]
  if (!base || teamState(base) !== 'open') return false
  if (base.roles && !base.roles.some((r) => r.card === role)) return false
  const p = withRole(base, role)
  store.team.active = id
  store.team.role = base.roles ? role : null
  void begin(ws, p)
  const r = base.roles?.find((x) => x.card === role)
  const mine = r ? `\n내 역할: ${r.name} (${r.card}) · ${staffById[r.helper].name} 님은 다른 일을 도와요.` : ''
  say(
    p.from,
    `팀 프로젝트 · ${p.title}\n${p.brief}${mine}\n저장소: ${teamFolder(p).replace(HOME, '~')} · 팀 보드: board`,
  )
  teach(p)
  return true
}

/** Lay the repository out again and start from step one. */
export function restartTeam(ws: Workspace): boolean {
  const p = activeTeam.value
  if (!p) return false
  void begin(ws, p)
  note(p.mentor, `팀 프로젝트 · ${p.title} 를 처음부터 다시 시작해요.`)
  teach(p)
  return true
}

/** Put the project down (the folder stays until it is started again). */
export function quitTeam() {
  const p = activeTeam.value
  if (!p) return
  store.team.active = null
  store.team.role = null
  store.team.done = []
  store.team.cards = {}
  store.team.demo = null
  store.team.reviews = {}
  store.team.standup = null
  store.team.extra = []
  store.team.cut = []
  store.team.fixed = []
  store.team.hired = []
  note(p.mentor, `팀 프로젝트 · ${p.title} 를 내려놓았어요. 포털에서 언제든 다시 할 수 있어요.`)
}

// ── judging ──

async function headOf(ws: Workspace, dir: string, ref: string) {
  return git.resolveRef({ fs: ws.disk.fs, dir, ref }).catch(() => null)
}

async function fileAt(ws: Workspace, dir: string, ref: string, filepath: string) {
  try {
    const oid = await git.resolveRef({ fs: ws.disk.fs, dir, ref })
    const { blob } = await git.readBlob({ fs: ws.disk.fs, dir, oid, filepath })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

/** The branch has main's head in its history. */
async function upToDate(ws: Workspace, dir: string, branch: string) {
  const [head, main] = [await headOf(ws, dir, branch), await headOf(ws, dir, 'main')]
  if (!head || !main) return false
  if (head === main) return true
  return git.isDescendent({ fs: ws.disk.fs, dir, oid: head, ancestor: main, depth: -1 }).catch(() => false)
}

/** The branch's head is what was pushed last for it. */
async function pushedNow(ws: Workspace, dir: string, branch: string) {
  const head = await headOf(ws, dir, branch)
  const last = [...ws.pushes].reverse().find((x) => x.branch === branch)
  return !!head && last?.oid === head
}

async function holds(ws: Workspace, p: TeamProject, k: TeamCheck): Promise<boolean> {
  const dir = teamFolder(p)
  if ('card' in k) {
    const c = cardsOf(p).find((x) => x.id === k.card.id)
    if (!c) return false
    if (k.card.owner === 'me' && !c.mine) return false
    if (k.card.ownerIn && !(c.owner && k.card.ownerIn.includes(c.owner))) return false
    return !k.card.state || c.state === k.card.state
  }
  if ('gitHas' in k) {
    const text = await fileAt(ws, dir, k.gitHas.ref, k.gitHas.file)
    if (text === null) return false
    return (
      (k.gitHas.contains ?? []).every((s) => text.includes(s)) && !(k.gitHas.lacks ?? []).some((s) => text.includes(s))
    )
  }
  if ('pushed' in k) return pushedNow(ws, dir, k.pushed.branch)
  if ('upToDate' in k) return upToDate(ws, dir, k.upToDate.branch)
  if ('path' in k) {
    if (!(await ws.disk.exists(k.path.file))) return false
    return (await ws.disk.readText(k.path.file)).includes(k.path.contains)
  }
  if ('demo' in k) return store.team.demo !== null
  if ('stream' in k) {
    const q = k.stream
    return withKafka(ws.disk, (kf) => {
      if (!kf.d.topics[q.topic]) return false
      const parts = kf.topicView(q.topic).partitions
      if (parts.length !== q.partitions) return false
      if (parts.reduce((n, x) => n + x.end - x.start, 0) < q.min) return false
      if (!q.group) return true
      const g = kf.d.groups[q.group]
      return !!g && parts.every((x) => (g.offsets[`${q.topic}:${x.partition}`] ?? 0) >= x.end)
    })
  }
  if ('sparkOut' in k) {
    const q = k.sparkOut
    const out = await readCsvOutput(ws.disk, `${dir}/${q.dir}`)
    if (!out || (q.files !== undefined && out.files !== q.files)) return false
    const want = Object.entries(q.equals)
    return (
      out.rows.length === want.length &&
      want.every(([key, v]) => out.rows.some((r) => r[q.key] === key && Number(r[q.value]) === Number(v)))
    )
  }
  if ('dag' in k) {
    const { dags } = await loadDags(ws.disk)
    const d = dags.find((x) => x.dag_id === k.dag.id)
    return !!d && k.dag.edges.every(([up, down]) => d.tasks.find((t) => t.task_id === down)?.upstream.includes(up))
  }
  if ('dagRun' in k) return (await runsOf(ws.disk, k.dagRun.id))[k.dagRun.date]?.state === 'success'
  if ('cut' in k) return (store.team.cut ?? []).includes(k.cut.card)
  if ('hired' in k) return k.hired.anyOf.some((id) => (store.team.hired ?? []).includes(id))
  if ('doc' in k) {
    const file = `${dir}/${k.doc.file}`
    if (!(await ws.disk.exists(file))) return false
    const text = await ws.disk.readText(file)
    const review = checkDoc(text)
    return review.ok && review.kind === k.doc.kind && (k.doc.contains ?? []).every((w) => text.includes(w))
  }
  if ('erd' in k) {
    const file = `${dir}/${k.erd.file}`
    if (!(await ws.disk.exists(file))) return false
    const { model, findings } = checkDbml(await ws.disk.readText(file))
    if (findings.some((f) => f.level === 'error')) return false
    return k.erd.tables.every((t) => model.tables.some((x) => x.name === t)) && model.refs.length >= k.erd.refs
  }
  if ('flow' in k) {
    const file = `${dir}/${k.flow.file}`
    if (!(await ws.disk.exists(file))) return false
    const d = parseMermaid(await ws.disk.readText(file))
    return d.type === 'flowchart' && k.flow.reaches.every(([a, b]) => reaches(d, a, b))
  }
  if ('standup' in k) {
    const said = store.team.standup
    return !!said && k.standup.mentions.every((m) => said.toLowerCase().includes(m.toLowerCase()))
  }
  if ('review' in k) return !!reviewOf(k.review.card) === k.review.open
  if ('added' in k) {
    const want = k.added
    for (const c of cardsOf(p)) {
      if (!(store.team.extra ?? []).some((x) => x.id === c.id && x.kind === want.kind)) continue
      if (!c.title.includes(want.title)) continue
      if (want.kind === 'backlog' ? c.owner || c.mine : !c.mine) continue
      if (want.state && c.state !== want.state) continue
      if (want.branched && !(await headOf(ws, dir, c.branch))) continue
      return true
    }
    return false
  }
  return passes({ ws, dir }, [k as BankCheck], p.files)
}

/** Whether step `i` of the project holds now. */
export async function teamStepHolds(ws: Workspace, p: TeamProject, i: number) {
  for (const k of p.steps[i]!.check) if (!(await holds(ws, p, k).catch(() => false))) return false
  return true
}

/** After every command at work: steps that now hold are done, in order, and the team moves on. */
export async function checkTeam(ws: Workspace) {
  await preparing
  const p = activeTeam.value
  if (!p) return
  const t = store.team
  let moved = false
  for (const [i, step] of p.steps.entries()) {
    if (t.done[i]) continue
    if (!(await teamStepHolds(ws, p, i)) || store.team.active !== p.id) break
    t.done[i] = true
    moved = true
    for (const e of step.then ?? []) await happen(ws, p, e)
  }
  if (t.done.every(Boolean)) return cleared(p)
  if (moved) teach(p)
}

/** The open change request on a card (older saves have no `reviews`). */
export const reviewOf = (card: string) => store.team.reviews?.[card] ?? null

async function happen(ws: Workspace, p: TeamProject, e: TeamEvent) {
  if ('say' in e) return say(e.say.from, e.say.text)
  if ('review' in e) {
    store.team.reviews = { ...store.team.reviews, [e.review.card]: { from: e.review.from, text: e.review.text } }
    const card = p.cards.find((c) => c.id === e.review.card)
    return say(e.review.from, `PR #${card?.pr ?? ''} 리뷰 · 변경 요청 (Request changes)\n${e.review.text}`)
  }
  if ('open' in e) {
    const now = cardsOf(p).find((c) => c.id === e.open.card)
    if (now && now.owner && now.state === 'doing') setCard(now.id, now.owner, 'review')
    return
  }
  if ('approve' in e) {
    const r = reviewOf(e.approve.card)
    if (!r) return
    const rest = { ...store.team.reviews }
    delete rest[e.approve.card]
    store.team.reviews = rest
    return say(r.from as StaffId, '고친 거 확인했어요. 승인 (Approve) 할게요. 충돌만 없으면 머지돼요.')
  }
  const card = p.cards.find((c) => c.id === e.merge.card)!
  const b = p.branches.find((x) => x.card === card.id)!
  const files = Object.assign({}, ...b.commits.map((c) => c.files)) as Record<string, string>
  // PM: the fix pushed after a change request is on the branch too.
  if (b.ci && (store.team.fixed ?? []).includes(card.id)) Object.assign(files, b.ci.fix)
  const dir = teamFolder(p)
  // The shared change log: their line goes in under the heading of main's log as it is now.
  if (p.changelog && b.log) {
    const now = (await fileAt(ws, dir, 'main', p.changelog.file)) ?? ''
    files[p.changelog.file] = now.includes(b.log)
      ? now
      : now.replace(p.changelog.after, `${p.changelog.after}${b.log}\n`)
  }
  // Late, in a hurry: one more commit on their branch, tests not run.
  const bug = e.merge.bug
  if (bug && files[bug.file]) {
    files[bug.file] = files[bug.file]!.replace(bug.find, bug.replace)
    await commitToBranch(ws.disk, {
      dir,
      branch: card.branch,
      files: { [bug.file]: files[bug.file]! },
      message: `fix: ${card.id} 리뷰 반영 (급함)`,
      author: author(b.by),
      isoDate: new Date().toISOString(),
    })
  }
  const head = await headOf(ws, dir, card.branch)
  if (!head) return
  await commitToBranch(ws.disk, {
    dir,
    branch: 'main',
    files,
    merge: head,
    message: `Merge pull request #${card.pr} from ${card.branch}\n\n${card.id} ${card.title}`,
    author: author(b.by),
    isoDate: new Date().toISOString(),
  })
  store.team.cards[card.id] = { owner: b.by, state: 'done' }
  await refreshMain(ws, dir)
}

/** A merge moved main: if the player is on main with nothing changed, bring the folder along. */
async function refreshMain(ws: Workspace, dir: string) {
  const fs = ws.disk.fs
  const current = await git.currentBranch({ fs, dir }).catch(() => null)
  if (current !== 'main') return
  try {
    await git.checkout({ fs, dir, ref: 'main' })
  } catch {
    /* local changes: the player sees main moved in git status */
  }
}

function cleared(p: TeamProject) {
  const t = store.team
  const score = t.demo ?? 0
  t.active = null
  t.role = null
  t.done = []
  t.reviews = {}
  t.standup = null
  t.extra = []
  t.cut = []
  t.fixed = []
  t.hired = []
  t.cleared[p.id] = store.career.day
  const prize = Math.round((p.prize * (2 + score / p.demo.length)) / 3 / 10_000) * 10_000
  // 창업 팀: the prize is seed money into the fund, not pay.
  if (p.founder) store.founder.fund += prize
  else earn(prize, `팀 프로젝트 · ${p.title}`)
  addMastery('git', 4)
  for (const b of p.branches) addBond(b.by as Parameters<typeof addBond>[0], 2, false)
  note(
    p.from,
    `팀 프로젝트 완료 · ${p.title} · 데모 ${score}/${p.demo.length} · ${p.founder ? '창업 자금 ' : ''}+${won(prize)} · 팀원 호감도 +2 · Git +4`,
  )
  say(p.from, p.done)
}

/** The demo's answers (indexes): its score counts, and the step is done. */
export async function finishDemo(ws: Workspace, answers: number[]) {
  const p = activeTeam.value
  if (!p || teamStepIndex.value !== p.steps.length - 1) return null
  const score = p.demo.filter((q, i) => answers[i] === q.answer).length
  store.team.demo = score
  await checkTeam(ws)
  return score
}

// ── the board: `board` in the terminal and the 팀 보드 app run these ──

export const BOARD_HELP = `board                 팀 보드 (카드 · 담당자 · 상태)
board standup         아침 스탠드업 (팀원들의 어제 · 오늘 · 막힌 것)
board standup "말"     내 차례 (예: board standup "어제 SPEC 읽음, 오늘 T-2, 막힌 것 없음")
board take <카드>      카드를 내 것으로 (담당자 = 나, 진행)
board add "제목"       다음 스프린트 카드 (할 일, 담당 없음): 스프린트 중에 온 새 요청
board bug "제목"       버그 카드 (담당 = 나, 브랜치 fix/<카드>-hotfix)
PM 프로젝트:
board assign <카드> <사람>   카드를 동료에게 맡기기
board cut <카드>             이번 스프린트에서 빼기 (다음 스프린트로)
board review <카드>          동료 PR 의 바뀐 줄 · CI 보기
board approve <카드>         승인하고 머지 (CI 통과한 PR 만)
board request <카드> "말"    변경 요청 (고쳐 달라고)
창업 팀 프로젝트:
board hire                   채용 후보 · 인건비 · 창업 자금
board hire <사람>            창업 자금으로 채용 (뽑은 사람에게만 카드를 맡겨요)
board pr <카드>        push 한 내 브랜치로 PR 열기 (리뷰 요청)
board merge <카드>     리뷰 승인 · 충돌 없음이면 main 에 머지
board spec            요구사항 문서 (SPEC.md) 보기`

function setCard(id: string, owner: string | null, state: CardState) {
  store.team.cards[id] = { owner, state }
}

const stateName = (s: CardState) => CARD_STATES.find((x) => x.id === s)!.name

function printBoard(io: TermIO, p: TeamProject) {
  println(io, color.bold(`${p.title} · 팀 보드`))
  for (const s of CARD_STATES) {
    const cards = cardsOf(p).filter((c) => c.state === s.id)
    println(io, color.cyan(`[${s.name}]`))
    if (!cards.length) println(io, color.dim('  (없음)'))
    for (const c of cards) {
      println(io, `  ${c.id}  ${c.title}  · ${c.role} · ${ownerName(c)}${c.state === 'todo' ? '' : `  ${c.branch}`}`)
      const r = reviewOf(c.id)
      if (r) println(io, color.yellow(`    변경 요청 · ${staffById[r.from as StaffId].name}: ${r.text}`))
    }
  }
}

/** What a teammate says at the standup, from where their card is. */
function standupLine(c: TeamCard & { mine: boolean }) {
  if (c.state === 'done') return `어제 ${c.id} 머지됐어요. 오늘은 다른 PR 리뷰할게요. 막힌 건 없어요.`
  if (c.state === 'review') return `어제 ${c.id} PR 올렸어요. 오늘은 리뷰 받은 거 고칠게요. 막힌 건 없어요.`
  return `어제 ${c.id} ${c.title} 시작했어요. 오늘 마무리해서 PR 올릴게요. 막힌 건 없어요.`
}

function standup(io: TermIO, p: TeamProject, words: string[]) {
  // In a PM project there is no card of mine: the PM runs the standup and says what they unblock.
  const mine = cardsOf(p).find((c) => c.mine) ?? cardsOf(p).find((c) => c.id === p.mine) ?? null
  const key = mine?.id ?? 'PM'
  if (words.length) {
    const text = words.join(' ').trim()
    if (mine && !text.toLowerCase().includes(mine.id.toLowerCase())) {
      println(io, color.yellow(`board: 내 카드 번호 (${mine.id}) 를 넣어 말해요. 팀이 보드에서 바로 찾을 수 있게요.`))
      println(io, color.dim(`예: board standup "어제 SPEC 읽음, 오늘 ${mine.id} 시작, 막힌 것 없음"`))
      return false
    }
    store.team.standup = text
    println(io, color.green(`나: ${text}`))
    println(io, `${staffById[p.mentor].name}: 좋아요. 막히면 스탠드업 끝나고 바로 따로 이야기해요. 오늘도 화이팅!`)
    return true
  }
  println(io, color.bold(`${p.title} · 아침 스탠드업 (15분)`))
  println(io, `${staffById[p.mentor].name}: 한 사람씩 어제 한 일 · 오늘 할 일 · 막힌 것만 짧게요.`)
  for (const c of cardsOf(p)) if (!c.mine && c.owner) println(io, `${staffById[c.owner].name}: ${standupLine(c)}`)
  const helper = p.roles?.find((r) => r.card === store.team.role)?.helper
  if (helper) println(io, `${staffById[helper].name}: 제 카드는 이번에 넘겼어요. 오늘은 PR 리뷰를 도울게요.`)
  if (store.team.standup) println(io, color.green(`나: ${store.team.standup}`))
  else println(io, color.cyan(`내 차례예요 → board standup "어제 … · 오늘 ${key} … · 막힌 것 …"`))
  return true
}

/** L for L-2: the board's card key. */
const cardPrefix = (p: TeamProject) => (p.mine || p.cards[0]!.id).split('-')[0]!

// ── PM mode (TP-5) ──

const ciRed = (p: TeamProject, card: string) =>
  !!p.branches.find((b) => b.card === card)?.ci && !(store.team.fixed ?? []).includes(card)

/** Who may be given a card: the people the cards are for, or in a 창업 project the candidates. */
export const teamPeople = (p: TeamProject): StaffId[] =>
  p.founder ? p.founder.candidates.map((c) => c.id) : [...new Set(p.cards.flatMap((c) => c.fit ?? []))]

function personOf(p: TeamProject, who: string | undefined): StaffId | null {
  if (!who) return null
  const team = new Set(teamPeople(p))
  for (const id of team) if (id === who || staffById[id].name === who) return id
  return null
}

const names = (ids: StaffId[]) => ids.map((x) => staffById[x].name).join(' · ')

/** What a branch changes against main, line by line (added +, removed -), and its CI. */
async function printReview(ws: Workspace, io: TermIO, p: TeamProject, card: TeamCard) {
  const dir = teamFolder(p)
  const b = p.branches.find((x) => x.card === card.id)
  if (!b) return
  println(io, color.bold(`PR #${card.pr} · ${card.id} ${card.title} · ${card.branch} → main`))
  const files = new Set(b.commits.flatMap((c) => Object.keys(c.files)))
  for (const f of files) {
    const before = ((await fileAt(ws, dir, 'main', f)) ?? '').split('\n')
    const after = ((await fileAt(ws, dir, card.branch, f)) ?? '').split('\n')
    const had = new Set(before)
    const has = new Set(after)
    println(io, color.cyan(`--- ${f}`))
    for (const l of before) if (!has.has(l) && l.trim()) println(io, color.red(`- ${l}`))
    for (const l of after) if (!had.has(l) && l.trim()) println(io, color.green(`+ ${l}`))
  }
  const ci = b.ci
  if (ci && ciRed(p, card.id)) println(io, color.red(`CI: 실패 (${ci.test})`))
  else println(io, color.green('CI: 통과'))
}

/** 창업 팀: `board hire` lists the candidates; `board hire <사람>` pays them out of the fund. */
function hire(io: TermIO, p: TeamProject, who: string) {
  if (!p.founder) {
    println(io, 'board: hire 는 창업 팀 프로젝트에서 써요 (회사에서는 인사팀이 뽑아요)')
    return false
  }
  const hired = store.team.hired ?? []
  if (!who) {
    println(io, color.bold(`채용 후보 · 창업 자금 ${won(store.founder.fund)}`))
    for (const c of p.founder.candidates) {
      const s = staffById[c.id]
      const mark = hired.includes(c.id) ? color.green('  (채용함)') : ''
      println(io, `  ${s.name} · ${s.skills.join(' · ')} · 인건비 ${won(c.cost)}${mark}`)
    }
    println(io, color.dim('카드 (board) 에 필요한 사람만 뽑아요 → board hire <사람>'))
    return true
  }
  const c = p.founder.candidates.find((x) => x.id === who || staffById[x.id].name === who)
  if (!c) {
    println(io, `board: '${who}' 님은 후보에 없어요 (후보: ${names(p.founder.candidates.map((x) => x.id))})`)
    return false
  }
  const name = staffById[c.id].name
  if (hired.includes(c.id)) return (println(io, `${name} 님은 이미 우리 팀이에요`), true)
  store.team.hired = [...hired, c.id]
  store.founder.fund = Math.max(0, store.founder.fund - c.cost)
  println(io, color.green(`${name} 님 채용 · 인건비 ${won(c.cost)} · 남은 창업 자금 ${won(store.founder.fund)}`))
  if (!p.cards.some((x) => x.fit?.includes(c.id)))
    println(io, color.yellow(`${staffById[p.mentor].name}: 이번 카드에는 ${name} 님 일이 없어요. 인건비만 나가요.`))
  say(c.id, c.pitch)
  return true
}

async function runPm(ws: Workspace, io: TermIO, p: TeamProject, sub: string, card: TeamCard, rest: string[]) {
  if (sub === 'assign') {
    if (card.state === 'review' || card.state === 'done') {
      println(io, `board: ${card.id} 는 벌써 ${stateName(card.state)} 상태예요`)
      return false
    }
    const who = personOf(p, rest[0])
    if (!who) {
      println(io, `board: 누구에게 줄지 써요 (팀: ${names(teamPeople(p))})`)
      println(io, color.dim(`예: board assign ${card.id} ${staffById[card.fit?.[0] ?? p.mentor].name}`))
      return false
    }
    if (p.founder && !(store.team.hired ?? []).includes(who)) {
      println(
        io,
        color.yellow(
          `board: ${staffById[who].name} 님은 아직 우리 팀이 아니에요. 먼저 board hire ${staffById[who].name}`,
        ),
      )
      return false
    }
    setCard(card.id, who, 'doing')
    println(io, color.green(`${card.id} ${card.title} · 담당자: ${staffById[who].name} · 진행`))
    if (card.fit && !card.fit.includes(who))
      println(
        io,
        color.yellow(
          `${staffById[who].name}: 해 본 적 없는 일이라 이번 주 안에는 어려울 것 같아요. ${names(card.fit)} 님이 더 빨라요.`,
        ),
      )
    return true
  }
  if (sub === 'cut') {
    if (card.state === 'review' || card.state === 'done') {
      println(io, `board: ${card.id} 는 이미 ${stateName(card.state)} 상태라 뺄 수 없어요`)
      return false
    }
    setCard(card.id, null, 'todo')
    if (!(store.team.cut ?? []).includes(card.id)) store.team.cut = [...(store.team.cut ?? []), card.id]
    println(io, color.green(`${card.id} ${card.title} · 이번 스프린트에서 뺌 → 할 일 (다음 스프린트)`))
    return true
  }
  if (card.state !== 'review') {
    println(io, `board: ${card.id} 는 아직 PR 이 없어요 (${stateName(card.state)})`)
    return false
  }
  if (sub === 'review') return (await printReview(ws, io, p, card), true)
  const b = p.branches.find((x) => x.card === card.id)!
  if (sub === 'request') {
    if (!ciRed(p, card.id)) {
      println(io, color.yellow(`board: PR #${card.pr} 은 CI 가 통과했어요. 고칠 게 없으면 board approve ${card.id}`))
      return false
    }
    const dir = teamFolder(p)
    await commitToBranch(ws.disk, {
      dir,
      branch: card.branch,
      files: b.ci!.fix,
      message: `fix: ${card.id} 리뷰 반영`,
      author: author(b.by),
      isoDate: new Date().toISOString(),
    })
    store.team.fixed = [...(store.team.fixed ?? []), card.id]
    println(io, color.green(`PR #${card.pr} 에 변경 요청을 남겼어요${rest.length ? `: ${rest.join(' ')}` : ''}`))
    say(b.by, b.ci!.says)
    return true
  }
  // approve
  if (ciRed(p, card.id)) {
    println(io, color.red(`board: PR #${card.pr} 은 CI 가 실패했어요 (${b.ci!.test}). 빨간 PR 은 승인하지 않아요.`))
    println(io, color.yellow(`hint: board review ${card.id} 로 보고, board request ${card.id} "…" 로 고쳐 달라고 해요`))
    return false
  }
  await happen(ws, p, { merge: { card: card.id } })
  println(io, color.green(`승인 (Approved) · PR #${card.pr} 머지됨: ${card.branch} → main`))
  return true
}

function addCard(io: TermIO, p: TeamProject, kind: 'add' | 'bug', title: string) {
  if (!title) {
    println(
      io,
      color.yellow(
        `board: 카드 제목을 써요 (예: board ${kind} "${kind === 'add' ? '반납 연장 기능' : '통합 테스트 깨짐'}")`,
      ),
    )
    return false
  }
  const all = cardsOf(p)
  const n = Math.max(...all.map((c) => Number(c.id.split('-')[1]) || 0)) + 1
  const id = `${cardPrefix(p)}-${n}`
  const pr = Math.max(...all.map((c) => c.pr)) + 1
  if (kind === 'bug') {
    const branch = `fix/${id}-hotfix`
    store.team.extra = [...(store.team.extra ?? []), { id, title, kind: 'bug', branch, pr }]
    setCard(id, 'me', 'doing')
    println(io, color.green(`${id} [버그] ${title} · 담당자: 나 · 진행`))
    println(io, color.dim(`팀 규칙: 고치는 브랜치는 main 에서 ${branch}`))
    return true
  }
  store.team.extra = [...(store.team.extra ?? []), { id, title, kind: 'backlog', branch: `feature/${id}`, pr }]
  println(io, color.green(`${id} ${title} · 할 일 (다음 스프린트)`))
  println(io, color.dim('이번 스프린트 범위는 그대로예요. 다음 스프린트 계획 때 우선순위를 정해요.'))
  return true
}

/** Run one board command. Returns false when the input made no sense (for the app's message). */
export async function runBoard(ws: Workspace, args: string[], io: TermIO): Promise<boolean> {
  await preparing
  const p = activeTeam.value
  if (!p) {
    println(io, 'board: 진행 중인 팀 프로젝트가 없어요 (포털 → 팀 프로젝트에서 시작)')
    return false
  }
  const [sub, id] = args
  if (!sub || sub === 'list' || sub === 'ls') return (printBoard(io, p), true)
  if (sub === 'standup') return standup(io, p, args.slice(1))
  if (sub === 'add' || sub === 'bug') return addCard(io, p, sub, args.slice(1).join(' ').trim())
  if (sub === 'help' || sub === '-h' || sub === '--help') return (println(io, BOARD_HELP), true)
  if (sub === 'spec') {
    const spec = `${teamFolder(p)}/SPEC.md`
    if (await ws.disk.exists(spec)) println(io, await ws.disk.readText(spec))
    return true
  }
  if (sub === 'hire') return hire(io, p, args.slice(1).join(' ').trim())
  const card = cardsOf(p).find((c) => c.id.toLowerCase() === (id ?? '').toLowerCase())
  const pmSubs = ['assign', 'cut', 'review', 'approve', 'request']
  if (p.pm && ['take', 'pr', 'merge'].includes(sub)) {
    println(io, `board: 이번엔 PM 이에요. 카드는 board assign 으로 맡기고, PR 은 board review · approve 로 봐요.`)
    return false
  }
  if (!p.pm && pmSubs.includes(sub)) {
    println(io, `board: ${sub} 는 PM 프로젝트에서 써요`)
    return false
  }
  if (![...pmSubs, 'take', 'pr', 'merge'].includes(sub)) {
    println(io, `board: '${sub}' 는 없는 명령이에요\n${BOARD_HELP}`)
    return false
  }
  if (!card) {
    println(
      io,
      `board: 카드 '${id ?? ''}' 가 없어요. 카드 번호는 board 로 봐요 (예: board ${sub} ${p.mine || p.cards[0]!.id})`,
    )
    return false
  }
  if (p.pm) return runPm(ws, io, p, sub, card, args.slice(2))
  if (sub === 'take') {
    if (card.mine) return (println(io, `${card.id} 는 이미 내 카드예요 (${stateName(card.state)})`), true)
    if (isBacklog(card.id)) {
      println(io, `board: ${card.id} 는 다음 스프린트 카드예요. 스프린트 계획 회의에서 누가 할지 정해요.`)
      return false
    }
    if (card.owner) {
      println(
        io,
        `board: ${card.id} 는 ${staffById[card.owner].name} 님 카드예요. 담당자가 있는 카드는 가져오지 않아요.`,
      )
      return false
    }
    setCard(card.id, 'me', 'doing')
    println(io, color.green(`${card.id} ${card.title} · 담당자: 나 · 진행`))
    println(io, color.dim(`팀 규칙: 브랜치는 ${card.branch}`))
    return true
  }
  if (!card.mine) {
    println(io, `board: ${card.id} 는 내 카드가 아니에요 (${ownerName(card)})`)
    return false
  }
  const dir = teamFolder(p)
  const asked = reviewOf(card.id)
  if (sub === 'pr') {
    if (card.state === 'review') {
      println(io, `PR #${card.pr} 은 이미 열려 있어요 (리뷰 중)`)
      if (asked) println(io, color.yellow(`변경 요청 · ${staffById[asked.from as StaffId].name}: ${asked.text}`))
      return true
    }
    if (card.state !== 'doing') {
      println(io, `board: ${card.id} 는 ${stateName(card.state)} 상태예요`)
      return false
    }
    if (!(await pushedNow(ws, dir, card.branch))) {
      println(io, color.red(`board: 회사 저장소에 ${card.branch} 의 최신 커밋이 없어요.`))
      println(io, color.yellow(`hint: 먼저 git push origin ${card.branch}`))
      return false
    }
    setCard(card.id, 'me', 'review')
    println(io, color.green(`PR #${card.pr} 열림: ${card.branch} → main · 리뷰어: ${staffById[p.mentor].name}`))
    if (!(await upToDate(ws, dir, card.branch)))
      println(
        io,
        color.yellow(
          '이 브랜치는 main 보다 뒤처져 있어요. main 에 먼저 머지된 PR 과 겹치면 충돌이 나요 (board merge 때 확인).',
        ),
      )
    return true
  }
  // merge
  if (card.state === 'done') return (println(io, `PR #${card.pr} 은 이미 머지됐어요`), true)
  if (card.state !== 'review') {
    println(io, color.yellow(`board: 먼저 PR 을 열어요 → board pr ${card.id}`))
    return false
  }
  if (asked) {
    println(io, color.red(`PR #${card.pr}: 변경 요청 (Changes requested) · ${staffById[asked.from as StaffId].name}`))
    println(io, color.yellow(asked.text))
    println(io, color.dim('고쳐서 커밋하고 push 하면 리뷰어가 다시 봐요.'))
    return false
  }
  if (!(await upToDate(ws, dir, card.branch))) {
    println(io, color.red(`PR #${card.pr}: This branch has conflicts that must be resolved`))
    println(io, color.yellow(`hint: main 이 앞서 있어요. git merge main 으로 받아서 충돌을 풀고 다시 push`))
    if (store.team.cards[card.id]?.state === 'review' && !conflictTold.has(p.id)) {
      conflictTold.add(p.id)
      say(
        p.mentor,
        `PR #${card.pr} 에 충돌 표시가 떴어요. main 을 ${card.branch} 에 머지해서 풀고 다시 push 해 주세요. 남의 코드를 지우는 게 아니라 둘 다 살리는 거예요.`,
      )
    }
    return false
  }
  if (!(await pushedNow(ws, dir, card.branch))) {
    println(
      io,
      color.yellow(`board: 내 컴퓨터의 ${card.branch} 가 push 한 것보다 새로워요 → git push origin ${card.branch}`),
    )
    return false
  }
  for (const f of ['app.py', ...Object.keys(p.files)]) {
    const text = await fileAt(ws, dir, card.branch, f)
    if (text && /^(<<<<<<<|>>>>>>>)/m.test(text)) {
      println(io, color.red(`board: ${f} 에 충돌 표시 (<<<<<<< · >>>>>>>) 가 남아 있어요. 리뷰에서 막혔어요.`))
      return false
    }
  }
  const head = (await headOf(ws, dir, card.branch))!
  const main = (await headOf(ws, dir, 'main'))!
  const fs = ws.disk.fs
  const tree = (await git.readCommit({ fs, dir, oid: head })).commit.tree
  const when = { timestamp: Math.floor(Date.now() / 1000), timezoneOffset: -540 }
  const mentor = { ...author(p.mentor), ...when }
  const oid = await git.writeCommit({
    fs,
    dir,
    commit: {
      message: `Merge pull request #${card.pr} from ${card.branch}\n\n${card.id} ${card.title}\n`,
      tree,
      parent: head === main ? [main] : [main, head],
      author: mentor,
      committer: mentor,
    },
  })
  await git.writeRef({ fs, dir, ref: 'refs/heads/main', value: oid, force: true })
  setCard(card.id, 'me', 'done')
  println(io, color.green(`${staffById[p.mentor].name}: 승인 (Approved)`))
  println(io, color.green(`PR #${card.pr} 머지됨: ${card.branch} → main`))
  await refreshMain(ws, dir)
  return true
}

const conflictTold = new Set<string>()
