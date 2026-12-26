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
  /** 영혼 내기 (지옥회사): losing costs the stake (balance.golden.hell.bet). */
  bet?: true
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

/** 영혼 내기: the demons of 지옥회사, faster, and for money both ways. Their voices are blackCast.ts'. */
export const hellRivals: Rival[] = [
  {
    who: 'sungho',
    pace: 40,
    call: '우리 때는 말이야, 피라미드 하나 놓고 내기를 했어요. 요즘은 돈으로 하지. 세 문제, 먼저 푸는 쪽이 가져가요.',
    lost: '…천 년 만에 졌군. 내 석판이 느린 거지, 내가 느린 게 아니에요. 가져가요.',
    won: '내 말 들어서 손해 본 왕조는 없다니까. 판돈은 무덤에 같이 넣어 둘게요.',
    bet: true,
  },
  {
    who: 'jaehyun',
    pace: 36,
    call: '셋이서 심심해. 첫째는 내기하재. 둘째는 네가 진대. 나는 네 편. 세 문제, 어때.',
    lost: '첫째가 울어. 둘째도 울어. 나만 웃어. 돈은 네 거야. 다음엔 셋이 한 문제씩 나눠 풀 거야.',
    won: '셋이 이겼어. 머리가 셋이면 반칙이라고? 규정에 없어.',
    bet: true,
  },
  {
    who: 'yuna',
    pace: 32,
    call: '손이 느리다는 소문이 있던데요. 얼어서 그런가 봐요. 세 문제, 먼저 끝내는 쪽이 판돈을 가져가요.',
    lost: '…조금 녹았네요, 제가. 인정할게요. 이 패배는 얼려서 제 방에 걸어 둘게요.',
    won: '예상대로예요. 어디서 멈칫했는지 얼려 뒀으니까 보고 가요. 그건 공짜예요.',
    bet: true,
  },
  {
    who: 'haneul',
    pace: 34,
    call: '실장님이 그러시던데, 제가 더 빠르대요. 저는 그런 말 안 했어요. 세 문제로 확인해 볼까요? 돈도 걸고요.',
    lost: '어머. 이건 소문내지 말아 주세요. 돈은 드릴게요. 꼬리 하나 값이에요.',
    won: '벌써 끝났어요? 저는 커피도 마셨는데. 이 얘기는… 음, 네 분한테만 할게요.',
    bet: true,
  },
]
export const duelId = (r: Rival) => `duel:${r.bet ? 'hell-' : ''}${r.who}`

export const rivalById: Record<string, Rival> = Object.fromEntries(
  [...rivals, ...hellRivals].map((r) => [duelId(r), r]),
)

export const duelEvents: GoldenEvent[] = [...rivals, ...hellRivals].map((r) => ({
  id: duelId(r),
  // Read when shown: the names there are the demons'.
  get title() {
    return `${staffById[r.who].name}의 ${r.bet ? '영혼 내기' : '도전장'}`
  },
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
