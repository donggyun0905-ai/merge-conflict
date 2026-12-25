import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { lessonById, lessons } from '../data/teach'
import { chapterById } from '../data/textbook'
import {
  aloneCount,
  cardsOf,
  checkFix,
  explain,
  fileOf,
  fixedText,
  growLevel,
  judge,
  lesson,
  pointAt,
  runTeach,
  showFix,
  teachMorning,
  tryNow,
  worksNow,
} from '../game/teach'
import { initialProgress, store } from '../game/store'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const { ws, shell, output } = testWorkspace(freshDisk())
ws.teach = (args, io) => runTeach(ws, args, io)
const run = async (line: string) => {
  output.length = 0
  await shell.run(line)
  return plainText(output.join(''))
}
const T = balance.teach

beforeEach(() => {
  Object.assign(store, initialProgress())
  store.career.rank = 'mid'
  store.career.day = 30
  store.daily.salt = 5
})
const right = () => cardsOf(lesson.value!).flatMap((c, i) => (c.ok ? [i] : []))
const wrong = () => cardsOf(lesson.value!).flatMap((c, i) => (c.ok ? [] : [i]))
async function fix() {
  pointAt(lesson.value!.bad)
  await ws.disk.writeText(fileOf(lesson.value!), fixedText(lesson.value!))
  expect((await checkFix(ws)).ok, lesson.value!.id).toBe(true)
}

/** Other right ways to put it right, and ways that only look right. */
const others: Record<string, { ok: string[]; no: string[] }> = {
  'git-env': {
    ok: ['git status\ngit add ./login.js\ngit commit -m "x"'],
    no: ['git status\ngit add -A\ngit commit -m "x"', '# git add login.js\ngit add .\ngit commit -m "x"'],
  },
  'git-force': {
    ok: ['git switch feature/login\ngit pull\ngit push', 'git pull --rebase origin feature/login\ngit push'],
    no: ['git push -f', 'git push', 'git pull && git push --force'],
  },
  'same-file': {
    ok: ['sort -o names.txt names.txt', 'sort names.txt -o names.txt', 'sort names.txt > a.txt\nmv a.txt names.txt'],
    no: ['sort names.txt >> names.txt', 'cat names.txt | sort > names.txt'],
  },
  'cron-star': { ok: [], no: ['30 2 * * * backup.sh\n0 0 3 * * send_report.sh\n0 9 * * 1 weekly.sh'] },
  'rm-var': {
    ok: ['TARGET=$1\nif [ -z "$TARGET" ]; then exit 1; fi\nrm -rf "$TARGET"/*', 'rm -rf "${1:?없음}"/*'],
    no: ['TARGET=$1\nrm -rf $TARGET/*'],
  },
  'default-list': {
    ok: [
      'def add_item(item, cart=None):\n    if cart is None:\n        cart = []\n    cart.append(item)\n    return cart',
    ],
    no: ['def add_item(item, cart=None):\n    cart.append(item)\n    return cart'],
  },
  'except-pass': {
    ok: [
      'def load(rows, db):\n    for row in rows:\n        try:\n            db.insert(row)\n        except Exception as e:\n            print(e)\n            raise',
    ],
    no: [
      'def load(rows, db):\n    for row in rows:\n        try:\n            db.insert(row)\n        except Exception:\n            pass\n    print("x")',
    ],
  },
  injection: {
    ok: ['def find(db, name):\n    return db.execute("SELECT * FROM members WHERE name = ?", [name])'],
    no: ['def find(db, name):\n    return db.execute("SELECT * FROM members WHERE name = \'%s\'" % name)'],
  },
  where: {
    ok: ["update teach_members set name = '김서준' where id = 3"],
    no: ["UPDATE teach_members SET name = '김서준' WHERE id = 2;", 'DELETE FROM teach_members;'],
  },
  null: { ok: [], no: ["SELECT id, name FROM teach_members WHERE team = '' ORDER BY id;"] },
  integer: {
    ok: ["SELECT round(100.0 * count(*) FILTER (WHERE status = 'canceled') / count(*), 1) FROM teach_orders;"],
    no: [],
  },
}

describe('가르칠 것', () => {
  it.each(lessons.map((l) => [l.title, l] as const))('%s: 틀린 코드는 걸리고 고친 코드는 통과한다', async (_, l) => {
    if (l.chapter) expect(chapterById[l.chapter], l.chapter).toBeTruthy()
    expect(l.code[l.bad]).toBeTruthy()
    expect(l.cards.filter((c) => c.ok).length).toBeGreaterThanOrEqual(2)
    for (const c of l.cards) expect(!!c.back).toBe(!c.ok)
    expect((await worksNow(l, l.code.join('\n'))).ok).toBe(false)
    expect(await worksNow(l, fixedText(l))).toEqual({ ok: true, error: '' })
    for (const t of others[l.id]?.ok ?? []) expect((await worksNow(l, t)).ok, t).toBe(true)
    for (const t of others[l.id]?.no ?? []) expect((await worksNow(l, t)).ok, t).toBe(false)
  })
})

describe('가르치기', () => {
  it('미들부터 온다', async () => {
    store.career.rank = 'junior'
    await teachMorning(30, ws)
    expect(store.teach.id).toBe('')
    store.career.rank = 'mid'
    await teachMorning(30, ws)
    expect(store.teach.id).toBe(lessons[0]!.id)
    expect(await ws.disk.readText(fileOf(lessons[0]!))).toContain(lessons[0]!.code[0]!)
  })

  it('잘 가르치면 100점, 헛짚고 답을 보고 엉뚱한 설명을 하면 덜 알아듣는다', async () => {
    await teachMorning(30, ws)
    await fix()
    expect(explain(right())).toMatchObject({ score: 100, understood: true, back: [], left: [] })
    store.career.day = 32
    await teachMorning(32, ws)
    const l = lesson.value!
    expect(pointAt(l.bad === 0 ? 1 : 0)).toBe(false)
    pointAt(l.bad)
    showFix()
    expect((await checkFix(ws)).ok).toBe(false)
    await ws.disk.writeText(fileOf(l), fixedText(l))
    await checkFix(ws)
    const told = explain(wrong())!
    expect(told.understood).toBe(false)
    expect(told.back).toHaveLength(l.cards.filter((c) => !c.ok).length)
    expect(store.teach.taught[l.id]!.score).toBe(told.score)
  })

  it('며칠 뒤 혼자 해 온 것을 제대로 봐 주면 끝나고, 놓치면 다시 온다', async () => {
    await teachMorning(30, ws)
    await fix()
    explain(right())
    expect(tryNow.value).toBeNull()
    store.career.day = 30 + T.againDays
    const first = tryNow.value!
    expect(judge(!first.good)).toBe(false)
    expect(tryNow.value).toBeNull()
    store.career.day += T.againDays
    expect(judge(tryNow.value!.good)).toBe(true)
    expect(aloneCount.value).toBe(1)
    expect(tryNow.value).toBeNull()
  })

  it('잘 알아들을수록 맞는 코드를 해 온다', () => {
    const share = (score: number) => {
      let good = 0
      for (let salt = 1; salt <= 300; salt++) {
        store.daily.salt = salt
        store.teach.taught = { where: { score, again: 1, alone: false } }
        if (tryNow.value!.good) good++
      }
      return good / 300
    }
    expect(share(100)).toBeGreaterThan(0.7)
    expect(share(30)).toBeLessThan(0.35)
  })

  it('자란 인턴은 월요일 아침 일을 덜어 준다', async () => {
    for (const l of lessons.slice(0, 3)) store.teach.taught[l.id] = { score: 90, again: 1, alone: true }
    expect(growLevel.value).toBe(1)
    store.condition.value = 50
    await teachMorning(31, ws)
    expect(store.condition.value).toBe(50 + T.help)
  })

  it('teach 명령으로 끝까지 가르친다', async () => {
    expect(await run('teach')).toContain('없어요')
    await teachMorning(30, ws)
    const l = lessonById[store.teach.id]!
    expect(await run('teach')).toContain(l.code[l.bad]!)
    expect(await run(`teach line ${l.bad + 1}`)).toContain('맞아요')
    expect(await run('teach check')).not.toContain('고쳤어요!')
    await ws.disk.writeText(fileOf(l), fixedText(l))
    expect(await run('teach check')).toContain(l.why)
    expect(await run('teach')).toContain('teach why')
    const nums = right().map((i) => i + 1)
    expect(await run(`teach why ${nums.join(' ')}`)).toMatch(/이해한 정도 92/)
    store.career.day += T.againDays
    const good = tryNow.value!.good
    expect(await run('teach')).toContain('teach ok')
    expect(await run(`teach ${good ? 'ok' : 'no'}`)).toContain('잘 봐')
  })
})
