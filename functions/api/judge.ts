// Cloudflare Pages Function: POST /api/judge (the founder's AI review and AI pair without the player's own key).
// The logic is in src/cloud/judge.ts (tested there).
import { handleJudge } from '../../src/cloud/judge'
import type { JudgeEnv } from '../../src/cloud/judge'

export const onRequestPost = ({ request, env }: { request: Request; env: JudgeEnv }) => handleJudge(request, env)
