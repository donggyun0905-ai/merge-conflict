/**
 * Proof that an AI-written problem works, by playing it in the game's own engine (Node, like the
 * tests): it lays out, is not already solved, and its own solution solves it. Anything that fails
 * any of this is thrown away — an unchecked problem never reaches a player.
 */
import { bankProblem, bankTemplate } from '../data/bank/run'
import { problemError } from '../data/bank/types'
import type { BankProblem, BankStep } from '../data/bank/types'
import { DAILY_DIR } from '../data/daily'
import { clearDaily, layOut } from '../game/daily'
import { createDb } from '../sql/db'
import { runSql } from '../sql/console'
import { createDisk, HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { createShell } from '../terminal/shell'
import type { Workspace } from '../terminal/workspace'

export type Verdict = { ok: true } | { ok: false; reason: string }

let made = 0

/** A clean PC of its own for one problem. */
function workspace() {
  const id = `ai-verify-${Date.now()}-${++made}`
  const output: string[] = []
  const ws: Workspace = {
    disk: createDisk(id, true),
    db: createDb(id, false),
    sqlHistory: [],
    pythonRuns: [],
    cwd: HOME,
    openFilePath: null,
    pushes: [],
    practice: true,
    openFile() {},
    afterChange: async () => {},
  }
  const shell = createShell({ write: (s) => output.push(s), clear: () => {} }, ws)
  return { ws, shell, output }
}

async function step(t: ReturnType<typeof workspace>, s: BankStep, dir: string): Promise<string> {
  if ('sh' in s) {
    const from = t.output.length
    await t.shell.run(s.sh)
    return plainText(t.output.slice(from).join(''))
  }
  if ('sql' in s) return (await runSql(t.ws, s.sql)).error ?? ''
  const path = `${dir}/${s.edit.file}`
  const text = await t.ws.disk.readText(path)
  if (!text.includes(s.edit.find)) throw new Error(`${s.edit.file} 에 바꿀 글이 없어요`)
  await t.ws.disk.writeText(
    path,
    text.replace(s.edit.find, () => s.edit.replace),
  )
  return ''
}

/** At most this long for one problem (a solution that hangs is a failure). */
export const VERIFY_MS = 60_000

const timeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(`${ms / 1000}초 넘게 걸려요`)), ms))])

export async function verifyProblem(p: BankProblem, ms = VERIFY_MS): Promise<Verdict> {
  const shape = problemError(p)
  if (shape) return { ok: false, reason: `형식: ${shape}` }
  try {
    return await timeout(play(p), ms)
  } catch (e) {
    return { ok: false, reason: `실행 오류: ${(e as Error).message}` }
  }
}

async function play(p: BankProblem): Promise<Verdict> {
  const t = workspace()
  if (p.stack === 'duck') await (await import('../duck/backend')).duckBackend()
  await clearDaily(t.ws, [p.stack])
  const prob = bankProblem(p)
  const tpl = bankTemplate(p)
  await layOut(t.ws, tpl, prob)
  const c = { ws: t.ws, dir: `${DAILY_DIR}/${tpl.dir}` }
  if (await prob.check(c)) return { ok: false, reason: '풀기 전에 이미 맞아요' }
  t.ws.cwd = c.dir
  const out: string[] = []
  for (const s of p.solve) out.push(await step(t, s, c.dir))
  if (!(await prob.check(c)))
    return { ok: false, reason: `모범 답안으로 풀리지 않아요: ${out.join(' | ').slice(-300)}` }
  return { ok: true }
}
