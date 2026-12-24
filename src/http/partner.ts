import type { Disk } from '../terminal/fs'
import type { HttpRequest } from './server'

/**
 * 제휴 결제사의 API (`http://partner-pay:9400`), which the subsidiary's work reads its payments from:
 * pages with a cursor, a token, a server that is sometimes busy (503), and refunds that need an
 * Idempotency-Key. It is there only once a job has put its data on the disk (`seedPartner`).
 */
export const PARTNER_HOSTS = ['partner-pay']
export const PARTNER_PORT = 9400
export const PARTNER_FILE = '/var/lib/mc/partner.json'

export interface PartnerPayment {
  id: string
  order: string
  day: string
  amount: number
  status: 'paid' | 'canceled'
}

export interface PartnerRefund {
  id: string
  payment: string
  amount: number
  key: string
}

export interface PartnerState {
  token: string
  pageSize: number
  payments: PartnerPayment[]
  /** Cursors that answer 503 the first time they are asked for. */
  busy: string[]
  refunds: PartnerRefund[]
}

export async function readPartner(disk: Disk): Promise<PartnerState | null> {
  if (!(await disk.exists(PARTNER_FILE))) return null
  return JSON.parse(await disk.readText(PARTNER_FILE)) as PartnerState
}

export async function seedPartner(disk: Disk, s: PartnerState) {
  await disk.mkdirp(PARTNER_FILE.slice(0, PARTNER_FILE.lastIndexOf('/')))
  await disk.writeText(PARTNER_FILE, JSON.stringify(s))
}

const cursorOf = (at: number) => `c${(at * 7919 + 104729).toString(36)}`

export async function partnerApi(disk: Disk, req: HttpRequest) {
  const answer = (status: number, body: unknown, extra: [string, string][] = []) => ({
    status,
    body: JSON.stringify(body),
    ms: status === 503 ? 3 : 48,
    headers: [['Content-Type', 'application/json'] as [string, string], ...extra],
  })
  const s = await readPartner(disk)
  if (!s) return answer(404, { error: 'not_found' })
  if (req.headers.authorization !== `Bearer ${s.token}`)
    return answer(401, { error: 'unauthorized', message: 'Authorization: Bearer <토큰> 이 필요해요' }, [
      ['WWW-Authenticate', 'Bearer'],
    ])
  const read = req.method === 'GET' || req.method === 'HEAD'
  if (req.path === '/v1/payments' && read) {
    const day = req.query.get('day')
    if (!day) return answer(400, { error: 'missing_param', message: 'day=YYYY-MM-DD 가 필요해요' })
    const rows = s.payments.filter((p) => p.day === day)
    const cursor = req.query.get('cursor')
    let at = 0
    if (cursor) {
      while (at < rows.length && cursorOf(at) !== cursor) at += s.pageSize
      if (at >= rows.length) return answer(400, { error: 'bad_cursor', message: '모르는 cursor 예요' })
      if (s.busy.includes(cursor)) {
        s.busy = s.busy.filter((c) => c !== cursor)
        await seedPartner(disk, s)
        return answer(503, { error: 'busy', message: '잠시 뒤에 다시 불러 주세요' }, [['Retry-After', '1']])
      }
    }
    const next = at + s.pageSize
    return answer(200, {
      items: rows.slice(at, next),
      next_cursor: next < rows.length ? cursorOf(next) : null,
    })
  }
  if (req.path === '/v1/refunds' && read) return answer(200, { items: s.refunds })
  if (req.path === '/v1/refunds' && req.method === 'POST') {
    const key = req.headers['idempotency-key']
    if (!key) return answer(400, { error: 'missing_key', message: 'Idempotency-Key 헤더가 필요해요' })
    const before = s.refunds.find((r) => r.key === key)
    if (before) return answer(200, before, [['Idempotent-Replayed', 'true']])
    let body: { payment?: unknown; amount?: unknown } | null = null
    try {
      body = JSON.parse(req.body) as { payment?: unknown; amount?: unknown }
    } catch {
      // Answered below.
    }
    const paid = s.payments.find((p) => p.id === body?.payment)
    if (!body || !paid || typeof body.amount !== 'number')
      return answer(422, { error: 'invalid', message: '{"payment":"결제 id","amount":숫자} 로 보내요' })
    const refund: PartnerRefund = { id: `rf_${s.refunds.length + 1}`, payment: paid.id, amount: body.amount, key }
    s.refunds.push(refund)
    await seedPartner(disk, s)
    return answer(201, refund)
  }
  return answer(404, { error: 'not_found', message: `없는 주소예요: ${req.path}` })
}

/** The cursor of the page that starts at row `at` of a day. */
export const partnerCursor = cursorOf
