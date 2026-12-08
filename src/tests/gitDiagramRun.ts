import git from 'isomorphic-git'
import { HOME } from '../terminal/fs'
import { historyGraph, repoStatus } from '../terminal/gitView'
import type { GitDiagramSource, GitSnapshot } from '../data/diagrams/gitTypes'
import { freshDisk, testWorkspace } from './helpers'

/** Terminal colour codes (ESC [ … m). */
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

/** Where the demo repository lives (the engine has no `git init`, so the runner makes it). */
export const DEMO_DIR = `${HOME}/demo`

/**
 * Runs one Git diagram's commands in the game's Git engine and records the repository
 * after the setup and after every step. Commit hashes depend on the clock, so commits get
 * stable ids (c1, c2, …) in the order they first appear.
 */
export async function runGitDiagram(src: GitDiagramSource): Promise<GitSnapshot[]> {
  const disk = freshDisk()
  const t = testWorkspace(disk)
  const { fs } = disk
  await disk.mkdirp(DEMO_DIR)
  await git.init({ fs, dir: DEMO_DIR, defaultBranch: 'main' })
  await git.setConfig({ fs, dir: DEMO_DIR, path: 'user.name', value: '인턴' })
  await git.setConfig({ fs, dir: DEMO_DIR, path: 'user.email', value: 'intern@dativus.example' })
  t.ws.cwd = DEMO_DIR

  const ids = new Map<string, string>()
  const idOf = (oid: string) => {
    if (!ids.has(oid)) ids.set(oid, `c${ids.size + 1}`)
    return ids.get(oid)!
  }
  const run = async (lines: string[]) => {
    t.output.length = 0
    for (const line of lines) await t.shell.run(line)
  }
  const snap = async (): Promise<GitSnapshot> => {
    const hasHead = await git.resolveRef({ fs, dir: DEMO_DIR, ref: 'HEAD' }).catch(() => null)
    const g = hasHead
      ? await historyGraph(fs, DEMO_DIR)
      : { commits: [], head: null, branch: (await git.currentBranch({ fs, dir: DEMO_DIR })) ?? 'main' }
    // Oldest first, so ids follow the order the commits were made.
    const commits = [...g.commits].reverse()
    for (const c of commits) idOf(c.oid)
    const branches = []
    for (const name of await git.listBranches({ fs, dir: DEMO_DIR }))
      branches.push({ name, at: idOf(await git.resolveRef({ fs, dir: DEMO_DIR, ref: name })) })
    const status = await repoStatus(fs, DEMO_DIR)
    const out = t.output
      .join('')
      .split('\n')
      .map((l) =>
        l
          .replace(COLOUR, '')
          // Hashes follow the clock; the saved picture must not.
          .replace(/\b[0-9a-f]{7,40}\b/g, '#')
          .trimEnd(),
      )
      .filter(Boolean)
    return {
      commits: commits.map((c) => ({ id: idOf(c.oid), title: c.title, parents: c.parents.map(idOf), lane: c.col })),
      branches,
      branch: g.branch === 'HEAD' ? null : g.branch,
      head: g.head ? idOf(g.head) : null,
      tracked: hasHead ? (await git.listFiles({ fs, dir: DEMO_DIR, ref: 'HEAD' })).sort() : [],
      files: status.files.map((f) => ({ ...f })),
      out: out.slice(-6),
    }
  }

  await run(src.setup)
  const snaps: GitSnapshot[] = []
  for (const step of src.steps) {
    await run(step.run)
    snaps.push(await snap())
  }
  return snaps
}
