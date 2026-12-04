import type { BossId } from '../data/messages'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'

export interface MissionStep {
  id: string
  label: string
  /** Shown when the player asks for a hint in practice. */
  hint: string
  /** Judged from the real state of the workspace, so any valid approach passes. */
  check(ws: Workspace): Promise<boolean>
}

export interface SolutionStep {
  title: string
  commands?: string[]
  text: string
}

export interface MissionDef {
  id: string
  title: string
  summary: string
  rank: string
  skill: string
  service: string
  from: BossId
  /** Wiki article that teaches what the mission needs. */
  wiki: string
  /** Targets for ★★★ in practice. */
  parSeconds: number
  parCommands: number
  /** Put a fresh copy of the starting files on a practice disk. */
  setup(disk: Disk): Promise<void>
  steps: MissionStep[]
  solution: SolutionStep[]
}
