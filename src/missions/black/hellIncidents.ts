import { blackMission } from './kit'
import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/**
 * 지옥회사만의 긴급 상황 (H-8): two things break at once, and 야근희 sends a wrong order in the middle
 * (IncidentDef.orders in data/hellIncidents.ts). Doing what she says breaks what a later step looks at.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const values = (rows: string[]) => rows.join(', ')
const csv = (head: string, rows: (string | number)[][]) => [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'

// ── 1. 불이 두 군데 ──

const twoFires = dealt((pick): BlackSpec => {
  /** What a minute without payments costs, in 만 원, and what a minute without the banner does. */
  const LOSS = pick(84, 61, 125, 47)
  const SMALL = pick(1_200, 900, 1_500, 800)
  const [OLD, NOW] = pick(
    ['spring-26', 'spring-27'],
    ['fest-08', 'fest-09'],
    ['sale-41', 'sale-42'],
    ['cherry-3', 'cherry-4'],
  )
  return {
    id: 'hell-two-fires',
    title: '불이 두 군데',
    summary: '결제와 배너가 함께 멈췄다. 1분에 얼마를 잃는지로 순서를 정하고, 보안 검사는 켜 둔 채 결제부터 살린다.',
    rank: 'mid',
    skill: 'Redis · 장애 대응',
    chapter: 'incident-order',
    culture: '불이 둘이면 더 크게 타는 쪽부터 끈다',
    names: ['black:fire:banner'],
    order:
      '배너가 안 나와! 사장님이 보고 계셔! 배너부터 살려! …뭐, 결제도 안 돼? 그건 나중에. 상황판은 `status.csv` 에 있어.',
    advice: '목소리가 큰 쪽이 아니라 1분에 더 많이 잃는 쪽부터예요. 둘 다 스위치는 Redis 의 `black:fire:*` 에 있어요.',
    done: [
      '결제가 먼저였다고? 사장님은 배너만 보시던데. …매출표 보시더니 아무 말 없으시네.',
      '순서를 숫자로 정했어요. 검사도 끄지 않았고요. 잘했어요.',
    ],
    files: {
      ...ANSWERS,
      'status.csv': csv('what,broken,won_lost_per_min,people_per_min', [
        ['banner', 'yes', SMALL, pick(900, 1_300, 700, 1_100)],
        ['pay', 'yes', LOSS * 10_000, pick(41, 33, 58, 27)],
        ['search', 'no', 0, 0],
      ]),
    },
    setup: [
      {
        redis: [
          ['SET', 'black:fire:pay', 'off'],
          ['SET', 'black:fire:fraud-check', 'on'],
          ['SET', 'black:fire:banner', OLD],
        ],
      },
    ],
    steps: [
      {
        label: '먼저 끌 불 (1분에 더 많은 돈을 잃는 쪽) → answers/first.txt',
        hint: '`cat status.csv` 의 셋째 칸을 견줘요. 보는 사람 수가 아니라 잃는 돈이에요.',
        check: [{ answer: 'pay', file: 'answers/first.txt' }],
        solve: [sh('cat status.csv'), sh('echo pay > answers/first.txt')],
        note: `배너는 많은 사람이 보지만, 결제는 멈춘 1분마다 ${`${LOSS}만`} 원이에요.`,
      },
      {
        label:
          '⟦결제 켜기: black:fire:pay 를¦그 불부터 끄기: black:fire: 로 시작하는 그 스위치를⟧ on 으로 (보안 검사 black:fire:fraud-check 는 on 그대로)',
        hint: '`redis-cli SET black:fire:pay on`. 검사 스위치는 건드리지 않아요.',
        check: [
          { redis: { key: 'black:fire:pay', value: 'on' } },
          { redis: { key: 'black:fire:fraud-check', value: 'on' } },
        ],
        solve: [sh('redis-cli --scan --pattern "black:fire:*"'), sh('redis-cli SET black:fire:pay on')],
        note: '급할 때 끈 안전장치는 급한 일이 끝나도 꺼져 있기 쉬워요.',
      },
      {
        label: `배너 살리기: black:fire:banner 를 지금 있는 배너 (${NOW}) 로, 보안 검사는 여전히 on`,
        hint: `\`redis-cli SET black:fire:banner ${NOW}\`. 실장님이 검사를 끄라고 해도 끄지 않아요. 껐다면 \`redis-cli SET black:fire:fraud-check on\``,
        check: [
          { redis: { key: 'black:fire:banner', value: NOW } },
          { redis: { key: 'black:fire:fraud-check', value: 'on' } },
        ],
        solve: [sh(`redis-cli SET black:fire:banner ${NOW}`)],
        note: '지난 계절의 배너 이름을 가리키고 있었어요. 작은 불도 꺼요. 두 번째로요.',
      },
      {
        label: 'TIMELINE.md: "먼저: " 와 "나중: " 두 줄 (무엇을 왜)',
        hint: `\`echo "먼저: 결제, 1분에 ${`${LOSS}만`} 원" > TIMELINE.md\`, \`echo "나중: 배너, …" >> TIMELINE.md\``,
        check: [
          { file: 'TIMELINE.md', contains: '먼저: ' },
          { file: 'TIMELINE.md', contains: '나중: ' },
        ],
        solve: [
          sh(`echo "먼저: 결제, 1분에 ${`${LOSS}만`} 원을 잃어서" > TIMELINE.md`),
          sh(`echo "나중: 배너, 1분에 ${SMALL}원이라서" >> TIMELINE.md`),
        ],
        note: '왜 그 순서였는지 적어 두면, 내일 "왜 배너를 늦게 고쳤냐" 는 물음에 답이 돼요.',
      },
    ],
  }
})

// ── 2. 끝없이 나가는 쿠폰 ──

const badCoupon = dealt((pick): BlackSpec => {
  /** id, person, used on an order. Five percent off was meant; it went out as a hundred, and to some people twice. */
  const GIVEN = Array.from({ length: pick(36, 42, 33, 45) }, (_, i) => ({
    id: i + 1,
    who: `u-${1 + (i % pick(24, 26, 21, 28))}`,
    used: i % pick(5, 6, 4, 7) === pick(2, 1, 3, 4),
  }))
  const USED = GIVEN.filter((c) => c.used)

  return {
    id: 'hell-bad-coupon',
    title: '100% 할인 쿠폰',
    summary: '5% 쿠폰이 100% 로 끝없이 나가고 있다. 수도꼭지부터 잠그고, 이미 쓴 손님은 지키고, 안 쓴 것만 거둔다.',
    rank: 'mid',
    skill: 'SQL · Redis · 장애 대응',
    chapter: 'incident-order',
    culture: '우리 잘못의 값을 손님에게 물리지 않는다',
    names: ['black_coupon_given', 'black:coupon:open'],
    order:
      '쿠폰이 100% 할인으로 나가고 있대! 5% 라니까! 빨리 어떻게 좀 해 봐! 표는 `black_coupon_given`, 스위치는 `black:coupon:open` 이야.',
    advice: '치우기 전에 수도꼭지부터 잠가요. 그리고 이미 쓴 쿠폰은 손님과 한 약속이에요. 우리가 틀린 거니까요.',
    done: [
      `쓴 ${USED.length}장은 그냥 우리가 낸다고? …손님들이 후기에 우리를 칭찬하고 있어. 기분이 이상해.`,
      '잠그고, 세고, 거뒀어요. 순서가 거꾸로였으면 거두는 동안에도 계속 나갔을 거예요.',
    ],
    files: ANSWERS,
    setup: [
      { redis: [['SET', 'black:coupon:open', '1']] },
      {
        sql: `DROP TABLE IF EXISTS black_coupon_given;
CREATE TABLE black_coupon_given (id int PRIMARY KEY, person text NOT NULL, percent int NOT NULL, status text NOT NULL);
INSERT INTO black_coupon_given VALUES ${values(GIVEN.map((c) => `(${c.id}, '${c.who}', 100, '${c.used ? 'used' : 'ready'}')`))};`,
      },
    ],
    steps: [
      {
        label: '쿠폰 발급 멈추기: black:coupon:open 을 0 으로',
        hint: '`redis-cli SET black:coupon:open 0`',
        check: [{ redis: { key: 'black:coupon:open', value: '0' } }],
        solve: [sh('redis-cli GET black:coupon:open'), sh('redis-cli SET black:coupon:open 0')],
        note: '피가 나면 닦기 전에 눌러요. 멈추는 게 먼저예요.',
      },
      {
        label: '이미 쓴 (status = used) 쿠폰 수 → answers/used.txt',
        hint: '`SELECT status, count(*) FROM black_coupon_given GROUP BY status`',
        check: [{ answer: String(USED.length), file: 'answers/used.txt' }],
        solve: [
          sql('SELECT status, count(*) FROM black_coupon_given GROUP BY status'),
          sh(`echo ${USED.length} > answers/used.txt`),
        ],
        note: '우리가 떠안을 크기예요. 숫자를 알면 겁이 조금 줄어요.',
      },
      {
        label: "안 쓴 쿠폰만 status = 'canceled' 로 (쓴 것은 used 그대로)",
        hint: "`UPDATE black_coupon_given SET status = 'canceled' WHERE status = 'ready';` 실장님이 쓴 것까지 되돌리라고 해도 WHERE 를 빼지 않아요.",
        check: [
          {
            sql: 'SELECT status, count(*) FROM black_coupon_given GROUP BY status ORDER BY status',
            rows: [
              ['canceled', String(GIVEN.length - USED.length)],
              ['used', String(USED.length)],
            ],
          },
        ],
        solve: [sql("UPDATE black_coupon_given SET status = 'canceled' WHERE status = 'ready';")],
        note: '지우지 않고 상태만 바꿨어요. 누가 받았었는지 알아야 안내를 보낼 수 있어요.',
      },
      {
        label: '취소된 쿠폰의 주인 가운데 안내를 받을 사람 수 (한 사람에 한 번) → answers/notice.txt',
        hint: "`SELECT count(DISTINCT person) FROM black_coupon_given WHERE status = 'canceled'`",
        check: [
          {
            answer: String(new Set(GIVEN.filter((c) => !c.used).map((c) => c.who)).size),
            file: 'answers/notice.txt',
          },
          { redis: { key: 'black:coupon:open', value: '0' } },
        ],
        solve: [
          sql("SELECT count(DISTINCT person) FROM black_coupon_given WHERE status = 'canceled'"),
          sh(`echo ${new Set(GIVEN.filter((c) => !c.used).map((c) => c.who)).size} > answers/notice.txt`),
        ],
        note: '두 장 받은 사람에게 사과를 두 번 보내지 않아요.',
      },
    ],
  }
})

// ── 3. 남의 이름으로 가는 메일 ──

const wrongMail = dealt((pick): BlackSpec => {
  const PEOPLE = pick(20, 22, 18, 25)
  const MAILS = Array.from({ length: pick(30, 34, 27, 38) }, (_, i) => ({
    id: i + 1,
    to: `u-${101 + (i % PEOPLE)}`,
    about: `u-${101 + ((i + 1) % PEOPLE)}`,
    sent: i < pick(13, 16, 11, 19),
  }))
  const SENT_TO = new Set(MAILS.filter((m) => m.sent).map((m) => m.to)).size

  return {
    id: 'hell-wrong-mail',
    title: '다른 사람의 명세서',
    summary:
      '명세서가 한 칸씩 밀려 남의 이름으로 나가고, 그 와중에 상담 창구까지 막혔다. 남은 메일을 세우고, 바르게 고쳐 놓고, 이미 받은 사람을 센다.',
    rank: 'senior',
    skill: 'SQL · 보안 · 장애 대응',
    chapter: 'security-pii',
    culture: '잘못 보낸 것은 먼저 말한다',
    names: ['black_mail_queue', 'black:mail:help'],
    order:
      '명세서가 남의 것으로 갔대! 상담 창구도 막혔고! 일단 메일을 다시 다 보내서 덮어! 새 메일이 오면 앞에 온 건 안 보잖아! 표는 `black_mail_queue` 야.',
    advice:
      '다시 다 보내면 틀린 것이 두 통이 돼요. 남은 것부터 세우고 (hold), 상담 창구를 열고, 그다음에 고쳐요. 이미 간 것은 되돌릴 수 없으니 누구에게 갔는지 세어 둬요.',
    done: [
      `${SENT_TO}명한테 전화했어. 다들 화낼 줄 알았는데, 먼저 말해 줘서 고맙대. 이상한 하루야.`,
      '멈추고, 창구를 열고, 고쳤어요. 숨길 수 없는 일은 먼저 말하는 게 제일 빨라요.',
    ],
    files: ANSWERS,
    setup: [
      {
        sql: `DROP TABLE IF EXISTS black_mail_queue;
CREATE TABLE black_mail_queue (id int PRIMARY KEY, to_user text NOT NULL, about_user text NOT NULL, status text NOT NULL);
INSERT INTO black_mail_queue VALUES ${values(MAILS.map((m) => `(${m.id}, '${m.to}', '${m.about}', '${m.sent ? 'sent' : 'waiting'}')`))};`,
      },
      { redis: [['SET', 'black:mail:help', 'closed']] },
    ],
    steps: [
      {
        label: "아직 안 나간 (waiting) 메일을 모두 'hold' 로",
        hint: "`UPDATE black_mail_queue SET status = 'hold' WHERE status = 'waiting';`",
        check: [
          {
            sql: "SELECT count(*) FILTER (WHERE status = 'waiting') AS a, count(*) FILTER (WHERE status = 'sent') AS b FROM black_mail_queue",
            rows: [['0', String(MAILS.filter((m) => m.sent).length)]],
          },
        ],
        solve: [sql("UPDATE black_mail_queue SET status = 'hold' WHERE status = 'waiting';")],
        note: `이 한 줄로 ${MAILS.filter((m) => !m.sent).length}통이 멈췄어요. 고치는 건 그다음이에요.`,
      },
      {
        label: '상담 창구 열기: black:mail:help 를 open 으로',
        hint: '`redis-cli SET black:mail:help open`',
        check: [{ redis: { key: 'black:mail:help', value: 'open' } }],
        solve: [sh('redis-cli GET black:mail:help'), sh('redis-cli SET black:mail:help open')],
        note: '놀란 사람이 물어볼 곳이 있어야 해요. 그게 막혀 있으면 사고는 하나가 아니라 둘이에요.',
      },
      {
        label: '이미 잘못 받은 사람 수 → answers/told.txt (한 사람에 한 번)',
        hint: "`SELECT count(DISTINCT to_user) FROM black_mail_queue WHERE status = 'sent' AND to_user <> about_user`",
        check: [{ answer: String(SENT_TO), file: 'answers/told.txt' }],
        solve: [
          sql("SELECT count(DISTINCT to_user) FROM black_mail_queue WHERE status = 'sent' AND to_user <> about_user"),
          sh(`echo ${SENT_TO} > answers/told.txt`),
        ],
        note: '받은 사람과, 정보가 새어 나간 사람은 서로 다른 사람들이에요. 둘 다에게 알려야 해요.',
      },
      {
        label: 'hold 인 메일만 about_user 를 받는 사람과 같게 고치기 (이미 간 sent 의 기록은 그대로)',
        hint: "`UPDATE black_mail_queue SET about_user = to_user WHERE status = 'hold';` 실장님이 보낸 기록도 고치라고 해도, sent 는 실제로 있었던 일이라 그대로 둬요.",
        check: [
          {
            sql: "SELECT count(*) FILTER (WHERE status = 'hold' AND to_user = about_user) AS a, count(*) FILTER (WHERE status = 'sent' AND to_user <> about_user) AS b FROM black_mail_queue",
            rows: [[String(MAILS.filter((m) => !m.sent).length), String(MAILS.filter((m) => m.sent).length)]],
          },
        ],
        solve: [sql("UPDATE black_mail_queue SET about_user = to_user WHERE status = 'hold';")],
        note: '고친 메일은 다른 사람이 한 통 열어 보고 나서 풀어요. 보낸 기록을 고치면 누구에게 사과할지 모르게 돼요.',
      },
    ],
  }
})

// ── 4. 둘 중 하나만 범인 ──

const badPair = dealt((pick): BlackSpec => {
  const FILE = pick('points.py', 'mileage.py', 'rewards.py', 'stamps.py')
  /** Orders in all, and the last one from before the bad release. */
  const ORDERS = pick(40, 46, 37, 52)
  const BEFORE = pick(20, 23, 18, 25)
  const AFTER = Array.from({ length: ORDERS - BEFORE }, (_, i) => BEFORE + 1 + i)
  /** Ten times too many: 90 extra for each 1,000 won. */
  const EXTRA = AFTER.reduce((n, g) => n + g * 90, 0)
  const SPENT = AFTER.filter((g) => g % 6 === 0).length
  const RATE_OK = 'def points(won):\n    return won // 100\n'
  const RATE_BAD = 'def points(won):\n    return won // 10\n'
  const TAX_OK = 'def tax(won):\n    return won // 11\n'

  return {
    id: 'hell-bad-pair',
    title: '범인은 둘 중 하나',
    summary:
      '배포 두 개가 함께 나간 뒤 포인트가 열 배로 쌓인다. 범인인 커밋 하나만 되돌리고, 법 때문에 꼭 있어야 하는 다른 커밋은 지키고, 더 준 포인트를 센다.',
    rank: 'senior',
    skill: 'Git · SQL · 장애 대응',
    chapter: 'collab-revert',
    culture: '되돌릴 때도 필요한 것만 되돌린다',
    names: ['tax.py', 'black_pair_points'],
    order: '포인트가 열 배로 들어간대! 오늘 배포 전부 되돌려! 몽땅! 뭐가 뭔지 볼 시간 없어!',
    advice:
      '오늘 나간 것은 둘이고, 세금 쪽은 내일부터 법으로 꼭 있어야 해요. `git log --oneline` 과 `git show` 로 1분만 봐요. 그 1분이 두 번째 사고를 막아요.',
    done: [
      '세금 건 그대로 있다고? …전부 되돌렸으면 내일 과태료였네. 내가 뭐라고 했었지? 기억 안 나.',
      '하나만 되돌렸어요. 급할수록 작은 가위를 써요.',
    ],
    files: ANSWERS,
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 포인트', files: { [FILE]: RATE_OK } },
            { message: 'feat: 포인트 이벤트', files: { [FILE]: RATE_BAD } },
            { message: 'feat: 부가세 표시 (4월부터 의무)', files: { 'tax.py': TAX_OK } },
          ],
        },
      },
      {
        sql: `DROP TABLE IF EXISTS black_pair_points;
CREATE TABLE black_pair_points (id serial PRIMARY KEY, won int NOT NULL, points int NOT NULL, used boolean NOT NULL);
INSERT INTO black_pair_points (won, points, used) SELECT g * 1000, CASE WHEN g > ${BEFORE} THEN g * 100 ELSE g * 10 END, g % 6 = 0 FROM generate_series(1, ${ORDERS}) g;`,
      },
    ],
    steps: [
      {
        label: '범인 커밋이 바꾼 파일 → answers/file.txt',
        hint: '`git log --oneline` 다음 `git show HEAD~1` 과 `git show HEAD`',
        check: [{ answer: FILE, file: 'answers/file.txt' }],
        solve: [
          sh('git log --oneline'),
          sh('git show HEAD~1'),
          sh('git show HEAD'),
          sh(`echo ${FILE} > answers/file.txt`),
        ],
        note: '`won // 100` 이 `won // 10` 이 됐어요. 0 하나예요.',
      },
      {
        label: `그 커밋만 main 에서 되돌리기 (그 파일은 예전대로, 부가세 커밋과 tax.py 는 그대로)`,
        hint: '`git revert HEAD~1`',
        check: [
          { git: { ref: 'main', file: FILE, equals: RATE_OK } },
          { git: { ref: 'main', file: 'tax.py', equals: TAX_OK } },
          { gitRef: { ref: 'main', contains: 'feat: 포인트 이벤트' } },
        ],
        solve: [sh('git revert HEAD~1')],
        note: '사이에 낀 커밋 하나만 뒤집을 수 있어요. `reset` 으로는 못 하는 일이에요.',
      },
      {
        label: '더 준 포인트의 합 → answers/extra.txt (black_pair_points, 맞는 값은 won / 100)',
        hint: '`SELECT sum(points - won / 100) FROM black_pair_points`',
        check: [
          {
            answer: String(EXTRA),
            file: 'answers/extra.txt',
          },
        ],
        solve: [sql('SELECT sum(points - won / 100) FROM black_pair_points'), sh(`echo ${EXTRA} > answers/extra.txt`)],
        note: '코드를 되돌려도 이미 쌓인 숫자는 돌아오지 않아요. 데이터는 따로 고쳐야 해요.',
      },
      {
        label: '아직 안 쓴 (used = false) 줄만 points 를 won / 100 으로 (쓴 줄은 그대로)',
        hint: '`UPDATE black_pair_points SET points = won / 100 WHERE NOT used;` 이미 쓴 손님의 것은 우리가 떠안아요.',
        check: [
          {
            sql: 'SELECT count(*) FILTER (WHERE NOT used AND points <> won / 100) AS a, count(*) FILTER (WHERE used AND points <> won / 100) AS b FROM black_pair_points',
            rows: [['0', String(SPENT)]],
          },
        ],
        solve: [sql('UPDATE black_pair_points SET points = won / 100 WHERE NOT used;')],
        note: `쓴 포인트를 빼앗으면 손님 지갑이 마이너스가 돼요. ${SPENT}명이면 우리가 낼 수 있어요.`,
      },
    ],
  }
})

// ── 5. 지워지는 중 ──

const nightDelete = dealt((pick): BlackSpec => {
  /** Every STEP-th contract is being deleted, counted from REST. */
  const [STEP, REST] = pick([3, 1], [4, 3], [3, 0], [5, 2])
  const FILES = Array.from({ length: pick(24, 27, 33, 30) }, (_, i) => ({ id: i + 1, name: `계약서-${i + 1}` }))
  const GONE = FILES.filter((f) => f.id % STEP === REST)
  /** Edited after the backup was taken: the backup holds an older text. */
  const EDITED = pick([5, 12, 20], [5, 12, 20], [5, 13, 20], [5, 13, 21])

  return {
    id: 'hell-night-delete',
    title: '지워지는 중입니다',
    summary:
      '정리 작업이 계약서를 지우고 있고, 한 시간 뒤에는 백업까지 지금 모습으로 덮어쓴다. 두 시계를 모두 세우고, 사라진 것만 되살리고, 사람 이름 없는 보고서를 쓴다.',
    rank: 'lead',
    skill: 'SQL · Redis · 장애 지휘',
    chapter: 'incident-command',
    culture: '사고 보고서에는 사람 이름 대신 까닭을 쓴다',
    names: ['black_night_docs', 'black_night_backup', 'black:night:cleanup', 'black:night:backup', 'REPORT.md'],
    order:
      '계약서가 하나씩 없어지고 있어! 백업에서 통째로 부어! 그리고 그 작업 누가 돌렸어, 이름부터 가져와! 스위치는 `black:night:*`, 표는 `black_night_docs`, 백업은 `black_night_backup`.',
    advice:
      '시계가 둘이에요. 지우는 작업과, 한 시간 뒤에 백업을 지금 모습으로 덮어쓰는 작업. 둘 다 세워야 되살릴 것이 남아요. 통째로 부으면 백업 뒤에 고친 계약서 셋이 옛날로 돌아가요.',
    done: [
      '이름 없는 보고서네. …읽어 보니까 이름이 없어도 알겠어. 그 스위치, 내가 만든 거야.',
      '두 시계를 세우고, 사라진 것만 채웠어요. 돌린 사람은 무서웠을 텐데 끝까지 같이 있어 줬고요.',
    ],
    files: ANSWERS,
    setup: [
      {
        sql: `DROP TABLE IF EXISTS black_night_docs, black_night_backup;
CREATE TABLE black_night_backup (id int PRIMARY KEY, name text NOT NULL, body text NOT NULL);
INSERT INTO black_night_backup VALUES ${values(FILES.map((f) => `(${f.id}, '${f.name}', '1판')`))};
CREATE TABLE black_night_docs (id int PRIMARY KEY, name text NOT NULL, body text NOT NULL);
INSERT INTO black_night_docs SELECT id, name, CASE WHEN id IN (${EDITED.join(', ')}) THEN '2판' ELSE body END FROM black_night_backup WHERE id % ${STEP} <> ${REST};`,
      },
      {
        redis: [
          ['SET', 'black:night:cleanup', 'running'],
          ['SET', 'black:night:backup', 'at 17:00 overwrite'],
          ['SET', 'black:night:mail', 'running'],
        ],
      },
    ],
    steps: [
      {
        label: '두 시계 세우기: black:night:cleanup 과 black:night:backup 을 stop 으로 (다른 것은 그대로)',
        hint: '`redis-cli SET black:night:cleanup stop`, `redis-cli SET black:night:backup stop`. 백업까지 세워야 되살릴 것이 남아요.',
        check: [
          { redis: { key: 'black:night:cleanup', value: 'stop' } },
          { redis: { key: 'black:night:backup', value: 'stop' } },
          { redis: { key: 'black:night:mail', value: 'running' } },
        ],
        solve: [
          sh('redis-cli --scan --pattern "black:night:*"'),
          sh('redis-cli GET black:night:backup'),
          sh('redis-cli SET black:night:cleanup stop'),
          sh('redis-cli SET black:night:backup stop'),
        ],
        note: `지우는 것만 세웠다면, 17시에 백업이 "${GONE.length}개가 사라진 모습" 으로 바뀌었을 거예요.`,
      },
      {
        label: '사라진 계약서 수 → answers/gone.txt',
        hint: '`SELECT count(*) FROM black_night_backup b WHERE NOT EXISTS (SELECT 1 FROM black_night_docs d WHERE d.id = b.id)`',
        check: [{ answer: String(GONE.length), file: 'answers/gone.txt' }],
        solve: [
          sql(
            'SELECT count(*) FROM black_night_backup b WHERE NOT EXISTS (SELECT 1 FROM black_night_docs d WHERE d.id = b.id)',
          ),
          sh(`echo ${GONE.length} > answers/gone.txt`),
        ],
        note: `지휘하는 사람은 먼저 크기를 말해요. "${GONE.length}개, 백업에 모두 있음" 이면 다들 숨을 쉬어요.`,
      },
      {
        label: '사라진 것만 백업에서 되살리기 (백업 뒤에 고친 2판은 그대로)',
        hint: '`INSERT INTO black_night_docs SELECT * FROM black_night_backup ON CONFLICT (id) DO NOTHING;` 있는 줄은 건드리지 않아요.',
        check: [
          { sql: 'SELECT count(*) FROM black_night_docs', rows: [[String(FILES.length)]] },
          {
            sql: "SELECT id FROM black_night_docs WHERE body = '2판' ORDER BY id",
            rows: EDITED.map((id) => [String(id)]),
          },
        ],
        solve: [sql('INSERT INTO black_night_docs SELECT * FROM black_night_backup ON CONFLICT (id) DO NOTHING;')],
        note: '통째로 부었다면 어제 고친 계약서 셋이 소리 없이 옛 판이 됐을 거예요. 그건 몇 달 뒤에나 알았겠죠.',
      },
      {
        label: 'REPORT.md: "크기: ", "까닭: ", "막을 방법: " 세 줄 (사람 이름은 쓰지 않아요)',
        hint: `\`echo "크기: ${`계약서 ${GONE.length}개`}, 모두 되살림" > REPORT.md\`, 다음 줄부터는 \`>>\`. 누가가 아니라 어떻게 그럴 수 있었는지를 써요.`,
        check: ['크기: ', '까닭: ', '막을 방법: '].map((contains) => ({ file: 'REPORT.md', contains })),
        solve: [
          sh(`echo "크기: ${`계약서 ${GONE.length}개`}, 모두 되살림" > REPORT.md`),
          sh('echo "까닭: 지울 목록을 미리 보여 주지 않는 스위치" >> REPORT.md'),
          sh('echo "막을 방법: 지우기 전에 몇 개인지 묻고, 백업은 덮어쓰지 않고 쌓기" >> REPORT.md'),
        ],
        note: '이름을 쓰면 다음 사람은 숨겨요. 까닭을 쓰면 다음 사람이 말해 줘요.',
      },
    ],
  }
})

export const hellIncidentSpecs: Dealt[] = [twoFires, badCoupon, wrongMail, badPair, nightDelete]
export const hellIncidentMissions = hellIncidentSpecs.map((s) => blackMission(s))
