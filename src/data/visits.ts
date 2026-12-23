import { balance } from '../config/balance'
import type { BossId } from './messages'

/** What can make a boss walk over to the player's desk. */
export type VisitTrigger =
  | 'leave' // the player clocks out
  | 'away' // the player has been away from the PC for a while
  | 'tick' // checked every in-game minute

/** What the visit rule can look at. */
export interface VisitContext {
  minute: number
  /** The current mission is not finished. */
  openWork: boolean
  /** In-game minutes of non-stop PC work. */
  workMinutes: number
  affinity: Record<BossId, number>
  /** The player's condition, 0 ~ 100. */
  condition: number
}

export interface VisitChoice {
  text: string
  /** Affinity change per boss. */
  effects?: Partial<Record<BossId, number>>
  /** Condition change (rest +, overtime −). */
  condition?: number
  /** In-game minutes that pass (lunch, a coffee break …). */
  minutes?: number
  /** What the boss says back. */
  reply: string
  /** Clock out right after the visit. */
  thenClockOut?: boolean
}

export interface VisitDef {
  id: string
  boss: BossId
  trigger: VisitTrigger
  /** Extra condition on top of the trigger. */
  when?: (ctx: VisitContext) => boolean
  /** Probability once the condition holds (default 1). Checked at most once per trigger moment. */
  chance?: number
  /** The angel can step in and soften it when her affinity is high (devil visits only). */
  shieldable?: boolean
  /** What the boss says on arrival. */
  lines: string[]
  choices: VisitChoice[]
  /** At the subsidiary (블랙기업) 구태호 팀장 comes instead of 한결: what he says, and his reply to each choice. */
  black?: { lines: string[]; replies: string[] }
}

const atWork = (m: number) => m >= balance.workStart && m < balance.workEnd

/** Every in-person visit. Each one happens at most once a day. */
export const visits: VisitDef[] = [
  // ── 마도진 실장 ───────────────────────────────
  {
    id: 'devil-leave-unfinished',
    boss: 'devil',
    trigger: 'leave',
    when: (c) => c.openWork,
    shieldable: true,
    lines: ['어딜 가? 맡긴 일 아직 안 끝났잖아.'],
    choices: [
      {
        text: '…남아서 마저 하겠습니다.',
        effects: { devil: 3 },
        condition: -8,
        reply: '그래야지. 끝나면 보고해.',
      },
      {
        text: '내일 아침에 바로 끝내겠습니다. 오늘은 들어가 보겠습니다.',
        effects: { devil: -balance.leaveUnfinishedPenalty },
        reply: '…내일 9시 전에 올라와 있어야 할 거야.',
        thenClockOut: true,
      },
    ],
  },
  {
    id: 'devil-away',
    boss: 'devil',
    trigger: 'away',
    when: (c) => c.openWork && atWork(c.minute),
    shieldable: true,
    lines: ['자리에 없길래 와 봤어.', '일은? 민원은 지금도 들어오고 있어.'],
    choices: [
      {
        text: '지금 바로 하려던 참이었습니다!',
        effects: { devil: -2 },
        reply: '말 말고 모니터 켜.',
      },
      {
        text: '잠깐 머리 좀 식히고 있었어요…',
        effects: { devil: -6 },
        reply: '머리는 퇴근하고 식혀.',
      },
    ],
  },

  // ── 한결 팀장 ───────────────────────────────
  {
    id: 'angel-lunch',
    boss: 'angel',
    trigger: 'tick',
    when: (c) => c.minute === 12 * 60,
    chance: 0.7,
    lines: ['벌써 점심시간이네요!', '근처에 국밥 잘하는 데 생겼는데, 같이 가실래요?'],
    choices: [
      {
        text: '좋아요! 같이 가요.',
        effects: { angel: 5 },
        condition: 15,
        minutes: 60,
        reply: '오늘은 제가 살게요. 입사 기념이에요',
      },
      {
        text: '죄송해요, 일 마저 하고 대충 먹을게요.',
        effects: { angel: -1, devil: 2 },
        condition: -3,
        reply: '아쉽네요… 그래도 끼니는 꼭 챙겨요!',
      },
    ],
    black: {
      lines: ['12시예요. 국밥집 갈 건데, 갈 거면 지금 일어나요.', '배달은 시키지 마요. 영수증 처리 귀찮아요.'],
      replies: [
        '계산은 각자. …아니, 오늘은 내가 낼게요. 소문내지 마요.',
        '그래요. 책상에서 먹을 거면 키보드에 흘리지 마요.',
      ],
    },
  },
  {
    id: 'angel-break',
    boss: 'angel',
    trigger: 'tick',
    when: (c) =>
      (c.workMinutes >= balance.workMinutesBeforeBreak || c.condition < balance.tiredBelow) && atWork(c.minute),
    chance: 0.5,
    lines: ['계속 모니터만 보고 있네요.', '잠깐 커피 한잔하고 와요. 그래야 버그도 보여요'],
    choices: [
      {
        text: '감사합니다, 잠깐 쉬고 올게요.',
        effects: { angel: 3 },
        condition: 10,
        minutes: 15,
        reply: '천천히 다녀와요. 실장님껜 제가 말해 둘게요.',
      },
      {
        text: '괜찮아요, 조금만 더 하고 쉴게요.',
        effects: { angel: 1 },
        reply: '무리하지 말고요!',
      },
    ],
    black: {
      lines: ['아까부터 같은 줄만 보고 있던데.', '15분 나갔다 와요. 그 상태로 짠 코드 고치는 게 더 오래 걸려요.'],
      replies: ['실장님 물으면 서버실 갔다고 할게요.', '알아서 해요. 틀리면 본인이 다시 하는 거예요.'],
    },
  },
]

/** The angel's line when she steps in during a devil visit. */
export const shieldLine = '실장님, 제가 잠깐 다른 걸 부탁했었어요. 제 탓이에요'

/** 구태호's cover: no warmth, but he does stand in front. */
export const blackShieldLine = '실장님, 그건 제가 먼저 시킨 게 있어서요. 저랑 얘기하시죠.'

export const visitById = Object.fromEntries(visits.map((v) => [v.id, v])) as Record<string, VisitDef>
