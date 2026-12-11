import { bookLending } from './bookLending'
import { roomBooking } from './roomBooking'
import type { TeamProject } from './types'

export type { TeamProject } from './types'

/** Every team project, first one first. */
export const teamProjects: TeamProject[] = [roomBooking, bookLending]

export const teamById: Record<string, TeamProject> = Object.fromEntries(teamProjects.map((p) => [p.id, p]))
