// Scenario (8-9 주식): a junior opens 증권 at 10:00, looks at 다티부스's chart, buys a few shares,
// watches the price move as the clock goes on, sells one; then an incident is open and selling
// 다티부스 again earns the secret achievement, whose scene with 강보라 comes the next morning.
// `node tools/video/stocks.mjs`.
import { record } from './lib.mjs'

async function playThrough(page, sleep, shot, name, shots = [0]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 20000 })
  await sleep(1500)
  for (let i = 0; i < 20 && (await scene.count()); i++) {
    if (shots.includes(i)) await shot(`${name}-${i}`)
    await page.mouse.click(640, 200)
    await sleep(900)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

await record('stocks', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    store.calendar.events.welcome = 1
    store.career.day = 30
    store.career.rank = 'junior'
    store.lastIncidentDay = 29
    store.wallet.cash = 3_000_000
    store.clock = 10 * 60
    store.view = 'office'
    counters.satDownToday = false
  })
  await sleep(1200)
  await page.mouse.click(640, 340)
  await sleep(2500)
  await page.evaluate(async () => {
    const { openApp } = await window.__mod('/src/os/windows.ts')
    openApp('stock')
  })
  await sleep(1500)
  await shot('1-market')

  // Buy 20 shares of 다티부스.
  await page.locator('.stock .order input').fill('20')
  await sleep(500)
  await page.locator('.stock .order button', { hasText: '사기' }).click()
  await sleep(1200)
  await shot('2-bought')

  // The clock goes on: the price moves.
  for (const t of [11 * 60, 12 * 60 + 30, 14 * 60]) {
    await page.evaluate(async (m) => {
      const { store } = await window.__mod('/src/game/store.ts')
      store.clock = m
    }, t)
    await sleep(900)
  }
  await shot('3-later')

  // Another stock.
  await page.locator('.stock .list li', { hasText: '하늘반도체' }).click()
  await sleep(1000)
  await shot('4-chip')

  // An incident is open, and the player sells 다티부스.
  await page.locator('.stock .list li', { hasText: '다티부스' }).first().click()
  await page.evaluate(async () => {
    const { incidents } = await window.__mod('/src/data/incidents.ts')
    const { startIncident } = await window.__mod('/src/game/incidents.ts')
    await startIncident(incidents[0].id)
  })
  await sleep(1500)
  await page.evaluate(async () => {
    const { focusApp } = await window.__mod('/src/os/windows.ts')
    focusApp('stock')
  })
  await sleep(600)
  await page.locator('.stock .order input').fill('5')
  await page.locator('.stock .order button', { hasText: '팔기' }).click()
  await sleep(1500)
  await shot('5-sold')

  // After 15:30 the market is closed.
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.incident = null // (someone else cleaned it up)
    store.clock = 16 * 60
  })
  await sleep(1000)
  await shot('6-closed')

  // The next morning: the secret scene.
  await page.evaluate(async () => {
    const { closeApp } = await window.__mod('/src/os/windows.ts')
    closeApp('stock')
    const { store } = await window.__mod('/src/game/store.ts')
    const { queueSecretScene } = await window.__mod('/src/game/titles.ts')
    store.view = 'office'
    queueSecretScene()
  })
  await playThrough(page, sleep, shot, '7-secret', [0])
})
