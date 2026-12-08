import { HOME } from './fs'
import type { Disk } from './fs'

/**
 * `git config --global`: the player's own settings in ~/.gitconfig (user.name, user.email …),
 * used by every repository on the PC that has no setting of its own.
 */
export const GLOBAL_CONFIG = `${HOME}/.gitconfig`

/** `section.key` → value, from a small ini file (`[user]` then `\tname = 김인턴`). */
export function parseGitConfig(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  let section = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith(';')) continue
    const head = line.match(/^\[([\w.-]+)\]$/)
    if (head) {
      section = head[1]!.toLowerCase()
      continue
    }
    const kv = line.match(/^([\w.-]+)\s*=\s*(.*)$/)
    if (kv && section) out[`${section}.${kv[1]!.toLowerCase()}`] = kv[2]!.replace(/^"(.*)"$/, '$1')
  }
  return out
}

export function formatGitConfig(values: Record<string, string>): string {
  const sections = new Map<string, string[]>()
  for (const [path, value] of Object.entries(values)) {
    const dot = path.indexOf('.')
    const section = path.slice(0, dot)
    const key = path.slice(dot + 1)
    if (!sections.has(section)) sections.set(section, [])
    sections.get(section)!.push(`\t${key} = ${value}`)
  }
  return [...sections].map(([s, lines]) => `[${s}]\n${lines.join('\n')}\n`).join('')
}

export async function readGlobalConfig(disk: Disk): Promise<Record<string, string>> {
  try {
    return parseGitConfig(await disk.readText(GLOBAL_CONFIG))
  } catch {
    return {}
  }
}

export async function writeGlobalConfig(disk: Disk, values: Record<string, string>): Promise<void> {
  await disk.writeText(GLOBAL_CONFIG, formatGitConfig(values))
}
