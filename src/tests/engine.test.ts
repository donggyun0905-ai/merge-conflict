import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emit } from '../game/events'
import { installRules } from '../game/rules'
import { endDay, startDay } from '../game/career'
import { assign } from '../game/work'
import { initialProgress, store, totalUnread } from '../game/store'
import { migrate, SAVE_VERSION } from '../game/saveMigrations'

const DAY1 = 'commute-dust-grade'
const DAY0 = ['edu-first-day', 'edu-terminal-basics', 'onboard-git-setup', 'onboard-first-repo']
const TRAINING = [...DAY0, 'onboard-branch', 'onboard-clone']
const texts = () => store.messages.filter((m) => !m.system).map((m) => m.text)

/** Day 1 morning, with the 입사 교육 already done: the first real work is open. */
async function day1AtWork() {
  const { completeWork } = await import('../game/debug')
  startDay(1)
  while (store.work.current?.match(/^(onboard|edu)-/)) completeWork()
}

beforeAll(() => installRules())
beforeEach(() => Object.assign(store, initialProgress()))

describe('출근 · 퇴근', () => {
  it('0일차 오리엔테이션: 첫날 행정 · 터미널 · Git 교육 1 · 2 만, 업무는 없다', async () => {
    const { completeWork } = await import('../game/debug')
    startDay(0)
    expect(store.work.current).toBe(DAY0[0])
    expect(store.work.queue).toEqual(DAY0.slice(1))
    for (let i = 0; i < DAY0.length; i++) completeWork()
    expect(store.work.completed).toBe(true)
    expect(store.work.queue).toEqual([])
    endDay()
    expect(store.career.day).toBe(1)
    expect(store.work.current).toBe('onboard-branch')
  })

  it('Day 1 출근: 남은 입사 교육 2개가 먼저, 끝나면 첫 업무와 답장 선택지가 온다', async () => {
    startDay(1)
    expect(store.work.current).toBe(TRAINING[4])
    expect(store.work.queue).toEqual([...TRAINING.slice(5), DAY1])
    expect(store.pending).toEqual({ devil: null, angel: null })
    expect(totalUnread()).toBeGreaterThanOrEqual(2) // 아침 인사 + 첫 교육 (Day 구분선은 세지 않는다)

    await day1AtWork()
    expect(store.work.current).toBe(DAY1)
    expect(store.pending).toEqual({ devil: 'd1-start', angel: 'a1-start' })
    expect(store.messages.some((m) => m.from === 'devil' && !m.system)).toBe(true)
  })

  it('업무를 남기고 하루가 끝나면 업무는 다음 날로 이월된다 (벌점은 퇴근길 방문에서)', async () => {
    await day1AtWork()
    endDay()
    expect(store.career.day).toBe(2)
    expect(store.affinity.devil).toBe(50)
    expect(store.work.current).toBe(DAY1)
    expect(store.work.completed).toBe(false)
    expect(texts().join(' ')).toContain('어제 업무가 아직 남아')
    expect(store.work.queue).toEqual(['bus-cache-timeout'])
    expect(store.pending).toEqual({ devil: null, angel: null })
  })

  it('업무를 끝내고 퇴근하면 벌점 없이 다음 날은 빈 업무로 시작한다', () => {
    for (const id of [...TRAINING, 'commute-dust-grade', 'bus-cache-timeout', 'stray-debug-changes']) {
      store.records[id] = { doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
    }
    startDay(3) // the next day (4) has nothing planned
    store.work.done = store.work.done.map(() => true)
    store.work.completed = true
    endDay()
    expect(store.affinity.devil).toBe(50)
    expect(texts()).toContain('오늘 수고 많았어요! 내일 봐요')
    expect(store.work.current).toBeNull()
    expect(store.clock).toBeGreaterThanOrEqual(9 * 60)
  })
})

describe('업무', () => {
  it('진행 중인 업무가 있으면 새 업무는 대기열로 간다', async () => {
    await day1AtWork()
    assign(DAY1)
    expect(store.work.queue).toEqual([DAY1])
  })

  it('업무를 끝내면 완료 대사가 나오고 기록실에 등록된다', () => {
    startDay(1)
    emit('mission.completed', { missionId: DAY1 })
    expect(store.records[DAY1]?.doneAt).toMatch(/^Day 1 \d\d:\d\d$/)
    expect(store.pending.devil).toBe('d-done')
  })

  it('main push 경고는 한 번만 한다', () => {
    startDay(1)
    emit('push.rejected', { branch: 'main' })
    emit('push.rejected', { branch: 'main' })
    expect(texts().filter((t) => t.startsWith('main에 직접 push')).length).toBe(1)
  })
})

describe('세이브 마이그레이션', () => {
  it('v1 세이브를 최신 버전으로 바꾼다', () => {
    const v1 = {
      version: 1,
      diskId: 'disk',
      savedAt: 1,
      progress: { messages: [], affinity: { angel: 60, devil: 40 } },
      mission: { done: [true, true, true, true, true], completed: true },
    }
    const save = migrate(v1)
    expect(save?.version).toBe(SAVE_VERSION)
    expect(save?.progress.career).toEqual({ day: 1, rank: 'intern' })
    expect(save?.progress.work).toMatchObject({ current: DAY1, completed: true })
    expect(save?.progress.records[DAY1]).toBeTruthy()
    expect(save?.progress.affinity).toEqual({ angel: 60, devil: 40 })
  })

  it('v2 세이브의 메시지에서 이모지를 지운다 (그린 아이콘으로 바뀜)', () => {
    const v2 = {
      version: 2,
      diskId: 'disk',
      savedAt: 1,
      progress: {
        messages: [
          { from: 'devil', time: '09:40', text: '🚨 비상이야. 4시간 안에 살려 놔.' },
          { from: 'angel', time: '09:41', text: '깔끔해졌어요 ✨', system: false },
          { from: 'devil', time: '09:42', text: '😈 마도진 실장 호감도 +8', system: true },
        ],
      },
    }
    expect(migrate(v2)?.progress.messages.map((m) => m.text)).toEqual([
      '비상이야. 4시간 안에 살려 놔.',
      '깔끔해졌어요',
      '마도진 실장 호감도 +8',
    ])
  })

  it('알 수 없는 버전은 읽지 않는다', () => {
    expect(migrate({ version: 0, diskId: 'x', progress: {} })).toBeNull()
    expect(migrate({ version: 99, diskId: 'x', progress: {} })).toBeNull()
  })
})

describe('개발자 패널 동작', () => {
  it('다음 단계 완료 · 업무 완료는 실제 플레이와 같은 이벤트를 낸다', async () => {
    const { completeNextStep, completeWork } = await import('../game/debug')
    await day1AtWork()
    completeNextStep()
    expect(store.work.done[0]).toBe(true)
    expect(texts().some((t) => t.startsWith('좋아요! main에서 바로 고치면'))).toBe(true) // 단계 대사
    completeWork()
    expect(store.work.completed).toBe(true)
    expect(store.records[DAY1]).toBeTruthy() // 기록실 등록
  })

  it('다른 날로 이동하면 그날 아침이 시작된다 (퇴근 벌점 없음)', async () => {
    const { jumpToDay } = await import('../game/debug')
    startDay(1)
    jumpToDay(5)
    expect(store.career.day).toBe(5)
    expect(store.affinity.devil).toBe(50)
  })

  it('호감도는 0 ~ 100 으로 맞춰진다', async () => {
    const { setAffinity } = await import('../game/debug')
    setAffinity('devil', 140)
    setAffinity('angel', -3)
    expect(store.affinity).toEqual({ angel: 0, devil: 100 })
  })
})
