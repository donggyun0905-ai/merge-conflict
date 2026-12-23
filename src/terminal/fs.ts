import LightningFS from '@isomorphic-git/lightning-fs'
import { active } from '../game/slots'

export const HOME = '/home/intern'
export const REPO_DIR = `${HOME}/commute-app`

const PRACTICE_DISK_NAME = 'merge-conflict-practice'

/** The longest a disk's folder tree may stay unsaved while files keep being written (ms). */
const MAX_UNSAVED = 2000

/** When the last file write on any disk finished (ms). */
let lastWrite = 0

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
  /** Erase everything on this disk right now (done once the promise resolves). */
  wipe(): Promise<void>
}

export function createDisk(name: string, wipe = false): Disk {
  const fs = new LightningFS(name, { wipe })
  const pfs = fs.promises

  // Racy git: the disk stamps files with Date.now() in whole milliseconds, and
  // isomorphic-git skips hashing a file whose size and time match the index.
  // Two same-size edits in one millisecond (fast machines, scripted setups)
  // would look unchanged, so never let two writes share a millisecond.
  // The disk keeps its folder tree in memory and stores it half a second after the last write. Writes
  // that never pause that long (a job every moment) would put it off for good, and everything since
  // would be gone after a reload: store it at least every MAX_UNSAVED ms.
  const write = pfs.writeFile.bind(pfs)
  let lastFlush = Date.now()
  pfs.writeFile = async (...args: Parameters<typeof write>) => {
    while (Date.now() <= lastWrite) await new Promise((r) => setTimeout(r, 1))
    try {
      return await write(...args)
    } finally {
      lastWrite = Date.now()
      if (lastWrite - lastFlush > MAX_UNSAVED) {
        lastFlush = lastWrite
        void pfs.flush().catch(console.error)
      }
    }
  }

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
      if (await exists(current)) continue
      try {
        await pfs.mkdir(current)
      } catch (e) {
        // Two callers making the same folder at once (an app opening while a mission sets up):
        // whoever came second finds it there, which is what both wanted.
        if ((e as { code?: string }).code !== 'EEXIST') throw e
      }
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
    // No mode: a new file gets 0o666, a rewritten one keeps its own (chmod +x survives an edit).
    // (lightning-fs keeps the old mode when none is given; its types just insist on the field.)
    writeText: (path, text) => pfs.writeFile(path, text, { encoding: 'utf8' } as { encoding: 'utf8'; mode: number }),
    // lightning-fs returns its init promise, although its types say void.
    wipe: () => fs.init(name, { wipe: true }) as unknown as Promise<void>,
  }
}

// The in-game PC disk of the save slot in play, kept in IndexedDB between visits.
// It is only wiped when a new game was requested before the last reload.
const wipeRequested = localStorage.getItem(active.wipeFlag) === '1'
localStorage.removeItem(active.wipeFlag)

export const mainDisk = createDisk(active.disk, wipeRequested)

// Closing or leaving the tab right after a command: store the folder tree now, as save.ts does for the
// progress, so that the two do not disagree next time.
if (typeof window !== 'undefined')
  window.addEventListener('pagehide', () => void mainDisk.pfs.flush().catch(console.error))

/** A separate disk for replaying missions; wiped at the start of every practice run. */
export const practiceDisk = createDisk(PRACTICE_DISK_NAME)

export const { fs, pfs, exists, isDir, mkdirp, readText, writeText } = mainDisk

/** Erase the main disk the next time the page loads. */
export function wipeDiskOnNextLoad() {
  localStorage.setItem(active.wipeFlag, '1')
}

/** Erase the main disk right now (used when a previous seed was interrupted). */
export function wipeDiskNow() {
  void mainDisk.wipe()
}
