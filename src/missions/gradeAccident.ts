import { ranSqlMatching } from '../sql/console'
import type { Db } from '../sql/db'
import type { MissionDef } from './types'

export const ACCIDENT_BY = 'jihoon'

async function scalar(db: Db, sql: string): Promise<number | null> {
  try {
    const [row] = await db.query<{ n: number }>(sql)
    return row?.n ?? null
  } catch {
    return null
  }
}

/** Every member is back on the grade they had right before the accident. */
const restored = async (db: Db) =>
  (await scalar(
    db,
    `SELECT count(*)::int AS n FROM grade_audit a JOIN members m ON m.id = a.member_id
     WHERE a.changed_by = '${ACCIDENT_BY}' AND m.grade IS DISTINCT FROM a.old_grade`,
  )) === 0 && (await scalar(db, `SELECT count(*)::int AS n FROM members WHERE grade = 'EVENT'`)) === 0

export const gradeAccident: MissionDef = {
  id: 'grade-update-accident',
  title: '회원 등급 일괄 변경 사고',
  summary: 'WHERE 없는 UPDATE로 모든 회원 등급이 EVENT가 됐다. 변경 이력으로 원래 등급을 되돌린다.',
  rank: '인턴',
  skill: 'SQL',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'sql-update-from',
  tool: 'sql',
  parSeconds: 300,
  parCommands: 5,

  setup: async () => {},

  async setupDb(db) {
    // The accident may be here already (the page was reloaded before the emergency was saved). Undo it
    // first, or the new history would say everyone was EVENT all along and nothing could be restored.
    if (await scalar(db, `SELECT count(*)::int AS n FROM grade_audit WHERE old_grade <> 'EVENT'`))
      await db.exec(`UPDATE members m SET grade = a.old_grade FROM grade_audit a
        WHERE a.member_id = m.id AND a.changed_by = '${ACCIDENT_BY}' AND m.grade = 'EVENT'`)
    await db.exec(`
      UPDATE members SET grade = CASE WHEN id % 10 = 0 THEN 'VIP' ELSE 'BASIC' END WHERE grade = 'EVENT';
      DROP TABLE IF EXISTS grade_audit;
      CREATE TABLE grade_audit (
        id         serial PRIMARY KEY,
        member_id  integer NOT NULL,
        old_grade  text NOT NULL,
        new_grade  text NOT NULL,
        changed_by text NOT NULL,
        changed_at timestamp NOT NULL
      );
      -- Earlier, deliberate upgrades (these must stay)
      INSERT INTO grade_audit (member_id, old_grade, new_grade, changed_by, changed_at)
        SELECT id, 'BASIC', 'VIP', 'admin', timestamp '2026-11-20 14:00' FROM members WHERE grade = 'VIP';
      -- 15:02 — meant for the 30 members in this week's event …
      INSERT INTO grade_audit (member_id, old_grade, new_grade, changed_by, changed_at)
        SELECT id, grade, 'EVENT', '${ACCIDENT_BY}', timestamp '2026-12-04 15:02' FROM members;
      UPDATE members SET grade = 'EVENT';
    `)
  },

  steps: [
    {
      id: 'inspect',
      label: '피해 확인 · 변경 이력 테이블 살펴보기',
      hint: '`SELECT * FROM grade_audit ORDER BY changed_at DESC LIMIT 10;` 누가 언제 무엇을 바꿨는지 남아 있어요.',
      check: async (ws) => ranSqlMatching(ws, /from\s+grade_audit/i),
    },
    {
      id: 'restore',
      label: '사고 직전 등급으로 되돌리기',
      hint: "이력에서 이번 사고(changed_by = 'jihoon') 줄만 골라 old_grade 로 되돌려요. `UPDATE members m SET grade = a.old_grade FROM grade_audit a WHERE a.member_id = m.id AND a.changed_by = 'jihoon';` 조건 없이 이력 전체로 되돌리면 예전 VIP 승급까지 취소될 수 있어요!",
      check: (ws) => restored(ws.db),
    },
    {
      id: 'verify',
      label: '등급별 회원 수 확인',
      hint: '`SELECT grade, count(*) FROM members GROUP BY grade;`',
      check: async (ws) => ranSqlMatching(ws, /group\s+by\s+grade/i),
    },
  ],

  solution: [
    {
      title: '피해 확인',
      sql: [
        'SELECT grade, count(*) FROM members GROUP BY grade;',
        'SELECT * FROM grade_audit ORDER BY changed_at DESC LIMIT 5;',
      ],
      text: '전원 EVENT 등급이다. grade_audit 에 15:02 jihoon 이 바꾼 줄이 회원 수만큼 있고, 그 전에 admin 이 VIP 로 올린 기록도 섞여 있다.',
    },
    {
      title: '이번 사고만 되돌리기',
      sql: [
        `UPDATE members m SET grade = a.old_grade
FROM grade_audit a
WHERE a.member_id = m.id AND a.changed_by = '${ACCIDENT_BY}';`,
      ],
      text: 'UPDATE … FROM 으로 다른 테이블 값을 가져와 바꿀 수 있다. changed_by(또는 changed_at) 조건이 핵심 — 빼면 한 회원에 이력이 여러 줄이라 어떤 old_grade 가 들어갈지 모른다.',
    },
    {
      title: '확인',
      sql: ['SELECT grade, count(*) FROM members GROUP BY grade;'],
      text: 'EVENT 가 0명이고 VIP · BASIC 이 사고 전과 같으면 끝. 실제 운영에선 UPDATE 전에 같은 WHERE 로 SELECT 해 보고, BEGIN 으로 트랜잭션을 열어 두면 ROLLBACK 할 수 있다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '또 박 대리야. 이벤트 대상 30명만 등급 바꾼다는 게 WHERE 빼고 UPDATE 했다. 회원 전원이 EVENT 등급이야. VIP 혜택이 다 날아갔어. 2시간 안에 원래대로.',
      },
      {
        from: 'angel',
        text: '다행히 등급이 바뀔 때마다 grade_audit 테이블에 이력이 남아요. DB 클라이언트에서 그것부터 열어 봐요!',
      },
    ],
    steps: {
      inspect: [
        {
          from: 'angel',
          text: 'jihoon 이 15:02에 바꾼 줄이 이번 사고예요. 그 줄의 old_grade 로 되돌리면 돼요. 예전 admin 기록은 건드리면 안 돼요!',
        },
      ],
      restore: [{ from: 'devil', text: '되돌렸으면 확인까지. 등급별로 몇 명인지 세어 봐.' }],
    },
    complete: [
      { from: 'devil', text: '등급별 숫자, 사고 전이랑 똑같아. 맞아. …박 대리 UPDATE 권한은 회수했다.' },
      { from: 'angel', text: '이력 테이블 덕분에 살았네요. UPDATE 전에는 같은 조건으로 SELECT 먼저! 기억해요' },
    ],
  },
}
