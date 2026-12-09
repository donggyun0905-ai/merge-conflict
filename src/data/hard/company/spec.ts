import type { HardMission } from '../types'

/**
 * 스펙 오디세이 (8-11): a job-seeker's roadmap service. Its README: people type their skills any
 * way they like, and a hybrid matcher (aliases, edit distance) maps them to the job's skill list
 * before the gap analysis; exact matching alone got 40% right.
 */

// ── 별칭: names typed by people → the skill list ──

const SKILLS = ['Java', 'Spring Boot', 'MySQL', 'React', 'Docker', 'Git']
const ALIASES: [string, string][] = [
  ['java', 'Java'],
  ['자바', 'Java'],
  ['spring boot', 'Spring Boot'],
  ['mysql', 'MySQL'],
  ['react', 'React'],
  ['docker', 'Docker'],
  ['도커', 'Docker'],
  ['git', 'Git'],
]
/** Typed by people (user, what they typed): spaces, capitals and names the alias table lacks. */
const TYPED: [number, string][] = [
  [1, 'Java'],
  [1, ' MySQL '],
  [1, '스프링부트'],
  [2, '자바'],
  [2, 'ReactJS'],
  [2, 'git'],
  [3, 'react'],
  [3, '리액트'],
  [3, 'Docker'],
  [3, 'mysql'],
  [4, 'JAVA'],
  [4, 'Spring Boot'],
  [4, '깃'],
]
/** The four the table does not know yet (lower-cased), and what they mean. */
const MISSING: [string, string][] = [
  ['reactjs', 'React'],
  ['깃', 'Git'],
  ['리액트', 'React'],
  ['스프링부트', 'Spring Boot'],
]
const BACKEND = ['Java', 'Spring Boot', 'MySQL', 'Docker', 'Git']

const id = (name: string) => SKILLS.indexOf(name) + 1
const q = (v: string) => `'${v}'`
const SPEC_SQL = `CREATE TABLE hard_skills (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
INSERT INTO hard_skills VALUES ${SKILLS.map((n, i) => `(${i + 1}, ${q(n)})`).join(', ')};
CREATE TABLE hard_skill_alias (alias TEXT PRIMARY KEY, skill_id INTEGER NOT NULL);
INSERT INTO hard_skill_alias VALUES ${ALIASES.map(([a, n]) => `(${q(a)}, ${id(n)})`).join(', ')};
CREATE TABLE hard_typed (user_id INTEGER NOT NULL, raw TEXT NOT NULL);
INSERT INTO hard_typed VALUES ${TYPED.map(([u, raw]) => `(${u}, ${q(raw)})`).join(', ')};
CREATE TABLE hard_job_skills (job TEXT NOT NULL, skill_id INTEGER NOT NULL);
INSERT INTO hard_job_skills VALUES ${BACKEND.map((n) => `('backend', ${id(n)})`).join(', ')};`

const MATCH = `SELECT DISTINCT t.user_id, s.name AS skill FROM hard_typed t
  JOIN hard_skill_alias a ON a.alias = lower(trim(t.raw)) JOIN hard_skills s ON s.id = a.skill_id`
const GAP = `SELECT u.user_id, s.name AS skill FROM (SELECT DISTINCT user_id FROM hard_typed) u
  CROSS JOIN hard_job_skills j JOIN hard_skills s ON s.id = j.skill_id
  WHERE j.job = 'backend' AND s.name NOT IN (SELECT skill FROM hard_user_skills h WHERE h.user_id = u.user_id)`

export const specAlias: HardMission = {
  id: 'co-spec-alias',
  company: 'spec',
  title: '스킬 이름이 제각각이라 격차 분석이 틀린다',
  rank: 'intern',
  stack: 'sql',
  minMastery: 0,
  from: 'sungho',
  brief:
    '에휴… 스펙 오디세이 격차 분석이 "자바 할 줄 아는데 Java 가 부족하대요" 같은 문의를 받아요. 사람들이 적은 기술 이름(hard_typed.raw)은 앞뒤 공백을 지우고 소문자로 바꾼 뒤 별칭 표(hard_skill_alias.alias)로 기술(hard_skills)에 이어요. 별칭 표를 채우고, 사람별 기술 뷰와 백엔드 직무 격차 뷰를 만들어 주세요.',
  setup: [{ sql: SPEC_SQL }],
  steps: [
    {
      label: '별칭 표에 없어서 이어지지 않는 이름 4개를 알맞은 기술로 추가 (별칭은 소문자로)',
      check: [
        {
          sql: 'SELECT count(*) FROM hard_typed t LEFT JOIN hard_skill_alias a ON a.alias = lower(trim(t.raw)) WHERE a.alias IS NULL',
          rows: [['0']],
        },
        {
          sql: `SELECT a.alias, s.name FROM hard_skill_alias a JOIN hard_skills s ON s.id = a.skill_id WHERE a.alias IN (${MISSING.map(([a]) => q(a)).join(', ')}) ORDER BY a.alias`,
          rows: MISSING.map(([a, n]) => [a, n]),
        },
      ],
      solve: [
        {
          sql: `INSERT INTO hard_skill_alias VALUES ${MISSING.map(([a, n]) => `(${q(a)}, ${id(n)})`).join(', ')}`,
        },
      ],
    },
    {
      label: '사람별 기술 뷰 hard_user_skills(user_id, skill): 공백 · 대소문자를 맞춰 별칭으로 잇고, 겹치면 한 번만',
      check: [
        {
          sqlSame: {
            sql: 'SELECT * FROM hard_user_skills ORDER BY user_id, skill',
            expected: `${MATCH} ORDER BY user_id, skill`,
          },
        },
      ],
      solve: [{ sql: `CREATE VIEW hard_user_skills AS ${MATCH}` }],
    },
    {
      label: "백엔드(job = 'backend') 격차 뷰 hard_backend_gap(user_id, skill): 직무에 필요한데 그 사람에게 없는 기술",
      check: [
        {
          sqlSame: {
            sql: 'SELECT * FROM hard_backend_gap ORDER BY user_id, skill',
            expected: `${GAP} ORDER BY user_id, skill`,
          },
        },
      ],
      solve: [{ sql: `CREATE VIEW hard_backend_gap AS ${GAP}` }],
    },
  ],
  prize: 1_200_000,
  mastery: 7,
  badge: '별칭 사전 편집자',
  done: '정확히 같은 글자만 찾으면 40점이었어요. 별칭 몇 줄로 사람이 쓰는 말을 기술 목록에 이었어요.',
}

// ── 편집 거리: typos ──

const NORM_BUG = `def normalize(name):
    """앞뒤 공백을 지우고 소문자로, 가운데 공백 · 점 · 하이픈은 없애요. ' Node.js ' -> 'nodejs'"""
    return name.lower()`
const NORM_FIX = `def normalize(name):
    """앞뒤 공백을 지우고 소문자로, 가운데 공백 · 점 · 하이픈은 없애요. ' Node.js ' -> 'nodejs'"""
    return name.strip().lower().replace(' ', '').replace('.', '').replace('-', '')`

const DIST = `def distance(a, b):
    """편집 거리 (레벤슈타인): 한 글자 넣기 · 빼기 · 바꾸기를 몇 번 하면 같아지나."""
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]
`
const BEST_BUG = `def best_match(raw, skills, limit=2):
    """가장 가까운 기술 이름. 거리가 limit 를 넘으면 None (엉뚱한 연결은 0건이어야 해요)."""
    key = normalize(raw)
    best = max(skills, key=lambda s: distance(key, normalize(s)))
    return best`
const BEST_FIX = `def best_match(raw, skills, limit=2):
    """가장 가까운 기술 이름. 거리가 limit 를 넘으면 None (엉뚱한 연결은 0건이어야 해요)."""
    key = normalize(raw)
    best = min(skills, key=lambda s: distance(key, normalize(s)))
    return best if distance(key, normalize(best)) <= limit else None`

const MATCHER = `"""스펙 오디세이 기술 이름 매칭 (편집 거리)."""

${NORM_BUG}


${DIST}

${BEST_BUG}
`
const TEST_NORM = `"""normalize 테스트. 실행: python3 test_normalize.py (테스트는 고치지 마세요)"""
from matcher import normalize

assert normalize(' Node.js ') == 'nodejs', '앞뒤 공백, 점'
assert normalize('Spring Boot') == 'springboot', '가운데 공백'
assert normalize('Scikit-Learn') == 'scikitlearn', '하이픈'
print('test_normalize 통과')
`
const TEST_BEST = `"""best_match 테스트. 실행: python3 test_best.py (테스트는 고치지 마세요)"""
from matcher import best_match

SKILLS = ['Java', 'JavaScript', 'Spring Boot', 'Kubernetes', 'PostgreSQL']
assert best_match('Jvaa', SKILLS) == 'Java', '가장 가까운 것'
assert best_match('Kubernets', SKILLS) == 'Kubernetes'
assert best_match('Sprng boot', SKILLS) == 'Spring Boot', '공백 · 대소문자는 normalize 로'
assert best_match('Photoshop', SKILLS) is None, '너무 멀면 None'
print('test_best 통과')
`
const TYPOS = ['Jvaa', 'Kubernets', 'postgre sql', 'Sprng boot', 'Photoshop', 'javascrpt', 'Excel']
const SKILL_LIST = ['Java', 'JavaScript', 'Spring Boot', 'Kubernetes', 'PostgreSQL']
const RUN = `"""typed.txt 의 이름을 기술 목록에 이어 raw,skill CSV 로 (못 이으면 skill 은 비워요)."""
from matcher import best_match

SKILLS = ${JSON.stringify(SKILL_LIST).replace(/","/g, '", "')}
print('raw,skill')
for line in open('typed.txt', encoding='utf-8'):
    raw = line.strip()
    if raw:
        print(f"{raw},{best_match(raw, SKILLS) or ''}")
`

/** What run.py prints once fixed (worked out the same way here). */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++)
      cur.push(Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)))
    prev = cur
  }
  return prev[b.length]!
}
const norm = (s: string) => s.trim().toLowerCase().replace(/[ .-]/g, '')
function best(raw: string): string {
  const key = norm(raw)
  let pick = SKILL_LIST[0]!
  for (const s of SKILL_LIST) if (distance(key, norm(s)) < distance(key, norm(pick))) pick = s
  return distance(key, norm(pick)) <= 2 ? pick : ''
}
const MATCHED = 'raw,skill\n' + TYPOS.map((t) => `${t},${best(t)}`).join('\n') + '\n'

const FILES = {
  'matcher.py': MATCHER,
  'test_normalize.py': TEST_NORM,
  'test_best.py': TEST_BEST,
  'run.py': RUN,
  'typed.txt': TYPOS.join('\n') + '\n',
}

export const specMatch: HardMission = {
  id: 'co-spec-match',
  company: 'spec',
  title: '오타 난 기술 이름도 알아듣게',
  rank: 'intern',
  stack: 'python',
  minMastery: 0,
  from: 'haneul',
  brief:
    '오… 스펙 오디세이에 "Jvaa", "Kubernets" 같은 오타가 많아요. matcher.py 가 편집 거리로 가장 가까운 기술을 찾는데, 이름 다듬기와 고르는 부분이 틀렸어요. 테스트는 고치지 말고 matcher.py 만 고친 뒤 run.py 결과를 matched.csv 로 남겨 주세요. 엉뚱한 연결은 0건이어야 해요.',
  files: FILES,
  steps: [
    {
      label: 'test_normalize.py 통과',
      check: [{ pythonPass: 'test_normalize.py' }],
      solve: [{ edit: { file: 'matcher.py', find: NORM_BUG, replace: NORM_FIX } }, { sh: 'python3 test_normalize.py' }],
    },
    {
      label: 'test_best.py 통과',
      check: [{ pythonPass: 'test_best.py' }],
      solve: [{ edit: { file: 'matcher.py', find: BEST_BUG, replace: BEST_FIX } }, { sh: 'python3 test_best.py' }],
    },
    {
      label: 'run.py 결과를 matched.csv 로',
      check: [{ file: 'matched.csv', equals: MATCHED }],
      solve: [{ sh: 'python3 run.py > matched.csv' }],
    },
  ],
  prize: 1_200_000,
  mastery: 7,
  badge: '오타 통역사',
  done: '가까운 걸 고르는 것만큼, 너무 멀면 모른다고 하는 게 중요했어요. 엉뚱한 연결 0건이에요.',
}
