// 교육 영상 CLI. See README.md.
import { ensureProxy } from '../voice/engine.mjs'
ensureProxy()
const { build, filmIds, lengthsOf, mix, plan, record, recut, resound, stills } = await import('./engine.mjs')

const [cmd, id, ...rest] = process.argv.slice(2)
const flag = (name, or) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : or)
const report = (all) =>
  all.forEach((r, i) => {
    console.log(`${i ? '  ' : '* '}${r.file} 가장 낮은 줄 ${r.worst} · 평균 ${r.mean.toFixed(2)}`)
    r.lines.filter((l) => l.score < 0.9).forEach((l) => console.log(`    ${l.id} ${l.score}: ${l.heard}`))
  })
const commands = {
  list: async () => filmIds().forEach((f) => console.log(f)),
  async voice() {
    await record(id, { n: Number(flag('--n', 2)), model: flag('--model', 'pro'), onEach: report })
    console.log(lengthsOf(id))
  },
  async recut() {
    await recut(id, { onEach: report })
    console.log(lengthsOf(id))
  },
  async cues() {
    const { q } = await plan(id)
    Object.entries(q).forEach(([k, t]) => console.log(t.toFixed(2).padStart(7), k))
  },
  async still() {
    const times = rest.filter((x) => /^[\d.]+$/.test(x)).map(Number)
    ;(await stills(id, times)).forEach((f) => console.log(f))
  },
  sound: async () => console.log(await mix(id)),
  async resound() {
    const r = await resound(id)
    console.log(`${r.mp4} · ${r.seconds}초 · ${r.mb.toFixed(1)}MB`)
  },
  async build() {
    const r = await build(id, { onProgress: (i, n) => console.log(`${i} / ${n}`) })
    console.log(`${r.mp4} · ${r.seconds}초 · ${r.mb.toFixed(1)}MB`)
  },
}
if (!commands[cmd] || (cmd !== 'list' && !id)) {
  console.log(`node tools/lessons/lesson.mjs <명령> <영상>
  list                  영상 목록
  voice <영상> [--n 2]  대본 전체를 녹음 (GEMINI_API_KEY)
  recut <영상>          녹음은 그대로 두고 줄만 다시 자르기
  resound <영상>        그림은 그대로 두고 소리만 다시 넣기
  cues <영상>           그림이 바뀌는 시각
  still <영상> 12 28.5  그 시각의 그림만 (tools/lessons/out)
  sound <영상>          소리만
  build <영상>          public/lessons 에 mp4 · 자막 · 표지`)
  process.exit(cmd ? 1 : 0)
}
await commands[cmd]()
process.exit()
