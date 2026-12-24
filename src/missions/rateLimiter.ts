import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/** One B2B customer's batch job hammered the chatbot API; a per-customer token bucket keeps it from starving the rest. */
export const LIMIT_DIR = `${HOME}/dativus-gateway`
export const LIMITER = `${LIMIT_DIR}/limiter.py`
export const TEST = `${LIMIT_DIR}/test_limiter.py`
export const REPLAY = `${LIMIT_DIR}/replay.py`
export const TRAFFIC = `${LIMIT_DIR}/traffic-1209.log`
export const REPORT = `${HOME}/limiter-report.csv`

/** The bucket the team agreed on, and the customer whose batch ran by mistake. */
export const capacity = () => perDeal(5, 8, 4, 6)
export const refill = () => perDeal(2, 1, 2, 1)
const noisy = () => perDeal('kb-insure', 'bada-life', 'mirae-care', 'sol-money')

/** Yesterday's requests: [seconds since 14:00, customer]. Times are quarter seconds, exact in binary. */
export function traffic(): [number, string][] {
  const rows: [number, string][] = []
  // Their nightly batch, started by mistake at 14:00: 4 requests a second for 30 seconds.
  for (let i = 0; i < 120; i++) rows.push([i * 0.25, noisy()])
  // Everyone else, at their usual pace.
  for (let i = 0; i < 20; i++) rows.push([i * 1.5, 'hana-card'])
  for (let i = 0; i < 30; i++) rows.push([i + 0.5, 'dativus-web'])
  // A short burst from the web front at a page refresh: 6 at once.
  for (let i = 0; i < 6; i++) rows.push([12, 'dativus-web'])
  return rows.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]))
}

/** How many of the web front's own calls the bucket turns away. */
const webBlocked = () => expectedReport().find((r) => r.key === 'dativus-web')!.blocked

/** What a correct token bucket lets through, per customer (same arithmetic as the Python). */
export function expectedReport(): { key: string; allowed: number; blocked: number }[] {
  const tokens = new Map<string, number>()
  const last = new Map<string, number>()
  const out = new Map<string, { allowed: number; blocked: number }>()
  for (const [now, key] of traffic()) {
    if (!tokens.has(key)) {
      tokens.set(key, capacity())
      last.set(key, now)
    }
    const t = Math.min(capacity(), tokens.get(key)! + (now - last.get(key)!) * refill())
    last.set(key, now)
    const row = out.get(key) ?? { allowed: 0, blocked: 0 }
    if (t >= 1) {
      tokens.set(key, t - 1)
      row.allowed++
    } else {
      tokens.set(key, t)
      row.blocked++
    }
    out.set(key, row)
  }
  return [...out].map(([key, r]) => ({ key, ...r })).sort((a, b) => a.key.localeCompare(b.key))
}

const TODO = `    def allow(self, key, now):
        """key(고객사)의 요청을 now(초)에 받을지 정한다. 받으면 토큰 1개를 쓰고 True.

        - 처음 보는 key 는 토큰이 가득(capacity) 찬 채로 시작한다
        - 지난번 이후 흐른 시간 × refill_per_sec 만큼 토큰이 다시 차고, capacity 를 넘지 않는다
        - 토큰이 1개 이상이면 1개 쓰고 True, 아니면 False
        """
        # TODO
        raise NotImplementedError('allow 를 채워 주세요')
`

const DONE = `    def allow(self, key, now):
        """key(고객사)의 요청을 now(초)에 받을지 정한다. 받으면 토큰 1개를 쓰고 True.

        - 처음 보는 key 는 토큰이 가득(capacity) 찬 채로 시작한다
        - 지난번 이후 흐른 시간 × refill_per_sec 만큼 토큰이 다시 차고, capacity 를 넘지 않는다
        - 토큰이 1개 이상이면 1개 쓰고 True, 아니면 False
        """
        if key not in self.tokens:
            self.tokens[key] = self.capacity
            self.last[key] = now
        self.tokens[key] = min(self.capacity, self.tokens[key] + (now - self.last[key]) * self.refill_per_sec)
        self.last[key] = now
        if self.tokens[key] >= 1:
            self.tokens[key] -= 1
            return True
        return False
`

export const LIMITER_PY = `"""고객사별 요청 제한 (토큰 버킷).

버킷마다 토큰이 capacity 개까지 들어 있고, 초마다 refill_per_sec 개씩 다시 찬다.
요청 하나에 토큰 하나. 토큰이 없으면 그 고객사만 잠깐 막힌다 (다른 고객사는 상관없음).
"""


class TokenBucket:
    def __init__(self, capacity, refill_per_sec):
        self.capacity = capacity
        self.refill_per_sec = refill_per_sec
        self.tokens = {}  # key → 남은 토큰
        self.last = {}  # key → 마지막으로 토큰을 계산한 시각(초)

${TODO}`

export const TEST_PY = `"""TokenBucket 테스트. 실행: python3 test_limiter.py (테스트는 고치지 마세요)"""
from limiter import TokenBucket

b = TokenBucket(capacity=3, refill_per_sec=1)

# 1. 처음엔 가득 차 있어서 3번까지 받는다
assert [b.allow('a', 0) for _ in range(4)] == [True, True, True, False], '처음엔 capacity 개까지'

# 2. 1초 지나면 1개가 다시 찬다
assert b.allow('a', 1) is True and b.allow('a', 1) is False, '1초에 1개씩 다시 차야 해요'

# 3. 오래 쉬어도 capacity 를 넘게 쌓이지 않는다
assert [b.allow('a', 100) for _ in range(4)] == [True, True, True, False], 'capacity 를 넘으면 안 돼요'

# 4. 고객사끼리는 서로 영향이 없다
assert b.allow('b', 100) is True, '다른 key 는 자기 버킷을 써요'

# 5. 반 초면 반 개 — 아직 1개가 안 되면 막는다
c = TokenBucket(capacity=1, refill_per_sec=1)
assert c.allow('x', 0) is True and c.allow('x', 0.5) is False and c.allow('x', 1.0) is True, '토큰은 시간에 비례해 차요'

print('OK — 테스트 5개 통과')
`

export const replayPy =
  () => `"""어제 14:00 트래픽을 리미터에 다시 흘려, 고객사별로 받은 · 막은 요청 수를 CSV 로 출력한다.

실행: python3 replay.py traffic-1209.log
"""
import sys
from collections import Counter

from limiter import TokenBucket

CAPACITY = ${capacity()}  # 한꺼번에 받을 수 있는 요청 수
REFILL_PER_SEC = ${refill()}  # 초당 다시 차는 토큰

bucket = TokenBucket(CAPACITY, REFILL_PER_SEC)
allowed, blocked = Counter(), Counter()
with open(sys.argv[1], encoding='utf-8') as f:
    for line in f:
        if not line.strip():
            continue
        t, key = line.split()
        (allowed if bucket.allow(key, float(t)) else blocked)[key] += 1

print('customer,allowed,blocked')
for key in sorted(set(allowed) | set(blocked)):
    print(f'{key},{allowed[key]},{blocked[key]}')
`

async function prepare(disk: Disk) {
  await disk.mkdirp(LIMIT_DIR)
  const files: Record<string, string> = {
    [LIMITER]: LIMITER_PY,
    [TEST]: TEST_PY,
    [REPLAY]: replayPy(),
    [TRAFFIC]:
      traffic()
        .map(([t, k]) => `${t} ${k}`)
        .join('\n') + '\n',
  }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

const unchanged = async (ws: Workspace, path: string, text: string) =>
  (await ws.disk.readText(path).catch(() => '')) === text

async function testsPassed(ws: Workspace): Promise<boolean> {
  return ws.pythonRuns.some((r) => r.script === TEST && r.exitCode === 0) && unchanged(ws, TEST, TEST_PY)
}

async function reportOk(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(REPORT).catch(() => null)
  if (!text) return false
  const lines = text.trim().split('\n')
  const want = expectedReport()
  if (lines[0]?.trim() !== 'customer,allowed,blocked' || lines.length !== want.length + 1) return false
  return want.every((w, i) => lines[i + 1]!.trim() === `${w.key},${w.allowed},${w.blocked}`)
}

export const rateLimiter: MissionDef = dealtMission(() => ({
  id: 'gateway-rate-limit',
  title: '고객사 한 곳이 챗봇 API를 다 먹었다',
  summary:
    '한 고객사의 배치가 챗봇 API 에 초당 수십 건을 쏟아 다른 고객사까지 느려졌다. 고객사별 토큰 버킷을 만들고, 어제 트래픽으로 효과를 확인한다.',
  rank: '시니어',
  skill: 'Python · 장애 예방',
  service: 'Dativus',
  from: 'devil',
  chapter: 'python-rate-limit',
  names: ['~/limiter-report.csv'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'tests',
      label: 'limiter.py 의 allow 를 완성해 test_limiter.py 통과',
      hint: '`cd ~/dativus-gateway` → `code limiter.py`. 처음 보는 key 면 tokens 를 capacity 로. 그다음 `min(capacity, 남은 토큰 + 흐른 시간 × refill_per_sec)` 로 채우고, last 를 now 로. 1개 이상이면 1 빼고 True. 그다음 `python3 test_limiter.py`.',
      check: testsPassed,
    },
    {
      id: 'replay',
      label: '어제 트래픽으로 효과 확인해 ~/limiter-report.csv 로 저장',
      hint: `\`python3 replay.py traffic-1209.log > ~/limiter-report.csv\` 그리고 \`cat ~/limiter-report.csv\`. ${noisy()} 만 많이 막히고 나머지는 거의 다 통과해야 해요.`,
      check: reportOk,
    },
  ],

  solution: [
    {
      title: '무엇이 들어왔나',
      commands: ['cd ~/dativus-gateway', 'head traffic-1209.log', `grep -c ${noisy()} traffic-1209.log`],
      text: `${noisy()} 가 30초 동안 120건(초당 4건). 다른 고객사는 1~2초에 한 건.`,
    },
    {
      title: '토큰 버킷 완성',
      commands: ['cat test_limiter.py'],
      edit: { file: LIMITER, find: TODO, replace: DONE },
      text: '흐른 시간만큼 토큰을 채우고(최대 capacity), 하나 쓰면 통과. 고객사마다 버킷이 따로라 한 곳이 폭주해도 그 고객사만 막힌다.',
    },
    {
      title: '테스트와 재생',
      commands: [
        'python3 test_limiter.py',
        'python3 replay.py traffic-1209.log > ~/limiter-report.csv',
        'cat ~/limiter-report.csv',
      ],
      text: `${noisy()} 는 초당 ${refill()}건 + 처음 ${capacity()}건만 통과하고 나머지는 막힌다. dativus-web 의 새로고침은 한꺼번에 6건이 와도 ${webBlocked() ? `${webBlocked()}건만 막혀` : '하나도 안 막혀'}, 평소 손님은 거의 못 느낀다.`,
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: `어제 14시에 챗봇 API 가 30초 동안 먹통이었다. ${noisy()} 가 야간 배치를 낮에 잘못 돌려서 초당 4건씩 쏟아부었어. 그 한 곳 때문에 다른 고객사가 다 느려졌다. 다시는 이런 일 없게 해. ~/dativus-gateway`,
        prompt: 'd-limit',
      },
      {
        from: 'angel',
        text: '고객사마다 "토큰 버킷"을 두면 돼요. 평소엔 넉넉하고, 한 곳이 폭주하면 그 고객사만 잠깐 막히는 방식. 테스트(test_limiter.py)부터 읽어 보세요!',
      },
    ],
    steps: {
      tests: [
        {
          from: 'angel',
          text: '리미터 완성! 어제 트래픽을 다시 흘려 보면(replay.py) 효과를 숫자로 보여 줄 수 있어요.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: `${noisy()} 엔 "초당 ${refill()}건 넘으면 429" 로 공지했다. 다른 고객사는 아무것도 못 느꼈을 거다. 잘했어.`,
      },
      { from: 'angel', text: '막는 것도 서비스예요. 한 곳 때문에 모두가 멈추지 않게!' },
    ],
    prompts: {
      'd-limit': [
        {
          text: '고객사별로 제한을 걸어서 한 곳만 막히게 하겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 전체를 막으면 그게 또 장애야.' }],
        },
        {
          text: `${noisy()} 를 그냥 차단하면 안 될까요?`,
          effects: { devil: -3, angel: -1 },
          reactions: [{ from: 'devil', text: '돈 내는 고객이다. 막을 게 아니라 속도를 맞추게 해야지.' }],
        },
      ],
    },
  },
}))
