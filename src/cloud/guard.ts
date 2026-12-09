/**
 * Checks every /api request passes before its handler (functions/api/_middleware.ts).
 * The handlers already bind SQL values, cap bodies and rate-limit; this adds what they share:
 *
 * - Only GET (and HEAD) and POST. No CORS: the game calls its own origin only.
 * - A POST from another site is refused (Origin / Sec-Fetch-Site), so another page cannot spend our
 *   Groq quota or write saves through a visitor's browser.
 * - A body that says it is over GUARD_LIMITS.bodyBytes is refused before it is read.
 * - A handler that throws answers a plain {"error":"server"} (no stack, no message).
 * - Every answer carries nosniff / no-referrer / no framing.
 */

export const GUARD_LIMITS = {
  /** The biggest legitimate body is a cloud save (1,000,000 characters of JSON, plus the code). */
  bodyBytes: 1_100_000,
}

export const API_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cross-origin-resource-policy': 'same-origin',
}

const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...API_HEADERS,
      ...extra,
    },
  })

/** A request from a page on another site (a browser says so; scripts outside a browser are left to the rate limits). */
export function crossSite(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== 'null') return origin !== new URL(request.url).origin
  if (origin === 'null') return true
  return request.headers.get('sec-fetch-site') === 'cross-site'
}

/** Why a request is refused before its handler, or null to let it through. */
export function refuse(request: Request): Response | null {
  const m = request.method
  if (m !== 'GET' && m !== 'HEAD' && m !== 'POST') return json({ error: 'method' }, 405, { allow: 'GET, HEAD, POST' })
  if (m === 'POST') {
    if (crossSite(request)) return json({ error: 'origin' }, 403)
    if ((Number(request.headers.get('content-length')) || 0) > GUARD_LIMITS.bodyBytes)
      return json({ error: 'big' }, 413)
  }
  return null
}

/** Run the handler behind the checks, and give its answer the shared headers. */
export async function guard(request: Request, next: () => Promise<Response>): Promise<Response> {
  const no = refuse(request)
  if (no) return no
  let res: Response
  try {
    res = await next()
  } catch {
    return json({ error: 'server' }, 500)
  }
  const out = new Response(res.body, res)
  for (const [k, v] of Object.entries(API_HEADERS)) out.headers.set(k, v)
  return out
}
