import type { TestCase } from '../data/contest'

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
export function judge(code: string, cases: TestCase[], timeoutMs = 2000): Promise<JudgeResult> {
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
