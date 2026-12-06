// Cloudflare Pages Function: POST /api/stats (anonymous mission results) · GET /api/stats (totals per mission).
// The logic is in src/cloud/stats.ts (tested there).
import { handleStatsGet, handleStatsPost } from '../../src/cloud/stats'
import type { CloudEnv } from '../../src/cloud/server'

export const onRequestGet = ({ env }: { env: CloudEnv }) => handleStatsGet(env)
export const onRequestPost = ({ request, env }: { request: Request; env: CloudEnv }) => handleStatsPost(request, env)
