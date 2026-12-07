// Scenario (8-3): the day's first coffee (someone in line downstairs), lunch with two colleagues,
// a pantry break where someone already is, then a home activity's thought bubble.
// `node tools/video/breaks.mjs`. The day is picked so all three meetings happen.
import { record } from './lib.mjs'

/** Click through the scene on stage (first choice at a choice). Shots at the given lines. */
async function playThrough(page, sleep, shot, name, shots = [1]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 15000 })
  await sleep(1200)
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

await record('breaks', async ({ page, sleep, shot }) => {
  const plan = await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { randomFrom } = await window.__mod('/src/game/officeLife.ts')
    const breaks = await window.__mod('/src/game/breaks.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    store.calendar.events.welcome = 1
    store.view = 'office'
    store.wallet.cash = 300_000
    counters.satDownToday = false
    // A day where the café, lunch and the pantry all have someone.
    for (let day = 6; day < 120; day++) {
      if (randomFrom(`cafe-meet:${day}`)() >= 0.3) continue
      store.career.day = day
      store.clock = 12 * 60 + 5
      if (breaks.lunchCompany().length < 2) continue
      for (let m = 14 * 60; m < 16 * 60 + 30; m += 5) {
        store.clock = m
        if (breaks.atPantry().length) {
          store.lastIncidentDay = day - 1
          return { day, pantryAt: m }
        }
      }
    }
    return null
  })
  if (!plan) throw new Error('no day found')
  const setClock = (m) =>
    page.evaluate(async (m) => {
      const { store } = await window.__mod('/src/game/store.ts')
      const { counters } = await window.__mod('/src/game/visits.ts')
      store.clock = m
      counters.satDownToday = false
      // No emergency in this video (one would hold the scenes until it is fixed).
      store.lastIncidentDay = store.career.day - 1
    }, m)

  // 1. 카페
  await setClock(10 * 60 + 30)
  await sleep(1200)
  await shot('0-office')
  await page.getByRole('button', { name: /1층 카페 다녀오기/ }).click()
  await sleep(600)
  await shot('1-cafe-note')
  await playThrough(page, sleep, shot, '2-cafe', [1, 2])

  // 2. 점심
  await setClock(12 * 60 + 5)
  await sleep(1500)
  await page.getByRole('button', { name: /점심 먹으러 가기/ }).click()
  await sleep(900)
  await page.locator('.lunch-menu', { hasText: '돈까스' }).click()
  await sleep(500)
  const people = page.locator('.lunch-person')
  await people.nth(0).click()
  await sleep(400)
  await people.nth(1).click()
  await sleep(700)
  await shot('3-lunch-panel')
  await page.locator('.lunch-go').click()
  await sleep(500)
  await shot('4-lunch-note')
  await playThrough(page, sleep, shot, '5-lunch', [1, 3])

  // 3. 탕비실
  await setClock(plan.pantryAt)
  await sleep(1500)
  await shot('6-pantry-button')
  await page.getByRole('button', { name: /탕비실 가기/ }).click()
  await playThrough(page, sleep, shot, '7-pantry', [1, 2])
  await sleep(1200)
  await shot('8-after')

  return await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    return {
      day: store.career.day,
      breaks: store.breaks,
      recent: store.cutscenes.recent,
      bond: store.bond.level,
      cash: store.wallet.cash,
    }
  })
})
