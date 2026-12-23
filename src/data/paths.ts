/**
 * 세 갈래 엔딩: the career a save slot is on. Every game starts on the CTO path; the other two
 * are entered once (블랙기업 by the new-game mode or 마도진's affinity reaching 0, 창업자 by
 * resigning at a senior rank or above). The one way back: a 블랙기업 slot that passes the
 * interview for 본사 (G-9e) may return to the CTO path, once, and is never sent away again.
 *
 * Kept free of game state, so the title screen can read it without starting the game.
 */

export type PathId = 'cto' | 'black' | 'founder'

/** How a slot came onto its path. */
export type PathHow = 'start' | 'transfer' | 'resign' | 'return'

export interface PathInfo {
  id: PathId
  /** "CTO 루트" */
  name: string
  /** What the path is about, one line. */
  desc: string
  /** The ending it leads to. */
  ending: string
  /**
   * Whether it can be played yet. Paths still being built stay out of sight (no slot can enter
   * them, the gallery does not list their ending).
   */
  playable: boolean
}

export const pathIds: PathId[] = ['cto', 'black', 'founder']

export const paths: Record<PathId, PathInfo> = {
  cto: {
    id: 'cto',
    name: 'CTO 루트',
    desc: '인턴에서 시작해 다티부스의 기술을 맡는 자리까지.',
    ending: 'CTO 엔딩',
    playable: true,
  },
  black: {
    id: 'black',
    name: '지옥회사 루트',
    desc: '자회사로 옮겨 업무는 두 배, 퇴근은 늦게. 그래도 끝까지 남는다면.',
    ending: '지옥회사 CTO',
    playable: true,
  },
  founder: {
    id: 'founder',
    name: '창업자 루트',
    desc: '회사를 나와 내 작은 사무실에서, 내 프로젝트를 처음부터 끝까지.',
    ending: '창업자 엔딩',
    playable: true,
  },
}

export const isPathId = (v: unknown): v is PathId => pathIds.includes(v as PathId)

/** The paths a slot can be on today (built ones only). */
export const playablePaths = (): PathInfo[] => pathIds.map((id) => paths[id]).filter((p) => p.playable)
