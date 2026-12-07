import type { SceneDef, SceneStep } from '../../game/scene'
import type { StackId } from '../stacks'
import type { StaffId } from '../staff'
import { staffById } from '../staff'
import { cast } from '../blackCast'
import type { CutsceneEntry } from './index'

/**
 * 인연 장면 (STAGE8_PLAN.md 8-1): what happens when the player and a person get closer.
 *
 * - 50: a short talk at the pantry, a choice about yourself (nothing rides on it).
 * - 80: "그때 그 사고" — a mistake from their own work. The player guesses what to look at first;
 *   the right guess gives a little 호감도 and practice in their stack (game/bondScenes.ts).
 *   This is the only place a 인연 scene teaches (학습 원칙 1-1 장 2번).
 * - 100: a short celebration on their picture (CUTSCENE_PROMPTS.md 5-1), no lesson.
 *
 * Lines say "팀장님", "실장님", never names: on the 블랙기업 path the same scenes play with the
 * subsidiary's people (the scene engine turns the lines into their way of talking).
 * 8-2 adds the other eight people to `bondStories`.
 */

export const BOND_LEVELS = [50, 80, 100] as const
export type BondLevel = (typeof BOND_LEVELS)[number]
export type BondPerson = Extract<StaffId, 'angel' | 'devil' | 'park' | 'seojun' | 'yuna'>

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
        { say: 'devil', text: '요즘 퇴근이 늦던데. 일이 많아서야, 손이 느려서야?' },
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
      make: () => ({ id, title: `인연 ${level}`, steps: cast.black ? steps.filter((s) => !('art' in s)) : steps }),
    }
  }),
)
