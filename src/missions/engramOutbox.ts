import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/** Engram: the data platform team's conversation pipeline (a small Python service in the player's home folder). */
export const ENGRAM_DIR = `${HOME}/engram`
export const STORE = `${ENGRAM_DIR}/store.py`
export const BUS = `${ENGRAM_DIR}/bus.py`
export const INGEST = `${ENGRAM_DIR}/ingest.py`
export const RELAY = `${ENGRAM_DIR}/relay.py`
export const CHECK_SYNC = `${ENGRAM_DIR}/check_sync.py`
export const BACKFILL = `${ENGRAM_DIR}/backfill.py`
export const TEST = `${ENGRAM_DIR}/test_outbox.py`
export const DB_JSON = `${ENGRAM_DIR}/data/db.json`
export const INBOX = `${ENGRAM_DIR}/inbox/today.json`
export const EVENTS_LOG = `${ENGRAM_DIR}/events/conversation.created.log`
export const KAFKA_STATUS = `${ENGRAM_DIR}/status/kafka.txt`

export const STORE_PY = `"""Engram 저장소 (사내 DB 흉내). 이 파일은 고치지 마세요.

data/db.json 한 파일에 테이블이 들어 있다.
transaction() 안의 변경은 블록이 끝날 때 한꺼번에 반영되고, 중간에 에러가 나면 하나도 반영되지 않는다.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(HERE, 'data', 'db.json')


class DuplicateKey(Exception):
    """같은 id 가 이미 있을 때."""


def _load():
    try:
        with open(DB_PATH, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {'conversations': [], 'outbox': []}


def _save(data):
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with open(DB_PATH, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def select(table):
    """테이블의 모든 행 (커밋된 것만)."""
    return _load().get(table, [])


class Transaction:
    def __enter__(self):
        self.data = _load()
        return self

    def insert(self, table, row):
        rows = self.data.setdefault(table, [])
        if any(r['id'] == row['id'] for r in rows):
            raise DuplicateKey(f"{table}: id {row['id']} 가 이미 있어요")
        rows.append(dict(row))

    def update(self, table, id, **changes):
        for r in self.data.get(table, []):
            if r['id'] == id:
                r.update(changes)
                return
        raise KeyError(f'{table}: id {id} 없음')

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            _save(self.data)  # 커밋
        return False  # 에러가 났으면 아무것도 쓰지 않고(롤백) 에러를 그대로 올린다


def transaction():
    return Transaction()
`

export const BUS_PY = `"""사내 Kafka 흉내. 이 파일은 고치지 마세요.

publish() 는 events/<토픽>.log 에 이벤트를 한 줄씩 남긴다.
status/kafka.txt 에 up 이 적혀 있지 않으면 BusError.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
STATUS = os.path.join(HERE, 'status', 'kafka.txt')
LOG_DIR = os.path.join(HERE, 'events')


class BusError(Exception):
    """브로커에 닿지 못했을 때."""


def _up():
    try:
        with open(STATUS, encoding='utf-8') as f:
            return f.read().strip() == 'up'
    except FileNotFoundError:
        return False


def publish(topic, event):
    if not _up():
        raise BusError('kafka: broker not available')
    os.makedirs(LOG_DIR, exist_ok=True)
    with open(os.path.join(LOG_DIR, topic + '.log'), 'a', encoding='utf-8') as f:
        f.write(json.dumps(event, ensure_ascii=False) + '\\n')


def published(topic):
    """지금까지 그 토픽으로 나간 이벤트들."""
    try:
        with open(os.path.join(LOG_DIR, topic + '.log'), encoding='utf-8') as f:
            return [json.loads(line) for line in f if line.strip()]
    except FileNotFoundError:
        return []
`

const SAVE_TODO = `def save_conversation(conv):
    """대화를 저장하고, 이벤트가 '언젠가 반드시' 나가게 한다."""
    # TODO: 지금은 DB 저장과 Kafka 발행이 따로 논다. 저장한 뒤 발행 전에 죽으면 이벤트는 영영 사라진다.
    #       같은 트랜잭션 안에서 outbox 테이블에도 outbox_row(conv) 를 남기고, 발행은 relay.py 에 맡긴다.
    with transaction() as tx:
        tx.insert('conversations', conv)
    publish(TOPIC, event_of(conv))
`

const SAVE_DONE = `def save_conversation(conv):
    """대화를 저장하고, 이벤트가 '언젠가 반드시' 나가게 한다."""
    with transaction() as tx:
        tx.insert('conversations', conv)
        tx.insert('outbox', outbox_row(conv))  # 같은 트랜잭션: 둘 다 남거나, 둘 다 안 남는다
`

export const INGEST_PY = `"""오늘 들어온 대화(inbox/today.json)를 Engram 에 저장한다. 실행: python3 ingest.py

저장한 대화는 conversation.created 이벤트로 알려야 분류 · 라우팅 팀이 받아 간다.
"""
import json
import os
import sys

from bus import publish
from store import select, transaction

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
TOPIC = 'conversation.created'


def event_of(conv):
    """분류 팀이 받는 이벤트."""
    return {'id': conv['id'], 'channel': conv['channel']}


def outbox_row(conv):
    """outbox 테이블의 한 행: 보낼 이벤트와 '보냈나' 표시."""
    return {'id': conv['id'], 'topic': TOPIC, 'event': event_of(conv), 'sent': False}


${SAVE_TODO}

if __name__ == '__main__':
    with open(os.path.join(HERE, 'inbox', 'today.json'), encoding='utf-8') as f:
        inbox = json.load(f)
    saved = {c['id'] for c in select('conversations')}
    for conv in inbox:
        if conv['id'] in saved:
            print(f"이미 있음: {conv['id']}")
            continue
        save_conversation(conv)
        print(f"저장: {conv['id']}")
`

export const RELAY_PY = `"""outbox 에 쌓인 이벤트를 Kafka 로 내보낸다. 실행: python3 relay.py (고치지 마세요)

보낸 행은 sent=True 로 표시한다. Kafka 가 죽어 있으면 멈추고, 남은 건 다음 실행 때 보낸다.
보낸 직후 표시하기 전에 죽으면 같은 이벤트가 한 번 더 나갈 수 있다 (적어도 한 번 전달).
"""
from bus import BusError, publish
from store import select, transaction


def relay():
    sent = 0
    for row in select('outbox'):
        if row['sent']:
            continue
        try:
            publish(row['topic'], row['event'])
        except BusError as e:
            print(f'발행 실패, 다음에 다시: {e}')
            break
        with transaction() as tx:
            tx.update('outbox', row['id'], sent=True)
        sent += 1
    return sent


if __name__ == '__main__':
    n = relay()
    left = sum(1 for r in select('outbox') if not r['sent'])
    print(f'보냄 {n}건 · 남음 {left}건')
`

export const CHECK_SYNC_PY = `"""DB 의 대화와 발행된 이벤트를 맞춰 본다. 실행: python3 check_sync.py (고치지 마세요)"""
import sys

from bus import published
from store import select

TOPIC = 'conversation.created'


def missing_ids():
    """DB 에는 있는데 이벤트도 없고 outbox 에도 없는 대화 (영영 안 나갈 것들)."""
    sent = {e['id'] for e in published(TOPIC)}
    queued = {r['id'] for r in select('outbox')}
    return sorted(c['id'] for c in select('conversations') if c['id'] not in sent and c['id'] not in queued)


if __name__ == '__main__':
    convs = select('conversations')
    sent = {e['id'] for e in published(TOPIC)}
    pending = [r['id'] for r in select('outbox') if not r['sent']]
    gap = missing_ids()
    print(f'대화 {len(convs)}건 · 발행된 이벤트 {len(sent)}건 · outbox 대기 {len(pending)}건')
    if gap:
        print('이벤트가 영영 안 나갈 대화: ' + ', '.join(gap))
        sys.exit(1)
    print('빠진 대화 없음')
`

const BACKFILL_TODO = `def backfill():
    """빠진 대화마다 outbox 에 이벤트를 다시 넣고, 넣은 개수를 돌려준다."""
    # TODO: missing_ids() 의 대화마다 outbox_row(대화) 를 outbox 에 넣는다 (한 트랜잭션으로).
    raise NotImplementedError('backfill 을 채워 주세요')
`

const BACKFILL_DONE = `def backfill():
    """빠진 대화마다 outbox 에 이벤트를 다시 넣고, 넣은 개수를 돌려준다."""
    convs = {c['id']: c for c in select('conversations')}
    ids = missing_ids()
    with transaction() as tx:
        for cid in ids:
            tx.insert('outbox', outbox_row(convs[cid]))
    return len(ids)
`

export const BACKFILL_PY = `"""이벤트 없이 DB 에만 남은 대화를 outbox 에 다시 넣는다. 실행: python3 backfill.py"""
from check_sync import missing_ids
from ingest import outbox_row
from store import select, transaction


${BACKFILL_TODO}

if __name__ == '__main__':
    print(f'outbox 에 다시 넣음: {backfill()}건 · 이제 python3 relay.py')
`

export const TEST_PY = `"""save_conversation · backfill 테스트. 실행: python3 test_outbox.py (테스트는 고치지 마세요)"""
import os
import shutil
import sys

import bus
import store

HERE = os.path.dirname(os.path.abspath(sys.argv[0]))
TMP = os.path.join(HERE, 'tmp-test')
shutil.rmtree(TMP, ignore_errors=True)
store.DB_PATH = os.path.join(TMP, 'db.json')
bus.LOG_DIR = os.path.join(TMP, 'events')

import backfill
import ingest
import relay


def kafka(up):
    bus._up = lambda: up


def ids(rows):
    return sorted(r['id'] for r in rows)


# 1. Kafka 가 죽어 있어도 저장은 되고, 이벤트는 outbox 에 남는다
kafka(False)
ingest.save_conversation({'id': 't-1', 'channel': 'app', 'text': '버스 언제 와요?'})
assert ids(store.select('conversations')) == ['t-1'], 'Kafka 가 죽어도 대화는 저장돼야 해요'
box = store.select('outbox')
assert len(box) == 1 and box[0]['sent'] is False and box[0]['event']['id'] == 't-1', '이벤트는 outbox 에 sent=False 로 남아야 해요'

# 2. 저장이 실패하면 이벤트도 남지 않는다 (같은 트랜잭션)
try:
    ingest.save_conversation({'id': 't-1', 'channel': 'app', 'text': '같은 대화 또'})
except store.DuplicateKey:
    pass
else:
    raise AssertionError('같은 id 를 또 저장하면 DuplicateKey 가 나야 해요')
assert len(store.select('outbox')) == 1, '저장이 실패했는데 outbox 에 이벤트가 생기면 안 돼요'

# 3. 발행은 relay 몫: 저장하면서 Kafka 로 직접 보내지 않는다
kafka(True)
ingest.save_conversation({'id': 't-2', 'channel': 'web', 'text': '환불 문의'})
assert bus.published(ingest.TOPIC) == [], 'save_conversation 이 Kafka 로 직접 보내면 안 돼요 (발행은 relay.py 몫)'
assert relay.relay() == 2
assert ids(bus.published(ingest.TOPIC)) == ['t-1', 't-2'], 'relay 가 outbox 의 이벤트를 모두 보내야 해요'

# 4. backfill: 이벤트도 outbox 도 없는 대화를 찾아 다시 넣는다
with store.transaction() as tx:
    tx.insert('conversations', {'id': 't-3', 'channel': 'kakao', 'text': '어제 장애 때 들어온 대화'})
assert backfill.backfill() == 1, '빠진 대화 1건을 outbox 에 넣어야 해요'
assert backfill.backfill() == 0, '두 번 돌려도 같은 걸 또 넣으면 안 돼요'
relay.relay()
assert ids(bus.published(ingest.TOPIC)) == ['t-1', 't-2', 't-3']

shutil.rmtree(TMP, ignore_errors=True)
print('OK — 테스트 4개 통과')
`

const README = `# engram

대화 데이터 분류 · 라우팅 파이프라인의 입구. 들어온 대화를 저장하고 conversation.created 이벤트를 낸다.

| 파일 | 하는 일 |
| --- | --- |
| ingest.py | inbox 의 대화를 저장 (+ 이벤트) |
| relay.py | outbox 의 이벤트를 Kafka 로 (고치지 마세요) |
| check_sync.py | DB 와 이벤트가 맞는지 확인 (고치지 마세요) |
| backfill.py | 빠진 대화를 outbox 에 다시 넣기 |
| store.py · bus.py | DB · Kafka 연결 (고치지 마세요) |
| test_outbox.py | 테스트 |
| data/db.json | 테이블: conversations · outbox |
| events/ | 발행된 이벤트 |
`

const CHANNELS = ['app', 'web', 'kakao']
const TEXTS = [
  '2호선 지연 언제 풀려요?',
  '정기권 환불하고 싶어요',
  '앱에서 버스 도착 시간이 안 떠요',
  '분실물 문의드립니다',
  '알림이 너무 자주 와요',
  '강남역 엘리베이터 고장 신고',
  '출근길 혼잡도 어디서 봐요?',
  '결제가 두 번 됐어요',
  '노선 추천이 이상해요',
  '고객센터 운영 시간이 궁금해요',
]

const conv = (day: string, n: number, i: number) => ({
  id: `c-${day}-0${n}`,
  channel: CHANNELS[i % CHANNELS.length]!,
  text: TEXTS[i % TEXTS.length]!,
})

/** Yesterday's conversations, all saved. */
export const YESTERDAY = [1, 2, 3, 4, 5, 6].map((n, i) => conv('1203', n, i))
/** Lost during yesterday's 20-minute Kafka outage: saved, never published. */
export const LOST = ['c-1203-04', 'c-1203-05']
/** Today's inbox, not saved yet. */
export const TODAY = [1, 2, 3, 4].map((n, i) => conv('1204', n, i + 6))

/** Engram's code and yesterday's aftermath: two conversations in the DB that no one downstream ever heard about. */
async function prepare(disk: Disk) {
  const files: Record<string, string> = {
    [STORE]: STORE_PY,
    [BUS]: BUS_PY,
    [INGEST]: INGEST_PY,
    [RELAY]: RELAY_PY,
    [CHECK_SYNC]: CHECK_SYNC_PY,
    [BACKFILL]: BACKFILL_PY,
    [TEST]: TEST_PY,
    [`${ENGRAM_DIR}/README.md`]: README,
    [INBOX]: JSON.stringify(TODAY, null, 2) + '\n',
    [KAFKA_STATUS]: 'up\n',
    [DB_JSON]: JSON.stringify({ conversations: YESTERDAY, outbox: [] }, null, 2) + '\n',
    [EVENTS_LOG]:
      YESTERDAY.filter((c) => !LOST.includes(c.id))
        .map((c) => JSON.stringify({ id: c.id, channel: c.channel }))
        .join('\n') + '\n',
  }
  for (const [path, text] of Object.entries(files)) {
    if (await disk.exists(path)) continue
    await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    await disk.writeText(path, text)
  }
}

interface Row {
  id: string
  sent?: boolean
}

export async function readDb(disk: Disk): Promise<{ conversations: Row[]; outbox: Row[] }> {
  try {
    const db = JSON.parse(await disk.readText(DB_JSON))
    return { conversations: db.conversations ?? [], outbox: db.outbox ?? [] }
  } catch {
    return { conversations: [], outbox: [] }
  }
}

export async function publishedIds(disk: Disk): Promise<Set<string>> {
  const text = await disk.readText(EVENTS_LOG).catch(() => '')
  const out = new Set<string>()
  for (const line of text.split('\n')) {
    try {
      if (line.trim()) out.add(JSON.parse(line).id)
    } catch {
      // a broken line is not an event
    }
  }
  return out
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

/** The tests (and the parts they lean on) are untouched, and they passed. */
async function testsPassed(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)) return false
  for (const [path, text] of [
    [TEST, TEST_PY],
    [STORE, STORE_PY],
    [BUS, BUS_PY],
    [RELAY, RELAY_PY],
    [CHECK_SYNC, CHECK_SYNC_PY],
  ] as const)
    if (!(await unchanged(ws, path, text))) return false
  return true
}

/** Today's inbox went in with the fixed code (a run after the tests passed): every conversation saved, each with its outbox row. */
async function todayIngested(ws: Workspace): Promise<boolean> {
  const runs = ws.pythonRuns
  const testOk = runs.findIndex((r) => r.script === TEST && r.exitCode === 0)
  if (testOk < 0 || !runs.some((r, i) => i > testOk && r.script === INGEST && r.exitCode === 0)) return false
  const db = await readDb(ws.disk)
  const saved = new Set(db.conversations.map((c) => c.id))
  const boxed = new Set(db.outbox.map((r) => r.id))
  return TODAY.every((c) => saved.has(c.id) && boxed.has(c.id))
}

/** Every conversation in the DB, yesterday's lost ones too, reached Kafka through the relay; nothing left waiting. */
async function allSynced(ws: Workspace): Promise<boolean> {
  if (!ws.pythonRuns.some((r) => r.script === RELAY && r.exitCode === 0)) return false
  const db = await readDb(ws.disk)
  const sent = await publishedIds(ws.disk)
  return (
    db.conversations.length >= YESTERDAY.length + TODAY.length &&
    db.conversations.every((c) => sent.has(c.id)) &&
    db.outbox.every((r) => r.sent === true)
  )
}

export const engramOutbox: MissionDef = {
  id: 'engram-outbox',
  title: 'Engram 이벤트가 사라졌다 — Outbox 패턴 (Python)',
  summary:
    '어제 Kafka 가 20분 멈춘 사이, DB 엔 저장됐는데 이벤트는 안 나간 대화가 생겼다. 저장과 발행을 Outbox 로 묶고, 빠진 대화도 다시 내보낸다.',
  rank: '시니어',
  skill: 'Python · 이벤트',
  service: 'Engram',
  from: 'devil',
  chapter: 'event-outbox',
  parSeconds: 720,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label:
        '⟦save_conversation 을 Outbox 로 고쳐¦저장은 됐는데 이벤트가 사라지는 일이 없게 ingest.py · backfill.py 를 고쳐⟧ test_outbox.py 통과시키기',
      hint: "`cd ~/engram` → `python3 check_sync.py` 로 빠진 대화부터 봐요. `code ingest.py`: 한 `with transaction() as tx:` 안에서 `tx.insert('conversations', conv)` 와 `tx.insert('outbox', outbox_row(conv))` 를 같이 하고, `publish` 는 지워요. `code backfill.py`: `missing_ids()` 마다 `outbox_row` 를 넣어요. 그다음 `python3 test_outbox.py`.",
      check: testsPassed,
    },
    {
      id: 'ingest',
      label: '고친 코드로 오늘 대화 저장 (python3 ingest.py)',
      hint: '`python3 ingest.py` — 대화 4건이 저장되고 outbox 에 이벤트 4건이 대기해요. `python3 check_sync.py` 로 확인해 봐요.',
      check: todayIngested,
    },
    {
      id: 'sync',
      label: '어제 빠진 대화까지 모두 발행 (backfill → relay)',
      hint: '`python3 backfill.py` 로 어제 빠진 2건을 outbox 에 다시 넣고 `python3 relay.py`. 마지막에 `python3 check_sync.py` 가 "빠진 대화 없음" 이면 끝.',
      check: allSynced,
    },
  ],

  solution: [
    {
      title: '빠진 것부터 보기',
      commands: ['cd ~/engram', 'python3 check_sync.py', 'cat events/conversation.created.log'],
      text: '대화 6건인데 이벤트는 4건. c-1203-04 · 05 는 DB 엔 있는데 아무도 모른다: 저장한 뒤, 발행하기 전에 Kafka 가 죽었다.',
    },
    {
      title: '저장과 이벤트를 한 트랜잭션으로',
      commands: ['cat test_outbox.py'],
      edit: { file: INGEST, find: SAVE_TODO, replace: SAVE_DONE },
      text: '대화와 outbox 행을 같은 트랜잭션에 넣는다. 둘 다 남거나 둘 다 안 남는다. Kafka 로 보내는 건 relay.py 가 나중에 한다.',
    },
    {
      title: '빠진 대화를 다시 넣는 backfill',
      edit: { file: BACKFILL, find: BACKFILL_TODO, replace: BACKFILL_DONE },
      text: 'missing_ids() 는 이벤트도 outbox 행도 없는 대화만 준다. 그래서 두 번 돌려도 같은 걸 또 넣지 않는다.',
    },
    {
      title: '테스트',
      commands: ['python3 test_outbox.py'],
      text: '"OK — 테스트 4개 통과": Kafka 가 죽어도 저장되고, 저장이 실패하면 이벤트도 없고, 빠진 것은 다시 나간다.',
    },
    {
      title: '오늘 대화 넣고, 전부 내보내기',
      commands: ['python3 ingest.py', 'python3 backfill.py', 'python3 relay.py', 'python3 check_sync.py'],
      text: '오늘 4건 + 어제 빠진 2건이 relay 로 나간다. "빠진 대화 없음". relay 는 적어도 한 번 보내므로, 받는 쪽은 id 로 중복을 걸러야 한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '분류 팀에서 연락 왔다. 어제 대화 몇 건이 아예 안 넘어왔대. DB 엔 있는데 이벤트가 없어. 어제 Kafka 20분 멈췄을 때야. 다시는 안 생기게 고치고, 빠진 것도 보내. ~/engram',
      },
      {
        from: 'angel',
        text: '면접 때 말한 그 이중 쓰기 문제예요. check_sync.py 로 빠진 대화부터 봐요. 같은 트랜잭션에 outbox 를 남기는 게 핵심이에요',
      },
    ],
    steps: {
      tests: [{ from: 'angel', text: '테스트 통과! 이제 고친 코드로 오늘 대화를 넣어 봐요.' }],
      ingest: [
        {
          from: 'angel',
          text: '오늘 4건은 outbox 에 잘 대기 중이에요. 어제 빠진 2건도 다시 넣고 relay 로 보내요. 바탕화면 Kafka 앱의 업무 시뮬레이션 탭에서 미발행 건수가 줄어드는 걸 볼 수 있어요.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '…분류 팀이 다 받았대. 저장과 발행을 묶을 줄 알면 이제 진짜 시니어지. 다음은 컨슈머 쪽이야.',
      },
      { from: 'angel', text: '빠진 대화 0건! 데이터팀 윤성호 책임님이 고맙대요' },
    ],
  },
}
