// Scenario (7-2): on the floor view with the clock running. Monday 09:57: the team walks to the
// weekly meeting two at a time; later someone from another floor crosses and says a word; a word
// with a colleague at their desk (the day's 호감도 +1).
import { record } from './lib.mjs'

await record('walk', async ({ page, sleep, shot }) => {
  const set = (fn, arg) => page.evaluate(fn, arg)
  await set(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    counters.satDownToday = false // no "where were you" visit while we watch the floor
    store.calendar.events.welcome = 1
    store.career.day = 6
    store.clock = 9 * 60 + 57
    store.view = 'office'
  })
  await sleep(500)
  await page.getByRole('button', { name: /고개 들기/ }).click()
  await sleep(4000)
  await shot('1-to-meeting')
  await sleep(3000)
  await shot('2-to-meeting')
  await sleep(4000)
  await shot('3-meeting')
  // Someone from another floor: a minute before they cross.
  const pass = await set(async () => {
    const { passesOn } = await window.__mod('/src/game/officeLife.ts')
    const { store } = await window.__mod('/src/game/store.ts')
    const p = passesOn(6).find((x) => x.at > 10 * 60 + 40)
    store.clock = p.at - 1
    return p
  })
  await sleep(2600)
  await page.locator('svg.walker.talk').first().click({ force: true })
  await sleep(700)
  await shot('4-passing')
  await sleep(4500)
  // A word at the desk: the first colleague who can talk (not 한결: 호감도 is for colleagues).
  await page.locator('g.seat.talk').nth(1).click()
  await sleep(700)
  await shot('5-desk')
  await sleep(4500)
  return { pass }
})
