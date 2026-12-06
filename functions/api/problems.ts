// Cloudflare Pages Function: GET /api/problems (problems beyond the bundled bank).
// The logic is in src/cloud/problems.ts (tested there).
import { handleProblems } from '../../src/cloud/problems'
import type { CloudEnv } from '../../src/cloud/server'

export const onRequestGet = ({ env }: { env: CloudEnv }) => handleProblems(env)
