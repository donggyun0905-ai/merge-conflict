// Cloudflare Pages middleware for every /api route. The logic is in src/cloud/guard.ts (tested there).
import { guard } from '../../src/cloud/guard'

export const onRequest = ({ request, next }: { request: Request; next: () => Promise<Response> }) =>
  guard(request, next)
