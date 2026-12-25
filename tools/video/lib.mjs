// Records a play video of the running dev server with Playwright, then turns it into an mp4.
// Usage: node tools/video/<scenario>.mjs  (dev server must already be running, see tools/video/README.md)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const GAME_URL = process.env.GAME_URL ?? 'http://app.localhost:5174/'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const here = path.dirname(fileURLToPath(import.meta.url))
export const OUT = path.join(here, 'out')

/** Playwright from this project, or from the global npm folder (how this PC has it). */
export async function playwright() {
  try {
    return await import('playwright')
  } catch {
    const g = path.join(process.env.APPDATA ?? path.join(os.homedir(), '.npm-global'), 'npm/node_modules/')
    return createRequire(g)('playwright')
  }
}

/** ffmpeg: $FFMPEG, then imageio_ffmpeg's bundled exe in any user Python, then PATH. */
function ffmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG
  const py = path.join(process.env.APPDATA ?? '', 'Python')
  if (fs.existsSync(py))
    for (const v of fs.readdirSync(py)) {
      const bin = path.join(py, v, 'site-packages/imageio_ffmpeg/binaries')
      if (!fs.existsSync(bin)) continue
      const exe = fs.readdirSync(bin).find((f) => f.startsWith('ffmpeg'))
      if (exe) return path.join(bin, exe)
    }
  return 'ffmpeg'
}

/**
 * DuckDB-Wasm and Pyodide load from jsDelivr. Where that host is blocked (some cloud sessions),
 * serve the same files from node_modules, which has the versions the game asks for.
 */
async function useLocalCdn(ctx) {
  const root = path.join(here, '../../node_modules')
  const local = [
    [/cdn\.jsdelivr\.net\/npm\/@duckdb\/duckdb-wasm@[^/]+\/dist\/([^?]+)/, '@duckdb/duckdb-wasm/dist'],
    [/cdn\.jsdelivr\.net\/pyodide\/v[^/]+\/full\/([^?]+)/, 'pyodide'],
  ]
  const types = { js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', json: 'application/json' }
  await ctx.route(/cdn\.jsdelivr\.net/, (route) => {
    const url = route.request().url()
    for (const [re, dir] of local) {
      const file = re.exec(url)?.[1]
      const at = file && path.join(root, dir, file)
      if (at && fs.existsSync(at)) {
        const ext = at.slice(at.lastIndexOf('.') + 1)
        return route.fulfill({
          path: at,
          headers: { 'content-type': types[ext] ?? 'application/octet-stream', 'access-control-allow-origin': '*' },
        })
      }
    }
    return route.continue()
  })
}

/** Windows can keep the browser's video file locked for a moment after it closes. */
function removeRaw(raw) {
  try {
    fs.rmSync(raw, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
  } catch (e) {
    console.warn(`could not remove ${raw}: ${e.code}`)
  }
}

/**
 * Start a new game in slot 1, get to the desk with the intro skipped, run `scenario`, and save
 * out/<name>.mp4 plus out/<name>-*.png screenshots. In the page, `__mod(path)` imports a source
 * module the dev server already loaded (store, engines, openApp …) to set up state.
 */
export async function record(name, scenario) {
  const { chromium } = await playwright()
  const raw = path.join(OUT, `${name}-raw`)
  removeRaw(raw)
  fs.mkdirSync(raw, { recursive: true })
  const browser = await chromium.launch()
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    // NO_VIDEO=1: only play and take the pictures (a check, much lighter).
    ...(process.env.NO_VIDEO ? {} : { recordVideo: { dir: raw, size: { width: 1280, height: 720 } } }),
  })
  await useLocalCdn(ctx)
  await ctx.addInitScript(() => {
    window.__mod = (p) => {
      const hit = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .filter((n) => n.includes(p))
        .pop()
      return import(hit || p)
    }
  })
  // The video starts with the page.
  const startedAt = Date.now()
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${name}-${n}.png`) })
  const title = page.locator('.title-screen')
  await page.goto(GAME_URL)
  await title.waitFor()
  await sleep(1200)
  await title.getByRole('button', { name: '게임 시작' }).click()
  await sleep(700)
  await title.locator('.slot').nth(0).getByRole('button', { name: '새 게임' }).click()
  await sleep(500)
  await title.locator('#player-name').pressSequentially('도담', { delay: 40 })
  await title.locator('button[type=submit]').click()
  await page.waitForLoadState('load')
  await sleep(2500)
  await page.mouse.click(640, 360)
  await page
    .locator('.cover .start')
    .click({ timeout: 3000 })
    .catch(() => {})
  await sleep(1500)
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.introSeen = true
  })
  await page.mouse.click(680, 340)
  await sleep(2500)
  // On a busy machine the screen after the monitor click takes a while: wait for the button, not for a time.
  await page
    .locator('button:has-text("로그인")')
    .first()
    .click({ timeout: 20000 })
    .catch(() => {})
  await sleep(2500)
  let result
  try {
    result = await scenario({ page, sleep, shot, startedAt })
  } finally {
    await sleep(800)
    await ctx.close()
    await browser.close()
  }
  if (process.env.NO_VIDEO) {
    removeRaw(raw)
    return console.log(JSON.stringify({ result, errors }, null, 1))
  }
  const webm = fs
    .readdirSync(raw)
    .map((f) => path.join(raw, f))
    .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0]
  const mp4 = path.join(OUT, `${name}.mp4`)
  execFileSync(ffmpeg(), [
    '-y',
    '-loglevel',
    'error',
    '-i',
    webm,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '26',
    '-movflags',
    '+faststart',
    mp4,
  ])
  removeRaw(raw)
  console.log(JSON.stringify({ video: mp4, result, errors }, null, 1))
}
