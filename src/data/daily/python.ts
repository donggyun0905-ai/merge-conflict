import { readOr } from './types'
import type { DailyCtx, DailyProblem, DailyTemplate } from './types'

/**
 * Python problems: a small function with a bug and a test file that must pass. Passing means a
 * run of the (unchanged) test file that ended well, after this morning's problem was laid out.
 */
const TEST = 'test_solution.py'

function pythonProblem(p: Omit<DailyProblem, 'check' | 'solve'> & { find: string; replace: string }): DailyProblem {
  const test = p.files![TEST]!
  return {
    ...p,
    async check(c: DailyCtx) {
      if ((await readOr(c, TEST)) !== test) return false
      return c.ws.pythonRuns.some((run) => run.script === `${c.dir}/${TEST}` && run.exitCode === 0)
    },
    solve: [{ edit: { file: 'solution.py', find: p.find, replace: p.replace } }, { sh: `python3 ${TEST}` }],
  }
}

const header = (what: string) =>
  `"""${what} 테스트. 실행: python3 ${TEST} (테스트는 고치지 마세요)"""\nfrom solution import `

const fixSum: DailyTemplate = {
  id: 'py-fix-sum',
  stack: 'python',
  level: 1,
  title: '합계가 조금씩 모자라요',
  dir: 'fix-sum',
  make(r) {
    const xs = Array.from({ length: r.int(3, 6) }, () => r.int(1, 30) * 100)
    const bad = '    for i in range(1, len(prices)):'
    return pythonProblem({
      text: `solution.py 의 total() 이 합계를 조금 적게 돌려줘요. 고쳐서 ${TEST} 를 통과시켜 주세요.`,
      hint: 'range(1, n) 은 1 부터 시작해요. 리스트의 첫 칸은 0 번이에요. 고친 뒤 python3 로 테스트를 실행해요.',
      files: {
        'solution.py': `def total(prices):\n    """가격 목록의 합계."""\n    s = 0\n${bad}\n        s += prices[i]\n    return s\n`,
        [TEST]: `${header('total')}total\n\nassert total([]) == 0\nassert total([${xs.join(', ')}]) == ${xs.reduce((a, b) => a + b, 0)}, f'합계가 달라요: {total([${xs.join(', ')}])}'\nprint('OK')\n`,
      },
      find: bad,
      replace: '    for i in range(len(prices)):',
    })
  },
}

const averageEmpty: DailyTemplate = {
  id: 'py-average-empty',
  stack: 'python',
  level: 2,
  title: '빈 목록에서 터지는 평균',
  dir: 'average-empty',
  make(r) {
    const xs = Array.from({ length: r.int(3, 6) }, () => r.int(1, 9) * 10)
    const bad = '    return sum(xs) / len(xs)'
    return pythonProblem({
      text: `solution.py 의 average() 가 빈 목록이면 ZeroDivisionError 로 죽어요. 빈 목록이면 0 을 돌려주게 고치고 ${TEST} 를 통과시켜 주세요.`,
      hint: '함수 맨 앞에서 if not xs: return 0 처럼 빈 목록을 먼저 걸러요.',
      files: {
        'solution.py': `def average(xs):\n    """숫자 목록의 평균. 빈 목록이면 0."""\n${bad}\n`,
        [TEST]: `${header('average')}average\n\nassert average([${xs.join(', ')}]) == ${xs.reduce((a, b) => a + b, 0)} / ${xs.length}\nassert average([]) == 0, '빈 목록은 0 이어야 해요'\nprint('OK')\n`,
      },
      find: bad,
      replace: `    if not xs:\n        return 0\n${bad}`,
    })
  },
}

const countWords: DailyTemplate = {
  id: 'py-count-words',
  stack: 'python',
  level: 2,
  title: '대소문자 따로 세는 버그',
  dir: 'count-words',
  make(r) {
    const words = r.sample(['bus', 'subway', 'taxi', 'bike', 'walk', 'train'], 3)
    const parts: string[] = []
    const want: Record<string, number> = {}
    for (const w of words) {
      const n = r.int(1, 4)
      want[w] = n
      for (let i = 0; i < n; i++) parts.push(r.pick([w, w.toUpperCase(), w[0]!.toUpperCase() + w.slice(1)]))
    }
    const text = r.shuffle(parts).join(' ')
    const bad = '    for w in text.split():'
    const dict = `{${Object.entries(want)
      .map(([k, v]) => `'${k}': ${v}`)
      .join(', ')}}`
    return pythonProblem({
      text: `solution.py 의 count_words() 가 "Bus" 와 "bus" 를 다른 단어로 세요. 대소문자 구분 없이 소문자로 세게 고치고 ${TEST} 를 통과시켜 주세요.`,
      hint: '문자열의 .lower() 는 모두 소문자로 바꿔요. 나누기(split) 전에 바꾸면 돼요.',
      files: {
        'solution.py': `def count_words(text):\n    """단어별 개수 (대소문자 구분 없이, 소문자로)."""\n    counts = {}\n${bad}\n        counts[w] = counts.get(w, 0) + 1\n    return counts\n`,
        [TEST]: `${header('count_words')}count_words\n\ngot = count_words('${text}')\nassert got == ${dict}, f'결과가 달라요: {got}'\nprint('OK')\n`,
      },
      find: bad,
      replace: '    for w in text.lower().split():',
    })
  },
}

export const pythonTemplates = [fixSum, averageEmpty, countWords]
