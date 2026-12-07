// Cloudflare Pages Function: GET /api/news (today's tech news; collects once a day after answering).
// The logic is in src/cloud/news.ts (tested there).
import { handleNews } from '../../src/cloud/news'
import type { NewsEnv } from '../../src/cloud/news'

export const onRequestGet = ({ env, waitUntil }: { env: NewsEnv; waitUntil: (p: Promise<unknown>) => void }) =>
  handleNews(env, waitUntil)
