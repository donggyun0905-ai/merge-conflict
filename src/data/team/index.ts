import { bookLending } from './bookLending'
import { cafePipeline } from './cafePipeline'
import { helpdeskBot } from './helpdeskBot'
import { menuVote } from './menuVote'
import { roomBooking } from './roomBooking'
import type { TeamProject } from './types'

export type { TeamProject } from './types'

/** Every team project, first one first. */
export const teamProjects: TeamProject[] = [roomBooking, bookLending, helpdeskBot, menuVote, cafePipeline]

export const teamById: Record<string, TeamProject> = Object.fromEntries(teamProjects.map((p) => [p.id, p]))
