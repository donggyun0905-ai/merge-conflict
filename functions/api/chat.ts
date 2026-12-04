// Cloudflare Pages Function: POST /api/chat. The logic is in src/ai/server.ts (tested there).
import { handleChat } from '../../src/ai/server'
import type { ChatEnv } from '../../src/ai/server'

export const onRequestPost = ({ request, env }: { request: Request; env: ChatEnv }) => handleChat(request, env)
