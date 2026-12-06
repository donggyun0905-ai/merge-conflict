import { withRedis } from '../redis/cli'
import type { Redis } from '../redis/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * After yesterday's deploy the bus arrival cache was written without a TTL: the app shows the
 * same "3분 후 도착" for hours, and a renamed stop keeps its old name. Expire the stale keys,
 * invalidate the renamed stop, and put the TTL back in the code.
 */
export const CACHE_DIR = `${HOME}/commute-cache`
export const CACHE_PY = `${CACHE_DIR}/cache.py`
export const CACHE_TEST = `${CACHE_DIR}/test_cache.py`
export const NOTICE = `${CACHE_DIR}/notice.txt`
export const STATION_KEY = 'station:name:2204'
export const OLD_NAME = '강남'
export const NEW_NAME = '강남역'
const STATIONS = Array.from({ length: 12 }, (_, i) => 101 + i)

const BROKEN = `    r.set(f'bus:arrival:{station_id}', json.dumps(arrivals, ensure_ascii=False))`
const FIXED = `    r.set(f'bus:arrival:{station_id}', json.dumps(arrivals, ensure_ascii=False), ex=ARRIVAL_TTL)`

export const CACHE_SRC = `"""버스 도착 정보 캐시 (맑은 출근길 API).

r 은 Redis 클라이언트예요. redis-py 와 사용법이 같아요: r.set(키, 값, ex=초), r.get(키)
"""
import json

ARRIVAL_TTL = 30  # 도착 정보는 30초만 믿을 수 있어요


def save_arrival(r, station_id, arrivals):
    """정류장의 도착 정보를 캐시에 넣는다."""
${BROKEN}


def load_arrival(r, station_id):
    """캐시에 있으면 도착 정보, 없으면 None (그러면 API 를 다시 부른다)."""
    raw = r.get(f'bus:arrival:{station_id}')
    return json.loads(raw) if raw else None
`

export const CACHE_TEST_SRC = `"""cache.py 테스트. 실행: python3 test_cache.py (테스트는 고치지 마세요)"""
from cache import ARRIVAL_TTL, load_arrival, save_arrival


class FakeRedis:
    """테스트용 가짜 Redis: set 에 넘긴 ex(초)를 기억한다."""

    def __init__(self):
        self.data, self.ttl = {}, {}

    def set(self, key, value, ex=None):
        self.data[key] = value
        self.ttl[key] = ex

    def get(self, key):
        return self.data.get(key)


r = FakeRedis()
save_arrival(r, 101, [{'bus': '146', 'min': 3}])
assert load_arrival(r, 101) == [{'bus': '146', 'min': 3}], '넣은 값을 그대로 읽어야 해요'
assert r.ttl['bus:arrival:101'] is not None, 'TTL 이 없어요. 이 키는 지우기 전까지 영원히 남아요'
assert r.ttl['bus:arrival:101'] == ARRIVAL_TTL, f'TTL 은 ARRIVAL_TTL({ARRIVAL_TTL}초)이어야 해요'
print('OK — 테스트 3개 통과')
`

const NOTICE_TXT = `[운영 공지] 정류장 이름 변경 (3/2 06:00 반영)

- 2204 정류장: ${OLD_NAME} → ${NEW_NAME}

DB 는 바뀌었어요. 앱 화면은 캐시(Redis 키 ${STATION_KEY})를 먼저 봐요.
`

const ttlOf = (r: Redis, key: string) => {
  const reply = r.run(['TTL', key])
  return reply.t === 'int' ? reply.v : -2
}

async function prepare(disk: Disk) {
  if (await disk.exists(CACHE_PY)) return
  await disk.mkdirp(CACHE_DIR)
  await disk.writeText(CACHE_PY, CACHE_SRC)
  await disk.writeText(CACHE_TEST, CACHE_TEST_SRC)
  await disk.writeText(NOTICE, NOTICE_TXT)
  await withRedis(disk, (r) => {
    STATIONS.forEach((id, i) => {
      const value = JSON.stringify([{ bus: String(140 + (i % 7)), min: 3 }])
      // Written by yesterday's deploy without a TTL, except a few from the old version.
      r.run(i % 3 === 2 ? ['SET', `bus:arrival:${id}`, value, 'EX', '30'] : ['SET', `bus:arrival:${id}`, value])
    })
    r.run(['SET', STATION_KEY, OLD_NAME])
    r.run(['SET', 'session:u1042', '{"user":1042}', 'EX', '86400'])
    r.run(['SET', 'session:u2210', '{"user":2210}', 'EX', '86400'])
  })
}

async function arrivalsExpire(ws: Workspace): Promise<boolean> {
  return withRedis(ws.disk, (r) =>
    r
      .keys()
      .filter((k) => k.startsWith('bus:arrival:'))
      .every((k) => {
        const t = ttlOf(r, k)
        return t >= 0 && t <= 60
      }),
  )
}

async function stationFresh(ws: Workspace): Promise<boolean> {
  return withRedis(ws.disk, (r) => {
    const reply = r.run(['GET', STATION_KEY])
    return reply.t === 'nil' || (reply.t === 'bulk' && reply.v === NEW_NAME)
  })
}

async function testsPassed(ws: Workspace): Promise<boolean> {
  const unchanged = (await ws.disk.readText(CACHE_TEST).catch(() => '')) === CACHE_TEST_SRC
  return unchanged && ws.pythonRuns.some((r) => r.script === CACHE_TEST && r.exitCode === 0)
}

export const cacheTtl: MissionDef = {
  id: 'cache-ttl-stale',
  title: '버스 도착 시간이 몇 시간째 그대로다',
  summary:
    '어제 배포 뒤 버스 도착 캐시에 TTL 이 빠져 같은 "3분 후 도착" 이 계속 보인다. 남은 캐시 키에 만료를 걸고, 이름이 바뀐 정류장 캐시를 지우고, 코드에 TTL 을 되돌린다.',
  rank: '주니어',
  skill: 'Redis · 캐시',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'redis-cache',
  parSeconds: 420,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'expire',
      label: 'bus:arrival:* 캐시 키가 모두 60초 안에 만료되게 하기',
      hint: '`redis-cli --scan --pattern "bus:arrival:*"` 로 키를 보고 `redis-cli TTL 키` 로 확인해요(-1 은 만료 없음). 하나씩 `EXPIRE 키 30` 해도 되고, `redis-cli --scan --pattern "bus:arrival:*" | xargs -I{} redis-cli EXPIRE {} 30` 으로 한 번에 해도 돼요. 지워도(DEL) 다음 조회에서 새로 채워져요.',
      check: arrivalsExpire,
    },
    {
      id: 'station',
      label: `이름이 바뀐 정류장 캐시(${STATION_KEY}) 무효화`,
      hint: '`cat ~/commute-cache/notice.txt` 로 바뀐 이름을 보고, `redis-cli DEL station:name:2204` 로 지워요. 다음 조회가 DB 에서 새 이름을 가져와요.',
      check: stationFresh,
    },
    {
      id: 'code',
      label: 'cache.py 에 TTL 을 되돌려 test_cache.py 통과',
      hint: '`code ~/commute-cache/cache.py` 의 `r.set(...)` 끝에 `ex=ARRIVAL_TTL` 을 넣어요. 그다음 `cd ~/commute-cache` → `python3 test_cache.py`.',
      check: testsPassed,
    },
  ],

  solution: [
    {
      title: '무엇이 남아 있나',
      commands: [
        'redis-cli --scan --pattern "bus:arrival:*"',
        'redis-cli TTL bus:arrival:101',
        'redis-cli TTL bus:arrival:103',
      ],
      text: '101 은 -1(만료 없음), 103 처럼 옛 버전이 쓴 키만 TTL 이 있다. 어제 배포가 TTL 을 빼먹었다.',
    },
    {
      title: '남은 키에 만료 걸기',
      commands: ['redis-cli --scan --pattern "bus:arrival:*" | xargs -I{} redis-cli EXPIRE {} 30'],
      text: 'KEYS * 대신 SCAN 으로 찾고 30초 만료를 건다. 30초 뒤엔 앱이 API 에서 새 도착 정보를 가져온다.',
    },
    {
      title: '이름이 바뀐 정류장',
      commands: [
        'cat ~/commute-cache/notice.txt',
        'redis-cli GET station:name:2204',
        'redis-cli DEL station:name:2204',
      ],
      text: '원본(DB)이 바뀌었으니 캐시를 지운다(무효화). 다음 조회가 DB 에서 "강남역" 을 가져와 다시 캐시에 넣는다.',
    },
    {
      title: '코드에 TTL 되돌리기',
      commands: ['cd ~/commute-cache', 'cat cache.py'],
      edit: { file: CACHE_PY, find: BROKEN, replace: FIXED },
      text: 'r.set 에 ex=ARRIVAL_TTL 을 넣는다. 캐시 키는 만료가 기본이어야 한다.',
    },
    {
      title: '테스트',
      commands: ['python3 test_cache.py'],
      text: '테스트가 TTL 이 30초인지 확인한다. FLUSHALL 했으면 같은 Redis 의 로그인 세션(session:*)까지 지웠을 것이다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '맑은 출근길 민원이 쏟아진다. 버스 도착 시간이 어제 저녁부터 "3분 후" 그대로라고. 정류장 이름도 옛날 거고. 캐시 문제 같다. ~/commute-cache',
        prompt: 'd-cache-ttl',
      },
      {
        from: 'angel',
        text: '데이터플랫폼팀 문재현 책임님 말로는 어제 배포에서 캐시 TTL 이 빠졌대요. Redis 콘솔에서 `TTL 키` 부터 확인해 보세요!',
      },
    ],
    steps: {
      expire: [{ from: 'angel', text: '도착 정보가 다시 30초마다 바뀌어요. 이번엔 이름이 바뀐 정류장!' }],
      station: [{ from: 'angel', text: '이제 코드도 고쳐야 다음 배포 때 또 안 생겨요.' }],
    },
    complete: [
      { from: 'devil', text: '민원 멈췄다. 캐시에 만료 없는 키는 시한폭탄이야. 기억해.' },
      { from: 'angel', text: 'TTL 은 안전망, 지우기(무효화)는 정확도. 둘 다 챙기면 돼요!' },
    ],
    prompts: {
      'd-cache-ttl': [
        {
          text: '남은 캐시에 만료부터 걸고, 코드도 고치겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '순서 좋다. 불부터 끄고 원인.' }],
        },
        {
          text: 'FLUSHALL 로 Redis 를 싹 비우면 안 될까요?',
          effects: { devil: -3 },
          reactions: [
            { from: 'devil', text: '그 Redis 에 로그인 세션도 있다. 전 사용자를 로그아웃시킬 거냐. 필요한 키만 지워.' },
          ],
        },
      ],
    },
  },
}
