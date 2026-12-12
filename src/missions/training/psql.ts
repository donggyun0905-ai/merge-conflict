import type { Disk } from '../../terminal/fs'
import { HOME } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · psql (docs/GAPS_PLAN.md G-7b, 주니어, the morning of the index job), taught by 윤성호:
 * the same company DB from the terminal. Open psql, list the tables, describe commute_reports
 * (columns and its one index), read one member sideways with \x, leave, then save a count to a
 * file with `psql -At -c`. Judged by the command log (lines in psql are logged as `[psql] …`) and
 * the file.
 */
export const PSQL_DIR = `${HOME}/edu-psql`
export const COUNT_FILE = `${PSQL_DIR}/reports.txt`

async function prepare(disk: Disk) {
  await disk.mkdirp(PSQL_DIR)
}

const inPsql = async (ws: Workspace, pattern: RegExp) => ranCommand(ws, ['shell'], pattern)

/** `\x` was turned on, and after it a member was looked up. */
function expandedLookup(ws: Workspace): boolean {
  const log = ws.commandLog ?? []
  const on = log.findIndex((c) => c.kind === 'shell' && /^\[psql\] \\x(\s+on)?\s*$/.test(c.input))
  return (
    on >= 0 && log.slice(on + 1).some((c) => c.kind === 'sql' && /\bfrom\s+members\b[\s\S]*\bwhere\b/i.test(c.input))
  )
}

async function savedCount(ws: Workspace): Promise<boolean> {
  if (!(await ws.disk.exists(COUNT_FILE))) return false
  try {
    const [row] = await ws.db.query<{ n: number }>('SELECT count(*)::int AS n FROM commute_reports')
    return (await ws.disk.readText(COUNT_FILE)).trim() === String(row?.n)
  } catch {
    return false
  }
}

export const psqlTraining: MissionDef = {
  id: 'edu-psql-basics',
  title: '기초 교육: 터미널에서 DB 보기 (psql)',
  summary:
    '터미널에서 psql 로 회사 DB 에 붙어 표 목록 (\\dt) 과 commute_reports 의 구조 (\\d) 를 보고, \\x 로 회원 한 명을 세로로 읽고 나온 뒤, psql -At -c 로 제보 수를 파일에 저장한다.',
  rank: '주니어',
  skill: 'SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'sql-psql',
  names: ['commute_reports', COUNT_FILE],
  parSeconds: 240,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'connect',
      label: 'psql 로 회사 DB 에 붙기',
      hint: '`psql`. 프롬프트가 `postgres=#` 로 바뀌면 DB 안이에요. 여기서는 셸 명령 대신 SQL 과 `\\` 명령을 써요.',
      gui: '**터미널** 앱에서 `psql`. psql 은 터미널 도구라 앱 버튼은 없어요 (같은 DB 는 DB 클라이언트 앱에서도 보여요).',
      check: (ws) => inPsql(ws, /^\[psql\] |^psql(\s+(-h|-d|-U)\s+\S+)*(\s+postgres)?\s*$/),
    },
    {
      id: 'tables',
      label: '표 목록 보기 (\\dt)',
      hint: '`\\dt`. `;` 는 붙이지 않아요. `\\` 로 시작하는 줄은 psql 이 직접 처리해요.',
      gui: '터미널 앱 (`postgres=#` 안) 에서 `\\dt`. DB 클라이언트 왼쪽 표 목록과 같아요.',
      check: (ws) => inPsql(ws, /^\[psql\] \\dt\+?(\s|$)/),
    },
    {
      id: 'describe',
      label: 'commute_reports 의 열과 인덱스 보기 (\\d)',
      hint: '`\\d commute_reports`. 열 · 타입 · not null 아래에 `Indexes:` 가 나와요. 지금은 기본 키 하나뿐이에요.',
      gui: '터미널 앱 (`postgres=#` 안) 에서 `\\d commute_reports`.',
      check: (ws) => inPsql(ws, /^\[psql\] \\d\+?\s+(public\.)?commute_reports\s*$/),
    },
    {
      id: 'expanded',
      label: '\\x 를 켜고 10번 회원을 세로로 보기',
      hint: '`\\x` 다음 `SELECT * FROM members WHERE id = 10;`. 끝의 `;` 를 빠뜨리면 프롬프트가 `postgres-#` 로 바뀌고 기다려요 (그때는 `;` 만 치면 돼요).',
      gui: '터미널 앱 (`postgres=#` 안) 에서 `\\x` → `SELECT * FROM members WHERE id = 10;`.',
      check: async (ws) => expandedLookup(ws),
    },
    {
      id: 'quit',
      label: 'psql 에서 나오기 (\\q)',
      hint: '`\\q` (또는 `quit`). 프롬프트가 내 PC 로 돌아왔는지 봐요.',
      gui: '터미널 앱에서 `\\q`.',
      check: (ws) => inPsql(ws, /^\[psql\] (\\q|quit|exit)\b/),
    },
    {
      id: 'oneliner',
      label: `제보 수를 숫자만 ${COUNT_FILE.replace(HOME, '~')} 에 저장하기 (psql -At -c)`,
      hint: "`psql -At -c 'SELECT count(*) FROM commute_reports' > ~/edu-psql/reports.txt`. `-A` 는 칸 맞춤 없이, `-t` 는 머리줄과 (1 row) 없이 값만. 스크립트에서 DB 값을 쓸 때 이렇게 해요.",
      gui: "터미널 앱 (내 PC) 에서 `psql -At -c 'SELECT count(*) FROM commute_reports' > ~/edu-psql/reports.txt`, 그다음 `cat ~/edu-psql/reports.txt`.",
      check: savedCount,
      stuck: async (ws) => {
        if (!(await ws.disk.exists(COUNT_FILE))) return null
        const text = (await ws.disk.readText(COUNT_FILE)).trim()
        if (/count|row|-{3}/.test(text))
          return '파일에 머리줄이나 (1 row) 까지 들어갔어요. `-At` 를 붙이면 숫자만 남아요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '붙어서 둘러보기',
      commands: ['psql', '\\dt', '\\d commute_reports'],
      text: '`\\dt` 는 표 목록, `\\d 표` 는 열 · 타입 · 인덱스 · 외래키. 처음 보는 DB 에서는 늘 이 둘부터 친다.',
    },
    {
      title: '세로로 보기',
      commands: ['\\x', 'SELECT * FROM members WHERE id = 10;', '\\q'],
      text: '열이 많은 한 줄은 `\\x` 로 세로로 보면 읽기 쉽다. 다시 치면 꺼진다. SQL 은 `;` 로 끝나야 실행된다.',
    },
    {
      title: '한 줄로 실행하기',
      commands: [
        "psql -At -c 'SELECT count(*) FROM commute_reports' > ~/edu-psql/reports.txt",
        'cat ~/edu-psql/reports.txt',
      ],
      text: '`-c` 는 한 번 실행하고 끝낸다. `-A` (맞춤 없이) · `-t` (값만) 를 붙이면 결과를 파일이나 다른 명령에 그대로 넘길 수 있다. 파일 하나를 통째로 돌릴 때는 `psql -f 파일.sql`.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: 'DB 는 터미널에서도 볼 수 있어요. 서버 작업할 때는 다들 psql 을 써요. {{sungho}} 님이 알려 줄 거예요!',
      },
      {
        from: 'sungho',
        text: '오늘 제보 표에 인덱스 작업이 있어요. 그 전에 psql 로 표 구조부터 같이 봐요. 앱 없이도 DB 를 볼 수 있어야 해요.',
      },
    ],
    steps: {
      tables: [
        { from: 'sungho', text: '`\\` 로 시작하는 건 psql 명령이라 ; 가 필요 없어요. SQL 은 꼭 ; 로 끝내고요.' },
      ],
      describe: [{ from: 'sungho', text: 'Indexes 에 pkey 하나뿐이죠. 역 이름으로 거르는 쿼리가 느린 이유예요.' }],
      quit: [{ from: 'sungho', text: '마지막으로, 스크립트에서 쓰는 방법 하나만요. 값만 뽑아서 파일로.' }],
    },
    complete: [
      {
        from: 'sungho',
        text: '\\dt, \\d, \\x, -c. 이 네 개면 서버에서 DB 볼 일은 다 돼요. 이제 인덱스 작업 하러 가요.',
      },
    ],
  },
}
