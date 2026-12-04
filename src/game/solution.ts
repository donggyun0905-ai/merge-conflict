import type { MissionDef } from '../missions'

/** A mission's model answer as numbered messenger lines: "1. 제목: `cmd` → `cmd`. 설명" */
export function solutionLines(mission: MissionDef): string[] {
  return mission.solution.map((s, i) => {
    const how = [
      ...(s.commands ?? []).map((c) => `\`${c}\``),
      ...(s.sql ?? []).map((q) => `\`${q.replace(/\s+/g, ' ').trim()}\``),
    ].join(' → ')
    return `${i + 1}. ${s.title}${how ? `: ${how}` : ''}. ${s.text}`
  })
}
