/**
 * The player's account on the company PC. It stays the same from intern to CTO (only the rank on
 * the login card changes), the way a real company account does.
 */
export const PLAYER = {
  user: 'dev',
  host: 'dativus',
  email: 'dev@dativus.example',
  /** Git author name on the player's own commits. */
  name: '다티부스 개발자',
} as const

let displayName: string | null = null

/** The name the player chose for this save slot (null: the account's default name). */
export function setPlayerName(name: string | null) {
  displayName = name
}

/** Git author and committer on the player's own commits: their name, the company address. */
export const author = () => ({ name: displayName ?? PLAYER.name, email: PLAYER.email })
