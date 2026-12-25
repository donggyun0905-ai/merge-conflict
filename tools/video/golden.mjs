// 골든 타임 (EVENT=key-leak … for another event than the first): the call, 3-2-1, five problems in the terminal and the answer box, the card at the end.
// EVENT=hell-night · hell-pay · hell-taken is 지옥의 2분 (지옥회사); with FAIL=1 the time runs out after one problem.
// The clock is moved on twice (to 1:02 and 0:16) so the video shows the last minute without waiting for it.
// Playwright films no sound: the game's own music and effects are rendered from what happened and put under it.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { OUT, record } from './lib.mjs'

/** The sound of the run (base64, 16 bit), and where in the video it starts (seconds). */
let sound = null
let start = 0

const event = process.env.EVENT
const hell = !!event?.startsWith('hell-')
const fail = !!process.env.FAIL
const name = (event ? `golden-${event}` : 'golden') + (fail ? '-fail' : '')

await record(name, async ({ page, sleep, shot, startedAt }) => {
  const g = (fn, arg) =>
    page.evaluate(
      async ({ fn, arg }) => {
        const m = await window.__mod('/src/game/golden.ts')
        const { store } = await window.__mod('/src/game/store.ts')
        return new Function('m', 'store', 'arg', `return (${fn})(m, store, arg)`)(m, store, arg)
      },
      { fn: fn.toString(), arg },
    )
  const marks = []
  const t0 = Date.now()
  const mark = (what) => marks.push({ at: (Date.now() - t0) / 1000, what })
  const now = () =>
    g((m) => {
      const n = m.goldenNow.value
      return (
        n &&
        m.golden.phase === 'run' && {
          id: n.item.id,
          ask: n.problem.ask,
          text: n.problem.text,
          hint: n.problem.hint,
          solve: n.problem.solve,
          at: m.golden.at,
        }
      )
    })
  await g((m, store, id) => {
    store.career.rank = 'mid'
    store.flags.dbAccess = true
    store.mastery.level = { linux: 40, git: 40, sql: 40 }
    if (id?.startsWith('hell-')) {
      store.path.id = 'black'
      m.offerHell(id)
    } else m.offerGolden(id || undefined)
  }, event)
  await page.evaluate(async () => {
    const { on } = await window.__mod('/src/game/events.ts')
    const { golden, rushTempo } = await window.__mod('/src/game/goldenState.ts')
    const heard = (window.__heard = { t0: Date.now(), sfx: [{ at: 0, name: 'alarm' }], tempo: [] })
    const at = () => (Date.now() - heard.t0) / 1000
    const add = (name) => heard.sfx.push({ at: at(), name })
    on('golden.solved', () => add('star'))
    on('golden.wrong', () => add('error'))
    on('golden.finished', () => (add('missionDone'), (heard.end = at())))
    let count = 9
    let last = 99
    setInterval(() => {
      if (golden.phase === 'ready' && golden.countdown < count) add('tick')
      if (golden.phase === 'ready') count = golden.countdown
      const left = Math.ceil(golden.left)
      if (golden.phase === 'run' && left < last && left <= 10 && left > 0) add('tick')
      last = left
      const now = rushTempo()
      if (now !== (heard.tempo.at(-1)?.x ?? 1)) heard.tempo.push({ at: at(), x: now })
    }, 50)
  })
  mark('offer')
  await sleep(700)
  await shot('offer')
  await sleep(2600)
  await page.getByRole('button', { name: hell ? '2분이면 됩니다' : '바로 갈게요' }).click()
  mark('ready')
  await sleep(1200)
  await shot('ready')
  await page.waitForFunction(() => document.querySelector('.panel .time'))
  mark('run')
  const log = []
  let last = -1
  for (let i = 0; i < (fail ? 1 : 5); i++) {
    await sleep(1100)
    let p = await now()
    // The check after a command can take a moment on a busy machine.
    for (let k = 0; p && p.at === last && k < 20; k++) {
      await sleep(300)
      p = await now()
    }
    if (!p || p.at === last) break
    last = p.at
    log.push(p)
    await shot(`problem-${p.at + 1}`)
    await page.locator('.xterm-helper-textarea').first().focus()
    // With the answer box the command is run without writing answer.txt, and its answer is typed in.
    const step = p.solve[0].sh ?? `psql -c "${p.solve[0].sql}"`
    const box = !!p.ask && p.at < 2
    await page.keyboard.type(box ? step.replace(/ > answer\.txt$/, '') : step, { delay: 32 })
    await sleep(250)
    await page.keyboard.press('Enter')
    // A problem that shows a line first: its answer is in the second step (echo … > answer.txt).
    const second = p.solve[1]?.sh
    if (second && !box) {
      await sleep(700)
      await page.keyboard.type(second, { delay: 32 })
      await page.keyboard.press('Enter')
    }
    if (box) {
      await sleep(1300)
      const shown = /^echo (.*) > answer\.txt$/.exec(second ?? '')?.[1]
      const answer =
        shown ??
        (await page.evaluate(
          async (cmd) => {
            const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
            const { plainText } = await window.__mod('/src/terminal/io.ts')
            const { createShell } = await window.__mod('/src/terminal/shell.ts')
            let out = ''
            await createShell(
              { write: (s) => (out += s), clear() {} },
              { ...mainWorkspace, cwd: mainWorkspace.cwd, onCommand() {}, afterChange: async () => {} },
            ).run(cmd)
            return plainText(out).trim()
          },
          step.replace(/ > answer\.txt$/, ''),
        ))
      if (p.at === 0) {
        await page.getByLabel('답', { exact: true }).fill('아마 5개?')
        await page.keyboard.press('Enter')
        await sleep(300)
        await shot('wrong')
        await sleep(700)
      }
      await page.getByLabel('답', { exact: true }).fill('')
      await page.getByLabel('답', { exact: true }).pressSequentially(answer, { delay: 60 })
      await page.keyboard.press('Enter')
    }
    await sleep(120)
    await shot(`solved-${p.at + 1}`)
    if (p.at === 1) {
      await g((m) => (m.golden.left = 62))
    }
    if (p.at === 3) {
      await g((m) => (m.golden.left = 16))
      await sleep(2800)
      await shot('last')
    }
  }
  if (fail) {
    await sleep(1500)
    await g((m) => (m.golden.left = 9))
    await sleep(4000)
    await shot('last')
  }
  await page.locator('.card .grade').waitFor()
  await sleep(800)
  mark('result')
  await shot('result')
  await sleep(3200)
  start = (t0 - startedAt) / 1000
  const playedFor = (Date.now() - t0) / 1000
  sound = await page.evaluate(async (seconds) => {
    const { loopedStep, playNote, songChain, songEvents, songStepSeconds } = await window.__mod('/src/audio/songs.ts')
    const { epics } = await window.__mod('/src/audio/epic.ts')
    const { recipes } = await window.__mod('/src/audio/recipes.ts')
    const { soundSettings } = await window.__mod('/src/game/sound.ts')
    const heard = window.__heard
    const rate = 44100
    const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate)
    const bus = (level) => {
      const g = ctx.createGain()
      g.gain.value = level * soundSettings.master
      g.connect(ctx.destination)
      return g
    }
    const music = bus(soundSettings.music)
    const sfx = bus(soundSettings.sfx)
    music.gain.setTargetAtTime(0, heard.end, 0.3)
    const { input } = songChain(ctx, epics.rush, music)
    let t = 0.05
    for (let step = 0; t < heard.end + 1; step++) {
      const x = heard.tempo.filter((c) => c.at <= t).at(-1)?.x ?? 1
      const sec = songStepSeconds(epics.rush) / x
      for (const e of songEvents(epics.rush, loopedStep(epics.rush, step))) playNote({ ctx, out: input, t }, e, sec)
      t += sec
    }
    for (const s of heard.sfx) recipes[s.name]({ ctx, out: sfx, t: s.at + 0.02 })
    const data = (await ctx.startRendering()).getChannelData(0)
    const pcm = new Uint8Array(new Int16Array(data.map((v) => Math.max(-1, Math.min(1, v)) * 32767)).buffer)
    let bin = ''
    for (let i = 0; i < pcm.length; i += 0x8000) bin += String.fromCharCode(...pcm.subarray(i, i + 0x8000))
    return btoa(bin)
  }, playedFor)
  return { log: log.map((p) => p.id), result: await g((m) => ({ ...m.golden.result })), marks }
})

// Cut to the moment of the call and put the sound under it.
if (sound && !process.env.NO_VIDEO) {
  const ffmpeg = process.env.FFMPEG ?? 'ffmpeg'
  const mp4 = path.join(OUT, `${name}.mp4`)
  const silent = path.join(OUT, `${name}-silent.mp4`)
  const pcm = path.join(OUT, `${name}.pcm`)
  fs.renameSync(mp4, silent)
  fs.writeFileSync(pcm, Buffer.from(sound, 'base64'))
  const input = ['-ss', start.toFixed(2), '-i', silent, '-f', 's16le', '-ar', '44100', '-ac', '1', '-i', pcm]
  const coded = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-c:a', 'aac', '-b:a', '160k']
  const loud = ['-af', 'loudnorm=I=-16:TP=-1.5', '-movflags', '+faststart', '-shortest']
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...input, ...coded, ...loud, mp4])
  fs.rmSync(silent)
  fs.rmSync(pcm)
}
