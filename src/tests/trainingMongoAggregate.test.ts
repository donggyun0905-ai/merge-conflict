import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import { EDU_COLL, EDU_DB, mongoAggregateTraining as def } from '../missions/training/mongoAggregate'
import { withMongo } from '../mongo/shell'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

const said = (t: { output: string[] }, from: number) => t.output.slice(from).join('')

describe('2차 T2-6: Mongo 고치기와 집계 교육', { timeout: 30_000 }, () => {
  it('회원 스키마 이관 (member-schema-migration) 앞에 온다', () => {
    expect(trainingBefore['member-schema-migration']).toEqual([def.id])
    expect(missionById[def.id]).toBe(def)
  })

  it('풀이대로 하면 단계마다 하나씩 통과한다', async () => {
    const t = await ready()
    expect(await passedSteps(def, t.ws)).toBe(0)
    for (const [i, s] of def.solution.entries()) {
      for (const c of s.commands ?? []) await t.shell.run(c)
      expect(await passedSteps(def, t.ws), s.title).toBe(i + 1)
    }
  })

  it('집계 결과: data 2 · backend 2 · infra 1, 많은 순', async () => {
    const t = await ready()
    const from = t.output.length
    await t.shell.run(def.solution[2]!.commands![0]!)
    const out = said(t, from)
    expect(out).toMatch(/_id: 'infra', n: 1/)
    expect(out.indexOf('infra')).toBeGreaterThan(out.indexOf('backend'))
    expect(out.indexOf('infra')).toBeGreaterThan(out.indexOf('data'))
  })

  it('Mongo 셸 앱 · 탐색기에서 친 줄로도 통과', async () => {
    const t = await ready()
    const app = async (js: string) => {
      await t.shell.run(`mongosh ${EDU_DB} --eval '${js}'`)
      t.ws.commandLog!.pop()
      t.ws.onCommand!(js, 'mongo')
    }
    await app('db.people.updateMany({ team: "data" }, { $set: { floor: 7 } })')
    await app('db.people.updateMany({}, { $unset: { tmp: "" } })')
    await app('db.people.updateMany({ tel: { $exists: true } }, { $rename: { tel: "phone" } })')
    expect(await passedSteps(def, t.ws)).toBe(2)
    // The explorer's Aggregations tab logs the whole pipeline on one line.
    t.ws.onCommand!(
      'db.getSiblingDB("edu").people.aggregate([ { $match: { active: true } }, { $group: { _id: "$team", n: { $sum: 1 } } }, { $sort: { n: -1 } } ])',
      'mongo',
    )
    expect(await passedSteps(def, t.ws)).toBe(3)
  })

  it('막히면 이유를 알려 준다: updateOne, $match 순서, $team 의 $', async () => {
    const t = await ready()
    await t.shell.run(`mongosh ${EDU_DB} --eval 'db.people.updateOne({ team: "data" }, { $set: { floor: 7 } })'`)
    expect(await def.steps[0]!.stuck!(t.ws)).toContain('updateMany')

    const a = await ready()
    for (const s of def.solution.slice(0, 2)) for (const c of s.commands!) await a.shell.run(c)
    await a.shell.run(
      `mongosh ${EDU_DB} --eval 'db.people.aggregate([{ $group: { _id: "$team", n: { $sum: 1 } } }, { $match: { active: true } }, { $sort: { n: -1 } }])'`,
    )
    expect(await def.steps[2]!.stuck!(a.ws)).toContain('$match 를 맨 앞')
    await a.shell.run(
      `mongosh ${EDU_DB} --eval 'db.people.aggregate([{ $match: { active: true } }, { $group: { _id: "team", n: { $sum: 1 } } }, { $sort: { n: -1 } }])'`,
    )
    expect(await passedSteps(def, a.ws)).toBe(3) // passes (the order is right), the hint is only for a stuck step
  })

  it('다시 받으면 처음 6명으로, 회사 DB 는 그대로', async () => {
    const t = await ready()
    await t.shell.run(`mongosh engram --eval 'db.keep.insertOne({ a: 1 })'`)
    for (const s of def.solution) for (const c of s.commands!) await t.shell.run(c)
    await def.prepareWork!(t.ws.disk)
    const docs = await withMongo(t.ws.disk, (m) => m.docs(EDU_DB, EDU_COLL))
    expect(docs.length).toBe(6)
    expect(docs.filter((d) => 'tel' in d).length).toBe(2)
    expect(await withMongo(t.ws.disk, (m) => m.docs('engram', 'keep').length)).toBe(1)
  })
})
