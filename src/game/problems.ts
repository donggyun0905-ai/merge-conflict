/**
 * Problems from the server (GET /api/problems) join the morning pool. The last list is kept in
 * the browser, so a problem already given still opens offline or when the server is down.
 */
import { addToPool } from '../data/daily'
import type { BankProblem } from '../data/bank'
import { problemError } from '../data/bank/types'

const KEY = 'merge-conflict:problems'

/** Only well-formed problems (the server checks too; this guards the browser's copy). */
export function usable(list: unknown): BankProblem[] {
  if (!Array.isArray(list)) return []
  return list.filter((p): p is BankProblem => !problemError(p as BankProblem))
}

function kept(): BankProblem[] {
  try {
    return usable(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

/** Add the kept list now, then fetch the current one. Resolves to how many joined the pool. */
export async function loadRemoteProblems(): Promise<number> {
  let added = addToPool(kept())
  try {
    const res = await fetch('/api/problems')
    if (!res.ok) return added
    const data = (await res.json()) as { problems?: unknown }
    const list = usable(data.problems)
    localStorage.setItem(KEY, JSON.stringify(list))
    added += addToPool(list)
  } catch {
    // Offline or no server (local dev): the bundled bank is enough.
  }
  return added
}
