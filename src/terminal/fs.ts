import LightningFS from '@isomorphic-git/lightning-fs'

export const HOME = '/home/intern'
export const REPO_DIR = `${HOME}/commute-app`

const DISK_NAME = 'merge-conflict-disk'
const WIPE_FLAG = 'merge-conflict:wipe-disk'

// The in-game PC disk, kept in IndexedDB between visits.
// It is only wiped when a new game was requested before the last reload.
const wipeRequested = localStorage.getItem(WIPE_FLAG) === '1'
localStorage.removeItem(WIPE_FLAG)

export const fs = new LightningFS(DISK_NAME, { wipe: wipeRequested })
export const pfs = fs.promises

/** Erase the disk the next time the page loads. */
export function wipeDiskOnNextLoad() {
  localStorage.setItem(WIPE_FLAG, '1')
}

/** Erase the disk right now (used when a previous seed was interrupted). */
export function wipeDiskNow() {
  fs.init(DISK_NAME, { wipe: true })
}

export async function exists(path: string): Promise<boolean> {
  try {
    await pfs.stat(path)
    return true
  } catch {
    return false
  }
}

export async function isDir(path: string): Promise<boolean> {
  try {
    return (await pfs.stat(path)).isDirectory()
  } catch {
    return false
  }
}

export async function mkdirp(path: string): Promise<void> {
  let current = ''
  for (const part of path.split('/').filter(Boolean)) {
    current += `/${part}`
    if (!(await exists(current))) await pfs.mkdir(current)
  }
}

export async function readText(path: string): Promise<string> {
  return (await pfs.readFile(path, { encoding: 'utf8' })) as string
}

export async function writeText(path: string, text: string): Promise<void> {
  await pfs.writeFile(path, text, { encoding: 'utf8', mode: 0o666 })
}
