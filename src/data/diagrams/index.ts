import { algorithmDiagrams } from './algorithms'
import { bigdataDiagrams } from './bigdata'
import { collabDiagrams } from './collab'
import { docsDiagrams } from './docs'
import { csDiagrams } from './cs'
import { systemDesignDiagrams } from './systemDesign'
import { dataplatformDiagrams } from './dataplatform'
import { aiDiagrams, eventDiagrams } from './events'
import { erdDiagrams } from './erd'
import { gitDiagrams } from './gitDiagrams'
import { incidentDiagrams } from './incident'
import { leadDiagrams } from './lead'
import { linuxDiagrams } from './linux'
import { pythonDiagrams } from './python'
import { securityDiagrams } from './security'
import { sqlDiagrams } from './sql'
import { sqlAdvancedDiagrams } from './sqlAdvanced'
import { sqlBasicDiagrams } from './sqlBasics'
import { terminalDiagrams } from './terminal'
import type { DiagramDef } from './types'

/** Every wiki diagram (8-13), by id. A chapter shows one with the block `{ anim: id }`. */
export const diagrams: DiagramDef[] = [
  ...terminalDiagrams,
  ...gitDiagrams,
  ...collabDiagrams,
  ...sqlBasicDiagrams,
  ...sqlDiagrams,
  ...sqlAdvancedDiagrams,
  ...erdDiagrams,
  ...linuxDiagrams,
  ...incidentDiagrams,
  ...securityDiagrams,
  ...pythonDiagrams,
  ...algorithmDiagrams,
  ...csDiagrams,
  ...systemDesignDiagrams,
  ...eventDiagrams,
  ...aiDiagrams,
  ...dataplatformDiagrams,
  ...bigdataDiagrams,
  ...leadDiagrams,
  ...docsDiagrams,
]
export const diagramById: Record<string, DiagramDef> = Object.fromEntries(diagrams.map((d) => [d.id, d]))
