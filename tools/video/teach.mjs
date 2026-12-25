// 멘토링: the intern brings code that goes wrong. Find the line, put it right, explain why; days later he tries alone.
import { record } from './lib.mjs'

await record('teach', async ({ page, sleep, shot }) => {
  const g = (fn) =>
    page.evaluate(async (fn) => {
      const teach = await window.__mod('/src/game/teach.ts')
      const { store } = await window.__mod('/src/game/store.ts')
      const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
      const os = await window.__mod('/src/os/windows.ts')
      return new Function('teach', 'store', 'ws', 'os', `return (${fn})(teach, store, ws, os)`)(
        teach,
        store,
        mainWorkspace,
        os,
      )
    }, fn.toString())
  await g(async (teach, store, ws, os) => {
    store.career.rank = 'mid'
    store.lastIncidentDay = store.career.day
    os.desktop.windows.length = 0
    await teach.startLesson(ws)
  })
  await sleep(3500)
  await g((teach, store, ws, os) => {
    os.openApp('teach')
    Object.assign(os.desktop.windows.at(-1), { x: 120, y: 10 })
  })
  await sleep(3000)

  // A line that is fine first, then the wrong one.
  await page.locator('.code button').nth(2).click()
  await sleep(1500)
  await shot('find')
  await page.locator('.code button').nth(1).click()
  await sleep(1800)
  const file = page.locator('.teach textarea')
  await file.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type(' WHERE id = 3', { delay: 70 })
  await sleep(700)
  await shot('fix')
  await page.getByRole('button', { name: '돌려 보기' }).click()
  await page.locator('.teach main label').first().waitFor()
  await sleep(2500)

  // Two sentences that explain it, and one that does not.
  const cards = await g((teach) => teach.cardsOf(teach.lesson.value).map((c) => c.ok))
  const right = cards.flatMap((ok, i) => (ok ? [i] : []))
  for (const i of [...right.slice(0, 2), cards.indexOf(false)]) {
    await page.locator('.teach main label').nth(i).click()
    await sleep(900)
  }
  await shot('why')
  await page.getByRole('button', { name: '이렇게 설명하기' }).click()
  await sleep(4000)
  // The finished card stays until the player moves.
  await page.mouse.move(700, 560, { steps: 6 })
  await sleep(2500)
  await shot('told')
  await sleep(1500)

  // Days later: his own try.
  await g(async (teach, store, ws, os) => {
    store.career.day += 3
    store.teach.lastDay = store.lastIncidentDay = store.career.day
    os.closeApp('teach')
    await teach.teachMorning(store.career.day, ws)
    os.openApp('teach')
    Object.assign(os.desktop.windows.at(-1), { x: 120, y: 10 })
  })
  await sleep(4500)
  await shot('alone')
  const good = await g((teach) => teach.tryNow.value.good)
  await page.getByRole('button', { name: good ? '돌려도 돼요' : '잠깐, 고쳐야 해요' }).click()
  await sleep(4000)
  await shot('judged')
})
