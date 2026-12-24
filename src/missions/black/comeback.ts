import { blackMission } from './kit'
import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/**
 * 돌아온 선택 (H-8): what comes back a few days later when a job at 지옥회사 went out 야근희's way
 * (BlackSpec.fork: the last step left out). Each is that very step, now with its damage on top.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const values = (rows: string[]) => rows.join(', ')
const csv = (head: string, rows: (string | number)[][]) => [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'

// ── 옛 키를 쓰던 배치 (black-image-secret) ──

const oldKey = dealt((pick): BlackSpec => {
  const JOBS = Array.from({ length: pick(27, 31, 26, 33) }, (_, i) => ({ id: i + 1, ok: i % pick(3, 4, 5, 6) !== 0 }))

  return {
    id: 'hell-old-key',
    title: '돌아온 옛 키',
    summary: '며칠 전 키를 바꿀 때 누가 쓰는지 찾지 않고 넘어갔다. 옛 키를 쓰던 밤 정산이 사흘째 조용히 실패하고 있다.',
    rank: 'mid',
    skill: 'Linux · SQL',
    chapter: 'collab-secret',
    culture: '바꾸기 전에 누가 쓰는지부터 찾는다',
    names: ['services.csv', 'black_oldkey_payouts'],
    order: '가게들이 사흘째 돈을 못 받았대! 정산이 왜 멈춰? 키? 그거 네가 저번에 다 바꿨다며!',
    advice: '그때 "쓰는 곳 찾기" 를 건너뛰었죠. 탓하는 게 아니에요. 지금 찾으면 돼요. 이번엔 끝까지요.',
    done: [
      '…그날 바로 올리라고 한 거, 나지. 알아. 알고 있어.',
      '건너뛴 10분이 사흘이 되어 돌아왔어요. 이제 어디서 쓰는지 표가 있어요.',
    ],
    files: {
      ...ANSWERS,
      'services.csv': csv('service,key,version', [
        ['pay-api', 'PAY_KEY', 2],
        ['night-payout', 'PAY_KEY', 1],
        ['stat-page', 'STAT_KEY', 1],
      ]),
      'logs/night.log':
        Array.from(
          { length: 3 },
          (_, d) =>
            `2026-04-0${d + 1} 02:00 night-payout start\n2026-04-0${d + 1} 02:01 night-payout ERROR 401 key version 1 is not active\n2026-04-0${d + 1} 02:10 stat-page ok`,
        ).join('\n') + '\n',
    },
    setup: [
      {
        sql: `DROP TABLE IF EXISTS black_oldkey_payouts;
CREATE TABLE black_oldkey_payouts (id int PRIMARY KEY, shop text NOT NULL, status text NOT NULL, tries int NOT NULL);
INSERT INTO black_oldkey_payouts VALUES ${values(JOBS.map((j) => `(${j.id}, 'shop-${j.id}', '${j.ok ? 'paid' : 'failed'}', 1)`))};`,
      },
    ],
    steps: [
      {
        label: '옛 키 때문에 실패한 서비스 → answers/service.txt',
        hint: '`grep ERROR logs/night.log` 의 이름이에요.',
        check: [{ answer: 'night-payout', file: 'answers/service.txt' }],
        solve: [sh('grep ERROR logs/night.log'), sh('echo night-payout > answers/service.txt')],
        note: '밤마다 같은 줄이 있었어요. 401 은 "누구세요?" 라는 뜻이에요.',
      },
      {
        label: 'services.csv 에서 그 서비스의 키 버전을 2 로 (STAT_KEY 는 바뀐 적이 없으니 그대로)',
        hint: '`sed -i "s/^night-payout,PAY_KEY,1/night-payout,PAY_KEY,2/" services.csv`',
        check: [
          {
            lines: {
              file: 'services.csv',
              equals: ['service,key,version', 'pay-api,PAY_KEY,2', 'night-payout,PAY_KEY,2', 'stat-page,STAT_KEY,1'],
            },
          },
        ],
        solve: [sh('sed -i "s/^night-payout,PAY_KEY,1/night-payout,PAY_KEY,2/" services.csv'), sh('cat services.csv')],
        note: '옛 키를 다시 켜면 금방 되지만, 그 키는 새어 나간 키예요. 쓰는 쪽을 바꿔요.',
      },
      {
        label: "실패한 (failed) 정산만 status = 'retry' 로 (이미 준 paid 는 그대로)",
        hint: "`UPDATE black_oldkey_payouts SET status = 'retry' WHERE status = 'failed';`",
        check: [
          {
            sql: 'SELECT status, count(*) FROM black_oldkey_payouts GROUP BY status ORDER BY status',
            rows: [
              ['paid', String(JOBS.filter((j) => j.ok).length)],
              ['retry', String(JOBS.filter((j) => !j.ok).length)],
            ],
          },
        ],
        solve: [sql("UPDATE black_oldkey_payouts SET status = 'retry' WHERE status = 'failed';")],
        note: `전부 다시 돌리면 이미 받은 가게 ${JOBS.filter((j) => j.ok).length}곳이 두 번 받아요.`,
      },
      {
        label: 'KEYS.md 에 "키를 바꾸는 순서: " 로 시작하는 한 줄',
        hint: '`echo "키를 바꾸는 순서: 쓰는 곳 찾기, 새 키 넣기, 모두 옮기기, 옛 키 끄기" > KEYS.md`',
        check: [{ file: 'KEYS.md', contains: '키를 바꾸는 순서: ' }],
        solve: [sh('echo "키를 바꾸는 순서: 쓰는 곳 찾기, 새 키 넣기, 모두 옮기기, 옛 키 끄기" > KEYS.md')],
        note: '끄는 것은 맨 마지막이에요. 이 순서면 아무것도 멈추지 않아요.',
      },
    ],
  }
})

// ── 아무도 안 본 빨간불 (black-green-lies) ──

const nobodySaw = dealt((pick): BlackSpec => {
  const DAYS = pick(
    ['2026-03-31', '2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04'],
    ['2026-04-05', '2026-04-06', '2026-04-07', '2026-04-08', '2026-04-09'],
    ['2026-04-11', '2026-04-12', '2026-04-13', '2026-04-14', '2026-04-15'],
    ['2026-04-19', '2026-04-20', '2026-04-21', '2026-04-22', '2026-04-23'],
  )
  const RED = DAYS.slice(2)

  return {
    id: 'hell-red-nobody',
    title: '아무도 안 본 빨간불',
    summary: '실패하면 빨간불이 켜지게 고쳤는데, 그 불을 누가 볼지는 정하지 않았다. 사흘 치 매출이 비어 있다.',
    rank: 'senior',
    skill: 'Linux · SQL',
    chapter: 'incident-alerts',
    culture: '알림에는 받는 사람이 있다',
    names: ['oncall.csv', 'black_red_daily'],
    order: '보고서가 또 비었어! 이번엔 사흘! 빨간불 켜지게 고쳤다며! 켜졌대! 사흘 동안! 근데 아무도 안 봤대!',
    advice: '빨간불은 제대로 켜졌어요. 보는 사람이 없었을 뿐이에요. 비운 날을 채우고, 이번에는 받을 사람까지 정해요.',
    done: [
      '알림이 울리니까 정말로 사람이 오네. 처음 봤어.',
      '불을 켜는 것과 보는 것은 다른 일이었어요. 이제 둘 다 있어요.',
    ],
    files: {
      ...ANSWERS,
      'runs.csv': csv(
        'day,state,sent_to',
        DAYS.map((d) => [d, RED.includes(d) ? 'failed' : 'success', RED.includes(d) ? 'nobody' : '-']),
      ),
      'oncall.csv': 'task,first,second\nextract,,\nload,,\npublish,,\n',
    },
    setup: [
      {
        sql: `DROP TABLE IF EXISTS black_red_sales, black_red_daily;
CREATE TABLE black_red_sales (day date NOT NULL, amount int NOT NULL);
INSERT INTO black_red_sales SELECT date '${DAYS[0]}' + g % 5, ${pick(10, 14, 8, 21)} + g FROM generate_series(0, 39) g;
CREATE TABLE black_red_daily (day date PRIMARY KEY, amount int NOT NULL);
INSERT INTO black_red_daily SELECT day, sum(amount) FROM black_red_sales WHERE day < '${RED[0]}' GROUP BY day;`,
      },
    ],
    steps: [
      {
        label: '실패한 날 → answers/red.txt (한 줄에 하루)',
        hint: '`grep failed runs.csv | cut -d, -f1 > answers/red.txt`',
        check: [{ lines: { file: 'answers/red.txt', equals: RED } }],
        solve: [sh('cat runs.csv'), sh('grep failed runs.csv | cut -d, -f1 > answers/red.txt')],
        note: 'sent_to 가 nobody 예요. 알림은 사흘 동안 빈방에서 울렸어요.',
      },
      {
        label: 'black_red_daily 에 빈 사흘을 원본 (black_red_sales) 에서 채우기',
        hint: '`INSERT INTO black_red_daily SELECT day, sum(amount) FROM black_red_sales GROUP BY day ON CONFLICT (day) DO NOTHING;`',
        check: [
          {
            sqlSame: {
              sql: 'SELECT day, amount FROM black_red_daily ORDER BY day',
              expected: 'SELECT day, sum(amount) FROM black_red_sales GROUP BY day ORDER BY day',
            },
          },
        ],
        solve: [
          sql(
            'INSERT INTO black_red_daily SELECT day, sum(amount) FROM black_red_sales GROUP BY day ON CONFLICT (day) DO NOTHING;',
          ),
        ],
        note: '원본이 남아 있어서 다행이에요. 있는 날은 건드리지 않고 빈 날만 채웠어요.',
      },
      {
        label: 'oncall.csv: extract · load · publish 모두 먼저 받을 사람 rian, 못 받으면 habin',
        hint: '`sed -i "s/,,$/,rian,habin/" oncall.csv` 다음 `cat oncall.csv`',
        check: [
          {
            lines: {
              file: 'oncall.csv',
              equals: ['task,first,second', ...['extract', 'load', 'publish'].map((x) => `${x},rian,habin`)],
            },
          },
        ],
        solve: [sh('sed -i "s/,,$/,rian,habin/" oncall.csv'), sh('cat oncall.csv')],
        note: '한 사람만 적으면 그 사람이 쉬는 날 또 빈방이 돼요. 두 번째까지 적어야 끝이에요.',
      },
    ],
  }
})

// ── 석 달 전 주소 (black-api-gone) ──

const oldAddress = dealt((pick): BlackSpec => {
  const KEPT = Array.from({ length: pick(24, 30, 27, 32) }, (_, i) => ({
    id: i + 1,
    days: i % pick(4, 5, 6, 3) === pick(3, 4, 2, 1) ? 88 + i : i % 7,
  }))
  const TOO_OLD = KEPT.filter((k) => k.days > 7)
  const FRESH_BUG = `    return True
`
  const FRESH_FIX = `    return now_day - kept_day <= days
`

  return {
    id: 'hell-old-address',
    title: '석 달 전 주소로 간 택배',
    summary:
      '지도가 끊겨도 기억해 둔 답을 쓰게 했는데, 언제 것까지 믿을지는 정하지 않았다. 석 달 전 좌표로 택배가 나간다.',
    rank: 'lead',
    skill: 'Python · SQL',
    chapter: 'redis-cache',
    culture: '기억해 둔 답에는 유통 기한을 적는다',
    names: ['fresh.py', 'black_kept_orders'],
    order: '이사 간 손님 택배가 옛날 집으로 갔대! 지도가 끊겨도 된다며! 되긴 되는데 틀리잖아!',
    advice:
      '기억해 둔 답은 좋은데, 기한이 없었어요. 지금 나가려는 것 중 오래된 좌표부터 세우고, 며칠까지 믿을지 정해요.',
    done: [
      '우유도 날짜를 보고 마시는데 좌표는 왜 안 봤을까. …나한테 하는 말이야.',
      '틀린 답을 빨리 주는 것보다, 모른다고 말하는 게 나을 때가 있어요.',
    ],
    files: {
      ...ANSWERS,
      'fresh.py': `"""기억해 둔 좌표를 써도 되나."""


def usable(kept_day, now_day, days=7):
    """kept_day 에 적어 둔 것을 now_day 에 써도 되면 True. days 일까지만 믿어요 (딱 days 일은 괜찮아요)."""
${FRESH_BUG}`,
      'test_fresh.py': `"""fresh.py 테스트. 실행: python3 test_fresh.py (테스트는 고치지 마세요)"""
from fresh import usable

assert usable(100, 100) and usable(100, 107)
assert not usable(100, 108), '여드레가 지난 좌표는 쓰지 않아요'
assert not usable(10, 100)
assert usable(100, 130, days=30), '기한은 바꿀 수 있어야 해요'
print('OK — fresh')
`,
    },
    setup: [
      {
        sql: `DROP TABLE IF EXISTS black_kept_orders;
CREATE TABLE black_kept_orders (id int PRIMARY KEY, kept_days int NOT NULL, status text NOT NULL);
INSERT INTO black_kept_orders VALUES ${values(KEPT.map((k) => `(${k.id}, ${k.days}, 'ready')`))};`,
      },
    ],
    steps: [
      {
        label: '이레 (7일) 가 넘은 좌표로 나가려는 주문 수 → answers/old.txt',
        hint: '`SELECT count(*) FROM black_kept_orders WHERE kept_days > 7`',
        check: [{ answer: String(TOO_OLD.length), file: 'answers/old.txt' }],
        solve: [
          sql('SELECT count(*) FROM black_kept_orders WHERE kept_days > 7'),
          sh(`echo ${TOO_OLD.length} > answers/old.txt`),
        ],
        note: `${KEPT.length}건 중 ${TOO_OLD.length}건. 모두 석 달 가까이 된 좌표예요.`,
      },
      {
        label: "그 주문만 status = 'ask' 로 (손님께 주소를 여쭤볼 것, 나머지는 ready 그대로)",
        hint: "`UPDATE black_kept_orders SET status = 'ask' WHERE kept_days > 7;`",
        check: [
          {
            sql: "SELECT count(*) FILTER (WHERE status = 'ask' AND kept_days > 7) AS a, count(*) FILTER (WHERE status = 'ready' AND kept_days <= 7) AS b FROM black_kept_orders",
            rows: [[String(TOO_OLD.length), String(KEPT.length - TOO_OLD.length)]],
          },
        ],
        solve: [sql("UPDATE black_kept_orders SET status = 'ask' WHERE kept_days > 7;")],
        note: '모두 세우지 않았어요. 어제 확인한 주소까지 의심하면 아무도 택배를 못 받아요.',
      },
      {
        label: 'fresh.py 고치기: days 일까지만 믿기 (test_fresh.py)',
        hint: '`return now_day - kept_day <= days`. 고친 뒤 `python3 test_fresh.py`',
        check: [{ pythonPass: 'test_fresh.py' }],
        solve: [{ edit: { file: 'fresh.py', find: FRESH_BUG, replace: FRESH_FIX } }, sh('python3 test_fresh.py')],
        note: '한 줄이에요. 그날 이 한 줄을 넣었으면 오늘은 다른 일을 하고 있었을 거예요.',
      },
    ],
  }
})

export const comebackSpecs: Dealt[] = [oldKey, nobodySaw, oldAddress]
export const comebackMissions = comebackSpecs.map((s) => blackMission(s))
