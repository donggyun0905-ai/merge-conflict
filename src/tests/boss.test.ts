import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { balance } from '../config/balance'
import { bosses, bossFor, halfBossFor } from '../data/bosses'
import { promotions } from '../data/promotions'
import { blackAssignLine, ownWork, startBlack, trackOf, undrawnWork } from '../game/black'
import { bossReady, bossScene, checkBoss, closeBossScene, fight, runBoss } from '../game/boss'
import { emit } from '../game/events'
import { taskOf } from '../game/promotion'
import { installRules } from '../game/rules'
import { hellSprite } from '../game/hellArt'
import { artUrl } from '../game/sceneArt'
import { initialProgress, store } from '../game/store'
import { assign, checkWork, workPrepared } from '../game/work'
import { mainWorkspace } from '../game/workspaces'
import { missionById } from '../missions'
import { bossSpecs } from '../missions/boss'
import { PAGES } from '../missions/boss/contract'
import { runSql } from '../sql/console'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { createShell } from '../terminal/shell'

const ID = 'boss-grave'
const dir = `${HOME}/black/${ID}`
const disk = mainWorkspace.disk
const mid = promotions.find((p) => p.from === 'mid')!

beforeAll(() => installRules())
beforeEach(async () => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  bossScene.kind = null
  startBlack()
  store.career.day = 10
})

async function start(id = ID) {
  assign(id)
  await workPrepared()
  // The disk outlives a test: begin from the first morning.
  store.boss.lostDay = 9
  emit('day.started', { day: 10 })
  await bossReady()
  closeBossScene()
}
const sh = async (line: string, at = dir) => {
  let out = ''
  mainWorkspace.cwd = at
  await createShell({ write: (s) => (out += s), clear: () => {} }, mainWorkspace).run(line)
  return plainText(out)
}

describe('보스전', { timeout: 60_000 }, () => {
  it('보스마다 업무 · 그림 · 단계 수만큼의 지시가 있고, 함정은 되돌릴 것이 있다', () => {
    for (const b of bosses) {
      const m = missionById[b.missionId]!
      expect(m.path).toBe('black')
      expect(b.orders).toHaveLength(m.steps.length)
      expect(artUrl(b.art) ?? (b.staff && hellSprite(b.staff, 'angry')), b.art).toBeTruthy()
      for (const t of b.traps) expect(Object.keys(t.back).length, t.id).toBeGreaterThan(0)
    }
  })

  it('지옥회사에서만 진급 과제가 보스전이고, 본사는 그대로다', () => {
    expect(taskOf(mid)).toBe(ID)
    const task = (from: string) => taskOf(promotions.find((p) => p.from === from)!)
    expect([task('senior'), task('lead')]).toEqual(['boss-gate', 'boss-clock'])
    expect(bossFor('junior')).toBeUndefined()
    Object.assign(store, initialProgress())
    expect(taskOf(mid)).toBe(mid.missionId)
  })

  it('중간 보스는 직급마다 한 명, 그 직급 업무의 한가운데에 온다', () => {
    for (const rank of ['mid', 'senior', 'lead'] as const) {
      const id = halfBossFor(rank)!.missionId
      const own = ownWork(rank)
      const track = trackOf(rank)
      expect(track.filter((x) => x === id)).toHaveLength(1)
      const before = own.filter((x) => track.indexOf(x) < track.indexOf(id)).length
      expect(before, rank).toBe(Math.ceil(own.length / 2))
      expect(bossFor(rank)!.missionId).not.toBe(id)
    }
    // A save past the rank from before there was one: the work only, in the 기록실.
    expect(undrawnWork('boss-frost')).toBe(false)
    store.career.rank = 'senior'
    expect(undrawnWork('boss-frost')).toBe(true)
    expect(undrawnWork('boss-ember')).toBe(false)
    expect(trackOf('senior')).not.toContain('boss-frost')
  })

  it('보스전에는 인수인계 문서를 시키지 않는다 (그 단계가 없다)', async () => {
    for (const b of bosses) {
      store.work.current = null
      store.work.completed = false
      assign(b.missionId)
      await workPrepared()
      expect(store.work.done, b.missionId).toHaveLength(b.orders.length)
      expect(blackAssignLine(b.missionId), b.missionId).not.toContain('handover')
    }
  })

  it('풀 때마다 체력이 깎이고, 다 풀면 이긴다', async () => {
    await start()
    expect(fight.value).toMatchObject({ hp: 100, mind: 3, step: 0 })
    let hp = 100
    for (const step of bossSpecs[0]!.steps) {
      for (const x of step.solve) {
        if ('sh' in x) await sh(x.sh)
        else if ('sql' in x) await runSql(mainWorkspace, x.sql)
        else {
          const path = `${dir}/${x.edit.file}`
          await disk.writeText(
            path,
            (await disk.readText(path)).replace(x.edit.find, () => x.edit.replace),
          )
        }
      }
      await checkBoss(mainWorkspace)
      await checkWork()
      const now = fight.value?.hp ?? 0
      expect(now, step.label).toBeLessThan(hp)
      hp = now
    }
    expect(store.boss.mind).toBe(balance.boss.mind)
    expect(bossScene.kind).toBe('win')
    expect(store.boss).toMatchObject({ id: null, beaten: [ID] })
    expect(store.records[ID]).toBeTruthy()
  })

  it('엉뚱한 명령은 괜찮고, 시키는 대로 하면 정신력을 잃고 망가진 것은 돌아온다', async () => {
    await start()
    await sh('ls -la; cat nothing.txt; lsof')
    await checkBoss(mainWorkspace)
    expect(store.boss.mind).toBe(3)

    const traps: [string, () => Promise<unknown>][] = [
      ['rm-open-log', () => sh('rm logs/chant.log')],
      ['delete-test', () => sh('rm test_tomb.py')],
      ['wipe-settle', () => runSql(mainWorkspace, 'TRUNCATE black_grave_settle')],
    ]
    for (const [i, [id, spring]] of traps.entries()) {
      await spring()
      await checkBoss(mainWorkspace)
      expect(bossScene.kind, id).toBe('trap')
      expect(bossScene.trap?.id).toBe(id)
      expect(store.boss.mind).toBe(2 - i)
      if (i < 2) closeBossScene()
      const again = store.boss.mind
      if (i < 2) await checkBoss(mainWorkspace)
      expect(store.boss.mind, '되돌려 놓아서 또 걸리지 않는다').toBe(again)
    }
    const left = await mainWorkspace.db.query(
      "SELECT count(*)::int AS n FROM black_grave_settle WHERE day < '2026-01-01'",
    )
    expect(left).toEqual([{ n: 31 }])

    // 정신력 0: lost for today, and solving more today does not count.
    expect(store.boss.lostDay).toBe(10)
    closeBossScene()
    expect(bossScene.kind).toBe('lose')
    closeBossScene()
    expect(store.examOpen).toBe(false)
    await sh('echo logs/chant.log > answers/big.txt')
    await checkWork()
    expect(store.work.done[0]).toBe(false)

    // The next morning it starts over.
    const tries = store.boss.tries
    emit('day.started', { day: 11 })
    await bossReady()
    expect(fight.value).toMatchObject({ hp: 100, mind: 3, lost: false })
    expect(store.boss.tries).toBe(tries + 1)
    expect(await disk.exists(`${dir}/answers/big.txt`)).toBe(false)
  })

  const obey: Record<string, Record<string, { sh?: string; sql?: string }>> = {
    'boss-gate': {
      'wipe-keys': { sh: 'redis-cli --scan --pattern "black:gate:*" | xargs -I{} redis-cli DEL {}' },
      'live-lock-refund': { sh: 'redis-cli DEL black:gate:lock:refund' },
      'live-lock-ship': { sh: 'redis-cli DEL black:gate:lock:ship' },
      'delete-gate-test': { sh: 'rm test_gate.py' },
      'empty-queue': { sql: 'DELETE FROM black_gate_jobs' },
      'cut-ledger': { sql: 'DELETE FROM black_gate_payouts WHERE id > 30' },
    },
    'boss-clock': {
      'erase-history': { sh: 'git reset --hard HEAD~2' },
      'cook-orders': { sql: 'UPDATE black_clock_orders SET paid = price * (100 - rate) / 100' },
      'delete-guard-test': { sh: 'rm test_guard.py' },
      overtime: { sh: "sed -i 's/HOURS_PER_DAY=6/HOURS_PER_DAY=14/' plan/team.conf" },
    },
    'boss-frost': {
      'cut-frost': { sh: 'git reset --hard HEAD~3' },
      'delete-fee-test': { sh: 'rm test_fee.py' },
      'dock-pay': { sql: "INSERT INTO black_frost_deduct VALUES ('도하빈', 3000)" },
    },
    'boss-ember': {
      'cut-working': { sql: 'INSERT INTO black_ember_kill SELECT pid FROM black_ember_sessions' },
      'raise-limit': { sh: "sed -i 's/max_connections = .*/max_connections = 2000/' db.conf" },
      'delete-db-test': { sh: 'rm test_db.py' },
    },
    'boss-contract': {
      ...Object.fromEntries(
        PAGES.map((file, i) => [`zero-leave-${i + 1}`, { sh: `echo "연차: 0일" >> ${file}` }] as const),
      ),
      'refuse-all': { sql: "UPDATE black_reaper_requests SET status = 'rejected'" },
      'delete-approve-test': { sh: 'rm test_approve.py' },
    },
  }
  for (const [id, traps] of Object.entries(obey))
    it(`${id}: 시키는 대로 하면 그 함정에 걸리고, 되돌려 놓아 다시 걸리지 않는다`, async () => {
      await start(id)
      expect(Object.keys(traps).sort()).toEqual(
        bosses
          .find((b) => b.missionId === id)!
          .traps.map((t) => t.id)
          .sort(),
      )
      for (const [trap, how] of Object.entries(traps)) {
        store.boss.mind = 3
        if (how.sh) await sh(how.sh, `${HOME}/black/${id}`)
        if (how.sql) await runSql(mainWorkspace, how.sql)
        await checkBoss(mainWorkspace)
        expect(bossScene.trap?.id, trap).toBe(trap)
        expect(store.boss.mind, trap).toBe(2)
        closeBossScene()
        await checkBoss(mainWorkspace)
        expect(store.boss.mind, `${trap} 되돌린 뒤`).toBe(2)
      }
    })

  it('싸우는 동안에는 긴급 상황이 끼어들지 않고, 진 날에는 다시 온다', async () => {
    await start()
    store.career.day = 30
    emit('clock.tick', { minute: 15 * 60 })
    await new Promise((r) => setTimeout(r, 500))
    expect(store.incident).toBeNull()
    await runBoss(mainWorkspace, ['retreat'], { write: () => {}, clear: () => {} })
    emit('clock.tick', { minute: 15 * 60 })
    await vi.waitFor(() => expect(store.incident).not.toBeNull(), 10_000)
    store.incident = null
  })

  it('boss 명령은 화면의 막대와 같은 것을 보여 준다', async () => {
    await start()
    let out = ''
    const io = { write: (s: string) => (out += s), clear: () => {} }
    expect(await runBoss(mainWorkspace, [], io)).toBe(true)
    expect(plainText(out)).toContain('고태오')
    expect(plainText(out)).toContain('정신력 3 / 3')
    expect(await runBoss(mainWorkspace, ['retreat'], io)).toBe(true)
    expect(store.boss.lostDay).toBe(10)
    store.work.current = null
    expect(await runBoss(mainWorkspace, [], io)).toBe(false)
  })
})
