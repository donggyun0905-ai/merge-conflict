// 사건 수첩: a colleague brings something strange, a clue is found in the terminal and in the app, then the cause is named.
// The mornings between are skipped.
import { record } from './lib.mjs'

await record('case', async ({ page, sleep, shot }) => {
  const g = (fn) =>
    page.evaluate(async (fn) => {
      const side = await window.__mod('/src/game/side.ts')
      const { store } = await window.__mod('/src/game/store.ts')
      const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
      const os = await window.__mod('/src/os/windows.ts')
      return new Function('side', 'store', 'ws', 'os', `return (${fn})(side, store, ws, os)`)(
        side,
        store,
        mainWorkspace,
        os,
      )
    }, fn.toString())
  const answer = () => g((side) => String(side.clueNow.value.clue.answer))
  const morning = () => g((side, store, ws) => side.sideMorning(store.career.day, ws))
  await g(async (side, store, ws, os) => {
    store.career.rank = 'junior'
    store.flags.dbAccess = true
    // Nothing else breaks out while filming.
    store.lastIncidentDay = store.career.day
    os.desktop.windows.length = 0
    await side.startCase(ws)
  })
  await sleep(4500)
  await g((side, store, ws, os) => {
    os.openApp('case')
    Object.assign(os.desktop.windows.at(-1), { x: 110, y: 10 })
  })
  await sleep(3500)

  // Clue 1 in the terminal.
  await page.getByRole('button', { name: '터미널에서 열기' }).click()
  await g((side, store, ws, os) => void Object.assign(os.desktop.windows.at(-1), { x: 560, y: 250 }))
  await sleep(1500)
  const type = async (line) => {
    await page.locator('.xterm-helper-textarea').first().focus()
    await page.keyboard.type(line, { delay: 26 })
    await sleep(350)
    await page.keyboard.press('Enter')
    await sleep(2200)
  }
  await type('psql -c "SELECT min(day) FROM case_daily_sum WHERE source_sum <> report_sum"')
  const day = await answer()
  await type(`case answer ${day}`)
  await shot('terminal')
  await sleep(2500)
  await g((side, store, ws, os) => void os.closeApp('terminal'))

  // The other clues in the app, a morning apart.
  for (let i = 0; i < 3; i++) {
    await morning()
    await sleep(2000)
    await page.locator('.trail form input').fill(await answer())
    await sleep(500)
    await page.getByRole('button', { name: '적기' }).click()
    await sleep(2600)
  }
  const pick = async (at) => {
    await page.locator('.name label').nth(at).scrollIntoViewIfNeeded()
    await page.locator('.name label').nth(at).click()
    await sleep(800)
    await page.getByRole('button', { name: '이것이 원인이에요' }).click()
  }
  await page.locator('.name').scrollIntoViewIfNeeded()
  await sleep(2500)
  await pick(0)
  await sleep(2800)
  await shot('wrong')
  await pick(1)
  await sleep(2500)
  await shot('solved')
  await sleep(4500)
})
