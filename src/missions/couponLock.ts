import { withRedis } from '../redis/cli'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * The spring first-come coupon went out 103 times for 100 people: three app servers checked
 * "is there one left?" at the same moment. Fix the Redis lock (SET NX PX, release only your own
 * token), find who got two, and keep the recipients in a Set so a member can never be added twice.
 */
export const COUPON_DIR = `${HOME}/coupon-service`
export const LOCK_PY = `${COUPON_DIR}/lock.py`
export const LOCK_TEST = `${COUPON_DIR}/test_lock.py`
export const ISSUED = 'coupon:spring:issued'
export const USERS = 'coupon:spring:users'
export const DUPES_FILE = `${HOME}/coupon-duplicates.txt`
/** The members who got two. */
export const dupes = () =>
  perDeal(
    ['u1017', 'u1058', 'u1093'],
    ['u1009', 'u1041', 'u1066', 'u1088'],
    ['u1033', 'u1071'],
    ['u1012', 'u1026', 'u1054', 'u1079', 'u1097'],
  )
const sent = () => 100 + dupes().length
const COUNT = ['', '한', '두', '세', '네', '다섯']

export function issued(): string[] {
  const list = Array.from({ length: 100 }, (_, i) => `u${1001 + i}`)
  // The ones that went out twice, each a moment after the first.
  for (const [k, u] of dupes().entries()) list.splice(list.indexOf(u) + 1 + k, 0, u)
  return list
}

const BROKEN = `    token = uuid.uuid4().hex
    # TODO: 지금은 무조건 덮어쓴다. 아무도 안 잡았을 때만(nx) 잡고, ttl_ms 뒤엔 저절로 풀리게(px) 하세요.
    r.set(f'lock:{name}', token)
    return token


def release(r, name, token):
    """내 락이면 푼다. 내 것이 아니면(이미 만료돼 남이 잡았으면) 건드리지 않는다."""
    # TODO: 지금은 남의 락도 지운다. RELEASE_SCRIPT 로 내 토큰일 때만 지우세요.
    r.delete(f'lock:{name}')
`

const FIXED = `    token = uuid.uuid4().hex
    if r.set(f'lock:{name}', token, nx=True, px=ttl_ms):
        return token
    return None


def release(r, name, token):
    """내 락이면 푼다. 내 것이 아니면(이미 만료돼 남이 잡았으면) 건드리지 않는다."""
    r.eval(RELEASE_SCRIPT, 1, f'lock:{name}', token)
`

export const LOCK_SRC = `"""쿠폰 발급용 분산 락 (Redis).

서버 여러 대가 같은 쿠폰을 동시에 발급하지 않도록, 발급 전에 락을 잡는다.
r 은 redis-py 와 사용법이 같아요: r.set(키, 값, nx=True, px=밀리초), r.get(키), r.eval(스크립트, 키 개수, *인자)
"""
import uuid

# 내 토큰일 때만 지운다. 읽기 · 비교 · 지우기가 Redis 안에서 한 번에 실행된다.
RELEASE_SCRIPT = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end"


def acquire(r, name, ttl_ms=3000):
    """락을 잡으면 토큰(문자열)을, 이미 누가 잡고 있으면 None 을 돌려준다."""
${BROKEN}`

export const LOCK_TEST_SRC = `"""lock.py 테스트. 실행: python3 test_lock.py (테스트는 고치지 마세요)"""
from lock import RELEASE_SCRIPT, acquire, release


class FakeRedis:
    """테스트용 가짜 Redis. now(밀리초)를 직접 움직여 만료를 흉내 낸다."""

    def __init__(self):
        self.data, self.until, self.now = {}, {}, 0

    def _alive(self, key):
        if key in self.until and self.until[key] <= self.now:
            self.data.pop(key, None)
            self.until.pop(key, None)
        return key in self.data

    def set(self, key, value, nx=False, px=None):
        if nx and self._alive(key):
            return None
        self.data[key] = value
        self.until.pop(key, None)
        if px is not None:
            self.until[key] = self.now + px
        return True

    def get(self, key):
        return self.data.get(key) if self._alive(key) else None

    def delete(self, key):
        existed = self._alive(key)
        self.data.pop(key, None)
        self.until.pop(key, None)
        return int(existed)

    def eval(self, script, numkeys, *args):
        assert script == RELEASE_SCRIPT, '이 테스트용 Redis 는 RELEASE_SCRIPT 만 알아요'
        key, token = args[0], args[1]
        if self.get(key) == token:
            return self.delete(key)
        return 0


r = FakeRedis()

# 1. 서버 A 가 잡으면 서버 B 는 못 잡는다
a = acquire(r, 'coupon')
assert a is not None, '아무도 없으면 잡혀야 해요'
assert acquire(r, 'coupon') is None, '누가 잡고 있으면 None 이어야 해요 (nx)'

# 2. 풀면 다시 잡을 수 있다
release(r, 'coupon', a)
b = acquire(r, 'coupon')
assert b is not None, '푼 뒤에는 다시 잡혀야 해요'

# 3. B 가 멈춰서 못 풀어도, ttl 이 지나면 저절로 풀린다
r.now += 3001
c = acquire(r, 'coupon')
assert c is not None, 'ttl_ms 가 지나면 저절로 풀려야 해요 (px)'

# 4. 늦게 깨어난 B 가 release 해도, 지금 주인 C 의 락은 그대로
release(r, 'coupon', b)
assert r.get('lock:coupon') == c, '남의 락을 지우면 안 돼요. 내 토큰일 때만 지우세요'
print('OK — 테스트 4개 통과')
`

async function prepare(disk: Disk) {
  if (await disk.exists(LOCK_PY)) return
  await disk.mkdirp(COUPON_DIR)
  await disk.writeText(LOCK_PY, LOCK_SRC)
  await disk.writeText(LOCK_TEST, LOCK_TEST_SRC)
  await withRedis(disk, (r) => {
    r.run(['DEL', ISSUED, USERS])
    r.run(['RPUSH', ISSUED, ...issued()])
    r.run(['SET', 'coupon:spring:remaining', '0'])
  })
}

async function lockFixed(ws: Workspace): Promise<boolean> {
  const unchanged = (await ws.disk.readText(LOCK_TEST).catch(() => '')) === LOCK_TEST_SRC
  return unchanged && ws.pythonRuns.some((r) => r.script === LOCK_TEST && r.exitCode === 0)
}

async function dupesFound(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(DUPES_FILE).catch(() => null)
  if (!text) return false
  const got = new Set(
    text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  )
  return got.size === dupes().length && dupes().every((u) => got.has(u))
}

async function setBuilt(ws: Workspace): Promise<boolean> {
  const want = new Set(issued())
  return withRedis(ws.disk, (r) => {
    const reply = r.run(['SMEMBERS', USERS])
    if (reply.t !== 'array' || reply.v.length !== want.size) return false
    return reply.v.every((m) => m.t === 'bulk' && want.has(m.v))
  })
}

export const couponLock: MissionDef = dealtMission(() => ({
  id: 'coupon-redis-lock',
  title: `선착순 쿠폰 100장이 ${sent()}장 나갔다`,
  summary: `서버 세 대가 동시에 "남았나?" 를 보고 발급해 봄 쿠폰이 ${sent()}장 나갔다. Redis 락을 제대로 고치고(SET NX PX, 내 토큰일 때만 해제), 두 번 받은 회원을 찾고, 받은 사람을 Set 으로 기록해 중복을 원천 차단한다.`,
  rank: '시니어',
  skill: 'Redis · 동시성 · Python',
  service: 'Dativus 회원',
  from: 'devil',
  chapter: 'redis-lock',
  names: ['~/coupon-duplicates.txt', USERS],
  parSeconds: 720,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'lock',
      label: 'lock.py 의 acquire · release 를 고쳐 test_lock.py 통과',
      hint: '`code ~/coupon-service/lock.py`. 잡기는 `r.set(키, token, nx=True, px=ttl_ms)` 가 참일 때만 token, 아니면 None. 풀기는 `r.delete` 대신 `r.eval(RELEASE_SCRIPT, 1, 키, token)`. 그다음 `cd ~/coupon-service` → `python3 test_lock.py`.',
      check: lockFixed,
    },
    {
      id: 'dupes',
      label: '두 번 받은 회원 아이디를 ~/coupon-duplicates.txt 에 한 줄씩',
      hint: '`redis-cli LRANGE coupon:spring:issued 0 -1 | sort | uniq -d > ~/coupon-duplicates.txt`. uniq -d 는 두 번 이상 나온 줄만 보여 줘요(정렬이 먼저).',
      check: dupesFound,
    },
    {
      id: 'set',
      label: `받은 회원을 Set(${USERS})으로 기록`,
      hint: '`redis-cli LRANGE coupon:spring:issued 0 -1 | xargs redis-cli SADD coupon:spring:users` 그리고 `redis-cli SCARD coupon:spring:users` 가 100 인지 봐요. SADD 는 이미 있는 회원이면 0 을 돌려줘서, 발급 전에 "이미 받았나" 를 한 번에 막을 수 있어요.',
      check: setBuilt,
    },
  ],

  solution: [
    {
      title: '무슨 일이 있었나',
      commands: [
        'cd ~/coupon-service',
        'cat lock.py',
        'redis-cli LLEN coupon:spring:issued',
        'redis-cli GET coupon:spring:remaining',
      ],
      text: `acquire 가 nx 없이 덮어써서 세 서버가 모두 락을 "잡았다". release 는 남의 락까지 지운다. 100장 쿠폰이 ${sent()}번 기록됐다.`,
    },
    {
      title: '락 고치기',
      edit: { file: LOCK_PY, find: BROKEN, replace: FIXED },
      text: 'NX: 비어 있을 때만 잡는다. PX: 잡은 서버가 죽어도 3초 뒤 풀린다. 풀 때는 토큰을 비교해 내 락만 지운다(Lua 로 한 번에).',
    },
    {
      title: '테스트',
      commands: ['python3 test_lock.py'],
      text: '네 가지 경우(동시 잡기, 다시 잡기, 만료, 늦게 깬 서버의 해제)를 모두 통과한다.',
    },
    {
      title: '두 번 받은 회원',
      commands: [
        'redis-cli LRANGE coupon:spring:issued 0 -1 | sort | uniq -d > ~/coupon-duplicates.txt',
        'cat ~/coupon-duplicates.txt',
      ],
      text: `${dupes().join(' · ')}. CS 팀이 이 ${COUNT[dupes().length]} 명에게 연락해 한 장을 회수한다.`,
    },
    {
      title: '받은 사람은 Set 으로',
      commands: [
        'redis-cli LRANGE coupon:spring:issued 0 -1 | xargs redis-cli SADD coupon:spring:users',
        'redis-cli SCARD coupon:spring:users',
        `redis-cli SADD coupon:spring:users ${dupes()[0]}`,
      ],
      text: '중복은 Set 에 한 번만 들어가 100명. 다시 넣으면 0 이 나온다: 발급 전에 SADD 가 1 일 때만 발급하면 한 사람이 두 장 받을 수 없다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: `봄 선착순 쿠폰 100장인데 ${sent()}장이 나갔다. 비용은 둘째 치고 "두 장 받은 사람이 있다" 고 커뮤니티에 올라왔어. 락을 걸어 놨다더니 이게 뭐야. ~/coupon-service`,
        prompt: 'd-coupon',
      },
      {
        from: 'angel',
        text: '문재현 책임님 말로는 락 코드가 "잡기" 도 "풀기" 도 반쯤만 돼 있대요. 테스트(test_lock.py)에 네 가지 경우가 다 있어요.',
      },
    ],
    steps: {
      lock: [{ from: 'angel', text: '락은 고쳤어요. 이미 나간 건 기록을 보고 찾아야 해요.' }],
      dupes: [{ from: 'devil', text: 'CS 에 넘겼다. 다시는 같은 사람이 두 번 못 받게 해.' }],
    },
    complete: [
      { from: 'devil', text: '락은 동시에 들어오는 걸 막고, Set 은 두 번 받는 걸 막는다. 둘 다 있어야 한다. 잘했다.' },
      { from: 'angel', text: '분산 환경에선 "내 것만 푼다" 가 제일 자주 빠지는 부분이에요. 이제 안 잊겠죠?' },
    ],
    prompts: {
      'd-coupon': [
        {
          text: '락 코드를 테스트로 고치고, 중복 받은 회원을 찾아 정리하겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 원인, 피해 범위, 재발 방지. 세 개 다.' }],
        },
        {
          text: '서버를 한 대로 줄이면 되지 않을까요?',
          effects: { devil: -4 },
          reactions: [{ from: 'devil', text: '쿠폰 열리는 순간 트래픽이 평소 스무 배다. 한 대로는 바로 죽어.' }],
        },
      ],
    },
  },
}))
