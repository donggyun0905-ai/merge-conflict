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
