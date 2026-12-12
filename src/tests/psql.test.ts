import { describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { commandTag, formatTable, splitStatements } from '../sql/psql'
import { freshDisk, testWorkspace } from './helpers'

async function term() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  const say = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, say }
}

describe('psql (G-7b)', () => {
  it('표를 psql 처럼 맞춰 찍고 (N rows) 를 붙인다', () => {
    const lines = formatTable(
      {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: '김민준' },
          { id: 10, name: 'b' },
        ],
        affected: 0,
      },
      { expanded: false, timing: false, tuplesOnly: false, unaligned: false },
    )
    expect(lines).toEqual([' id |  name', '----+--------', '  1 | 김민준', ' 10 | b', '(2 rows)', ''])
  })

  it('명령 태그와 문장 나누기', () => {
    expect(commandTag('insert into t values (1)', 1)).toBe('INSERT 0 1')
    expect(commandTag('CREATE UNIQUE INDEX i ON t (a)', 0)).toBe('CREATE INDEX')
    expect(commandTag('create or replace view v as select 1', 0)).toBe('CREATE VIEW')
    expect(commandTag('update t set a = 1', 3)).toBe('UPDATE 3')
    expect(splitStatements("select ';'; select 2; sel")).toEqual({ complete: ["select ';'", 'select 2'], rest: ' sel' })
  })

  it('psql -c 로 한 번 실행하고, 오류면 상태 1', async () => {
    const { say, shell, ws } = await term()
    expect(await say("psql -c 'SELECT count(*) FROM members'")).toContain('120')
    expect(ws.sqlHistory).toContain('SELECT count(*) FROM members')
    expect(await say("psql -At -c 'SELECT id, grade FROM members WHERE id = 10'")).toBe('10|VIP\n')
    expect(await say("psql -c 'SELECT * FROM nope'")).toContain('ERROR:  relation "nope" does not exist')
    await shell.run('echo $?')
    expect(await say('echo $?')).toContain('0')
    expect(await say("psql -c 'SELECT 1' ; psql -c 'SELECT * FROM nope' ; echo $?")).toMatch(/1\n$/)
    expect(await say('psql -d shop -c "SELECT 1"')).toContain('database "shop" does not exist')
  })

  it('대화형: 프롬프트 · 여러 줄 쿼리 · \\dt · \\d · \\x · \\q', async () => {
    const { say, shell, ws } = await term()
    expect(await say('psql')).toContain('Type "help" for help.')
    expect(await shell.prompt()).toBe('postgres=# ')
    expect(await say('\\dt')).toMatch(/List of relations[\s\S]*commute_reports \| table[\s\S]*members[\s\S]*signup_log/)
    const d = await say('\\d members')
    expect(d).toContain('Table "public.members"')
    expect(d).toMatch(/email\s+\| text\s+\|\s+\| not null/)
    expect(d).toContain('"members_pkey" PRIMARY KEY, btree (id)')
    expect(d).toContain('"members_email_key" UNIQUE CONSTRAINT, btree (email)')
    await say('SELECT name')
    expect(await shell.prompt()).toBe('postgres-# ')
    expect(await say('FROM members WHERE id = 1;')).toMatch(/name[\s\S]*\(1 row\)/)
    expect(await say('\\x')).toContain('Expanded display is on.')
    expect(await say('SELECT id, grade FROM members WHERE id = 10;')).toMatch(
      /-\[ RECORD 1 \][-+]*\nid\s+\| 10\ngrade \| VIP/,
    )
    expect(await say('CREATE TABLE t (a int);')).toContain('CREATE TABLE')
    expect(await say('INSERT INTO t VALUES (1), (2);')).toContain('INSERT 0 2')
    expect(await say('\\foo')).toContain('invalid command \\foo')
    // Lines in the session are logged under [psql]; the SQL also as SQL.
    expect(ws.commandLog!.some((c) => c.input === '[psql] \\d members')).toBe(true)
    expect(ws.sqlHistory).toContain('SELECT id, grade FROM members WHERE id = 10')
    await say('\\q')
    expect(await shell.prompt()).toContain('$ ')
  })

  it('psql -f 파일 · 권한이 없으면 막힘', async () => {
    const { say, ws } = await term()
    await ws.disk.writeText(
      `${HOME}/s.sql`,
      'CREATE TABLE s (a int);\nINSERT INTO s\n  VALUES (7);\nSELECT a FROM s;\n',
    )
    const out = await say('psql -f s.sql')
    expect(out).toMatch(/CREATE TABLE\nINSERT 0 1\n a\n---\n 7\n\(1 row\)/)
    ws.dbLocked = () => true
    expect(await say("psql -c 'SELECT 1'")).toContain('permission denied')
  })
})
