import { staffById } from '../staff'
import type { CoworkerId } from '../bond'
import { goldenEvents } from './index'
import type { GoldenEvent } from './types'

/**
 * Rushes with a colleague: a race on three problems (대결), and an event shared by two (이어달리기),
 * where the colleague shows the first ones and the player takes over.
 */
export interface Rival {
  who: CoworkerId
  /** Real seconds for one problem, about. */
  pace: number
  call: string
  /** What they say when you were first, and when they were. */
  lost: string
  won: string
}

export const rivals: Rival[] = [
  {
    who: 'seojun',
    pace: 52,
    call: '동기님!! 세 문제 먼저 푸는 사람한테 커피 어때요? 저 어제 연습하고 왔어요. 이번엔 진짜예요!',
    lost: '헐 벌써 끝났어요?! 저 아직 cd 치고 있었는데… 커피 사러 갈게요ㅠㅠ',
    won: '헐 제가 이긴 거예요?? 저 이거 캡처해도 돼요? 그래도 커피는 제가 살게요!!',
  },
  {
    who: 'park',
    pace: 46,
    call: '점심 내기 한 판 어때요 ㅋㅋ 세 문제 먼저 푸는 사람이 메뉴 정하기. 참고로 저는 제육입니다',
    lost: '아니 손이 왜 이렇게 빨라요 ㅋㅋㅋ 인정. 오늘 메뉴 정하세요',
    won: '제육 당첨 ㅋㅋ 근데 두 번째 거는 저도 운이었어요',
  },
  {
    who: 'haneul',
    pace: 42,
    call: '몸풀기로 한 판 하실래요? 세 문제요! 저 아침에 5km 뛰고 와서 지금 엄청 빨라요.',
    lost: '와, 졌다! 마지막에 역전당했어요. 다음엔 10km 뛰고 올게요!',
    won: '이겼다! 그래도 끝까지 푸신 거 멋있었어요. 내일 또 해요!',
  },
]

export const rivalById: Record<string, Rival> = Object.fromEntries(rivals.map((r) => [`duel:${r.who}`, r]))

export const duelEvents: GoldenEvent[] = rivals.map((r) => ({
  id: `duel:${r.who}`,
  title: `${staffById[r.who].name}의 도전장`,
  call: r.call,
  gauge: '',
  saved: r.lost,
  lost: r.won,
  // Only for when there is nothing to take again.
  problems: goldenEvents.flatMap((e) => e.problems),
}))
export const duelById: Record<string, GoldenEvent> = Object.fromEntries(duelEvents.map((e) => [e.id, e]))

export interface Mate {
  who: CoworkerId
  call: string
  /** Said with the command they used. */
  shows: string[]
  over: string
  end: string
}

export const mates: Mate[] = [
  {
    who: 'yuna',
    call: '혼자 하기엔 양이 많아요. 앞의 두 개는 제가 풀면서 보여 드릴게요. 뒤의 세 개를 이어받아 주세요.',
    shows: ['먼저 제가 볼게요. 어디서 터졌는지부터예요.', '다음은 얼마나 번졌는지. 숫자로 확인해요.'],
    over: '여기까지예요. 이제 이어받아 주세요.',
    end: '순서대로 넘기고 받으니까 깔끔하네요. 이런 식으로 자주 해요.',
  },
  {
    who: 'taesik',
    call: '같이 해요. 앞 두 개, 제가. 뒤 세 개, 부탁해요.',
    shows: ['로그부터.', '피해. 세어 봐요.'],
    over: '이어받아요.',
    end: '좋아요. 손발 맞네요.',
  },
  {
    who: 'sungho',
    call: '에휴… 하필 지금이네요. 둘이 하면 덜 무섭죠. 앞의 두 개는 제가 보여 드릴 테니 나머지를 맡아 주실래요?',
    shows: ['침착하게요. 읽기만 하는 명령부터 써요.', '얼마나 번졌는지 세어 볼게요. 여기까지는 아무것도 안 바꿨어요.'],
    over: '이제 부탁드려요. 저는 옆에서 백업을 지켜볼게요.',
    end: '휴… 같이 하니까 손이 덜 떨렸어요. 보리차 드세요.',
  },
]
export const mateById: Record<string, Mate> = Object.fromEntries(mates.map((m) => [m.who, m]))
