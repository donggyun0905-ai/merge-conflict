// A listening video: an excerpt of every big piece and every song of the music app, over its scrolling score.
// Usage: node tools/video/listen.mjs   (dev server running)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { GAME_URL, OUT, playwright, sleep } from './lib.mjs'

const RATE = 44100
/** Pixels of score a second. */
const SPEED = 150
const HEAD = 330
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
/** Seconds of each piece, from where its tune comes in (the boss gets both of his themes). */
const lengths = { boss: 34, incident: 20, rush: 20, promotion: 15, exam: 13 }
const dir = path.join(OUT, 'listen')
fs.rmSync(dir, { recursive: true, force: true })
fs.mkdirSync(dir, { recursive: true })

const { chromium } = await playwright()
const browser = await chromium.launch()

/** In the page: the excerpt's samples, and its score drawn on one long strip. */
const piece = ({ id, seconds, rate, speed, head }) =>
  (async () => {
    const m = await import('/src/audio/songs.ts')
    const { epics } = await import('/src/audio/epic.ts')
    const { staffById } = await import('/src/data/staff.ts')
    const s = epics[id] ?? m.songById[id]
    const sec = m.songStepSeconds(s)
    const bar = m.stepsPerBar(s)
    const from = s.loopFrom === 0 ? 0 : s.parts[s.form[0].part].chords.length * bar
    const steps = Math.ceil(seconds / sec)
    const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate)
    const { input } = m.songChain(ctx, s, ctx.destination)
    for (let i = 0; i < steps; i++) {
      const t = 0.03 + i * sec + (i % 2 ? sec * s.swing : 0)
      for (const e of m.songEvents(s, m.loopedStep(s, from + i))) m.playNote({ ctx, out: input, t }, e, sec)
    }
    const bytes = new Uint8Array((await ctx.startRendering()).getChannelData(0).buffer)
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))

    const c = document.createElement('canvas')
    c.width = Math.ceil(seconds * speed) + 1280
    c.height = 420
    const g = c.getContext('2d')
    g.fillStyle = '#0e1217'
    g.fillRect(0, 0, c.width, c.height)
    const wide = sec * speed
    for (let i = 0; head + i * wide < c.width; i++) {
      const x = head + i * wide
      if (i % bar === 0) {
        g.fillStyle = '#222c36'
        g.fillRect(x, 0, 2, 420)
      }
      for (const e of m.songEvents(s, m.loopedStep(s, from + i))) {
        const w = Math.max(5, e.steps * wide - 3)
        if (e.note === undefined) {
          g.fillStyle = '#566472'
          g.fillRect(x, e.by === 'hat' ? 372 : e.by === 'snare' ? 386 : 400, Math.max(6, wide * 0.6), 9)
        } else {
          g.fillStyle = e.part === 'tune' ? '#8fcdf0' : e.by === 'pad' || e.by === 'choir' ? '#1d3242' : '#3f6b89'
          g.fillRect(x, 345 - ((e.note - 33) / 66) * 330, w, e.part === 'tune' ? 11 : 7)
        }
      }
    }
    return {
      pcm: btoa(bin),
      strip: c.toDataURL('image/png').split(',')[1],
      name: s.name,
      kind: s.mood ? `음악 앱 · ${m.moods[s.mood]}` : '게임 음악',
      about: s.about ? `${s.about} ${staffById[s.by].name} 추천` : '',
    }
  })()

const abouts = {
  boss: '보스전. 비장하고 웅장하게, 북 · 합창 · 금관.',
  incident: '장애가 터졌을 때. 쉬지 않는 현악기와 경보 같은 가락.',
  rush: '골든 타임. 시간이 줄면 더 빨라져요.',
  exam: '평가 시험과 대회.',
  promotion: '진급, 보스 격파, 골든 타임 S · A 등급.',
}
const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await tab.route(/cdn\.jsdelivr\.net/, (r) => r.abort())
await tab.goto(GAME_URL)
await sleep(1500)
const songs = await tab.evaluate(async () => (await import('/src/audio/songs.ts')).songs.map((s) => s.id))
const card = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const parts = []
for (const id of ['boss', 'incident', 'rush', 'promotion', 'exam', ...songs]) {
  const seconds = lengths[id] ?? 9
  const p = await tab.evaluate(piece, { id, seconds, rate: RATE, speed: SPEED, head: HEAD })
  const at = (ext) => path.join(dir, `${id}.${ext}`)
  fs.writeFileSync(at('pcm'), Buffer.from(p.pcm, 'base64'))
  fs.writeFileSync(at('png'), Buffer.from(p.strip, 'base64'))
  await card.setContent(`<body style="margin:0;height:720px;color:#fff;font-family:Pretendard,'Noto Sans KR',sans-serif">
    <div style="position:absolute;left:0;right:0;top:0;height:200px;background:#0e1217">
      <div style="position:absolute;left:64px;top:44px;font-size:22px;color:#8fcdf0;font-weight:700">${p.kind}</div>
      <div style="position:absolute;left:62px;top:74px;font-size:54px;font-weight:800">${p.name}</div>
      <div style="position:absolute;left:64px;top:146px;font-size:23px;color:#b9c5cf">${abouts[id] ?? p.about}</div>
    </div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:90px;background:#0e1217"></div>
    <div style="position:absolute;left:0;width:${HEAD}px;top:210px;height:420px;background:rgba(14,18,23,.62)"></div>
    <div style="position:absolute;left:${HEAD}px;width:3px;top:210px;height:420px;background:#fff"></div>`)
  await card.screenshot({ path: at('card.png'), omitBackground: true })
  const audio = `[2:a]afade=t=in:d=0.05,afade=t=out:st=${seconds - 0.8}:d=0.8[a]`
  const video = `[0:v]crop=1280:420:'t*${SPEED}':0,pad=1280:720:0:210:0x0e1217[s];[s][1:v]overlay=0:0,format=yuv420p[v]`
  const input = [
    '-loop',
    '1',
    '-framerate',
    '30',
    '-i',
    at('png'),
    '-loop',
    '1',
    '-framerate',
    '30',
    '-i',
    at('card.png'),
  ]
  const sound = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', at('pcm')]
  const maps = ['-map', '[v]', '-map', '[a]', '-t', String(seconds)]
  const coded = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-c:a', 'aac', '-b:a', '192k']
  const graph = ['-filter_complex', `${video};${audio}`]
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...input, ...sound, ...graph, ...maps, ...coded, at('mp4')])
  parts.push(`file '${at('mp4')}'`)
}
await browser.close()
fs.writeFileSync(path.join(dir, 'list.txt'), parts.join('\n'))
const joined = ['-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', '-movflags', '+faststart']
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...joined, path.join(OUT, 'listen.mp4')])
fs.rmSync(dir, { recursive: true, force: true })
console.log(path.join(OUT, 'listen.mp4'))
