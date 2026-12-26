import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { blackTexts, transferScene } from '../data/black'
import { blackLeadTexts, blackVoice, cast } from '../data/blackCast'
import { promotionFrom } from '../data/promotions'
import { rankById } from '../data/ranks'
import {
  blackPay,
  dealUsual,
  dueLater,
  dueText,
  fatigueRate,
  incidentGapDays,
  rankFloor,
  startBlack,
  transferToSubsidiary,
  workEnd,
} from '../game/black'
import { askAngelForHint } from '../game/help'
import { assign, currentMission, ticket } from '../game/work'
import { handoverPath } from '../missions/blackVariant'
import { missionById } from '../missions'
import { difficulty } from '../missions/difficulty'
import { hintTiers } from '../missions/hintTiers'
import { deal, DEALS } from '../missions/black/deal'
import { hardMid } from '../missions/black/hardMid'
import { leaveOffice } from '../game/career'
import { playNextCall } from '../game/discipline'
import { emit } from '../game/events'
import { pathId } from '../game/path'
import { promote } from '../game/promotion'
import { installRules } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import { setPendingMode, takePendingMode } from '../game/slots'
import { adjustAffinity, initialProgress, store } from '../game/store'
import { chooseVisit, setRandom, visitLines } from '../game/visits'
import { bondCutscenes } from '../data/cutscenes/bond'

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
    // Talk moves the clock by a random few minutes. An emergency begun in one test would open in the next one
    // (it is prepared first), and the hint asked there would be about that.
    lastIncidentDay: 9999,
    view: 'office',
    paused: false,
    examOpen: false,
  })
  store.clock = 10 * 60
  store.career.day = 40
  store.bond.seeded = true
  setRandom(() => 0.99)
})

describe('한백야 팀장은 한결이 아니다', () => {
  it('찾아올 때도 인연 장면에서도 자기 말을 하고, 장면 대사에는 말버릇이 끼지 않는다', () => {
    startBlack()
    store.visit = { id: 'angel-break', shielded: false, choice: null, reply: null }
    const lines = visitLines().map((l) => l.text)
    expect(lines[0]).toContain('같은 줄만')
    chooseVisit(0)
    expect(visitLines().at(-1)!.text).toContain('서버실')

    const make = () => JSON.stringify(bondCutscenes.find((c) => c.id === 'bond-angel-80')!.make({} as never).steps)
    expect(make()).toContain('70년 전')
    cast.black = false
    expect(make()).not.toContain('70년 전')
    cast.black = true

    const said = '그래서 바로 승인했어요.'
    expect(blackVoice('angel', said, true)).toBe(said)
  })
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
    expect(texts('angel').at(-1)).toBe(blackLeadTexts.transfer)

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

  it('새 게임 블랙기업 모드: 경력직 미들로 첫날부터 그 루트이고, 연봉은 자회사 기준이다', () => {
    store.career.day = 1
    expect(startBlack()).toBe(true)
    expect(store.path).toEqual({ id: 'black', since: 1, how: 'start' })
    expect(store.wallet.salary).toBe(blackPay(rankById.mid.salary))
    expect(store.career.rank).toBe('mid')
    expect(store.flags.dbAccess).toBe(true)
    expect(texts('devil').at(-1)).toBe(blackTexts.startDevil)
    expect(startBlack()).toBe(false) // once
  })

  it('판마다 다른 문제: 자회사에 갈 때마다 다음 판의 숫자가 나오고, 예전 저장은 처음 판 그대로다', () => {
    localStorage.removeItem('merge-conflict-hell-deal')
    const [job] = hardMid
    const dealt = Array.from({ length: DEALS + 1 }, () => {
      Object.assign(store, initialProgress())
      expect(deal.now).toBe(0) // a slot that has not been there, or a save from before
      startBlack()
      expect(deal.now).toBe(store.black.deal)
      expect(missionById[job!.id]!.steps[0]!.hint).toContain('paygate.csv')
      return store.black.deal
    })
    expect(dealt).toEqual([0, 1, 2, 3, 0])
    Object.assign(store, { black: { ...initialProgress().black, deal: undefined } })
    expect(deal.now).toBe(0)
  })

  it('일반 새 게임도 판마다 숫자가 다르고, 전출을 가도 그 숫자를 그대로 쓴다', () => {
    localStorage.removeItem('merge-conflict-deal')
    const seen = Array.from({ length: DEALS + 1 }, () => {
      Object.assign(store, initialProgress())
      dealUsual(() => 0.6)
      return deal.now
    })
    expect(seen).toEqual([2, 3, 0, 1, 2])
    expect(missionById['lead-build-coupon-once']!.summary).toContain('14장')
    transferToSubsidiary()
    expect(store.path.id).toBe('black')
    expect(deal.now).toBe(2)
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

  it('긴 하드 업무는 마감이 며칠이고, 인수인계 단계 대신 자기 기록으로 끝난다', () => {
    startBlack()
    store.clock = 10 * 60
    const id = 'black-weekend-hotfix'
    assign(id)
    expect(currentMission.value!.steps).toEqual(missionById[id]!.steps)
    expect(store.work.deadline).toBe((40 + 2) * 1440 + 10 * 60)
    expect(texts('devil').at(-1)).toContain('Day 42 10:00까지')
    expect(texts('devil').at(-1)).not.toContain('handover')
    // Not due before tomorrow: he does not stop the player at the door.
    expect(dueLater()).toBe(true)
    store.career.day = 42
    expect(dueLater()).toBe(false)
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
  it('팀장 힌트는 자회사에서 하루 한 번 (한백야 말투, 명령은 그대로)', { timeout: 15_000 }, async () => {
    difficulty.now = 'easy'
    startBlack()
    assign(DUST)
    expect(await askAngelForHint()).toBe(true)
    const code = currentMission.value!.steps[0]!.hint.match(/`[^`]+`/)![0]
    expect(texts('angel').some((t) => t.includes(code))).toBe(true)
    // 매우 쉬움 tells all at once: nothing is left for a second time.
    expect(await askAngelForHint()).toBe(true)
    expect(texts('angel').at(-1)).toContain('하루 한 번')
    store.career.day += 1
    expect(await askAngelForHint()).toBe(true)
    expect(texts('angel').at(-1)).not.toContain('하루 한 번')
    difficulty.now = 'normal'
  })

  it('기본 난이도에서는 같은 단계의 남은 힌트를 그날 이어서 물을 수 있다', { timeout: 15_000 }, async () => {
    startBlack()
    assign(DUST)
    const parts = hintTiers(currentMission.value!, currentMission.value!.steps[0]!).length
    for (let i = 0; i < parts; i++) {
      expect(await askAngelForHint()).toBe(true)
      expect(texts('angel').at(-1)).not.toContain('하루 한 번')
    }
    expect(await askAngelForHint()).toBe(true)
    expect(texts('angel').at(-1)).toContain('하루 한 번')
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

describe('자회사 사람들', () => {
  it('블랙기업 루트에서는 팀장 자리가 한백야, 동료 자리는 자회사 사람이고, 루트를 벗어나면 본사 사람으로 돌아온다', async () => {
    const { cast, blackCast } = await import('../data/blackCast')
    const { staffById, roomName } = await import('../data/staff')
    const { bosses } = await import('../data/messages')
    expect(cast.black).toBe(false)
    expect(bosses.angel.name).toBe('한결')
    store.career.day = 1
    startBlack()
    expect(cast.black).toBe(true)
    expect(bosses.angel.name).toBe('한백야')
    expect(staffById.angel.name).toBe('한백야')
    expect(roomName('park')).toBe('백사윤 과장')
    expect(staffById.park.dept).toBe('service') // same role, same team
    expect(texts('angel').at(-1)).toBe(blackLeadTexts.start)
    for (const [id, p] of Object.entries(blackCast)) {
      expect(p!.talk.length, id).toBeGreaterThan(0)
      expect(p!.look.outfit, id).toBeTruthy()
    }
    store.path = { id: 'cto', since: 1, how: 'start' }
    expect(cast.black).toBe(false)
    expect(roomName('park')).toBe('박지훈 대리')
  })

  it('말투는 바뀌어도 명령 · 경로 · 파일 이름은 그대로, 위로하는 말은 빠지고, 실장은 야근희', async () => {
    const { blackVoice } = await import('../data/blackCast')
    const said = blackVoice(
      'angel',
      '천천히 해도 괜찮아요. `grep -n ERROR app.log` 로 찾아 봐요! ~/daily/app.py 도 확인해 볼까요?',
    )
    expect(said).toContain('`grep -n ERROR app.log`')
    expect(said).toContain('~/daily/app.py')
    expect(said).not.toContain('괜찮아요')
    expect(said).not.toContain('!')
    expect(said).toContain('하세요.')
    // A kind sentence that carries the hint stays.
    expect(blackVoice('angel', '같이 해 봐요: `ls -al`')).toContain('`ls -al`')
    // The same line always reads the same.
    expect(blackVoice('yuna', '배포 전에 테스트를 돌려 봐요.')).toBe(
      blackVoice('yuna', '배포 전에 테스트를 돌려 봐요.'),
    )
    expect(blackVoice('devil', '마도진 실장이야. 나가 봐요!')).toContain('야근희 실장이야. 나가 봐요.')
  })

  it('메신저 말과 장면 대사가 자회사 사람 말투로 나온다', async () => {
    const { cast } = await import('../data/blackCast')
    const { say } = await import('../game/store')
    const { playScene } = await import('../game/scene')
    store.career.day = 1
    startBlack()
    expect(cast.black).toBe(true)
    say('angel', '잘했어요! 이제 `git push` 하면 돼요.')
    expect(texts('angel').at(-1)).not.toContain('잘했어요')
    expect(texts('angel').at(-1)).toContain('`git push`')
    const run = playScene(
      { id: 't', title: 't', steps: [{ say: 'angel', text: '잘했어요! 다음은 `git log` 를 봐 볼까요?' }] },
      { delay: () => Promise.resolve() },
    )
    for (let i = 0; i < 20 && !stage.line; i++) await new Promise((r) => setTimeout(r, 0))
    expect(stage.line?.text).toContain('`git log`')
    expect(stage.line?.text).not.toContain('잘했어요')
    advance()
    await run
  })
})
