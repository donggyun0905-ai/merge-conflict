import { afterEach, describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById, missions } from '../missions'
import { isTraining } from '../missions/onboarding'
import { effort } from '../missions/effort'
import { DEALS, deal } from '../missions/black/deal'
import { TARGET_PERCENT } from '../missions/ctoCloudCost'
import { TCO } from '../missions/ctoBuyBuild'
import { PACKS } from '../missions/deeper'
import { median, saysFact } from '../missions/deeper/kit'
import { difficulty } from '../missions/difficulty'
import { runSql } from '../sql/console'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Words that only say which number a line is. */
const NAMES = ['횟수', '기준', '있음', '없음', '앞', '뒤']

/** 리드 · CTO 문서 업무의 확인 단계: the model query must find the very answer the step wants, in every deal. */
afterEach(() => {
  deal.now = 0
  difficulty.now = 'normal'
})

for (const [id, pack] of Object.entries(PACKS))
  describe(id, { timeout: 40_000 }, () => {
    for (let n = 0; n < DEALS; n++)
      it(`판 ${n + 1}: 모범 명령이 답을 낸다`, async () => {
        deal.now = n
        const def = missionById[id]!
        const disk = freshDisk()
        await def.setup(disk)
        const { ws, shell, output } = testWorkspace(disk)
        if (pack.db) await def.setupDb?.(ws.db)
        // The bill asks about the servers the step before has stopped.
        for (const s of pack.db ? def.solution : [])
          for (const q of s.sql ?? []) if (/^UPDATE/.test(q)) await runSql(ws, q)
        await shell.run(`cd ${pack.dir}`)
        for (const ask of pack.asks) {
          const from = output.length
          let said: string
          if (ask.sql) {
            const { results, error } = await runSql(ws, ask.run)
            expect(error).toBeNull()
            said = JSON.stringify(results.map((r) => r.rows))
          } else {
            await shell.run(ask.run)
            said = plainText(output.slice(from).join(''))
          }
          const answer = ask.answer()
          expect(answer.length, ask.id).toBeGreaterThan(0)
          expect(new Set(answer).size, ask.id).toBe(answer.length)
          for (const word of answer
            .join(' ')
            .split(' ')
            .filter((w) => !NAMES.includes(w)))
            expect(saysFact(said, word), `${ask.id}: ${word}\n${said}`).toBe(true)
        }
      })

    it('판마다 답이 다르고, 기본 난이도의 글에는 답과 명령이 없다', () => {
      const def = missionById[id]!
      const all = Array.from({ length: DEALS }, (_, n) => {
        deal.now = n
        return pack.asks.map((a) => a.answer().join('\n'))
      })
      expect(new Set(all.map((x) => x.join('|'))).size).toBeGreaterThan(1)
      deal.now = 0
      for (const [i, ask] of pack.asks.entries()) {
        const step = def.steps.find((s) => s.id === ask.id)!
        expect(step.how, ask.id).toContain(ask.how)
        expect(step.how).not.toContain('duckdb -c')
        const [answer] = all[0]![i]!.split('\n')
        if (answer!.length > 2) expect(`${step.label} ${step.how} ${ask.trap}`).not.toContain(answer)
      }
    })
  })

it('리드 · CTO 문서 업무는 시니어 업무의 가운데보다 손이 많이 간다', () => {
  const senior = missions
    .filter((m) => m.rank === '시니어' && !m.path && !isTraining(m.id))
    .map(effort)
    .sort((a, b) => a - b)
  for (const id of Object.keys(PACKS).filter(
    (x) => missionById[x]!.rank !== '미들' && missionById[x]!.rank !== '시니어',
  ))
    expect(effort(missionById[id]!), id).toBeGreaterThan(senior[Math.floor(senior.length * 0.75)]!)
})

describe('확인 단계의 판정', () => {
  it('계약 조건을 다 넣어도 buy-saas 가 가장 싸서, 결정 문서와 어긋나지 않는다', () => {
    for (let n = 0; n < DEALS; n++) {
      deal.now = n
      const worst = PACKS['cto-build-or-buy']!.asks.find((a) => a.id === 'worst')!.answer()
      expect(Number(worst[0])).toBeLessThan(TCO['open-source']!)
    }
  })

  it('클라우드 비용은 서버만 멈추면 30% 에 모자라고, 밤에 끄기까지 하면 넘는다', () => {
    for (let n = 0; n < DEALS; n++) {
      deal.now = n
      const [real, nights] = PACKS['cto-cloud-cost']!.asks.map((a) => Number(a.answer()[0]!.split(' ')[1]))
      expect(real).toBeLessThan(TARGET_PERCENT)
      expect(nights).toBeGreaterThan(TARGET_PERCENT)
    }
  })

  it('줄 순서 · 쉼표 · 빈칸은 봐주고, 모자라거나 더 적으면 아직이라고 한다', async () => {
    const def = missionById['lead-onboarding-plan']!
    const step = def.steps.find((s) => s.id === 'perms')!
    const disk = freshDisk()
    await def.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    const want = PACKS['lead-onboarding-plan']!.asks[0]!.answer()
    const put = (lines: string[]) =>
      disk.writeText('/home/me/onboarding/answers/perms.txt'.replace('/home/me', ws.cwd), lines.join('\n'))
    expect(await step.stuck!(ws)).toBeNull()
    await put([...want].reverse().map((l) => ` ${l} `))
    expect(await step.check(ws)).toBe(true)
    await put(want.slice(1))
    expect(await step.check(ws)).toBe(false)
    expect(await step.stuck!(ws)).toContain('아직이에요')
    await put([...want, 'db-write'])
    expect(await step.check(ws)).toBe(false)
    void shell
  })

  it('업데이트 전에 받아 둔 업무에도 볼 기록이 생긴다', async () => {
    const def = missionById['lead-okr']!
    const disk = freshDisk()
    const { ws } = testWorkspace(disk)
    expect(await def.steps.find((s) => s.id === 'driver')!.check(ws)).toBe(false)
    expect(await disk.readText(`${ws.cwd}/okr/inquiries.csv`)).toContain('week,inquiries')
  })
})

it('미들의 뒤쪽 절반은 앞쪽보다 손이 많이 간다', () => {
  const sizes = rankTrack.mid!.filter((id) => !isTraining(id)).map((id) => effort(missionById[id]!))
  const half = sizes.length >> 1
  expect(median(sizes.slice(half))).toBeGreaterThan(median(sizes.slice(0, half)) * 1.4)
})

it('시니어의 앞쪽 절반이 미들의 뒤쪽 절반보다 가볍지 않다 (진급하면 쉬워지지 않게)', () => {
  const sizes = (rank: 'mid' | 'senior') =>
    rankTrack[rank]!.filter((id) => !isTraining(id)).map((id) => effort(missionById[id]!))
  const [mid, senior] = [sizes('mid'), sizes('senior')]
  expect(median(senior.slice(0, senior.length >> 1))).toBeGreaterThan(median(mid.slice(mid.length >> 1)) * 0.98)
})
