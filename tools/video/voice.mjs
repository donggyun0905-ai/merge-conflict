// Scenario: recorded voices (성우 음성). The 실장 calls the player in after an accident, then the
// 팀장 comes by with praise. `node tools/video/voice.mjs`.
// Playwright records no sound, so the page notes when each voice clip starts (and when each line
// appears, to report the delay), a magenta flash marks a known moment in the picture, and the clips
// are laid over the video at those times (tools/video/out/voice.mp4: picture + voices, no music).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { OUT, record } from './lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const CLIPS = path.join(here, '../../public/voice')
/** Page times (epoch ms): the flash, each clip's start [time, key], each line's first frame. */
let timeline = { flash: 0, starts: [], lines: [] }

/** Click through a scene: wait for each line's voice to finish, take the first choice. */
async function playThrough(page, sleep, shot, name) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 20000 })
  let n = 0
  for (let i = 0; i < 40 && (await scene.count()); i++) {
    const line = await page.evaluate(async () => {
      const { stage } = await window.__mod('/src/game/scene.ts')
      const { clipOf } = await window.__mod('/src/game/voice.ts')
      if (!stage.line) return null
      return { text: stage.line.text, ms: clipOf(stage.line.who, stage.line.voice)?.ms ?? 0 }
    })
    const choices = scene.locator('.choices button')
    if (await choices.count()) {
      await sleep(1400)
      await choices.first().click()
      await sleep(700)
      continue
    }
    if (!line) {
      await sleep(300)
      continue
    }
    await sleep(Math.max(1600, line.ms + 500))
    if (n++ === 1) await shot(name)
    await page.mouse.click(640, 200)
    await sleep(150)
    // The line may still be typing (no voice): a second click moves on.
    const still = await page.evaluate(async () => {
      const { stage } = await window.__mod('/src/game/scene.ts')
      return stage.line?.text ?? null
    })
    if (still === line.text) await page.mouse.click(640, 200)
    await sleep(500)
  }
}

await record('voice', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { stage } = await window.__mod('/src/game/scene.ts')
    store.calendar.events.welcome = 1
    const t = () => performance.timeOrigin + performance.now()
    window.__voice = { starts: [], lines: [] }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.__voice.starts.push({ at: t(), sec: this.buffer?.duration ?? 0 })
      return start.apply(this, args)
    }
    let last = null
    const watch = () => {
      if (stage.line && stage.line !== last) window.__voice.lines.push({ at: t(), text: stage.line.text })
      last = stage.line
      requestAnimationFrame(watch)
    }
    watch()
    // The mark the video is lined up by.
    const flash = document.createElement('div')
    flash.style.cssText = 'position:fixed;inset:0;background:#ff00ff;z-index:99999'
    document.body.append(flash)
    window.__voice.flash = t()
    setTimeout(() => flash.remove(), 400)
  })
  await sleep(600)
  // 1. 실장실 호출 (users 테이블을 WHERE 없이 비운 사고)
  void page.evaluate(async () => {
    const { playScene } = await window.__mod('/src/game/scene.ts')
    const { scoldScene } = await window.__mod('/src/data/discipline.ts')
    await playScene(scoldScene('db-wipe', 'users', { again: false, letter: false }))
  })
  await playThrough(page, sleep, shot, 'scold')
  await sleep(1200)
  // 2. 팀장 칭찬
  void page.evaluate(async () => {
    const { playScene } = await window.__mod('/src/game/scene.ts')
    const { praiseScene } = await window.__mod('/src/data/discipline.ts')
    await playScene(praiseScene('결제 오류 장애', 7))
  })
  await playThrough(page, sleep, shot, 'praise')
  const v = await page.evaluate(async () => {
    const { clipsPlayed } = await window.__mod('/src/game/voice.ts')
    return { ...window.__voice, keys: [...clipsPlayed] }
  })
  // Voice clips are the buffers whose length matches a played clip (ambience uses buffers too).
  const manifest = JSON.parse(fs.readFileSync(path.join(here, '../../src/data/voiceClips.json'), 'utf8'))
  const starts = []
  let i = 0
  for (const s of v.starts) {
    const key = v.keys[i]
    if (key && s.sec > 0.9 && Math.abs(s.sec * 1000 - manifest[key]) < 250) {
      starts.push([s.at, key])
      i++
    }
  }
  timeline = { flash: v.flash, starts, lines: v.lines }
  // How long after its line each voice began (the delay a player hears).
  const delays = starts.map(([at]) => {
    // The line's first frame is noted on the next animation frame, so it can come a few ms after.
    const line = v.lines.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a), v.lines[0])
    return Math.round(at - (line?.at ?? at))
  })
  return { clips: starts.map(([, k]) => k), delaysMs: delays }
})

// Lay the voices over the video: find the flash in the picture, then place each clip from it.
const mp4 = path.join(OUT, 'voice.mp4')
const silent = path.join(OUT, 'voice-silent.mp4')
fs.renameSync(mp4, silent)
const [num, den] = execFileSync('ffprobe', [
  '-v',
  'error',
  '-select_streams',
  'v:0',
  '-show_entries',
  'stream=avg_frame_rate',
  '-of',
  'csv=p=0',
  silent,
])
  .toString()
  .trim()
  .split('/')
  .map(Number)
const fps = num / (den || 1)
// One pixel per frame (rgb), from the middle of the screen.
const px = execFileSync(
  'ffmpeg',
  ['-loglevel', 'error', '-i', silent, '-vf', 'crop=8:8:636:356,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
  { maxBuffer: 1 << 26 },
)
let flashFrame = -1
for (let f = 0; f * 3 + 2 < px.length; f++)
  if (px[f * 3] > 200 && px[f * 3 + 1] < 90 && px[f * 3 + 2] > 200) {
    flashFrame = f
    break
  }
if (flashFrame < 0) throw new Error('영상에서 맞춤 표시 (자홍색 화면) 를 못 찾았어요')
const videoStart = timeline.flash - (flashFrame / fps) * 1000
const heardAt = timeline.starts
const inputs = heardAt.flatMap(([, key]) => ['-i', path.join(CLIPS, `${key}.mp3`)])
const delays = heardAt.map(([at], i) => `[${i + 1}:a]adelay=${Math.round(Math.max(0, at - videoStart))}:all=1[a${i}]`)
const mix = `${delays.join(';')};${heardAt.map((_, i) => `[a${i}]`).join('')}amix=inputs=${heardAt.length}:normalize=0[out]`
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-i',
  silent,
  ...inputs,
  '-filter_complex',
  mix,
  '-map',
  '0:v',
  '-map',
  '[out]',
  '-c:v',
  'copy',
  '-c:a',
  'aac',
  '-b:a',
  '96k',
  mp4,
])
fs.rmSync(silent)
console.log(`음성 ${heardAt.length}개를 얹었어요: ${mp4}`)
