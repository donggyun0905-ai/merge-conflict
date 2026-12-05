// Cloudflare Pages Function: POST /api/report (an error report). The logic is in src/cloud/server.ts (tested there).
import { handleReport } from '../../src/cloud/server'
import type { CloudEnv } from '../../src/cloud/server'

export const onRequestPost = ({ request, env }: { request: Request; env: CloudEnv }) => handleReport(request, env)
