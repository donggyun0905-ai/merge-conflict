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
}
