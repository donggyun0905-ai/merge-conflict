import type { MissionDef } from './types'

/**
 * How much there is to work out in a mission, from its own walkthrough: steps, code to write, the length
 * of the commands and how many different tools. Only for comparing one with another (쉬운 것부터 주기).
 */
export function effort(m: MissionDef): number {
  let code = 0
  let typed = 0
  const tools = new Set<string>()
  for (const s of m.solution) {
    code += s.edit?.replace.length ?? 0
    for (const line of [...(s.commands ?? []), ...(s.sql ?? [])]) {
      typed += line.length
      tools.add(line.trim().split(/\s+/)[0]!.toUpperCase())
    }
  }
  return m.steps.length * 60 + code * 0.5 + typed * 0.35 + tools.size * 15
}
