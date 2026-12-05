// Cloudflare Pages Function: POST /api/load. The logic is in src/cloud/server.ts (tested there).
import { handleLoad } from '../../src/cloud/server'
import type { CloudEnv } from '../../src/cloud/server'

export const onRequestPost = ({ request, env }: { request: Request; env: CloudEnv }) => handleLoad(request, env)
