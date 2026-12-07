// Scenario (8-1): 한결's 인연 scenes 50 → 80 → 100 through the debug path (the real queue),
// then the note the 80 story leaves.
import { record } from './lib.mjs'

/** Click through the scene on stage; at a choice, the button with `answer` in it. Shots at given lines. */
async function playThrough(page, sleep, shot, name, answer, shots = [2]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 15000 })
  await sleep(1200)
  for (let i = 0; i < 40 && (await scene.count()); i++) {
    if (shots.includes(i)) await shot(`${name}-${i}`)
    const choices = scene.locator('.choices button')
    if (await choices.count()) {
      const pick = answer ? choices.filter({ hasText: answer }) : choices.first()
      await sleep(1500)
      await ((await pick.count()) ? pick : choices).first().click()
      await sleep(900)
      continue
    }
    await page.mouse.click(640, 200)
    await sleep(800)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

const raise = (page) =>
  page.evaluate(async () => {
    const { nextBondLevel } = await window.__mod('/src/game/debug.ts')
    nextBondLevel('angel')
  })

await record('bond', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.calendar.events.welcome = 1
    store.view = 'office'
    store.affinity.angel = 40
  })
  await raise(page)
  await playThrough(page, sleep, shot, '1-angel50', '조금씩', [1, 4])
  await raise(page)
  await playThrough(page, sleep, shot, '2-angel80', '부르는 곳', [2, 5, 7])
  await raise(page)
  await playThrough(page, sleep, shot, '3-angel100', null, [1, 3])
  await sleep(1500)
  return await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    return {
      affinity: store.affinity.angel,
      seen: store.bondScenes,
      titles: store.titles,
      desk: store.desk.owned,
      note: store.notes.items[0]?.title,
    }
  })
})
