import LightningFS from '@isomorphic-git/lightning-fs'

export const HOME = '/home/intern'
export const REPO_DIR = `${HOME}/commute-app`

// The in-game PC disk. Wiped on every page load until save games exist.
export const fs = new LightningFS('merge-conflict-disk', { wipe: true })
export const pfs = fs.promises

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
