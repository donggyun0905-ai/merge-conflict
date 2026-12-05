// Cloudflare Pages Function: GET /api/rank (the board) · POST /api/rank (join or leave it).
// The logic is in src/cloud/server.ts (tested there).
import { handleJoin, handleTop } from '../../src/cloud/server'
import type { CloudEnv } from '../../src/cloud/server'

export const onRequestGet = ({ env }: { env: CloudEnv }) => handleTop(env)
export const onRequestPost = ({ request, env }: { request: Request; env: CloudEnv }) => handleJoin(request, env)
