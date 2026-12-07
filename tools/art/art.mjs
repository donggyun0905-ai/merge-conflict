// CLI for the picture engine. Usage: node tools/art/art.mjs <command> …  (see docs/CUTSCENE_PROMPTS.md 1장)
import { candidates, ensureProxy, generate, MODELS, pick, request, SIZES, status } from './engine.mjs'

ensureProxy()

const HELP = `그림 도구 (docs/CUTSCENE_PROMPTS.md 를 읽어요)

  list                         그림 목록 ([넣음] = 게임에 들어감, 후보 N = 뽑아 둔 후보)
  show <id> [--model flash]    보낼 프롬프트와 참고 그림
  gen <id…> [--n 3] [--model pro|flash] [--size 1K|2K|4K]
                               후보를 tools/art/out/<id>/ 에 저장
  candidates <id>              뽑아 둔 후보
  pick <id> <번호|파일>        후보를 webp 로 바꿔 게임 자리에 넣기

GUI: node tools/art/server.mjs  →  http://localhost:5180/`

function options(args) {
  const opts = { n: 3, model: 'pro', size: '2K' }
  const rest = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--n') opts.n = Number(args[++i])
    else if (a === '--model') opts.model = args[++i]
    else if (a === '--size') opts.size = args[++i]
    else rest.push(a)
  }
  if (!MODELS[opts.model]) throw new Error(`--model 은 ${Object.keys(MODELS).join(' | ')} 중 하나예요`)
  if (!SIZES.includes(opts.size)) throw new Error(`--size 는 ${SIZES.join(' | ')} 중 하나예요`)
  if (!(opts.n >= 1 && opts.n <= 8)) throw new Error('--n 은 1~8 이에요')
  return { opts, rest }
}

async function main([cmd, ...args]) {
  const { opts, rest } = options(args)
  switch (cmd) {
    case 'list': {
      let group = ''
      for (const s of status()) {
        if (s.group !== group) console.log(`\n${(group = s.group)}`)
        const mark = s.done ? '[넣음]' : '      '
        const cand = s.candidates ? `  후보 ${s.candidates}` : ''
        console.log(`  ${mark} ${s.id}${s.special ? '  (특별)' : ''}${cand}`)
      }
      return
    }
    case 'show': {
      for (const id of rest) {
        const r = request(id, opts)
        console.log(`# ${id}  (${r.model}, ${r.size}, ${r.aspect})`)
        console.log(
          `참고 그림: ${r.refs.join(', ') || '없음'}${r.missing.length ? `  (없는 시트: ${r.missing.join(', ')})` : ''}\n`,
        )
        console.log(r.text, '\n')
      }
      return
    }
    case 'gen': {
      if (!rest.length) throw new Error('gen 뒤에 그림 id 를 주세요')
      for (const id of rest) {
        console.log(`${id}: ${opts.n}장 뽑는 중 (${MODELS[opts.model]}, ${opts.size}) …`)
        const results = await generate(id, {
          ...opts,
          onEach: (r) => console.log(r.file ? `  저장 tools/art/out/${r.file}` : `  실패 ${r.error}`),
        })
        if (results.every((r) => r.error)) process.exitCode = 1
      }
      return
    }
    case 'candidates': {
      candidates(rest[0]).forEach((c, i) => console.log(`${i + 1}  tools/art/out/${c}`))
      return
    }
    case 'pick': {
      const r = await pick(rest[0], rest[1])
      console.log(`${r.file} 에 넣었어요 (${r.kb}KB, 품질 ${r.quality}, 후보 ${r.from})`)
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
