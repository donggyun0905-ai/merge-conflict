import type { SwFile } from '../data/swTest'
import { runProgram } from '../python/runner'

export interface SwCaseResult {
  /** The test case's number (`#t`). */
  t: number
  ok: boolean
  /** What the program printed for this case (missing: nothing). */
  got?: string
  want: string
}

export interface SwRunResult {
  cases: SwCaseResult[]
  /** Last lines of the error output, when the program failed. */
  error: string | null
  timedOut: boolean
  /** Everything the program printed, for the output panel. */
  stdout: string
}

/** One line as the judge compares it: words separated by single spaces. */
const tidy = (line: string) => line.trim().split(/\s+/).join(' ')

/**
 * The answer of each case in SW Expert Academy output: a line starting `#t`, its rest and the lines
 * up to the next `#t` (a grid answer). Blank lines and extra spaces don't matter.
 */
export function swBlocks(out: string): Map<number, string> {
  const blocks = new Map<number, string[]>()
  let current: string[] | null = null
  for (const raw of out.split('\n')) {
    const m = /^\s*#(\d+)\b(.*)$/.exec(raw)
    if (m) {
      current = []
      blocks.set(Number(m[1]), current)
      if (tidy(m[2]!)) current.push(tidy(m[2]!))
    } else if (current && tidy(raw)) current.push(tidy(raw))
  }
  return new Map([...blocks].map(([t, lines]) => [t, lines.join('\n')]))
}

/** Run a Python program on one input file and grade every test case in it. */
export async function judgeSw(code: string, file: SwFile, timeoutMs = 5000): Promise<SwRunResult> {
  const r = await runProgram({ code, stdin: file.input, timeoutMs })
  const want = swBlocks(file.output)
  const got = swBlocks(r.stdout)
  const failed = r.exitCode !== 0 && !r.timedOut
  return {
    cases: [...want].map(([t, w]) => ({ t, ok: got.get(t) === w, got: got.get(t), want: w })),
    error: failed ? r.stderr.trim().split('\n').slice(-4).join('\n') || '프로그램이 오류로 끝났어요.' : null,
    timedOut: !!r.timedOut,
    stdout: r.stdout,
  }
}
