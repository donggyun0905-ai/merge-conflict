import type { SceneDef } from '../game/scene'

/**
 * 블랙기업 루트: the words and the scene. A slot gets there two ways: chosen as the new-game mode,
 * or sent to the subsidiary when 마도진's affinity reaches 0 (warned once at 10 or below).
 */

/** What the subsidiary is called in 본사's papers (the transfer scene is recorded with it) … */
export const SUBSIDIARY = '다티부스 솔루션즈'
/** … and what is written over its door: 지옥회사 (docs/HELL_PLAN.md). */
export const HELL = '(주)헬티부스'

export const blackTexts = {
  /** 한결, when 마도진's affinity first falls to the warning line. */
  warnAngel:
    '요즘 마도진 실장님 표정이 많이 안 좋으세요. 위에서 "자회사로 보낸다"는 말까지 나왔대요. 지금이라도 맡은 일부터 제대로 끝내 봐요. 저도 도울게요.',
  /** A coworker passes on the rumour the same day. */
  warnRumor: `혹시 들었어요? 실적 안 나오는 사람은 ${SUBSIDIARY}로 보낸다는 얘기 돌던데… 조심해요.`,
  /** After the transfer scene, in the messenger. */
  transferDevil: `${HELL}에 온 걸 환영… 하진 않아. 서류에는 ${SUBSIDIARY}, 마도진 실장 담당이라고 적혀 있었지? 그 사람은 서명만 해. 여기는 나, 야근희 실장이 봐. 일은 두 배, 핑계는 0. 퇴근은 일 끝나면.`,
  /** A slot that started on the path (the new-game mode): the first morning. */
  startDevil: `${HELL}에 온 걸 환영… 하진 않아. 나는 실장 야근희. 뿔은 신경 쓰지 마. 경력직이라고 해서 뽑았으니까 교육은 없어. 바로 일부터 해. 마감은 지키고, 퇴근은 일 끝나면 해.`,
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
      {
        say: 'devil',
        text: '거긴 내가 직접 봐요. 일은 두 배예요. 버티면, 거기서 끝까지 올라갈 수도 있겠죠.',
      },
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

/** Share of the black-only work done (바꾼 문화) it takes for each ending, most first. */
export const blackEndings: { atLeast: number; ending: BlackEnding }[] = [
  {
    atLeast: 0.8,
    ending: {
      title: '문화를 바꾼 지옥회사 CTO',
      desc: '마감과 야근뿐이던 회사를, 기록하고 합의하고 사람을 뽑는 회사로 바꿨어요.',
    },
  },
  {
    atLeast: 0.4,
    ending: {
      title: '버티며 바꾼 지옥회사 CTO',
      desc: '모든 걸 바꾸진 못했어요. 그래도 몇 가지 규칙은 다음 사람에게 남겼어요.',
    },
  },
  {
    atLeast: 0,
    ending: {
      title: '끝까지 남은 지옥회사 CTO',
      desc: '바꾸지는 못했지만 끝까지 남았어요. 이제는 바꿀 수 있는 자리예요.',
    },
  },
]

export const blackEndingOf = (changed: number, total: number): BlackEnding =>
  blackEndings.find((e) => changed >= e.atLeast * total)!.ending

/** The bosses' last letters on the black path (the 팀장's is from 한백야). */
export function blackLetter(from: 'angel' | 'devil', changed: number): string {
  if (from === 'angel')
    return changed >= 4
      ? `처음엔 ${HELL}에서 오래 못 갈 줄 알았어요. 그런데 당신이 만든 규칙 때문에 나도 요즘 8시에 퇴근해요. …말은 안 했지만, 그거 편하더라고요.`
      : '버틴 건 인정해요. 여기선 그게 제일 어려운 일이니까. 이제 당신 밑에 올 사람들한텐, 나처럼 하지 마요.'
  return changed >= 4
    ? '솔직히 못 버틸 줄 알았어요. 내가 시킨 일 절반은 숫자로 되받아쳤죠. …그게 맞았어요. 이제 이 회사는 당신 방식으로 가요.'
    : '끝까지 남았네요. 그거 하나는 인정해요. 이제 당신이 정해요. 나처럼 하든, 다르게 하든.'
}

/** 야근희, the first time the black ending closes. */
export const blackEndingLine =
  '오늘부로 자회사 기술은 당신이 맡아요. 내가 만든 규칙들, 마음에 안 들면 바꿔요. …이미 꽤 바꿨지만.'

// ── 본사로 돌아가는 길 (G-9e) ──

export const returnTexts = {
  /** 한결 (본사), in the messenger the morning after. */
  welcome: '다시 본사예요! 자리 그대로 비워 뒀어요. 저쪽에서 바꾼 것들, 여기서도 들려 주세요.',
  /** 야근희, staying behind at the subsidiary. */
  devil: '…가. 거기서도 마감은 지켜. 여기서 배운 거 써먹고.',
  /** 한결, when the player says no to the offer. */
  stayAngel: '남기로 했군요. 그 회사가 조금씩 바뀌는 게 여기서도 보여요. 다음에 또 자리 나면 말해 줄게요.',
}

/** 본사 HR makes the offer after the interview; the player goes back or stays. */
export function returnScene(name: string | null): SceneDef {
  const who = name ?? '당신'
  return {
    id: 'black-return',
    title: '본사 입사 제안',
    steps: [
      { place: 'meetingRoom' },
      { enter: 'eunbi', at: 'center', mood: 'neutral' },
      { enter: 'player', at: 'right', from: 'right' },
      {
        say: 'eunbi',
        text: `${who} 님, 면접 결과 나왔어요. 합격이에요. 본사 데이터플랫폼팀으로 지금 직급 그대로 와 주셨으면 해요.`,
      },
      {
        say: 'eunbi',
        text: `연봉은 본사 기준으로 돌아가요. 대신 ${HELL}에서 끝까지 가는 길 (지옥회사 CTO) 은 이 슬롯에서 닫혀요. 한 번 오면 다시 자회사로 가지 않아요.`,
      },
      { enter: 'devil', at: 'left', from: 'left', mood: 'angry' },
      { gesture: 'devil', is: 'crossArms' },
      { say: 'devil', text: '여기서 이제 막 뭔가 바뀌기 시작했는데. …가요?' },
      {
        choose: [
          {
            id: 'return',
            label: '본사로 간다',
            then: [
              { say: 'player', text: '네. 여기서 배운 걸 본사에서도 써 보겠습니다.' },
              { say: 'eunbi', text: '규정이라 한 번 더 여쭤요. 이 슬롯에서는 되돌릴 수 없어요.' },
              {
                choose: [
                  {
                    id: 'confirm',
                    label: '확정한다',
                    then: [
                      { say: 'eunbi', text: '알겠어요. 다음 주 월요일부터 본사 출근이에요. 환영해요!' },
                      { gesture: 'devil', is: 'none' },
                      { say: 'devil', text: '…마감은 거기서도 마감이에요.' },
                    ],
                  },
                  {
                    id: 'back',
                    label: '조금 더 생각해 본다',
                    then: [{ say: 'eunbi', text: '네, 자리는 한동안 열어 둘게요. 다시 연락드릴게요.' }],
                  },
                ],
              },
            ],
          },
          {
            id: 'stay',
            label: '남는다',
            then: [
              { say: 'player', text: '아직 여기서 바꿀 게 남았습니다.' },
              { gesture: 'devil', is: 'none' },
              { say: 'devil', text: '…그럼 내일도 9시예요. 마감은 그대로고.' },
            ],
          },
        ],
      },
      { exit: 'devil', to: 'left' },
      { exit: 'eunbi', to: 'left' },
    ],
  }
}
