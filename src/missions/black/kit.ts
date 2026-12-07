import { passes, runSetup } from '../../data/bank/run'
import type { BankCheck, BankSetup, BankStep } from '../../data/bank/types'
import { SUBSIDIARY } from '../../data/black'
import type { DailyCtx } from '../../data/daily/types'
import { rankById } from '../../data/ranks'
import type { RankId } from '../../data/ranks'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 블랙기업 전용 업무: handed out only on the black path (see blackTrack in data/campaign.ts).
 * Written as plain data in the shape of the problem bank (files, Git, SQL; declarative checks;
 * a solution of terminal lines and SQL), and turned into an ordinary MissionDef here, so the
 * mission tests play every one of them like any other mission.
 */
export const BLACK_DIR = `${HOME}/black`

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
  /** Git (in the folder) and SQL (black_* tables) setup. */
  setup?: BankSetup[]
  /** Names the player must use exactly (besides the folder). */
  names?: string[]
  steps: BlackStep[]
}

export const blackDir = (id: string) => `${BLACK_DIR}/${id}`

/** The folder as the player types it from home. */
const relDir = (id: string) => `black/${id}`

const ctx = (ws: Workspace, id: string): DailyCtx => ({ ws, dir: blackDir(id) })

async function layOut(disk: Disk, s: BlackSpec) {
  const dir = blackDir(s.id)
  await disk.mkdirp(dir)
  for (const [path, text] of Object.entries(s.files ?? {})) {
    const full = `${dir}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
  }
  // Git setup only touches the disk.
  const c = ctx({ disk } as Workspace, s.id)
  for (const step of s.setup ?? []) if ('git' in step) await runSetup(c, step)
}

export function blackMission(s: BlackSpec): MissionDef {
  const sqlSetup = (s.setup ?? []).flatMap((step) => ('sql' in step ? [step.sql] : []))
  let cdDone = false
  const solution = s.steps.map((step) => {
    const commands = step.solve.flatMap((x) => ('sh' in x ? [x.sh] : []))
    if (commands.length && !cdDone) {
      commands.unshift(`cd ${relDir(s.id)}`)
      cdDone = true
    }
    const sql = step.solve.flatMap((x) => ('sql' in x ? [x.sql] : []))
    return {
      title: step.label,
      ...(commands.length ? { commands } : {}),
      ...(sql.length ? { sql } : {}),
      text: step.note,
    }
  })
  const folder = `~/${relDir(s.id)}`
  return {
    id: s.id,
    title: s.title,
    summary: s.summary,
    rank: rankById[s.rank].name,
    skill: s.skill,
    service: SUBSIDIARY,
    from: 'devil',
    chapter: s.chapter,
    names: [...(s.tool === 'sql' ? [] : [folder]), ...(s.names ?? [])],
    parSeconds: 120 + s.steps.length * 90,
    parCommands: solution.reduce((n, x) => n + (x.commands?.length ?? 0) + (x.sql?.length ?? 0), 0) + 2,
    ...(s.tool ? { tool: s.tool } : {}),
    path: 'black',
    culture: s.culture,

    async setup(disk) {
      await disk.mkdirp(HOME)
      await layOut(disk, s)
    },
    async prepareWork(disk) {
      if (await disk.exists(blackDir(s.id))) return
      await layOut(disk, s)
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
      hint: step.hint,
      check: (ws) => passes(ctx(ws, s.id), step.check, s.files),
    })),
    solution,
    story: {
      assign: [
        {
          from: 'devil',
          at: '09:01',
          text: s.tool === 'sql' ? s.order : `${s.order}\n작업 폴더: \`${folder}\``,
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
