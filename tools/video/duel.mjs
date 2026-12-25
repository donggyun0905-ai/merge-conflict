// 한 판 대결 (MODE=duel) and 이어달리기 (MODE=relay): the call, the colleague's side of it, the card at the end.
import { record } from './lib.mjs'

const mode = process.env.MODE ?? 'duel'
await record(mode, async ({ page, sleep, shot }) => {
  const g = (fn, arg) =>
    page.evaluate(
      async ({ fn, arg }) => {
        const m = await window.__mod('/src/game/golden.ts')
        const { store } = await window.__mod('/src/game/store.ts')
        return new Function('m', 'store', 'arg', `return (${fn})(m, store, arg)`)(m, store, arg)
      },
      { fn: fn.toString(), arg },
    )
  const now = () =>
    g((m) => {
      const n = m.goldenNow.value
      return (
        n &&
        m.golden.phase === 'run' && {
          shown: !!n.item.shown,
          ask: n.problem.ask,
          hint: n.problem.hint,
          solve: n.problem.solve,
        }
      )
    })
  await g((m, store, mode) => {
    store.career.rank = 'junior'
    store.flags.dbAccess = true
    store.mastery.level = { linux: 40, git: 40, sql: 40 }
    m.offerFriend(mode)
  }, mode)
  await sleep(3500)
  await shot('offer')
  await page.getByRole('button', { name: mode === 'duel' ? '좋아요, 해요' : '바로 갈게요' }).click()
  await page.locator('section[aria-label="골든 타임"]').waitFor({ timeout: 30000 })
  await sleep(1500)
  let first = true
  for (let n = await now(); n; n = await now()) {
    if (n.shown) {
      await sleep(3200)
      if (first) await shot('shown')
      first = false
      await page.getByRole('button', { name: '봤어요, 다음' }).click()
      await sleep(600)
      continue
    }
    await sleep(1500)
    // Time to read and think, without filming it.
    await g((m) => m.passSeconds(14))
    for (const step of n.solve) {
      await page.locator('.xterm-helper-textarea').first().focus()
      await page.keyboard.type('sh' in step ? step.sh : `psql -c "${step.sql}"`, { delay: 16 })
      await sleep(250)
      await page.keyboard.press('Enter')
      await sleep(1600)
    }
    await shot('run')
    await sleep(600)
  }
  await sleep(4000)
  await shot('end')
  await sleep(1500)
  return g((m) => m.golden.result)
})
