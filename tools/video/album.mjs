// Scenario (8-0): a cutscene through the queue on the rooftop backdrop, a whole-picture step,
// then the gallery's album tab and a replay from it.
import { record } from './lib.mjs'

/** Click through the lines of the scene on stage, a shot at line `at`. */
async function clickThrough(page, sleep, shot, name, at = 2) {
  const scene = page.locator('div.scene[role=dialog]')
  for (let i = 0; i < 30 && (await scene.count()); i++) {
    if (i === at) await shot(name)
    // The first click finishes the typing, the second moves on.
    await page.mouse.click(640, 200)
    await sleep(900)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

await record('album', async ({ page, sleep, shot }) => {
  // 1. The demo cutscene through the queue (it waits for a quiet moment, like every cutscene).
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.calendar.events.welcome = 1
    store.view = 'office'
    store.discipline.queue.push({ type: 'cut', id: 'demo-rooftop' })
  })
  await page.locator('div.scene[role=dialog]').waitFor({ timeout: 15000 })
  await sleep(1500)
  await clickThrough(page, sleep, shot, '1-rooftop')

  // 2. A whole picture over the stage (an `art` step).
  await page.evaluate(async () => {
    const { playScene } = await window.__mod('/src/game/scene.ts')
    void playScene({
      id: 'video-art',
      title: '사내 대회 1등',
      steps: [
        { place: 'meetingRoom' },
        { enter: 'angel', at: 'center', mood: 'smile' },
        { say: 'angel', text: '결과 나왔어요. 다들 이리 와 봐요.' },
        { art: 'contest-win', caption: '사내 대회 1등' },
        { say: 'angel', text: '우리 팀이 1등이에요!', mood: 'smile' },
      ],
    })
  })
  await sleep(1500)
  await shot('2-meeting-room')
  await clickThrough(page, sleep, shot, '3-art', 1)

  // 3. The album in the gallery: the demo stays there; a click plays it again.
  await page.evaluate(async () => (await window.__mod('/src/game/save.ts')).backToTitle())
  const title = page.locator('.title-screen')
  await title.waitFor()
  await sleep(2500)
  await title.getByRole('button', { name: '갤러리' }).click()
  await sleep(800)
  await page.getByRole('tab', { name: /앨범/ }).click()
  await sleep(1500)
  await shot('4-album')
  await page.getByRole('button', { name: '옥상에서 잠깐 다시 보기' }).click()
  await sleep(1800)
  await shot('5-replay')
  await clickThrough(page, sleep, shot, '6-replay-line', 1)
  await sleep(1000)
  return { album: await page.locator('.cells').first().innerText() }
})
