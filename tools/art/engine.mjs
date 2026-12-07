// The picture engine: Gemini calls, candidates on disk, and picking one into the game.
// The CLI (art.mjs) and the GUI (server.mjs) both call only these functions.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { allItems, buildPrompt, findItem, parseCatalog, targetOf } from './catalog.mjs'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const DOC = join(ROOT, 'docs', 'CUTSCENE_PROMPTS.md')
export const OUT = join(ROOT, 'tools', 'art', 'out')
export const REFS = join(ROOT, 'tools', 'art', 'refs')

export const MODELS = { pro: 'gemini-3-pro-image', flash: 'gemini-3.1-flash-image' }
export const SIZES = ['1K', '2K', '4K']
const API = 'https://generativelanguage.googleapis.com/v1beta/models'

/**
 * Node's own fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 (Node 22.21+).
 * Behind a proxy (cloud sessions), run the script again with it on. Call first thing in an entry script.
 */
export function ensureProxy() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
  if (!proxy || process.env.NODE_USE_ENV_PROXY) return
  const r = spawnSync(process.execPath, ['--disable-warning=UNDICI-EHPA', ...process.argv.slice(1)], {
    stdio: 'inherit',
    env: { ...process.env, NODE_USE_ENV_PROXY: '1' },
  })
  process.exit(r.status ?? 1)
}

export const loadCatalog = () => parseCatalog(readFileSync(DOC, 'utf8'))

/** Every item with whether its picture is in the game yet and how many candidates wait. */
export function status(catalog = loadCatalog()) {
  return allItems(catalog).map((item) => ({
    ...item,
    target: targetOf(item).file,
    done: existsSync(join(ROOT, targetOf(item).file)),
    candidates: candidates(item.id).length,
  }))
}

/** Candidate files for an id, oldest first (paths relative to tools/art/out). */
export function candidates(id) {
  const dir = join(OUT, id)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .sort()
    .map((f) => `${id}/${f}`)
}

function refPart(id) {
  const file = join(REFS, `${id}.webp`)
  if (!existsSync(file)) return null
  return { inlineData: { mimeType: 'image/webp', data: readFileSync(file).toString('base64') } }
}

/** The exact request for an id (also shown by `show` and the GUI). */
export function request(id, { model = 'pro', size = '2K', catalog = loadCatalog() } = {}) {
  const p = buildPrompt(catalog, id)
  const missing = p.refs.filter((r) => !existsSync(join(REFS, `${r}.webp`)))
  return { ...p, model: MODELS[model] ?? model, size, missing }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function explain(code, body) {
  if (code === 429 && body.includes('free_tier'))
    return '무료 등급은 이미지 모델 한도가 0 이에요. AI Studio 에서 결제를 연결하세요.'
  if (code === 429) return '요청 한도를 넘었어요. 잠시 뒤 다시 하세요.'
  if (code === 401 || code === 403)
    return 'API 키가 없거나 틀려요. GEMINI_API_KEY 를 넣거나 (클라우드 세션은 Network secrets) 확인하세요.'
  if (code === 400) return `요청이 거절됐어요: ${body.slice(0, 300)}`
  return `Gemini 오류 ${code}: ${body.slice(0, 300)}`
}

/** One picture. Retries while the model is busy (503) or briefly rate limited. */
async function callOnce(req, refs) {
  const body = {
    contents: [{ parts: [...refs, { text: req.text }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: req.aspect, imageSize: req.size } },
  }
  const headers = { 'content-type': 'application/json' }
  if (process.env.GEMINI_API_KEY) headers['x-goog-api-key'] = process.env.GEMINI_API_KEY
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}/${req.model}:generateContent`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
    const text = await res.text()
    if (res.ok) {
      const data = JSON.parse(text)
      const cand = data.candidates?.[0]
      const part = cand?.content?.parts?.find((p) => p.inlineData)
      if (part) return Buffer.from(part.inlineData.data, 'base64')
      throw new Error(`그림이 오지 않았어요 (${cand?.finishReason ?? data.promptFeedback?.blockReason ?? '이유 없음'})`)
    }
    const busy = res.status === 503 || res.status === 500 || (res.status === 429 && !text.includes('free_tier'))
    if (!busy || attempt >= 5) throw new Error(explain(res.status, text))
    await sleep(15000 * (attempt + 1))
  }
}

/**
 * Make n candidates for an id. Saves tools/art/out/<id>/<time>-<k>.png and the prompt next to them.
 * onEach(result) is called as each one finishes: { file } or { error }.
 */
export async function generate(id, { n = 3, model = 'pro', size = '2K', onEach = () => {} } = {}) {
  const req = request(id, { model, size })
  const refs = req.refs.map(refPart).filter(Boolean)
  const dir = join(OUT, id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'prompt.txt'), `${req.model} ${size}\nrefs: ${req.refs.join(', ') || '-'}\n\n${req.text}\n`)
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const results = await Promise.all(
    Array.from({ length: n }, async (_, k) => {
      try {
        const png = await callOnce(req, refs)
        const name = `${stamp}-${k + 1}.png`
        writeFileSync(join(dir, name), png)
        const r = { file: `${id}/${name}` }
        onEach(r)
        return r
      } catch (e) {
        const r = { error: e.message }
        onEach(r)
        return r
      }
    }),
  )
  return results
}

/**
 * Put a candidate into the game: crop to the target size and save as webp under the size limit.
 * `which` is a candidate path (as candidates() gives it) or its number in that list, counting from 1.
 */
export async function pick(id, which) {
  const catalog = loadCatalog()
  const item = findItem(catalog, id)
  if (!item) throw new Error(`없는 그림 id: ${id}`)
  const list = candidates(id)
  const chosen = /^\d+$/.test(String(which)) ? list[Number(which) - 1] : list.find((c) => c === which)
  if (!chosen) throw new Error(`후보가 없어요: ${which} (후보 ${list.length}장)`)
  const { default: sharp } = await import('sharp')
  const t = targetOf(item)
  const dest = join(ROOT, t.file)
  mkdirSync(dirname(dest), { recursive: true })
  let quality = 82
  let buf
  for (;;) {
    buf = await sharp(join(OUT, chosen)).resize(t.width, t.height, { fit: 'cover' }).webp({ quality }).toBuffer()
    if (buf.length <= t.maxKB * 1024 || quality <= 50) break
    quality -= 6
  }
  writeFileSync(dest, buf)
  return { file: relative(ROOT, dest), kb: Math.round(buf.length / 1024), quality, from: chosen }
}
