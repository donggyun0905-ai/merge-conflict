import { findImage, readState as readDocker } from '../../docker/engine'
import { imageSize } from '../../docker/engine'
import { withKafka } from '../../kafka/engine'
import { withMongo } from '../../mongo/shell'
import { BLACK_MONGO_DB } from './kit'
import { ANSWERS, csv, edit, fixCode, job, josa, lookUp, range, repo, saveWork, sh, sum, two } from './parts'

/** 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14), 미들 첫 묶음: Kafka · Docker · MongoDB. */

const BS = '--bootstrap-server localhost:9092'

// ── 1. Kafka: 출금이 입금보다 먼저 온다 ──

interface WalletEvent {
  acct: string
  seq: number
  kind: string
  amt: number
}

export const walletOrder = job((pick) => {
  const accts = pick(
    ['A-11', 'A-24', 'A-37', 'A-42'],
    ['B-08', 'B-15', 'B-31', 'B-77'],
    ['C-19', 'C-26', 'C-50', 'C-63'],
    ['D-03', 'D-44', 'D-58', 'D-91'],
  )
  const STAR = accts[pick(1, 3, 0, 2)]!
  const home = pick([0, 2, 4], [1, 3, 4], [0, 1, 3], [1, 2, 4])
  const unit = pick(7000, 9000, 11000, 13000)
  const events: WalletEvent[] = accts.flatMap((acct, a) =>
    range(9).map((i) => {
      const out = i % 3 === 2
      return {
        acct,
        seq: i + 1,
        kind: out ? 'out' : 'in',
        amt: (out ? -1 : 1) * unit * (((a + i * 2) % 4) + (out ? 1 : 3)),
      }
    }),
  )
  // Sent without a key: an account's events lie wherever they were thrown, and one was sent twice.
  const thrown = [
    ...events.map((e) => ({
      e,
      partition: e.acct === STAR ? home[(e.seq * 2) % 3]! : (e.seq + accts.indexOf(e.acct)) % 5,
    })),
    { e: events.find((e) => e.acct === STAR && e.seq === 4)!, partition: home[1]! },
  ].sort((x, y) => ((x.e.seq * 5) % 9) - ((y.e.seq * 5) % 9))
  const balance = sum(events.filter((e) => e.acct === STAR).map((e) => e.amt))
  const SEND_BUG = `    return None, json.dumps(event)
`
  const SEND_FIX = `    return event['acct'], json.dumps(event)
`
  const RE_BUG = `    return sorted(events, key=lambda e: e['amt'])
`
  const RE_FIX = `    once = {(e['acct'], e['seq']): e for e in events}
    return [once[k] for k in sorted(once)]
`
  return {
    id: 'black-wallet-order',
    title: '입금보다 먼저 온 출금',
    summary:
      '지갑 잔액이 가끔 마이너스가 된다. Kafka 에 키 없이 던져서 한 계좌의 입출금이 여러 파티션에 흩어졌다. 계좌를 키로 삼고, 새 토픽에 차례대로 다시 담는다.',
    rank: 'mid',
    skill: 'Kafka · Python',
    chapter: 'event-consumer-lag',
    culture: '순서가 필요한 것끼리는 같은 키로 묶어 보낸다',
    names: ['black-wallet-v2', 'send.py', 'resend.py'],
    order: '잔액이 마이너스? 그럼 0원으로 보이게 화면을 고쳐. 음수는 고객이 불안해하니까. 우리도 불안하고.',
    advice: `Kafka 는 파티션 하나 안에서만 순서를 지켜요. ${STAR} 계좌의 입출금이 여러 파티션에 있으면 읽는 순서는 운이에요. 키를 계좌로 주면 한 계좌는 늘 한 파티션으로 가요.`,
    done: [
      '마이너스가 사라졌네. 화면은 안 고쳤다고? 그럼 디자이너 야근은 왜 시켰지.',
      '키를 정하는 게 순서를 정하는 거예요.',
    ],
    files: {
      ...ANSWERS,
      'test_send.py': `"""send.py 테스트. 실행: python3 test_send.py (테스트는 고치지 마세요)"""
import json

from send import message

a, b = message({'acct': 'Z-1', 'seq': 1, 'amt': 5}), message({'acct': 'Z-1', 'seq': 2, 'amt': -5})
assert a[0] is not None, '키가 없으면 파티션이 그때그때 달라요'
assert a[0] == b[0] == 'Z-1', '한 계좌의 이벤트는 키가 같아야 해요'
assert json.loads(b[1]) == {'acct': 'Z-1', 'seq': 2, 'amt': -5}, '내용은 그대로'
print('OK — send')
`,
      'test_resend.py': `"""resend.py 테스트. 실행: python3 test_resend.py (테스트는 고치지 마세요)"""
from resend import in_order

ev = lambda acct, seq: {'acct': acct, 'seq': seq, 'amt': (-1) ** seq * 1000 * seq}
got = in_order([ev('Z-1', 3), ev('Y-1', 1), ev('Z-1', 1), ev('Z-1', 2), ev('Z-1', 2)])
assert [e['seq'] for e in got if e['acct'] == 'Z-1'] == [1, 2, 3], '계좌마다 seq 순서대로, 두 번 온 것은 한 번만'
assert len(got) == 4, '다른 계좌의 같은 seq 는 다른 이벤트예요'
assert in_order([ev('Z-1', 10), ev('Z-1', 9)])[0]['seq'] == 9, '글자 순서가 아니라 숫자 순서'
print('OK — resend')
`,
    },
    setup: [
      repo('feat: 지갑 이벤트', {
        'send.py': `"""지갑 이벤트를 Kafka 에 보낼 (키, 값) 으로."""
import json


def message(event):
${SEND_BUG}`,
        'resend.py': `"""옛 토픽에서 뽑은 줄을 다시 보낼 줄 (키|값) 로. 실행: python3 resend.py all.txt"""
import json
import sys

from send import message


def in_order(events):
${RE_BUG}

if __name__ == '__main__':
    lines = [line[line.index('{'):] for line in open(sys.argv[1]) if '{' in line]
    for event in in_order([json.loads(line) for line in lines]):
        print('|'.join(message(event)))
`,
      }),
      {
        kafka: {
          topic: 'black-wallet',
          partitions: 5,
          records: thrown.map(({ e, partition }) => ({ key: null, value: JSON.stringify(e), partition })),
          groups: [{ id: 'black-wallet-settle', offsets: [0, 0, 0, 0, 0] }],
        },
      },
    ],
    steps: [
      lookUp(
        `계좌 ${STAR} 의 이벤트가 들어 있는 파티션 번호 모두`,
        'partitions.txt',
        home,
        {
          sh: [
            `kafka-console-consumer.sh ${BS} --topic black-wallet --from-beginning --timeout-ms 3000 --property print.partition=true > all.txt`,
            `grep ${STAR} all.txt | cut -f1 | sort -u`,
          ],
        },
        '한 계좌가 세 파티션에 흩어져 있다. 컨슈머가 어느 파티션을 먼저 읽느냐에 따라 출금이 입금보다 먼저 온다.',
      ),
      fixCode(
        '한 계좌는 늘 같은 파티션으로 가게 키 주기',
        'send.py',
        'test_send.py',
        SEND_BUG,
        SEND_FIX,
        '`(키, 값)` 의 키 자리에 계좌를 넣어요: `return event["acct"], …`',
        '키를 해시해서 파티션을 고른다. 키가 같으면 파티션도 같고, 한 파티션 안에서는 보낸 순서가 지켜진다.',
      ),
      {
        label: '새 토픽 black-wallet-v2 만들기: 파티션 6개, 30일 보관 (retention.ms=2592000000)',
        hint: `\`kafka-topics.sh ${BS} --create --topic black-wallet-v2 --partitions 6 --config retention.ms=2592000000\``,
        check: [{ kafka: { topic: 'black-wallet-v2', partitions: 6, config: 'retention.ms', value: '2592000000' } }],
        solve: [
          sh(`kafka-topics.sh ${BS} --create --topic black-wallet-v2 --partitions 6 --config retention.ms=2592000000`),
        ],
        note: '파티션 수는 처음에 넉넉히. 나중에 늘리면 같은 키가 다른 파티션으로 가기 시작해 순서가 또 깨진다.',
      },
      fixCode(
        '계좌마다 seq 차례로, 두 번 온 것은 한 번만',
        'resend.py',
        'test_resend.py',
        RE_BUG,
        RE_FIX,
        '(계좌, seq) 를 열쇠로 하는 dict 에 담으면 겹친 것이 하나로 줄어요. 그 열쇠로 정렬해서 돌려줘요.',
        '보낸 쪽이 매긴 순번 (seq) 만 믿을 수 있다. 도착한 순서도 금액도 순서가 아니다.',
      ),
      {
        label: '옛 이벤트를 차례대로 새 토픽에 담기: 계좌마다 한 파티션, 빠짐도 겹침도 없이',
        hint: `\`python3 resend.py all.txt > keyed.txt\` 다음 \`cat keyed.txt | kafka-console-producer.sh ${BS} --topic black-wallet-v2 --property parse.key=true --property key.separator="|"\`. 잘못 담았으면 토픽을 지우고 (\`--delete\`) 다시 만들어요.`,
        check: [
          {
            state: (ws) =>
              withKafka(ws.disk, (k) => {
                if (!k.topicNames(false).includes('black-wallet-v2')) return false
                const parts = k.topic('black-wallet-v2').parts
                const at = new Map<string, number[]>()
                for (const [p, part] of parts.entries())
                  for (const r of part.recs) {
                    let e: WalletEvent
                    try {
                      e = JSON.parse(r.v) as WalletEvent
                    } catch {
                      return false
                    }
                    if (r.k !== e.acct) return false
                    const seen = at.get(e.acct) ?? [p]
                    if (seen[0] !== p) return false
                    at.set(e.acct, [...seen, e.seq])
                  }
                return accts.every(
                  (a) =>
                    at.get(a)?.slice(1).join() ===
                    range(9)
                      .map((i) => i + 1)
                      .join(),
                )
              }),
          },
        ],
        solve: [
          sh('python3 resend.py all.txt > keyed.txt'),
          sh(
            `cat keyed.txt | kafka-console-producer.sh ${BS} --topic black-wallet-v2 --property parse.key=true --property key.separator="|"`,
          ),
          sh(
            `kafka-console-consumer.sh ${BS} --topic black-wallet-v2 --from-beginning --timeout-ms 3000 --property print.partition=true --property print.key=true`,
          ),
        ],
        note: '새 토픽에서는 계좌마다 파티션이 하나고 seq 가 1 부터 차례대로다. 옛 토픽은 확인이 끝날 때까지 지우지 않는다.',
      },
      lookUp(
        `계좌 ${STAR} 의 진짜 잔액`,
        'balance.txt',
        [balance],
        { sh: [`grep ${STAR} keyed.txt | cut -d'|' -f2 | jq -s 'map(.amt) | add'`] },
        '겹친 한 건을 빼고 더한 값이다. 옛 토픽을 그대로 더하면 입금 하나가 두 번 들어간다.',
      ),
      {
        label: '정산 컨슈머 그룹 black-wallet-settle 이 새 토픽을 처음부터 읽게',
        hint: `\`kafka-consumer-groups.sh ${BS} --group black-wallet-settle --topic black-wallet-v2 --reset-offsets --to-earliest --execute\``,
        check: [
          { kafkaGroup: { group: 'black-wallet-settle', topic: 'black-wallet-v2', offsets: [0, 0, 0, 0, 0, 0] } },
        ],
        solve: [
          sh(
            `kafka-consumer-groups.sh ${BS} --group black-wallet-settle --topic black-wallet-v2 --reset-offsets --to-earliest --execute`,
          ),
        ],
        note: '정하지 않으면 새 토픽은 기본값 (latest) 부터 읽어서, 방금 담은 이벤트를 모두 건너뛴다.',
      },
      saveWork(
        ['send.py', 'resend.py'],
        'fix: 계좌를 키로, 차례대로 다시',
        '다음에 또 다시 담을 일이 생기면 이 코드로 한다.',
      ),
    ],
  }
})

// ── 2. Docker: 비밀번호까지 들어 있는 1GB ──

export const imageDiet = job((pick) => {
  const DAY = pick('2026-04-07', '2026-05-12', '2026-06-09', '2026-07-21')
  const DUMP = 'dump.sql'
  const PW = pick('hell-7741', 'hell-2096', 'hell-5538', 'hell-9013')
  const branches = pick(['부산', '대구'], ['광주', '인천'], ['대전', '울산'], ['수원', '강릉'])
  const unit = pick(1200, 1700, 2300, 3100)
  const rows = range(24).map((i) => [i + 1, branches[i % 2]!, unit * (1 + ((i * 5) % 7))] as [number, string, number])
  const total = (b: string) => sum(rows.filter((r) => r[1] === b).map((r) => r[2]))
  const OUT = csv(
    'branch,total',
    [...branches].sort().map((b) => [b, total(b)]),
  )
  const DOCKER_BUG = `FROM python:3.12
WORKDIR /app
COPY . .
RUN pip install -r requirements.txt
`
  const DOCKER_FIX = `FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
USER app
`
  const CONF_BUG = `    return {'day': env.get('DAY', '2026-01-01'), 'password': env.get('DB_PASSWORD', '${PW}')}
`
  const CONF_FIX = `    missing = [k for k in ('DAY', 'DB_PASSWORD') if not env.get(k)]
    if missing:
        raise SystemExit('넘겨 줘야 해요: ' + ' '.join(missing))
    return {'day': env['DAY'], 'password': env['DB_PASSWORD']}
`
  const LEAKS = ['.env', 'data', DUMP]
  const good = async (ws: { disk: Parameters<typeof readDocker>[0] }, tag: string) => {
    const img = findImage(await readDocker(ws.disk), tag)
    if (!img || imageSize(img) > 250_000_000) return null
    if (Object.keys(img.files).some((f) => LEAKS.some((l) => f === `/app/${l}` || f.startsWith(`/app/${l}/`))))
      return null
    const at = (re: RegExp) => img.layers.findIndex((l) => re.test(l.createdBy))
    const pip = at(/pip3? install/)
    const code = at(/^COPY .*(\. \.|settle\.py)/)
    if (pip < 0 || code < pip || at(/^USER (?!root\b|0\b)/) < 0) return null
    return img.files['/app/conf.py']?.includes(PW) ? null : img
  }
  return {
    id: 'black-image-diet',
    title: '비밀번호까지 들어 있는 1GB',
    summary:
      '정산 이미지가 1GB 가 넘고, 고객 자료와 비밀번호가 안에 들어 있다. 받는 데만 5분이다. 넣지 말 것을 빼고, 가볍게 다시 만들어 레지스트리에 올린다.',
    rank: 'mid',
    skill: 'Docker · Python',
    chapter: 'docker-images',
    culture: '이미지에는 코드만 넣고 자료와 비밀번호는 돌릴 때 준다',
    names: ['.dockerignore', 'black-settle:1.1', 'black-settle:1.2', 'registry.corp.local/black/settle:1.2'],
    order: '이미지가 크면 든든하잖아. 다 들어 있으니까. 비밀번호도 안에 있으면 안 잃어버리고. 뭐가 문제야?',
    advice:
      '이미지는 받을 수 있는 사람 모두의 것이에요. 그 안의 .env 도요. `COPY . .` 는 폴더를 통째로 넣으니 무엇을 뺄지 .dockerignore 로 정해요. 그리고 자주 바뀌는 코드는 맨 뒤에 넣어야 다시 만들 때 빨라요.',
    done: [
      '1GB 가 200MB 로? 나머지 800MB 는 어디다 뒀어? 고객 자료라고? …못 들은 걸로 하지.',
      '밖으로 나간 이미지에 있던 비밀번호는 바꿔야 해요. 지웠다고 없던 일이 되진 않아요.',
    ],
    files: {
      ...ANSWERS,
      'data/raw/old.csv': csv(
        'id,branch,amount',
        range(300).map((i) => [i, branches[i % 2]!, 100]),
      ),
      '.env': `DB_PASSWORD=${PW}\n`,
      [DUMP]: range(60)
        .map((i) => `INSERT INTO t VALUES (${i}, 'secret-${i}');`)
        .join('\n'),
      'test_conf.py': `"""conf.py 테스트. 실행: python3 test_conf.py (테스트는 고치지 마세요)"""
import inspect

import conf

assert conf.load({'DAY': '2026-01-02', 'DB_PASSWORD': 'x'}) == {'day': '2026-01-02', 'password': 'x'}
for env in ({}, {'DAY': '2026-01-02'}, {'DB_PASSWORD': 'x'}, {'DAY': '', 'DB_PASSWORD': 'x'}):
    try:
        conf.load(env)
    except SystemExit as e:
        assert e.code not in (0, None), '실패로 끝나야 해요'
    else:
        raise AssertionError(f'빠졌는데 그냥 돌아요: {env}')
assert 'hell-' not in inspect.getsource(conf), '코드에 비밀번호가 있으면 이미지에도 있어요'
print('OK — conf')
`,
    },
    setup: [
      { prepare: (disk, dir) => disk.writeText(`${dir}/data/raw/${DAY}.csv`, csv('id,branch,amount', rows)) },
      repo('feat: 정산 이미지', {
        Dockerfile: `${DOCKER_BUG}CMD ["python", "settle.py"]\n`,
        'requirements.txt': 'requests==2.32.3\npandas==2.2.3\n',
        '.gitignore': `.env\ndata/\n${DUMP}\nanswers/\n`,
        'conf.py': `"""돌릴 때 받는 값."""


def load(env):
${CONF_BUG}`,
        'settle.py': `"""하루치 지점별 합계. /data/raw/<날짜>.csv 를 읽어 /data/out/<날짜>.csv 로."""
import csv
import os

import conf

settings = conf.load(os.environ)
totals = {}
for row in csv.DictReader(open(f"/data/raw/{settings['day']}.csv", encoding='utf-8')):
    totals[row['branch']] = totals.get(row['branch'], 0) + int(row['amount'])
OUT = '/app/out'
os.makedirs(OUT, exist_ok=True)
with open(f"{OUT}/{settings['day']}.csv", 'w', encoding='utf-8') as f:
    f.write('branch,total\\n')
    for branch in sorted(totals):
        f.write(f'{branch},{totals[branch]}\\n')
print(settings['day'], '지점', len(totals), '곳 저장')
`,
      }),
    ],
    steps: [
      lookUp(
        '지금 이미지를 black-settle:1.0 으로 만들어 안을 보고, 있으면 안 되는 이름 셋 (비밀번호 · 자료 폴더 · DB 덤프)',
        'leaks.txt',
        LEAKS,
        {
          sh: ['docker build -t black-settle:1.0 .', 'docker images', 'docker run --rm black-settle:1.0 ls -a'],
          hint: '`docker build -t black-settle:1.0 .` 다음 `docker images` (크기), `docker run --rm black-settle:1.0 ls -a` (안에 든 것)',
        },
        '저장소에서는 .gitignore 로 뺐지만 이미지는 폴더를 그대로 담는다. 받은 사람은 누구나 꺼내 볼 수 있다.',
      ),
      fixCode(
        '값이 없으면 지어내지 말고 멈추기, 비밀번호는 코드에서 빼기',
        'conf.py',
        'test_conf.py',
        CONF_BUG,
        CONF_FIX,
        '기본값을 없애고, 빠진 이름이 있으면 `raise SystemExit("…")` 로 끝내요. 빈 글자도 없는 것이에요.',
        '기본값이 있으면 DAY 를 빼먹은 날 1월 1일을 정산하고 성공이라고 한다. 시작하자마자 죽는 편이 낫다.',
      ),
      {
        label: `.dockerignore 만들기: ⟦.env, data/, ${DUMP}¦1번에서 찾은 셋을 이미지에서 빼기⟧`,
        hint: `한 줄에 하나씩: \`echo ".env" > .dockerignore\`, 다음 줄부터는 \`>>\``,
        check: LEAKS.map((contains) => ({ file: '.dockerignore', contains })),
        solve: [
          sh('echo ".env" > .dockerignore'),
          sh('echo "data/" >> .dockerignore'),
          sh(`echo "${DUMP}" >> .dockerignore`),
          sh('echo ".git" >> .dockerignore'),
        ],
        note: '.gitignore 와는 다른 파일이다. 빌드할 때 도커에 넘기는 재료에서 뺀다.',
      },
      {
        label: 'Dockerfile 을 고쳐 black-settle:1.1 만들기: 250MB 아래, 패키지 설치가 코드보다 먼저, root 아닌 USER',
        hint: '`FROM python:3.12-slim`, `COPY requirements.txt .` 다음 `RUN pip install --no-cache-dir -r requirements.txt`, 그다음 `COPY . .`, `USER app`. 고친 뒤 `docker build -t black-settle:1.1 .` 과 `docker images`',
        check: [{ state: async (ws) => !!(await good(ws, 'black-settle:1.1')) }],
        solve: [
          edit('Dockerfile', DOCKER_BUG, DOCKER_FIX),
          sh('docker build -t black-settle:1.1 .'),
          sh('docker images'),
        ],
        note: '층은 위에서부터 다시 쓴다. 코드를 맨 뒤에 두면 코드만 고쳤을 때 패키지를 다시 받지 않는다.',
      },
      {
        label: `settle.py 가 결과를 밖 (/data/out) 에 남기게 고치고 black-settle:1.2 로 ${DAY} 돌리기 → data/out/${DAY}.csv`,
        hint: `그냥 돌리면 성공이라는데 파일이 없어요. 컨테이너 안 (/app/out) 에 쓰고 \`--rm\` 으로 사라져서예요. OUT 을 고치고 1.2 로 다시 만든 뒤 \`docker run --rm -v ~/black/black-image-diet/data:/data -e DAY=${DAY} --env-file .env black-settle:1.2\``,
        check: [
          { file: `data/out/${DAY}.csv`, equals: OUT },
          { state: async (ws) => !!(await good(ws, 'black-settle:1.2')) },
        ],
        solve: [
          sh(`docker run --rm -v ~/black/black-image-diet/data:/data -e DAY=${DAY} --env-file .env black-settle:1.1`),
          sh('ls data'),
          edit('settle.py', "OUT = '/app/out'", "OUT = '/data/out'"),
          sh('docker build -t black-settle:1.2 .'),
          sh(`docker run --rm -v ~/black/black-image-diet/data:/data -e DAY=${DAY} --env-file .env black-settle:1.2`),
          sh(`cat data/out/${DAY}.csv`),
        ],
        note: '컨테이너가 끝나면 그 안의 파일도 끝난다. 남길 것은 볼륨에 쓴다. 1.2 를 만들 때 pip 줄은 CACHED 였다.',
      },
      {
        label: '사내 레지스트리에 registry.corp.local/black/settle:1.2 로 올리기',
        hint: '`docker tag black-settle:1.2 registry.corp.local/black/settle:1.2` 다음 `docker push registry.corp.local/black/settle:1.2`',
        check: [
          {
            state: async (ws) => {
              const img = await good(ws, 'black-settle:1.2')
              const there = (await readDocker(ws.disk)).registry['registry.corp.local/black/settle:1.2']
              return !!img && !!there && JSON.stringify(there).includes(img.id)
            },
          },
        ],
        solve: [
          sh('docker tag black-settle:1.2 registry.corp.local/black/settle:1.2'),
          sh('docker push registry.corp.local/black/settle:1.2'),
        ],
        note: 'latest 가 아니라 버전으로 올린다. 어느 코드가 돌고 있는지 이름만 보고 알 수 있어야 한다.',
      },
      saveWork(
        ['Dockerfile', '.dockerignore', 'conf.py', 'settle.py'],
        'fix: 이미지에서 자료와 비밀번호 빼기',
        '이미지를 다시 만들 수 있는 것은 저장소에 있는 파일뿐이다.',
      ),
    ],
  }
})

// ── 3. MongoDB: 문서마다 모양이 다르다 ──

export const mixedDocs = job((pick) => {
  const SHOP = pick('성수', '판교', '해운대', '송도')
  const shops = [SHOP, ...pick(['잠실', '목동'], ['분당', '광교'], ['서면', '남포'], ['부평', '구월'])]
  const base = pick(4100, 5200, 6300, 7400)
  const price = pick(1500, 1900, 2300, 2900)
  const odd = pick(7, 6, 9, 8)
  const again = pick([5, 17, 23], [3, 14], [8, 11, 20, 26], [2, 19, 27])
  const make = (i: number) => {
    const items = range(1 + (i % 3)).map((j) => ({
      sku: `S${1 + ((i * 3 + j) % 6)}`,
      qty: 1 + ((i + j * 2) % 4),
      price: price + 100 * ((i + j) % 5),
    }))
    return {
      no: `H-${base + i}`,
      shop: shops[(i * 2) % 3]!,
      at: `2026-0${3 + (i % 4)}-${two(1 + ((i * 7) % 28))}`,
      items,
    }
  }
  const orders = range(30).map(make)
  // The old app wrote qty as text; a retry wrote some orders twice.
  const asText = (i: number) => i % odd === 1 || i % odd === 4
  const docs = [
    ...orders.map((o, i) => ({
      _id: i + 1,
      ...o,
      items: o.items.map((x) => (asText(i) ? { ...x, qty: String(x.qty) } : x)),
    })),
    ...again.map((i, k) => ({
      _id: 101 + k,
      ...orders[i]!,
      items: orders[i]!.items.map((x) => (asText(i) ? { ...x, qty: String(x.qty) } : x)),
    })),
  ]
  const textDocs = docs.filter((d) => typeof d.items[0]!.qty === 'string').length
  const money = (list: typeof orders) => sum(list.flatMap((o) => o.items.map((x) => x.qty * x.price)))
  const revenue = money(orders.filter((o) => o.shop === SHOP))
  const M = (js: string) => `mongosh black --eval '${js}'`
  const FIX = `db.shop_orders.updateMany({ "items.qty": { $type: "string" } }, [{ $set: { items: { $map: { input: "$items", as: "x", in: { $mergeObjects: ["$$x", { qty: { $toInt: "$$x.qty" } }] } } } } }])`
  const RULE = `db.runCommand({ collMod: "shop_orders", validator: { $jsonSchema: { required: ["no", "items"], properties: { items: { bsonType: "array", items: { properties: { qty: { bsonType: ["int", "long", "double"] } } } } } } } })`
  const same = (ws: Parameters<typeof lookAt>[0]) => lookAt(ws)
  async function lookAt(ws: { disk: Parameters<typeof withMongo>[0] }) {
    return withMongo(ws.disk, (m) => m.docs(BLACK_MONGO_DB, 'shop_orders') as unknown as typeof docs)
  }
  const intact = (list: typeof docs) =>
    orders.every((o) => {
      const mine = list.filter((d) => d.no === o.no)
      return (
        mine.length > 0 &&
        mine.every(
          (d) =>
            d.shop === o.shop &&
            d.items.length === o.items.length &&
            d.items.every(
              (x, j) => x.sku === o.items[j]!.sku && x.price === o.items[j]!.price && Number(x.qty) === o.items[j]!.qty,
            ),
        )
      )
    })
  return {
    id: 'black-mixed-docs',
    title: '숫자인데 글자인 수량',
    summary:
      '주문을 MongoDB 에 담았더니 매출이 화면마다 다르다. 어떤 문서는 수량이 글자고, 어떤 주문은 두 번 들어 있다. 바로 세고, 고치고, 다시 못 들어오게 규칙을 건다.',
    rank: 'mid',
    skill: 'MongoDB',
    chapter: 'mongo-migration',
    culture: '스키마가 자유로운 DB 에도 꼭 지킬 모양은 DB 가 막게 한다',
    names: ['shop_orders'],
    order: 'MongoDB 가 좋은 게 뭐야. 아무거나 넣어도 된다는 거잖아. 그래서 아무거나 넣었지. 뭐가 문제야.',
    advice: `아무거나 넣을 수 있으면 언젠가 아무거나 들어가요. 수량이 "3" 이면 더하기에서 빠져요. ${SHOP} 매출부터 바로 세어 보고, 고친 다음에는 규칙 (validator) 과 고유 인덱스로 막아요.`,
    done: [
      '화면 셋이 다 같은 숫자네. 제일 큰 숫자로 보고했었는데. 내일은 어떻게 내리지?',
      '자유로운 스키마는 규칙이 없다는 뜻이 아니라, 규칙을 우리가 정한다는 뜻이에요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('docs: 처음', { 'README.md': '# 주문 DB (MongoDB black)\n' }),
      { mongo: { coll: 'shop_orders', docs } },
    ],
    steps: [
      lookUp(
        '수량 (items.qty) 이 글자로 든 문서 수',
        'text.txt',
        [textDocs],
        { sh: [M('db.shop_orders.countDocuments({ "items.qty": { $type: "string" } })')] },
        '눈으로 보면 3 과 "3" 은 비슷하다. $type 으로 물어야 보인다.',
      ),
      {
        label: '글자 수량을 모두 숫자로 (주문 수와 나머지 값은 그대로)',
        hint: `배열 안을 한 칸씩 고쳐요: \`${M(FIX)}\``,
        check: [
          { mongo: { coll: 'shop_orders', filter: { 'items.qty': { $type: 'string' } }, count: 0 } },
          { state: async (ws) => intact(await same(ws)) },
        ],
        solve: [sh(M(FIX))],
        note: '파이프라인으로 고치면 문서의 지금 값을 읽어 바꿀 수 있다. 앱으로 다 꺼내 하나씩 고치는 것보다 안전하고 빠르다.',
      },
      lookUp(
        '두 번 들어 있는 주문 번호 (no) 모두',
        'twice.txt',
        again.map((i) => orders[i]!.no),
        {
          sh: [
            M(
              'db.shop_orders.aggregate([{ $group: { _id: "$no", n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $sort: { _id: 1 } }])',
            ),
          ],
        },
        '저장이 늦어지자 앱이 한 번 더 넣었다. _id 가 달라서 MongoDB 는 다른 문서로 본다.',
      ),
      {
        label: '겹친 주문은 나중에 들어온 것 (_id 가 큰 쪽) 만 지우기',
        hint: `겹친 번호의 _id 를 보고 (\`${M(`db.shop_orders.find({ no: "${orders[again[0]!]!.no}" })`)}\`) 큰 쪽만: \`${M('db.shop_orders.deleteMany({ _id: { $gt: 100 } })')}\``,
        check: [
          {
            state: async (ws) => {
              const list = await same(ws)
              return list.length === orders.length && intact(list) && list.every((d) => d._id <= 100)
            },
          },
        ],
        solve: [
          sh(M(`db.shop_orders.find({ no: "${orders[again[0]!]!.no}" })`)),
          sh(M('db.shop_orders.deleteMany({ _id: { $gt: 100 } })')),
        ],
        note: '지우기 전에 같은 조건으로 먼저 찾아본다. 지운 뒤의 문서 수가 주문 수와 같아야 한다.',
      },
      lookUp(
        `${SHOP} 매장의 진짜 매출 (수량 × 가격의 합)`,
        'revenue.txt',
        [revenue],
        {
          sh: [
            M(
              `db.shop_orders.aggregate([{ $match: { shop: "${SHOP}" } }, { $unwind: "$items" }, { $group: { _id: "$shop", total: { $sum: { $multiply: ["$items.qty", "$items.price"] } } } }])`,
            ),
          ],
        },
        '$unwind 가 배열을 줄로 편다. 그 전에 $match 로 줄여야 일이 적다.',
      ),
      {
        label: '같은 주문 번호가 다시 못 들어오게 no 에 고유 인덱스',
        hint: `\`${M('db.shop_orders.createIndex({ no: 1 }, { unique: true })')}\``,
        check: [{ mongoIndex: { coll: 'shop_orders', fields: ['no'], unique: true } }],
        solve: [sh(M('db.shop_orders.createIndex({ no: 1 }, { unique: true })'))],
        note: '겹친 것이 남아 있으면 이 인덱스는 만들어지지 않는다. 치우는 일이 먼저다.',
      },
      {
        label: '매장 화면 (한 매장의 최근 주문) 이 쓸 인덱스: shop, 그다음 at 내림차순',
        hint: `\`${M('db.shop_orders.createIndex({ shop: 1, at: -1 })')}\`. 쓰이는지는 \`.explain()\` 으로 봐요.`,
        check: [{ mongoIndex: { coll: 'shop_orders', fields: ['shop', 'at'] } }],
        solve: [
          sh(M('db.shop_orders.createIndex({ shop: 1, at: -1 })')),
          sh(
            M(
              `db.shop_orders.find({ shop: "${SHOP}" }).sort({ at: -1 }).limit(5).explain("executionStats").executionStats`,
            ),
          ),
        ],
        note: '같은 값으로 고르는 칸이 앞, 줄 세우는 칸이 뒤. 그러면 따로 정렬하지 않는다.',
      },
      {
        label: '수량이 숫자가 아니면 DB 가 거절하게 규칙 (validator) 걸기',
        hint: `\`${M(RULE)}\``,
        check: [
          {
            state: (ws) =>
              withMongo(ws.disk, (m) => {
                const v = m.validation(BLACK_MONGO_DB, 'shop_orders')
                if (!v || v.action !== 'error') return false
                const bad = { no: 'x', shop: 'x', at: '2026-01-01', items: [{ sku: 'S1', qty: '3', price: 1 }] }
                const fine = { ...bad, items: [{ sku: 'S1', qty: 3, price: 1 }] }
                m.seed('black_try', 'x', [bad])
                const refused = m.invalidDocs('black_try', 'x', v.validator).length === 1
                m.seed('black_try', 'y', [fine])
                const taken = m.invalidDocs('black_try', 'y', v.validator).length === 0
                for (const c of ['x', 'y']) m.callColl('black_try', c, 'drop', [])
                return refused && taken
              }),
          },
        ],
        solve: [
          sh(M(RULE)),
          sh(M('db.shop_orders.insertOne({ no: "H-1", items: [{ sku: "S1", qty: "3", price: 1 }] })')),
        ],
        note: `이제 글자 수량은 저장되지 않는다. ${josa('앱', '은', '는')} 실패를 보고 고치게 된다. 조용히 들어가는 것보다 낫다.`,
      },
    ],
  }
})

export const toolsMid1 = [walletOrder, imageDiet, mixedDocs]
