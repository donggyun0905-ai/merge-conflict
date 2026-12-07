import type { SceneDef } from '../game/scene'

/**
 * 블랙기업 루트: the words and the scene. A slot gets there two ways: chosen as the new-game mode,
 * or sent to the subsidiary when 마도진's affinity reaches 0 (warned once at 10 or below).
 */

/** The subsidiary the player ends up at. */
export const SUBSIDIARY = '다티부스 솔루션즈'

export const blackTexts = {
  /** 한결, when 마도진's affinity first falls to the warning line. */
  warnAngel:
    '요즘 마도진 실장님 표정이 많이 안 좋으세요. 위에서 "자회사로 보낸다"는 말까지 나왔대요. 지금이라도 맡은 일부터 제대로 끝내 봐요. 저도 도울게요.',
  /** A coworker passes on the rumour the same day. */
  warnRumor: `혹시 들었어요? 실적 안 나오는 사람은 ${SUBSIDIARY}로 보낸다는 얘기 돌던데… 조심해요.`,
  /** After the transfer scene, in the messenger. */
  transferDevil: `오늘부터 ${SUBSIDIARY} 소속이에요. 거긴 내가 직접 맡아요. 일은 두 배, 핑계는 0. 퇴근은 일 끝나면.`,
  transferAngel: '저는 본사에 남지만 메신저는 그대로예요. 힘들면 언제든 말 걸어요. 꼭이요.',
  /** A slot that started on the path (the new-game mode): the first morning. */
  startDevil: `${SUBSIDIARY}에 온 걸 환영… 하진 않아요. 여긴 본사랑 달라요. 마감은 지키고, 퇴근은 일 끝나면 해요.`,
  startAngel: `저는 본사 팀장 한결이에요. ${SUBSIDIARY} 일도 같이 봐 드리기로 했어요. 막히면 바로 물어봐요.`,
}

/** Called to 마도진's office: the transfer. */
export function transferScene(name: string | null): SceneDef {
  const who = name ?? '당신'
  return {
    id: 'black-transfer',
    title: '자회사 전출',
    steps: [
      { place: 'bossRoom' },
      { enter: 'devil', at: 'left', mood: 'angry' },
      { enter: 'player', at: 'right', from: 'right' },
      { gesture: 'devil', is: 'crossArms' },
      { say: 'devil', text: `${who} 씨. 앉아요. 길게 말 안 할게요.` },
      { say: 'devil', text: `다음 주부터 ${SUBSIDIARY}로 가요. 인사 명령 났어요.` },
      { mood: 'player', is: 'surprised' },
      {
        choose: [
          {
            id: 'ask',
            label: '이유를 여쭤봐도 될까요?',
            then: [
              { say: 'player', text: '이유를 여쭤봐도 될까요?' },
              { say: 'devil', text: '본인이 제일 잘 알 텐데요. 마감, 사고, 평가. 숫자가 말해요.' },
            ],
          },
          {
            id: 'accept',
            label: '알겠습니다. 가서 보여 드릴게요.',
            then: [
              { say: 'player', text: '알겠습니다. 가서 보여 드릴게요.' },
              { say: 'devil', text: '말은 됐고. 결과로 보여요.' },
            ],
          },
        ],
      },
      { gesture: 'devil', is: 'none' },
      { say: 'devil', text: '거긴 내가 직접 봐요. 일은 두 배예요. 버티면, 거기서 끝까지 올라갈 수도 있겠죠.' },
      { enter: 'angel', at: 'center', from: 'left', mood: 'sigh' },
      { say: 'angel', text: '…제가 더 챙겼어야 했는데. 가서도 연락해요. 꼭이요.' },
      { mood: 'player', is: 'neutral' },
      { exit: 'angel', to: 'left' },
      { exit: 'devil', to: 'left' },
    ],
  }
}

// ── 블랙기업 CTO 엔딩 ──

/** How the black path ended, by how much of the company the player changed (바꾼 문화). */
export interface BlackEnding {
  title: string
  desc: string
}

/** Culture changes it takes for each ending, most first. */
export const blackEndings: { atLeast: number; ending: BlackEnding }[] = [
  {
    atLeast: 8,
    ending: {
      title: '문화를 바꾼 블랙기업 CTO',
      desc: '마감과 야근뿐이던 회사를, 기록하고 합의하고 사람을 뽑는 회사로 바꿨어요.',
    },
  },
  {
    atLeast: 4,
    ending: {
      title: '버티며 바꾼 블랙기업 CTO',
      desc: '모든 걸 바꾸진 못했어요. 그래도 몇 가지 규칙은 다음 사람에게 남겼어요.',
    },
  },
  {
    atLeast: 0,
    ending: {
      title: '끝까지 남은 블랙기업 CTO',
      desc: '바꾸지는 못했지만 끝까지 남았어요. 이제는 바꿀 수 있는 자리예요.',
    },
  },
]

export const blackEndingOf = (changed: number): BlackEnding => blackEndings.find((e) => changed >= e.atLeast)!.ending

/** The bosses' last letters on the black path. */
export function blackLetter(from: 'angel' | 'devil', changed: number): string {
  if (from === 'angel')
    return changed >= 4
      ? `${SUBSIDIARY}로 간다고 했을 때 정말 걱정했어요. 그런데 당신은 거기서 규칙을 바꿨죠. 야근을 기록하고, 장애를 공지하고. 이제 본사가 그쪽에서 배워요.`
      : '힘든 날이 훨씬 많았죠. 그래도 끝까지 메신저에 답해 줘서 고마웠어요. 이제 당신 팀은 당신이 지켜 줘요.'
  return changed >= 4
    ? '솔직히 못 버틸 줄 알았어요. 내가 시킨 일 절반은 숫자로 되받아쳤죠. …그게 맞았어요. 이제 이 회사는 당신 방식으로 가요.'
    : '끝까지 남았네요. 그거 하나는 인정해요. 이제 당신이 정해요. 나처럼 하든, 다르게 하든.'
}

/** 마도진, the first time the black ending closes. */
export const blackEndingLine =
  '오늘부로 자회사 기술은 당신이 맡아요. 내가 만든 규칙들, 마음에 안 들면 바꿔요. …이미 꽤 바꿨지만.'
