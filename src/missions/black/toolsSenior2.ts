import { DAGS_DIR, readAirflowState, runsOf, STATE_FILE } from '../../airflow/state'
import type { DagRun } from '../../airflow/state'
import { readRuns } from '../../ci/engine'
import { readState as readHdfs, saveState as saveHdfs, seedDirs, seedFile } from '../../hdfs/engine'
import { forgetTable, keyOf, prune, readMetastore, saveMetastore } from '../../hive/engine'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ANSWERS, csv, edit, fixCode, job, lookUp, range, repo, saveWork, sh, sum, two } from './parts'

/** 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14), 시니어 둘째 묶음: Hive · Trino · HDFS · Airflow · CI. */

const BEE = 'beeline -u jdbc:hive2://hive:10000'

// ── 1. Hive · HDFS: 매출 0원인 날 ──

export const zeroDay = job((pick) => {
  const MONTH = pick('2026-04', '2026-05', '2026-06', '2026-07')
  const [y, m] = MONTH.split('-')
  const TABLE = 'black_sales'
  const LOC = `/warehouse/${TABLE}`
  const unit = pick(2000, 3000, 5000, 7000)
  const shops = pick(
    ['성수', '합정', '망원'],
    ['서면', '광안', '덕천'],
    ['동성로', '수성', '칠곡'],
    ['둔산', '유성', '중리'],
  )
  const days = range(28).map((i) => `${MONTH}-${two(i + 1)}`)
  const oddAt = pick(6, 3, 8, 4)
  const lateAt = pick(19, 23, 14, 26)
  const twiceAt = pick(11, 16, 21, 9)
  const rows = (i: number) =>
    range(6).map((k) => ({ shop: shops[(k + i) % 3]!, amount: unit * (1 + ((i * 5 + k * 3) % 9)) }))
  const oddDir = `${y}-${Number(m)}-${oddAt + 1}`
  const text = (i: number) =>
    csv(
      'shop,amount',
      rows(i).map((r) => [r.shop, r.amount]),
    )
  const spec = (d: string) => `dt=${d}`
  const lastMonth = range(30).map((i) => `${y}-${two(Number(m) - 1)}-${two(i + 1)}`)
  const total = (shop?: string) =>
    sum(
      days.flatMap((_, i) =>
        rows(i)
          .filter((r) => !shop || r.shop === shop)
          .map((r) => r.amount),
      ),
    )
  const best = [...shops].sort((a, b) => total(b) - total(a))[0]!
  const SCAN = `WHERE substr(dt, 1, 7) = '${MONTH}'`
  const PRUNED = `WHERE dt BETWEEN '${days[0]}' AND '${days[27]}'`
  const LOAD_BUG = 'DAY=$(date +%Y-%-m-%-d)'
  const LOAD_FIX = 'DAY=$(date +%F)'
  const tableOf = async (disk: Disk) => (await readMetastore(disk)).tables[keyOf(TABLE)]
  const REPORT = csv(
    'shop,total',
    [...shops].sort().map((s) => [s, total(s)]),
  )
  return {
    id: 'black-zero-day',
    title: '매출이 0원인 날, 두 배인 날',
    summary:
      'Hive 월간 리포트에 매출 0원인 날이 이틀, 두 배인 날이 하루 있다. ⟦폴더 이름이 틀렸거나, 등록이 안 됐거나, 같은 파일이 두 번 올라갔다. HDFS 를 바로잡고 조회도 그달만 읽게 고친다.¦파일은 다 받았다고 한다. 날마다 까닭이 다르다.⟧',
    rank: 'senior',
    skill: 'Hive · HDFS · Trino · SQL',
    chapter: 'hive-partitions',
    culture: '0원인 날은 장사를 안 한 날이 아니라 확인할 날이다',
    names: [TABLE, 'month.sql', 'report.csv', 'load.sh'],
    order: '그날은 다들 쉬었나 보지. 사람이 쉬는 날도 있어야지. 두 배인 날은 두 배로 일했고. 평균은 맞잖아.',
    advice:
      'Hive 는 메타스토어에 적힌 폴더만 읽어요. 이름이 dt=2026-4-7 이면 04-07 을 찾는 사람에게 안 보이고, 등록이 안 된 폴더는 아예 없는 날이에요. HDFS 에 있는 것과 SHOW PARTITIONS 를 견줘 봐요.',
    done: [
      '쉰 날이 하루도 없었네. 역시 우리 회사야. 자랑스럽…지는 않은 표정이구나, 한결아.',
      '파티션 열에 함수를 씌우면 모든 폴더를 읽어요. 범위로 물어보면 그달만 읽고요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('feat: 월간 매출', {
        '.gitignore': 'answers/\n',
        'month.sql': `-- ${MONTH} 매장별 매출
SELECT shop, sum(amount) AS total
FROM ${TABLE}
${SCAN}
GROUP BY shop
ORDER BY shop;
`,
        'load.sh': `# 밤마다: 하루치를 올리고 등록하기
${LOAD_BUG}
hdfs dfs -mkdir -p ${LOC}/dt=$DAY
hdfs dfs -put -f sales.csv ${LOC}/dt=$DAY/part-00000.csv
${BEE} -e 'MSCK REPAIR TABLE ${TABLE}'
`,
      }),
      {
        prepare: async (disk) => {
          const s = await readHdfs(disk)
          for (const p of Object.keys(s.files)) if (p.startsWith(`${LOC}/`)) delete s.files[p]
          s.dirs = s.dirs.filter((d) => d !== LOC && !d.startsWith(`${LOC}/`))
          seedDirs(s, LOC)
          const now = Date.now()
          for (const [i, d] of lastMonth.entries()) seedFile(s, `${LOC}/${spec(d)}/part-00000.csv`, text(i), 3, now)
          for (const [i, d] of days.entries()) {
            const dir = `${LOC}/${spec(i === oddAt ? oddDir : d)}`
            seedFile(s, `${dir}/part-00000.csv`, text(i), 3, now)
            if (i === twiceAt) seedFile(s, `${dir}/part-00000_copy_1.csv`, text(i), 3, now)
          }
          await saveHdfs(disk, s)
          await forgetTable(disk, TABLE)
          const meta = await readMetastore(disk)
          meta.tables[keyOf(TABLE)] = {
            db: 'default',
            name: TABLE,
            columns: [
              { name: 'shop', type: 'string' },
              { name: 'amount', type: 'int' },
            ],
            partitionKeys: [{ name: 'dt', type: 'string' }],
            location: LOC,
            delimiter: ',',
            header: true,
            partitions: [...lastMonth, ...days.filter((_, i) => i !== oddAt && i !== lateAt), oddDir].map(spec).sort(),
          }
          await saveMetastore(disk, meta)
        },
      },
    ],
    steps: [
      lookUp(
        `${MONTH} 에서 조회에 안 나오는 날짜 모두 (YYYY-MM-DD)`,
        'zero.txt',
        [days[oddAt]!, days[lateAt]!].sort(),
        {
          sh: [
            `${BEE} --silent=true --outputformat=csv2 -e "SELECT dt, count(*) AS n FROM ${TABLE} WHERE dt BETWEEN '${days[0]}' AND '${days[27]}' GROUP BY dt ORDER BY dt"`,
            `hdfs dfs -ls ${LOC} | grep -E "dt=${y}-0?${Number(m)}"`,
          ],
        },
        '하나는 폴더 이름이 규칙과 다르고, 하나는 폴더는 있는데 메타스토어가 모른다.',
      ),
      {
        label: `이름이 틀린 폴더를 ⟦${spec(days[oddAt]!)} 로 옮기고, 빠진 날까지 모두 등록하기 (옛 이름의 파티션은 빼기)¦바로잡아, 28일이 모두 조회에 나오게 (틀린 이름의 파티션은 안 남게)⟧`,
        hint: `\`hdfs dfs -mv ${LOC}/${spec(oddDir)} ${LOC}/${spec(days[oddAt]!)}\` 다음 \`${BEE} -e 'MSCK REPAIR TABLE ${TABLE}'\`. 옛 이름은 \`ALTER TABLE ${TABLE} DROP IF EXISTS PARTITION (dt='${oddDir}')\``,
        check: [
          {
            state: async (ws) => {
              const t = await tableOf(ws.disk)
              const files = Object.keys((await readHdfs(ws.disk)).files)
              return (
                !!t &&
                days.every(
                  (d) => t.partitions.includes(spec(d)) && files.some((f) => f.startsWith(`${LOC}/${spec(d)}/`)),
                ) &&
                !t.partitions.includes(spec(oddDir))
              )
            },
            say: async (ws) => {
              const t = await tableOf(ws.disk)
              if (!t || !days.every((d) => t.partitions.includes(spec(d)))) return null
              return `날짜는 다 보이는데 옛 이름 (${spec(oddDir)}) 의 파티션이 표에 남아 있어요. MSCK 는 더하기만 해요. 빼는 것은 ALTER TABLE … DROP PARTITION 이에요.`
            },
          },
        ],
        solve: [
          sh(`hdfs dfs -mv ${LOC}/${spec(oddDir)} ${LOC}/${spec(days[oddAt]!)}`),
          sh(`${BEE} -e 'MSCK REPAIR TABLE ${TABLE}'`),
          sh(`${BEE} -e "ALTER TABLE ${TABLE} DROP IF EXISTS PARTITION (dt='${oddDir}')"`),
          sh(`${BEE} --silent=true --outputformat=csv2 -e 'SHOW PARTITIONS ${TABLE}' | grep ${MONTH} | wc -l`),
        ],
        note: 'MSCK 는 새 폴더를 등록해 주지만 사라진 폴더는 지우지 않는다. 빈 이름표도 치운다.',
      },
      lookUp(
        '같은 파일이 두 번 올라가 매출이 두 배인 날짜',
        'double.txt',
        [days[twiceAt]!],
        {
          sh: [
            `${BEE} --silent=true --outputformat=csv2 -e "SELECT dt, count(*) AS n FROM ${TABLE} WHERE dt BETWEEN '${days[0]}' AND '${days[27]}' GROUP BY dt HAVING count(*) > 6"`,
          ],
        },
        '하루는 여섯 줄인데 이날만 열두 줄이다. 0원인 날만 봤으면 두 배인 날은 지나쳤다.',
      ),
      {
        label: '그날의 겹친 파일만 지우기 (다른 날과 원래 파일은 그대로)',
        hint: `\`hdfs dfs -ls ${LOC}/${spec(days[twiceAt]!)}\` 로 보고, 내용이 같은지 \`hdfs dfs -cat\` 으로 확인한 다음 \`hdfs dfs -rm …_copy_1.csv\``,
        check: [
          {
            state: async (ws) => {
              const files = (await readHdfs(ws.disk)).files
              const mine = Object.keys(files).filter((f) => f.startsWith(`${LOC}/${spec(days[twiceAt]!)}/`))
              const kept = days.filter((d) => Object.keys(files).some((f) => f.startsWith(`${LOC}/${spec(d)}/`)))
              return mine.length === 1 && files[mine[0]!]!.text === text(twiceAt) && kept.length >= days.length - 1
            },
          },
        ],
        solve: [
          sh(`hdfs dfs -ls ${LOC}/${spec(days[twiceAt]!)}`),
          sh(`hdfs dfs -cat ${LOC}/${spec(days[twiceAt]!)}/part-00000_copy_1.csv`),
          sh(`hdfs dfs -rm ${LOC}/${spec(days[twiceAt]!)}/part-00000_copy_1.csv`),
        ],
        note: 'Hive 는 폴더 안의 파일을 모두 읽는다. 지운 파일은 .Trash 에 있으니 틀렸으면 되돌릴 수 있다.',
      },
      {
        label: `month.sql 이 ${MONTH} 의 28일만 읽게 고치고 결과를 report.csv 로`,
        hint: `파티션 열에 함수를 씌우지 말고 \`${PRUNED}\`. \`${BEE} -e "EXPLAIN …"\` 이나 INFO 줄로 읽은 파티션 수를 봐요. 결과는 \`${BEE} --silent=true --outputformat=csv2 -f month.sql > report.csv\``,
        check: [
          {
            state: async (ws, dir) => {
              const t = await tableOf(ws.disk)
              if (!t) return false
              const reads = prune(await ws.disk.readText(`${dir}/month.sql`), t)
              return reads.length === days.length && days.every((d) => reads.includes(spec(d)))
            },
          },
          { file: 'report.csv', equals: REPORT },
        ],
        solve: [
          sh(`${BEE} -f month.sql`),
          edit('month.sql', SCAN, PRUNED),
          sh(`${BEE} -f month.sql`),
          sh(`${BEE} --silent=true --outputformat=csv2 -f month.sql > report.csv`),
          sh('cat report.csv'),
        ],
        note: '결과는 같지만 58일이 아니라 28일만 읽는다. 한 해가 쌓이면 열두 배 차이다.',
      },
      lookUp(
        `Trino 로 다시 확인: ${MONTH} 매출이 가장 큰 매장`,
        'best.txt',
        [best],
        {
          sh: [
            `trino --catalog hive --schema default --execute "SELECT shop, sum(amount) AS total FROM ${TABLE} WHERE dt BETWEEN '${days[0]}' AND '${days[27]}' GROUP BY shop ORDER BY total DESC LIMIT 1"`,
          ],
        },
        'Trino 도 같은 메타스토어를 본다. 한쪽에서 고치면 다른 쪽도 맞는다.',
      ),
      {
        label: 'load.sh 가 늘 두 자리 (2026-01-09 처럼) 로 폴더를 만들게 고치고, month.sql 과 함께 main 에 커밋',
        hint: `\`date +%F\` 는 언제나 YYYY-MM-DD 예요. 고친 뒤 \`git add load.sh month.sql\`, \`git commit -m "fix: 날짜 폴더 이름"\``,
        check: [
          { gitFile: { ref: 'main', file: 'load.sh', contains: ['date +%F'] } },
          { gitSame: { ref: 'main', file: 'month.sql' } },
        ],
        solve: [
          edit('load.sh', LOAD_BUG, LOAD_FIX),
          sh('git add load.sh month.sql'),
          sh('git commit -m "fix: 날짜 폴더 이름"'),
        ],
        note: '폴더만 고치면 다음 달 1일부터 아홉 날이 또 사라진다. 만드는 쪽을 고쳐야 끝난다.',
      },
    ],
  }
})

// ── 2. Airflow: 어제 파일로 만든 오늘 ──

export const staleFile = job((pick) => {
  const MONTH = pick('2026-04', '2026-05', '2026-06', '2026-07')
  const first = pick(13, 4, 8, 20)
  const days = range(6).map((i) => `${MONTH}-${two(first + i)}`)
  const late = pick([2, 4], [1, 3], [3, 5], [2, 5])
  const unit = pick(800, 1200, 1600, 2400)
  const DAG = 'black_partner'
  const DIR = '/home/intern/black/black-stale-file'
  const amounts = (i: number) => range(5 + (i % 3)).map((k) => unit * (1 + ((i * 7 + k * 5) % 11)))
  const total = (i: number) => sum(amounts(i))
  const file = (i: number) =>
    csv(
      'id,amount',
      amounts(i).map((a, k) => [`${days[i]!.slice(5).replace('-', '')}-${k + 1}`, a]),
    )
  // A late day's run used the file before it.
  const used = (i: number): number => (late.includes(i) ? used(i - 1) : i)
  const PICK_BUG = `    names = sorted(n for n in os.listdir(INBOX) if n.endswith('.csv') and n[:10] <= ds)
    return f'{INBOX}/{names[-1]}'
`
  const PICK_FIX = `    path = f'{INBOX}/{ds}.csv'
    if not os.path.exists(path):
        raise FileNotFoundError(f'{ds} 파일이 아직 안 왔어요')
    return path
`
  const RETRY_BUG = `"retries": 0`
  const RETRY_FIX = `"retries": 3, "retry_delay": timedelta(minutes=30)`
  const sums = async (disk: Disk) => {
    const out: Record<string, number> = {}
    if (!(await disk.isDir(`${DIR}/daily`))) return out
    for (const f of await disk.pfs.readdir(`${DIR}/daily`))
      out[f.replace('.txt', '')] = Number((await disk.readText(`${DIR}/daily/${f}`)).trim())
    return out
  }
  const seedRuns = async (disk: Disk) => {
    await disk.mkdirp(DAGS_DIR)
    const st = await readAirflowState(disk)
    const at = Date.now() / 1000
    const runs: Record<string, DagRun> = {}
    for (const [i, d] of days.entries()) {
      const done = (log: string) => ({ state: 'success' as const, try_number: 1, log, duration: 1.2 })
      runs[d] = {
        run_id: `scheduled__${d}T02:00:00+00:00`,
        run_type: 'scheduled',
        state: 'success',
        start: at - 86_400 * (days.length - i),
        end: at - 86_400 * (days.length - i) + 3,
        tasks: { load: done(`INFO - 읽음: inbox/${days[used(i)]}.csv`), settle: done('INFO - 저장') },
        graph: { load: { upstream: [], retries: 0 }, settle: { upstream: ['load'], retries: 0 } },
      }
    }
    st.dags[DAG] = { runs }
    await disk.writeText(STATE_FILE, JSON.stringify(st))
  }
  const DAG_SRC = `"""제휴사 정산: 매일 02:00, 제휴사가 inbox/ 에 넣어 준 하루치를 정산."""
from datetime import datetime, timedelta  # noqa: F401

from airflow import DAG
from airflow.operators.python import PythonOperator

import black_partner_work as work

default_args = {"owner": "partner", ${RETRY_BUG}}

with DAG("${DAG}", start_date=datetime(2026, 1, 1), schedule="0 2 * * *", catchup=False,
         default_args=default_args) as dag:
    load = PythonOperator(task_id="load", python_callable=work.load)
    settle = PythonOperator(task_id="settle", python_callable=work.settle)
    load >> settle
`
  const WORK_SRC = `"""제휴사 정산이 하는 일. ds 는 그날 날짜."""
import csv
import os

BASE = '${DIR}'
INBOX = f'{BASE}/inbox'


def pick(ds):
    """그날 쓸 파일의 경로."""
${PICK_BUG}

def load(ds):
    path = pick(ds)
    rows = list(csv.DictReader(open(path, encoding='utf-8')))
    os.makedirs(f'{BASE}/raw', exist_ok=True)
    open(f'{BASE}/raw/{ds}.txt', 'w').write('\\n'.join(r['amount'] for r in rows))
    print('읽음', path, len(rows), '줄')


def settle(ds):
    amounts = [int(x) for x in open(f'{BASE}/raw/{ds}.txt').read().split()]
    os.makedirs(f'{BASE}/daily', exist_ok=True)
    open(f'{BASE}/daily/{ds}.txt', 'w').write(f'{sum(amounts)}\\n')
    print('저장', ds, sum(amounts))
`
  return {
    id: 'black-stale-file',
    title: '어제 파일로 만든 오늘',
    summary:
      '제휴사 파일이 늦게 온 날, 정산이 전날 파일을 다시 써서 성공했다고 한다. Airflow 화면은 모두 초록이다. ⟦그날 파일이 아니면 실패하고 기다리게 고치고, 틀린 날만 다시 돌린다.¦언제 그랬는지 찾아 바로잡고, 다시는 조용히 넘어가지 않게 한다.⟧',
    rank: 'senior',
    skill: 'Airflow · Python',
    chapter: 'backfill',
    culture: '재료가 없으면 만들지 않는다. 비슷한 재료로 만들지 않는다',
    names: ['dags/black_partner_work.py', 'inbox/', 'late/', 'daily/'],
    order: '파일이 늦으면 어제 거 쓰면 되지. 어제나 오늘이나 똑같이 힘든데 매출이라고 다르겠어?',
    advice:
      '초록은 "코드가 안 죽었다" 이지 "맞는 자료로 했다" 가 아니에요. 가장 최근 파일이 아니라 그날 (ds) 파일을 집어야 해요. 없으면 실패하고, retries 로 30분 뒤에 다시 보면 돼요.',
    done: [
      '초록이 빨강으로 바뀌었잖아. …아, 빨강이 맞는 거였다고? 신호등 배울 때 이런 말 없었는데.',
      '백필은 지난 날짜를 그 날짜의 자료로 다시 만드는 거예요. ds 하나로 정해지게 짜야 할 수 있어요.',
    ],
    files: {
      ...ANSWERS,
      'inbox/README.md': '제휴사가 <날짜>.csv 를 넣는 곳. 늦게 온 것은 late/ 에 쌓여 있어요.\n',
      'test_pick.py': `"""black_partner_work.py 의 pick 테스트. 실행: python3 test_pick.py (테스트는 고치지 마세요)"""
import os
import sys
import tempfile

sys.path.insert(0, 'dags')
import black_partner_work as work

work.INBOX = tempfile.mkdtemp()
for d in ('2026-01-01', '2026-01-03'):
    open(f'{work.INBOX}/{d}.csv', 'w').write('id,amount\\n')
assert work.pick('2026-01-03').endswith('/2026-01-03.csv')
assert work.pick('2026-01-01').endswith('/2026-01-01.csv'), '나중 파일이 있어도 그날 것'
try:
    work.pick('2026-01-02')
except FileNotFoundError as e:
    assert '2026-01-02' in str(e), '어느 날이 안 왔는지 적어요'
else:
    raise AssertionError('그날 파일이 없으면 다른 날 것으로 하지 말고 실패해요')
print('OK — pick')
`,
    },
    setup: [
      repo('feat: 제휴사 정산', {
        '.gitignore': 'raw/\ndaily/\ninbox/\nlate/\nanswers/\n__pycache__/\n',
        'dags/black_partner.py': DAG_SRC,
        'dags/black_partner_work.py': WORK_SRC,
      }),
      {
        prepare: async (disk, dir) => {
          for (const d of ['late', 'daily']) await disk.mkdirp(`${dir}/${d}`)
          for (const i of range(6)) {
            await disk.writeText(`${dir}/${late.includes(i) ? 'late' : 'inbox'}/${days[i]}.csv`, file(i))
            await disk.writeText(`${dir}/daily/${days[i]}.txt`, `${total(used(i))}\n`)
          }
          await seedRuns(disk)
          await disk.writeText(`${DAGS_DIR}/black_partner.py`, DAG_SRC)
          await disk.writeText(`${DAGS_DIR}/black_partner_work.py`, WORK_SRC)
        },
      },
    ],
    steps: [
      lookUp(
        '초록 (성공) 인데 전날 파일로 정산한 날짜 모두',
        'stale.txt',
        late.map((i) => days[i]!),
        {
          sh: ['ls inbox late', 'grep -H "" daily/*.txt'],
          hint: '`ls inbox late` 로 늦게 온 날을 찾고, `daily/` 에서 전날과 합계가 똑같은지 봐요. Airflow 앱의 load 로그에도 어느 파일을 읽었는지 있어요.',
        },
        '합계가 전날과 1원까지 같다. 늦은 파일은 late/ 에 도착해 있지만 아무도 다시 돌리지 않았다.',
      ),
      fixCode(
        '⟦그날 (ds) 파일만 쓰고, 없으면 실패하기¦그날 파일이 없으면 다른 날 파일로 정산하고 성공이라고 한다⟧',
        'dags/black_partner_work.py',
        'test_pick.py',
        PICK_BUG,
        PICK_FIX,
        'pick 이 `f"{INBOX}/{ds}.csv"` 를 돌려주고, 없으면 `raise FileNotFoundError(…)` (날짜를 넣어서).',
        '"있는 것 중 가장 최근" 은 편하지만, 없다는 사실을 감춘다.',
      ),
      {
        label: `DAG 에 다시 시도 3번 (retries, 30분 간격) 을 넣고 ~/airflow/dags 에 놓은 뒤, ⟦${days[late[0]!]} 을¦1번의 첫 날짜를⟧ 다시 돌려 실패하는지 보기`,
        hint: `default_args 에 \`"retries": 3, "retry_delay": timedelta(minutes=30)\`. \`cp dags/black_partner.py dags/black_partner_work.py ~/airflow/dags/\` 다음 \`airflow tasks clear ${DAG} -s ${days[late[0]!]} -e ${days[late[0]!]} -y\``,
        check: [
          {
            state: async (ws, dir) => {
              // Seen failing with its tries used up, or already past it (the file put in place, run again).
              const run = (await runsOf(ws.disk, DAG))[days[late[0]!]!]
              const load = run?.tasks.load
              if ((run?.graph?.load?.retries ?? 0) < 3 || !load) return false
              return (
                load.state === 'failed' ||
                (load.state === 'success' && (await ws.disk.exists(`${dir}/inbox/${days[late[0]!]}.csv`)))
              )
            },
          },
        ],
        solve: [
          edit('dags/black_partner.py', RETRY_BUG, RETRY_FIX),
          sh('cp dags/black_partner.py dags/black_partner_work.py ~/airflow/dags/'),
          sh(`airflow tasks clear ${DAG} -s ${days[late[0]!]} -e ${days[late[0]!]} -y`),
          sh(`airflow tasks states-for-dag-run ${DAG} ${days[late[0]!]}`),
        ],
        note: '네 번 다 실패해 빨강이 됐다. 이것이 맞는 모습이다. 밤에 파일이 30분 늦으면 다음 시도가 알아서 집는다.',
      },
      {
        label: `late/ 의 파일을 inbox/ 로 옮기고 틀린 날만 다시 돌리기 → daily/ 여섯 날이 모두 맞게`,
        hint: `${late.map((i) => `\`mv late/${days[i]}.csv inbox/\``).join(', ')} 다음 날짜마다 \`airflow tasks clear ${DAG} -s 날짜 -e 날짜 -y\``,
        check: [
          {
            state: async (ws) => {
              const runs = await runsOf(ws.disk, DAG)
              const got = await sums(ws.disk)
              return days.every((d, i) => runs[d]?.state === 'success' && got[d] === total(i))
            },
          },
        ],
        solve: [
          ...late.map((i) => sh(`mv late/${days[i]}.csv inbox/`)),
          ...late.map((i) => sh(`airflow tasks clear ${DAG} -s ${days[i]} -e ${days[i]} -y`)),
          sh('grep -H "" daily/*.txt'),
        ],
        note: '파일 이름이 날짜라서 하루를 골라 다시 만들 수 있다. 오늘 날짜로 저장하는 코드였다면 못 했다.',
      },
      lookUp(
        '여섯 날의 진짜 합계',
        'total.txt',
        [sum(range(6).map(total))],
        { sh: ['cat daily/*.txt | jq -s add'] },
        '제휴사에 보낸 정산서와 견줘 차이만큼 정정서를 보낸다.',
      ),
      saveWork(
        ['dags/black_partner.py', 'dags/black_partner_work.py'],
        'fix: 그날 파일이 아니면 실패',
        'Airflow 폴더에만 고치면 다음 배포 때 사라진다. 저장소가 원본이다.',
      ),
    ],
  }
})

// ── 3. CI: 초록불의 거짓말 ──

export const ciLie = job((pick) => {
  const FREE = pick(30000, 40000, 50000, 70000)
  const FEE = pick(2500, 3000, 3500, 4000)
  const [PCT, WRONG] = pick([10, 1], [15, 1.5], [20, 2], [30, 3])
  const BRANCH = 'fix/honest-ci'
  const DIR = '/home/intern/black/black-ci-lie'
  const WF = '.github/workflows/ci.yml'
  const TEST_BUG = `        run: python3 test_price.py || true
`
  const TEST_FIX = `        run: |
          python3 test_price.py
          python3 test_ship.py
`
  const DEPLOY_BUG = `  deploy:
    name: 배포
    runs-on: ubuntu-latest
`
  const DEPLOY_FIX = `  deploy:
    name: 배포
    needs: test
    runs-on: ubuntu-latest
`
  const PRICE_BUG = `    return price - price * ${WRONG} // 100
`
  const PRICE_FIX = `    return price - price * RATE // 100
`
  const SHIP_BUG = `    return 0 if total > FREE else FEE
`
  const SHIP_FIX = `    return 0 if total >= FREE else FEE
`
  const mine = async (ws: Workspace) => (await readRuns(ws.disk)).filter((r) => r.dir === DIR && r.branch === BRANCH)
  const ran = (log: string | undefined, file: string) => !!log?.includes(`python3 ${file}`)
  return {
    id: 'black-ci-lie',
    title: '초록불의 거짓말',
    summary:
      'CI 는 늘 초록인데 배포만 하면 가격이 틀린다. ⟦워크플로가 테스트 실패를 삼키고, 배포는 테스트를 기다리지 않고, 어떤 테스트는 아예 돌지 않는다. 먼저 정직하게 빨강을 만들고, 그다음 초록을 만든다.¦테스트가 있는데도 그렇다. 초록이 정말 초록이게 만든다.⟧',
    rank: 'senior',
    skill: 'CI · Git · Python',
    chapter: 'collab-ci',
    culture: 'CI 가 빨간 것은 고장이 아니라 일하고 있다는 뜻이다',
    names: [BRANCH, WF],
    order: 'CI 가 빨가면 기분이 나쁘잖아. 그래서 늘 초록이게 해 놨어. 분위기 관리도 리더의 일이라고.',
    advice:
      '`|| true` 는 실패해도 성공이라고 말하게 해요. 배포에 `needs: test` 가 없으면 테스트가 져도 나가고요. 워크플로부터 고치면 빨강이 뜰 거예요. 놀라지 말아요, 그게 원래 색이에요.',
    done: [
      '빨간불이 뜨니까 다들 일을 하네? 초록일 때는 안 하더니. 이거 심리학 아니야?',
      '빨강을 먼저 본 테스트만 믿을 수 있어요. 한 번도 실패한 적 없는 테스트는 아무것도 안 지켜요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('feat: 가격과 CI', {
        '.gitignore': 'answers/\n__pycache__/\n',
        [WF]: `name: CI
on:
  push:
    branches: ['**']
jobs:
  test:
    name: 테스트
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
      - name: 가격 테스트
${TEST_BUG}${DEPLOY_BUG}    steps:
      - uses: actions/checkout@v4
      - name: 내보내기
        run: python3 deploy.py
`,
        'price.py': `"""할인 가격."""

RATE = ${PCT}


def sale(price):
${PRICE_BUG}`,
        'ship.py': `"""배송비: ${FREE}원부터 무료."""

FREE, FEE = ${FREE}, ${FEE}


def shipping(total):
${SHIP_BUG}`,
        'test_price.py': `from price import sale

assert sale(10000) == ${10000 - PCT * 100}, f'${PCT}% 할인인데 {sale(10000)}원'
assert sale(0) == 0
print('OK — price')
`,
        'test_ship.py': `from ship import shipping

assert shipping(${FREE}) == 0, f'딱 ${FREE}원이면 무료인데 {shipping(${FREE})}원'
assert shipping(${FREE - 1}) == ${FEE}
print('OK — ship')
`,
        'deploy.py': "print('배포했어요')\n",
      }),
    ],
    steps: [
      {
        label: `${BRANCH} 브랜치를 만들어 그대로 push 하고, CI 가 초록인데 로그에 실패가 있는 것 보기 → answers/hidden.txt 에 할인된 가격이라며 나온 틀린 금액 (숫자만)`,
        hint: `\`git switch -c ${BRANCH}\`, \`git commit --allow-empty -m "ci: 지금 모습 보기"\`, \`git push origin ${BRANCH}\`, \`gh run list\`, \`gh run view 번호 --log\`. \`echo 금액 > answers/hidden.txt\``,
        check: [
          { answer: String(Math.trunc(10000 - Math.floor((10000 * WRONG) / 100))), file: 'answers/hidden.txt' },
          { state: async (ws) => (await mine(ws)).length > 0 },
        ],
        solve: [
          sh(`git switch -c ${BRANCH}`),
          sh('git commit --allow-empty -m "ci: 지금 모습 보기"'),
          sh(`git push origin ${BRANCH}`),
          sh('gh run list'),
          sh('gh run view --log'),
          sh(`echo ${Math.trunc(10000 - Math.floor((10000 * WRONG) / 100))} > answers/hidden.txt`),
        ],
        note: 'AssertionError 가 찍혔는데 단계는 초록이고 배포도 나갔다. 로그를 연 사람만 안다.',
      },
      {
        label:
          'ci.yml 고치기: ⟦실패를 삼키지 않고, test_ship.py 도 돌리고, 배포는 테스트가 성공한 뒤에만¦테스트가 하나라도 틀리면 (test_ship.py 도) 빨강이고 배포도 안 되게⟧ → push 해서 빨강 (배포 건너뜀) 보기',
        hint: `\`|| true\` 를 지우고 \`run: |\` 아래 두 테스트를 한 줄씩, deploy 에 \`needs: test\`. \`git commit -am "ci: 실패하면 멈추기"\`, \`git push origin ${BRANCH}\`, \`gh run view\``,
        check: [
          {
            state: async (ws) =>
              (await mine(ws)).some(
                (r) =>
                  r.jobs.some((j) => j.id === 'test' && j.status === 'failure') &&
                  r.jobs.some((j) => j.id === 'deploy' && j.status === 'skipped'),
              ),
          },
          {
            gitFile: {
              ref: BRANCH,
              file: WF,
              contains: ['needs: test', 'python3 test_ship.py', 'python3 test_price.py'],
            },
          },
        ],
        solve: [
          edit(WF, TEST_BUG, TEST_FIX),
          edit(WF, DEPLOY_BUG, DEPLOY_FIX),
          sh('git commit -am "ci: 실패하면 멈추기"'),
          sh(`git push origin ${BRANCH}`),
          sh('gh run view'),
          sh('gh run view --log-failed'),
        ],
        note: '이제야 진짜 색이다. 빨강을 먼저 보지 않으면 고친 것이 고친 것인지 모른다.',
      },
      lookUp(
        `CI 로그에는 앞의 실패만 보인다. test_ship.py 를 내 PC 에서 돌려, 딱 ${FREE}원 주문에 잘못 붙는 배송비`,
        'ship.txt',
        [FEE],
        { sh: ['python3 test_ship.py'] },
        'CI 는 첫 실패에서 멈춘다. 빨강 하나를 고치면 뒤에 숨은 빨강이 나온다.',
      ),
      {
        label: 'price.py 와 ship.py 를 고쳐 두 테스트를 내 PC 에서 먼저 통과시키기 (테스트는 고치지 않기)',
        hint: '할인율은 RATE 를 써요. 배송비는 딱 그 금액부터 무료 (`>=`). `python3 test_price.py`, `python3 test_ship.py`',
        check: [
          { pythonPass: 'test_price.py' },
          { pythonPass: 'test_ship.py' },
          { gitSame: { ref: 'main', file: 'test_price.py' } },
          { gitSame: { ref: 'main', file: 'test_ship.py' } },
        ],
        solve: [
          edit('price.py', PRICE_BUG, PRICE_FIX),
          edit('ship.py', SHIP_BUG, SHIP_FIX),
          sh('python3 test_price.py'),
          sh('python3 test_ship.py'),
        ],
        note: 'CI 에서 처음 돌려 보면 한 번에 몇 분씩 기다린다. 내 PC 에서 통과시키고 올린다.',
      },
      {
        label: `커밋하고 push 해서 테스트도 배포도 진짜 초록 만들기`,
        hint: `\`git commit -am "fix: 할인율과 무료 배송 경계"\`, \`git push origin ${BRANCH}\`, \`gh run view --log\``,
        check: [
          {
            state: async (ws) => {
              const last = (await mine(ws)).at(-1)
              const test = last?.jobs.find((j) => j.id === 'test')
              const log = test?.steps.map((s) => s.log).join('\n')
              return (
                last?.status === 'success' &&
                ran(log, 'test_price.py') &&
                ran(log, 'test_ship.py') &&
                !log?.includes('AssertionError') &&
                !!last.jobs.some((j) => j.id === 'deploy' && j.status === 'success')
              )
            },
          },
        ],
        solve: [
          sh('git commit -am "fix: 할인율과 무료 배송 경계"'),
          sh(`git push origin ${BRANCH}`),
          sh('gh run list'),
          sh('gh run view --log'),
        ],
        note: '같은 초록인데 이번에는 뜻이 있다. 로그에 OK 가 둘 찍혀 있다.',
      },
      {
        label: `main 에 합치기 (merge)`,
        hint: `\`git switch main\` 다음 \`git merge ${BRANCH}\``,
        check: [
          { gitFile: { ref: 'main', file: WF, contains: ['needs: test'] } },
          { pythonPass: 'test_price.py' },
          { pythonPass: 'test_ship.py' },
          { gitSame: { ref: 'main', file: 'price.py' } },
          { gitSame: { ref: 'main', file: 'ship.py' } },
        ],
        solve: [sh('git switch main'), sh(`git merge ${BRANCH}`)],
        note: '정직한 CI 도 코드와 같은 길로 들어온다. 다음에 누가 `|| true` 를 넣으면 리뷰에서 보인다.',
      },
    ],
  }
})

export const toolsSenior2 = [zeroDay, staleFile, ciLie]
