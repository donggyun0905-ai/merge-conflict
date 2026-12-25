// Renders the game's music to wav files, faster than real time, and prints how loud each piece is.
// Usage: node tools/video/songs.mjs [id …]   (dev server running; SECONDS=20 for the first 20 seconds only;
// PARTS=1 prints how loud the tune, bass, drums and comp are apart, over the second section)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { GAME_URL, OUT, playwright } from './lib.mjs'

const RATE = 32000
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
const { chromium } = await playwright()
const browser = await chromium.launch()
const dir = path.join(OUT, 'songs')
fs.mkdirSync(dir, { recursive: true })

async function openTab() {
  const tab = await browser.newPage()
  await tab.route(/cdn\.jsdelivr\.net/, (r) => r.abort())
  await tab.goto(GAME_URL)
  return tab
}

/** Samples of a piece (32-bit floats, base64). `part`: only that part, over the second section, unprocessed. */
const samples = (tab, id, part) =>
  tab.evaluate(
    async ({ id, rate, most, part }) => {
      const m = await import('/src/audio/songs.ts')
      const { epics } = await import('/src/audio/epic.ts')
      const { loopSteps, playStep, stepEvents, stepSeconds, tracks } = await import('/src/audio/music.ts')
      const score = epics[id] ?? m.songById[id]
      const track = tracks[id]
      const sec = score ? m.songStepSeconds(score) : stepSeconds(track)
      const section = score ? score.parts.A.chords.length * m.stepsPerBar(score) : 0
      const from = part ? section : 0
      const whole = score ? m.songSteps(score) : loopSteps(track) * 2
      const steps = part ? section : Math.min(whole, Math.floor(most / sec))
      const ctx = new OfflineAudioContext(1, Math.ceil((steps * sec + 2) * rate), rate)
      const gain = ctx.createGain()
      gain.gain.value = track?.level ?? 1
      gain.connect(ctx.destination)
      const out = score && !part ? m.songChain(ctx, score, gain).input : gain
      for (let i = 0; i < steps; i++) {
        const t = 0.05 + i * sec + (score && i % 2 ? sec * score.swing : 0)
        if (!score) playStep({ ctx, out, t }, stepEvents(track, i), sec)
        else
          for (const e of m.songEvents(score, from + i))
            if (!part || e.part === part) m.playNote({ ctx, out, t }, e, sec)
      }
      const data = (await ctx.startRendering()).getChannelData(0)
      const bytes = new Uint8Array(data.buffer)
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return btoa(bin)
    },
    { id, rate: RATE, most: Number(process.env.SECONDS ?? 600), part },
  )

async function measure(tab, id, part) {
  const wav = path.join(dir, `${id}${part ? `-${part}` : ''}.wav`)
  const raw = Buffer.from(await samples(tab, id, part), 'base64')
  const from = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0']
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...from, '-c:a', 'pcm_f32le', wav], { input: raw })
  const args = `"${FFMPEG}" -hide_banner -i "${wav}" -af ebur128=peak=true -f null - 2>&1 | tail -14`
  const report = execFileSync('sh', ['-c', args]).toString()
  if (part) fs.rmSync(wav)
  const read = (re) => re.exec(report)?.[1] ?? '-'
  return { lufs: read(/I:\s+(-?[\d.]+) LUFS/), peak: read(/Peak:\s+(-?[\d.]+) dBFS/), range: read(/LRA:\s+([\d.]+)/) }
}

const first = await openTab()
const { all, scores } = await first.evaluate(async () => {
  const { songs } = await import('/src/audio/songs.ts')
  const { epicIds } = await import('/src/audio/epic.ts')
  const { trackIds } = await import('/src/audio/music.ts')
  const scores = [...epicIds, ...songs.map((s) => s.id)]
  return { all: [...scores, ...trackIds], scores }
})
const wanted = process.argv.slice(2)
const queue = (wanted.length ? wanted : process.env.PARTS ? scores : all).slice()
const work = async (tab) => {
  while (queue.length) {
    const id = queue.shift()
    if (process.env.PARTS) {
      const line = []
      for (const part of ['tune', 'bass', 'drums', 'comp']) line.push(`${part} ${(await measure(tab, id, part)).lufs}`)
      console.log(`${id.padEnd(16)} ${line.join('  ')}`)
    } else {
      const m = await measure(tab, id)
      console.log(`${id.padEnd(16)} ${m.lufs} LUFS  peak ${m.peak} dB  range ${m.range}`)
    }
  }
}
await Promise.all([work(first), work(await openTab()), work(await openTab())])
await browser.close()
