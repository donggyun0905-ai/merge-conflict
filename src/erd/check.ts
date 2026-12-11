import { parseDbml, pkOf } from './dbml'
import type { ErdModel, ErdRef, ErdTable, ParseError } from './dbml'

/** One finding of `erd check` (and the app's 검사 panel). */
export interface Finding {
  level: 'error' | 'warn'
  line: number
  message: string
}

/** Types that store the same kind of value, so an FK between them is fine. */
const FAMILY: [RegExp, string][] = [
  [/^(small|big)?int(eger|2|4|8)?$|^(small|big)?serial$/i, 'int'],
  [/^(var)?char(acter)?( varying)?(\(\d+\))?$|^text$|^string$/i, 'text'],
  [/^(numeric|decimal)(\(.*\))?$|^real$|^double( precision)?$|^float\d*$/i, 'num'],
  [/^uuid$/i, 'uuid'],
  [/^(timestamp(tz)?|timestamp with(out)? time zone|datetime)$/i, 'time'],
  [/^date$/i, 'date'],
  [/^bool(ean)?$/i, 'bool'],
]
const familyOf = (type: string) => FAMILY.find(([re]) => re.test(type.trim()))?.[1] ?? type.toLowerCase()

/** Types the engine knows (anything else is a warning, unless it is an Enum). */
const KNOWN =
  /^((small|big)?int(eger|2|4|8)?|(small|big)?serial|(var)?char(acter)?( varying)?(\(\d+\))?|text|string|(numeric|decimal)(\([\d,\s]+\))?|real|double( precision)?|float\d*|uuid|timestamp(tz)?|timestamp with(out)? time zone|datetime|date|time|bool(ean)?|json(b)?|bytea|interval)$/i

const tableOf = (m: ErdModel, name: string) => m.tables.find((t) => t.name === name)

/** The columns of the referenced side are its key (or unique): PostgreSQL refuses an FK otherwise. */
function targetIsKey(t: ErdTable, cols: string[]): boolean {
  const pk = pkOf(t)
  const same = (a: string[]) => a.length === cols.length && a.every((c) => cols.includes(c))
  if (same(pk)) return true
  if (cols.length === 1 && t.columns.find((c) => c.name === cols[0])?.unique) return true
  return t.uniques.some(same)
}

const endText = (e: ErdRef['from']) =>
  `${e.table}.${e.columns.length === 1 ? e.columns[0] : `(${e.columns.join(', ')})`}`

/** Problems in a model: errors stop `erd sql` · `erd apply`, warnings are design advice. */
export function checkModel(model: ErdModel, parseErrors: ParseError[] = []): Finding[] {
  const out: Finding[] = parseErrors.map((e) => ({ level: 'error', line: e.line, message: e.message }))
  const enums = new Set(model.enums.map((e) => e.name))

  for (const t of model.tables) {
    if (!t.columns.length) {
      out.push({ level: 'error', line: t.line, message: `${t.name}: 열이 하나도 없어요` })
      continue
    }
    if (!pkOf(t).length)
      out.push({
        level: 'warn',
        line: t.line,
        message: `${t.name}: PK (기본 키) 가 없어요. 줄 하나를 가리킬 열에 [pk] 를 붙여요 (보통 id integer [pk, increment])`,
      })
    for (const c of t.columns) {
      if (!KNOWN.test(c.type.trim()) && !enums.has(c.type))
        out.push({ level: 'warn', line: c.line, message: `${t.name}.${c.name}: 모르는 타입 ${c.type}` })
    }
    for (const col of t.compositePk)
      if (!t.columns.some((c) => c.name === col))
        out.push({ level: 'error', line: t.line, message: `${t.name}: 복합 키의 ${col} 열이 없어요` })
  }

  for (const r of model.refs) {
    const a = tableOf(model, r.from.table)
    const b = tableOf(model, r.to.table)
    const missing = [
      !a && `표 ${r.from.table}`,
      !b && `표 ${r.to.table}`,
      ...(a ? r.from.columns.filter((c) => !a.columns.some((x) => x.name === c)).map((c) => `${a.name}.${c}`) : []),
      ...(b ? r.to.columns.filter((c) => !b.columns.some((x) => x.name === c)).map((c) => `${b.name}.${c}`) : []),
    ].filter(Boolean)
    if (missing.length) {
      out.push({ level: 'error', line: r.line, message: `관계가 없는 것을 가리켜요: ${missing.join(', ')}` })
      continue
    }
    if (r.kind === '<>') {
      out.push({
        level: 'warn',
        line: r.line,
        message: `${r.from.table} 와 ${r.to.table} 는 다대다 (<>) 예요. 관계형 DB 는 다대다를 바로 담지 못해요: 중간 표 (예: ${r.from.table}_${r.to.table}) 를 만들어 1:N 두 개로 풀어요`,
      })
      continue
    }
    if (!targetIsKey(b!, r.to.columns))
      out.push({
        level: 'error',
        line: r.line,
        message: `${endText(r.to)} 는 PK 나 unique 가 아니라서 FK 가 가리킬 수 없어요 (방향이 거꾸로면 > 를 < 로)`,
      })
    r.from.columns.forEach((c, i) => {
      const fa = a!.columns.find((x) => x.name === c)!
      const fb = b!.columns.find((x) => x.name === r.to.columns[i])!
      if (familyOf(fa.type) !== familyOf(fb.type))
        out.push({
          level: 'warn',
          line: r.line,
          message: `${a!.name}.${c} (${fa.type}) 와 ${b!.name}.${fb.name} (${fb.type}) 의 타입이 달라요. FK 는 가리키는 열과 같은 타입이어야 해요`,
        })
    })
  }

  // A `<x>_id` column with no relation, when a table x / xs exists: the line is probably missing.
  for (const t of model.tables) {
    for (const c of t.columns) {
      const m = /^(.+)_id$/.exec(c.name)
      if (!m || c.pk) continue
      const base = m[1]!
      const target = model.tables.find(
        (x) => x !== t && [base, `${base}s`, `${base}es`, base.replace(/y$/, 'ies')].includes(x.name),
      )
      const linked = model.refs.some(
        (r) =>
          (r.from.table === t.name && r.from.columns.includes(c.name)) ||
          (r.to.table === t.name && r.to.columns.includes(c.name)),
      )
      if (target && !linked)
        out.push({
          level: 'warn',
          line: c.line,
          message: `${t.name}.${c.name} 는 ${target.name} 를 가리키는 것 같은데 관계 (Ref) 가 없어요: Ref: ${t.name}.${c.name} > ${target.name}.${pkOf(target)[0] ?? 'id'}`,
        })
    }
  }
  return out.sort((x, y) => x.line - y.line)
}

/** Read and check DBML text in one go. */
export function checkDbml(text: string) {
  const { model, errors } = parseDbml(text)
  return { model, findings: checkModel(model, errors) }
}

/** How the line between two tables reads in words (for the check output and the wiki). */
export function describeRef(model: ErdModel, r: ErdRef): string {
  const child = tableOf(model, r.from.table)
  const many = r.kind === '>' ? 'N' : r.kind === '<>' ? 'N' : '1'
  const required = r.from.columns.every((c) => {
    const col = child?.columns.find((x) => x.name === c)
    return !!col && (col.notNull || col.pk || child!.compositePk.includes(c))
  })
  const kind = r.kind === '<>' ? 'N:M' : `1:${many}`
  return `${r.to.table} ${kind} ${r.from.table} (${endText(r.from)} → ${endText(r.to)}${r.kind === '<>' ? '' : required ? ', 필수' : ', 선택'})`
}
