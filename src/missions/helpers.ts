import git from 'isomorphic-git'
import { REPO_DIR } from '../terminal/fs'
import { headBranch, mergeHead, readAtRef } from '../terminal/git'
import type { Workspace } from '../terminal/workspace'

/** The checked-out branch, unless it is main (work should happen on its own branch). */
export async function workBranch(ws: Workspace): Promise<string | null> {
  try {
    const b = await headBranch(ws.disk.fs, REPO_DIR)
    return b !== 'main' && b !== 'HEAD' ? b : null
  } catch {
    return null
  }
}

export async function onBranch(ws: Workspace, name: string): Promise<boolean> {
  try {
    return (await headBranch(ws.disk.fs, REPO_DIR)) === name
  } catch {
    return false
  }
}

/** A file as it is in the working folder right now (null if missing). */
export async function workingFile(ws: Workspace, path: string): Promise<string | null> {
  try {
    return await ws.disk.readText(`${REPO_DIR}/${path}`)
  } catch {
    return null
  }
}

export const fileAt = (ws: Workspace, ref: string, path: string) => readAtRef(ws.disk.fs, REPO_DIR, ref, path)

/** A file as it is in a commit, by oid. */
export async function fileInCommit(ws: Workspace, oid: string, path: string): Promise<string | null> {
  try {
    const { blob } = await git.readBlob({ fs: ws.disk.fs, dir: REPO_DIR, oid, filepath: path })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

/** Some push (optionally of one branch) carried a version of `path` that passes `ok`. */
export async function pushedFile(
  ws: Workspace,
  path: string,
  ok: (text: string) => boolean,
  branch?: string,
): Promise<boolean> {
  for (const p of ws.pushes) {
    if (branch && p.branch !== branch) continue
    const text = await fileInCommit(ws, p.oid, path)
    if (text !== null && ok(text)) return true
  }
  return false
}

/** Commits on `ref` (newest first), up to 50. */
export async function commitsOn(ws: Workspace, ref: string) {
  try {
    return await git.log({ fs: ws.disk.fs, dir: REPO_DIR, ref, depth: 50 })
  } catch {
    return []
  }
}

/** Commits on `ref` that main does not have. */
export async function aheadOfMain(ws: Workspace, ref: string) {
  const main = new Set((await commitsOn(ws, 'main')).map((c) => c.oid))
  return (await commitsOn(ws, ref)).filter((c) => !main.has(c.oid))
}

export const isMerging = async (ws: Workspace) => !!(await mergeHead(ws.disk.fs, REPO_DIR))

/** Paths staged in the index. */
export async function stagedPaths(ws: Workspace): Promise<string[]> {
  try {
    const rows = await git.statusMatrix({ fs: ws.disk.fs, dir: REPO_DIR })
    return rows.filter(([, h, , s]) => (h === 0 && s >= 2) || (h === 1 && s !== 1)).map(([f]) => f)
  } catch {
    return []
  }
}

/** Whether a .gitignore text keeps `path` out of the repository (the common pattern forms). */
export function gitignores(gitignore: string | null, path: string): boolean {
  if (!gitignore) return false
  const parts = path.split('/')
  let ignored = false
  for (const raw of gitignore.split('\n')) {
    let p = raw.trim()
    if (!p || p.startsWith('#')) continue
    const negate = p.startsWith('!')
    if (negate) p = p.slice(1)
    const dirOnly = p.endsWith('/')
    p = p.replace(/^\//, '').replace(/\/$/, '')
    const re = new RegExp(
      '^' +
        p
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*\*/g, '%%')
          .replace(/\*/g, '[^/]*')
          .replace(/\?/g, '[^/]')
          .replace(/%%/g, '.*') +
        '$',
    )
    // A pattern without a slash matches any file or folder name; with one, a path from the root.
    const candidates = p.includes('/')
      ? parts.map((_, i) => parts.slice(0, i + 1).join('/'))
      : parts.map((_, i) => parts[i]!)
    const hit = candidates.some((c, i) => re.test(c) && (!dirOnly || i < parts.length - 1))
    if (hit) ignored = !negate
  }
  return ignored
}
