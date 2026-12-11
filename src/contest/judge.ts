import type { TestCase } from '../data/contest'
import { runProgram } from '../python/runner'

/** The languages a contest problem can be solved in. */
export type ContestLang = 'js' | 'py'

export interface CaseResult {
  ok: boolean
  /** What the code returned, as text. */
  got?: string
  error?: string
}

export interface JudgeResult {
  /** The code didn't even load (syntax error, no `solution`). */
  compileError: string | null
  cases: CaseResult[]
}

/** Runs inside the worker (and directly in tests): load the code, call `solution` on every case. */
function runCases(code: string, cases: TestCase[]): JudgeResult {
  let fn: unknown
  try {
    fn = new Function(`${code}\n;return typeof solution === 'function' ? solution : undefined`)()
  } catch (e) {
    return { compileError: String((e as Error).message ?? e), cases: [] }
  }
  if (typeof fn !== 'function') return { compileError: '`solution` 함수를 찾을 수 없어요.', cases: [] }
  const show = (v: unknown) => {
    try {
      return v === undefined ? 'undefined' : JSON.stringify(v)
    } catch {
      return String(v)
    }
  }
  return {
    compileError: null,
    cases: cases.map((c) => {
      try {
        const got = (fn as (...a: unknown[]) => unknown)(...JSON.parse(JSON.stringify(c.args)))
        return { ok: show(got) === show(c.expected), got: show(got) }
      } catch (e) {
        return { ok: false, error: String((e as Error).message ?? e) }
      }
    }),
  }
}

// Assigned to a name of its own: a minified build may rename the function.
const WORKER_SOURCE = `const runCases = ${runCases.toString()};
self.onmessage = (e) => self.postMessage(runCases(e.data.code, e.data.cases))`

/**
 * Judge player code against test cases. In the browser it runs in a Web Worker
 * so an endless loop can be stopped; without workers (tests) it runs in place.
 */
export function judge(
  code: string,
  cases: TestCase[],
  timeoutMs = 2000,
  lang: ContestLang = 'js',
): Promise<JudgeResult> {
  if (lang === 'py') return judgePython(code, cases, Math.max(timeoutMs, 5000))
  if (typeof Worker === 'undefined') return Promise.resolve(runCases(code, cases))
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
    const worker = new Worker(url)
    const done = (r: JudgeResult) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve(r)
    }
    const timer = setTimeout(
      () =>
        done({
          compileError: null,
          cases: cases.map(() => ({ ok: false, error: `시간 초과 (${timeoutMs / 1000}초) — 무한 루프는 아닐까요?` })),
        }),
      timeoutMs,
    )
    worker.onmessage = (e: MessageEvent<JudgeResult>) => done(e.data)
    worker.onerror = (e) => {
      e.preventDefault()
      done({ compileError: e.message || '코드를 실행할 수 없어요.', cases: [] })
    }
    worker.postMessage({ code, cases })
  })
}

// ── Python ──

/** Values compared the same way in both languages: JSON with object keys sorted, numbers as JSON writes them (3.0 → 3). */
function canonical(v: unknown): string {
  const sort = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(sort)
      : x && typeof x === 'object'
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((k) => [k, sort((x as Record<string, unknown>)[k])]),
          )
        : x
  return JSON.stringify(sort(v)) ?? 'undefined'
}

/** The line the harness prints its results on, after anything the player's code printed. */
const MARK = '@@MC-JUDGE@@'

/** Loads the player's code, calls `solution(*args)` on every case and prints the results as one JSON line. */
const HARNESS = `
import json, sys
__src = json.loads(sys.stdin.readline())
__cases = json.loads(sys.stdin.readline())
def __done(obj):
    sys.stdout.write("\\n${MARK}" + json.dumps(obj, ensure_ascii=False) + "\\n")
__g = {"__name__": "__solution__"}
try:
    exec(compile(__src, "solution.py", "exec"), __g)
except SyntaxError as e:
    __done({"compileError": f"문법 오류: {e.msg} ({e.lineno}번째 줄)"})
    raise SystemExit(0)
except Exception as e:
    __done({"compileError": f"{type(e).__name__}: {e}"})
    raise SystemExit(0)
__fn = __g.get("solution")
if not callable(__fn):
    __done({"compileError": "\`solution\` 함수를 찾을 수 없어요."})
    raise SystemExit(0)
__out = []
for __args in __cases:
    try:
        __got = __fn(*__args)
        try:
            __out.append({"got": json.dumps(__got, ensure_ascii=False)})
        except TypeError:
            __out.append({"got": json.dumps(repr(__got), ensure_ascii=False)})
    except Exception as e:
        __out.append({"error": f"{type(e).__name__}: {e}"})
__done({"cases": __out})
`

/** Python values as Python writes them, for showing a result to the player (True, None, 'text'). */
export function pyShow(v: unknown): string {
  if (v === null || v === undefined) return 'None'
  if (v === true) return 'True'
  if (v === false) return 'False'
  if (typeof v === 'string') return JSON.stringify(v).replace(/^"|"$/g, "'")
  if (Array.isArray(v)) return `[${v.map(pyShow).join(', ')}]`
  if (typeof v === 'object')
    return `{${Object.entries(v)
      .map(([k, x]) => `${pyShow(k)}: ${pyShow(x)}`)
      .join(', ')}}`
  return String(v)
}

async function judgePython(code: string, cases: TestCase[], timeoutMs: number): Promise<JudgeResult> {
  const stdin = `${JSON.stringify(code)}\n${JSON.stringify(cases.map((c) => c.args))}\n`
  const r = await runProgram({ code: HARNESS, stdin, timeoutMs })
  if (r.timedOut) {
    return {
      compileError: null,
      cases: cases.map(() => ({
        ok: false,
        error: `시간 초과 (${timeoutMs / 1000}초) — 끝나지 않는 반복문은 아닐까요?`,
      })),
    }
  }
  const line = r.stdout.split('\n').find((l) => l.startsWith(MARK))
  if (!line)
    return { compileError: r.stderr.trim().split('\n').slice(-3).join('\n') || '코드를 실행할 수 없어요.', cases: [] }
  const out = JSON.parse(line.slice(MARK.length)) as {
    compileError?: string
    cases?: { got?: string; error?: string }[]
  }
  if (out.compileError) return { compileError: out.compileError, cases: [] }
  return {
    compileError: null,
    cases: (out.cases ?? []).map((c, i) => {
      if (c.error !== undefined) return { ok: false, error: c.error }
      const got = JSON.parse(c.got!) as unknown
      return { ok: canonical(got) === canonical(cases[i]!.expected), got: pyShow(got) }
    }),
  }
}
