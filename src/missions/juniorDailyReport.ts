import { ranSqlMatching } from '../sql/console'
import { sameRows } from '../sql/db'
import type { MissionDef } from './types'

const EXPECTED = `SELECT reported_at::date AS day, station, round(avg(pm10))::int AS avg_pm10
FROM commute_reports GROUP BY 1, 2`

export const juniorDailyReport: MissionDef = {
  id: 'junior-daily-report',
  title: '진급 과제: 맑은 출근길 일 단위 미세먼지 리포트',
  summary: '제보 데이터를 날짜 · 역별로 묶어 리포트 테이블을 만들고, 공기가 가장 나빴던 날을 찾는다.',
  rank: '인턴 → 주니어',
  skill: 'SQL',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'sql-group',
  names: ['daily_air_report'],
  tool: 'sql',
  parSeconds: 360,
  parCommands: 5,

  setup: async () => {},
  async setupDb(db) {
    await db.exec('DROP TABLE IF EXISTS daily_air_report;')
  },

  steps: [
    {
      id: 'table',
      label: 'daily_air_report 테이블 만들기 (day, station, avg_pm10)',
      hint: '`CREATE TABLE daily_air_report AS SELECT …` 로 조회 결과를 그대로 테이블로 만들 수 있어요.',
      check: async (ws) => {
        try {
          const cols = await ws.db.query<{ c: string }>(
            `SELECT column_name AS c FROM information_schema.columns WHERE table_name = 'daily_air_report'`,
          )
          const names = cols.map((r) => r.c)
          return ['day', 'station', 'avg_pm10'].every((n) => names.includes(n))
        } catch {
          return false
        }
      },
    },
    {
      id: 'data',
      label: '날짜 · 역별 평균 pm10 (반올림 정수) 채우기',
      hint: '`reported_at::date` 로 날짜만 뽑고, `GROUP BY` 날짜와 역, `round(avg(pm10))::int` 로 평균을 정수로.',
      check: (ws) => sameRows(ws.db, 'SELECT day, station, avg_pm10 FROM daily_air_report', EXPECTED),
    },
    {
      id: 'worst',
      label: '공기가 가장 나빴던 날 찾기',
      hint: '리포트를 `ORDER BY avg_pm10 DESC` 로 정렬해서 맨 위를 보세요.',
      check: async (ws) => ranSqlMatching(ws, /daily_air_report[\s\S]*order\s+by\s+avg_pm10\s+desc/i),
    },
  ],

  solution: [
    {
      title: '리포트 테이블 만들기',
      sql: [
        `CREATE TABLE daily_air_report AS
SELECT reported_at::date AS day, station, round(avg(pm10))::int AS avg_pm10
FROM commute_reports
GROUP BY 1, 2;`,
      ],
      text: '제보 시각에서 날짜만 떼어(::date) 역과 함께 묶고, 평균을 반올림해 정수로 저장한다. CREATE TABLE … AS 로 결과가 바로 테이블이 된다.',
    },
    {
      title: '가장 나빴던 날',
      sql: ['SELECT * FROM daily_air_report ORDER BY avg_pm10 DESC LIMIT 5;'],
      text: '평균이 높은 순으로 정렬하면 맨 위가 가장 나빴던 날 · 역이다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '진급 과제예요! 맑은 출근길 제보(commute_reports)로 날짜 · 역별 평균 미세먼지 리포트 테이블 daily_air_report 를 만들어 주세요. 컬럼은 day, station, avg_pm10 이에요.',
      },
      {
        from: 'devil',
        text: '주니어는 시키는 것만 하는 자리가 아니야. 리포트 만들고, 제일 나빴던 날이 언제였는지도 찾아 와.',
      },
    ],
    steps: {
      table: [{ from: 'angel', text: '테이블 생겼네요! 숫자가 맞는지 GROUP BY 를 한 번 더 확인해 봐요.' }],
      data: [{ from: 'angel', text: '리포트 완성! 이제 정렬해서 공기가 제일 나빴던 날을 찾아봐요.' }],
    },
    complete: [
      { from: 'devil', text: '…리포트 봤어. 면접 보자. 포털에서 일정 잡아.' },
      { from: 'angel', text: '과제 통과예요! 면접은 편하게 생각해요. 아는 만큼만 말하면 돼요' },
    ],
  },
}
