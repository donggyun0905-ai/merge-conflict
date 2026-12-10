import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import { BOOSTED, EDU_HASH, EDU_ZSET, redisTypesTraining as def } from '../missions/training/redisTypes'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

const said = (t: { output: string[] }, from: number) => t.output.slice(from).join('')

describe('2차 T2-6: Redis 자료형 교육', { timeout: 30_000 }, () => {
  it('주간 걷기 랭킹 (walk-weekly-ranking) 앞에 온다', () => {
    expect(trainingBefore['walk-weekly-ranking']).toEqual([def.id])
    expect(missionById[def.id]).toBe(def)
  })

  it('풀이대로 하면 모든 단계를 통과하고, 다른 키는 그대로', async () => {
    const t = testWorkspace(freshDisk())
    await t.shell.run('redis-cli SET session:u1 keep')
    await def.setup(t.ws.disk)
    expect(await passedSteps(def, t.ws)).toBe(0)
    for (const [i, s] of def.solution.entries()) {
      for (const c of s.commands ?? []) await t.shell.run(c)
      expect(await passedSteps(def, t.ws), s.title).toBe(i + 1)
    }
    const from = t.output.length
    await t.shell.run('redis-cli GET session:u1')
    expect(said(t, from)).toContain('keep')
  })

  it('ZREVRANGE 는 점수를 더한 u3 를 맨 위에 보여 준다', async () => {
    const t = await ready()
    for (const c of def.solution[2]!.commands!) await t.shell.run(c)
    const out = said(t, 0)
    expect(out.indexOf(BOOSTED)).toBeLessThan(out.indexOf('u2'))
    expect(out).toContain('390')
  })

  it('콘솔 앱 · 키 브라우저로 해도 통과 (읽기는 키를 열면 남는 TYPE)', async () => {
    const t = await ready()
    const app = async (line: string) => {
      const [cmd] = line.split(';')
      await t.shell.run(`redis-cli ${cmd}`) // the engine change; logged as shell
      t.ws.commandLog!.pop()
      t.ws.onCommand!(line, 'redis')
    }
    await app(`HSET ${EDU_HASH} name 인턴 team data floor 7`)
    t.ws.onCommand!(`TYPE ${EDU_HASH}`, 'redis')
    expect(await passedSteps(def, t.ws)).toBe(1)
    await app('LPUSH edu:recent 로그인 검색 결제')
    await app('LRANGE edu:recent 0 -1')
    await app(`ZADD ${EDU_ZSET} 120 u1 340 u2 90 u3`)
    await app(`ZINCRBY ${EDU_ZSET} 300 u3`)
    await app(`ZRANGE ${EDU_ZSET} 0 2 REV WITHSCORES`)
    expect(await passedSteps(def, t.ws)).toBe(3)
    await app('DEL edu:profile:1 edu:recent edu:score')
    expect(await passedSteps(def, t.ws)).toBe(4)
  })

  it('막히면 이유를 알려 준다: WRONGTYPE, ZADD 를 다시 해서 점수가 다름, ZRANGE 낮은 순', async () => {
    const t = await ready()
    await t.shell.run(`redis-cli SET ${EDU_HASH} 인턴`)
    expect(await def.steps[0]!.stuck!(t.ws)).toContain('WRONGTYPE')

    const z = await ready()
    for (const c of def.solution.slice(0, 2).flatMap((s) => s.commands!)) await z.shell.run(c)
    await z.shell.run(`redis-cli ZADD ${EDU_ZSET} 120 u1 340 u2 90 u3`)
    await z.shell.run(`redis-cli ZADD ${EDU_ZSET} 300 u3`)
    expect(await def.steps[2]!.stuck!(z.ws)).toContain('ZINCRBY')
    await z.shell.run(`redis-cli ZINCRBY ${EDU_ZSET} 90 u3`)
    await z.shell.run(`redis-cli ZRANGE ${EDU_ZSET} 0 2 WITHSCORES`)
    expect(await def.steps[2]!.stuck!(z.ws)).toContain('ZREVRANGE')
    expect(await passedSteps(def, z.ws)).toBe(2)
  })

  it('다시 받으면 처음부터 (내 키가 지워진다)', async () => {
    const t = await ready()
    for (const c of def.solution.slice(0, 3).flatMap((s) => s.commands!)) await t.shell.run(c)
    await def.prepareWork!(t.ws.disk)
    const from = t.output.length
    await t.shell.run('redis-cli EXISTS edu:profile:1 edu:recent edu:score')
    expect(said(t, from)).toContain('0')
  })
})
