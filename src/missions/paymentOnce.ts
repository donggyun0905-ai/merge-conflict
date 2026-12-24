import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * The payment consumer charges, then commits its Kafka offset. Last night it was restarted between
 * the two, so the same messages came again and six members were charged twice. Kafka delivers
 * "at least once": the consumer has to make a repeat harmless. Find the double charges for the
 * refund, and make the handler idempotent by payment_id.
 */
export const PAY_DIR = `${HOME}/payments`
export const LEDGER = `${PAY_DIR}/ledger.csv`
export const CONSUMER = `${PAY_DIR}/consumer.py`
export const TEST = `${PAY_DIR}/test_consumer.py`
export const INCIDENT = `${PAY_DIR}/incident.md`
export const REFUNDS = `${PAY_DIR}/refunds.csv`

interface Charge {
  payment_id: string
  user_id: number
  amount: number
  charged_at: string
}

/** The batch that was charged but not committed: its last payment, and how many were in it. */
const batch = () => perDeal({ last: 236, n: 6 }, { last: 239, n: 4 }, { last: 234, n: 8 }, { last: 237, n: 5 })
const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟']
const count = () => COUNT[batch().n]!

/** Payments redelivered after the 02:13 restart (charged a second time). */
export const repeated = () => {
  const { last, n } = batch()
  return Array.from({ length: n }, (_, i) => `p${String(last - n + 1 + i).padStart(6, '0')}`)
}

export function ledger(): Charge[] {
  const rows: Charge[] = []
  for (let i = 1; i <= 400; i++) {
    const min = 60 + Math.floor(i * 0.3)
    rows.push({
      payment_id: `p${String(i).padStart(6, '0')}`,
      user_id: 1 + ((i * 53) % 300),
      amount: (1 + ((i * perDeal(29, 31, 23, 37)) % 80)) * 1000,
      charged_at: `2026-03-06 ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00`,
    })
    if (i === batch().last) {
      // The consumer came back at 02:13 and read the uncommitted batch again.
      for (const id of repeated())
        rows.push({ ...rows.find((r) => r.payment_id === id)!, charged_at: '2026-03-06 02:13:00' })
    }
  }
  return rows
}

export const amountOf = (id: string) => ledger().find((r) => r.payment_id === id)!.amount

const BROKEN = `def handle(msg, ledger, processed):
    """결제 메시지 하나를 처리한다: 장부에 청구를 쓰고, 처리한 payment_id 를 기록한다."""
    # TODO: 같은 메시지가 다시 와도(재전송) 두 번 청구하지 않게 하세요.
    ledger.append((msg['payment_id'], msg['amount']))
    processed.add(msg['payment_id'])
`

const FIXED = `def handle(msg, ledger, processed):
    """결제 메시지 하나를 처리한다: 장부에 청구를 쓰고, 처리한 payment_id 를 기록한다."""
    if msg['payment_id'] in processed:
        return  # 이미 청구한 결제: 다시 와도 아무 일도 하지 않는다 (멱등)
    ledger.append((msg['payment_id'], msg['amount']))
    processed.add(msg['payment_id'])
`

export const CONSUMER_PY = `"""결제 컨슈머 (토픽 payments.requested, 그룹 payment-service).

Kafka 는 "적어도 한 번" 보내요. 처리하고 커밋하기 전에 죽으면, 다시 켰을 때 같은 메시지가 또 와요.
실제 서비스에서 processed 는 청구와 같은 DB 트랜잭션에 쓰는 테이블이에요 (payment_id 가 기본 키).
"""


${BROKEN}

def run(batch, ledger, processed, commit):
    for msg in batch:
        handle(msg, ledger, processed)
    commit()  # 여기 오기 전에 죽으면 batch 가 통째로 다시 온다
`

export const TEST_PY = `"""consumer.py 테스트. 실행: python3 test_consumer.py (테스트는 고치지 마세요)"""
from consumer import handle, run

ledger, processed = [], set()
batch = [{'payment_id': 'p1', 'amount': 1000}, {'payment_id': 'p2', 'amount': 2500}]


def crash():
    raise RuntimeError('커밋 직전에 서버가 재시작됐다')


# 1. 처리는 끝났는데 커밋 전에 죽었다
try:
    run(batch, ledger, processed, crash)
except RuntimeError:
    pass

# 2. 다시 켜니 같은 배치가 또 왔다
run(batch, ledger, processed, lambda: None)
assert len(ledger) == 2, f'같은 결제가 두 번 청구됐어요: {ledger}'
assert sum(a for _, a in ledger) == 3500

# 3. 새 결제는 그대로 청구된다
handle({'payment_id': 'p3', 'amount': 500}, ledger, processed)
assert len(ledger) == 3, '처음 온 결제는 청구해야 해요'
print('OK — 테스트 3개 통과')
`

const incidentMd = () => `# 결제 중복 청구 (3/6 02:13)

- 02:12 payment-service 배포로 컨슈머 재시작
- 재시작 직전 배치(결제 ${batch().n}건)를 처리했지만 오프셋을 커밋하기 전이었다
- 02:13 같은 ${batch().n}건이 다시 와서 한 번 더 청구됨 → 회원 ${batch().n}명 이중 결제

장부: ledger.csv (payment_id, user_id, amount, charged_at)

할 일
1. 환불할 목록: refunds.csv (payment_id, amount)  — 두 번 청구된 결제마다 한 줄, 금액은 한 번 치
2. consumer.py 의 handle 을 멱등하게: 같은 payment_id 가 다시 와도 청구하지 않게 (test_consumer.py 통과)
`

async function prepare(disk: Disk) {
  if (await disk.exists(CONSUMER)) return
  await disk.mkdirp(PAY_DIR)
  await disk.writeText(
    LEDGER,
    'payment_id,user_id,amount,charged_at\n' +
      ledger()
        .map((r) => `${r.payment_id},${r.user_id},${r.amount},${r.charged_at}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(CONSUMER, CONSUMER_PY)
  await disk.writeText(TEST, TEST_PY)
  await disk.writeText(INCIDENT, incidentMd())
}

async function refundsOk(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(REFUNDS).catch(() => null)
  if (!text) return false
  const rows = readCsv(text)
  return (
    rows.length === repeated().length &&
    repeated().every((id) => rows.some((r) => r.payment_id === id && Number(r.amount) === amountOf(id)))
  )
}

async function idempotent(ws: Workspace): Promise<boolean> {
  const unchanged = (await ws.disk.readText(TEST).catch(() => '')) === TEST_PY
  return unchanged && ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0)
}

export const paymentOnce: MissionDef = dealtMission(() => ({
  id: 'payment-exactly-once',
  title: '새벽 2시 13분, 같은 결제가 두 번',
  summary: `결제 컨슈머가 청구하고 오프셋을 커밋하기 전에 재시작돼, 같은 메시지를 다시 받아 회원 ${batch().n}명에게 두 번 청구했다. 장부에서 이중 청구를 찾아 환불 목록을 만들고, 같은 결제가 다시 와도 무해하도록(멱등) 컨슈머를 고친다.`,
  rank: '시니어',
  skill: 'Kafka · 정확히 한 번 · DuckDB',
  service: 'Dativus',
  from: 'devil',
  chapter: 'exactly-once',
  names: ['~/payments/refunds.csv'],
  parSeconds: 720,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'refunds',
      label: '두 번 청구된 결제를 ~/payments/refunds.csv 로 (payment_id, amount)',
      hint: "`cd ~/payments` → `cat incident.md`. `duckdb -c \"COPY (SELECT payment_id, any_value(amount) AS amount FROM 'ledger.csv' GROUP BY payment_id HAVING count(*) > 1 ORDER BY payment_id) TO 'refunds.csv'\"`",
      check: refundsOk,
    },
    {
      id: 'code',
      label: 'consumer.py 의 handle 을 멱등하게 고쳐 test_consumer.py 통과',
      hint: "`code ~/payments/consumer.py`. handle 맨 앞에 `if msg['payment_id'] in processed: return`. 그다음 `python3 test_consumer.py`.",
      check: idempotent,
    },
  ],

  solution: [
    {
      title: '무슨 일이 있었나',
      commands: [
        'cd ~/payments',
        'cat incident.md',
        `duckdb -c "SELECT payment_id, count(*) AS times, min(charged_at) AS first, max(charged_at) AS again FROM 'ledger.csv' GROUP BY payment_id HAVING count(*) > 1"`,
      ],
      text: `${count()} 건이 02:1x 에 한 번, 02:13 에 또 한 번 청구됐다. 커밋 전에 죽은 배치가 그대로 다시 왔다.`,
    },
    {
      title: '환불 목록',
      commands: [
        `duckdb -c "COPY (SELECT payment_id, any_value(amount) AS amount FROM 'ledger.csv' GROUP BY payment_id HAVING count(*) > 1 ORDER BY payment_id) TO 'refunds.csv'"`,
        'cat refunds.csv',
      ],
      text: '한 결제에 한 번만 환불한다. 금액은 원래 결제 금액 한 번 치.',
    },
    {
      title: '컨슈머를 멱등하게',
      commands: ['cat consumer.py'],
      edit: { file: CONSUMER, find: BROKEN, replace: FIXED },
      text: '"정확히 한 번" 은 보내는 쪽만으로는 안 된다. 받는 쪽이 같은 메시지를 두 번 받아도 결과가 같게 만든다. processed 는 청구와 같은 트랜잭션에 써야 둘이 어긋나지 않는다.',
    },
    {
      title: '테스트',
      commands: ['python3 test_consumer.py'],
      text: '커밋 전에 죽고 다시 받아도 청구는 두 건. 새 결제는 그대로 청구된다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: `결제 이중 청구 민원이 ${count()} 건이다. 새벽 배포 때 컨슈머가 재시작됐다더군. 환불부터 하고, 다시는 안 생기게 해. ~/payments/incident.md`,
        prompt: 'd-payment-once',
      },
      {
        from: 'angel',
        text: '서지윤 선임님 말로는 Kafka 는 "적어도 한 번" 보내서, 받는 쪽이 중복을 견뎌야 한대요.',
      },
    ],
    steps: {
      refunds: [{ from: 'devil', text: 'CS 에 넘겼다. 오늘 안에 환불된다. 이제 코드.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '재시작은 또 있다. 배포도, 장애도. 그때마다 돈이 두 번 나가면 회사 문 닫는다. 잘 막았다.',
      },
      { from: 'angel', text: '멱등 키 하나로 "정확히 한 번" 처럼 동작해요. 결제 말고도 쓸 데가 많아요!' },
    ],
    prompts: {
      'd-payment-once': [
        {
          text: '장부에서 중복 청구를 찾아 환불 목록을 만들고, 컨슈머를 멱등하게 고치겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 피해 수습, 재발 방지. 순서대로.' }],
        },
        {
          text: '커밋을 처리 전에 하면 중복은 안 생기지 않을까요?',
          effects: { devil: -2 },
          reactions: [
            { from: 'devil', text: '그럼 커밋하고 죽으면 결제가 아예 빠진다. 두 번 청구 대신 안 청구. 그게 나아?' },
          ],
        },
      ],
    },
  },
}))
