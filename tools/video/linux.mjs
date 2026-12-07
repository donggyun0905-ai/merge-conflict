// PR #110: the server admin app (overview, processes, journal, files, terminal) and new shell syntax and commands.
import { record } from './lib.mjs'

await record('linux', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'junior'
    const { mainWorkspace: ws } = await window.__mod('/src/game/workspaces.ts')
    const { serverDiskFull } = await window.__mod('/src/missions/serverDiskFull.ts')
    // The disk-full incident's state: rotated logs fill /var/log and the API is down.
    await serverDiskFull.setup(ws.disk)
    const { restartService, APP_LOG } = await window.__mod('/src/terminal/server.ts')
    const old = await ws.disk.readText(APP_LOG)
    await ws.disk.writeText(
      APP_LOG,
      old +
        '10:14:58 WARN  LogWriter - disk usage 96% on /var/log\n10:15:02 ERROR LogWriter - java.io.IOException: No space left on device\n',
    )
    await restartService(ws.disk)
    ;(await window.__mod('/src/os/windows.ts')).openApp('server')
  })
  await sleep(2500)
  await shot('1-overview')
  const app = page.locator('.srv')

  await page.getByRole('tab', { name: '로그' }).click()
  await sleep(900)
  await app.locator('.seg button', { hasText: '오류만' }).click()
  await sleep(1200)
  await shot('2-logs')

  await page.getByRole('tab', { name: '파일' }).click()
  await sleep(1200)
  await app.locator('.row', { hasText: 'commute-api/' }).click()
  await sleep(1200)
  await app.locator('.row', { hasText: 'app.log.1' }).first().click()
  await sleep(900)
  await shot('3-files')
  // Clear out the rotated logs from the terminal tab in one line.
  await page.getByRole('tab', { name: '터미널' }).click()
  await sleep(600)
  const field = app.locator('.prompt input')
  for (const line of [
    'df -h | grep /var/log',
    'rm /var/log/commute-api/app.log.* && echo "정리 끝"',
    'systemctl restart commute-api && systemctl status commute-api',
    'ps aux --sort=-%cpu | head -n 4',
    'journalctl -u commute-api -p err -n 2',
  ]) {
    await field.pressSequentially(line, { delay: 25 })
    await field.press('Enter')
    await sleep(1100)
  }
  await sleep(800)
  await shot('4-terminal')

  await page.getByRole('tab', { name: '프로세스' }).click()
  await sleep(1500)
  await shot('5-procs')
  await page.getByRole('tab', { name: '개요' }).click()
  await sleep(1800)
  await shot('6-overview-after')
  return {}
})
