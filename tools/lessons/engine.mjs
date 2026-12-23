// The lesson engine: narrated wiki films (교육 영상). Lines are recorded with the game's cast (tools/voice),
// their lengths time the picture, a canvas page is stepped frame by frame, and ffmpeg puts it together.
// The CLI (lesson.mjs) and the preview page (stage.html) use the same film files. See README.md.
import { createHash } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bed, stereoWav } from './audio.mjs'
import { clock } from './draw.js'
import { MODELS, ROOT, gameModules, gemini, listen, run, wav } from '../voice/engine.mjs'

export const HERE = join(ROOT, 'tools', 'lessons')
export const FILMS = join(HERE, 'films')
export const OUT = join(HERE, 'out')
/** Recorded lines and their lengths: committed, so a film can be drawn again without recording. */
export const VOICE = join(HERE, 'voice')

/** The game's side: the film, its captions and poster, and a list with lengths. */
export const PUBLIC = join(ROOT, 'public', 'lessons')
export const MANIFEST = join(ROOT, 'src', 'data', 'lessons.json')
const FPS = 30

export const filmIds = () =>
  readdirSync(FILMS)
    .filter((f) => f.endsWith('.script.js'))
    .map((f) => f.replace('.script.js', ''))

export async function scriptOf(id) {
  const file = join(FILMS, `${id}.script.js`)
  if (!existsSync(file)) throw new Error(`없는 영상: ${id} (있는 것: ${filmIds().join(', ')})`)
  return (await import(pathToFileURL(file).href)).default
}

const lengthsFile = (id) => join(VOICE, id, 'lengths.json')
export const lengthsOf = (id) => (existsSync(lengthsFile(id)) ? JSON.parse(readFileSync(lengthsFile(id), 'utf8')) : {})
const seconds = (file) =>
  Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]))

const letters = (s) => s.replace(/[^\p{L}\p{N}]/gu, '').length

/** The quiet stretches of a file: [{ start, end }]. */
function silences(file) {
  const log = run(
    'ffmpeg',
    ['-hide_banner', '-i', file, '-af', 'silencedetect=n=-38dB:d=0.25', '-f', 'null', '-'],
    true,
  )
  const at = (word) => [...log.matchAll(new RegExp(`silence_${word}: (-?[\\d.]+)`, 'g'))].map((m) => Number(m[1]))
  const ends = at('end')
  return at('start').map((start, i) => ({ start: Math.max(0, start), end: ends[i] ?? Infinity }))
}

/**
 * Cut one reading of the whole script into its lines: the pauses to cut at are the ones that make each
 * piece as long as its share of the letters says, and longer pauses are likelier line ends (`trust` is
 * how much the pause counts against the length).
 */
export function cut(quiet, total, counts, trust = 0.35) {
  const inner = quiet.filter((q) => q.start > 0.3 && q.end < total - 0.3)
  const from = quiet[0]?.start < 0.3 ? quiet[0].end : 0
  const last = quiet.at(-1)
  const to = last && last.end >= total - 0.3 ? last.start : total
  const perLetter = (to - from) / counts.reduce((a, b) => a + b, 0)
  const marks = [{ start: from, end: from }, ...inner, { start: to, end: to }]
  // best[i][j]: the first i lines end at mark j.
  const best = counts.map(() => marks.map(() => ({ cost: Infinity, prev: -1 })))
  const cost = (i, a, b) => {
    const len = marks[b].start - marks[a].end
    if (len < 0.3) return Infinity
    const pause = b === marks.length - 1 ? 0 : trust * Math.max(0, 0.9 - (marks[b].end - marks[b].start))
    return Math.abs(Math.log(len / (counts[i] * perLetter))) + pause
  }
  for (let i = 0; i < counts.length; i++)
    for (let j = 1; j < marks.length; j++)
      for (let k = i ? 1 : 0; k < (i ? j : 1); k++) {
        const c = (i ? best[i - 1][k].cost : 0) + cost(i, k, j)
        if (c < best[i][j].cost) best[i][j] = { cost: c, prev: k }
      }
  const pieces = []
  let j = marks.length - 1
  for (let i = counts.length - 1; i >= 0; i--) {
    const k = best[i][j].prev
    if (k < 0) throw new Error('대본의 줄 수만큼 쉼을 찾지 못했어요. 다시 녹음해 보세요.')
    pieces.unshift({ start: marks[k].end, end: marks[j].start })
    j = k
  }
  return pieces
}

/**
 * Record the whole script in one reading, `n` times, so the voice stays one voice; each is cut into
 * lines, every line is heard back, and the reading heard closest to the script is kept.
 * The text goes alone: with acting notes this model reads the notes aloud too.
 */
export async function record(id, { n = 2, model = 'pro', onEach = () => {} } = {}) {
  const film = await scriptOf(id)
  const g = await gameModules()
  const voiceName = g.voiceCast[film.teacher].voice
  const raw = join(OUT, id)
  mkdirSync(raw, { recursive: true })
  const spoken = film.lines.map((l) => l.say ?? l.text)
  const readings = await Promise.all(
    Array.from({ length: n }, async (_, k) => {
      const data = await gemini(MODELS[model] ?? model, {
        contents: [{ parts: [{ text: spoken.join('\n\n') }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
        },
      })
      const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)
      if (!part) throw new Error('음성이 오지 않았어요')
      const file = join(raw, `reading-${k + 1}.wav`)
      writeFileSync(file, wav(Buffer.from(part.inlineData.data, 'base64')))
      return file
    }),
  )
  return choose(film, readings, g, spoken, onEach)
}

/** Cut and hear the readings that are already here again (no new recording). */
export async function recut(id, { onEach = () => {} } = {}) {
  const film = await scriptOf(id)
  const raw = join(OUT, id)
  const readings = readdirSync(raw)
    .filter((f) => /^reading-\d+\.wav$/.test(f))
    .map((f) => join(raw, f))
  const spoken = film.lines.map((l) => l.say ?? l.text)
  return choose(film, readings, await gameModules(), spoken, onEach)
}

async function choose(film, readings, g, spoken, onEach) {
  const heard = []
  for (const file of readings) heard.push(await hear(film, file, g, spoken))
  heard.sort((a, b) => b.worst - a.worst || b.mean - a.mean)
  onEach(heard)
  return keep(film, heard[0])
}

/** Cut a reading into lines and listen to each. */
export async function hear(film, file, g, spoken) {
  const quiet = silences(file)
  const total = seconds(file)
  const letterCounts = spoken.map(letters)
  // A line with many commas is read slower than its letters say.
  const withStops = spoken.map((s) => letters(s) + 3 * (s.match(/[,.?!]/g)?.length ?? 0))
  let best
  const seen = new Set()
  for (const [counts, trust] of [
    [letterCounts, 0.35],
    [withStops, 0.35],
    [withStops, 1],
    [withStops, 2.5],
  ]) {
    const pieces = cut(quiet, total, counts, trust)
    const key = pieces.map((p) => p.start.toFixed(2)).join()
    if (seen.has(key)) continue
    seen.add(key)
    const lines = await listenTo(film, file, g, spoken, pieces)
    const scores = lines.map((l) => l.score ?? 0)
    const worst = Math.min(...scores)
    const reading = { file, lines, pieces, worst, mean: scores.reduce((a, b) => a + b) / scores.length }
    if (!best || reading.mean > best.mean) best = reading
    if (best.worst >= 0.7) break
  }
  cutOut(film, file, best.pieces)
  return best
}

const lineFile = (film, file, i) => file.replace(/\.wav$/, `-${film.lines[i].id}.wav`)
const cutOut = (film, file, pieces) =>
  pieces.forEach((p, i) => {
    const from = Math.max(0, p.start - 0.06)
    const to = p.end + 0.12
    run('ffmpeg', ['-loglevel', 'error', '-y', '-ss', `${from}`, '-to', `${to}`, '-i', file, lineFile(film, file, i)])
  })

async function listenTo(film, file, g, spoken, pieces) {
  cutOut(film, file, pieces)
  return Promise.all(
    pieces.map(async (_, i) => {
      const wavFile = lineFile(film, file, i)
      return { id: film.lines[i].id, file: wavFile, ...(await listen(g, readFileSync(wavFile), spoken[i])) }
    }),
  )
}

/** Put a reading's lines into the film: one gain for all, so the loudness between lines stays natural. */
export function keep(film, reading) {
  const dir = join(VOICE, film.id)
  mkdirSync(dir, { recursive: true })
  const log = run('ffmpeg', ['-hide_banner', '-i', reading.file, '-af', 'ebur128', '-f', 'null', '-'], true)
  const loud = Number([...log.matchAll(/I:\s+(-[\d.]+) LUFS/g)].at(-1)[1])
  const lengths = {}
  for (const l of reading.lines) {
    const dest = join(dir, `${l.id}.mp3`)
    const af = `volume=${(-16 - loud).toFixed(2)}dB,alimiter=limit=0.84:level=0,afade=t=in:d=0.02`
    run('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-i',
      l.file,
      '-af',
      af,
      '-ar',
      '48000',
      '-ac',
      '1',
      '-b:a',
      '96k',
      dest,
    ])
    lengths[l.id] = Math.round(seconds(dest) * 1000) / 1000
  }
  writeFileSync(lengthsFile(film.id), JSON.stringify(lengths, null, 2) + '\n')
  return lengths
}

/** The film with its lines on the clock. */
export async function plan(id) {
  const film = await import(pathToFileURL(join(FILMS, `${id}.js`)).href)
  const c = clock(film.script, lengthsOf(id))
  return { film, clock: c, q: film.cues(c) }
}

/** Playwright from the project or the machine (it is not a dependency of the game). */
function playwright() {
  const roots = [ROOT, process.env.PLAYWRIGHT_ROOT, '/opt/node-tools']
  const npm = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).stdout?.trim()
  if (npm) roots.push(join(npm, '..'))
  for (const r of roots.filter(Boolean)) {
    try {
      return createRequire(join(r, 'node_modules', '_.js'))('playwright')
    } catch {
      // not here
    }
  }
  throw new Error('Playwright 가 없어요: npm i -g playwright && npx playwright install chromium')
}

/** Open the stage in `n` pages and hand them over. LESSON_FONT: a Pretendard file, where the CDN is blocked. */
async function onStage(id, n, work) {
  const { createServer } = await import('vite')
  const vite = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199, hmr: false } })
  await vite.listen()
  const browser = await playwright().chromium.launch()
  try {
    const open = async () => {
      const page = await browser.newPage()
      const font = process.env.LESSON_FONT
      if (font) {
        const css = '@font-face{font-family:"Pretendard Variable";font-weight:45 920;src:url(/__font)}'
        await page.route(/jsdelivr/, (r) => r.fulfill({ contentType: 'text/css', body: css }))
        await page.route(/__font/, (r) => r.fulfill({ path: font }))
      }
      await page.goto(`${vite.resolvedUrls.local[0]}tools/lessons/stage.html?id=${id}`)
      await page.waitForFunction('window.ready')
      if (!(await page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded'))))
        throw new Error('Pretendard 글꼴을 못 받았어요. LESSON_FONT 에 파일 경로를 넣으세요.')
      return page
    }
    return await work(await Promise.all(Array.from({ length: n }, open)))
  } finally {
    await browser.close()
    await vite.close()
  }
}
const jpeg = async (page, t) => {
  const url = await page.evaluate((t) => window.frame(t), t)
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
}

/** Stills at these seconds, to look at before a whole build. */
export async function stills(id, times) {
  const dir = join(OUT, id, 'stills')
  mkdirSync(dir, { recursive: true })
  return onStage(id, 1, async ([page]) => {
    const files = []
    for (const t of times) {
      const file = join(dir, `${t.toFixed(2)}.jpg`)
      writeFileSync(file, await jpeg(page, t))
      files.push(file)
    }
    return files
  })
}

/** Limited at four times the rate, so the peaks between samples stay under 0 dB after AAC too. */
const RATE = 48000
const LIMIT = `aresample=${RATE * 4},alimiter=limit=0.7:level=0,aresample=${RATE}`

/** Narration, music and effects as one file. */
export async function mix(id) {
  const { film, clock: c, q } = await plan(id)
  const dir = join(OUT, id)
  mkdirSync(dir, { recursive: true })
  const under = join(dir, 'bed.wav')
  writeFileSync(under, stereoWav(bed(c.total, film.music(q), film.sounds(q))))
  const files = c.lines.map((l) => join(VOICE, id, `${l.id}.mp3`))
  const delayed = c.lines.map((l, i) => `[${i + 1}]adelay=${Math.round(l.start * 1000)}:all=1[v${i}]`)
  const graph = [
    ...delayed,
    `${c.lines.map((_, i) => `[v${i}]`).join('')}amix=inputs=${c.lines.length}:normalize=0,pan=stereo|c0=c0|c1=c0,apad=whole_dur=${c.total},asplit[say][key]`,
    // The bed steps back a little while she talks.
    '[0][key]sidechaincompress=threshold=0.03:ratio=2.5:attack=40:release=500[bed]',
    `[bed][say]amix=inputs=2:normalize=0:duration=first,volume=-2dB,${LIMIT}[out]`,
  ].join(';')
  const out = join(dir, 'sound.wav')
  const inputs = [under, ...files].flatMap((f) => ['-i', f])
  run('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', graph, '-map', '[out]', out])
  return out
}

/** Captions, one per line of the script; each stays until just before the next. */
export function captions(c) {
  const at = (s) => {
    const ms = Math.round(s * 1000)
    const p = (v, n = 2) => String(v).padStart(n, '0')
    return `${p(Math.floor(ms / 60000))}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`
  }
  const cues = c.lines.map((l, i) => {
    const end = Math.min(l.end + 0.8, (c.lines[i + 1]?.start ?? c.total) - 0.05)
    return `${at(l.start)} --> ${at(end)}\n${twoLines(l.text)}`
  })
  return `WEBVTT\n\n${cues.join('\n\n')}\n`
}

/** The tail of the word before it, written apart after an English word ("count 는"): never starts a line. */
const TAIL =
  /^(은|는|이|가|을|를|에|에서|로|으로|와|과|의|도|만|까지|부터|라고|한|하면|했다면|예요|이에요)(?=[\s,.?!]|$)/

/**
 * A long caption breaks at a space near its middle, best after a comma or a full stop.
 * Left alone, Korean text wraps inside a word.
 */
function twoLines(s) {
  if (s.length <= 40) return s
  const cost = (i) => Math.abs(i - s.length / 2) - (/[,.?!]/.test(s[i - 1]) ? 12 : 0)
  const spaces = [...s.matchAll(/ /g)].map((m) => m.index).filter((i) => !TAIL.test(s.slice(i + 1)))
  const mid = spaces.reduce((a, b) => (cost(b) < cost(a) ? b : a))
  return `${s.slice(0, mid)}\n${s.slice(mid + 1)}`
}

/** Draw every frame, put the sound to it and place the film in the game. */
export async function build(id, { pages = 4, onProgress = () => {} } = {}) {
  const { film, clock: c } = await plan(id)
  const sound = await mix(id)
  const dir = join(OUT, id, 'frames')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  mkdirSync(PUBLIC, { recursive: true })
  const count = Math.round(c.total * FPS)
  const poster = join(OUT, id, 'poster.jpg')
  await onStage(id, pages, async (open) => {
    let next = 0
    await Promise.all(
      open.map(async (page) => {
        while (next < count) {
          const i = next++
          writeFileSync(join(dir, `${String(i).padStart(5, '0')}.jpg`), await jpeg(page, i / FPS))
          if (i % 150 === 0) onProgress(i, count)
        }
      }),
    )
    writeFileSync(poster, await jpeg(open[0], film.poster(film.cues(c))))
  })
  const mp4 = join(PUBLIC, `${id}.mp4`)
  await new Promise((done, fail) => {
    const args = ['-loglevel', 'error', '-y', '-framerate', `${FPS}`, '-i', join(dir, '%05d.jpg'), '-i', sound]
    args.push(
      '-vf',
      'scale=in_range=pc:in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-colorspace',
      'bt709',
    )
    args.push('-color_primaries', 'bt709', '-color_trc', 'bt709')
    args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-tune', 'animation', '-g', '90')
    args.push('-c:a', 'aac', '-b:a', '112k', '-shortest', '-movflags', '+faststart', mp4)
    spawn('ffmpeg', args, { stdio: 'inherit' }).on('exit', (code) => (code ? fail(new Error('ffmpeg 실패')) : done()))
  })
  run('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    poster,
    '-vf',
    'scale=1280:-1',
    '-quality',
    '82',
    join(PUBLIC, `${id}.webp`),
  ])
  writeFileSync(join(PUBLIC, `${id}.vtt`), captions(c))
  rmSync(dir, { recursive: true, force: true })
  return enlist(id, film, c, mp4)
}

/** Write the film's line in the game's list; `v` changes with the file, so browsers fetch it anew. */
function enlist(id, film, c, mp4) {
  const data = readFileSync(mp4)
  const list = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {}
  const v = createHash('sha1').update(data).digest('hex').slice(0, 8)
  list[id] = { title: film.script.title, seconds: Math.round(c.total), v }
  writeFileSync(MANIFEST, JSON.stringify(list, null, 2) + '\n')
  return { mp4, ...list[id], mb: data.length / 1e6 }
}

/** Only the sound again, on the pictures already made. */
export async function resound(id) {
  const { film, clock: c } = await plan(id)
  const sound = await mix(id)
  const mp4 = join(PUBLIC, `${id}.mp4`)
  const next = join(OUT, id, 'resound.mp4')
  const args = ['-loglevel', 'error', '-y', '-i', mp4, '-i', sound, '-map', '0:v', '-map', '1:a', '-c:v', 'copy']
  run('ffmpeg', [...args, '-c:a', 'aac', '-b:a', '112k', '-shortest', '-movflags', '+faststart', next])
  writeFileSync(mp4, readFileSync(next))
  rmSync(next)
  return enlist(id, film, c, mp4)
}
