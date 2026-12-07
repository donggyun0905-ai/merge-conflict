// Scenario (7-1): look up from the desk at the development floor, then watch one Monday go by
// (arriving, the weekly meeting, pantry breaks, a team at work, people leaving), and go back.
import { record } from './lib.mjs'

await record('floor', async ({ page, sleep, shot }) => {
  const at = (day, clock) =>
    page.evaluate(
      async ([day, clock]) => {
        const { store } = await window.__mod('/src/game/store.ts')
        store.calendar.events.welcome = 1
        store.career.day = day
        store.clock = clock
        store.view = 'office'
      },
      [day, clock],
    )
  await at(6, 8 * 60 + 20)
  await sleep(1200)
  await page.getByRole('button', { name: /고개 들기/ }).click()
  await sleep(1500)
  await shot('1-early')
  // The first pantry break after the weekly meeting, read from the day's plans.
  const pantryAt = await page.evaluate(async () => {
    const { dayPlan } = await window.__mod('/src/game/officeLife.ts')
    const { floorPeople } = await window.__mod('/src/data/officeLife.ts')
    const starts = floorPeople.flatMap((id) =>
      dayPlan(id, 6)
        .filter((s) => s.state === 'pantry' && s.from > 10 * 60 + 30)
        .map((s) => s.from),
    )
    return Math.min(...starts) + 3
  })
  const monday = [
    [8 * 60 + 50, '2-arriving'],
    [10 * 60 + 5, '3-weekly'],
    [pantryAt, '4-pantry'],
    [15 * 60 + 30, '5-afternoon'],
    [18 * 60 + 15, '6-leaving'],
    [20 * 60 + 30, '7-night'],
  ]
  for (const [clock, name] of monday) {
    await at(6, clock)
    await sleep(1600)
    await shot(name)
  }
  // A Wednesday afternoon: 서비스개발팀's weekly meeting. An emergency breaks out on this day
  // (배포 브랜치 빌드 실패): 최유나, whose field it is, stands at her desk.
  await at(8, 14 * 60 + 20)
  await sleep(1600)
  await shot('8-team')
  await sleep(5000)
  await shot('8-incident')
  await page.getByRole('button', { name: '내 자리로 돌아가기' }).click()
  await sleep(1500)
  await shot('9-desk')
  return await page.evaluate(async () => {
    const { floorNow } = await window.__mod('/src/game/officeLife.ts')
    return Object.fromEntries(Object.entries(floorNow()).map(([id, w]) => [id, w.state]))
  })
})
