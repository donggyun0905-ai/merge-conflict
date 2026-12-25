import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Db } from '../../sql/db'
import type { Workspace } from '../../terminal/workspace'
import { DEALS, deal } from '../black/deal'
import type { MissionDef, MissionStep, SolutionStep } from '../types'

/**
 * 리드 · CTO 문서 업무의 확인 단계 (docs/GAPS_PLAN.md G-15): these jobs had their numbers printed by a small
 * script and a document to fill in, which made them easier than the 시니어 work before them. Each now also has
 * raw records to question before the document is written, and one of the facts found there goes into it.
 * The records differ with the deal in play (판마다 다른 문제), like the other jobs' numbers.
 */
export interface Ask {
  id: string
  /** What to find, with every rule that decides the answer. Where it is written down is added. */
  label: string
  /** Under `answers/` in the job's folder. */
  file: string
  /** How the answer is laid out in the file, e.g. `이름 횟수`. */
  form: string
  /** The lines of the answer file. */
  answer: () => string[]
  /** A model command whose output holds the answer. */
  run: string
  /** `run` is SQL for the company database, not a command. */
  sql?: boolean
  /** What to think of, without the command. */
  how: string
  /** Said when the written answer is wrong: what is easily missed. */
  trap: string
  title: string
  text: string
}

export interface Pack {
  /** Folder of the job, e.g. `~/okr`. */
  dir: string
  /** Records to look into, by name in `dir`. */
  files?: Record<string, () => string>
  /** Tables to look into. */
  db?: (db: Db) => Promise<void>
  asks: Ask[]
  /** The asks come after the job's own steps (default: before its last one, the document). */
  last?: boolean
  /** A fact found on the way that the document must say, and the line the model answer adds for it. */
  doc?: { file: string; label: string; says: () => (string | number)[]; line: () => string }
}

/** `1,234` and `53.0` (how DuckDB prints a rounded number) read as 1234 and 53. */
const tidy = (line: string) =>
  line
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/(\d)\.0+(?![\d.])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
const linesOf = (text: string) => text.split('\n').map(tidy).filter(Boolean)

/** Whether `text` says a word, or a number that is not a part of a longer one. */
export const saysFact = (text: string, fact: string | number) =>
  new RegExp(`(?<![\\d.])${tidy(String(fact)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d]|\\.\\d)`).test(tidy(text))

/** One of these for each deal, made once. */
export function perGame<T>(make: (n: number) => T): () => T {
  const made: T[] = []
  return () => (made[deal.now % DEALS] ??= make(deal.now % DEALS))
}

/** The job with its questions put in. */
export function deeper(def: MissionDef, pack: Pack): MissionDef {
  const abs = pack.dir.replace('~', HOME)
  const at = (file: string) => `${abs}/answers/${file}`
  const files = Object.entries(pack.files ?? {})

  const lay = async (disk: Disk) => {
    await disk.mkdirp(`${abs}/answers`)
    for (const [name, text] of files) await disk.writeText(`${abs}/${name}`, text())
    for (const a of pack.asks) if (await disk.exists(at(a.file))) await disk.pfs.unlink(at(a.file))
  }
  /** A save that was handed this job before it had these questions has none of their records yet. */
  const layMissing = async (ws: Workspace) => {
    if (await ws.disk.exists(`${abs}/answers`)) return
    await lay(ws.disk)
    await pack.db?.(ws.db)
  }
  const written = async (ws: Workspace, a: Ask) => {
    await layMissing(ws)
    return linesOf(await ws.disk.readText(at(a.file)).catch(() => ''))
  }

  const asks = pack.asks.map((a): MissionStep => {
    const right = (have: string[]) => {
      const want = a.answer().map(tidy)
      return have.length === want.length && want.every((l) => have.includes(l))
    }
    return {
      id: a.id,
      label: `${a.label} → ${pack.dir}/answers/${a.file} (${a.form})`,
      hint: `${a.sql ? '' : `\`cd ${pack.dir}\` → `}⟦\`${a.run}\` 결과를 보고 \`code ${pack.dir}/answers/${a.file}\` 에 적어요.¦${a.how}⟧`,
      check: async (ws) => right(await written(ws, a)),
      async stuck(ws) {
        const have = await written(ws, a)
        return !have.length || right(have) ? null : `answers/${a.file} 를 봤는데 아직이에요. ${a.trap}`
      },
    }
  })
  const found = pack.asks.map((a): SolutionStep => ({
    title: a.title,
    ...(a.sql ? { sql: [a.run] } : { commands: [a.run] }),
    text: a.text,
  }))
  // The numbers are the deal's, so they are read when the walkthrough is.
  const notes: SolutionStep = {
    title: '찾은 것 적기',
    get commands() {
      return pack.asks.flatMap((a) =>
        a.answer().map((l, i) => `echo "${l}" ${i ? '>>' : '>'} ${pack.dir}/answers/${a.file}`),
      )
    },
    text: '문서를 쓰기 전에 확인한 숫자부터 남겨 둬요.',
  }

  const { doc } = pack
  const lastStep = def.steps.at(-1)!
  const missing = async (ws: Workspace) => {
    const text = await ws.disk.readText(doc!.file.replace('~', HOME)).catch(() => '')
    return doc!.says().some((fact) => !saysFact(text, fact))
  }
  const docStep: MissionStep = !doc
    ? lastStep
    : {
        ...lastStep,
        label: `${lastStep.label} · ${doc.label}`,
        hint: `${lastStep.hint} 앞에서 찾은 "${doc.label}" 도 한 줄 넣어요.`,
        check: async (ws) => (await lastStep.check(ws)) && !(await missing(ws)),
        async stuck(ws) {
          const own = await lastStep.stuck?.(ws)
          if (own || !(await lastStep.check(ws))) return own ?? null
          return (await missing(ws)) ? `문서에 앞에서 찾은 "${doc.label}" 가 아직 없어요.` : null
        },
      }
  const told: SolutionStep[] = doc
    ? [
        {
          title: '찾은 사실도 문서에',
          get commands() {
            return [`echo "${doc.line()}" >> ${doc.file}`]
          },
          text: '확인한 숫자가 문서에 있어야 읽는 사람이 같은 판단을 할 수 있어요.',
        },
      ]
    : []

  const own = def.steps.slice(0, -1)
  return {
    ...def,
    parSeconds: def.parSeconds + pack.asks.length * 300,
    parCommands: def.parCommands + pack.asks.length * 3,
    setup: async (disk) => {
      await def.setup(disk)
      await lay(disk)
    },
    prepareWork: async (disk) => {
      await def.prepareWork?.(disk)
      await lay(disk)
    },
    ...(def.setupDb || pack.db
      ? {
          setupDb: async (db: Db) => {
            await def.setupDb?.(db)
            await pack.db?.(db)
          },
        }
      : {}),
    steps: pack.last ? [...own, docStep, ...asks] : [...own, ...asks, docStep],
    solution: pack.last
      ? [...def.solution, ...found, notes]
      : [...def.solution.slice(0, -1), ...found, notes, def.solution.at(-1)!, ...told],
  }
}

/** Numbers that look random but are the same every time: `rnd()` in [0, 1), `int(a, b)` with both ends. */
export function dice(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const one = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]!
  const mix = <T>(xs: readonly T[]): T[] => {
    const out = [...xs]
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i)
      ;[out[i], out[j]] = [out[j]!, out[i]!]
    }
    return out
  }
  return { rnd, int, one, mix }
}

/** `2026-11-03 09:05:00` from a day and seconds after its midnight (UTC, so no machine's time zone shows). */
export const stamp = (day: string, seconds: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + seconds * 1000).toISOString().slice(0, 19).replace('T', ' ')
export const dayAfter = (day: string, n: number) => stamp(day, n * 86_400).slice(0, 10)

/** `csv('a,b', rows)`: one line per row. */
export const table = (head: string, rows: (string | number)[][]) =>
  [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'
export const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2
}
/** A query over the job's files, as typed in the terminal. */
export const duck = (sql: string) => `duckdb -c "${sql}"`
