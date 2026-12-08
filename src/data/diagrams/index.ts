import { collabDiagrams } from './collab'
import { gitDiagrams } from './gitDiagrams'
import { sqlDiagrams } from './sql'
import { terminalDiagrams } from './terminal'
import type { DiagramDef } from './types'

/** Every wiki diagram (8-13), by id. A chapter shows one with the block `{ anim: id }`. */
export const diagrams: DiagramDef[] = [...terminalDiagrams, ...gitDiagrams, ...collabDiagrams, ...sqlDiagrams]
export const diagramById: Record<string, DiagramDef> = Object.fromEntries(diagrams.map((d) => [d.id, d]))
