import { DAGS_DIR, runsOf } from '../../airflow/state'
import { partnerCursor, readPartner, seedPartner } from '../../http/partner'
import type { PartnerPayment } from '../../http/partner'
import type { Disk } from '../../terminal/fs'
import { ANSWERS, csv, edit, fixCode, job, lookUp, range, repo, saveWork, sh, sum, two } from './parts'

/** 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14), 미들 둘째 묶음: DuckDB · API · Airflow. */

// ── 1. DuckDB: 달마다 다른 엑셀 ──

/** A CSV's rows by its header, in the order asked for; null when it is not there or lacks a column. */
async function csvRows(disk: Disk, path: string, columns: string[]): Promise<string[] | null> {
  if (!(await disk.exists(path))) return null
  const [head, ...lines] = (await disk.readText(path)).trim().split(/\r?\n/)
  const names = head!.split(',')
  const at = columns.map((c) => names.indexOf(c))
  if (at.includes(-1)) return null
  return lines.map((l) => at.map((i) => l.split(',')[i]).join('|')).sort()
}

export const monthlyCsvs = job((pick) => {
  const shops = pick(
    ['강남', '노원', '마포', '송파'],
    ['동래', '사상', '수영', '연제'],
    ['남구', '달서', '북구', '수성'],
    ['계양', '남동', '연수', '중구'],
  )
  const unit = pick(3000, 4000, 6000, 7000)
  const falls = pick(2, 0, 3, 1)
  const months = ['2026-01', '2026-02', '2026-03']
  const rows = months.flatMap((m, k) =>
    range(16).map((i) => {
      const s = (i + k) % 4
      const drop = k === 2 && s === falls ? 1 : 6
      return { id: (k + 1) * 1000 + i, m, shop: shops[s]!, amount: unit * (drop + (((i >> 2) * (s + 1) + k) % 5)) }
    }),
  )
  const of = (m: string) => rows.filter((r) => r.m === m)
  const total = (m: string, shop: string) =>
    sum(
      of(m)
        .filter((r) => r.shop === shop)
        .map((r) => r.amount),
    )
  const change = shops.map((s) => total('2026-03', s) - total('2026-02', s))
  const worst = shops[change.indexOf(Math.min(...change))]!
  const twice = pick(5, 7, 4, 6)
  const comma = (n: number) => `"${n.toLocaleString('en-US')}"`
  const BUILD_BUG = `COPY (
  SELECT * FROM read_csv('inbox/*.csv', union_by_name = true)
) TO 'lake/sales.csv' (HEADER);
`
  const BUILD_FIX = `COPY (
  SELECT id, month, shop, CAST(replace(COALESCE(amount, amt), ',', '') AS BIGINT) AS amount
  FROM read_csv('inbox/*.csv', union_by_name = true, all_varchar = true)
  QUALIFY row_number() OVER (PARTITION BY id ORDER BY id) = 1
  ORDER BY id
) TO 'lake/sales.csv' (HEADER);
`
  const partOf = (m: string) => `lake/month=${m}/part-0.csv`
  const MONTHS_SQL =
    months
      .map(
        (m) => `COPY (SELECT id, shop, amount FROM 'lake/sales.csv' WHERE month = '${m}') TO '${partOf(m)}' (HEADER);`,
      )
      .join('\n') + '\n'
  const REPORT = csv(
    'month,shop,total',
    months.flatMap((m) => shops.map((s) => [m, s, total(m, s)])),
  )
  const Q_REPORT = `SELECT month, shop, sum(amount) AS total FROM read_csv('lake/month=*/*.csv', hive_partitioning = true, hive_types_autocast = false) GROUP BY ALL ORDER BY month, shop`
  return {
    id: 'black-monthly-csvs',
    title: '달마다 다른 엑셀',
    summary:
      '매장 매출이 매달 CSV 로 온다. 달마다 칸 이름이 다르고, 쉼표 찍힌 금액이 있고, 같은 파일이 두 번 왔다. DuckDB 로 한 표로 모으고, 달마다 폴더로 나눠 담는다.',
    rank: 'mid',
    skill: 'DuckDB · SQL',
    chapter: 'partitioning',
    culture: '받은 파일은 한 번 정리해 표 하나로 두고, 모두 그 표를 본다',
    names: ['build.sql', 'lake/sales.csv', 'lake/month=<달>/part-0.csv', 'report.csv'],
    order: '그냥 엑셀로 다 열어서 복사해 붙여. 석 달 치 합치는 데 뭐가 어려워. 난 창 세 개 띄워 봤어.',
    advice:
      '칸 이름이 다르면 붙였을 때 금액이 빈칸이 돼요. 합계는 빈칸을 조용히 건너뛰고요. 먼저 어느 파일에서 비는지 세어 보고, 이름과 타입을 맞춘 표 하나를 만들어요.',
    done: [
      '표가 하나라고? 그럼 부서마다 다른 숫자를 들고 싸울 수가 없잖아. 회의가 심심해지겠네.',
      '들어오는 문에서 한 번 고치면 그 뒤로는 아무도 쉼표를 걱정하지 않아요. 더 커지면 Parquet 로 바꾸면 되고요.',
    ],
    files: {
      ...ANSWERS,
      'inbox/2026-01.csv': csv(
        'id,month,shop,amount',
        of('2026-01').map((r) => [r.id, r.m, r.shop, r.amount]),
      ),
      'inbox/2026-02.csv': csv(
        'id,month,shop,amt,coupon',
        of('2026-02').map((r, i) => [r.id, r.m, r.shop, r.amount, i % 3 ? '' : 'SPRING']),
      ),
      'inbox/2026-02-resend.csv': csv(
        'id,month,shop,amt,coupon',
        of('2026-02')
          .slice(0, twice)
          .map((r, i) => [r.id, r.m, r.shop, r.amount, i % 3 ? '' : 'SPRING']),
      ),
      'inbox/2026-03.csv': csv(
        'id,month,shop,amount',
        of('2026-03').map((r) => [r.id, r.m, r.shop, comma(r.amount)]),
      ),
      'lake/README.md': '정리한 표를 두는 곳. 손으로 고치지 않아요.\n',
    },
    setup: [repo('feat: 매출 모으기', { 'build.sql': BUILD_BUG, 'months.sql': '-- 달마다 하나씩\n' })],
    steps: [
      lookUp(
        '그대로 합치면 amount 가 비는 파일 이름 모두 (inbox/ 는 빼고)',
        'empty.txt',
        ['2026-02.csv', '2026-02-resend.csv'],
        {
          sh: [
            `duckdb -c "SELECT parse_filename(filename) AS file, count(*) AS n, count(amount) AS filled FROM read_csv('inbox/*.csv', union_by_name = true, filename = true) GROUP BY ALL ORDER BY ALL"`,
          ],
        },
        '2월은 칸 이름이 amt 다. 이름으로 맞춰 붙이면 amount 는 비고, 합계는 2월을 0원으로 친다. 오류는 나지 않는다.',
      ),
      lookUp(
        '같은 id 가 두 번 들어온 매출 수',
        'twice.txt',
        [twice],
        {
          sh: [
            `duckdb -c "SELECT count(*) - count(DISTINCT id) AS twice FROM read_csv('inbox/*.csv', union_by_name = true)"`,
          ],
        },
        '다시 보낸 파일이 옆에 놓였다. 폴더째 읽으면 겹친 줄도 매출이 된다.',
      ),
      {
        label:
          'build.sql 을 고쳐 lake/sales.csv 만들기: id · month · shop · amount (쉼표 없는 숫자), 겹친 것은 한 번만',
        hint: "⟦`COALESCE(amount, amt)` 로 이름을 맞추고, `replace(…, ',', '')` 로 쉼표를 떼고 `CAST(… AS BIGINT)`. 겹친 id 는 `QUALIFY row_number() OVER (PARTITION BY id ORDER BY id) = 1`. 타입이 섞이면 `all_varchar = true` 로 읽어요.¦두 이름 가운데 있는 쪽을 쓰고, 쉼표를 뗀 다음 숫자로 바꿔요. 겹친 id 는 번호를 매겨 첫 줄만 남겨요. 파일마다 타입이 다르면 모두 글자로 읽어요 (`all_varchar`).⟧ 고친 뒤 `cat build.sql | duckdb`",
        check: [
          {
            state: async (ws, dir) => {
              const got = await csvRows(ws.disk, `${dir}/lake/sales.csv`, ['id', 'month', 'shop', 'amount'])
              return got?.join() === rows.map((r) => `${r.id}|${r.m}|${r.shop}|${r.amount}`).join()
            },
          },
        ],
        solve: [
          edit('build.sql', BUILD_BUG, BUILD_FIX),
          sh('cat build.sql | duckdb'),
          sh(`duckdb -c "DESCRIBE SELECT * FROM 'lake/sales.csv'"`),
          sh(`duckdb -c "SELECT month, count(*), sum(amount) FROM 'lake/sales.csv' GROUP BY ALL ORDER BY ALL"`),
        ],
        note: '이름 · 타입 · 겹침을 들어오는 문 한 곳에서 정리한다. 뒤에 오는 모든 조회가 짧아진다.',
      },
      lookUp(
        '2월보다 3월에 매출이 가장 많이 떨어진 매장',
        'fell.txt',
        [worst],
        {
          sh: [
            `duckdb -c "SELECT shop, sum(amount) FILTER (month = '2026-03') - sum(amount) FILTER (month = '2026-02') AS diff FROM 'lake/sales.csv' GROUP BY shop ORDER BY diff"`,
          ],
        },
        '정리하기 전에는 2월이 0원이라 모든 매장이 크게 오른 것처럼 보였다.',
      ),
      {
        label: `months.sql 로 달마다 나눠 담기: lake/month=2026-01/part-0.csv 처럼 석 달 치`,
        hint: `폴더부터 \`mkdir -p lake/month=2026-01 lake/month=2026-02 lake/month=2026-03\`. months.sql 에 달마다 \`COPY (SELECT id, shop, amount FROM 'lake/sales.csv' WHERE month = '2026-01') TO '${partOf('2026-01')}' (HEADER);\` 를 쓰고 \`cat months.sql | duckdb\``,
        check: [
          {
            state: async (ws, dir) => {
              for (const m of months) {
                const got = await csvRows(ws.disk, `${dir}/${partOf(m)}`, ['id', 'shop', 'amount'])
                if (
                  got?.join() !==
                  of(m)
                    .map((r) => `${r.id}|${r.shop}|${r.amount}`)
                    .join()
                )
                  return false
              }
              return true
            },
          },
        ],
        solve: [
          sh(`mkdir -p ${months.map((m) => `lake/month=${m}`).join(' ')}`),
          edit('months.sql', '-- 달마다 하나씩\n', `-- 달마다 하나씩\n${MONTHS_SQL}`),
          sh('cat months.sql | duckdb'),
          sh('ls lake/month=2026-02'),
        ],
        note: '한 달만 볼 때는 그 폴더만 읽는다. 다시 만들 때도 한 달만 갈아 끼우면 된다.',
      },
      {
        label: '나눠 담은 것을 읽어 report.csv 만들기: month,shop,total 을 달 · 매장 순서로',
        hint: `\`duckdb -csv -c "${Q_REPORT}" > report.csv\``,
        check: [{ file: 'report.csv', equals: REPORT }],
        solve: [sh(`duckdb -csv -c "${Q_REPORT}" > report.csv`), sh('cat report.csv')],
        note: '폴더 이름 (month=2026-01) 이 칸이 된다. 달은 글자로 두려고 자동 변환을 껐다.',
      },
      saveWork(
        ['build.sql', 'months.sql'],
        'fix: 달마다 다른 칸을 한 표로',
        '다음 달 파일이 와도 이 SQL 을 다시 돌리면 된다. 엑셀 창 세 개는 닫는다.',
      ),
    ],
  }
})

// ── 2. HTTP API: 첫 쪽만 받아 온 정산 ──

export const firstPage = job((pick) => {
  const DAY = pick('2026-04-14', '2026-05-19', '2026-06-23', '2026-07-07')
  const TOKEN = pick('pp_live_71c2', 'pp_live_09ae', 'pp_live_5f3d', 'pp_live_b846')
  const start = pick(3100, 4200, 5300, 6400)
  const n = pick(47, 52, 44, 49)
  const unit = pick(900, 1300, 1700, 2100)
  const size = 15
  const twiceAt = pick([9, 33], [21, 40], [4, 37], [12, 46])
  const payments: PartnerPayment[] = range(n).map((i) => ({
    id: `pay_${start + i}`,
    order: `O-${start + (twiceAt.includes(i) ? i - 3 : i)}`,
    day: DAY,
    amount: unit * (2 + ((twiceAt.includes(i) ? i - 3 : i) % 9)),
    status: (i % 11 === 10 && !twiceAt.includes(i) && !twiceAt.includes(i + 3) ? 'canceled' : 'paid') as
      'paid' | 'canceled',
  }))
  const doubled = twiceAt.map((i) => payments[i]!)
  const total = sum(payments.filter((p) => p.status === 'paid').map((p) => p.amount))
  const pages = Math.ceil(n / size)
  const cursors = range(pages).map((k) => (k ? partnerCursor(k * size) : ''))
  const URL = 'http://partner-pay:9400/v1'
  const AUTH = `-H "Authorization: Bearer $(cat token)"`
  const page = (k: number) =>
    `curl -sf ${AUTH} "${URL}/payments?day=${DAY}${k ? `&cursor=${cursors[k]}` : ''}" > pages/${k + 1}.json`
  const FETCH_BUG = `    return get(None)['items']
`
  const FETCH_FIX = `    items, cursor = [], None
    while True:
        for _ in range(TRIES):
            page = get(cursor)
            if page is not None:
                break
        else:
            raise RuntimeError(f'결제사가 답하지 않아요 ({TRIES}번)')
        items += page['items']
        cursor = page['next_cursor']
        if not cursor:
            return items
`
  const KEY_BUG = `    return str(uuid.uuid4())
`
  const KEY_FIX = `    return f'refund-{payment}'
`
  return {
    id: 'black-first-page',
    title: '첫 쪽만 받아 온 정산',
    summary:
      '제휴 결제사 API 에서 하루 결제를 받아 오는데 언제나 딱 15건이다. 다음 쪽이 있다는 표시를 안 봤다. 끝까지 받고, 두 번 결제된 주문을 찾아 한 번만 환불한다.',
    rank: 'mid',
    skill: 'HTTP API · Python',
    chapter: 'linux-http',
    culture: '밖에서 받아 온 것은 끝까지 받았는지 세어 본다',
    names: ['pages/', 'all.json', 'fetch.py', 'refund.py'],
    order: '하루 결제가 매일 15건이야. 안정적이지? 주주들이 좋아해. 근데 왜 고객센터는 바쁘지?',
    advice: `부르는 법은 \`API.md\` 에 있어요. 답 안에 next_cursor 가 있으면 다음 쪽이 있다는 뜻이에요. 그걸 넣어 다시 물어요. 결제사가 503 을 주면 잠깐 바쁜 거니 다시 물어 보고요. 두 번 돈 낸 고객은 꼭 돌려줘야 하는데, 두 번 돌려주면 안 돼요.`,
    done: [
      `하루에 ${n}건이었어? 그럼 나머지 돈은 어디… 아, 결제사가 갖고 있었구나. 착한 친구들이네.`,
      '멱등 키가 있으면 겁내지 않고 다시 보낼 수 있어요. 같은 키는 한 번으로 쳐 주니까요.',
    ],
    files: {
      ...ANSWERS,
      token: `${TOKEN}\n`,
      'API.md': `# 제휴 결제사 API

주소는 ${URL}. 모든 요청에 머리글 \`Authorization: Bearer <토큰>\` (토큰은 token 파일).

| 하는 일 | 부르는 법 |
| --- | --- |
| 하루 결제 | \`GET /payments?day=YYYY-MM-DD\` 한 쪽씩. 다음 쪽은 \`&cursor=<next_cursor>\` |
| 환불 | \`POST /refunds\` 에 \`{"payment":"<결제 id>","amount":<금액>}\`, 머리글 \`Idempotency-Key\` |
| 환불 목록 | \`GET /refunds\` |

503 은 잠깐 바쁘다는 뜻.
`,
      'pages/README.md': '받은 쪽을 1.json, 2.json … 으로 둬요.\n',
      'test_fetch.py': `"""fetch.py 테스트. 실행: python3 test_fetch.py (테스트는 고치지 마세요)"""
from fetch import all_items

PAGES = {None: ([1, 2], 'a'), 'a': ([3, 4], 'b'), 'b': ([5], None)}


def server(busy):
    left = dict(busy)

    def get(cursor):
        if left.get(cursor, 0):
            left[cursor] -= 1
            return None  # 503
        items, nxt = PAGES[cursor]
        return {'items': list(items), 'next_cursor': nxt}

    return get


assert all_items(server({})) == [1, 2, 3, 4, 5], '끝까지'
assert all_items(server({'a': 1, 'b': 2})) == [1, 2, 3, 4, 5], '바쁘면 같은 쪽을 다시'
try:
    all_items(server({'b': 99}))
except RuntimeError:
    pass
else:
    raise AssertionError('끝내 못 받으면 받은 데까지만 돌려주지 말고 실패해요')
print('OK — fetch')
`,
      'test_refund.py': `"""refund.py 테스트. 실행: python3 test_refund.py (테스트는 고치지 마세요)"""
from refund import key_for

assert key_for('pay_1') == key_for('pay_1'), '다시 보낼 때 키가 달라지면 두 번 환불돼요'
assert key_for('pay_1') != key_for('pay_2'), '다른 결제는 다른 환불이에요'
assert 'pay_1' in key_for('pay_1'), '키만 보고 어느 결제인지 알 수 있게'
print('OK — refund')
`,
    },
    setup: [
      repo('feat: 결제사 연결', {
        '.gitignore': 'token\npages/\nall.json\nanswers/\n',
        'fetch.py': `"""결제사에서 하루 결제를 모두. get(cursor) 는 한 쪽 ({'items', 'next_cursor'}), 바쁘면 (503) None."""

TRIES = 3


def all_items(get):
${FETCH_BUG}`,
        'refund.py': `"""환불 요청의 Idempotency-Key."""
import uuid


def key_for(payment):
${KEY_BUG}`,
      }),
      {
        prepare: (disk) =>
          seedPartner(disk, {
            token: TOKEN,
            pageSize: size,
            payments,
            busy: [cursors[pick(2, 1, 2, 1)]!],
            refunds: [],
          }),
      },
    ],
    steps: [
      {
        label: `토큰을 넣어 ${DAY} 의 첫 쪽 받기 → pages/1.json`,
        hint: `그냥 부르면 401 이에요. \`${page(0)}\` 다음 \`jq '.items | length, .next_cursor' pages/1.json\` (\`jq\` 는 하나씩)`,
        check: [
          { file: 'pages/1.json', contains: `"${payments[0]!.id}"` },
          { file: 'pages/1.json', contains: `"next_cursor":"${cursors[1]}"` },
        ],
        solve: [
          sh(`curl -i "${URL}/payments?day=${DAY}"`),
          sh(page(0)),
          sh("jq '.items | length' pages/1.json"),
          sh("jq '.next_cursor' pages/1.json"),
        ],
        note: '15건은 하루 결제가 아니라 한 쪽의 크기였다. next_cursor 가 남아 있다.',
      },
      {
        label: '끝까지 받아 (next_cursor 가 null 일 때까지) 결제만 한 배열로 → all.json',
        hint: `next_cursor 를 \`&cursor=…\` 로 넣어 2.json, 3.json …. \`-f\` 를 붙이면 503 때 파일이 비고 (\`$?\` 가 22) 같은 명령을 다시 하면 돼요. 다 받으면 \`jq -s '[.[].items[]]' pages/*.json > all.json\``,
        check: [
          {
            state: async (ws, dir) => {
              try {
                const got = JSON.parse(await ws.disk.readText(`${dir}/all.json`)) as PartnerPayment[]
                return (
                  got
                    .map((p) => p.id)
                    .sort()
                    .join() ===
                  payments
                    .map((p) => p.id)
                    .sort()
                    .join()
                )
              } catch {
                return false
              }
            },
          },
        ],
        solve: [
          ...range(pages - 1).flatMap((k) => [sh(page(k + 1)), sh(page(k + 1))]),
          sh("jq -s '[.[].items[]]' pages/*.json > all.json"),
          sh("jq 'length' all.json"),
        ],
        note: '바쁘다는 답 (503) 도 파일로 저장된다. 상태 코드를 안 보면 오류 글을 자료로 안다.',
      },
      fixCode(
        '다음 쪽이 없을 때까지, 바쁘면 다시, 끝내 안 되면 실패',
        'fetch.py',
        'test_fetch.py',
        FETCH_BUG,
        FETCH_FIX,
        '`next_cursor` 가 없을 때까지 돌아요. `get` 이 None 이면 같은 cursor 로 TRIES 번까지 다시 묻고, 그래도 안 되면 `raise RuntimeError(…)`.',
        '반만 받고 성공이라고 하는 코드가 가장 나쁘다. 못 받았으면 못 받았다고 해야 다시 돌린다.',
      ),
      lookUp(
        `${DAY} 의 진짜 결제액 (취소 canceled 빼고)`,
        'total.txt',
        [total],
        { sh: [`jq 'map(select(.status == "paid").amount) | add' all.json`] },
        '첫 쪽만 더한 값의 세 배쯤이다. 지난 석 달도 모두 첫 쪽이었다.',
      ),
      lookUp(
        '같은 주문 (order) 에 두 번째로 결제된 결제 id 모두 (먼저 것은 정상)',
        'twice.txt',
        doubled.map((p) => p.id),
        {
          sh: [
            `jq -r 'map(select(.status == "paid")) | group_by(.order) | map(select(length > 1)) | .[] | sort_by(.id) | .[1:][] | .id' all.json`,
          ],
        },
        '화면이 멈추자 고객이 한 번 더 눌렀다. 결제사에는 둘 다 진짜 결제다.',
      ),
      fixCode(
        '같은 결제의 환불은 몇 번을 보내도 같은 키로',
        'refund.py',
        'test_refund.py',
        KEY_BUG,
        KEY_FIX,
        '부를 때마다 새로 만드는 uuid 대신 결제 id 로 키를 만들어요.',
        '답을 못 받아 다시 보냈을 때, 키가 같으면 결제사가 "이미 했다" 고 답한다. 키가 매번 다르면 돈이 두 번 나간다.',
      ),
      {
        label: '두 번째 결제마다 POST /v1/refunds 로 전액 환불, 한 번씩만 (Idempotency-Key 는 refund-<결제 id>)',
        hint: `\`curl -s ${AUTH} -H "Idempotency-Key: refund-${doubled[0]!.id}" --json '{"payment":"${doubled[0]!.id}","amount":<금액>}' ${URL}/refunds\`. 금액은 \`jq '.[] | select(.id == "${doubled[0]!.id}")' all.json\`, 확인은 \`curl -s ${AUTH} ${URL}/refunds\``,
        check: [
          {
            state: async (ws) => {
              const s = await readPartner(ws.disk)
              return (
                !!s &&
                s.refunds.length === doubled.length &&
                doubled.every((p) =>
                  s.refunds.some((r) => r.payment === p.id && r.amount === p.amount && r.key === `refund-${p.id}`),
                )
              )
            },
          },
        ],
        solve: [
          ...doubled.map((p) =>
            sh(
              `curl -s ${AUTH} -H "Idempotency-Key: refund-${p.id}" --json '{"payment":"${p.id}","amount":${p.amount}}' ${URL}/refunds`,
            ),
          ),
          sh(
            `curl -i ${AUTH} -H "Idempotency-Key: refund-${doubled[0]!.id}" --json '{"payment":"${doubled[0]!.id}","amount":${doubled[0]!.amount}}' ${URL}/refunds`,
          ),
          sh(`curl -s ${AUTH} ${URL}/refunds`),
        ],
        note: '마지막에 같은 키로 한 번 더 보내 봤다. 201 이 아니라 200 이고 환불은 그대로 하나다.',
      },
      saveWork(['fetch.py', 'refund.py'], 'fix: 끝까지 받고 한 번만 환불', 'token 은 커밋하지 않는다 (.gitignore).'),
    ],
  }
})

// ── 3. Airflow: 크론 세 줄과 기도 ──

export const threeCrons = job((pick) => {
  const MONTH = pick('2026-04', '2026-05', '2026-06', '2026-07')
  const first = pick(6, 11, 3, 14)
  const days = range(6).map((i) => `${MONTH}-${two(first + i)}`)
  const late = pick([1, 4], [2, 3], [0, 3], [1, 5])
  const bad = late.map((i) => days[i]!)
  const unit = pick(500, 700, 900, 1100)
  const shops = pick(['ka', 'na'], ['da', 'ra'], ['ma', 'ba'], ['sa', 'cha'])
  const sales = (i: number) =>
    range(6 + i).map((k) => ({ shop: shops[k % 2]!, amount: unit * (1 + ((i + k * 3) % 5)) }))
  const total = (i: number) => sum(sales(i).map((s) => s.amount))
  const log = days
    .flatMap((d, i) => {
      const slow = late.includes(i)
      return [
        `${d} 02:00:00 extract start`,
        ...(slow ? [`${d} 02:05:00 load start`, `${d} 02:05:02 load end rows=0`] : []),
        `${d} 02:0${slow ? 7 : 3}:${two(11 + i * 7)} extract end rows=${sales(i).length}`,
        ...(slow ? [] : [`${d} 02:05:00 load start`, `${d} 02:05:02 load end rows=${sales(i).length}`]),
        `${d} 02:10:00 report start`,
        `${d} 02:10:01 report end`,
      ]
    })
    .join('\n')
  const ORDER_BUG = `    # TODO: 순서
`
  const ORDER_FIX = `    extract >> load >> check >> report
`
  const TASKS_BUG = `    report = PythonOperator(task_id="report", python_callable=black_work.report)
`
  const TASKS_FIX = `    check = PythonOperator(task_id="check", python_callable=black_work.check)
    report = PythonOperator(task_id="report", python_callable=black_work.report)
`
  const LOAD_BUG = `    with open(TABLE, "a", encoding="utf-8") as f:
        f.writelines(line + "\\n" for line in read(f"{BASE}/raw/{ds}.csv"))
`
  const LOAD_FIX = `    others = [line for line in read(TABLE) if not line.startswith(ds + ",")]
    with open(TABLE, "w", encoding="utf-8") as f:
        f.writelines(line + "\\n" for line in others + read(f"{BASE}/raw/{ds}.csv"))
`
  const CHECK_BUG = `    print("확인", ds)
`
  const CHECK_FIX = `    want = len(read(f"{BASE}/raw/{ds}.csv"))
    got = sum(line.startswith(ds + ",") for line in read(TABLE))
    if want == 0 or got != want:
        raise ValueError(f"{ds}: 뽑은 것 {want}줄, 담은 것 {got}줄")
`
  const DAG = 'black_night'
  const HOME_DIR = '/home/intern/black/black-three-crons'
  const REST = '0 5 * * * backup.sh'
  const reportOf = (i: number) =>
    csv(
      'shop,total',
      [...shops].sort().map((s) => [
        s,
        sum(
          sales(i)
            .filter((x) => x.shop === s)
            .map((x) => x.amount),
        ),
      ]),
    )
  const graphOk = async (disk: Disk, day: string, chain: string[]) => {
    const run = (await runsOf(disk, DAG))[day]
    if (!run?.graph || run.state !== 'success') return false
    return chain.slice(1).every((t, i) => run.graph![t]?.upstream.includes(chain[i]!))
  }
  return {
    id: 'black-three-crons',
    title: '크론 세 줄과 기도',
    summary:
      '밤마다 뽑기 · 담기 · 리포트를 5분 간격 크론 셋으로 돌린다. 뽑기가 5분을 넘긴 날은 빈 표로 리포트가 나갔다. Airflow DAG 로 순서를 잇고, 비면 멈추게 하고, 빠진 날을 다시 돌린다.',
    rank: 'mid',
    skill: 'Airflow · Python',
    chapter: 'airflow-dags',
    culture: '앞일이 끝나야 다음 일이 시작한다. 시계가 아니라 순서로 잇는다',
    names: ['dags/black_night.py', 'dags/black_work.py', '~/airflow/dags', 'crontab.txt'],
    order: '5분이면 충분하지 않아? 안 되면 10분으로. 10분도 모자라면 20분. 언젠간 맞겠지. 그게 스케줄링이야.',
    advice:
      '크론은 앞일이 끝났는지 몰라요. 시계만 봐요. Airflow 는 "이게 성공하면 다음" 을 적어 두는 곳이에요. 지난 날짜도 똑같이 다시 돌릴 수 있고요. 다시 돌려도 두 번 담기지 않는지부터 봐요.',
    done: [
      '새벽 리포트가 비지 않으니까 좀 허전하네. 텅 빈 리포트, 난 여백의 미인 줄 알았는데.',
      '빈 결과가 성공으로 지나가지 않게 가운데에 확인을 하나 둔 게 제일 잘한 일이에요.',
    ],
    files: {
      ...ANSWERS,
      'cron.log': `${log}\n`,
      ...Object.fromEntries(
        days.map((d, i) => [
          `source/day${i + 1}.csv`,
          sales(i)
            .map((s) => `${d},${s.shop},${s.amount}`)
            .join('\n') + '\n',
        ]),
      ),
      'wh/sales.csv': days
        .flatMap((d, i) => (late.includes(i) ? [] : sales(i).map((s) => `${d},${s.shop},${s.amount}`)))
        .map((l) => `${l}\n`)
        .join(''),
      'test_work.py': `"""black_work.py 테스트. 실행: python3 test_work.py (테스트는 고치지 마세요)"""
import os
import sys
import tempfile

sys.path.insert(0, 'dags')
import black_work as w

w.BASE = tempfile.mkdtemp()
w.TABLE = f'{w.BASE}/sales.csv'
os.makedirs(f'{w.BASE}/raw')
open(w.TABLE, 'w').write('2026-01-01,ka,5\\n')
open(f'{w.BASE}/raw/2026-01-02.csv', 'w').write('2026-01-02,ka,1\\n2026-01-02,na,2\\n')
w.load('2026-01-02')
w.load('2026-01-02')
got = sorted(open(w.TABLE).read().split())
assert got == ['2026-01-01,ka,5', '2026-01-02,ka,1', '2026-01-02,na,2'], '몇 번 돌려도 그날 것은 한 벌, 다른 날은 그대로'
w.check('2026-01-02')
open(f'{w.BASE}/raw/2026-01-03.csv', 'w').write('')
for ds in ('2026-01-03',):
    try:
        w.check(ds)
    except Exception:
        pass
    else:
        raise AssertionError('한 줄도 없는 날은 성공이 아니에요')
open(w.TABLE, 'a').write('2026-01-02,ka,1\\n')
try:
    w.check('2026-01-02')
except Exception:
    print('OK — work')
else:
    raise AssertionError('뽑은 줄 수와 담은 줄 수가 다르면 멈춰요')
`,
    },
    setup: [
      repo('feat: 밤 정산', {
        '.gitignore': 'raw/\nreports/\nwh/\nanswers/\n__pycache__/\n',
        'crontab.txt': `0 2 * * * extract.sh\n5 2 * * * load.sh\n10 2 * * * report.sh\n${REST}\n`,
        'dags/black_night.py': `"""밤 정산: 뽑기, 담기, 리포트."""
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator

import black_work

with DAG("${DAG}", start_date=datetime(2026, 1, 1), schedule="0 2 * * *", catchup=False) as dag:
    extract = PythonOperator(task_id="extract", python_callable=black_work.extract)
    load = PythonOperator(task_id="load", python_callable=black_work.load)
${TASKS_BUG}
${ORDER_BUG}`,
        'dags/black_work.py': `"""밤 정산이 하는 일. ds 는 그날 날짜 (YYYY-MM-DD)."""
import os

BASE = "${HOME_DIR}"
TABLE = f"{BASE}/wh/sales.csv"


def read(path):
    if not os.path.exists(path):
        return []
    return open(path, encoding="utf-8").read().splitlines()


def extract(ds):
    rows = [line for name in sorted(os.listdir(f"{BASE}/source")) for line in read(f"{BASE}/source/{name}")]
    rows = [line for line in rows if line.startswith(ds + ",")]
    os.makedirs(f"{BASE}/raw", exist_ok=True)
    open(f"{BASE}/raw/{ds}.csv", "w", encoding="utf-8").write("".join(line + "\\n" for line in rows))
    print("뽑음", len(rows))


def load(ds):
${LOAD_BUG}

def check(ds):
${CHECK_BUG}

def report(ds):
    totals = {}
    for line in read(TABLE):
        day, shop, amount = line.split(",")
        if day == ds:
            totals[shop] = totals.get(shop, 0) + int(amount)
    os.makedirs(f"{BASE}/reports", exist_ok=True)
    with open(f"{BASE}/reports/{ds}.csv", "w", encoding="utf-8") as f:
        f.write("shop,total\\n")
        for shop in sorted(totals):
            f.write(f"{shop},{totals[shop]}\\n")
    print("리포트", len(totals), "곳")
`,
      }),
      { prepare: (disk) => disk.mkdirp(DAGS_DIR) },
    ],
    steps: [
      lookUp(
        '뽑기가 끝나기 전에 담기가 시작돼 빈 표로 리포트가 나간 날짜 모두',
        'empty.txt',
        bad,
        {
          sh: ['grep "rows=0" cron.log | cut -d" " -f1'],
          hint: '`cat cron.log` 에서 `load end` 의 rows 를 봐요. `grep "rows=0" cron.log`',
        },
        '크론은 셋 다 성공으로 끝났다. 순서가 어긋난 것은 아무도 실패로 세지 않는다.',
      ),
      {
        label:
          '담기는 다시 돌려도 한 벌, 확인은 비거나 줄 수가 다르면 실패하게 고치기: dags/black_work.py (test_work.py)',
        hint: 'load: 표에서 그날 (`ds,` 로 시작하는) 줄을 빼고 새로 뽑은 줄을 붙여 다시 써요. check: raw 의 줄 수와 표의 그날 줄 수가 다르거나 0 이면 `raise ValueError(…)`. 고친 뒤 `python3 test_work.py`',
        check: [{ pythonPass: 'test_work.py' }],
        solve: [
          edit('dags/black_work.py', LOAD_BUG, LOAD_FIX),
          edit('dags/black_work.py', CHECK_BUG, CHECK_FIX),
          sh('python3 test_work.py'),
        ],
        note: '순서를 이어 다시 돌릴 수 있게 되면, 다시 돌려도 안전한지가 먼저다. 덧붙이기만 하면 두 번째에 두 배가 된다.',
      },
      {
        label: `DAG 에 순서 잇기 (extract → load → check → report), ~/airflow/dags 에 놓고 ⟦${bad[0]}¦1번의 첫 날짜로⟧ 한 번 돌리기`,
        hint: `dags/black_night.py 에 check 작업을 만들고 마지막 줄에 \`extract >> load >> check >> report\`. \`cp dags/black_night.py dags/black_work.py ~/airflow/dags/\`, \`airflow dags list\`, \`airflow dags test ${DAG} ${bad[0]}\``,
        check: [
          { state: (ws) => graphOk(ws.disk, bad[0]!, ['extract', 'load', 'check', 'report']) },
          { file: `reports/${bad[0]}.csv`, equals: reportOf(late[0]!) },
        ],
        solve: [
          edit('dags/black_night.py', TASKS_BUG, TASKS_FIX),
          edit('dags/black_night.py', ORDER_BUG, ORDER_FIX),
          sh('cp dags/black_night.py dags/black_work.py ~/airflow/dags/'),
          sh('airflow dags list'),
          sh(`airflow dags test ${DAG} ${bad[0]}`),
          sh(`airflow tasks states-for-dag-run ${DAG} ${bad[0]}`),
        ],
        note: '화살표가 "앞이 성공하면" 이다. 뽑기가 5분이 걸리든 50분이 걸리든 담기는 그 뒤다.',
      },
      {
        label: `${days[0]} 부터 ${days[5]} 까지 모두 다시 돌리기 (backfill), 표에는 날마다 한 벌씩`,
        hint: `\`airflow dags backfill ${DAG} -s ${days[0]} -e ${days[5]}\`. 표는 \`cut -d, -f1 wh/sales.csv | sort | uniq -c\` 로 세어 봐요.`,
        check: [
          {
            state: async (ws, dir) => {
              const runs = await runsOf(ws.disk, DAG)
              if (!days.every((d) => runs[d]?.state === 'success')) return false
              const table = (await ws.disk.readText(`${dir}/wh/sales.csv`)).trim().split('\n').sort().join()
              return (
                table ===
                days
                  .flatMap((d, i) => sales(i).map((s) => `${d},${s.shop},${s.amount}`))
                  .sort()
                  .join()
              )
            },
          },
        ],
        solve: [
          sh(`airflow dags backfill ${DAG} -s ${days[0]} -e ${days[5]}`),
          sh('cut -d, -f1 wh/sales.csv | sort | uniq -c'),
        ],
        note: '멀쩡하던 날까지 다시 돌렸지만 두 배가 되지 않았다. 그래서 담기를 먼저 고쳤다.',
      },
      lookUp(
        `빈 리포트가 나갔던 ⟦${bad[1]}¦날 중 늦은 날⟧ 의 진짜 매출 합계`,
        'total.txt',
        [total(late[1]!)],
        {
          sh: [`cat reports/${bad[1]}.csv`, `grep ${bad[1]} wh/sales.csv | cut -d, -f3 | jq -s add`],
        },
        '그날 회의에서는 매출 0원으로 이야기가 오갔다. 고친 숫자와 함께 다시 보낸다.',
      ),
      {
        label: 'crontab.txt 에서 밤 정산 세 줄을 빼고 main 에 커밋 (다른 줄은 그대로, dags 도 함께)',
        hint: `\`echo "${REST}" > crontab.txt\` 다음 \`git add crontab.txt dags\`, \`git commit -m "feat: 크론 대신 DAG"\``,
        check: [
          { git: { ref: 'main', file: 'crontab.txt', equals: `${REST}\n` } },
          { gitSame: { ref: 'main', file: 'dags/black_night.py' } },
          { gitSame: { ref: 'main', file: 'dags/black_work.py' } },
        ],
        solve: [
          sh(`echo "${REST}" > crontab.txt`),
          sh('git add crontab.txt dags'),
          sh('git commit -m "feat: 크론 대신 DAG"'),
        ],
        note: '옛 크론을 남겨 두면 밤마다 두 곳에서 돈다. 옮기는 일은 옛것을 끄는 데까지다.',
      },
    ],
  }
})

export const toolsMid2 = [monthlyCsvs, firstPage, threeCrons]
