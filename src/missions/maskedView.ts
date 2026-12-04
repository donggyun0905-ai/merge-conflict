import { ranSqlMatching } from '../sql/console'
import { tryQuery } from '../sql/db'
import type { Db } from '../sql/db'
import type { MissionDef } from './types'

export const VIEW = 'members_for_analytics'

async function num(db: Db, sql: string): Promise<number | null> {
  const { result } = await tryQuery(db, sql)
  const n = result?.rows[0]?.n
  return typeof n === 'number' ? n : null
}

const viewExists = async (db: Db) =>
  (await num(db, `SELECT count(*)::int AS n FROM pg_views WHERE viewname = '${VIEW}'`)) === 1

const column = (name: string) =>
  `SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = '${VIEW}' AND column_name = '${name}'`

/** Every member, with grade and join date, and an email that no longer gives the person away. */
async function masked(db: Db): Promise<boolean> {
  if (!(await viewExists(db))) return false
  for (const c of ['id', 'grade', 'joined_at', 'email']) if ((await num(db, column(c))) !== 1) return false
  if ((await num(db, column('name'))) !== 0) return false
  const rows = await num(db, `SELECT count(*)::int AS n FROM ${VIEW}`)
  if (rows === null || rows !== (await num(db, 'SELECT count(*)::int AS n FROM members'))) return false
  // No real address shows through, and the domain is kept for the analysts.
  const leaked = await num(
    db,
    `SELECT count(*)::int AS n FROM ${VIEW} v JOIN members m ON m.id = v.id
     WHERE v.email IS NULL OR v.email = m.email OR v.email NOT LIKE '%@' || split_part(m.email, '@', 2)
        OR position(split_part(m.email, '@', 1) IN v.email) > 0`,
  )
  return leaked === 0
}

export const maskedView: MissionDef = {
  id: 'analytics-masked-view',
  title: '분석팀에 회원 데이터를 주되, 사람은 알아볼 수 없게',
  summary:
    '분석팀이 회원 테이블을 통째로 달라고 한다. 이름은 빼고 이메일은 가린 뷰(VIEW)를 만들어, 분석에 필요한 것만 보이게 한다.',
  rank: '시니어',
  skill: 'SQL · 보안',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'security-pii',
  names: ['members_for_analytics'],
  tool: 'sql',
  parSeconds: 420,
  parCommands: 5,

  setup: async () => {},
  async setupDb(db) {
    await db.exec(`DROP VIEW IF EXISTS ${VIEW};`)
  },

  steps: [
    {
      id: 'view',
      label: `${VIEW} 뷰 만들기`,
      hint: `\`CREATE VIEW ${VIEW} AS SELECT id, grade, joined_at, … AS email FROM members;\` — 뷰는 저장된 SELECT 예요. 데이터를 복사하지 않아요.`,
      check: async (ws) => viewExists(ws.db),
    },
    {
      id: 'mask',
      label: '이름은 빼고, 이메일은 앞부분을 가리기 (도메인은 남기기)',
      hint: "`'***@' || split_part(email, '@', 2) AS email` 처럼 @ 앞을 가려요. 이미 만든 뷰는 `CREATE OR REPLACE VIEW` 로 다시 만들거나, 열이 바뀌면 `DROP VIEW` 후 다시.",
      check: async (ws) => masked(ws.db),
    },
    {
      id: 'check',
      label: '분석팀처럼 뷰로 등급별 회원 수 세어 보기',
      hint: `\`SELECT grade, count(*) FROM ${VIEW} GROUP BY grade;\``,
      check: async (ws) => ranSqlMatching(ws, new RegExp(`from\\s+${VIEW}[\\s\\S]*group\\s+by`, 'i')),
    },
  ],

  solution: [
    {
      title: '무엇이 개인정보인가',
      sql: ['SELECT * FROM members LIMIT 5;'],
      text: '이름 · 이메일은 사람을 알아볼 수 있는 정보. 분석엔 등급 · 가입일 · 메일 도메인 정도면 충분해요.',
    },
    {
      title: '가린 뷰 만들기',
      sql: [
        `CREATE VIEW ${VIEW} AS SELECT id, grade, joined_at, '***@' || split_part(email, '@', 2) AS email FROM members;`,
        `SELECT * FROM ${VIEW} LIMIT 5;`,
      ],
      text: '뷰는 데이터를 복사하지 않고 "이렇게 보여 줘" 라는 SELECT 를 저장해요. members 가 바뀌면 뷰도 따라 바뀌어요.',
    },
    {
      title: '분석팀처럼 써 보기',
      sql: [`SELECT grade, count(*) FROM ${VIEW} GROUP BY grade;`],
      text: '분석에 필요한 숫자는 그대로 나와요. 실제 운영에선 분석팀 계정에 원본 테이블 권한은 주지 않고 이 뷰만 GRANT 해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '분석팀이 "회원 테이블 통째로 엑셀로 주세요" 래요. 이름 · 이메일이 다 들어 있는데… 개인정보 사고 나면 회사가 문 닫아요. 필요한 것만 보이는 뷰를 만들어서 그걸 주죠.',
        prompt: 'a-pii',
      },
      {
        from: 'devil',
        text: '분석팀이 실제로 쓰는 건 등급 · 가입일 · 메일 도메인이다. 이름은 필요 없고, 메일은 앞부분 가려. 뷰 이름은 members_for_analytics.',
      },
    ],
    steps: {
      view: [{ from: 'angel', text: '뷰가 생겼어요! 이제 이름이 빠지고 이메일이 가려졌는지 봐요.' }],
      mask: [{ from: 'devil', text: '됐다. 분석팀처럼 한번 써 봐. 숫자가 그대로 나오는지.' }],
    },
    complete: [
      { from: 'angel', text: '분석팀이 "이거면 충분해요" 래요! 필요한 만큼만 주는 것, 그게 데이터 보안의 기본이에요.' },
      { from: 'devil', text: '분석팀 계정엔 이 뷰만 권한 줬다. 원본은 못 본다.' },
    ],
    prompts: {
      'a-pii': [
        {
          text: '필요한 열만, 가려서 주는 게 맞겠어요.',
          effects: { angel: 5 },
          reactions: [{ from: 'angel', text: '네! 그게 "최소한만" 원칙이에요.' }],
        },
        {
          text: '사내 팀인데 그냥 줘도 되지 않을까요?',
          effects: { angel: -3, devil: -2 },
          reactions: [
            { from: 'angel', text: '사내라도 엑셀 파일은 메일로, 메신저로 흘러 다녀요. 한 번 나가면 못 돌려요.' },
          ],
        },
      ],
    },
  },
}
