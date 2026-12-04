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
}

const atWork = (m: number) => m >= balance.workStart && m < balance.workEnd

/** Every in-person visit. Each one happens at most once a day. */
export const visits: VisitDef[] = [
  // ── 😈 마도진 실장 ───────────────────────────────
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

  // ── 😇 한결 팀장 ───────────────────────────────
  {
    id: 'angel-lunch',
    boss: 'angel',
    trigger: 'tick',
    when: (c) => c.minute === 12 * 60,
    chance: 0.7,
    lines: ['벌써 점심시간이네요!', '근처에 국밥 잘하는 데 생겼는데, 같이 가실래요? 🍚'],
    choices: [
      {
        text: '좋아요! 같이 가요.',
        effects: { angel: 5 },
        condition: 15,
        minutes: 60,
        reply: '오늘은 제가 살게요. 입사 기념이에요 😊',
      },
      {
        text: '죄송해요, 일 마저 하고 대충 먹을게요.',
        effects: { angel: -1, devil: 2 },
        condition: -3,
        reply: '아쉽네요… 그래도 끼니는 꼭 챙겨요!',
      },
    ],
  },
  {
    id: 'angel-break',
    boss: 'angel',
    trigger: 'tick',
    when: (c) =>
      (c.workMinutes >= balance.workMinutesBeforeBreak || c.condition < balance.tiredBelow) && atWork(c.minute),
    chance: 0.5,
    lines: ['계속 모니터만 보고 있네요.', '잠깐 커피 한잔하고 와요. 그래야 버그도 보여요 ☕'],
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
  },
]

/** The angel's line when she steps in during a devil visit. */
export const shieldLine = '실장님, 제가 잠깐 다른 걸 부탁했었어요. 제 탓이에요 😅'

export const visitById = Object.fromEntries(visits.map((v) => [v.id, v])) as Record<string, VisitDef>
