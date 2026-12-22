import type { CutCtx, CutsceneVariant } from '../../game/cutscene'
import type { ActorId, SceneDef, SceneStep } from '../../game/scene'
import { cast } from '../blackCast'
import type { RankId } from '../ranks'
import type { StaffId } from '../staff'
import type { CutsceneEntry } from './index'

/**
 * 이벤트 컷신 (STAGE8_PLAN.md 8-4): 진급 · 대회 입상 · 캡스톤 · 회식 · 휴가. game/eventCuts.ts queues
 * them when the thing happens; the queue's `arg` carries what this file needs (a rank, who asked),
 * so nothing here imports the game (an import cycle empties the cutscene list, see meeting.ts).
 *
 * 학습 원칙 1-1 2번: celebrations are short (a picture and 3 ~ 6 lines), no lessons in them.
 * On the 블랙기업 path the head office's pictures are left out (the people in them are not there),
 * and the lines are the subsidiary's.
 */

const say = (who: ActorId, text: string, mood?: 'smile' | 'surprised' | 'sigh' | 'angry'): SceneStep =>
  mood ? { say: who, text, mood } : { say: who, text }

/** `rank=2&who=park` → { rank: '2', who: 'park' }. */
export function parseEventArg(arg?: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of (arg ?? '').split('&')) {
    const [k, v] = part.split('=')
    if (k && v) out[k] = decodeURIComponent(v)
  }
  return out
}

/** Pictures only at the head office. */
const art = (id: string): SceneStep[] => (cast.black ? [] : [{ art: id }])

// ── 진급 ──

export type PromoRank = Exclude<RankId, 'intern'>
export const promoRanks: PromoRank[] = ['junior', 'mid', 'senior', 'lead', 'cto']

const promoTitle: Record<PromoRank, string> = {
  junior: '주니어 · 새 사원증',
  mid: '미들 · 첫 후배',
  senior: '시니어 · 설계 리뷰',
  lead: '리드 · 팀의 박수',
  cto: 'CTO · 빈 방',
}

const promoHead: Record<PromoRank, SceneStep[]> = {
  junior: [
    { place: 'desk' },
    ...art('promo-junior'),
    say('angel', '새 사원증이에요. 이제 인턴 꼬리표는 떼요.', 'smile'),
    say('seojun', '와, 하늘색 줄이다! 저도 빨리 받고 싶어요.', 'smile'),
    say('player', '목에 거니까 좀 실감 나네요.'),
    say('angel', '오늘은 축하만 해요. 내일부터는 주니어 일이 와요.', 'smile'),
  ],
  mid: [
    { place: 'desk' },
    ...art('promo-mid'),
    say('park', '미들 축하해요! 그리고… 오늘부터 후배가 하나 생겼어요.', 'smile'),
    say('player', '제가 누굴 가르칠 수 있을까요?'),
    say('park', '처음 막혔던 데를 기억하잖아요. 그거면 돼요.', 'smile'),
    say('player', '그럼 저장소 들어가는 것부터 같이 해 봐요.'),
  ],
  senior: [
    { place: 'meetingRoom' },
    ...art('promo-senior'),
    say('yuna', '시니어 첫 설계 리뷰네요. 화이트보드는 오늘 당신 거예요.', 'smile'),
    say('park', '박스랑 화살표, 다들 보고 있어요.'),
    say('player', '그럼 실패했을 때 어디로 돌아가는지부터 그릴게요.'),
    say('yuna', '좋아요. 그걸 먼저 그리는 사람이 시니어예요.', 'smile'),
  ],
  lead: [
    { place: 'desk' },
    ...art('promo-lead'),
    say('angel', '오늘부터 리드예요. 다들, 박수!', 'smile'),
    say('devil', '…축하한다. 이제 네 팀이 늦으면 네 책임이야.'),
    say('player', '알겠습니다. 같이 제때 끝내 볼게요.'),
    say('angel', '처음 왔을 때 git status 만 치던 사람이었는데.', 'smile'),
  ],
  cto: [
    { place: 'bossRoom' },
    ...art('promo-cto'),
    say('player', '빈 CTO 방. 창밖으로 도시가 내려다보인다.'),
    say('player', '책상 위에 낡은 노트북과 쪽지 하나. "다음 사람에게: 사람을 먼저 보세요."'),
    say('player', '처음 출근하던 날이 떠오른다. 여기까지 왔다.'),
  ],
}

/** The subsidiary's version: the same news, said the way they say things there. */
const promoBlack = (rank: PromoRank): SceneStep[] => [
  { place: 'desk' },
  say('angel', `${promoTitle[rank].split(' · ')[0]} 발령 났어요. 축하는 회식 때 하고, 일은 오늘부터예요.`),
  say('devil', '여기서 올라가는 사람 드물어. 계속 그렇게 해.'),
  say('player', '네. 마감부터 지킬게요.'),
]

export const promoSceneId = (rank: PromoRank) => `promo-${rank}`

function promoScene(rank: PromoRank): SceneDef {
  return { id: promoSceneId(rank), title: promoTitle[rank], steps: cast.black ? promoBlack(rank) : promoHead[rank] }
}

// ── 사내 코딩 대회 · 캡스톤 ──

function contestFirst(): SceneDef {
  return {
    id: 'contest-first',
    title: '사내 코딩 대회 1등',
    steps: cast.black
      ? [
          { place: 'meetingRoom' },
          say('devil', '1등? 상금은 받아. 대신 다음 달 마감은 그대로다.'),
          say('angel', '…잘했어요. 여기서 이 말 하는 거 처음이에요.'),
        ]
      : [
          { place: 'meetingRoom' },
          ...art('contest-win'),
          say('angel', '1등! 트로피는 팀 책상에 두기로 해요.', 'smile'),
          say('park', '제 덕분이라고 해 줘요. 응원 제일 크게 했어요.', 'smile'),
          say('seojun', '저 다음엔 같이 나가요. 꼭이요!', 'smile'),
          say('player', '다들 고마워요. 상금으로 커피 쏠게요.'),
        ],
  }
}

function contestPodium(arg?: string): SceneDef {
  const rank = parseEventArg(arg).rank === '3' ? 3 : 2
  return {
    id: 'contest-podium',
    title: '사내 코딩 대회 입상',
    steps: [
      { place: 'meetingRoom' },
      { enter: 'angel', at: 'right', mood: 'smile' },
      say('angel', `${rank}등 축하해요! 다음엔 한 칸만 더 올라가요.`, 'smile'),
      say('player', '틀린 문제부터 다시 풀어 볼게요.'),
    ],
  }
}

function capstoneAward(arg?: string): SceneDef {
  const rank = Number(parseEventArg(arg).rank ?? 1)
  const prize = ['대상', '우수상', '장려상'][rank - 1] ?? '대상'
  return {
    id: 'capstone-award',
    title: '캡스톤 대회 입상',
    steps: cast.black
      ? [
          { place: 'meetingRoom' },
          say('devil', `캡스톤 ${prize}. 자회사 이름으로 나간 거 중에 처음이야.`),
          say('player', '테스트를 끝까지 쓴 덕분이에요.'),
        ]
      : [
          { place: 'meetingRoom' },
          ...art('capstone-win'),
          say('cto', `${prize}입니다. 발표에서 경계값을 먼저 꺼낸 팀은 처음이었어요.`, 'smile'),
          say('devil', '…심사표에 내가 제일 높게 줬다. 말은 안 할 거다.'),
          say('player', '감사합니다. 숨겨진 테스트도 다시 찾아볼게요.'),
        ],
  }
}

function capstoneResult(): SceneDef {
  return {
    id: 'capstone-result',
    title: '캡스톤 대회가 끝나고',
    steps: [
      { place: 'meetingRoom' },
      { enter: 'cto', at: 'right' },
      say('cto', '끝까지 발표한 것만으로 충분해요. 다음엔 테스트를 하나 더 써 와요.'),
      say('player', '숨겨진 테스트가 뭘 봤는지부터 찾아볼게요.'),
    ],
  }
}

// ── 회식 (묶음 `dinner`, 퇴근하고 집에 오기 전) ──

export type DinnerKind = 'team' | 'all'

const dinnerOpen = (c: CutCtx & { kind?: DinnerKind }): SceneStep[] => [
  { place: 'restaurant' },
  ...art(c.kind === 'all' ? 'dinner-all' : 'dinner-team'),
]
const kindOf = (c: CutCtx) => (c.menu === 'all' ? 'all' : 'team') as DinnerKind
const toaster = (c: CutCtx): StaffId => (kindOf(c) === 'all' ? 'devil' : 'angel')

/** 회식 variants (the kind travels in `menu`: team / all). */
export const dinnerVariants: CutsceneVariant[] = [
  {
    id: 'dinner-toast',
    when: () => !cast.black,
    long: (c) => ({
      id: 'dinner-toast',
      title: '회식 · 건배',
      steps: [
        ...dinnerOpen({ ...c, kind: kindOf(c) }),
        say(
          toaster(c),
          kindOf(c) === 'all' ? '오늘은 다들 잘 먹고. 건배는 짧게. 건배.' : '오늘은 쏜 사람 위해서, 건배!',
        ),
        say('park', '건배! 고기는 제가 굽겠습니다.', 'smile'),
        say('player', '잘 먹겠습니다!'),
      ],
    }),
    short: (c) => ({
      id: 'dinner-toast',
      title: '회식 · 건배',
      steps: [...dinnerOpen({ ...c, kind: kindOf(c) }), say(toaster(c), '건배!', 'smile')],
    }),
  },
  {
    id: 'dinner-word',
    when: () => !cast.black,
    long: (c) => ({
      id: 'dinner-word',
      title: '회식 · 한마디',
      steps: [
        ...dinnerOpen({ ...c, kind: kindOf(c) }),
        say(toaster(c), '오늘 쏜 사람, 한마디 해요.', 'smile'),
        say('player', '다들 덕분에 버텼어요. 다음 장애도 같이 막아요.'),
        say('yuna', '장애 얘기는 회식에서 금지예요!', 'smile'),
      ],
    }),
    short: (c) => ({
      id: 'dinner-word',
      title: '회식 · 한마디',
      steps: [...dinnerOpen({ ...c, kind: kindOf(c) }), say('player', '오늘은 일 얘기 금지예요.')],
    }),
  },
  {
    id: 'dinner-choice',
    when: () => !cast.black,
    long: (c) => ({
      id: 'dinner-choice',
      title: '회식 · 마지막 한 점',
      steps: [
        ...dinnerOpen({ ...c, kind: kindOf(c) }),
        say('park', '마지막 한 점 남았어요. 쏜 사람이 먹어야죠.'),
        {
          choose: [
            {
              id: 'eat',
              label: '그럼 감사히 먹을게요.',
              then: [say('park', '역시 오늘의 주인공.', 'smile')],
            },
            {
              id: 'give',
              label: '고기 굽느라 고생한 분이 드세요.',
              then: [say('park', '…감동이에요. 이건 오래 기억할게요.', 'smile')],
            },
          ],
        },
      ],
    }),
    short: (c) => ({
      id: 'dinner-choice',
      title: '회식 · 마지막 한 점',
      steps: [...dinnerOpen({ ...c, kind: kindOf(c) }), say('park', '마지막 한 점은 오늘도 쏜 사람 거예요.', 'smile')],
    }),
  },
  {
    id: 'dinner-black',
    when: () => cast.black,
    long: () => ({
      id: 'dinner-black',
      title: '회식 · 2차',
      steps: [
        { place: 'street' },
        say('devil', '1차는 끝. 2차 노래방 간다. 빠지는 사람 없지?'),
        { art: 'dinner-black' },
        say('angel', '…내일 9시 출근인 거 다들 알죠.', 'sigh'),
        {
          choose: [
            {
              id: 'go',
              label: '따라간다.',
              then: [say('devil', '그래, 그게 사회생활이야.'), say('player', '(내일 아침이 벌써 무겁다.)')],
            },
            {
              id: 'excuse',
              label: '내일 마감이 있어서 먼저 들어가 볼게요.',
              then: [say('devil', '…마감 핑계는 이번 한 번이다.', 'angry')],
            },
          ],
        },
      ],
    }),
  },
]

// ── 휴가 (다음 날 아침) ──

export type VacationKind = 'hotel' | 'trip'

function vacationScene(kind: VacationKind, arg?: string): SceneDef {
  // Nobody asks on the founder path (an office of one); the album shows 박지훈 asking.
  const asked = parseEventArg(arg).who ?? 'park'
  const who = asked === 'none' ? null : (asked as StaffId)
  const hotel = kind === 'hotel'
  return {
    id: `vacation-${kind}`,
    title: hotel ? '호캉스 다음 날' : '제주 다녀온 날',
    steps: [
      { place: 'desk' },
      { art: hotel ? 'vacation-hotel' : 'vacation-jeju' },
      say(
        'player',
        hotel
          ? '어젯밤 호텔 창밖. 휴대폰을 엎어 두니 도시 불빛만 남았다.'
          : '현무암 해변, 바람, 파도 소리. 이틀 동안 노트북을 한 번도 안 열었다.',
      ),
      { place: 'desk' },
      ...(who
        ? [
            { enter: who, at: 'right', mood: 'smile' } as const,
            say(who, hotel ? '얼굴 좋아졌네요. 어디 다녀왔어요?' : '제주 다녀왔다면서요! 귤 사 왔어요?', 'smile'),
            say('player', hotel ? '하루 푹 쉬었어요. 오늘은 머리가 맑아요.' : '귤은 탕비실에 두었어요. 하나씩 드세요.'),
          ]
        : [say('player', '다시 출근. 오늘은 머리가 맑다.')]),
    ],
  }
}

// ── 앨범 ──

export const eventCutscenes: CutsceneEntry[] = [
  ...promoRanks.map((rank): CutsceneEntry => ({
    id: promoSceneId(rank),
    group: 'big',
    title: `진급 · ${promoTitle[rank]}`,
    art: `promo-${rank}`,
    place: rank === 'senior' ? 'meetingRoom' : rank === 'cto' ? 'bossRoom' : 'desk',
    make: () => promoScene(rank),
  })),
  {
    id: 'contest-first',
    group: 'big',
    title: '사내 코딩 대회 1등',
    art: 'contest-win',
    place: 'meetingRoom',
    make: contestFirst,
  },
  {
    id: 'contest-podium',
    group: 'company',
    title: '사내 코딩 대회 입상',
    art: 'place-meetingRoom',
    place: 'meetingRoom',
    people: ['angel'],
    make: contestPodium,
  },
  {
    id: 'capstone-award',
    group: 'big',
    title: '캡스톤 대회 입상',
    art: 'capstone-win',
    place: 'meetingRoom',
    make: capstoneAward,
  },
  {
    id: 'capstone-result',
    group: 'company',
    title: '캡스톤 대회가 끝나고',
    art: 'place-meetingRoom',
    place: 'meetingRoom',
    people: ['cto'],
    make: capstoneResult,
  },
  ...dinnerVariants.map((v): CutsceneEntry => ({
    id: v.id,
    group: 'company',
    title: v.id === 'dinner-black' ? '회식 · 2차 (자회사)' : (v.long({} as CutCtx).title ?? v.id),
    art: v.id === 'dinner-black' ? 'place-street' : 'dinner-team',
    place: v.id === 'dinner-black' ? 'street' : 'restaurant',
    make: (arg?: string) => {
      const a = parseEventArg(arg)
      const c = { menu: a.kind } as CutCtx
      return a.short === '1' && v.short ? v.short(c) : v.long(c)
    },
  })),
  {
    id: 'vacation-hotel',
    group: 'company',
    title: '호캉스 다음 날',
    art: 'vacation-hotel',
    place: 'desk',
    make: (arg) => vacationScene('hotel', arg),
  },
  {
    id: 'vacation-trip',
    group: 'company',
    title: '제주 다녀온 날',
    art: 'vacation-jeju',
    place: 'desk',
    make: (arg) => vacationScene('trip', arg),
  },
]
