import { withRedis } from '../../redis/cli'
import type { Redis, Reply } from '../../redis/engine'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 2차 · Redis 자료형 (미들, before `walk-weekly-ranking`): a hash (HSET · HGETALL), a
 * list (LPUSH · LRANGE) and a sorted set (ZADD · ZINCRBY · ZREVRANGE WITHSCORES), then taking the
 * three keys away. Only the `edu:` keys below are touched.
 *
 * A key that was made counts while it is there with the right shape, or once DEL took it away
 * after it was made. Reading counts from the terminal (`redis-cli …`), the console app, or the key
 * browser (opening a key sends TYPE, logged like the same command).
 */
export const EDU_HASH = 'edu:profile:1'
export const EDU_LIST = 'edu:recent'
export const EDU_ZSET = 'edu:score'
export const EDU_KEYS = [EDU_HASH, EDU_LIST, EDU_ZSET]
/** u3 starts last (90) and ZINCRBY 300 puts it on top (390). */
export const BOOSTED = 'u3'
export const BOOSTED_SCORE = 390

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A Redis command run from the terminal (`redis-cli … CMD`), the console app (`CMD`), or the key
 * browser (several commands in one entry, joined with `; `).
 */
export function ranRedis(ws: Workspace, cmd: string) {
  const app = new RegExp(`(?:^|;)\\s*${cmd}\\b`, 'i')
  const cli = new RegExp(`\\bredis-cli\\s+(?:-\\S+\\s+\\S+\\s+)*${cmd}\\b`, 'i')
  return ranCommand(ws, ['redis'], app) || ranCommand(ws, ['shell'], cli)
}

/** Opened in the key browser, or read with one of these commands. */
const looked = (ws: Workspace, key: string, reads: string[]) =>
  [...reads, 'TYPE'].some((c) => ranRedis(ws, `${c}\\s+${esc(key)}`))

const int = (r: Reply) => (r.t === 'int' ? r.v : 0)
const typeOf = (r: Redis, key: string) => {
  const t = r.run(['TYPE', key])
  return t.t === 'status' ? t.v : 'none'
}

async function prepare(disk: Disk) {
  await withRedis(disk, (r) => {
    r.run(['DEL', ...EDU_KEYS])
  })
}

/** There now with this shape, or made and then deleted with DEL (the last step). */
async function made(ws: Workspace, key: string, write: string, ok: (r: Redis) => boolean) {
  const now = await withRedis(ws.disk, ok)
  if (now) return true
  const gone = await withRedis(ws.disk, (r) => int(r.run(['EXISTS', key])) === 0)
  return gone && ranRedis(ws, `${write}\\s+${esc(key)}`) && ranRedis(ws, `DEL\\b[^;]*\\s${esc(key)}\\b`)
}

const hashMade = (ws: Workspace) =>
  made(
    ws,
    EDU_HASH,
    'HSET',
    (r) =>
      typeOf(r, EDU_HASH) === 'hash' &&
      int(r.run(['HLEN', EDU_HASH])) >= 3 &&
      int(r.run(['HEXISTS', EDU_HASH, 'team'])) === 1,
  )
const listMade = (ws: Workspace) =>
  made(ws, EDU_LIST, '[LR]PUSH', (r) => typeOf(r, EDU_LIST) === 'list' && int(r.run(['LLEN', EDU_LIST])) >= 3)
const zsetMade = (ws: Workspace) =>
  made(ws, EDU_ZSET, 'ZINCRBY', (r) => {
    if (typeOf(r, EDU_ZSET) !== 'zset' || int(r.run(['ZCARD', EDU_ZSET])) < 3) return false
    const s = r.run(['ZSCORE', EDU_ZSET, BOOSTED])
    return s.t === 'bulk' && Number(s.v) === BOOSTED_SCORE
  })

const allGone = (ws: Workspace) => withRedis(ws.disk, (r) => int(r.run(['EXISTS', ...EDU_KEYS])) === 0)

/** SET or GET on a key that already holds a hash, list or sorted set: WRONGTYPE. */
async function wrongType(ws: Workspace, key: string, kind: string) {
  const t = await withRedis(ws.disk, (r) => typeOf(r, key))
  if (t !== 'none' && t !== kind)
    return `${key} 가 ${t} 로 이미 있어요. 다른 자료형 명령을 쓰면 WRONGTYPE 오류가 나요. \`redis-cli DEL ${key}\` 로 지우고 다시 만들어요.`
  if (t === kind && ranRedis(ws, `(?:GET|SET)\\s+${esc(key)}`))
    return `${key} 는 ${kind} 라서 GET · SET 이 아니라 그 자료형 명령으로 읽어요 (WRONGTYPE 오류가 난 이유예요).`
  return null
}

const HSET = `redis-cli HSET ${EDU_HASH} name 인턴 team data floor 7`
const LPUSH = `redis-cli LPUSH ${EDU_LIST} 로그인 검색 결제`
const ZADD = `redis-cli ZADD ${EDU_ZSET} 120 u1 340 u2 90 ${BOOSTED}`
const ZINCRBY = `redis-cli ZINCRBY ${EDU_ZSET} 300 ${BOOSTED}`
const ZREVRANGE = `redis-cli ZREVRANGE ${EDU_ZSET} 0 2 WITHSCORES`

export const redisTypesTraining: MissionDef = {
  id: 'edu-redis-types',
  title: '기초 교육: Redis 자료형 (해시 · 리스트 · 정렬 집합)',
  summary: `키 하나에 값 하나만 있는 게 아니다. 해시 ${EDU_HASH}, 리스트 ${EDU_LIST}, 정렬 집합 ${EDU_ZSET} 을 만들어 읽고, 끝나면 지운다. 다른 키는 건드리지 않는다.`,
  rank: '미들',
  skill: 'Redis',
  service: '기초 교육',
  from: 'angel',
  chapter: 'redis-zset',
  names: EDU_KEYS,
  parSeconds: 300,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'hash',
      label: `해시 ${EDU_HASH} 만들고 읽기 (HSET · HGETALL)`,
      hint: `\`${HSET}\` 다음 \`redis-cli HGETALL ${EDU_HASH}\`. 해시는 키 하나 안에 칸(field) 과 값이 여러 쌍 있어요. 한 칸만 읽을 때는 \`HGET ${EDU_HASH} team\`.`,
      gui: `**Redis 콘솔** → \`+ 키 추가\` → 자료형 Hash, 키 이름 \`edu:profile:1\`, 필드 \`name\` · 값 \`인턴\` → \`만들기\`. 키를 열고 아래 칸에 \`team\` · \`data\`, \`floor\` · \`7\` 을 \`추가\`. 키를 열면 HGETALL 로 읽어요.`,
      check: async (ws) => (await hashMade(ws)) && looked(ws, EDU_HASH, ['HGETALL', 'HGET', 'HMGET']),
      stuck: (ws) => wrongType(ws, EDU_HASH, 'hash'),
    },
    {
      id: 'list',
      label: `리스트 ${EDU_LIST} 에 3개 넣고 읽기 (LPUSH · LRANGE)`,
      hint: `\`${LPUSH}\` 다음 \`redis-cli LRANGE ${EDU_LIST} 0 -1\`. LPUSH 는 왼쪽(앞)에 넣어서 마지막에 넣은 "결제" 가 맨 앞이에요. 0 -1 은 처음부터 끝까지.`,
      gui: `\`+ 키 추가\` → 자료형 List, 키 이름 \`edu:recent\`, 원소 \`로그인\` → \`만들기\`. 키를 열고 아래에서 넣을 위치 "앞에 (LPUSH)" 로 \`검색\`, \`결제\` 를 \`추가\`.`,
      check: async (ws) => (await listMade(ws)) && looked(ws, EDU_LIST, ['LRANGE', 'LINDEX']),
      stuck: (ws) => wrongType(ws, EDU_LIST, 'list'),
    },
    {
      id: 'zset',
      label: `정렬 집합 ${EDU_ZSET} 점수 올리고 높은 순으로 보기 (ZADD · ZINCRBY · ZREVRANGE)`,
      hint: `\`${ZADD}\` → \`${ZINCRBY}\` → \`${ZREVRANGE}\`. ZINCRBY 는 점수를 더해요 (90 + 300 = ${BOOSTED_SCORE}). ZREVRANGE 가 높은 순, ZRANGE 는 낮은 순이에요.`,
      gui: `\`+ 키 추가\` → 자료형 Sorted Set, 키 이름 \`edu:score\`, 멤버 \`u1\` · 점수 \`120\` → \`만들기\`. 키를 열고 u2 (340) · u3 (90) 를 \`추가\`, u3 줄 \`수정\` → 390 → \`저장\`. 표는 낮은 점수부터 (ZRANGE 순서) 라서 랭킹은 아래에서 위로 읽어요.`,
      check: async (ws) =>
        (await zsetMade(ws)) &&
        (looked(ws, EDU_ZSET, ['ZREVRANGE']) || ranRedis(ws, `ZRANGE\\s+${esc(EDU_ZSET)}\\b[^;]*\\bREV\\b`)),
      async stuck(ws) {
        const wrong = await wrongType(ws, EDU_ZSET, 'zset')
        if (wrong) return wrong
        const score = await withRedis(ws.disk, (r) => r.run(['ZSCORE', EDU_ZSET, BOOSTED]))
        if (score.t === 'bulk' && Number(score.v) !== BOOSTED_SCORE)
          return `${BOOSTED} 의 점수가 ${score.v} 예요. ZADD 로 90 을 넣고 \`${ZINCRBY}\` 로 300 을 더해 ${BOOSTED_SCORE} 이 되게 해요. (ZADD 를 다시 하면 점수를 더하지 않고 바꿔요.)`
        if (ranRedis(ws, `ZRANGE\\s+${esc(EDU_ZSET)}`) && !ranRedis(ws, `ZREVRANGE\\s+${esc(EDU_ZSET)}`))
          return `ZRANGE 는 점수가 낮은 순이에요. 랭킹은 \`${ZREVRANGE}\` 로 높은 순으로 봐요.`
        return null
      },
    },
    {
      id: 'del',
      label: '내 키 3개 지우기 (DEL), 다른 키는 그대로',
      hint: `\`redis-cli DEL ${EDU_KEYS.join(' ')}\` 는 3 (지운 개수) 을 답해요. 자료형이 달라도 DEL 하나로 지워요.`,
      gui: `왼쪽 키 목록에서 세 키를 하나씩 열고 \`삭제\` → 확인 \`삭제\`. 다른 키는 누르지 않아요.`,
      check: allGone,
    },
  ],

  solution: [
    {
      title: '해시: 칸 여러 개를 키 하나에',
      commands: [HSET, `redis-cli HGETALL ${EDU_HASH}`, `redis-cli HGET ${EDU_HASH} team`],
      text: '사람 한 명 (프로필) 처럼 칸이 여러 개인 것을 키 하나에 둬요. 칸 하나만 바꾸거나 읽을 수 있어요 (문자열에 JSON 을 넣으면 통째로 다시 써야 해요).',
    },
    {
      title: '리스트: 순서가 있는 줄',
      commands: [LPUSH, `redis-cli LRANGE ${EDU_LIST} 0 -1`],
      text: '최근 본 것, 작업 대기열처럼 순서가 중요한 것. LPUSH 는 앞에, RPUSH 는 뒤에 넣어요. LRANGE 0 -1 은 전부, 0 2 는 앞에서 3개.',
    },
    {
      title: '정렬 집합: 점수 순 랭킹',
      commands: [ZADD, ZINCRBY, ZREVRANGE],
      text: `멤버마다 점수가 있고 늘 점수 순으로 정렬돼 있어요. ZINCRBY 로 점수를 더하면 ${BOOSTED} 가 1등이 돼요. 랭킹을 앱에서 정렬하지 않고 Redis 에 맡기는 거예요.`,
    },
    {
      title: '지우기',
      commands: [`redis-cli DEL ${EDU_KEYS.join(' ')}`, `redis-cli EXISTS ${EDU_KEYS.join(' ')}`],
      text: 'EXISTS 에 키를 여러 개 주면 있는 개수를 답해요. 0 이면 다 지운 거예요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '랭킹 일이 오기 전에 Redis 자료형을 배워 둬요. 이번에도 {{jaehyun}} 님이 해 줄 거예요.' },
      {
        from: 'jaehyun',
        text: `음… 냉장고에 칸 나눈 통이 있잖아요. Redis 도 키 하나에 통 모양이 여러 가지예요. 먼저 해시: \`${HSET}\` 하고 \`redis-cli HGETALL ${EDU_HASH}\`.`,
      },
    ],
    steps: {
      hash: [
        {
          from: 'jaehyun',
          text: `음… 칸이 셋 보이죠. 다음은 리스트예요. \`${LPUSH}\` 하고 \`redis-cli LRANGE ${EDU_LIST} 0 -1\`. 순서를 잘 봐요.`,
        },
      ],
      list: [
        {
          from: 'jaehyun',
          text: `결제가 맨 앞이죠? 앞에 넣었으니까요. 이제 랭킹: \`${ZADD}\`, \`${ZINCRBY}\`, 그리고 \`${ZREVRANGE}\`.`,
        },
      ],
      zset: [{ from: 'jaehyun', text: `${BOOSTED} 가 1등이 됐네요. 마지막: \`redis-cli DEL ${EDU_KEYS.join(' ')}\`.` }],
    },
    complete: [
      {
        from: 'jaehyun',
        text: '음… 자료형 교육 끝이에요. 칸이 여러 개면 해시, 순서가 있으면 리스트, 점수 순이면 정렬 집합. 다른 통에 다른 명령을 쓰면 WRONGTYPE 이 나요.',
      },
    ],
  },
}
