// What fills the later days of 지옥회사: a case of its own, 도하빈's code, a 갈림길 and 영혼 내기.
import { record } from './lib.mjs'

await record('hell-late', async ({ page, sleep, shot }) => {
  const g = (fn, arg) =>
    page.evaluate(
      async ({ fn, arg }) => {
        const mods = {
          side: await window.__mod('/src/game/side.ts'),
          teach: await window.__mod('/src/game/teach.ts'),
          golden: await window.__mod('/src/game/golden.ts'),
          ways: await window.__mod('/src/data/ways.ts'),
          discipline: await window.__mod('/src/game/discipline.ts'),
          os: await window.__mod('/src/os/windows.ts'),
          scene: await window.__mod('/src/game/scene.ts'),
          ws: (await window.__mod('/src/game/workspaces.ts')).mainWorkspace,
          ...(await window.__mod('/src/game/store.ts')),
        }
        return new Function('m', 'arg', `return (${fn})(m, arg)`)(mods, arg)
      },
      { fn: fn.toString(), arg },
    )
  const front = (at) => g((m, at) => void Object.assign(m.os.desktop.windows.at(-1), at), at)
  await g(async (m) => {
    m.store.path.id = 'black'
    m.store.career.rank = 'senior'
    m.store.flags.dbAccess = true
    m.store.lastIncidentDay = m.store.career.day
    m.store.side.closed = ['hell-overtime', 'hell-not-me', 'hell-scores'].map((id) => ({ id, day: 9, clean: true }))
    m.os.desktop.windows.length = 0
    await m.side.startCase(m.ws)
    m.os.openApp('case')
  })
  await front({ x: 90, y: 10 })
  await sleep(4500)
  await shot('case')
  for (let i = 0; i < 4; i++) {
    if (i) await g((m) => m.side.sideMorning(m.store.career.day, m.ws))
    await sleep(1600)
    await page.locator('.trail form input').fill(await g((m) => String(m.side.clueNow.value.clue.answer)))
    await sleep(500)
    await page.getByRole('button', { name: '적기' }).click()
    await sleep(2200)
  }
  const right = await g((m) => m.side.sideWorld.value.suspects.findIndex((s) => !s.no))
  await page.locator('.name label').nth(right).scrollIntoViewIfNeeded()
  await page.locator('.name label').nth(right).click()
  await sleep(1500)
  await shot('cause')
  await page.getByRole('button', { name: '이것이 원인이에요' }).click()
  await sleep(4500)

  // 도하빈
  await g(async (m) => {
    m.os.desktop.windows.length = 0
    for (const id of ['hell-left-where', 'hell-pipefail', 'hell-avg-avg', 'hell-kafka-key', 'hell-latest'])
      m.store.teach.taught[id] = { score: 90, again: 1, alone: true }
    await m.teach.startLesson(m.ws)
    m.os.openApp('teach')
  })
  await front({ x: 150, y: 20 })
  await sleep(5000)
  await shot('teach')
  await g((m) => void m.teach.pointAt(m.teach.lesson.value.bad))
  await sleep(3000)
  await g((m) => void (m.os.desktop.windows.length = 0))

  // 갈림길
  await g((m) => {
    m.store.discipline.queue.length = 0
    m.store.discipline.queue.push({ type: 'cut', id: m.ways.forkScene('hell-overtime') })
    void m.discipline.playNextCall()
  })
  await sleep(1500)
  for (let i = 0; i < 20; i++) {
    const choices = page.locator('.choices button, .choice')
    if (await choices.count()) {
      await sleep(3000)
      await shot('fork')
      await choices.nth(1).click()
      await sleep(1200)
      continue
    }
    if (!(await g((m) => !!m.scene.stage.scene))) break
    await sleep(3200)
    await page.keyboard.press('Enter')
    await sleep(300)
  }

  // 영혼 내기
  await g((m) => {
    m.store.duels.count = 2
    m.golden.offerFriend()
  })
  await sleep(4500)
  await shot('bet')
  await page.getByRole('button', { name: '좋아요, 해요' }).click()
  await page.waitForFunction(() => document.querySelector('.panel .time'))
  await sleep(3500)
  await shot('race')
  await g((m) => m.golden.passSeconds(1000))
  await sleep(4000)
  await shot('lost')
})
