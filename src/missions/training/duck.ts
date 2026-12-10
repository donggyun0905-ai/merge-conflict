import { readCsv } from '../dataQuality'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · DuckDB (주니어, before `orders-quality-check`): the version, a CSV read as a table
 * without loading it, SUMMARIZE, GROUP BY on the file, and COPY … TO to write the answer as a
 * new file. The practice file is small and made up; nothing else is read or written.
 */
export const EDU_DUCK_DIR = `${HOME}/edu-duck`
export const SALES = `${EDU_DUCK_DIR}/sales.csv`
export const BY_CITY = `${EDU_DUCK_DIR}/by_city.csv`

const CITIES = ['서울', '부산', '대전', '광주']

/** 24 sales: 서울 6, 부산 6, 대전 6, 광주 6, with different amounts. */
export function salesRows() {
  return Array.from({ length: 24 }, (_, i) => ({
    sale_id: 1 + i,
    city: CITIES[i % 4]!,
    amount: (1 + ((i * 7) % 13)) * 1000,
  }))
}

/** Total amount per city. */
export function cityTotals(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of salesRows()) out[r.city] = (out[r.city] ?? 0) + r.amount
  return out
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_DUCK_DIR)
  await disk.writeText(
    SALES,
    'sale_id,city,amount\n' +
      salesRows()
        .map((r) => `${r.sale_id},${r.city},${r.amount}`)
        .join('\n') +
      '\n',
  )
  if (await disk.exists(BY_CITY)) await disk.pfs.unlink(BY_CITY)
}

/** A query run with `duckdb -c` in the terminal, or in the 분석 SQL app. */
const ranDuck = (ws: Workspace, re: RegExp) => ranCommand(ws, ['duck'], re)

async function byCityOk(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(BY_CITY).catch(() => null)
  if (!text) return false
  const rows = readCsv(text)
  const want = cityTotals()
  const amountCol = rows[0] && Object.keys(rows[0]).find((c) => c !== 'city')
  if (!amountCol || rows.length !== Object.keys(want).length) return false
  return rows.every((r) => want[r.city!] === Number(r[amountCol]))
}

const Q = (sql: string) => `duckdb -c "${sql}"`
const GROUP = "SELECT city, sum(amount) AS total FROM 'sales.csv' GROUP BY city ORDER BY total DESC"

export const duckTraining: MissionDef = {
  id: 'edu-duckdb-basics',
  title: '기초 교육: DuckDB 로 파일 바로 세기',
  summary:
    '연습 파일 ~/edu-duck/sales.csv 를 DuckDB 로 불러오지 않고 바로 읽어, 도시별 합계를 내고 by_city.csv 로 저장한다.',
  rank: '주니어',
  skill: 'DuckDB',
  service: '기초 교육',
  from: 'angel',
  chapter: 'columnar-storage',
  names: ['~/edu-duck/sales.csv', '~/edu-duck/by_city.csv'],
  parSeconds: 300,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'version',
      label: '설치 확인 (duckdb --version)',
      hint: '`duckdb --version` 이 버전을 답하면 설치된 거예요. 터미널의 duckdb 는 `duckdb -c "SQL"` 로 한 번씩 실행해요.',
      gui: `바탕화면 **분석 SQL** 앱 노트북 셀에 \`SELECT version();\` → \`실행\`. 앱에서는 파일을 \`'~/edu-duck/sales.csv'\` 처럼 전체 경로로 써요.`,
      check: async (ws) =>
        ranCommand(ws, ['shell'], /\bduckdb\s+-{1,2}version\b/) || ranDuck(ws, /\bversion\s*\(\s*\)/i),
    },
    {
      id: 'peek',
      label: "CSV 파일을 표처럼 보기 (FROM 'sales.csv')",
      hint: `\`cd ~/edu-duck\` 다음 \`${Q("SELECT * FROM 'sales.csv' LIMIT 5")}\`. 파일 이름을 작은따옴표로 쓰면 DuckDB 가 그 파일을 표처럼 읽어요 (불러오기 없이).`,
      gui: `분석 SQL 노트북 셀에 \`SELECT * FROM '~/edu-duck/sales.csv' LIMIT 5;\` → \`실행\`.`,
      check: async (ws) => ranDuck(ws, /\bfrom\s+'(?:[^']*\/)?sales\.csv'/i),
    },
    {
      id: 'summarize',
      label: '열마다 요약 보기 (SUMMARIZE)',
      hint: `\`${Q("SUMMARIZE SELECT * FROM 'sales.csv'")}\` 는 열마다 최솟값 · 최댓값 · 빈 값 비율을 보여 줘요. 처음 받은 파일은 이것부터.`,
      gui: `분석 SQL 노트북 셀에 \`SUMMARIZE SELECT * FROM '~/edu-duck/sales.csv';\` → \`실행\`.`,
      check: async (ws) => ranDuck(ws, /\bsummarize\b/i),
    },
    {
      id: 'group',
      label: '도시별 합계 (GROUP BY)',
      hint: `\`${Q(GROUP)}\`. SQL 과 똑같아요. 표 이름 자리에 파일이 올 뿐이에요.`,
      gui: `분석 SQL 노트북 셀에 위 SQL 을 쓰되 파일은 \`'~/edu-duck/sales.csv'\` 로 → \`실행\`.`,
      check: async (ws) => ranDuck(ws, /\bgroup\s+by\s+city\b/i),
    },
    {
      id: 'copy',
      label: '결과를 ~/edu-duck/by_city.csv 로 저장 (COPY … TO)',
      hint: `\`${Q("COPY (SELECT city, sum(amount) AS total FROM 'sales.csv' GROUP BY city) TO 'by_city.csv'")}\` 그다음 \`cat by_city.csv\`.`,
      gui: `분석 SQL 노트북 셀에서 COPY 를 쓰되 두 파일 모두 전체 경로 (\`'~/edu-duck/sales.csv'\`, \`'~/edu-duck/by_city.csv'\`) 로 → \`실행\`.`,
      check: byCityOk,
    },
  ],

  solution: [
    {
      title: '설치 확인',
      commands: ['duckdb --version'],
      text: 'DuckDB 는 서버 없이 도는 분석용 DB 예요. 파일 하나 (또는 메모리) 가 곧 DB 예요.',
    },
    {
      title: '파일 들여다보기',
      commands: ['cd ~/edu-duck', Q("SELECT * FROM 'sales.csv' LIMIT 5"), Q("SUMMARIZE SELECT * FROM 'sales.csv'")],
      text: '열 이름과 종류 (숫자 · 글자) 는 DuckDB 가 파일을 보고 알아서 정해요.',
    },
    {
      title: '묶어 세기',
      commands: [Q(GROUP)],
      text: 'GROUP BY 는 같은 값끼리 묶고, sum · count 는 묶음마다 하나의 값을 내요.',
    },
    {
      title: '파일로 저장',
      commands: [
        Q("COPY (SELECT city, sum(amount) AS total FROM 'sales.csv' GROUP BY city) TO 'by_city.csv'"),
        'cat by_city.csv',
      ],
      text: 'COPY (쿼리) TO 파일. 확장자가 .csv 면 CSV, .parquet 이면 Parquet 로 써요. 원본 sales.csv 는 그대로예요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '데이터팀 일도 조금씩 와요! DuckDB 교육은 {{jiyoon}} 님이 해 줄 거예요.' },
      {
        from: 'jiyoon',
        text: '안녕하세요! 바로 시작해요. 연습 파일은 `~/edu-duck/sales.csv`. `duckdb --version` 부터!',
      },
    ],
    steps: {
      version: [
        {
          from: 'jiyoon',
          text: `좋아요! \`cd ~/edu-duck\` 하고 \`${Q("SELECT * FROM 'sales.csv' LIMIT 5")}\` 로 파일을 표처럼 봐요.`,
        },
      ],
      peek: [{ from: 'jiyoon', text: `바로바로! 요약: \`${Q("SUMMARIZE SELECT * FROM 'sales.csv'")}\`` }],
      summarize: [{ from: 'jiyoon', text: `아 그리고! 도시별 합계: \`${Q(GROUP)}\`` }],
      group: [
        {
          from: 'jiyoon',
          text: `마지막! 결과를 파일로: \`${Q("COPY (SELECT city, sum(amount) AS total FROM 'sales.csv' GROUP BY city) TO 'by_city.csv'")}\``,
        },
      ],
    },
    complete: [
      {
        from: 'jiyoon',
        text: "DuckDB 교육 끝! FROM '파일' · SUMMARIZE · GROUP BY · COPY TO. 큰 파일도 이렇게 불러오지 않고 바로 세요. 빠르죠?",
      },
    ],
  },
}
