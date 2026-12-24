import { ranSqlMatching } from '../sql/console'
import { tryQuery } from '../sql/db'
import type { Db } from '../sql/db'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/** Reports left behind by members who have left (their member rows are gone). */
const orphans = () => perDeal(18, 23, 14, 27)
/** Their member ids start after this one. */
const left = () => perDeal(9000, 9100, 9040, 9200)
/** The reports every company database starts with (seed.ts); none belong to a member who left. */
const SEEDED = 300
const ORPHAN_SQL = `SELECT count(*)::int AS n FROM commute_reports r LEFT JOIN members m ON m.id = r.member_id WHERE m.id IS NULL`

async function count(db: Db, sql: string): Promise<number | null> {
  const { result } = await tryQuery(db, sql)
  const n = result?.rows[0]?.n
  return typeof n === 'number' ? n : null
}

export const orphanReports: MissionDef = dealtMission(() => ({
  id: 'orphan-reports-join',
  title: '탈퇴 회원의 제보 정리',
  summary: 'LEFT JOIN 으로 members 에 없는 회원의 제보를 찾아 지우고, JOIN 으로 회원 등급별 · 역별 제보 수를 뽑는다.',
  rank: '미들',
  skill: 'SQL',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'sql-join',
  tool: 'sql',
  parSeconds: 300,
  parCommands: 5,

  setup: async () => {},
  async setupDb(db) {
    await db.exec(`
      DELETE FROM commute_reports WHERE member_id > 9000;
      INSERT INTO commute_reports (member_id, station, pm10, reported_at)
      SELECT ${left()} + 1 + i % 4,
             (ARRAY['강남','판교','여의도','홍대입구','잠실'])[1 + i % 5],
             30 + (i * 17) % 90,
             timestamp '2026-10-01 08:00' + i * interval '1 day'
      FROM generate_series(1, ${orphans()}) AS i;
    `)
  },

  steps: [
    {
      id: 'find',
      label: '주인 없는(탈퇴 회원) 제보 찾기',
      hint: '`commute_reports r LEFT JOIN members m ON m.id = r.member_id` 하고 `WHERE m.id IS NULL` 이면 짝 없는 제보만 남아요.',
      check: async (ws) =>
        ranSqlMatching(ws, /commute_reports[\s\S]*(left\s+(outer\s+)?join[\s\S]*is\s+null|not\s+exists)/i),
    },
    {
      id: 'clean',
      label: '그 제보만 지우기 (다른 제보는 그대로)',
      hint: '`DELETE FROM commute_reports WHERE member_id NOT IN (SELECT id FROM members)` 또는 `… WHERE NOT EXISTS (…)`. `BEGIN;` 안에서 지운 행 수부터 확인해요.',
      check: async (ws) =>
        (await count(ws.db, ORPHAN_SQL)) === 0 &&
        ((await count(ws.db, `SELECT count(*)::int AS n FROM commute_reports`)) ?? 0) >= SEEDED,
    },
    {
      id: 'report',
      label: '회원 등급별 · 역별 제보 수 뽑기',
      hint: '`JOIN members m ON m.id = r.member_id` 로 등급을 붙이고 `GROUP BY m.grade, r.station`',
      check: async (ws) => ranSqlMatching(ws, /\bjoin\b[\s\S]*\bmembers\b[\s\S]*group\s+by[\s\S]*\bgrade\b/i),
    },
  ],

  solution: [
    {
      title: '짝 없는 제보 찾기',
      sql: [
        `SELECT r.id, r.member_id, r.station FROM commute_reports r LEFT JOIN members m ON m.id = r.member_id WHERE m.id IS NULL;`,
      ],
      text: `LEFT JOIN 은 짝이 없으면 members 쪽 칸을 NULL 로 채워요. ${left() + 1}~${left() + 4}번 회원의 제보 ${orphans()}건이 나와요.`,
    },
    {
      title: '지우기',
      sql: [
        `BEGIN;`,
        `DELETE FROM commute_reports r WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.id = r.member_id);`,
        `COMMIT;`,
      ],
      text: `지운 행 수가 ${orphans()} 인지 보고 COMMIT. 다르면 ROLLBACK.`,
    },
    {
      title: '등급별 · 역별 제보 수',
      sql: [
        `SELECT m.grade, r.station, count(*) AS reports FROM commute_reports r JOIN members m ON m.id = r.member_id GROUP BY m.grade, r.station ORDER BY m.grade, reports DESC;`,
      ],
      text: '이번엔 짝이 있는 행만 필요하니 그냥 JOIN. 회원 등급은 members 에만 있어서 이어 붙여야 등급으로 묶을 수 있어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        at: '09:04',
        text: '마케팅 대시보드의 제보 수가 회원 수랑 안 맞대요. 탈퇴한 회원의 제보가 `commute_reports` 에 남아 있는 것 같아요. 개인정보 정책상 지워야 하기도 하고요.',
        prompt: 'a-orphan',
      },
      {
        from: 'angel',
        at: '09:07',
        text: '두 테이블을 이어 보는 게 JOIN 이에요. "짝 없는 행"은 `LEFT JOIN … WHERE m.id IS NULL`. 찾은 다음에 지우고, 마케팅이 달라는 등급별 · 역별 제보 수도 뽑아 줘요!',
      },
    ],
    steps: {
      find: [{ from: 'angel', text: '찾았네요! 이제 그 행만 지워요. `BEGIN;` 먼저!' }],
      clean: [{ from: 'devil', text: '지운 행 수 봤어? 정확히 그것만 지웠으면 됐다. 이제 마케팅 숫자.' }],
    },
    complete: [
      { from: 'angel', text: '대시보드 숫자 맞아졌대요! JOIN 이 손에 붙으면 SQL 이 훨씬 넓어져요.' },
      { from: 'devil', text: '다음부턴 회원 탈퇴 처리할 때 제보도 같이 지우게 백엔드에 얘기해 둬.' },
    ],
    prompts: {
      'a-orphan': [
        {
          text: '먼저 몇 건인지 SELECT 로 확인하고 지울게요.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '좋아요, 그 순서!' }],
        },
        {
          text: '회원 번호가 큰 제보를 다 지우면 되지 않을까요?',
          effects: { angel: -2, devil: -2 },
          reactions: [{ from: 'angel', text: '음… 추측으로 지우면 위험해요. 실제로 members 에 없는지 확인해야 해요.' }],
        },
      ],
    },
  },
}))
