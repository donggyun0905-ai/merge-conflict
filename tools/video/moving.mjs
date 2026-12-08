// Scenario (8-7 이사): from the studio, 집 알아보기 → 오피스텔 (moving-day scene, the view from up
// high), 투룸 (the work room's door, a wall TV), 아파트 (the river), then guests over (집들이).
// `node tools/video/moving.mjs`.
import { record } from './lib.mjs'

async function playThrough(page, sleep, shot, name, shots = [1]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 20000 })
  await sleep(1500)
  for (let i = 0; i < 30 && (await scene.count()); i++) {
    if (shots.includes(i)) await shot(`${name}-${i}`)
    await page.mouse.click(640, 200)
    await sleep(900)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

/** The next evening at home, `days` later, at `rank`. */
async function nextEvening(page, sleep, days, rank) {
  await page.evaluate(
    async ([days, rank]) => {
      const { store } = await window.__mod('/src/game/store.ts')
      store.career.day += days
      store.career.rank = rank
      store.lastIncidentDay = store.career.day - 1
      store.home.at = true
      store.home.did = []
      store.clock = 19 * 60
      store.view = 'home'
      store.banner = null
    },
    [days, rank],
  )
  await sleep(1200)
}

async function moveVia(page, sleep, shot, name) {
  await page.getByRole('button', { name: /집 알아보기/ }).click()
  await sleep(1200)
  await shot(`${name}-panel`)
  await page.locator('.houses li').filter({ hasText: name }).getByRole('button').click()
  await sleep(1200)
}

await record('moving', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.calendar.events.welcome = 1
    store.career.day = 20
    store.career.rank = 'junior'
    store.lastIncidentDay = 19
    store.wallet.cash = 12_000_000
    store.work.completed = true
    store.home.at = true
    store.clock = 19 * 60
    store.view = 'home'
  })
  await sleep(1500)
  await shot('1-studio')

  // 오피스텔
  await moveVia(page, sleep, shot, '오피스텔')
  await playThrough(page, sleep, shot, '2-officetel', [1, 2])
  await sleep(1200)
  await shot('3-officetel-room')

  // 투룸 (a wall TV and speakers from 다티몰)
  await nextEvening(page, sleep, 30, 'mid')
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.wallet.cash = 40_000_000
  })
  await moveVia(page, sleep, shot, '투룸 전세')
  await playThrough(page, sleep, shot, '4-tworoom', [1])
  await page.evaluate(async () => {
    const { buy } = await window.__mod('/src/game/shop.ts')
    buy('decor-tv')
    buy('decor-speaker')
    buy('decor-rug')
  })
  await sleep(1200)
  await shot('5-tworoom-room')
  // The work room's door.
  await page.mouse.click(50, 220)
  await sleep(1500)
  await shot('6-workroom')

  // 아파트, then guests over
  await nextEvening(page, sleep, 60, 'lead')
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.wallet.cash = 50_000_000
  })
  await moveVia(page, sleep, shot, '아파트 전세')
  await playThrough(page, sleep, shot, '7-apartment', [1])
  await sleep(1200)
  await shot('8-apartment-room')
  await nextEvening(page, sleep, 1, 'lead')
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    Object.assign(store.bond.level, { park: 92, yuna: 86, seojun: 81 })
  })
  await page.getByRole('button', { name: /손님 초대/ }).click()
  await playThrough(page, sleep, shot, '9-housewarming', [1, 3])
  await sleep(1200)
  await shot('10-after')
})
