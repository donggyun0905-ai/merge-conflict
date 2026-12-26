// 염라현의 재판 (지옥회사): three pieces of code, guilty or not. The second one is judged wrong.
import { record } from './lib.mjs'

await record('trial', async ({ page, sleep, shot }) => {
  const ids = ['cd-rm', 'self-join', 'kafka-many']
  await page.evaluate(async (arg) => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.path.id = 'black'
    store.career.rank = 'senior'
    store.lastIncidentDay = store.career.day
    store.discipline.queue.length = 0
    store.discipline.queue.push({ type: 'cut', id: 'hell-trial', arg })
    const d = await window.__mod('/src/game/discipline.ts')
    void d.playNextCall()
  }, ids.join(','))
  await sleep(1500)
  let turn = 0
  for (let i = 0; i < 60; i++) {
    const choices = page.locator('.choices button')
    if (await choices.count()) {
      await sleep(2600)
      await shot(`choice-${turn}`)
      await choices.nth(0).click()
      turn++
      await sleep(1500)
      if (turn === 2) await shot('wrong')
      continue
    }
    const open = await page.evaluate(async () => !!(await window.__mod('/src/game/scene.ts')).stage.scene)
    if (!open) break
    await sleep(4300)
    await page.keyboard.press('Enter')
    await sleep(300)
  }
  await sleep(2000)
  await shot('after')
})
