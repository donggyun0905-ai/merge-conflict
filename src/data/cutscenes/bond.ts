import type { SceneDef, SceneStep } from '../../game/scene'
import type { StackId } from '../stacks'
import type { StaffId } from '../staff'
import { staffById } from '../staff'
import { cast } from '../blackCast'
import type { CutsceneEntry } from './index'

/**
 * 인연 장면 (STAGE8_PLAN.md 8-1, 8-2): what happens when the player and a person get closer.
 *
 * - 50: a short talk at the pantry, a choice about yourself (nothing rides on it).
 * - 80: "그때 그 사고" — a mistake from their own work. The player guesses what to look at first;
 *   the right guess gives a little 호감도 and practice in their stack (game/bondScenes.ts).
 *   This is the only place a 인연 scene teaches (학습 원칙 1-1 장 2번).
 * - 100: a short celebration on their picture (CUTSCENE_PROMPTS.md 5-1), no lesson.
 *
 * Lines say "팀장님", "실장님", never names: on the 블랙기업 path the same scenes play with the
 * subsidiary's people (the scene engine turns the lines into their way of talking).
 * 8-2 added the other eight people: everyone in the office now has their three scenes.
 */

export const BOND_LEVELS = [50, 80, 100] as const
export type BondLevel = (typeof BOND_LEVELS)[number]
export type BondPerson = Extract<
  StaffId,
  | 'angel'
  | 'devil'
  | 'park'
  | 'seojun'
  | 'yuna'
  | 'cto'
  | 'sungho'
  | 'haneul'
  | 'jaehyun'
  | 'jiyoon'
  | 'taesik'
  | 'bora'
  | 'eunbi'
>

export interface BondStory {
  /** The stack their 80 story is about (practice points for the right guess). */
  stack: StackId
  /** What 인연 100 gives: a title, and a thing for the desk (8-5 draws it). */
  title: string
  gift: { id: string; name: string }
  /** The 80 story in a few words, for the note the player keeps. */
  lesson: { topic: string; story: string; habit: string; reference?: string }
  scenes: Record<BondLevel, SceneDef['steps']>
}

/** The three answers of an 80 story: the right one first in the data, shown in this order. */
function quiz(
  ask: string,
  who: BondPerson,
  right: [string, string],
  wrong1: [string, string],
  wrong2: [string, string],
  order: [number, number, number] = [0, 1, 2],
): SceneStep[] {
  const options = [
    { id: 'right', label: right[0], then: [{ say: who, text: right[1], mood: 'smile' as const }] },
    { id: 'wrong-1', label: wrong1[0], then: [{ say: who, text: wrong1[1] }] },
    { id: 'wrong-2', label: wrong2[0], then: [{ say: who, text: wrong2[1] }] },
  ]
  return [{ say: who, text: ask }, { choose: order.map((i) => options[i]!) }]
}

export const bondStories: Record<BondPerson, BondStory> = {
  angel: {
    stack: 'git',
    title: '한결의 사람',
    gift: { id: 'gift-angel-notebook', name: '첫 코드 리뷰 노트' },
    lesson: {
      topic: '첫 코드 리뷰에서 놓친 것',
      story:
        '할인 계산 함수를 고친 PR 을 diff 와 테스트만 보고 승인했다. 그 함수를 부르는 곳이 한 군데 더 있었고, 거기선 이미 할인을 한 번 하고 넘기고 있어서 금액이 두 번 깎였다.',
      habit: '승인 전에 바뀐 함수 이름으로 부르는 곳을 전부 찾아본다 (grep -rn).',
      reference: 'Git · 하나 전 커밋이 바꾼 것',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'angel', at: 'right', mood: 'smile' },
        { say: 'angel', text: '어, 커피 내리러 왔어요? 같이 마셔요.' },
        { say: 'angel', text: '요즘 일은 좀 익숙해졌어요? 처음엔 다들 정신없거든요.' },
        {
          choose: [
            {
              id: 'fine',
              label: '조금씩 익숙해지고 있어요.',
              then: [{ say: 'angel', text: '다행이다. 그 "조금씩" 이 제일 중요해요.', mood: 'smile' }],
            },
            {
              id: 'lost',
              label: '솔직히 아직 많이 헤매요.',
              then: [{ say: 'angel', text: '저도 그랬어요. 헤맨다는 건 제대로 보고 있다는 뜻이에요.' }],
            },
          ],
        },
        { say: 'angel', text: '막히면 언제든 메신저 줘요. 질문하는 사람이 제일 빨리 늘어요.', mood: 'smile' },
        { exit: 'angel', to: 'right' },
      ],
      80: [
        { place: 'rooftop' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'angel', at: 'right' },
        { say: 'angel', text: '바람 좋다. 옛날 얘기 하나 해 줄까요? 제가 처음 코드 리뷰를 맡았을 때요.' },
        { say: 'angel', text: '동료가 할인 금액을 계산하는 함수를 고쳤어요. diff 는 깔끔했고 테스트도 다 통과했죠.' },
        { say: 'angel', text: '그래서 바로 승인했어요. 그런데 다음 날, 주문 화면에서 금액이 두 번 깎이기 시작했어요.' },
        {
          say: 'angel',
          text: '그 함수를 부르는 곳이 한 군데 더 있었거든요. 거기선 이미 할인을 한 번 하고 넘겨주고 있었어요.',
          mood: 'sigh',
        },
        ...quiz(
          '그때 리뷰어가 당신이었다면, 승인 전에 뭐부터 봤을 것 같아요?',
          'angel',
          ['바뀐 함수를 부르는 곳을 전부 찾아본다', '맞아요. 바뀐 건 함수 하나지만, 영향은 부르는 곳 전부에 가요.'],
          [
            '변수 이름과 들여쓰기를 꼼꼼히 본다',
            '그것도 중요하지만, 이름이 예뻐도 금액은 두 번 깎여요. 부르는 곳을 먼저 봐야 했어요.',
          ],
          ['테스트가 통과했으니 믿고 넘긴다', '그게 바로 제 실수였어요. 테스트는 테스트가 있는 곳만 지켜 줘요.'],
          [1, 0, 2],
        ),
        { say: 'angel', text: '그 뒤로는 승인 전에 꼭 함수 이름으로 검색부터 해요. grep -rn 처럼요.' },
        { say: 'angel', text: '리뷰는 코드를 읽는 게 아니라, 코드가 닿는 곳을 읽는 거예요.', mood: 'smile' },
      ],
      100: [
        { place: 'rooftop' },
        { art: 'bond-angel-100' },
        {
          say: 'angel',
          text: '이거, 제가 처음 코드 리뷰할 때 쓰던 노트예요. 놓친 것들이 다 적혀 있어요.',
          mood: 'smile',
        },
        { say: 'angel', text: '이제 당신한테 주고 싶어요. 저보다 더 잘 쓸 것 같아서요.' },
        { say: 'player', text: '…소중히 쓸게요, 팀장님.' },
        { say: 'angel', text: '든든하다. 앞으로도 잘 부탁해요.', mood: 'smile' },
      ],
    },
  },

  devil: {
    stack: 'leadership',
    title: '실장이 인정한',
    gift: { id: 'gift-devil-pen', name: '만년필' },
    lesson: {
      topic: '무리한 배포 일정',
      story:
        '발표 날짜에 맞추려고 금요일 저녁에 큰 배포를 밀어붙였다. 되돌릴 방법을 정해 두지 않아서, 결제가 멈췄을 때 주말 내내 손으로 고쳐야 했다.',
      habit: '배포 전에 되돌리는 방법 (이전 버전, revert 할 커밋) 부터 정해 두고, 금요일 저녁 배포는 하지 않는다.',
      reference: 'Git · 방금 커밋 되돌리기',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'devil', at: 'right' },
        { say: 'devil', text: '…여기서 마주치네. 물 마시러 왔어.' },
        { say: 'devil', text: '요즘 힘들어 보이던데. 일이 많아서야, 손이 느려서야?' },
        {
          choose: [
            {
              id: 'busy',
              label: '일이 많아서요. 그래도 해낼게요.',
              then: [{ say: 'devil', text: '해낸다는 말은 결과로 해. 그래도 그 태도는 나쁘지 않아.' }],
            },
            {
              id: 'slow',
              label: '아직 손이 느려서요. 연습하고 있어요.',
              then: [{ say: 'devil', text: '솔직하네. 느린 걸 아는 사람은 빨라져. 모르는 사람이 문제지.' }],
            },
          ],
        },
        { say: 'devil', text: '컨디션 관리도 실력이야. 일찍 들어가.' },
        { exit: 'devil', to: 'right' },
      ],
      80: [
        { place: 'meetingRoom' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'devil', at: 'right' },
        { say: 'devil', text: '앉아. 오늘은 내 실수 얘기를 하지. 자주 하는 얘기 아니야.' },
        { say: 'devil', text: '몇 년 전, 대표 발표 날짜에 맞추려고 금요일 저녁에 큰 배포를 밀어붙였어.' },
        { say: 'devil', text: '배포는 됐어. 그리고 한 시간 뒤에 결제가 멈췄지.' },
        { say: 'devil', text: '되돌릴 방법을 아무도 정해 두지 않았어. 주말 내내 손으로 고쳤다.', mood: 'sigh' },
        ...quiz(
          '네가 그날 배포 책임자였다면, 배포 버튼 누르기 전에 뭘 먼저 챙겼겠어?',
          'devil',
          [
            '문제가 생기면 되돌릴 방법부터 정한다',
            '그래. 배포는 앞으로 가는 길보다 돌아오는 길을 먼저 깔아 두는 거야.',
          ],
          ['기능을 하나라도 더 넣어서 보낸다', '그게 내가 한 짓이야. 더 넣을수록 돌아오기 어려워져.'],
          ['고객 공지 문구를 먼저 다듬는다', '공지는 필요하지. 하지만 멈춘 결제는 문구로 안 돌아와.'],
          [2, 0, 1],
        ),
        { say: 'devil', text: '그 뒤로 배포 계획서 첫 줄은 항상 "되돌리는 방법" 이야. 이전 버전, revert 할 커밋.' },
        { say: 'devil', text: '그리고 금요일 저녁 배포는 내 결재에서 안 나가. 이유는 이제 알겠지.' },
      ],
      100: [
        { place: 'bossRoom' },
        { art: 'bond-devil-100' },
        { say: 'devil', text: '이거 받아. 내가 처음 팀을 맡았을 때 산 만년필이야.' },
        { say: 'devil', text: '결재할 때 쓰던 거지. 너도 언젠가 이걸로 사인할 날이 올 거야.' },
        { say: 'player', text: '…감사합니다, 실장님.' },
        { say: 'devil', text: '고맙단 말은 됐어. 계속 이렇게만 해.', mood: 'smile' },
      ],
    },
  },

  park: {
    stack: 'sql',
    title: '점심 메이트',
    gift: { id: 'gift-park-coupon', name: '제육 맛집 쿠폰 액자' },
    lesson: {
      topic: 'N+1 쿼리',
      story:
        '주문 목록을 보여 줄 때 주문마다 회원을 따로 조회했다. 주문이 100건이면 쿼리가 101번 나가서, 이벤트 날 목록 화면이 멈췄다.',
      habit: '목록을 그리기 전에 쿼리가 몇 번 나가는지 세어 보고, 필요하면 JOIN 한 번으로 같이 가져온다.',
      reference: 'SQL · 제보에 회원 이름 붙이기',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'park', at: 'right', mood: 'smile' },
        { say: 'park', text: '오 마침 잘 왔다 ㅋㅋ 오늘 점심 뭐 먹을지 투표 중이었거든요.' },
        { say: 'park', text: '아 맞다, 근데 혹시 매운 거 잘 먹어요?' },
        {
          choose: [
            {
              id: 'spicy',
              label: '매운 거 좋아해요.',
              then: [{ say: 'park', text: '와 찐이다 ㅋㅋ 그럼 오늘 제육 확정입니다.', mood: 'smile' }],
            },
            {
              id: 'mild',
              label: '조금 약해요.',
              then: [{ say: 'park', text: '괜찮아요 ㅋㅋ 그 집 덜 맵게도 해 줘요. 저는 늘 제육이지만요.' }],
            },
          ],
        },
        { say: 'park', text: '밥은 같이 먹어야 맛있죠. 열두 시에 데리러 갈게요 ㅋㅋ' },
        { exit: 'park', to: 'right' },
      ],
      80: [
        { place: 'street' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'park', at: 'right' },
        { say: 'park', text: '퇴근길에 이런 얘기 좀 그렇지만 ㅋㅋ 제 흑역사 하나 들려줄게요.' },
        { say: 'park', text: '주문 목록 화면을 만들었는데, 주문마다 회원 이름을 따로 조회했거든요.' },
        { say: 'park', text: '테스트 데이터는 주문 3건이라 멀쩡했어요. 근데 이벤트 날 주문이 수천 건 쌓이니까…' },
        {
          say: 'park',
          text: '목록 하나 여는 데 쿼리가 수천 번 나가서 화면이 그냥 멈췄어요 ㅋㅋ 웃을 일이 아닌데.',
          mood: 'sigh',
        },
        ...quiz(
          '그때 제 옆자리였으면 뭐부터 보라고 했을 것 같아요?',
          'park',
          [
            '화면 하나에 쿼리가 몇 번 나가는지 센다',
            '정답 ㅋㅋ 세어 보니까 주문 수 + 1 번이었어요. 그걸 N+1 이라고 부르더라고요.',
          ],
          ['DB 서버를 더 큰 걸로 바꾼다', '그거 실제로 먼저 했다가 돈만 썼어요 ㅋㅋ 쿼리 수가 그대로라 소용없었어요.'],
          ['화면에 로딩 표시를 넣는다', '사용자는 덜 답답하겠지만 ㅋㅋ 쿼리는 여전히 수천 번이에요.'],
          [1, 2, 0],
        ),
        { say: 'park', text: '결국 주문이랑 회원을 JOIN 한 번으로 같이 가져오게 고쳤어요. 쿼리 하나로 끝.' },
        { say: 'park', text: '그 뒤로는 목록 만들면 쿼리 개수부터 세요. 습관이 됐어요 ㅋㅋ' },
      ],
      100: [
        { place: 'restaurant' },
        { art: 'bond-park-100' },
        { say: 'park', text: '아 그리고 이거 ㅋㅋ 사장님이 단골한테만 주는 쿠폰인데, 액자에 넣어 왔어요.' },
        { say: 'park', text: '제육 메이트 인증서예요. 책상에 꼭 걸어 둬요.', mood: 'smile' },
        { say: 'player', text: '이거 진짜 걸어 둘게요.' },
        { say: 'park', text: '내일도 열두 시 ㅋㅋ 약속이에요.', mood: 'smile' },
      ],
    },
  },

  seojun: {
    stack: 'git',
    title: '인턴 동기',
    gift: { id: 'gift-seojun-photo', name: '동기 사진 액자' },
    lesson: {
      topic: '같이 헤맨 merge 충돌',
      story:
        '둘이 같은 파일의 같은 줄을 고치고 merge 했더니 충돌이 났다. 충돌 표시 (<<<<<<<, =======, >>>>>>>) 를 지우지 않고 그대로 커밋해서 빌드가 깨졌다.',
      habit: '충돌이 나면 표시 사이의 두 내용을 읽고 남길 것을 정한 뒤, 표시를 지우고 git status 로 확인하고 커밋한다.',
      reference: 'Git · 충돌',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'seojun', at: 'right', mood: 'smile' },
        { say: 'seojun', text: '헐 동기님! 여기 계셨어요? 저 오늘 실장님이랑 엘리베이터 같이 탔어요!!' },
        { say: 'seojun', text: '숨도 못 쉬었어요. 동기님은 실장님 안 무서워요?' },
        {
          choose: [
            {
              id: 'scary',
              label: '저도 무서워요.',
              then: [{ say: 'seojun', text: '역시!! 우리 동기 맞네요. 같이 버텨요!', mood: 'smile' }],
            },
            {
              id: 'fine',
              label: '생각보다 괜찮던데요?',
              then: [{ say: 'seojun', text: '대박, 동기님 멘탈 뭐예요? 비결 좀 알려 줘요!' }],
            },
          ],
        },
        { say: 'seojun', text: '아 맞다, 오늘 저녁에 라면 끓일 건데… 언제 한번 놀러 와요!' },
        { exit: 'seojun', to: 'right' },
      ],
      80: [
        { place: 'meetingRoom' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'seojun', at: 'right' },
        { say: 'seojun', text: '동기님, 우리 입사 첫 달에 같이 사고 친 거 기억나요?' },
        { say: 'seojun', text: '둘이 같은 파일의 같은 줄을 고쳤잖아요. merge 하니까 충돌이 났고요.' },
        {
          say: 'seojun',
          text: '저는 그 이상한 화살표 표시들을 그냥 둔 채로 커밋했어요. 빌드 바로 깨졌죠!!',
          mood: 'sigh',
        },
        { say: 'seojun', text: '팀장님이 웃으면서 같이 봐 주셨는데, 저 그날 진짜 울 뻔했어요.' },
        ...quiz(
          '근데 동기님이라면 그 충돌, 뭐부터 했을 것 같아요?',
          'seojun',
          [
            '표시 사이의 두 내용을 읽고 남길 것을 정한다',
            '헐 맞아요!! <<<<<<< 와 >>>>>>> 사이 두 쪽을 읽고 고르는 게 먼저였어요.',
          ],
          ['내 쪽 내용으로 그냥 덮어쓴다', '그러면 제가 고친 게 날아가요!! 둘 다 읽어 봐야 해요.'],
          ['브랜치를 지우고 처음부터 다시 한다', '저도 그러고 싶었는데요 ㅠ 그럼 하루치 일이 다 날아가요.'],
          [2, 1, 0],
        ),
        { say: 'seojun', text: '그다음에 표시를 지우고, git status 로 확인하고, 커밋! 이 순서예요.' },
        { say: 'seojun', text: '이제 충돌 나도 안 무서워요. 동기님이랑 같이 헤매 봐서요!', mood: 'smile' },
      ],
      100: [
        { place: 'rooftop' },
        { art: 'bond-seojun-100' },
        { say: 'seojun', text: '동기님, 이거요! 입사 첫날 로비에서 찍은 사진, 액자에 넣었어요!!' },
        { say: 'seojun', text: '그때 우리 둘 다 표정 완전 얼어 있죠. 대박이에요.', mood: 'smile' },
        { say: 'player', text: '이게 벌써 추억이네요.' },
        { say: 'seojun', text: '앞으로도 계속 동기 해요. 라면은 제가 끓일게요!', mood: 'smile' },
      ],
    },
  },

  yuna: {
    stack: 'git',
    title: '깔끔한 커밋',
    gift: { id: 'gift-yuna-cheatsheet', name: '손글씨 Git 치트시트' },
    lesson: {
      topic: 'force push',
      story:
        '내 브랜치를 정리하고 force push 했는데, 그 사이 동료가 같은 브랜치에 올린 커밋 2개가 사라졌다. 동료의 로컬 reflog 에 남아 있어서 되살렸다.',
      habit: '남과 같이 쓰는 브랜치에는 force push 하지 않는다. 사라진 커밋은 reflog 에서 먼저 찾는다.',
      reference: 'Git · reset 으로 날린 커밋 되살리기',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'yuna', at: 'right' },
        { say: 'yuna', text: '컵 정리 중이에요. 손잡이 방향이 다 달라서.' },
        { say: 'yuna', text: '하나만 물어볼게요. 책상 정리는 자주 하는 편이에요?' },
        {
          choose: [
            {
              id: 'tidy',
              label: '매일 퇴근 전에 해요.',
              then: [{ say: 'yuna', text: '좋네요. 커밋도 그렇게 하면 돼요. 매일, 작게.', mood: 'smile' }],
            },
            {
              id: 'messy',
              label: '솔직히 잘 안 해요.',
              then: [{ say: 'yuna', text: '정직하네요. 그럼 커밋만이라도 깔끔하게. 그건 제가 봐 줄게요.' }],
            },
          ],
        },
        { say: 'yuna', text: '정리는 남을 위해서가 아니에요. 다음 날의 나를 위해서예요.' },
        { exit: 'yuna', to: 'right' },
      ],
      80: [
        { place: 'street' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'yuna', at: 'right' },
        { say: 'yuna', text: '제 실수 하나 말해 줄게요. 3년 전이에요.' },
        { say: 'yuna', text: '커밋을 깔끔하게 정리하고 싶어서, 브랜치를 다듬은 다음 force push 했어요.' },
        { say: 'yuna', text: '문제는, 그 사이에 동료가 같은 브랜치에 커밋 2개를 올렸다는 거였어요.' },
        { say: 'yuna', text: '그 커밋 2개가 원격에서 사라졌어요. 정리하려다 남의 일을 지운 거죠.', mood: 'sigh' },
        ...quiz(
          '그 상황이면, 사라진 커밋을 찾으려고 뭐부터 볼 거예요?',
          'yuna',
          [
            '동료 컴퓨터의 git reflog 를 본다',
            '정답. reflog 에는 브랜치가 가리켰던 커밋이 다 남아요. 거기서 되살렸어요.',
          ],
          ['git log 를 다시 본다', 'log 는 지금 브랜치에서 닿는 커밋만 보여 줘요. 사라진 건 거기 없어요.'],
          ['원격 저장소를 새로 clone 한다', '원격에서 지워진 걸 원격에서 받으면, 똑같이 없어요.'],
          [1, 0, 2],
        ),
        { say: 'yuna', text: '그 뒤로 규칙 두 개. 남과 같이 쓰는 브랜치에는 force push 금지.' },
        { say: 'yuna', text: '사라진 커밋은 reflog 부터. 당황하지 말고요.' },
      ],
      100: [
        { place: 'desk' },
        { art: 'bond-yuna-100' },
        { say: 'yuna', text: '이거요. 제가 손으로 쓴 Git 치트시트예요. 한 장에 다 넣느라 오래 걸렸어요.' },
        { say: 'yuna', text: '당신 커밋, 요즘 제일 읽기 편해요. 그래서 주는 거예요.', mood: 'smile' },
        { say: 'player', text: '그 말 들으니까 진짜 기쁘네요.' },
        { say: 'yuna', text: '…저도요. 앞으로도 깔끔하게. 같이.', mood: 'smile' },
      ],
    },
  },
  cto: {
    stack: 'leadership',
    title: 'CTO 의 자전거 친구',
    gift: { id: 'gift-cto-sticker', name: '낡은 노트북 스티커' },
    lesson: {
      topic: '오래된 장애 회고',
      story:
        '새벽에 결제 서버가 멈췄다. 회고에서 설정 파일을 잘못 올린 사람만 탓했고, 리뷰 없이 운영에 바로 올라가는 길은 그대로 두었다. 반년 뒤 다른 사람이 똑같은 장애를 냈다.',
      habit: '회고의 첫 질문은 "누가" 가 아니라 "무엇이 그 실수를 쉽게 만들었나" 다. 그 길을 막는 일을 할 일로 남긴다.',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'cto', at: 'right' },
        { say: 'cto', text: '음. 커피예요? 나도.' },
        { say: 'cto', text: '하나 물어봐도 돼요? 코드 짤 때, 먼저 짜요, 먼저 생각해요?' },
        {
          choose: [
            {
              id: 'think',
              label: '먼저 생각하고 짜요.',
              then: [{ say: 'cto', text: '음. 좋네요. 너무 오래 생각하면 커피가 식는다는 것만 빼면.', mood: 'smile' }],
            },
            {
              id: 'code',
              label: '일단 짜 보면서 생각해요.',
              then: [{ say: 'cto', text: '음. 그것도 방법이에요. 지운 코드를 아까워하지만 않으면.' }],
            },
          ],
        },
        { say: 'cto', text: '주말에 자전거 타요? …안 타도 돼요. 그냥 물어봤어요.' },
        { exit: 'cto', to: 'right' },
      ],
      80: [
        { place: 'meetingRoom' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'cto', at: 'right' },
        { say: 'cto', text: '음. 앉아요. 오래된 장애 얘기 하나 할게요. 이 회사 초창기 거.' },
        { say: 'cto', text: '새벽에 결제 서버가 멈췄어요. 원인은 한 사람이 설정 파일을 잘못 올린 거였고.' },
        {
          say: 'cto',
          text: '회고 자리에서 다들 그 사람만 봤어요. 나도 그랬고. 그 사람은 몇 달 뒤에 그만뒀어요.',
          mood: 'sigh',
        },
        { say: 'cto', text: '그리고 반년 뒤에, 똑같은 장애가 또 났어요. 이번엔 다른 사람이.' },
        ...quiz(
          '음. 왜 또 났을까요? 그 회고에서 뭘 먼저 물었어야 했을까요?',
          'cto',
          [
            '그 실수를 쉽게 만든 구조가 뭐였는지 묻는다',
            '음. 맞아요. 리뷰 없이 운영에 바로 올라가는 길이 그대로 있었어요.',
          ],
          ['누가 실수했는지 정확히 기록한다', '그건 첫 회고에서 이미 했어요. 그래서 또 났죠.'],
          ['다음엔 더 조심하자고 다 같이 다짐한다', '다짐은 반년 가요. 정확히 반년.'],
          [2, 0, 1],
        ),
        {
          say: 'cto',
          text: '그 뒤로 회고 첫 질문은 "누가" 가 아니라 "무엇이" 예요. 설정 파일도 리뷰 없이는 못 올리게 바꿨고.',
        },
        { say: 'cto', text: '사람을 고치는 것보다 길을 고치는 게 빨라요. 그리고 덜 아파요.', mood: 'smile' },
      ],
      100: [
        { place: 'street' },
        { art: 'bond-cto-100' },
        { say: 'cto', text: '음. 이거요. 내 노트북에 붙어 있던 스티커. 십 년 된 거.', mood: 'smile' },
        { say: 'cto', text: '자전거 같이 타 줄 사람이 생겨서요. 주는 거예요.' },
        { say: 'player', text: '다음 주말에도 같이 타요.' },
        { say: 'cto', text: '음. 좋아요. 이번엔 안 기다려 줄 거예요.', mood: 'smile' },
      ],
    },
  },

  sungho: {
    stack: 'sql',
    title: '백업 지킴이',
    gift: { id: 'gift-sungho-thermos', name: '보리차 보온병' },
    lesson: {
      topic: '되살려 본 적 없는 백업',
      story:
        '매일 새벽 백업이 돌았고 성공 메일도 왔다. 디스크가 고장 나 백업에서 되살리려 하자 파일이 열리지 않았다. 몇 달 동안 반쯤 쓰다 만 백업이 "성공" 으로 쌓이고 있었다.',
      habit: '한 달에 한 번 백업으로 빈 DB 에 실제로 되살려 보고, 행 수를 세어 원본과 비교한다.',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'sungho', at: 'right' },
        { say: 'sungho', text: '에휴, 깜짝이야… 보리차 끓이고 있었어요. 한 잔 줄까요?' },
        { say: 'sungho', text: '요즘 밤에 잠은 잘 자요? …이 일 하다 보면 다들 못 자더라고요.' },
        {
          choose: [
            {
              id: 'sleep',
              label: '잘 자요.',
              then: [{ say: 'sungho', text: '다행이에요… 그게 제일 중요해요. 진짜로요.', mood: 'smile' }],
            },
            {
              id: 'awake',
              label: '가끔 일 생각나서 깨요.',
              then: [{ say: 'sungho', text: '에휴… 저도 그래요. 그럴 땐 보리차예요. 이거 들고 가요.' }],
            },
          ],
        },
        { say: 'sungho', text: '데이터 걱정은 저한테 넘기고… 퇴근하면 잊어버려요.' },
        { exit: 'sungho', to: 'right' },
      ],
      80: [
        { place: 'meetingRoom' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'sungho', at: 'right' },
        { say: 'sungho', text: '에휴… 오늘은 제 부끄러운 얘기 하나 할게요. 아무한테나 안 하는 건데…' },
        { say: 'sungho', text: '예전 회사에서요, 매일 새벽에 백업이 돌았어요. 성공 메일도 매일 왔고요.' },
        { say: 'sungho', text: '그러다 디스크가 고장 나서 백업으로 되살리려고 했는데… 파일이 열리질 않았어요.' },
        {
          say: 'sungho',
          text: '몇 달 동안 반쯤 쓰다 만 파일이 매일 "성공" 으로 쌓이고 있었던 거예요…',
          mood: 'sigh',
        },
        ...quiz(
          '…그때 제가 평소에 뭘 했어야 했을까요?',
          'sungho',
          ['백업으로 실제로 되살려 보는 연습을 정기적으로 한다', '…네. 되살려 본 적 없는 백업은 백업이 아니더라고요.'],
          ['백업을 하루에 두 번 돌린다', '에휴… 깨진 걸 두 번 만들었겠죠. 저도 처음엔 그 생각부터 했어요.'],
          ['백업 파일 크기가 0 이 아닌지만 본다', '크기는 멀쩡했어요… 반쯤 쓰다 만 파일도 꽤 크거든요.'],
          [1, 2, 0],
        ),
        { say: 'sungho', text: '그 뒤로 한 달에 한 번, 백업으로 빈 DB 에 되살려 보고 행 수를 세어 봐요.' },
        { say: 'sungho', text: '번거롭죠… 그래도 그날 밤 같은 건 다시 겪고 싶지 않아서요.' },
      ],
      100: [
        { place: 'desk' },
        { art: 'bond-sungho-100' },
        { say: 'sungho', text: '보리차예요… 서버실 앞이라 좀 춥죠. 따뜻할 때 마셔요.' },
        {
          say: 'sungho',
          text: '그리고 이 보온병, 가져가요. 제가 쓰던 거랑 똑같은 걸로 하나 더 샀어요.',
          mood: 'smile',
        },
        { say: 'player', text: '이제 백업 확인할 때마다 생각날 것 같아요.' },
        { say: 'sungho', text: '에휴… 그럼 됐어요. 그거면 저도 마음 놓고 잘 수 있어요.', mood: 'smile' },
      ],
    },
  },

  haneul: {
    stack: 'python',
    title: '새벽 러닝 크루',
    gift: { id: 'gift-haneul-sticker', name: '편의점 신상 스티커' },
    lesson: {
      topic: '숫자 0.1% 차이',
      story:
        '매출 집계 배치 결과가 재무팀 숫자와 0.1% 달랐다. 반올림 차이라 여기고 석 달을 넘겼는데, 금액에 쉼표가 든 줄을 숫자로 못 바꿔 조용히 건너뛰고 있었다.',
      habit: '배치 끝에 읽은 줄 · 쓴 줄 · 건너뛴 줄 수와 건너뛴 이유를 남기고, 원본 줄 수와 맞는지 본다.',
      reference: 'Python · 숫자가 아닌 값 건너뛰기',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'haneul', at: 'right', mood: 'smile' },
        { say: 'haneul', text: '오! 마침 잘 왔어요. 편의점 신상 젤리 사 왔는데 하나 먹어 볼래요?' },
        { say: 'haneul', text: '근데 아침형이에요, 저녁형이에요? 저는 다섯 시 반에 일어나요!' },
        {
          choose: [
            {
              id: 'morning',
              label: '저도 아침형이에요.',
              then: [{ say: 'haneul', text: '오! 그럼 언제 같이 달려요. 강변 새벽 공기 진짜 좋아요!', mood: 'smile' }],
            },
            {
              id: 'night',
              label: '완전 저녁형이에요.',
              then: [{ say: 'haneul', text: '오, 그럼 우리 하루를 반씩 나눠 쓰는 거네요! 퇴근할 때 바통 넘길게요.' }],
            },
          ],
        },
        { say: 'haneul', text: '젤리 맛 어때요? 별로면 솔직하게요! 신상은 제가 다 기록하거든요.' },
        { exit: 'haneul', to: 'right' },
      ],
      80: [
        { place: 'street' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'haneul', at: 'right' },
        { say: 'haneul', text: '오, 같은 방향이네요! 걸으면서 제 사고 얘기 하나 해도 돼요?' },
        { say: 'haneul', text: '입사하고 처음 맡은 게 매일 매출 집계 배치였어요. 결과가 재무팀 숫자랑 0.1% 달랐어요.' },
        { say: 'haneul', text: '다들 반올림 차이일 거라고 했어요. 저도 그런가 보다 하고 석 달을 넘겼고요.' },
        {
          say: 'haneul',
          text: '근데 아니었어요. 금액에 쉼표가 들어간 줄을 숫자로 못 바꿔서, 조용히 건너뛰고 있었던 거예요.',
          mood: 'sigh',
        },
        ...quiz(
          '오, 질문! 그 0.1%, 제가 처음에 뭘 봤어야 했을까요?',
          'haneul',
          ['들어온 줄 수와 집계에 쓴 줄 수를 비교한다', '오! 정답! 세어 보니까 매일 몇십 줄씩 비어 있었어요.'],
          ['반올림 방식을 바꿔 본다', '저도 그거부터 했어요! 근데 0.1% 는 그대로였어요.'],
          ['재무팀 숫자가 틀렸다고 알린다', '헉, 그랬으면 큰일 날 뻔했어요. 틀린 건 제 쪽이었거든요.'],
          [0, 2, 1],
        ),
        { say: 'haneul', text: '그 뒤로 배치 끝에 꼭 남겨요. 읽은 줄, 쓴 줄, 건너뛴 줄. 건너뛴 건 이유까지요.' },
        { say: 'haneul', text: '0.1% 는 작지 않아요. 그 안에 꼭 이유가 있어요!', mood: 'smile' },
      ],
      100: [
        { place: 'street' },
        { art: 'bond-haneul-100' },
        { say: 'haneul', text: '오! 따라왔다! 오늘 기록 좋은데요?', mood: 'smile' },
        { say: 'haneul', text: '이거요, 편의점 신상 스티커! 한정판이라 세 군데 돌았어요.' },
        { say: 'player', text: '새벽에 달리는 것도 이제 좀 좋아졌어요.' },
        { say: 'haneul', text: '오! 그럼 이제 정식 새벽 러닝 크루예요. 내일 다섯 시 반!', mood: 'smile' },
      ],
    },
  },

  jaehyun: {
    stack: 'redis',
    title: '캐시는 냉장고',
    gift: { id: 'gift-jaehyun-monstera', name: '작은 몬스테라' },
    lesson: {
      topic: '캐시 TTL 동시 만료',
      story:
        '메인 화면 상품 목록 캐시를 자정에 한꺼번에 넣고 TTL 을 모두 1시간으로 걸었다. 새벽 1시에 한꺼번에 만료되자 요청이 전부 DB 로 몰려 DB 가 쓰러졌다.',
      habit: 'TTL 에 무작위로 몇 분씩 더해 만료 시간을 흩어 놓는다. 한꺼번에 넣는 키일수록 더 신경 쓴다.',
      reference: 'Redis · 만료 없는 키 찾고 걸기',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'jaehyun', at: 'right' },
        { say: 'jaehyun', text: '음… 차 우리는 중이에요. 기다리는 시간도 맛의 일부라서요.' },
        { say: 'jaehyun', text: '하나 물어봐도 돼요? 식물 키워 본 적 있어요?' },
        {
          choose: [
            {
              id: 'plant',
              label: '네, 작은 화분 하나 있어요.',
              then: [
                {
                  say: 'jaehyun',
                  text: '음… 좋네요. 물은 자주 말고, 흙이 마르면 그때. 코드도 비슷해요.',
                  mood: 'smile',
                },
              ],
            },
            {
              id: 'noplant',
              label: '키우면 다 죽어요.',
              then: [{ say: 'jaehyun', text: '음… 다들 너무 아껴서 그래요. 물을 너무 자주 줘서요. 천천히 해요.' }],
            },
          ],
        },
        { say: 'jaehyun', text: '차 다 됐네요. 한 잔 같이 해요. 급한 일은… 차 마시는 동안은 기다려 줘요.' },
        { exit: 'jaehyun', to: 'right' },
      ],
      80: [
        { place: 'desk' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'jaehyun', at: 'right' },
        { say: 'jaehyun', text: '음… 몬스테라 잎 닦다가 생각났는데요. 제 캐시 사고 얘기 해 줄까요?' },
        {
          say: 'jaehyun',
          text: '메인 화면 상품 목록을 캐시에 넣었어요. 유통기한, 그러니까 TTL 을 전부 딱 1시간으로요.',
        },
        { say: 'jaehyun', text: '자정에 한꺼번에 넣었으니, 새벽 1시에 한꺼번에 상했죠. 냉장고가 통째로 빈 거예요.' },
        { say: 'jaehyun', text: '그 순간 요청이 전부 DB 로 몰려서… DB 가 쓰러졌어요.', mood: 'sigh' },
        ...quiz(
          '음… 당신이라면 뭘 바꿨을 것 같아요?',
          'jaehyun',
          [
            'TTL 에 조금씩 다른 값을 더해 만료 시간을 흩어 놓는다',
            '음… 맞아요. 유통기한이 조금씩 다르면, 한꺼번에 상하지 않아요.',
          ],
          [
            'TTL 을 없애서 영원히 두게 한다',
            '음… 그러면 상한 걸 계속 꺼내 먹게 돼요. 가격이 바뀌어도 옛날 가격이 나와요.',
          ],
          ['DB 서버를 더 크게 만든다', '음… 그건 다음 번에 더 크게 쓰러지는 거예요. 몰리는 게 문제라서요.'],
          [2, 0, 1],
        ),
        { say: 'jaehyun', text: '그 뒤로는 1시간에 몇 분씩 무작위로 더해요. EXPIRE 걸 때 숫자를 조금씩 다르게요.' },
        { say: 'jaehyun', text: '음… 한꺼번에 하면 꼭 한꺼번에 탈이 나요. 캐시도, 사람도요.', mood: 'smile' },
      ],
      100: [
        { place: 'desk' },
        { art: 'bond-jaehyun-100' },
        {
          say: 'jaehyun',
          text: '음… 이거요. 제 몬스테라에서 떼어 키운 거예요. 뿌리가 나서 화분에 옮겼어요.',
          mood: 'smile',
        },
        { say: 'jaehyun', text: '물은 일주일에 한 번. 흙이 마르면 그때요. 천천히 자라요.' },
        { say: 'player', text: '잘 키워 볼게요. 이건 유통기한 없죠?' },
        { say: 'jaehyun', text: '음… 없어요. 그래서 좋아요. 오래 같이 가요.', mood: 'smile' },
      ],
    },
  },

  jiyoon: {
    stack: 'kafka',
    title: '멱등하게',
    gift: { id: 'gift-jiyoon-cheatsheet', name: '손글씨 Kafka 치트시트 액자' },
    lesson: {
      topic: '컨슈머 리밸런스 폭풍',
      story:
        '컨슈머가 메시지마다 느린 외부 API 를 불러, 가져온 묶음 하나를 처리하는 데 몇 분씩 걸렸다. Kafka 가 그 컨슈머를 죽은 줄 알고 그룹에서 빼면서 리밸런스가 하루 종일 돌았고, 같은 주문이 여러 번 처리됐다.',
      habit:
        '한 번에 가져오는 양을 줄여 처리 시간을 짧게 두고, 같은 메시지가 두 번 와도 괜찮게 (멱등하게) 만든다. Lag 과 함께 리밸런스 횟수를 본다.',
      reference: 'Kafka · 읽고 난 뒤 밀린 양',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'jiyoon', at: 'right', mood: 'smile' },
        { say: 'jiyoon', text: '어 안녕하세요! 커피요? 저 지금 세 잔째예요. 아 그리고!' },
        { say: 'jiyoon', text: '축구 봐요? 이번 주말 직관 가는데, 응원하는 팀 있어요?' },
        {
          choose: [
            {
              id: 'football',
              label: '가끔 봐요.',
              then: [
                {
                  say: 'jiyoon',
                  text: '오 진짜요?! 그럼 언제 같이 직관 가요. 소리 지르는 건 공짜예요!',
                  mood: 'smile',
                },
              ],
            },
            {
              id: 'nofootball',
              label: '잘 몰라요.',
              then: [{ say: 'jiyoon', text: '괜찮아요! 규칙 몰라도 재밌어요. 골 들어가면 일어나면 돼요. 바로바로.' }],
            },
          ],
        },
        { say: 'jiyoon', text: '아 그리고 Lag 그래프 보다가 왔어요. 오늘은 평화로워요. 이럴 때 커피 한 잔 더!' },
        { exit: 'jiyoon', to: 'right' },
      ],
      80: [
        { place: 'restaurant' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'jiyoon', at: 'right' },
        { say: 'jiyoon', text: '여기 국밥 진짜 빨리 나와요. 아 그리고! 제 사고 얘기 해 줄게요. 빨리빨리.' },
        { say: 'jiyoon', text: '주문 이벤트를 처리하는 컨슈머가 있었어요. 메시지 하나마다 외부 API 를 불렀고요.' },
        {
          say: 'jiyoon',
          text: '그 API 가 느려지니까 한 묶음 처리에 몇 분씩 걸렸어요. Kafka 는 그 컨슈머가 죽은 줄 알고 그룹에서 뺐고요.',
        },
        {
          say: 'jiyoon',
          text: '파티션이 다른 컨슈머로 넘어가고, 걔도 느려서 또 빠지고. 리밸런스가 하루 종일 돌았어요. 같은 주문도 여러 번 처리됐고요.',
          mood: 'sigh',
        },
        ...quiz(
          '아 그리고 질문! 제가 제일 먼저 고쳐야 했던 건 뭘까요?',
          'jiyoon',
          [
            '한 번에 가져오는 양을 줄이고, 처리를 멱등하게 만든다',
            '그쵸! 묶음은 작게, 처리는 짧게, 그리고 두 번 와도 괜찮게. 멱등하게요!',
          ],
          ['컨슈머 수를 두 배로 늘린다', '저도 그거 했어요! 근데 느린 애가 두 배가 되니까 리밸런스도 두 배였어요.'],
          ['토픽을 지우고 새로 만든다', '헉, 그럼 밀린 주문이 다 사라져요! 그건 진짜 마지막 수단이에요.'],
          [1, 2, 0],
        ),
        { say: 'jiyoon', text: '그 뒤로 Lag 그래프 옆에 리밸런스 횟수도 같이 봐요. 그게 튀면 처리 시간부터 의심해요.' },
        { say: 'jiyoon', text: '아 그리고 국밥 식기 전에 드세요! 바로바로!', mood: 'smile' },
      ],
      100: [
        { place: 'street' },
        { art: 'bond-jiyoon-100' },
        { say: 'jiyoon', text: '골! 골이에요! 봤어요?! 아 그리고 이거!', mood: 'smile' },
        {
          say: 'jiyoon',
          text: '손으로 쓴 Kafka 치트시트, 액자에 넣었어요. 오프셋부터 리밸런스까지 한 장에 다 있어요.',
        },
        { say: 'player', text: '경기보다 이게 더 감동인데요.' },
        { say: 'jiyoon', text: '그쵸?! 다음 홈경기도 같이 와요. 멱등하게, 매번요!', mood: 'smile' },
      ],
    },
  },

  taesik: {
    stack: 'linux',
    title: '말없이 통하는',
    gift: { id: 'gift-taesik-float', name: '낚시찌 모형' },
    lesson: {
      topic: '디스크가 가득 참',
      story:
        '새벽 세 시, 누가 켜 두고 잊은 디버그 로그가 하루 수십 기가씩 쌓여 디스크가 100% 가 됐고 서버가 멈췄다. 재시작부터 했지만 디스크가 그대로라 또 멈췄다.',
      habit:
        '서버가 멈추면 재시작 전에 디스크가 얼마나 찼는지부터 보고, 어떤 파일이 큰지 찾는다. 로그는 날짜로 나눠 오래된 것을 지운다.',
      reference: 'Linux · 오래된 로그 정리',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'taesik', at: 'right' },
        { say: 'taesik', text: '…물.' },
        { say: 'taesik', text: '낚시. 해요?' },
        {
          choose: [
            {
              id: 'fishing',
              label: '해 본 적 있어요.',
              then: [{ say: 'taesik', text: '…좋네요.', mood: 'smile' }],
            },
            {
              id: 'nofishing',
              label: '안 해 봤어요.',
              then: [{ say: 'taesik', text: '기다리는 거예요. 그게 다예요.' }],
            },
          ],
        },
        { say: 'taesik', text: '…그럼.' },
        { exit: 'taesik', to: 'right' },
      ],
      80: [
        { place: 'rooftop' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'taesik', at: 'right' },
        { say: 'taesik', text: '…얘기 하나.' },
        { say: 'taesik', text: '새벽 세 시. 서버 다 멈췄어요.' },
        { say: 'taesik', text: '디스크 100%. 로그가 다 먹었어요.' },
        { say: 'taesik', text: '디버그 로그. 누가 켜고 안 껐어요. 하루에 수십 기가.', mood: 'sigh' },
        { say: 'taesik', text: '저는 재시작부터 했어요. 또 멈췄어요. 디스크는 그대로니까.' },
        ...quiz(
          '당신이면. 뭐부터.',
          'taesik',
          ['디스크가 얼마나 찼는지 보고, 큰 파일부터 찾는다', '…맞아요.'],
          ['서버를 다시 시작한다', '제가 한 거. 또 멈춰요.'],
          ['로그 폴더를 통째로 지운다', '…원인도 같이 지워져요.'],
          [1, 2, 0],
        ),
        { say: 'taesik', text: '그 뒤로. 로그는 날짜로 나누고, 오래된 건 지워요.' },
        { say: 'taesik', text: '디스크 80% 넘으면 알림. 그게 다예요.' },
      ],
      100: [
        { place: 'street' },
        { art: 'bond-taesik-100' },
        { say: 'taesik', text: '…입질.' },
        { say: 'taesik', text: '…이거. 낚시찌. 제가 깎았어요.', mood: 'smile' },
        { say: 'player', text: '…감사합니다.' },
        { say: 'taesik', text: '다음 주. 새벽 네 시.', mood: 'smile' },
      ],
    },
  },

  bora: {
    stack: 'security',
    title: '의심 많은 동료',
    gift: { id: 'gift-bora-key', name: '보안 키 모형' },
    lesson: {
      topic: '피싱 링크',
      story:
        '"비밀번호 만료" 라는 사내 메일의 링크를 눌러 비밀번호를 넣었다. 로고와 말투는 같았지만 주소창 도메인이 한 글자 달랐고, 그날 밤 그 계정으로 누군가 로그인했다.',
      habit:
        '비밀번호를 넣는 링크는 메일에서 누르지 않고 주소를 직접 친다. 이미 눌렀다면 숨기지 말고 바로 보안 담당에게 알리고 비밀번호를 바꾼다.',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'bora', at: 'right' },
        { say: 'bora', text: '잠깐, 그 컵 본인 거 맞아요? …농담이에요. 반만요.' },
        { say: 'bora', text: '하나 확인할게요. 택배 왔다는 문자, 링크 눌러 본 적 있어요?' },
        {
          choose: [
            {
              id: 'never',
              label: '절대 안 눌러요.',
              then: [{ say: 'bora', text: '좋아요. 합격이에요.', mood: 'smile' }],
            },
            {
              id: 'once',
              label: '…한 번 눌러 봤어요.',
              then: [{ say: 'bora', text: '솔직해서 다행이에요. 그다음에 비밀번호는 바꿨죠? 안 바꿨으면 지금요.' }],
            },
          ],
        },
        { say: 'bora', text: '저는 진짜 택배가 와도 문 앞에서 한 번 더 확인해요. 직업병이에요.' },
        { exit: 'bora', to: 'right' },
      ],
      80: [
        { place: 'meetingRoom' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'bora', at: 'right' },
        { say: 'bora', text: '문 닫아 주실래요? 확인할 게 있어서요. …사실 제 얘기예요.' },
        { say: 'bora', text: '입사 2년 차 때, 사내 메일 하나가 왔어요. "비밀번호 만료, 아래 링크에서 바꾸세요."' },
        {
          say: 'bora',
          text: '로고도 같고, 말투도 우리 인사팀이랑 똑같았어요. 저는 링크를 눌러서 비밀번호를 넣었어요.',
        },
        { say: 'bora', text: '주소창 도메인이 한 글자 달랐어요. 그날 밤 제 계정으로 누가 로그인했고요.', mood: 'sigh' },
        ...quiz(
          '확인 질문이에요. 링크를 누르기 전에 뭘 봤어야 했을까요?',
          'bora',
          [
            '보낸 주소와 링크의 실제 도메인을 확인한다',
            '맞아요. 로고는 베낄 수 있어도, 도메인은 못 베껴요. 한 글자라도요.',
          ],
          ['메일의 로고와 서명이 맞는지 본다', '저도 그걸 봤어요. 그래서 속았고요.'],
          ['급하다고 하니 빨리 처리한다', '급하게 만드는 게 그 사람들 일이에요. 급할수록 한 번 더 봐요.'],
          [1, 0, 2],
        ),
        { say: 'bora', text: '그 뒤로 비밀번호를 넣는 링크는 메일에서 안 눌러요. 주소를 제가 직접 쳐서 들어가요.' },
        { say: 'bora', text: '그리고 눌렀으면 숨기지 말고 바로 말해요. 늦게 아는 게 제일 무서워요.' },
      ],
      100: [
        { place: 'desk' },
        { art: 'bond-bora-100' },
        { say: 'bora', text: '손 줘 보세요. …이거요. 보안 키 모형이에요.' },
        {
          say: 'bora',
          text: '진짜 키는 아니에요. 확인했어요. 그래도 이걸 받는 사람은 제가 믿는 사람이에요.',
          mood: 'smile',
        },
        { say: 'player', text: '의심 많은 분한테 믿는다는 말 들으니까 좋네요.' },
        { say: 'bora', text: '…그 말은 기록에 남겨 둘게요. 농담이에요. 반만요.', mood: 'smile' },
      ],
    },
  },

  eunbi: {
    stack: 'leadership',
    title: '인사팀 단골',
    gift: { id: 'gift-eunbi-badge', name: '사원 기념 배지' },
    lesson: {
      topic: '아무도 안 읽은 온보딩 문서',
      story:
        '신입이 입사 첫날 회사 API 키를 공개 저장소에 올렸다. 온보딩 문서 3페이지에 "키는 비밀 저장소에" 라고 적혀 있었지만, 설문해 보니 신입 대부분이 문서를 읽지 않았다.',
      habit: '꼭 지킬 것은 짧은 목록으로 줄이고, 첫날 함께 보며 하나씩 확인한다. 문서를 늘리기보다 지키게 돕는다.',
    },
    scenes: {
      50: [
        { place: 'pantry' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'eunbi', at: 'right', mood: 'smile' },
        { say: 'eunbi', text: '안녕하세요! 탕비실 간식 채우는 날이에요 (매주 수요일이에요!).' },
        { say: 'eunbi', text: '혹시 회사 생활에서 불편한 점 있으세요? 인사팀으로서 여쭤보는 거예요.' },
        {
          choose: [
            {
              id: 'fine',
              label: '지금은 괜찮아요.',
              then: [
                { say: 'eunbi', text: '다행이에요! 혹시 생기면 언제든 말씀 주세요 (익명도 돼요).', mood: 'smile' },
              ],
            },
            {
              id: 'snack',
              label: '간식이 금방 떨어져요.',
              then: [{ say: 'eunbi', text: '아… 접수했습니다! 다음 주부터 수량을 늘려 볼게요 (예산 안에서요!).' }],
            },
          ],
        },
        { say: 'eunbi', text: '그럼 좋은 하루 보내세요! 간식은 하나 더 가져가셔도 돼요 (비밀이에요).' },
        { exit: 'eunbi', to: 'right' },
      ],
      80: [
        { place: 'rooftop' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'eunbi', at: 'right' },
        { say: 'eunbi', text: '잠깐 시간 괜찮으세요? 제가 인사팀에서 겪은 사고 하나 말씀드리려고요.' },
        { say: 'eunbi', text: '몇 년 전 신입 한 분이 입사 첫날, 회사 API 키를 공개 저장소에 올렸어요.' },
        { say: 'eunbi', text: '온보딩 문서에 "키는 비밀 저장소에" 라고 분명히 적혀 있었어요 (3페이지에요).' },
        {
          say: 'eunbi',
          text: '그분은 문서를 안 읽었어요. 사실… 그 전 신입들도 거의 안 읽었더라고요 (설문해 봤어요).',
          mood: 'sigh',
        },
        { say: 'eunbi', text: '보안팀이 밤새 키를 바꿨어요. 저는 그 문서를 제가 썼다는 게 제일 부끄러웠어요.' },
        ...quiz(
          '그래서 제가 온보딩을 어떻게 바꿨을 것 같으세요?',
          'eunbi',
          [
            '꼭 지킬 것만 짧은 목록으로 줄이고, 첫날 같이 보며 확인한다',
            '맞아요! 다섯 줄로 줄이고, 첫날 오후에 한 줄씩 같이 확인해요.',
          ],
          ['문서를 더 길고 자세하게 쓴다', '저도 처음엔 그랬어요 (12페이지가 됐어요). 읽는 사람은 더 줄었고요.'],
          ['안 읽은 사람에게 벌점을 준다', '그러면 읽은 척만 늘어요. 저희가 바라는 건 지키는 거니까요.'],
          [2, 1, 0],
        ),
        { say: 'eunbi', text: '그 뒤로 같은 사고는 없었어요. 문서는 읽으라고 주는 게 아니라, 지키게 돕는 거더라고요.' },
        { say: 'eunbi', text: '나중에 팀을 맡으시면 꼭 기억해 주세요 (공지로도 한 번 더 드릴게요!).', mood: 'smile' },
      ],
      100: [
        { place: 'desk' },
        { art: 'bond-eunbi-100' },
        { say: 'eunbi', text: '이거 받아 주세요! 사원 기념 배지를 액자에 넣었어요.', mood: 'smile' },
        { say: 'eunbi', text: '인사팀에 제일 자주 와 주신 분이라서요 (공식 기록이에요!).' },
        { say: 'player', text: '귀찮게 해 드린 것 같은데요.' },
        {
          say: 'eunbi',
          text: '전혀요! 물어봐 주시는 분 덕분에 공지가 좋아져요. 앞으로도 단골 해 주세요!',
          mood: 'smile',
        },
      ],
    },
  },
}

/**
 * 블랙기업: 한백야 팀장 is in 한결's place, so the 팀장's 인연 scenes are his own story. The lesson
 * (the callers nobody looked for before approving) and the gift stay the same as hers.
 */
const blackLeadScenes: BondStory['scenes'] = {
  50: [
    { place: 'pantry' },
    { enter: 'player', at: 'left', from: 'left' },
    { enter: 'angel', at: 'right' },
    { say: 'angel', text: '믹스커피밖에 없어요. 원두는 작년에 비용 절감으로 없앴고.' },
    { say: 'angel', text: '온 지 얼마 안 됐죠. 보통 여기서 보름달을 두 번 못 보고 나가는데, 버틸 만해요?' },
    {
      choose: [
        {
          id: 'fine',
          label: '할 만합니다.',
          then: [{ say: 'angel', text: '다들 처음엔 그렇게 말해요. 두 달 뒤에 다시 물어볼게요.' }],
        },
        {
          id: 'lost',
          label: '솔직히 문서가 없어서 힘들어요.',
          then: [
            { say: 'angel', text: '문서 쓸 사람이 다 나갔으니까요. 본인이 알아낸 건 적어 둬요. 다음 사람이 살아요.' },
          ],
        },
      ],
    },
    { say: 'angel', text: '질문은 하루 한 번. 대신 그 한 번은 제대로 답할게요. 그건 약속해요.' },
    { exit: 'angel', to: 'right' },
  ],
  80: [
    { place: 'rooftop' },
    { enter: 'player', at: 'left', from: 'left' },
    { enter: 'angel', at: 'right' },
    { say: 'angel', text: '나도 본사에서 온 사람이었어요. 몰랐죠? 70년 전에.' },
    { say: 'angel', text: '금요일 저녁에 할인 계산 함수를 고친 PR 이 올라왔어요. 실장님은 오늘 안에 내보내라고 했고.' },
    {
      say: 'angel',
      text: 'diff 는 깔끔했고 테스트도 통과. 2분 보고 승인했어요. 주말 내내 주문 금액이 두 번씩 깎였어요.',
    },
    {
      say: 'angel',
      text: '그 함수를 부르는 데가 한 군데 더 있었어요. 거기선 이미 할인을 한 번 하고 넘기고 있었고.',
      mood: 'sigh',
    },
    ...quiz(
      '본인이 그 금요일의 리뷰어였으면, 승인 전에 뭐부터 봤겠어요?',
      'angel',
      ['바뀐 함수를 부르는 곳을 전부 찾아본다', '그래요. 1분이면 됐어요. 그 1분을 안 써서 주말 이틀을 환불에 썼고.'],
      ['변수 이름과 들여쓰기를 꼼꼼히 본다', '이름이 예뻐도 돈은 두 번 깎여요. 부르는 데를 먼저 봐야죠.'],
      ['테스트가 통과했으니 믿고 넘긴다', '내가 그랬다니까요. 테스트는 테스트가 있는 데만 지켜요.'],
      [2, 0, 1],
    ),
    { say: 'angel', text: '그 뒤로 급하다는 말 들으면 오히려 grep -rn 부터 쳐요. 급할 때 터지니까.' },
    { say: 'angel', text: '내가 까다롭게 구는 거, 이유 없는 건 아니에요. 가끔은 그냥 피곤해서지만.' },
  ],
  100: [
    { place: 'rooftop' },
    { enter: 'player', at: 'left', from: 'left' },
    { enter: 'angel', at: 'right' },
    { say: 'angel', text: '이거 받아요. 그 주말 뒤로 쓴 리뷰 노트. 놓친 것만 적혀 있어요. 70년 치.' },
    { say: 'player', text: '이걸 왜 저한테 주세요?' },
    { say: 'angel', text: '여기서 질문을 준비해서 온 사람이 본인밖에 없었어요.' },
    { say: 'angel', text: '본사 자리 나면 가요. 붙잡지 않을 테니까. 노트는 가져가고.', mood: 'smile' },
  ],
}

export const bondPeople = Object.keys(bondStories) as BondPerson[]
export const isBondPerson = (id: string): id is BondPerson => id in bondStories
export const bondSceneId = (person: BondPerson, level: BondLevel) => `bond-${person}-${level}`

const levelName: Record<BondLevel, string> = { 50: '가까워짐', 80: '그때 그 사고', 100: '인연' }

export const bondCutscenes: CutsceneEntry[] = bondPeople.flatMap((person) =>
  BOND_LEVELS.map((level) => {
    const id = bondSceneId(person, level)
    const steps = bondStories[person].scenes[level]
    const place = steps.find((s): s is { place: NonNullable<CutsceneEntry['place']> } => 'place' in s)?.place
    return {
      id,
      group: 'bond' as const,
      title: `${staffById[person].name} ${level} · ${levelName[level]}`,
      art: level === 100 ? id : place ? `place-${place}` : undefined,
      place,
      people: [person],
      // The pictures are of the head office's people: the subsidiary's version plays without them.
      make: () => {
        const own = person === 'angel' ? blackLeadScenes[level] : steps.filter((s) => !('art' in s))
        return { id, title: `인연 ${level}`, steps: cast.black ? own : steps }
      },
    }
  }),
)
