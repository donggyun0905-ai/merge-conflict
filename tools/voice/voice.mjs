// CLI for the voice engine. Usage: node tools/voice/voice.mjs <command> …  (see tools/voice/README.md)
import {
  auto,
  drop,
  ensureProxy,
  generate,
  importClips,
  MODELS,
  pick,
  PRICE_PER_M,
  request,
  script,
  status,
  takes,
} from './engine.mjs'

ensureProxy()

const HELP = `성우 음성 도구 (tools/voice/README.md 를 읽어요)

  list [장면…]                 장면과 대사 ([넣음] = 게임에 들어감, 테이크 N = 뽑아 둔 것)
  show <key>                   보낼 연기 지시문 전문
  gen <key…> [--n 2] [--model flash|lite|pro]
                               테이크를 tools/voice/out/<key>/ 에 저장 (받아 적기 점수 같이)
  takes <key>                  뽑아 둔 테이크와 들린 말
  pick <key> <번호|파일>       테이크를 다듬어 public/voice/<key>.mp3 로 넣기
  auto <장면…> [--n 2] [--redo]  아직 없는 대사를 모두 뽑고 가장 잘 들린 테이크를 넣기
  drop <key>                   게임에서 빼기

  다른 곳 (fish.audio, 사람 녹음) 에서 만들 때
  script <장면…>               번호 붙은 대본 tools/voice/out/script.csv (감정 태그 포함)
  import <폴더|zip>            001.mp3 처럼 대본 번호 (또는 key) 로 된 파일을 다듬어 넣기

GUI: node tools/voice/server.mjs  →  http://localhost:5181/`

function options(args) {
  const opts = { n: 2, model: 'flash', redo: false }
  const rest = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--n') opts.n = Number(args[++i])
    else if (a === '--model') opts.model = args[++i]
    else if (a === '--redo') opts.redo = true
    else rest.push(a)
  }
  if (!MODELS[opts.model]) throw new Error(`--model 은 ${Object.keys(MODELS).join(' | ')} 중 하나예요`)
  if (!(opts.n >= 1 && opts.n <= 5)) throw new Error('--n 은 1~5 예요')
  return { opts, rest }
}

const cost = (tokens, model) => `$${((tokens / 1e6) * PRICE_PER_M[model]).toFixed(3)}`

async function main([cmd, ...args]) {
  const { opts, rest } = options(args)
  switch (cmd) {
    case 'list': {
      const { scenes, stale } = await status()
      for (const s of scenes) {
        if (rest.length && !rest.includes(s.id)) continue
        const done = s.lines.filter((l) => l.done).length
        console.log(`\n${s.id}  ${s.title}  (${done}/${s.lines.length})`)
        for (const l of s.lines) {
          const mark = l.done ? '[넣음]' : '      '
          const t = l.takes ? `  테이크 ${l.takes}` : ''
          console.log(`  ${mark} ${l.key}  ${l.name}: ${l.spoken}${t}`)
        }
      }
      if (stale.length)
        console.log(`\n대사가 바뀌어 안 쓰는 음성 ${stale.length}개 (drop 으로 빼요): ${stale.join(', ')}`)
      return
    }
    case 'show': {
      for (const key of rest) {
        const r = await request(key, opts)
        console.log(`# ${key}  (${r.model}, 목소리 ${r.voice})\n`)
        console.log(r.text, '\n')
      }
      return
    }
    case 'gen': {
      if (!rest.length) throw new Error('gen 뒤에 대사 key 를 주세요')
      for (const key of rest) {
        console.log(`${key}: ${opts.n}개 뽑는 중 (${MODELS[opts.model]}) …`)
        const results = await generate(key, {
          ...opts,
          onEach: (r) =>
            console.log(r.error ? `  실패: ${r.error}` : `  ${r.file}  점수 ${r.score ?? '-'}  들린 말: ${r.heard}`),
        })
        const tokens = results.reduce((s, r) => s + (r.tokens ?? 0), 0)
        console.log(`  오디오 토큰 ${tokens} (약 ${cost(tokens, opts.model)})`)
      }
      return
    }
    case 'takes': {
      takes(rest[0]).forEach((t, i) =>
        console.log(`${i + 1}. ${t.file}  점수 ${t.score ?? '-'}  들린 말: ${t.heard ?? '-'}`),
      )
      return
    }
    case 'pick': {
      const [key, which] = rest
      if (!key || !which) throw new Error('pick <key> <번호|파일>')
      const r = pick(key, which)
      console.log(`${r.file} (${(r.ms / 1000).toFixed(1)}초, ${r.kb}KB) ← ${r.from}`)
      return
    }
    case 'auto': {
      if (!rest.length) throw new Error('auto 뒤에 장면 id 를 주세요 (list 로 확인)')
      const r = await auto(rest, opts)
      console.log(
        `\n넣음 ${r.done.length}줄, 다시 필요 ${r.bad.length}줄, 오디오 토큰 ${r.tokens} (약 ${cost(r.tokens, opts.model)})`,
      )
      return
    }
    case 'script': {
      if (!rest.length) throw new Error('script 뒤에 장면 id 를 주세요 (list 로 확인)')
      const r = await script(rest)
      for (const row of r.rows) console.log(`${row.no}  ${row.name}  ${row.text}`)
      console.log(`\n대본: ${r.file}`)
      return
    }
    case 'import': {
      if (!rest[0]) throw new Error('import 뒤에 폴더나 zip 을 주세요')
      const r = await importClips(rest[0])
      for (const d of r.done) console.log(`  넣음  ${d.from} → ${d.file}  ${(d.ms / 1000).toFixed(1)}초`)
      if (r.skipped.length) console.log(`  모르는 파일 (번호 · key 가 안 맞음): ${r.skipped.join(', ')}`)
      console.log(`\n넣음 ${r.done.length}개`)
      return
    }
    case 'drop': {
      for (const key of rest) drop(key)
      return
    }
    default:
      console.log(HELP)
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e.message)
  process.exit(1)
})
