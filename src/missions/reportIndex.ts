import { ranSqlMatching } from '../sql/console'
import type { MissionDef } from './types'

export const reportIndex: MissionDef = {
  id: 'report-station-index',
  title: '역별 미세먼지 조회가 느리다',
  summary: 'EXPLAIN 으로 느린 쿼리가 표 전체를 훑는지 보고, station 컬럼에 인덱스를 만든다.',
  rank: '주니어',
  skill: 'SQL',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'sql-index',
  tool: 'sql',
  parSeconds: 240,
  parCommands: 4,

  setup: async () => {},
  async setupDb(db) {
    const rows = await db.query<{ name: string }>(
      `SELECT indexname AS name FROM pg_indexes
       WHERE tablename = 'commute_reports' AND indexname NOT LIKE '%pkey'`,
    )
    for (const { name } of rows) await db.exec(`DROP INDEX IF EXISTS "${name}";`)
  },

  steps: [
    {
      id: 'explain',
      label: 'EXPLAIN 으로 실행 계획 보기',
      hint: '`EXPLAIN SELECT * FROM commute_reports WHERE station = \'강남\';` — "Seq Scan" 이면 표를 처음부터 끝까지 훑는다는 뜻.',
      check: async (ws) => ranSqlMatching(ws, /explain[\s\S]*commute_reports[\s\S]*station/i),
    },
    {
      id: 'index',
      label: 'station 컬럼에 인덱스 만들기',
      hint: '`CREATE INDEX idx_reports_station ON commute_reports (station);`',
      check: async (ws) => {
        try {
          const rows = await ws.db.query<{ def: string }>(
            `SELECT indexdef AS def FROM pg_indexes WHERE tablename = 'commute_reports'`,
          )
          return rows.some((r) => /\(\s*station\b/i.test(r.def))
        } catch {
          return false
        }
      },
    },
  ],

  solution: [
    {
      title: '실행 계획 보기',
      sql: [`EXPLAIN SELECT * FROM commute_reports WHERE station = '강남';`],
      text: 'Seq Scan on commute_reports — 300행이면 괜찮지만, 실제 서비스엔 수백만 행이라 매번 전부 훑으면 느려요.',
    },
    {
      title: '인덱스 만들기',
      sql: ['CREATE INDEX idx_reports_station ON commute_reports (station);'],
      text: '책 뒤의 색인처럼, station 값으로 바로 찾아갈 수 있는 목록을 만들어요. 대신 INSERT할 때 조금 느려지고 공간을 써요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        at: '09:02',
        text: '역별 미세먼지 화면 로딩이 5초 걸린다. 쿼리는 `WHERE station = …` 하나야. 원인 찾고 고쳐.',
        prompt: 'd-index',
      },
      {
        from: 'angel',
        at: '09:05',
        text: '쿼리 앞에 `EXPLAIN` 을 붙이면 DB가 어떻게 찾을지 계획을 보여 줘요. 거기서 힌트를 찾아봐요!',
      },
    ],
    steps: {
      explain: [
        {
          from: 'angel',
          text: 'Seq Scan 보이죠? 표 전체를 훑고 있다는 뜻이에요. 찾는 컬럼에 인덱스가 있으면 바로 찾아가요.',
        },
      ],
    },
    complete: [
      { from: 'devil', text: '로딩 0.2초. 이런 건 숫자로 보여 줘야 설득돼. 잘했어.' },
      {
        from: 'angel',
        text: '인덱스 첫 생성 축하해요! 다만 아무 컬럼에나 만들면 오히려 느려지니 꼭 EXPLAIN으로 확인하고요 😉',
      },
    ],
    prompts: {
      'd-index': [
        {
          text: '실행 계획부터 확인해 보겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '감으로 고치지 않는 거, 좋아.' }],
        },
        {
          text: '서버를 더 좋은 걸로 바꾸면 어떨까요?',
          effects: { devil: -4 },
          reactions: [{ from: 'devil', text: '돈으로 해결하는 건 마지막이야.' }],
        },
      ],
    },
  },
}
