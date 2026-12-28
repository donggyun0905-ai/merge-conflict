/**
 * The admin page behind functions/admin/[[path]].ts: one walkthrough page (답지) for the owner.
 *
 * - The login is the browser's own box (HTTP Basic). The id and password are Pages secrets
 *   admin_id / admin_pw, never in the repository. Without them /admin answers 404.
 * - The walkthrough is not in the repository (it is public): the owner uploads it once at
 *   /admin/upload and it is kept in D1 (`admin_docs`).
 * - Wrong logins are counted per address (only its SHA-256 is kept). After FAIL_LIMIT within the
 *   window the address waits; the counter clears on a good login.
 * - Every page is sent with a CSP that runs no script at all, so an uploaded page can only be looked at.
 */
import type { D1Like } from './server'

export interface AdminEnv {
  DB?: D1Like
  admin_id?: string
  admin_pw?: string
}

export const ADMIN_LIMITS = {
  /** Wrong logins per address in a window before it has to wait. */
  failMax: 5,
  failWindowSec: 15 * 60,
  /** Largest page accepted, in bytes. */
  docBytes: 6_000_000,
  /** D1 keeps up to 2 MB a row: a longer page goes into several, of this many characters (3 bytes each at most). */
  partChars: 600_000,
}

/** A page cut into rows, never in the middle of a character. */
export function partsOf(html: string, size = ADMIN_LIMITS.partChars): string[] {
  const parts: string[] = []
  for (let from = 0; from < html.length;) {
    let to = Math.min(from + size, html.length)
    const last = html.charCodeAt(to - 1)
    if (to < html.length && to - from > 1 && last >= 0xd800 && last < 0xdc00) to--
    parts.push(html.slice(from, to))
    from = to
  }
  return parts
}

/** The row of a page's part: the first keeps the page's own id, as before there were parts. */
const partId = (i: number) => (i ? `${DOC_ID}:${i}` : DOC_ID)

const DOC_ID = 'answers'

export const ADMIN_HEADERS: Record<string, string> = {
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
  // Not `no-referrer`: with it a browser sends the upload form with `Origin: null`, which looks like another site's.
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
}

const send = (body: string, status = 200, extra: Record<string, string> = {}) =>
  new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', ...ADMIN_HEADERS, ...extra },
  })

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

/** Same or not, in time that does not depend on where the strings differ. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!
  return diff === 0
}

/** id and password from an `Authorization: Basic …` header, or null. */
export function readBasic(header: string | null): { user: string; pass: string } | null {
  const m = /^Basic\s+([A-Za-z0-9+/=]+)$/.exec(header?.trim() ?? '')
  if (!m) return null
  try {
    const bytes = Uint8Array.from(atob(m[1]!), (c) => c.charCodeAt(0))
    const text = new TextDecoder().decode(bytes)
    const at = text.indexOf(':')
    return at < 0 ? null : { user: text.slice(0, at), pass: text.slice(at + 1) }
  } catch {
    return null
  }
}

// ── 틀린 로그인 세기 ──

const memory = new Map<string, { n: number; first: number }>()
export function resetAdminFails() {
  memory.clear()
}
const tablesReady = new WeakSet<D1Like>()
async function tables(db: D1Like) {
  if (tablesReady.has(db)) return
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS admin_fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL, first_at BIGINT NOT NULL)',
    )
    .run()
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS admin_docs (id TEXT PRIMARY KEY, html TEXT NOT NULL, updated_at BIGINT NOT NULL)',
    )
    .run()
  tablesReady.add(db)
}

const nowSec = () => Math.floor(Date.now() / 1000)
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
const keyOf = async (ip: string) => hex(await sha256(`merge-conflict-admin:${ip}`))

async function fails(env: AdminEnv, k: string, now: number): Promise<number> {
  const row = env.DB
    ? await env.DB.prepare('SELECT n, first_at FROM admin_fails WHERE k = ?')
        .bind(k)
        .first<{ n: number; first_at: number }>()
    : (() => {
        const m = memory.get(k)
        return m ? { n: m.n, first_at: m.first } : null
      })()
  if (!row || now - Number(row.first_at) > ADMIN_LIMITS.failWindowSec) return 0
  return Number(row.n)
}

async function addFail(env: AdminEnv, k: string, now: number) {
  const start = now - ADMIN_LIMITS.failWindowSec
  if (!env.DB) {
    const m = memory.get(k)
    if (memory.size > 5000) memory.clear()
    memory.set(k, m && m.first >= start ? { n: m.n + 1, first: m.first } : { n: 1, first: now })
    return
  }
  await env.DB.prepare(
    `INSERT INTO admin_fails (k, n, first_at) VALUES (?, 1, ?)
     ON CONFLICT (k) DO UPDATE SET
       n = CASE WHEN admin_fails.first_at < ? THEN 1 ELSE admin_fails.n + 1 END,
       first_at = CASE WHEN admin_fails.first_at < ? THEN ? ELSE admin_fails.first_at END`,
  )
    .bind(k, now, start, start, now)
    .run()
}

async function clearFails(env: AdminEnv, k: string) {
  if (env.DB) await env.DB.prepare('DELETE FROM admin_fails WHERE k = ?').bind(k).run()
  else memory.delete(k)
}

// ── 화면 ──

const STYLE = `body{margin:0;background:#f3f9ff;color:#0b0b0b;font:15px/1.6 system-ui,sans-serif}
main{max-width:720px;margin:48px auto;padding:0 16px}h1{font-size:22px;border-bottom:3px solid #0b0b0b;padding-bottom:8px}
.box{background:#fff;border:1px solid #9fd3f5;border-radius:8px;padding:16px;margin:16px 0}
button{background:#0b0b0b;color:#fff;border:0;border-radius:6px;padding:8px 16px;font-size:15px;cursor:pointer}
a{color:#0a6fb5}code{background:#e3f2fd;padding:1px 4px;border-radius:4px}`

const shell = (title: string, body: string) =>
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`

const uploadForm = (note = '') =>
  shell(
    '답지 올리기',
    `<h1>답지 올리기</h1>${note ? `<p class="box">${esc(note)}</p>` : ''}
<div class="box"><form method="post" action="/admin/upload" enctype="multipart/form-data">
<p>답지 HTML 파일 (<code>Merge_Conflict_답지.html</code>)을 골라 올리세요. 올린 페이지에서는 스크립트가 실행되지 않습니다.</p>
<p><input type="file" name="file" accept=".html,text/html" required></p>
<p><button type="submit">올리기</button></p></form></div>
<p><a href="/admin">답지 보기</a></p>`,
  )

/** Same site only: blocks another page from posting with the browser's saved login. */
export function sameOrigin(request: Request): boolean {
  const own = new URL(request.url).origin
  const origin = request.headers.get('origin')
  const from = request.headers.get('sec-fetch-site')
  // A page opened before the policy above still says `null`; the browser itself then says where it is from.
  if (origin === 'null') return from === 'same-origin'
  if (origin !== null) return origin === own
  return from !== 'cross-site'
}

export async function handleAdmin(request: Request, env: AdminEnv): Promise<Response> {
  if (!env.admin_id || !env.admin_pw) return new Response('Not found', { status: 404 })
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  if (request.method !== 'GET' && request.method !== 'POST') return send('', 405, { allow: 'GET, POST' })

  if (env.DB) await tables(env.DB)
  const now = nowSec()
  const k = await keyOf(request.headers.get('cf-connecting-ip') ?? 'local')
  if ((await fails(env, k, now)) >= ADMIN_LIMITS.failMax)
    return send(
      shell(
        '잠시 후에',
        '<h1>잠시 후에 다시 시도하세요</h1><p>로그인을 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요.</p>',
      ),
      429,
      {
        'retry-after': String(ADMIN_LIMITS.failWindowSec),
      },
    )

  const cred = readBasic(request.headers.get('authorization'))
  const ok = !!cred && (await sameSecret(cred.user, env.admin_id)) && (await sameSecret(cred.pass, env.admin_pw))
  if (!ok) {
    if (cred) await addFail(env, k, now)
    return send(shell('로그인 필요', '<h1>로그인이 필요해요</h1>'), 401, {
      'www-authenticate': 'Basic realm="merge-conflict admin", charset="UTF-8"',
    })
  }
  await clearFails(env, k)

  if (path === '/admin/upload') {
    if (request.method === 'GET') return send(uploadForm())
    if (!sameOrigin(request)) return send('', 403)
    if (!env.DB) return send(uploadForm('D1 이 연결돼 있지 않아 저장할 수 없어요 (Bindings 의 DB).'), 503)
    if ((Number(request.headers.get('content-length')) || 0) > ADMIN_LIMITS.docBytes + 10_000)
      return send(uploadForm('파일이 너무 커요 (6MB 까지).'), 413)
    let html = ''
    try {
      const file = (await request.formData()).get('file')
      if (file && typeof file !== 'string') html = await file.text()
    } catch {
      return send(uploadForm('파일을 읽지 못했어요.'), 400)
    }
    if (!html.trim() || new TextEncoder().encode(html).length > ADMIN_LIMITS.docBytes)
      return send(uploadForm('비어 있거나 너무 큰 파일이에요 (6MB 까지).'), 400)
    const parts = partsOf(html)
    for (const [n, part] of parts.entries())
      await env.DB.prepare(
        'INSERT INTO admin_docs (id, html, updated_at) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET html = excluded.html, updated_at = excluded.updated_at',
      )
        .bind(partId(n), part, now)
        .run()
    // What a longer page before this one leaves behind.
    for (let n = parts.length; await readPart(env.DB, n); n++)
      await env.DB.prepare('DELETE FROM admin_docs WHERE id = ?').bind(partId(n)).run()
    return new Response(null, { status: 303, headers: { location: '/admin', ...ADMIN_HEADERS } })
  }

  if (path !== '/admin' || request.method !== 'GET') return send(shell('없음', '<h1>없는 페이지예요</h1>'), 404)
  let page = ''
  for (let n = 0; env.DB; n++) {
    const part = await readPart(env.DB, n)
    if (!part) break
    page += part
  }
  return send(page || uploadForm('아직 올린 답지가 없어요.'))
}

async function readPart(db: D1Like, n: number): Promise<string | null> {
  const row = await db.prepare('SELECT html FROM admin_docs WHERE id = ?').bind(partId(n)).first<{ html: string }>()
  return row?.html ?? null
}
