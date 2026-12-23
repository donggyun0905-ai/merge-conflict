import type { AccidentKind } from './accidents'
import { cast } from './blackCast'
import type { SceneChoice, SceneDef, SceneStep } from '../game/scene'

/**
 * Being called in and being praised: the scenes for accidents (data/accidents.ts) and for
 * emergencies fixed fast. `{x}` in a line is what was hit (a table, a file).
 */

/** Accidents that can get the player called to the 실장's office (big ones, or medium ones again). */
export type ScoldKind = Exclude<AccidentKind, 'ignored-task' | 'bad-commit-msg'>

interface ScoldText {
  /** What the 실장 says after slamming the desk. */
  charge: string
  /** The charge as the recorded voice says it, without `{x}` (the name changes every time). */
  spoken: string
  /** "그럼 어떻게 복구하죠?" — the right answer first here; the scene puts it in `rightAt`. */
  quiz: { right: string; wrong: [string, string]; rightAt: 0 | 1 | 2 }
}

export const scoldTexts: Record<ScoldKind, ScoldText> = {
  'db-drop': {
    charge: '운영 DB 에서 {x} 테이블을 DROP 했다고요? 앱이 지금 에러만 뿜고 있어요.',
    spoken: '운영 DB 에서 테이블을 DROP 했다고요? 앱이 지금 에러만 뿜고 있어요.',
    quiz: {
      right: '백업(backup.{x})으로 테이블을 되살리고, 운영 DB 는 BEGIN 으로 감싸서 확인 뒤 COMMIT 할게요.',
      wrong: ['앱을 다시 시작하면 테이블도 다시 생겨요.', '회원들에게 다시 가입해 달라고 공지할게요.'],
      rightAt: 1,
    },
  },
  'db-wipe': {
    charge: '{x} 를 통째로 비웠다고요? WHERE 하나 없이요? 지금 아무도 로그인을 못 해요.',
    spoken: '테이블을 통째로 비웠다고요? WHERE 하나 없이요? 지금 아무도 로그인을 못 해요.',
    quiz: {
      right: '사고 직전 백업에서 {x} 행을 다시 넣고, 지우기 전에는 같은 조건으로 SELECT 부터 할게요.',
      wrong: ['캐시가 남아 있어서 괜찮아요.', 'VACUUM 을 돌리면 지운 행이 돌아와요.'],
      rightAt: 0,
    },
  },
  'db-mass-change': {
    charge: '{x} 전체를 한 번에 바꿨다면서요. UPDATE 에 WHERE 가 없었죠?',
    spoken: '테이블 전체를 한 번에 바꿨다면서요. UPDATE 에 WHERE 가 없었죠?',
    quiz: {
      right: '백업과 비교해서 원래 값으로 되돌리고, 바꾸기 전에 바뀔 행 수부터 확인할게요.',
      wrong: ['어차피 다음 배치가 덮어쓸 거예요.', '바뀐 값이 더 나을 수도 있어요.'],
      rightAt: 2,
    },
  },
  'secret-commit': {
    charge: '커밋에 비밀값을 넣었다고요? {x} 에 키가 그대로 있어요.',
    spoken: '커밋에 비밀값을 넣었다고요? 키가 그대로 들어가 있어요.',
    quiz: {
      right: '그 키는 바로 폐기하고 새로 받은 뒤, 커밋에서 빼고 .gitignore 에 넣을게요.',
      wrong: ['커밋 메시지만 고치면 안 보여요.', '저장소를 비공개로 돌리면 돼요.'],
      rightAt: 1,
    },
  },
  'file-delete': {
    charge: '남의 코드를 또 지웠다고요? {x} 요. 지우기 전에 뭘 지우는지 보긴 했어요?',
    spoken: '남의 코드를 또 지웠다고요? 지우기 전에 뭘 지우는지 보긴 했어요?',
    quiz: {
      right: 'git restore 로 마지막 커밋 상태로 살리고, 지우기 전엔 git status 로 확인할게요.',
      wrong: ['휴지통에서 꺼내면 돼요.', '기억나는 대로 다시 짤게요.'],
      rightAt: 0,
    },
  },
  'main-push': {
    charge: 'main 에 또 직접 push 했죠. 보호 규칙이 아니었으면 운영에 그대로 나갔어요.',
    spoken: 'main 에 또 직접 push 했죠. 보호 규칙이 아니었으면 운영에 그대로 나갔어요.',
    quiz: {
      right: '작업 브랜치를 따서 push 하고, PR 로 리뷰를 받은 뒤 합칠게요.',
      wrong: ['--force 로 다시 밀면 들어가요.', 'main 보호 규칙을 잠깐 꺼 달라고 할게요.'],
      rightAt: 2,
    },
  },
  'left-incident': {
    charge: '장애가 터진 와중에 퇴근을 했다고요? 다른 사람들이 밤새 막았어요.',
    spoken: '장애가 터진 와중에 퇴근을 했다고요? 다른 사람들이 밤새 막았어요.',
    quiz: {
      right: '장애 중엔 자리를 지키고, 꼭 가야 하면 상황을 정리해서 넘긴 뒤에 갈게요.',
      wrong: ['다음 날 아침에 보면 대부분 저절로 풀려 있어요.', '알림을 꺼 두면 신경 안 쓰여요.'],
      rightAt: 1,
    },
  },
}

/** 실장 affinity change by what the player said (and whether the recovery answer was right). */
export const SCOLD_EFFECT = {
  apologize: -5,
  explainRight: -2,
  explainWrong: -7,
  excuse: -10,
  /** On top, when the same kind of accident happened before. */
  again: -3,
} as const

/** Big accidents (counted over the whole career) from which each one asks for a 시말서. */
export const LETTER_FROM = 3

/** The 시말서's sections, in order. */
export const letterFields = [
  { id: 'what', label: '사고 경위', hint: '언제, 무엇을 실행했고, 어떤 일이 일어났나요?' },
  { id: 'why', label: '원인', hint: '왜 그런 일이 생겼나요? (확인하지 않은 것, 몰랐던 것)' },
  { id: 'fix', label: '조치', hint: '어떻게 되돌렸나요?' },
  { id: 'prevent', label: '재발 방지 대책', hint: '다음엔 무엇을 먼저 할 건가요?' },
] as const
export type LetterFieldId = (typeof letterFields)[number]['id']
/** Letters each section needs at least (a word or two is not an answer). */
export const LETTER_MIN = 10
/** Quarter review points lost per 시말서. */
export const LETTER_PENALTY = 8

const fill = (text: string, target: string) => text.replaceAll('{x}', target)

/** Being called to the 실장's office for an accident. */
export function scoldScene(kind: ScoldKind, target: string, opts: { again: boolean; letter: boolean }): SceneDef {
  const t = scoldTexts[kind]
  const right: SceneChoice = {
    id: 'quiz-right',
    label: fill(t.quiz.right, target),
    then: [
      { say: 'player', text: fill(t.quiz.right, target) },
      { gesture: 'devil', is: 'crossArms' },
      { say: 'devil', text: '…그래요. 알고는 있네요. 오늘 안에 끝내요.', mood: 'neutral' },
      { gesture: 'devil', is: 'none' },
    ],
  }
  const wrong = t.quiz.wrong.map((label, i): SceneChoice => ({
    id: `quiz-wrong-${i + 1}`,
    label,
    then: [
      { say: 'player', text: label },
      { gesture: 'devil', is: 'point' },
      { say: 'devil', text: '그게 복구예요? 백업이 왜 있는지부터 다시 공부해요.' },
      { gesture: 'devil', is: 'none' },
    ],
  }))
  const quiz = [...wrong]
  quiz.splice(t.quiz.rightAt, 0, right)

  const closing: SceneStep[] = opts.letter
    ? [
        {
          say: 'devil',
          text: '그리고 큰 사고가 벌써 몇 번째예요. 망가진 것부터 되돌려 놓고, 퇴근 전까지 시말서 써서 내요. 이번 분기 평가에 그대로 들어가요.',
        },
        { mood: 'player', is: 'sigh' },
      ]
    : [
        {
          say: 'devil',
          text: opts.again ? '같은 일 또 생기면 그땐 말로 안 끝나요. 나가 봐요.' : '나가 봐요. 다음은 없어요.',
        },
      ]

  return {
    id: `scold-${kind}`,
    title: '실장실 호출',
    music: 'scold',
    steps: [
      { place: 'desk' },
      { enter: 'player', at: 'center', from: 'left' },
      { enter: 'devil', at: 'right', mood: 'angry' },
      { sound: 'door' },
      { say: 'devil', text: opts.again ? '또예요? 내 방으로 와요. 지금.' : '잠깐 내 방으로 와요. 지금.' },
      { mood: 'player', is: 'surprised' },
      { exit: 'devil', to: 'right' },
      { exit: 'player', to: 'right' },

      { place: 'hallway' },
      { sound: 'footsteps' },
      { enter: 'player', at: 'center', from: 'left', mood: 'sigh' },
      { wait: 300 },
      { exit: 'player', to: 'right' },

      { place: 'bossRoom' },
      { enter: 'devil', at: 'right', from: 'right', mood: 'angry' },
      { turn: 'devil', to: 'left' },
      { enter: 'player', at: 'left', from: 'left', mood: 'sigh' },
      { gesture: 'devil', is: 'slam' },
      { effect: 'shake' },
      { sound: 'desk-slam' },
      { gesture: 'devil', is: 'none' },
      { say: 'devil', text: fill(t.charge, target), voice: t.spoken },
      {
        choose: [
          {
            id: 'apologize',
            label: '죄송합니다. 제 실수예요.',
            then: [
              { gesture: 'player', is: 'bow' },
              { say: 'player', text: '죄송합니다. 확인 없이 실행한 제 실수예요.' },
              { gesture: 'player', is: 'none' },
              { say: 'devil', text: '하아… 숨기지 않은 건 잘했어요.', mood: 'sigh' },
            ],
          },
          {
            id: 'explain',
            label: '원인과 대책을 말씀드릴게요.',
            then: [
              { say: 'player', text: '원인은 제가 확인 없이 실행한 거예요. 복구 방법도 생각해 뒀어요.' },
              { say: 'devil', text: '그럼 어떻게 복구하죠?', mood: 'neutral' },
              { choose: quiz },
            ],
          },
          {
            id: 'excuse',
            label: '시키는 대로 했을 뿐이에요.',
            then: [
              { say: 'player', text: '저는… 시키는 대로 했을 뿐이에요.' },
              { gesture: 'devil', is: 'point' },
              { say: 'devil', text: '누가 그렇게 하라고 했어요? 실행한 사람이 책임지는 거예요.', mood: 'angry' },
              { gesture: 'devil', is: 'none' },
            ],
          },
        ],
      },
      ...closing,
      { exit: 'player', to: 'left' },
    ],
  }
}

/** 실장 affinity change for the choices taken in a scold scene. */
export function scoldEffect(picked: string[], again: boolean): number {
  let d: number = SCOLD_EFFECT.excuse
  if (picked.includes('apologize')) d = SCOLD_EFFECT.apologize
  else if (picked.includes('quiz-right')) d = SCOLD_EFFECT.explainRight
  else if (picked.includes('explain')) d = SCOLD_EFFECT.explainWrong
  return d + (again ? SCOLD_EFFECT.again : 0)
}

/** An emergency fixed in well under its time: the 팀장 comes to the desk. */
export function praiseScene(work: string, minutes: number): SceneDef {
  if (cast.black) return blackPraise(work, minutes)
  return {
    id: 'praise-incident',
    title: '팀장 칭찬',
    steps: [
      { place: 'desk' },
      { enter: 'player', at: 'center', from: 'right' },
      { enter: 'angel', at: 'left', mood: 'smile' },
      { gesture: 'angel', is: 'wave' },
      {
        say: 'angel',
        text: `방금 "${work}", ${minutes}분 만에 끝냈다면서요? 다들 놀랐어요.`,
        voice: '방금 그거, 그렇게 빨리 끝냈다면서요? 다들 놀랐어요.',
        direction: '반갑게 다가와서, 감탄하며 칭찬한다.',
      },
      { gesture: 'angel', is: 'none' },
      { mood: 'player', is: 'smile' },
      {
        choose: [
          {
            id: 'team',
            label: '다 같이 한 거예요.',
            then: [
              { say: 'player', text: '옆에서 다들 바로 알려 주셔서 가능했어요.' },
              { say: 'angel', text: '그렇게 말해 주는 사람이 팀을 좋게 만들어요.' },
            ],
          },
          {
            id: 'wiki',
            label: '순서를 위키에 남겨 둘게요.',
            then: [
              { say: 'player', text: '이번에 한 순서를 위키에 정리해 둘게요.' },
              { say: 'angel', text: '좋아요. 다음 사람은 절반이면 끝내겠네요.' },
            ],
          },
        ],
      },
      { exit: 'angel', to: 'left' },
    ],
  }
}

/** At the subsidiary: 구태호's kind of praise (no wave, no smile, and more work). */
const blackPraise = (work: string, minutes: number): SceneDef => ({
  id: 'praise-incident',
  title: '팀장 칭찬',
  steps: [
    { place: 'desk' },
    { enter: 'player', at: 'center', from: 'right' },
    { enter: 'angel', at: 'left', mood: 'neutral' },
    { gesture: 'angel', is: 'crossArms' },
    { say: 'angel', text: `"${work}", ${minutes}분 걸렸던데. …나였으면 한 시간은 봤어요.` },
    { mood: 'player', is: 'smile' },
    {
      choose: [
        {
          id: 'team',
          label: '다 같이 한 거예요.',
          then: [
            { say: 'player', text: '옆에서 다들 바로 알려 주셔서 가능했어요.' },
            { say: 'angel', text: '보고에도 그렇게 써요. 여기선 안 쓰면 아무도 몰라요.' },
          ],
        },
        {
          id: 'wiki',
          label: '순서를 위키에 남겨 둘게요.',
          then: [
            { say: 'player', text: '이번에 한 순서를 위키에 정리해 둘게요.' },
            { say: 'angel', text: '…남겨요. 새벽에 나한테 오는 전화가 줄겠네요.' },
          ],
        },
      ],
    },
    { gesture: 'angel', is: 'none' },
    { exit: 'angel', to: 'left' },
  ],
})

/** 한결 affinity for a praise scene. */
export const PRAISE_EFFECT = 3
