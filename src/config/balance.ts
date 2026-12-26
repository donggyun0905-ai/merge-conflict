/** Numbers that tune how the game feels. Change them here, not in the code that uses them. */
export const balance = {
  /** Real milliseconds per in-game minute (1500 → a 9-hour day takes about 13.5 minutes). */
  msPerGameMinute: 1500,
  /** Latest the clock can show. */
  lastMinute: 23 * 60 + 59,
  workStart: 9 * 60,
  workEnd: 18 * 60,
  /** In-game minutes away from the PC (at the desk scene) before the devil comes looking. */
  awayMinutesBeforeVisit: 15,
  /** In-game minutes of non-stop PC work before the angel may offer a break. */
  workMinutesBeforeBreak: 120,
  /** Angel affinity at which she steps in when the devil visits. */
  shieldAffinity: 80,
  /** Affinity penalty for leaving work unfinished (the devil visit at clock-out). */
  leaveUnfinishedPenalty: 10,

  // ── Money (won) ──
  /** Cash on the first day. */
  startingCash: 50_000,
  /** Pay arrives at the end of every N-th day (a work week). */
  payEveryDays: 5,
  /** Annual salary ÷ this = one week's pay (4 weeks a month). */
  payPeriodsPerYear: 48,

  // ── Getting unstuck ──
  help: {
    /** Tries without progress on one step before 마도진 실장 spells out the answer. */
    revealAfter: 10,
    /** …and how much his affinity drops when he does. */
    revealPenalty: 15,
  },

  // ── Condition (0 ~ 100) ──
  conditionStart: 80,
  /** Minutes at the PC per point of condition lost (twice as fast after work hours). */
  fatigueMinutesPerPoint: 20,
  /** Condition regained over a night's sleep … */
  overnightRecovery: 45,
  /** … minus this for every hour of going to bed after `bedtime`. */
  lateNightPenaltyPerHour: 8,
  bedtime: 23 * 60,
  /** In-game minutes from the office to home. */
  commuteMinutes: 60,
  /** Devil affinity for finishing left-over work from home. */
  remoteWorkBonus: 5,
  /** Below this the player is tired (the angel notices, the screen dims). */
  tiredBelow: 30,
  /** Below this the player is exhausted. */
  exhaustedBelow: 15,
  coffee: { price: 4_500, condition: 12, minutes: 10, maxPerDay: 3 },
  /**
   * Lunch (game/breaks.ts, 8-3): the button shows from `from` to `to`, once a day, with up to
   * `maxCompany` colleagues who are at their desks. Each menu: price, condition, minutes.
   */
  lunch: {
    from: 12 * 60,
    to: 13 * 60,
    maxCompany: 2,
    menus: {
      gukbap: { name: '국밥', price: 9_000, condition: 6, minutes: 60 },
      donkatsu: { name: '돈까스', price: 11_000, condition: 7, minutes: 60 },
      salad: { name: '샐러드', price: 12_000, condition: 8, minutes: 50 },
      store: { name: '편의점', price: 5_000, condition: 3, minutes: 30 },
    },
  },
  /** The pantry (game/breaks.ts): free, a little condition, 10 minutes, a few times a day during work hours. */
  pantryBreak: { condition: 3, minutes: 10, maxPerDay: 3 },
  /** Chance of running into someone at the café on the day's first coffee (seeded by the day). */
  cafeMeetChance: 0.3,

  /** Free chat with colleagues (answered by Groq when the server has a key). */
  aiChat: {
    /** Messages the player can send in one game day, across all colleagues. */
    perDay: 10,
    /** Give up waiting and use a scripted reply after this long. */
    timeoutMs: 9000,
    /** Show "typing…" at least this long, so instant replies still feel human. */
    minWaitMs: 800,
    maxChars: 120,
  },

  // ── Quarterly salary review ──
  /** Emergencies: at least this many days apart, so they don't pile up on old saves. */
  incidents: {
    gapDays: 2,
    /** A failed emergency happens again this many days later (promotions count resolved ones). */
    retryAfterDays: 10,
  },
  /**
   * 골든 타임 (game/golden.ts): a rush of short problems against real seconds, from 주니어 on.
   */
  /**
   * How hard a short event is (game/level.ts), chosen as it starts. `hard`: this share of the seconds, for
   * this many times the money. After `ask` failures in a row the game asks whether to give more time.
   */
  level: { hard: { time: 0.7, pay: 1.5 }, extra: { time: 1.4 }, ask: 2 },
  golden: {
    everyDays: 5,
    /** The game minutes it may come between. */
    from: 10 * 60 + 30,
    to: 16 * 60 + 30,
    /** Real seconds, normal and 매우 쉬움. */
    seconds: 180,
    easySeconds: 300,
    /** What a wrong answer in the box and a hint cost (seconds). */
    wrongSeconds: 5,
    hintSeconds: 10,
    /** Won for each solved problem; all of them solved multiplies the sum, up to 3 times. */
    cash: 30_000,
    /** The whole speed bonus from this share of the time left. */
    fullSpeedAt: 0.5,
    /**
     * 지옥의 2분 (지옥회사): less time, dearer slips, more won. Fewer than `pass` solved costs money, condition
     * and 마도진's affinity; saying no costs only affinity.
     */
    hell: {
      everyDays: 4,
      seconds: 120,
      easySeconds: 200,
      wrongSeconds: 10,
      hintSeconds: 20,
      cash: 50_000,
      pass: 3,
      fail: { won: 100_000, condition: 10, affinity: 5 },
      refuse: 3,
      cleared: 3,
      /** 영혼 내기: days between two, what being first adds, and what losing costs. */
      betDays: 4,
      betCash: 150_000,
      bet: 50_000,
    },
    /** With a colleague (대결 · 이어달리기, in turns): days between two, and from the last 골든 타임. */
    friendDays: 5,
    friendGap: 2,
    /** For being first in a 대결, on top of the solved ones. */
    duelCash: 90_000,
    friendBond: 3,
    /** The share of a daily problem's mastery each one gives. */
    masteryShare: 0.5,
  },
  /** 사건 수첩 (game/side.ts): a mystery beside the job, one clue a day. */
  side: {
    fromDay: 8,
    /** Days off between two cases. */
    restDays: 5,
    clueCash: 20_000,
    /** For naming the cause: at the first try, and after a wrong one. */
    solvedCash: 200_000,
    laterCash: 100_000,
    clueMastery: 1,
    bond: 5,
    /** 지옥회사's own cases: paid better, and naming the wrong cause costs the director's affinity. */
    /** Fewer of them than the head office's, so further apart. */
    hell: { restDays: 7, solvedCash: 350_000, laterCash: 120_000, wrong: 3 },
  },
  /** 인턴 가르치기 (game/teach.ts): from 미들 on. */
  teach: {
    everyDays: 4,
    /** 도하빈 at 지옥회사 has fewer to ask, and harder ones. */
    hellEveryDays: 7,
    /** Days until he tries a similar one alone. */
    againDays: 3,
    /** From this score (of 100) he has understood. */
    understood: 70,
    cash: 60_000,
    mastery: 2,
    bond: 2,
    /** Condition each Monday for every step he has grown. */
    help: 4,
  },
  /** 염라현의 재판 (game/trial.ts, 지옥회사): on days when nothing else comes, from this minute on. */
  trial: {
    fromDay: 12,
    everyDays: 2,
    at: 14 * 60,
    cash: 20_000,
    allCash: 40_000,
    affinity: 2,
    mastery: 1,
    hardSeconds: 35,
  },
  /** 갈림길 (game/ways.ts): a choice between two good ways, and how it went some days later. */
  forks: { fromDay: 10, everyDays: 7, hellEveryDays: 10, endDays: 3, cash: 40_000, bond: 2 },
  /** 연차 · 반차 (game/leave.ts, docs/GAPS_PLAN.md G-2e). */
  leave: {
    /** Days off a quarter (a half day counts 0.5). */
    perQuarter: 3,
    /** Condition back from a whole day off, and from a half day. */
    restFull: 30,
    restHalf: 12,
  },
  review: {
    /** A review falls on every N-th day. */
    everyDays: 20,
    choiceQuestions: 6,
    /** SQL practice questions (only once the player has DB access). */
    sqlQuestions: 2,
    /** Real seconds to finish the exam. */
    examSeconds: 600,
    /** In-game minutes the review takes. */
    minutes: 90,
    /** Final score = exam × examWeight + performance × (1 − examWeight). */
    examWeight: 0.7,
    /** Grades, best first: minimum score and salary change in %. */
    grades: [
      { grade: 'S', min: 90, raise: 12 },
      { grade: 'A', min: 75, raise: 7 },
      { grade: 'B', min: 60, raise: 3 },
      { grade: 'C', min: 40, raise: 0 },
      { grade: 'D', min: 0, raise: -5 },
    ],
    /** Asking for more: needs this average boss affinity; adds this many %p, else devil affinity drops. */
    pushNeedsAffinity: 65,
    pushBonus: 2,
    pushFailPenalty: 5,
    /** Pleading after a cut: needs this angel affinity to turn the cut into a freeze. */
    pleaNeedsAngel: 70,
  },

  // ── Promotion ──
  /** In-house coding contest (JavaScript algorithm problems, ranked against coworkers). */
  contest: {
    firstDay: 15,
    everyDays: 30,
    /** HR posts the notice this many days before. */
    announceDaysBefore: 3,
    /** Real seconds to solve the problems; the game clock stops meanwhile. */
    seconds: 20 * 60,
    /** Game minutes it takes, added when the contest ends. */
    gameMinutes: 120,
    points: { easy: 100, medium: 200, hard: 300 },
    /** Won, for 1st, 2nd and 3rd place. */
    prizes: [3_000_000, 1_500_000, 500_000],
    /** Affinity for a podium place, and for just taking part. */
    podiumAffinity: { devil: 5, angel: 3 },
    joinAffinity: { angel: 2 },
  },
  /** Capstone project contest: a few days to build a small Python feature, then judging. */
  capstone: {
    /** Chosen so a round never falls on a coding contest day (15 + 30n). A round for each rank from 미들 on. */
    firstDay: 50,
    everyDays: 30,
    /** Days the round stays open (submissions until the end of work on the last one). */
    days: 3,
    announceDaysBefore: 5,
    minRank: 'junior' as const,
    /** Points: hidden cases, code quality checks, presentation questions. */
    weights: { function: 60, quality: 25, presentation: 15 },
    /** Won, for 대상 · 우수상 · 장려상. */
    prizes: [5_000_000, 2_000_000, 1_000_000],
    winAffinity: { devil: 10, angel: 5 },
    joinAffinity: { angel: 2 },
    /** Game minutes the presentation takes. */
    gameMinutes: 60,
  },
  promotion: {
    /** Points for finishing the promotion task. */
    taskPoints: 40,
    /** Points for a perfect interview (scaled by right answers). */
    interviewPoints: 40,
    /** A boss with this affinity writes a recommendation letter … */
    letterAffinity: 80,
    letterPoints: 10,
    /** … and with this affinity drops a hint in their interview questions (one wrong answer hidden). */
    hintAffinity: 70,
    /** Points per portfolio point (side projects at home), up to the cap. */
    portfolioPoints: 2,
    portfolioCap: 10,
    passScore: 60,
    /** Days to wait before trying again after failing. */
    retryAfterDays: 20,
    /** Raise on promotion if already paid above the new rank's starting salary (%). */
    minRaise: 5,
  },
  /** 동료 호감도, 0 ~ 100 for each colleague (game/bond.ts). */
  bond: {
    start: 40,
    /** The expert of a finished mission's field; a daily problem; hard work cleared. */
    mission: 3,
    /** A 기초 교육 (onboard- · edu-) finished: its teacher, the stack expert (TRAINING2_PLAN T2-1). */
    training: 2,
    daily: 1,
    hardCleared: 6,
    /** Their question in the messenger, answered right / wrong (they still thank you for trying). */
    helpRight: 6,
    helpWrong: 2,
    /** From this day, on a morning with this chance, someone asks. */
    helpFromDay: 4,
    helpChance: 0.35,
    /** Once a day per colleague: a fixed topic / your own words. */
    chat: 1,
    aiChat: 2,
    /**
     * 학습 원칙 1-1: café · lunch · pantry · small talk (the messenger's topics and a word on the floor)
     * add this much 호감도 a day, all together. Own words in the AI chat are not counted here.
     */
    casualPerDay: 1,
    /** Everyone, at a company event and a weekend meetup; the team or everyone, at a dinner you buy. */
    event: 2,
    meetup: 2,
    dinnerTeam: 4,
    dinnerAll: 3,
    /** The expert adds where they would start. */
    deepHintAt: 60,
    /** The expert gives one tip on hard work in their field. */
    hardHelpAt: 80,
    /** Says goodbye in the ending (closest few). */
    farewellAt: 70,
    farewellMax: 4,
    /** 기술 소식: 관심 있어요 / opening its link (once). */
    newsLike: 3,
    /** 기술 소식 문제 (8-12): right, wrong (a wrong answer still taught something). */
    newsRight: 3,
    newsWrong: 1,
    newsOpen: 1,
  },
  /** 기술 소식 in the morning messenger (game/news.ts): from this day, this many a day; ids remembered. */
  /** `quizPerDay` · `quizPoints`: mastery from news questions answered right (8-12). */
  news: { fromDay: 2, perDay: 2, keepSeen: 300, quizPerDay: 2, quizPoints: 0.5 },
  /** Boss affinity rises half as fast from here (so 100 means something). */
  bossSlowFrom: 70,
  /**
   * 블랙기업 루트 (game/black.ts). `warnAt`: 마도진's affinity that brings the warning; at 0 the
   * player is sent to the subsidiary. On that path: pay × `salaryRate`, the day ends at `workEnd`,
   * the PC wears you down `fatigueRate` times as fast, emergencies come `incidentGapDays` apart.
   * `afterTransfer`: 마도진's affinity on the first day there (a new start, not a second transfer).
   */
  /** 보스전 (game/boss.ts): 정신력 at the start, and the condition a lost fight costs. */
  boss: { mind: 3, loseCondition: 20, healPerTrap: 5 },
  black: {
    /** 경력직 입사 (the new-game mode): the rank it starts at, and the days of experience counted for promotions. */
    startRank: 'mid' as const,
    creditDays: 40,
    warnAt: 10,
    afterTransfer: 30,
    salaryRate: 0.8,
    workEnd: 20 * 60,
    fatigueRate: 1.5,
    incidentGapDays: 1,
    /** 경력직: the first mornings are for the first job, no emergency before this day. */
    firstIncidentDay: 3,
    /**
     * Each mission is due this many in-game minutes after it is handed out; missing it costs 마도진's
     * affinity. A long one (the hard work, `longSteps` or more) gets days instead: one per `stepsPerDay`.
     */
    limitMinutes: 240,
    longSteps: 6,
    stepsPerDay: 3,
    latePenalty: 5,
    /** 한결's hints per day there. */
    hintsPerDay: 1,
    /** 본사's offer (G-9e): after the interview work at this rank or above; asked again this many days after a no. */
    exitRank: 'senior' as const,
    offerAgainDays: 20,
    /** 마도진's affinity once the player is back at 본사 (he stays at the subsidiary). */
    afterReturn: 40,
  },
  /**
   * 두 상사의 길 (G-9f, game/fork.ts): a follow-up bug from work done 마도진's way comes this many
   * working days later (each mission sets its own chance).
   */
  fork: { afterDays: 3 },
  /** 창업자 루트 (docs/FOUNDER.md). */
  /** 2세 (STAGE8_PLAN.md 8-10, game/heir.ts): what the next generation costs and how much cash goes with them. */
  heir: {
    cost: 50_000_000,
    /** The share of the cash left after the cost that the child gets. */
    cashShare: 0.5,
    /** The parent's family tip: once in this many days (a work week). */
    tipEveryDays: 5,
  },
  founder: {
    /** Who may resign to found a company: a rank, the startup fund, and 3 of the 4 portfolio items. */
    minRank: 'senior' as const,
    fundItems: ['startup-company', 'startup-servers'],
    portfolioNeed: 3,
    capstones: 1,
    hardCleared: 3,
    notes: 10,
    masteryAt: 60,
    masteryStacks: 2,
    /** After "남는다" in the talk, the offer comes back after this many days. */
    declineDays: 30,
    /** Running costs taken from the fund every `costEvery` working days. */
    costEvery: 10,
    cost: 2_000_000,
    /** Demo days: the first `firstDemo` days after founding, then every `demoEvery`. */
    firstDemo: 15,
    demoEvery: 15,
    demos: 3,
    /** Buying this (초기 팀 인건비) opens one more demo day. */
    teamItem: 'startup-team',
  },
  /** Mastery of each stack, 0 ~ 100 (game/mastery.ts). */
  mastery: {
    /** Points a finished mission gives its main stack, by the mission's rank; other stacks get half. */
    missionPoints: { intern: 6, junior: 7, mid: 8, senior: 9, lead: 10, cto: 10 } as Record<string, number>,
    /** Each earlier mission of the same stack and rank keeps this share … */
    repeatFactor: 0.85,
    /** … but never less than this. */
    repeatFloor: 0.25,
    /** A reference example run from the shelf. */
    referencePoints: 0.5,
    /** Reference runs that count per day (all books together). */
    referencePerDay: 4,
    /** Mastery at which an interview question of that stack loses one wrong answer. */
    interviewHint: 40,
    /** Review performance: points per 지능 gained this quarter, up to the cap. */
    reviewPerPoint: 0.5,
    reviewCap: 10,
  },
  /** Daily missions (오늘의 문제, game/daily.ts). */
  daily: {
    /** The first day with daily missions (Day 1 is the first day at the office). */
    fromDay: 2,
    perDay: { intern: 2, junior: 3, mid: 3, senior: 3, lead: 3, cto: 3 } as Record<string, number>,
    /** A template is not given again within this many days. */
    noRepeatDays: 7,
    /** Share of picks taken from the problem bank when both it and the templates have one free. */
    bankShare: 0.4,
    /** Mastery below the first number gets easy problems, below the second normal, above hard. */
    levelAt: [30, 65],
    /** Cash and mastery for one solved problem, by level (1 · 2 · 3). */
    cash: [0, 10000, 15000, 20000],
    mastery: [0, 1, 1.5, 2],
    /** Bonus when every problem was solved this many workdays in a row. */
    streakRewards: { 7: 50000, 30: 200000, 100: 1000000 } as Record<number, number>,
  },
}
