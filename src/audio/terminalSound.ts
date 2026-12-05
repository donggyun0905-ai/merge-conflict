import { plainText } from '../terminal/io'
import type { SfxName } from './recipes'

/** What failing commands print (red text alone is not a failure: git diff and git status use it too). */
const FAILED = [
  /명령을 찾을 수 없습니다/,
  /그런 파일/,
  /No such file/,
  /^(fatal|error|usage):/m,
  /^\S+: (usage|error|invalid|missing|unknown|can't|cannot)/im,
  /remote rejected/,
  /^Traceback \(most recent call last\)/m,
  /^ERROR:/m,
]

/**
 * Which effect a finished terminal command deserves, judged from what it printed
 * (the shell has no exit codes). Most commands get none: the Enter key already clicked.
 */
export function commandSound(line: string, output: string): SfxName | null {
  const cmd = line.trim()
  const text = plainText(output)
  if (/CONFLICT \(|Automatic merge failed/.test(text)) return 'conflict'
  if (FAILED.some((re) => re.test(text))) return 'error'
  if (/^git\s+commit\b/.test(cmd) && /^\[\S+ [0-9a-f]{7}\]/m.test(text)) return 'commit'
  if (/^git\s+push\b/.test(cmd) && / -> /.test(text)) return 'push'
  return null
}
