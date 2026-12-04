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
}
