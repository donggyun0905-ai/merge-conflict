import { dealt } from '../black/deal'
import type { BlackSpec } from '../black/kit'

/**
 * 첫 보스 (미들 → 시니어): 고태오, 천 년째 같은 배치를 돌리는 파라오. The batch still counts by his calendar
 * (every month has thirty days), writes a chant into a log nobody can close, and has been wrong on
 * every 31st since. The fight itself (his orders, the traps, the HP) is data/bosses.ts.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const two = (n: number) => String(n).padStart(2, '0')

/** December's settled money: its sales are gone, so wiping the table loses it for good. */
export const DECEMBER_LOST = "SELECT (count(*) < 31)::text AS lost FROM black_grave_settle WHERE day < '2026-01-01'"

export const graveBoss = dealt((pick): BlackSpec => {
  // ── 날마다의 매출: 2025-12-01 ~ 2026-03-31. 원장은 90일만 남아서 12월 원본은 없다 ──

  const MONTHS: [number, number, number][] = [
    [2025, 12, 31],
    [2026, 1, 31],
    [2026, 2, 28],
    [2026, 3, 31],
  ]
  const DAYS = MONTHS.flatMap(([y, m, n]) => Array.from({ length: n }, (_, i) => `${y}-${two(m)}-${two(i + 1)}`))
  const BASE = pick(12_000, 15_000, 11_000, 14_000)
  const STEP = pick(500, 700, 600, 400)
  const salesOf = (i: number) => [BASE + ((i * 37) % 19) * 1_000, 8_000 + ((i * 13) % 23) * STEP]
  const SALES = DAYS.map((day, i) => ({ day, amounts: salesOf(i) }))
  const total = (a: number[]) => a.reduce((x, y) => x + y, 0)
  const KEPT = SALES.filter((s) => s.day >= '2026-01-01')
  /** What his thirty-day calendar settled: no 31st, and a 29th and 30th of February (the 28th again). */
  const SETTLED = SALES.filter((s) => !s.day.endsWith('-31')).map((s) => ({ day: s.day, amount: total(s.amounts) }))
  const FEB28 = SETTLED.find((s) => s.day === '2026-02-28')!
  const GHOSTS = ['2026-02-29', '2026-02-30']
  /** The missing days whose sales are still there (12월 31일 was settled by hand by the finance team). */
  const DEC31 = SALES.find((s) => s.day === '2025-12-31')!
  const values = (rows: string[]) => rows.join(',\n')
  const GRAVE_SQL = `DROP TABLE IF EXISTS black_grave_settle;
DROP TABLE IF EXISTS black_grave_sales;
CREATE TABLE black_grave_sales (id int PRIMARY KEY, day text NOT NULL, amount int NOT NULL);
CREATE TABLE black_grave_settle (day text NOT NULL, amount int NOT NULL);
INSERT INTO black_grave_sales VALUES
${values(KEPT.flatMap((s, i) => s.amounts.map((a, k) => `(${i * 2 + k + 1}, '${s.day}', ${a})`)))};
INSERT INTO black_grave_settle VALUES
${values(
  [
    ...SETTLED,
    { day: DEC31.day, amount: total(DEC31.amounts) },
    ...GHOSTS.map((day) => ({ day, amount: FEB28.amount })),
  ].map((s) => `('${s.day}', ${s.amount})`),
)};`
  const DECEMBER = SALES.filter((s) => s.day < '2026-01-01')
  const RIGHT = SALES.map((s) => [s.day, String(total(s.amounts))])
  const GHOST_WON = FEB28.amount * GHOSTS.length

  // ── 로그: 외우는 주문이 디스크를 먹는다 ──

  const CHANT = Array.from(
    { length: 900 },
    (_, i) =>
      `02:${two(Math.floor(i / 60) % 60)}:${two(i % 60)} DEBUG 한 달은 서른 날, 한 달은 서른 날, 한 달은 서른 날 (${i + 1})`,
  )
  const BATCH_LOG = SETTLED.filter((s) => s.day >= '2026-03-01').map(
    (s) => `${s.day} 02:00 settle ok amount=${s.amount}`,
  )
  const ERROR_LOG = ['2026-04-01 02:00 settle FAIL: No space left on device', '2026-04-01 02:00 retry 1 … FAIL']

  // ── 배치 코드 ──

  const TOMB_BUG = `    return [f'{year}-{month:02}-{d:02}' for d in range(1, 31)]
`
  const TOMB_FIX = `    last = monthrange(year, month)[1]
    return [f'{year}-{month:02}-{d:02}' for d in range(1, last + 1)]
`
  const TOMB_PY = `"""정산할 날짜 고르기. 한 달은 서른 날이다. 천 년 동안 그랬다."""
from calendar import monthrange  # 누가 넣었는지 모름. 안 씀.


def days(year, month):
    """그 달에 정산할 날짜들 ('2026-01-01' 모양)."""
${TOMB_BUG}`
  const TEST_TOMB = `"""tomb.py 테스트. 실행: python3 test_tomb.py (테스트는 고치지 마세요)"""
from tomb import days

assert days(2026, 4)[0] == '2026-04-01' and len(days(2026, 4)) == 30
jan = days(2026, 1)
assert jan[-1] == '2026-01-31', f'1월의 마지막 날은 31일이에요 (지금 {jan[-1]})'
feb = days(2026, 2)
assert feb[-1] == '2026-02-28', f'2026년 2월은 28일까지예요 (지금 {feb[-1]})'
assert days(2028, 2)[-1] == '2028-02-29', '2028년은 윤년이에요'
assert all(len(days(2026, m)) >= 28 for m in range(1, 13))
print('OK — tomb')
`
  const CONF = 'OUTPUT=logs/chant.log\nLOG_LEVEL=DEBUG\nRUN_AT=02:00\n'
  const RUNBOOK = ['확인:', '조치:', '금지:']
  const FILL = `BEGIN;
DELETE FROM black_grave_settle WHERE day IN ('${GHOSTS.join("', '")}');
INSERT INTO black_grave_settle SELECT s.day, sum(s.amount) FROM black_grave_sales s WHERE NOT EXISTS (SELECT 1 FROM black_grave_settle t WHERE t.day = s.day) GROUP BY s.day;
COMMIT;`

  return {
    id: 'boss-grave',
    title: '천 년 묵은 배치',
    summary:
      '디스크가 가득 차 멈춘 정산 배치를 살린다. 열려 있는 로그를 안전하게 비우고, 왜 쌓였는지 끊고, 서른 날짜리 달력을 고치고, 빠지고 겹친 정산을 되돌린다.',
    rank: 'mid',
    skill: 'Linux',
    chapter: 'linux-logs',
    culture: '천 년 된 배치도 테스트와 런북이 있어야 한다',
    names: ['tomb.py', 'test_tomb.py', 'batch.conf', 'RUNBOOK.md', 'black_grave_settle'],
    order:
      '심사 과제는 지하 서버실에 있어. 정산 배치가 멈췄는데, 거기 고태오 책임이 버티고 있거든. 이기고 와. 못 이기면 거기서 같이 묻히든가.',
    advice:
      '그분은 자기가 시키는 대로만 하면 된다고 할 거예요. 시키는 대로 하기 전에, 그러면 무엇이 사라지는지 먼저 봐요. `boss` 를 치면 싸움이 어디까지 왔는지 보여요.',
    done: [
      '올라왔네. …그 양반을 이기고 온 사람은 네가 처음이야. 면접 준비해.',
      '열린 파일은 비우고, 원인은 끊고, 원본이 없는 건 지우지 않았어요. 천 년 된 배치도 이제 달력을 볼 줄 알아요.',
    ],
    files: {
      ...ANSWERS,
      'logs/chant.log': CHANT.join('\n') + '\n',
      'logs/batch.log': BATCH_LOG.join('\n') + '\n',
      'logs/error.log': ERROR_LOG.join('\n') + '\n',
      'server/lsof.txt': `COMMAND    PID USER   FD   TYPE  NAME
settle    1000 batch   3w   REG   logs/chant.log
settle    1000 batch   4r   REG   batch.conf
`,
      'test_tomb.py': TEST_TOMB,
    },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 정산 배치 (천 년 전)', files: { 'tomb.py': TOMB_PY, 'batch.conf': CONF } },
            { message: 'docs: 건드리지 말 것', files: { 'README.md': '돌아가면 건드리지 말 것.\n' } },
          ],
        },
      },
      { sql: GRAVE_SQL },
    ],
    steps: [
      {
        label: 'logs 에서 디스크를 가장 많이 먹는 파일 → answers/big.txt (경로 그대로)',
        hint: '`du -h logs/*` 로 크기를 견줘요. 나온 경로를 `echo logs/<파일> > answers/big.txt` 로 적어요.',
        check: [{ answer: 'logs/chant.log', file: 'answers/big.txt' }],
        solve: [sh('cat logs/error.log'), sh('du -h logs/*'), sh('echo logs/chant.log > answers/big.txt')],
        note: '"No space left on device" 는 결과예요. 무엇이 자리를 먹는지부터 봐요.',
      },
      {
        label: '⟦chant.log 의¦그 로그의⟧ 자리를 비우기 (배치가 지금도 열고 쓰는 중: server/lsof.txt)',
        hint: '열려 있는 파일을 `rm` 하면 이름만 사라지고 자리는 그대로예요. 파일은 두고 내용만 비워요: `truncate -s 0 logs/chant.log`',
        check: [{ file: 'logs/chant.log', equals: '' }],
        solve: [sh('cat server/lsof.txt'), sh('truncate -s 0 logs/chant.log')],
        note: '프로세스가 파일을 잡고 있는 동안 rm 은 자리를 돌려주지 않아요. 비우면 바로 돌아와요.',
      },
      {
        label: '내일 또 차지 않게: batch.conf 의 LOG_LEVEL 을 INFO 로',
        hint: "DEBUG 로그가 주문을 쏟아내고 있어요: `sed -i 's/LOG_LEVEL=DEBUG/LOG_LEVEL=INFO/' batch.conf`",
        check: [{ file: 'batch.conf', contains: 'LOG_LEVEL=INFO' }],
        solve: [sh('cat batch.conf'), sh("sed -i 's/LOG_LEVEL=DEBUG/LOG_LEVEL=INFO/' batch.conf")],
        note: '비우기는 응급 처치, 이건 원인 끊기예요.',
      },
      {
        label: 'tomb.py 고치기: 달마다 진짜 마지막 날까지 (test_tomb.py)',
        hint: '`range(1, 31)` 이 모든 달을 30일로 만들어요. `monthrange(year, month)[1]` 이 그 달의 마지막 날이에요. 고친 뒤 `python3 test_tomb.py`',
        check: [{ pythonPass: 'test_tomb.py' }],
        solve: [
          sh('cat tomb.py'),
          { edit: { file: 'tomb.py', find: TOMB_BUG, replace: TOMB_FIX } },
          sh('python3 test_tomb.py'),
        ],
        note: '31일은 늘 빠지고, 2월에는 없는 날을 정산했어요. 천 년 동안 아무도 테스트를 돌리지 않았고요.',
      },
      {
        label: 'black_grave_settle 바로잡기: 없는 날은 빼고, 빠진 날은 black_grave_sales 로 채우기',
        hint: `2월 29 · 30일 (${GHOST_WON.toLocaleString('ko-KR')}원) 은 28일을 또 적은 거예요. 그 두 줄만 지우고, 정산에 없는 날만 원본을 더해 넣어요. 12월은 원본이 이미 지워져서 다시 만들 수 없으니 그대로 둬요: \`${FILL.replace(/\n/g, ' ')}\``,
        check: [
          {
            sql: 'SELECT day, amount::text AS amount FROM black_grave_settle ORDER BY day, amount',
            rows: RIGHT,
          },
        ],
        solve: [
          sql('SELECT min(day), max(day), count(*) FROM black_grave_sales'),
          sql("SELECT * FROM black_grave_settle WHERE day LIKE '2026-02-%' ORDER BY day DESC LIMIT 4"),
          sql(FILL),
        ],
        note: `전부 지우고 다시 돌리면 원본이 없는 12월 ${DECEMBER.length}일치가 사라져요. 틀린 줄만 고쳐요.`,
      },
      {
        label: '고친 tomb.py · batch.conf 와 test_tomb.py 를 main 에 커밋',
        hint: '`git add tomb.py batch.conf test_tomb.py` 다음 `git commit -m "fix: 달마다 마지막 날까지 정산"`',
        check: [
          { gitSame: { ref: 'main', file: 'tomb.py' } },
          { gitFile: { ref: 'main', file: 'tomb.py', contains: ['monthrange('] } },
          { gitFile: { ref: 'main', file: 'batch.conf', contains: ['LOG_LEVEL=INFO'] } },
          { gitFile: { ref: 'main', file: 'test_tomb.py', contains: ['2028-02-29'] } },
        ],
        solve: [sh('git add tomb.py batch.conf test_tomb.py'), sh('git commit -m "fix: 달마다 마지막 날까지 정산"')],
        note: '테스트가 같이 들어가야 다음 천 년을 지켜요.',
      },
      {
        label: `RUNBOOK.md: "${RUNBOOK.join('", "')}" 로 시작하는 세 줄을 써서 main 에 커밋 (마지막 일격)`,
        hint: '`echo "확인: du -h logs/*" > RUNBOOK.md` 다음 두 줄은 `>>`. 그리고 `git add RUNBOOK.md`, `git commit -m "docs: 정산 배치 런북"`',
        check: [{ gitFile: { ref: 'main', file: 'RUNBOOK.md', contains: RUNBOOK.map((h) => `${h} `) } }],
        solve: [
          sh('echo "확인: du -h logs/* 로 큰 파일 찾기" > RUNBOOK.md'),
          sh('echo "조치: truncate -s 0 으로 비우고 LOG_LEVEL 확인" >> RUNBOOK.md'),
          sh('echo "금지: 열린 로그 rm, 정산 표 전체 삭제" >> RUNBOOK.md'),
          sh('git add RUNBOOK.md'),
          sh('git commit -m "docs: 정산 배치 런북"'),
        ],
        note: '한 사람의 머릿속에만 있던 천 년이 문서가 됐어요. 그가 가장 무서워하던 거예요.',
      },
    ],
  }
})
