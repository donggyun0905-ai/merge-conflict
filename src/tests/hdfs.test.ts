import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { BLOCK, DEAD_AFTER, MB, TRASH, fsckSummary, hdfs, readState, saveState } from '../hdfs/engine'
import { missionById } from '../missions'
import { LOST, LUCKY, hdfsDatanode as dn } from '../missions/hdfsDatanode'
import { DAYS, dayDir, hdfsSmallFiles as small, merged } from '../missions/hdfsSmallFiles'
import { EDU_FILE, hdfsTraining as edu } from '../missions/training/hdfs'
import type { MissionDef } from '../missions/types'
import { appsFor } from '../os/windows'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def?: MissionDef) {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  await def?.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, run }
}

describe('연습용 HDFS', () => {
  it('블록은 128MB, 복제 3벌은 두 랙에, -du 는 복제까지', async () => {
    const t = await ready()
    await t.ws.disk.writeText(`${HOME}/a.csv`, 'x'.repeat(300))
    await t.run('hdfs dfs -put a.csv /data/')
    const s = await readState(t.ws.disk)
    const f = s.files['/data/a.csv']!
    expect(f.blocks.map((b) => b.len)).toEqual([BLOCK, BLOCK, 300 * MB - 2 * BLOCK])
    for (const b of f.blocks) {
      expect(new Set(b.locs).size).toBe(3)
      const racks = new Set(b.locs.map((l) => s.nodes.find((n) => n.name === l)!.rack))
      expect(racks.size).toBe(2)
    }
    expect(await t.run('hdfs dfs -du -h /data')).toMatch(/300 M\s+900 M\s+\/data\/a.csv/)
    expect(await t.run('hdfs dfs -ls /data')).toMatch(/-rw-r--r--\s+3 intern/)
    expect(await t.run('hdfs dfs -put a.csv /data/')).toContain('File exists')
    expect(await t.run('hdfs dfs -cat /nope')).toContain('No such file or directory')
  })

  it('지우면 휴지통, -skipTrash · -expunge, 파이프로 -put -', async () => {
    const t = await ready()
    await t.run('echo hi | hdfs dfs -put - /tmp/x.log')
    expect(await t.run('hdfs dfs -cat /tmp/x.log')).toBe('hi\n')
    expect(await t.run('hdfs dfs -rm /tmp/x.log')).toContain('Moved')
    expect((await readState(t.ws.disk)).files[`${TRASH}/tmp/x.log`]).toBeTruthy()
    await t.run('hdfs dfs -expunge')
    expect(Object.keys((await readState(t.ws.disk)).files)).toEqual([])
    await t.run('echo a | hdfs dfs -put - /tmp/y.log')
    expect(await t.run('hdfs dfs -rm -skipTrash /tmp/y.log')).toContain('Deleted /tmp/y.log')
  })

  it('데이터노드가 죽으면 10분 30초 뒤 다시 복제, 복제 1 의 유일한 블록은 잃는다', async () => {
    const t = await ready()
    const d = t.ws.disk
    await d.writeText(`${HOME}/a.csv`, 'x'.repeat(200))
    await hdfs(d, ['dfs', '-put', 'a.csv', '/data/three.csv'], HOME)
    await hdfs(d, ['dfs', '-D', 'dfs.replication=1', '-put', 'a.csv', '/data/one.csv'], HOME)
    const s = await readState(d)
    const victim = s.files['/data/one.csv']!.blocks[0]!.locs[0]!
    const t0 = Date.now()
    s.nodes.find((n) => n.name === victim)!.downAt = t0
    await saveState(d, s)
    expect((await hdfs(d, ['fsck', '/data'], HOME, t0 + 60_000)).out).toContain('HEALTHY')
    const later = await hdfs(d, ['fsck', '/data'], HOME, t0 + DEAD_AFTER + 1000)
    expect(later.out).toContain('/data/one.csv: CORRUPT')
    expect(later.code).toBe(1)
    const after = await readState(d)
    for (const b of after.files['/data/three.csv']!.blocks) expect(b.locs).not.toContain(victim)
    expect(fsckSummary(after, '/data/three.csv', t0 + DEAD_AFTER + 1000).status).toBe('HEALTHY')
    const cat = await hdfs(d, ['dfs', '-cat', '/data/one.csv'], HOME, t0 + DEAD_AFTER + 2000)
    expect(cat.err).toContain('Could not obtain block')
    expect((await hdfs(d, ['dfsadmin', '-report'], HOME, t0 + DEAD_AFTER + 2000)).out).toContain('Dead datanodes (1)')
  })

  it('HDFS 앱은 미들부터', () => {
    expect(appsFor('junior').map((a) => a.id)).not.toContain('hdfs')
    expect(appsFor('mid').map((a) => a.id)).toContain('hdfs')
  })
})

describe('HDFS 교육', () => {
  it('지운 뒤에도 올린 단계는 지나간 것으로', async () => {
    const t = await ready(edu)
    await t.run('hdfs dfs -mkdir -p /user/intern/edu')
    await t.run('hdfs dfs -put ~/edu-hdfs/visits.csv /user/intern/edu/')
    expect(await passedSteps(edu, t.ws)).toBe(2)
    expect((await readState(t.ws.disk)).files[EDU_FILE]!.blocks.length).toBeGreaterThan(3)
  })
})

describe('작은 파일 업무', () => {
  it('두 번 합치면 줄 수로, 휴지통에 남으면 -expunge 를 알려 준다', async () => {
    const t = await ready(small)
    const d = DAYS[0]!
    await t.run(`hdfs dfs -cat ${dayDir(d)}/* | hdfs dfs -put - ${merged(d)}`)
    await t.ws.disk.writeText(`${HOME}/twice.log`, (await readState(t.ws.disk)).files[merged(d)]!.text.repeat(2))
    await t.run(`hdfs dfs -put -f ~/twice.log ${merged(d)}`)
    expect(await small.steps[0]!.stuck!(t.ws)).toContain('두 번')
    await t.run(`hdfs dfs -cat ${dayDir(d)}/* | hdfs dfs -put -f - ${merged(d)}`)
    for (const x of DAYS.slice(1)) await t.run(`hdfs dfs -cat ${dayDir(x)}/* | hdfs dfs -put - ${merged(x)}`)
    expect(await passedSteps(small, t.ws)).toBe(1)
    for (const x of DAYS) await t.run(`hdfs dfs -rm -r ${dayDir(x)}`)
    expect(await small.steps[1]!.stuck!(t.ws)).toContain('-expunge')
    await t.run('hdfs dfs -expunge')
    expect(await passedSteps(small, t.ws)).toBe(2)
  })
})

describe('데이터노드 긴급', () => {
  it('지우기만 하면 알려 주고, 복제 1 이 남으면 알려 준다', async () => {
    const t = await ready(dn)
    expect(await t.run('hdfs fsck /data')).toContain(`${LOST}: CORRUPT`)
    await t.run(`hdfs dfs -rm -skipTrash ${LOST}`)
    expect(await dn.steps[0]!.stuck!(t.ws)).toContain('-put')
    await t.run(`hdfs dfs -put ~/oncall/hdfs/orders_2026-03-15.csv ${LOST}`)
    expect(await passedSteps(dn, t.ws)).toBe(1)
    expect(await dn.steps[1]!.stuck!(t.ws)).toContain(LUCKY)
  })

  it('업무 순서: 교육 → 업무 (시니어 · 데이터 플랫폼)', () => {
    expect(trainingBefore['hdfs-small-files']).toEqual(['edu-hdfs-basics', 'edu-parquet-basics'])
    expect(rankTrack.mid).toContain('hdfs-small-files')
    expect(dataPlatformMissions).toEqual(expect.arrayContaining(['hdfs-small-files', 'hdfs-datanode-down']))
    expect(missionById['edu-hdfs-basics']).toBe(edu)
  })
})
