// PR #109: the source control app (changes, commit graph, branches, git console) and new git commands in the terminal.
import { record } from './lib.mjs'

await record('git', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'junior'
    const { mainWorkspace: ws } = await window.__mod('/src/game/workspaces.ts')
    const { createShell } = await window.__mod('/src/terminal/shell.ts')
    const { REPO_DIR } = await window.__mod('/src/terminal/fs.ts')
    const sh = createShell({ write() {}, clear() {} }, ws)
    const back = ws.cwd
    ws.cwd = REPO_DIR
    const file = (p, t) => ws.disk.writeText(`${REPO_DIR}/${p}`, t)
    // A feature branch with two commits, a hotfix on main, so the graph has two lanes.
    await sh.run('git switch -c feat/alert')
    await file(
      'src/Alert.java',
      'public class Alert {\n  static String of(int pm10) {\n    return pm10 > 80 ? "마스크" : "";\n  }\n}\n',
    )
    await sh.run('git add .')
    await sh.run('git commit -m "feat: 미세먼지 알림 문구"')
    await file('README.md', '# 맑은 출근길\n\n출근길 미세먼지 알림 앱\n')
    await sh.run('git add .')
    await sh.run('git commit -m "docs: README"')
    await sh.run('git switch main')
    await sh.run('git switch -c fix/grade')
    ws.cwd = back
  })
  // An edit waiting to be committed.
  await page.evaluate(async () => {
    const { mainWorkspace: ws } = await window.__mod('/src/game/workspaces.ts')
    const { REPO_DIR } = await window.__mod('/src/terminal/fs.ts')
    const path = `${REPO_DIR}/src/DustGrade.java`
    const text = await ws.disk.readText(path)
    await ws.disk.writeText(path, text.replace('if (pm10 <= 80) return "보통"', 'if (pm10 <= 150) return "보통"'))
    await ws.disk.writeText(`${REPO_DIR}/NOTES.md`, '- 등급 경계값은 환경부 기준\n')
    ;(await window.__mod('/src/os/windows.ts')).openApp('git')
  })
  await sleep(2500)
  await shot('0-open')
  const app = page.locator('.git')
  await app.locator('.group li .name').first().click()
  await sleep(1200)
  await shot('1-changes')
  await app.locator('button', { hasText: '모두 올리기' }).click()
  await sleep(900)
  await app.locator('.commit textarea').pressSequentially('fix: 미세먼지 등급 경계값 조정', { delay: 30 })
  await sleep(400)
  await app.locator('.commit button.primary').click()
  await sleep(1500)
  await shot('2-committed')

  await page.getByRole('tab', { name: '기록' }).click()
  await sleep(1200)
  await app.locator('.rows li button').nth(1).click()
  await sleep(1200)
  await shot('3-history')

  await page.getByRole('tab', { name: '브랜치' }).click()
  await sleep(1000)
  await shot('4-branches')
  await app.locator('.branches li', { hasText: 'feat/alert' }).locator('button', { hasText: '이동' }).click()
  await sleep(900)
  await app.locator('.branches li', { hasText: 'fix/grade' }).locator('button', { hasText: '합치기' }).click()
  await sleep(1500)
  await page.getByRole('tab', { name: '기록' }).click()
  await sleep(1500)
  await shot('5-merged-graph')

  await page.getByRole('tab', { name: 'git 콘솔' }).click()
  await sleep(700)
  const field = app.locator('.prompt input')
  for (const line of ['git log --oneline --graph --all', 'git reflog -n 4', 'git blame README.md']) {
    await field.pressSequentially(line, { delay: 30 })
    await field.press('Enter')
    await sleep(1100)
  }
  await sleep(1000)
  await shot('6-console')
  return {}
})
