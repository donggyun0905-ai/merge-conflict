// GUI for the picture engine: node tools/art/server.mjs → http://localhost:5180/
// Same engine as the CLI (art.mjs); every action shows the CLI command that does the same.
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { candidates, ensureProxy, generate, MODELS, OUT, pick, REFS, request, ROOT, SIZES, status } from './engine.mjs'

ensureProxy()

const PORT = Number(process.env.PORT ?? 5180)
const PAGE = join(ROOT, 'tools', 'art', 'ui.html')
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8' }

/** Ids with a generation running, so the page can show it after a reload. */
const running = new Map()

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
    if (p === '/api/items') return send(res, 200, { items: status(), models: Object.keys(MODELS), sizes: SIZES })
    if (p.startsWith('/api/item/')) {
      const id = p.slice('/api/item/'.length)
      const r = request(id, {
        model: url.searchParams.get('model') ?? 'pro',
        size: url.searchParams.get('size') ?? '2K',
      })
      const s = status().find((x) => x.id === id)
      return send(res, 200, {
        ...r,
        done: s?.done,
        target: s?.target,
        candidates: candidates(id),
        running: running.get(id) ?? 0,
      })
    }
    if (p === '/api/gen' && req.method === 'POST') {
      const { id, n = 3, model = 'pro', size = '2K' } = await body(req)
      running.set(id, (running.get(id) ?? 0) + n)
      const results = await generate(id, { n, model, size }).finally(() =>
        running.set(id, Math.max(0, running.get(id) - n)),
      )
      return send(res, 200, { results })
    }
    if (p === '/api/pick' && req.method === 'POST') {
      const { id, file: which } = await body(req)
      return send(res, 200, await pick(id, which))
    }
    if (p.startsWith('/out/')) return file(res, OUT, p.slice(5))
    if (p.startsWith('/refs/')) return file(res, REFS, p.slice(6))
    if (p.startsWith('/final/')) {
      // Only the picture an item puts in the game, by id.
      const s = status().find((x) => x.id === p.slice(7))
      return s ? file(res, ROOT, s.target) : send(res, 404, { error: '없는 그림 id' })
    }
    send(res, 404, { error: '없는 주소' })
  } catch (e) {
    send(res, 500, { error: e.message })
  }
})

server.listen(PORT, () => console.log(`그림 도구 GUI: http://localhost:${PORT}/`))
