import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'
import { EDU_PY_DIR } from './python'

/**
 * 기초 교육 · Python 2 (미들, before `chatbot-llm-fallback`): the Python app's notebook. Run a
 * cell and see the variable panel, a list and a dict, read a CSV, wrap it in a function saved as
 * a .py file, and run that file from the terminal. Only ~/edu-python/visits.csv and the player's
 * own visits_report.py are used; the first Python training's files are left alone.
 */
export const VISITS_CSV = `${EDU_PY_DIR}/visits.csv`
export const REPORT_PY = `${EDU_PY_DIR}/visits_report.py`

/** date, page, visits: three days of three pages of the commute app. */
export const VISITS: [string, string, number][] = [
  ['12-01', 'home', 120],
  ['12-01', 'map', 45],
  ['12-01', 'ranking', 30],
  ['12-02', 'home', 95],
  ['12-02', 'map', 60],
  ['12-02', 'ranking', 25],
  ['12-03', 'home', 143],
  ['12-03', 'map', 52],
  ['12-03', 'ranking', 41],
]

export const VISITS_TEXT = ['date,page,visits', ...VISITS.map((r) => r.join(','))].join('\n') + '\n'

/** Visits per page, in the order the pages first appear. */
export function pageTotals(): Map<string, number> {
  const totals = new Map<string, number>()
  for (const [, page, n] of VISITS) totals.set(page, (totals.get(page) ?? 0) + n)
  return totals
}

/** What summing without int() prints for home: the numbers glued together as text. */
export const GLUED = VISITS.filter((r) => r[1] === 'home')
  .map((r) => r[2])
  .join('')

/** The script the solution writes, one `echo` line each (the game shell has no heredoc). */
export const REPORT_LINES = [
  'import csv',
  '',
  'def page_totals(path):',
  '    totals = {}',
  '    for row in csv.DictReader(open(path, encoding="utf-8")):',
  '        totals[row["page"]] = totals.get(row["page"], 0) + int(row["visits"])',
  '    return totals',
  '',
  'print(page_totals("visits.csv"))',
]

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_PY_DIR)
  await disk.writeText(VISITS_CSV, VISITS_TEXT)
  // A fresh start: a report from an earlier try does not count.
  if (await disk.exists(REPORT_PY)) await disk.pfs.unlink(REPORT_PY)
}

/** Code run in the Python app (notebook cell, python3 tab) or as `python3 -c` in the terminal. */
function ranPython(ws: Workspace, pattern: RegExp): boolean {
  return (ws.commandLog ?? []).some(
    (c) =>
      (c.kind === 'python' && pattern.test(c.input)) ||
      (c.kind === 'shell' && /\bpython3?\s+-c\b/.test(c.input) && pattern.test(c.input)),
  )
}

const MADE_LIST = /\b[A-Za-z_]\w*\s*=\s*\[/
const MADE_DICT = /\{\s*["'][^"']*["']\s*:|\b\w+\[\s*["'][^"']*["']\s*\]\s*\+?=|\bdict\s*\(/
const NAMED_CSV = /visits\.csv/
const OPENED = /\bopen\s*\(|\bcsv\.|\bread_text\s*\(/

/** The page totals are in what a run printed (`home 358`, `'home': 358`, …). */
export function totalsIn(output: string): boolean {
  return [...pageTotals()].every(([page, n]) => new RegExp(`${page}\\D{0,8}${n}(?!\\d)`).test(output))
}

const reportRuns = (ws: Workspace) => ws.pythonRuns.filter((r) => r.script === REPORT_PY)

async function saved(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(REPORT_PY).catch(() => null)
  return typeof text === 'string' && /^\s*def\s+\w+\s*\(/m.test(text) && NAMED_CSV.test(text)
}

export const pythonNotebookTraining: MissionDef = {
  id: 'edu-python-notebook',
  title: '기초 교육: 파이썬 노트북과 자료 다루기',
  summary:
    'Python 앱 노트북에서 셀을 실행해 변수 패널을 보고, 리스트 · 딕셔너리로 세고, ~/edu-python/visits.csv 를 읽어 페이지별 방문 수를 함수로 묶어 visits_report.py 로 저장하고, 터미널에서 실행한다.',
  rank: '미들',
  skill: 'Python',
  service: '기초 교육',
  from: 'angel',
  chapter: 'python-traceback',
  names: ['~/edu-python/visits.csv', '~/edu-python/visits_report.py'],
  parSeconds: 300,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'list',
      label: '셀 실행하고 변수 패널 보기 (리스트)',
      hint: 'Python 앱 노트북 셀에 `visits = [120, 95, 143]` 과 `sum(visits)` 를 쓰고 Shift+Enter. Out 에 합계가, 오른쪽 변수 패널에 `visits` (list, 3) 가 보여요. 터미널에서는 `python3 -c "visits = [120, 95, 143]; print(sum(visits))"`.',
      gui: `바탕화면 **Python** 앱 → \`노트북\` 탭 → 셀에 \`visits = [120, 95, 143]\` 과 \`sum(visits)\` → Shift+Enter (또는 셀의 \`실행\`). 오른쪽 변수 패널에 visits (list) 가 생겨요.`,
      check: async (ws) => ranPython(ws, MADE_LIST),
    },
    {
      id: 'dict',
      label: '딕셔너리로 페이지마다 세기',
      hint: '새 셀에 `totals = {"home": 0, "map": 0}` → `totals["home"] += 120` → `totals`. 딕셔너리는 이름 (키) 으로 값을 찾아요. 변수 패널에 dict 로 보여요. 없는 키는 `totals.get("ranking", 0)` 처럼 기본값으로 읽어요.',
      gui: `노트북 새 셀에 \`totals = {"home": 0, "map": 0}\` · \`totals["home"] += 120\` · \`totals\` → Shift+Enter. 변수 패널에 dict 로 보여요.`,
      check: async (ws) => ranPython(ws, MADE_DICT),
    },
    {
      id: 'read',
      label: '~/edu-python/visits.csv 읽기',
      hint: '`import csv` → `rows = list(csv.DictReader(open("/home/intern/edu-python/visits.csv", encoding="utf-8")))` → `rows[0]`. 한 줄이 딕셔너리 하나예요. `rows[0]["visits"]` 는 숫자가 아니라 글자 `\'120\'` 라서 더하려면 `int(…)` 로 바꿔요.',
      gui: `노트북 새 셀에 위 \`import csv\` 줄들을 쓰고 Shift+Enter. 변수 패널에서 rows 를 볼 수 있어요.`,
      check: async (ws) => ranPython(ws, NAMED_CSV) && ranPython(ws, OPENED),
    },
    {
      id: 'save',
      label: '함수로 묶어 ~/edu-python/visits_report.py 로 저장',
      hint: '한 셀에 `def page_totals(path):` 를 만들어요 (줄마다 `totals[row["page"]] = totals.get(row["page"], 0) + int(row["visits"])`, 끝에 `return totals`). 마지막 셀은 `print(page_totals("visits.csv"))`. 위 파일 칸에 `~/edu-python/visits_report.py` 를 쓰고 저장. 편집기로 `code ~/edu-python/visits_report.py` 해서 써도 돼요.',
      gui: `노트북 셀에 함수와 마지막 print 줄만 남기고, 위 파일 칸에 \`~/edu-python/visits_report.py\` → \`.py 로 저장\`.`,
      check: saved,
    },
    {
      id: 'run',
      label: '터미널에서 python3 visits_report.py 로 실행',
      hint: '`cd ~/edu-python` → `python3 visits_report.py`. 페이지마다 합계가 나오면 끝이에요 (home 358). 노트북은 실험하는 곳, 매일 돌릴 일은 .py 파일로 터미널 (나중엔 배치) 에서 돌려요.',
      gui: `저장한 파일을 고치지 않은 채 파일 칸 \`~/edu-python/visits_report.py\` → \`열기\` → \`모두 실행\` 하면 그 폴더에서 \`python3 visits_report.py\` 한 것과 같아요.`,
      check: async (ws) => reportRuns(ws).some((r) => r.exitCode === 0 && totalsIn(r.output ?? '')),
      async stuck(ws) {
        const last = reportRuns(ws).at(-1)
        if (!last) return null
        const out = last.output ?? ''
        if (/FileNotFoundError/.test(out))
          return '"visits.csv" 처럼 폴더 없이 쓴 파일 이름은 **지금 있는 폴더** 에서 찾아요. `cd ~/edu-python` 하고 다시 `python3 visits_report.py` 해요.'
        if (/TypeError/.test(out) && /\bstr\b/.test(out))
          return 'CSV 에서 읽은 값은 모두 글자 (str) 예요. 숫자와 더하려면 `int(row["visits"])` 로 바꿔요.'
        if (out.includes(GLUED))
          return `home 이 ${GLUED} 처럼 숫자가 이어 붙었어요. 글자끼리 더하면 붙어 버려요. \`int(row["visits"])\` 로 숫자로 바꿔서 더해요.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '셀 실행 · 리스트',
      commands: ['python3 -c "visits = [120, 95, 143]; print(sum(visits), len(visits))"'],
      text: 'Python 앱 노트북에서는 셀에 쓰고 Shift+Enter. 셀의 마지막 줄 값은 Out 에 보이고, 만든 변수는 오른쪽 변수 패널에 남아요. 다음 셀에서 그대로 써요 (같은 커널).',
    },
    {
      title: '딕셔너리',
      commands: ["python3 -c \"totals = {'home': 0}; totals['home'] += 120; print(totals.get('map', 0), totals)\""],
      text: '[ ] 는 순서로 (0, 1, 2…), { } 는 이름으로 찾아요. get(키, 기본값) 은 없는 키도 에러 없이 읽어요.',
    },
    {
      title: 'CSV 읽기',
      commands: [
        "python3 -c \"import csv; rows = list(csv.DictReader(open('/home/intern/edu-python/visits.csv', encoding='utf-8'))); print(len(rows), rows[0])\"",
      ],
      text: "DictReader 는 첫 줄을 이름 (date, page, visits) 으로 써서 한 줄을 딕셔너리로 줘요. 값은 모두 글자 ('120') 예요.",
    },
    {
      title: '함수로 묶어 저장',
      commands: [
        'cd ~/edu-python',
        ...REPORT_LINES.map((l, i) =>
          l ? `echo '${l}' ${i ? '>>' : '>'} visits_report.py` : 'echo >> visits_report.py',
        ),
        'cat visits_report.py',
      ],
      text: '노트북에서는 셀들을 위 파일 칸에 이름을 쓰고 저장해요 (`# %%` 로 셀이 나뉜 .py). 편집기 (`code visits_report.py`) 로 써도 같아요.',
    },
    {
      title: '터미널에서 실행',
      commands: ['python3 visits_report.py'],
      text: "{'home': 358, 'map': 157, 'ranking': 96}. int() 를 빼면 home 이 '12095143' 처럼 글자가 이어 붙어요.",
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '챗봇 일을 맡기 전에 파이썬 2부 교육이에요! 이번에도 {{haneul}} 님이 해 줄 거예요.' },
      {
        from: 'haneul',
        text: '오! 이번엔 노트북이에요! 바탕화면 Python 앱을 열고 셀에 `visits = [120, 95, 143]` 하고 Shift+Enter 해 봐요. 오른쪽 변수 패널도 봐요!',
      },
    ],
    steps: {
      list: [
        {
          from: 'haneul',
          text: '오, 변수가 패널에 남았죠? 이번엔 이름으로 세는 딕셔너리! `totals = {"home": 0}` → `totals["home"] += 120`.',
        },
      ],
      dict: [
        {
          from: 'haneul',
          text: '진짜 자료를 읽어 봐요! `~/edu-python/visits.csv` 를 `csv.DictReader` 로요. 값이 글자로 들어오는 것도 봐 두세요!',
        },
      ],
      read: [
        {
          from: 'haneul',
          text: '오! 이제 `def page_totals(path):` 로 묶어서 파일 칸에 `~/edu-python/visits_report.py` 를 쓰고 저장해요.',
        },
      ],
      save: [{ from: 'haneul', text: '마지막! 터미널에서 `cd ~/edu-python` → `python3 visits_report.py`.' }],
    },
    complete: [
      {
        from: 'haneul',
        text: '오! 노트북 교육 끝! 셀로 실험 · 변수 패널 · 리스트와 딕셔너리 · CSV · 함수로 묶어 .py. 챗봇 코드도 이렇게 노트북에서 먼저 해 봐요.',
      },
    ],
  },
}
