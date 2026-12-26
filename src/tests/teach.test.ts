import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { hellLessons, lessonById, lessons } from '../data/teach'
import { chapterById } from '../data/textbook'
import {
  aloneCount,
  cardsOf,
  checkFix,
  explain,
  fileOf,
  fixedText,
  growLevel,
  growthName,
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
  between: {
    ok: ["SELECT sum(amount) FROM teach_sales WHERE date_trunc('month', sold_at) = '2026-09-01'"],
    no: ["SELECT sum(amount) FROM teach_sales WHERE sold_at BETWEEN '2026-09-01' AND '2026-10-01'"],
  },
  'loop-remove': {
    ok: ["rows = ['a', '']\nrows = [r for r in rows if r != '']", 'for row in rows[:]:\n    rows.remove(row)'],
    no: ["for row in rows:\n    if row == '':\n        rows.remove(row)"],
  },
  'join-double': {
    ok: [
      'SELECT sum(amount) total FROM teach_bills b WHERE EXISTS (SELECT 1 FROM teach_items i WHERE i.bill_id = b.id)',
    ],
    no: ['SELECT sum(b.amount) FROM teach_bills b LEFT JOIN teach_items i ON i.bill_id = b.id'],
  },
  'docker-cache': {
    ok: ['FROM node:22\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nCMD ["node"]'],
    no: ['FROM node:22\nCOPY . .\nCOPY package.json ./\nRUN npm ci'],
  },
  'hell-left-where': {
    ok: [
      "SELECT name, (SELECT count(*) FROM teach_h_nights n WHERE n.person_id = p.id AND kind = '야근') FROM teach_h_people p ORDER BY id",
    ],
    no: [
      "SELECT p.name, count(n.person_id) FROM teach_h_people p LEFT JOIN teach_h_nights n ON n.person_id = p.id WHERE n.kind = '야근' OR n.kind IS NULL GROUP BY p.id, p.name ORDER BY p.id",
    ],
  },
  'hell-pipefail': { ok: ['set -euo pipefail\npg_dump a | gzip > b'], no: ['set -eu\npg_dump a | gzip > b'] },
  'hell-avg-avg': { ok: [], no: ['SELECT round(avg(avg_hours * people), 1) FROM teach_h_teams'] },
  'hell-kafka-key': {
    ok: ["producer.send('contracts', event, key=str(event['person_id']).encode())"],
    no: ["producer.send('contracts', value=event)\nproducer.flush()"],
  },
  'hell-latest': {
    ok: [
      'SELECT person, state FROM (SELECT *, row_number() OVER (PARTITION BY person ORDER BY at DESC) n FROM teach_h_states) x WHERE n = 1 ORDER BY person',
    ],
    no: ['SELECT person, max(state) FROM teach_h_states GROUP BY person ORDER BY person'],
  },
  'hell-overwrite': {
    ok: [
      "spark.conf.set('spark.sql.sources.partitionOverwriteMode', 'dynamic')\ndf.write.mode('overwrite').parquet('x')",
    ],
    no: ["df.write.mode('append').partitionBy('day').parquet('x')"],
  },
  'hell-running': {
    ok: ['SELECT id, sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) FROM teach_h_fines ORDER BY id'],
    no: ['SELECT id, sum(amount) OVER (PARTITION BY day ORDER BY id) FROM teach_h_fines ORDER BY id'],
  },
  'hell-utc': { ok: ["datetime.now(tz=ZoneInfo('Asia/Seoul')).date()"], no: ['datetime.utcnow().date()'] },
  'hell-lock': { ok: [], no: ["if r.get('lock:pay') == me:\n    r.delete('lock:pay')"] },
  'dag-now': { ok: ['def load_sales(ds=None):\n    day = ds'], no: ['    day = date.today()'] },
  'not-in-null': {
    ok: [
      'SELECT name FROM teach_people WHERE id NOT IN (SELECT person_id FROM teach_blocked WHERE person_id IS NOT NULL) ORDER BY id',
    ],
    no: ['SELECT name FROM teach_people WHERE id IN (SELECT person_id FROM teach_blocked)'],
  },
  'retry-storm': { ok: ['time.sleep(attempt * 2)'], no: ['time.sleep(0)', 'time.sleep(1)'] },
  'commit-early': {
    ok: ['for m in consumer:\n    order = json.loads(m.value)\n    db.insert(order)\n    consumer.commit()'],
    no: ['for m in consumer:\n    consumer.commit()\n    db.insert(order)'],
  },
  'collect-all': {
    ok: ["events.select(F.sum('amount')).show()"],
    no: ['rows = events.toPandas()\nprint(rows.amount.sum())'],
  },
  integer: {
    ok: ["SELECT round(100.0 * count(*) FILTER (WHERE status = 'canceled') / count(*), 1) FROM teach_orders;"],
    no: [],
  },
}

describe('가르칠 것', () => {
  it.each([...lessons, ...hellLessons].map((l) => [l.title, l] as const))(
    '%s: 틀린 코드는 걸리고 고친 코드는 통과한다',
    async (_, l) => {
      if (l.chapter) expect(chapterById[l.chapter], l.chapter).toBeTruthy()
      expect(l.code[l.bad]).toBeTruthy()
      expect(l.cards.filter((c) => c.ok).length).toBeGreaterThanOrEqual(2)
      for (const c of l.cards) expect(!!c.back).toBe(!c.ok)
      expect((await worksNow(l, l.code.join('\n'))).ok).toBe(false)
      expect(await worksNow(l, fixedText(l))).toEqual({ ok: true, error: '' })
      for (const t of others[l.id]?.ok ?? []) expect((await worksNow(l, t)).ok, t).toBe(true)
      for (const t of others[l.id]?.no ?? []) expect((await worksNow(l, t)).ok, t).toBe(false)
    },
  )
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
    // He has shown the first one alone meanwhile: that comes before a new lesson.
    store.teach.taught[lessons[0]!.id]!.alone = true
    store.career.day = 30 + T.everyDays
    await teachMorning(store.career.day, ws)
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

  it('지옥회사에서는 도하빈이 그곳의 것을 들고 오고, 배울수록 뿔이 작아진다', async () => {
    store.path.id = 'black'
    await teachMorning(30, ws)
    expect(hellLessons).toContain(lesson.value)
    await fix()
    explain(right())
    for (const l of hellLessons) store.teach.taught[l.id] = { score: 90, again: 1, alone: true }
    expect(growthName.value).toBe('사람으로 돌아온 신입')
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
