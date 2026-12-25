import { ranSqlMatching } from '../sql/console'
import { tryQuery } from '../sql/db'
import type { Db } from '../sql/db'
import type { MissionDef } from './types'

/** The company's cloud bill, one row per server. Idle ones can go, except the standbys kept for disasters. */
export const TABLE = 'cloud_servers'

interface Server {
  name: string
  team: string
  role: string
  monthlyCost: number
  /** Average CPU use last month, in percent. */
  cpu: number
}

export const SERVERS: Server[] = [
  { name: 'commute-api-1', team: '서비스개발', role: 'app', monthlyCost: 680_000, cpu: 46.0 },
  { name: 'commute-api-2', team: '서비스개발', role: 'app', monthlyCost: 680_000, cpu: 41.5 },
  { name: 'weather-api-1', team: '서비스개발', role: 'app', monthlyCost: 420_000, cpu: 28.3 },
  { name: 'staging-1', team: '서비스개발', role: 'app', monthlyCost: 520_000, cpu: 6.5 },
  { name: 'staging-2', team: '서비스개발', role: 'app', monthlyCost: 520_000, cpu: 1.4 },
  { name: 'pg-main', team: '인프라', role: 'db', monthlyCost: 1_500_000, cpu: 55.2 },
  { name: 'dr-db-standby', team: '인프라', role: 'dr', monthlyCost: 900_000, cpu: 0.5 },
  { name: 'dr-app-standby', team: '인프라', role: 'dr', monthlyCost: 450_000, cpu: 1.0 },
  { name: 'batch-daily', team: '데이터', role: 'batch', monthlyCost: 380_000, cpu: 12.0 },
  { name: 'batch-old-1', team: '데이터', role: 'batch', monthlyCost: 380_000, cpu: 2.1 },
  { name: 'kafka-1', team: '플랫폼', role: 'queue', monthlyCost: 760_000, cpu: 35.4 },
  { name: 'chatbot-1', team: '플랫폼', role: 'app', monthlyCost: 520_000, cpu: 22.8 },
  { name: 'gpu-trial', team: '플랫폼', role: 'gpu', monthlyCost: 2_400_000, cpu: 0.8 },
  { name: 'jenkins-old', team: '플랫폼', role: 'ci', monthlyCost: 300_000, cpu: 3.2 },
]

/** Below this average CPU a server is doing nothing. */
export const IDLE_CPU = 5
/** The CEO asked for this share of the bill back. */
export const TARGET_PERCENT = 30

/** Idle and not a disaster-recovery standby. */
export const toStop = () =>
  SERVERS.filter((s) => s.cpu < IDLE_CPU && s.role !== 'dr')
    .map((s) => s.name)
    .sort()

export const total = () => SERVERS.reduce((s, x) => s + x.monthlyCost, 0)
export const savings = () => SERVERS.filter((s) => toStop().includes(s.name)).reduce((s, x) => s + x.monthlyCost, 0)

async function num(db: Db, sql: string): Promise<number | null> {
  const { result } = await tryQuery(db, sql)
  const n = result?.rows[0]?.n
  return typeof n === 'number' ? n : null
}

async function stopped(db: Db): Promise<string[] | null> {
  const { result } = await tryQuery(db, `SELECT name FROM ${TABLE} WHERE status = 'stopped' ORDER BY name`)
  return result ? result.rows.map((r) => String(r.name)) : null
}

/** Exactly the idle non-standby servers are stopped, and nothing was deleted. */
async function stoppedRight(db: Db): Promise<boolean> {
  if ((await num(db, `SELECT count(*)::int AS n FROM ${TABLE}`)) !== SERVERS.length) return false
  const names = await stopped(db)
  const want = toStop()
  return !!names && names.length === want.length && names.every((n, i) => n === want[i])
}

const rows = SERVERS.map(
  (s) => `('${s.name}', '${s.team}', '${s.role}', ${s.monthlyCost}, ${s.cpu.toFixed(1)}, 'running')`,
).join(',\n  ')

export const ctoCloudCost: MissionDef = {
  id: 'cto-cloud-cost',
  title: '[CTO] 클라우드 청구서 30% 줄이기',
  summary:
    '대표가 클라우드 비용 30% 절감을 요청했다. 서버 목록을 팀별로 보고, 놀고 있는 서버를 멈추되 재해 복구용 대기 서버는 남겨 둔다.',
  rank: 'CTO',
  skill: 'SQL · 비용 관리',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cto-finops',
  names: [TABLE],
  tool: 'sql',
  parSeconds: 480,
  parCommands: 5,

  setup: async () => {},
  async setupDb(db) {
    await db.exec(`
      DROP TABLE IF EXISTS ${TABLE};
      CREATE TABLE ${TABLE} (
        name text PRIMARY KEY,
        team text NOT NULL,
        role text NOT NULL,
        monthly_cost int NOT NULL,
        cpu_avg numeric(4, 1) NOT NULL,
        status text NOT NULL DEFAULT 'running'
      );
      INSERT INTO ${TABLE} (name, team, role, monthly_cost, cpu_avg, status) VALUES
  ${rows};
    `)
  },

  steps: [
    {
      id: 'by-team',
      label: '팀별 한 달 비용 보기 (많이 쓰는 팀부터)',
      hint: `\`SELECT team, sum(monthly_cost) FROM ${TABLE} GROUP BY team ORDER BY 2 DESC;\``,
      check: async (ws) => ranSqlMatching(ws, new RegExp(`${TABLE}[\\s\\S]*group\\s+by`, 'i')),
    },
    {
      id: 'stop',
      label: `놀고 있는 서버(CPU ${IDLE_CPU}% 미만)⟦만 멈추기, 재해 복구(dr) 대기 서버는 빼고¦만 멈추기 (멈추면 안 되는 것이 섞여 있어요)⟧`,
      hint: `먼저 \`SELECT * FROM ${TABLE} WHERE cpu_avg < ${IDLE_CPU};\` 로 보고, \`UPDATE ${TABLE} SET status = 'stopped' WHERE cpu_avg < ${IDLE_CPU} AND role <> 'dr';\`. 지우지(DELETE) 말고 멈춰요.`,
      check: async (ws) => stoppedRight(ws.db),
    },
    {
      id: 'saved',
      label: '멈춘 서버로 한 달에 얼마 아끼는지 합계 내기',
      hint: `\`SELECT sum(monthly_cost) FROM ${TABLE} WHERE status = 'stopped';\` 전체 합계와 비교하면 몇 %인지 나와요.`,
      check: async (ws) =>
        (await stoppedRight(ws.db)) && ranSqlMatching(ws, /sum\s*\(\s*monthly_cost\s*\)[\s\S]*stopped/i),
    },
  ],

  solution: [
    {
      title: '어디에 돈이 나가나',
      sql: [`SELECT team, sum(monthly_cost) AS cost FROM ${TABLE} GROUP BY team ORDER BY cost DESC;`],
      text: '플랫폼팀이 가장 많이 쓰는데, 그중 gpu-trial 한 대가 월 240만 원이에요. 지난번 Ollama 시험용으로 켜 둔 서버예요.',
    },
    {
      title: '노는 서버 찾기',
      sql: [
        `SELECT name, role, cpu_avg, monthly_cost FROM ${TABLE} WHERE cpu_avg < ${IDLE_CPU} ORDER BY monthly_cost DESC;`,
      ],
      text: '여섯 대가 놀고 있지만 dr 두 대는 장애 때 넘어갈 대기 서버예요. 평소에 노는 게 정상이고, 끄면 재해 때 갈 곳이 없어요.',
    },
    {
      title: '멈추기',
      sql: [`UPDATE ${TABLE} SET status = 'stopped' WHERE cpu_avg < ${IDLE_CPU} AND role <> 'dr';`],
      text: '지우지 않고 멈춰요. 누가 "그거 쓰는데요" 하면 바로 다시 켤 수 있게.',
    },
    {
      title: '얼마나 아꼈나',
      sql: [
        `SELECT sum(monthly_cost) AS saved, round(100.0 * sum(monthly_cost) / (SELECT sum(monthly_cost) FROM ${TABLE}), 1) AS pct FROM ${TABLE} WHERE status = 'stopped';`,
      ],
      text: '월 360만 원, 청구서의 34.6% 예요. 대표가 말한 30% 를 넘었고, 대기 서버는 그대로예요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: `CTO님, 대표님 지시입니다. "클라우드 비용 30% 줄여 오세요." 서버 목록은 DB 의 ${TABLE} 에 넣어 뒀습니다.`,
      },
      {
        from: 'angel',
        text: '인프라팀 오태식 책임님이 "dr 서버는 건드리지 마세요" 라고 꼭 전해 달래요. 평소엔 놀지만 장애 때 넘어갈 곳이래요.',
        prompt: 'a-dr',
      },
    ],
    steps: {
      'by-team': [{ from: 'devil', text: '플랫폼팀이 제일 많이 씁니다. gpu-trial… 시험 끝난 지 한참 됐는데.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '디스크 값까지 따져서 30% 를 넘겼습니다. 대표님께 부풀리지 않은 숫자로 보고 올렸습니다. dr 은 그대로라고 같이 적었습니다.',
      },
      { from: 'angel', text: '오태식 책임님이 "고맙습니다" 한마디 하셨어요. 그분한텐 엄청 긴 말이에요.' },
    ],
    prompts: {
      'a-dr': [
        {
          text: '네, CPU 만 보지 않고 역할까지 볼게요.',
          effects: { angel: 5 },
          reactions: [{ from: 'angel', text: '숫자가 놀고 있다고 해서 하는 일이 없는 건 아니니까요.' }],
        },
        {
          text: '30% 맞추려면 노는 건 다 꺼야죠.',
          effects: { angel: -3, devil: -2 },
          reactions: [{ from: 'angel', text: '그러다 DB 가 죽으면 넘어갈 곳이 없어요. 한 번만 더 봐 주세요.' }],
        },
      ],
    },
  },
}
