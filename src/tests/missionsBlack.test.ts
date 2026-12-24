// The subsidiary's own, in a file apart so that the two run side by side.
import { describe } from 'vitest'
import { missions } from '../missions'
import { playWalkthrough } from './walkthrough'

// Generous timeout: the first database (PGlite) and Python (Pyodide) start-ups are slow while other files run alongside.
describe.each(missions.filter((m) => m.path === 'black').map((m) => [m.id, m] as const))(
  '지옥회사 미션 %s',
  { timeout: 30_000 },
  (_, def) => playWalkthrough(def),
)
