// Example scenario (PR #106): Mongo explorer table view, schema, validation, index options, bulk update.
import { record } from './lib.mjs'

await record('mongo', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'junior'
    const { withMongo } = await window.__mod('/src/mongo/shell.ts')
    const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
    const { newMongoSession } = await window.__mod('/src/mongo/engine.ts')
    await withMongo(mainWorkspace.disk, (m) => {
      const s = newMongoSession('shop')
      m.run(
        'db.members.insertMany([{ _id: 1, name: "김하늘", grade: "gold", points: 1200, city: "seoul" }, { _id: 2, name: "이서준", grade: "basic", points: 300 }, { _id: 3, name: "박유나", grade: "gold", points: "800" }])',
        s,
      )
    })
    ;(await window.__mod('/src/os/windows.ts')).openApp('mongo')
  })
  await sleep(2000)
  const win = page.locator('.explorer')
  await win.locator('.coll', { hasText: 'members' }).click()
  await sleep(1000)
  await win.locator('.seg button', { hasText: '표' }).click()
  await sleep(1200)
  await shot('1-table')
  await win.getByRole('tab', { name: '스키마' }).click()
  await sleep(1500)
  await shot('2-schema')
  return { shell: await win.locator('.shell-line code').innerText() }
})
