import { ranSqlMatching } from '../../sql/console'
import type { Db } from '../../sql/db'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · SQL (Day 3): before the first database emergency (Day 4), the DB client from the
 * start. 1) read: connect, look, filter, sort and count the members table (nothing changes);
 * 2) write on a practice table of your own: CREATE · INSERT · UPDATE … WHERE, and a DELETE that is
 * taken back with ROLLBACK. Every name is said up front, as in the Git 입사 교육.
 */

export const MEMO = 'practice_memo'

async function scalar(db: Db, sql: string): Promise<number | null> {
  try {
    const [row] = await db.query<{ n: number }>(sql)
    return row?.n ?? null
  } catch {
    return null
  }
}
const memoRows = (ws: Workspace, where = 'true') =>
  scalar(ws.db, `SELECT count(*)::int AS n FROM ${MEMO} WHERE ${where}`)

/** A value in quotes is case-sensitive, unlike the words of SQL: 'vip' finds nobody. */
const vip = (ws: Workspace, value: string) => ranSqlMatching(ws, new RegExp(`=\\s*'${value}'`))

export const sqlRead: MissionDef = {
  id: 'edu-sql-read',
  title: '기초 교육: DB 읽어 보기 (SELECT)',
  summary: 'DB 클라이언트로 회사 DB 에 접속해 회원 표(members)를 보고, 거르고, 세고, 정렬한다. 아무것도 바꾸지 않는다.',
  rank: '인턴',
  skill: 'SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'sql-select',
  tool: 'sql',
  names: ['members'],
  parSeconds: 180,
  parCommands: 4,

  setup: async () => {},

  steps: [
    {
      id: 'connect',
      label: '접속 확인: DB 버전 보기',
      hint: '바탕화면의 DB 클라이언트를 열고 입력칸에 `SELECT version();` 을 쓰고 실행(Ctrl+Enter)해요. 버전이 나오면 접속된 거예요.',
      gui: `바탕화면 **DB 클라이언트** 위 입력칸에 쓰고 \`실행\` (Ctrl+Enter). 이 교육은 처음부터 앱에서 해요.`,
      check: async (ws) => ranSqlMatching(ws, /\bversion\s*\(\s*\)/i),
    },
    {
      id: 'look',
      label: 'members 표를 5줄만 보기',
      hint: '`SELECT * FROM members LIMIT 5;` `*` 는 모든 열, `LIMIT` 은 몇 줄만. 큰 표는 늘 LIMIT 부터 붙여요.',
      gui: `DB 클라이언트 왼쪽 표 목록에서 \`members\` 를 누르면 처음 몇 줄을 보여 줘요. 그다음 입력칸에 위 SQL 을 쓰고 \`실행\`.`,
      check: async (ws) => ranSqlMatching(ws, /\bselect\b[\s\S]*\bfrom\s+members\b[\s\S]*\blimit\s+\d+/i),
    },
    {
      id: 'filter',
      label: 'VIP 회원 수 세기 (WHERE · count)',
      hint: "`SELECT count(*) FROM members WHERE grade = 'VIP';` 글자 값은 작은따옴표로 감싸요.",
      gui: `DB 클라이언트 입력칸에 위 SQL 을 쓰고 \`실행\`. 결과 표에 숫자 하나가 나와요.`,
      check: async (ws) => ranSqlMatching(ws, /\bcount\s*\([\s\S]*\bwhere\s+grade\s*=\s*'VIP'/i) && vip(ws, 'VIP'),
      stuck: async (ws) =>
        vip(ws, '(?!VIP)[Vv][Ii][Pp]')
          ? "0 이 나왔죠? 작은따옴표 안의 글자는 대소문자를 가려요. 표에는 'VIP' 로 들어 있어요."
          : null,
    },
    {
      id: 'sort',
      label: '가장 최근 가입한 3명 (ORDER BY … DESC)',
      hint: '`SELECT name, joined_at FROM members ORDER BY joined_at DESC LIMIT 3;` DESC 는 큰 값(최근)부터.',
      gui: `DB 클라이언트 입력칸에 위 SQL 을 쓰고 \`실행\`. 결과 표 맨 위가 가장 최근이에요.`,
      check: async (ws) => ranSqlMatching(ws, /\border\s+by\s+joined_at\s+desc\b/i),
    },
  ],

  solution: [
    {
      title: '접속 확인',
      sql: ['SELECT version();'],
      text: 'Git 의 `git --version` 처럼, 버전이 나오면 DB 에 붙은 거예요. 이 회사 DB 는 PostgreSQL 이에요.',
    },
    {
      title: '표 들여다보기',
      sql: ['SELECT * FROM members LIMIT 5;'],
      text: '왼쪽 목록에서 표를 누르면 열 이름이 보여요. 처음 보는 표는 LIMIT 으로 몇 줄만 봐요.',
    },
    {
      title: '거르고 세기',
      sql: ["SELECT count(*) FROM members WHERE grade = 'VIP';"],
      text: 'WHERE 는 조건에 맞는 줄만 남겨요. count(*) 는 남은 줄 수예요.',
    },
    {
      title: '정렬',
      sql: ['SELECT name, joined_at FROM members ORDER BY joined_at DESC LIMIT 3;'],
      text: '열 이름을 적으면 그 열만 나와요. ORDER BY 는 정렬, DESC 는 내림차순이에요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        at: '09:03',
        text: '오늘은 DB 기초 교육이에요! {{sungho}} 님이 해 줄 거예요. 이제부터 회사 DB 를 볼 수 있어요.',
      },
      {
        from: 'sungho',
        text: '에휴, DB 는 조심 또 조심이에요… 바탕화면의 DB 클라이언트를 열고 `SELECT version();` 부터 실행해 봐요. 이번 교육은 읽기만 해서 아무것도 안 바뀌어요.',
      },
    ],
    steps: {
      connect: [
        { from: 'sungho', text: '접속됐네요… 다행이에요. 이제 `SELECT * FROM members LIMIT 5;` 로 회원 표를 봐요.' },
      ],
      look: [
        { from: 'sungho', text: "좋아요. 이번엔 조건이에요… `SELECT count(*) FROM members WHERE grade = 'VIP';`" },
      ],
      filter: [
        {
          from: 'sungho',
          text: '마지막으로 정렬: `SELECT name, joined_at FROM members ORDER BY joined_at DESC LIMIT 3;`',
        },
      ],
    },
    complete: [
      {
        from: 'sungho',
        text: '잘했어요. SELECT · WHERE · count · ORDER BY 까지! 다음은 내 연습 표를 만들어서 직접 바꿔 봐요. 천천히요.',
      },
    ],
  },
}

export const sqlWrite: MissionDef = {
  id: 'edu-sql-write',
  title: '기초 교육: 연습 표에 쓰고 되돌리기',
  summary: `내 연습 표 ${MEMO} 를 만들고, 세 줄을 넣고, 한 줄만 고치고, 지운 것을 ROLLBACK 으로 되돌린다.`,
  rank: '인턴',
  skill: 'SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'sql-change',
  tool: 'sql',
  names: [MEMO],
  parSeconds: 300,
  parCommands: 6,

  setup: async () => {},

  async setupDb(db) {
    await db.exec(`DROP TABLE IF EXISTS ${MEMO};`)
  },

  steps: [
    {
      id: 'create',
      label: `연습 표 ${MEMO} 만들기 (id 숫자, body 글, done 참거짓)`,
      hint: `\`CREATE TABLE ${MEMO} (id integer PRIMARY KEY, body text NOT NULL, done boolean NOT NULL DEFAULT false);\``,
      gui: `DB 클라이언트 입력칸에 위 SQL 을 쓰고 \`실행\`. 왼쪽 표 목록에 practice_memo 가 생겨요.`,
      check: async (ws) => (await memoRows(ws)) !== null,
    },
    {
      id: 'insert',
      label: '메모 세 줄 넣기 (id 1, 2, 3)',
      hint: `\`INSERT INTO ${MEMO} (id, body) VALUES (1, 'Git 교육'), (2, 'DB 교육'), (3, '첫 업무');\` 넣은 뒤 \`SELECT * FROM ${MEMO};\``,
      gui: `DB 클라이언트 입력칸에서 INSERT 를 \`실행\`, 그다음 왼쪽 표 목록의 \`practice_memo\` 를 눌러 3줄을 봐요.`,
      check: async (ws) => (await memoRows(ws, 'id IN (1, 2, 3)')) === 3,
    },
    {
      id: 'update',
      label: 'id 2 만 done 을 true 로 (WHERE 꼭)',
      hint: `\`UPDATE ${MEMO} SET done = true WHERE id = 2;\` WHERE 를 빼면 모든 줄이 바뀌어요. 그게 내일 볼 사고의 시작이에요.`,
      gui: `DB 클라이언트 입력칸에 위 SQL 을 쓰고 \`실행\`. 왼쪽 표 목록의 \`practice_memo\` 를 눌러 2번 줄이 true 인지 봐요.`,
      check: async (ws) =>
        (await memoRows(ws, 'done AND id = 2')) === 1 && (await memoRows(ws, 'done AND id <> 2')) === 0,
      stuck: async (ws) =>
        (await memoRows(ws, 'done AND id <> 2'))
          ? `다른 줄까지 true 가 됐어요. 바로 이게 WHERE 를 빠뜨린 사고예요. 연습 표라 다행이죠? \`UPDATE ${MEMO} SET done = false;\` 로 모두 되돌린 다음 \`WHERE id = 2\` 를 붙여서 다시 해 봐요.`
          : null,
    },
    {
      id: 'rollback',
      label: 'BEGIN 으로 묶어 전부 지운 뒤 ROLLBACK 으로 되돌리기 (세 줄 그대로)',
      hint: `한 번에 실행해요: \`BEGIN; DELETE FROM ${MEMO}; SELECT count(*) FROM ${MEMO}; ROLLBACK;\` 그다음 \`SELECT count(*) FROM ${MEMO};\` 가 3 이면 돌아온 거예요.`,
      gui: `DB 클라이언트 입력칸에 네 문장을 한 번에 쓰고 \`실행\`, 그다음 count 만 다시 \`실행\`.`,
      check: async (ws) =>
        ranSqlMatching(ws, new RegExp(`\\bdelete\\s+from\\s+${MEMO}\\b`, 'i')) &&
        ranSqlMatching(ws, /\brollback\b/i) &&
        (await memoRows(ws, 'id IN (1, 2, 3)')) === 3,
    },
  ],

  solution: [
    {
      title: '표 만들기',
      sql: [`CREATE TABLE ${MEMO} (id integer PRIMARY KEY, body text NOT NULL, done boolean NOT NULL DEFAULT false);`],
      text: '열마다 이름과 종류를 정해요. PRIMARY KEY 는 줄마다 다른 값, NOT NULL 은 비워 둘 수 없다는 뜻이에요.',
    },
    {
      title: '줄 넣기',
      sql: [`INSERT INTO ${MEMO} (id, body) VALUES (1, 'Git 교육'), (2, 'DB 교육'), (3, '첫 업무');`],
      text: 'done 은 적지 않아도 DEFAULT 인 false 가 들어가요.',
    },
    {
      title: '한 줄만 고치기',
      sql: [`UPDATE ${MEMO} SET done = true WHERE id = 2;`],
      text: 'UPDATE · DELETE 는 WHERE 부터 써요. 먼저 같은 WHERE 로 SELECT 해서 몇 줄인지 보면 더 안전해요.',
    },
    {
      title: '트랜잭션으로 되돌리기',
      sql: [`BEGIN; DELETE FROM ${MEMO}; ROLLBACK;`, `SELECT count(*) FROM ${MEMO};`],
      text: 'BEGIN 뒤의 변경은 COMMIT 전까지 확정이 아니에요. ROLLBACK 하면 BEGIN 전으로 돌아가요. 운영 DB 에서 큰 변경은 이렇게 묶어서 해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'sungho',
        text: `이번엔 쓰기 연습이에요… 회사 표 말고 내 연습 표 \`${MEMO}\` 를 만들어서 해요. 먼저 \`CREATE TABLE ${MEMO} (id integer PRIMARY KEY, body text NOT NULL, done boolean NOT NULL DEFAULT false);\``,
      },
    ],
    steps: {
      create: [{ from: 'sungho', text: '표가 생겼어요. 이제 INSERT 로 세 줄 넣어요 (id 1, 2, 3).' }],
      insert: [
        {
          from: 'sungho',
          text: '이번엔 id 2 만 done 을 true 로. UPDATE 에는 WHERE 꼭이요… 예전에 WHERE 를 빠뜨려서 모든 줄이 바뀐 걸 본 적이 있어요.',
        },
      ],
      update: [
        {
          from: 'sungho',
          text: `마지막: \`BEGIN; DELETE FROM ${MEMO}; ROLLBACK;\` 을 한 번에 실행하고 count 로 세 줄이 그대로인지 봐요.`,
        },
      ],
    },
    complete: [
      {
        from: 'sungho',
        text: 'DB 교육 끝! CREATE · INSERT · UPDATE WHERE · BEGIN/ROLLBACK 까지 했어요. 회사 표 (members 등) 에서는 WHERE 없는 UPDATE · DELETE 를 절대 하지 않아요. 꼭이요.',
      },
    ],
  },
}

export const sqlTraining = [sqlRead, sqlWrite]
