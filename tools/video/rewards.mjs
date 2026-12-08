// Scenario (8-8 업적 상): achievements earned → a coupon and a trophy on the desk, a secret
// achievement's short scene, wearing a title on the career card, the title on the login screen,
// buying at 다티몰 with a coupon. `node tools/video/rewards.mjs`.
import { record } from './lib.mjs'

async function playThrough(page, sleep, shot, name, shots = [1]) {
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

await record('rewards', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    const { achievements } = await window.__mod('/src/data/achievements.ts')
    store.calendar.events.welcome = 1
    store.career.day = 40
    store.career.rank = 'mid'
    store.lastIncidentDay = 39
    store.wallet.cash = 6_000_000
    store.clock = 14 * 60
    const { bondPeople } = await window.__mod('/src/data/cutscenes/bond.ts')
    for (const p of bondPeople) store.bondScenes.push(`${p}-50`)
    // 19 achievements so far, quietly (an older save).
    for (const a of achievements.filter((x) => !x.secret && x.id !== 'contest-1').slice(0, 19))
      store.achievements[a.id] = 'Day 10'
    store.view = 'office'
    counters.satDownToday = false
  })
  await sleep(1200)

  // The 20th: 사내 대회 1등 → title, 10% coupon, a trophy on the shelf.
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { emit } = await window.__mod('/src/game/events.ts')
    const { syncAwards } = await window.__mod('/src/game/titles.ts')
    syncAwards(false) // the coupon for 10
    store.achievements['contest-1'] = 'Day 40'
    emit('achievement.unlocked', { id: 'contest-1' })
  })
  await sleep(2500)
  await shot('1-desk-trophy')

  // A secret one: its short scene, the next morning.
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { emit } = await window.__mod('/src/game/events.ts')
    const { queueSecretScene } = await window.__mod('/src/game/titles.ts')
    store.achievements['oops-secret'] = 'Day 40'
    emit('achievement.unlocked', { id: 'oops-secret' })
    queueSecretScene() // what the next morning does
  })
  await playThrough(page, sleep, shot, '2-secret', [0])

  // At the PC: career card → wear a title.
  await page.mouse.click(640, 340)
  await sleep(2500)
  await page.evaluate(async () => {
    const { openApp } = await window.__mod('/src/os/windows.ts')
    openApp('portal')
  })
  await sleep(1500)
  await page.locator('.career').scrollIntoViewIfNeeded()
  await sleep(600)
  await page.locator('.career select').selectOption('t-contest-1')
  await sleep(1000)
  await shot('3-career-title')

  // 다티몰 with a coupon.
  await page.evaluate(async () => {
    const { openApp } = await window.__mod('/src/os/windows.ts')
    openApp('shop')
  })
  await sleep(1500)
  await page.getByRole('tab', { name: '집 꾸미기' }).click()
  await sleep(800)
  await page.getByRole('button', { name: '10% 할인' }).click()
  await sleep(1000)
  await shot('4-shop-coupon')
  await page.locator('.shop li').filter({ hasText: '안락의자' }).getByRole('button', { name: '구매' }).click()
  await sleep(1500)
  await shot('5-bought')

  // The title on the login screen.
  await page.evaluate(async () => {
    const { desktop } = await window.__mod('/src/os/windows.ts')
    desktop.loggedIn = false
  })
  await sleep(1500)
  await shot('6-login')
})
