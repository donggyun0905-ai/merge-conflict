import { rand } from '../../bank/kit'
import type { HardMission } from '../types'

/**
 * 사이드랩 스튜디오 (8-11): the side projects. Its README: a neural network evolved with a
 * genetic algorithm to land LunarLander, and a real-time 3D drone light show driven by a CSV of
 * formations (OpenGL), among others.
 */

// ── 유전 알고리즘: the best die out ──

const SELECT_BUG = `def select(population, k):
    """다음 세대로 갈 k 개: 적합도(fitness)가 높은 순."""
    return sorted(population, key=lambda x: x['fitness'])[:k]`
const SELECT_FIX = `def select(population, k):
    """다음 세대로 갈 k 개: 적합도(fitness)가 높은 순."""
    return sorted(population, key=lambda x: x['fitness'], reverse=True)[:k]`
const MUTATE_BUG = `def mutate(weights, rate, noise):
    """rate 확률로 가중치마다 noise 를 더하고, -1 ~ 1 로 자릅니다. noise(i) 는 i 번째 가중치의 흔들림."""
    out = []
    for i, w in enumerate(weights):
        if (i * 37 % 100) / 100 < rate:
            w = w + noise(i)
        out.append(w)
    return out`
const MUTATE_FIX = `def mutate(weights, rate, noise):
    """rate 확률로 가중치마다 noise 를 더하고, -1 ~ 1 로 자릅니다. noise(i) 는 i 번째 가중치의 흔들림."""
    out = []
    for i, w in enumerate(weights):
        if (i * 37 % 100) / 100 < rate:
            w = w + noise(i)
        out.append(max(-1.0, min(1.0, w)))
    return out`

const GA = `"""LunarLander 뉴로에볼루션: 세대마다 고르고 흔들어요."""


${SELECT_BUG}


${MUTATE_BUG}
`
const TEST_SELECT = `"""select 테스트. 실행: python3 test_select.py (테스트는 고치지 마세요)"""
from ga import select

pop = [{'id': 'a', 'fitness': -120}, {'id': 'b', 'fitness': 210}, {'id': 'c', 'fitness': 35}, {'id': 'd', 'fitness': 180}]
assert [x['id'] for x in select(pop, 2)] == ['b', 'd'], '착륙 점수가 높은 개체가 살아남아요'
print('test_select 통과')
`
const TEST_MUTATE = `"""mutate 테스트. 실행: python3 test_mutate.py (테스트는 고치지 마세요)"""
from ga import mutate

got = mutate([0.9, -0.95, 0.1], 1.0, lambda i: [0.5, -0.5, 0.2][i])
assert got == [1.0, -1.0, 0.30000000000000004], '-1 ~ 1 로 잘라요'
print('test_mutate 통과')
`
const r = rand(6606)
const POP = Array.from({ length: 8 }, (_, i) => ({ id: `g${i + 1}`, fitness: -200 + r.int(0, 480) }))
if (new Set(POP.map((p) => p.fitness)).size !== POP.length) throw new Error('사이드랩: 적합도가 겹쳐요')
const SURVIVORS = [...POP].sort((a, b) => b.fitness - a.fitness).slice(0, 3)
const RUN = `"""이번 세대에서 살아남는 3개체 id 를 한 줄에 하나씩."""
from ga import select

POPULATION = [
${POP.map((p) => `    {'id': '${p.id}', 'fitness': ${p.fitness}},`).join('\n')}
]
for x in select(POPULATION, 3):
    print(x['id'])
`

export const sideEvolve: HardMission = {
  id: 'co-side-evolve',
  company: 'side',
  title: '세대가 갈수록 착륙을 못 한다',
  rank: 'intern',
  stack: 'python',
  minMastery: 0,
  from: 'haneul',
  brief:
    '오… 사이드랩 스튜디오의 LunarLander 뉴로에볼루션이 세대가 갈수록 더 못 해요. ga.py 의 고르기(select)와 흔들기(mutate)가 틀렸어요. 테스트는 고치지 말고 ga.py 만 고친 뒤, 이번 세대 생존자(run.py)를 survivors.txt 로 남겨 주세요.',
  files: { 'ga.py': GA, 'test_select.py': TEST_SELECT, 'test_mutate.py': TEST_MUTATE, 'run.py': RUN },
  steps: [
    {
      label: 'test_select.py 통과 (적합도 높은 순)',
      check: [{ pythonPass: 'test_select.py' }],
      solve: [{ edit: { file: 'ga.py', find: SELECT_BUG, replace: SELECT_FIX } }, { sh: 'python3 test_select.py' }],
    },
    {
      label: 'test_mutate.py 통과 (-1 ~ 1 로 자르기)',
      check: [{ pythonPass: 'test_mutate.py' }],
      solve: [{ edit: { file: 'ga.py', find: MUTATE_BUG, replace: MUTATE_FIX } }, { sh: 'python3 test_mutate.py' }],
    },
    {
      label: 'run.py 결과를 survivors.txt 로',
      check: [{ file: 'survivors.txt', equals: SURVIVORS.map((p) => p.id).join('\n') + '\n' }],
      solve: [{ sh: 'python3 run.py > survivors.txt' }],
    },
  ],
  prize: 900_000,
  mastery: 6,
  badge: '진화 감독',
  done: '정렬 방향 하나로 가장 못 하는 개체만 살아남고 있었어요. 이제 세대마다 착륙이 나아질 거예요.',
}

// ── 드론 쇼: two drones in one place ──

const s = rand(6607)
interface Point {
  frame: number
  drone: number
  x: number
  y: number
  z: number
}
const points: Point[] = []
for (let frame = 1; frame <= 6; frame++)
  for (let drone = 1; drone <= 8; drone++)
    points.push({ frame, drone, x: drone * 2, y: frame * 3 + s.int(0, 2), z: 10 + s.int(0, 20) })
// Two collisions: a drone drawn onto another's spot.
const clash = (frame: number, a: number, b: number) => {
  const pa = points.find((p) => p.frame === frame && p.drone === a)!
  const pb = points.find((p) => p.frame === frame && p.drone === b)!
  Object.assign(pb, { x: pa.x, y: pa.y, z: pa.z })
}
clash(2, 3, 6)
clash(5, 1, 8)
// The finale: one drone climbs above the rest.
points.find((p) => p.frame === 6 && p.drone === 4)!.z = 40
const highest = [...points].sort((a, b) => b.z - a.z || a.frame - b.frame || a.drone - b.drone)[0]!
if (points.filter((p) => p.z === highest.z).length > 1) throw new Error('드론 쇼: 가장 높은 점이 둘이에요')
const CSV = 'frame,drone,x,y,z\n' + points.map((p) => `${p.frame},${p.drone},${p.x},${p.y},${p.z}`).join('\n') + '\n'
const DUCK = (sql: string, out: string) => ({ sh: `duckdb -csv -c "${sql}" > ${out}` })

export const sideDrones: HardMission = {
  id: 'co-side-drones',
  company: 'side',
  title: '드론 쇼 리허설에서 두 대가 부딪쳤다',
  rank: 'intern',
  stack: 'duck',
  minMastery: 0,
  from: 'jiyoon',
  brief:
    '빨리 설명할게요! 사이드랩 스튜디오 드론 라이트쇼는 formation.csv (frame · drone · x · y · z) 대로 날아요. 리허설에서 두 대가 부딪쳤어요. DuckDB 로 CSV 를 바로 읽어서, 같은 프레임에 같은 자리에 있는 드론을 찾아 주세요. 답은 answers/ 에 둬요.',
  files: { 'formation.csv': CSV, 'answers/README.md': '여기에 답 파일을 둬요.\n' },
  steps: [
    {
      label: '쇼에 나오는 드론 수 → answers/drones.txt',
      check: [{ answer: '8', file: 'answers/drones.txt' }],
      solve: [DUCK("SELECT count(DISTINCT drone) FROM 'formation.csv'", 'answers/drones.txt')],
    },
    {
      label: '부딪치는 프레임 → answers/clash.csv (머리줄 frame, 프레임 순)',
      check: [{ file: 'answers/clash.csv', equals: 'frame\n2\n5\n' }],
      solve: [
        DUCK(
          "SELECT frame FROM 'formation.csv' GROUP BY frame, x, y, z HAVING count(*) > 1 ORDER BY frame",
          'answers/clash.csv',
        ),
      ],
    },
    {
      label: '가장 높이(z) 올라가는 드론 번호 → answers/highest.txt',
      check: [{ answer: String(highest.drone), file: 'answers/highest.txt' }],
      solve: [DUCK("SELECT drone FROM 'formation.csv' ORDER BY z DESC LIMIT 1", 'answers/highest.txt')],
    },
  ],
  prize: 900_000,
  mastery: 6,
  badge: '드론 관제사',
  done: '프레임 2와 5였어요. CSV 를 그대로 SQL 로 읽으니 OpenGL 을 띄우기 전에 찾았어요.',
}
