// Scenario (8-6 PC · 캐릭터 꾸미기): buy a wallpaper at 다티몰 (it goes on at once), stick stickers on
// the desktop by dragging, take one off, pick another wallpaper, then clothes bought at 다티몰 in the
// mirror and at the desk. `node tools/video/pc.mjs`.
import { record } from './lib.mjs'

await record('pc', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    store.calendar.events.welcome = 1
    store.career.day = 20
    store.career.rank = 'mid'
    store.lastIncidentDay = 19
    store.wallet.cash = 10_000_000
    store.clock = 14 * 60
    const { bondPeople } = await window.__mod('/src/data/cutscenes/bond.ts')
    for (const p of bondPeople) store.bondScenes.push(`${p}-50`)
    store.view = 'office'
    counters.satDownToday = false
  })
  await sleep(1200)
  await page.mouse.click(640, 340)
  await sleep(2500)

  // 다티몰 PC 꾸미기: buy 한강의 밤 (it goes straight onto the desktop).
  await page.evaluate(async () => {
    const { openApp } = await window.__mod('/src/os/windows.ts')
    openApp('shop')
  })
  await sleep(1500)
  await page.getByRole('tab', { name: 'PC 꾸미기' }).click()
  await sleep(1200)
  await shot('1-shop')
  await page.locator('.shop li').filter({ hasText: '한강의 밤' }).getByRole('button', { name: '구매' }).click()
  await sleep(1000)
  await page.evaluate(async () => {
    const { buy } = await window.__mod('/src/game/shop.ts')
    for (const id of ['wp-cat-desk', 'pcs-coffee', 'pcs-lgtm', 'pcs-shield', 'pcs-ship', 'pcs-404', 'pcs-cloud'])
      buy(id)
    const { setWallpaper } = await window.__mod('/src/game/pc.ts')
    setWallpaper('wp-han-river')
    // Close every window so the desktop shows.
    const { closeApp, desktop } = await window.__mod('/src/os/windows.ts')
    for (const w of [...desktop.windows]) closeApp(w.app)
  })
  await sleep(1000)
  await shot('2-wallpaper')

  // Stickers: right-click → 스티커 붙이기 → drag from the tray.
  await page.mouse.click(700, 300, { button: 'right' })
  await sleep(800)
  await shot('3-menu')
  await page.getByRole('menuitem', { name: /스티커 붙이기/ }).click()
  await sleep(1000)
  const spots = [
    [560, 180],
    [700, 260],
    [480, 420],
    [820, 150],
    [640, 470],
  ]
  for (const [x, y] of spots) {
    const first = page.locator('.tray-item').first()
    if (!(await first.count())) break
    const b = await first.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move((b.x + x) / 2, (b.y + y) / 2, { steps: 8 })
    await page.mouse.move(x, y, { steps: 8 })
    await page.mouse.up()
    await sleep(500)
  }
  await sleep(600)
  await shot('4-stickers')
  // Take one off (right-click).
  await page.mouse.click(480, 420, { button: 'right' })
  await sleep(1200)
  await shot('5-took-off')

  // Another wallpaper from the picker.
  await page.locator('.pc-panel button.x').click()
  await page.mouse.click(1000, 520, { button: 'right' })
  await sleep(600)
  await page.getByRole('menuitem', { name: /배경화면 바꾸기/ }).click()
  await sleep(1000)
  await shot('6-picker')
  await page.locator('.pc-panel .wall').filter({ hasText: '키보드 위 고양이' }).click()
  await sleep(1200)
  await page.locator('.pc-panel button.x').click()
  await sleep(1000)
  await shot('7-cat')

  // Clothes: bought at 다티몰, worn in the mirror, seen at the desk.
  await page.evaluate(async () => {
    const { buy } = await window.__mod('/src/game/shop.ts')
    for (const id of ['look-beanie', 'look-scarf', 'look-padding']) buy(id)
    const { openLook } = await window.__mod('/src/game/look.ts')
    openLook()
  })
  await sleep(1200)
  await page.getByRole('button', { name: /^패딩/ }).click()
  await sleep(600)
  await page.getByRole('button', { name: /^비니/ }).click()
  await sleep(1000)
  await shot('8-mirror-beanie')
  await page.getByRole('button', { name: /^목도리/ }).click()
  await sleep(1000)
  await shot('9-mirror-scarf')
  await page.getByRole('button', { name: '이대로 할게요' }).click()
  await sleep(800)
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.view = 'office'
  })
  await sleep(2500)
  await shot('10-desk')
  await sleep(800)
})
