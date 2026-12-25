import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/**
 * 경력직 입사 (블랙기업 새 게임은 미들부터) 의 심화 업무: long jobs with no document to follow, six or
 * seven steps each. Same shape and rules as the other black work (index.ts); the checks only look at
 * the end result, and each stays true once the later steps are done.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const q = (rows: string[][]) => rows.map((r) => `(${r.join(', ')})`).join(', ')
const won = (n: number) => String(n)

// ── 문서 없는 Kafka 장애 ──

const kafkaNoDoc = dealt((pick): BlackSpec => {
  const AMOUNT = pick('12,000원', '35,000원', '8,500원', '27,000원')
  const BS = '--bootstrap-server localhost:9092'
  const GROUPS = `kafka-consumer-groups.sh ${BS}`
  const POISON = `{"order":${pick(8120, 6240, 9310, 7450)},"amount":"${AMOUNT}"}`
  const STUCK = { partition: pick(1, 2, 0, 1), offset: pick(4, 6, 3, 5) }
  const SIZES = pick([8, 11, 7], [8, 7, 11], [11, 8, 7], [7, 11, 8])
  /** Where the group stands: read to the end elsewhere (but for one), stuck in one partition. */
  const AT = SIZES.map((_, p) => (p === STUCK.partition ? STUCK.offset : 7))
  const LAG = SIZES.map((n, p) => n - AT[p]!)
  const RECORDS = SIZES.flatMap((n, partition) =>
    Array.from({ length: n }, (_, i) => ({
      key: `o${partition}${i}`,
      value:
        partition === STUCK.partition && i === STUCK.offset
          ? POISON
          : `{"order":${8000 + partition * 100 + i},"amount":${(i + 3) * 1000}}`,
      partition,
    })),
  )
  const RUNBOOK_HEADS = ['증상:', '확인:', '조치:', '연락처:']

  return {
    id: 'black-kafka-nodoc',
    title: '아무도 모르는 정산 큐',
    summary:
      '문서도 담당자도 없는 Kafka 정산이 한 파티션에서 멈췄다. 읽는 토픽을 찾고, 못 읽는 메시지를 격리함으로 옮긴 뒤 한 칸만 건너뛰고, 런북을 남긴다.',
    rank: 'mid',
    skill: 'Kafka',
    chapter: 'event-consumer-lag',
    culture: '장애가 끝나면 런북을 남긴다',
    names: ['black-settle-dlq', 'RUNBOOK.md'],
    order:
      '정산이 어제부터 안 돌아. 만든 사람은 지난달에 나갔고 문서는 없어. 빨리 돌게 해. 메시지 다 지우고 새로 시작하는 건 안 돼. 돈이야.',
    advice:
      '설정 파일이 둘이에요. `run.sh` 가 진짜로 쓰는 쪽부터 봐요. 랙이 한 파티션에만 쌓이면 사람이 모자란 게 아니라 못 읽는 메시지 하나가 막고 있는 거예요. 지우지 말고 옆으로 옮긴 다음 딱 한 칸만 건너뛰어요.',
    done: [
      '정산 숫자 맞네. …런북도 있고. 다음 장애 땐 너를 안 깨워도 되겠네.',
      '문서 없는 걸 문서 있는 걸로 바꿨어요. 여기선 처음 있는 일이에요.',
    ],
    files: {
      ...ANSWERS,
      'memo.txt': '정산은 카프카로 감. 나머진 코드 보면 앎.\n',
      'run.sh': '#!/bin/sh\n# 5분마다\npython3 settle.py --config conf/settle-v2.properties\n',
      'conf/settle.properties': 'topic=black-pay-old\ngroup=black-settle-old\n',
      'conf/settle-v2.properties': 'topic=black-pay\ngroup=black-settle\n',
    },
    setup: [
      { kafka: { topic: 'black-pay-old', partitions: 1, records: [{ key: 'x', value: '{"order":1}' }] } },
      {
        kafka: {
          topic: 'black-pay',
          partitions: 3,
          records: RECORDS,
          groups: [{ id: 'black-settle', offsets: AT }],
        },
      },
    ],
    steps: [
      {
        label: '지금 정산이 읽는 토픽 이름 → answers/topic.txt',
        hint: '`cat run.sh` 로 어느 설정을 쓰는지 보고, 그 파일을 열어요: `cat conf/settle-v2.properties`',
        check: [{ answer: 'black-pay', file: 'answers/topic.txt' }],
        solve: [sh('cat run.sh'), sh('cat conf/settle-v2.properties'), sh('echo black-pay > answers/topic.txt')],
        note: '이름만 보면 settle.properties 같지만, 실제로 도는 건 run.sh 가 가리키는 쪽이에요.',
      },
      {
        label: '가장 밀린 파티션 번호 → answers/partition.txt',
        hint: `그룹의 위치와 랙: \`${GROUPS} --describe --group black-settle\``,
        check: [{ answer: String(STUCK.partition), file: 'answers/partition.txt' }],
        solve: [sh(`${GROUPS} --describe --group black-settle`), sh(`echo ${STUCK.partition} > answers/partition.txt`)],
        note: `${LAG.map((n, p) => `${p}번 ${n}개`).join(', ')}. 한 칸만 멈췄으니 일손이 아니라 메시지 문제예요.`,
      },
      {
        label: '그 파티션이 멈춘 자리의 메시지 (값 그대로) → answers/poison.txt',
        hint: `CURRENT-OFFSET 자리의 한 건만 읽어요: \`kafka-console-consumer.sh ${BS} --topic black-pay --partition ${STUCK.partition} --offset ${STUCK.offset} --max-messages 1\``,
        check: [{ file: 'answers/poison.txt', contains: POISON }],
        solve: [
          sh(
            `kafka-console-consumer.sh ${BS} --topic black-pay --partition ${STUCK.partition} --offset ${STUCK.offset} --max-messages 1 > answers/poison.txt`,
          ),
          sh('cat answers/poison.txt'),
        ],
        note: `amount 가 숫자가 아니라 "${AMOUNT}" 이에요. 정산 코드가 여기서 죽고, 켜지면 또 여기서 죽어요.`,
      },
      {
        label: '격리함 토픽 black-settle-dlq 를 만들고 그 메시지를 넣기',
        hint: `\`kafka-topics.sh ${BS} --create --topic black-settle-dlq --partitions 1\` 다음 \`cat answers/poison.txt | kafka-console-producer.sh ${BS} --topic black-settle-dlq\``,
        check: [{ kafka: { topic: 'black-settle-dlq', contains: POISON } }],
        solve: [
          sh(`kafka-topics.sh ${BS} --create --topic black-settle-dlq --partitions 1`),
          sh(`cat answers/poison.txt | kafka-console-producer.sh ${BS} --topic black-settle-dlq`),
        ],
        note: `건너뛰기 전에 먼저 옮겨요. 순서가 바뀌면 ${AMOUNT}이 사라져요.`,
      },
      {
        label: `그룹 black-settle 을 그 파티션에서만 한 칸 앞으로⟦ (${STUCK.offset + 1})⟧, 다른 파티션은 그대로`,
        hint: `\`${GROUPS} --group black-settle --topic black-pay:${STUCK.partition} --reset-offsets --shift-by 1 --execute\` 로 ⟦${STUCK.partition}번¦그⟧ 파티션만 옮겨요. 먼저 \`--dry-run\` 으로 볼 수도 있어요.`,
        check: [
          {
            kafkaGroup: {
              group: 'black-settle',
              topic: 'black-pay',
              offsets: AT.map((n, p) => (p === STUCK.partition ? n + 1 : n)),
            },
          },
        ],
        solve: [
          sh(
            `${GROUPS} --group black-settle --topic black-pay:${STUCK.partition} --reset-offsets --shift-by 1 --execute`,
          ),
        ],
        note: `--to-latest 로 옮겼다면 뒤에 밀린 ${LAG[STUCK.partition]! - 1}건의 정산이 통째로 빠졌을 거예요.`,
      },
      {
        label: `RUNBOOK.md: "${RUNBOOK_HEADS.join('", "')}" 로 시작하는 네 줄`,
        hint: '`echo "증상: 랙이 한 파티션에만 쌓인다" > RUNBOOK.md` 다음 줄은 `>>`. 다음 사람이 새벽에 읽어요.',
        check: RUNBOOK_HEADS.map((h) => ({ file: 'RUNBOOK.md', contains: `${h} ` })),
        solve: [
          sh('echo "증상: 랙이 한 파티션에만 쌓인다" > RUNBOOK.md'),
          sh('echo "확인: kafka-consumer-groups.sh --describe --group black-settle" >> RUNBOOK.md'),
          sh('echo "조치: 막은 메시지를 black-settle-dlq 로 옮기고 한 칸만 건너뛴다" >> RUNBOOK.md'),
          sh('echo "연락처: 정산 담당 (개발1팀)" >> RUNBOOK.md'),
        ],
        note: '증상 · 확인 · 조치 · 연락처. 네 줄이면 다음 장애는 10분이에요.',
      },
    ],
  }
})

// ── 백업 없는 DB 복구 ──

const noBackup = dealt((pick): BlackSpec => {
  const ACCOUNTS = ['가람', '나래', '다온', '라온', '마루', '바다', '사랑', '아라']
  /** [txn_key, account, delta, day]; the last three were sent twice by a retry. */
  const LEDGER: [string, number, number, number][] = ACCOUNTS.flatMap((_, i): [string, number, number, number][] => [
    [`T${i + 1}1`, i + 1, (i + 2) * pick(10_000, 12_000, 9_000, 14_000), 1],
    [`T${i + 1}2`, i + 1, -(i + 1) * pick(1_500, 1_700, 1_300, 1_100), 2],
    [`T${i + 1}3`, i + 1, ((i * 3) % 5) * 2_000 + 1_000, i % 2 ? 3 : 4],
  ])
  const RETRIED = pick([1, 9, 17], [4, 13, 17], [1, 11, 22], [7, 10, 23]).map((i) => LEDGER[i]!)
  const balance = (id: number) => LEDGER.filter((l) => l[1] === id).reduce((s, l) => s + l[2], 0)
  const closing = (day: number) => LEDGER.filter((l) => l[3] <= day).reduce((s, l) => s + l[2], 0)
  const NO_BACKUP_SQL = `DROP VIEW IF EXISTS black_check, black_rebuilt, black_ledger_clean CASCADE;
DROP TABLE IF EXISTS black_accounts, black_accounts_broken, black_accounts_backup, black_ledger, black_daily_close CASCADE;
CREATE TABLE black_accounts (id INT PRIMARY KEY, name TEXT, balance INT);
INSERT INTO black_accounts VALUES ${q(ACCOUNTS.map((n, i) => [won(i + 1), `'${n}'`, '0']))};
CREATE TABLE black_ledger (id SERIAL PRIMARY KEY, txn_key TEXT, account_id INT, delta INT, day INT);
INSERT INTO black_ledger (txn_key, account_id, delta, day) VALUES ${q([...LEDGER, ...RETRIED].map(([k, a, d, day]) => [`'${k}'`, won(a), won(d), won(day)]))};
CREATE TABLE black_daily_close (day INT PRIMARY KEY, total INT);
INSERT INTO black_daily_close VALUES ${q([1, 2, 3].map((d) => [won(d), won(closing(d))]))};`
  const CLEAN =
    'SELECT DISTINCT ON (txn_key) id, txn_key, account_id, delta, day FROM black_ledger ORDER BY txn_key, id'
  const REBUILT = 'SELECT account_id, SUM(delta) AS balance FROM black_ledger_clean GROUP BY account_id'
  const CHECK_VIEW =
    'SELECT c.day, SUM(l.delta) AS ledger_total, c.total AS closed_total, SUM(l.delta) - c.total AS diff FROM black_daily_close c JOIN black_ledger_clean l ON l.day <= c.day GROUP BY c.day, c.total ORDER BY c.day'
  const RESTORED = ACCOUNTS.map((_, i) => [won(i + 1), won(balance(i + 1))])

  return {
    id: 'black-no-backup',
    title: '백업은 없어요',
    summary:
      'WHERE 없는 UPDATE 로 모든 잔액이 0원이 됐고 백업은 없다. 거래 기록에서 중복을 걷어 내고 잔액을 다시 계산해, 마감 숫자와 맞춘 뒤 되돌린다.',
    rank: 'mid',
    skill: 'SQL',
    chapter: 'sql-cte',
    tool: 'sql',
    culture: '되돌려 본 백업만 백업이라고 부른다',
    names: ['black_accounts_broken', 'black_ledger_clean', 'black_rebuilt', 'black_check', 'black_accounts_backup'],
    order:
      '`black_accounts` 잔액이 전부 0원이야. 누가 그랬는지는 됐고. 백업? 없어. 비용 줄이라고 해서 껐잖아. 고객이 앱 열기 전에 돌려놔.',
    advice:
      '잔액은 없어졌지만 거래 기록 `black_ledger` 는 남아 있어요. 다 더하면 잔액이에요. 그런데 같은 거래가 두 번 들어간 줄이 있어요 (재시도). 바로 덮어쓰지 말고, 재무팀 마감 `black_daily_close` 와 하루씩 맞춰 본 다음에 고쳐요.',
    done: [
      '1원도 안 틀렸네. …백업 끄자고 한 건 나야. 오늘 다시 켜.',
      '숫자를 맞춰 보고 나서 고친 게 제일 좋았어요. 급할수록 그 순서예요.',
    ],
    setup: [{ sql: NO_BACKUP_SQL }],
    steps: [
      {
        label: '지금 상태를 표 black_accounts_broken 으로 먼저 남기기',
        hint: '고치다 더 망가질 수 있어요: `CREATE TABLE black_accounts_broken AS SELECT * FROM black_accounts;`',
        check: [
          { sql: 'SELECT COUNT(*), SUM(balance) FROM black_accounts_broken', rows: [[won(ACCOUNTS.length), '0']] },
        ],
        solve: [
          sql('SELECT * FROM black_accounts;'),
          sql('CREATE TABLE black_accounts_broken AS SELECT * FROM black_accounts;'),
        ],
        note: '망가진 상태도 증거예요. 되돌리다 잘못되면 여기로 다시 와요.',
      },
      {
        label: '뷰 black_ledger_clean: 같은 txn_key 는 한 줄만 (id 가 작은 줄), 열은 black_ledger 그대로',
        hint: `\`SELECT txn_key, COUNT(*) FROM black_ledger GROUP BY txn_key HAVING COUNT(*) > 1;\` 로 중복을 보고, \`CREATE VIEW black_ledger_clean AS ${CLEAN};\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT id, txn_key, account_id, delta, day FROM black_ledger_clean ORDER BY id',
              expected:
                'SELECT id, txn_key, account_id, delta, day FROM black_ledger l WHERE id = (SELECT MIN(id) FROM black_ledger m WHERE m.txn_key = l.txn_key) ORDER BY id',
            },
          },
        ],
        solve: [
          sql('SELECT txn_key, COUNT(*) FROM black_ledger GROUP BY txn_key HAVING COUNT(*) > 1;'),
          sql(`CREATE VIEW black_ledger_clean AS ${CLEAN};`),
        ],
        note: '세 건이 두 번 들어 있었어요. DISTINCT ON 은 묶음마다 첫 줄만 남겨요 (ROW_NUMBER 로 해도 돼요).',
      },
      {
        label: '뷰 black_rebuilt(account_id, balance): 계좌마다 다시 계산한 잔액',
        hint: `\`CREATE VIEW black_rebuilt AS ${REBUILT};\``,
        check: [{ sql: 'SELECT account_id, balance FROM black_rebuilt ORDER BY account_id', rows: RESTORED }],
        solve: [sql(`CREATE VIEW black_rebuilt AS ${REBUILT};`)],
        note: '잔액은 거래의 합이에요. 그래서 거래 기록만 있으면 언제든 다시 만들 수 있어요.',
      },
      {
        label: '뷰 black_check(day, ledger_total, closed_total, diff): 마감일마다 그날까지의 합과 마감 총액의 차이',
        hint: `그날까지 (\`l.day <= c.day\`) 의 거래를 더해 비교해요: \`CREATE VIEW black_check AS ${CHECK_VIEW};\` diff 가 모두 0 이어야 해요.`,
        check: [
          {
            sql: 'SELECT day, ledger_total, closed_total, diff FROM black_check ORDER BY day',
            rows: [1, 2, 3].map((d) => [won(d), won(closing(d)), won(closing(d)), '0']),
          },
        ],
        solve: [sql(`CREATE VIEW black_check AS ${CHECK_VIEW};`), sql('SELECT * FROM black_check;')],
        note: '중복을 안 걷어 냈다면 2일과 3일에 차이가 났을 거예요. 다른 팀 숫자와 맞춰 보는 게 진짜 확인이에요.',
      },
      {
        label: 'black_accounts 의 잔액 되돌리기',
        hint: '`UPDATE black_accounts a SET balance = r.balance FROM black_rebuilt r WHERE r.account_id = a.id;`',
        check: [{ sql: 'SELECT id, balance FROM black_accounts ORDER BY id', rows: RESTORED }],
        solve: [
          sql('UPDATE black_accounts a SET balance = r.balance FROM black_rebuilt r WHERE r.account_id = a.id;'),
          sql('SELECT * FROM black_accounts ORDER BY id;'),
        ],
        note: '한 계좌에 한 줄씩만 짝지어지니 어느 값이 들어갈지 헷갈릴 일이 없어요.',
      },
      {
        label: 'black_ledger 에서 중복 줄을 지우고 txn_key 에 UNIQUE 걸기',
        hint: '`DELETE FROM black_ledger WHERE id NOT IN (SELECT id FROM black_ledger_clean);` 다음 `ALTER TABLE black_ledger ADD UNIQUE (txn_key);`',
        check: [
          {
            sql: 'SELECT COUNT(*) AS n, COUNT(DISTINCT txn_key) AS keys FROM black_ledger',
            rows: [[won(LEDGER.length), won(LEDGER.length)]],
          },
          {
            sql: "SELECT COUNT(*) > 0 FROM pg_index WHERE indrelid = 'black_ledger'::regclass AND indisunique AND indpred IS NULL AND pg_get_indexdef(indexrelid) LIKE '%(txn_key)'",
            rows: [['true']],
          },
        ],
        solve: [
          sql('DELETE FROM black_ledger WHERE id NOT IN (SELECT id FROM black_ledger_clean);'),
          sql('ALTER TABLE black_ledger ADD UNIQUE (txn_key);'),
        ],
        note: '이제 재시도로 같은 거래가 또 와도 표가 막아 줘요.',
      },
      {
        label: '표 black_accounts_backup: 되돌린 black_accounts 그대로',
        hint: '`CREATE TABLE black_accounts_backup AS SELECT * FROM black_accounts;`',
        check: [{ sql: 'SELECT id, balance FROM black_accounts_backup ORDER BY id', rows: RESTORED }],
        solve: [sql('CREATE TABLE black_accounts_backup AS SELECT * FROM black_accounts;')],
        note: '이 회사의 첫 백업이에요. 다음엔 자동으로, 그리고 가끔 되돌려 보기까지.',
      },
    ],
  }
})

// ── 비워진 설정과 남은 키 ──

const emptiedConfig = dealt((pick): BlackSpec => {
  const KEY = pick('DV-KEY-2291', 'DV-KEY-7043', 'DV-KEY-5518', 'DV-KEY-8362')
  const CONF = 'host = pay.internal\nretry = 3\n'
  const CONF_KEY = `${CONF}api_key = ${KEY}\n`
  const CONF_ENV = `${CONF}api_key = \${PAY_API_KEY}\n`
  const EMPTIED = pick(
    'chore: 안 쓰는 설정 정리',
    'chore: 옛 설정 정리',
    'refactor: 설정 파일 정리',
    'chore: 빈 설정 정리',
  )
  const LEAKED = pick('feat: 결제사 연동', 'feat: 카드 결제', 'feat: 결제 창 열기', 'feat: 새 결제사')
  const FIX = 'fix/pay-conf'
  const REPORT = [`폐기: ${KEY}`, '원인: 키를 설정 파일에 적어 커밋함', '재발 방지: 키는 환경 변수, .env 는 무시 목록']

  return {
    id: 'black-emptied-config',
    title: '퇴사자가 비우고 간 설정',
    summary:
      '퇴사 전날 비워진 결제 설정을 기록에서 되살린다. 그 안에 박혀 있던 키는 되살리지 않고 환경 변수로 바꿔, 브랜치에서 고쳐 머지하고 사고 기록을 남긴다.',
    rank: 'mid',
    skill: 'Git',
    chapter: 'collab-secret',
    culture: '비밀 값은 코드가 아니라 환경에 둔다',
    names: [FIX, 'INCIDENT.md', 'v1.4.1'],
    order:
      '결제가 안 돼. `conf/pay.conf` 가 텅 비었대. 어제 나간 사람이 지웠겠지. 예전 걸로 그냥 돌려놔. 5분이면 되지?',
    advice:
      '그냥 되돌리면 5분이에요. 그런데 예전 파일 안에 뭐가 들었는지 먼저 봐요. `git log -S 글자` 는 그 글자가 들어오고 나간 커밋만 찾아 줘요. 키가 있었다면 되살리지 말고 자리만 남겨요. 이미 기록에 있으니 폐기도 해야 하고요.',
    done: [
      '결제 돌아왔고… 키는 결제사에 폐기 요청 넣었어. 저장소에 그런 게 있는 줄은 몰랐네.',
      '"5분" 에서 멈췄으면 그 키가 또 올라갔을 거예요. 잘 봤어요.',
    ],
    files: ANSWERS,
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 정산 배치', files: { 'src/settle.py': 'print("settle")\n', 'conf/pay.conf': CONF } },
            { message: LEAKED, files: { 'conf/pay.conf': CONF_KEY, 'src/pay.py': 'print("pay")\n' } },
            { message: 'feat: 정산 리포트', files: { 'src/report.py': 'print("report")\n' } },
            { message: EMPTIED, files: { 'conf/pay.conf': '# 나중에\n' } },
            { message: 'feat: 결제 알림', files: { 'src/notify.py': 'print("notify")\n' } },
          ],
          tags: { 'v1.4.0': 2 },
        },
      },
    ],
    steps: [
      {
        label: 'conf/pay.conf 를 비운 커밋의 메시지 → answers/emptied.txt',
        hint: '그 파일을 건드린 커밋만: `git log --oneline -- conf/pay.conf`. 하나씩 `git show <해시>` 로 확인해요.',
        check: [{ answer: EMPTIED, file: 'answers/emptied.txt' }],
        solve: [sh('git log --oneline -- conf/pay.conf'), sh(`echo "${EMPTIED}" > answers/emptied.txt`)],
        note: `"${EMPTIED.split(': ')[1]}" 라고 했지만 결제가 쓰고 있었어요.`,
      },
      {
        label: 'api_key 가 처음 들어온 커밋의 메시지 → answers/leaked.txt',
        hint: '`git log -S api_key --oneline` 은 그 글자가 늘거나 준 커밋만 보여 줘요. 맨 아래가 가장 먼저예요.',
        check: [{ answer: LEAKED, file: 'answers/leaked.txt' }],
        solve: [sh('git log -S api_key --oneline'), sh(`echo "${LEAKED}" > answers/leaked.txt`)],
        note: `${KEY} 가 그때부터 기록에 있었어요. 파일을 비워도 기록에는 남아요.`,
      },
      {
        label: `${FIX} 브랜치에서 conf/pay.conf 되살려 커밋: host · retry 는 그대로, 키는 "api_key = \${PAY_API_KEY}"`,
        hint: `\`git switch -c ${FIX}\` → \`git show HEAD~2:conf/pay.conf\` 로 예전 내용을 보고 → \`git show HEAD~2:conf/pay.conf > conf/pay.conf\` → 에디터로 키 값만 \`\${PAY_API_KEY}\` 로 바꿔 커밋해요.`,
        check: [{ git: { ref: FIX, file: 'conf/pay.conf', equals: CONF_ENV } }],
        solve: [
          sh(`git switch -c ${FIX}`),
          sh('git show HEAD~2:conf/pay.conf > conf/pay.conf'),
          sh(`sed -i 's/${KEY}/\${PAY_API_KEY}/' conf/pay.conf`),
          sh('cat conf/pay.conf'),
          sh('git add conf/pay.conf'),
          sh('git commit -m "fix: 결제 설정 되살리고 키는 환경 변수로"'),
        ],
        note: '필요한 줄은 되살리고, 키 자리에는 이름만 남겼어요.',
      },
      {
        label: '같은 브랜치에 .env.example ("PAY_API_KEY=") 과 .gitignore (".env") 커밋',
        hint: '`echo "PAY_API_KEY=" > .env.example` · `echo ".env" > .gitignore` → `git add .env.example .gitignore` → 커밋',
        check: [
          { git: { ref: FIX, file: '.env.example', equals: 'PAY_API_KEY=\n' } },
          { git: { ref: FIX, file: '.gitignore', equals: '.env\n' } },
        ],
        solve: [
          sh('echo "PAY_API_KEY=" > .env.example'),
          sh('echo ".env" > .gitignore'),
          sh('git add .env.example .gitignore'),
          sh('git commit -m "chore: 환경 변수 견본과 무시 목록"'),
        ],
        note: '다음 사람은 무슨 값이 필요한지 알고, 진짜 값은 실수로도 안 올라가요.',
      },
      {
        label: 'main 에 머지',
        hint: `\`git switch main\` → \`git merge ${FIX}\``,
        check: [
          { git: { ref: 'main', file: 'conf/pay.conf', equals: CONF_ENV } },
          { git: { ref: 'main', file: '.gitignore', equals: '.env\n' } },
          { gitRef: { ref: 'main', contains: 'feat: 결제 알림' } },
        ],
        solve: [sh('git switch main'), sh(`git merge ${FIX}`)],
        note: '뒤에 들어온 결제 알림 커밋도 그대로 살아 있어요.',
      },
      {
        label: `INCIDENT.md 세 줄을 main 에 커밋: "폐기: ⟦${KEY}¦<새어 나간 키>⟧", "${REPORT.slice(1).join('", "')}"`,
        hint: `\`echo "${REPORT[0]}" > INCIDENT.md\`, 다음 줄은 \`>>\`, 그다음 \`git add INCIDENT.md\` 와 커밋`,
        check: [{ git: { ref: 'main', file: 'INCIDENT.md', equals: REPORT.join('\n') + '\n' } }],
        solve: [
          ...REPORT.map((l, i) => sh(`echo "${l}" ${i ? '>>' : '>'} INCIDENT.md`)),
          sh('git add INCIDENT.md'),
          sh('git commit -m "docs: 결제 키 노출 기록"'),
        ],
        note: '올라간 키는 이미 새어 나간 키예요. 지우는 것보다 폐기가 먼저예요.',
      },
      {
        label: 'main 의 마지막 커밋에 v1.4.1 태그',
        hint: '`git tag v1.4.1`',
        check: [
          { gitRef: { ref: 'v1.4.1', contains: 'docs: ' } },
          { git: { ref: 'v1.4.1', file: 'INCIDENT.md', equals: REPORT.join('\n') + '\n' } },
        ],
        solve: [sh('git tag v1.4.1')],
        note: '문제가 있던 v1.4.0 과 고친 v1.4.1 이 이름으로 나뉘어요.',
      },
    ],
  }
})

// ── 두 번 나간 결제 ──

const doubleCharge = dealt((pick): BlackSpec => {
  const FIRST = pick(1000, 3200, 5400, 7600)
  const TIMES = pick(1, 1.5, 2, 2.5)
  /** [id, order_id, amount, status] */
  const PAYMENTS = (
    [
      [1, 1001, 12_000, 'paid'],
      [2, 1002, 8_000, 'paid'],
      [3, 1003, 25_000, 'paid'],
      [4, 1003, 25_000, 'paid'],
      [5, 1004, 9_000, 'failed'],
      [6, 1004, 9_000, 'paid'],
      [7, 1005, 31_000, 'paid'],
      [8, 1005, 31_000, 'refunded'],
      [9, 1006, 14_000, 'paid'],
      [10, 1006, 14_000, 'paid'],
      [11, 1006, 14_000, 'paid'],
      [12, pick(1007, 1007, 1002, 1007), pick(6_000, 6_000, 8_000, 6_000), 'paid'],
      [13, 1008, 40_000, 'paid'],
      [14, 1008, 40_000, pick('paid', 'failed', 'paid', 'failed')],
    ] as [number, number, number, string][]
  ).map(([id, order, amount, status]) => [id, FIRST + order - 1000, amount * TIMES, status] as const)
  const paid = PAYMENTS.filter((p) => p[3] === 'paid')
  const EXTRA = paid.filter((p) => paid.some((o) => o[1] === p[1] && o[0] < p[0]))
  const DOUBLED = [...new Set(EXTRA.map((p) => p[1]))]
    .sort((a, b) => a - b)
    .map((o) => {
      const extra = EXTRA.filter((p) => p[1] === o)
      return [won(o), won(extra.length + 1), won(extra.reduce((s, p) => s + p[2], 0))]
    })
  const CHARGE_SQL = `DROP VIEW IF EXISTS black_refund_report CASCADE;
DROP TABLE IF EXISTS black_payments, black_doubled, black_refund_queue CASCADE;
CREATE TABLE black_payments (id SERIAL PRIMARY KEY, order_id INT, amount INT, status TEXT);
INSERT INTO black_payments (order_id, amount, status) VALUES ${q(PAYMENTS.map(([, o, a, s]) => [won(o), won(a), `'${s}'`]))};`
  const DOUBLED_SQL =
    "SELECT order_id, COUNT(*) AS paid_count, SUM(amount) - MIN(amount) AS extra FROM black_payments WHERE status = 'paid' GROUP BY order_id HAVING COUNT(*) > 1"
  const QUEUE_SQL =
    "SELECT id AS payment_id, order_id, amount FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY id) AS n FROM black_payments WHERE status = 'paid') t WHERE n > 1"
  const RETRY_SQL =
    "INSERT INTO black_payments (order_id, amount, status) VALUES (2001, 9900, 'paid') ON CONFLICT (order_id) WHERE status = 'paid' DO NOTHING;"

  return {
    id: 'black-double-charge',
    title: '두 번 나간 결제',
    summary:
      '재시도 때문에 두 번 결제된 주문을 가려 환불 목록을 만들고⟦, 부분 유니크 인덱스로 같은 주문이 다시 결제되지 않게 막는다.¦, 다시는 일어나지 않게 막는다.⟧',
    rank: 'senior',
    skill: 'SQL',
    chapter: 'sql-window',
    tool: 'sql',
    culture: '더 받은 돈은 물어보기 전에 돌려준다',
    names: ['black_doubled', 'black_refund_queue', 'black_refund_report'],
    order: '카드가 두 번 긁혔다는 문의가 세 건 왔어. 그 세 명만 환불해 주고 조용히 끝내. 나머지는 말 안 하면 모르잖아.',
    advice:
      '문의한 사람만 피해자가 아니에요. 표에서 전부 세어 봐요. 실패한 결제와 이미 환불된 결제는 빼고요. 그리고 막는 장치가 없으면 내일 또 나와요. `UNIQUE` 는 조건을 붙여 일부 줄에만 걸 수 있어요.',
    done: [
      `${DOUBLED.length}건 전부 환불 보냈어. 사과 문자도. …생각보다 문의가 줄었네.`,
      '숨기지 않은 게 제일 싼 방법이었어요. 이제 같은 주문은 두 번 못 긁혀요.',
    ],
    setup: [{ sql: CHARGE_SQL }],
    steps: [
      {
        label: "표 black_doubled(order_id, paid_count, extra): status 가 'paid' 인 줄이 둘 이상인 주문, 더 받은 금액",
        hint: `\`CREATE TABLE black_doubled AS ${DOUBLED_SQL};\` 한 번 값만 빼면 더 받은 금액이에요.`,
        check: [{ sql: 'SELECT order_id, paid_count, extra FROM black_doubled ORDER BY order_id', rows: DOUBLED }],
        solve: [
          sql('SELECT * FROM black_payments ORDER BY order_id, id;'),
          sql(`CREATE TABLE black_doubled AS ${DOUBLED_SQL};`),
        ],
        note: `${FIRST + 4} 번은 실패 뒤 성공, ${FIRST + 5} 번은 이미 환불이라 빠져요. 조건 하나가 남의 돈을 가려요.`,
      },
      {
        label: '표 black_refund_queue(payment_id, order_id, amount): 주문마다 첫 결제만 빼고 나머지',
        hint: `주문마다 번호를 매겨 2번부터: \`CREATE TABLE black_refund_queue AS ${QUEUE_SQL};\``,
        check: [
          {
            sql: 'SELECT payment_id, order_id, amount FROM black_refund_queue ORDER BY payment_id',
            rows: EXTRA.map((p) => [won(p[0]), won(p[1]), won(p[2])]),
          },
        ],
        solve: [sql(`CREATE TABLE black_refund_queue AS ${QUEUE_SQL};`)],
        note: `세 번 긁힌 ${FIRST + 6} 번은 두 줄이 환불이에요. ROW_NUMBER 는 줄을 없애지 않고 번호만 매겨요.`,
      },
      {
        label: "그 결제들의 status 를 'refund_pending' 으로",
        hint: "`UPDATE black_payments SET status = 'refund_pending' WHERE id IN (SELECT payment_id FROM black_refund_queue);`",
        check: [
          {
            sql: "SELECT id FROM black_payments WHERE status = 'refund_pending' ORDER BY id",
            rows: EXTRA.map((p) => [won(p[0])]),
          },
        ],
        solve: [
          sql(
            "UPDATE black_payments SET status = 'refund_pending' WHERE id IN (SELECT payment_id FROM black_refund_queue);",
          ),
        ],
        note: '상태를 바꿔 두면 환불을 두 번 하는 사고도 막아요.',
      },
      {
        label:
          "한 주문에 'paid' 는 하나만: ⟦black_payments(order_id) 에 부분 유니크 인덱스¦black_payments 가 스스로 막게⟧",
        hint: "`CREATE UNIQUE INDEX black_one_paid ON black_payments (order_id) WHERE status = 'paid';`",
        check: [
          {
            sql: "SELECT COUNT(*) > 0 FROM pg_index WHERE indrelid = 'black_payments'::regclass AND indisunique AND pg_get_indexdef(indexrelid) LIKE '%(order_id) WHERE%paid%'",
            rows: [['true']],
          },
        ],
        solve: [sql("CREATE UNIQUE INDEX black_one_paid ON black_payments (order_id) WHERE status = 'paid';")],
        note: '실패나 환불은 여러 줄이어도 되고, 성공은 하나뿐이에요. 환불 상태로 먼저 바꾸지 않았다면 인덱스가 안 만들어져요.',
      },
      {
        label: '새 주문 2001 (9,900원, paid) 을 재시도해도 한 줄만 남게 넣기',
        hint: `같은 문장을 두 번 실행해 봐요: \`${RETRY_SQL}\``,
        check: [{ sql: 'SELECT amount, status FROM black_payments WHERE order_id = 2001', rows: [['9900', 'paid']] }],
        solve: [sql(RETRY_SQL), sql(RETRY_SQL)],
        note: '두 번 실행했는데 한 줄. 응답이 늦어 다시 보내도 결제는 한 번이에요. 이걸 멱등이라고 해요.',
      },
      {
        label: '뷰 black_refund_report(orders, payments, total): 환불할 주문 수 · 결제 수 · 총액',
        hint: '`CREATE VIEW black_refund_report AS SELECT COUNT(DISTINCT order_id) AS orders, COUNT(*) AS payments, SUM(amount) AS total FROM black_refund_queue;`',
        check: [
          {
            sql: 'SELECT orders, payments, total FROM black_refund_report',
            rows: [[won(DOUBLED.length), won(EXTRA.length), won(EXTRA.reduce((s, p) => s + p[2], 0))]],
          },
        ],
        solve: [
          sql(
            'CREATE VIEW black_refund_report AS SELECT COUNT(DISTINCT order_id) AS orders, COUNT(*) AS payments, SUM(amount) AS total FROM black_refund_queue;',
          ),
          sql('SELECT * FROM black_refund_report;'),
        ],
        note: '보고는 숫자 세 개면 돼요. 몇 명에게, 몇 건, 얼마.',
      },
    ],
  }
})

// ── 주인 없는 Redis ──

const redisNoOwner = dealt((pick): BlackSpec => {
  const NEW_OWNER = pick('batch-08', 'batch-13', 'batch-22', 'batch-05')
  const SESSIONS = [1, 2, 3, 4, 5, 6].map((n) => ({
    key: `black:session:${n}`,
    forever: pick([2, 4, 6], [1, 3, 4, 6], [3, 5], [1, 2, 5, 6]).includes(n),
  }))
  const FOREVER = SESSIONS.filter((s) => s.forever)
  const EXPORT = pick('black:tmp:export-2025', 'black:tmp:report-2025', 'black:tmp:dump-2025', 'black:tmp:backup-2025')
  const LOCK = 'black:lock:settle'
  const LOCK_OWNER = pick('batch-07', 'batch-12', 'batch-21', 'batch-04')
  const RULES = ['세션: 30분', '임시 파일: 1시간', '잠금: 10분, 꼭 수명과 함께']

  return {
    id: 'black-redis-no-owner',
    title: '주인 없는 Redis',
    summary:
      '메모리가 차서 로그인이 막힌 Redis 를 정리한다. ⟦가장 큰 키를 찾아 치우고, 영원히 남는 세션에 수명을 붙이고, 죽은 서버가 쥔 잠금을 풀어 수명 있는 잠금으로 바꾼다.¦무엇이 자리를 먹는지, 정산은 왜 같이 멈췄는지 찾는다.⟧',
    rank: 'senior',
    skill: 'Redis',
    chapter: 'redis-memory',
    culture: '임시로 만든 것에는 끝나는 때를 정한다',
    names: ['RULES.md'],
    order:
      '로그인이 안 된대. Redis 메모리가 꽉 찼다나. `FLUSHALL` 하면 되는 거 아니야? 30초면 끝나잖아. 우리 키는 `black:` 로 시작해.',
    advice:
      'FLUSHALL 은 지금 로그인한 사람까지 전부 내보내고, 다른 팀 키도 지워요. 누가 많이 먹는지부터 봐요. 대개 한 번 쓰고 잊은 큰 키와 수명 없는 키예요. `TTL` 이 -1 이면 영원히 남아요.',
    done: [
      '로그인 되네. 아무도 안 튕겼고. …FLUSHALL 은 없던 말로 해.',
      '서버를 더 사지 않고 끝냈어요. 규칙 세 줄이 메모리보다 싸요.',
    ],
    files: ANSWERS,
    setup: [
      {
        redis: [
          ...SESSIONS.map((s) => ['SET', s.key, `user-${s.key.at(-1)}`, ...(s.forever ? [] : ['EX', '86400'])]),
          ['SET', 'black:cache:home', '{"banner":"봄 할인"}', 'EX', '86400'],
          ['SET', EXPORT, 'row,'.repeat(800)],
          ['SET', LOCK, LOCK_OWNER],
        ],
      },
    ],
    steps: [
      {
        label: 'black: 키 가운데 메모리를 가장 많이 쓰는 키 → answers/biggest.txt',
        hint: `\`redis-cli KEYS 'black:*'\` 로 목록을 보고, 수상한 키를 \`redis-cli MEMORY USAGE <키>\` 로 재요.`,
        check: [{ answer: EXPORT, file: 'answers/biggest.txt' }],
        solve: [
          sh("redis-cli KEYS 'black:*'"),
          sh(`redis-cli MEMORY USAGE ${EXPORT}`),
          sh(`echo ${EXPORT} > answers/biggest.txt`),
        ],
        note: '작년에 한 번 내보내고 잊은 파일이에요. 이름에 tmp 가 있는데 1년을 살았어요.',
      },
      {
        label: '영원히 남는 (TTL -1) 세션 수 → answers/forever.txt',
        hint: '`redis-cli TTL black:session:1` 처럼 여섯 개를 하나씩 봐요. -1 인 것만 세요.',
        check: [{ answer: String(FOREVER.length), file: 'answers/forever.txt' }],
        solve: [
          ...SESSIONS.map((s) => sh(`redis-cli TTL ${s.key}`)),
          sh(`echo ${FOREVER.length} > answers/forever.txt`),
        ],
        note: `여섯 가운데 ${FOREVER.length}개가 영원히 남아요. 로그인할 때마다 조금씩 쌓인 거예요.`,
      },
      {
        label: '그 세션들에만 30분 (1800초) 수명 붙이기, 지우지 않기',
        hint: `\`redis-cli EXPIRE ${FOREVER[0]!.key} 1800\` 을 TTL 이 -1 이던 키마다. 다른 세션의 수명은 그대로 둬요.`,
        check: FOREVER.map((s) => ({ redis: { key: s.key, exists: true, ttlMax: 1800 } })),
        solve: FOREVER.map((s) => sh(`redis-cli EXPIRE ${s.key} 1800`)),
        note: '지우면 그 사람은 바로 로그아웃돼요. 수명을 붙이면 안 쓰는 사람만 조용히 빠져요.',
      },
      {
        label: '가장 큰 키 치우기 (서버를 멈추지 않는 방법으로)',
        hint: `\`redis-cli UNLINK ${EXPORT}\` 는 이름만 바로 떼고 메모리는 뒤에서 비워요. 큰 키에 DEL 을 쓰면 그동안 모두 기다려요.`,
        check: [{ redis: { key: EXPORT, exists: false } }],
        solve: [sh(`redis-cli UNLINK ${EXPORT}`)],
        note: 'Redis 는 한 번에 하나씩 일해요. 큰 걸 지우는 동안 로그인도 기다려요.',
      },
      {
        label: `정산을 막고 있는 잠금 ${LOCK} 의 주인 → answers/owner.txt`,
        hint: `\`redis-cli GET ${LOCK}\` 와 \`redis-cli TTL ${LOCK}\``,
        check: [{ answer: LOCK_OWNER, file: 'answers/owner.txt' }],
        solve: [sh(`redis-cli GET ${LOCK}`), sh(`redis-cli TTL ${LOCK}`), sh(`echo ${LOCK_OWNER} > answers/owner.txt`)],
        note: '지난달에 없앤 서버예요. 수명 없는 잠금은 주인이 죽으면 아무도 못 풀어요.',
      },
      {
        label: `그 잠금을 풀고, 값 ${NEW_OWNER} 로 다시 잡기: ⟦없을 때만, 10분 (600초) 수명과 함께¦다른 배치와 겹쳐 잡지 않고, 주인이 죽어도 10분 (600초) 뒤엔 풀리게⟧`,
        hint: `\`redis-cli DEL ${LOCK}\` 다음 \`redis-cli SET ${LOCK} ${NEW_OWNER} NX EX 600\`. NX 는 없을 때만이에요.`,
        check: [{ redis: { key: LOCK, value: NEW_OWNER, ttlMax: 600 } }],
        solve: [sh(`redis-cli DEL ${LOCK}`), sh(`redis-cli SET ${LOCK} ${NEW_OWNER} NX EX 600`)],
        note: '잡기와 수명을 한 명령으로. 둘로 나누면 그 사이에 죽었을 때 또 영원한 잠금이 돼요.',
      },
      {
        label: `RULES.md 세 줄⟦: "${RULES.join('", "')}"¦ ("이름: 수명" 모양). "세션: " 과 "잠금: " 은 앞에서 붙인 수명 (분) 그대로, "임시 파일: " 은 1시간. 잠금 줄 끝에는 ", 꼭 수명과 함께"⟧`,
        hint: `\`echo "${RULES[0]}" > RULES.md\` 다음 줄은 \`>>\``,
        check: [{ lines: { file: 'RULES.md', equals: RULES } }],
        solve: RULES.map((l, i) => sh(`echo "${l}" ${i ? '>>' : '>'} RULES.md`)),
        note: '누가 만들든 끝나는 때가 있으면, 메모리는 스스로 비워져요.',
      },
    ],
  }
})

// ── 모양이 제각각인 주문 ──

const mongoMixed = dealt((pick): BlackSpec => {
  const FIRST = pick(500, 820, 1300, 2600)
  /** Every so many orders came from the old app, and what each order is worth. */
  const EVERY = pick(6, 5, 4, 8)
  const UNIT = pick(1000, 1200, 900, 1500)
  const ORDERS = Array.from({ length: 30 }, (_, i) => ({
    no: FIRST + i,
    userId: (i % 5) + 1,
    day: `2026-03-0${(i % 3) + 1}`,
    // The old app sent the price as text.
    total: i % EVERY === 0 ? String((i + 1) * UNIT) : (i + 1) * UNIT,
  }))
  const TEXT_TOTALS = ORDERS.filter((o) => typeof o.total === 'string').length
  /** Two orders saved twice (the same app retried). */
  const TWICE = [FIRST + 7, FIRST + 19]
  const ORDER_DOCS = [...ORDERS, ...ORDERS.filter((o) => TWICE.includes(o.no)).map((o) => ({ ...o, retry: true }))]
  const SALES = ['2026-03-01', '2026-03-02', '2026-03-03'].map((day) => ({
    day,
    total: ORDERS.filter((o) => o.day === day).reduce((s, o) => s + Number(o.total), 0),
  }))
  const mongo = (js: string) => sh(`mongosh black --quiet --eval '${js}'`)
  const M_COUNT = 'db.orders.countDocuments({total: {$type: "string"}})'
  const M_FIX = 'db.orders.updateMany({total: {$type: "string"}}, [{$set: {total: {$toInt: "$total"}}}])'
  const M_DELETE = 'db.orders.deleteMany({retry: true})'
  const M_UNIQUE = 'db.orders.createIndex({no: 1}, {unique: true})'
  const M_INDEX = 'db.orders.createIndex({userId: 1, day: -1})'
  const M_SALES = 'db.orders.aggregate([{$group: {_id: "$day", total: {$sum: "$total"}}}, {$merge: {into: "sales"}}])'

  return {
    id: 'black-mongo-mixed',
    title: '모양이 제각각인 주문',
    summary:
      '⟦글자로 저장된 금액 때문에 매출이 적게 나온다. 얼마나 섞였는지 세고, 숫자로 고치고, 두 번 저장된 주문을 지운 뒤 유니크 인덱스로 막고 매출을 다시 만든다.¦매출이 진짜보다 적게 나온다. 주문을 바로잡고, 다시는 섞이지 않게 하고, 매출을 다시 만든다.⟧',
    rank: 'senior',
    skill: 'MongoDB',
    chapter: 'mongo-migration',
    culture: '숫자가 이상하면 보고서가 아니라 데이터를 고친다',
    names: ['orders', 'sales'],
    order:
      '3월 매출이 재무팀 숫자보다 적어. 보고서 숫자를 그냥 재무팀 걸로 바꿔 놔. 내일 투자자 미팅이야. 데이터는 `black` DB 의 `orders` 야.',
    advice:
      '`$sum` 은 숫자가 아닌 값을 조용히 0 으로 쳐요. 금액이 글자로 들어온 문서가 있을 거예요. 고치기 전에 몇 개인지 먼저 세고, 두 번 저장된 주문도 같이 봐요. 숫자를 맞춰 적는 건 고치는 게 아니에요.',
    done: [
      '재무팀 숫자랑 똑같네. 손으로 안 고치고도. …투자자가 근거를 묻던데, 바로 보여 줬어.',
      '숫자를 바꾸는 대신 데이터를 고쳤어요. 이제 다음 달 숫자도 믿을 수 있어요.',
    ],
    files: ANSWERS,
    setup: [{ mongo: { coll: 'orders', docs: ORDER_DOCS } }],
    steps: [
      {
        label: 'total 이 글자 (string) 인 주문 수 → answers/strings.txt',
        hint: `\`mongosh black --quiet --eval '${M_COUNT}'\``,
        check: [{ answer: String(TEXT_TOTALS), file: 'answers/strings.txt' }],
        solve: [mongo('db.orders.findOne()'), sh(`mongosh black --quiet --eval '${M_COUNT}' > answers/strings.txt`)],
        note: `${TEXT_TOTALS}건. 옛 앱에서 온 주문이에요. 합계에서 조용히 빠지고 있었어요.`,
      },
      {
        label: '그 주문들의 total 을 숫자로 (값은 그대로)',
        hint: `\`mongosh black --eval '${M_FIX}'\` 처럼 대괄호로 감싸면 문서 자기 값을 써서 고칠 수 있어요.`,
        check: [
          { mongo: { coll: 'orders', filter: { total: { $type: 'string' } }, count: 0 } },
          { mongo: { coll: 'orders', filter: { no: FIRST + 2 * EVERY, total: (2 * EVERY + 1) * UNIT }, count: 1 } },
          { mongo: { coll: 'orders', filter: { no: FIRST, total: UNIT }, count: 1 } },
        ],
        solve: [mongo(M_FIX)],
        note: '읽는 쪽에서 매번 바꾸는 것보다, 한 번 고쳐 두는 게 싸요.',
      },
      {
        label: '두 번 저장된 주문 지우기 (주문 번호마다 한 건)',
        hint: `\`mongosh black --quiet --eval 'db.orders.aggregate([{$group: {_id: "$no", n: {$sum: 1}}}, {$match: {n: {$gt: 1}}}]).toArray()'\` 로 찾고, 재시도로 들어온 쪽 (\`retry: true\`) 을 지워요: \`mongosh black --eval '${M_DELETE}'\``,
        check: [
          { mongo: { coll: 'orders', filter: {}, count: ORDERS.length } },
          ...TWICE.map((no) => ({ mongo: { coll: 'orders', filter: { no }, count: 1 } })),
        ],
        solve: [
          mongo('db.orders.aggregate([{$group: {_id: "$no", n: {$sum: 1}}}, {$match: {n: {$gt: 1}}}]).toArray()'),
          mongo(M_DELETE),
        ],
        note: '글자를 고치기만 했다면 이번엔 매출이 더 많게 나왔을 거예요.',
      },
      {
        label: '⟦no 에 유니크 인덱스¦같은 주문 번호 (no) 가 다시는 두 번 못 들어가게⟧',
        hint: `\`mongosh black --eval '${M_UNIQUE}'\``,
        check: [{ mongoIndex: { coll: 'orders', fields: ['no'], unique: true } }],
        solve: [mongo(M_UNIQUE)],
        note: '중복이 남아 있으면 안 만들어져요. 만들어졌다는 게 곧 확인이에요.',
      },
      {
        label:
          '⟦한 회원의 최근 주문 조회용 인덱스 (userId, day 는 최신순)¦한 회원 (userId) 의 주문을 최근 날 (day) 부터 보는 조회가 모든 주문을 읽는다. 읽을 만큼만 읽게⟧',
        hint: `같다 조건이 먼저, 정렬이 다음이에요: \`mongosh black --eval '${M_INDEX}'\``,
        check: [{ mongoIndex: { coll: 'orders', fields: ['userId', 'day'] } }],
        solve: [mongo(M_INDEX)],
        note: '회원으로 좁힌 다음 이미 최신순으로 서 있어서, 앞에서 몇 개만 읽으면 끝나요.',
      },
      {
        label: '날짜별 매출을 컬렉션 sales 로 (_id 는 날짜, total 은 합)',
        hint: `\`mongosh black --eval '${M_SALES}'\``,
        check: SALES.map((s) => ({ mongo: { coll: 'sales', filter: { _id: s.day, total: s.total }, count: 1 } })),
        solve: [mongo(M_SALES), mongo('db.sales.find().toArray()')],
        note: '$merge 는 있으면 고치고 없으면 넣어요. 내일 다시 돌려도 두 배가 되지 않아요.',
      },
    ],
  }
})

// ── 멈추지 않는 이사 ──

const noDowntime = dealt((pick): BlackSpec => {
  const MEMBERS = ['가람', '나래', '다온', '라온', '마루', '바다', '사랑', '아라', '자람', '차오']
  const phoneOf = (i: number) =>
    `010${String(2000 + i * pick(137, 211, 173, 389))}${String(5000 + i * pick(211, 307, 149, 401))}`
  const dashed = (p: string) => p.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3')
  const MOVE_SQL = `DROP TABLE IF EXISTS black_members CASCADE;
DROP FUNCTION IF EXISTS black_sync_contact CASCADE;
CREATE TABLE black_members (id SERIAL PRIMARY KEY, name TEXT, phone TEXT);
INSERT INTO black_members (name, phone) VALUES ${q(MEMBERS.map((n, i) => [`'${n}'`, `'${i % 3 ? dashed(phoneOf(i)) : phoneOf(i)}'`]))};`
  const FORMAT = (col: string) =>
    `regexp_replace(regexp_replace(${col}, '[^0-9]', '', 'g'), '(...)(....)(....)', '\\1-\\2-\\3')`
  const FUNCTION_SQL = `CREATE FUNCTION black_sync_contact() RETURNS trigger AS $$ BEGIN NEW.contact := ${FORMAT('NEW.phone')}; RETURN NEW; END $$ LANGUAGE plpgsql;`
  const TRIGGER_SQL =
    'CREATE TRIGGER black_sync BEFORE INSERT OR UPDATE OF phone ON black_members FOR EACH ROW EXECUTE FUNCTION black_sync_contact();'
  const column = (name: string) =>
    `SELECT is_nullable FROM information_schema.columns WHERE table_name = 'black_members' AND column_name = '${name}'`

  return {
    id: 'black-no-downtime',
    title: '멈추지 않는 이사',
    summary:
      '점검 시간 없이 phone 열을 contact 로 옮긴다. ⟦새 열을 더하고, 옛 앱이 쓰는 값도 따라오게 하고, 다 맞는지 본 뒤에야 옛 열을 지운다.¦옮기는 동안에도 옛 앱과 새 앱이 함께 돈다.⟧',
    rank: 'lead',
    skill: 'SQL',
    chapter: 'sql-change',
    tool: 'sql',
    culture: '새벽 점검 대신 낮에 조금씩 옮긴다',
    names: ['contact', 'black_sync_contact', 'black_members_v1'],
    order:
      '`phone` 열 이름을 `contact` 로 바꿔. 형식도 010-0000-0000 으로 통일하고. 새벽 2시에 서비스 내리고 한 번에 해. 팀원들 다 나오라고 하고.',
    advice:
      '이름을 바로 바꾸면 아직 `phone` 을 쓰는 옛 앱이 전부 멈춰요. 넓히고, 옮기고, 좁히는 순서로 하면 낮에도 돼요. 새 열을 더하고, 옛 앱이 쓴 값을 트리거가 옮겨 주고, 다 맞으면 그때 옛 열을 지워요.',
    done: [
      '낮에 끝났다고? 서비스 안 내리고? …팀원들한테 새벽 안 나와도 된다고 해.',
      '모두 잤어요. 그게 이번 배포에서 제일 잘한 일이에요.',
    ],
    setup: [{ sql: MOVE_SQL }],
    steps: [
      {
        label: 'black_members 에 contact (TEXT) 열 더하기',
        hint: '`ALTER TABLE black_members ADD COLUMN contact TEXT;` 처음엔 비어 있어도 되게 둬요.',
        check: [
          {
            sql: "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'black_members' AND column_name = 'contact'",
            rows: [['1']],
          },
        ],
        solve: [sql('ALTER TABLE black_members ADD COLUMN contact TEXT;')],
        note: '넓히기. 옛 앱은 새 열이 있는 줄도 몰라요. NOT NULL 로 더했다면 옛 앱의 저장이 바로 막혔을 거예요.',
      },
      {
        label: '함수 black_sync_contact 와 트리거: phone 이 들어오거나 바뀌면 contact 를 010-0000-0000 으로',
        hint: `\`${FUNCTION_SQL}\` 다음 \`${TRIGGER_SQL}\``,
        check: [{ sql: "SELECT COUNT(*) > 0 FROM pg_proc WHERE proname = 'black_sync_contact'", rows: [['true']] }],
        solve: [sql(FUNCTION_SQL), sql(TRIGGER_SQL)],
        note: '옮기는 동안에도 새 회원은 계속 들어와요. 그래서 채우기보다 이게 먼저예요.',
      },
      {
        label: '예전 회원의 contact 채우기 (모두 010-0000-0000)',
        hint: `\`UPDATE black_members SET contact = ${FORMAT('phone')} WHERE contact IS NULL;\``,
        check: [
          {
            sql: `SELECT name, contact FROM black_members WHERE id <= ${MEMBERS.length} ORDER BY id`,
            rows: MEMBERS.map((n, i) => [n, dashed(phoneOf(i))]),
          },
        ],
        solve: [
          sql(`UPDATE black_members SET contact = ${FORMAT('phone')} WHERE contact IS NULL;`),
          sql('SELECT * FROM black_members ORDER BY id;'),
        ],
        note: '줄이 백만 개라면 천 줄씩 나눠서 해요. 한 번에 하면 그동안 표가 잠겨요.',
      },
      {
        label: "옛 앱처럼 저장해 보기: name '타래', phone '01077778888' (contact 는 적지 않기)",
        hint: "`INSERT INTO black_members (name, phone) VALUES ('타래', '01077778888');` 다음 SELECT 로 contact 가 따라왔는지 봐요.",
        check: [{ sql: "SELECT contact FROM black_members WHERE name = '타래'", rows: [['010-7777-8888']] }],
        solve: [
          sql("INSERT INTO black_members (name, phone) VALUES ('타래', '01077778888');"),
          sql("SELECT * FROM black_members WHERE name = '타래';"),
        ],
        note: '옛 앱은 아무것도 안 고쳤는데 새 열이 채워져요. 이제 앱을 천천히 바꿔도 돼요.',
      },
      {
        label: 'contact 를 NOT NULL 로',
        hint: '빈 줄이 없는지 `SELECT COUNT(*) FROM black_members WHERE contact IS NULL;` 로 보고 `ALTER TABLE black_members ALTER COLUMN contact SET NOT NULL;`',
        check: [{ sql: column('contact'), rows: [['NO']] }],
        solve: [
          sql('SELECT COUNT(*) FROM black_members WHERE contact IS NULL;'),
          sql('ALTER TABLE black_members ALTER COLUMN contact SET NOT NULL;'),
        ],
        note: '0줄인 걸 보고 약속을 걸어요. 하나라도 비었으면 여기서 막혀요.',
      },
      {
        label: '뷰 black_members_v1(id, name, phone): 옛 이름으로 읽는 보고서를 위해 contact 를 phone 으로',
        hint: '`CREATE VIEW black_members_v1 AS SELECT id, name, contact AS phone FROM black_members;`',
        check: [
          {
            sqlSame: {
              sql: 'SELECT id, name, phone FROM black_members_v1 ORDER BY id',
              expected: 'SELECT id, name, contact FROM black_members ORDER BY id',
            },
          },
        ],
        solve: [sql('CREATE VIEW black_members_v1 AS SELECT id, name, contact AS phone FROM black_members;')],
        note: '못 고친 보고서도 깨지지 않게, 옛 이름을 창문으로 남겨요.',
      },
      {
        label: '트리거를 지우고, 마지막으로 phone 열 지우기',
        hint: '순서가 중요해요: `DROP TRIGGER black_sync ON black_members;` 다음 `ALTER TABLE black_members DROP COLUMN phone;`',
        check: [
          { sql: `SELECT COUNT(*) FROM (${column('phone')}) t`, rows: [['0']] },
          {
            sql: "SELECT COUNT(*) FROM pg_trigger WHERE tgrelid = 'black_members'::regclass AND NOT tgisinternal",
            rows: [['0']],
          },
        ],
        solve: [sql('DROP TRIGGER black_sync ON black_members;'), sql('ALTER TABLE black_members DROP COLUMN phone;')],
        note: '좁히기. 이 단계만 되돌릴 수 없어서 맨 마지막이에요. 트리거를 남기면 다음 저장부터 없는 열을 찾다 에러가 나요.',
      },
    ],
  }
})

// ── 사람 말고 서버를 줄여요 ──

const cutServers = dealt((pick): BlackSpec => {
  /** service, team, monthly (만 원), cpu %, note */
  const COST: [string, string, number, number, string][] = [
    ['order-api', '서비스', pick(420, 460, 390, 440), 61, 'live'],
    ['order-db', '서비스', 510, 44, 'live'],
    [pick('old-test', 'beta-form', 'old-coupon', 'test-queue'), '서비스', pick(180, 210, 220, 470), 1, 'idle'],
    [pick('event-2024', 'spring-sale', 'quiz-2023', 'gift-page'), '마케팅', pick(260, 230, 310, 240), 0, 'idle'],
    ['standby-db', '서비스', 390, 2, 'standby'],
    [pick('spark-lab', 'model-try', 'old-etl', 'notebook-2'), '데이터', pick(310, 480, 290, 330), 3, 'idle'],
    ['spark-batch', '데이터', 640, 72, 'live'],
    [pick('demo-2023', 'fair-demo', 'old-banner', 'expo-2024'), '마케팅', pick(170, 150, 190, 160), 1, 'idle'],
  ]
  const COST_TOTAL = COST.reduce((s, c) => s + c[2], 0)
  const IDLE = COST.filter((c) => c[4] === 'idle')
  /** The team whose idle servers cost the most. */
  const cutOf = (team: string) => IDLE.filter((c) => c[1] === team).reduce((s, c) => s + c[2], 0)
  const TEAM = [...new Set(IDLE.map((c) => c[1]))].sort((a, b) => cutOf(b) - cutOf(a))[0]!
  const SAVING = IDLE.reduce((s, c) => s + c[2], 0)
  const TARGET = Math.round(COST_TOTAL * 0.3)
  const PLAN_HEADS = ['결정:', '근거:', '대가:', '다시 볼 때:']

  return {
    id: 'black-cut-servers',
    title: '사람 말고 서버를 줄여요',
    summary:
      '비용 30% 를 못 줄이면 사람을 줄인다고 한다. 요금표에서 노는 서버를 찾고 (재해 대기 서버는 빼고), 줄어드는 돈을 계산해, 결정 기록과 함께 커밋한다.',
    rank: 'lead',
    skill: 'Linux',
    chapter: 'cto-finops',
    culture: '비용은 사람보다 낭비부터 줄인다',
    names: ['stop.txt', 'ADR-007.md'],
    order: `다음 달까지 클라우드 비용 30% 줄여. 지금 표는 \`cost.csv\`. 안 되면 팀에서 두 명 정리하는 걸로 할게. 이름은 리드가 골라 와.`,
    advice:
      '이름을 고르기 전에 표부터 봐요. CPU 를 거의 안 쓰는 서버가 있을 거예요. 단, 재해 때 넘어갈 대기 서버 (standby) 는 평소에 노는 게 맞아요. 열은 서비스 · 팀 · 월 요금 (만 원) · CPU% · 메모예요.',
    done: [
      `월 ${SAVING}만 원. 30% 넘었네. …사람 얘기는 없던 걸로 하지.`,
      '두 사람의 자리를 awk 세 줄이 지켰어요. 결정 기록이 있으니 다음 분기에도 같은 말을 할 수 있어요.',
    ],
    files: ANSWERS,
    setup: [
      {
        git: {
          commits: [
            {
              message: 'docs: 3월 클라우드 요금',
              files: { 'cost.csv': COST.map((c) => c.join(',')).join('\n') + '\n' },
            },
          ],
        },
      },
    ],
    steps: [
      {
        label: '이번 달 요금 합 (만 원) → answers/total.txt',
        hint: "`awk -F, '{s += $3} END {print s}' cost.csv > answers/total.txt`",
        check: [{ answer: String(COST_TOTAL), file: 'answers/total.txt' }],
        solve: [sh('cat cost.csv'), sh("awk -F, '{s += $3} END {print s}' cost.csv > answers/total.txt")],
        note: `${COST_TOTAL}만 원. 30% 면 ${TARGET}만 원을 줄여야 해요.`,
      },
      {
        label: '멈출 서버 이름 → stop.txt (CPU 5% 미만, 재해 대기 standby 는 빼고, 한 줄에 하나)',
        hint: `\`awk -F, '5 > $4 && $5 != "standby" {print $1}' cost.csv > stop.txt\``,
        check: [{ lines: { file: 'stop.txt', equals: IDLE.map((c) => c[0]) } }],
        solve: [sh(`awk -F, '5 > $4 && $5 != "standby" {print $1}' cost.csv > stop.txt`)],
        note: 'standby-db 도 CPU 2% 지만, 멈추면 사고 때 갈 곳이 없어요.',
      },
      {
        label: '그 서버들을 멈추면 한 달에 줄어드는 돈 (만 원) → answers/saving.txt',
        hint: `\`awk -F, '5 > $4 && $5 != "standby" {s += $3} END {print s}' cost.csv > answers/saving.txt\``,
        check: [{ answer: String(SAVING), file: 'answers/saving.txt' }],
        solve: [sh(`awk -F, '5 > $4 && $5 != "standby" {s += $3} END {print s}' cost.csv > answers/saving.txt`)],
        note: `${SAVING}만 원, ${Math.round((SAVING / COST_TOTAL) * 100)}%. 목표를 넘어요. 대기 서버는 건드리지 않고도요.`,
      },
      {
        label: '가장 많이 줄이는 팀 → answers/team.txt',
        hint: `팀마다 더해요: \`awk -F, '5 > $4 && $5 != "standby" {s[$2] += $3} END {for (t in s) print s[t], t}' cost.csv | sort -rn\``,
        check: [{ answer: TEAM, file: 'answers/team.txt' }],
        solve: [
          sh(`awk -F, '5 > $4 && $5 != "standby" {s[$2] += $3} END {for (t in s) print s[t], t}' cost.csv | sort -rn`),
          sh(`echo ${TEAM} > answers/team.txt`),
        ],
        note: `${TEAM} 팀이 한 달에 ${cutOf(TEAM)}만 원이에요. 멈추기 전에 이 팀에 먼저 물어봐요.`,
      },
      {
        label: `ADR-007.md: "${PLAN_HEADS.join('", "')}" 로 시작하는 네 줄`,
        hint: '`echo "결정: 노는 서버 4대를 멈추고 2주 뒤 지운다" > ADR-007.md` 다음 줄은 `>>`. 근거에는 숫자를, 대가에는 잃는 것을 적어요.',
        check: PLAN_HEADS.map((h) => ({ file: 'ADR-007.md', contains: `${h} ` })),
        solve: [
          sh(`echo "결정: 노는 서버 ${IDLE.length}대를 멈추고 2주 뒤 지운다" > ADR-007.md`),
          sh(`echo "근거: 월 ${SAVING}만 원, 전체의 30% 이상" >> ADR-007.md`),
          sh('echo "대가: 다시 쓰려면 켜는 데 하루" >> ADR-007.md'),
          sh('echo "다시 볼 때: 다음 분기 첫 주" >> ADR-007.md'),
        ],
        note: '대가 칸이 비어 있으면 아직 덜 생각한 거예요.',
      },
      {
        label: 'stop.txt 와 ADR-007.md 를 main 에 커밋',
        hint: '`git add stop.txt ADR-007.md` → `git commit -m "docs: 노는 서버 정리 결정"`',
        check: [
          { git: { ref: 'main', file: 'stop.txt', equals: IDLE.map((c) => c[0]).join('\n') + '\n' } },
          { gitRef: { ref: 'main', contains: 'docs: 3월 클라우드 요금' } },
          { gitFile: { ref: 'main', file: 'ADR-007.md', contains: PLAN_HEADS.map((h) => `${h} `) } },
        ],
        solve: [sh('git add stop.txt ADR-007.md'), sh('git commit -m "docs: 노는 서버 정리 결정"')],
        note: '다음에 또 "사람을 줄이자" 는 말이 나오면, 이 파일을 열면 돼요.',
      },
    ],
  }
})

/** By rank: 미들 3 · 시니어 3 · 리드 2, handed out after that rank's other black work. */
export const deepSpecs = {
  mid: [kafkaNoDoc, noBackup, emptiedConfig],
  senior: [doubleCharge, redisNoOwner, mongoMixed],
  lead: [noDowntime, cutServers],
} satisfies Record<string, Dealt[]>
