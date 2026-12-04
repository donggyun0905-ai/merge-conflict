import { ranSqlMatching } from '../sql/console'
import type { Db } from '../sql/db'
import { MEMBER_COUNT } from '../sql/seed'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/** Members who signed up this morning, after last night's backup. */
const TODAY = [
  { id: MEMBER_COUNT + 1, name: '한지민', at: '2026-12-04 08:12' },
  { id: MEMBER_COUNT + 2, name: '오세훈', at: '2026-12-04 08:47' },
  { id: MEMBER_COUNT + 3, name: '배수지', at: '2026-12-04 09:31' },
]

/** Number from a one-cell query, or null if the query fails (e.g. a table was dropped). */
async function scalar(db: Db, sql: string): Promise<number | null> {
  try {
    const [row] = await db.query<{ n: number }>(sql)
    return row?.n ?? null
  } catch {
    return null
  }
}

/** Every member in the backup is back. */
const backupRestored = async (ws: Workspace) =>
  (await scalar(
    ws.db,
    `SELECT count(*)::int AS n FROM members_backup_1203 b WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.id = b.id)`,
  )) === 0

/** This morning's sign-ups are back too, and nobody else was added. */
const allRestored = async (ws: Workspace) =>
  (await scalar(
    ws.db,
    `SELECT count(*)::int AS n FROM signup_log s WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.id = s.member_id)`,
  )) === 0 && (await scalar(ws.db, `SELECT count(*)::int AS n FROM members`)) === MEMBER_COUNT + TODAY.length

export const dbDeleteAccident: MissionDef = {
  id: 'db-delete-accident',
  title: '🚨 운영 DB 회원 테이블 삭제 사고',
  summary: '동료가 WHERE 없이 DELETE를 실행해 회원이 전부 사라졌다. 백업과 가입 기록으로 복구한다.',
  rank: '인턴',
  skill: 'SQL',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'sql-restore',
  tool: 'sql',
  parSeconds: 300,
  parCommands: 6,

  setup: async () => {},

  async setupDb(db) {
    const values = TODAY.map(
      (m) => `(${m.id}, '${m.name}', 'user${m.id}@mail.example', 'BASIC', timestamp '${m.at}')`,
    ).join(',\n')
    await db.exec(`
      DROP TABLE IF EXISTS members_backup_1203;
      DELETE FROM members WHERE id > ${MEMBER_COUNT};
      DELETE FROM signup_log WHERE member_id > ${MEMBER_COUNT};
      -- Last night's backup (03:00, before today's sign-ups)
      CREATE TABLE members_backup_1203 AS SELECT * FROM members;
      -- This morning's sign-ups
      INSERT INTO members (id, name, email, grade, joined_at) VALUES ${values};
      INSERT INTO signup_log (member_id, name, email, signed_up_at)
        SELECT id, name, email, joined_at FROM members WHERE id > ${MEMBER_COUNT};
      -- 10:30, a colleague meant to delete one test account …
      DELETE FROM members;
    `)
  },

  steps: [
    {
      id: 'inspect',
      label: '피해 확인 · 백업 테이블 찾기',
      hint: '왼쪽 테이블 목록을 보세요. 이름에 backup이 들어간 테이블이 있어요. `SELECT count(*) FROM members_backup_1203;`',
      check: async (ws) => ranSqlMatching(ws, /members_backup_1203/i),
    },
    {
      id: 'restore',
      label: '어젯밤 백업으로 회원 복구',
      hint: '백업 테이블은 members와 컬럼이 같아요. `INSERT INTO members SELECT * FROM members_backup_1203;`',
      check: backupRestored,
    },
    {
      id: 'today',
      label: '백업 이후 가입한 회원까지 복구',
      hint: '백업은 어젯밤 것이라 오늘 아침 가입자가 없어요. signup_log에는 있어요. members에 없는 member_id만 골라 넣어 보세요 (NOT IN 또는 NOT EXISTS).',
      check: allRestored,
    },
  ],

  solution: [
    {
      title: '피해 확인',
      sql: ['SELECT count(*) FROM members;', 'SELECT count(*) FROM members_backup_1203;'],
      text: '회원이 0명이 됐다. 다행히 어젯밤 03시 백업 테이블 members_backup_1203 에 120명이 남아 있다.',
    },
    {
      title: '백업에서 되돌리기',
      sql: ['INSERT INTO members SELECT * FROM members_backup_1203;'],
      text: '백업 테이블의 컬럼 순서가 같으므로 SELECT * 로 그대로 넣을 수 있다. 실제 운영에선 트랜잭션(BEGIN … COMMIT)으로 감싸면 실수해도 ROLLBACK 할 수 있다.',
    },
    {
      title: '오늘 가입자 살리기',
      sql: [
        `INSERT INTO members (id, name, email, joined_at)
SELECT member_id, name, email, signed_up_at FROM signup_log
WHERE member_id NOT IN (SELECT id FROM members);`,
        'SELECT count(*) FROM members;',
      ],
      text: '백업 뒤에 가입한 3명은 signup_log 에만 남아 있다. members 에 없는 사람만 골라 넣으면 중복 없이 123명이 된다. grade 는 기본값 BASIC 이 들어간다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '🚨 비상이야. 박 대리가 운영 DB에서 테스트 계정 하나 지운다는 게 WHERE 없이 DELETE를 날렸어. members 테이블이 통째로 비었어. 4시간 안에 살려 놔.',
      },
      {
        from: 'angel',
        text: '바탕화면 DB 클라이언트에 긴급 권한 열어 뒀어요! 먼저 `SELECT count(*) FROM members;`로 피해부터 보고, 왼쪽 테이블 목록에서 백업을 찾아봐요.',
      },
    ],
    steps: {
      inspect: [
        {
          from: 'angel',
          text: '백업 찾았네요! 어젯밤 03시에 뜬 거예요. 컬럼이 같으니까 `INSERT INTO members SELECT * FROM members_backup_1203;`로 되돌려요.',
        },
      ],
      restore: [
        {
          from: 'devil',
          text: '백업만 되돌리면 끝이야? 백업 뒤에, 오늘 아침에 가입한 사람들은? signup_log 뒤져 봐. 한 명이라도 빠지면 민원이야.',
        },
      ],
    },
    complete: [
      { from: 'devil', text: '…123명, 확인했어. 박 대리는 내가 따로 얘기할게. 이번엔 잘했어.' },
      {
        from: 'angel',
        text: '대응 정말 빨랐어요! 이번 일로 DB 권한은 계속 열어 둘게요. 긴급 대응 수당도 들어갈 거예요 💸',
      },
    ],
  },
}
