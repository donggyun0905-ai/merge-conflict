import { ranSqlMatching } from '../sql/console'
import type { Db } from '../sql/db'
import type { MissionDef } from './types'

const RECREATE = `
DROP TABLE IF EXISTS signup_log;
CREATE TABLE signup_log (
  member_id     integer NOT NULL,
  name          text NOT NULL,
  email         text NOT NULL,
  signed_up_at  timestamp NOT NULL
);
INSERT INTO signup_log SELECT id, name, email, joined_at FROM members;
-- the double-click bug: every 8th member signed up twice
INSERT INTO signup_log SELECT id, name, email, joined_at FROM members WHERE id % 8 = 0;
`

async function oneRowPerMember(db: Db): Promise<boolean> {
  try {
    const [r] = await db.query<{ ok: boolean }>(
      `SELECT count(*) = count(DISTINCT member_id)
          AND count(DISTINCT member_id) = (SELECT count(*) FROM members) AS ok
       FROM signup_log`,
    )
    return !!r?.ok
  } catch {
    return false
  }
}

async function hasUniqueMember(db: Db): Promise<boolean> {
  try {
    const rows = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM pg_index i
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
       WHERE i.indrelid = 'signup_log'::regclass AND i.indisunique AND i.indnatts = 1 AND a.attname = 'member_id'`,
    )
    return (rows[0]?.n ?? 0) > 0
  } catch {
    return false
  }
}

export const signupDedupe: MissionDef = {
  id: 'signup-dedupe',
  title: '회원가입 로그 중복 정리',
  summary: '가입 버튼 두 번 클릭 버그로 생긴 signup_log 중복 행을 한 줄씩만 남기고, 다시 안 생기게 막는다.',
  rank: '주니어',
  skill: 'SQL',
  service: 'Dativus 회원',
  from: 'angel',
  chapter: 'sql-group',
  tool: 'sql',
  parSeconds: 360,
  parCommands: 5,

  setup: async () => {},
  async setupDb(db) {
    await db.exec(RECREATE)
  },

  steps: [
    {
      id: 'find',
      label: '중복된 회원 찾기',
      hint: '`SELECT member_id, count(*) FROM signup_log GROUP BY member_id HAVING count(*) > 1`',
      check: async (ws) => ranSqlMatching(ws, /signup_log[\s\S]*group\s+by[\s\S]*having\s+count/i),
    },
    {
      id: 'dedupe',
      label: '회원당 한 줄만 남기기',
      hint: '같은 회원의 두 행 중 하나만 지워요. `DELETE FROM signup_log a USING signup_log b WHERE a.member_id = b.member_id AND a.ctid > b.ctid;` (ctid는 행의 물리 위치)',
      check: (ws) => oneRowPerMember(ws.db),
    },
    {
      id: 'unique',
      label: '같은 회원이 두 번 못 들어오게 막기',
      hint: '`ALTER TABLE signup_log ADD CONSTRAINT signup_log_member_unique UNIQUE (member_id);`',
      check: async (ws) => (await oneRowPerMember(ws.db)) && (await hasUniqueMember(ws.db)),
    },
  ],

  solution: [
    {
      title: '중복 찾기',
      sql: ['SELECT member_id, count(*) FROM signup_log GROUP BY member_id HAVING count(*) > 1;'],
      text: '15명이 두 줄씩 들어가 있어요.',
    },
    {
      title: '한 줄만 남기고 지우기',
      sql: [
        'BEGIN;',
        'DELETE FROM signup_log a USING signup_log b WHERE a.member_id = b.member_id AND a.ctid > b.ctid;',
        'SELECT count(*) FROM signup_log;',
        'COMMIT;',
      ],
      text: '같은 회원끼리 짝지어서 "뒤에 있는 행"만 지워요. 지운 뒤 개수가 회원 수와 같은지 보고 COMMIT.',
    },
    {
      title: '재발 방지',
      sql: ['ALTER TABLE signup_log ADD CONSTRAINT signup_log_member_unique UNIQUE (member_id);'],
      text: '데이터를 고쳐도 원인이 남아 있으면 또 생겨요. UNIQUE 제약이 있으면 DB가 두 번째 INSERT를 거절해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        at: '09:03',
        text: '고객센터에서 "가입 환영 메일이 두 번 왔다"는 문의가 와요. 가입 버튼 더블클릭 버그로 signup_log에 같은 회원이 두 번 들어간 것 같아요. 정리 부탁해요!',
        prompt: 'a-dedupe',
      },
    ],
    steps: {
      find: [{ from: 'angel', text: '역시 중복이네요. 한 줄씩만 남겨요. 지우기 전엔 BEGIN 잊지 말고요!' }],
      dedupe: [{ from: 'devil', text: '정리했으면 끝이 아니야. 내일 또 생기면? 테이블에서 막아.' }],
    },
    complete: [
      {
        from: 'angel',
        text: '데이터 정리 + 재발 방지까지 완벽해요 👏 프론트 쪽 더블클릭 버그는 박 대리님이 고친대요.',
      },
      { from: 'devil', text: '원인까지 막은 거 좋다. 그게 주니어랑 인턴 차이야.' },
    ],
    prompts: {
      'a-dedupe': [
        {
          text: '지우기 전에 몇 건인지부터 볼게요.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '완벽한 순서예요!' }],
        },
        {
          text: '중복은 그냥 다 지우면 되나요?',
          effects: { angel: 1 },
          reactions: [{ from: 'angel', text: '앗, "다" 지우면 원래 행도 사라져요! 한 줄씩은 남겨야 해요.' }],
        },
      ],
    },
  },
}
