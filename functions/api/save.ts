// Cloudflare Pages Function: POST /api/save. The logic is in src/cloud/server.ts (tested there).
import { handleSave } from '../../src/cloud/server'
import type { CloudEnv } from '../../src/cloud/server'

export const onRequestPost = ({ request, env }: { request: Request; env: CloudEnv }) => handleSave(request, env)
