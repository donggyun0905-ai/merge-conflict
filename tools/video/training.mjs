// T2-7: every 기초 교육 played in the desktop apps (GUI first), the way a player would, and
// whether each step was ticked off. No step types a command: every one is done with an app's buttons.
// Usage: node tools/video/training.mjs [교육 id …]   (no ids: all of them, in order)
import { record } from './lib.mjs'

const only = process.argv.slice(2)
/** The password the first day's training sets. */
const MY_PASSWORD = 'Dativus#2026go'

/** Training ids in the order a player meets them, with how to play each in the apps. */
const plays = [
  ['edu-terminal-basics', terminalBasics],
  ['onboard-git-setup', gitSetup],
  ['onboard-first-repo', gitFirstRepo],
  ['onboard-branch', gitBranch],
  ['onboard-clone', gitClone],
  ['edu-sql-read', sqlRead],
  ['edu-sql-write', sqlWrite],
  ['edu-sql-join', sqlJoin],
  ['edu-linux-logs', linux],
  ['edu-http-basics', http],
  ['edu-linux-pipes', linuxPipes],
  ['edu-redis-basics', redis],
  ['edu-redis-types', redisTypes],
  ['edu-mongo-basics', mongo],
  ['edu-mongo-aggregate', mongoAggregate],
  ['edu-duckdb-basics', duck],
  ['edu-duckdb-window', duckWindow],
  ['edu-python-basics', python],
  ['edu-python-notebook', pythonNotebook],
  ['edu-kafka-basics', kafka],
  ['edu-kafka-offsets', kafkaOffsets],
  ['edu-spark-basics', spark],
  ['edu-spark-sql', sparkSql],
  ['edu-dw-star', dwStar],
  ['edu-airflow-basics', airflow],
  ['edu-docker-basics', dockerBasics],
  ['edu-k8s-basics', kubeBasics],
  ['edu-spc-basics', spcBasics],
  ['edu-hdfs-basics', hdfsBasics],
  ['edu-cloud-basics', cloudBasics],
  ['edu-erd-basics', erd],
  ['edu-doc-plan', docPlan],
  ['edu-doc-diagram', docDiagram],
  ['edu-doc-dashboard', docDashboard],
  ['edu-first-day', firstDay],
  ['edu-db-access', (t) => askAccess(t, 'db-read', '입사 교육: SQL 기초로 reports 테이블을 SELECT 로 조회', 90)],
  [
    'edu-prod-write',
    (t) => askAccess(t, 'db-write', '업무 orphan-reports-join: reports 테이블의 탈퇴 회원 제보 삭제, 삭제 전 백업', 3),
  ],
  ['edu-change-request', changeRequest],
  ['edu-ticket-basics', ticketBasics],
  ['edu-ci-basics', ciBasics],
  ['edu-ssh-basics', sshBasics],
  ['edu-network-basics', networkBasics],
  ['edu-vim-basics', vimBasics],
  ['edu-psql-basics', psqlBasics],
  ['edu-metrics-basics', metricsBasics],
  ['edu-alerts-basics', alertsBasics],
  ['edu-cdc-basics', cdcBasics],
  ['edu-terraform-basics', terraformBasics],
  // Not trainings: the screens that are only met in ordinary work.
  ['station-search-review', reviewWork],
  ['terraform-handmade-bucket', terraformHandmade],
  ['black-rename-only', terraformRename],
  ['airflow-holiday-branch', airflowHolidays],
  ['file-gate-script', fileGate],
  ['screen-team', teamProject],
  ['screen-legal', legalAndLeave],
].filter(([id]) => !only.length || only.includes(id))

// Several at once: give each its own NAME (the video and the pictures are named after it).
await record(process.env.NAME ?? 'training', async ({ page, sleep, shot }) => {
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
      // Let the closed app unmount first, so the same app opens fresh (reads its tables · collections again).
      await new Promise((r) => setTimeout(r, 300))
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
      // Day 1 trainings are played with what an intern has; the rest with every app.
      store.career.rank = /^onboard-|^edu-terminal/.test(mission) ? 'intern' : 'senior'
      // Sixteen trainings take most of a game day: keep it morning, with no visit or emergency on top.
      store.clock = 9 * 60 + 10
      store.visit = null
      store.incident = null
      store.lastIncidentDay = store.career.day
      const work = await window.__mod('/src/game/work.ts')
      store.work.current = null
      store.work.queue = []
      store.work.completed = false
      if (mission.startsWith('screen-')) return
      work.assign(mission)
      await work.prepare(work.currentMission.value)
    }, id)
    await sleep(500)
    try {
      const own = await play(t)
      await settle()
      if (own) {
        results[id] = own
        console.log(id, JSON.stringify(own))
        await shot(id)
        continue
      }
    } catch (e) {
      results[id] = { error: String(e).slice(0, 300), ...(await done()) }
      console.log(id, JSON.stringify(results[id]))
      await shot(`${id}-error`)
      continue
    }
    results[id] = await done()
    console.log(id, JSON.stringify(results[id]))
    await shot(id)
  }
  return results
})

// ── 터미널 기초: the folder panel beside the terminal ──

async function terminalBasics(t) {
  // Only the folder panel beside the terminal: each button types its command into the terminal.
  await t.open('terminal')
  const w = t.win('터미널')
  const panel = w.getByRole('complementary', { name: '폴더 패널' })
  const click = async (name) => {
    await panel.getByRole('button', { name, exact: true }).click()
    await t.sleep(700)
  }
  const entry = async (name) => {
    await panel.locator('.entry', { hasText: name }).first().click()
    await t.sleep(700)
  }
  await click('위치 (pwd)')
  await click('목록 (ls)')
  await entry('edu-terminal/')
  await panel.getByLabel('숨은 파일 보기 (ls -a)').check()
  await t.sleep(700)
  await entry('.memo.txt')
  await panel.getByLabel('새 폴더 이름').fill('practice')
  await click('만들기 (mkdir)')
  await entry('practice/')
  await click('위로 (cd ..)')
  await click('홈 (cd ~)')
  await t.shot('edu-terminal-basics-panel')
  await entry('edu-terminal/')
  await entry('practice/')
  await click('+ 새 파일 (echo >)')
  await panel.getByLabel('새 파일 이름').fill('hello.txt')
  await panel.getByLabel('파일 내용').fill('안녕 터미널')
  await click('만들기')
  await entry('hello.txt')
}

// ── Git 입사 교육: the source control app and the code editor (an intern's PC) ────────

async function gitTab(t, name) {
  await t.win('소스 제어').getByRole('tab', { name }).click()
  await t.sleep(600)
}

/** Make or change a file in the code app: type its path, write, Ctrl+S. */
async function editFile(t, path, text) {
  await t.open('editor')
  const w = t.win('코드')
  const field = w.getByLabel('열 파일')
  await field.fill(path)
  await field.press('Enter')
  await t.sleep(600)
  const folder = w.getByRole('button', { name: '폴더 만들고 열기' })
  if (await folder.count()) {
    await folder.click()
    await t.sleep(600)
  }
  await w.locator('textarea').fill(text)
  await w.locator('textarea').press('Control+s')
  await t.sleep(800)
}

async function gitCommit(t, message) {
  await t.open('git')
  await gitTab(t, '변경 사항')
  const w = t.win('소스 제어')
  await w.getByRole('button', { name: '올리기' }).first().click() // git add
  await t.sleep(800)
  await w.locator('.commit textarea').fill(message)
  await w.locator('.commit button.primary').click()
  await t.sleep(1000)
}

async function gitSetup(t) {
  // Git being there: the app opens at all (the step only asks for the name and the email).
  await t.open('git')
  await gitTab(t, '저장소')
  const w = t.win('소스 제어')
  await w.getByLabel('커밋 이름').fill('김인턴')
  await w.getByLabel('커밋 이메일').fill('intern@dativus.example')
  await w.getByRole('button', { name: '저장' }).click()
  await t.sleep(1000)
}

async function gitFirstRepo(t) {
  await t.open('git')
  await gitTab(t, '저장소')
  const w = t.win('소스 제어')
  await w.getByLabel('새 저장소 폴더').fill('git-practice')
  await w.getByRole('button', { name: '만들기' }).click()
  await t.sleep(1200)
  await editFile(t, '~/git-practice/hello.txt', '안녕 Git\n')
  await gitCommit(t, '첫 커밋')
  await gitTab(t, '기록')
}

async function gitBranch(t) {
  await t.open('git')
  await gitTab(t, '저장소')
  let w = t.win('소스 제어')
  await w.getByRole('button', { name: '~/git-practice' }).click()
  await t.sleep(1000)
  await gitTab(t, '브랜치')
  await w.getByPlaceholder(/새 브랜치 이름/).fill('practice/hello')
  await w.getByRole('button', { name: '만들고 이동' }).click()
  await t.sleep(1000)
  await editFile(t, '~/git-practice/branch.txt', '브랜치에서 만든 파일\n')
  await gitCommit(t, '브랜치 연습')
  w = t.win('소스 제어')
  await gitTab(t, '브랜치')
  await w.locator('li', { hasText: 'main' }).getByRole('button', { name: '이동' }).click()
  await t.sleep(1000)
  await w
    .locator('li', { hasText: 'practice/hello' })
    .getByRole('button', { name: /에 합치기/ })
    .click()
  await t.sleep(1200)
}

async function gitClone(t) {
  await t.open('git')
  await gitTab(t, '저장소')
  const w = t.win('소스 제어')
  // The company address is on the tab (it is `git remote -v` of ~/commute-app).
  await w.locator('.linkish').click()
  await w.getByLabel('받을 폴더').fill('commute-copy')
  await w.getByRole('button', { name: '받기' }).click()
  await t.sleep(2000) // clone, then the app opens it (the terminal goes there too)
}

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

async function sqlJoin(t) {
  await t.open('sql')
  const w = t.win('DB 클라이언트')
  await w.getByRole('button', { name: 'edu_people' }).click() // a peek at both tables first
  await t.sleep(600)
  await w.getByRole('button', { name: 'edu_teams' }).click()
  await t.sleep(600)
  const join = 'FROM edu_people p JOIN edu_teams t ON t.id = p.team_id'
  await sqlRun(t, `SELECT p.name, t.name AS team ${join};`)
  await sqlRun(
    t,
    'SELECT p.name, p.team_id FROM edu_people p LEFT JOIN edu_teams t ON t.id = p.team_id WHERE t.id IS NULL;',
  )
  await sqlRun(t, `SELECT t.name, count(*) AS people ${join} GROUP BY t.name ORDER BY people DESC;`)
  await sqlRun(
    t,
    `SELECT t.name, count(*) AS people ${join} GROUP BY t.name HAVING count(*) >= 2 ORDER BY people DESC;`,
  )
}

// ── Linux: the server admin app (its terminal tab) ─────────────────────────────────

/** The server admin app's 파일 tab: home → folders → the file, then its 명령 잇기 (text tools). */
async function serverFile(t, dir, file) {
  const w = t.win('서버 관리')
  await w.getByRole('tab', { name: '파일' }).click()
  await t.sleep(600)
  await w.getByRole('button', { name: '~ 홈' }).click()
  await t.sleep(600)
  await w
    .locator('.list .row', { hasText: `${dir}/` })
    .first()
    .click()
  await t.sleep(600)
  await w.locator('.list .row', { hasText: file }).first().click()
  await t.sleep(600)
  return w.getByRole('region', { name: '명령 잇기' })
}
async function runTools(t, tools) {
  await tools.getByRole('button', { name: '실행', exact: true }).click()
  await t.sleep(900)
}
/** + 단계 더하기 → one kind of stage (its value in the select). */
async function addStage(tools, kind) {
  await tools.getByLabel('단계 더하기').selectOption(kind)
}

async function linux(t) {
  await t.open('server') // the 개요 tab shows uname -a
  await t.sleep(1000)
  const w = t.win('서버 관리')
  await w.locator('li', { hasText: 'commute-api' }).getByRole('button', { name: '상태' }).click()
  await t.sleep(900)
  const tools = await serverFile(t, 'edu-linux', 'sample.log')
  await tools.getByRole('button', { name: '줄 수 (wc -l)' }).click()
  await runTools(t, tools)
  await tools.getByRole('button', { name: '끝 5줄 (tail)' }).click()
  await runTools(t, tools)
  await tools.getByRole('button', { name: '글자가 든 줄 세기 (grep -c)' }).click()
  await runTools(t, tools)
  await t.shot('edu-linux-logs-tools')
  // The same grep, the lines this time, saved with >.
  await tools.getByLabel('개수만 (-c)').uncheck()
  await tools.getByLabel('화면 대신 파일로 저장 (>)').check()
  await tools.getByLabel('저장할 파일').fill('~/edu-linux/errors.txt')
  await runTools(t, tools)
}

async function http(t) {
  await t.open('api')
  await t.sleep(800)
  const w = t.win('API 클라이언트')
  const send = async () => {
    await w.getByRole('button', { name: '보내기' }).click()
    await t.sleep(700)
  }
  await w.getByRole('button', { name: /헬스 체크/ }).click()
  await send()
  await w.getByRole('button', { name: /버스 도착/ }).click()
  await w.getByLabel('파라미터 값').first().fill('1')
  await w.getByLabel('파라미터 값').first().blur()
  await send()
  await w.getByRole('button', { name: /버스 도착/ }).click()
  await send()
  await w.getByLabel('jq 필터').fill('.arrivals[0]')
  await w.getByRole('button', { name: 'jq 필터 적용' }).click()
  await t.sleep(500)
  await w.getByRole('button', { name: /즐겨찾기 추가/ }).click()
  await w.getByLabel('본문').fill('{"station":"206000123"}')
  await send()
  await t.shot('edu-http-basics-post')
  await w.getByRole('button', { name: /내 정보/ }).click()
  await send()
  await w.getByRole('button', { name: '인증' }).click()
  await w.getByRole('button', { name: /내 토큰 넣기/ }).click()
  await t.sleep(300)
  await send()
}

async function linuxPipes(t) {
  await t.open('server')
  let tools = await serverFile(t, 'edu-pipes', 'access.log')
  await addStage(tools, 'grep')
  await tools.getByLabel('찾을 글자').fill('POST')
  await addStage(tools, 'wc')
  await runTools(t, tools)
  await tools.getByRole('button', { name: '비우기' }).click()
  await addStage(tools, 'cut')
  await tools.getByLabel('몇 번째 칸').fill('4')
  await tools.getByRole('button', { name: /많이 나온 순/ }).click()
  await addStage(tools, 'head')
  await tools.getByLabel('줄 수').fill('3')
  await tools.getByLabel('화면 대신 파일로 저장 (>)').check()
  await tools.getByLabel('저장할 파일').fill('~/edu-pipes/top.txt')
  await runTools(t, tools)
  await t.shot('edu-linux-pipes-tools')
  // count.sh: run (permission denied), chmod +x, run again.
  const w = t.win('서버 관리')
  await w.locator('.list .row', { hasText: 'count.sh' }).first().click()
  await t.sleep(600)
  await w.getByRole('button', { name: /^실행 \(/ }).click()
  await t.sleep(800)
  await w.getByRole('button', { name: '실행 권한 주기 (chmod +x)' }).click()
  await t.sleep(800)
  await w.getByRole('button', { name: /^실행 \(/ }).click()
  await t.sleep(900)
  await w.getByRole('tab', { name: '프로세스' }).click()
  await w.getByLabel('프로세스 거르기').fill('edu-pipes')
  await t.sleep(600)
  const row = w.locator('tr', { hasText: 'busy_loop' })
  await row.getByRole('button', { name: '끝내기' }).click()
  await row.getByRole('button', { name: '정말 끝내기' }).click()
  await t.sleep(1000)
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

async function redisTypes(t) {
  await t.open('redis')
  const w = t.win('Redis 콘솔')
  const make = async (type, key, a, b) => {
    await w.getByRole('button', { name: '+ 키 추가' }).click()
    await w.getByLabel('새 키 자료형').selectOption(type)
    await w.getByLabel('키 이름', { exact: true }).fill(key)
    await w.locator('form.new input').nth(2).fill(a)
    if (b !== undefined) await w.locator('form.new input').nth(3).fill(b)
    await w.locator('form.new button[type=submit]').click()
    await t.sleep(900)
    await w.locator('.key', { hasText: key }).first().click() // open: TYPE and the read for its type
    await t.sleep(700)
  }
  const addRow = async (fill) => {
    await fill(w.locator('form.add-row'))
    await w.locator('form.add-row').getByRole('button', { name: '추가' }).click()
    await t.sleep(700)
  }
  // Hash: three fields in one key.
  await make('hash', 'edu:profile:1', 'name', '인턴')
  for (const [f, v] of [
    ['team', 'data'],
    ['floor', '7'],
  ])
    await addRow(async (form) => {
      await form.getByLabel('필드').fill(f)
      await form.getByLabel('값').fill(v)
    })
  // List: three items.
  await make('list', 'edu:recent', '로그인')
  for (const v of ['검색', '결제'])
    await addRow(async (form) => {
      await form.getByLabel('넣을 위치').selectOption('head')
      await form.getByLabel('원소').fill(v)
    })
  // Sorted set: three members, then u3's score raised to 390 in the table.
  await make('zset', 'edu:score', 'u1', '120')
  for (const [m, sc] of [
    ['u2', '340'],
    ['u3', '90'],
  ])
    await addRow(async (form) => {
      await form.getByLabel('멤버').fill(m)
      await form.getByLabel('점수').fill(sc)
    })
  const row = w.locator('tr', { hasText: 'u3' })
  await row.getByRole('button', { name: '수정' }).click()
  await row.getByLabel('새 점수').fill('390')
  await row.getByRole('button', { name: '저장' }).click()
  await t.sleep(900)
  await t.shot('edu-redis-types-zset')
  // Take all three away.
  for (const key of ['edu:profile:1', 'edu:recent', 'edu:score']) {
    await w.locator('.key', { hasText: key }).first().click()
    await t.sleep(600)
    await w.getByRole('button', { name: '삭제' }).first().click()
    await w.locator('.confirm').getByRole('button', { name: '삭제' }).click()
    await t.sleep(800)
  }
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

async function mongoAggregate(t) {
  await t.open('mongo')
  const w = t.win('Mongo 셸')
  await w
    .getByRole('button', { name: /people/ })
    .first()
    .click()
  await t.sleep(900)
  const bulkUpdate = async (filter, update) => {
    await w.locator('#mongo-filter').fill(filter)
    await w.getByRole('button', { name: '찾기' }).click()
    await t.sleep(700)
    await w.getByRole('button', { name: '맞는 문서 모두 고치기' }).click()
    await w.getByLabel('바꿀 내용 (업데이트 연산자)').fill(update)
    await w.locator('form.bulk button[type=submit]').click()
    await t.sleep(900)
  }
  await bulkUpdate('{ team: "data" }', '{ $set: { floor: 7 } }')
  await bulkUpdate('{}', '{ $unset: { tmp: "" } }')
  await bulkUpdate('{ tel: { $exists: true } }', '{ $rename: { tel: "phone" } }')
  await w.getByRole('tab', { name: '집계' }).click()
  await t.sleep(600)
  const stage = async (i, op, body) => {
    if ((await w.locator('li.stage').count()) <= i) await w.getByRole('button', { name: '+ 단계 추가' }).click()
    const li = w.locator('li.stage').nth(i)
    await li.getByLabel('단계 연산자').selectOption(op)
    await li.locator('textarea').fill(body)
    await li.locator('textarea').blur()
    await t.sleep(500)
  }
  await stage(0, '$match', '{ active: true }')
  await stage(1, '$group', '{ _id: "$team", n: { $sum: 1 } }')
  await stage(2, '$sort', '{ n: -1 }')
  await w.getByRole('button', { name: '실행', exact: true }).click()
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

async function duckWindow(t) {
  await t.open('duck')
  await t.win('분석 SQL').locator('textarea').first().waitFor()
  await t.sleep(3000)
  const f = "'~/edu-window/events.csv'"
  const count = `SELECT user_id, count(*) AS n FROM ${f} GROUP BY user_id ORDER BY n DESC`
  await duckCell(t, `COPY (${count}) TO '~/edu-window/counts.csv';`)
  await duckCell(
    t,
    `SELECT user_id, count(*) AS n, round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS pct FROM ${f} GROUP BY user_id ORDER BY n DESC;`,
  )
  await duckCell(
    t,
    `COPY (SELECT user_id, event_id, ts FROM (SELECT *, row_number() OVER (PARTITION BY user_id ORDER BY ts DESC) AS rn FROM ${f}) WHERE rn = 1 ORDER BY user_id) TO '~/edu-window/latest.csv';`,
  )
}

// ── Python: the notebook and the python3 tab ───────────────────────────────────────

async function python(t) {
  await t.open('python')
  const w = t.win('Python')
  await w.getByRole('tab', { name: '노트북' }).click()
  await w.getByRole('button', { name: '커널 정보 (버전)' }).click()
  await t.sleep(8000) // the kernel starts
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

async function pythonNotebook(t) {
  await t.open('python')
  const w = t.win('Python')
  await w.getByRole('tab', { name: '노트북' }).click()
  await t.sleep(500)
  const cells = w.locator('[data-py-cell] textarea')
  // Start from an empty notebook: one cell per idea, run with Shift+Enter (a new cell opens below).
  await w.locator('#py-file').fill('~/edu-python/new.py')
  const cell = async (code) => {
    const c = cells.last()
    await c.fill(code)
    await c.press('Shift+Enter')
    await t.sleep(2500)
  }
  await cell('visits = [120, 95, 143]\nsum(visits)')
  await cell('totals = {"home": 0, "map": 0}\ntotals["home"] += 120\ntotals')
  await cell(
    'import csv\nrows = list(csv.DictReader(open("/home/intern/edu-python/visits.csv", encoding="utf-8")))\nrows[0]',
  )
  await t.shot('edu-python-notebook-vars')
  // The function and the last line in cells of their own, saved as the .py file.
  for (const x of await cells.all()) await x.fill('')
  await cells
    .first()
    .fill(
      'import csv\n\ndef page_totals(path):\n    totals = {}\n    for row in csv.DictReader(open(path, encoding="utf-8")):\n        totals[row["page"]] = totals.get(row["page"], 0) + int(row["visits"])\n    return totals',
    )
  await cells.nth(1).fill('print(page_totals("visits.csv"))')
  await w.locator('#py-file').fill('~/edu-python/visits_report.py')
  await w.getByRole('button', { name: '.py 로 저장' }).click()
  await t.sleep(800)
  // Run the saved file: open it unchanged and 모두 실행 (= python3 visits_report.py in its folder).
  await w.getByRole('button', { name: '열기' }).click()
  await t.sleep(500)
  await w.getByRole('button', { name: '모두 실행' }).click()
  await t.sleep(3000)
}

// ── Kafka: Kafka UI only (reading as a group from the Messages tab) ──────────────────────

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
  // Read as the consumer group: the console consumer, from the Messages tab.
  await w.getByRole('button', { name: '컨슈머 그룹으로 읽기' }).click()
  await w.getByLabel('Consumer group').fill('edu-reader')
  await w.getByRole('button', { name: '그룹으로 읽기', exact: true }).click()
  await t.sleep(1200)
  await t.shot('edu-kafka-basics-group')
  await w.getByRole('button', { name: 'Consumers' }).first().click()
  await t.sleep(700)
  await w.locator('tr', { hasText: 'edu-reader' }).first().click() // describe: LAG 0
  await t.sleep(1000)
}

async function kafkaOffsets(t) {
  await t.open('kafka')
  const w = t.win('Kafka')
  const openGroup = async () => {
    await w.getByRole('button', { name: 'Consumers' }).first().click()
    await t.sleep(700)
    await w.locator('tr', { hasText: 'edu-counter' }).first().click() // describe: members · partitions
    await t.sleep(1000)
  }
  await openGroup()
  // Scale out and stop: the server admin app's service buttons (systemctl start · stop).
  const service = async (unit, name) => {
    await t.open('server')
    const s = t.win('서버 관리')
    await s.locator('li', { hasText: unit }).getByRole('button', { name, exact: true }).click()
    await t.sleep(1200)
  }
  await service('edu-counter@2', '시작')
  await t.open('kafka')
  await openGroup()
  await t.shot('edu-kafka-offsets-split')
  await service('edu-counter@1', '중지')
  await service('edu-counter@2', '중지')
  await t.open('kafka')
  await openGroup()
  await w.getByRole('button', { name: '오프셋 리셋' }).click()
  await w.locator('form.panel select').nth(1).selectOption('earliest')
  await w.locator('form.panel').getByRole('button', { name: '리셋' }).click()
  await t.sleep(1200)
}

// ── Spark: the Python notebook runs the app file, the Spark UI shows its jobs ─────────

async function spark(t) {
  await t.open('python')
  const w = t.win('Python')
  await w.getByRole('tab', { name: '노트북' }).click()
  await t.sleep(500)
  const open = async (file) => {
    await w.locator('#py-file').fill(`~/edu-spark/${file}`)
    await w.getByRole('button', { name: '열기' }).click()
    await t.sleep(500)
  }
  const runAll = async () => {
    await w.getByRole('button', { name: '모두 실행' }).click()
    await t.sleep(12000) // the kernel starts, then the job runs
  }
  await open('first.py')
  await runAll()
  await open('by_city.py')
  const cell = w.locator('[data-py-cell] textarea').first()
  const grouped = (await cell.inputValue()).replace(
    'by_city = orders  # TODO',
    'by_city = orders.groupBy("city").agg(F.sum("amount").alias("total"), F.count("*").alias("orders"))',
  )
  await cell.fill(grouped)
  await w.getByRole('button', { name: '.py 로 저장' }).click()
  await runAll()
  await cell.fill(grouped.replace('by_city.write', 'by_city.coalesce(1).write'))
  await w.getByRole('button', { name: '.py 로 저장' }).click()
  await runAll()
  await t.open('spark')
  await t.sleep(1500)
  await t.shot('edu-spark-basics-ui')
}

async function sparkSql(t) {
  await t.open('python')
  const w = t.win('Python')
  await w.getByRole('tab', { name: '노트북' }).click()
  await t.sleep(500)
  const done = await t.page.evaluate(async () => {
    const m = await window.__mod('/src/missions/training/sparkSql.ts')
    return [
      ['by_line.py', [[m.LINE_TODO, m.LINE_DONE]]],
      [
        'latest.py',
        [
          [m.LATEST_TODO, m.LATEST_DONE],
          ['-- TODO: 번호가 1 인 줄만', 'WHERE rn = 1'],
        ],
      ],
      ['daily.py', [[m.DAILY_TODO, m.DAILY_DONE]]],
    ]
  })
  for (const [file, edits] of done) {
    await w.locator('#py-file').fill(`~/edu-spark-sql/${file}`)
    await w.getByRole('button', { name: '열기' }).click()
    await t.sleep(500)
    const cell = w.locator('[data-py-cell] textarea').first()
    let text = await cell.inputValue()
    for (const [a, b] of edits) text = text.replace(a, () => b)
    await cell.fill(text)
    await w.getByRole('button', { name: '.py 로 저장' }).click()
    await w.getByRole('button', { name: '모두 실행' }).click()
    await t.sleep(9000)
    await t.shot(`edu-spark-sql-${file}`)
  }
  await t.open('spark')
  await t.sleep(1500)
  await t.shot('edu-spark-sql-ui')
}

// ── 데이터 모델링: the 분석 SQL notebook ─────────────────────────────────────────────

async function dwStar(t) {
  await t.open('duck')
  await t.win('분석 SQL').locator('textarea').first().waitFor()
  await t.sleep(3000)
  const d = (f) => `'~/edu-dw/${f}'`
  await duckCell(
    t,
    `COPY (SELECT DISTINCT customer_id, customer_name, city FROM ${d('sales_raw.csv')} ORDER BY customer_id) TO ${d('dim_customer.csv')};`,
  )
  await duckCell(
    t,
    `COPY (SELECT DISTINCT product_id, product_name, category, price FROM ${d('sales_raw.csv')} ORDER BY product_id) TO ${d('dim_product.csv')};`,
  )
  await duckCell(
    t,
    `COPY (SELECT order_id, strftime(ordered_at, '%Y%m%d') AS date_key, customer_id, product_id, qty, price * qty AS amount FROM ${d('sales_raw.csv')}) TO ${d('fact_sales.csv')};`,
  )
  await duckCell(
    t,
    `COPY (SELECT p.category, c.city, sum(f.amount) AS revenue FROM ${d('fact_sales.csv')} f JOIN ${d('dim_product.csv')} p USING (product_id) JOIN ${d('dim_customer.csv')} c USING (customer_id) GROUP BY ALL) TO ${d('by_category_city.csv')};`,
  )
}

// ── Airflow: the 코드 app for the DAG file, the Airflow app's buttons for runs ────────

async function airflow(t) {
  await t.open('airflow')
  const w = t.win('Airflow')
  await w.getByRole('button', { name: '실행 (Trigger DAG)' }).waitFor({ timeout: 30000 })
  await w.getByLabel('실행할 날짜').fill('2026-03-01')
  await w.getByRole('button', { name: '실행 (Trigger DAG)' }).click()
  await t.sleep(4000)
  await t.shot('edu-airflow-basics-first')
  // The order, written in the 코드 app.
  await t.open('editor')
  const e = t.win('코드')
  const field = e.getByLabel('열 파일')
  await field.fill('~/airflow/dags/edu_visits.py')
  await field.press('Enter')
  await t.sleep(600)
  const text = await e.locator('textarea').inputValue()
  await e
    .locator('textarea')
    .fill(
      text.replace(
        '    # TODO: extract → transform → load 순서로 이어요',
        '    extract_task >> transform_task >> load_task',
      ),
    )
  await e.locator('textarea').press('Control+s')
  await t.sleep(800)
  await t.open('airflow')
  const a = t.win('Airflow')
  await a.getByRole('button', { name: 'extract 2026-03-01' }).click({ timeout: 30000 })
  await a.getByLabel('뒤 작업도 (Downstream)').check()
  await a.getByRole('button', { name: '지우고 다시 실행 (Clear)' }).click()
  await t.sleep(4000)
  await a.getByLabel('백필 시작').fill('2026-03-02')
  await a.getByLabel('백필 끝').fill('2026-03-04')
  await a.getByRole('button', { name: '백필 (Backfill)' }).click()
  await t.sleep(6000)
  await t.shot('edu-airflow-basics-grid')
}

async function airflowHolidays(t) {
  const { edits, src, broken } = await t.page.evaluate(async () => {
    const x = await window.__mod('/src/missions/airflowHolidays.ts')
    const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
    return {
      edits: x.airflowHolidays.solution.filter((s) => s.edit).map((s) => s.edit),
      src: await mainWorkspace.disk.readText(x.DAG_FILE),
      broken: (await mainWorkspace.disk.pfs.readdir('/srv/bank/resend'))[0].slice(0, 10),
    }
  })
  let text = src
  const put = async (...es) => {
    for (const e of es) text = text.replace(e.find, () => e.replace)
    await editFile(t, '~/airflow/dags/bank_recon.py', text)
    await t.open('airflow')
    const w = t.win('Airflow')
    await w.getByLabel('DAG', { exact: true }).selectOption('bank_recon', { timeout: 30000 })
    return w
  }
  const clear = async (w, ds) => {
    await w.getByRole('button', { name: new RegExp(`^${ds} 실행`) }).click({ timeout: 30000 })
    await w.getByRole('button', { name: '이 날 전체 다시 실행 (Clear)' }).click()
    await t.sleep(3500)
  }
  let w = await put(edits[0], edits[1])
  await clear(w, '2026-04-18')
  await t.shot('airflow-holiday-branch-skip')
  w = await put(edits[2])
  await clear(w, '2026-04-18')
  w = await put(edits[3])
  await clear(w, '2026-04-18')
  await clear(w, broken)
  await t.shot('airflow-holiday-branch-alert')
  await t.page.evaluate(async (day) => {
    const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
    const d = mainWorkspace.disk
    await d.writeText(`/srv/bank/${day}.csv`, await d.readText(`/srv/bank/resend/${day}.csv`))
  }, broken)
  await w.getByLabel('백필 시작').fill('2026-04-13')
  await w.getByLabel('백필 끝').fill('2026-04-19')
  await w.getByLabel('성공한 날도 다시').check()
  await w.getByRole('button', { name: '백필 (Backfill)' }).click()
  await t.sleep(9000)
}

// ── Docker: the 코드 app for the Dockerfile, the Docker app's build · run buttons ────────

async function fileGate(t) {
  const { edits, bad } = await t.page.evaluate(async () => {
    const x = await window.__mod('/src/missions/fileGate.ts')
    const { mainWorkspace } = await window.__mod('/src/game/workspaces.ts')
    const { disk } = mainWorkspace
    return {
      edits: await Promise.all(
        x.fileGate.solution
          .filter((s) => s.edit)
          .map(async ({ edit: e }) => (await disk.readText(e.file)).replace(e.find, () => e.replace)),
      ),
      bad: (await disk.pfs.readdir(`${x.GATE}/resend`))[0],
    }
  })
  const type = async (...lines) => {
    for (const line of lines) {
      await t.page.keyboard.type(line, { delay: 25 })
      await t.page.keyboard.press('Enter')
      await t.sleep(900)
    }
  }
  const terminal = async (...lines) => {
    await t.open('terminal')
    await t.win('터미널').locator('.xterm').first().click()
    await type('cd ~/file-gate', ...lines)
  }
  // An `if` over several lines: the prompt waits with > until its fi.
  await terminal('./check.sh inbox; echo $?', 'for f in inbox/*.csv; do', 'if [ -s "$f" ]; then', 'head -1 "$f"')
  await t.shot('file-gate-script-more')
  await type('fi', 'done')
  await editFile(t, '~/file-gate/check.sh', edits[0])
  await terminal('./check.sh inbox; echo $?')
  await t.shot('file-gate-script-check')
  await editFile(t, '~/file-gate/run.sh', edits[1])
  await terminal('./run.sh', `mv inbox/${bad} hold/`, `cp resend/${bad} inbox/`, './run.sh', 'cat loaded.csv')
  await t.settle()
}

async function dockerBasics(t) {
  await t.open('docker')
  const w = t.win('Docker')
  await w.getByRole('tab', { name: /이미지/ }).click()
  await t.sleep(800)
  await t.open('editor')
  const e = t.win('코드')
  const field = e.getByLabel('열 파일')
  await field.fill('~/edu-docker/Dockerfile')
  await field.press('Enter')
  await t.sleep(600)
  const text = await e.locator('textarea').inputValue()
  await e
    .locator('textarea')
    .fill(text.replace('# TODO: 컨테이너가 시작하면 돌 명령 (CMD) 을 써요', 'CMD ["python", "hello.py"]'))
  await e.locator('textarea').press('Control+s')
  await t.sleep(800)
  await t.open('docker')
  const d = t.win('Docker')
  await d.getByRole('tab', { name: '빌드' }).click()
  await d.getByLabel('빌드할 폴더').fill('~/edu-docker')
  await d.getByLabel('이미지 이름과 태그').fill('edu-hello:1.0')
  await d.getByRole('button', { name: '빌드', exact: true }).click()
  await t.sleep(1500)
  await t.shot('edu-docker-basics-build')
  await d.getByRole('tab', { name: /이미지/ }).click()
  await d.getByRole('button', { name: 'edu-hello:1.0' }).click()
  await d.getByRole('button', { name: '실행', exact: true }).click()
  await t.sleep(4000)
  await d.getByLabel('환경 변수').fill('RUN_DATE=2026-03-01')
  await d.getByLabel('붙일 내 폴더').fill('~/edu-docker/data')
  await d.getByRole('button', { name: '실행', exact: true }).click()
  await t.sleep(4000)
  await t.shot('edu-docker-basics-run')
}

async function kubeBasics(t) {
  await t.open('kube')
  const w = t.win('Kubernetes')
  await w.getByRole('tab', { name: '노드' }).click()
  await t.sleep(800)
  await w.getByLabel('YAML 파일').fill('~/edu-k8s/web.yaml')
  await w.getByRole('button', { name: '적용 (apply)' }).click()
  await t.sleep(4000)
  await w.getByRole('tab', { name: /^파드/ }).click()
  await t.shot('edu-k8s-basics-apply')
  await w.getByRole('tab', { name: /^디플로이먼트/ }).click()
  await w.getByRole('button', { name: 'edu-web' }).click()
  await w.getByLabel('파드 수').fill('3')
  await w.getByRole('button', { name: '늘리기 · 줄이기 (scale)' }).click()
  await t.sleep(4000)
  await w.getByRole('tab', { name: /^파드/ }).click()
  await w.getByRole('table', { name: '파드 목록' }).getByRole('button').first().click()
  await t.sleep(800)
  await w.getByRole('button', { name: '파드 지우기 (delete)' }).click()
  await t.sleep(4000)
  await w.getByRole('table', { name: '파드 목록' }).getByRole('button').first().click()
  await t.sleep(1500)
  await t.shot('edu-k8s-basics-pod')
}

// ── 통계: pandas in the Python notebook, the 공정 관리도 app, the answer in the 코드 app ──────

async function spcBasics(t) {
  await t.open('python')
  const w = t.win('Python')
  await w.getByRole('tab', { name: '노트북' }).click()
  await t.sleep(500)
  await w.locator('#py-file').fill('~/edu-spc/summary.py')
  await w.getByRole('button', { name: '열기' }).click()
  await t.sleep(500)
  const cell = w.locator('[data-py-cell] textarea').first()
  await cell.fill(
    (await cell.inputValue()).replace(
      'by_chamber = df  # TODO',
      'by_chamber = df.groupby("chamber")["thickness"].agg(["mean", "std"])',
    ),
  )
  await w.getByRole('button', { name: '.py 로 저장' }).click()
  await w.getByRole('button', { name: '모두 실행' }).click()
  await t.sleep(12000)
  await t.shot('edu-spc-basics-pandas')
  await t.open('spc')
  const s = t.win('공정 관리도')
  await s.getByLabel('CSV 파일').fill('~/edu-spc/thickness.csv')
  await s.getByRole('button', { name: '불러오기' }).click()
  await t.sleep(600)
  await s.getByRole('button', { name: '그리기' }).click()
  await t.sleep(800)
  await s.getByLabel('조건 1 열').selectOption('chamber')
  await s.getByLabel('조건 1 값').selectOption('B')
  await s.getByRole('button', { name: '그리기' }).click()
  await t.sleep(800)
  await t.shot('edu-spc-basics-chart')
  const start = await s.getByLabel('처음 벗어난 곳').locator('strong').innerText()
  await t.open('editor')
  const e = t.win('코드')
  const field = e.getByLabel('열 파일')
  await field.fill('~/edu-spc/answer.txt')
  await field.press('Enter')
  await t.sleep(600)
  await e.locator('textarea').fill(start + '\n')
  await e.locator('textarea').press('Control+s')
  await t.sleep(1500)
}

// ── HDFS: the HDFS app's file browser (mkdir, put, a file's blocks, rm to the trash) ─────────

async function hdfsBasics(t) {
  await t.open('hdfs')
  const w = t.win('HDFS')
  await w.getByLabel('새 폴더 이름').fill('edu')
  await w.getByRole('button', { name: '폴더 만들기' }).click()
  await t.sleep(600)
  await w.getByRole('table', { name: '파일 목록' }).getByRole('button', { name: '열기' }).first().click()
  await t.sleep(400)
  await w.getByLabel('올릴 파일').fill('~/edu-hdfs/visits.csv')
  await w.getByRole('button', { name: '올리기' }).click()
  await t.sleep(800)
  await w.getByRole('button', { name: 'visits.csv' }).click()
  await t.sleep(1200)
  await t.shot('edu-hdfs-basics-blocks')
  await w.getByRole('button', { name: '지우기' }).click()
  await t.sleep(800)
  await w.getByRole('button', { name: '휴지통 보기' }).click()
  await t.sleep(800)
  await w.getByRole('tab', { name: /데이터노드/ }).click()
  await t.sleep(1200)
  await t.shot('edu-hdfs-basics-nodes')
}

// ── 클라우드: the 클라우드 콘솔 only (S3 bucket, upload, all keys, IAM simulator, the bill) ──────

async function cloudBasics(t) {
  await t.open('console')
  const w = t.win('클라우드 콘솔')
  await w.getByLabel('새 버킷 이름').fill('mc-edu-intern')
  await w.getByRole('button', { name: '버킷 만들기' }).click()
  await t.sleep(600)
  await w.getByRole('button', { name: 'mc-edu-intern' }).click()
  await t.sleep(400)
  await w.getByLabel('올릴 파일').fill('~/edu-cloud/sales.csv')
  await w.getByLabel('키', { exact: true }).fill('reports/2026-03/sales.csv')
  await w.getByRole('button', { name: '올리기' }).click()
  await t.sleep(800)
  await w.getByLabel('전체 키 보기').check()
  await t.sleep(1200)
  await t.shot('edu-cloud-basics-s3')
  await w.getByRole('tab', { name: 'IAM' }).click()
  await t.sleep(600)
  await w.getByRole('button', { name: 'analyst' }).click()
  await w.getByRole('button', { name: '시험', exact: true }).click()
  await t.sleep(1200)
  await t.shot('edu-cloud-basics-iam')
  await w.getByRole('tab', { name: '비용' }).click()
  await t.sleep(1200)
  await t.shot('edu-cloud-basics-cost')
}

// ── Terraform: the console's Terraform tab, with main.tf changed in the 코드 app ─────────────

async function tfTab(t, folder) {
  await t.open('console')
  const w = t.win('클라우드 콘솔')
  await w.getByRole('tab', { name: 'Terraform' }).click()
  await t.sleep(500)
  await w.getByLabel('Terraform 폴더').fill(folder)
  await w.getByLabel('Terraform 폴더').press('Tab')
  await t.sleep(500)
  return {
    w,
    press: async (name) => {
      await w.getByRole('button', { name, exact: true }).click()
      await t.sleep(900)
    },
    take: async (to, id) => {
      await w.getByLabel('가져올 주소').fill(to)
      await w.getByLabel('가져올 id').fill(id)
      await w.getByRole('button', { name: 'import' }).click()
      await t.sleep(900)
    },
    said: () => w.getByRole('log', { name: 'terraform 결과' }).innerText(),
  }
}

async function terraformBasics(t) {
  const file = '~/edu-terraform/main.tf'
  const m = await t.page.evaluate(async () => {
    const x = await window.__mod('/src/missions/training/terraform.ts')
    return x.EDU_MAIN.replace(x.TAG_TODO, x.TAG_DONE)
  })
  let tf = await tfTab(t, '~/edu-terraform')
  await tf.press('init')
  await tf.press('plan')
  await t.shot('edu-terraform-plan')
  await tf.press('apply')
  await tf.press('state list')
  await editFile(t, file, m)
  tf = await tfTab(t, '~/edu-terraform')
  await tf.press('plan')
  await tf.press('apply')
  await tf.w.getByRole('tab', { name: 'S3' }).click()
  await tf.w.getByRole('button', { name: 'mc-edu-tf' }).click()
  await tf.w.getByRole('tab', { name: '권한' }).click()
  for (const box of await tf.w.getByRole('checkbox').all()) await box.uncheck()
  await tf.w.getByRole('button', { name: '공개 차단 저장' }).click()
  await t.sleep(900)
  await tf.w.getByRole('tab', { name: 'Terraform' }).click()
  await t.sleep(700)
  await tf.press('plan')
  await t.shot('edu-terraform-drift')
  await tf.press('apply')
  await tf.press('plan')
}

async function terraformHandmade(t) {
  const edits = await t.page.evaluate(async () => {
    const x = await window.__mod('/src/missions/terraformHandmade.ts')
    return x.terraformHandmade.solution.filter((s) => s.edit).map((s) => s.edit)
  })
  const dir = '~/infra-exchange'
  const name = 'mc-partner-exchange'
  let tf = await tfTab(t, dir)
  await tf.press('init')
  await tf.take('aws_s3_bucket.exchange', name)
  await tf.press('plan')
  await t.shot('terraform-handmade-tags')
  let text = edits[0].replace
  await editFile(t, `${dir}/main.tf`, text)
  tf = await tfTab(t, dir)
  await tf.take('aws_s3_bucket_public_access_block.exchange', name)
  await tf.take('aws_s3_bucket_lifecycle_configuration.exchange', name)
  await tf.press('plan')
  await t.shot('terraform-handmade-same')
  for (const e of edits.slice(1)) text = text.replace(e.find, () => e.replace)
  await editFile(t, `${dir}/main.tf`, text)
  tf = await tfTab(t, dir)
  await tf.press('plan')
  await t.shot('terraform-handmade-change')
  await tf.press('apply')
}

async function terraformRename(t) {
  const spec = await t.page.evaluate(async () => {
    const { toolsTerraform } = await window.__mod('/src/missions/black/toolsTerraform.ts')
    const { deal } = await window.__mod('/src/missions/black/deal.ts')
    return toolsTerraform[0]
      .at(deal.now)
      .steps.flatMap((s) => s.solve)
      .filter((x) => x.edit)
      .map((x) => x.edit)
  })
  const dir = '~/black/black-rename-only'
  let tf = await tfTab(t, dir)
  await tf.press('init')
  await tf.press('plan')
  const id = /ID:\s+(\S+)/.exec(await tf.said())[1]
  await tf.w.getByLabel('잠금 ID').fill(id)
  await tf.press('force-unlock')
  await tf.press('plan')
  await t.shot('black-rename-only-plan')
  await editFile(t, `${dir}/answers/destroy.txt`, `${/(\d+) to destroy/.exec(await tf.said())[1]}\n`)
  let text = spec[0].replace
  await editFile(t, `${dir}/main.tf`, text)
  tf = await tfTab(t, dir)
  await tf.press('plan')
  await t.shot('black-rename-only-moved')
  for (const e of spec.slice(1)) text = text.replace(e.find, () => e.replace)
  await editFile(t, `${dir}/main.tf`, text)
  tf = await tfTab(t, dir)
  await tf.press('plan')
  await tf.press('apply')
  await tf.press('plan')
}

// ── ERD: the ERD 편집기 (import, form edits, drawing lines by clicking columns, apply) ─────────

async function erd(t) {
  await t.open('erd')
  const w = t.win('ERD 편집기')
  const path = w.getByLabel('파일 경로')
  const svg = w.getByRole('img', { name: 'ERD 그림' })
  const column = (table, col) =>
    svg
      .locator('g.table')
      .filter({ has: t.page.locator('text.title', { hasText: new RegExp(`^${table}$`) }) })
      .locator('g.col')
      .filter({ hasText: new RegExp(`^(PK|FK)?${col}\\??`) })
  const pickTable = (table) =>
    svg.locator('text.title', { hasText: new RegExp(`^${table}$`) }).dispatchEvent('pointerdown')
  const save = async () => {
    await w.getByRole('button', { name: /^저장/ }).click()
    await t.sleep(600)
  }
  // 1) the company DB as an ERD
  await w.getByRole('button', { name: 'DB 에서 가져오기' }).click()
  await t.sleep(2500)
  await path.fill('~/edu-erd/company.dbml')
  await save()
  await t.shot('edu-erd-basics-import')
  // 2) open the shop, products.id becomes the key (form)
  await path.fill('~/edu-erd/shop.dbml')
  await w.getByRole('button', { name: '열기' }).click()
  await t.sleep(600)
  await pickTable('products')
  await t.sleep(300)
  await w.getByLabel('id PK').check()
  await w.getByLabel('id 자동 증가').check()
  await save()
  // 3) orders.customer_id → customers.id by clicking two columns
  await w.getByRole('button', { name: '관계 잇기' }).click()
  await column('orders', 'customer_id').click()
  await column('customers', 'id').click()
  await save()
  // 4) remove the <> line, add order_items with a composite key and two lines
  await svg.locator('g.rel[data-kind="<>"] path.hit').dispatchEvent('click')
  await t.sleep(300)
  await w.getByRole('button', { name: '관계 지우기' }).click()
  await w.getByLabel('새 표 이름').fill('order_items')
  await w.getByRole('button', { name: '+ 표' }).click()
  await t.sleep(300)
  await w.getByLabel('id 열 지우기').click()
  for (const [name, pk] of [
    ['order_id', true],
    ['product_id', true],
    ['qty', false],
  ]) {
    await w.getByLabel('새 열 이름').fill(name)
    const box = w.locator('.add input[type=checkbox]').first()
    if (pk) await box.check()
    else await box.uncheck()
    await w.getByRole('button', { name: '+ 열' }).click()
    await t.sleep(200)
  }
  for (const [col, table] of [
    ['order_id', 'orders'],
    ['product_id', 'products'],
  ]) {
    await w.getByRole('button', { name: '관계 잇기' }).click()
    await column('order_items', col).click()
    await column(table, 'id').click()
  }
  await save()
  await t.shot('edu-erd-basics-drawing')
  // 5) SQL, then apply
  await w.getByRole('button', { name: 'SQL', exact: true }).click()
  await w.getByRole('button', { name: 'DB 에 적용' }).click()
  await t.sleep(1500)
  await w.locator('.canvas').evaluate((el) => el.scrollTo(0, 0))
  await t.shot('edu-erd-basics-applied')
}

// ── 회사 문서 1: 문서 작업실 (새 문서 → 섹션 칸 → 검토 받기) ──

/** Make a document from a template in 문서 작업실, fill every section box, save, then 검토 받기. */
async function docFill(t, kind, path, filled) {
  const w = t.win('문서 작업실')
  await w.getByLabel('문서 템플릿').selectOption(kind)
  await w.getByLabel('문서 저장할 곳').fill(path)
  await w.getByRole('button', { name: '만들기' }).click()
  await t.sleep(800)
  const parts = await t.page.evaluate(async (doc) => (await window.__mod('/src/docs/check.ts')).splitDoc(doc), filled)
  const boxes = w.locator('.form textarea')
  await boxes.nth(0).fill(parts.head)
  for (const [i, s] of parts.sections.entries()) await boxes.nth(i + 1).fill(s.body.replace(/^\n/, ''))
  await w.getByRole('button', { name: '저장', exact: true }).click()
  await t.sleep(600)
  await w.getByRole('button', { name: '검토 받기' }).click()
  await t.sleep(800)
}

/** A rank change opens the floor once to show the new seat: back to the desk and log in first. */
async function toDesk(t) {
  await t.page
    .getByRole('button', { name: '내 자리로 돌아가기' })
    .click({ timeout: 2000 })
    .catch(() => {})
  await t.sleep(1500)
  await t.page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.view = 'computer'
  })
  await t.sleep(800)
  await t.page
    .getByRole('button', { name: '로그인' })
    .click({ timeout: 2000 })
    .catch(() => {})
  await t.sleep(1500)
}

async function docPlan(t) {
  await toDesk(t)
  await t.open('docs')
  const m = await t.page.evaluate(async () => {
    const d = await window.__mod('/src/missions/training/docPlan.ts')
    return { plan: d.PLAN_FILLED, minutes: d.MINUTES_FILLED }
  })
  await t.win('문서 작업실').getByRole('button', { name: '만들기' }).waitFor()
  await docFill(t, 'plan', '~/edu-docs/plan.md', m.plan)
  await t.win('문서 작업실').getByRole('button', { name: 'request.txt' }).click()
  await t.sleep(400)
  await docFill(t, 'minutes', '~/edu-docs/minutes.md', m.minutes)
}

// ── 회사 문서 2: 문서 작업실 다이어그램 탭 (상자 · 화살표 · 묶음 · 참가자 · 메시지 버튼) ──

async function diagramNew(t, kind, path, text) {
  const w = t.win('문서 작업실')
  await w.getByLabel('그림 템플릿').selectOption(kind)
  await w.getByLabel('그림 저장할 곳').fill(path)
  await w.getByRole('button', { name: '만들기' }).last().click()
  await t.sleep(800)
  await w.getByLabel('Mermaid 글').fill(text)
  await t.sleep(300)
}
async function addBox(w, id, label, shape = 'rect') {
  await w.getByLabel('상자 이름').fill(id)
  await w.getByLabel('상자 글').fill(label)
  await w.getByLabel('상자 모양').selectOption(shape)
  await w.getByRole('button', { name: '상자 더하기' }).click()
}
async function addArrow(w, from, to, label = '') {
  await w.getByLabel('화살표 시작').selectOption(from)
  await w.getByLabel('화살표 끝').selectOption(to)
  await w.getByLabel('화살표 라벨').fill(label)
  await w.getByRole('button', { name: '화살표 더하기' }).click()
}
async function addGroup(w, id, title, nodes) {
  await w.getByLabel('묶음 이름').fill(id)
  await w.getByLabel('묶음 제목').fill(title)
  for (const n of nodes)
    await w
      .locator('label.pick', { hasText: new RegExp(`^\\s*${n}\\s*$`) })
      .locator('input')
      .check()
  await w.getByRole('button', { name: '묶음 더하기' }).click()
}
async function drawSave(t) {
  await t.win('문서 작업실').getByRole('button', { name: '그림 저장 (mmdc)' }).click()
  await t.sleep(900)
}

async function docDiagram(t) {
  await toDesk(t)
  await t.open('docs')
  const w = t.win('문서 작업실')
  await w.getByRole('button', { name: '다이어그램' }).click()
  await t.sleep(500)

  await diagramNew(t, 'flow', '~/edu-diagram/batch-flow.mmd', 'flowchart TD\n')
  await addBox(w, 'start', '새벽 5시', 'stadium')
  await addBox(w, 'read', '복제 DB 에서 어제 주문 읽기')
  await addBox(w, 'q', '주문이 있나?', 'diamond')
  await addBox(w, 'alert', '담당자에게 알림')
  await addBox(w, 'agg', '매출 집계')
  await addBox(w, 'save', 'daily_sales 저장', 'db')
  await addBox(w, 'dash', '대시보드 새로 고침')
  await addArrow(w, 'start', 'read')
  await addArrow(w, 'read', 'q')
  await addArrow(w, 'q', 'alert', '없음')
  await addArrow(w, 'q', 'agg', '있음')
  await addArrow(w, 'agg', 'save')
  await addArrow(w, 'save', 'dash')
  await drawSave(t)
  await t.shot('edu-doc-diagram-flow')

  await diagramNew(
    t,
    'arch',
    '~/edu-diagram/architecture.mmd',
    'flowchart LR\n  user([사용자]) --> web[웹 서버] --> api[주문 API] --> db[(주문 DB)]\n  db -->|복제| replica[(복제 DB)]\n  batch[배치 서버] -->|새벽 읽기| replica\n  batch --> dash[대시보드]\n',
  )
  await addGroup(w, 'svc', '서비스', ['web', 'api'])
  await addGroup(w, 'data', '데이터', ['db', 'replica'])
  await addGroup(w, 'batchArea', '배치', ['batch', 'dash'])
  await drawSave(t)
  await t.shot('edu-doc-diagram-arch')

  await diagramNew(
    t,
    'seq',
    '~/edu-diagram/login-seq.mmd',
    'sequenceDiagram\n  actor U as 사용자\n  participant App as 앱\n',
  )
  for (const p of ['API', 'DB', 'Redis']) {
    await w.getByLabel('참가자 이름').fill(p)
    await w.getByRole('button', { name: '참가자 더하기' }).click()
  }
  for (const [from, to, text, reply] of [
    ['U', 'App', '로그인 누름', false],
    ['App', 'API', 'POST /login', false],
    ['API', 'DB', '회원 찾기', false],
    ['DB', 'API', '회원 정보', true],
    ['API', 'Redis', '세션 저장', false],
    ['API', 'App', '200 + 토큰', true],
    ['App', 'U', '홈 화면', true],
  ]) {
    await w.getByLabel('보내는 쪽').selectOption(from)
    await w.getByLabel('받는 쪽').selectOption(to)
    await w.getByLabel('메시지 글').fill(text)
    await w.getByLabel('응답 (점선)').setChecked(reply)
    await w.getByRole('button', { name: '메시지 더하기' }).click()
  }
  await drawSave(t)
}

// ── 회사 문서 3: 문서 작업실 대시보드 탭 (패널 카드 · 저장 · 검사) ──

async function docDashboard(t) {
  await toDesk(t)
  await t.open('docs')
  const w = t.win('문서 작업실')
  await w.getByRole('button', { name: '대시보드', exact: true }).click()
  await t.sleep(500)
  await w.getByLabel('대시보드 저장할 곳').fill('~/edu-dash/dashboard.json')
  await w.getByRole('button', { name: '만들기' }).click()
  await t.sleep(2500)
  const q = {
    yesterday: "SELECT sum(amount) AS revenue FROM 'orders.csv' WHERE ordered_on = '2026-03-14' AND status = 'paid'",
    perDay: "SELECT ordered_on, count(*) AS orders FROM 'orders.csv' GROUP BY ordered_on ORDER BY ordered_on",
    byCategory:
      "SELECT category, sum(amount) AS revenue FROM 'orders.csv' WHERE status = 'paid' GROUP BY category ORDER BY revenue DESC",
    failRate:
      "SELECT round(100.0 * count(*) FILTER (WHERE status = 'failed') / count(*), 1) AS fail_rate FROM 'batch_runs.csv'",
  }
  const panel = async (i, title, type, sql, unit) => {
    await w.getByLabel(`패널 ${i} 제목`).fill(title)
    await w.getByLabel(`패널 ${i} 종류`).selectOption(type)
    await w.getByLabel(`패널 ${i} SQL`).fill(sql)
    await w.getByLabel(`패널 ${i} 단위`).fill(unit)
  }
  await w.getByLabel('대시보드 제목').fill('주문 일 집계 현황')
  await panel(1, '어제 매출', 'stat', q.yesterday, '원')
  await w.getByRole('button', { name: '저장', exact: true }).click()
  await t.sleep(3000)
  for (const [i, title, type, sql, unit] of [
    [2, '일별 주문 수', 'timeseries', q.perDay, '건'],
    [3, '분류별 매출', 'barchart', q.byCategory, '원'],
    [4, '배치 실패율', 'stat', q.failRate, '%'],
  ]) {
    await w.getByRole('button', { name: '패널 더하기' }).click()
    await panel(i, title, type, sql, unit)
  }
  await w.getByLabel('패널 4 기준선').fill('5')
  await w.getByLabel('패널 4 기준선').press('Tab')
  await w.getByRole('button', { name: '저장', exact: true }).click()
  await t.sleep(3000)
  await w.getByRole('button', { name: '검사 (dash check)' }).click()
  await t.sleep(3000)
}

// ── 그룹웨어: the first morning, access requests, change requests ──
async function groupware(t, tab) {
  await t.open('groupware')
  const w = t.win('그룹웨어')
  const card = w.locator('form.card')
  if (await card.count()) {
    await w.getByLabel('비밀번호').fill(MY_PASSWORD)
    await w.getByRole('button', { name: '로그인' }).click()
    await t.sleep(500)
    // Not changed yet (a training played on its own): the temporary password from the mail.
    if (await card.count()) {
      await w.getByLabel('비밀번호').fill(await w.locator('.mail code').nth(1).innerText())
      await w.getByRole('button', { name: '로그인' }).click()
      await t.sleep(500)
    }
  }
  if (tab) await w.getByRole('button', { name: tab }).click()
  await t.sleep(400)
  return w
}

async function firstDay(t) {
  const w = await groupware(t, '내 계정')
  await w.getByLabel('새 비밀번호').fill('짧다1!')
  await t.shot('edu-first-day-rule')
  await w.getByLabel('새 비밀번호').fill(MY_PASSWORD)
  await w.getByLabel('한 번 더').fill(MY_PASSWORD)
  await w.getByRole('button', { name: '바꾸기' }).click()
  await t.sleep(700)
  await w.getByRole('button', { name: '정보보안 서약' }).click()
  for (const b of await w.locator('.item button.title').all()) {
    await b.click()
    await t.sleep(200)
  }
  await w.getByRole('button', { name: '서명하기' }).click()
  await t.sleep(700)
  await t.shot('edu-first-day-pledge')
  await w.getByRole('button', { name: /^VPN/ }).click()
  await w.getByLabel('비밀번호').fill(MY_PASSWORD)
  await w.getByRole('button', { name: '연결', exact: true }).click()
  await t.sleep(700)
}

async function askAccess(t, kind, reason, days) {
  const w = await groupware(t, '권한 신청')
  await w.getByLabel('종류').selectOption(kind)
  await w.getByLabel('사유').fill(reason)
  await w.getByLabel('기한 (일)').fill(String(days))
  await w.getByRole('button', { name: '신청', exact: true }).click()
  await t.sleep(900)
}

async function changeRequest(t) {
  const w = await groupware(t, '배포 승인')
  await t.sleep(600)
  const ask = async (what, impact, rollback, hotfix) => {
    await w.getByLabel('무엇을 바꾸나').fill(what)
    await w.getByLabel(/^영향/).fill(impact)
    await w.getByLabel('되돌리기 방법').fill(rollback)
    await w.getByLabel(/핫픽스/).setChecked(hotfix)
    await w.getByRole('button', { name: '요청', exact: true }).click()
    await t.sleep(900)
  }
  await ask(
    '버스 도착 캐시 시간을 30초에서 10초로 줄임 (commute-api 1.4.2)',
    '맑은 출근길 앱 버스 도착 화면, 배포 중 30초 재시작, 사용자 적은 14시',
    '이전 이미지 태그 1.4.1 로 롤백 후 재시작 (5분)',
    false,
  )
  await ask(
    '장애 수정: 버스 API 타임아웃 오류로 504, 캐시 폴백 켬',
    '버스 도착 화면만, 재시작 30초',
    '설정 되돌리고 재시작 (revert)',
    true,
  )
}

// ── 이슈 트래커 · CI: cards, commits and the Actions tab ──

/** Change a file in the code app: replace one piece of what is there. */
async function changeFile(t, path, find, replace) {
  await t.open('editor')
  const w = t.win('코드')
  await w.getByLabel('열 파일').fill(path)
  await w.getByLabel('열 파일').press('Enter')
  await t.sleep(700)
  const area = w.locator('textarea')
  const text = await area.inputValue()
  if (!text.includes(find)) throw new Error(`${path}: 고칠 곳이 없음 (${find})`)
  await area.fill(text.replace(find, () => replace))
  await area.press('Control+s')
  await t.sleep(800)
}

async function openRepo(t, path) {
  await t.open('git')
  await gitTab(t, '저장소')
  const w = t.win('소스 제어')
  await w.getByLabel('열 폴더').fill(path)
  await w.getByRole('button', { name: '열기', exact: true }).click()
  await t.sleep(1000)
  return w
}

async function ticketBasics(t) {
  await t.open('tickets')
  let w = t.win('이슈 트래커')
  await w.locator('button.card', { hasText: 'DTV-100' }).click()
  await w.getByRole('button', { name: /진행 중/ }).click()
  await t.sleep(700)
  await changeFile(t, '~/ticket-practice/README.md', '등굽', '등급')
  await openRepo(t, '~/ticket-practice')
  await gitCommit(t, 'fix: DTV-100 README 오타 수정')
  await t.open('tickets')
  w = t.win('이슈 트래커')
  await w.locator('button.card', { hasText: 'DTV-100' }).click()
  await w.getByPlaceholder('무엇을 했는지 한 줄').fill('README 오타 수정, 커밋 fix: DTV-100')
  await w.getByRole('button', { name: '댓글 달기' }).click()
  await t.sleep(700)
  await w.getByRole('button', { name: /리뷰/ }).click()
  await t.sleep(700)
}

async function ciBasics(t) {
  const branch = 'practice/ci-red'
  await t.open('editor')
  const code = t.win('코드')
  await code.getByLabel('열 파일').fill('~/ci-practice/.github/workflows/ci.yml')
  await code.getByLabel('열 파일').press('Enter')
  await t.sleep(1200)
  const push = async () => {
    await gitTab(t, '브랜치')
    await t.win('소스 제어').getByRole('button', { name: 'push', exact: true }).click()
    await t.sleep(2500)
  }
  const w = await openRepo(t, '~/ci-practice')
  await gitTab(t, '브랜치')
  await w.locator('li', { hasText: branch }).getByRole('button', { name: '이동' }).click()
  await t.sleep(900)
  await push()
  await gitTab(t, 'Actions')
  await t.sleep(1200)
  await t.shot('edu-ci-basics-red')
  await changeFile(t, '~/ci-practice/config/dust-grade.properties', 'grade.normal.max=75', 'grade.normal.max=80')
  await openRepo(t, '~/ci-practice')
  await gitCommit(t, 'fix: 보통 기준을 환경부 기준 80으로')
  await push()
  await gitTab(t, 'Actions')
  await t.sleep(900)
  await t.shot('edu-ci-basics-green')
  const last = "grep '^grade.bad.max=150$' config/dust-grade.properties\n"
  await changeFile(
    t,
    '~/ci-practice/.github/workflows/ci.yml',
    last,
    `${last}  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 빈 값 찾기
        run: |
          ! grep -E '=$' config/dust-grade.properties
`,
  )
  await openRepo(t, '~/ci-practice')
  await gitCommit(t, 'ci: 린트 잡 추가')
  await push()
  await gitTab(t, 'Actions')
  await t.sleep(900)
}

// ── 서버: keys, logging in from the list, the terminal tab; vim and psql in the terminal app ──
async function serverTab(t, name) {
  await t.win('서버 관리').getByRole('tab', { name }).click()
  await t.sleep(600)
}
function hostRow(t, host) {
  return t.win('서버 관리').locator('tr', { hasText: host })
}
async function serverLine(t, line) {
  const field = t.win('서버 관리').getByLabel('명령', { exact: true })
  await field.fill(line)
  await field.press('Enter')
  await t.sleep(900)
}
async function keysReady(t) {
  await t.open('server')
  await serverTab(t, '서버 목록')
  const make = t.win('서버 관리').getByRole('button', { name: '내 키 만들기' })
  if (await make.count()) await make.click()
  await t.sleep(700)
  for (const host of ['bastion', 'web-01', 'db-01']) {
    const add = hostRow(t, host).getByRole('button', { name: '키 등록' }).first()
    if (await add.count()) await add.click()
    await t.sleep(900)
  }
}

async function sshBasics(t) {
  await keysReady(t)
  await t.shot('edu-ssh-basics-hosts')
  await hostRow(t, 'web-01').getByRole('button', { name: '접속' }).first().click()
  await t.sleep(900)
  await serverLine(t, 'hostname')
  await t.shot('edu-ssh-basics-web')
  await serverLine(t, 'exit')
  await serverLine(t, 'scp -J bastion web-01:/var/log/commute-api/app.log ~/edu-ssh/')
}

async function type(t, line) {
  await t.page.keyboard.type(line, { delay: 12 })
  await t.page.keyboard.press('Enter')
  await t.sleep(900)
}

async function networkBasics(t) {
  await keysReady(t)
  await t.open('terminal')
  await type(t, 'ping -c 3 bastion')
  await type(t, 'ping -c 3 db-01')
  await type(t, 'dig +short db-01.dativus.internal')
  const at = async (host, line) => {
    await t.open('server')
    await serverTab(t, '서버 목록')
    await hostRow(t, host).getByRole('button', { name: '접속' }).first().click()
    await t.sleep(900)
    await serverLine(t, line)
    await serverLine(t, 'exit')
  }
  await at('web-01', 'nc -zv -w 3 db-01 5432')
  await at('db-01', 'ss -tlnp')
  await at('db-01', 'sudo ufw allow from 10.20.1.11 to any port 5432')
  await at('web-01', 'nc -zv db-01 5432')
}

async function vimBasics(t) {
  await keysReady(t)
  await t.open('terminal')
  await type(t, 'ssh -J bastion web-01')
  await t.shot('edu-vim-basics-prompt')
  await type(t, 'vim /etc/commute-api/application.properties')
  await t.shot('edu-vim-basics-vim')
  await type(t, '/DEBUG')
  for (let i = 0; i < 5; i++) await t.page.keyboard.press('x')
  await t.page.keyboard.press('a')
  await t.page.keyboard.type('INFO')
  await t.sleep(400)
  await t.shot('edu-vim-basics-insert')
  await t.page.keyboard.press('Escape')
  await t.sleep(300)
  await type(t, ':wq')
  await type(t, 'grep logging /etc/commute-api/application.properties')
  await type(t, 'exit')
}

async function psqlBasics(t) {
  await t.open('terminal')
  await type(t, 'psql')
  for (const line of ['\\dt', '\\d commute_reports', '\\x', 'SELECT * FROM members WHERE id = 10;']) await type(t, line)
  await t.shot('edu-psql-basics-prompt')
  await type(t, '\\q')
  await type(t, "psql -At -c 'SELECT count(*) FROM commute_reports' > ~/edu-psql/reports.txt")
  await type(t, 'cat ~/edu-psql/reports.txt')
}

// ── 지표 · 알림: 문서 작업실의 탐색 · 알림 탭 ──
async function docsTab(t, name) {
  await t.open('docs')
  const w = t.win('문서 작업실')
  await w.locator('.tabs').getByRole('button', { name, exact: true }).click()
  await t.sleep(700)
  return w
}

async function metricsBasics(t) {
  const w = await docsTab(t, '탐색')
  await w.getByRole('button', { name: 'up', exact: true }).first().click()
  await t.sleep(700)
  const ask = async (q) => {
    await w.getByPlaceholder('rate(http_requests_total[5m])').fill(q)
    await w.getByRole('button', { name: '실행', exact: true }).click()
    await t.sleep(900)
  }
  await ask('rate(http_requests_total[5m])')
  await ask('sum by (route) (rate(http_requests_total[5m]))')
  await t.shot('edu-metrics-basics-sum')
  await ask('histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{route="/api/bus"}[5m])))')
  await t.shot('edu-metrics-basics-p95')
  await editFile(t, '~/edu-metrics/p95.txt', '0.47\n')
}

async function alertsBasics(t) {
  const rules = '/etc/prometheus/rules/batch.yml'
  const at = '          summary: "batch-01 부하가 4 를 넘었어요"\n'
  const press = async (...names) => {
    const w = await docsTab(t, '알림')
    for (const n of names) {
      await w.getByRole('button', { name: n }).click()
      await t.sleep(900)
    }
  }
  await changeFile(
    t,
    rules,
    at,
    `${at}      - alert: DiskAlmostFull
        expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.2
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} 디스크가 20% 밑"
`,
  )
  await press('규칙 검사', '규칙 다시 읽기')
  await t.shot('edu-alerts-basics-firing')
  const load = '        expr: node_load1{instance="batch-01:9100"} > 4\n'
  await changeFile(t, rules, load, `${load}        for: 5m\n`)
  await press('규칙 검사', '규칙 다시 읽기')
  await changeFile(
    t,
    '/etc/alertmanager/alertmanager.yml',
    '  routes: []                     # 여기에 심각도별 경로를 더해요',
    `  routes:\n    - matchers: ['severity="page"']\n      receiver: oncall-pager`,
  )
  await t.open('terminal')
  await type(t, 'amtool check-config /etc/alertmanager/alertmanager.yml')
  await type(t, 'amtool config routes test severity=page')
  await type(t, 'amtool config routes test severity=warning')
}

// ── CDC: the Kafka Connect page of Kafka UI ──
async function cdcBasics(t) {
  const connect = async () => {
    await t.open('kafka')
    const w = t.win('Kafka')
    await w.getByRole('button', { name: 'Kafka Connect' }).click()
    await t.sleep(900)
    return w
  }
  let w = await connect()
  await w.getByLabel('이름', { exact: true }).fill('edu-cdc')
  await w.getByLabel('topic.prefix').fill('edu')
  await w.getByLabel('table.include.list').fill('public.edu_cdc_items')
  await w.getByRole('button', { name: /^만들기/ }).click()
  await t.sleep(1500)
  await t.shot('edu-cdc-basics-connect')
  const messages = async () => {
    await w.getByRole('button', { name: 'Topics' }).click()
    await t.sleep(700)
    await w.getByText('edu.public.edu_cdc_items').first().click()
    await t.sleep(700)
    await w
      .getByRole('tab', { name: 'Messages' })
      .or(w.getByRole('button', { name: 'Messages' }))
      .first()
      .click()
    await t.sleep(1000)
  }
  await messages()
  await t.shot('edu-cdc-basics-messages')
  await t.open('sql')
  await sqlRun(t, "INSERT INTO edu_cdc_items (item, qty) VALUES ('손풍기', 7);")
  await sqlRun(t, "UPDATE edu_cdc_items SET qty = 2 WHERE item = '우산';")
  w = await connect()
  await messages()
  w = await connect()
  await w.getByRole('button', { name: 'Delete' }).first().click()
  await t.sleep(900)
}

// ── a pull request and its review, in 소스 제어 ──
async function switchTo(t, name) {
  await gitTab(t, '브랜치')
  await t.win('소스 제어').locator('li', { hasText: name }).getByRole('button', { name: '이동' }).first().click()
  await t.sleep(900)
}
async function pushNow(t) {
  await gitTab(t, '브랜치')
  await t.win('소스 제어').getByRole('button', { name: 'push', exact: true }).click()
  await t.sleep(2200)
}

async function reviewWork(t) {
  const file = '~/commute-app/src/StationRepository.java'
  let w = await openRepo(t, '~/commute-app')
  await switchTo(t, 'feat/station-search')
  await pushNow(t)
  await gitTab(t, 'PR')
  await w.getByPlaceholder(/^제목/).fill('feat: 정류장 이름 검색')
  await w.getByPlaceholder('무엇을 왜 바꿨는지').fill('앱 검색창에서 쓰는 정류장 이름 검색 (DTV-118)')
  await w.getByRole('button', { name: 'PR 만들기' }).click()
  await t.sleep(2500)
  await t.shot('station-search-review-comments')
  await t.open('editor')
  const code = t.win('코드')
  await code.getByLabel('열 파일').fill(file)
  await code.getByLabel('열 파일').press('Enter')
  await t.sleep(700)
  const old = await code.locator('textarea').inputValue()
  const now = old
    .replace(/String tmp/, 'String keyword')
    .replaceAll('data2', 'names')
    .replace(
      /Statement st = conn\.createStatement\(\);/,
      'PreparedStatement ps = conn.prepareStatement("SELECT name FROM stations WHERE name LIKE ?");',
    )
    .replace(
      /ResultSet rs = st\.executeQuery\(.*\);/,
      'ps.setString(1, "%" + keyword + "%");\n        ResultSet rs = ps.executeQuery();',
    )
  await code.locator('textarea').fill(now)
  await code.locator('textarea').press('Control+s')
  await t.sleep(800)
  await editFile(
    t,
    '~/commute-app/test/StationRepositoryTest.java',
    'class StationRepositoryTest {\n    @Test void searchByName_finds() throws Exception { assertEquals(List.of("수원역"), repo.searchByName("수원")); }\n}\n',
  )
  await openRepo(t, '~/commute-app')
  await gitTab(t, '변경 사항')
  w = t.win('소스 제어')
  await w.getByRole('button', { name: '모두 올리기' }).click()
  await t.sleep(700)
  await w.locator('.commit textarea').fill('fix: DTV-118 검색 SQL 을 PreparedStatement 로, 이름 정리, 테스트 추가')
  await w.locator('.commit button.primary').click()
  await t.sleep(900)
  await pushNow(t)
  await gitTab(t, 'PR')
  await t.sleep(900)
}

// ── the first team project from the portal's card to the demo, on the team board ──
async function teamProject(t) {
  const repo = '~/team/room-booking'
  await t.page.evaluate(async () => {
    const { store } = await window.__mod('/src/game/store.ts')
    store.career.rank = 'junior'
  })
  await t.open('portal')
  const portal = t.page.getByRole('dialog', { name: /포털/ })
  const card = portal.locator('.card.team')
  await card.scrollIntoViewIfNeeded()
  await card.getByRole('button', { name: /회의실 예약/ }).click()
  await t.shot('screen-team-card')
  await card.getByRole('button', { name: '시작하기' }).click()
  await t.sleep(2500)
  const board = async () => {
    await t.open('team')
    await t.sleep(700)
    return t.win('팀 보드')
  }
  const progress = () =>
    t.page.evaluate(async () => {
      const { store } = await window.__mod('/src/game/store.ts')
      return { active: store.team.active, done: store.team.done.map(Number).join(''), cleared: store.team.cleared }
    })
  let w = await board()
  await w.getByRole('button', { name: '요구사항 보기' }).click()
  await t.sleep(400)
  await t.shot('screen-team-spec')
  await w.getByRole('button', { name: '요구사항 닫기' }).click()
  await w.getByRole('button', { name: '내가 할게요' }).first().click()
  await t.sleep(1200)
  await w.getByRole('button', { name: '스탠드업', exact: true }).click()
  await t.sleep(900)
  await w.getByPlaceholder(/스탠드업 내 차례/).fill('어제 SPEC 읽음 · 오늘 T-2 시작 · 막힌 것 없음')
  await w.getByRole('button', { name: '말하기' }).click()
  await t.sleep(1200)
  await t.shot('screen-team-standup')
  await openRepo(t, repo)
  await gitTab(t, '브랜치')
  let g = t.win('소스 제어')
  await g.getByPlaceholder(/새 브랜치 이름/).fill('feature/T-2-booking')
  await g.getByRole('button', { name: '만들고 이동' }).click()
  await t.sleep(1500)
  await t.open('editor')
  const code = t.win('코드')
  const load = async (f) => {
    await code.getByLabel('열 파일').fill(`${repo}/${f}`)
    await code.getByLabel('열 파일').press('Enter')
    await t.sleep(700)
    return code.locator('textarea').inputValue()
  }
  const save = async (text) => {
    await code.locator('textarea').fill(text)
    await code.locator('textarea').press('Control+s')
    await t.sleep(900)
  }
  const solve = await t.page.evaluate(async () => {
    const { roomBooking } = await window.__mod('/src/data/team/roomBooking.ts')
    return roomBooking.steps.flatMap((s) => s.solve).filter((s) => s.edit || s.write)
  })
  const edits = (f) => solve.filter((s) => s.edit?.file === f).map((s) => s.edit)
  for (const f of ['booking.py', 'app.py']) {
    let text = await load(f)
    for (const e of edits(f)) text = text.replace(e.find, () => e.replace)
    await save(text)
    if (f === 'booking.py') {
      await t.open('terminal')
      await type(t, `cd ${repo}`)
      await type(t, 'python3 test_booking.py')
      await t.sleep(9000)
      await t.open('editor')
    }
  }
  const commitAll = async (message) => {
    await openRepo(t, repo)
    await gitTab(t, '변경 사항')
    g = t.win('소스 제어')
    for (const name of ['모두 올리기', '해결됨']) {
      const b = g.getByRole('button', { name }).first()
      if (await b.count()) await b.click()
      await t.sleep(700)
    }
    if (message) await g.locator('.commit textarea').fill(message)
    await g.locator('.commit button.primary').click()
    await t.sleep(1500)
  }
  await commitAll('feat: T-2 예약 규칙')
  await pushNow(t)
  w = await board()
  await w.getByRole('button', { name: 'PR 열기' }).click()
  await t.sleep(1800)
  await t.shot('screen-team-pr')
  await openRepo(t, repo)
  await gitTab(t, '브랜치')
  await g
    .locator('li', { hasText: /^\s*main/ })
    .getByRole('button', { name: /에 합치기/ })
    .click()
  await t.sleep(1500)
  await gitTab(t, '변경 사항')
  await t.shot('screen-team-conflict')
  await t.open('editor')
  await load('app.py')
  await save(solve.find((s) => s.write?.file === 'app.py').write.text)
  await commitAll('merge: main 을 받아 app.py 충돌 해결')
  await pushNow(t)
  w = await board()
  await w.getByRole('button', { name: '머지', exact: true }).click()
  await t.sleep(2500)
  await openRepo(t, repo)
  await switchTo(t, 'main')
  await t.open('terminal')
  await type(t, `cd ${repo}`)
  await type(t, 'python3 test_integration.py')
  await t.sleep(5000)
  await t.open('server')
  await serverTab(t, '파일')
  const files = t.win('서버 관리')
  await files.getByRole('button', { name: '~ 홈' }).click()
  for (const name of ['team/', 'room-booking/', 'deploy/']) {
    await files.locator('button.row', { hasText: name }).click()
    await t.sleep(500)
  }
  for (const name of ['staging.sh', 'prod.sh']) {
    await files.locator('button.row', { hasText: name }).click()
    await t.sleep(500)
    await files
      .getByRole('button', { name: /^실행 \(/ })
      .or(files.getByRole('button', { name: /chmod/ }))
      .first()
      .click()
    await t.sleep(1000)
    const go = files.getByRole('button', { name: /^실행 \(/ })
    if (await go.count()) await go.click()
    await t.sleep(5000)
    await t.shot(`screen-team-${name}`)
  }
  await t.open('portal')
  await card.scrollIntoViewIfNeeded()
  const start = card.getByRole('button', { name: '데모 시작' })
  if (!(await start.count())) await card.getByRole('button', { name: /회의실 예약/ }).click()
  await start.click()
  const right = await t.page.evaluate(async () => {
    const { roomBooking } = await window.__mod('/src/data/team/roomBooking.ts')
    return roomBooking.demo.map((q) => q.options[q.answer])
  })
  for (const o of right) await card.getByRole('button', { name: o }).click()
  await t.shot('screen-team-demo')
  await card.getByRole('button', { name: '발표 마치기' }).click()
  await t.sleep(2000)
  return progress()
}

// ── 그룹웨어: a legal course (radio buttons) and a day off ──
async function legalAndLeave(t) {
  let w = await groupware(t, '의무교육')
  await w.getByRole('button', { name: '시작' }).first().click()
  await t.sleep(300)
  const answers = await t.page.evaluate(async () => {
    const { legalCourses } = await window.__mod('/src/data/legalTraining.ts')
    return legalCourses[0].questions.map((q) => q.answer)
  })
  // One wrong on purpose: the reason shows, and it still passes.
  for (const [i, a] of answers.entries())
    await w
      .locator(`input[name="q${i}"]`)
      .nth(i === 0 ? (a + 1) % 2 : a)
      .check()
  await w.getByRole('button', { name: '제출' }).click()
  await t.sleep(900)
  await t.shot('screen-legal-result')
  await w.getByRole('button', { name: '목록으로' }).click()
  const legal = await w.locator('.item').first().innerText()
  w = await groupware(t, '연차')
  await w.getByRole('button', { name: '신청', exact: true }).last().click()
  await t.sleep(1500)
  const leave = await w.locator('.item').last().innerText()
  return { legal: legal.slice(0, 60), leave }
}
