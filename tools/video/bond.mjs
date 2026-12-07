// Scenario (8-1, 8-2): one person's 인연 scenes 50 → 80 → 100 through the debug path (the real queue),
// then the note the 80 story leaves. `node tools/video/bond.mjs taesik` (default 한결); the 80 guess is
// the right answer, read from the scene data.
import { record } from './lib.mjs'

/** Click through the scene on stage; at a choice, the button with `answer` in it. Shots at given lines. */
async function playThrough(page, sleep, shot, name, answer, shots = [2]) {
  const scene = page.locator('div.scene[role=dialog]')
  await scene.waitFor({ timeout: 15000 })
  await sleep(1200)
  for (let i = 0; i < 40 && (await scene.count()); i++) {
    if (shots.includes(i)) await shot(`${name}-${i}`)
    const choices = scene.locator('.choices button')
    if (await choices.count()) {
      const pick = answer ? choices.filter({ hasText: answer }) : choices.first()
      await sleep(1500)
      await ((await pick.count()) ? pick : choices).first().click()
      await sleep(900)
      continue
    }
    await page.mouse.click(640, 200)
    await sleep(800)
    await page.mouse.click(640, 200)
    await sleep(500)
  }
}

const who = process.argv[2] ?? 'angel'

const raise = (page) =>
  page.evaluate(async (who) => {
    const { nextBondLevel } = await window.__mod('/src/game/debug.ts')
    nextBondLevel(who)
  }, who)

await record(who === 'angel' ? 'bond' : `bond-${who}`, async ({ page, sleep, shot }) => {
  const right = await page.evaluate(async (who) => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { bondStories } = await window.__mod('/src/data/cutscenes/bond.ts')
    store.calendar.events.welcome = 1
    store.view = 'office'
    if (who === 'angel' || who === 'devil') store.affinity[who] = 40
    else store.bond.level[who] = 40
    const quiz = bondStories[who].scenes[80].find((s) => 'choose' in s)
    return quiz.choose.find((c) => c.id === 'right').label
  }, who)
  await raise(page)
  await playThrough(page, sleep, shot, `1-${who}50`, null, [1, 4])
  await raise(page)
  await playThrough(page, sleep, shot, `2-${who}80`, right, [2, 5, 7])
  await raise(page)
  await playThrough(page, sleep, shot, `3-${who}100`, null, [1, 3])
  await sleep(1500)
  return await page.evaluate(async (who) => {
    const { store } = await window.__mod('/src/game/store.ts')
    const { bondOf } = await window.__mod('/src/game/bond.ts')
    return {
      closeness: who === 'angel' || who === 'devil' ? store.affinity[who] : bondOf(who),
      seen: store.bondScenes,
      titles: store.titles,
      desk: store.desk.owned,
      note: store.notes.items[0]?.title,
    }
  }, who)
})
