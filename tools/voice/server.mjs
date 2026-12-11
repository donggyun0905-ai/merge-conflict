// GUI for the voice engine: node tools/voice/server.mjs → http://localhost:5181/
// Same engine as the CLI (voice.mjs); every action shows the CLI command that does the same.
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { CLIPS, drop, ensureProxy, generate, MODELS, OUT, pick, request, ROOT, status, takes } from './engine.mjs'

ensureProxy()

const PORT = Number(process.env.PORT ?? 5181)
const PAGE = join(ROOT, 'tools', 'voice', 'ui.html')
const TYPES = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.html': 'text/html; charset=utf-8' }

function send(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function file(res, base, rel) {
  const path = normalize(join(base, rel))
  if (!path.startsWith(base) || !existsSync(path)) return send(res, 404, { error: '없는 파일' })
  res.writeHead(200, {
    'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
  })
  createReadStream(path).pipe(res)
}

async function body(req) {
  let text = ''
  for await (const chunk of req) text += chunk
  return text ? JSON.parse(text) : {}
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const p = decodeURIComponent(url.pathname)
  try {
    if (p === '/') {
      res.writeHead(200, { 'content-type': TYPES['.html'] })
      return res.end(readFileSync(PAGE))
    }
    if (p === '/api/status') return send(res, 200, { ...(await status()), models: Object.keys(MODELS) })
    if (p.startsWith('/api/line/')) {
      const key = p.slice('/api/line/'.length)
      const r = await request(key, { model: url.searchParams.get('model') ?? 'flash' })
      return send(res, 200, { ...r, takes: takes(key) })
    }
    if (p === '/api/gen' && req.method === 'POST') {
      const { key, n = 2, model = 'flash' } = await body(req)
      return send(res, 200, { results: await generate(key, { n, model }) })
    }
    if (p === '/api/pick' && req.method === 'POST') {
      const { key, file: which } = await body(req)
      return send(res, 200, pick(key, which))
    }
    if (p === '/api/drop' && req.method === 'POST') {
      const { key } = await body(req)
      drop(key)
      return send(res, 200, { ok: true })
    }
    if (p.startsWith('/out/')) return file(res, OUT, p.slice(5))
    if (p.startsWith('/clip/')) return file(res, CLIPS, p.slice(6))
    send(res, 404, { error: '없는 주소' })
  } catch (e) {
    send(res, 500, { error: e.message })
  }
})

server.listen(PORT, () => console.log(`성우 음성 도구 GUI: http://localhost:${PORT}/`))
