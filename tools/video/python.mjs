// PR #108: the Python app (notebook cells, variables, python3 prompt on the same kernel) and pytest in the terminal.
import { record } from './lib.mjs'

await record('python', async ({ page, sleep, shot }) => {
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'mid'
    const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
    const disk = mainWorkspace.disk
    const home = '/home/intern'
    await disk.mkdirp(`${home}/calc`)
    await disk.writeText(`${home}/calc/calc.py`, 'def add(a, b):\n    return a + b\n')
    await disk.writeText(
      `${home}/calc/test_calc.py`,
      'import pytest\nfrom calc import add\n\ndef test_add():\n    assert add(1, 2) == 3\n\n@pytest.mark.parametrize("a,b,want", [(1, 1, 2), (2, 2, 5)])\ndef test_many(a, b, want):\n    assert add(a, b) == want\n',
    )
    ;(await window.__mod('/src/os/windows.ts')).openApp('python')
  })
  await sleep(2500)
  const nb = page.locator('.nb')
  await nb.locator('button', { hasText: '모두 실행' }).click()
  await nb.locator('.cell').nth(2).locator('.result').waitFor({ timeout: 90000 })
  await sleep(1500)
  await shot('1-notebook')
  const last = nb.locator('.cell').nth(2).locator('textarea')
  await last.click()
  await page.keyboard.press('Shift+Enter')
  await sleep(600)
  await page.keyboard.type('top = by_category.most_common(1)[0]\nf"{top[0]}: {top[1]:,}원"', { delay: 25 })
  await page.keyboard.press('Shift+Enter')
  await sleep(1800)
  await shot('2-new-cell')
  await page.getByRole('tab', { name: 'python3' }).click()
  await sleep(700)
  const field = page.locator('.repl input')
  for (const line of ['len(paid)', 'for k, v in by_category.most_common(2):', '    print(k, v)', '']) {
    await field.pressSequentially(line, { delay: 35 })
    await field.press('Enter')
    await sleep(700)
  }
  await sleep(1200)
  await shot('3-repl')
  // pytest in the terminal
  await page.evaluate(async () => (await window.__mod('/src/os/windows.ts')).openApp('terminal'))
  await sleep(1200)
  await page.keyboard.type('cd calc', { delay: 30 })
  await page.keyboard.press('Enter')
  await sleep(400)
  await page.keyboard.type('pytest', { delay: 60 })
  await page.keyboard.press('Enter')
  await sleep(3500)
  await shot('4-pytest')
  return {}
})
