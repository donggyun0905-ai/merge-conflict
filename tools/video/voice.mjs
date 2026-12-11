// Scenario: recorded voices (성우 음성). The 실장 calls the player in after an accident, then the
// 팀장 comes by with praise. `node tools/video/voice.mjs`.
// Playwright records no sound, so each clip the game fetches is noted with its time and laid over
// the video afterwards (tools/video/out/voice.mp4: picture + the voices, no music or notes).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { OUT, record } from './lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const CLIPS = path.join(here, '../../public/voice')
/** [epoch ms, key] for each clip the page asked for. */
const heardAt = []
/** When the scenario ended: the video ends about 0.9 s later (lib.mjs waits, then closes). */
let scenarioEnd = 0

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
  page.on('request', (r) => {
    const m = /\/voice\/([\w-]+)\.mp3/.exec(r.url())
    if (m) heardAt.push([Date.now(), m[1]])
  })
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.calendar.events.welcome = 1
  })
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
  scenarioEnd = Date.now()
  return { clips: heardAt.map(([, k]) => k) }
})

// Lay the voices over the video at the times they were asked for.
const mp4 = path.join(OUT, 'voice.mp4')
const silent = path.join(OUT, 'voice-silent.mp4')
fs.renameSync(mp4, silent)
const seconds = Number(
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', silent]),
)
const videoStart = scenarioEnd + 900 - seconds * 1000
const inputs = heardAt.flatMap(([, key]) => ['-i', path.join(CLIPS, `${key}.mp3`)])
const delays = heardAt.map(
  ([at], i) => `[${i + 1}:a]adelay=${Math.round(Math.max(0, at - videoStart + 60))}:all=1[a${i}]`,
)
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
