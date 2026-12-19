import type { Disk } from '../terminal/fs'
import type { Db } from '../sql/db'
import { resolvePath } from '../terminal/io'
import { REASON, send } from './server'
import type { HttpFailure, HttpRequest, HttpResponse } from './server'

/**
 * curl, the way a backend developer uses it: methods, headers, a body (inline, from a file or as
 * --json), -i / -I / -v to see the headers, -s / -S, -o, -w, -L, -f, -m and -G. Output and errors
 * follow curl 8: the body on stdout, the progress meter and `curl: (N) …` on stderr, the same exit
 * codes. The terminal `curl` and the API client app both call `curl()`.
 */

export const CURL_VERSION = 'curl 8.5.0 (x86_64-pc-linux-gnu) libcurl/8.5.0 OpenSSL/3.0.13 zlib/1.3 nghttp2/1.59.0'
const UA = 'curl/8.5.0'

export interface CurlExchange {
  req: HttpRequest
  /** The answer (the last one when -L followed redirects), or why there was none. */
  res: HttpResponse | null
  fail: HttpFailure | null
}

export interface CurlResult {
  out: string
  err: string
  code: number
  /** Every request sent, in order (more than one when -L followed a redirect). */
  exchanges: CurlExchange[]
}

const BOOL = new Set(['i', 'I', 's', 'S', 'v', 'L', 'f', 'k', 'G', 'g', 'N', '#'])
const VALUE = new Set(['X', 'H', 'd', 'o', 'w', 'm', 'A', 'e', 'u', 'T'])

const HELP = `Usage: curl [options...] <url>
 -d, --data <data>          본문 보내기 (POST, 기본 Content-Type: application/x-www-form-urlencoded)
     --json <data>          JSON 본문 (Content-Type · Accept: application/json 을 붙여 줌)
 -f, --fail                 400 이상이면 본문 없이 실패 (종료 코드 22)
 -G, --get                  -d 값을 주소의 ? 뒤에 붙여 GET
 -H, --header <header>      헤더 하나 더하기 ("이름: 값")
 -i, --include              응답 헤더도 보기
 -I, --head                 헤더만 (HEAD 요청)
 -L, --location             리다이렉트 따라가기
 -m, --max-time <seconds>   이 시간 넘으면 포기 (종료 코드 28)
 -o, --output <file>        본문을 파일로
 -s, --silent               진행 표시 · 오류 숨기기 (-S 를 같이 쓰면 오류는 보여 줌)
 -v, --verbose              요청 · 응답을 자세히 (> 보낸 것, < 받은 것)
 -w, --write-out <format>   끝에 출력: %{http_code} %{time_total} %{size_download} %{content_type}
 -X, --request <method>     메서드 (GET · POST · PUT · PATCH · DELETE)
 -A, --user-agent <name>    User-Agent 바꾸기
 -V, --version              버전`

interface Opts {
  url: string | null
  method: string | null
  headers: string[]
  data: string[]
  json: string[]
  include: boolean
  head: boolean
  silent: boolean
  showError: boolean
  verbose: boolean
  location: boolean
  fail: boolean
  get: boolean
  output: string | null
  writeOut: string | null
  maxTime: number | null
  agent: string | null
}

type Parsed = { opts: Opts } | { result: CurlResult }

const done = (out: string, err: string, code: number): { result: CurlResult } => ({
  result: { out, err, code, exchanges: [] },
})

function parseArgs(args: string[]): Parsed {
  const o: Opts = {
    url: null,
    method: null,
    headers: [],
    data: [],
    json: [],
    include: false,
    head: false,
    silent: false,
    showError: false,
    verbose: false,
    location: false,
    fail: false,
    get: false,
    output: null,
    writeOut: null,
    maxTime: null,
    agent: null,
  }
  const long: Record<string, string> = {
    '--request': 'X',
    '--header': 'H',
    '--data': 'd',
    '--data-raw': 'd',
    '--data-binary': 'd',
    '--data-ascii': 'd',
    '--output': 'o',
    '--write-out': 'w',
    '--max-time': 'm',
    '--user-agent': 'A',
    '--include': 'i',
    '--head': 'I',
    '--silent': 's',
    '--show-error': 'S',
    '--verbose': 'v',
    '--location': 'L',
    '--fail': 'f',
    '--fail-with-body': 'f',
    '--insecure': 'k',
    '--get': 'G',
    '--compressed': 'N',
    '--globoff': 'g',
  }
  const set = (flag: string, value?: string) => {
    switch (flag) {
      case 'X':
        o.method = value!.toUpperCase()
        break
      case 'H':
        o.headers.push(value!)
        break
      case 'd':
        o.data.push(value!)
        break
      case 'o':
        o.output = value!
        break
      case 'w':
        o.writeOut = value!
        break
      case 'm':
        o.maxTime = Number(value)
        break
      case 'A':
        o.agent = value!
        break
      case 'i':
        o.include = true
        break
      case 'I':
        o.head = true
        break
      case 's':
        o.silent = true
        break
      case 'S':
        o.showError = true
        break
      case 'v':
        o.verbose = true
        break
      case 'L':
        o.location = true
        break
      case 'f':
        o.fail = true
        break
      case 'G':
        o.get = true
        break
    }
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a === '-V' || a === '--version') return done(CURL_VERSION, '', 0)
    if (a === '-h' || a === '--help') return done(HELP, '', 0)
    if (a === '--json') {
      if (i + 1 >= args.length) return done('', `curl: option --json: requires parameter`, 2)
      o.json.push(args[++i]!)
      continue
    }
    if (a === '--url') {
      o.url = args[++i] ?? null
      continue
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=')
      const name = eq > 0 ? a.slice(0, eq) : a
      const flag = long[name]
      if (!flag)
        return done(
          '',
          `curl: option ${a}: is unknown\ncurl: try 'curl --help' or 'curl --manual' for more information`,
          2,
        )
      if (VALUE.has(flag)) {
        const v = eq > 0 ? a.slice(eq + 1) : args[++i]
        if (v === undefined) return done('', `curl: option ${name}: requires parameter`, 2)
        set(flag, v)
      } else set(flag)
      continue
    }
    if (a.startsWith('-') && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j]!
        if (VALUE.has(f)) {
          const rest = a.slice(j + 1)
          const v = rest || args[++i]
          if (v === undefined) return done('', `curl: option -${f}: requires parameter`, 2)
          set(f, v)
          break
        }
        if (!BOOL.has(f))
          return done(
            '',
            `curl: option -${f}: is unknown\ncurl: try 'curl --help' or 'curl --manual' for more information`,
            2,
          )
        set(f)
      }
      continue
    }
    if (o.url === null) o.url = a
  }
  return { opts: o }
}

function parseUrl(
  raw: string,
): { scheme: 'http' | 'https'; host: string; port: number; path: string; query: string } | null {
  const m = raw.match(/^(?:([a-zA-Z][a-zA-Z0-9+.-]*):\/\/)?([^/?#:]+)(?::(\d+))?([^?#]*)(?:\?([^#]*))?/)
  if (!m || !m[2]) return null
  const scheme = (m[1] ?? 'http').toLowerCase()
  if (scheme !== 'http' && scheme !== 'https') return null
  const port = m[3] ? Number(m[3]) : scheme === 'https' ? 443 : 80
  return { scheme, host: m[2].toLowerCase(), port, path: m[4] || '/', query: m[5] ?? '' }
}

function headerLines(res: HttpResponse): string[] {
  const status = res.version === 'HTTP/2' ? `HTTP/2 ${res.status}` : `HTTP/1.1 ${res.status} `
  return [status, ...res.headers.map(([k, v]) => `${k}: ${v}`)]
}

const typeOf = (res: HttpResponse) => res.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? ''

function writeOut(fmt: string, ex: CurlExchange, url: string, totalMs: number): string {
  const res = ex.res
  const vars: Record<string, string> = {
    http_code: String(res?.status ?? 0).padStart(3, '0'),
    response_code: String(res?.status ?? 0).padStart(3, '0'),
    time_total: (totalMs / 1000).toFixed(6),
    time_starttransfer: (Math.max(0, totalMs - 1) / 1000).toFixed(6),
    time_connect: '0.000312',
    size_download: String(res ? new TextEncoder().encode(res.body).length : 0),
    content_type: res ? typeOf(res) : '',
    url_effective: url,
    method: ex.req.method,
    num_redirects: '0',
  }
  return fmt
    .replace(/%\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\r/g, '')
}

function progress(bytes: number, ms: number): string {
  const pct = bytes ? 100 : 0
  const speed = String(bytes ? Math.round(bytes / Math.max(ms / 1000, 0.001)) : 0)
  const pad = (s: string | number, n: number) => String(s).padStart(n)
  return [
    '  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current',
    '                                 Dload  Upload   Total   Spent    Left  Speed',
    `${pad(pct, 3)} ${pad(bytes, 5)}  ${pad(pct, 3)} ${pad(bytes, 5)}    0     0  ${pad(speed, 5)}      0 --:--:-- --:--:-- --:--:-- ${pad(speed, 5)}`,
  ].join('\n')
}

/**
 * curl [options] <url>. `tty`: stdout is the screen (no progress meter then, like the real one).
 * The caller prints `out` to stdout and `err` to the screen.
 */
export async function curl(
  disk: Disk,
  args: string[],
  cwd: string,
  tty: boolean,
  stdin: string | null = null,
  now = Date.now(),
  db?: Db,
): Promise<CurlResult> {
  const parsed = parseArgs(args)
  if ('result' in parsed) return parsed.result
  const o = parsed.opts
  const exchanges: CurlExchange[] = []
  const errOut: string[] = []
  const quiet = o.silent && !o.showError
  const fail = (code: number, message: string): CurlResult => {
    if (!quiet) errOut.push(`curl: (${code}) ${message}`)
    return { out: '', err: errOut.join('\n'), code, exchanges }
  }
  if (!o.url)
    return {
      out: '',
      err: "curl: no URL specified\ncurl: try 'curl --help' or 'curl --manual' for more information",
      code: 2,
      exchanges,
    }

  // The body: -d values joined with &, @file read from the disk, @- from stdin.
  const readData = async (d: string) => {
    if (!d.startsWith('@')) return d
    const name = d.slice(1)
    if (name === '-') return (stdin ?? '').replace(/\r?\n/g, '')
    const path = resolvePath(name, cwd)
    if (!(await disk.exists(path)) || (await disk.isDir(path))) {
      errOut.push(`Warning: Couldn't read data from file "${name}", this makes an empty POST.`)
      return ''
    }
    return (await disk.readText(path)).replace(/\r?\n/g, '')
  }
  const parts: string[] = []
  for (const d of o.data) parts.push(await readData(d))
  for (const d of o.json) parts.push(await readData(d))
  let body = parts.join(o.json.length ? '' : '&')

  const headers: Record<string, string> = {}
  const shownOrder: string[] = []
  const put = (name: string, value: string) => {
    const k = name.toLowerCase()
    if (!(k in headers)) shownOrder.push(name)
    headers[k] = value
  }

  let url = o.url
  if (o.get && body) {
    url += (url.includes('?') ? '&' : '?') + body
    body = ''
  }
  const u = parseUrl(url)
  if (!u) return fail(3, 'URL rejected: Malformed input to a URL function')

  put('Host', u.port === (u.scheme === 'https' ? 443 : 80) ? u.host : `${u.host}:${u.port}`)
  put('User-Agent', o.agent ?? UA)
  put('Accept', o.json.length ? 'application/json' : '*/*')
  const hasBody = o.data.length > 0 || o.json.length > 0
  if (hasBody && !o.get) {
    put('Content-Type', o.json.length ? 'application/json' : 'application/x-www-form-urlencoded')
    put('Content-Length', String(new TextEncoder().encode(body).length))
  }
  for (const h of o.headers) {
    const i = h.indexOf(':')
    if (i <= 0) continue
    const name = h.slice(0, i).trim()
    const value = h.slice(i + 1).trim()
    if (!value) {
      delete headers[name.toLowerCase()]
      continue
    }
    put(name, value)
  }

  const method = o.method ?? (o.head ? 'HEAD' : hasBody && !o.get ? 'POST' : 'GET')
  let target = u
  let total = 0
  let res: HttpResponse | null = null
  for (let hop = 0; hop < 10; hop++) {
    const req: HttpRequest = {
      method,
      scheme: target.scheme,
      host: target.host,
      port: target.port,
      path: target.path,
      query: new URLSearchParams(target.query),
      headers: {
        ...headers,
        host: target.port === (target.scheme === 'https' ? 443 : 80) ? target.host : `${target.host}:${target.port}`,
      },
      body: method === 'GET' || method === 'HEAD' ? '' : body,
    }
    const pathQ = `${target.path}${target.query ? `?${target.query}` : ''}`
    if (o.verbose) {
      const ip = target.host === 'localhost' || target.host === '127.0.0.1' ? '127.0.0.1' : '10.20.0.15'
      errOut.push(`*   Trying ${ip}:${target.port}...`)
    }
    const r = await send(disk, req, now, db)
    if ('fail' in r) {
      exchanges.push({ req, res: null, fail: r.fail })
      if (!tty && !o.silent) errOut.push(progress(0, 0))
      return fail(r.fail.curlCode, r.fail.message)
    }
    res = r.res
    total += res.ms
    exchanges.push({ req, res, fail: null })
    if (o.maxTime !== null && total > o.maxTime * 1000)
      return fail(28, `Operation timed out after ${Math.round(o.maxTime * 1000)} milliseconds with 0 bytes received`)
    if (o.verbose) {
      const ip = target.host === 'localhost' || target.host === '127.0.0.1' ? '127.0.0.1' : '10.20.0.15'
      errOut.push(`* Connected to ${target.host} (${ip}) port ${target.port}`)
      if (target.scheme === 'https')
        errOut.push('* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384', '* using HTTP/2')
      errOut.push(`> ${method} ${pathQ} ${res.version === 'HTTP/2' ? 'HTTP/2' : 'HTTP/1.1'}`)
      for (const name of shownOrder) {
        const k = name.toLowerCase()
        const v = k === 'host' ? req.headers.host : headers[k]
        if (v !== undefined) errOut.push(`> ${name}: ${v}`)
      }
      errOut.push('> ')
      for (const line of headerLines(res)) errOut.push(`< ${line}`)
      errOut.push('< ')
    }
    const loc = res.headers.find(([k]) => k.toLowerCase() === 'location')?.[1]
    if (o.location && loc && res.status >= 300 && res.status < 400) {
      const next = parseUrl(loc.startsWith('/') ? `${target.scheme}://${target.host}:${target.port}${loc}` : loc)
      if (!next) break
      if (o.verbose) errOut.push(`* Issue another request to this URL: '${loc}'`)
      target = next
      continue
    }
    break
  }
  if (!res) return fail(47, 'Maximum (10) redirects followed')

  const last = exchanges[exchanges.length - 1]!
  if (o.fail && res.status >= 400) {
    if (!o.silent && !tty) errOut.push(progress(0, res.ms))
    return fail(22, `The requested URL returned error: ${res.status}`)
  }

  let out = ''
  if (o.include || o.head) {
    // Every hop's headers with -i -L, like the real one.
    for (const ex of exchanges) if (ex.res) out += `${headerLines(ex.res).join('\r\n')}\r\n\r\n`
  }
  if (!o.head) out += res.body
  if (o.verbose) out = res.body
  if (o.output) {
    const path = o.output === '/dev/null' ? '/dev/null' : resolvePath(o.output, cwd)
    const dir = path.slice(0, path.lastIndexOf('/')) || '/'
    if (path !== '/dev/null' && !(await disk.exists(dir))) {
      return fail(23, `Failure writing output to destination, passed ${res.body.length} returned 0`)
    }
    if (path !== '/dev/null') await disk.writeText(path, o.include ? out : res.body)
    out = ''
    if (!o.silent) errOut.unshift(progress(new TextEncoder().encode(res.body).length, res.ms))
  } else if (!tty && !o.silent && !o.verbose) {
    errOut.unshift(progress(new TextEncoder().encode(res.body).length, res.ms))
  }
  if (o.verbose) errOut.push(`* Connection #0 to host ${target.host} left intact`)
  if (o.writeOut) out += writeOut(o.writeOut, last, url, total)
  return { out, err: errOut.join('\n'), code: 0, exchanges }
}

/** "200 OK" for a status code. */
export const statusText = (status: number) => `${status} ${REASON[status] ?? ''}`.trim()
