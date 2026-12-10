import { ranSqlMatching } from '../../sql/console'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 2차 · SQL 3 (미들, before `orphan-reports-join`): joining two tables (INNER JOIN), finding
 * rows with no partner (LEFT JOIN … IS NULL) and counting per group (GROUP BY · HAVING). Two practice
 * tables of its own (edu_teams · edu_people) are made fresh each time; company tables are not touched.
 * Every step only reads, so the checks look at the SQL that was run (the DB client app runs the same).
 */
export const EDU_TEAMS = 'edu_teams'
export const EDU_PEOPLE = 'edu_people'

/** id, name. 디자인 has nobody yet. */
export const TEAMS: [number, string][] = [
  [1, '백엔드'],
  [2, '데이터'],
  [3, '인프라'],
  [4, '디자인'],
]
/** id, name, team_id. The last two point at team 9, which was disbanded (no row in edu_teams). */
export const PEOPLE: [number, string, number][] = [
  [1, '가온', 1],
  [2, '나래', 1],
  [3, '다솜', 1],
  [4, '라온', 2],
  [5, '마루', 2],
  [6, '바다', 3],
  [7, '새봄', 9],
  [8, '아라', 9],
]
export const NO_TEAM = PEOPLE.filter(([, , t]) => !TEAMS.some(([id]) => id === t)).map(([, n]) => n)
/** Rows a join with no condition gives back: every person with every team. */
export const CROSS_ROWS = PEOPLE.length * TEAMS.length

const both = (q: string) => /\bedu_people\b/i.test(q) && /\bedu_teams\b/i.test(q)
const hasCondition = (q: string) => /\b(on|using)\b/i.test(q) || /\bwhere\b[\s\S]*=/i.test(q)
const ran = (ws: Workspace, test: (q: string) => boolean) => ws.sqlHistory.some((q) => both(q) && test(q))

/** Both tables joined with ON / USING (any kind of join). */
const joined = (q: string) => /\bjoin\b[\s\S]*\b(on|using)\b/i.test(q)
const leftJoin = (q: string) => /\b(left|right)\s+(outer\s+)?join\b/i.test(q)
/** Both tables in one query with no join condition at all: every row times every row. */
const cartesian = (q: string) => !hasCondition(q)

export const sqlJoinTraining: MissionDef = {
  id: 'edu-sql-join',
  title: '기초 교육: 표 이어 보기 (JOIN · GROUP BY)',
  summary: `연습 표 ${EDU_PEOPLE} 와 ${EDU_TEAMS} 를 JOIN 으로 잇고, LEFT JOIN 으로 팀이 없는 사람을 찾고, GROUP BY · HAVING 으로 팀마다 사람 수를 센다. 회사 표는 바꾸지 않는다.`,
  rank: '미들',
  skill: 'SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'sql-join',
  tool: 'sql',
  names: [EDU_TEAMS, EDU_PEOPLE],
  parSeconds: 300,
  parCommands: 5,

  setup: async () => {},

  async setupDb(db) {
    const teams = TEAMS.map(([id, name]) => `(${id}, '${name}')`).join(', ')
    const people = PEOPLE.map(([id, name, team]) => `(${id}, '${name}', ${team})`).join(', ')
    await db.exec(`
      DROP TABLE IF EXISTS ${EDU_PEOPLE};
      DROP TABLE IF EXISTS ${EDU_TEAMS};
      CREATE TABLE ${EDU_TEAMS} (id integer PRIMARY KEY, name text NOT NULL);
      CREATE TABLE ${EDU_PEOPLE} (id integer PRIMARY KEY, name text NOT NULL, team_id integer);
      INSERT INTO ${EDU_TEAMS} (id, name) VALUES ${teams};
      INSERT INTO ${EDU_PEOPLE} (id, name, team_id) VALUES ${people};
    `)
  },

  steps: [
    {
      id: 'inner',
      label: '사람 이름 옆에 팀 이름 붙이기 (JOIN … ON)',
      hint: `\`SELECT p.name, t.name AS team FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id;\` p · t 는 표의 짧은 별명이에요. ON 은 "어느 칸끼리 같으면 짝인지" 예요.`,
      gui: `바탕화면 **DB 클라이언트** 왼쪽 표 목록에서 \`edu_people\` · \`edu_teams\` 를 눌러 먼저 살펴보고, 입력칸에 위 SQL 을 쓰고 \`실행\`.`,
      check: async (ws) => ran(ws, joined),
      async stuck(ws) {
        if (!ran(ws, cartesian)) return null
        return `줄이 ${CROSS_ROWS}개 (${PEOPLE.length}명 × ${TEAMS.length}팀) 나왔죠? JOIN 조건 (ON) 이 빠지면 모든 사람이 모든 팀과 짝이 돼서 줄 수가 곱해져요 (카티션 곱). \`ON t.id = p.team_id\` 를 붙여요.`
      },
    },
    {
      id: 'left',
      label: '팀이 없는 사람 찾기 (LEFT JOIN … IS NULL)',
      hint: `\`SELECT p.name, p.team_id FROM ${EDU_PEOPLE} p LEFT JOIN ${EDU_TEAMS} t ON t.id = p.team_id WHERE t.id IS NULL;\` LEFT JOIN 은 짝이 없어도 왼쪽 줄을 남기고, 오른쪽 칸을 NULL 로 채워요.`,
      gui: `DB 클라이언트 입력칸에 위 SQL 을 쓰고 \`실행\`. 결과에 팀 칸이 비어 있던 사람만 남아요.`,
      check: async (ws) => ran(ws, (q) => joined(q) && leftJoin(q) && /\bis\s+null\b/i.test(q)),
      async stuck(ws) {
        if (!ran(ws, (q) => joined(q) && !leftJoin(q) && /\bis\s+null\b/i.test(q))) return null
        return '그냥 JOIN 은 짝이 있는 줄만 남겨서 IS NULL 을 붙이면 0줄이에요. `JOIN` 을 `LEFT JOIN` 으로 바꿔요.'
      },
    },
    {
      id: 'group',
      label: '팀마다 몇 명인지 세기 (GROUP BY)',
      hint: `\`SELECT t.name, count(*) AS people FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id GROUP BY t.name ORDER BY people DESC;\` GROUP BY 는 같은 값끼리 한 줄로 모으고, count(*) 는 모인 줄 수예요.`,
      gui: `DB 클라이언트 입력칸에 위 SQL 을 쓰고 \`실행\`. 팀마다 한 줄씩 나와요.`,
      check: async (ws) => ran(ws, (q) => joined(q) && /\bgroup\s+by\b/i.test(q) && /\bcount\s*\(/i.test(q)),
    },
    {
      id: 'having',
      label: '2명 이상인 팀만 남기기 (HAVING)',
      hint: `3단계 SQL 의 GROUP BY 뒤에 \`HAVING count(*) >= 2\` 를 붙여요. WHERE 는 모으기 전의 줄을, HAVING 은 모은 뒤의 묶음을 걸러요.`,
      gui: `DB 클라이언트에서 3단계 SQL 끝에 HAVING 을 붙여 다시 \`실행\`.`,
      check: async (ws) => ran(ws, (q) => joined(q) && /\bgroup\s+by\b[\s\S]*\bhaving\b[\s\S]*\bcount\s*\(/i.test(q)),
      async stuck(ws) {
        if (!ranSqlMatching(ws, /\bwhere\b[^;]*\bcount\s*\(/i)) return null
        return 'count(*) 같은 집계는 WHERE 에 못 써요 (아직 모으기 전이라서요). GROUP BY 뒤에 `HAVING count(*) >= 2` 로 써요.'
      },
    },
  ],

  solution: [
    {
      title: '두 표 잇기',
      sql: [`SELECT p.name, t.name AS team FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id;`],
      text: `팀이 있는 ${PEOPLE.length - NO_TEAM.length}명이 팀 이름과 같이 나와요. ON 을 빼면 ${CROSS_ROWS}줄 (모든 사람 × 모든 팀) 이 나와요.`,
    },
    {
      title: '짝 없는 줄 찾기',
      sql: [
        `SELECT p.name, p.team_id FROM ${EDU_PEOPLE} p LEFT JOIN ${EDU_TEAMS} t ON t.id = p.team_id WHERE t.id IS NULL;`,
      ],
      text: `${NO_TEAM.join(' · ')} 이 나와요. 없어진 팀 (9번) 을 가리키고 있어요. 다음 업무의 "탈퇴 회원 제보" 도 똑같은 모양이에요.`,
    },
    {
      title: '팀마다 세기',
      sql: [
        `SELECT t.name, count(*) AS people FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id GROUP BY t.name ORDER BY people DESC;`,
      ],
      text: '백엔드 3 · 데이터 2 · 인프라 1. 디자인은 사람이 없어서 안 나와요 (팀 쪽에서 LEFT JOIN 하면 0 으로 나와요).',
    },
    {
      title: '묶음 거르기',
      sql: [
        `SELECT t.name, count(*) AS people FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id GROUP BY t.name HAVING count(*) >= 2 ORDER BY people DESC;`,
      ],
      text: 'SQL 은 FROM · JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY 순서로 돌아요. 그래서 집계 조건은 HAVING 에 써요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        at: '09:03',
        text: '오늘 SQL 3 교육은 {{sungho}} 님이 해 줄 거예요. 표 두 개를 이어 보는 JOIN 이에요!',
      },
      {
        from: 'sungho',
        text: `에휴, JOIN 은 처음에 다들 헷갈려요… 천천히 해요. 연습 표 \`${EDU_PEOPLE}\` 와 \`${EDU_TEAMS}\` 를 만들어 뒀어요. DB 클라이언트에서 먼저 \`SELECT p.name, t.name AS team FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id;\``,
      },
    ],
    steps: {
      inner: [
        {
          from: 'sungho',
          text: `잘 붙었네요. 근데 ${PEOPLE.length}명인데 줄이 모자라죠… 짝 없는 사람은 LEFT JOIN 으로 찾아요. \`… LEFT JOIN ${EDU_TEAMS} t ON t.id = p.team_id WHERE t.id IS NULL;\``,
        },
      ],
      left: [
        {
          from: 'sungho',
          text: '없어진 팀을 가리키는 두 사람이에요… 이런 줄이 운영 DB 에 쌓이면 숫자가 안 맞아요. 이제 팀마다 몇 명인지 `GROUP BY t.name` 으로 세 봐요.',
        },
      ],
      group: [{ from: 'sungho', text: '마지막이에요. 2명 이상인 팀만. GROUP BY 뒤에 `HAVING count(*) >= 2` 요.' }],
    },
    complete: [
      {
        from: 'sungho',
        text: 'JOIN · LEFT JOIN · GROUP BY · HAVING 까지 했어요. 다음 업무가 바로 이거예요… 지우기 전에 꼭 SELECT 로 몇 줄인지부터요. 꼭이요.',
      },
    ],
  },
}
