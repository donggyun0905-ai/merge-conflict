// 판마다 업무 섞기: two new games at 본사 hold back different work, which the 기록실 lets you take.
import { record } from './lib.mjs'

await record('shuffle', async ({ page, sleep, shot }) => {
  const held = () =>
    page.evaluate(async () => {
      const { store } = await window.__mod('/src/game/store.ts')
      const { holdUsual } = await window.__mod('/src/game/black.ts')
      const { archiveView, UNDRAWN_FILTER } = await window.__mod('/src/game/practice.ts')
      store.career.rank = 'mid'
      store.lastIncidentDay = store.career.day
      holdUsual()
      archiveView.skill = UNDRAWN_FILTER
      return [...store.black.held]
    })
  console.log((await held()).slice(0, 6).join(' '))
  await page.evaluate(async () => {
    const os = await window.__mod('/src/os/windows.ts')
    os.desktop.windows.length = 0
    os.openApp('archive')
    Object.assign(os.desktop.windows.at(-1), { x: 120, y: 20 })
  })
  await sleep(4000)
  await shot('first')
  console.log((await held()).slice(0, 6).join(' '))
  await sleep(4000)
  await shot('second')
  await page.getByRole('button', { name: '풀어 보기' }).first().click()
  await sleep(5000)
  await shot('practice')
})
