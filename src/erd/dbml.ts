/**
 * ERD 엔진: the DBML text format of dbdiagram.io (a subset), read into a model the ERD app draws,
 * the `erd` command checks, and both turn into PostgreSQL DDL. Plain functions, no browser APIs,
 * so the terminal, the app and the tests share them.
 *
 * Supported: `Table name { col type [pk, increment, unique, not null, null, default: x, note: '…',
 * ref: > t.c] }`, `indexes { (a, b) [pk] · col [unique] }` inside a table, `Ref [name]: a.b > c.d
 * [delete: cascade]` (also `<`, `-`, `<>` and `a.(x, y)`), `Ref name { … }`, `Enum name { … }`,
 * `Note` lines, `Project` / `TableGroup` blocks (ignored), `//` and block comments.
 */

export interface ErdColumn {
  name: string
  type: string
  pk: boolean
  increment: boolean
  unique: boolean
  notNull: boolean
  default?: string
  note?: string
  /** Line in the source (1-based). */
  line: number
}

export interface ErdTable {
  name: string
  columns: ErdColumn[]
  /** A composite key from `indexes { (a, b) [pk] }`. */
  compositePk: string[]
  /** Composite unique sets from `indexes { (a, b) [unique] }`. */
  uniques: string[][]
  note?: string
  line: number
}

/** `>`: many-to-one (from is the many side), `-`: one-to-one, `<>`: many-to-many. `<` is turned into `>`. */
export type RefKind = '>' | '-' | '<>'

export interface ErdRef {
  name?: string
  from: { table: string; columns: string[] }
  to: { table: string; columns: string[] }
  kind: RefKind
  onDelete?: string
  onUpdate?: string
  line: number
}

export interface ErdEnum {
  name: string
  values: string[]
  line: number
}

export interface ErdModel {
  tables: ErdTable[]
  refs: ErdRef[]
  enums: ErdEnum[]
}

export interface ParseError {
  line: number
  message: string
}

export interface ParseResult {
  model: ErdModel
  errors: ParseError[]
}

/** Strip comments, keeping line numbers (block comments become blank lines). */
function stripComments(text: string): string[] {
  const out: string[] = []
  let inBlock = false
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    let line = ''
    let quote: string | null = null
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i]!
      if (inBlock) {
        if (ch === '*' && raw[i + 1] === '/') {
          inBlock = false
          i++
        }
        continue
      }
      if (quote) {
        line += ch
        if (ch === quote) quote = null
        continue
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        quote = ch
        line += ch
        continue
      }
      if (ch === '/' && raw[i + 1] === '/') break
      if (ch === '/' && raw[i + 1] === '*') {
        inBlock = true
        i++
        continue
      }
      line += ch
    }
    out.push(line)
  }
  return out
}

const unquote = (s: string) => s.trim().replace(/^(['"`])([\s\S]*)\1$/, '$2')

/** Split on commas that are not inside quotes or parentheses. */
function splitTop(s: string, sep = ','): string[] {
  const parts: string[] = []
  let depth = 0
  let quote: string | null = null
  let cur = ''
  for (const ch of s) {
    if (quote) {
      if (ch === quote) quote = null
      cur += ch
    } else if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch
      cur += ch
    } else if (ch === '(' || ch === '[') {
      depth++
      cur += ch
    } else if (ch === ')' || ch === ']') {
      depth--
      cur += ch
    } else if (ch === sep && depth === 0) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) parts.push(cur)
  return parts.map((p) => p.trim()).filter(Boolean)
}

/** `name type [settings]` → its three parts (names and types may be quoted; types may have `(10, 2)`). */
function splitColumn(line: string): { name: string; type: string; settings: string | null } | null {
  const m = /^("[^"]+"|`[^`]+`|[\p{L}\w$]+)\s+(.+)$/u.exec(line.trim())
  if (!m) return null
  let rest = m[2]!.trim()
  let settings: string | null = null
  const open = rest.lastIndexOf('[')
  if (rest.endsWith(']') && open >= 0) {
    settings = rest.slice(open + 1, -1)
    rest = rest.slice(0, open).trim()
  }
  if (!rest) return null
  return { name: unquote(m[1]!), type: unquote(rest), settings }
}

/** `a.b`, `a.(b, c)` or `schema.a.b` → table + columns. */
function endpoint(s: string): { table: string; columns: string[] } | null {
  const t = s.trim()
  const multi = /^(.+)\.\(([^)]*)\)$/.exec(t)
  if (multi) {
    return { table: unquote(multi[1]!), columns: splitTop(multi[2]!).map(unquote) }
  }
  const at = t.lastIndexOf('.')
  if (at <= 0) return null
  const table = unquote(t.slice(0, at))
  const col = unquote(t.slice(at + 1))
  if (!table || !col) return null
  return { table, columns: [col] }
}

const REL = /\s(<>|<|>|-)\s/

/** `a.b > c.d [delete: cascade]` → a ref (with `<` turned around). */
function parseRefBody(body: string, line: number, name?: string): ErdRef | ParseError {
  let text = body.trim()
  let settings = ''
  const open = text.lastIndexOf('[')
  if (text.endsWith(']') && open >= 0) {
    settings = text.slice(open + 1, -1)
    text = text.slice(0, open).trim()
  }
  const spaced = ` ${text} `.replace(/\s*(<>|<|>)\s*/, ' $1 ')
  const m = REL.exec(spaced)
  if (!m) return { line, message: '관계 모양을 모르겠어요: `Ref: 표.열 > 표.열` (>, <, -, <>)' }
  const [left, right] = [spaced.slice(0, m.index), spaced.slice(m.index + m[0].length)]
  const a = endpoint(left)
  const b = endpoint(right)
  if (!a || !b) return { line, message: '관계의 양쪽은 `표.열` 모양이에요' }
  if (a.columns.length !== b.columns.length) return { line, message: '관계 양쪽의 열 수가 달라요' }
  let kind = m[1] as '<>' | '<' | '>' | '-'
  let [from, to] = [a, b]
  if (kind === '<') {
    ;[from, to] = [b, a]
    kind = '>'
  }
  const ref: ErdRef = { from, to, kind, line }
  if (name) ref.name = name
  for (const s of splitTop(settings)) {
    const [k, ...v] = s.split(':')
    const key = k!.trim().toLowerCase()
    const value = v.join(':').trim().toLowerCase()
    if (key === 'delete') ref.onDelete = value
    else if (key === 'update') ref.onUpdate = value
  }
  return ref
}

/** Read DBML. Never throws: problems come back in `errors` with their line. */
export function parseDbml(text: string): ParseResult {
  const lines = stripComments(text)
  const model: ErdModel = { tables: [], refs: [], enums: [] }
  const errors: ParseError[] = []
  type Block =
    | { kind: 'table'; table: ErdTable; inIndexes: boolean; inNote: boolean }
    | { kind: 'enum'; e: ErdEnum }
    | { kind: 'ref'; name?: string }
    | { kind: 'skip'; depth: number }
  let block: Block | null = null
  let multiNote = false

  for (let i = 0; i < lines.length; i++) {
    const n = i + 1
    const line = lines[i]!.trim()
    if (!line) continue
    // A multi-line note ('''…''') is skipped until it closes.
    if (multiNote) {
      if (line.includes("'''")) multiNote = false
      continue
    }
    if (/'''/.test(line) && (line.match(/'''/g) ?? []).length === 1) {
      multiNote = true
      continue
    }

    if (!block) {
      const table = /^Table\s+("[^"]+"|`[^`]+`|[\p{L}\w$.]+)(?:\s+as\s+\S+)?\s*(?:\[[^\]]*\])?\s*\{\s*$/iu.exec(line)
      if (table) {
        const name = unquote(table[1]!)
        const t: ErdTable = { name, columns: [], compositePk: [], uniques: [], line: n }
        if (model.tables.some((x) => x.name === name)) errors.push({ line: n, message: `표 ${name} 이 두 번 있어요` })
        model.tables.push(t)
        block = { kind: 'table', table: t, inIndexes: false, inNote: false }
        continue
      }
      const en = /^Enum\s+("[^"]+"|[\p{L}\w$.]+)\s*\{\s*$/iu.exec(line)
      if (en) {
        const e: ErdEnum = { name: unquote(en[1]!), values: [], line: n }
        model.enums.push(e)
        block = { kind: 'enum', e }
        continue
      }
      const refBlock = /^Ref(?:\s+([\p{L}\w$]+))?\s*\{\s*$/iu.exec(line)
      if (refBlock) {
        block = { kind: 'ref', ...(refBlock[1] ? { name: refBlock[1] } : {}) }
        continue
      }
      const ref = /^Ref(?:\s+([\p{L}\w$]+))?\s*:\s*(.+)$/iu.exec(line)
      if (ref) {
        const r = parseRefBody(ref[2]!, n, ref[1])
        if ('message' in r) errors.push(r)
        else model.refs.push(r)
        continue
      }
      if (/^(Project|TableGroup|Note|TablePartial)\b.*\{\s*$/i.test(line)) {
        block = { kind: 'skip', depth: 1 }
        continue
      }
      if (/^Note\s*:/i.test(line)) continue
      errors.push({
        line: n,
        message: /^table\b/i.test(line)
          ? '표는 `Table 이름 {` 처럼 여는 괄호까지 한 줄에 써요'
          : `모르는 줄이에요: ${line.slice(0, 40)} (Table · Ref · Enum 으로 시작해요)`,
      })
      continue
    }

    if (block.kind === 'skip') {
      if (line.endsWith('{')) block.depth++
      if (line.startsWith('}')) block.depth--
      if (block.depth === 0) block = null
      continue
    }

    if (block.kind === 'enum') {
      if (line.startsWith('}')) {
        block = null
        continue
      }
      block.e.values.push(unquote(line.replace(/\[[^\]]*\]$/, '').trim()))
      continue
    }

    if (block.kind === 'ref') {
      if (line.startsWith('}')) {
        block = null
        continue
      }
      const r = parseRefBody(line, n, block.name)
      if ('message' in r) errors.push(r)
      else model.refs.push(r)
      continue
    }

    // Inside a table.
    const t = block.table
    if (block.inNote) {
      if (line.startsWith('}')) block.inNote = false
      continue
    }
    if (block.inIndexes) {
      if (line.startsWith('}')) {
        block.inIndexes = false
        continue
      }
      const im = /^(\([^)]*\)|"[^"]+"|[\p{L}\w$]+)\s*(?:\[([^\]]*)\])?$/u.exec(line)
      if (!im) {
        errors.push({ line: n, message: `${t.name} 의 인덱스 줄을 모르겠어요` })
        continue
      }
      const cols = im[1]!.startsWith('(') ? splitTop(im[1]!.slice(1, -1)).map(unquote) : [unquote(im[1]!)]
      const settings = splitTop(im[2] ?? '').map((s) => s.toLowerCase())
      if (settings.includes('pk')) {
        if (cols.length === 1) {
          const c = t.columns.find((x) => x.name === cols[0])
          if (c) c.pk = true
          else t.compositePk = cols
        } else t.compositePk = cols
      } else if (settings.includes('unique')) {
        if (cols.length === 1) {
          const c = t.columns.find((x) => x.name === cols[0])
          if (c) c.unique = true
        } else t.uniques.push(cols)
      }
      continue
    }
    if (line.startsWith('}')) {
      block = null
      continue
    }
    if (/^indexes\s*\{$/i.test(line)) {
      block.inIndexes = true
      continue
    }
    if (/^Note\s*\{$/i.test(line)) {
      block.inNote = true
      continue
    }
    const note = /^Note\s*:\s*(.+)$/i.exec(line)
    if (note) {
      t.note = unquote(note[1]!)
      continue
    }
    const col = splitColumn(line)
    if (!col) {
      errors.push({ line: n, message: `${t.name} 의 열은 \`이름 타입 [설정]\` 모양이에요` })
      continue
    }
    const c: ErdColumn = {
      name: col.name,
      type: col.type,
      pk: false,
      increment: false,
      unique: false,
      notNull: false,
      line: n,
    }
    if (t.columns.some((x) => x.name === c.name))
      errors.push({ line: n, message: `${t.name} 에 ${c.name} 열이 두 번 있어요` })
    for (const s of splitTop(col.settings ?? '')) {
      const low = s.toLowerCase()
      if (low === 'pk' || low === 'primary key') c.pk = true
      else if (low === 'increment') c.increment = true
      else if (low === 'unique') c.unique = true
      else if (low === 'not null') c.notNull = true
      else if (low === 'null') c.notNull = false
      else if (low.startsWith('default:')) c.default = s.slice(s.indexOf(':') + 1).trim()
      else if (low.startsWith('note:')) c.note = unquote(s.slice(s.indexOf(':') + 1))
      else if (low.startsWith('ref:')) {
        const body = s.slice(s.indexOf(':') + 1).trim()
        const m = /^(<>|<|>|-)\s*(.+)$/.exec(body)
        if (!m) {
          errors.push({ line: n, message: '열 안의 관계는 `[ref: > 표.열]` 모양이에요' })
          continue
        }
        const r = parseRefBody(`${t.name}.${c.name} ${m[1]} ${m[2]}`, n)
        if ('message' in r) errors.push(r)
        else model.refs.push(r)
      } else errors.push({ line: n, message: `모르는 설정이에요: ${s}` })
    }
    t.columns.push(c)
  }
  if (block && block.kind !== 'skip') errors.push({ line: lines.length, message: '닫는 } 가 없어요' })
  return { model, errors }
}

/** The key columns of a table (single `pk` columns, or the composite key). */
export function pkOf(t: ErdTable): string[] {
  const single = t.columns.filter((c) => c.pk).map((c) => c.name)
  return single.length ? single : t.compositePk
}

const BARE = /^[\p{L}_][\p{L}\w$]*$/u
const nameOut = (s: string) => (BARE.test(s) ? s : `"${s}"`)

/** Write a model back as tidy DBML (used by the app's form editing). */
export function toDbml(model: ErdModel): string {
  const out: string[] = []
  for (const e of model.enums) {
    out.push(`Enum ${nameOut(e.name)} {`, ...e.values.map((v) => `  ${BARE.test(v) ? v : `"${v}"`}`), '}', '')
  }
  for (const t of model.tables) {
    out.push(`Table ${nameOut(t.name)} {`)
    for (const c of t.columns) {
      const s: string[] = []
      if (c.pk) s.push('pk')
      if (c.increment) s.push('increment')
      if (c.unique) s.push('unique')
      if (c.notNull && !c.pk) s.push('not null')
      if (c.default !== undefined) s.push(`default: ${c.default}`)
      if (c.note) s.push(`note: '${c.note.replace(/'/g, "\\'")}'`)
      const type = /\s/.test(c.type) && !/\(/.test(c.type) ? `"${c.type}"` : c.type
      out.push(`  ${nameOut(c.name)} ${type}${s.length ? ` [${s.join(', ')}]` : ''}`)
    }
    if (t.compositePk.length || t.uniques.length) {
      out.push('', '  indexes {')
      if (t.compositePk.length) out.push(`    (${t.compositePk.join(', ')}) [pk]`)
      for (const u of t.uniques) out.push(`    (${u.join(', ')}) [unique]`)
      out.push('  }')
    }
    if (t.note) out.push(`  Note: '${t.note.replace(/'/g, "\\'")}'`)
    out.push('}', '')
  }
  for (const r of model.refs) {
    const side = (e: ErdRef['from']) =>
      e.columns.length === 1
        ? `${nameOut(e.table)}.${nameOut(e.columns[0]!)}`
        : `${nameOut(e.table)}.(${e.columns.join(', ')})`
    const set = [r.onDelete && `delete: ${r.onDelete}`, r.onUpdate && `update: ${r.onUpdate}`].filter(Boolean)
    out.push(
      `Ref${r.name ? ` ${r.name}` : ''}: ${side(r.from)} ${r.kind} ${side(r.to)}${set.length ? ` [${set.join(', ')}]` : ''}`,
    )
  }
  return out.join('\n').replace(/\n+$/, '') + '\n'
}
