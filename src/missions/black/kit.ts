import { passes, runSetup } from '../../data/bank/run'
import type { BankCheck, BankSetup, BankStep } from '../../data/bank/types'
import { SUBSIDIARY } from '../../data/black'
import type { DailyCtx } from '../../data/daily/types'
import { rankById } from '../../data/ranks'
import type { RankId } from '../../data/ranks'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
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

const BLACK_PLACE: KitPlace = { folder: 'black', service: SUBSIDIARY, black: true }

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
  return hint
}

export function blackMission(s: BlackSpec, place: KitPlace = BLACK_PLACE): MissionDef {
  const ctx = (ws: Workspace): DailyCtx => ({ ws, dir: dirOf(place, s.id), mongoDb: BLACK_MONGO_DB })
  const sqlSetup = (s.setup ?? []).flatMap((step) => ('sql' in step ? [step.sql] : []))
  let cdDone = false
  const solution = s.steps.flatMap((step) => {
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

    steps: s.steps.map((step, i) => ({
      id: `b${i + 1}`,
      label: step.label,
      hint: hintOf(step, i === firstShell ? folder : null),
      check: (ws) => passes(ctx(ws), step.check, s.files),
    })),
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
