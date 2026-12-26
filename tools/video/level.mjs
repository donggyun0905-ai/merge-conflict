// 이벤트 난이도: 보통 / 어렵게 on the 골든 타임 card, the question after two failures, and 어렵게 in 염라현의 재판.
import { record } from './lib.mjs'

await record('level', async ({ page, sleep, shot }) => {
  const run = (fn) => page.evaluate(fn)
  await run(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const m = await window.__mod('/src/game/golden.ts')
    store.career.rank = 'mid'
    store.flags.dbAccess = true
    store.lastIncidentDay = store.career.day
    m.offerGolden()
  })
  await sleep(2200)
  await shot('normal')
  await page.getByRole('button', { name: '어렵게', exact: true }).click()
  await sleep(2600)
  await shot('hard')
  await page.getByRole('button', { name: '오늘은 넘기기' }).click()
  await run(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const m = await window.__mod('/src/game/golden.ts')
    store.slump.rush = 2
    m.offerGolden()
  })
  await sleep(2800)
  await shot('asked')
  await page.getByRole('button', { name: /네, / }).click()
  await sleep(2400)
  await shot('extra')
  await page.getByRole('button', { name: '오늘은 넘기기' }).click()
  await run(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const m = await window.__mod('/src/game/golden.ts')
    store.path.id = 'black'
    store.slump.hell = 2
    m.offerHell()
  })
  await sleep(2400)
  await shot('hell')
  await page.getByRole('button', { name: '못 하겠습니다' }).click()
  await run(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.discipline.queue.length = 0
    store.discipline.queue.push({ type: 'cut', id: 'hell-trial', arg: 'cd-rm,self-join|or-and,count-col' })
    const d = await window.__mod('/src/game/discipline.ts')
    void d.playNextCall()
  })
  let turn = 0
  for (let i = 0; i < 40 && turn < 3; i++) {
    await sleep(700)
    if (await page.locator('.choices button').count()) {
      await sleep(turn === 1 ? 5000 : 2600)
      await shot(`trial-${turn}`)
      await page.locator('.choices button').nth(1).click()
      turn++
      if (turn === 2) {
        // The second one: the last seconds, and nothing said.
        await page.locator('.limit').waitFor({ state: 'detached' })
      }
    } else if (await page.locator('.scene').count()) {
      await sleep(1700)
      await page.keyboard.press('Enter')
    }
  }
  await sleep(1500)
  await shot('end')
})
