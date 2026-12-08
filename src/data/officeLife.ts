import type { StaffId } from './staff'

/**
 * 사무실 생활 (OFFICE_LIFE.md, 7단계): who sits where on the development floor, and the shape of
 * each person's day. game/officeLife.ts turns this into where someone is at a given minute.
 *
 * The floor (결정 4): the four development teams sit here. 인프라 · 보안 · 인사 · 경영진 work on
 * other floors and only pass by (7-2). 한결 sits at the head of 서비스개발팀; 마도진 has his room.
 */

/** People with a desk on the development floor. */
export const floorPeople = ['angel', 'park', 'seojun', 'yuna', 'sungho', 'haneul', 'jaehyun', 'jiyoon'] as const
export type FloorPerson = (typeof floorPeople)[number]
export const isFloorPerson = (id: string): id is FloorPerson => (floorPeople as readonly string[]).includes(id)

/** On other floors: seen only in passing. */
export const otherFloorPeople: StaffId[] = ['cto', 'taesik', 'bora', 'eunbi']

/** A team's island of desks on the floor view (x in the 1200-wide drawing). */
export interface Island {
  id: 'service' | 'platformData' | 'dataplatform'
  label: string
  from: number
  to: number
  seats: { person: FloorPerson; x: number }[]
  /** Desks nobody sits at (the subsidiary's: the last person's box on them). */
  empty?: number[]
}

export const islands: Island[] = [
  {
    id: 'service',
    label: '서비스개발팀',
    from: 60,
    to: 420,
    seats: [
      { person: 'angel', x: 120 },
      { person: 'park', x: 240 },
      { person: 'seojun', x: 360 },
    ],
  },
  {
    id: 'platformData',
    label: '플랫폼팀 · 데이터팀',
    from: 450,
    to: 810,
    seats: [
      { person: 'yuna', x: 510 },
      { person: 'sungho', x: 630 },
      { person: 'haneul', x: 750 },
    ],
  },
  {
    id: 'dataplatform',
    label: '데이터플랫폼팀',
    from: 840,
    to: 1140,
    seats: [
      { person: 'jaehyun', x: 920 },
      { person: 'jiyoon', x: 1060 },
    ],
  },
]

/** A weekly meeting: weekday 0 = Monday … 4 = Friday, start minute, length in minutes. */
export interface Meeting {
  weekday: number
  at: number
  minutes: number
}

/** How someone's day usually goes (the day's seed adds a little to it). */
export interface Routine {
  /** Earliest arrival (minute of the day); the day adds 0 ~ 15 minutes. */
  arrive: number
  /** Earliest leaving; the day adds 0, 10, 20 or 30 minutes. */
  leave: number
  /** Their team's weekly meeting (in the meeting room). */
  team?: Meeting
  /** No pantry breaks (마도진 has his own coffee). */
  noPantry?: boolean
}

const h = (hour: number, minute = 0) => hour * 60 + minute

/** The whole floor in the meeting room: 한결's weekly meeting on Monday morning (2-4). */
export const weeklyMeeting: Meeting = { weekday: 0, at: h(10), minutes: 30 }

/** The people at the weekly meeting (마도진 has his own meeting upstairs then). */
export const weeklyMeetingPeople: readonly FloorPerson[] = floorPeople

const serviceMeeting: Meeting = { weekday: 2, at: h(14), minutes: 60 }
const platformMeeting: Meeting = { weekday: 3, at: h(11), minutes: 30 }
const dataMeeting: Meeting = { weekday: 1, at: h(15), minutes: 45 }
const dataPlatformMeeting: Meeting = { weekday: 3, at: h(15), minutes: 45 }

/** Each person's day, after their persona (voices.ts): 하늘 comes early, 재현 takes his time … */
export const routines: Record<FloorPerson | 'devil', Routine> = {
  angel: { arrive: h(8, 40), leave: h(18, 30), team: serviceMeeting },
  park: { arrive: h(8, 55), leave: h(18, 10), team: serviceMeeting },
  seojun: { arrive: h(8, 45), leave: h(18), team: serviceMeeting },
  yuna: { arrive: h(8, 50), leave: h(18), team: platformMeeting },
  sungho: { arrive: h(8, 30), leave: h(18), team: dataMeeting },
  haneul: { arrive: h(8, 15), leave: h(17, 50), team: dataMeeting },
  jaehyun: { arrive: h(9), leave: h(18, 20), team: dataPlatformMeeting },
  jiyoon: { arrive: h(8, 55), leave: h(18, 20), team: dataPlatformMeeting },
  // 마도진: in his room early to late, at the executives' meeting on Tuesday morning.
  devil: { arrive: h(8), leave: h(20), team: { weekday: 1, at: h(10), minutes: 60 }, noPantry: true },
}

/** Pantry breaks: how long, and the two windows they can fall in. */
export const pantry = {
  minMinutes: 10,
  maxMinutes: 15,
  morning: [h(10), h(11, 30)] as const,
  afternoon: [h(14), h(16, 30)] as const,
}

/** About one working day in this many, a person is out (외근 or 휴가), from day 4 on. */
export const AWAY_EVERY = 20
export const AWAY_FROM_DAY = 4

// ── 7-2: passing by, and a word at the desk ──

/** People from other floors cross the floor now and then: up to this many times a day each, in these hours. */
export const passes = { max: 2, from: h(10), to: h(17) }

/** How close the player is, for the line someone says (호감도 under 50, under 80, 80 and up). */
export type Closeness = 'low' | 'mid' | 'high'
export const closenessOf = (n: number): Closeness => (n < 50 ? 'low' : n < 80 ? 'mid' : 'high')

/**
 * What someone says when the player clicks them on the floor (OFFICE_LIFE.md 2-3): by how close
 * they are, and while they are fixing an emergency (`busy`). Each in their own voice (voices.ts).
 */
export const floorLines: Record<
  FloorPerson | 'cto' | 'taesik' | 'bora' | 'eunbi',
  Record<Closeness | 'busy', string[]>
> = {
  angel: {
    low: ['어, 왔어요? 모르는 거 있으면 편하게 물어봐요.', '오늘 할 일은 메신저에 정리해 뒀어요. 천천히 봐요.'],
    mid: ['요즘 커밋 메시지가 좋아졌어요. 보고 있어요.', '점심 먹고 졸리면 잠깐 걷고 와요. 괜찮아요.'],
    high: ['든든하다. 오늘도 잘 부탁해요.', '나중에 후배가 들어오면 옆자리를 맡아 줄래요?'],
    busy: ['지금은 잠깐만요. 장애 정리하고 바로 갈게요.', '급한 불부터 끄고요. 이따 봐요.'],
  },
  park: {
    low: ['오 안녕하세요 ㅋㅋ 자리 적응은 좀 됐어요?', '아 맞다, 점심 같이 먹을래요? 저는 제육이요 ㅋㅋ'],
    mid: ['아까 그 버그 제 거였어요 ㅋㅋ 미리 사과드립니다', '오늘 점심 투표 아직 안 했죠? 제육에 한 표 ㅋㅋ'],
    high: ['우리 둘이 짠 코드는 버그가 덜 나요 ㅋㅋ 신기하죠', '퇴근하고 제육 어때요? 오늘은 제가 쏠게요 ㅋㅋ'],
    busy: ['아 지금 불났어요 ㅋㅋ 아니 진짜로요. 이따 얘기해요!', '잠깐만요 로그 보는 중이라 ㅋㅋ ㅠ'],
  },
  seojun: {
    low: ['헐 동기님! 저 오늘 버튼 색 바꿨어요!!', '동기님, 혹시 실장님 지나가셨어요? 저 숨어야 해서요!'],
    mid: ['동기님 이따 같이 퇴근해요! 라면 끓일 거예요!', '대박, 오늘 PR 한 번에 통과했어요!!'],
    high: ['동기님 없었으면 저 벌써 울었을 거예요. 진짜로요!', '우리 나중에 같이 리드 달아요. 약속!!'],
    busy: ['헐 지금 큰일 났어요!! 이따 말해요!', '동기님 잠깐만요, 저 지금 터미널 보는 중!!'],
  },
  yuna: {
    low: ['네. 무슨 일이에요.', 'main 에 바로 push 하는 건 막혀 있어요. 참고로요.'],
    mid: ['오늘 커밋 메시지, 전부 읽을 만했어요.', '브랜치 이름 규칙, 이제 안 틀리시네요.'],
    high: ['당신 PR 은 리뷰가 빨라요. 읽기 쉬워서요.', '…커피 마실래요? 제가 살게요. 이번 한 번.'],
    busy: ['배포가 막혔어요. 30분 안에 풀어요.', '지금은 안 돼요. 끝나고 말해 주세요.'],
  },
  sungho: {
    low: ['에휴, 놀랐네요… 무슨 일 있어요?', '운영 DB 만질 일 있으면 저부터요… 꼭이요.'],
    mid: ['보리차 한 잔 할래요? 따뜻해요…', '요즘 쿼리 짜는 거 보니까 마음이 좀 놓여요…'],
    high: ['오늘 백업도 무사히 끝났어요… 같이 봐 줘서 고마워요.', '에휴, 당신 있으니까 밤에 잠이 좀 와요.'],
    busy: ['지금 데이터가… 에휴, 잠깐만요.', '조금만 있다가요… 지금은 하나도 놓치면 안 돼서요.'],
  },
  haneul: {
    low: ['오! 안녕하세요! 오늘 아침에 7킬로 달렸어요!', '오, 편의점 신상 나왔던데 드셔 보셨어요?'],
    mid: ['오! 어제 리포트 숫자 딱 맞았어요. 기분 최고예요!', '내일 아침에 같이 달릴래요? 다섯 시 반!'],
    high: ['오! 왔어요? 신상 젤리 남겨 뒀어요. 하나는 당신 거!', '숫자 안 맞을 때 같이 봐 줘서 고마웠어요!'],
    busy: ['오, 지금 숫자가 이상해요! 이따 말해요!', '잠깐만요! 배치 다시 돌리는 중이에요!'],
  },
  jaehyun: {
    low: ['음… 안녕하세요. 천천히 하세요.', '음… 몬스테라 새 잎이 났어요. 보실래요?'],
    mid: ['음… 캐시는 냉장고예요. 너무 오래 두면 상해요.', '차 한 잔 하실래요? 급한 일은 기다려 줘요.'],
    high: ['음… 오늘은 당신 덕분에 캐시가 잘 맞아요.', '나중에 몬스테라 하나 떼어 드릴게요. 천천히 자라요.'],
    busy: ['음… 지금은 급해요. 천천히… 아니, 조금 빨리요.', '잠깐만요… 메모리가 차고 있어서요.'],
  },
  jiyoon: {
    low: ['어 안녕하세요! Lag 그래프 보실래요? 농담이에요!', '아 그리고! 커피 머신 고쳐졌대요. 빨리빨리.'],
    mid: ['오늘 Lag 평화로워요. 아 그리고 이번 주말 직관 가요!', '멱등하게요! 아, 그냥 입버릇이에요.'],
    high: ['아 그리고! 다음 홈경기 표 두 장 잡았어요. 같이 가요!', '같이 일하면 리밸런스도 안 무서워요. 진짜로요!'],
    busy: ['지금 Lag 터졌어요! 아 그리고 이따 봐요!', '잠깐만요! 컨슈머 그룹 보는 중!'],
  },
  cto: {
    low: ['음. 지나가는 길이에요. 일은 할 만해요?', '음. 코드 리뷰 몰래 읽고 있어요. 계속해요.'],
    mid: ['음. 요즘 커밋, 괜찮던데요.', '음. 주말에 자전거 타요? 물어만 봤어요.'],
    high: ['음. 기술위원회에 자리 하나 비어 있어요. 생각해 봐요.', '음. 다음 주말 자전거, 아침 일곱 시.'],
    busy: ['음. 지금은 바빠요. 다음에요.', '음. 나중에.'],
  },
  taesik: {
    low: ['…수고.', '…네.'],
    mid: ['서버. 괜찮아요.', '로그. 잘 봤어요.'],
    high: ['…낚시. 이번 주.', '…고마워요.'],
    busy: ['지금은. 안 돼요.', '…나중에.'],
  },
  bora: {
    low: ['방금 그 링크, 누르셨어요? 확인차 물어봤어요.', '비밀번호 바꾼 지 얼마나 됐어요?'],
    mid: ['요즘 키 관리 잘하시던데요. 확인했어요.', '택배 문자 또 왔어요. 안 눌렀어요. 당연히요.'],
    high: ['당신 계정은 걱정 안 해요. 반만요.', '보안 교육 같이 할래요? 당신이면 믿고 맡겨요.'],
    busy: ['지금 대응 중이에요. 나중에요.', '잠깐요. 로그인 기록 보는 중이에요.'],
  },
  eunbi: {
    low: ['안녕하세요! 주급은 금요일 퇴근할 때 들어가요 (공지 참고!).', '사내 행사 일정은 포털에 있어요!'],
    mid: ['분기 평가 준비는 잘 되어 가세요? (응원해요!)', '탕비실 간식 새로 채웠어요 (이번엔 많이요!).'],
    high: ['인사팀 단골 오셨네요! 오늘도 반가워요.', '진급 심사 때 제가 제일 먼저 축하드릴게요 (아직 비밀!).'],
    busy: ['지금은 공지 쓰는 중이라서요! 이따 뵐게요.', '잠깐만요 (일정표 정리 중이에요!).'],
  },
}

// ── 7-4: the subsidiary's floor, and my seat by rank ──

/**
 * 블랙기업 자회사 층 (OFFICE_LIFE.md 4장 결정 5): the same floor with other people. 구태호 팀장 (in
 * 한결's place) and four colleagues; the third island is empty, the boxes of people who left on it.
 * The roles keep their ids (blackCast.ts gives them the subsidiary's names and faces).
 */
export const blackFloorPeople: readonly FloorPerson[] = ['angel', 'park', 'seojun', 'yuna', 'sungho']

export const blackIslands: Island[] = [
  {
    id: 'service',
    label: '개발1팀',
    from: 60,
    to: 420,
    seats: [
      { person: 'angel', x: 120 },
      { person: 'park', x: 240 },
      { person: 'seojun', x: 360 },
    ],
  },
  {
    id: 'platformData',
    label: '개발2팀',
    from: 450,
    to: 810,
    seats: [
      { person: 'yuna', x: 570 },
      { person: 'sungho', x: 690 },
    ],
  },
  { id: 'dataplatform', label: '빈자리 (전임자 짐)', from: 840, to: 1140, seats: [], empty: [920, 1060] },
]

/** The subsidiary's days: in before nine, out late at night (the lights stay on), no team meetings. */
export const blackRoutines: Partial<Record<FloorPerson | 'devil', Routine>> = {
  angel: { arrive: h(7, 50), leave: h(22) },
  park: { arrive: h(8, 20), leave: h(21, 10) },
  seojun: { arrive: h(8, 10), leave: h(21, 30) },
  yuna: { arrive: h(8, 15), leave: h(21) },
  sungho: { arrive: h(8), leave: h(21, 20) },
  devil: { arrive: h(7, 40), leave: h(22, 30), noPantry: true },
}

/** Monday 09:00: 실적 점검 for everyone on the subsidiary's floor (no 주간회의 with a plan). */
export const blackWeeklyMeeting: Meeting = { weekday: 0, at: h(9), minutes: 30 }

/** One short break in the afternoon at the coffee machine. */
export const blackPantry = { minMinutes: 5, maxMinutes: 8, afternoon: [h(15), h(17)] as const }

/** What the subsidiary's people say on the floor while busy (their small talk is `staffById[id].talk`). */
export const blackBusyLines = ['지금 바빠요. 나중에.', '말 걸지 마요. 마감이에요.']

/**
 * My desk in the front row moves with my rank (OFFICE_LIFE.md 2-1): the intern sits at the end of
 * the aisle by the lifts, the lead by the side window. x in the 1200-wide drawing.
 */
export const mySeatX: Record<string, number> = {
  intern: 1010,
  junior: 820,
  mid: 620,
  senior: 420,
  lead: 200,
  cto: 200,
}

/** What that seat is called, for the tag under my desk and the move after a promotion. */
export const mySeatName: Record<string, string> = {
  intern: '통로 끝',
  junior: '복도 쪽',
  mid: '가운데',
  senior: '창가 쪽',
  lead: '창가',
  cto: '창가',
}

/** 7-4 achievements: say a word to everyone with a desk on the head office floor; weekly meetings. */
export const MEETINGS_FOR_ACHIEVEMENT = 10
/** Looking up at the subsidiary's floor at this hour or later (the lights are still on). */
export const LATE_LOOK_MINUTE = h(21)
