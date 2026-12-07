// Scenario (8-4): a promotion (주니어), a team dinner bought in the afternoon that plays on the way
// home, and a hotel night that a colleague asks about the next morning. `node tools/video/events.mjs`.
import { record } from './lib.mjs'

async function playThrough(page, sleep, shot, name, shots = [1]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 20000 })
  await sleep(1500)
  for (let i = 0; i < 30 && (await scene.count()); i++) {
    if (shots.includes(i)) await shot(`${name}-${i}`)
    const choices = scene.locator('.choices button')
    if (await choices.count()) {
      await sleep(1500)
      await choices.first().click()
      await sleep(900)
      continue
    }
    await page.mouse.click(640, 200)
    await sleep(900)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

const dismissBanner = async (page, sleep) => {
  for (let i = 0; i < 6; i++) {
    const has = await page.evaluate(async () => {
      const { store } = await window.__mod('/src/game/store.ts')
      return !!store.banner
    })
    if (!has) return
    await page.mouse.click(640, 360)
    await sleep(1200)
  }
}

await record('events', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    store.calendar.events.welcome = 1
    store.career.day = 12
    store.lastIncidentDay = 11
    store.wallet.cash = 5_000_000
    // 인연 50 scenes already seen (the dinner raises the bosses' affinity past 50 mid-video).
    const { bondPeople } = await window.__mod('/src/data/cutscenes/bond.ts')
    for (const p of bondPeople) store.bondScenes.push(`${p}-50`)
    store.view = 'office'
    counters.satDownToday = false
  })
  // 1. 진급
  await page.evaluate(async () => {
    const { emit } = await window.__mod('/src/game/events.ts')
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'junior'
    emit('career.promoted', { from: 'intern', to: 'junior' })
  })
  await playThrough(page, sleep, shot, '1-promo', [1, 3])

  // 2. 회식: bought in the afternoon, played on the way home
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { buy } = await window.__mod('/src/game/shop.ts')
    store.clock = 17 * 60 + 50
    buy('dinner-team')
  })
  await sleep(2500)
  await page.evaluate(async () => {
    const { clockOut } = await window.__mod('/src/game/career.ts')
    clockOut()
  })
  await sleep(1200)
  await shot('2-home-banner')
  await dismissBanner(page, sleep)
  await playThrough(page, sleep, shot, '3-dinner', [1, 2])
  await sleep(1000)
  await shot('4-home')

  // 3. 호캉스: next morning
  await page.evaluate(async () => {
    const { buy } = await window.__mod('/src/game/shop.ts')
    const { sleep } = await window.__mod('/src/game/career.ts')
    const { store } = await window.__mod('/src/game/store.ts')
    buy('hotel')
    sleep()
    store.lastIncidentDay = store.career.day - 1
  })
  await sleep(1200)
  await dismissBanner(page, sleep)
  await playThrough(page, sleep, shot, '5-vacation', [0, 2, 3])
  return await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { gallery } = await window.__mod('/src/game/gallery.ts')
    return {
      day: store.career.day,
      recent: store.cutscenes.recent,
      queue: store.discipline.queue,
      seen: Object.keys(gallery.scenes),
      pending: store.eventCuts,
    }
  })
})
