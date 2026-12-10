import { describe, expect, it } from 'vitest'
import { commuteCache } from '../data/hard/company/commute'
import { notesSort } from '../data/hard/company/notes'
import { jejariSeat } from '../data/hard/company/jejari'
import { warehouseFefo, warehouseTransfer } from '../data/hard/company/warehouse'
import { companyMissions, hardMissions } from '../data/hard'
import { hardCtx, layOutHard, stepHolds } from '../data/hard/run'
import { runSql } from '../sql/console'
import { cell } from '../sql/format'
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

describe('좌석 · 우유: 막히면 보기 대로 풀린다 (정답 기준은 그대로)', () => {
  it('팁은 회사 업무에만 있고, 좌석 · 우유는 단계마다 있다', () => {
    for (const m of hardMissions) for (const st of m.steps) expect(st.tip, m.id).toBeUndefined()
    for (const m of [jejariSeat, warehouseFefo]) for (const st of m.steps) expect(st.tip, st.label).toBeTruthy()
    expect(companyMissions).toContain(jejariSeat)
  })

  it('좌석: 그냥 UNIQUE 는 만들어지지 않고, 팁의 부분 인덱스는 된다', async () => {
    const { t } = await laid(jejariSeat)
    const sql = async (q: string) => (await runSql(t.ws, q)).error
    expect(
      await sql(
        "UPDATE hard_bookings b SET status = 'cancelled' WHERE EXISTS (SELECT 1 FROM hard_bookings o WHERE o.run_id = b.run_id AND o.seat_no = b.seat_no AND o.id < b.id)",
      ),
    ).toBeNull()
    expect(await stepHolds(t.ws, jejariSeat, 0)).toBe(true)
    expect(await sql('CREATE UNIQUE INDEX plain_seat ON hard_bookings (run_id, seat_no)')).toBeTruthy()
    expect(await stepHolds(t.ws, jejariSeat, 1)).toBe(false)
    expect(
      await sql("CREATE UNIQUE INDEX seat_once ON hard_bookings (run_id, seat_no) WHERE status = 'confirmed'"),
    ).toBeNull()
    expect(await stepHolds(t.ws, jejariSeat, 1)).toBe(true)
    // 팁대로 status 조건을 WHERE 에 두면 빈 좌석이 빠져서 틀려요.
    await sql(
      "CREATE VIEW hard_seats_left AS SELECT s.run_id, count(*) - count(b.id) AS seats_left FROM hard_seats s LEFT JOIN hard_bookings b ON b.run_id = s.run_id AND b.seat_no = s.seat_no WHERE b.status = 'confirmed' GROUP BY s.run_id",
    )
    expect(await stepHolds(t.ws, jejariSeat, 2)).toBe(false)
    await sql('DROP VIEW hard_seats_left')
    await sql(
      "CREATE VIEW hard_seats_left AS SELECT s.run_id, count(*) - count(b.id) AS seats_left FROM hard_seats s LEFT JOIN hard_bookings b ON b.run_id = s.run_id AND b.seat_no = s.seat_no AND b.status = 'confirmed' GROUP BY s.run_id",
    )
    expect(await stepHolds(t.ws, jejariSeat, 2)).toBe(true)
  }, 60_000)

  it('우유: 날짜가 날짜로 보이고, 팁의 창 함수로 출고 순서가 맞는다', async () => {
    const { t } = await laid(warehouseFefo)
    const shown = await runSql(t.ws, 'SELECT expires_at FROM hard_lots ORDER BY lot_id LIMIT 1')
    const v = cell(shown.results.at(-1)!.rows[0]!.expires_at)
    expect(v).toMatch(/^2026-0[45]-\d\d$/)
    for (const q of [
      "ALTER TABLE hard_lots ADD COLUMN status TEXT NOT NULL DEFAULT 'ok'",
      "UPDATE hard_lots SET status = 'expired' WHERE expires_at < '2026-05-01'",
      'UPDATE hard_lots SET qty = 0 WHERE qty < 0',
      'ALTER TABLE hard_lots ADD CHECK (qty >= 0)',
    ])
      expect((await runSql(t.ws, q)).error, q).toBeNull()
    expect(await stepHolds(t.ws, warehouseFefo, 1)).toBe(true)
    // 번호를 품목마다 다시 세지 않으면 (PARTITION BY 없이) 틀려요.
    await runSql(
      t.ws,
      "CREATE VIEW hard_pick_order AS SELECT item_code, row_number() OVER (ORDER BY expires_at, received_at, lot_id) AS pick_no, lot_id, qty FROM hard_lots WHERE status = 'ok' AND qty > 0",
    )
    expect(await stepHolds(t.ws, warehouseFefo, 2)).toBe(false)
    await runSql(t.ws, 'DROP VIEW hard_pick_order')
    await runSql(
      t.ws,
      "CREATE VIEW hard_pick_order AS SELECT item_code, row_number() OVER (PARTITION BY item_code ORDER BY expires_at, received_at, lot_id) AS pick_no, lot_id, qty FROM hard_lots WHERE status = 'ok' AND qty > 0",
    )
    expect(await stepHolds(t.ws, warehouseFefo, 2)).toBe(true)
  }, 60_000)
})
