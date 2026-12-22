// The voice engine: recorded lines (성우 음성) with Gemini TTS, takes on disk, and picking one into the game.
// The CLI (voice.mjs) and the GUI (server.mjs) both call only these functions. See tools/voice/README.md.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const OUT = join(ROOT, 'tools', 'voice', 'out')
export const CLIPS = join(ROOT, 'public', 'voice')
export const MANIFEST = join(ROOT, 'src', 'data', 'voiceClips.json')

export const MODELS = {
  flash: 'gemini-3.8-flash-tts',
  lite: 'gemini-3.8-flash-lite-tts',
  pro: 'gemini-2.5-pro-preview-tts',
}
/** Listens to each take and writes down what it heard (the check against reading the notes aloud). */
const EAR = 'gemini-3.8-flash'
const API = 'https://generativelanguage.googleapis.com/v1beta/models'
const RATE = 24000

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

// ── The game's lines, read from the TypeScript sources through Vite ──

let game = null
/** src/audio/voiceLines.ts and voiceCast.ts, loaded once. */
export async function gameModules() {
  if (game) return game
  const { createServer } = await import('vite')
  const vite = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  // The cutscenes read the game's store, which wants localStorage: the tests' stand-ins for the browser.
  await vite.ssrLoadModule('/src/tests/setup.ts')
  const lines = await vite.ssrLoadModule('/src/audio/voiceLines.ts')
  const cast = await vite.ssrLoadModule('/src/audio/voiceCast.ts')
  await vite.close()
  game = { ...lines, ...cast }
  return game
}

export const readManifest = () => (existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {})
function writeManifest(m) {
  const sorted = Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(MANIFEST, JSON.stringify(sorted, null, 2) + '\n')
}

/** Take files for a key, oldest first (paths relative to tools/voice/out). */
export function takes(key) {
  const dir = join(OUT, key)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.wav'))
    .sort()
    .map((f) => {
      const meta = join(dir, f.replace(/\.wav$/, '.json'))
      return { file: `${key}/${f}`, ...(existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')) : {}) }
    })
}

/** Scenes with their lines, and whether each line has a clip in the game and takes waiting. */
export async function status() {
  const g = await gameModules()
  const manifest = readManifest()
  const scenes = g.voiceScenes().map((s) => ({
    id: s.id,
    title: s.title,
    about: s.about,
    lines: g.linesOf(s).map((l) => ({
      ...l,
      voice: g.voiceCast[l.who].voice,
      name: g.voiceCast[l.who].name,
      done: l.key in manifest,
      ms: manifest[l.key],
      takes: takes(l.key).length,
    })),
  }))
  const known = new Set(scenes.flatMap((s) => s.lines.map((l) => l.key)))
  const stale = Object.keys(manifest).filter((k) => !known.has(k))
  return { scenes, stale }
}

/** A line by key, with its scene's notes. */
async function lineOf(key) {
  const g = await gameModules()
  for (const s of g.voiceScenes()) {
    const l = g.linesOf(s).find((x) => x.key === key)
    if (l) return { line: l, scene: s, g }
  }
  throw new Error(`없는 대사 key: ${key}`)
}

/** The exact request for a key (also shown by `show` and the GUI). */
export async function request(key, { model = 'flash' } = {}) {
  const { line, scene, g } = await lineOf(key)
  return {
    key,
    model: MODELS[model] ?? model,
    voice: g.voiceCast[line.who].voice,
    text: g.actorScript(line, scene.about),
    spoken: line.spoken,
    sayable: g.sayable(line.spoken),
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function explain(code, body) {
  if (code === 429) return '요청 한도를 넘었어요. 잠시 뒤 다시 하세요.'
  if (code === 401 || code === 403)
    return 'API 키가 없거나 틀려요. GEMINI_API_KEY 를 넣거나 (클라우드 세션은 Network secrets) 확인하세요.'
  if (code === 400) return `요청이 거절됐어요: ${body.slice(0, 300)}`
  return `Gemini 오류 ${code}: ${body.slice(0, 300)}`
}

export async function gemini(model, body) {
  const headers = { 'content-type': 'application/json' }
  if (process.env.GEMINI_API_KEY) headers['x-goog-api-key'] = process.env.GEMINI_API_KEY
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}/${model}:generateContent`, { method: 'POST', headers, body: JSON.stringify(body) })
    const text = await res.text()
    if (res.ok) return JSON.parse(text)
    const busy = res.status === 503 || res.status === 500 || res.status === 429
    if (!busy || attempt >= 4) throw new Error(explain(res.status, text))
    await sleep(8000 * (attempt + 1))
  }
}

/** 16-bit mono PCM at 24 kHz (what Gemini sends) → a WAV file. */
export function wav(pcm) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

/** Letters only, with the office words said the Korean way, for comparing a line with what was heard. */
const bare = (g, s) =>
  g
    .sayable(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

/** 0 ~ 1: how much of the line was heard as written (edit distance over letters). */
export function likeness(a, b) {
  if (!a.length && !b.length) return 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return Math.max(0, 1 - prev[b.length] / Math.max(a.length, b.length))
}

/** Listen to a take: what was said, and how close it is to the line. */
export async function listen(g, wavBuf, spoken) {
  const data = await gemini(EAR, {
    contents: [
      {
        parts: [
          { inlineData: { mimeType: 'audio/wav', data: wavBuf.toString('base64') } },
          {
            text: '이 음성에서 들린 말을 한국어로 그대로 받아 적어 주세요. 받아 적은 글만 쓰고, 다른 말은 붙이지 마세요.',
          },
        ],
      },
    ],
    generationConfig: { thinkingConfig: { thinkingBudget: 0 } },
  }).catch(() => null)
  const heard =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? ''
  return { heard, score: heard ? Math.round(likeness(bare(g, spoken), bare(g, heard)) * 100) / 100 : null }
}

/**
 * Record n takes of a line. Saves tools/voice/out/<key>/<time>-<k>.wav with what was heard next to it.
 * onEach(result) is called as each one finishes: { file, heard, score } or { error }.
 */
export async function generate(key, { n = 2, model = 'flash', onEach = () => {} } = {}) {
  const req = await request(key, { model })
  const { g, line } = await lineOf(key)
  const dir = join(OUT, key)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'script.txt'), `${req.model} · ${req.voice}\n\n${req.text}\n`)
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  return Promise.all(
    Array.from({ length: n }, async (_, k) => {
      try {
        const data = await gemini(req.model, {
          contents: [{ parts: [{ text: req.text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: req.voice } } },
          },
        })
        const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)
        if (!part) throw new Error(`음성이 오지 않았어요 (${data.candidates?.[0]?.finishReason ?? '이유 없음'})`)
        const buf = wav(Buffer.from(part.inlineData.data, 'base64'))
        const name = `${stamp}-${k + 1}`
        writeFileSync(join(dir, `${name}.wav`), buf)
        const heard = await listen(g, buf, line.spoken)
        const tokens = data.usageMetadata?.candidatesTokenCount ?? 0
        writeFileSync(join(dir, `${name}.json`), JSON.stringify({ ...heard, tokens, model: req.model }, null, 2))
        const r = { file: `${key}/${name}.wav`, ...heard, tokens }
        onEach(r)
        return r
      } catch (e) {
        const r = { error: e.message }
        onEach(r)
        return r
      }
    }),
  )
}

/** Run a command; its output, or what it said on stderr (`log`: ffmpeg's measurements). */
export function run(cmd, args, log = false) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  if (r.error?.code === 'ENOENT')
    throw new Error(`${cmd} 가 없어요. ffmpeg 를 설치하세요 (brew install ffmpeg / winget install ffmpeg).`)
  if (r.status !== 0) throw new Error(`${cmd} 실패: ${r.stderr.slice(-400)}`)
  return log ? r.stderr : r.stdout
}

/**
 * Put a take into the game: trim the silence at both ends, even out the loudness, save as mp3 under
 * public/voice/<key>.mp3, and note its length in src/data/voiceClips.json.
 * `which` is a take path (as takes() gives it) or its number in that list, counting from 1.
 */
export function pick(key, which) {
  const list = takes(key)
  const chosen = /^\d+$/.test(String(which)) ? list[Number(which) - 1] : list.find((t) => t.file === which)
  if (!chosen) throw new Error(`테이크가 없어요: ${which} (테이크 ${list.length}개)`)
  return { ...place(key, join(OUT, chosen.file)), from: chosen.file }
}

/**
 * Any sound file (a take, or one recorded elsewhere) into the game as a line's clip: trim the
 * silence at both ends, even out the loudness, mono mp3 at public/voice/<key>.mp3, length noted.
 */
export function place(key, source) {
  mkdirSync(CLIPS, { recursive: true })
  const dest = join(CLIPS, `${key}.mp3`)
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05'
  const filter = `${trim},areverse,${trim},areverse,loudnorm=I=-17:TP=-1.5:LRA=9,apad=pad_dur=0.08`
  run('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    source,
    '-af',
    filter,
    '-ar',
    '24000',
    '-ac',
    '1',
    '-b:a',
    '48k',
    dest,
  ])
  const sec = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dest]))
  const ms = Math.round(sec * 1000)
  const m = readManifest()
  m[key] = ms
  writeManifest(m)
  return { file: `public/voice/${key}.mp3`, ms, kb: Math.round(readFileSync(dest).length / 1024) }
}

// ── Recording elsewhere (fish.audio, a person): a script out, the files back in ──

export const SCRIPT = join(OUT, 'script.csv')

/** fish.audio (S1) emotion tags for each face; the tag goes in front of the line. */
export const FISH_TAG = {
  neutral: '',
  smile: '(joyful)',
  angry: '(angry)',
  sigh: '(sighing)',
  surprised: '(surprised)',
}

const csvCell = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`

export const NUMBERS = join(ROOT, 'tools', 'voice', 'numbers.json')

/** Each line's script number, the same every time (new lines get the next numbers). */
function numbersFor(keys) {
  const m = existsSync(NUMBERS) ? JSON.parse(readFileSync(NUMBERS, 'utf8')) : {}
  let next = Math.max(0, ...Object.values(m)) + 1
  let changed = false
  for (const k of keys)
    if (!(k in m)) {
      m[k] = next++
      changed = true
    }
  if (changed) writeFileSync(NUMBERS, JSON.stringify(m, null, 2) + '\n')
  return m
}

/**
 * The lines of these scenes (all scenes when none are given) as a numbered script: script.csv
 * (번호 · 인물 · 장면 · 연기 · 읽을 글 · 화면 글 · 넣음 · key) and, per person, script-<이름>.txt
 * with the lines that have no clip yet, ready to paste into fish.audio one by one.
 */
export async function script(sceneIds = []) {
  const { scenes } = await status()
  const g = await gameModules()
  const missing = sceneIds.filter((id) => !scenes.some((s) => s.id === id))
  if (missing.length) throw new Error(`없는 장면: ${missing.join(', ')} (list 로 확인)`)
  const chosen = sceneIds.length ? scenes.filter((s) => sceneIds.includes(s.id)) : scenes
  const lines = [...new Map(chosen.flatMap((s) => s.lines).map((l) => [l.key, l])).values()]
  const numbers = numbersFor(lines.map((l) => l.key))
  const rows = lines
    .map((l) => ({
      no: String(numbers[l.key]).padStart(3, '0'),
      key: l.key,
      name: l.name,
      voice: g.voiceCast[l.who].about,
      scene: l.sceneTitle,
      mood: g.moodDirection[l.mood] + (l.direction ? ` ${l.direction}` : ''),
      text: `${FISH_TAG[l.mood]}${g.sayable(l.spoken)}`,
      shown: l.shown,
      done: l.done,
    }))
    .sort((a, b) => a.no.localeCompare(b.no))
  const head = ['번호', '인물', '장면', '연기', '읽을 글 (fish.audio 에 붙여 넣기)', '화면 글', '넣음', 'key']
  const body = rows.map((r) =>
    [r.no, r.name, r.scene, r.mood, r.text, r.shown, r.done ? 'O' : '', r.key].map(csvCell).join(','),
  )
  mkdirSync(OUT, { recursive: true })
  for (const f of readdirSync(OUT)) if (/^script-.*\.txt$/.test(f)) rmSync(join(OUT, f))
  // BOM so Excel opens the Korean right.
  writeFileSync(SCRIPT, '\ufeff' + [head.map(csvCell).join(','), ...body].join('\r\n') + '\r\n')
  const people = [...new Set(rows.map((r) => r.name))]
  const files = []
  for (const name of people) {
    const todo = rows.filter((r) => r.name === name && !r.done)
    if (!todo.length) continue
    const file = join(OUT, `script-${name}.txt`)
    const text = [
      `${name} (${todo.length}줄)`,
      rows.find((r) => r.name === name).voice,
      '',
      ...todo.map((r) => `${r.no}  ${r.text}`),
      '',
    ].join('\n')
    writeFileSync(file, text)
    files.push({ file, name, count: todo.length })
  }
  return { file: SCRIPT, rows, people: files }
}

/**
 * Sound files recorded elsewhere into the game. A file is named by its number in the last script
 * (`007.mp3`, `7.wav` …) or by its key (`devil-190e28ead1b8.mp3`). A folder or a .zip.
 */
export async function importClips(path) {
  let dir = path
  if (path.endsWith('.zip') || (existsSync(path) && !statSync(path).isDirectory())) {
    dir = join(OUT, `import-${Date.now()}`)
    mkdirSync(dir, { recursive: true })
    run('unzip', ['-q', '-o', path, '-d', dir])
  }
  const { scenes } = await status()
  const known = new Set(scenes.flatMap((s) => s.lines.map((l) => l.key)))
  const keys = scriptKeys()
  const g = await gameModules()
  const lines = scenes.flatMap((s) => s.lines)
  const files = walkFiles(dir).filter((f) => /\.(mp3|wav|m4a|ogg|opus|flac|webm)$/i.test(f))
  const done = []
  const skipped = []
  for (const f of files.sort()) {
    const base = basename(f).replace(/\.[^.]+$/, '')
    const num = /^\d+$/.test(base) ? Number(base) : null
    // A folder named after a person (fish.audio zips: 서지윤/…) keeps the match to their lines.
    const folders = relative(dir, f)
      .split(sep)
      .slice(0, -1)
      .map((d) => decodeName(d).replace(/_\d+$/, ''))
    const who = Object.entries(g.voiceCast).find(([, c]) => folders.includes(c.name))?.[0]
    const pool = who ? lines.filter((l) => l.who === who) : lines
    const key = num ? keys[num] : known.has(base) ? base : byText(g, pool, base)
    if (!key || !known.has(key)) {
      skipped.push(basename(f))
      continue
    }
    done.push({ key, from: basename(f), ...place(key, f) })
  }
  return { done, skipped }
}

/** Korean in names some zip tools write as #Uxxxx. */
const decodeName = (name) => name.replace(/#U([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))

/**
 * A file named after its words (fish.audio saves `<voice>-<date>-<time>-(angry)<the line>.mp3`,
 * sometimes cut short; zips from some apps spell Korean as #Uxxxx): the line it reads best as.
 */
export function byText(g, lines, name) {
  const decoded = decodeName(name)
  const words = decoded
    .replace(/^.*?-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-/, '')
    .replace(/\(?[a-z ]+\)/g, '')
    .replace(/-/g, ' ')
  const heard = bare(g, words)
  if (!heard) return null
  // A short line ("…물.") only by its exact words: too few letters to guess from.
  if (heard.length < 4) return lines.find((l) => bare(g, l.spoken) === heard)?.key ?? null
  let best = null
  for (const l of lines) {
    const full = bare(g, l.spoken)
    // A cut-short name matches the start of the line.
    const score = likeness(full.slice(0, Math.max(heard.length, Math.min(full.length, heard.length + 2))), heard)
    if (!best || score > best.score || (score === best.score && full.length < best.len))
      best = { key: l.key, score, len: full.length }
  }
  return best && best.score >= 0.75 ? best.key : null
}

/** Script number → key (tools/voice/numbers.json). */
function scriptKeys() {
  if (!existsSync(NUMBERS)) return {}
  return Object.fromEntries(Object.entries(JSON.parse(readFileSync(NUMBERS, 'utf8'))).map(([k, n]) => [n, k]))
}

function walkFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name.startsWith('__MACOSX') ? [] : walkFiles(join(dir, e.name))) : [join(dir, e.name)],
  )
}

/** Take a clip out of the game (a line that changed, or a voice that did not fit). */
export function drop(key) {
  const m = readManifest()
  delete m[key]
  writeManifest(m)
  rmSync(join(CLIPS, `${key}.mp3`), { force: true })
}

/**
 * Record every line of these scenes that has no clip yet: n takes each, the take heard closest to
 * the line goes in. Lines heard badly (score under 0.8) stay out and are listed for another try.
 */
export async function auto(sceneIds, { n = 2, model = 'flash', redo = false, log = console.log } = {}) {
  const { scenes } = await status()
  const chosen = scenes.filter((s) => sceneIds.includes(s.id))
  const missing = sceneIds.filter((id) => !scenes.some((s) => s.id === id))
  if (missing.length) throw new Error(`없는 장면: ${missing.join(', ')} (list 로 확인)`)
  const lines = [...new Map(chosen.flatMap((s) => s.lines).map((l) => [l.key, l])).values()].filter(
    (l) => redo || !l.done,
  )
  const report = { done: [], bad: [], tokens: 0 }
  for (const l of lines) {
    const results = await generate(l.key, { n, model })
    const ok = results.filter((r) => r.file)
    report.tokens += ok.reduce((s, r) => s + (r.tokens ?? 0), 0)
    const best = ok.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0]
    if (!best || (best.score ?? 0) < 0.8) {
      report.bad.push({ key: l.key, spoken: l.spoken, heard: best?.heard, error: results.find((r) => r.error)?.error })
      log(`  다시 필요  ${l.key}  ${l.spoken}  (들린 말: ${best?.heard ?? '-'})`)
      continue
    }
    const p = pick(l.key, best.file)
    report.done.push(p)
    log(`  넣음  ${l.key}  ${(p.ms / 1000).toFixed(1)}초  ${best.score}  ${l.spoken}`)
  }
  return report
}

/** Rough cost in dollars for audio tokens (output dominates; see docs). */
export const PRICE_PER_M = { flash: 9, lite: 6, pro: 20 }
