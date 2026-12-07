// Scenario (7-3): Monday 9:50, 한결 calls the weekly meeting; the player goes from the office screen,
// the meeting plays in the meeting room, and the week's plan lands in the notes.
// `node tools/video/meeting.mjs`.
import { record } from './lib.mjs'

async function playThrough(page, sleep, shot, name, shots = [1]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 15000 })
  await sleep(1200)
  for (let i = 0; i < 30 && (await scene.count()); i++) {
    if (shots.includes(i)) await shot(`${name}-${i}`)
    const choices = scene.locator('.choices button')
    if (await choices.count()) {
      await sleep(1500)
      await choices.nth(1).click()
      await sleep(900)
      continue
    }
    await page.mouse.click(640, 200)
    await sleep(900)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

await record('meeting', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    const { companyEvents } = await window.__mod('/src/data/calendar.ts')
    const { emit } = await window.__mod('/src/game/events.ts')
    // A plain Monday a few weeks in (events before it held), no emergency.
    for (const e of companyEvents.slice(0, 1)) store.calendar.events[e.id] = 1
    const { awayAllDay } = await window.__mod('/src/game/officeLife.ts')
    let day = 16
    while (awayAllDay('park', day)) day += 5
    store.career.day = day
    store.calendar.weekend = null
    store.lastIncidentDay = day - 1
    store.view = 'office'
    counters.satDownToday = false
    store.clock = 9 * 60 + 49
    emit('clock.tick', { minute: 9 * 60 + 50 })
    store.clock = 9 * 60 + 50
  })
  await sleep(1500)
  await shot('1-button')
  await page.getByRole('button', { name: /주간회의 들어가기/ }).click()
  await sleep(500)
  await shot('2-note')
  await playThrough(page, sleep, shot, '3-meeting', [1, 4, 7])
  await sleep(1200)
  await shot('4-after')
  return await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    return { floor: store.floor, note: store.notes.items[0], clock: store.clock }
  })
})
