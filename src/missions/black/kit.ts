import { passes, runSetup } from '../../data/bank/run'
import type { BankCheck, BankSetup, BankStep } from '../../data/bank/types'
import { ANSWER, readOr } from '../../data/daily/types'
import type { DailyCtx } from '../../data/daily/types'
import { rankById } from '../../data/ranks'
import type { RankId } from '../../data/ranks'
import { inPlay } from './deal'
import type { Dealt } from './deal'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { graded } from '../difficulty'
import type { MissionDef, SolutionStep } from '../types'

/**
 * 블랙기업 전용 업무: handed out only on the black path (see blackTrack in data/campaign.ts).
 * Written as plain data in the shape of the problem bank (files, Git, SQL; declarative checks;
 * a solution of terminal lines and SQL), and turned into an ordinary MissionDef here, so the
 * mission tests play every one of them like any other mission.
 */
export const BLACK_DIR = `${HOME}/black`
/** The MongoDB database the subsidiary's work uses. */
export const BLACK_MONGO_DB = 'black'

export interface BlackStep {
  label: string
  hint: string
  /** All must hold. */
  check: BankCheck[]
  /** Run in order from the mission's folder (SQL in the console). */
  solve: BankStep[]
  /** Said under the step in the walkthrough. */
  note: string
}

export interface BlackSpec {
  id: string
  title: string
  summary: string
  rank: RankId
  skill: string
  chapter: string
  tool?: 'terminal' | 'sql'
  /** What changed at the company once it was done: a line in the black ending's look back. */
  culture: string
  /** 마도진's order, then 한결's quieter advice. */
  order: string
  advice: string
  /** 마도진, then 한결, when it is done. */
  done: [string, string]
  /** Files under ~/black/<id>, relative. */
  files?: Record<string, string>
  /** Git (in the folder), SQL (black_* tables), Redis (black: keys), MongoDB (black DB), Kafka (black-* topics). */
  setup?: BankSetup[]
  /** Names the player must use exactly (besides the folder). */
  names?: string[]
  steps: BlackStep[]
  /**
   * 돌아온 선택 (H-8): 야근희 asks to leave `step` (one more, at the end) for later. Left out, the job
   * comes back as `followUp` (missions/black/comeback.ts) a few days after.
   */
  fork?: { step: BlackStep; ask: string; followUp: string }
}

export const blackDir = (id: string) => `${BLACK_DIR}/${id}`

/**
 * Where a kit mission's folder is and who hands it out. The subsidiary's by default; 본사 work in
 * the same shape (a follow-up bug, missions/followUps.ts) has its own folder under home.
 */
export interface KitPlace {
  /** The folder under home: `~/<folder>/<id>`. */
  folder: string
  service: string
  black: boolean
}

const BLACK_PLACE: KitPlace = { folder: 'black', service: '헬티부스', black: true }

/** The folder as the player types it from home. */
const relDir = (place: KitPlace, id: string) => `${place.folder}/${id}`
const dirOf = (place: KitPlace, id: string) => `${HOME}/${relDir(place, id)}`

async function removeTree(disk: Disk, path: string): Promise<void> {
  if (!(await disk.isDir(path))) return disk.fs.promises.unlink(path)
  for (const child of await disk.fs.promises.readdir(path)) await removeTree(disk, `${path}/${child}`)
  await disk.fs.promises.rmdir(path)
}

async function layOut(disk: Disk, s: BlackSpec, place: KitPlace) {
  const dir = dirOf(place, s.id)
  await disk.mkdirp(dir)
  for (const [path, text] of Object.entries(s.files ?? {})) {
    const full = `${dir}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
  }
  // Everything but SQL (setupDb below) lives on the disk: Git, Redis, MongoDB, Kafka.
  const c: DailyCtx = { ws: { disk } as Workspace, dir, mongoDb: BLACK_MONGO_DB }
  for (const step of s.setup ?? []) if (!('sql' in step)) await runSetup(c, step)
}

/**
 * A step's hint as a player reading only the hints needs it: where to start (the first terminal
 * step) and, for a step judged by an answer file, how the answer gets there.
 */
function hintOf(step: BlackStep, startIn: string | null): string {
  let hint = startIn ? `먼저 \`cd ${startIn}\`. ${step.hint}` : step.hint
  for (const c of step.check) {
    if (!('answer' in c)) continue
    const file = c.file ?? 'answer.txt'
    if (!hint.includes(file)) hint += ` 나온 답은 \`echo 답 > ${file}\` 로 적어요.`
  }
  for (const c of step.check) {
    if (!('lines' in c)) continue
    const { file } = c.lines
    if (!hint.includes(file))
      hint += ` 나온 답은 한 줄에 하나씩: 첫 줄은 \`echo 답 > ${file}\`, 다음 줄부터는 \`echo 답 >> ${file}\`.`
  }
  return hint
}

/**
 * A view made or a table filled, but with other rows: how many differ, not which. Null for a table that had rows
 * from the start (nothing says the player has touched it) and for what is not there yet.
 */
async function farOff(c: DailyCtx, k: Extract<BankCheck, { sql: string }>, setup: BankSetup[]) {
  const [, name] = /^SELECT [^()]*? FROM (black_\w+)\b/i.exec(k.sql) ?? []
  if (!name || setup.some((s) => 'sql' in s && new RegExp(`INSERT INTO ${name}\\b`).test(s.sql))) return null
  const rows = await c.ws.db.query<Record<string, unknown>>(k.sql).catch(() => null)
  if (!rows?.length) return null
  if (rows.length !== k.rows.length)
    return `\`${name}\` 를 봤는데 아직이에요. 지금 ${rows.length}줄인데 줄 수가 달라요.`
  return `\`${name}\` 를 봤는데 아직이에요. 줄 수는 맞고, 값이 다른 줄이 있어요.`
}

/**
 * Why a step is not passing though its answer is written: the player sees that the file was read,
 * and how far off it is, but not the answer. Null while there is nothing to say.
 */
export async function notYet(
  c: DailyCtx,
  checks: BankCheck[],
  files?: Record<string, string>,
  setup: BankSetup[] = [],
): Promise<string | null> {
  for (const k of checks) {
    // A document committed with parts missing: its label names the parts, so they are no spoiler.
    if ('gitFile' in k && k.gitFile.file.endsWith('.md') && !(await passes(c, [k]))) {
      const { ref, file, contains } = k.gitFile
      if (!(await passes(c, [{ gitFile: { ref, file, contains: [] } }]))) return null
      for (const part of contains)
        if (!(await passes(c, [{ gitFile: { ref, file, contains: [part] } }])))
          return `${ref} 에 커밋된 \`${file}\` 에 "${part.trim()}" 부분이 아직 없어요.`
    }
    if ('state' in k && k.say && !(await passes(c, [k]))) {
      const said = await k.say(c.ws, c.dir)
      if (said) return said
    }
    // A document written with a part missing: which line, but not a number the player has to work out.
    if ('contains' in k && k.contains && k.file.endsWith('.md') && !(await passes(c, [k]))) {
      const text = await readOr(c, k.file)
      if (!text?.trim() || text === files?.[k.file]) return null
      const at = k.contains.indexOf(':')
      if (at > 0 && at < k.contains.trim().length - 1 && text.includes(k.contains.slice(0, at + 1)))
        return `\`${k.file}\` 의 "${k.contains.slice(0, at + 1)}" 줄을 다시 봐요.`
      if (at < 0 && /\d/.test(k.contains)) return `\`${k.file}\` 에 앞에서 구한 숫자가 하나 빠졌어요.`
      return `\`${k.file}\` 에 "${(at > 0 ? k.contains.slice(0, at + 1) : k.contains).trim()}" 부분이 아직 없어요.`
    }
    if ('sql' in k && !(await passes(c, [k]))) {
      const said = await farOff(c, k, setup)
      if (said) return said
    }
    const file = 'answer' in k ? (k.file ?? ANSWER) : 'lines' in k ? k.lines.file : null
    if (!file || (await passes(c, [k]))) continue
    const text = await readOr(c, file)
    if (!text?.trim() || text === files?.[file]) return null
    const have = text
      .split('\n')
      .map((l) => l.trim().replace(/^\.\//, ''))
      .filter(Boolean)
    if ('lines' in k) {
      const extra = have.filter((l) => !k.lines.equals.includes(l)).length
      const missing = k.lines.equals.filter((l) => !have.includes(l)).length
      const off = [extra && `아닌 줄이 ${extra}개`, missing && `빠진 줄이 ${missing}개`].filter(Boolean).join(', ')
      return `\`${file}\` 를 봤는데 아직이에요. ${off || '같은 줄이 두 번 들어'} 있어요.`
    }
    if (have.length > 2) return `\`${file}\` 에는 답 하나만 적어요. 지금은 ${have.length}줄이에요.`
    return `\`${file}\` 를 봤는데 아직 답이 아니에요 (지금 적힌 것: ${have.at(-1)!.slice(0, 40)}).`
  }
  return null
}

/** What a boss fight puts back as it was handed out: some files, all its tables, its Redis keys, its repository. */
export interface PutBack {
  files?: string[]
  tables?: boolean
  redis?: boolean
  /** The repository's history (the player's own files in the folder stay, but not what the commits held). */
  repo?: boolean
}

export async function putBack(ws: Workspace, job: BlackSpec, what: PutBack) {
  const s = inPlay(job)
  const dir = blackDir(s.id)
  for (const f of what.files ?? []) await ws.disk.writeText(`${dir}/${f}`, s.files?.[f] ?? '')
  const c: DailyCtx = { ws, dir, mongoDb: BLACK_MONGO_DB }
  if (what.repo && (await ws.disk.exists(`${dir}/.git`))) await removeTree(ws.disk, `${dir}/.git`)
  for (const step of s.setup ?? [])
    if (('sql' in step && what.tables) || ('redis' in step && what.redis) || ('git' in step && what.repo))
      await runSetup(c, step)
}

/** Start a job over: its folder and tables as on the first morning. */
export async function startOver(ws: Workspace, job: BlackSpec) {
  const s = inPlay(job)
  const dir = blackDir(s.id)
  if (await ws.disk.exists(dir)) await removeTree(ws.disk, dir)
  await layOut(ws.disk, s, BLACK_PLACE)
  await putBack(ws, s, { tables: true })
}

/** Whether these checks hold in a job's folder now. */
export const holdsIn = (ws: Workspace, id: string, checks: BankCheck[]) =>
  passes({ ws, dir: blackDir(id), mongoDb: BLACK_MONGO_DB }, checks)

/**
 * A mission of the kit. A job that is dealt anew each game (deal.ts) reads as the deal in play, so everything
 * that looks at the mission (ticket, checks, walkthrough) sees the same numbers.
 */
export function blackMission(s: BlackSpec | Dealt, place: KitPlace = BLACK_PLACE): MissionDef {
  const first = graded(build(s, place))
  if (!('at' in s)) return first
  const built = new Map<BlackSpec, MissionDef>([[s.at(0), first]])
  const now = () => {
    const spec = inPlay(s)
    if (!built.has(spec)) built.set(spec, graded(build(spec, place)))
    return built.get(spec)!
  }
  const def = {} as MissionDef
  for (const key of Object.keys(first) as (keyof MissionDef)[])
    Object.defineProperty(def, key, { enumerable: true, get: () => now()[key] })
  return def
}

function build(s: BlackSpec, place: KitPlace): MissionDef {
  const ctx = (ws: Workspace): DailyCtx => ({ ws, dir: dirOf(place, s.id), mongoDb: BLACK_MONGO_DB })
  const sqlSetup = (s.setup ?? []).flatMap((step) => ('sql' in step ? [step.sql] : []))
  let cdDone = false
  const walk = (step: BlackStep) => {
    const out: SolutionStep[] = []
    // Game order within one walkthrough step: commands, SQL, then the edit. A new part starts when that would not hold.
    let part: SolutionStep = { title: step.label, text: step.note }
    const next = () => {
      out.push(part)
      part = { title: step.label, text: step.note }
    }
    for (const x of step.solve) {
      if ('sh' in x) {
        if (part.sql || part.edit) next()
        part.commands ??= cdDone ? [] : [`cd ${relDir(place, s.id)}`]
        cdDone = true
        part.commands.push(x.sh)
      } else if ('sql' in x) {
        if (part.edit) next()
        ;(part.sql ??= []).push(x.sql)
      } else {
        if (part.edit) next()
        part.edit = { ...x.edit, file: `${dirOf(place, s.id)}/${x.edit.file}` }
      }
    }
    // The note is said once, under the last part.
    return [...out.map((o) => ({ ...o, text: '' })), part]
  }
  const solution = s.steps.flatMap(walk)
  const stepOf = (step: BlackStep, id: string, startIn: string | null) => ({
    id,
    label: step.label,
    hint: hintOf(step, startIn),
    check: (ws: Workspace) => passes(ctx(ws), step.check, s.files),
    stuck: (ws: Workspace) => notYet(ctx(ws), step.check, s.files, s.setup),
  })
  const folder = `~/${relDir(place, s.id)}`
  // The first step typed in the terminal says where: a player reading only the hints starts there.
  const usesShell = s.steps.some((step) => step.solve.some((x) => 'sh' in x))
  const firstShell = s.steps.findIndex((step) => step.solve.some((x) => 'sh' in x))
  return {
    id: s.id,
    title: s.title,
    summary: s.summary,
    rank: rankById[s.rank].name,
    skill: s.skill,
    service: place.service,
    from: 'devil',
    chapter: s.chapter,
    names: [...(usesShell ? [folder] : []), ...(s.names ?? [])],
    parSeconds: 120 + s.steps.length * 90,
    parCommands:
      solution.reduce((n, x) => n + (x.commands?.length ?? 0) + (x.sql?.length ?? 0) + (x.edit ? 1 : 0), 0) + 2,
    ...(s.tool ? { tool: s.tool } : {}),
    ...(place.black ? { path: 'black' as const, culture: s.culture } : {}),

    async setup(disk) {
      await disk.mkdirp(HOME)
      await layOut(disk, s, place)
    },
    async prepareWork(disk) {
      const dir = dirOf(place, s.id)
      if (await disk.exists(dir)) {
        const there = await Promise.all(Object.keys(s.files ?? {}).map((f) => disk.exists(`${dir}/${f}`)))
        if (there.every(Boolean)) return
        // The folder of an earlier version of this work (same id, other files): start over.
        await removeTree(disk, dir)
      }
      await layOut(disk, s, place)
    },
    ...(sqlSetup.length
      ? {
          async setupDb(db) {
            for (const sql of sqlSetup) await db.exec(sql)
          },
        }
      : {}),

    steps: s.steps.map((step, i) => stepOf(step, `b${i + 1}`, i === firstShell ? folder : null)),
    ...(s.fork
      ? {
          fork: {
            test: stepOf(s.fork.step, 'fork-test', null),
            // One part: the extra step is shell lines only.
            testSolution: walk(s.fork.step).at(-1)!,
            followUp: s.fork.followUp,
            chance: 1,
            ask: s.fork.ask,
          },
        }
      : {}),
    solution,
    story: {
      assign: [
        {
          from: 'devil',
          at: '09:01',
          text: usesShell ? `${s.order}\n작업 폴더: \`${folder}\`` : s.order,
        },
        { from: 'angel', at: '09:04', text: s.advice },
      ],
      complete: [
        { from: 'devil', text: s.done[0] },
        { from: 'angel', text: s.done[1] },
      ],
    },
  }
}
