import { rand } from '../../bank/kit'
import type { HardMission } from '../types'

/**
 * 라이프코치 (8-11): health care for older people. Its README: an Android app sends Health
 * Connect data (steps, heart rate, sleep) every 15 minutes to a FastAPI server on PostgreSQL, and
 * rule-based feedback runs on the last days of data without paying for an AI.
 */

// ── 걸음 수: a retry sent the same 15 minutes twice ──

const r = rand(4404)
const USERS = [1, 2, 3]
const DAYS = ['2026-06-01', '2026-06-02']
const SLOTS = ['08:00', '08:15', '12:30', '18:45']
interface Row {
  id: number
  user: number
  at: string
  steps: number
}
const rows: Row[] = []
for (const d of DAYS)
  for (const u of USERS)
    for (const s of SLOTS) rows.push({ id: rows.length + 1, user: u, at: `${d} ${s}`, steps: 200 + r.int(0, 1800) })
// The phone retried when the network dropped: four buckets arrived twice (later ids).
const dupes = [rows[2]!, rows[7]!, rows[13]!, rows[20]!].map((x, k) => ({ ...x, id: 100 + k }))
const ALL = [...rows, ...dupes]

const STEPS_SQL = `CREATE TABLE hard_steps (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, bucket_at TIMESTAMP NOT NULL, steps INTEGER NOT NULL);
INSERT INTO hard_steps VALUES ${ALL.map((x) => `(${x.id}, ${x.user}, '${x.at}', ${x.steps})`).join(', ')};`
const DAILY = `SELECT user_id, bucket_at::date AS day, sum(steps) AS steps FROM hard_steps GROUP BY user_id, bucket_at::date`
const LOW = 'SELECT user_id, day, steps FROM hard_daily_steps WHERE steps < 3000'

export const lifeSteps: HardMission = {
  id: 'co-life-steps',
  company: 'lifecoach',
  title: '어르신 걸음 수가 두 배로 잡혔다',
  rank: 'intern',
  stack: 'sql',
  minMastery: 0,
  from: 'sungho',
  brief:
    '에휴… 라이프코치 앱이 15분마다 걸음 수를 보내는데, 통신이 끊겼다 이어질 때 같은 15분을 두 번 보냈어요. 보호자 화면 걸음 수가 부풀었어요. hard_steps 를 바로잡고, 다시 안 들어오게 막고, 하루 합계 뷰를 만들어 주세요.',
  setup: [{ sql: STEPS_SQL }],
  steps: [
    {
      label: '같은 사람 · 같은 15분(bucket_at)이 두 번 있으면 id 가 작은 것만 남기기',
      check: [
        { sql: 'SELECT count(*) FROM hard_steps', rows: [[String(rows.length)]] },
        { sql: 'SELECT count(*) FROM hard_steps WHERE id >= 100', rows: [['0']] },
      ],
      solve: [
        {
          sql: 'DELETE FROM hard_steps a USING hard_steps b WHERE a.user_id = b.user_id AND a.bucket_at = b.bucket_at AND a.id > b.id',
        },
      ],
    },
    {
      label: '(user_id, bucket_at) 가 겹치지 않게 UNIQUE 제약 (서버는 겹치면 무시하게 바꿀 거예요)',
      check: [
        {
          sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'hard_steps' AND indexdef LIKE 'CREATE UNIQUE INDEX%(user_id, bucket_at)'",
          rows: [['1']],
        },
      ],
      solve: [{ sql: 'ALTER TABLE hard_steps ADD UNIQUE (user_id, bucket_at)' }],
    },
    {
      label: '하루 합계 뷰 hard_daily_steps(user_id, day, steps): day 는 날짜(date)',
      check: [
        {
          sqlSame: {
            sql: 'SELECT user_id, day, steps FROM hard_daily_steps ORDER BY user_id, day',
            expected: `${DAILY} ORDER BY user_id, day`,
          },
        },
      ],
      solve: [{ sql: `CREATE VIEW hard_daily_steps AS ${DAILY}` }],
    },
    {
      label: '하루 3,000보 아래인 날만 보는 뷰 hard_low_days(user_id, day, steps) (보호자 알림용)',
      check: [
        {
          sqlSame: {
            sql: 'SELECT * FROM hard_low_days ORDER BY user_id, day',
            expected: `SELECT user_id, bucket_at::date AS day, sum(steps) AS steps FROM hard_steps GROUP BY user_id, bucket_at::date HAVING sum(steps) < 3000 ORDER BY user_id, day`,
          },
        },
      ],
      solve: [{ sql: `CREATE VIEW hard_low_days AS ${LOW}` }],
    },
  ],
  prize: 1_400_000,
  mastery: 7,
  badge: '걸음 수 지킴이',
  done: '다시 보내도 한 번만 세는 게 수집 서버의 기본이에요. 보호자 알림도 이제 믿을 수 있어요.',
}

// ── 피드백: rules, not an AI ──

const SLEEP_BUG = `    if day['sleep'] < 6:
        out.append('잠이 부족해요. 오늘은 30분 일찍 누워요.')`
const SLEEP_FIX = `    if day['sleep'] < 6 * 60:
        out.append('잠이 부족해요. 오늘은 30분 일찍 누워요.')`
const HEART_BUG = `    if day['resting_hr'] > 100 or day['resting_hr'] < 50:`
const HEART_FIX = `    if day['resting_hr'] >= 100 or day['resting_hr'] < 50:`
const STEPS_BUG = `def average_steps(days):
    """최근 며칠 걸음 수 평균 (기록이 없는 날 None 은 빼고)."""
    return sum(d['steps'] or 0 for d in days) / len(days)`
const STEPS_FIX = `def average_steps(days):
    """최근 며칠 걸음 수 평균 (기록이 없는 날 None 은 빼고)."""
    xs = [d['steps'] for d in days if d['steps'] is not None]
    return sum(xs) / len(xs) if xs else 0`

const FEEDBACK = `"""라이프코치 규칙 기반 피드백. sleep 은 분, resting_hr 는 안정 시 심박(bpm)."""


${STEPS_BUG}


def feedback(day):
    out = []
    if day['steps'] is not None and day['steps'] < 3000:
        out.append('오늘은 조금 더 걸어요. 동네 한 바퀴면 충분해요.')
${SLEEP_BUG}
${HEART_BUG}
        out.append('안정 시 심박이 평소와 달라요. 보호자에게 알려요.')
    return out
`
const TEST_FEEDBACK = `"""feedback 테스트. 실행: python3 test_feedback.py (테스트는 고치지 마세요)"""
from feedback import feedback

ok = {'steps': 5200, 'sleep': 420, 'resting_hr': 68}
assert feedback(ok) == [], '다 괜찮으면 말 없음'
assert feedback({**ok, 'sleep': 300}) == ['잠이 부족해요. 오늘은 30분 일찍 누워요.'], 'sleep 은 분 (6시간 = 360분)'
assert feedback({**ok, 'resting_hr': 100}) == ['안정 시 심박이 평소와 달라요. 보호자에게 알려요.'], '100 이상'
print('test_feedback 통과')
`
const TEST_AVG = `"""average_steps 테스트. 실행: python3 test_average.py (테스트는 고치지 마세요)"""
from feedback import average_steps

days = [{'steps': 4000}, {'steps': None}, {'steps': 2000}]
assert average_steps(days) == 3000, '기록 없는 날은 평균에서 빼요'
assert average_steps([{'steps': None}]) == 0
print('test_average 통과')
`
const TODAY = `"""어르신 한 분의 오늘 기록으로 피드백을 한 줄에 하나씩."""
from feedback import feedback

for line in feedback({'steps': 2100, 'sleep': 330, 'resting_hr': 72}):
    print(line)
`

export const lifeFeedback: HardMission = {
  id: 'co-life-feedback',
  company: 'lifecoach',
  title: '푹 잤는데 잠이 부족하대요',
  rank: 'intern',
  stack: 'python',
  minMastery: 0,
  from: 'haneul',
  brief:
    '오… 라이프코치 어르신들이 "일곱 시간 잤는데 잠이 부족하대요" 하고 물어 와요. 피드백 규칙(feedback.py)이 단위를 헷갈렸고, 심박 기준과 걸음 평균도 틀렸어요. 테스트는 고치지 말고 feedback.py 만 고쳐 주세요.',
  files: {
    'feedback.py': FEEDBACK,
    'test_feedback.py': TEST_FEEDBACK,
    'test_average.py': TEST_AVG,
    'today.py': TODAY,
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  steps: [
    {
      label: 'test_feedback.py 통과 (잠은 분 단위, 심박은 100 이상부터)',
      check: [{ pythonPass: 'test_feedback.py' }],
      solve: [
        { edit: { file: 'feedback.py', find: SLEEP_BUG, replace: SLEEP_FIX } },
        { edit: { file: 'feedback.py', find: HEART_BUG, replace: HEART_FIX } },
        { sh: 'python3 test_feedback.py' },
      ],
    },
    {
      label: 'test_average.py 통과 (기록 없는 날은 빼고 평균)',
      check: [{ pythonPass: 'test_average.py' }],
      solve: [
        { edit: { file: 'feedback.py', find: STEPS_BUG, replace: STEPS_FIX } },
        { sh: 'python3 test_average.py' },
      ],
    },
    {
      label: 'today.py 로 어르신 한 분의 오늘 피드백을 뽑아 answers/today.txt 로',
      check: [
        {
          lines: {
            file: 'answers/today.txt',
            equals: ['오늘은 조금 더 걸어요. 동네 한 바퀴면 충분해요.', '잠이 부족해요. 오늘은 30분 일찍 누워요.'],
          },
        },
      ],
      solve: [
        {
          sh: 'python3 today.py > answers/today.txt',
        },
      ],
    },
  ],
  prize: 1_400_000,
  mastery: 7,
  badge: '단위 확인 장인',
  done: '분인지 시간인지, 이상인지 초과인지. 건강 규칙은 그 한 글자가 어르신 하루를 바꿔요.',
}
