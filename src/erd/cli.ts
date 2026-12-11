import { color, displayPath, println, resolvePath } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { checkModel, describeRef } from './check'
import type { Finding } from './check'
import { parseDbml, pkOf, toDbml } from './dbml'
import type { ErdModel } from './dbml'
import { applyBlocker, applyModel, importDb, toSql } from './sql'

export const ERD_HELP = `erd: ERD (DBML) 도구. 바탕화면의 ERD 편집기와 같은 엔진이에요.
  erd show <파일.dbml>              표 · 열 · 관계를 글로 보기
  erd check <파일.dbml>             설계 검사 (PK 없음 · 없는 열을 가리킴 · 타입 다름 · 다대다 · 빠진 관계)
  erd sql <파일.dbml>               PostgreSQL CREATE TABLE 문 만들기 (> 파일.sql 로 저장)
  erd apply [--replace] <파일.dbml> 회사 DB 에 표 만들기 (--replace: 같은 이름 연습 표를 지우고 다시)
  erd import [표...]                회사 DB 의 표로 DBML 만들기 (> 파일.dbml 로 저장)

DBML 한눈에:
  Table orders {
    id integer [pk, increment]
    member_id integer [not null]
  }
  Ref: orders.member_id > members.id    // > 다대일 · < 일대다 · - 일대일 · <> 다대다`

/** `erd check` text: what is in the model, then each finding with its line. */
export function checkReport(model: ErdModel, findings: Finding[]): string[] {
  const out = [`표 ${model.tables.length}개 · 관계 ${model.refs.length}개`]
  for (const r of model.refs) out.push(`  ${describeRef(model, r)}`)
  const errors = findings.filter((f) => f.level === 'error').length
  const warns = findings.length - errors
  for (const f of findings)
    out.push(
      `${f.level === 'error' ? color.red('오류') : color.yellow('경고')} ${f.line ? `${f.line}줄: ` : ''}${f.message}`,
    )
  out.push(
    !findings.length
      ? color.green('문제 없음')
      : `${errors ? color.red(`오류 ${errors}개`) : '오류 0개'} · ${warns ? color.yellow(`경고 ${warns}개`) : '경고 0개'}`,
  )
  return out
}

/** `erd show`: each table as a small box of text, keys marked. */
export function showModel(model: ErdModel): string[] {
  const out: string[] = []
  for (const t of model.tables) {
    const pk = pkOf(t)
    const fk = new Set(
      model.refs.filter((r) => r.kind !== '<>' && r.from.table === t.name).flatMap((r) => r.from.columns),
    )
    out.push(color.bold(t.name))
    for (const c of t.columns) {
      const mark = [pk.includes(c.name) && 'PK', fk.has(c.name) && 'FK'].filter(Boolean).join(',')
      const extra = [c.notNull && !pk.includes(c.name) && 'not null', c.unique && 'unique', c.increment && 'increment']
        .filter(Boolean)
        .join(', ')
      out.push(`  ${mark.padEnd(5)} ${c.name.padEnd(18)} ${c.type}${extra ? color.dim(`  ${extra}`) : ''}`)
    }
    out.push('')
  }
  for (const r of model.refs) out.push(describeRef(model, r))
  return out
}

/** The `erd` command of the game shell. */
export async function runErd(args: string[], io: TermIO, ws: Workspace): Promise<number> {
  const [sub, ...rest] = args
  if (!sub || sub === 'help' || sub === '--help' || sub === '-h') {
    println(io, ERD_HELP)
    return 0
  }

  if (sub === 'import') {
    const model = await importDb(ws.db, rest)
    if (!model.tables.length) {
      println(io, color.red(rest.length ? `erd: 그런 표가 없어요: ${rest.join(' ')}` : 'erd: 표가 없어요'))
      return 1
    }
    println(io, `// 회사 DB 에서 가져옴 (erd import${rest.length ? ' ' + rest.join(' ') : ''})`)
    println(io, toDbml(model).replace(/\n$/, ''))
    return 0
  }

  const replace = rest.includes('--replace')
  const file = rest.find((a) => !a.startsWith('-'))
  if (!['show', 'check', 'sql', 'apply'].includes(sub)) {
    println(io, `erd: 모르는 명령 ${sub} (erd help)`)
    return 1
  }
  if (!file) {
    println(io, `사용법: erd ${sub}${sub === 'apply' ? ' [--replace]' : ''} <파일.dbml>`)
    return 1
  }
  const path = resolvePath(file, ws.cwd)
  if (!(await ws.disk.exists(path)) || (await ws.disk.isDir(path))) {
    println(io, `erd: ${file}: 그런 파일이 없습니다`)
    return 1
  }
  const { model, errors } = parseDbml(await ws.disk.readText(path))
  const findings = checkModel(model, errors)
  const blocking = findings.filter((f) => f.level === 'error')

  if (sub === 'show') {
    for (const l of showModel(model)) println(io, l)
    for (const e of blocking) println(io, color.red(`오류 ${e.line}줄: ${e.message}`))
    return blocking.length ? 1 : 0
  }
  if (sub === 'check') {
    for (const l of checkReport(model, findings)) println(io, l)
    return blocking.length ? 1 : 0
  }
  if (blocking.length) {
    println(io, color.red(`erd: 오류가 있어서 SQL 을 만들지 않았어요. erd check ${displayPath(path)} 로 확인하세요`))
    for (const e of blocking) println(io, color.red(`  ${e.line}줄: ${e.message}`))
    return 1
  }
  if (sub === 'sql') {
    println(io, toSql(model).replace(/\n$/, ''))
    return 0
  }
  // apply
  const why = await applyBlocker(ws.db, model, replace)
  if (why) {
    println(io, color.red(`erd: ${why}`))
    return 1
  }
  await ws.beforeSql?.().catch((e) => console.error(e))
  try {
    await applyModel(ws.db, model, replace)
  } catch (e) {
    println(io, color.red(`ERROR: ${e instanceof Error ? e.message : String(e)}`))
    return 1
  } finally {
    await ws.afterSql?.().catch((e) => console.error(e))
  }
  const fks = model.refs.filter((r) => r.kind !== '<>').length
  println(
    io,
    `CREATE TABLE ${model.tables.length}개 · FOREIGN KEY ${fks}개${replace ? ' (예전 연습 표는 지우고 다시)' : ''}`,
  )
  for (const t of model.tables) println(io, color.dim(`  ${t.name}`))
  return 0
}
