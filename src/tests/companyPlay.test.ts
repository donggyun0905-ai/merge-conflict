import { describe, expect, it } from 'vitest'
import { commuteCache } from '../data/hard/company/commute'
import { notesSort } from '../data/hard/company/notes'
import { warehouseTransfer } from '../data/hard/company/warehouse'
import { hardCtx, layOutHard, stepHolds } from '../data/hard/run'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/**
 * 인수한 회사 업무를 힌트 없이 직접 풀어 보다 막힌 곳 (2026-12-10). 모범 풀이가 아니라 사람이
 * 먼저 쳐 볼 명령으로 풀려야 해요.
 */
async function laid(m: typeof notesSort) {
  const t = testWorkspace(freshDisk())
  await layOutHard(t.ws, m)
  t.ws.cwd = hardCtx(t.ws, m).dir
  const run = async (line: string) => {
    const from = t.output.length
    await t.shell.run(line)
    return plainText(t.output.slice(from).join(''))
  }
  return { t, run }
}

describe('셸: 폴더 자리에 쓴 패턴', () => {
  it('*/*.md · */ 가 폴더 안까지 펼쳐진다', async () => {
    const { run } = await laid(notesSort)
    await run('mkdir dart jsp')
    await run('mv inbox/*_dart_* dart/')
    await run('mv inbox/*_jsp_* jsp/')
    expect(await run('ls */*.md')).toContain('dart/2026-10-15_dart_layout.md')
    expect(await run('ls */*.md')).toContain('jsp/2026-09-10_jsp_forward.md')
    expect(await run('grep -l TODO */*.md')).toBe(
      'dart/2026-10-16_dart_input.md\ninbox/2026-10-28_python_numpy.md\njsp/2026-09-12_jsp_session.md\n',
    )
    expect(await run('ls -d */')).not.toContain('없습니다')
    expect(await run('cat */2026-10-16_dart_input.md')).toContain('TODO')
    // 맞는 게 없으면 진짜 bash 처럼 친 그대로 넘겨요.
    expect(await run('ls nothing/*.md')).toContain('nothing/*.md')
  })

  it('없는 폴더로 > 하면 bash 처럼 알려 주고 멈추지 않는다', async () => {
    const { run, t } = await laid(notesSort)
    expect(await run('echo hi > nope/x.txt')).toContain('bash: nope/x.txt: 그런 파일이나 디렉터리가 없습니다')
    expect(await t.ws.disk.exists(`${t.ws.cwd}/nope/x.txt`)).toBe(false)
    expect(await run('echo ok')).toBe('ok\n')
  })
})

describe('인수한 회사 업무: 사람이 먼저 쳐 볼 길', () => {
  it('노트 TODO 목록은 grep -rl TODO . (./ 가 붙어도) 로도 된다', async () => {
    const { run, t } = await laid(notesSort)
    await run('mkdir dart jsp python spring')
    for (const s of ['dart', 'jsp', 'python', 'spring']) await run(`mv inbox/*_${s}_* ${s}/`)
    await run('grep -rl TODO . > answers/todo.txt')
    expect(await stepHolds(t.ws, notesSort, 2)).toBe(true)
  })

  it('버스 캐시: answers/ 가 처음부터 있어 바로 > answers/top.txt', async () => {
    const { t } = await laid(commuteCache)
    expect(await t.ws.disk.exists(`${t.ws.cwd}/answers`)).toBe(true)
  })

  it('재고 이동: 에디터에서 들여쓰기를 달리 고쳐도 된다', async () => {
    const { run, t } = await laid(warehouseTransfer)
    const path = `${t.ws.cwd}/src/TransferService.java`
    const text = await t.ws.disk.readText(path)
    await run('git switch -c fix/transfer-tx')
    await t.ws.disk.writeText(
      path,
      text
        .replace('setAutoCommit(true)', 'setAutoCommit(false)')
        .replace(
          '            } catch (SQLException e) {\n',
          '            } catch (SQLException e) {\n\n      conn.rollback();  \n',
        ),
    )
    await run('git add src/TransferService.java')
    await run('git commit -m "fix: 트랜잭션"')
    expect(await stepHolds(t.ws, warehouseTransfer, 0)).toBe(true)
  })

  it('재고 이동: rollback 이 없으면 여전히 아니다', async () => {
    const { run, t } = await laid(warehouseTransfer)
    const path = `${t.ws.cwd}/src/TransferService.java`
    await run('git switch -c fix/transfer-tx')
    await t.ws.disk.writeText(
      path,
      (await t.ws.disk.readText(path)).replace('setAutoCommit(true)', 'setAutoCommit(false)'),
    )
    await run('git add src/TransferService.java')
    await run('git commit -m "fix: 트랜잭션"')
    expect(await stepHolds(t.ws, warehouseTransfer, 0)).toBe(false)
  })
})
