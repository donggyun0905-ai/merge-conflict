// Scenario (8-5 책상 꾸미기): gifts from 인연 100 on the desk, buying at 다티몰 and putting a thing
// on the desk, 책상 꾸미기 in the office (color, moving things, stickers), clicking things, and the
// mood lamp at night. `node tools/video/desk.mjs`.
import { record } from './lib.mjs'

// The office SVG (viewBox 1200 × 720, slice) at 1280 × 720: x × 1.0667, y × 1.0667 − 24.
const at = (x, y) => [Math.round(x * 1.0667), Math.round(y * 1.0667 - 24)]

await record('desk', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { counters } = await window.__mod('/src/game/visits.ts')
    const { receiveDesk } = await window.__mod('/src/game/desk.ts')
    store.calendar.events.welcome = 1
    store.career.day = 20
    store.career.rank = 'mid'
    store.lastIncidentDay = 19
    store.wallet.cash = 10_000_000
    store.clock = 14 * 60
    const { bondPeople } = await window.__mod('/src/data/cutscenes/bond.ts')
    for (const p of bondPeople) store.bondScenes.push(`${p}-50`)
    // 인연 100 gifts already received.
    for (const id of [
      'gift-park-coupon',
      'gift-jaehyun-monstera',
      'gift-seojun-photo',
      'gift-sungho-thermos',
      'gift-bora-key',
      'gift-cto-sticker',
    ])
      receiveDesk(id)
    store.view = 'office'
    counters.satDownToday = false
  })
  await sleep(1500)
  await shot('1-gifts')

  // 다티몰 책상 분류: buy the mood lamp (both desk sides are taken: it waits in the drawer), put it on the desk.
  await page.mouse.click(...at(640, 340))
  await sleep(2500)
  await page.evaluate(async () => {
    const { openApp } = await window.__mod('/src/os/windows.ts')
    openApp('shop')
  })
  await sleep(1500)
  await page.getByRole('tab', { name: '책상' }).click()
  await sleep(1200)
  await shot('2-shop')
  const row = (name) => page.locator('.shop li').filter({ hasText: name })
  await row('무드등').getByRole('button', { name: '구매' }).click()
  await sleep(1000)
  await row('무드등').getByRole('button', { name: '책상에 놓기' }).click()
  await sleep(1200)
  await shot('3-placed')
  for (const name of ['책상 상판 (하늘색)', '노트북 스티커 묶음', '미니 서버 랙 모형', '로봇 피규어'])
    await row(name).getByRole('button', { name: '구매' }).click()
  await sleep(800)
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.view = 'office'
  })
  await sleep(2500)
  await shot('4-office')

  // 책상 꾸미기: color back to black and to sky, the robot on the monitor, the rack on the shelf, stickers.
  await page.getByRole('button', { name: /책상 꾸미기/ }).click()
  await sleep(1200)
  await shot('5-panel')
  const panel = page.locator('.desk-panel')
  await panel.getByRole('button', { name: '로봇 피규어' }).click()
  await sleep(700)
  await panel.getByRole('button', { name: '미니 서버 랙 모형' }).click()
  await sleep(700)
  await panel.getByRole('button', { name: '중괄호' }).click()
  await sleep(500)
  await page.mouse.click(...at(870, 520))
  await sleep(400)
  await panel.getByRole('button', { name: '구름' }).click()
  await page.mouse.click(...at(930, 560))
  await sleep(400)
  await panel.getByRole('button', { name: '낡은 자전거' }).click()
  await page.mouse.click(...at(880, 605))
  await sleep(400)
  await panel.getByRole('button', { name: '브랜치' }).click()
  await page.mouse.click(...at(940, 610))
  await sleep(800)
  await shot('6-stickers')
  await panel.getByRole('button', { name: '닫기' }).click()
  await sleep(1000)

  // Clicking things: the robot, the rack.
  await page.mouse.click(...at(560, 240))
  await sleep(1200)
  await shot('7-robot')
  await page.mouse.click(...at(1033, 275))
  await sleep(1800)

  // The monstera back on the shelf, then water it.
  await page.getByRole('button', { name: /책상 꾸미기/ }).click()
  await sleep(800)
  await page.locator('.desk-panel').getByRole('button', { name: '작은 몬스테라' }).click()
  await sleep(700)
  await page.locator('.desk-panel').getByRole('button', { name: '닫기' }).click()
  await sleep(800)
  await page.mouse.click(...at(1033, 275))
  await sleep(1200)
  await shot('8-water')
  await page.mouse.click(...at(1000, 375))
  await sleep(1800)

  // Night: the mood lamp glows.
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.clock = 21 * 60
  })
  await sleep(1500)
  await page.mouse.click(...at(468, 440))
  await sleep(1200)
  await page.mouse.click(...at(468, 440))
  await sleep(1500)
  await shot('9-night')
  await sleep(1000)
})
