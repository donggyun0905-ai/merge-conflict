import git from 'isomorphic-git'
import { computed } from 'vue'
import { passes } from '../data/bank/run'
import type { BankCheck } from '../data/bank/types'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { staffById } from '../data/staff'
import type { StaffId } from '../data/staff'
import { teamById, teamProjects } from '../data/team'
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

export type TeamState = 'cleared' | 'active' | 'open' | 'rank' | 'busy' | 'founder'

export function teamState(p: TeamProject): TeamState {
  const t = store.team
  if (t.active === p.id) return 'active'
  if (t.cleared[p.id]) return 'cleared'
  if (onFounder()) return 'founder'
  if (rankIndex(store.career.rank) < rankIndex(p.rank)) return 'rank'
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

/** Where each card is now. */
export function cardsOf(p: TeamProject): (TeamCard & { mine: boolean })[] {
  return p.cards.map((c) => {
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
  for (let i = ws.pushes.length - 1; i >= 0; i--) if (branches.has(ws.pushes[i]!.branch)) ws.pushes.splice(i, 1)

  if (p.dropSql) await ws.db.exec(p.dropSql)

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

async function happen(ws: Workspace, p: TeamProject, e: TeamEvent) {
  if ('say' in e) return say(e.say.from, e.say.text)
  const card = p.cards.find((c) => c.id === e.merge.card)!
  const b = p.branches.find((x) => x.card === card.id)!
  const files = Object.assign({}, ...b.commits.map((c) => c.files)) as Record<string, string>
  const dir = teamFolder(p)
  // The shared change log: their line goes in under the heading of main's log as it is now.
  if (p.changelog && b.log) {
    const now = (await fileAt(ws, dir, 'main', p.changelog.file)) ?? ''
    files[p.changelog.file] = now.includes(b.log)
      ? now
      : now.replace(p.changelog.after, `${p.changelog.after}${b.log}\n`)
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
  t.cleared[p.id] = store.career.day
  const prize = Math.round((p.prize * (2 + score / p.demo.length)) / 3 / 10_000) * 10_000
  earn(prize, `팀 프로젝트 · ${p.title}`)
  addMastery('git', 4)
  for (const b of p.branches) addBond(b.by as Parameters<typeof addBond>[0], 2, false)
  note(
    p.from,
    `팀 프로젝트 완료 · ${p.title} · 데모 ${score}/${p.demo.length} · +${won(prize)} · 팀원 호감도 +2 · Git +4`,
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
board take <카드>      카드를 내 것으로 (담당자 = 나, 진행)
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
    for (const c of cards)
      println(io, `  ${c.id}  ${c.title}  · ${c.role} · ${ownerName(c)}${c.state === 'todo' ? '' : `  ${c.branch}`}`)
  }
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
  if (sub === 'help' || sub === '-h' || sub === '--help') return (println(io, BOARD_HELP), true)
  if (sub === 'spec') {
    const spec = `${teamFolder(p)}/SPEC.md`
    if (await ws.disk.exists(spec)) println(io, await ws.disk.readText(spec))
    return true
  }
  const card = cardsOf(p).find((c) => c.id.toLowerCase() === (id ?? '').toLowerCase())
  if (!['take', 'pr', 'merge'].includes(sub)) {
    println(io, `board: '${sub}' 는 없는 명령이에요\n${BOARD_HELP}`)
    return false
  }
  if (!card) {
    println(io, `board: 카드 '${id ?? ''}' 가 없어요. 카드 번호는 board 로 봐요 (예: board ${sub} ${p.mine})`)
    return false
  }
  if (sub === 'take') {
    if (card.mine) return (println(io, `${card.id} 는 이미 내 카드예요 (${stateName(card.state)})`), true)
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
  if (sub === 'pr') {
    if (card.state === 'review') return (println(io, `PR #${card.pr} 은 이미 열려 있어요 (리뷰 중)`), true)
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
