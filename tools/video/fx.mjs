// 완료 연출과 타자 효과: a real mission solved in the terminal (step cards, the finished card), then the editor.
import { record } from './lib.mjs'

await record('fx', async ({ page, sleep, shot }) => {
  const start = (id) =>
    page.evaluate(async (id) => {
      const { store } = await window.__mod('/src/game/store.ts')
      const { assign, workPrepared } = await window.__mod('/src/game/work.ts')
      store.work.queue = []
      store.work.completed = true
      assign(id)
      await workPrepared()
      ;(await window.__mod('/src/os/windows.ts')).openApp('terminal')
      const { missionById } = await window.__mod('/src/missions/index.ts')
      return missionById[id].solution.flatMap((s) => s.commands ?? s.run ?? s.cmd ?? [])
    }, id)
  const run = async (line, delay = 38) => {
    await page.keyboard.type(line, { delay })
    await page.keyboard.press('Enter')
  }
  const commands = await start('onboard-branch')
  await sleep(2500)
  await run('gti status')
  await sleep(900)
  let n = 0
  for (const c of commands) {
    await run(c)
    await sleep(500)
    await shot(`step-${++n}`)
    await sleep(1500)
  }
  await sleep(300)
  await shot('done')
  await sleep(3200)
  await page.mouse.move(300, 300)
  await page.mouse.move(420, 380)
  await sleep(800)
  await run('code ~/git-practice/hello.txt')
  await sleep(1500)
  await page.keyboard.type('def total(rows):\n    # 주문 합계\n    return sum(r["price"] for r in rows)\n', {
    delay: 45,
  })
  await shot('editor')
  await sleep(1500)
  return { commands }
})
