import { newMongoSession } from '../../mongo/engine'
import { runMongoLine, withMongo } from '../../mongo/shell'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · MongoDB (주니어, before `mongo-chat-index`): version and ping, documents in a
 * collection of my own (insertMany · find with a filter · countDocuments), an index, and explain
 * to see it used. Everything happens in the practice database `edu`; the company's stay as they are.
 */
export const EDU_DB = 'edu'
export const EDU_COLL = 'memo'

/** A mongosh line from the terminal (`mongosh … --eval '…'`) or the Mongo shell app. */
const ranMongo = (ws: Workspace, re: RegExp) => ranCommand(ws, ['mongo', 'shell'], re)

async function prepare(disk: Disk) {
  await runMongoLine(disk, `db.getSiblingDB("${EDU_DB}").dropDatabase()`, newMongoSession(EDU_DB))
}

const docCount = (ws: Workspace) => withMongo(ws.disk, (m) => m.docs(EDU_DB, EDU_COLL).length)
const hasTitleIndex = (ws: Workspace) =>
  withMongo(ws.disk, (m) => m.indexes(EDU_DB, EDU_COLL).some((i) => i.key[0]?.[0] === 'title'))

const INSERT = `db.memo.insertMany([{ title: "Git 교육", done: true }, { title: "DB 교육", done: true }, { title: "Mongo 교육", done: false }])`
const FIND = 'db.memo.find({ done: false })'
const INDEX = 'db.memo.createIndex({ title: 1 })'
const EXPLAIN = `db.memo.find({ title: "Mongo 교육" }).explain("queryPlanner").queryPlanner.winningPlan`

export const mongoTraining: MissionDef = {
  id: 'edu-mongo-basics',
  title: '기초 교육: MongoDB 문서 다뤄 보기',
  summary: `연습 DB ${EDU_DB} 의 ${EDU_COLL} 컬렉션에 문서 3개를 넣고, 조건으로 찾고, 인덱스를 만들어 explain 으로 쓰이는지 본다.`,
  rank: '주니어',
  skill: 'MongoDB',
  service: '기초 교육',
  from: 'angel',
  chapter: 'mongo-index',
  names: [`${EDU_DB}.${EDU_COLL}`],
  parSeconds: 300,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'ping',
      label: '접속 확인 (버전 · ping)',
      hint: "`mongosh --eval 'db.version()'` 이 버전을 답하면 서버에 붙은 거예요. `mongosh --eval 'db.runCommand({ ping: 1 })'` 은 { ok: 1 } 을 답해요. 바탕화면 Mongo 셸에서는 따옴표 안만 쳐요.",
      gui: `바탕화면 **Mongo 셸** 앱을 열면 접속하면서 ping 을 보내요. 열기만 해도 돼요.`,
      check: async (ws) => ranMongo(ws, /db\.version\s*\(\s*\)|ping\s*:\s*1/),
    },
    {
      id: 'insert',
      label: `${EDU_DB}.${EDU_COLL} 에 문서 3개 넣기 (insertMany)`,
      hint: `\`mongosh ${EDU_DB} --eval '${INSERT}'\`. 컬렉션은 처음 넣을 때 저절로 생겨요. 표와 달리 모양 (열) 을 미리 정하지 않아요.`,
      gui: `Mongo 셸 → \`+ 새 컬렉션\` → 데이터베이스 \`edu\`, 컬렉션 \`memo\` → \`만들기\` → \`+ 문서 추가\` 에 위 배열 (대괄호 안 문서 3개) 을 붙여 넣고 \`넣기\`.`,
      check: async (ws) => (await docCount(ws)) === 3,
    },
    {
      id: 'find',
      label: '조건으로 찾고 세기 (find · countDocuments)',
      hint: `\`mongosh ${EDU_DB} --eval '${FIND}'\` 는 done 이 false 인 문서만. \`mongosh ${EDU_DB} --eval 'db.memo.countDocuments({ done: true })'\` 는 개수만.`,
      gui: `edu.memo 를 연 채로 필터 칸에 \`{ done: false }\` → \`찾기\`. 개수도 같이 세요.`,
      check: async (ws) => ranMongo(ws, /\.find\s*\(\s*\{[^}]*done\s*:/) && ranMongo(ws, /\.countDocuments\s*\(/),
    },
    {
      id: 'index',
      label: 'title 로 찾는 인덱스 만들기 (createIndex)',
      hint: `\`mongosh ${EDU_DB} --eval '${INDEX}'\` 은 "title_1" 을 답해요. \`db.memo.getIndexes()\` 로 _id_ 와 title_1 두 개가 보여요.`,
      gui: `\`인덱스\` 탭 → 필드 1 에 \`title\` → \`만들기\`.`,
      check: hasTitleIndex,
    },
    {
      id: 'explain',
      label: 'explain 으로 인덱스가 쓰이는지 보기 (IXSCAN)',
      hint: `\`mongosh ${EDU_DB} --eval '${EXPLAIN}'\`. 안쪽에 IXSCAN 이 보이면 인덱스를 탄 거예요. COLLSCAN 은 문서를 다 읽었다는 뜻이에요.`,
      gui: `\`문서\` 탭 필터 칸에 \`{ title: "Mongo 교육" }\` → \`Explain\`. IXSCAN 이 보이면 인덱스를 탄 거예요.`,
      check: async (ws) => ranMongo(ws, /\.explain\s*\(/) && (await hasTitleIndex(ws)),
    },
  ],

  solution: [
    {
      title: '접속 확인',
      commands: [`mongosh --eval 'db.version()'`, `mongosh --eval 'db.runCommand({ ping: 1 })'`],
      text: 'MongoDB 7 서버에 붙었어요. mongosh 는 자바스크립트처럼 쓰는 셸이에요.',
    },
    {
      title: '문서 넣기',
      commands: [`mongosh ${EDU_DB} --eval '${INSERT}'`],
      text: '문서는 JSON 모양이고, _id 는 넣지 않으면 저절로 붙어요.',
    },
    {
      title: '찾기',
      commands: [
        `mongosh ${EDU_DB} --eval '${FIND}'`,
        `mongosh ${EDU_DB} --eval 'db.memo.countDocuments({ done: true })'`,
      ],
      text: 'find 의 { 필드: 값 } 이 SQL 의 WHERE 예요. 필드가 없는 문서는 그냥 안 걸려요.',
    },
    {
      title: '인덱스',
      commands: [`mongosh ${EDU_DB} --eval '${INDEX}'`, `mongosh ${EDU_DB} --eval 'db.memo.getIndexes()'`],
      text: '1 은 오름차순. 문서가 많아질수록 인덱스가 있는 찾기가 빨라요. 대신 쓸 때마다 인덱스도 고쳐야 해요.',
    },
    {
      title: 'explain',
      commands: [`mongosh ${EDU_DB} --eval '${EXPLAIN}'`],
      text: 'FETCH ← IXSCAN(title_1). 느린 쿼리를 보면 explain 부터 봐요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: 'Engram 은 대화를 MongoDB 에 저장해요. Mongo 교육은 {{jaehyun}} 님이 해 줄 거예요.' },
      {
        from: 'jaehyun',
        text: `음… 천천히 해 봐요. 연습 DB 는 \`${EDU_DB}\`, 컬렉션은 \`${EDU_COLL}\` 이에요. \`mongosh --eval 'db.version()'\` 부터요.`,
      },
    ],
    steps: {
      ping: [
        {
          from: 'jaehyun',
          text: `음… 붙었네요. 이제 문서 3개: \`mongosh ${EDU_DB} --eval '${INSERT}'\``,
        },
      ],
      insert: [
        {
          from: 'jaehyun',
          text: `찾기는… \`mongosh ${EDU_DB} --eval '${FIND}'\` 와 \`db.memo.countDocuments({ done: true })\``,
        },
      ],
      find: [
        { from: 'jaehyun', text: `음… 인덱스는 책 뒤의 찾아보기 같은 거예요: \`mongosh ${EDU_DB} --eval '${INDEX}'\`` },
      ],
      index: [{ from: 'jaehyun', text: `마지막으로 explain: \`mongosh ${EDU_DB} --eval '${EXPLAIN}'\`` }],
    },
    complete: [
      {
        from: 'jaehyun',
        text: '음… 잘했어요. insertMany · find · countDocuments · createIndex · explain. 회사 DB (engram) 에서도 같은 명령이에요. 급할수록 천천히요.',
      },
    ],
  },
}
