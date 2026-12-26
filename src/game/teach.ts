import { staffById } from '../data/staff'
import { computed } from 'vue'
import { balance } from '../config/balance'
import { Rand, hashSeed } from '../data/daily/rand'
import { ranks } from '../data/ranks'
import { lessonById, hellLessons, lessons } from '../data/teach'
import type { Card, Lesson } from '../data/teach'
import { examDb, tryQuery } from '../sql/db'
import type { Db } from '../sql/db'
import { HOME } from '../terminal/fs'
import { color, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { addBond } from './bond'
import { adjustCondition } from './condition'
import { emit, on } from './events'
import { addMastery } from './mastery'
import { onPath } from './path'
import { note, say, store } from './store'
import { earn, won } from './wallet'

/**
 * 인턴 가르치기 (멘토링, data/teach): 이서준 brings code that goes wrong. Find the line, put the file
 * right, explain why. How well that went decides how he does alone some days later; what he gets right
 * alone makes him grow, and a grown intern takes small jobs off your hands on Mondays.
 * The 멘토링 app and the `teach` command are the same thing.
 */
const T = balance.teach
export const TEACH_DIR = `${HOME}/teach`

export const lesson = computed<Lesson | null>(() => lessonById[store.teach.id] ?? null)
export const fileOf = (l: Lesson) => `${TEACH_DIR}/${l.file}`

const seedOf = (what: string) => hashSeed(`${store.daily.salt}:teach:${what}`)
/** The sentences to choose from, in an order of this save's own. */
export const cardsOf = (l: Lesson): Card[] => new Rand(seedOf(l.id)).shuffle(l.cards)

// ── How far he has come ──

const inHell = () => onPath('black')
/** The lessons of the company the player is at: 이서준's, or 도하빈's (his horns shrink as he learns). */
export const lessonsHere = () => (inHell() ? hellLessons : lessons)
export const growthName = computed(
  () =>
    (inHell()
      ? ['뿔이 자라는 신입', '뿔이 멈춘 신입', '뿔이 작아진 신입', '사람으로 돌아온 신입']
      : ['처음 배우는 인턴', '혼자 고쳐 보는 인턴', '믿고 맡기는 인턴', '사수가 될 인턴'])[growLevel.value]!,
)
const growAt = computed(() => (inHell() ? [0, 2, 5, 9] : [0, 3, 8, 15]))
/** "서준": how he is called in `teach` and the app. */
export const pupil = () => staffById.seojun.name.slice(1)
export const aloneCount = computed(() => Object.values(store.teach.taught).filter((t) => t.alone).length)
export const growLevel = computed(() => growAt.value.filter((n) => aloneCount.value >= n).length - 1)
/** How many more he has to get right alone to grow, null at the end. */
export const toGrow = computed(() => {
  const next = growAt.value[growLevel.value + 1]
  return next === undefined ? null : next - aloneCount.value
})

// ── What he tries alone ──

export interface Try {
  lesson: Lesson
  code: string
  good: boolean
}
/** Something he wrote alone, waiting to be looked at. */
export const tryNow = computed<Try | null>(() => {
  for (const l of lessonsHere()) {
    const t = store.teach.taught[l.id]
    if (!t || t.alone || t.again > store.career.day) continue
    // The better he understood, the likelier it is right; never certain, so the code has to be read.
    const good = new Rand(seedOf(`${l.id}:${t.again}`)).next() < t.score / 125
    return { lesson: l, code: good ? l.again.good : l.again.bad, good }
  }
  return null
})

/** Say whether his own code is right. Returns whether you judged it well. */
export function judge(saysGood: boolean): boolean {
  const t = tryNow.value
  if (!t) return false
  const mine = store.teach.taught[t.lesson.id]!
  const before = growLevel.value
  if (saysGood !== t.good) {
    mine.again = store.career.day + T.againDays
    emit('teach.wrong', {})
    say(
      'seojun',
      t.good
        ? `어… 다시 찾아봤는데 이게 맞는 것 같아요. ${t.lesson.again.because} 저는 그걸 피해서 쓴 거였어요!`
        : `돌려 봤다가 큰일 날 뻔했어요ㅠㅠ ${t.lesson.again.because} 며칠 뒤에 다시 해 볼게요!`,
    )
    return false
  }
  mine.alone = true
  addMastery(t.lesson.stack, T.mastery / 2)
  addBond('seojun', T.bond)
  say(
    'seojun',
    t.good ? '아싸!! 이제 이건 혼자 할 수 있어요!' : `아 맞다!! ${t.lesson.again.because} 이제 진짜 안 까먹어요!`,
  )
  if (growLevel.value > before) {
    note(
      'seojun',
      inHell() ? `도하빈의 뿔이 조금 작아졌어요 · ${growthName.value}` : `이서준 인턴이 자랐어요 · ${growthName.value}`,
    )
    emit('teach.grown', { level: growLevel.value })
  }
  return true
}

// ── A lesson ──

export const nextLesson = () => lessonsHere().find((l) => !store.teach.taught[l.id]) ?? null

export async function startLesson(ws: Workspace) {
  const l = nextLesson()
  if (!l || store.teach.id) return
  Object.assign(store.teach, { id: l.id, stage: 'find', lost: 0, shown: false })
  say('seojun', `${l.ask}\n(멘토링에서 코드를 같이 볼 수 있어요)`)
  await layLesson(ws, true)
}

/** His file on the work PC (`fresh`: as he wrote it). */
export async function layLesson(ws: Workspace, fresh = false) {
  const l = lesson.value
  if (!l || (!fresh && (await ws.disk.exists(fileOf(l))))) return
  await ws.disk.mkdirp(TEACH_DIR)
  await ws.disk.writeText(fileOf(l), l.code.join('\n') + '\n')
}

function slip(points: number) {
  store.teach.lost += points
  emit('teach.wrong', {})
}

/** Point at the wrong line (from 0). */
export function pointAt(line: number): boolean {
  const l = lesson.value
  if (!l || store.teach.stage !== 'find') return false
  if (line !== l.bad) {
    slip(10)
    return false
  }
  store.teach.stage = 'fix'
  return true
}

const values = (rows: Record<string, unknown>[]) =>
  JSON.stringify(
    rows.map((r) =>
      Object.values(r).map((v) => {
        const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
        return typeof n === 'number' && !Number.isNaN(n) ? Math.round(n * 1000) / 1000 : v
      }),
    ),
  )

/** Does this file do what he wanted? SQL runs next to the right one; the rest is read. */
export async function worksNow(l: Lesson, text: string, db: Db = examDb): Promise<{ ok: boolean; error: string }> {
  if (!('sql' in l.check)) {
    const { must, not = [] } = l.check
    // A comment is not code: `# git add .` must not count.
    const code = text.replace(/\r/g, '').replace(/^\s*#.*$/gm, '')
    return { ok: must.every((r) => r.test(code)) && !not.some((r) => r.test(code)), error: '' }
  }
  const { setup, probe = '' } = l.check.sql
  const run = (sql: string) => tryQuery(db, `${setup}\n${sql.trim().replace(/;*$/, ';')}\n${probe}`)
  const right = await run(fixedText(l))
  const mine = await run(text)
  if (mine.error) return { ok: false, error: mine.error }
  return { ok: !!mine.result && values(mine.result.rows) === values(right.result!.rows), error: '' }
}

export const fixedText = (l: Lesson) => l.code.map((line, i) => (i === l.bad ? l.fixed : line)).join('\n')

/** Look at his file as it is now. */
export async function checkFix(ws: Workspace): Promise<{ ok: boolean; error: string }> {
  const l = lesson.value
  if (!l || store.teach.stage !== 'fix') return { ok: false, error: '' }
  await layLesson(ws)
  const r = await worksNow(l, await ws.disk.readText(fileOf(l)))
  if (r.ok) store.teach.stage = 'why'
  else slip(8)
  return r
}

/** See the line put right (costs understanding once). */
export function showFix() {
  if (store.teach.stage !== 'fix' || store.teach.shown) return
  store.teach.shown = true
  store.teach.lost += 25
}

export interface Told {
  score: number
  understood: boolean
  /** What he says back to the sentences that do not explain it, and the ones left out. */
  back: string[]
  left: string[]
}
/** Explain with these sentences (places in cardsOf). The lesson ends here. */
export function explain(picked: number[]): Told | null {
  const l = lesson.value
  if (!l || store.teach.stage !== 'why' || !picked.length) return null
  const all = cardsOf(l)
  const chosen = all.filter((_, i) => picked.includes(i))
  const back = chosen.filter((c) => !c.ok).map((c) => c.back!)
  const left = all.filter((c) => c.ok && !chosen.includes(c)).map((c) => c.text)
  const score = Math.max(10, 100 - Math.min(50, store.teach.lost) - 15 * (back.length + left.length))
  const understood = score >= T.understood
  const { day } = store.career
  store.teach.taught[l.id] = { score, again: day + T.againDays, alone: false }
  Object.assign(store.teach, { id: '', stage: 'find', lost: 0, shown: false, lastDay: day })
  const cash = Math.round((T.cash * score) / 100 / 1000) * 1000
  earn(cash, `멘토링 · ${l.title}`)
  addMastery(l.stack, T.mastery)
  addBond('seojun', T.bond)
  for (const b of back) say('seojun', b)
  say(
    'seojun',
    understood
      ? '헐 완전 이해됐어요!! 며칠 뒤에 혼자 해 보고 보여 드릴게요!'
      : '음… 반쯤 알 것 같아요. 며칠 뒤에 혼자 해 볼게요ㅠㅠ',
  )
  note('seojun', `멘토링 · ${l.title} · 이해한 정도 ${score} · +${won(cash)}`)
  emit('teach.done', { id: l.id, title: l.title, score })
  return { score, understood, back, left }
}

// ── Mornings ──

const helped = [
  '',
  '회의실 예약이랑 회의록은 제가 해 뒀어요!',
  '밤새 온 알림 중에 별것 아닌 거 걸러 놨어요. 근거도 적어 뒀어요!',
  '문의 온 것 중에 제가 답할 수 있는 건 다 답했어요. 헷갈리는 두 개만 남겨 뒀어요!',
]

const hellHelped = [
  '',
  '어제 새벽 알림은 제가 봤어요. 별것 아니라서 안 깨웠어요. 뿔이 하나도 안 아파요!',
  '실장님이 시키신 표 옮기기, 제가 해 뒀어요. 아침 드시고 오세요. 거울 보니까 뿔이 작아졌어요!',
  '밤새 온 것 중에 제가 끝낼 수 있는 건 다 끝냈어요. 오늘은 막차 말고 해 지기 전에 가요, 우리.',
]

export async function teachMorning(day: number, ws: Workspace) {
  if (onPath('founder')) return
  if (ranks.findIndex((r) => r.id === store.career.rank) < ranks.findIndex((r) => r.id === 'mid')) return
  if (growLevel.value > 0 && day % 5 === 1) {
    adjustCondition(growLevel.value * T.help)
    say(
      'seojun',
      inHell() ? hellHelped[growLevel.value]! : `동기님 커피 드시고 천천히 오세요. ${helped[growLevel.value]}`,
    )
  }
  if (store.teach.id) return layLesson(ws)
  if (tryNow.value) return say('seojun', `${tryNow.value.lesson.again.ask}\n(멘토링에 올려 뒀어요)`)
  if (day - store.teach.lastDay >= (inHell() ? T.hellEveryDays : T.everyDays)) await startLesson(ws)
}

export function installTeachRules(ws: () => Workspace) {
  on('day.started', ({ day }) => void teachMorning(day, ws()))
}

// ── teach ──

const HELP = `사용법: teach [명령]
  teach             후배가 가져온 코드와 지금 할 일
  teach line <번호> 틀린 줄 짚기
  teach check       ~/teach 의 파일을 고친 뒤 확인하기
  teach hint        힌트 보기
  teach why <번호…> 까닭을 설명할 문장 고르기 (예: teach why 1 3 4)
  teach ok | no     혼자 해 온 코드가 맞는지 말해 주기`

/** `teach` in the work terminal. False on a wrong command or answer. */
export async function runTeach(ws: Workspace, args: string[], io: TermIO): Promise<boolean> {
  const [sub, ...rest] = args
  const l = lesson.value
  const alone = tryNow.value
  const out = (text: string, ok = false) => {
    println(io, text)
    return ok
  }
  if (sub === 'help' || sub === '--help' || sub === '-h') return out(HELP, true)
  if (sub === 'ok' || sub === 'no') {
    if (!alone) return out('teach: 지금 봐 줄 코드가 없어요')
    return judge(sub === 'ok') ? out('잘 봐 줬어요.', true) : out(`다시 봐요. ${alone.lesson.again.because}`)
  }
  if (!l) {
    if (sub) return out('teach: 지금 가르칠 것이 없어요')
    if (alone)
      return out(`${pupil()}: ${alone.lesson.again.ask}\n\n${alone.code}\n\n맞으면 teach ok, 틀렸으면 teach no`, true)
    return out(`지금 가르칠 것이 없어요. ${growthName.value}, 혼자 해낸 것 ${aloneCount.value}개.`, true)
  }
  const { stage } = store.teach
  switch (sub) {
    case undefined:
      if (stage === 'why') {
        println(io, `${pupil()}: ${l.why}\n`)
        cardsOf(l).forEach((c, i) => println(io, `  ${i + 1}. ${c.text}`))
        return out('\n설명이 되는 문장을 모두 고르세요: teach why 1 3 …', true)
      }
      println(io, `${pupil()}: ${l.ask}\n`)
      l.code.forEach((line, i) => println(io, `${color.dim(String(i + 1).padStart(3))}  ${line}`))
      return out(
        stage === 'find' ? '\n틀린 줄은 어디일까요? teach line 번호' : `\n~/teach/${l.file} 을 고친 뒤 teach check`,
        true,
      )
    case 'hint':
      return out(l.hint, true)
    case 'line':
      if (stage !== 'find') return out('teach: 줄은 이미 찾았어요. 이제 고쳐 봐요')
      return pointAt(Number(rest[0]) - 1)
        ? out(`맞아요, 그 줄이에요. ~/teach/${l.file} 을 고친 뒤 teach check`, true)
        : out('그 줄은 괜찮아요. 다시 읽어 봐요.')
    case 'check': {
      if (stage !== 'fix') return out(stage === 'find' ? 'teach: 틀린 줄부터 짚어 봐요' : 'teach: 이미 고쳤어요')
      const r = await checkFix(ws)
      return r.ok
        ? out(`고쳤어요!\n${pupil()}: ${l.why}\n(teach 로 문장 보기)`, true)
        : out(r.error || '아직 원하는 대로 되지 않아요.')
    }
    case 'why': {
      if (stage !== 'why') return out('teach: 먼저 코드를 고쳐 봐요')
      const told = explain(rest.map((n) => Number(n) - 1))
      if (!told) return out('teach: 문장 번호를 적어 주세요 (예: teach why 1 3 4)')
      told.back.forEach((b) => println(io, `${pupil()}: ${b}`))
      told.left.forEach((t) => println(io, `빠뜨린 말: ${t}`))
      return out(`이해한 정도 ${told.score}`, true)
    }
    default:
      return out(`teach: 모르는 명령이에요: ${sub}\n${HELP}`)
  }
}
