/**
 * 힌트만 보고 풀기 검사의 실행기. Skipped in ordinary test runs; `npm run audit:hints` sets
 * HINT_AUDIT=1 and writes the table to HINT_AUDIT_OUT (default /tmp/hint-audit.tsv).
 * HINT_AUDIT_IDS=a,b limits it to some missions; HINT_AUDIT_DEBUG=1 prints the commands and output.
 */
import { writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { missions } from '../missions'
import { runSql } from '../sql/console'
import { freshDisk, testWorkspace } from '../tests/helpers'
import { CMD, SESSION, SQL, classify, codes, isHole, sqlRunner, startDir, toldDuckdb } from './hints'

const env = process.env

describe.skipIf(!env.HINT_AUDIT)('힌트만 보고 풀기', () => {
  it('모든 업무', { timeout: 3 * 3_600_000 }, async () => {
    const only = env.HINT_AUDIT_IDS?.split(',')
    const rows: string[] = []
    let ok = 0
    const picked = missions.filter((m) => !only || only.includes(m.id))
    for (const def of picked) {
      const disk = freshDisk()
      await def.setup(disk)
      const { ws, shell, output } = testWorkspace(disk)
      const dir = startDir(def)
      if (dir && (await disk.exists(dir.replace('~', '/home/intern')))) await shell.run(`cd ${dir}`)
      else if (await disk.exists('/home/intern/commute-app')) await shell.run('cd ~/commute-app')
      await def.setupDb?.(ws.db)
      const runner = sqlRunner(def)
      const seen: string[] = []
      let blocked = ''
      try {
        for (const [i, step] of def.steps.entries()) {
          seen.push(step.hint)
          if (await step.check(ws)) continue
          const run = codes(step.hint).filter((c) => CMD.test(c) || SQL.test(c))
          let inSession = false
          let unplaced = false
          for (const c of run) {
            if (isHole(c)) continue
            if (SQL.test(c) && !inSession) {
              if (runner === 'duckdb') {
                if (!toldDuckdb(seen)) unplaced = true
                await shell.run(`duckdb -c "${c.replace(/"/g, '\\"')}"`)
              } else await runSql(ws, c)
            } else {
              output.length = 0
              await shell.run(c)
              if (env.HINT_AUDIT_DEBUG) process.stderr.write(`$ ${c}\n${output.join('').slice(-600)}\n`)
              if (SESSION.test(c)) inSession = true
            }
          }
          if (inSession) await shell.run('exit')
          if (!unplaced && (await step.check(ws))) continue
          const why = unplaced ? 'sql-where' : classify(step.hint, run)
          blocked = `${i}\t${step.id}\t${why}\t${step.label}\t${step.hint.replace(/\s+/g, ' ').slice(0, 220)}`
          break
        }
      } catch (e) {
        blocked = `?\t?\terror\t${String(e).slice(0, 120)}`
      }
      if (!blocked) ok++
      rows.push(`${def.id}\t${def.steps.length}\t${blocked || 'OK'}`)
    }
    writeFileSync(env.HINT_AUDIT_OUT || '/tmp/hint-audit.tsv', rows.join('\n') + '\n')
    console.log(`힌트만으로 끝까지: ${ok}/${picked.length}`)
  })
})
