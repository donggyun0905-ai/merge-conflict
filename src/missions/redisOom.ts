import { withRedis } from '../redis/cli'
import type { Redis } from '../redis/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * Emergency: nobody can log in. The shared Redis is at maxmemory with the noeviction policy, so
 * every write (a new login session) fails with OOM. A one-off export job left big keys behind with
 * no TTL. Remove them, keep everyone's session, and pick a policy that evicts instead of refusing.
 */
export const OOM_NOTE = `${HOME}/redis-oom.md`
export const SESSIONS = 200
const sessionKey = (i: number) => `session:u${1000 + i}`
const EXPORTS = 8

const NOTE = `# 긴급: 로그인 안 됨 (공용 Redis)

에러 로그:
  OOM command not allowed when used memory > 'maxmemory'.   (SET session:… 에서)

공용 Redis 에 같이 있는 것
- session:*      로그인 세션 (지우면 전원 로그아웃)
- cache:*        화면 캐시 (지워도 다시 채워짐)
- 그 밖에 누가 넣었는지 모르는 키가 있을 수 있음

봐야 할 것: redis-cli INFO memory, redis-cli CONFIG GET maxmemory-policy, redis-cli --scan, redis-cli MEMORY USAGE 키
`

async function seed(disk: Disk) {
  await withRedis(disk, (r) => {
    r.run(['CONFIG', 'SET', 'maxmemory', '0'])
    r.run(['CONFIG', 'SET', 'maxmemory-policy', 'noeviction'])
    for (let i = 0; i < SESSIONS; i++) r.run(['SET', sessionKey(i), `{"user":${1000 + i}}`, 'EX', '86400'])
    for (let i = 0; i < 120; i++) r.run(['SET', `cache:screen:${i}`, `{"items":[${'1,'.repeat(20)}1]}`, 'EX', '3600'])
    // The monthly export job (run by hand last week) left its pages behind, with no TTL.
    for (let i = 1; i <= EXPORTS; i++) r.run(['SET', `tmp:export:2026-02:${i}`, 'x'.repeat(6000)])
    r.run(['CONFIG', 'SET', 'maxmemory', String(Math.floor(r.usedMemory() * 0.98))])
  })
}

async function prepare(disk: Disk) {
  if (await disk.exists(OOM_NOTE)) return
  await disk.mkdirp(HOME)
  await disk.writeText(OOM_NOTE, NOTE)
  await seed(disk)
}

const sessionsLeft = (r: Redis) =>
  Array.from({ length: SESSIONS }, (_, i) => r.run(['EXISTS', sessionKey(i)])).filter((x) => x.t === 'int' && x.v === 1)
    .length

const exportsLeft = (r: Redis) => r.keys().filter((k) => k.startsWith('tmp:export:')).length

async function cleaned(ws: Workspace): Promise<boolean> {
  return withRedis(ws.disk, (r) => exportsLeft(r) === 0 && sessionsLeft(r) === SESSIONS)
}

async function policySet(ws: Workspace): Promise<boolean> {
  return withRedis(ws.disk, (r) => {
    const reply = r.run(['CONFIG', 'GET', 'maxmemory-policy'])
    const v = reply.t === 'array' ? reply.v[1] : null
    return !!v && v.t === 'bulk' && v.v !== 'noeviction'
  })
}

/** When time runs out, the platform team cleans up. */
export async function recoverRedisOom(disk: Disk) {
  await prepare(disk)
  await withRedis(disk, (r) => {
    for (const k of r.keys().filter((k) => k.startsWith('tmp:export:'))) r.run(['DEL', k])
    r.run(['CONFIG', 'SET', 'maxmemory-policy', 'volatile-lru'])
  })
}

export const redisOom: MissionDef = {
  id: 'redis-oom-sessions',
  title: '긴급: 아무도 로그인이 안 된다',
  summary:
    '공용 Redis 가 maxmemory 에 닿았고 정책이 noeviction 이라, 새 로그인 세션을 쓰는 순간 OOM 오류가 난다. 메모리를 차지한 범인 키를 찾아 지우되 다른 사람의 세션은 지키고, 가득 차도 쓰기를 거절하지 않는 정책으로 바꾼다.',
  rank: '미들',
  skill: 'Redis · 메모리 · 장애 대응',
  service: 'Dativus 회원',
  from: 'devil',
  chapter: 'redis-memory',
  parSeconds: 420,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'cleanup',
      label: '메모리를 차지한 키를 지우기 (로그인 세션은 하나도 잃지 않게)',
      hint: '`redis-cli INFO memory` 로 used_memory 와 maxmemory 를 봐요. `redis-cli --scan` 으로 키 종류를 보고 `redis-cli MEMORY USAGE 키` 로 크기를 재요. 만료 없는 tmp:export:* 가 범인이면 `redis-cli --scan --pattern "tmp:export:*" | xargs redis-cli DEL`.',
      check: cleaned,
      async stuck(ws) {
        const lost = await withRedis(ws.disk, (r) => sessionsLeft(r) < SESSIONS)
        return lost
          ? '로그인 세션(session:*)이 지워졌어요. 그 사람들은 다시 로그인해야 해요. FLUSHALL · 패턴 DEL 은 지울 키만 골라서!'
          : null
      },
    },
    {
      id: 'policy',
      label: '가득 차도 쓰기를 거절하지 않는 maxmemory-policy 로 바꾸기',
      hint: '`redis-cli CONFIG GET maxmemory-policy` 가 noeviction 이면 가득 찼을 때 쓰기를 거절해요. 세션과 캐시가 모두 TTL 이 있으니 `redis-cli CONFIG SET maxmemory-policy volatile-lru` (TTL 있는 키 중 오래 안 쓴 것부터 버림).',
      check: policySet,
    },
  ],

  solution: [
    {
      title: '무엇이 메모리를 먹었나',
      commands: [
        'cat ~/redis-oom.md',
        'redis-cli INFO memory',
        'redis-cli CONFIG GET maxmemory-policy',
        'redis-cli --scan --pattern "tmp:*"',
        'redis-cli MEMORY USAGE tmp:export:2026-02:1',
        'redis-cli TTL tmp:export:2026-02:1',
      ],
      text: '한 달에 한 번 손으로 돌린 내보내기 작업이 큰 키 8개를 만료 없이 남겼다. 이것만으로 메모리의 절반 가까이다.',
    },
    {
      title: '범인 키만 지우기',
      commands: ['redis-cli --scan --pattern "tmp:export:*" | xargs redis-cli DEL', 'redis-cli INFO memory'],
      text: 'FLUSHALL 이었다면 로그인 세션까지 지워 전원 로그아웃이었다. 지울 키만 패턴으로 골랐다.',
    },
    {
      title: '정책 바꾸기',
      commands: ['redis-cli CONFIG SET maxmemory-policy volatile-lru', 'redis-cli SET session:check ok EX 60'],
      text: 'noeviction 은 가득 차면 쓰기를 거절한다. volatile-lru 는 TTL 있는 키 중 오래 안 쓴 것부터 버린다. 캐시 전용 Redis 라면 allkeys-lru 가 보통이다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '긴급. 로그인이 전부 실패한다. 에러 로그에 OOM 이 찍혀. 공용 Redis 다. 지금 바로 봐. ~/redis-oom.md',
        prompt: 'd-redis-oom',
      },
      {
        from: 'angel',
        text: '문재현 책임님은 지금 비행기 안이래요! 메모리를 뭐가 먹고 있는지부터 봐 주세요. 세션은 절대 지우면 안 돼요.',
      },
    ],
    steps: {
      cleanup: [{ from: 'angel', text: '로그인 다시 돼요! 그런데 또 가득 차면 똑같이 막혀요. 정책도 봐 주세요.' }],
    },
    complete: [
      { from: 'devil', text: '복구 확인. 내보내기 작업 만든 사람한테 TTL 쓰라고 전해. 만료 없는 키는 시한폭탄이다.' },
      { from: 'angel', text: '세션 하나도 안 잃고 막았어요! 문재현 책임님이 착륙하면 자랑할게요.' },
    ],
    prompts: {
      'd-redis-oom': [
        {
          text: '메모리를 차지한 키부터 찾겠습니다. 세션은 건드리지 않겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 빨리.' }],
        },
        {
          text: 'maxmemory 를 두 배로 올리면 바로 풀리지 않을까요?',
          effects: { devil: -1 },
          reactions: [
            { from: 'devil', text: '서버 메모리는 그대로다. 넘치면 Redis 가 통째로 죽어. 먹는 놈부터 찾아.' },
          ],
        },
      ],
    },
  },
}
