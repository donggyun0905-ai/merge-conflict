import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { blackTexts, transferScene } from '../data/black'
import { promotionFrom } from '../data/promotions'
import { rankById } from '../data/ranks'
import { blackPay, dueText, fatigueRate, incidentGapDays, rankFloor, startBlack, workEnd } from '../game/black'
import { askAngelForHint } from '../game/help'
import { assign, currentMission, ticket } from '../game/work'
import { handoverPath } from '../missions/blackVariant'
import { missionById } from '../missions'
import { leaveOffice } from '../game/career'
import { playNextCall } from '../game/discipline'
import { emit } from '../game/events'
import { pathId } from '../game/path'
import { promote } from '../game/promotion'
import { installRules } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import { setPendingMode, takePendingMode } from '../game/slots'
import { adjustAffinity, initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Play whatever comes on stage, taking the first choice each time. */
async function drive<T>(run: Promise<T>): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  for (let i = 0; i < 2000 && !done; i++) {
    await tick()
    if (stage.choices) choose(0)
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

const texts = (room: string) => store.messages.filter((m) => m.from === room && !m.system).map((m) => m.text)

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), {
    title: false,
    introSeen: true,
    visit: null,
    banner: null,
    incident: null,
    view: 'office',
    paused: false,
    examOpen: false,
  })
  store.clock = 10 * 60
  store.career.day = 40
  store.bond.seeded = true
  setRandom(() => 0.99)
})

describe('블랙기업 루트로 가는 길', () => {
  it('마도진 호감도가 10 이하로 떨어지면 한 번 경고하고, 동료가 소문을 전한다', () => {
    store.affinity.devil = 14
    adjustAffinity('devil', -3)
    expect(store.black.warned).toBe(false)
    adjustAffinity('devil', -2)
    expect(store.affinity.devil).toBe(9)
    expect(store.black.warned).toBe(true)
    expect(texts('angel')).toContain(blackTexts.warnAngel)
    expect(texts('park')).toContain(blackTexts.warnRumor)
    const count = store.messages.length
    adjustAffinity('devil', -2)
    expect(store.messages.filter((m) => !m.system).length).toBe(
      store.messages.slice(0, count).filter((m) => !m.system).length,
    )
    expect(store.discipline.queue).toEqual([])
  })

  it('0 이 되면 전출 장면이 잡히고, 장면 뒤에는 그 슬롯이 블랙기업 루트로 간다', async () => {
    store.affinity.devil = 5
    store.wallet.salary = 50_000_000
    adjustAffinity('devil', -20)
    expect(store.affinity.devil).toBe(0)
    expect(store.discipline.queue).toEqual([{ type: 'transfer' }])
    adjustAffinity('devil', -1)
    expect(store.discipline.queue).toHaveLength(1) // queued once

    expect(await drive(playNextCall({ delay: instant }))).toBe(true)
    expect(pathId()).toBe('black')
    expect(store.path).toEqual({ id: 'black', since: 40, how: 'transfer' })
    expect(store.black.transfer).toBe(false)
    expect(store.wallet.salary).toBe(40_000_000)
    expect(store.affinity.devil).toBe(balance.black.afterTransfer)
    expect(texts('devil').at(-1)).toBe(blackTexts.transferDevil)
    expect(texts('angel').at(-1)).toBe(blackTexts.transferAngel)

    // Already there: 0 again sends nobody anywhere.
    adjustAffinity('devil', -100)
    expect(store.discipline.queue).toEqual([])
  })

  it('전출 장면: 실장실에서 마도진이 알리고, 한결이 들어와 걱정한다', () => {
    const def = transferScene('하늘')
    expect(def.steps[0]).toEqual({ place: 'bossRoom' })
    const lines = def.steps.flatMap((s) => ('say' in s ? [s.text] : []))
    expect(lines[0]).toContain('하늘 씨')
    expect(def.steps.some((s) => 'enter' in s && s.enter === 'angel')).toBe(true)
    expect(transferScene(null).steps.flatMap((s) => ('say' in s ? [s.text] : []))[0]).toContain('당신 씨')
  })

  it('새 게임 블랙기업 모드: 첫날부터 그 루트이고, 연봉은 낮게 시작한다', () => {
    store.career.day = 1
    const start = store.wallet.salary
    expect(startBlack()).toBe(true)
    expect(store.path).toEqual({ id: 'black', since: 1, how: 'start' })
    expect(store.wallet.salary).toBe(blackPay(start))
    expect(texts('devil').at(-1)).toBe(blackTexts.startDevil)
    expect(startBlack()).toBe(false) // once
  })

  it('새 게임 모드는 새로고침 한 번을 건너가고 한 번 쓰면 사라진다', () => {
    setPendingMode('black')
    expect(takePendingMode()).toBe('black')
    expect(takePendingMode()).toBeNull()
    setPendingMode('black')
    setPendingMode(null)
    expect(takePendingMode()).toBeNull()
  })
})

describe('블랙기업 루트의 하루', () => {
  it('CTO 루트는 그대로, 블랙기업 루트는 퇴근이 늦고 · 빨리 지치고 · 장애가 잦다', () => {
    expect([workEnd(), fatigueRate(), incidentGapDays()]).toEqual([balance.workEnd, 1, balance.incidents.gapDays])
    startBlack()
    expect([workEnd(), fatigueRate(), incidentGapDays()]).toEqual([
      balance.black.workEnd,
      balance.black.fatigueRate,
      balance.black.incidentGapDays,
    ])
  })

  it('일찍 끝내도 퇴근은 자회사 퇴근 시간 뒤', () => {
    startBlack()
    store.clock = 15 * 60
    leaveOffice()
    expect(store.clock).toBe(balance.black.workEnd + balance.commuteMinutes)
  })

  it('PC 앞에 있으면 컨디션이 더 빨리 닳는다', () => {
    const drop = () => {
      store.condition.value = 80
      store.view = 'computer'
      for (let m = 0; m < 120; m++) emit('clock.tick', { minute: 10 * 60 + m })
      return 80 - store.condition.value
    }
    const normal = drop()
    startBlack()
    expect(drop()).toBeGreaterThan(normal)
  })

  it('승진해도 연봉 하한은 자회사 기준', () => {
    startBlack()
    expect(rankFloor('junior')).toBe(blackPay(rankById.junior.salary))
    store.wallet.salary = 10_000_000
    promote(promotionFrom.intern!)
    expect(store.wallet.salary).toBe(blackPay(rankById.junior.salary))
  })
})

describe('블랙 변형 업무', () => {
  const DUST = 'commute-dust-grade'

  it('자회사에서 받은 업무는 인수인계 단계가 붙고 마감이 생긴다', () => {
    startBlack()
    store.clock = 10 * 60
    assign(DUST)
    expect(store.work.black).toBe(true)
    const steps = missionById[DUST]!.steps.length
    expect(currentMission.value!.steps).toHaveLength(steps + 1)
    expect(currentMission.value!.steps.at(-1)!.label).toContain(`~/handover/${DUST}.md`)
    expect(store.work.done).toHaveLength(steps + 1)
    expect(ticket.value!.steps).toHaveLength(steps + 1)
    expect(store.work.deadline).toBe(40 * 1440 + 10 * 60 + balance.black.limitMinutes)
    expect(dueText()).toEqual({ text: '14:00까지', late: false })
    expect(texts('devil').at(-1)).toContain(`~/handover/${DUST}.md`)
    expect(texts('devil').at(-1)).toContain('14:00까지')
    expect(handoverPath(DUST)).toBe(`/home/intern/handover/${DUST}.md`)
  })

  it('CTO 루트의 업무는 그대로', () => {
    assign(DUST)
    expect(store.work.black).toBe(false)
    expect(currentMission.value!.steps).toHaveLength(missionById[DUST]!.steps.length)
    expect(store.work.deadline).toBeNull()
    expect(ticket.value!.due).toBeNull()
  })

  it('마감을 넘기면 한 번 마도진 호감도가 깎이고, 밤을 넘겨도 마감은 그대로다', () => {
    startBlack()
    store.clock = 16 * 60
    assign(DUST)
    expect(dueText()).toEqual({ text: '20:00까지', late: false })
    store.clock = 19 * 60 + 59
    emit('clock.tick', { minute: store.clock })
    expect(store.work.late).toBe(false)
    const before = store.affinity.devil
    store.clock = 20 * 60
    emit('clock.tick', { minute: store.clock })
    expect(store.work.late).toBe(true)
    expect(store.affinity.devil).toBe(before - balance.black.latePenalty)
    expect(dueText()).toEqual({ text: '마감 지남', late: true })
    emit('clock.tick', { minute: store.clock + 1 })
    expect(store.affinity.devil).toBe(before - balance.black.latePenalty) // once

    // Due after midnight: tomorrow's date, and the morning clock (09:00) does not reset it.
    store.work.current = null
    store.clock = 22 * 60
    assign(DUST)
    expect(dueText()).toEqual({ text: '내일 02:00까지', late: false })
    store.career.day = 41
    store.clock = 9 * 60
    emit('clock.tick', { minute: store.clock })
    expect(store.work.late).toBe(true)
  })

  // Each hint waits 0.9 s of "typing", three times.
  it('한결 팀장 힌트는 자회사에서 하루 한 번', { timeout: 15_000 }, async () => {
    startBlack()
    assign(DUST)
    expect(await askAngelForHint()).toBe(true)
    expect(texts('angel')).toContain(currentMission.value!.steps[0]!.hint)
    expect(await askAngelForHint()).toBe(true)
    expect(texts('angel').at(-1)).toContain('하루 한 번')
    store.career.day += 1
    expect(await askAngelForHint()).toBe(true)
    expect(texts('angel').at(-1)).not.toContain('하루 한 번')
  })
})

describe('자회사 사무실', () => {
  it('시계 밑 메모는 자회사 퇴근 시각이고, 바뀐 물건마다 떠오르는 생각이 있다', async () => {
    const { blackOfficeReactions, workEndText } = await import('../data/blackOffice')
    const { reactionContext } = await import('../game/reactions')
    expect(workEndText).toBe('20:00')
    for (const id of ['window', 'poster', 'clock', 'books', 'papers', 'box', 'cups', 'cans', 'chair', 'drawer']) {
      const lines = blackOfficeReactions[id]!(reactionContext()).filter(Boolean)
      expect(lines.length, id).toBeGreaterThan(0)
    }
  })
})
