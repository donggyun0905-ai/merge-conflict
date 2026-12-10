import { withRedis } from '../../redis/cli'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Redis (주니어, before `cache-ttl-stale`): is the server there (PING), a key of my
 * own (SET · GET), its lifetime (TTL · EXPIRE) and taking it away (DEL). Only `edu:hello` is
 * touched; the app's cache keys stay as they are. Steps that change nothing are checked from the
 * command log, from the terminal (`redis-cli …`) or the Redis console app (the bare command).
 */
export const EDU_KEY = 'edu:hello'
export const EDU_VALUE = '안녕 Redis'

/**
 * A Redis command typed in the console app, sent by the key browser (it logs a click's commands
 * as one `A; B` line), or after `redis-cli` in the terminal.
 */
const ranRedis = (ws: Workspace, cmd: string) =>
  ranCommand(ws, ['redis'], new RegExp(`(?:^|;)\\s*${cmd}\\b`, 'i')) ||
  ranCommand(ws, ['shell'], new RegExp(`\\bredis-cli\\s+(?:-\\S+\\s+\\S+\\s+)*${cmd}\\b`, 'i'))

async function prepare(disk: Disk) {
  await withRedis(disk, (r) => {
    r.run(['DEL', EDU_KEY])
  })
}

const keyGone = (ws: Workspace) =>
  withRedis(ws.disk, (r) => {
    const reply = r.run(['EXISTS', EDU_KEY])
    return reply.t === 'int' && reply.v === 0
  })

export const redisTraining: MissionDef = {
  id: 'edu-redis-basics',
  title: '기초 교육: Redis 키 하나 다뤄 보기',
  summary: `Redis 에 접속을 확인하고, 내 키 ${EDU_KEY} 를 넣고 읽고, 만료 시간을 걸고, 지운다. 다른 키는 건드리지 않는다.`,
  rank: '주니어',
  skill: 'Redis',
  service: '기초 교육',
  from: 'angel',
  chapter: 'redis-cache',
  names: [EDU_KEY],
  parSeconds: 240,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'ping',
      label: '접속 확인 (PING → PONG)',
      hint: '`redis-cli PING` 이 PONG 을 답하면 Redis 가 켜져 있고 붙은 거예요.',
      gui: `바탕화면 **Redis 콘솔** 을 열면 접속하면서 PING 을 보내요. 열기만 해도 돼요.`,
      check: async (ws) => ranRedis(ws, 'PING'),
    },
    {
      id: 'set',
      label: `내 키 ${EDU_KEY} 넣고 읽기 (SET · GET)`,
      hint: `\`redis-cli SET ${EDU_KEY} "${EDU_VALUE}"\` 다음 \`redis-cli GET ${EDU_KEY}\`. 이름에 \`:\` 를 넣어 무리(edu)를 나누는 게 관례예요.`,
      gui: `Redis 콘솔 → \`+ 키 추가\` → 자료형 String, 키 이름 \`edu:hello\`, 값 \`안녕 Redis\` → \`만들기\`. 왼쪽 키 목록에서 edu:hello 를 누르면 GET 으로 읽어요.`,
      check: async (ws) => ranRedis(ws, `SET\\s+${EDU_KEY}`) && ranRedis(ws, `GET\\s+${EDU_KEY}`),
    },
    {
      id: 'expire',
      label: '만료 시간 보고 걸기 (TTL · EXPIRE)',
      hint: `\`redis-cli TTL ${EDU_KEY}\` 가 -1 이면 만료가 없어요 (영원히 남음). \`redis-cli EXPIRE ${EDU_KEY} 600\` 으로 600초 뒤 사라지게 하고 TTL 을 다시 봐요.`,
      gui: `왼쪽 키 목록에서 edu:hello 를 열면 TTL 을 읽어요 (-1 = 없음). 오른쪽 TTL 칸에 \`600\` → \`적용\`.`,
      check: async (ws) => ranRedis(ws, `TTL\\s+${EDU_KEY}`) && ranRedis(ws, `EXPIRE\\s+${EDU_KEY}\\s+\\d+`),
    },
    {
      id: 'del',
      label: '내 키 지우기 (DEL), 다른 키는 그대로',
      hint: `\`redis-cli DEL ${EDU_KEY}\` 는 1 (지운 개수) 을 답해요. FLUSHALL 은 모든 키 (로그인 세션까지) 를 지우니 절대 쓰지 않아요.`,
      gui: `edu:hello 를 연 채로 \`삭제\` → 확인 창의 \`삭제\`. 다른 키는 누르지 않아요.`,
      check: async (ws) => ranRedis(ws, `DEL\\s+${EDU_KEY}`) && (await keyGone(ws)),
    },
  ],

  solution: [
    {
      title: '접속 확인',
      commands: ['redis-cli PING'],
      text: 'PONG 이 오면 127.0.0.1:6379 의 Redis 에 붙은 거예요.',
    },
    {
      title: '넣고 읽기',
      commands: [`redis-cli SET ${EDU_KEY} "${EDU_VALUE}"`, `redis-cli GET ${EDU_KEY}`],
      text: 'Redis 는 키 하나에 값 하나. 메모리에 있어서 DB 보다 훨씬 빨라요. 그래서 캐시로 써요.',
    },
    {
      title: '만료',
      commands: [`redis-cli TTL ${EDU_KEY}`, `redis-cli EXPIRE ${EDU_KEY} 600`, `redis-cli TTL ${EDU_KEY}`],
      text: 'TTL -1 은 만료 없음, -2 는 키가 없음, 양수는 남은 초. 캐시 키는 만료가 기본이에요. `SET 키 값 EX 600` 처럼 넣을 때 바로 걸 수도 있어요.',
    },
    {
      title: '지우기',
      commands: [`redis-cli DEL ${EDU_KEY}`, `redis-cli EXISTS ${EDU_KEY}`],
      text: 'EXISTS 가 0 이면 없어요. 지울 때는 정확한 키 이름으로만.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '이번 주부터 캐시(Redis)도 만져요! Redis 교육은 {{jaehyun}} 님이 해 줄 거예요.' },
      {
        from: 'jaehyun',
        text: `음… 캐시는 냉장고 같은 거예요. 내 연습 키는 \`${EDU_KEY}\` 하나예요. \`redis-cli PING\` 부터 쳐 봐요.`,
      },
    ],
    steps: {
      ping: [
        {
          from: 'jaehyun',
          text: `음… PONG 이 왔네요. 이제 \`redis-cli SET ${EDU_KEY} "${EDU_VALUE}"\` 하고 \`redis-cli GET ${EDU_KEY}\` 로 읽어 봐요.`,
        },
      ],
      set: [
        {
          from: 'jaehyun',
          text: `TTL 은 유통기한이에요. \`redis-cli TTL ${EDU_KEY}\` 를 봐요. -1 이면 영원히 남아요. \`redis-cli EXPIRE ${EDU_KEY} 600\` 으로 만료를 걸어요.`,
        },
      ],
      expire: [{ from: 'jaehyun', text: `마지막: \`redis-cli DEL ${EDU_KEY}\`. 내 키만 지워요.` }],
    },
    complete: [
      {
        from: 'jaehyun',
        text: '음… Redis 교육 끝이에요. PING · SET · GET · TTL · EXPIRE · DEL. 캐시 키는 TTL 이 있어야 하고, FLUSHALL 은 냉장고를 통째로 비우는 거라 금지예요.',
      },
    ],
  },
}
