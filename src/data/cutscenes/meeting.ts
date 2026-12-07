import { seeded } from '../../game/cutscene'
import type { SceneDef, SceneStep } from '../../game/scene'
import type { CutsceneEntry } from './index'

/**
 * 월요일 주간회의 (OFFICE_LIFE.md 2-4, 7-3): 한결 goes over the week in the meeting room. The lines
 * about the week come from the game (game/meeting.ts `weekSchedule`: events, the team meeting,
 * payday, the work at hand) and travel in the queue's arg with the day and who from the team came
 * in, so this file needs nothing from the game but `seeded`.
 */

/** What 한결 asks the team to keep in mind this week (one, by the week). */
const focus = [
  '이번 주는 PR 을 작게 나눠 봐요. 리뷰가 빨라지면 다들 퇴근이 빨라져요.',
  '배포 전에 되돌리는 방법부터 적어 두기. 이번 주 약속이에요.',
  '막히면 30분 안에 물어보기. 혼자 세 시간 붙잡고 있지 말고요.',
  '장애 회고 문서, 이번 주 안에 하나씩 읽어 봐요. 남의 사고가 제일 싸게 배우는 길이에요.',
  '커밋 메시지는 "왜" 를 한 줄. 반년 뒤의 우리가 고마워해요.',
]

const focusFor = (day: number) => focus[Math.floor(seeded(`weekly-focus:${day}`) * focus.length)]!

/** What the queue carries: the day, the week's lines, who from the team came in, short or not. */
export interface MeetingArg {
  day: number
  week: string[]
  mate?: 'park' | 'seojun'
  short?: boolean
}

export function encodeMeeting(a: MeetingArg): string {
  const parts = [`day=${a.day}`, `week=${a.week.map(encodeURIComponent).join('|')}`]
  if (a.mate) parts.push(`mate=${a.mate}`)
  if (a.short) parts.push('short=1')
  return parts.join('&')
}

/** The album plays it with a sample week. */
const sample: MeetingArg = {
  day: 6,
  week: ['수 14:00 · 서비스개발팀 회의 (60분)', '금 · 주급 (퇴근할 때 들어와요)'],
  mate: 'park',
}

export function parseMeeting(arg?: string): MeetingArg {
  if (!arg) return sample
  const get = (k: string) => new RegExp(`(?:^|&)${k}=([^&]*)`).exec(arg)?.[1]
  const mate = get('mate')
  return {
    day: Number(get('day') ?? sample.day),
    week: (get('week') ?? '').split('|').filter(Boolean).map(decodeURIComponent),
    mate: mate === 'park' || mate === 'seojun' ? mate : undefined,
    short: get('short') === '1',
  }
}

export function weeklyMeetingScene(arg?: string): SceneDef {
  const { day, week, mate, short } = parseMeeting(arg)
  const open: SceneStep[] = [
    { place: 'meetingRoom' },
    { enter: 'player', at: 'left', from: 'left' },
    { enter: 'angel', at: 'center', mood: 'smile' },
    ...(mate ? [{ enter: mate, at: 'right' } as const] : []),
  ]
  const goal: Record<'park' | 'seojun', string> = {
    park: '저는 이번 주 롤백 0번이 목표예요.',
    seojun: '저는 이번 주에 화면 하나 접근성 검사까지 끝내 볼게요.',
  }
  if (short)
    return {
      id: 'weekly-meeting',
      title: '주간회의',
      steps: [
        ...open,
        { say: 'angel', text: `이번 주는 ${week.slice(0, 2).join(', ')}. 노트에 적어 뒀어요.` },
        { say: 'angel', text: focusFor(day), mood: 'smile' },
      ],
    }
  return {
    id: 'weekly-meeting',
    title: '주간회의',
    steps: [
      ...open,
      { say: 'angel', text: '다 왔죠? 월요일 주간회의, 짧게 할게요.', mood: 'smile' },
      { say: 'angel', text: '이번 주 일정부터요.' },
      ...week.map((line): SceneStep => ({ say: 'angel', text: `일정: ${line}` })),
      { say: 'angel', text: focusFor(day) },
      ...(mate ? [{ say: mate, text: goal[mate] } as const] : []),
      {
        choose: [
          {
            id: 'goal',
            label: '저는 이번 주 업무를 기한 안에 끝내는 게 목표예요.',
            then: [
              {
                say: 'angel',
                text: '좋아요. 막히면 바로 말해요. 그게 기한을 지키는 제일 빠른 길이에요.',
                mood: 'smile',
              },
            ],
          },
          {
            id: 'learn',
            label: '저는 모르는 명령어 하나씩 레퍼런스로 익힐게요.',
            then: [{ say: 'angel', text: '하나씩이면 충분해요. 금요일에 뭐 익혔는지 들려줘요.', mood: 'smile' }],
          },
        ],
      },
      { say: 'angel', text: '그럼 이번 주도 잘 부탁해요. 끝!' },
    ],
  }
}

export const meetingCutscenes: CutsceneEntry[] = [
  {
    id: 'weekly-meeting',
    group: 'company',
    title: '월요일 주간회의',
    art: 'place-meetingRoom',
    place: 'meetingRoom',
    people: ['angel', 'park'],
    make: weeklyMeetingScene,
  },
]
