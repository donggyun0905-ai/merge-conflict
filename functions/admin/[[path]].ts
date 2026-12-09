// Cloudflare Pages Function: /admin and /admin/*. The logic is in src/cloud/admin.ts (tested there).
import { handleAdmin } from '../../src/cloud/admin'
import type { AdminEnv } from '../../src/cloud/admin'

export const onRequest = ({ request, env }: { request: Request; env: AdminEnv }) => handleAdmin(request, env)
