import { APP_HOSTS, appAnswer } from '../ci/deploy'
import { PROM_HOSTS, PROM_PORT, prometheusApi } from '../metrics/api'
import { REGISTRY_HOSTS, REGISTRY_PORT, registryApi } from '../registry/engine'
import { CONNECT_HOSTS, CONNECT_PORT, connectApi } from '../cdc/engine'
import { PARTNER_HOSTS, PARTNER_PORT, partnerApi } from './partner'
import type { Db } from '../sql/db'
import type { Disk } from '../terminal/fs'
import { HOME } from '../terminal/fs'
import { readState as readService, setting, textSetting } from '../terminal/server'

/**
 * The HTTP servers the work PC can reach. Nothing leaves the browser: each host is a function that
 * answers like the real thing would.
 *
 * - `localhost:8080` (also `127.0.0.1`, `commute-api`): 맑은 출근길 API, a Spring Boot app over HTTP/1.1.
 *   It answers only while the `commute-api` service is running (`systemctl status commute-api`).
 * - `api.dativus.internal`: the company API gateway over HTTPS (HTTP/2). Every call needs
 *   `Authorization: Bearer <token>`; my token is in `~/.dativus/token`.
 *
 * Favorites are kept in a state file so a POST is still there for the next GET.
 */

export const STATE_FILE = '/var/lib/mc/http.json'
export const TOKEN_FILE = `${HOME}/.dativus/token`
/** My read-only developer token (scopes staff:read · notice:read). */
export const MY_TOKEN = 'dtv_dev_3f9a1c27e05b'
export const COMMUTE_HOSTS = ['localhost', '127.0.0.1', 'commute-api']
export const COMMUTE_PORT = 8080
export const GATEWAY = 'api.dativus.internal'

export interface HttpRequest {
  method: string
  scheme: 'http' | 'https'
  host: string
  port: number
  /** Path without the query, as sent. */
  path: string
  query: URLSearchParams
  /** Header names in lower case. */
  headers: Record<string, string>
  body: string
}

export interface HttpResponse {
  version: 'HTTP/1.1' | 'HTTP/2'
  status: number
  headers: [string, string][]
  body: string
  /** How long the server took, in milliseconds (fixed per route, so tests and hints can name it). */
  ms: number
}

/** A request that never got an answer: curl's error number and message. */
export interface HttpFailure {
  curlCode: number
  message: string
}

export type Outcome = { res: HttpResponse } | { fail: HttpFailure }

export const REASON: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  301: 'Moved Permanently',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  415: 'Unsupported Media Type',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
}

// ---------- data ----------

export interface Station {
  id: string
  name: string
  arrivals: { route: string; minutes: number; seatsLeft: number | null }[]
}

export const STATIONS: Station[] = [
  {
    id: '228000710',
    name: '수원역환승센터',
    arrivals: [
      { route: '7770', minutes: 4, seatsLeft: 12 },
      { route: '3000', minutes: 9, seatsLeft: 3 },
      { route: '1007', minutes: 15, seatsLeft: null },
    ],
  },
  {
    id: '228000192',
    name: '광교중앙역',
    arrivals: [
      { route: '8800', minutes: 2, seatsLeft: 20 },
      { route: '400', minutes: 11, seatsLeft: null },
    ],
  },
  {
    id: '206000123',
    name: '판교역',
    arrivals: [
      { route: '9007', minutes: 6, seatsLeft: 8 },
      { route: '8100', minutes: 7, seatsLeft: 0 },
      { route: '3300', minutes: 18, seatsLeft: 25 },
    ],
  },
]

export const DUST: Record<string, number> = { 수원: 42, 성남: 87, 서울: 28, 용인: 55 }

/** The same grades as DustGrade.java (환경부 PM10 기준). */
export const dustGrade = (pm10: number) =>
  pm10 <= 30 ? '좋음' : pm10 <= 80 ? '보통' : pm10 <= 150 ? '나쁨' : '매우 나쁨'

const STAFF = [
  { login: 'hangyeol', name: '한결', team: '서비스개발팀', role: '팀장' },
  { login: 'jihoon', name: '박지훈', team: '서비스개발팀', role: '대리' },
  { login: 'seojun', name: '이서준', team: '서비스개발팀', role: '인턴' },
  { login: 'yuna', name: '최유나', team: '플랫폼팀', role: '선임' },
  { login: 'sungho', name: '윤성호', team: '데이터팀', role: '책임' },
  { login: 'haneul', name: '김하늘', team: '데이터팀', role: '사원' },
  { login: 'taesik', name: '오태식', team: '인프라팀', role: '책임' },
  { login: 'bora', name: '강보라', team: '보안팀', role: '선임' },
]

const NOTICES = [
  { id: 31, title: '사내망 VPN 인증서 교체 안내', team: '보안팀', pinned: true },
  { id: 32, title: '3월 정기 배포 일정 (목요일 14시)', team: '플랫폼팀', pinned: false },
  { id: 33, title: '맑은 출근길 API 응답 형식 안내', team: '서비스개발팀', pinned: false },
]

export interface Favorite {
  id: number
  station: string
  stationName: string
  createdAt: string
}

export interface HttpState {
  favorites: Favorite[]
  nextId: number
}

export async function readState(disk: Disk): Promise<HttpState> {
  try {
    return JSON.parse(await disk.readText(STATE_FILE)) as HttpState
  } catch {
    return { favorites: [], nextId: 1 }
  }
}

export async function saveState(disk: Disk, s: HttpState) {
  await disk.mkdirp(STATE_FILE.slice(0, STATE_FILE.lastIndexOf('/')))
  await disk.writeText(STATE_FILE, JSON.stringify(s))
}

/** Put my API token on a disk if it is not there yet. */
export async function ensureToken(disk: Disk) {
  if (await disk.exists(TOKEN_FILE)) return
  await disk.mkdirp(TOKEN_FILE.slice(0, TOKEN_FILE.lastIndexOf('/')))
  await disk.writeText(TOKEN_FILE, `${MY_TOKEN}\n`)
}

// ---------- answers ----------

const stamp = (now: number) => new Date(now).toISOString().replace(/\.\d+Z$/, '.000+00:00')
const httpDate = (now: number) => new Date(now).toUTCString()

function json(status: number, body: unknown, ms: number, extra: [string, string][] = [], type = 'application/json') {
  return {
    status,
    body: status === 204 ? '' : JSON.stringify(body),
    ms,
    headers: [['Content-Type', type] as [string, string], ...extra],
  }
}

type Answer = ReturnType<typeof json>

const apiError = (status: number, code: string, message: string, ms = 4, extra: [string, string][] = []) =>
  json(status, { code, message }, ms, extra)

function notAllowed(allow: string[]) {
  return apiError(405, 'METHOD_NOT_ALLOWED', `이 주소는 ${allow.join(', ')} 만 받아요`, 2, [['Allow', allow.join(',')]])
}

/** Spring Boot's own error body for a path no controller has. */
function springNotFound(path: string, now: number) {
  return json(404, { timestamp: stamp(now), status: 404, error: 'Not Found', path }, 2)
}

const isJson = (h: Record<string, string>) => /^application\/json\b/i.test(h['content-type'] ?? '')

async function commuteApi(disk: Disk, req: HttpRequest, now: number): Promise<Answer> {
  const { method, path, query } = req
  const read = method === 'GET' || method === 'HEAD'
  if (path === '/actuator/health') {
    if (!read) return notAllowed(['GET'])
    return json(
      200,
      { status: 'UP', components: { db: { status: 'UP' }, diskSpace: { status: 'UP' }, ping: { status: 'UP' } } },
      3,
      [],
      'application/vnd.spring-boot.actuator.v3+json',
    )
  }
  if (path === '/api/bus') {
    if (!read) return notAllowed(['GET'])
    const id = query.get('station')
    if (!id) return apiError(400, 'MISSING_PARAM', 'station 파라미터가 필요해요 (예: /api/bus?station=228000710)')
    const st = STATIONS.find((s) => s.id === id)
    if (!st) return apiError(404, 'STATION_NOT_FOUND', `없는 정류장이에요: ${id}`, 40)
    // The app waits for the public bus API up to bus.api.timeout-ms (the config it was started with).
    const service = await readService(disk)
    const upstream = service.busUpstreamMs ?? 100
    const timeout = setting(service.config, 'bus.api.timeout-ms') ?? 3000
    const body: Record<string, unknown> = { station: st.id, stationName: st.name, updatedAt: stamp(now) }
    if (upstream > timeout && textSetting(service.config, 'bus.api.fallback') === 'cache') {
      // Serve the last answer from the cache, marked stale, instead of an error.
      body.stale = true
      body.cachedAt = stamp(now - 5 * 60_000)
      for (const f of service.busFields ?? ['arrivals']) body[f] = st.arrivals
      return json(200, body, timeout + 6, [['X-Cache', 'STALE']])
    }
    if (upstream > timeout)
      return apiError(
        504,
        'UPSTREAM_TIMEOUT',
        `버스 정보 API (apis.data.go.kr) 가 ${timeout}ms 안에 답하지 않았어요`,
        timeout + 4,
      )
    // The list's JSON name is whatever the running build calls it (api-contract-break renames it).
    for (const f of service.busFields ?? ['arrivals']) body[f] = st.arrivals
    return json(200, body, upstream + 20)
  }
  if (path === '/api/stations') {
    if (!read) return notAllowed(['GET'])
    return json(
      200,
      STATIONS.map((s) => ({ id: s.id, name: s.name })),
      6,
    )
  }
  if (path === '/api/dust') {
    if (!read) return notAllowed(['GET'])
    const region = query.get('region')
    if (!region) return apiError(400, 'MISSING_PARAM', 'region 파라미터가 필요해요 (예: /api/dust?region=수원)')
    const pm10 = DUST[region]
    if (pm10 === undefined) return apiError(404, 'REGION_NOT_FOUND', `측정소가 없는 지역이에요: ${region}`, 30)
    return json(200, { region, pm10, grade: dustGrade(pm10), measuredAt: stamp(now) }, 85)
  }
  const fav = path.match(/^\/api\/favorites(?:\/(\d+))?$/)
  if (fav) {
    const s = await readState(disk)
    if (!fav[1]) {
      if (read) return json(200, s.favorites, 8)
      if (method !== 'POST') return notAllowed(['GET', 'POST'])
      if (!isJson(req.headers))
        return apiError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          `Content-Type '${req.headers['content-type'] ?? '(없음)'}' 은 받지 않아요. application/json 으로 보내요`,
        )
      let body: { station?: unknown }
      try {
        body = JSON.parse(req.body) as { station?: unknown }
      } catch {
        return apiError(400, 'INVALID_JSON', '본문이 JSON 이 아니에요')
      }
      if (typeof body !== 'object' || body === null || typeof body.station !== 'string')
        return apiError(400, 'VALIDATION', 'station (문자열) 이 필요해요: {"station":"228000710"}')
      const st = STATIONS.find((x) => x.id === body.station)
      if (!st) return apiError(404, 'STATION_NOT_FOUND', `없는 정류장이에요: ${body.station}`)
      if (s.favorites.some((f) => f.station === st.id))
        return apiError(409, 'ALREADY_EXISTS', `이미 즐겨찾기에 있어요: ${st.name}`)
      const f: Favorite = { id: s.nextId, station: st.id, stationName: st.name, createdAt: stamp(now) }
      s.favorites.push(f)
      s.nextId++
      await saveState(disk, s)
      return json(201, f, 12, [['Location', `/api/favorites/${f.id}`]])
    }
    const id = Number(fav[1])
    const f = s.favorites.find((x) => x.id === id)
    if (read) return f ? json(200, f, 5) : apiError(404, 'FAVORITE_NOT_FOUND', `없는 즐겨찾기예요: ${id}`)
    if (method !== 'DELETE') return notAllowed(['GET', 'DELETE'])
    if (!f) return apiError(404, 'FAVORITE_NOT_FOUND', `없는 즐겨찾기예요: ${id}`)
    s.favorites = s.favorites.filter((x) => x.id !== id)
    await saveState(disk, s)
    return json(204, null, 6)
  }
  return springNotFound(path, now)
}

const SCOPES = ['staff:read', 'notice:read']

function gatewayError(status: number, error: string, message: string, extra: [string, string][] = []) {
  return json(status, { error, message }, 9, extra)
}

function gateway(req: HttpRequest): Answer {
  const auth = req.headers.authorization
  if (!auth)
    return gatewayError(401, 'unauthorized', 'Authorization 헤더가 없어요 (Authorization: Bearer <토큰>)', [
      ['www-authenticate', 'Bearer realm="dativus"'],
    ])
  const m = auth.match(/^Bearer\s+(\S+)$/i)
  if (!m)
    return gatewayError(401, 'unauthorized', 'Bearer 방식만 받아요 (Authorization: Bearer <토큰>)', [
      ['www-authenticate', 'Bearer realm="dativus"'],
    ])
  if (m[1] !== MY_TOKEN)
    return gatewayError(401, 'invalid_token', '토큰이 틀렸거나 만료됐어요', [
      ['www-authenticate', 'Bearer realm="dativus", error="invalid_token"'],
    ])
  const read = req.method === 'GET' || req.method === 'HEAD'
  const limit: [string, string][] = [
    ['x-ratelimit-limit', '600'],
    ['x-ratelimit-remaining', '597'],
  ]
  const ok = (body: unknown, ms = 25) => json(200, body, ms, limit)
  if (req.path === '/v1/me') {
    if (!read) return gatewayError(405, 'method_not_allowed', 'GET 만 받아요', [['allow', 'GET']])
    return ok({ login: 'dev', team: '서비스개발팀', scopes: SCOPES }, 18)
  }
  if (req.path === '/v1/staff') {
    if (!read) return gatewayError(405, 'method_not_allowed', 'GET 만 받아요', [['allow', 'GET']])
    const team = req.query.get('team')
    const rows = team ? STAFF.filter((s) => s.team === team) : STAFF
    return ok({ count: rows.length, items: rows })
  }
  if (req.path === '/v1/notices') {
    if (read) return ok({ count: NOTICES.length, items: NOTICES }, 21)
    if (req.method === 'POST')
      return gatewayError(403, 'insufficient_scope', '이 토큰에는 notice:write 권한이 없어요', [
        ['www-authenticate', 'Bearer realm="dativus", error="insufficient_scope", scope="notice:write"'],
      ])
    return gatewayError(405, 'method_not_allowed', 'GET, POST 만 받아요', [['allow', 'GET, POST']])
  }
  return gatewayError(404, 'not_found', `없는 API 예요: ${req.path}`)
}

const refused = (host: string, port: number): HttpFailure => ({
  curlCode: 7,
  message: `Failed to connect to ${host} port ${port} after 0 ms: Couldn't connect to server`,
})

/** Send one request to the PC's network. */
export async function send(disk: Disk, req: HttpRequest, now = Date.now(), db?: Db): Promise<Outcome> {
  let a: Answer
  let version: HttpResponse['version'] = 'HTTP/1.1'
  const base: [string, string][] = []
  if (PROM_HOSTS.includes(req.host) || (COMMUTE_HOSTS.includes(req.host) && req.port === PROM_PORT)) {
    if (req.port !== PROM_PORT || req.scheme === 'https') return { fail: refused(req.host, req.port) }
    a = await prometheusApi(disk, req, now)
    base.push(['Date', httpDate(now)])
  } else if (COMMUTE_HOSTS.includes(req.host)) {
    if (req.port !== COMMUTE_PORT) return { fail: refused(req.host, req.port) }
    if (req.scheme === 'https')
      return {
        fail: {
          curlCode: 35,
          message: 'OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number (이 서버는 http 예요)',
        },
      }
    if ((await readService(disk)).status !== 'active') return { fail: refused(req.host, req.port) }
    a = await commuteApi(disk, req, now)
    base.push(['Date', httpDate(now)])
  } else if (req.host === GATEWAY) {
    if (req.scheme === 'http') {
      if (req.port !== 80) return { fail: refused(req.host, req.port) }
      const target = `https://${GATEWAY}${req.path}${req.query.size ? `?${req.query}` : ''}`
      return {
        res: {
          version: 'HTTP/1.1',
          status: 301,
          headers: [
            ['Server', 'nginx'],
            ['Content-Type', 'text/html'],
            ['Location', target],
          ],
          body: '<html>\r\n<head><title>301 Moved Permanently</title></head>\r\n<body>\r\n<center><h1>301 Moved Permanently</h1></center>\r\n<hr><center>nginx</center>\r\n</body>\r\n</html>\r\n',
          ms: 2,
        },
      }
    }
    if (req.port !== 443) return { fail: refused(req.host, req.port) }
    version = 'HTTP/2'
    a = gateway(req)
    a.headers = a.headers.map(([k, v]) => [k.toLowerCase(), v])
    base.push(['server', 'nginx'], ['date', httpDate(now)])
  } else if (Object.values(APP_HOSTS).includes(req.host)) {
    // The CD-deployed app servers (ci/deploy.ts): nothing there until a job deploys.
    if (req.port !== (req.scheme === 'https' ? 443 : 80)) return { fail: refused(req.host, req.port) }
    const app = await appAnswer(disk, req.host, req.method, req.path)
    if (!app || app === 'down') return { fail: refused(req.host, req.port) }
    a = { status: app.status, headers: [['Content-Type', 'application/json']], body: app.body, ms: 6 }
    base.push(['Date', httpDate(now)])
  } else if (REGISTRY_HOSTS.includes(req.host)) {
    // Confluent Schema Registry (registry/engine.ts): plain http on 8081.
    if (req.port !== REGISTRY_PORT || req.scheme === 'https') return { fail: refused(req.host, req.port) }
    a = await registryApi(disk, req)
    base.push(['Date', httpDate(now)])
  } else if (CONNECT_HOSTS.includes(req.host)) {
    // Kafka Connect with Debezium (cdc/engine.ts): plain http on 8083, needs the company DB.
    if (req.port !== CONNECT_PORT || req.scheme === 'https') return { fail: refused(req.host, req.port) }
    a = await connectApi(disk, db, req, now)
    base.push(['Date', httpDate(now)])
  } else if (PARTNER_HOSTS.includes(req.host)) {
    if (req.port !== PARTNER_PORT || req.scheme === 'https') return { fail: refused(req.host, req.port) }
    a = await partnerApi(disk, req)
    base.push(['Date', httpDate(now)])
  } else {
    return { fail: { curlCode: 6, message: `Could not resolve host: ${req.host}` } }
  }
  const headers: [string, string][] = version === 'HTTP/2' ? [...base, ...a.headers] : [...a.headers, ...base]
  const body = req.method === 'HEAD' ? '' : a.body
  if (a.body && version === 'HTTP/1.1')
    headers.push(['Content-Length', String(new TextEncoder().encode(a.body).length)])
  if (a.body && version === 'HTTP/2') headers.push(['content-length', String(new TextEncoder().encode(a.body).length)])
  return { res: { version, status: a.status, headers, body, ms: a.ms } }
}
