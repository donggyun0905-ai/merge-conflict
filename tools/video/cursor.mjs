// Terminal cursor (arrow keys, Home/End, a mouse click), the portal's 새로고침 button,
// and the wider shoulders on the floor and in the face icons.
import { record } from './lib.mjs'

await record('cursor', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.calendar.events.welcome = 1
    ;(await window.__mod('/src/os/windows.ts')).openApp('terminal')
  })
  await sleep(2500)
  const term = page.locator('.xterm-helper-textarea').last()
  await term.focus()
  const type = (text) => page.keyboard.type(text, { delay: 60 })
  const key = async (name, times = 1) => {
    for (let i = 0; i < times; i++) {
      await page.keyboard.press(name)
      await sleep(140)
    }
  }

  // Type a line, then go back into the middle of it and fix it, as in cmd.
  await type('echo 가나다라 마바사')
  await sleep(400)
  await key('ArrowLeft', 5)
  await type('X')
  await sleep(500)
  await shot('1-middle')
  await key('Home')
  await key('Delete', 4)
  await type('ECHO')
  await key('End')
  await sleep(400)
  await shot('2-home-end')
  // A click on a letter puts the cursor there.
  // Find where 가 is drawn on the ECHO line and click on it.
  const spot = await page.evaluate(() => {
    const all = document.querySelectorAll('.xterm-rows')
    const row = [...all[all.length - 1].children].find((r) => r.textContent.includes('ECHO'))
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.textContent.indexOf('가')
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(n, at)
      range.setEnd(n, at + 1)
      const r = range.getBoundingClientRect()
      return { x: r.left + 2, y: r.top + r.height / 2 }
    }
    return null
  })
  await page.mouse.click(spot.x, spot.y)
  await sleep(300)
  await type('[')
  await sleep(600)
  await shot('3-click')
  await key('Enter')
  await sleep(900)
  await shot('4-run')

  // The portal: 새로고침 looks at the work PC again when a step does not move on.
  await page.evaluate(async () => {
    ;(await window.__mod('/src/os/windows.ts')).openApp('portal')
  })
  await sleep(1500)
  await page
    .getByRole('button', { name: /새로고침/ })
    .first()
    .click()
  await sleep(600)
  await shot('5-refresh')

  // The floor: the colleagues with the wider shoulders.
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.day = 6
    store.lastIncidentDay = 6
    store.clock = 15 * 60 + 30
    store.view = 'office'
  })
  await sleep(1500)
  await page.getByRole('button', { name: /고개 들기/ }).click()
  await sleep(2000)
  await shot('6-floor')
  return {}
})
