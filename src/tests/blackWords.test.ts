import { afterEach, describe, expect, it } from 'vitest'
import { passes } from '../data/bank/run'
import { blackSpecs } from '../missions/black'
import { deal, inPlay } from '../missions/black/deal'
import { josa } from '../missions/black/parts'
import { bossSpecs } from '../missions/boss'
import { apart } from '../sql/db'
import { freshDisk, testWorkspace } from './helpers'

/** What a player of 지옥회사 reads: enough to know where an answer goes, in Korean that fits the dealt word. */
afterEach(() => {
  deal.now = 0
})

describe('하드 업무의 글', () => {
  it('답을 적는 파일은 단계 이름에 있다', () => {
    const missing: string[] = []
    for (const now of [0, 1, 2, 3]) {
      deal.now = now
      for (const s of [...blackSpecs, ...bossSpecs].map(inPlay))
        for (const [i, step] of s.steps.entries())
          for (const c of step.check) {
            const file = 'lines' in c ? c.lines.file : 'file' in c ? c.file : undefined
            if (file?.startsWith('answers/') && !step.label.includes(file)) missing.push(`${s.id} ${i + 1}: ${file}`)
          }
    }
    expect([...new Set(missing)]).toEqual([])
  })

  it('판마다 바뀌는 낱말에 맞는 조사를 붙인다', () => {
    expect(josa('부산', '은', '는')).toBe('부산은')
    expect(josa('제주', '은', '는')).toBe('제주는')
    expect(josa('pay', '이', '가')).toBe('pay 가')
    expect(josa('chan', '이', '가')).toBe('chan 이')
    expect(josa(50, '이라고', '라고')).toBe('50 이라고')
    expect(josa(45, '이라고', '라고')).toBe('45 라고')
  })

  it('글에 든 말은 띄어쓰기가 달라도 알아본다', async () => {
    const disk = freshDisk()
    await disk.mkdirp('/home/intern/x')
    await disk.writeText('/home/intern/x/A.md', '확인:큐를 봐요\n')
    const { ws } = testWorkspace(disk)
    const c = { ws, dir: '/home/intern/x', mongoDb: 'x' }
    expect(await passes(c, [{ file: 'A.md', contains: '확인: ' }])).toBe(true)
    expect(await passes(c, [{ file: 'A.md', contains: '조치: ' }])).toBe(false)
  })
})

describe('힌트의 명령이 보여 주는 것', () => {
  it('이름이 같은 칸도 저마다 보인다', async () => {
    expect(apart(['sum', 'n', 'sum'])).toEqual(['sum', 'n', 'sum (2)'])
    const { ws } = testWorkspace(freshDisk())
    const [r] = await ws.db.exec('SELECT sum(x), sum(y) FROM (VALUES (1, 10), (2, 20)) t (x, y)')
    expect(r!.columns).toEqual(['sum', 'sum (2)'])
    expect(Object.values(r!.rows[0]!).map(Number)).toEqual([3, 30])
  })

  it('grep -m 은 앞의 몇 줄만', async () => {
    const disk = freshDisk()
    await disk.mkdirp('/home/intern')
    await disk.writeText('/home/intern/a.txt', 'one x\ntwo x\nthree x\n')
    const { shell, output } = testWorkspace(disk)
    await shell.run('grep -m1 x ~/a.txt')
    expect(output.join('')).toMatch(/one/)
    expect(output.join('')).not.toMatch(/two/)
    output.length = 0
    await shell.run('grep -c -m 2 x ~/a.txt')
    expect(output.join('').trim()).toBe('2')
  })
})
