import { withMongo } from '../mongo/shell'
import type { Mongo } from '../mongo/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * Engram keeps raw chat messages in MongoDB. Opening a heavy user's chat reads every one of
 * their messages and sorts them in memory: an index in ESR order (userId, then sentAt) fixes it,
 * and the old single-field index becomes redundant.
 */
export const CHAT_DIR = `${HOME}/engram-chat`
export const SLOW_LOG = `${CHAT_DIR}/slow-query.log`
export const DB = 'engram'
export const COLL = 'messages'
export const HEAVY_USER = 42
const START = Date.UTC(2026, 0, 5)

const SLOW_TXT = `# 느린 쿼리 로그 (500ms 넘은 것만)  — 대화 화면 "최근 메시지 20개"
2026-03-02T09:14:03 1203ms engram.messages find {"userId":42} sort {"sentAt":-1} limit 20
2026-03-02T09:14:41 1187ms engram.messages find {"userId":42} sort {"sentAt":-1} limit 20
2026-03-02T09:15:10 1240ms engram.messages find {"userId":42} sort {"sentAt":-1} limit 20

같은 쿼리를 다른 사용자가 하면 30ms 안팎이에요.
mongosh 로: db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain('executionStats')
`

/** 200 users with a handful of messages each, and one who talks with Engram all day. */
export function messages() {
  const docs: Record<string, unknown>[] = []
  let n = 0
  const push = (userId: number, k: number) =>
    docs.push({
      _id: ++n,
      userId,
      role: k % 2 ? 'assistant' : 'user',
      sentAt: new Date(START + n * 97_000),
      text: k % 2 ? '오늘 기록 정리해 드릴게요.' : `메모 ${k}`,
    })
  for (let u = 1; u <= 200; u++) {
    const count = u === HEAVY_USER ? 1200 : 4 + (u % 9)
    for (let k = 0; k < count; k++) push(u, k)
  }
  return docs
}

async function prepare(disk: Disk) {
  if (await disk.exists(SLOW_LOG)) return
  await disk.mkdirp(CHAT_DIR)
  await disk.writeText(SLOW_LOG, SLOW_TXT)
  await withMongo(disk, (m) => {
    if (m.collections(DB).includes(COLL)) return
    m.seed(DB, COLL, messages(), [{ name: 'userId_1', key: [['userId', 1]] }])
  })
}

const keyOf = (m: Mongo) => m.indexes(DB, COLL).map((i) => i.key.map(([f]) => f).join(','))

/** An index that gives the order: userId first, then sentAt (either direction). */
async function esrIndex(ws: Workspace): Promise<boolean> {
  return withMongo(ws.disk, (m) => keyOf(m).some((k) => k === 'userId,sentAt'))
}

async function redundantGone(ws: Workspace): Promise<boolean> {
  return withMongo(ws.disk, (m) => {
    const keys = keyOf(m)
    return keys.includes('userId,sentAt') && !keys.includes('userId')
  })
}

export const mongoIndex: MissionDef = {
  id: 'mongo-chat-index',
  title: '대화 화면이 한 사람만 느리다',
  summary:
    'Engram 대화 원문(MongoDB)에서 메시지가 많은 사용자의 "최근 20개" 조회가 1초가 넘는다. explain 으로 원인을 보고, 정렬까지 해 주는 복합 인덱스를 만들고, 필요 없어진 인덱스를 지운다.',
  rank: '주니어',
  skill: 'MongoDB · 인덱스',
  service: 'Engram',
  from: 'angel',
  chapter: 'mongo-index',
  parSeconds: 360,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'index',
      label: '최근 메시지 조회에 맞는 복합 인덱스 만들기',
      hint: '`db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats")` 를 보면 SORT 단계와 totalDocsExamined 1200 이 보여요. 같다 조건 먼저, 정렬 필드 다음(ESR): `db.messages.createIndex({ userId: 1, sentAt: -1 })`.',
      check: esrIndex,
      async stuck(ws) {
        const wrong = await withMongo(ws.disk, (m) => keyOf(m).some((k) => k === 'sentAt,userId'))
        return wrong
          ? '인덱스 필드 순서가 거꾸로예요. sentAt 이 먼저면 모든 사용자의 메시지를 시간순으로 훑어요. 같다 조건(userId)이 먼저 와야 해요.'
          : null
      },
    },
    {
      id: 'redundant',
      label: '새 인덱스와 겹치는 옛 인덱스 지우기',
      hint: '`db.messages.getIndexes()` 를 보면 userId_1 이 남아 있어요. { userId: 1, sentAt: -1 } 의 앞부분이라 userId 만 찾는 쿼리도 새 인덱스를 써요. `db.messages.dropIndex("userId_1")`.',
      check: redundantGone,
    },
  ],

  solution: [
    {
      title: '느린 쿼리 보기',
      commands: [
        'cat ~/engram-chat/slow-query.log',
        `mongosh engram --eval 'db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats").queryPlanner.winningPlan'`,
        `mongosh engram --eval 'db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats").executionStats'`,
      ],
      text: 'LIMIT ← SORT ← FETCH ← IXSCAN(userId_1). userId 로 1200개를 다 읽어 메모리에서 정렬한 뒤 20개만 쓴다.',
    },
    {
      title: 'ESR 순서로 복합 인덱스',
      commands: [
        `mongosh engram --eval 'db.messages.createIndex({ userId: 1, sentAt: -1 })'`,
        `mongosh engram --eval 'db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats").executionStats'`,
      ],
      text: 'SORT 단계가 사라지고 totalDocsExamined 가 20 으로 줄었다. 인덱스가 이미 userId 안에서 sentAt 순서로 정렬돼 있다.',
    },
    {
      title: '겹치는 인덱스 정리',
      commands: [
        `mongosh engram --eval 'db.messages.getIndexes()'`,
        `mongosh engram --eval 'db.messages.dropIndex("userId_1")'`,
      ],
      text: 'userId_1 은 새 인덱스의 앞부분과 같아서, 메시지를 쓸 때 갱신 비용만 든다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: 'Engram 대화 화면이 특정 사용자만 1초 넘게 걸려요. 느린 쿼리 로그를 ~/engram-chat 에 받아 뒀어요. Mongo 셸에서 explain 부터 같이 봐요!',
        prompt: 'a-mongo-index',
      },
    ],
    steps: {
      index: [{ from: 'angel', text: '20개 보려고 1200개 읽던 게 20개만 읽어요! 인덱스 목록도 한번 정리해 볼까요?' }],
    },
    complete: [
      { from: 'angel', text: '인덱스는 필드 순서가 전부예요. 같다 → 정렬 → 범위, 잊지 마세요!' },
      { from: 'devil', text: '1.2초가 몇 ms 됐다고? 됐다. 다음.' },
    ],
    prompts: {
      'a-mongo-index': [
        {
          text: 'explain 으로 어디서 시간이 드는지부터 보겠습니다.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '좋아요. 추측 말고 계획(plan)을 보는 거예요.' }],
        },
        {
          text: '메시지가 많은 사용자니까 서버를 늘리면 되지 않을까요?',
          effects: { angel: -2 },
          reactions: [
            { from: 'angel', text: '서버를 늘려도 1200개를 읽고 정렬하는 건 그대로예요. 읽는 양을 줄여야 해요.' },
          ],
        },
      ],
    },
  },
}
