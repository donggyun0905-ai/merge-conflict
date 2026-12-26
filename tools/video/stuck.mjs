// 막힌 곳: a made-up play log (a few hard steps, one asked about a lot), the bars, one piece of work picked, and `stuck`.
import { record } from './lib.mjs'

await record('stuck', async ({ page, sleep, shot }) => {
  const open = (app, at) =>
    page.evaluate(
      async ({ app, at }) => {
        const os = await window.__mod('/src/os/windows.ts')
        os.openApp(app)
        Object.assign(os.desktop.windows.at(-1), at)
      },
      { app, at },
    )
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { playLog } = await window.__mod('/src/game/playtest.ts')
    const { missions } = await window.__mod('/src/missions/index.ts')
    const { stepSize } = await window.__mod('/src/game/stuckSpots.ts')
    const os = await window.__mod('/src/os/windows.ts')
    os.desktop.windows.length = 0
    store.career.rank = 'mid'
    store.lastIncidentDay = store.career.day
    Object.assign(store.golden, { count: 7, cleared: 4 })
    store.side.closed = ['late-orders', 'cloud-bill'].map((id, i) => ({ id, day: 20, clean: !i }))
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const work = missions.filter((m) => !/^(black|hell|boss|edu)-/.test(m.id)).slice(0, 34)
    playLog.open = null
    playLog.steps = work.flatMap((m, n) =>
      m.steps.map((s, index) => {
        const hard = n === 13 || n === 25 ? 5 : rnd() > 0.95 ? 4 : 1
        return {
          mission: m.id,
          step: s.id,
          index,
          label: s.label,
          day: n,
          ms: stepSize(m, index) * 900 * (0.6 + rnd() * 0.9) * hard,
          hints: hard > 1 ? Math.floor(rnd() * 4) : 0,
          stuck: hard > 4 ? 2 : 0,
          fails: hard > 1 ? Math.floor(rnd() * 9) : 0,
          done: true,
        }
      }),
    )
    for (const m of work) store.records[m.id] ??= { stars: 2, bestSeconds: null, runs: 0, doneAt: null }
  })
  await open('stuck', { x: 90, y: 10 })
  await sleep(4500)
  await shot('all')
  await page.locator('.chart button.slow').first().click()
  await sleep(4000)
  await shot('one')
  await open('terminal', { x: 520, y: 260 })
  await sleep(1200)
  await page.locator('.xterm-helper-textarea').first().focus()
  await page.keyboard.type('stuck', { delay: 60 })
  await page.keyboard.press('Enter')
  await sleep(4500)
  await shot('terminal')
})
