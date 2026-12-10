// Scenario (인수 회사 업무 팁): own 제자리 · 창고지기, start the seat job, open "막히면 보기" on
// step 2, then the milk job's step 3. `node tools/video/companyTips.mjs`.
import { record } from './lib.mjs'

await record('company-tips', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.calendar.events.welcome = 1
    store.career.day = 60
    store.companies.owned.jejari = 50
    store.companies.owned.warehouse = 50
    store.view = 'office'
  })
  await sleep(1200)
  await page.mouse.click(640, 340)
  await sleep(2500)
  await page.evaluate(async () => {
    const { openApp } = await window.__mod('/src/os/windows.ts')
    openApp('portal')
  })
  await sleep(1500)
  const card = page.locator('section.hard').filter({ hasText: '인수한 회사 업무' }).first()
  await card.scrollIntoViewIfNeeded()
  await card.getByRole('button', { name: /같은 좌석이 두 번 팔렸다/ }).click()
  await sleep(600)
  await card.getByRole('button', { name: '도전하기' }).click()
  await sleep(2500)
  await card.locator('.steps').scrollIntoViewIfNeeded()
  await shot('1-seat-steps')
  await card.getByRole('button', { name: '막히면 보기' }).nth(1).click()
  await sleep(1000)
  await shot('2-seat-tip')
  await page.evaluate(async () => {
    const { quitHard } = await window.__mod('/src/game/hard.ts')
    quitHard()
  })
  await sleep(600)
  await card.getByRole('button', { name: /유통기한 지난 우유/ }).click()
  await sleep(600)
  await card.getByRole('button', { name: '도전하기' }).click()
  await sleep(2500)
  await card.getByRole('button', { name: '막히면 보기' }).nth(2).click()
  await sleep(1000)
  await card.locator('.steps').scrollIntoViewIfNeeded()
  await shot('3-milk-tip')
})
