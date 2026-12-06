import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/** Engram's classifier: a Kafka consumer group reading conversation.created (a simulation in the player's home folder). */
export const LAG_DIR = `${HOME}/engram-classifier`
export const KAFKA_PY_PATH = `${LAG_DIR}/kafka.py`
export const CLASSIFY_PATH = `${LAG_DIR}/classify.py`
export const CONSUME = `${LAG_DIR}/consume.py`
export const LAG_TOOL = `${LAG_DIR}/lag.py`
export const TEST = `${LAG_DIR}/test_consumer.py`
export const CONFIG = `${LAG_DIR}/config.json`
export const STATE = `${LAG_DIR}/kafka/state.json`
export const DLQ = `${LAG_DIR}/kafka/dlq.log`
export const RESULTS = `${LAG_DIR}/out/results.jsonl`

export const PARTITIONS = 4
/** The broken message from the new app version: no text. */
export const POISON = { partition: 2, offset: 37, id: 'p2-00037' }
/** Where the group stood this morning: partition 2 stuck on the broken message's batch since last night. */
export const START = { end: [220, 210, 320, 230], committed: [120, 110, 20, 130] }

/** Every 10 minutes, per partition. */
export const INCOMING = 60
/** Messages one consumer handles in 10 minutes. */
export const PER_CONSUMER = 200
export const CHANNELS = ['app', 'web', 'kakao']
export const TEXTS = [
  '2호선 지연 언제 풀려요?',
  '정기권 환불하고 싶어요',
  '앱에서 버스 도착 시간이 안 떠요',
  '지갑을 두고 내렸어요 분실물 어디서 찾아요?',
  '출근길 혼잡도 어디서 봐요?',
  '결제가 두 번 됐어요 환불 부탁해요',
  '신분당선 지연 안내 좀 해 주세요',
  '앱이 자꾸 꺼져요',
]

export const KAFKA_PY = `"""사내 Kafka 흉내 (토픽 conversation.created, 컨슈머 그룹 engram-classifier). 고치지 마세요.

파티션은 4개. consume.py 를 한 번 돌릴 때마다 10분이 흐르고, 그동안 파티션마다 새 대화가 들어온다.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(HERE, 'kafka', 'state.json')
DLQ = os.path.join(HERE, 'kafka', 'dlq.log')
PARTITIONS = 4
INCOMING = ${INCOMING}  # 10분 동안 파티션마다 들어오는 대화 수

CHANNELS = [${CHANNELS.map((c) => `'${c}'`).join(', ')}]
TEXTS = [
${TEXTS.map((t) => `    '${t}',`).join('\n')}
]


def _load():
    with open(STATE, encoding='utf-8') as f:
        return json.load(f)


def _save(state):
    with open(STATE, 'w', encoding='utf-8') as f:
        json.dump(state, f)


def message(partition, offset):
    mid = f'p{partition}-{offset:05d}'
    if (partition, offset) == (${POISON.partition}, ${POISON.offset}):
        return {'id': mid, 'channel': 'app', 'text': None}  # 새 앱 버전이 보낸 깨진 메시지
    return {'id': mid, 'channel': CHANNELS[(partition + offset) % 3], 'text': TEXTS[(offset * 7 + partition) % len(TEXTS)]}


def tick():
    """10분이 흐른다: 파티션마다 새 대화가 들어온다."""
    state = _load()
    state['end'] = [e + INCOMING for e in state['end']]
    _save(state)


def fetch(partition, max_count):
    """커밋된 위치부터 최대 max_count 개. [(offset, message), ...]"""
    state = _load()
    start = state['committed'][partition]
    end = min(state['end'][partition], start + max_count)
    return [(o, message(partition, o)) for o in range(start, end)]


def commit(partition, next_offset):
    """여기까지 처리했다고 기록한다 (다음에 읽을 위치)."""
    state = _load()
    state['committed'][partition] = next_offset
    _save(state)


def lag():
    state = _load()
    return [e - c for e, c in zip(state['end'], state['committed'])]


def send_dlq(msg, reason):
    """처리할 수 없는 메시지를 격리한다 (dead letter queue). 나중에 사람이 본다."""
    os.makedirs(os.path.dirname(DLQ), exist_ok=True)
    with open(DLQ, 'a', encoding='utf-8') as f:
        f.write(json.dumps({'id': msg['id'], 'reason': reason}, ensure_ascii=False) + '\\n')
`

export const CLASSIFY_PY = `"""대화 분류기 (규칙 기반). 고치지 마세요."""

RULES = [
    ('환불', '환불'),
    ('분실', '분실물'),
    ('지연', '지연'),
    ('앱', '앱오류'),
]


def classify(text):
    if not isinstance(text, str) or not text.strip():
        raise ValueError('빈 대화는 분류할 수 없어요')
    for word, label in RULES:
        if word in text:
            return label
    return '기타'
`

const HANDLE_TODO = `def handle(msg, done):
    """메시지 하나를 분류해 결과에 남긴다. done: 이미 처리한 id 들."""
    # TODO 1: 깨진 메시지(text 가 없음)는 classify 가 ValueError 를 낸다. 여기서 죽으면 파티션 전체가 멈춘다.
    #         kafka.send_dlq(msg, 이유) 로 격리하고 넘어간다.
    # TODO 2: 컨슈머가 죽었다 살아나면 커밋 안 된 메시지를 또 받는다. 이미 처리한 id 면 다시 쓰지 않는다 (멱등).
    label = classify(msg['text'])
    write_result(msg['id'], label)
    done.add(msg['id'])
`

const HANDLE_DONE = `def handle(msg, done):
    """메시지 하나를 분류해 결과에 남긴다. done: 이미 처리한 id 들."""
    if msg['id'] in done:
        return  # 재시작으로 또 받은 메시지: 이미 처리했다
    try:
        label = classify(msg['text'])
    except ValueError as e:
        kafka.send_dlq(msg, str(e))  # 깨진 메시지는 격리하고, 파티션은 계속 흐르게
    else:
        write_result(msg['id'], label)
    done.add(msg['id'])
`

export const CONSUME_PY = `"""Engram 분류기 컨슈머. 실행 한 번 = 10분 동안 돌기. 실행: python3 consume.py

컨슈머 수는 config.json 의 consumers. 컨슈머 하나는 10분에 대화 200개를 처리한다.
"""
import json
import os

import kafka
from classify import classify

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, 'config.json')
RESULTS = os.path.join(HERE, 'out', 'results.jsonl')
PER_CONSUMER = ${PER_CONSUMER}


def write_result(mid, label):
    os.makedirs(os.path.dirname(RESULTS), exist_ok=True)
    with open(RESULTS, 'a', encoding='utf-8') as f:
        f.write(json.dumps({'id': mid, 'label': label}, ensure_ascii=False) + '\\n')


def load_done():
    try:
        with open(RESULTS, encoding='utf-8') as f:
            return {json.loads(line)['id'] for line in f if line.strip()}
    except FileNotFoundError:
        return set()


${HANDLE_TODO}

def assignments(consumers):
    """파티션을 컨슈머들에게 나눠 준다. 컨슈머가 파티션보다 많으면 남는 컨슈머는 논다."""
    return [[p for p in range(kafka.PARTITIONS) if p % consumers == i] for i in range(consumers)]


def run():
    with open(CONFIG, encoding='utf-8') as f:
        consumers = json.load(f)['consumers']
    kafka.tick()
    done = load_done()
    for parts in assignments(consumers):
        if not parts:
            continue
        budget = PER_CONSUMER // len(parts)  # 맡은 파티션들에 나눠 쓴다
        for p in parts:
            batch = kafka.fetch(p, budget)
            for offset, msg in batch:
                handle(msg, done)
            if batch:
                kafka.commit(p, batch[-1][0] + 1)  # 배치를 다 처리하고 나서 커밋


if __name__ == '__main__':
    run()
    lags = kafka.lag()
    print('LAG  ' + '  '.join(f'p{p}={n}' for p, n in enumerate(lags)) + f'  (합계 {sum(lags)})')
`

export const LAG_PY = `"""컨슈머 그룹 상태 보기 (kafka-consumer-groups --describe 흉내). 실행: python3 lag.py"""
import json
import os

import kafka

HERE = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(HERE, 'config.json'), encoding='utf-8') as f:
    consumers = json.load(f)['consumers']
state = kafka._load()
print(f"{'GROUP':20}{'PARTITION':>10}{'CURRENT-OFFSET':>16}{'LOG-END-OFFSET':>16}{'LAG':>8}")
for p in range(kafka.PARTITIONS):
    c, e = state['committed'][p], state['end'][p]
    print(f"{'engram-classifier':20}{p:>10}{c:>16}{e:>16}{e - c:>8}")
print(f'컨슈머 {consumers}개 · 파티션 {kafka.PARTITIONS}개 · 10분에 파티션마다 {kafka.INCOMING}건씩 들어옴')
if consumers > kafka.PARTITIONS:
    print(f'주의: 컨슈머 {consumers - kafka.PARTITIONS}개는 맡을 파티션이 없어 놀고 있어요')
`

export const TEST_PY = `"""handle() 테스트. 실행: python3 test_consumer.py (테스트는 고치지 마세요)"""
import json
import os
import shutil
import sys

import consume
import kafka

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
TMP = os.path.join(HERE, 'tmp-test')
shutil.rmtree(TMP, ignore_errors=True)
kafka.DLQ = os.path.join(TMP, 'dlq.log')
consume.RESULTS = os.path.join(TMP, 'results.jsonl')


def lines(path):
    try:
        with open(path, encoding='utf-8') as f:
            return [json.loads(line) for line in f if line.strip()]
    except FileNotFoundError:
        return []


done = set()
good = {'id': 't-1', 'channel': 'app', 'text': '2호선 지연 언제 풀려요?'}
bad = {'id': 't-2', 'channel': 'app', 'text': None}

# 1. 깨진 메시지가 와도 컨슈머는 죽지 않고, 메시지는 DLQ 로 간다
consume.handle(bad, done)
assert [m['id'] for m in lines(kafka.DLQ)] == ['t-2'], '깨진 메시지는 kafka.send_dlq 로 격리해야 해요'
assert lines(consume.RESULTS) == [], '깨진 메시지를 결과에 쓰면 안 돼요'

# 2. 정상 메시지는 분류된다
consume.handle(good, done)
assert lines(consume.RESULTS) == [{'id': 't-1', 'label': '지연'}]

# 3. 같은 메시지를 또 받아도 (재시작) 결과는 한 줄
consume.handle(good, done)
consume.handle(bad, done)
assert len(lines(consume.RESULTS)) == 1, '이미 처리한 메시지를 또 쓰면 분류 통계가 부풀어요 (멱등하게)'
assert len(lines(kafka.DLQ)) == 1, '이미 격리한 메시지를 또 격리하면 안 돼요'

shutil.rmtree(TMP, ignore_errors=True)
print('OK — 테스트 3개 통과')
`

const CONFIG_START = '{\n  "consumers": 1\n}\n'

const README = `# engram-classifier

conversation.created 를 읽어 대화를 분류하는 컨슈머 그룹 (engram-classifier).

| 파일 | 하는 일 |
| --- | --- |
| consume.py | 컨슈머 (한 번 실행 = 10분) |
| config.json | 컨슈머 수 |
| lag.py | 파티션별 처리 위치 · 밀린 양 (고치지 마세요) |
| classify.py | 분류 규칙 (고치지 마세요) |
| kafka.py | Kafka 흉내 (고치지 마세요) |
| test_consumer.py | 테스트 |
| out/results.jsonl | 분류 결과 |
| kafka/dlq.log | 격리된 메시지 |
`

const LABELS = ['지연', '환불', '앱오류', '분실물', '기타']

/** Results for everything the group committed before this morning. */
function seedResults(): string {
  const rows: string[] = []
  for (let p = 0; p < PARTITIONS; p++)
    for (let o = 0; o < START.committed[p]!; o++)
      rows.push(
        JSON.stringify({ id: `p${p}-${String(o).padStart(5, '0')}`, label: LABELS[(o * 3 + p) % LABELS.length] }),
      )
  return rows.join('\n') + '\n'
}

async function prepare(disk: Disk) {
  const files: Record<string, string> = {
    [KAFKA_PY_PATH]: KAFKA_PY,
    [CLASSIFY_PATH]: CLASSIFY_PY,
    [CONSUME]: CONSUME_PY,
    [LAG_TOOL]: LAG_PY,
    [TEST]: TEST_PY,
    [CONFIG]: CONFIG_START,
    [`${LAG_DIR}/README.md`]: README,
    [STATE]: JSON.stringify(START) + '\n',
    [RESULTS]: seedResults(),
  }
  for (const [path, text] of Object.entries(files)) {
    if (await disk.exists(path)) continue
    await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    await disk.writeText(path, text)
  }
}

export async function readState(disk: Disk): Promise<{ end: number[]; committed: number[] } | null> {
  try {
    return JSON.parse(await disk.readText(STATE))
  } catch {
    return null
  }
}

async function idsIn(disk: Disk, path: string): Promise<string[]> {
  const text = await disk.readText(path).catch(() => '')
  const out: string[] = []
  for (const line of text.split('\n')) {
    try {
      if (line.trim()) out.push(JSON.parse(line).id)
    } catch {
      // not a record
    }
  }
  return out
}

export async function consumers(disk: Disk): Promise<number | null> {
  try {
    const n = JSON.parse(await disk.readText(CONFIG)).consumers
    return typeof n === 'number' ? n : null
  } catch {
    return null
  }
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

/** The consumer survives a broken message and is idempotent (the tests and the simulator untouched). */
async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  for (const [path, text] of [
    [TEST, TEST_PY],
    [KAFKA_PY_PATH, KAFKA_PY],
    [CLASSIFY_PATH, CLASSIFY_PY],
    [LAG_TOOL, LAG_PY],
  ] as const)
    if (!(await unchanged(ws, path, text))) return false
  return true
}

/** One consumer per partition: fewer can't keep up, more sit idle. */
async function scaled(ws: Workspace): Promise<boolean> {
  return (await consumers(ws.disk)) === PARTITIONS
}

/** Caught up: no lag anywhere, the broken message parked in the DLQ, and every other message classified. */
async function drained(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === CONSUME && r.exitCode === 0)) return false
  const state = await readState(ws.disk)
  if (!state || state.end.some((e, p) => state.committed[p] !== e)) return false
  const dlq = new Set(await idsIn(ws.disk, DLQ))
  if (!dlq.has(POISON.id)) return false
  const done = new Set(await idsIn(ws.disk, RESULTS))
  const total = state.committed.reduce((a, b) => a + b, 0)
  return done.size + dlq.size === total && !done.has(POISON.id)
}

/** When time runs out: the data team fixes the consumer, scales it out and lets it catch up. */
export async function recoverConsumerLag(disk: Disk) {
  await prepare(disk)
  const code = await disk.readText(CONSUME).catch(() => CONSUME_PY)
  if (code.includes(HANDLE_TODO)) await disk.writeText(CONSUME, code.replace(HANDLE_TODO, HANDLE_DONE))
  await disk.writeText(CONFIG, `{\n  "consumers": ${PARTITIONS}\n}\n`)
  const state = (await readState(disk)) ?? START
  const results = await disk.readText(RESULTS).catch(() => '')
  const done = new Set(await idsIn(disk, RESULTS))
  const extra: string[] = []
  for (let p = 0; p < PARTITIONS; p++)
    for (let o = state.committed[p]!; o < state.end[p]!; o++) {
      const id = `p${p}-${String(o).padStart(5, '0')}`
      if (id !== POISON.id && !done.has(id)) extra.push(JSON.stringify({ id, label: '기타' }))
    }
  if (extra.length) await disk.writeText(RESULTS, results + extra.join('\n') + '\n')
  if (!(await idsIn(disk, DLQ)).includes(POISON.id) && state.committed[POISON.partition]! <= POISON.offset) {
    const dlq = await disk.readText(DLQ).catch(() => '')
    await disk.writeText(DLQ, dlq + JSON.stringify({ id: POISON.id, reason: '빈 대화는 분류할 수 없어요' }) + '\n')
  }
  await disk.writeText(STATE, JSON.stringify({ end: state.end, committed: state.end }) + '\n')
}

export const consumerLag: MissionDef = {
  id: 'engram-consumer-lag',
  title: '[긴급] Engram Consumer Lag 폭증',
  summary:
    '분류 대시보드의 Consumer Lag 이 치솟았다. 깨진 메시지 하나에 컨슈머가 계속 죽고, 컨슈머 하나로는 들어오는 속도도 못 따라간다. 2시간 안에 따라잡는다.',
  rank: '시니어',
  skill: 'Kafka · Python',
  service: 'Engram',
  from: 'devil',
  chapter: 'event-consumer-lag',
  parSeconds: 600,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'poison',
      label: '깨진 메시지를 DLQ 로 격리하고, 같은 메시지는 한 번만 처리 (test_consumer.py)',
      hint: "`cd ~/engram-classifier` → `python3 lag.py` → `python3 consume.py` 로 어디서 죽는지 봐요. `code consume.py` 의 `handle`: 처음에 `if msg['id'] in done: return`, 분류는 `try:` 로 감싸고 `except ValueError as e:` 에서 `kafka.send_dlq(msg, str(e))`. 그다음 `python3 test_consumer.py`.",
      check: testsPassed,
    },
    {
      id: 'scale',
      label: '컨슈머를 파티션 수만큼 늘리기 (config.json)',
      hint: '`python3 lag.py`: 파티션 4개에 컨슈머 1개. 10분에 파티션마다 60건(합계 240건)이 들어오는데 컨슈머 하나는 200건뿐이라 못 따라가요. `code config.json` 에서 `"consumers": 4`. 파티션보다 많으면 남는 컨슈머는 놀아요.',
      check: scaled,
    },
    {
      id: 'drain',
      label: 'Lag 0 까지 따라잡기 (python3 consume.py 반복)',
      hint: '`python3 consume.py` 를 lag 합계가 0 이 될 때까지 몇 번 더 돌려요. 깨진 메시지는 `cat kafka/dlq.log` 에 있어야 해요.',
      check: drained,
    },
  ],

  solution: [
    {
      title: '어디가 밀렸나',
      commands: ['cd ~/engram-classifier', 'python3 lag.py', 'python3 consume.py'],
      text: '파티션 2 가 어젯밤부터 그대로다. consume.py 는 p2-00037 에서 ValueError 로 죽는다: 새 앱 버전이 text 없는 메시지를 보냈다. 죽을 때마다 그 앞 메시지들은 커밋이 안 돼서 또 처리된다.',
    },
    {
      title: '죽지 않는 컨슈머',
      commands: ['cat test_consumer.py'],
      edit: { file: CONSUME, find: HANDLE_TODO, replace: HANDLE_DONE },
      text: '처리할 수 없는 메시지는 DLQ 로 격리하고 넘어간다. 이미 처리한 id 는 건너뛴다(멱등). 이제 재시작돼도 결과가 두 번 쓰이지 않는다.',
    },
    {
      title: '테스트',
      commands: ['python3 test_consumer.py'],
      text: '"OK — 테스트 3개 통과".',
    },
    {
      title: '컨슈머 늘리기',
      edit: { file: CONFIG, find: CONFIG_START, replace: `{\n  "consumers": ${PARTITIONS}\n}\n` },
      text: '파티션 4개에 컨슈머 4개: 하나가 파티션 하나씩. 컨슈머 그룹은 파티션보다 많이 늘려도 빨라지지 않는다.',
    },
    {
      title: '따라잡기',
      commands: [
        'python3 consume.py',
        'python3 consume.py',
        'python3 consume.py',
        'python3 lag.py',
        'cat kafka/dlq.log',
      ],
      text: '파티션마다 10분에 200건 처리, 60건 유입: 세 번이면 lag 0. 깨진 메시지는 DLQ 에서 앱 팀과 같이 본다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '분류 대시보드 Consumer Lag 이 미쳤다. 상담 대화가 몇 시간째 분류가 안 돼서 상담팀이 손으로 나누고 있어. 2시간 안에 따라잡아. ~/engram-classifier',
      },
      {
        from: 'angel',
        text: '`python3 lag.py` 로 어느 파티션이 밀렸는지부터 봐요. 컨슈머가 왜 죽는지, 몇 개가 돌고 있는지도요. 바탕화면 Kafka 앱의 업무 시뮬레이션 탭을 켜 두면 Lag 이 줄어드는 게 바로 보여요',
      },
    ],
    steps: {
      poison: [
        {
          from: 'angel',
          text: '이제 안 죽네요! 그런데 컨슈머 하나로는 들어오는 속도도 못 따라가요. lag.py 를 다시 봐요.',
        },
      ],
      scale: [{ from: 'angel', text: '파티션 4개에 컨슈머 4개. 이제 consume.py 를 몇 번 돌려 따라잡아요.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '…따라잡았군. 깨진 메시지 하나가 파티션 전체를 세운다. 그래서 DLQ 가 있는 거야. 앱 팀엔 내가 말해 두지.',
      },
      { from: 'angel', text: 'Lag 0! 상담팀이 이제 손으로 안 나눠도 된대요' },
    ],
  },
}
