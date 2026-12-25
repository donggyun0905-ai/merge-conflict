import { withKafka } from '../../kafka/engine'
import {
  DAY,
  GiB,
  applyLifecycle,
  isPublic,
  newBucket,
  publicStatement,
  readState as readCloud,
  saveState as saveCloud,
  seedObject,
  statements,
  userDecision,
} from '../../objstore/engine'
import type { Bucket } from '../../objstore/engine'
import { currentRows, parseTime, readCatalog, seedIcebergTable, snapshotIdFor } from '../../iceberg/engine'
import type { Workspace } from '../../terminal/workspace'
import { ANSWERS, edit, fixCode, job, josa, lookUp, range, repo, saveWork, sh, sql, sum, two, writeDoc } from './parts'

/** 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14), 리드 둘째 묶음: Kafka 다시 읽기 · S3 와 권한 · Iceberg. */

const BS = '--bootstrap-server localhost:9092'

// ── 1. Kafka → DB: 틀린 두 시간만 다시 흘려 넣기 ──

export const replayHours = job((pick) => {
  const DATE = pick('2026-04-16', '2026-05-21', '2026-06-18', '2026-07-23')
  const hour = pick(14, 11, 16, 13)
  const DEPLOY = `${DATE}T${two(hour)}:10:00.000+09:00`
  const TOPIC = 'black-pay-events'
  const GROUP = 'black-pay-sink'
  const TABLE = 'black_replay_pay'
  const base = pick(7100, 8200, 9300, 6400)
  const unit = pick(1200, 1500, 1800, 2100)
  const badAt = pick(23, 27, 19, 31)
  const n = 48
  const start = new Date(DEPLOY).getTime() - badAt * 180_000
  // One payment in six is corrected later: a second event for the same id, with the new amount.
  const events = range(n).map((i) => {
    const fixes = i % 6 === 5
    const id = base + (fixes ? i - 3 : i)
    return { id, amount: unit * (1 + ((i * 5) % 9)), partition: id % 2, t: start + i * 180_000 + 60_000 }
  })
  const truth = new Map<number, number>()
  for (const e of events) truth.set(e.id, e.amount)
  // From the deploy on the sink wrote a hundredth of the amount.
  const wrong = new Map<number, number>()
  for (const [i, e] of events.entries()) wrong.set(e.id, i < badAt ? e.amount : e.amount / 100)
  const offs = [0, 1].map((p) => events.slice(0, badAt).filter((e) => e.partition === p).length)
  const ends = [0, 1].map((p) => events.filter((e) => e.partition === p).length)
  const missing = sum([...truth.values()]) - sum([...wrong.values()])
  const SINK_BUG = `    return f"INSERT INTO ${TABLE} (id, amount) VALUES ({event['id']}, {event['amount'] // 100});"
`
  const SINK_FIX = `    return (f"INSERT INTO ${TABLE} (id, amount) VALUES ({event['id']}, {event['amount']}) "
            "ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount;")
`
  const rows = [...truth].sort((a, b) => a[0] - b[0]).map(([id, a]) => [String(id), String(a)])
  return {
    id: 'black-replay-hours',
    title: '틀린 두 시간만 다시 흘려 넣기',
    summary:
      '배포 하나 때문에 그 뒤의 결제가 모두 100분의 1로 저장됐다. 원본은 Kafka 에 남아 있다. 배포한 시각의 오프셋을 찾아 거기부터 다시 읽되, 두 번 넣어도 한 번이 되게 저장을 고친다.',
    rank: 'lead',
    skill: 'Kafka · SQL · Python',
    chapter: 'event-outbox',
    culture: '다시 흘려도 괜찮게 만든 다음에 다시 흘린다',
    names: [TOPIC, GROUP, TABLE, 'sink.py'],
    order: '매출이 100분의 1이 됐네? 그럼 전부에 100을 곱해. 전부! 맞는 것도 곱하면 매출이 더 좋아지잖아.',
    advice:
      '맞는 줄까지 곱하면 이번엔 100배가 돼요. Kafka 에 원본이 있으니 배포 시각부터 다시 읽으면 돼요. 단, 지금 저장 코드로 다시 읽으면 id 가 겹쳐 멈춰요. 같은 결제가 또 와도 마지막 금액으로 덮어쓰게 먼저 고쳐요.',
    done: [
      '100을 안 곱했는데 맞아졌네. 곱했으면 더 좋았을 텐데. 아쉽다, 정말 아쉬워.',
      '로그는 다시 읽을 수 있고 표는 다시 만들 수 있어요. 그래서 원본을 남겨 두는 거예요.',
    ],
    files: {
      ...ANSWERS,
      'test_sink.py': `"""sink.py 테스트. 실행: python3 test_sink.py (테스트는 고치지 마세요)"""
import re
import sqlite3

from sink import statement

db = sqlite3.connect(':memory:')
db.execute('CREATE TABLE ${TABLE} (id integer PRIMARY KEY, amount integer)')
for event in ({'id': 1, 'amount': 1250}, {'id': 2, 'amount': 900}, {'id': 1, 'amount': 700}, {'id': 1, 'amount': 700}):
    try:
        db.execute(statement(event))
    except sqlite3.IntegrityError:
        raise AssertionError('같은 id 가 또 오면 멈춰요. ON CONFLICT (id) DO UPDATE')
got = dict(db.execute('SELECT id, amount FROM ${TABLE}'))
assert got[2] == 900, f'900원인데 {got[2]}원으로 저장했어요'
assert got == {1: 700, 2: 900}, f'나중에 온 금액이 남아야 해요: {got}'
assert re.search(r';\\s*$', statement({'id': 3, 'amount': 1})), '문장 끝에는 ;'
print('OK — sink')
`,
    },
    setup: [
      repo('feat: 결제 저장', {
        '.gitignore': '*.txt\n*.sql\nanswers/\n__pycache__/\n',
        'sink.py': `"""Kafka 의 결제 이벤트를 DB 문장으로. 실행: python3 sink.py replay.txt > replay.sql"""
import json
import sys


def statement(event):
${SINK_BUG}

if __name__ == '__main__':
    for line in open(sys.argv[1], encoding='utf-8'):
        if line.startswith('{'):
            print(statement(json.loads(line)))
`,
      }),
      {
        sql: `DROP TABLE IF EXISTS ${TABLE}; CREATE TABLE ${TABLE} (id integer PRIMARY KEY, amount integer NOT NULL); INSERT INTO ${TABLE} VALUES ${[...wrong].map(([id, a]) => `(${id}, ${a})`).join(', ')}`,
      },
      {
        kafka: {
          topic: TOPIC,
          partitions: 2,
          configs: { 'retention.ms': '-1' },
          records: events.map((e) => ({
            key: String(e.id),
            value: JSON.stringify({ id: e.id, amount: e.amount }),
            partition: e.partition,
          })),
        },
      },
      {
        prepare: async (disk) => {
          await withKafka(disk, (k) => {
            // The records came in through that afternoon, one every three minutes.
            for (const p of [0, 1]) {
              const times = events.filter((e) => e.partition === p).map((e) => e.t)
              for (const [i, r] of k.topic(TOPIC).parts[p]!.recs.entries()) r.t = times[i]!
            }
            k.dirty = true
            k.ensureGroup(GROUP)
            k.applyReset(
              GROUP,
              ends.map((offset, partition) => ({ topic: TOPIC, partition, offset })),
            )
          })
        },
      },
    ],
    steps: [
      lookUp(
        `배포 시각 (${DEPLOY.slice(0, 16).replace('T', ' ')} 한국 시각) 부터 다시 읽으려면 파티션 0 과 1 의 시작 오프셋 (0번부터 차례로)`,
        'offsets.txt',
        offs,
        {
          sh: [
            `kafka-consumer-groups.sh ${BS} --group ${GROUP} --topic ${TOPIC} --reset-offsets --to-datetime ${DEPLOY} --dry-run`,
          ],
        },
        '--dry-run 은 보여 주기만 한다. 되돌리기 전에 어디로 가는지부터 본다.',
      ),
      fixCode(
        '⟦금액을 그대로 저장하고, 같은 id 가 또 오면 나중 금액으로 덮어쓰기¦금액이 100분의 1 이 되고, 같은 id 를 다시 넣으면 멈춘다⟧',
        'sink.py',
        'test_sink.py',
        SINK_BUG,
        SINK_FIX,
        '`// 100` 을 빼고 문장 끝에 `ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount`.',
        'DO NOTHING 이면 틀린 금액이 그대로 남는다. 고친 금액이 나중에 온 결제도 있다.',
      ),
      {
        label: `컨슈머 그룹 ${josa(GROUP, '을', '를')} 배포 시각으로 되돌리고, 거기부터 끝까지 읽어 replay.txt 로`,
        hint: `앞의 명령에서 \`--dry-run\` 을 \`--execute\` 로. 다음 \`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --group ${GROUP} --timeout-ms 3000 > replay.txt\``,
        check: [
          { kafkaGroup: { group: GROUP, topic: TOPIC, offsets: ends } },
          {
            state: async (ws, dir) => {
              if (!(await ws.disk.exists(`${dir}/replay.txt`))) return false
              const text = await ws.disk.readText(`${dir}/replay.txt`)
              return events.slice(badAt).every((e) => text.includes(JSON.stringify({ id: e.id, amount: e.amount })))
            },
          },
        ],
        solve: [
          sh(
            `kafka-consumer-groups.sh ${BS} --group ${GROUP} --topic ${TOPIC} --reset-offsets --to-datetime ${DEPLOY} --execute`,
          ),
          sh(`kafka-console-consumer.sh ${BS} --topic ${TOPIC} --group ${GROUP} --timeout-ms 3000 > replay.txt`),
          sh('wc -l replay.txt'),
        ],
        note: '처음부터 다 읽어도 답은 같다. 하지만 석 달치라면 두 시간이면 될 일이 사흘이 된다.',
      },
      {
        label: `replay.txt 로 ${TABLE} 고치기 (줄이 늘거나, 배포 전 금액이 바뀌면 안 돼요)`,
        hint: '`python3 sink.py replay.txt > replay.sql`, `head -3 replay.sql` 로 보고 `psql -f replay.sql`',
        check: [{ sql: `SELECT id, amount FROM ${TABLE} ORDER BY id`, rows }],
        solve: [
          sh('python3 sink.py replay.txt > replay.sql'),
          sh('head -3 replay.sql'),
          sh('psql -f replay.sql'),
          sql(`SELECT count(*), sum(amount) FROM ${TABLE}`),
        ],
        note: '한 번 더 돌려도 결과가 같다. 그래서 중간에 끊겨도 겁나지 않는다.',
      },
      lookUp(
        `고치기 전에 덜 잡혀 있던 매출 (원). 고치기 전 합계는 ${sum([...wrong.values()])}원`,
        'missing.txt',
        [missing],
        { sql: `SELECT sum(amount) - ${sum([...wrong.values()])} AS missing FROM ${TABLE}` },
        '보고서에는 고친 숫자와 함께, 몇 시부터 몇 시까지 틀렸는지 적는다.',
      ),
      saveWork(
        ['sink.py'],
        'fix: 다시 흘려도 같은 결과',
        '원본이 남아 있고 저장이 덮어쓰기면, 다음 사고는 명령 세 줄이다.',
      ),
    ],
  }
})

// ── 2. S3 · IAM: 협력사 키 하나로 다 열린다 ──

export const oneKeyAll = job((pick) => {
  const PARTNER = pick('partner-hanul', 'partner-mirae', 'partner-saebom', 'partner-daon')
  const open = pick(0, 2, 1, 0)
  const names = ['black-invoice', 'black-poster', 'black-hr-files']
  const MAIN = 'black-exchange'
  const OPEN = names[open]!
  const tmpGib = pick(90, 120, 60, 75)
  const rawGib = pick(20, 15, 30, 25)
  const TMP_DAYS = 40
  const PUBLIC = (b: string) =>
    JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        { Sid: 'Everyone', Effect: 'Allow', Principal: '*', Action: 's3:GetObject', Resource: `arn:aws:s3:::${b}/*` },
      ],
    })
  const WIDE = `{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": "s3:*", "Resource": "*" }
  ]
}
`
  const NARROW = `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::${MAIN}/out/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::${MAIN}/in/*"
    }
  ]
}
`
  const RULES = `{
  "Rules": [
    { "ID": "tmp", "Status": "Enabled", "Filter": { "Prefix": "tmp/" }, "Expiration": { "Days": 7 } },
    {
      "ID": "raw",
      "Status": "Enabled",
      "Filter": { "Prefix": "raw/" },
      "Transitions": [{ "Days": 90, "StorageClass": "GLACIER_IR" }]
    }
  ]
}
`
  const arn = (key: string, b = MAIN) => `arn:aws:s3:::${b}/${key}`
  const narrowed = async (ws: Workspace) => {
    const s = await readCloud(ws.disk)
    const can = (action: string, res: string) => userDecision(s, PARTNER, action, res).decision === 'allowed'
    return (
      !s.users[PARTNER]?.managed.length &&
      can('s3:GetObject', arn('out/report.csv')) &&
      can('s3:PutObject', arn('in/order.csv')) &&
      !can('s3:GetObject', arn('raw/a.csv')) &&
      !can('s3:PutObject', arn('out/report.csv')) &&
      !can('s3:DeleteObject', arn('out/report.csv')) &&
      !can('s3:DeleteObject', arn('in/order.csv')) &&
      !can('s3:GetObject', arn('a.csv', 'black-hr-files')) &&
      !can('s3:PutBucketPolicy', `arn:aws:s3:::${MAIN}`)
    )
  }
  const ruled = async (ws: Workspace) => {
    const b = (await readCloud(ws.disk)).buckets[MAIN]
    if (!b?.lifecycle) return false
    // The rules a year on: scratch gone, raw kept in a class that opens at once, the rest as it was.
    const later: Bucket = JSON.parse(JSON.stringify(b)) as Bucket
    const now = Date.now()
    seedObject(later, 'tmp/new.parquet', 'x', 1, now)
    seedObject(later, 'tmp/old.parquet', 'x', 1, now - 8 * DAY)
    seedObject(later, 'raw/new.csv', 'x', 1, now - 60 * DAY)
    seedObject(later, 'raw/old.csv', 'x', 1, now - 700 * DAY)
    seedObject(later, 'out/old.csv', 'x', 1, now - 700 * DAY)
    applyLifecycle(later, now)
    const o = later.objects
    return (
      !!o['tmp/new.parquet'] &&
      !o['tmp/old.parquet'] &&
      o['raw/new.csv']?.cls === 'STANDARD' &&
      o['raw/old.csv']?.cls === 'GLACIER_IR' &&
      o['out/old.csv']?.cls === 'STANDARD'
    )
  }
  return {
    id: 'black-one-key',
    title: '협력사 키 하나로 다 열린다',
    summary:
      '협력사에 준 열쇠가 회사의 모든 버킷을 읽고 지울 수 있다. 버킷 하나는 아예 온 세상에 열려 있고, 임시 파일은 아무도 안 지운다. ⟦열린 것을 닫고, 열쇠는 필요한 폴더만, 파일은 기한을 정한다.¦셋 다 바로잡는다.⟧',
    rank: 'lead',
    skill: 'S3 · IAM · 보안',
    chapter: 'cloud-governance',
    culture: '권한은 "혹시 몰라서" 가 아니라 "지금 하는 일" 만큼 준다',
    names: [MAIN, PARTNER, 'policy.json', 'lifecycle.json'],
    order: '협력사는 가족이잖아. 가족끼리 문 잠그는 거 봤어? 다 열어 둬. 급여 파일? 어차피 다들 궁금해했어.',
    advice:
      '공개는 정책만 봐서는 몰라요. 공개 정책이 있어도 공개 차단이 켜져 있으면 닫힌 거고, 꺼져 있으면 정말 열린 거예요. 권한은 simulate-principal-policy 로 미리 물어보면 협력사에 전화하지 않고도 알 수 있어요.',
    done: [
      '협력사에서 "이제 우리 일만 보인다" 고 고맙다네. 그동안 뭘 보고 있었던 거지? …내 연봉?',
      '막은 것만큼 중요한 게 되는 것을 확인한 거예요. 받기와 넣기는 그대로 되죠? 그럼 아무도 화내지 않아요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('feat: 협력사 권한', {
        '.gitignore': 'answers/\n',
        'policy.json': WIDE,
        'lifecycle.json': `{
  "Rules": []
}
`,
        'NEEDS.md': `# 협력사 (${PARTNER}) 가 하는 일

- ${MAIN} 의 out/ 에서 파일을 받는다 (GetObject)
- ${MAIN} 의 in/ 에 파일을 넣는다 (PutObject)
- 그 밖에는 없다 (지우기도, 목록 보기도, 다른 버킷도)

# ${MAIN} 의 파일

- tmp/ : 작업하다 만든 것. 7일 지나면 아무도 안 본다
- raw/ : 원본. 지우면 안 된다. 90일이 지나면 가끔만 보지만, 볼 때는 바로 열려야 한다
- out/ · in/ : 그대로 둔다
`,
      }),
      {
        prepare: async (disk) => {
          const s = await readCloud(disk)
          const now = Date.now()
          for (const [i, b] of names.entries()) {
            const bucket = newBucket(now - 300 * DAY, { team: 'hell' })
            bucket.policy = i === 1 || i === open ? PUBLIC(b) : null
            // The poster bucket has the same policy, but Block Public Access is on: it is shut.
            if (i === open) bucket.pab = null
            seedObject(bucket, i === 2 ? 'pay-2026.csv' : 'a.csv', 'x\n', GiB, now - 30 * DAY)
            s.buckets[b] = bucket
          }
          const main = newBucket(now - 400 * DAY, { team: 'hell' })
          for (const i of range(TMP_DAYS))
            seedObject(main, `tmp/run-${two(i)}.parquet`, 'x\n', (tmpGib * GiB) / 10, now - i * DAY - 3600_000)
          for (const i of range(12))
            seedObject(main, `raw/month-${two(i + 1)}.csv`, 'id\n', rawGib * GiB, now - (i * 30 + 5) * DAY)
          seedObject(main, 'out/report.csv', 'id,total\n1,100\n', GiB, now - 200 * DAY)
          seedObject(main, 'in/order.csv', 'id\n1\n', GiB, now - 200 * DAY)
          s.buckets[MAIN] = main
          s.users[PARTNER] = { created: now - 300 * DAY, policies: { access: WIDE }, managed: [] }
          await saveCloud(disk, s)
        },
      },
    ],
    steps: [
      lookUp(
        'black- 으로 시작하는 버킷 가운데 정말로 온 세상에 열려 있는 것',
        'open.txt',
        [OPEN],
        {
          sh: [
            'aws s3 ls | grep black-',
            ...names.flatMap((b) => [
              `aws s3api get-bucket-policy-status --bucket ${b}`,
              `aws s3api get-public-access-block --bucket ${b}`,
            ]),
          ],
          hint: '버킷마다 `aws s3api get-bucket-policy-status --bucket 이름` 과 `aws s3api get-public-access-block --bucket 이름`. 공개 정책이 있고 공개 차단도 없는 것이 정말 열린 것이에요.',
        },
        '공개 차단이 켜진 버킷은 정책이 공개여도 막힌다. 차단이 없는 하나는 주소만 알면 누구나 받는다.',
      ),
      {
        label: `⟦${josa(OPEN, '을', '를')}¦그 버킷을⟧ ⟦닫기: 공개 차단 네 가지를 켜고 공개 정책 지우기¦닫기: 지금 열린 것도, 나중에 실수로 여는 것도 막히게⟧`,
        hint: `\`aws s3api put-public-access-block --bucket ${OPEN} --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true\` 다음 \`aws s3api delete-bucket-policy --bucket ${OPEN}\``,
        check: [
          {
            state: async (ws) => {
              const b = (await readCloud(ws.disk)).buckets[OPEN]
              return (
                !!b &&
                !!b.pab &&
                Object.values(b.pab).every(Boolean) &&
                !isPublic(b) &&
                !statements(b.policy).some(publicStatement) &&
                Object.keys(b.objects).length === 1
              )
            },
          },
        ],
        solve: [
          sh(
            `aws s3api put-public-access-block --bucket ${OPEN} --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true`,
          ),
          sh(`aws s3api delete-bucket-policy --bucket ${OPEN}`),
          sh(`aws s3api get-public-access-block --bucket ${OPEN}`),
        ],
        note: '차단부터 켜면 그 순간 닫힌다. 정책을 지우는 것은 다음 사람이 차단을 껐을 때를 위해서다.',
      },
      {
        label: `policy.json 을 NEEDS.md 의 일만큼만 줄여 ${PARTNER} 에게 넣기 (정책 이름 access)`,
        hint: `out/ 은 s3:GetObject, in/ 은 s3:PutObject 만. \`aws iam put-user-policy --user-name ${PARTNER} --policy-name access --policy-document file://policy.json\` 다음 \`aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::123456789012:user/${PARTNER} --action-names s3:DeleteObject --resource-arns ${arn('out/report.csv')}\``,
        check: [{ state: narrowed }],
        solve: [
          edit('policy.json', WIDE, NARROW),
          sh(
            `aws iam put-user-policy --user-name ${PARTNER} --policy-name access --policy-document file://policy.json`,
          ),
          sh(
            `aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::123456789012:user/${PARTNER} --action-names s3:GetObject s3:DeleteObject --resource-arns ${arn('out/report.csv')}`,
          ),
        ],
        note: '새 이름으로 정책을 더하면 옛 정책이 그대로 남아 다 열린다. 같은 이름으로 덮어써야 줄어든다.',
      },
      lookUp(
        `${MAIN} 의 tmp/ 가 차지한 크기 (GiB, 정수)`,
        'tmp.txt',
        [(tmpGib * TMP_DAYS) / 10],
        {
          sh: [`aws s3 ls s3://${MAIN}/tmp/ --recursive --summarize | tail -2`],
          hint: `\`aws s3 ls s3://${MAIN}/tmp/ --recursive --summarize --human-readable\` 의 마지막 줄. 바이트로 나오면 1073741824 로 나눠요.`,
        },
        '아무도 안 보는 파일이 원본보다 크다. 지우는 사람을 정하지 않으면 늘 이렇게 된다.',
      ),
      {
        label: `lifecycle.json 에 규칙 둘을 써서 ${MAIN} 에 넣기: tmp/ 는 7일 뒤 지우고, raw/ 는 90일 뒤 싸지만 바로 열리는 등급으로`,
        hint: `raw/ 는 GLACIER_IR (바로 열림). GLACIER · DEEP_ARCHIVE 는 꺼내는 데 몇 시간이 걸려요. \`aws s3api put-bucket-lifecycle-configuration --bucket ${MAIN} --lifecycle-configuration file://lifecycle.json\``,
        check: [{ state: ruled }],
        solve: [
          edit(
            'lifecycle.json',
            `{
  "Rules": []
}
`,
            RULES,
          ),
          sh(
            `aws s3api put-bucket-lifecycle-configuration --bucket ${MAIN} --lifecycle-configuration file://lifecycle.json`,
          ),
          sh(`aws s3 ls s3://${MAIN}/tmp/ --recursive --summarize | tail -2`),
        ],
        note: 'Prefix 를 빼먹으면 규칙이 버킷 전체에 걸려 원본까지 지운다. 지우는 규칙은 넣기 전에 한 번 더 읽는다.',
      },
      saveWork(
        ['policy.json', 'lifecycle.json'],
        'fix: 협력사는 필요한 만큼만',
        '콘솔에서 누른 권한은 까닭이 안 남는다. 파일로 두면 누가 왜 열었는지 보인다.',
      ),
    ],
  }
})

// ── 3. Iceberg: 지우지 말 것까지 지웠다 ──

export const wideDelete = job((pick) => {
  const TABLE = 'black_points'
  const KEY = `lake.${TABLE}`
  const TRINO = 'trino --catalog iceberg --schema lake --execute'
  const TEST = pick('qa-bot', 'load-test', 'demo-01', 'dev-user')
  const members = pick(
    ['m-104', 'm-219', 'm-377'],
    ['m-512', 'm-640', 'm-733'],
    ['m-815', 'm-902', 'm-948'],
    ['m-126', 'm-358', 'm-481'],
  )
  const ASK = members[pick(1, 0, 2, 1)]!
  const unit = pick(100, 150, 200, 250)
  const all = range(6).flatMap((day) =>
    range(8).map((k) => {
      const i = day * 8 + k
      const spent = i % 4 === 3
      return {
        id: i + 1,
        dt: day,
        member: i % 9 === 7 ? TEST : members[((i * 5) % 7) % 3]!,
        point: (spent ? -1 : 2) * unit * (1 + ((i * 3) % 5)),
      }
    }),
  )
  const dates = ['2026-02-10', '2026-02-11', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05']
  const row = (r: (typeof all)[number]) => [r.id, dates[r.dt]!, r.member, r.point]
  const loads = dates.map((_, d) => all.filter((r) => r.dt === d).map(row))
  // Snapshots: five loads, the delete that was too wide, then the sixth load.
  const BAD = snapshotIdFor('lake', TABLE, 5)
  const BEFORE = snapshotIdFor('lake', TABLE, 4)
  const early = all.filter((r) => r.dt < 5)
  const isTest = (r: { member: string; point: number }) => r.member === TEST && r.point < 0
  const lost = early.filter((r) => r.point < 0 && r.member !== TEST)
  const truth = all.filter((r) => !(r.dt < 5 && isTest(r)))
  const right = async (ws: Workspace) => {
    const got = (await currentRows(ws.disk, KEY)).map((r) => `${r.id},${r.member},${r.point}`).sort()
    return (
      got.join('\n') ===
      truth
        .map((r) => `${r.id},${r.member},${r.point}`)
        .sort()
        .join('\n')
    )
  }
  const GUARD_BUG = `    return True
`
  const GUARD_FIX = `    return 0 < hit <= total * LIMIT / 100
`
  const LIMIT = pick(5, 10, 8, 4)
  return {
    id: 'black-wide-delete',
    title: '지우지 말 것까지 지웠다',
    summary: `테스트 계정의 포인트 사용 기록만 지우려다 모든 회원의 사용 기록을 지웠다. 그 뒤에도 새 기록이 들어와 통째로 되돌릴 수는 없다. ⟦지우기 전의 모습에서 잘못 지운 줄만 꺼내 다시 넣는다.¦잘못 지운 줄만 살려야 한다.⟧`,
    rank: 'lead',
    skill: 'Iceberg · Trino · Python',
    chapter: 'iceberg',
    culture: '지우기 전에 몇 줄이 지워지는지 먼저 세어 본다',
    names: ['black_points', 'guard.py'],
    order: '포인트 쓴 기록이 없어졌다고? 그럼 회원들 포인트가 늘어난 거잖아! 고객 만족이네. 놔둬, 놔둬.',
    advice:
      'rollback 하면 그 뒤에 들어온 기록까지 사라져요. Iceberg 는 옛 스냅샷의 파일을 그대로 갖고 있으니 FOR VERSION AS OF 로 지우기 전을 읽어, 잘못 지운 줄만 INSERT 하면 돼요. 테스트 계정 것은 빼고요.',
    done: [
      '포인트가 도로 줄었다고 회원들이 전화를 하네. 늘었을 때는 한 통도 없더니. 사람이란.',
      '지난 스냅샷은 되돌리기 단추이기도 하지만, 골라서 꺼내 쓰는 서랍이기도 해요.',
    ],
    files: {
      ...ANSWERS,
      'test_guard.py': `"""guard.py 테스트. 실행: python3 test_guard.py (테스트는 고치지 마세요)"""
from guard import LIMIT, allowed

assert LIMIT == ${LIMIT}
assert allowed(hit=${LIMIT}, total=100), '딱 ${LIMIT}% 까지는 돼요'
assert not allowed(hit=${LIMIT + 1}, total=100), '넘으면 막아요'
assert not allowed(hit=0, total=100), '0줄이면 조건이 틀린 거예요. 지우지 말고 멈춰요'
assert not allowed(hit=0, total=0)
assert allowed(hit=1, total=1000)
print('OK — guard')
`,
    },
    setup: [
      repo('feat: 지우기 전에', {
        '.gitignore': 'answers/\n__pycache__/\n',
        'guard.py': `"""DELETE 하기 전에: 지울 줄 (hit) 이 전체 (total) 의 ${LIMIT}% 를 넘으면 사람에게 묻는다."""

LIMIT = ${LIMIT}


def allowed(hit, total):
${GUARD_BUG}`,
        'DELETE.md': `# 3월 5일에 돌린 것

\`\`\`sql
-- 테스트 계정 (${TEST}) 의 사용 기록 지우기
DELETE FROM iceberg.lake.${TABLE} WHERE point < 0;
\`\`\`
`,
      }),
      {
        prepare: (disk) =>
          seedIcebergTable(
            disk,
            {
              schema: 'lake',
              name: TABLE,
              columns: [
                ['id', 'bigint'],
                ['dt', 'date'],
                ['member', 'varchar'],
                ['point', 'integer'],
              ],
              partitionBy: ['dt'],
            },
            [
              ...loads.slice(0, 5).map((rows, d) => ({ at: parseTime(`${dates[d]} 03:10`)!, rows })),
              { at: parseTime('2026-03-05 18:20')!, deleteWhere: (r: Record<string, unknown>) => Number(r.point) < 0 },
              { at: parseTime('2026-03-06 03:10')!, rows: loads[5]! },
            ],
          ),
      },
    ],
    steps: [
      lookUp(
        '너무 많이 지운 커밋의 스냅샷 id',
        'bad.txt',
        [BAD],
        {
          sh: [
            `${TRINO} 'SELECT committed_at, snapshot_id, parent_id, operation FROM "${TABLE}$snapshots" ORDER BY committed_at'`,
          ],
        },
        'operation 이 delete 인 커밋은 하나다. 그 앞 (parent_id) 이 멀쩡하던 마지막 모습이다.',
      ),
      lookUp(
        `지우면 안 되는데 지워진 줄의 수 (${TEST} 것은 빼고)`,
        'lost.txt',
        [lost.length],
        {
          sh: [
            `${TRINO} "SELECT count(*) AS n FROM ${TABLE} FOR VERSION AS OF ${BEFORE} WHERE point < 0 AND member <> '${TEST}'"`,
          ],
          hint: `\`${TRINO} "SELECT count(*) FROM ${TABLE} FOR VERSION AS OF <지우기 앞 스냅샷 id> WHERE point < 0 AND member <> '${TEST}'"\``,
        },
        '조건에 회원 이름이 빠졌다. DELETE 앞에 같은 WHERE 로 count(*) 를 한 번만 했으면 보였다.',
      ),
      {
        label: `잘못 지운 줄만 다시 넣기: 그 뒤에 들어온 기록은 그대로, ${TEST} 의 지운 기록은 지운 채로`,
        hint: `\`${TRINO} "INSERT INTO ${TABLE} SELECT * FROM ${TABLE} FOR VERSION AS OF <지우기 앞 id> WHERE point < 0 AND member <> '${TEST}'"\`. 두 번 넣었으면 방금 커밋만 rollback_to_snapshot 으로 물러요.`,
        check: [{ state: right }],
        solve: [
          sh(
            `${TRINO} "INSERT INTO ${TABLE} SELECT * FROM ${TABLE} FOR VERSION AS OF ${BEFORE} WHERE point < 0 AND member <> '${TEST}'"`,
          ),
          sh(`${TRINO} "SELECT dt, count(*) AS n, sum(point) AS total FROM ${TABLE} GROUP BY dt ORDER BY dt"`),
        ],
        note: '되돌리기 (rollback) 는 표 전체를 과거로 보낸다. 여기서는 과거에서 필요한 줄만 데려왔다.',
      },
      lookUp(
        `회원 ${ASK} 의 진짜 포인트 잔액`,
        'balance.txt',
        [sum(truth.filter((r) => r.member === ASK).map((r) => r.point))],
        { sh: [`${TRINO} "SELECT sum(point) AS balance FROM ${TABLE} WHERE member = '${ASK}'"`] },
        '사용 기록이 없던 사이에 포인트를 쓴 사람이 있는지도 확인한다.',
      ),
      fixCode(
        `지울 줄이 ${LIMIT}% 를 넘거나 0줄이면 막기`,
        'guard.py',
        'test_guard.py',
        GUARD_BUG,
        GUARD_FIX,
        '0 보다 크고 `total * LIMIT / 100` 이하일 때만 True.',
        '사람은 WHERE 를 또 빠뜨린다. 몇 줄이 지워지는지는 기계가 대신 세어 준다.',
      ),
      {
        label:
          '⟦작은 파일을 합치고 (optimize), 7일 지난 옛 스냅샷 정리하기 (expire_snapshots)¦작은 파일이 너무 많다: 합치고, 7일 지난 옛 모습은 정리하기⟧',
        hint: `\`${TRINO} "ALTER TABLE ${TABLE} EXECUTE optimize"\` 다음 \`${TRINO} "ALTER TABLE ${TABLE} EXECUTE expire_snapshots(retention_threshold => '7d')"\``,
        check: [
          {
            state: async (ws) => {
              const t = (await readCatalog(ws.disk)).tables[KEY]
              const now = t?.snapshots.find((x) => x.id === t.current)
              return (
                !!t &&
                !!now &&
                now.files.length === dates.length &&
                !t.snapshots.some((x) => x.at < parseTime('2026-02-20 00:00')!) &&
                t.snapshots.some((x) => x.id === BEFORE) &&
                (await right(ws))
              )
            },
          },
        ],
        solve: [
          sh(`${TRINO} "ALTER TABLE ${TABLE} EXECUTE optimize"`),
          sh(`${TRINO} "ALTER TABLE ${TABLE} EXECUTE expire_snapshots(retention_threshold => '7d')"`),
          sh(`${TRINO} 'SELECT committed_at, operation FROM "${TABLE}$snapshots" ORDER BY committed_at'`),
        ],
        note: '다 고친 다음에 치운다. 거꾸로 했다면 꺼내 올 옛 모습이 없다.',
      },
      writeDoc(
        'AFTER.md 에 남길 것: 무슨 일 · 되살린 방법 · 다음부터',
        'AFTER.md',
        [
          `무슨 일: DELETE 의 WHERE 에 회원 이름이 빠져 ${lost.length}줄이 더 지워졌다`,
          '되살린 방법: 지우기 전 스냅샷에서 그 줄만 다시 넣었다',
          `다음부터: 지우기 전에 줄 수를 세고 ${LIMIT}% 가 넘으면 멈춘다`,
        ],
        ['무슨 일:', '되살린 방법:', '다음부터:'],
        '세 줄.',
        '누가 했는지는 적지 않는다. 다음에 누가 해도 안 되게 만드는 것이 목적이다.',
      ),
      saveWork(['guard.py', 'AFTER.md'], 'feat: 지우기 전에 세기', '이 파일이 다음 DELETE 앞에 선다.'),
    ],
  }
})

export const toolsLead2 = [replayHours, oneKeyAll, wideDelete]
