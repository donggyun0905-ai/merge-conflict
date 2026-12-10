// T2-7: every 기초 교육 played in the desktop apps (GUI first), the way a player would, and
// whether each step was ticked off. The terminal is used only where the app has no way to do it.
// Usage: node tools/video/training.mjs [교육 id …]   (no ids: all of them, in order)
import { record } from './lib.mjs'

const only = process.argv.slice(2)

/** Training ids in the order a player meets them, with how to play each in the apps. */
const plays = [
  ['edu-sql-read', sqlRead],
  ['edu-sql-write', sqlWrite],
  ['edu-linux-logs', linux],
  ['edu-redis-basics', redis],
  ['edu-mongo-basics', mongo],
  ['edu-duckdb-basics', duck],
  ['edu-python-basics', python],
  ['edu-kafka-basics', kafka],
].filter(([id]) => !only.length || only.includes(id))

await record('training', async ({ page, sleep, shot }) => {
  const results = {}
  await page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'senior' // every app on the desktop
    store.lastIncidentDay = store.career.day - 1 // no emergency on top of the apps
  })
  const win = (name) => page.getByRole('dialog', { name })
  const open = async (app) => {
    await page.evaluate(async (a) => {
      const w = await window.__mod('/src/os/windows.ts')
      for (const x of [...w.desktop.windows]) w.closeApp(x.app)
      w.openApp(a)
      const it = w.desktop.windows.find((x) => x.app === a)
      if (it) it.maximized = true
    }, app)
    await sleep(1500)
  }
  /** Steps ticked so far, as 1/0 (the portal's checklist). */
  const done = () =>
    page.evaluate(async () => {
      const { store } = await window.__mod('/src/game/store.ts')
      return {
        current: store.work.current,
        done: store.work.done.map(Number).join(''),
        completed: store.work.completed,
      }
    })
  /** Let the game's own checks catch up (no extra checkWork: a step must tick from what the app does). */
  const settle = () => sleep(1200)
  const t = { page, sleep, shot, win, open, settle }

  for (const [id, play] of plays) {
    await page.evaluate(async (mission) => {
      const { store } = await window.__mod('/src/game/store.ts')
      const work = await window.__mod('/src/game/work.ts')
      store.work.current = null
      store.work.queue = []
      store.work.completed = false
      work.assign(mission)
      await work.prepare(work.currentMission.value)
    }, id)
    await sleep(500)
    try {
      await play(t)
      await settle()
    } catch (e) {
      results[id] = { error: String(e).slice(0, 300), ...(await done()) }
      await shot(`${id}-error`)
      continue
    }
    results[id] = await done()
    await shot(id)
  }
  return results
})

// ── SQL: the DB client ─────────────────────────────────────────────────────────────

async function sqlRun({ win, sleep }, sql) {
  const w = win('DB 클라이언트')
  await w.locator('textarea').fill(sql)
  await w.getByRole('button', { name: '실행' }).click()
  await sleep(900)
}

async function sqlRead(t) {
  await t.open('sql')
  await sqlRun(t, 'SELECT version();')
  await t.win('DB 클라이언트').getByRole('button', { name: 'members' }).click() // the table list: a peek
  await t.sleep(700)
  await sqlRun(t, 'SELECT * FROM members LIMIT 5;')
  await sqlRun(t, "SELECT count(*) FROM members WHERE grade = 'VIP';")
  await sqlRun(t, 'SELECT name, joined_at FROM members ORDER BY joined_at DESC LIMIT 3;')
}

async function sqlWrite(t) {
  await t.open('sql')
  const m = 'practice_memo'
  await sqlRun(
    t,
    `CREATE TABLE ${m} (id integer PRIMARY KEY, body text NOT NULL, done boolean NOT NULL DEFAULT false);`,
  )
  await sqlRun(t, `INSERT INTO ${m} (id, body) VALUES (1, 'Git 교육'), (2, 'DB 교육'), (3, '첫 업무');`)
  await sqlRun(t, `UPDATE ${m} SET done = true WHERE id = 2;`)
  await sqlRun(t, `BEGIN; DELETE FROM ${m}; SELECT count(*) FROM ${m}; ROLLBACK;`)
  await sqlRun(t, `SELECT count(*) FROM ${m};`)
}

// ── Linux: the server admin app (its terminal tab) ─────────────────────────────────

async function linux(t) {
  await t.open('server')
  const w = t.win('서버 관리')
  await w.getByRole('tab', { name: '터미널' }).click()
  await t.sleep(500)
  const field = w.locator('.prompt input')
  for (const line of [
    'uname -a',
    'wc -l ~/edu-linux/sample.log',
    'tail -n 5 ~/edu-linux/sample.log',
    'grep -c ERROR ~/edu-linux/sample.log',
    'grep ERROR ~/edu-linux/sample.log > ~/edu-linux/errors.txt',
    'cat ~/edu-linux/errors.txt',
  ]) {
    await field.fill(line)
    await field.press('Enter')
    await t.sleep(700)
  }
  // The status is the 개요 tab's job in this app; the step asks for systemctl, so the terminal it is.
  await field.fill('systemctl status commute-api')
  await field.press('Enter')
  await t.sleep(900)
}

// ── Redis: the key browser (Redis Insight style) ───────────────────────────────────

async function redis(t) {
  await t.open('redis') // connecting sends PING
  const w = t.win('Redis 콘솔')
  await w.getByRole('button', { name: '+ 키 추가' }).click()
  await w.getByLabel('키 이름').fill('edu:hello')
  await w.locator('form.new input').nth(2).fill('안녕 Redis')
  await t.sleep(400)
  await w.locator('form.new button[type=submit]').click()
  await t.sleep(900)
  await w.locator('.key', { hasText: 'edu:hello' }).first().click() // open: TYPE · TTL · GET
  await t.sleep(900)
  await w.locator('#redis-ttl').fill('600')
  await w.locator('form.ttl').getByRole('button', { name: '적용' }).click()
  await t.sleep(900)
  await t.shot('edu-redis-basics-ttl')
  await w.getByRole('button', { name: '삭제' }).first().click()
  await w.locator('.confirm').getByRole('button', { name: '삭제' }).click()
  await t.sleep(900)
}

// ── MongoDB: the explorer (Compass style) ──────────────────────────────────────────

async function mongo(t) {
  await t.open('mongo') // connecting pings
  const w = t.win('Mongo 셸')
  await w.getByRole('button', { name: '+ 새 컬렉션' }).click()
  await w.getByLabel('데이터베이스 이름').fill('edu')
  await w.getByLabel('컬렉션 이름').fill('memo')
  await w.getByRole('button', { name: '만들기' }).click()
  await t.sleep(900)
  await w.getByRole('button', { name: '+ 문서 추가' }).click()
  await w
    .getByLabel('넣을 문서')
    .fill('[{ title: "Git 교육", done: true }, { title: "DB 교육", done: true }, { title: "Mongo 교육", done: false }]')
  await w.getByRole('button', { name: '넣기' }).click()
  await t.sleep(900)
  await w.locator('#mongo-filter').fill('{ done: false }')
  await w.getByRole('button', { name: '찾기' }).click() // find + countDocuments
  await t.sleep(900)
  await w.getByRole('tab', { name: '인덱스' }).click()
  await t.sleep(600)
  await w.getByLabel('필드 1', { exact: true }).fill('title')
  await w.locator('form.new-index').getByRole('button', { name: '만들기' }).click()
  await t.sleep(900)
  await w.getByRole('tab', { name: '문서' }).click()
  await w.locator('#mongo-filter').fill('{ title: "Mongo 교육" }')
  await w.getByRole('button', { name: 'Explain' }).click()
  await t.sleep(1200)
}

// ── DuckDB: the notebook ───────────────────────────────────────────────────────────

async function duckCell({ win, sleep }, sql) {
  const w = win('분석 SQL')
  await w.locator('textarea').first().fill(sql)
  await w.getByRole('button', { name: '실행' }).first().click()
  await sleep(1500)
}

async function duck(t) {
  await t.open('duck')
  await t.win('분석 SQL').locator('textarea').first().waitFor()
  await t.sleep(3000) // the engine loads
  const f = "'~/edu-duck/sales.csv'"
  await duckCell(t, 'SELECT version();')
  await duckCell(t, `SELECT * FROM ${f} LIMIT 5;`)
  await duckCell(t, `SUMMARIZE SELECT * FROM ${f};`)
  await duckCell(t, `SELECT city, sum(amount) AS total FROM ${f} GROUP BY city ORDER BY total DESC;`)
  await duckCell(t, `COPY (SELECT city, sum(amount) AS total FROM ${f} GROUP BY city) TO '~/edu-duck/by_city.csv';`)
}

// ── Python: the notebook and the python3 tab ───────────────────────────────────────

async function python(t) {
  await t.open('python')
  const w = t.win('Python')
  await w.getByRole('tab', { name: 'python3' }).click()
  const prompt = w.locator('input').last()
  await prompt.fill('import sys; sys.version')
  await prompt.press('Enter')
  await t.sleep(8000) // the kernel starts
  await w.getByRole('tab', { name: '노트북' }).click()
  const runFile = async (file) => {
    await w.locator('#py-file').fill(`~/edu-python/${file}`)
    await w.getByRole('button', { name: '열기' }).click()
    await t.sleep(400)
    await w.getByRole('button', { name: '모두 실행' }).click()
    await t.sleep(2500)
  }
  await runFile('hello.py')
  await runFile('average.py')
  await t.shot('edu-python-basics-traceback')
  // Fix the line the traceback points at, save the file, run the test file.
  const cell = w.locator('[data-py-cell] textarea').first()
  const src = await cell.inputValue()
  await cell.fill(
    src.replace(
      '    return sum(values) / len(values)',
      '    if not values:\n        return 0\n    return sum(values) / len(values)',
    ),
  )
  await w.locator('#py-file').fill('~/edu-python/average.py')
  await w.getByRole('button', { name: '.py 로 저장' }).click()
  await t.sleep(600)
  await runFile('test_average.py')
}

// ── Kafka: Kafka UI, and the 명령어 tab for reading as a group ──────────────────────

async function kafka(t) {
  await t.open('kafka')
  const w = t.win('Kafka')
  await w.getByRole('button', { name: '대시보드' }).click() // the version
  await t.sleep(700)
  await w.getByRole('button', { name: 'Topics' }).click() // the topic list
  await t.sleep(700)
  await w.getByRole('button', { name: '+ 토픽 추가' }).click()
  await w.locator('form.panel input').first().fill('edu-hello')
  await w.locator('form.panel input[type=number]').first().fill('3')
  await w.locator('form.panel select').first().selectOption('1')
  await w.locator('form.panel').getByRole('button', { name: '만들기' }).click()
  await t.sleep(1000)
  await w.getByRole('tab', { name: 'Messages' }).click()
  await w.getByRole('button', { name: '메시지 보내기' }).click()
  await t.sleep(600)
  for (const [key, value] of [
    ['u1', '첫 주문'],
    ['u2', '두 번째 주문'],
    ['u1', '세 번째 주문'],
  ]) {
    await w.getByLabel('Key').fill(key)
    await w.getByLabel('Value').fill(value)
    await w.getByRole('button', { name: '보내기', exact: true }).click()
    await t.sleep(700)
  }
  await t.shot('edu-kafka-basics-messages')
  // Kafka UI shows messages but does not read as a consumer group: that is the CLI's job.
  await w.getByRole('tab', { name: '명령어' }).click()
  const field = w.locator('input').last()
  await field.fill(
    'kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic edu-hello --group edu-reader --from-beginning --property print.key=true --property print.partition=true',
  )
  await field.press('Enter')
  await t.sleep(1200)
  await w.getByRole('tab', { name: 'Kafka UI' }).click()
  await w.getByRole('button', { name: 'Consumers' }).first().click()
  await t.sleep(700)
  await w.locator('tr', { hasText: 'edu-reader' }).first().click() // describe: LAG 0
  await t.sleep(1000)
}
