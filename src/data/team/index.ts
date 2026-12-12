import { bookLending } from './bookLending'
import { cafePipeline } from './cafePipeline'
import { founderTeam } from './founderTeam'
import { helpdeskBot } from './helpdeskBot'
import { menuVote } from './menuVote'
import { roomBooking } from './roomBooking'
import type { TeamProject } from './types'

export type { TeamProject } from './types'

/** Every team project, first one first (the 창업 one shows only on the 창업 루트). */
export const teamProjects: TeamProject[] = [roomBooking, bookLending, helpdeskBot, menuVote, cafePipeline, founderTeam]

export const teamById: Record<string, TeamProject> = Object.fromEntries(teamProjects.map((p) => [p.id, p]))
