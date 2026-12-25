import type { BankStep } from '../../data/bank/types'
import type { BlackSpec, BlackStep } from './kit'
import { dealt } from './deal'
import type { Dealt, Pick } from './deal'

/** Small pieces the 하드 100 jobs (docs/HELL100_PLAN.md) are written with. */
export const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
export const sh = (s: string): BankStep => ({ sh: s })
export const sql = (s: string): BankStep => ({ sql: s })
export const edit = (file: string, find: string, replace: string): BankStep => ({ edit: { file, find, replace } })
export const two = (n: number) => String(n).padStart(2, '0')
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const csv = (head: string, rows: (string | number)[][]) =>
  [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'
export const values = (rows: (string | number | null)[][]) =>
  rows
    .map((r) => `(${r.map((v) => (v === null ? 'NULL' : typeof v === 'number' ? v : `'${v}'`)).join(', ')})`)
    .join(', ')
export const write = (file: string, lines: (string | number)[]) =>
  lines.map((l, i) => sh(`echo "${l}" ${i ? '>>' : '>'} ${file}`))

/** Whether a word, as it is read aloud, ends in a consonant (받침): 부산 · chan · total, but not 회계 · pay · order. */
export function endsClosed(word: string): boolean {
  const last = word.slice(-1)
  if (/[가-힣]/.test(last)) return (last.charCodeAt(0) - 0xac00) % 28 > 0
  if (/\d/.test(last)) return '013678'.includes(last)
  return /([lmn]|mb|ng|[aeiou][ptk])$/i.test(word)
}

/** A dealt word with the particle that fits it: `josa(CITY, '은', '는')`. Latin words and numbers keep a space. */
export const josa = (word: string | number, closed: string, open: string) => {
  const w = String(word)
  return `${w}${/[가-힣]$/.test(w) ? '' : ' '}${endsClosed(w) ? closed : open}`
}

/** An answer looked up with a query (or worked out in the shell) and written down. */
export const lookUp = (
  label: string,
  file: string,
  answer: (string | number)[],
  how: { sql?: string; sh?: string[]; hint?: string },
  note: string,
): BlackStep => ({
  label: `${label} → answers/${file}${answer.length > 1 ? ' (한 줄에 하나)' : ''}`,
  hint: how.hint ?? (how.sql ? `\`${how.sql}\`` : (how.sh ?? []).map((x) => `\`${x}\``).join(' 다음 ')),
  check:
    answer.length > 1
      ? [{ lines: { file: `answers/${file}`, equals: answer.map(String) } }]
      : [{ answer: String(answer[0]), file: `answers/${file}` }],
  solve: [
    ...(how.sql ? [sql(how.sql)] : []),
    ...(how.sh ?? []).map(sh),
    // A command that writes the file itself needs no copying out.
    ...(how.sh?.some((x) => x.includes('> answers/')) ? [] : write(`answers/${file}`, answer)),
  ],
  note,
})

/** Code put right until its test passes. */
export const fixCode = (
  label: string,
  file: string,
  test: string,
  bug: string,
  fix: string,
  hint: string,
  note: string,
): BlackStep => ({
  label: `${file} 고치기: ${label} (${test})`,
  hint: `${hint} 고친 뒤 \`python3 ${test}\``,
  check: [{ pythonPass: test }],
  solve: [edit(file, bug, fix), sh(`python3 ${test}`)],
  note,
})

/** How the lines of a document begin (`뜻:`), said once unless the label or the hint has them already. */
function startsWith(must: string[], said: string): string {
  const heads = must
    .flatMap((m) => (/^\d\. $/.test(m) ? [m.trim()] : m.includes(':') ? [m.slice(0, m.indexOf(':') + 1)] : []))
    .filter((h) => !said.includes(h))
  return heads.length ? `줄 첫머리는 ${heads.map((h) => `\`${h}\``).join(' · ')}. ` : ''
}

/**
 * A document of named lines: every part must be there. `heads: false` when how a line begins is an answer
 * itself (which goods, how many seconds).
 */
export const writeDoc = (
  label: string,
  file: string,
  lines: string[],
  must: string[],
  hint: string,
  note: string,
  { heads = true } = {},
) => ({
  label,
  hint: `${hint} ${heads ? startsWith(must, `${label} ${hint}`) : ''}\`echo "…" > ${file}\`, 다음 줄부터는 \`>>\``,
  check: must.map((contains) => ({ file, contains })),
  solve: write(file, lines),
  note,
})

/** Everything committed on main as it is in the folder. */
export const saveWork = (files: string[], message: string, note: string): BlackStep => ({
  label: `main 에 커밋: ${files.join(' · ')}`,
  hint: `\`git add ${files.join(' ')}\` 다음 \`git commit -m "${message}"\``,
  check: files.map((file) => ({ gitSame: { ref: 'main', file } })),
  solve: [sh(`git add ${files.join(' ')}`), sh(`git commit -m "${message}"`)],
  note,
})

/** The repository a job starts from. */
export const repo = (message: string, files: Record<string, string>) => ({ git: { commits: [{ message, files }] } })

export const job = (make: (pick: Pick) => BlackSpec): Dealt => dealt(make)
