import LightningFS from '@isomorphic-git/lightning-fs'

export const HOME = '/home/intern'
export const REPO_DIR = `${HOME}/commute-app`

const DISK_NAME = 'merge-conflict-disk'
const PRACTICE_DISK_NAME = 'merge-conflict-practice'
const WIPE_FLAG = 'merge-conflict:wipe-disk'

/** A browser disk (IndexedDB) with the few file helpers the game needs. */
export interface Disk {
  name: string
  fs: LightningFS
  pfs: LightningFS['promises']
  exists(path: string): Promise<boolean>
  isDir(path: string): Promise<boolean>
  mkdirp(path: string): Promise<void>
  readText(path: string): Promise<string>
  writeText(path: string, text: string): Promise<void>
  /** Erase everything on this disk right now. */
  wipe(): void
}

export function createDisk(name: string, wipe = false): Disk {
  const fs = new LightningFS(name, { wipe })
  const pfs = fs.promises

  async function exists(path: string) {
    try {
      await pfs.stat(path)
      return true
    } catch {
      return false
    }
  }

  async function isDir(path: string) {
    try {
      return (await pfs.stat(path)).isDirectory()
    } catch {
      return false
    }
  }

  async function mkdirp(path: string) {
    let current = ''
    for (const part of path.split('/').filter(Boolean)) {
      current += `/${part}`
      if (!(await exists(current))) await pfs.mkdir(current)
    }
  }

  return {
    name,
    fs,
    pfs,
    exists,
    isDir,
    mkdirp,
    readText: async (path) => (await pfs.readFile(path, { encoding: 'utf8' })) as string,
    writeText: (path, text) => pfs.writeFile(path, text, { encoding: 'utf8', mode: 0o666 }),
    wipe: () => fs.init(name, { wipe: true }),
  }
}

// The in-game PC disk, kept in IndexedDB between visits.
// It is only wiped when a new game was requested before the last reload.
const wipeRequested = localStorage.getItem(WIPE_FLAG) === '1'
localStorage.removeItem(WIPE_FLAG)

export const mainDisk = createDisk(DISK_NAME, wipeRequested)

/** A separate disk for replaying missions; wiped at the start of every practice run. */
export const practiceDisk = createDisk(PRACTICE_DISK_NAME)

export const { fs, pfs, exists, isDir, mkdirp, readText, writeText } = mainDisk

/** Erase the main disk the next time the page loads. */
export function wipeDiskOnNextLoad() {
  localStorage.setItem(WIPE_FLAG, '1')
}

/** Erase the main disk right now (used when a previous seed was interrupted). */
export function wipeDiskNow() {
  mainDisk.wipe()
}
