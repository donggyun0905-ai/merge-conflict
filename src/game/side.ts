import { computed } from 'vue'
import { balance } from '../config/balance'
import { ANSWER, answerIs } from '../data/daily/types'
import type { DailyCtx } from '../data/daily/types'
import { Rand, hashSeed } from '../data/daily/rand'
import { dropDailyTables } from '../data/daily/sql'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { hellCases, sideCaseById, sideCases } from '../data/side'
import type { CaseWorld, Clue } from '../data/side'
import { staffById } from '../data/staff'
import { HOME } from '../terminal/fs'
import { color, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { addBond } from './bond'
import { layAll, queueDaily, removeTree } from './daily'
import { emit, on } from './events'
import { addMastery } from './mastery'
import { createNote, updateNote } from './notes'
import { onPath } from './path'
import { adjustAffinity, note, say, store } from './store'
import { earn, won } from './wallet'

/**
 * 사건 수첩 (서브 미션, data/side): one case at a time beside the day's job. Each morning opens the
 * next clue once the one before is found; nothing is lost by leaving a clue for later. After the last
 * clue the player names the cause. The 사건 수첩 app and the `case` command are the same thing.
 */
const S = balance.side
export const CASE_DIR = `${HOME}/case`

const made = new Map<string, CaseWorld>()
export function worldOf(id: string, seed: number): CaseWorld {
  const key = `${id}:${seed}`
  let w = made.get(key)
  if (!w) {
    w = sideCaseById[id]!.make(new Rand(seed))
    made.set(key, w)
  }
  return w
}

export const clueDir = (at: number) => `${CASE_DIR}/clue-${at + 1}`
export const sideCase = computed(() => sideCaseById[store.side.id] ?? null)
export const sideWorld = computed(() => (sideCase.value ? worldOf(store.side.id, store.side.seed) : null))
/** The clue being looked for now: null while waiting for the next morning, or when all are found. */
export const clueNow = computed<{ at: number; clue: Clue; dir: string } | null>(() => {
  const { opened, solved } = store.side
  const clue = sideWorld.value?.clues[solved]
  return clue && opened > solved ? { at: solved, clue, dir: clueDir(solved) } : null
})
/** Every clue is found: time to name the cause. */
export const readyToName = computed(() => !!sideWorld.value && store.side.solved >= sideWorld.value.clues.length)

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)
const hell = () => onPath('black')
/** The cases of the company the player is at. */
export const casesHere = () => (hell() ? hellCases : sideCases)

export function nextCase() {
  const closed = new Set(store.side.closed.map((c) => c.id))
  return casesHere().find((c) => !closed.has(c.id) && rankIndex(store.career.rank) >= rankIndex(c.rank)) ?? null
}

/** Take the next case: its first clue opens at once. */
export function startCase(ws: Workspace): Promise<void> {
  const c = nextCase()
  if (!c || store.side.id) return Promise.resolve()
  Object.assign(store.side, {
    id: c.id,
    seed: hashSeed(`${store.daily.salt}:case:${c.id}`),
    opened: 0,
    solved: 0,
    wrong: [],
  })
  // Whatever an earlier case left behind (a day taken back) must not pass for this one's.
  void clearCase(ws)
  say(c.from, `${c.intro}\n(사건 수첩에 적어 뒀어요: ${c.title}. 하루에 단서 하나씩, 미뤄도 사라지지 않아요.)`)
  return openClue(ws)
}

const clearCase = (ws: Workspace) =>
  queueDaily(async () => {
    await removeTree(ws.disk, CASE_DIR)
    await dropDailyTables(ws.db, 'case')
  })

function openClue(ws: Workspace): Promise<void> {
  const c = sideCase.value
  const clue = sideWorld.value?.clues[store.side.solved]
  if (!c || !clue || store.side.opened > store.side.solved) return Promise.resolve()
  store.side.opened = store.side.solved + 1
  say(c.from, `단서 ${store.side.opened} · ${clue.title}\n${clue.say}`)
  return layClue(ws)
}

/** Put the clue in hand on the work PC, unless it is there already. */
export function layClue(ws: Workspace): Promise<void> {
  const now = clueNow.value
  if (!now) return Promise.resolve()
  return queueDaily(async () => {
    if (await ws.disk.exists(now.dir)) return
    await layAll(ws, now.dir, now.clue)
  })
}

let checking = false
/** After every command at work, and after the answer box. */
export async function checkSide(ws: Workspace): Promise<boolean> {
  const now = clueNow.value
  if (!now || checking) return false
  checking = true
  const ctx: DailyCtx = { ws, dir: now.dir }
  const ok = await answerIs(ctx, now.clue.answer).catch(() => false)
  checking = false
  if (!ok || clueNow.value?.clue !== now.clue) return false
  found(now.clue)
  return true
}

function found(clue: Clue) {
  const c = sideCase.value!
  store.side.solved++
  addMastery(clue.stack, S.clueMastery)
  earn(S.clueCash, `사건 수첩 · ${clue.title}`)
  note(c.from, `단서 ${store.side.solved} 을 찾았어요 · ${clue.title} · +${won(S.clueCash)}`)
  say(
    c.from,
    readyToName.value
      ? '이제 단서가 다 모였네요. 수첩을 처음부터 훑어보고, 원인이 무엇인지 짚어 주세요.'
      : '수첩에 적어 뒀어요. 다음 단서는 내일 가져올게요.',
  )
  emit('side.clue', { id: c.id, title: clue.title })
}

/** The answer box: the same answer.txt the terminal would write. */
export async function answerSide(ws: Workspace, text: string): Promise<boolean> {
  const now = clueNow.value
  if (!now || !text.trim()) return false
  await layClue(ws)
  await ws.disk.writeText(`${now.dir}/${ANSWER}`, `${text.trim()}\n`)
  return checkSide(ws)
}

/** Name the cause (index in the case's list). A wrong one says why not, and may be tried again. */
export async function accuse(ws: Workspace, at: number): Promise<boolean> {
  const c = sideCase.value
  const s = sideWorld.value?.suspects[at]
  if (!c || !s || !readyToName.value || store.side.wrong.includes(at)) return false
  if (s.no) {
    store.side.wrong.push(at)
    emit('side.wrong', { id: c.id })
    if (hell()) adjustAffinity('devil', -S.hell.wrong)
    return false
  }
  const clean = !store.side.wrong.length
  const pay = hell() ? S.hell : S
  const cash = clean ? pay.solvedCash : pay.laterCash
  const { clues } = sideWorld.value!
  store.side.closed.push({ id: c.id, day: store.career.day, clean })
  Object.assign(store.side, { id: '', opened: 0, solved: 0, wrong: [] })
  earn(cash, `사건 해결 · ${c.title}`)
  addBond(c.from, S.bond)
  say(c.from, hell() ? c.truth : `맞아요. ${c.truth}\n고마워요. 혼자였으면 아직도 헤맸을 거예요.`)
  note(c.from, `사건 해결 · ${c.title} · +${won(cash)}`)
  const n = createNote('blank')
  if (typeof n !== 'string')
    updateNote(n.id, {
      title: `사건: ${c.title}`,
      body: [
        '## 찾은 단서',
        '',
        ...clues.map((x, i) => `${i + 1}. ${x.found} (${x.hint})`),
        '',
        '## 원인',
        '',
        c.truth,
        '',
        `- 앞으로 지킬 것: ${c.habit}`,
        `- 해결한 날: Day ${store.career.day}`,
        '',
        '#사건수첩',
      ].join('\n'),
    })
  emit('side.closed', { id: c.id, title: c.title })
  await clearCase(ws)
  return true
}

/** Each morning: the next clue of the case in hand, or a new case after some days off. */
export function sideMorning(day: number, ws: Workspace): Promise<void> {
  if (onPath('founder')) return Promise.resolve()
  if (store.side.id) return clueNow.value ? layClue(ws) : openClue(ws)
  const last = store.side.closed[store.side.closed.length - 1]
  const due = day >= S.fromDay && (!last || day - last.day > (hell() ? S.hell.restDays : S.restDays))
  if (!due || rankIndex(store.career.rank) < rankIndex('junior') || !store.flags.dbAccess) return Promise.resolve()
  return startCase(ws)
}

export function installSideRules(ws: () => Workspace) {
  on('day.started', ({ day }) => void sideMorning(day, ws()))
}

const HELP = `사용법: case [명령]
  case               지금 사건과 단서
  case answer <답>   단서의 답 적기 (answer.txt 에 쓰는 것과 같아요)
  case hint          힌트 보기
  case accuse <번호> 단서를 다 모은 뒤 원인 짚기`

/** `case` in the work terminal. False on a wrong command or answer. */
export async function runCase(ws: Workspace, args: string[], io: TermIO): Promise<boolean> {
  const [sub, ...rest] = args
  const c = sideCase.value
  if (sub === 'help' || sub === '--help' || sub === '-h') {
    println(io, HELP)
    return true
  }
  if (!c) {
    println(io, `지금 쫓는 사건이 없어요. 해결한 사건 ${store.side.closed.length}개.`)
    return !sub
  }
  const now = clueNow.value
  const world = sideWorld.value!
  switch (sub) {
    case undefined:
      println(io, `${color.cyan(c.title)} · ${staffById[c.from].name}`)
      world.clues.slice(0, store.side.solved).forEach((x, i) => println(io, `  ${i + 1}. ${x.found}`))
      if (now) {
        println(io, `\n단서 ${now.at + 1} · ${now.clue.title}\n  ${now.clue.text}`)
        println(io, color.dim(`  cd ~/case/clue-${now.at + 1}`))
      } else if (readyToName.value) {
        println(io, '\n원인은 무엇일까요? case accuse 번호')
        world.suspects.forEach((s, i) =>
          println(io, `  ${i + 1}. ${s.label}${store.side.wrong.includes(i) ? color.dim(`  (아님: ${s.no})`) : ''}`),
        )
      } else println(io, '\n다음 단서는 내일 아침에 와요.')
      return true
    case 'hint':
      println(io, now ? now.clue.hint.replace(/`/g, '') : 'case: 지금 찾을 단서가 없어요')
      return !!now
    case 'answer': {
      if (!now || !rest.length) {
        println(io, now ? 'case: 답을 함께 적어 주세요. case answer <답>' : 'case: 지금 찾을 단서가 없어요')
        return false
      }
      const ok = await answerSide(ws, rest.join(' '))
      println(io, ok ? `맞아요. ${now.clue.found}` : '아직 아니에요. 다시 살펴봐요.')
      return ok
    }
    case 'accuse': {
      const at = Number(rest[0]) - 1
      const s = world.suspects[at]
      if (!readyToName.value || !s) {
        println(
          io,
          readyToName.value
            ? 'case: 번호를 골라 주세요 (case 로 볼 수 있어요)'
            : 'case: 단서를 다 모은 뒤에 짚을 수 있어요',
        )
        return false
      }
      const ok = await accuse(ws, at)
      println(io, ok ? `사건 해결. ${c.truth}` : `아니에요. ${s.no}`)
      return ok
    }
    default:
      println(io, `case: 모르는 명령이에요: ${sub}\n${HELP}`)
      return false
  }
}
