import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Python (미들, before `daily-stats-batch-crash`): the version, running a file,
 * reading a traceback from the bottom (which error, which line), fixing that line and running
 * the test that comes with it. Everything is in ~/edu-python.
 */
export const EDU_PY_DIR = `${HOME}/edu-python`
export const HELLO_PY = `${EDU_PY_DIR}/hello.py`
export const AVERAGE_PY = `${EDU_PY_DIR}/average.py`
export const AVERAGE_TEST = `${EDU_PY_DIR}/test_average.py`

const HELLO_SRC = `"""첫 파이썬 파일. 실행: python3 hello.py"""
name = "인턴"
steps = ["Git", "SQL", "Linux"]

print(f"안녕하세요, {name}!")
for i, step in enumerate(steps, start=1):
    print(f"{i}. {step} 교육 끝")
print(f"모두 {len(steps)}개")
`

const BROKEN = `    return sum(values) / len(values)`
const FIXED = `    if not values:
        return 0
    return sum(values) / len(values)`

export const AVERAGE_SRC = `"""하루 미세먼지 평균. 실행: python3 average.py"""


def average(values):
    """값들의 평균. 값이 하나도 없는 날은 0."""
${BROKEN}


if __name__ == "__main__":
    print("강남:", average([30, 42, 51]))
    print("점검일:", average([]))  # 측정소 점검으로 값이 없는 날
`

export const AVERAGE_TEST_SRC = `"""average.py 테스트. 실행: python3 test_average.py (테스트는 고치지 마세요)"""
from average import average

assert average([30, 42, 51]) == 41, "평균이 틀려요"
assert average([10]) == 10, "값이 하나면 그 값이에요"
assert average([]) == 0, "값이 없는 날은 0 이어야 해요"
print("OK — 테스트 3개 통과")
`

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_PY_DIR)
  await disk.writeText(HELLO_PY, HELLO_SRC)
  await disk.writeText(AVERAGE_PY, AVERAGE_SRC)
  await disk.writeText(AVERAGE_TEST, AVERAGE_TEST_SRC)
}

const ran = (ws: Workspace, script: string, ok: boolean) =>
  ws.pythonRuns.some((r) => r.script === script && (r.exitCode === 0) === ok)

async function testPassed(ws: Workspace): Promise<boolean> {
  const unchanged = (await ws.disk.readText(AVERAGE_TEST).catch(() => '')) === AVERAGE_TEST_SRC
  return unchanged && ran(ws, AVERAGE_TEST, true)
}

export const pythonTraining: MissionDef = {
  id: 'edu-python-basics',
  title: '기초 교육: 파이썬 실행하고 에러 읽기',
  summary:
    '~/edu-python 에서 파이썬 버전을 보고, 파일을 실행하고, 에러 (traceback) 를 아래에서부터 읽어 그 줄을 고치고, 테스트를 통과시킨다.',
  rank: '미들',
  skill: 'Python',
  service: '기초 교육',
  from: 'angel',
  chapter: 'python-traceback',
  names: ['~/edu-python/hello.py', '~/edu-python/average.py', '~/edu-python/test_average.py'],
  parSeconds: 360,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'version',
      label: '설치 확인 (python3 --version)',
      hint: '`python3 --version` 이 Python 3.x 를 답하면 설치된 거예요. 회사 배치와 도구는 모두 python3 로 돌아요.',
      gui: `바탕화면 **Python** 앱 → \`노트북\` 탭 위 \`커널 정보 (버전)\`. 노트북이 쓰는 Python 버전이 나와요 (\`python3\` 탭에 \`import sys; sys.version\` 과 같아요).`,
      check: async (ws) =>
        ranCommand(ws, ['shell'], /\bpython3?\s+(--version|-V)\b/) ||
        ranCommand(ws, ['python'], /\bsys\.version\b|\bpython_version\s*\(/),
    },
    {
      id: 'hello',
      label: 'hello.py 실행하기',
      hint: '`cd ~/edu-python` → `cat hello.py` 로 읽고 `python3 hello.py` 로 실행해요. 위에서 아래로 한 줄씩 실행돼요.',
      gui: `Python 앱 → \`노트북\` 탭 → 파일 칸에 \`~/edu-python/hello.py\` → \`열기\` → \`모두 실행\`. 고치지 않고 모두 실행하면 그 파일을 실행한 것과 같아요.`,
      check: async (ws) => ran(ws, HELLO_PY, true),
    },
    {
      id: 'crash',
      label: 'average.py 를 실행해 에러 보기',
      hint: '`python3 average.py`. 빨간 Traceback 은 **맨 아래부터** 읽어요: 마지막 줄이 에러 종류와 이유, 그 위의 `File "…", line N` 이 터진 줄이에요.',
      gui: `노트북 파일 칸에 \`~/edu-python/average.py\` → \`열기\` → \`모두 실행\`. Traceback 이 셀 아래에 나와요.`,
      check: async (ws) => ran(ws, AVERAGE_PY, false),
    },
    {
      id: 'fix',
      label: '터진 줄을 고쳐 test_average.py 통과',
      hint: '`ZeroDivisionError: division by zero` 는 값이 없는 날 len(values) 가 0 이라서예요. `code average.py` 에서 return 앞에 `if not values:` → `return 0` 을 넣고 저장, `python3 test_average.py`.',
      gui: `average.py 를 연 셀에서 return 앞에 \`if not values:\` · \`return 0\` 을 넣고 \`.py 로 저장\` → 파일 칸에 \`~/edu-python/test_average.py\` → \`열기\` → \`모두 실행\`.`,
      check: testPassed,
    },
  ],

  solution: [
    {
      title: '설치 확인',
      commands: ['python3 --version'],
      text: 'python3 는 파이썬 3 실행기예요. `pip list` 로 설치된 라이브러리도 볼 수 있어요.',
    },
    {
      title: '파일 실행',
      commands: ['cd ~/edu-python', 'cat hello.py', 'python3 hello.py'],
      text: 'f"…{name}…" 은 중괄호 안의 값을 넣은 글자예요. for 는 목록을 하나씩 돌아요. 들여쓰기 (빈칸 4개) 가 블록이에요.',
    },
    {
      title: '에러 읽기',
      commands: ['python3 average.py'],
      text: '첫 줄 (강남: 41.0) 은 나오고 다음 줄에서 터져요. 맨 아래 ZeroDivisionError, 그 위 line 6 in average, 그 위 line 11 in <module>: 점검일 호출이 원인이에요.',
    },
    {
      title: '터진 줄 고치기',
      commands: ['cat average.py'],
      edit: { file: AVERAGE_PY, find: BROKEN, replace: FIXED },
      text: '빈 목록을 먼저 걸러요. 나눗셈 앞에서 0 을 돌려주면 len(values) 가 0 일 때 나누지 않아요.',
    },
    {
      title: '테스트',
      commands: ['python3 test_average.py', 'python3 average.py'],
      text: '테스트가 통과하면 average.py 도 끝까지 돌아요 (점검일: 0).',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '미들이 되면 파이썬 배치도 맡아요! 파이썬 교육은 {{haneul}} 님이 해 줄 거예요.' },
      {
        from: 'haneul',
        text: '오! 파이썬 교육이에요! 파일은 `~/edu-python` 에 있어요. `python3 --version` 부터 쳐 봐요.',
      },
    ],
    steps: {
      version: [{ from: 'haneul', text: '오, 좋아요! `cd ~/edu-python` 하고 `python3 hello.py` 를 실행해 봐요.' }],
      hello: [
        {
          from: 'haneul',
          text: '이번엔 일부러 터지는 파일이에요! `python3 average.py`. 에러가 나도 괜찮아요, 읽는 연습이에요.',
        },
      ],
      crash: [
        {
          from: 'haneul',
          text: '오! Traceback 은 맨 아래부터! ZeroDivisionError 가 난 줄을 `code average.py` 로 고치고 `python3 test_average.py` 를 돌려요.',
        },
      ],
    },
    complete: [
      {
        from: 'haneul',
        text: '오! 파이썬 교육 끝! 실행 · Traceback 은 아래부터 · 고치고 테스트. 내일 배치 장애도 이 순서예요.',
      },
    ],
  },
}
