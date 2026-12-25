// 갈림길: two colleagues want two sensible things, the message on the next day, and how both ways went.
// FORK=bad-rows … for another one, PICK=1 for the second way.
import { record } from './lib.mjs'

const id = process.env.FORK ?? 'bad-rows'
const pick = Number(process.env.PICK ?? 1)
await record('ways', async ({ page, sleep, shot }) => {
  const play = (which) =>
    page.evaluate(
      async ({ id, which, pick }) => {
        const w = await window.__mod('/src/data/ways.ts')
        const { store } = await window.__mod('/src/game/store.ts')
        store.career.rank = 'senior'
        store.lastIncidentDay = store.career.day
        store.discipline.queue.length = 0
        const cut = which === 'ask' ? w.forkScene(id) : w.forkEnd(id)
        const { say } = await window.__mod('/src/game/store.ts')
        const way = w.forkById[id].ways[pick]
        if (which === 'next') return say(way.who, way.next)
        store.discipline.queue.push({ type: 'cut', id: cut, arg: way.id })
        const d = await window.__mod('/src/game/discipline.ts')
        void d.playNextCall()
      },
      { id, which, pick },
    )
  /** Read each line, and take the choice when it comes. */
  const through = async (choice, name) => {
    await sleep(1500)
    for (let i = 0; i < 40; i++) {
      const choices = page.locator('.choices button, .choice')
      if (await choices.count()) {
        await sleep(2600)
        await shot(`${name}-choice`)
        await choices.nth(choice).click()
        await sleep(1200)
        continue
      }
      const open = await page.evaluate(async () => !!(await window.__mod('/src/game/scene.ts')).stage.scene)
      if (!open) return
      await sleep(3000)
      if (i === 3) await shot(name)
      await page.keyboard.press('Enter')
      await sleep(300)
    }
  }
  await play('ask')
  await through(pick, 'ask')
  await play('next')
  await sleep(4500)
  await shot('next')
  await play('end')
  const right = await page.evaluate(
    async (id) => (await window.__mod('/src/data/ways.ts')).forkById[id].check.right,
    id,
  )
  await through(right, 'end')
  await sleep(2500)
})
