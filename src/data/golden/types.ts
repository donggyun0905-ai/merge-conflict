import { runSetup } from '../bank/run'
import { answerIs, readOr } from '../daily/types'
import type { DailyCtx, DailyProblem, DailyTemplate } from '../daily/types'
import type { Rand } from '../daily/rand'
import type { StackId } from '../stacks'

/**
 * 골든 타임: what each rush is about, and its own short problems. They are made from a seed like the
 * daily templates, so the numbers change every time. Tables are `rush_*` and keys `rush:*`, so nothing
 * of the day's own problems is touched. A problem whose answer is one value has `ask`: it can be typed
 * straight into the rush bar (which writes answer.txt) or written from the terminal.
 */
export type RushPart = 'find' | 'damage' | 'act'

export interface RushProblem extends DailyProblem {
  /** What the one value is: shown in the answer box. */
  ask?: string
}
export interface RushTemplate extends Omit<DailyTemplate, 'make'> {
  part: RushPart
  chapter: string
  make(rnd: Rand): RushProblem
}

export interface GoldenEvent {
  id: string
  title: string
  /** What the call says, and what the customers see. */
  call: string
  /** The number that falls while nobody fixes it. */
  gauge: string
  saved: string
  lost: string
  problems: RushTemplate[]
}

export const pad = (n: number) => String(n).padStart(2, '0')
export const one = (sh: string) => [{ sh }]
export const linux = { stack: 'linux' as StackId, chapter: 'linux-logs' }

interface About {
  id: string
  title: string
  part: RushPart
  level?: 1 | 2 | 3
  chapter?: string
}
const base = (a: About, stack: StackId, chapter: string) => ({
  id: a.id,
  dir: a.id,
  title: a.title,
  part: a.part,
  level: a.level ?? (1 as const),
  chapter: a.chapter ?? chapter,
  stack,
})

/** One value read out of files with a command. */
export function fileAnswer(
  a: About,
  make: (r: Rand) => { text: string; ask: string; cmd: string; files: Record<string, string>; answer: string | number },
): RushTemplate {
  return {
    ...base(a, 'linux', 'linux-logs'),
    make(r) {
      const m = make(r)
      return {
        text: m.text,
        ask: m.ask,
        hint: `\`${m.cmd}\``,
        files: m.files,
        check: (c) => answerIs(c, m.answer),
        // The command shows the line; writing the value down is the rest.
        solve: [{ sh: m.cmd }, { sh: `echo ${m.answer} > answer.txt` }],
      }
    },
  }
}

export type Cell = string | number | boolean | null
export interface Table {
  name: string
  /** `name type, name type` */
  columns: string
  rows: Cell[][]
}
const literal = (v: Cell) => (typeof v === 'string' ? `'${v}'` : String(v))
export const createTable = (t: Table) =>
  `CREATE TABLE ${t.name} (${t.columns}); INSERT INTO ${t.name} VALUES ${t.rows
    .map((row) => `(${row.map(literal).join(', ')})`)
    .join(', ')};`
export const shape = (t: Table) =>
  `${t.name}(${t.columns
    // Not at the comma of `numeric(4, 1)`.
    .split(/,(?![^(]*\))/)
    .map((c) => c.trim().split(' ')[0])
    .join(', ')})`

/** One value asked of a table. */
export function sqlAnswer(
  a: About,
  make: (r: Rand) => { text: string; ask: string; table: Table; sql: string; answer: string | number },
): RushTemplate {
  return {
    ...base(a, 'sql', 'sql-select'),
    make(r) {
      const m = make(r)
      return {
        text: `${m.text} 표: ${shape(m.table)}`,
        ask: m.ask,
        hint: `\`psql -c "${m.sql}"\``,
        setup: (c) => runSetup(c, { sql: createTable(m.table) }),
        check: (c) => answerIs(c, m.answer),
        solve: one(`psql -At -c "${m.sql}" > answer.txt`),
      }
    },
  }
}

/** A table put right: `after` is every row, ordered by the first column. */
export function sqlFix(
  a: About,
  make: (r: Rand) => { text: string; table: Table; sql: string; after: Cell[][] },
): RushTemplate {
  return {
    ...base(a, 'sql', 'sql-change'),
    make(r) {
      const m = make(r)
      const text = (v: unknown) => (v === null ? null : String(v))
      return {
        text: `${m.text} 표: ${shape(m.table)}`,
        hint: `\`psql -c "${m.sql}"\``,
        setup: (c) => runSetup(c, { sql: createTable(m.table) }),
        async check(c) {
          const rows = await c.ws.db.query<Record<string, unknown>>(`SELECT * FROM ${m.table.name}`)
          const flat = (all: unknown[][]) => all.map((row) => JSON.stringify(row.map(text))).sort()
          return JSON.stringify(flat(rows.map((x) => Object.values(x)))) === JSON.stringify(flat(m.after))
        },
        solve: one(`psql -c "${m.sql}"`),
      }
    },
  }
}

/** One file left as it should be (the others untouched). */
export function fileFix(
  a: About,
  make: (r: Rand) => {
    text: string
    cmd: string
    hint?: string
    files: Record<string, string>
    file: string
    after: string
  },
): RushTemplate {
  return {
    ...base(a, 'linux', 'term-files'),
    make(r) {
      const m = make(r)
      return {
        text: m.text,
        hint: m.hint ?? `\`${m.cmd}\` 또는 \`code ${m.file}\``,
        files: m.files,
        check: async (c: DailyCtx) => (await readOr(c, m.file))?.trim() === m.after.trim(),
        solve: one(m.cmd),
      }
    },
  }
}
