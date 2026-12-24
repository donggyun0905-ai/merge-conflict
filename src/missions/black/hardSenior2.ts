import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/** 지옥회사 시니어의 새 하드 업무 (H-6): 초록불 배치 · 새는 메모리 · 퇴사자 계정 · 쏠린 조인 · 두 번 세는 집계. */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const edit = (file: string, find: string, replace: string) => ({ edit: { file, find, replace } })
const two = (n: number) => String(n).padStart(2, '0')
const csv = (head: string, rows: (string | number)[][]) => [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'
const values = (rows: string[]) => rows.join(', ')
const commit = (files: string, message: string) => [sh(`git add ${files}`), sh(`git commit -m "${message}"`)]

// ── 1. 초록불인데 밤마다 비는 배치 ──

export const greenLies = dealt((pick): BlackSpec => {
  const ALARM = pick('SourceTimeout', 'SalesDbTimeout', 'ShopApiTimeout', 'LedgerTimeout')
  const DAYS = Array.from({ length: 10 }, (_, i) => `2026-03-${two(pick(16, 6, 11, 20) + i)}`)
  /** The nights the source timed out and the task said "success" all the same. */
  const HOLLOW = pick([3, 6, 7], [1, 4, 8], [2, 3, 7], [0, 6, 9]).map((i) => DAYS[i]!)
  /** Run again by hand the next morning, which added the day a second time. */
  const DOUBLED = DAYS[pick(5, 2, 6, 4)]!
  const SALES = DAYS.flatMap((d, i) =>
    Array.from({ length: 6 + (i % 3) }, (_, k) => ({
      day: d,
      store: 1 + (k % 3),
      amount: 10 + ((i * 7 + k * 3) % 9) * pick(5, 4, 6, 7),
    })),
  )
  const daySum = (d: string) => SALES.filter((s) => s.day === d).reduce((n, s) => n + s.amount, 0)
  const RUNS = DAYS.flatMap((d, i) => {
    const rows = HOLLOW.includes(d) ? 0 : 6 + (i % 3)
    return [
      [d, 'extract', 'success', rows],
      [d, 'load', 'success', rows],
      [d, 'publish', 'success', 1],
    ]
  })
  const TASK_LOG = DAYS.map((d) =>
    HOLLOW.includes(d)
      ? `${d} 02:00 extract start\n${d} 02:30 extract WARN 무시함: ${ALARM}('sales-db 30분 응답 없음')\n${d} 02:30 extract done rows=0`
      : `${d} 02:00 extract start\n${d} 02:04 extract done rows=${SALES.filter((s) => s.day === d).length}`,
  ).join('\n')
  const GREEN_SQL = `DROP TABLE IF EXISTS black_green_sales, black_green_daily;
CREATE TABLE black_green_sales (id serial PRIMARY KEY, day date NOT NULL, store int NOT NULL, amount int NOT NULL);
INSERT INTO black_green_sales (day, store, amount) VALUES ${values(SALES.map((s) => `('${s.day}', ${s.store}, ${s.amount})`))};
CREATE TABLE black_green_daily (day date NOT NULL, amount int NOT NULL);
INSERT INTO black_green_daily VALUES ${values([
    ...DAYS.filter((d) => !HOLLOW.includes(d)).map((d) => `('${d}', ${daySum(d)})`),
    `('${DOUBLED}', ${daySum(DOUBLED)})`,
  ])};`
  const TRUTH = 'SELECT day, sum(amount) FROM black_green_sales GROUP BY day'
  const REFILL = `BEGIN;
DELETE FROM black_green_daily WHERE day IN ('${[...HOLLOW, DOUBLED].join("', '")}');
INSERT INTO black_green_daily SELECT day, sum(amount) FROM black_green_sales WHERE day IN ('${[...HOLLOW, DOUBLED].join("', '")}') GROUP BY day;
ALTER TABLE black_green_daily ADD PRIMARY KEY (day);
COMMIT;`
  const TASK_BUG = `    try:
        rows = source(day)
    except Exception as e:
        print('WARN 무시함:', repr(e))
        rows = []
    return rows
`
  const TASK_FIX = `    for attempt in range(tries):
        try:
            rows = source(day)
            break
        except ${ALARM}:
            if attempt == tries - 1:
                raise
    if len(rows) * 2 < usual:
        raise TooFewRows(f'{day}: {len(rows)}줄 (보통 {usual}줄)')
    return rows
`
  const TASK_PY = `"""밤마다 도는 extract 작업. 예외가 밖으로 나가야 Airflow 가 빨간불을 켜요."""


class ${ALARM}(Exception):
    pass


class TooFewRows(Exception):
    pass


def extract(source, day, usual, tries=3):
    """source(day) 의 줄들을 돌려줘요. usual: 보통 하루의 줄 수.

    - ${ALARM} 은 tries 번까지 해 보고, 그래도 안 되면 그대로 던져요.
    - 다른 예외는 다시 해 보지 않고 바로 던져요.
    - 보통의 절반이 안 되면 TooFewRows 를 던져요.
    """
${TASK_BUG}`
  const TEST_TASK = `"""task.py 테스트. 실행: python3 test_task.py (테스트는 고치지 마세요)"""
from task import ${ALARM}, TooFewRows, extract


def source(*answers):
    left, calls = list(answers), []

    def ask(day):
        calls.append(day)
        a = left.pop(0)
        if isinstance(a, Exception):
            raise a
        return a

    ask.calls = calls
    return ask


def raised(kind, src, usual=8):
    try:
        extract(src, '2026-03-19', usual)
    except kind:
        return len(src.calls)
    except Exception as e:
        return repr(e)
    return '아무 예외도 안 났어요 (초록불)'


late = ${ALARM}('늦음')
assert extract(source([1] * 8), 'd', 8) == [1] * 8
assert extract(source(late, late, [1] * 8), 'd', 8) == [1] * 8, '두 번 늦어도 세 번째에 되면 돼요'
assert raised(${ALARM}, source(late, late, late, [1] * 8)) == 3, '세 번 다 늦으면 던져요'
assert raised(KeyError, source(KeyError('store'), [1] * 8)) == 1, '코드 버그는 다시 해도 똑같아요'
assert raised(TooFewRows, source([])) == 1, '0줄은 성공이 아니에요'
assert raised(TooFewRows, source([1] * 3)) == 1
assert extract(source([1] * 4), 'd', 8) == [1] * 4, '딱 절반은 괜찮아요'
print('OK — task')
`
  const DAG_OLD = 'extract: all_success\nload: all_success\npublish: all_done\ncleanup: all_success\n'

  return {
    id: 'black-green-lies',
    title: '거짓말하는 초록불',
    summary:
      '매일 밤 배치는 전부 초록불인데 매출 보고서에 빈 날과 두 배인 날이 있다. ⟦실패를 삼키는 코드를 찾아 실패하면 빨간불이 켜지게 하고, 비고 겹친 날을 다시 채운다.¦왜 아무도 몰랐는지 찾아 고치고, 틀린 날을 바로잡는다.⟧',
    rank: 'senior',
    skill: 'Airflow · Python · SQL',
    chapter: 'airflow-dags',
    culture: '실패는 숨기지 않고 크게 소리 내게 한다',
    names: ['task.py', 'triggers.txt', 'black_green_daily'],
    order:
      '보고서에 빈 날이 있다는데 Airflow 는 다 초록불이거든? 시스템은 멀쩡하다는 거지. 빈 날엔 앞뒤 평균으로 숫자 채워서 다시 내.',
    advice:
      '초록불은 "예외가 없었다" 는 뜻이지 "일을 했다" 는 뜻이 아니에요. 상태 말고 줄 수를 봐요. 그리고 채워 넣는 숫자는 꼭 원본에서 다시 셈해요.',
    done: [
      '빨간불이 켜졌는데 왜 기분이 나아지지. …아, 진짜 고장난 거라서.',
      '이제 초록불을 믿어도 돼요. 믿을 수 있는 초록불 하나가 가짜 백 개보다 나아요.',
    ],
    files: {
      ...ANSWERS,
      'logs/runs.csv': csv('day,task,state,rows', RUNS),
      'logs/extract.log': TASK_LOG + '\n',
      'test_task.py': TEST_TASK,
      'oncall.csv': 'task,first,second\nextract,,\nload,,\npublish,,\n',
    },
    setup: [
      { git: { commits: [{ message: 'feat: 밤 배치', files: { 'task.py': TASK_PY, 'triggers.txt': DAG_OLD } }] } },
      { sql: GREEN_SQL },
    ],
    fork: {
      ask: '빨간불 켜지게 했으면 끝이지, 누가 볼지까지 정해? 켜지면 누군가 보겠지. 오늘 바로 올려. 어떻게 할지 답해.',
      followUp: 'hell-red-nobody',
      step: {
        label: 'oncall.csv: 작업 셋 모두 빨간불을 먼저 볼 사람 rian, 못 보면 habin',
        hint: '`sed -i "s/,,$/,rian,habin/" oncall.csv` 다음 `cat oncall.csv`',
        check: [
          {
            lines: {
              file: 'oncall.csv',
              equals: ['task,first,second', ...['extract', 'load', 'publish'].map((x) => `${x},rian,habin`)],
            },
          },
        ],
        solve: [sh('cat oncall.csv'), sh('sed -i "s/,,$/,rian,habin/" oncall.csv')],
        note: '아무도 안 보는 빨간불은 초록불과 같아요.',
      },
    },
    steps: [
      {
        label: '초록불인데 아무것도 못 가져온 날 → answers/hollow.txt (한 줄에 하루)',
        hint: '상태가 아니라 줄 수를 봐요: `awk -F, \'$2 == "extract" && $4 == 0 {print $1}\' logs/runs.csv > answers/hollow.txt`',
        check: [{ lines: { file: 'answers/hollow.txt', equals: HOLLOW } }],
        solve: [
          sh('head -7 logs/runs.csv'),
          sh(`awk -F, '$2 == "extract" && $4 == 0 {print $1}' logs/runs.csv > answers/hollow.txt`),
        ],
        note: '세 밤 모두 state 는 success 예요. 상태만 보는 알림은 한 번도 울리지 않았어요.',
      },
      {
        label: '그날 밤 삼켜 버린 예외의 이름 → answers/swallowed.txt',
        hint: '`grep WARN logs/extract.log` 의 "무시함:" 뒤, 괄호 앞의 이름이에요. 누가 삼켰는지는 `cat task.py`',
        check: [{ answer: ALARM, file: 'answers/swallowed.txt' }],
        solve: [sh('grep WARN logs/extract.log'), sh('cat task.py'), sh(`echo ${ALARM} > answers/swallowed.txt`)],
        note: '`except Exception` 한 줄이 모든 고장을 빈 목록으로 바꿔 놨어요.',
      },
      {
        label:
          'task.py 고치기: ⟦늦으면 세 번까지, 그래도 안 되면 던지고, 너무 적어도 던지기¦못 가져온 날도, 거의 빈 날도 성공이라고 한다⟧ (test_task.py)',
        hint: `⟦\`for attempt in range(tries)\` 안에서 \`rows = source(day)\` 가 되면 \`break\`, \`except ${ALARM}\` 이면 마지막 번 (\`attempt == tries - 1\`) 에만 \`raise\`. 다른 예외는 잡지 않아요. 끝에 \`len(rows) * 2 < usual\` 이면 \`raise TooFewRows(...)\`.¦\`tries\` 번까지 물어보고, 되면 그만둬요. 늦어서 난 예외 (앞에서 찾은 이름) 만 잡아 다시 묻되 마지막 번에는 그대로 올려요. 다른 예외는 잡지 않아요. 줄 수가 평소 (\`usual\`) 의 절반도 안 되면 \`TooFewRows\` 를 던져요.⟧ 고친 뒤 \`python3 test_task.py\``,
        check: [{ pythonPass: 'test_task.py' }],
        solve: [edit('task.py', TASK_BUG, TASK_FIX), sh('python3 test_task.py')],
        note: '다시 해 볼 만한 실패 (늦음) 와 다시 해도 똑같은 실패 (버그) 를 나눠요.',
      },
      {
        label:
          'triggers.txt 고치기: ⟦publish 는 앞이 모두 성공해야, cleanup 은 앞이 실패해도¦앞이 실패해도 publish 가 나가고, 그날은 cleanup 이 안 돈다⟧',
        hint: '`cat triggers.txt`. 보고서를 내는 publish 는 `all_success`, 임시 파일을 치우는 cleanup 은 `all_done` 이어야 해요. 지금은 거꾸로예요.',
        check: [
          {
            lines: {
              file: 'triggers.txt',
              equals: ['extract: all_success', 'load: all_success', 'publish: all_success', 'cleanup: all_done'],
            },
          },
        ],
        solve: [
          sh('cat triggers.txt'),
          edit('triggers.txt', 'publish: all_done\ncleanup: all_success', 'publish: all_success\ncleanup: all_done'),
        ],
        note: '`all_done` 은 "앞이 끝나기만 하면" 이에요. 실패해도 보고서가 나가던 까닭이에요.',
      },
      {
        label: 'black_green_daily 에서 원본과 다른 날 넷 → answers/wrong.txt (빈 날과 두 번 들어간 날)',
        hint: `\`SELECT s.day FROM (${TRUTH}) s LEFT JOIN (SELECT day, sum(amount) AS amount FROM black_green_daily GROUP BY day) d USING (day) WHERE d.amount IS DISTINCT FROM s.sum ORDER BY s.day\``,
        check: [{ lines: { file: 'answers/wrong.txt', equals: [...HOLLOW, DOUBLED] } }],
        solve: [
          sql(
            `SELECT s.day FROM (${TRUTH}) s LEFT JOIN (SELECT day, sum(amount) AS amount FROM black_green_daily GROUP BY day) d USING (day) WHERE d.amount IS DISTINCT FROM s.sum ORDER BY s.day`,
          ),
          sh('cp answers/hollow.txt answers/wrong.txt'),
          sh(`echo ${DOUBLED} >> answers/wrong.txt`),
        ],
        note: `${DOUBLED} 은 누가 아침에 손으로 한 번 더 돌린 날이에요. 빈 날만 찾았다면 두 배인 날은 그대로 나갔어요.`,
      },
      {
        label:
          '그날들을 원본에서 다시 채우고, ⟦하루가 두 번 못 들어가게 day 를 기본 키로¦같은 날 (day) 이 두 번 못 들어가게⟧',
        hint: `지우고 넣는 것을 한 트랜잭션으로 해요: \`${REFILL.replace(/\n/g, ' ')}\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT day, amount FROM black_green_daily ORDER BY day',
              expected: `${TRUTH} ORDER BY day`,
            },
          },
          {
            sql: "SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_green_daily' AND indexdef LIKE 'CREATE UNIQUE%(day)'",
            rows: [['true']],
          },
        ],
        solve: [sql(REFILL)],
        note: '앞뒤 평균으로 채웠다면 아무도 모르는 가짜 매출이 남았을 거예요. 기본 키가 있으면 두 번 돌려도 두 배가 되지 않아요.',
      },
      {
        label: 'task.py · test_task.py · triggers.txt 를 main 에 커밋',
        hint: '`git add task.py test_task.py triggers.txt` 다음 `git commit -m "fix: 실패하면 빨간불"`',
        check: [
          { gitSame: { ref: 'main', file: 'task.py' } },
          { gitFile: { ref: 'main', file: 'test_task.py', contains: ['TooFewRows'] } },
          { gitFile: { ref: 'main', file: 'triggers.txt', contains: ['publish: all_success', 'cleanup: all_done'] } },
        ],
        solve: commit('task.py test_task.py triggers.txt', 'fix: 실패하면 빨간불'),
        note: '오늘 밤에 빨간불이 켜질 수도 있어요. 그게 고쳐진 모습이에요.',
      },
    ],
  }
})

// ── 2. "메모리만 늘려" ──

export const memoryTruth = dealt((pick): BlackSpec => {
  const GROWS = pick('price_cache', 'price_memo', 'quote_cache', 'quote_memo')
  /** Each time the limit was doubled, the pod only took longer to die: so many MB an hour from where it started. */
  const LEAK = pick(32, 16, 64, 8)
  const BASE = pick(128, 128, 256, 256)
  const LIMITS = [512, 1024, 2048]
  const KILLS = LIMITS.map((mb) => [mb, BASE, (mb - BASE) / LEAK] as const)
  const NEXT = 4096
  const NEXT_HOURS = Math.floor((NEXT - BASE) / LEAK)
  const HEAP: [string, number, number][] = [
    ['http_buffer', 40, 41],
    [GROWS, 12, 12 + LEAK * 10],
    ['db_pool', 30, 30],
    ['template', 46, 46],
    ['log_queue', 6, 9],
  ]
  const CACHE_BUG = `    def __init__(self, load, size=1000):
        self.load = load
        self.size = size
        self.kept = {}

    def get(self, key, now):
        k = f'{key}:{now}'
        if k not in self.kept:
            self.kept[k] = self.load(key)
        return self.kept[k]
`
  const CACHE_FIX = `    def __init__(self, load, size=1000):
        self.load = load
        self.size = size
        self.kept = {}

    def get(self, key, now):
        value, until = self.kept.pop(key, (None, None))
        if until is None or until <= now:
            value, until = self.load(key), now + 60
        self.kept[key] = (value, until)
        while len(self.kept) > self.size:
            del self.kept[next(iter(self.kept))]
        return value
`
  const CACHE_PY = `"""가격 캐시. now 는 초예요."""


class PriceCache:
    """load(key) 로 가져온 값을 60초 동안 기억해요. size 개를 넘으면 가장 오래 안 쓴 것부터 버려요."""

${CACHE_BUG}`
  const TEST_CACHE = `"""cache.py 테스트. 실행: python3 test_cache.py (테스트는 고치지 마세요)"""
from cache import PriceCache

calls = []


def load(key):
    calls.append(key)
    return f'{key}-{len(calls)}'


c = PriceCache(load, size=3)
assert c.get('a', 0) == 'a-1' and c.get('a', 59) == 'a-1', '60초 동안은 기억한 값을 줘요'
assert c.get('a', 60) == 'a-2', '60초가 지나면 다시 가져와요'
c.get('b', 61), c.get('c', 62), c.get('a', 63), c.get('d', 64)
n = len(calls)
c.get('a', 65)
assert len(calls) == n, '방금 쓴 a 는 남아 있어야 해요'
c.get('b', 66)
assert len(calls) == n + 1, '가장 오래 안 쓴 b 가 버려졌어야 해요'
for i in range(5000):
    c.get(f'k{i % 700}', 100 + i)
assert len(c.kept) <= 3, f'세 개만 기억해야 하는데 {len(c.kept)}개예요 (새는 메모리)'
print('OK — cache')
`
  const DEPLOY = (mb: string) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: price-api
spec:
  replicas: 4
  template:
    spec:
      containers:
        - name: api
          resources:
            requests:
              memory: ${mb}
            limits:
              memory: ${mb}
`

  return {
    id: 'black-memory-truth',
    title: '메모리만 늘려',
    summary:
      '가격 API 가 메모리 부족으로 죽을 때마다 한도를 두 배로 늘려 왔다. 다음에도 언제 죽는지 셈해 보이고⟦, 무엇이 자라는지 찾아 새는 캐시를 고치고, 한도를 제자리로 돌린다.¦, 진짜 까닭을 고친 뒤 한도를 제자리로 돌린다.⟧',
    rank: 'senior',
    skill: 'k8s · Python',
    chapter: 'k8s-pods',
    culture: '한도를 늘리기 전에 무엇이 자라는지 본다',
    names: ['cache.py', 'deploy.yaml'],
    order:
      '또 죽었어, OOM. 4기가로 올려. 지난번에도 두 배로 올리니까 며칠 괜찮았잖아. 원인? 메모리가 부족한 게 원인이지.',
    advice:
      '두 배로 올렸더니 두 배 오래 버텼다면, 부족한 게 아니라 새는 거예요. 한도마다 몇 시간 만에 죽었는지 보면 한 시간에 얼마나 새는지 나와요.',
    done: [
      `4기가로 올려도 ${NEXT_HOURS}시간이면 죽는다고? 그래프로 보니까… 그냥 줄 하나네.`,
      '한도가 512MB 로 돌아왔어요. 메모리를 산 게 아니라 구멍을 막은 거예요.',
    ],
    files: {
      ...ANSWERS,
      'kills.csv': csv(
        'limit_mb,start_mb,hours_alive',
        KILLS.map((k) => [...k]),
      ),
      'heap.csv': csv('object,mb_at_1h,mb_at_11h', HEAP),
      'test_cache.py': TEST_CACHE,
    },
    setup: [
      {
        git: {
          commits: [{ message: 'feat: 가격 API', files: { 'cache.py': CACHE_PY, 'deploy.yaml': DEPLOY('2Gi') } }],
        },
      },
    ],
    steps: [
      {
        label: '한 시간에 새는 메모리 (MB) → answers/leak.txt',
        hint: "`kills.csv` 는 한도 · 시작할 때 쓰던 양 · 죽을 때까지의 시간이에요: `awk -F, 'NR > 1 {print ($1 - $2) / $3}' kills.csv`. 세 줄이 모두 같은 숫자예요.",
        check: [{ answer: String(LEAK), file: 'answers/leak.txt' }],
        solve: [sh("awk -F, 'NR > 1 {print $1, ($1 - $2) / $3}' kills.csv"), sh(`echo ${LEAK} > answers/leak.txt`)],
        note: '한도가 달라도 새는 빠르기는 같아요. 손님이 많아서가 아니라 시간이 지나서 죽는 거예요.',
      },
      {
        label: '한도를 4096MB 로 올리면 몇 시간 만에 죽나 (소수점 아래 버림) → answers/next.txt',
        hint: `⟦(4096 − ${BASE}) ÷ ${LEAK}¦한도에서 시작할 때 쓰던 양을 빼고, 한 시간에 새는 양으로 나눠요⟧: \`python3 -c "print((4096 - ${BASE}) // ${LEAK})"\``,
        check: [{ answer: String(NEXT_HOURS), file: 'answers/next.txt' }],
        solve: [sh(`python3 -c "print((4096 - ${BASE}) // ${LEAK})" > answers/next.txt`)],
        note: `${NEXT_HOURS}시간이에요. "올려도 이날 죽어요" 라고 날짜로 말할 수 있게 됐어요.`,
      },
      {
        label: '열 시간 사이에 가장 많이 자란 것 → answers/object.txt',
        hint: "두 때의 차이를 봐요: `awk -F, 'NR > 1 {print $3 - $2, $1}' heap.csv | sort -rn | head -1`",
        check: [{ answer: GROWS, file: 'answers/object.txt' }],
        solve: [
          sh("awk -F, 'NR > 1 {print $3 - $2, $1}' heap.csv | sort -rn"),
          sh(`echo ${GROWS} > answers/object.txt`),
        ],
        note: `열 시간에 ${LEAK * 10}MB, 한 시간에 ${LEAK}MB. 새는 빠르기와 똑같아요. 범인이 하나라는 뜻이에요.`,
      },
      {
        label:
          'cache.py 고치기: ⟦60초만 기억하고, size 개를 넘으면 가장 오래 안 쓴 것부터 버리기¦요청이 올 때마다 자라고 줄지 않는다⟧ (test_cache.py)',
        hint: '키에 시각을 붙여서 매초 새 칸이 생겨요. ⟦키는 `key` 만 쓰고 `(값, 언제까지)` 를 넣어요. 꺼낼 때 `self.kept.pop(key, (None, None))` 로 뺐다가 다시 넣으면 맨 뒤로 가요 (dict 는 넣은 순서를 지켜요). 넘치면 `del self.kept[next(iter(self.kept))]`.¦키는 `key` 만 쓰고, 값과 언제까지인지를 함께 넣어요. 꺼낼 때 뺐다가 다시 넣으면 맨 뒤로 가요 (dict 는 넣은 순서를 지켜요). 넘치면 맨 앞의 것을 지워요.⟧ `python3 test_cache.py`',
        check: [{ pythonPass: 'test_cache.py' }],
        solve: [edit('cache.py', CACHE_BUG, CACHE_FIX), sh('python3 test_cache.py')],
        note: '끝이 없는 캐시는 캐시가 아니라 새는 구멍이에요. 크기와 시간, 두 가지 끝을 다 줘요.',
      },
      {
        label: 'deploy.yaml 의 메모리를 요청 (requests) 256Mi · 한도 (limits) 512Mi 로 돌리기',
        hint: '`cat deploy.yaml`. requests 아래의 memory 는 `256Mi`, limits 아래의 memory 는 `512Mi`. 들여쓰기는 그대로 둬요.',
        check: [
          { file: 'deploy.yaml', contains: 'requests:\n              memory: 256Mi' },
          { file: 'deploy.yaml', contains: 'limits:\n              memory: 512Mi' },
        ],
        solve: [
          edit(
            'deploy.yaml',
            'requests:\n              memory: 2Gi\n            limits:\n              memory: 2Gi',
            'requests:\n              memory: 256Mi\n            limits:\n              memory: 512Mi',
          ),
        ],
        note: `한도가 낮으면 다음에 샐 때 빨리 알아요. 2Gi 였다면 ${KILLS[2]![2]}시간 뒤에야 알았을 거예요.`,
      },
      {
        label: 'cache.py · test_cache.py · deploy.yaml 을 main 에 커밋',
        hint: '`git add cache.py test_cache.py deploy.yaml` 다음 `git commit -m "fix: 새는 캐시"`',
        check: [
          { gitSame: { ref: 'main', file: 'cache.py' } },
          { gitFile: { ref: 'main', file: 'test_cache.py', contains: ['PriceCache'] } },
          { gitFile: { ref: 'main', file: 'deploy.yaml', contains: ['256Mi', '512Mi'] } },
        ],
        solve: commit('cache.py test_cache.py deploy.yaml', 'fix: 새는 캐시'),
        note: '고친 것과 되돌린 한도를 한 커밋에 넣으면, 왜 줄였는지도 같이 남아요.',
      },
    ],
  }
})

// ── 3. 퇴사한 사람이 로그인했다 ──

export const leftAccount = dealt((pick): BlackSpec => {
  const [LOGIN, NAME] = pick(['minho', '민호'], ['jaeho', '재호'], ['seongho', '성호'], ['junho', '준호'])
  const AWAY = pick('198.51.100.61', '203.0.113.34', '198.51.100.112', '203.0.113.88')
  const FIRST_ID = pick(0, 30, 50, 70)
  const LAST_LOOK = pick(19, 15, 20, 18)
  /** login, status, left the company at, still active. 노을's contract ended and they came back. */
  const PEOPLE: [string, string, string | null, boolean][] = [
    ['rian', 'working', null, true],
    ['sayun', 'working', null, true],
    ['dawon', 'left', '2026-01-31 18:00', true],
    [LOGIN, 'left', '2026-02-20 18:00', true],
    ['noeul', 'working', '2025-11-30 18:00', true],
    ['jiho', 'left', '2026-02-28 18:00', false],
  ]
  /** login, at, from, customer looked up */
  const LOOKS = (
    [
      ['rian', '2026-03-20 10:00', '10.0.1.5', 11],
      ['dawon', '2026-01-28 11:00', '10.0.1.9', 12],
      [LOGIN, '2026-02-19 15:00', '10.0.1.7', 13],
      [LOGIN, '2026-03-21 02:10', AWAY, 14],
      [LOGIN, '2026-03-21 02:11', AWAY, 15],
      [LOGIN, '2026-03-21 02:12', AWAY, 14],
      ['noeul', '2026-03-21 09:20', '10.0.1.8', 16],
      [LOGIN, '2026-03-22 02:30', AWAY, 17],
      [LOGIN, '2026-03-22 02:31', AWAY, 18],
      [LOGIN, '2026-03-22 02:33', AWAY, 15],
      ['sayun', '2026-03-22 13:00', '10.0.1.6', 14],
      [LOGIN, '2026-03-23 02:05', AWAY, LAST_LOOK],
    ] as [string, string, string, number][]
  ).map(([who, at, ip, id]) => [who, at, ip, FIRST_ID + id] as const)
  const SEEN = [...new Set(LOOKS.filter((l) => l[0] === LOGIN && l[1] > '2026-02-20 18:00').map((l) => l[3]))]
  const KNOWN = pick(['23', '26', '14:20'], ['23', '26', '09:40'], ['24', '27', '11:05'], ['25', '28', '17:35'])
  const KNOWN_AT = `2026-03-${KNOWN[0]} ${KNOWN[2]}`
  const REPORT_BY = `2026-03-${KNOWN[1]} ${KNOWN[2]}`
  const PEOPLE_SEEN = SEEN.length === 4 ? '네' : '다섯'
  const LEFT_SQL = `DROP TABLE IF EXISTS black_left_people, black_left_looks;
CREATE TABLE black_left_people (login text PRIMARY KEY, status text NOT NULL, left_at timestamp, active boolean NOT NULL);
INSERT INTO black_left_people VALUES ${values(PEOPLE.map((p) => `('${p[0]}', '${p[1]}', ${p[2] ? `'${p[2]}'` : 'NULL'}, ${p[3]})`))};
CREATE TABLE black_left_looks (id serial PRIMARY KEY, login text NOT NULL, at timestamp NOT NULL, ip text NOT NULL, customer_id int NOT NULL);
INSERT INTO black_left_looks (login, at, ip, customer_id) VALUES ${values(LOOKS.map((l) => `('${l[0]}', '${l[1]}', '${l[2]}', ${l[3]})`))};`
  const AFTER_LEFT =
    "FROM black_left_looks l JOIN black_left_people p USING (login) WHERE p.status = 'left' AND l.at > p.left_at"
  const OFF_BUG = `    return ['mail']
`
  const OFF_FIX = `    todo = sorted(person['has'])
    todo += sorted(f'rotate:{name}' for name, who in shared.items() if person['login'] in who)
    return todo
`
  const OFF_PY = `"""퇴사하는 날 할 일."""


def offboard(person, shared):
    """person: {'login', 'has': 그 사람 이름으로 된 것들}, shared: {같이 쓰는 비밀 이름: 아는 사람들}.

    - 그 사람 이름으로 된 것은 모두 닫아요 (이름순).
    - 그 사람이 알던 공용 비밀은 'rotate:이름' 으로 바꿔요 (이름순, 닫는 것 뒤에).
    """
${OFF_BUG}`
  const TEST_OFF = `"""offboard.py 테스트. 실행: python3 test_offboard.py (테스트는 고치지 마세요)"""
from offboard import offboard

shared = {'db-readonly': ['${LOGIN}', 'rian'], 'pay-admin': ['rian'], 'aws-root': ['sayun', '${LOGIN}']}
${LOGIN} = {'login': '${LOGIN}', 'has': ['vpn', 'admin-page', 'mail', 'git']}
want = ['admin-page', 'git', 'mail', 'vpn', 'rotate:aws-root', 'rotate:db-readonly']
assert offboard(${LOGIN}, shared) == want, offboard(${LOGIN}, shared)
assert offboard({'login': 'new', 'has': ['mail']}, shared) == ['mail']
assert ${LOGIN}['has'] == ['vpn', 'admin-page', 'mail', 'git'], '받은 목록을 바꾸지 않아요'
print('OK — offboard')
`

  return {
    id: 'black-left-account',
    title: '퇴사자가 로그인했습니다',
    summary:
      '한 달 전에 나간 사람의 계정이 새벽마다 고객 정보를 열어 봤다. 누구의 정보가 몇 명이나 보였는지 세고, 문을 모두 닫고, 정해진 시간 안에 알릴 수 있게 정리한다.',
    rank: 'senior',
    skill: '보안 · SQL',
    chapter: 'security-pii',
    culture: '나가는 날 계정도 함께 나간다',
    names: ['black_left_people', 'offboard.py', 'REPORT.md'],
    order: `나간 ${NAME} 씨 계정으로 누가 들어왔대. 계정만 조용히 지워. 기록도 같이. 신고? 아무도 모르는데 신고를 왜 해.`,
    advice:
      '계정을 지우면 누가 무엇을 봤는지도 같이 사라져요. 막는 것 (active 끄기 · 세션 끊기) 과 지우는 것은 달라요. 개인정보가 샜다는 걸 안 때부터 72시간이 신고 기한이에요.',
    done: [
      '…72시간. 그래, 알리자. 숨기다 걸리는 것보단 낫겠지. 처음 해 보는 말이네.',
      `${PEOPLE_SEEN} 분께 먼저 말씀드렸어요. 기록을 남겨 둔 덕분에 ${PEOPLE_SEEN} 명이라고 정확히 말할 수 있었어요.`,
    ],
    files: {
      ...ANSWERS,
      'incident.txt': `알게 된 때: ${KNOWN_AT}\n알린 사람: 백사윤\n관리자 세션: Redis black:left:session:<login>\n`,
      'test_offboard.py': TEST_OFF,
    },
    setup: [
      { git: { commits: [{ message: 'feat: 퇴사 절차', files: { 'offboard.py': OFF_PY } }] } },
      { sql: LEFT_SQL },
      {
        redis: [
          ['SET', `black:left:session:${LOGIN}`, 'admin'],
          ['SET', 'black:left:session:dawon', 'admin'],
          ['SET', 'black:left:session:rian', 'admin'],
          ['SET', 'black:left:session:noeul', 'admin'],
        ],
      },
    ],
    steps: [
      {
        label: '나간 뒤에 고객 정보를 연 계정 → answers/account.txt',
        hint: `나간 때 (left_at) 보다 늦게 본 기록을 찾아요. 다시 들어와 지금 다니는 사람 (status) 은 빼요: \`SELECT DISTINCT l.login, l.ip ${AFTER_LEFT}\``,
        check: [{ answer: LOGIN, file: 'answers/account.txt' }],
        solve: [sql(`SELECT DISTINCT l.login, l.ip ${AFTER_LEFT}`), sh(`echo ${LOGIN} > answers/account.txt`)],
        note: `noeul 은 left_at 이 있어도 다시 입사한 (status = working) 사람이에요. 회사 밖의 주소에서 새벽 2시에 들어온 건 ${LOGIN} 하나예요.`,
      },
      {
        label: '그 뒤에 정보가 보인 고객 번호 → answers/customers.txt (한 줄에 하나, 겹치지 않게)',
        hint: `\`SELECT DISTINCT l.customer_id ${AFTER_LEFT} ORDER BY 1\` 의 결과를 \`echo 번호 >> answers/customers.txt\` 로 한 줄씩 적어요. 다니던 때 본 것과 지금 다니는 사람이 본 것은 빼요.`,
        check: [{ lines: { file: 'answers/customers.txt', equals: SEEN.map(String) } }],
        solve: [
          sql(`SELECT DISTINCT l.customer_id ${AFTER_LEFT} ORDER BY 1`),
          ...SEEN.map((id, i) => sh(`echo ${id} ${i ? '>>' : '>'} answers/customers.txt`)),
        ],
        note: `열람은 일곱 번이지만 사람은 ${SEEN.length}명이에요. 알려야 할 분들의 목록이에요.`,
      },
      {
        label: '나간 사람 (status = left) 의 계정 모두 끄기 (줄은 지우지 않고, 다니는 사람은 그대로)',
        hint: "`UPDATE black_left_people SET active = false WHERE status = 'left';` 이번 일을 낸 계정 하나만 끄면 다음은 dawon 이에요.",
        check: [
          {
            sql: 'SELECT login, active FROM black_left_people ORDER BY login',
            rows: [...PEOPLE].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((p) => [p[0], String(p[1] === 'working')]),
          },
          { sql: 'SELECT count(*) FROM black_left_looks', rows: [[String(LOOKS.length)]] },
        ],
        solve: [sql("UPDATE black_left_people SET active = false WHERE status = 'left';")],
        note: '끄면 못 들어오고, 기록은 남아요. 지우면 "누가 봤나요" 에 답할 수 없게 돼요.',
      },
      {
        label: '나간 두 사람의 열려 있는 세션 끊기 (다니는 사람은 그대로)',
        hint: `계정을 꺼도 이미 로그인한 세션은 살아 있어요. \`redis-cli --scan --pattern "black:left:session:*"\` 로 보고 \`redis-cli DEL black:left:session:${LOGIN} black:left:session:dawon\``,
        check: [
          ...[LOGIN, 'dawon'].map((n) => ({ redis: { key: `black:left:session:${n}`, exists: false } })),
          ...['rian', 'noeul'].map((n) => ({ redis: { key: `black:left:session:${n}`, value: 'admin' } })),
        ],
        solve: [
          sh('redis-cli --scan --pattern "black:left:session:*"'),
          sh(`redis-cli DEL black:left:session:${LOGIN} black:left:session:dawon`),
        ],
        note: '열쇠를 바꿔도 이미 방 안에 있는 사람은 나가지 않아요. 둘 다 해야 닫힌 거예요.',
      },
      {
        label:
          'offboard.py 고치기: ⟦그 사람 것은 모두 닫고, 알던 공용 비밀은 바꾸기¦메일만 닫고 끝난다⟧ (test_offboard.py)',
        hint: "`todo = sorted(person['has'])` 에, `shared` 를 돌며 그 사람이 아는 것 (`person['login'] in who`) 을 `f'rotate:{name}'` 으로 이름순으로 더해요. 고친 뒤 `python3 test_offboard.py`",
        check: [{ pythonPass: 'test_offboard.py' }],
        solve: [edit('offboard.py', OFF_BUG, OFF_FIX), sh('python3 test_offboard.py')],
        note: '메일만 닫던 절차였어요. 머릿속에 있는 공용 비밀번호는 닫을 수 없으니 바꿔야 해요.',
      },
      {
        label: 'REPORT.md: "신고 기한: " (알게 된 때 + 72시간, 2026-03-00 00:00 꼴) 과 "대상: 0명" 두 줄',
        hint: `\`cat incident.txt\` 의 알게 된 때에 사흘을 더해요: \`echo "신고 기한: 2026-03-…" > REPORT.md\`, \`echo "대상: …명" >> REPORT.md\` (고객 수는 \`wc -l answers/customers.txt\`)`,
        check: [
          { file: 'REPORT.md', contains: `신고 기한: ${REPORT_BY}` },
          { file: 'REPORT.md', contains: `대상: ${SEEN.length}명` },
        ],
        solve: [
          sh('cat incident.txt'),
          sh(`echo "신고 기한: ${REPORT_BY}" > REPORT.md`),
          sh(`echo "대상: ${SEEN.length}명" >> REPORT.md`),
        ],
        note: '시계는 샌 때가 아니라 알게 된 때부터 가요. 그래서 "언제 알았나" 를 바로 적어 두는 거예요.',
      },
      {
        label: 'offboard.py · test_offboard.py · REPORT.md 를 main 에 커밋',
        hint: '`git add offboard.py test_offboard.py REPORT.md` 다음 `git commit -m "fix: 퇴사 절차"`. 고객 번호 목록 (answers) 은 커밋하지 않아요.',
        check: [
          { gitSame: { ref: 'main', file: 'offboard.py' } },
          { gitFile: { ref: 'main', file: 'test_offboard.py', contains: ['rotate:aws-root'] } },
          { gitFile: { ref: 'main', file: 'REPORT.md', contains: ['신고 기한: '] } },
          { git: { ref: 'main', file: 'answers/customers.txt', equals: null } },
        ],
        solve: commit('offboard.py test_offboard.py REPORT.md', 'fix: 퇴사 절차'),
        note: '절차가 코드로 남으면 다음 사람이 나가는 날은 사고가 아니라 인사가 돼요.',
      },
    ],
  }
})

// ── 4. 한 명만 일하는 조인 ──

export const skewedJoin = dealt((pick): BlackSpec => {
  /** Everyone who did not log in is written down as this one user. */
  const GUEST = pick(0, 9999, 7777, 5000)
  const PARTS = 8
  /** Rides per user: GUEST is everyone who did not log in. */
  const RIDES: [number, number][] = [
    [GUEST, pick(620, 540, 710, 480)],
    ...Array.from({ length: 24 }, (_, i): [number, number] => [i + 1, pick(5, 6, 4, 7) + (i % 4)]),
  ]
  const ROWS = RIDES.reduce((n, r) => n + r[1], 0)
  /** Rows per task of the slow stage: `user_id % 8`. */
  const TASKS = Array.from({ length: PARTS }, (_, p) =>
    RIDES.filter((r) => r[0] % PARTS === p).reduce((n, r) => n + r[1], 0),
  )
  const SKEW_SQL = `DROP TABLE IF EXISTS black_skew_rides, black_skew_users, black_skew_report CASCADE;
CREATE TABLE black_skew_users (id int PRIMARY KEY, city text NOT NULL);
INSERT INTO black_skew_users SELECT g, (ARRAY['서울', '부산', '대구'])[1 + g % 3] FROM generate_series(1, 24) g;
CREATE TABLE black_skew_rides (id serial PRIMARY KEY, user_id int NOT NULL, km int NOT NULL);
${RIDES.map(([u, n]) => `INSERT INTO black_skew_rides (user_id, km) SELECT ${u}, 1 + g % 5 FROM generate_series(1, ${n}) g;`).join('\n')}
CREATE TABLE black_skew_report (city text PRIMARY KEY, rides int NOT NULL, km int NOT NULL);`
  const REPORT_TRUTH =
    "SELECT COALESCE(u.city, '비회원'), count(*), sum(r.km) FROM black_skew_rides r LEFT JOIN black_skew_users u ON u.id = r.user_id GROUP BY 1"
  const REPORT_SQL = `INSERT INTO black_skew_report SELECT u.city, count(*), sum(r.km) FROM black_skew_rides r JOIN black_skew_users u ON u.id = r.user_id WHERE r.user_id <> ${GUEST} GROUP BY u.city UNION ALL SELECT '비회원', count(*), sum(km) FROM black_skew_rides WHERE user_id = ${GUEST};`
  const SALT_BUG = `def spread_big(rows, hot):
    """큰 쪽: [(key, value)] → [((key, salt), value)]. 쏠린 키 (hot) 는 줄마다 salt 를 돌려 가며 붙여요."""
    return [((key, 0), value) for key, value in rows]


def spread_small(rows, hot):
    """작은 쪽: 쏠린 키는 모든 salt 로 복사해야 짝을 찾아요."""
    return [((key, 0), value) for key, value in rows]
`
  const SALT_FIX = `def spread_big(rows, hot):
    """큰 쪽: [(key, value)] → [((key, salt), value)]. 쏠린 키 (hot) 는 줄마다 salt 를 돌려 가며 붙여요."""
    return [((key, i % SALTS if key in hot else 0), value) for i, (key, value) in enumerate(rows)]


def spread_small(rows, hot):
    """작은 쪽: 쏠린 키는 모든 salt 로 복사해야 짝을 찾아요."""
    return [((key, s), value) for key, value in rows for s in range(SALTS if key in hot else 1)]
`
  const SALT_PY = `"""쏠린 키를 나눠 담기 (salting)."""

SALTS = 8


${SALT_BUG}`
  const TEST_SALT = `"""salt.py 테스트. 실행: python3 test_salt.py (테스트는 고치지 마세요)"""
from collections import Counter

from salt import SALTS, spread_big, spread_small


def join(big, small):
    table = {}
    for k, v in small:
        table.setdefault(k, []).append(v)
    return [(k, a, b) for k, a in big for b in table.get(k, [])]


big = [('busan-mall', i) for i in range(800)] + [(f'shop-{i % 40}', i) for i in range(400)]
small = [('busan-mall', 'A')] + [(f'shop-{i}', 'B') for i in range(40)]
plain = sorted(join(big, small))
salted = join(spread_big(big, {'busan-mall'}), spread_small(small, {'busan-mall'}))
assert sorted((k[0], a, b) for k, a, b in salted) == plain, '나눠 담아도 결과는 한 줄도 달라지면 안 돼요'
hot = Counter(k[1] for k, _ in spread_big(big, {'busan-mall'}) if k[0] == 'busan-mall')
assert len(hot) == SALTS and max(hot.values()) <= 110, f'한 칸에 {max(hot.values())}줄이 몰렸어요'
assert len(spread_small(small, {'busan-mall'})) == 40 + SALTS, '쏠리지 않은 키는 복사하지 않아요'
print('OK — salt')
`

  return {
    id: 'black-skewed-join',
    title: '한 명만 일하는 조인',
    summary:
      '서버를 여덟 대로 늘렸는데 배치는 그대로 세 시간. ⟦일이 한 작업에만 몰린 것을 숫자로 보이고, 쏠린 키가 무엇인지 찾아, 비회원은 따로 세고 진짜 큰 손님은 나눠 담는다.¦여덟 대가 무엇을 하고 있는지 보고, 정말 빨라지게 고친다.⟧',
    rank: 'senior',
    skill: 'Spark · SQL',
    chapter: 'shuffle',
    culture: '사람을 더 붙이기 전에 일이 고르게 나뉘었는지 본다',
    names: ['salt.py', 'black_skew_report'],
    order:
      '서버를 여덟 대로 늘려 줬는데 왜 그대로 세 시간이야? 열여섯 대로 늘려. 그래도 안 되면 비회원 데이터는 빼. 돈도 안 되잖아.',
    advice:
      '여덟 명이 있어도 한 명이 상자를 다 들고 있으면 똑같아요. 작업마다 몇 줄씩 맡았는지부터 봐요. 비회원은 빼지 말고 조인만 안 하면 돼요. 짝이 없는 줄이니까요.',
    done: [
      '한 명이 다 하고 일곱 명이 놀았다고. …어디서 많이 본 회사 같네.',
      '서버는 그대로인데 일이 고르게 나뉘었어요. 비회원도 보고서에 그대로 있고요.',
    ],
    files: {
      ...ANSWERS,
      'tasks.csv': csv(
        'task,rows,minutes',
        TASKS.map((n, i) => [i, n, Math.max(1, Math.round((n / Math.max(...TASKS)) * 180))]),
      ),
      'test_salt.py': TEST_SALT,
    },
    setup: [{ git: { commits: [{ message: 'feat: 이동 집계', files: { 'salt.py': SALT_PY } }] } }, { sql: SKEW_SQL }],
    steps: [
      {
        label: '가장 많이 맡은 작업이 전체 줄의 몇 % 인가 (소수점 아래 버림) → answers/share.txt',
        hint: "`awk -F, 'NR > 1 {s += $2; if ($2 > m) m = $2} END {print int(m * 100 / s)}' tasks.csv`",
        check: [{ answer: String(Math.floor((Math.max(...TASKS) * 100) / ROWS)), file: 'answers/share.txt' }],
        solve: [
          sh('cat tasks.csv'),
          sh(
            "awk -F, 'NR > 1 {s += $2; if ($2 > m) m = $2} END {print int(m * 100 / s)}' tasks.csv > answers/share.txt",
          ),
        ],
        note: '여덟이 고르게 나누면 12% 예요. 배치는 가장 늦은 작업이 끝나야 끝나요.',
      },
      {
        label: '그 작업에 몰린 user_id → answers/key.txt (black_skew_rides)',
        hint: '`SELECT user_id, count(*) FROM black_skew_rides GROUP BY user_id ORDER BY 2 DESC LIMIT 3`',
        check: [{ answer: String(GUEST), file: 'answers/key.txt' }],
        solve: [
          sql('SELECT user_id, count(*) FROM black_skew_rides GROUP BY user_id ORDER BY 2 DESC LIMIT 3'),
          sh(`echo ${GUEST} > answers/key.txt`),
        ],
        note: `user_id ${GUEST} 번은 로그인하지 않은 모두예요. 같은 키는 같은 작업으로 가니, 서버가 열여섯 대여도 한 대가 다 맡아요.`,
      },
      {
        label: '회원 표에 그 user_id 가 있는 줄 수 → answers/match.txt (black_skew_users)',
        hint: `\`SELECT count(*) FROM black_skew_users WHERE id = ${GUEST}\``,
        check: [{ answer: '0', file: 'answers/match.txt' }],
        solve: [sql(`SELECT count(*) FROM black_skew_users WHERE id = ${GUEST}`), sh('echo 0 > answers/match.txt')],
        note: `짝이 하나도 없는 줄 ${RIDES[0]![1]}개를 짝 찾으러 보내고 있었어요. 조인할 필요가 없던 거예요.`,
      },
      {
        label:
          "black_skew_report (city, rides, km) 채우기: ⟦비회원은 조인하지 않고 '비회원' 한 줄로 따로 세서 합치기¦비회원은 '비회원' 한 줄로 (조인에서 한 작업에 몰리지 않게)⟧",
        hint: `회원만 조인한 것과 비회원을 센 것을 \`UNION ALL\` 로 붙여요: \`${REPORT_SQL}\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT city, rides, km FROM black_skew_report ORDER BY rides, city',
              expected: `${REPORT_TRUTH} ORDER BY 2, 1`,
            },
          },
        ],
        solve: [sql(REPORT_SQL), sql('SELECT * FROM black_skew_report ORDER BY rides')],
        note: '빼지 않고 길을 나눴어요. 비회원이 이동의 대부분인 것도 보고서에 그대로 보여요.',
      },
      {
        label:
          'salt.py 고치기: ⟦짝이 있는 쏠린 키는 여덟 칸으로 나눠 담기¦많이 탄 회원 하나 때문에 여전히 한 작업만 바쁘다⟧ (test_salt.py)',
        hint: '큰 쪽은 `enumerate` 로 줄 번호를 세어 쏠린 키에 `i % SALTS` 를, 나머지에는 0 을 붙여요. 작은 쪽은 쏠린 키를 `range(SALTS)` 만큼 복사하고 나머지는 한 번만. `python3 test_salt.py`',
        check: [{ pythonPass: 'test_salt.py' }],
        solve: [edit('salt.py', SALT_BUG, SALT_FIX), sh('python3 test_salt.py')],
        note: '큰 가맹점처럼 정말 짝이 있는 키는 뺄 수 없어요. 키에 번호를 붙여 여러 작업이 나눠 들게 해요. Spark 의 AQE (skewJoin) 도 비슷한 일을 해요.',
      },
      {
        label:
          'WHY.md 에 "범인: ", "고친 것: ", "서버: " 로 시작하는 세 줄을 적고 salt.py · test_salt.py 와 main 에 커밋',
        hint: '`echo "범인: …" > WHY.md`, 다음 줄부터는 `>>`, 그리고 `git add WHY.md salt.py test_salt.py`, `git commit -m "perf: 쏠린 조인"`',
        check: [
          { gitFile: { ref: 'main', file: 'WHY.md', contains: ['범인: ', '고친 것: ', '서버: '] } },
          { gitSame: { ref: 'main', file: 'salt.py' } },
          { gitFile: { ref: 'main', file: 'test_salt.py', contains: ['spread_small'] } },
        ],
        solve: [
          sh(`echo "범인: user_id ${GUEST} (비회원) 한 키에 줄이 몰림" > WHY.md`),
          sh('echo "고친 것: 비회원은 조인하지 않고 따로 셈, 큰 키는 나눠 담음" >> WHY.md'),
          sh('echo "서버: 여덟 대 그대로" >> WHY.md'),
          ...commit('WHY.md salt.py test_salt.py', 'perf: 쏠린 조인'),
        ],
        note: '"열여섯 대" 라는 말이 다시 나올 때 열어 볼 세 줄이에요.',
      },
    ],
  }
})

// ── 5. 두 번 세는 실시간 집계 ──

export const doubleCount = dealt((pick): BlackSpec => {
  interface Click {
    id: string
    /** Seconds after 10:00:00 it happened, and arrived. */
    at: number
    came: number
  }
  const CLICKS: Click[] = Array.from({ length: pick(40, 44, 37, 42) }, (_, i) => {
    const at = i * 6
    // A few phones come out of a tunnel late; one comes back far too late.
    return {
      id: `e${two(i + 1)}`,
      at,
      came: at + (i % pick(9, 8, 10, 7) === pick(4, 3, 5, 2) ? 45 : i === 7 ? 400 : 1),
    }
  })
  /** The consumer restarted and read these again. */
  const AGAIN = Array.from({ length: pick(6, 5, 8, 7) }, (_, n) => 12 + n).map((i) => ({ ...CLICKS[i]!, came: 150 }))
  const STREAM = [...CLICKS, ...AGAIN].sort((a, b) => a.came - b.came)
  const clock = (s: number) => `10:${two(Math.floor(s / 60))}:${two(s % 60)}`
  const minuteOf = (s: number) => `10:${two(Math.floor(s / 60))}`
  const perMinute = (rows: number[]) => {
    const n = new Map<string, number>()
    for (const s of rows) n.set(minuteOf(s), (n.get(minuteOf(s)) ?? 0) + 1)
    return [...n].sort(([a], [b]) => (a < b ? -1 : 1))
  }
  const SHOWN = perMinute(STREAM.map((c) => c.came))
  const REAL = perMinute(CLICKS.map((c) => c.at))
  const LIVE_SQL = `DROP TABLE IF EXISTS black_live_events, black_live_board;
CREATE TABLE black_live_events (seq serial PRIMARY KEY, event_id text NOT NULL, happened text NOT NULL, arrived text NOT NULL);
INSERT INTO black_live_events (event_id, happened, arrived) VALUES ${values(STREAM.map((c) => `('${c.id}', '${clock(c.at)}', '${clock(c.came)}')`))};
CREATE TABLE black_live_board (minute text PRIMARY KEY, orders int NOT NULL);
INSERT INTO black_live_board VALUES ${values(SHOWN.map(([m, n]) => `('${m}', ${n})`))};`
  const BOARD_SQL =
    'BEGIN; DELETE FROM black_live_board; INSERT INTO black_live_board SELECT substr(happened, 1, 5), count(DISTINCT event_id) FROM black_live_events GROUP BY 1; COMMIT;'
  const COUNT_BUG = `    def __init__(self, wait=60):
        self.wait = wait
        self.counts = {}
        self.late = []

    def add(self, event_id, happened, arrived):
        minute = arrived // 60
        self.counts[minute] = self.counts.get(minute, 0) + 1
`
  const COUNT_FIX = `    def __init__(self, wait=60):
        self.wait = wait
        self.counts = {}
        self.late = []
        self.seen = set()
        self.newest = 0

    def add(self, event_id, happened, arrived):
        if event_id in self.seen:
            return
        self.seen.add(event_id)
        self.newest = max(self.newest, happened)
        minute = happened // 60
        if (minute + 1) * 60 + self.wait <= self.newest:
            self.late.append(event_id)
            return
        self.counts[minute] = self.counts.get(minute, 0) + 1
`
  const COUNT_PY = `"""1분마다 주문 수를 세는 전광판. 시각은 모두 초예요."""


class Board:
    """- 같은 event_id 는 한 번만 세요.
    - 도착한 때 (arrived) 가 아니라 일어난 때 (happened) 의 분에 넣어요.
    - 지금까지 본 가장 늦은 happened 가 그 분의 끝 + wait 에 닿았으면 그 분은 닫혔어요.
      닫힌 뒤에 온 것은 세지 않고 self.late 에 event_id 를 남겨요.
    """

${COUNT_BUG}`
  const TEST_COUNT = `"""board.py 테스트. 실행: python3 test_board.py (테스트는 고치지 마세요)"""
from board import Board

b = Board(wait=60)
b.add('a', 10, 11)
b.add('a', 10, 70)
assert b.counts == {0: 1}, '다시 읽은 같은 이벤트는 세지 않아요'
b.add('b', 50, 95)
assert b.counts == {0: 2}, '늦게 와도 일어난 분에 넣어요'
b.add('c', 119, 119)
b.add('d', 59, 121)
assert b.counts == {0: 3, 1: 1} and b.late == [], '아직 1분을 기다리는 중이에요'
b.add('e', 120, 121)
b.add('f', 30, 122)
assert b.counts == {0: 3, 1: 1, 2: 1}, '닫힌 분의 숫자는 바뀌지 않아요'
assert b.late == ['f'], '버린 것도 남겨야 몇 개인지 알아요'
b.add('f', 30, 130)
assert b.late == ['f']
print('OK — board')
`

  return {
    id: 'black-double-count',
    title: '두 번 세는 전광판',
    summary:
      '실시간 주문 전광판이 정산보다 많다. ⟦다시 읽어 두 번 센 것과 늦게 와서 엉뚱한 분에 들어간 것을 가려내고, 한 번만 세고 기다릴 만큼만 기다리는 집계로 고친다.¦얼마나, 왜 많은지 가려내고 정산과 맞게 고친다.⟧',
    rank: 'senior',
    skill: 'Kafka · Python',
    chapter: 'spark-streaming',
    culture: '화면의 숫자도 정산과 맞춰 본다',
    names: ['board.py', 'black_live_board'],
    order: '전광판 주문이 정산보다 많아. 좋은 거 아냐? 사장님이 좋아하셨어. 정산을 전광판에 맞춰. 많은 쪽으로.',
    advice:
      '많이 나온 까닭이 둘 섞여 있어요. 소비자가 다시 켜지며 같은 걸 또 읽은 것과, 터널에서 나온 휴대폰이 늦게 보낸 것이에요. 앞은 번호로, 뒤는 일어난 시각으로 풀어요.',
    done: [
      '줄었네. …사장님한텐 내가 말할게. 정산이랑 맞는다고. 그게 더 어려운 거라고.',
      '전광판과 정산이 처음으로 같은 숫자를 말해요. 늦어서 못 센 것도 몇 개인지 알고요.',
    ],
    files: { ...ANSWERS, 'test_board.py': TEST_COUNT },
    setup: [{ git: { commits: [{ message: 'feat: 전광판', files: { 'board.py': COUNT_PY } }] } }, { sql: LIVE_SQL }],
    steps: [
      {
        label: '두 번 읽은 이벤트는 몇 개인가 → answers/again.txt (black_live_events)',
        hint: '전체 줄 수에서 서로 다른 번호의 수를 빼요: `SELECT count(*) - count(DISTINCT event_id) FROM black_live_events`',
        check: [{ answer: String(AGAIN.length), file: 'answers/again.txt' }],
        solve: [
          sql('SELECT count(*) - count(DISTINCT event_id) FROM black_live_events'),
          sh(`echo ${AGAIN.length} > answers/again.txt`),
        ],
        note: '소비자가 읽은 자리를 적기 전에 죽으면, 다시 켜졌을 때 그만큼 또 읽어요 (at-least-once). Kafka 에서는 늘 있는 일이에요.',
      },
      {
        label: '일어난 분과 도착한 분이 다른 이벤트의 수 (번호로 한 번씩) → answers/moved.txt',
        hint: '`SELECT count(DISTINCT event_id) FROM black_live_events WHERE substr(happened, 1, 5) <> substr(arrived, 1, 5) AND seq IN (SELECT min(seq) FROM black_live_events GROUP BY event_id)` (처음 도착한 것만 봐요)',
        check: [
          {
            answer: String(CLICKS.filter((c) => minuteOf(c.at) !== minuteOf(c.came)).length),
            file: 'answers/moved.txt',
          },
        ],
        solve: [
          sql(
            'SELECT count(DISTINCT event_id) FROM black_live_events WHERE substr(happened, 1, 5) <> substr(arrived, 1, 5) AND seq IN (SELECT min(seq) FROM black_live_events GROUP BY event_id)',
          ),
          sh(`echo ${CLICKS.filter((c) => minuteOf(c.at) !== minuteOf(c.came)).length} > answers/moved.txt`),
        ],
        note: '합은 맞아도 분마다의 숫자가 틀려요. "10시 2분에 주문이 몰렸다" 가 사실은 터널 출구였을 수 있어요.',
      },
      {
        label:
          'board.py 고치기: ⟦한 번만, 일어난 분에, 닫힌 뒤에 온 것은 late 에¦다시 온 것도 또 세고, 늦게 온 것은 엉뚱한 분에 센다⟧ (test_board.py)',
        hint: '⟦`self.seen = set()` 과 `self.newest = 0` 을 더해요. `add` 에서는 이미 본 번호면 `return`, 아니면 seen 에 넣고 `newest` 를 큰 쪽으로. `minute = happened // 60`, `(minute + 1) * 60 + self.wait <= self.newest` 면 late 에 넣고 끝, 아니면 세요.¦본 번호 (`seen`) 와 가장 늦은 시각 (`newest`) 을 기억해요. `add` 에서는 이미 본 번호면 그만두고, 아니면 둘을 고쳐요. 그 일이 난 분이 끝나고 `wait` 초까지 지났으면 late 에 넣고 끝, 아니면 세요.⟧ `python3 test_board.py`',
        check: [{ pythonPass: 'test_board.py' }],
        solve: [edit('board.py', COUNT_BUG, COUNT_FIX), sh('python3 test_board.py')],
        note: '얼마나 기다릴지 정한 선이 워터마크예요. 끝없이 기다리면 숫자가 안 나오고, 안 기다리면 틀려요. (진짜에서는 seen 도 끝없이 두지 않고 기한을 줘요.)',
      },
      {
        label: 'black_live_board 다시 셈하기: 일어난 분마다 서로 다른 이벤트 수',
        hint: `\`${BOARD_SQL}\``,
        check: [
          {
            sql: 'SELECT minute, orders FROM black_live_board ORDER BY minute',
            rows: REAL.map(([m, n]) => [m, String(n)]),
          },
        ],
        solve: [sql(BOARD_SQL), sql('SELECT * FROM black_live_board ORDER BY minute')],
        note: '지난 숫자는 이벤트가 다 모였으니 기다림 없이 정확히 셀 수 있어요. 실시간은 빠른 어림, 배치는 늦은 정답이에요.',
      },
      {
        label: `전광판의 합 → answers/total.txt (⟦정산의 ${CLICKS.length}건과¦정산이 센 건수와⟧ 같아야 해요)`,
        hint: '`SELECT sum(orders) FROM black_live_board`',
        check: [
          { answer: String(CLICKS.length), file: 'answers/total.txt' },
          { sql: 'SELECT sum(orders) FROM black_live_board', rows: [[String(CLICKS.length)]] },
        ],
        solve: [sql('SELECT sum(orders) FROM black_live_board'), sh(`echo ${CLICKS.length} > answers/total.txt`)],
        note: '많은 쪽에 맞추는 게 아니라, 왜 다른지 알 때까지 보는 거예요.',
      },
      {
        label:
          'RULE.md 에 "한 번만: ", "언제 기준: ", "늦으면: " 으로 시작하는 세 줄을 적고 board.py · test_board.py 와 main 에 커밋',
        hint: '`echo "한 번만: …" > RULE.md`, 다음 줄부터는 `>>`, 그리고 `git add RULE.md board.py test_board.py`, `git commit -m "fix: 한 번만 세기"`',
        check: [
          { gitFile: { ref: 'main', file: 'RULE.md', contains: ['한 번만: ', '언제 기준: ', '늦으면: '] } },
          { gitSame: { ref: 'main', file: 'board.py' } },
          { gitFile: { ref: 'main', file: 'test_board.py', contains: ['b.late'] } },
        ],
        solve: [
          sh('echo "한 번만: event_id 로 거른다" > RULE.md'),
          sh('echo "언제 기준: 도착한 때가 아니라 일어난 때" >> RULE.md'),
          sh('echo "늦으면: 1분까지 기다리고, 그 뒤는 late 에 남긴다" >> RULE.md'),
          ...commit('RULE.md board.py test_board.py', 'fix: 한 번만 세기'),
        ],
        note: '전광판 숫자가 무슨 뜻인지 적어 둔 첫 문서예요.',
      },
    ],
  }
})

export const hardSenior2: Dealt[] = [greenLies, memoryTruth, leftAccount, skewedJoin, doubleCount]
