import type { Parent } from '../data/heir'
import type { FounderCheck, FounderDemo, FounderStage } from '../data/founder'
import type { Note } from './notes'
import type { CoworkerId } from '../data/bond'
import type { DeliveredNews } from './news'
import type { PathHow, PathId } from '../data/paths'
import { reactive } from 'vue'
import { bosses } from '../data/messages'
import type { BossId, Line, Message, RoomId } from '../data/messages'
import { isBossRoom, roomOrder, staffById } from '../data/staff'
import type { StaffId } from '../data/staff'
import { blackVoice, cast } from '../data/blackCast'
import { rankById } from '../data/ranks'
import type { RankId } from '../data/ranks'
import type { StatId } from '../data/home'
import type { HouseId } from '../data/homes'
import { stackIds } from '../data/stacks'
import type { StackId } from '../data/stacks'
import { defaultLook } from '../data/looks'
import type { Look } from '../data/looks'
import { balance } from '../config/balance'
import { HOME } from '../terminal/fs'
import { openApp } from '../os/windows'
import { emit } from './events'
import type { PushRecord, PythonRun } from '../terminal/workspace'
import type { AccidentKind } from '../data/accidents'
import type { ScoldKind } from '../data/discipline'
import type { Call, LetterRecord } from './discipline'

export type View = 'office' | 'computer' | 'home'

/** A full-screen notice for a moment, e.g. a new day. */
export interface Banner {
  kicker: string
  title: string
}

export type { PushRecord } from '../terminal/workspace'

/** One accident at work (game/accidents.ts). */
export interface AccidentRecord {
  kind: AccidentKind
  /** What was hit: a table, a file, a commit message. */
  target: string
  day: number
  at: string
}

/** What the mission archive remembers about one mission. */
export interface MissionRecord {
  /** When it was first finished at work, e.g. "Day 1 10:42". */
  doneAt: string
  /** Finished practice runs. */
  runs: number
  /** Best practice result, 0 ~ 3. */
  stars: number
  bestSeconds: number | null
  bestCommands: number | null
}

/** One line in the bank statement. */
export interface LedgerEntry {
  /** e.g. "Day 5 18:02" */
  at: string
  label: string
  /** Won; negative when spent. */
  amount: number
}

/** One finished salary review. */
export interface ReviewRecord {
  day: number
  exam: number
  performance: number
  total: number
  grade: string
  /** Final salary change in %, after negotiating. */
  raise: number
  salaryAfter: number
  /** 법정 의무교육 (game/legal.ts) done this year by the review; missing in older records. */
  legal?: boolean
}

/** An emergency in progress. */
/** One capstone round the player submitted to. */
export interface CapstoneRecord {
  /** First day of the round. */
  round: number
  theme: string
  /** Day it was handed in. */
  day: number
  function: number
  quality: number
  presentation: number
  score: number
  rank: number
  field: number
  prize: number
}

export interface ActiveIncident {
  id: string
  startedAt: number
  /** In-game minute it must be fixed by. */
  deadline: number
  done: boolean[]
}

/** A boss visit in progress. */
export interface ActiveVisit {
  id: string
  /** The angel stepped in to soften a devil visit. */
  shielded: boolean
  /** The boss's answer, once the player has chosen. */
  reply: string | null
  choice: number | null
}

export const DAY_START = 9 * 60

/** Everything about the player's progress that goes into a save game. */
export function initialProgress() {
  return {
    /** Who plays this save slot. The name is asked when a new game starts (null in older saves). */
    profile: { name: null as string | null },
    career: { day: 1, rank: 'intern' as RankId },
    /**
     * 세 갈래 엔딩 (game/path.ts): the path this slot is on, the day it began and how. Leaving the
     * CTO path is for good in that slot.
     */
    path: { id: 'cto' as PathId, since: 1, how: 'start' as PathHow },
    /**
     * 블랙기업 루트 (game/black.ts): the warning at low 마도진 affinity was given; the transfer is
     * queued; the day the player turned down 본사's offer (asked again after `balance.black.offerAgainDays`). `career`: a
     * 경력직 slot (the new-game mode), which started past the basics and stays so back at 본사.
     */
    black: {
      warned: false,
      transfer: false,
      hintDay: 0,
      /** The step that day's hint was for: its next parts may still be asked. */
      hintFor: '',
      stayDay: null as number | null,
      career: false,
      deal: 0,
      /** Dealt as a new game at 본사: a transfer keeps the numbers. */
      dealt: false,
      drawn: {} as Partial<Record<RankId, string[]>>,
      /** Work of the usual career this game does not hand out (`swapPairs`); a save from before has none. */
      held: [] as string[],
    },
    /**
     * 보스전 (game/boss.ts): the fight going on (its mission), 정신력 left, the traps fallen for, the day
     * it was lost (it goes on the next morning), how many times it was tried, who was beaten, and who without
     * walking into a trap (완승).
     */
    boss: {
      id: null as string | null,
      mind: 3,
      traps: [] as string[],
      lostDay: null as number | null,
      tries: 0,
      beaten: [] as string[],
      flawless: [] as string[],
    },
    /**
     * 두 상사의 길 (game/fork.ts): the way each fork mission was done ('angel' = 한결, tests first;
     * 'devil' = 마도진, ship today), and follow-up bugs waiting for their day.
     */
    fork: {
      way: {} as Record<string, 'angel' | 'devil'>,
      due: [] as { mission: string; day: number }[],
    },
    /** 창업자 루트: the project, the fund and the demo days (src/game/founder.ts). */
    founder: {
      topic: null as string | null,
      since: 0,
      fund: 0,
      stages: {} as Partial<Record<FounderStage, number>>,
      demos: [] as FounderDemo[],
      demoLeft: 0,
      nextDemo: 0,
      /** Day the player chose to stay in the resignation talk (the offer waits a while). */
      declinedDay: null as number | null,
      /** The morning note that the talk can be asked for was sent. */
      offered: false,
      /** The last time the project was checked on the board. */
      lastCheck: null as FounderCheck | null,
    },
    /** The first-visit introduction was read (the clock waits until then). */
    introSeen: false,
    /** How the player looks (chosen in the mirror; outfits open up with rank). */
    look: { ...defaultLook } as Look,
    /** The mission at work right now, and what is queued after it. */
    work: {
      current: null as string | null,
      done: [] as boolean[],
      completed: false,
      queue: [] as string[],
      /**
       * Handed out at the subsidiary (블랙기업 루트): the black variant of the mission, due by
       * `deadline` (days × 1440 + minutes, absolute), `late` once it was missed.
       */
      black: false,
      deadline: null as number | null,
      late: false,
    },
    messages: [] as Message[],
    cwd: HOME,
    openFilePath: null as string | null,
    pushes: [] as PushRecord[],
    sqlHistory: [] as string[], // SQL run in the console at work, oldest first
    pythonRuns: [] as PythonRun[], // python3 runs at work, oldest first
    clock: DAY_START, // in-game minutes since midnight
    flags: { warnedMain: false, dbAccess: false },
    /** 법정 의무교육 (game/legal.ts): courses passed, by game year. */
    legal: { done: {} as Record<string, string[]> },
    /** 연차 · 반차 (game/leave.ts): approved days off by working day ('full', or the half off). */
    leave: { days: {} as Record<number, 'full' | 'am' | 'pm'> },
    /**
     * Accidents at work (game/accidents.ts): what happened, keys already reacted to, broken tables or
     * files waiting for recovery, and when each mission was handed out (to notice work left untouched).
     */
    accidents: {
      log: [] as AccidentRecord[],
      seen: [] as string[],
      pendingDb: [] as string[],
      pendingFiles: [] as string[],
      assignedDay: {} as Record<string, number>,
      badCommits: 0,
      /** The player's last commit already looked at. */
      checkedCommit: null as string | null,
    },
    /**
     * What came of accidents and good work (game/discipline.ts): scenes waiting to be played, times
     * called to the 실장's office, 시말서 handed in and one still due, and when the emergency began.
     */
    discipline: {
      queue: [] as Call[],
      scolds: 0,
      letters: [] as LetterRecord[],
      /** The 시말서 still to hand in, and the day it was asked for (due before leaving that day). */
      letterDue: null as { kind: ScoldKind; target: string; day?: number } | null,
      incidentAt: null as { id: string; at: number } | null,
      /** Times the 팀장 came to praise. */
      praised: 0,
      /** When the last 인연 장면 played (day × 1440 + minute): the next one keeps its distance. */
      bondAt: null as number | null,
    },
    /**
     * The calendar (game/calendar.ts): the weekend being spent (before Monday `day`), weekends
     * spent, company events held (id → day), working days in a row left on time.
     */
    calendar: {
      weekend: null as { day: number; picks: string[] } | null,
      weekends: 0,
      events: {} as Record<string, number>,
      onTimeStreak: 0,
    },
    /** Achievements earned (id → "Day N"), and what they count that the save keeps nowhere else. */
    achievements: {} as Record<string, string>,
    achievementsData: { conflicts: 0, remoteDone: false },
    /** Hints and failed tries at work: the step being tried ("mission#index"), tries there, hints asked, answers given. */
    help: { at: null as string | null, fails: 0, hinted: [] as string[], revealed: [] as string[] },
    /** How many parts of the hint for a step ("mission#index") were told (missions/hintTiers.ts). */
    hintPart: { at: '', n: 0 },
    /** Small personal settings: desktop wallpaper, repeat scenes played short (game/cutscene.ts) … */
    prefs: { wallpaper: 0, shortScenes: true },
    /**
     * Cutscene pools (game/cutscene.ts): the variants seen lately (oldest first) and the day each
     * pool last played a scene.
     */
    cutscenes: { recent: {} as Record<string, string[]>, today: {} as Record<string, number> },
    /**
     * 점심 · 카페 · 탕비실 (game/breaks.ts, 8-3), for `day` only: lunch eaten, pantry visits, met
     * someone at the pantry, casual 호감도 given (balance.bond.casualPerDay).
     */
    breaks: { day: 0, lunch: false, pantry: 0, met: false, casual: 0 },
    /**
     * 이벤트 컷신 (game/eventCuts.ts, 8-4) waiting for their moment: a team dinner bought today
     * (played on the way home), a holiday taken (played the next morning).
     */
    eventCuts: {
      dinner: null as { day: number; kind: 'team' | 'all' } | null,
      vacation: null as { day: number; kind: 'hotel' | 'trip' } | null,
    },
    /**
     * 7-3 (game/meeting.ts): the Monday weekly meeting of `meetingDay` (attended or missed) and the
     * day its reminder came; replies from colleagues away from their desk, due at `at` on `day`.
     */
    floor: {
      meetingDay: 0,
      meeting: 'none' as 'none' | 'attended' | 'missed',
      remindedDay: 0,
      later: [] as { id: string; text: string; at: number; day: number }[],
      /**
       * 7-4 (game/officeLife.ts), all missing in saves from before (read with `??`): weekly
       * meetings attended, who was given a word on the head office floor, the rank whose seat the
       * floor last showed (a promotion opens it once), the subsidiary's floor seen late at night.
       */
      meetings: 0,
      talked: [] as string[],
      seatRank: null as string | null,
      lateLook: false,
    },
    /** 인연 장면 queued so far (`<person>-<50|80|100>`, game/bondScenes.ts): each plays once. */
    bondScenes: [] as string[],
    /**
     * Titles kept by name: 인연 100 and events (achievement titles come from `achievements`,
     * game/titles.ts). The one worn (a title id, 8-8), and the mall coupons earned by achievements.
     */
    titles: [] as string[],
    titleWorn: null as string | null,
    /**
     * 2세 (game/heir.ts, 8-10): which generation plays this slot, the players before (the
     * parent is the family's 고문), the work week the family tip was last asked for, and the
     * parent's latest word.
     */
    legacy: {
      generation: 1,
      parents: [] as Parent[],
      tipWeek: -1,
      word: null as string | null,
    },
    coupons: [] as { at: number; pct: number; used: boolean }[],
    /**
     * 주식 (game/stocks.ts, 8-9): the market's day, yesterday's and today's closing prices, the
     * chart (closes, last 60 days), shares held (average price paid), price moves waiting for the
     * next open, and whether 다티부스 was sold during an incident.
     */
    stocks: {
      day: null as number | null,
      prev: {} as Record<string, number>,
      close: {} as Record<string, number>,
      history: {} as Record<string, number[]>,
      held: {} as Record<string, { qty: number; avg: number }>,
      shock: {} as Record<string, number>,
      insider: false,
    },
    /**
     * 회사 인수 (game/companies.ts, 8-11): percent held of each company, the day each was owned
     * (51%), and the last morning a dividend was paid.
     */
    companies: {
      stake: {} as Record<string, number>,
      owned: {} as Record<string, number>,
      paidDay: 0,
    },
    /** Secret achievements whose short scene was queued (game/titles.ts). */
    secretScenes: [] as string[],
    /**
     * 책상 꾸미기 (game/desk.ts, 8-5): things owned (bought or 인연 100 gifts), which is in each
     * slot, stickers on the drawer, the desk top color (an item id, null = plain), things switched
     * off (lamp, fan), each plant's last watering day and streak, plants that bloomed.
     */
    /**
     * PC 꾸미기 (game/pc.ts, 8-6): a bought wallpaper on the desktop (null = the free one in
     * `prefs.wallpaper`), stickers on the desktop (x, y: share of its width and height).
     */
    pc: { wallpaper: null as string | null, stickers: [] as { id: string; x: number; y: number }[] },
    /**
     * 이사 (game/house.ts, 8-7): the home lived in, the deposit paid for it, the day of the last
     * move, every home lived in (the moving-day scene plays once each), the last guest night.
     */
    house: {
      place: 'studio' as HouseId,
      deposit: 0,
      movedDay: null as number | null,
      lived: ['studio'] as HouseId[],
      invitedDay: null as number | null,
    },
    desk: {
      owned: [] as string[],
      placed: {} as Partial<Record<'left' | 'right' | 'monitor' | 'wall' | 'shelf', string>>,
      stickers: [] as { id: string; x: number; y: number }[],
      color: null as string | null,
      off: [] as string[],
      plants: {} as Record<string, { day: number; streak: number }>,
      bloomed: [] as string[],
    },
    /**
     * What 인연 100 gives (game/bondScenes.ts): the week each colleague last looked at a step
     * together with the player, and whether 마도진's one-time raise was used.
     */
    bondPerks: { together: {} as Record<string, number>, devilRaise: false },
    seenByRoom: { angel: 0, devil: 0 } as Partial<Record<RoomId, number>>, // messages read per chat room
    affinity: { angel: 50, devil: 50 } as Record<BossId, number>, // 0 ~ 100
    pending: { devil: null, angel: null } as Record<BossId, string | null>, // reply prompt id per room
    records: {} as Record<string, MissionRecord>, // finished missions, by mission id
    visitsToday: [] as string[], // in-person visits that already happened today
    wallet: {
      cash: balance.startingCash, // won
      salary: rankById.intern.salary, // annual, won
      ledger: [] as LedgerEntry[], // newest first
    },
    condition: { value: balance.conditionStart, coffeeToday: 0 }, // value 0 ~ 100
    /** The emergency being handled right now. */
    incident: null as ActiveIncident | null,
    /** How each emergency ended, by incident id. */
    incidentLog: {} as Record<string, 'resolved' | 'failed'>,
    /** Day the last emergency broke out. */
    lastIncidentDay: 0,
    /** Day each failed emergency was missed (it comes back later). */
    incidentFailedDay: {} as Record<string, number>,
    /** Free chat messages sent on `day` (limited per day). */
    aiChat: { day: 0, used: 0 },
    /** Reasons already given for a silently blocked step (mission:step:reason). */
    nudged: [] as string[],
    /** Quarterly salary review. */
    review: {
      /** Today is review day and the exam has not been taken yet. */
      due: false,
      /** What the player did since the last review. */
      quarter: {
        startDay: 1,
        missions: 0,
        incidentsResolved: 0,
        incidentsFailed: 0,
        studyAtStart: 0,
        letters: 0,
        intelligenceAtStart: 0,
      },
      history: [] as ReviewRecord[],
    },
    /** SW역량테스트 연습실: problems solved (every hidden case passed) and mock exams taken. */
    swTest: {
      solved: [] as string[],
      mocks: [] as { day: number; problems: string[]; passed: number; total: number; minutes: number }[],
    },
    /** In-house coding contests taken part in. */
    contest: {
      history: [] as { day: number; score: number; rank: number; field: number; prize: number }[],
      /** The language last chosen for the contest (missing in older saves: Python). */
      lang: undefined as 'js' | 'py' | undefined,
    },
    /** Capstone project contests. `forcedStart`: a round opened from the dev panel. */
    capstone: {
      forcedStart: null as number | null,
      history: [] as CapstoneRecord[],
    },
    /** Promotion review: the task, then the interview. */
    promotion: {
      stage: null as 'task' | 'interview' | null,
      to: null as RankId | null,
      /** No new review before this day (after a failed one). */
      nextTryDay: 1,
      history: [] as { day: number; to: RankId; score: number; passed: boolean }[],
    },
    /** 면접 연습 (game/interviewPractice.ts): interviews finished, the best percent per question. Never the answers. */
    interviewPractice: { count: 0, best: {} as Record<string, number> },
    /** Evening at home, between clocking out and going to bed. */
    home: { at: false, did: [] as string[] },
    stats: { study: 0, portfolio: 0 } as Record<StatId, number>,
    /**
     * Mastery per stack (game/mastery.ts): 0 ~ 100 each (fractions kept), missions finished per
     * "stack:rank" (the same kind of work gives less each time), reference runs counted today, and
     * whether an older save had its finished missions counted.
     */
    mastery: {
      level: Object.fromEntries(stackIds.map((id) => [id, 0])) as Record<StackId, number>,
      repeats: {} as Record<string, number>,
      reference: { day: 0, runs: 0 },
      seeded: false,
    },
    /**
     * Daily missions (game/daily.ts): today's problems (template + seed), the day each template
     * was last given, and the run of days with every problem solved. `salt` makes each save's
     * problems its own.
     */
    daily: {
      day: 0,
      items: [] as { id: string; seed: number; done: boolean }[],
      last: {} as Record<string, number>,
      prevDay: 0,
      lastFullDay: 0,
      streak: 0,
      best: 0,
      salt: Math.floor(Math.random() * 2 ** 31),
    },
    /**
     * Hard work (game/hard.ts): the one taken from the board, its steps done, the day each was
     * cleared, and the title (칭호) worn.
     */
    /** 약한 곳 (game/weak.ts): wiki chapter → points, what they came from, and the last day it happened. */
    weak: {} as Record<string, { points: number; why: Partial<Record<string, number>>; day: number }>,
    /** Films whose 확인 문제 were answered (game/filmQuiz.ts). */
    filmQuiz: {} as Record<string, boolean>,
    /** 비슷한 문제 (game/drill.ts): the extra problem of the day, and how many were taken. */
    drill: { day: 0, count: 0, chapter: '', id: '', seed: 0, done: false },
    /** 골든 타임 (game/golden.ts): the last day one came, how many were taken, and the best one. */
    golden: { lastDay: 0, count: 0, cleared: 0, best: { grade: '', pay: 0, left: 0 } },
    /** 지옥의 2분 (game/golden.ts): the 골든 타임 of 지옥회사, counted apart. */
    hellRush: { lastDay: 0, count: 0, cleared: 0, failed: 0, best: { grade: '', pay: 0, left: 0 } },
    /** Failures in a row of each short event (game/level.ts). */
    slump: { rush: 0, hell: 0, duel: 0, trial: 0 },
    /** 갈림길 (game/ways.ts): the last day one came, the one still going on, and the ways taken. */
    forks: {
      lastDay: 0,
      open: null as { id: string; pick: string; day: number } | null,
      taken: {} as Record<string, string>,
    },
    /** 염라현의 재판 (game/trial.ts): the last day one came, how many, and how each case was judged last. */
    trials: { lastDay: 0, count: 0, seen: {} as Record<string, { day: number; right: boolean }> },
    /** 대결 · 이어달리기 (game/golden.ts): the last day one came, how many so far, and the races won. */
    duels: { lastDay: 0, count: 0, wins: 0 },
    /**
     * 사건 수첩 (game/side.ts): the case in hand, the clues opened and solved, the causes named
     * wrongly, and the cases closed.
     */
    side: {
      id: '',
      seed: 0,
      opened: 0,
      solved: 0,
      wrong: [] as number[],
      closed: [] as { id: string; day: number; clean: boolean }[],
    },
    /**
     * 인턴 가르치기 (game/teach.ts): the lesson in hand and how it goes, and for each one taught how
     * well he understood and whether he got it right alone (`again`: the day he tries).
     */
    teach: {
      id: '',
      stage: 'find' as 'find' | 'fix' | 'why',
      lost: 0,
      shown: false,
      lastDay: 0,
      taught: {} as Record<string, { score: number; again: number; alone: boolean }>,
    },
    /** 팀 프로젝트 (game/team.ts): the running project, its steps, where the cards are, the demo score. */
    team: {
      active: null as string | null,
      done: [] as boolean[],
      cards: {} as Record<string, { owner: string | null; state: 'todo' | 'doing' | 'review' | 'done' }>,
      demo: null as number | null,
      /** The card of the role picked (projects with roles), null otherwise. */
      role: null as string | null,
      /** Open change requests on PRs (card → who asked, what); older saves have none. */
      reviews: {} as Record<string, { from: string; text: string }>,
      /** What I said at this project's morning standup (null: not yet). */
      standup: null as string | null,
      /** Cards added during the sprint (`board add` · `board bug`); older saves have none. */
      extra: [] as {
        id: string
        title: string
        kind: 'backlog' | 'bug'
        branch: string
        pr: number
      }[],
      /** PM: cards cut from the sprint, and red-CI PRs fixed after a change request. */
      cut: [] as string[],
      fixed: [] as string[],
      /** 창업 팀: who the founder hired for this project (older saves have none). */
      hired: [] as string[],
      cleared: {} as Record<string, number>,
    },
    hard: {
      active: null as string | null,
      done: [] as boolean[],
      cleared: {} as Record<string, number>,
      badge: null as string | null,
    },
    /**
     * 다티몰 (game/shop.ts): the day each item was first bought, the day it was last bought (for
     * cooldowns), how many times, and whether 한결 has pointed the mall out yet.
     */
    shop: {
      owned: {} as Record<string, number>,
      used: {} as Record<string, number>,
      count: {} as Record<string, number>,
      hinted: false,
    },
    /**
     * 기술 소식 (game/news.ts): the day news was last told, that day's news and your replies, and the
     * ids already told (so nothing comes twice).
     */
    news: {
      day: 0,
      today: [] as DeliveredNews[],
      seen: [] as string[],
      /** 8-12: bank questions asked (id → day), and the day's mastery from right answers (missing in older saves). */
      quizSeen: {} as Record<string, number>,
      quizGain: { day: 0, n: 0 },
    },
    /**
     * 동료 호감도 (game/bond.ts): each colleague's bond (missing = balance.bond.start); old saves are
     * seeded once from finished missions; today's question waiting in the messenger and those already
     * asked; who was chatted with today; hard work a colleague already gave a tip on.
     */
    bond: {
      level: {} as Partial<Record<CoworkerId, number>>,
      seeded: false,
      ask: null as { id: string; day: number } | null,
      asked: [] as string[],
      today: { day: 0, talked: [] as string[] },
      hardHelped: [] as string[],
    },
    /**
     * 개발 노트 (game/notes.ts): the notes, newest first (every game's: see game/notebook.ts); the last
     * id number; boss comments already made; `run`: this game's id, so only its own notes count here.
     */
    notes: { items: [] as Note[], seq: 0, said: [] as string[], run: '' },
    /** Counted for 내 커리어 기록 (game/record.ts): commands run at work, commits, late days. */
    log: { commands: 0, commits: 0, lateDays: 0 },
    /** Missions being timed for the anonymous play statistics (game/playStats.ts), by mission id. */
    statsRun: {} as Record<string, { day: number; clock: number; tries: number; hints: number; revealed: boolean }>,
    /** Wiki chapters opened / passed (check question), by chapter id → day. */
    textbook: { read: {} as Record<string, number>, learned: {} as Record<string, number> },
    /** The CTO ending was shown (and on which day); `epilogue`: the look back after the CTO decisions. */
    ending: { seen: false, day: null as number | null, epilogue: false },
  }
}
export type Progress = ReturnType<typeof initialProgress>

export const store = reactive({
  view: 'office' as View, // every visit starts at the desk
  typing: null as RoomId | null, // who is typing a reply right now
  banner: null as Banner | null, // full-screen notice, e.g. a new day
  visit: null as ActiveVisit | null, // a boss standing at the desk right now
  examOpen: false, // the review exam is on screen (the clock stops)
  paused: false, // the player pressed Esc (the clock stops, the screen is covered)
  title: false, // the title screen covers the game (opened on every page load; the clock waits)
  bookOpen: false, // a reference book from the shelf is open (the clock stops)
  ...initialProgress(),
})

export function stamp(): string {
  const hh = String(Math.floor(store.clock / 60)).padStart(2, '0')
  const mm = String(store.clock % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Someone sends a message; `prompt` (bosses only) offers the player reply choices. */
export function say(from: RoomId, text: string, prompt?: string) {
  // Reading takes a few minutes, except in an emergency: the countdown is for the fix, not the chat.
  if (!store.incident) store.clock = Math.min(balance.lastMinute, store.clock + 4 + Math.floor(Math.random() * 6))
  store.messages.push({ from, time: stamp(), text: voiced(from, text) })
  if (prompt && isBossRoom(from)) store.pending[from] = prompt
}

/** `{{sungho}}` in a line: that person's name, whoever holds the role (the subsidiary's person on the 블랙기업 path). */
const names = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (m, id: string) => staffById[id as StaffId]?.name ?? m)

/** On the 블랙기업 path a line comes out in the voice of the subsidiary's person in that role. */
export const voiced = (from: RoomId, text: string) =>
  cast.black ? blackVoice(from as StaffId, names(text)) : names(text)

/** Post a content line; lines with a fixed time move the clock there. */
export function post(line: Line) {
  if (line.at) {
    store.clock = Math.max(store.clock, toMinutes(line.at))
    store.messages.push({ from: line.from, time: stamp(), text: voiced(line.from, line.text) })
    if (line.prompt && isBossRoom(line.from)) store.pending[line.from] = line.prompt
  } else {
    say(line.from, line.text, line.prompt)
  }
}

/** The player sends a message in a room. */
export function sayMine(room: RoomId, text: string) {
  if (!store.incident) store.clock = Math.min(balance.lastMinute, store.clock + 1)
  store.messages.push({ from: room, time: stamp(), text, mine: true })
}

/** A small centered note in a room. */
export function note(room: RoomId, text: string) {
  store.messages.push({ from: room, time: stamp(), text, system: true })
}

/** Change a boss's affinity (kept within 0 ~ 100) and show it as a note in `room`. */
export function adjustAffinity(boss: BossId, delta: number, room: RoomId = boss) {
  if (!delta) return
  // At 100 it stays: nothing takes it down again (8-1).
  if (delta < 0 && store.affinity[boss] >= 100) return
  const before = store.affinity[boss]
  // Up high, it grows half as fast (rounded up, so every kindness still shows).
  if (delta > 0 && store.affinity[boss] >= balance.bossSlowFrom) delta = Math.ceil(delta / 2)
  store.affinity[boss] = Math.min(100, Math.max(0, store.affinity[boss] + delta))
  const b = bosses[boss]
  note(room, `${b.name} ${b.title} 호감도 ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`)
  emit('affinity.changed', { boss, delta, before })
}

export function openInEditor(path: string) {
  store.openFilePath = path
  openApp('editor')
}

/** Messages in a room the player has not read yet (notes and own replies don't count). */
export function unreadIn(room: RoomId): number {
  return store.messages
    .filter((m) => m.from === room)
    .slice(store.seenByRoom[room] ?? 0)
    .filter((m) => !m.mine && !m.system).length
}

/** The room to open when the player goes to their messages: `first` or else the first with something unread (bosses first). */
export const roomToRead = (first?: RoomId): RoomId | null =>
  [...(first ? [first] : []), ...roomOrder].find((r) => unreadIn(r) > 0) ?? null

export function totalUnread(): number {
  return roomOrder.reduce((sum, room) => sum + unreadIn(room), 0)
}
