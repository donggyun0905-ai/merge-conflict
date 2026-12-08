import type { ActorId, SceneDef, SceneStep } from '../../game/scene'
import { cast } from '../blackCast'
import { parseEventArg } from './events'
import type { CutsceneEntry } from './index'

/**
 * 이사 (STAGE8_PLAN.md 8-7): the moving-day scene the first evening in each home, and the
 * housewarming when colleagues come over (아파트 `손님 초대`). game/house.ts queues them as evening
 * scenes at home; who came is in the queue's `arg` (`who=park,seojun`).
 *
 * Short, like every celebration (학습 원칙 1-1 2번). The housewarming picture shows head-office
 * people, so on the 블랙기업 path it is left out and the scene stays at the door.
 */

const say = (who: ActorId, text: string, mood?: 'smile' | 'surprised' | 'sigh'): SceneStep =>
  mood ? { say: who, text, mood } : { say: who, text }

function moveOfficetel(): SceneDef {
  return {
    id: 'move-officetel',
    title: '이사 · 오피스텔',
    steps: [
      { place: 'street' },
      say('player', '오늘 이사. 짐은 상자 일곱 개가 전부였다.'),
      { art: 'move-officetel' },
      say('player', '첫 상자를 연다. 맨 위에 사원증 줄이 들어 있다.'),
      say('player', '역까지 5분. 내일은 20분 더 자도 된다.'),
      say('angel', '(메시지) 이사 잘 했어요? 지하에 헬스장 있다면서요. 내일 후기 들려줘요!', 'smile'),
    ],
  }
}

function moveTworoom(): SceneDef {
  return {
    id: 'move-tworoom',
    title: '이사 · 투룸 전세',
    steps: [
      { place: 'street' },
      say('player', '전세 계약서에 도장을 찍었다. 방이 두 개다.'),
      { art: 'move-tworoom' },
      say('player', '작은 방에는 책상과 PC만 두기로 했다. 여기는 작업방.'),
      say('player', '침대가 안 보이는 데서 코딩하니까 집중이 다르다.'),
      say('park', '(메시지) 작업방이라니! 사이드 프로젝트 커밋 기대할게요.', 'smile'),
    ],
  }
}

function moveApartment(): SceneDef {
  return {
    id: 'move-apartment',
    title: '이사 · 아파트 전세',
    steps: [
      { place: 'street' },
      say('player', '이삿짐 트럭이 아파트 앞에 섰다.'),
      say('player', '거실 창밖으로 강이 보인다. 아직 실감이 안 난다.'),
      say('angel', '(메시지) 집들이 언제 해요? 다들 기다리고 있어요.', 'smile'),
      say('player', '정리 끝나면 부를게요. 이번엔 진짜로.'),
    ],
  }
}

/** Who came, from the queue's arg (the album shows 박지훈 and 김서준). */
const guestsOf = (arg?: string): ActorId[] => {
  const who = parseEventArg(arg).who
  return (who ? who.split(',') : ['park', 'seojun']).slice(0, 3) as ActorId[]
}

/** What each guest says, in the order they came (closest first). */
const guestLines = [
  '와, 강이 보여요! 출근 25분이라니 부럽다.',
  '집들이 선물은 역시 휴지랑 세제죠.',
  '이 집 소파 자리 제가 맡았어요.',
]

export function housewarming(arg?: string): SceneDef {
  const guests = guestsOf(arg)
  const steps: SceneStep[] = cast.black
    ? [
        { place: 'street' },
        say('player', '집들이가 끝나고, 동료들을 골목 끝까지 배웅했다.'),
        ...guests.map((g, i) => say(g, guestLines[i]!, 'smile')),
        say('player', '와 줘서 고마워요. 내일 회사에서 봬요.'),
      ]
    : [
        { place: 'street' },
        { art: 'move-apartment' },
        say('player', '집들이. 다들 손에 뭔가 하나씩 들고 왔다.'),
        ...guests.map((g, i) => say(g, guestLines[i]!, 'smile')),
        say('player', '와 줘서 고마워요. 건배!'),
      ]
  return { id: 'housewarming', title: '집들이', steps }
}

export const movingCutscenes: CutsceneEntry[] = [
  {
    id: 'move-officetel',
    group: 'big',
    title: '이사 · 오피스텔',
    art: 'move-officetel',
    place: 'street',
    make: moveOfficetel,
  },
  {
    id: 'move-tworoom',
    group: 'big',
    title: '이사 · 투룸 전세',
    art: 'move-tworoom',
    place: 'street',
    make: moveTworoom,
  },
  {
    id: 'move-apartment',
    group: 'big',
    title: '이사 · 아파트 전세',
    place: 'street',
    people: ['angel'],
    make: moveApartment,
  },
  { id: 'housewarming', group: 'daily', title: '집들이', art: 'move-apartment', place: 'street', make: housewarming },
]
