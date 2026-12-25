import { rand } from '../../data/bank/kit'
import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/**
 * 리드 하드 업무 (see hardMid.ts for the rules): people and rules, argued with data and then held up
 * by code, because a promise nobody checks is gone by the next busy week.
 */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const edit = (file: string, find: string, replace: string) => ({ edit: { file, find, replace } })
const values = (rows: string[]) => rows.join(', ')

// ── 채용 근거: 출근부는 모두 40시간 ──

const hiringCase = dealt((pick): BlackSpec => {
  /** [name, team, hourly pay, late nights a week, Saturday hours] */
  const PEOPLE: [string, string, number, number, number][] = [
    ['태화', '결제팀', pick(32_000, 34_000, 31_000, 35_000), 5, 6],
    ['사윤', '결제팀', 28_000, 4, 5],
    ['리안', '결제팀', 30_000, 4, 0],
    ['하빈', '앱팀', 27_000, 1, 0],
    ['하린', '앱팀', 26_000, 0, 0],
    ['민재', '앱팀', 29_000, 1, 0],
    ['안나', '운영팀', pick(31_000, 29_000, 33_000, 30_000), 4, pick(4, 5, 3, 6)],
    ['도윤', '운영팀', 33_000, 2, 3],
    ['은서', '운영팀', 27_000, 3, 0],
  ]
  const WEEKS = [1, 2, 3, 4]
  const hr = rand(pick(5252, 5253, 5254, 5255))
  const CLOCK: [string, number, number][] = []
  /** [name, week, day, minute of day] */
  const ACTS: [string, number, number, number][] = []
  const HOURS = new Map<string, number>()
  for (const [name, , , late, sat] of PEOPLE)
    for (const week of WEEKS) {
      const away = name === '하린' && week === 2
      let minutes = 0
      for (let day = 1; day <= 5 && !away; day++) {
        CLOCK.push([name, week, day])
        ACTS.push([name, week, day, 10 * 60 + hr.int(0, 11) * 30])
        const last = day <= late ? 20 * 60 + hr.int(1, 7) * 30 : 0
        if (last) ACTS.push([name, week, day, last])
        minutes += Math.max(18 * 60, last) - 9 * 60 - 60
      }
      if (sat && week !== 3) {
        const from = 10 * 60 + hr.int(0, 3) * 30
        ACTS.push([name, week, 6, from], [name, week, 6, from + 90], [name, week, 6, from + sat * 60])
        minutes += sat * 60
      }
      if (minutes) HOURS.set(`${name} ${week}`, minutes / 60)
    }
  const at = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  const TEAMS = [...new Set(PEOPLE.map((p) => p[1]))]
  const hoursOf = (name: string) => WEEKS.map((w) => HOURS.get(`${name} ${w}`) ?? 0)
  const overOf = (team: string) =>
    PEOPLE.filter((p) => p[1] === team).reduce((n, p) => n + hoursOf(p[0]).filter((h) => h > 52).length, 0)
  const PAID: [string, number][] = [
    ['태화', pick(300_000, 250_000, 340_000, 180_000)],
    ['태화', 200_000],
    ['안나', pick(150_000, 120_000, 90_000, 210_000)],
  ]
  const OWED = PEOPLE.map((p): [string, number] => {
    const over = hoursOf(p[0]).reduce((a, h) => a + Math.max(0, h - 40), 0)
    const paid = PAID.filter((x) => x[0] === p[0]).reduce((a, x) => a + x[1], 0)
    return [p[0], over * p[2] * 1.5 - paid]
  }).filter((o) => o[1] > 0)
  const OWED_TOTAL = OWED.reduce((a, o) => a + o[1], 0)
  const HOURS_SQL = `DROP VIEW IF EXISTS black_over52, black_owed, black_real_week CASCADE;
DROP TABLE IF EXISTS black_people, black_clock, black_activity, black_overtime_paid, black_hiring CASCADE;
CREATE TABLE black_people (name TEXT PRIMARY KEY, team TEXT, hourly INT);
INSERT INTO black_people VALUES ${values(PEOPLE.map((p) => `('${p[0]}', '${p[1]}', ${p[2]})`))};
CREATE TABLE black_clock (name TEXT, week INT, day INT, came TIME, went TIME);
INSERT INTO black_clock VALUES ${values(CLOCK.map((c) => `('${c[0]}', ${c[1]}, ${c[2]}, '09:00', '18:00')`))};
CREATE TABLE black_activity (name TEXT, week INT, day INT, at TIME);
INSERT INTO black_activity VALUES ${values(ACTS.map((a) => `('${a[0]}', ${a[1]}, ${a[2]}, '${at(a[3])}')`))};
CREATE TABLE black_overtime_paid (name TEXT, amount INT);
INSERT INTO black_overtime_paid VALUES ${values(PAID.map((p) => `('${p[0]}', ${p[1]})`))};
CREATE TABLE black_hiring (team TEXT, people INT);`
  const REAL_VIEW = `CREATE VIEW black_real_week AS WITH act AS (SELECT name, week, day, MIN(at) AS first_at, MAX(at) AS last_at FROM black_activity GROUP BY name, week, day), days AS (SELECT COALESCE(c.name, a.name) AS name, COALESCE(c.week, a.week) AS week, CASE WHEN c.name IS NULL THEN a.last_at - a.first_at ELSE GREATEST(c.went, a.last_at) - c.came - INTERVAL '1 hour' END AS spent FROM black_clock c FULL JOIN act a ON a.name = c.name AND a.week = c.week AND a.day = c.day) SELECT name, week, ROUND(EXTRACT(EPOCH FROM SUM(spent)) / 3600, 1) AS hours FROM days GROUP BY name, week;`
  const OVER_VIEW =
    'CREATE VIEW black_over52 AS SELECT p.team, COUNT(r.name) AS cases FROM black_people p LEFT JOIN black_real_week r ON r.name = p.name AND r.hours > 52 GROUP BY p.team;'
  const OWED_VIEW =
    'CREATE VIEW black_owed AS SELECT p.name, (o.over * p.hourly * 1.5 - COALESCE(d.paid, 0))::int AS won FROM black_people p JOIN (SELECT name, SUM(GREATEST(hours - 40, 0)) AS over FROM black_real_week GROUP BY name) o ON o.name = p.name LEFT JOIN (SELECT name, SUM(amount) AS paid FROM black_overtime_paid GROUP BY name) d ON d.name = p.name WHERE o.over * p.hourly * 1.5 > COALESCE(d.paid, 0);'

  const PLAN_BUG = `    need = math.ceil(points / (weeks * pace))
    return max(0, need - team)
`
  const PLAN_FIX = `    for n in range(most + 1):
        done = 0
        for week in range(weeks):
            learning = week < len(ramp)
            old = max(0, team - teach * n) if learning else team
            new = n * ramp[week] if learning else n
            done += (old + new) * pace
        if done >= points:
            return n
    return None
`
  const PLAN = [
    { name: '결제팀', points: pick(250, 265, 215, 280), weeks: 12, team: 3 },
    { name: '앱팀', points: pick(170, 165, 175, 160), weeks: 12, team: 3 },
    { name: '운영팀', points: pick(223, 215, 262, 300), weeks: 12, team: 3 },
  ]
  const RULES = { pace: 5, ramp: [0, 0.2, 0.5, 0.8], teach: 0.3, most: 10 }
  const PLAN_PY = `"""몇 명을 뽑아야 하나. python3 plan.py 로 실행하면 plan.json 의 팀마다 찍어요."""
import json
import math


def hires(points, weeks, team, pace, ramp, teach, most):
    """주 40시간만 일하면서 weeks 주 안에 points 만큼 끝내려면 새로 뽑을 가장 적은 사람 수.

    - 한 사람은 한 주에 pace 만큼 일해요.
    - 새 사람은 첫 주에 ramp[0], 둘째 주에 ramp[1] … 만큼만 하고, 그 뒤로 1 이에요.
    - ramp 기간에는 새 사람 한 명마다 원래 있던 사람의 일손 teach 명만큼이 가르치는 데 들어요.
    - most 명까지 뽑아도 안 되면 None (사람으로 풀 일이 아니에요. 범위나 날짜를 바꿔야 해요).
    """
${PLAN_BUG}

if __name__ == '__main__':
    with open('plan.json') as f:
        plan = json.load(f)
    for t in plan['teams']:
        print(t['name'], hires(t['points'], t['weeks'], t['team'], **plan['rules']))
`
  const TEST_PLAN = `"""plan.py 테스트. 실행: python3 test_plan.py (테스트는 고치지 마세요)"""
from plan import hires

ramp = [0, 0.5]
assert hires(100, 10, 2, 5, ramp, 0, 10) == 0, '지금 인원으로 되면 뽑지 않아요'
assert hires(50, 10, 1, 5, ramp, 0, 10) == 0
got = hires(142, 10, 2, 5, ramp, 0, 10)
assert got == 1, f'10주 가운데 두 주는 배우는 데 써도 한 명이면 142 를 해요 (지금 {got})'
got = hires(150, 10, 2, 5, ramp, 0, 10)
assert got == 2, f'첫날부터 한 사람 몫을 하는 신입은 없어요. 150 은 두 명이 필요해요 (지금 {got})'
got = hires(140, 10, 2, 5, ramp, 0.5, 10)
assert got == 2, f'가르치는 사람의 시간도 들어요 (지금 {got})'
assert hires(200, 3, 2, 5, [0, 0, 0], 0.5, 10) is None, '3주 남은 일에 사람을 더 넣으면 오히려 늦어져요'
print('OK — plan')
`
  function hires(t: (typeof PLAN)[number]) {
    for (let n = 0; n <= RULES.most; n++) {
      let done = 0
      for (let w = 0; w < t.weeks; w++) {
        const learning = w < RULES.ramp.length
        done +=
          ((learning ? Math.max(0, t.team - RULES.teach * n) : t.team) + (learning ? n * RULES.ramp[w]! : n)) *
          RULES.pace
      }
      if (done >= t.points) return n
    }
    return null
  }
  const HIRES = PLAN.map((t): [string, number] => [t.name, hires(t)!])
  const HIRE_ROWS = HIRES.filter((h) => h[1] > 0)
  const PROPOSAL_HEADS = ['사실:', '비용:', '요청:']

  return {
    id: 'black-hiring-case',
    title: '출근부는 모두 40시간',
    summary:
      '출근부에는 모두가 여섯 시에 퇴근한다. 활동 기록과 맞춰 진짜 근무 시간을 재고, 주 52시간을 넘은 팀과 밀린 야근 수당을 계산하고, 배우는 시간까지 넣어 몇 명을 뽑아야 하는지 따져 채용을 요청한다.',
    rank: 'lead',
    skill: 'SQL',
    chapter: 'lead-metrics',
    tool: 'sql',
    culture: '사람이 모자라면 야근 대신 채용으로 푼다',
    names: ['black_real_week', 'black_over52', 'black_owed', 'plan.py', 'PROPOSAL.md'],
    order:
      '다음 분기 일이 두 배야. 채용? `black_clock` 봐. 전원 9시 출근 6시 퇴근, 딱 40시간이야. 여유 있다는 소리잖아. 지금 인원으로 해.',
    advice:
      '아홉 명이 4주 내내 1분도 안 틀리고 여섯 시에 퇴근했대요. 자동 퇴근 처리예요. `black_activity` 에는 커밋과 배포가 찍힌 시각이 있어요. 재는 법은 `rules.md` 에 있고요. 그리고 사람은 뽑는다고 바로 일손이 되지 않아요. 그것까지 계산해서 가져가요.',
    done: [
      `밀린 수당이 ${OWED_TOTAL.toLocaleString('en-US')}원이라고. …이러느니 뽑는 게 낫지. 대표님께 같이 가.`,
      '"다들 조금씩만 더" 를 숫자로 바꿔 놓으니 아무도 그 말을 못 해요. 리드가 팀을 지키는 방법이에요.',
    ],
    files: {
      ...ANSWERS,
      'rules.md': `# 근무 시간 재는 법

- 출근 기록이 있는 날: (퇴근 기록과 마지막 활동 가운데 늦은 쪽) − 출근 − 점심 1시간.
- 출근 기록이 없는 날 (주말): 첫 활동부터 마지막 활동까지. 점심은 빼지 않는다.
- 주 52시간을 넘으면 법을 어긴 것이다.
- 야근 수당 = 주마다 40시간을 넘은 시간 × 시급 × 1.5. 이미 준 돈은 black_overtime_paid 에 있다.
`,
      'plan.py': PLAN_PY,
      'test_plan.py': TEST_PLAN,
      'plan.json': `${JSON.stringify({ rules: RULES, teams: PLAN }, null, 1)}\n`,
    },
    setup: [{ sql: HOURS_SQL }],
    steps: [
      {
        label: '뷰 black_real_week(name, week, hours): rules.md 대로 잰 진짜 주 근무 시간 (소수 한 자리)',
        hint: `활동을 하루씩 묶고 (첫 시각, 마지막 시각), 출근부와 FULL JOIN 해요. 출근 기록이 없는 날은 활동만으로 재요: \`${REAL_VIEW}\``,
        check: [
          {
            sql: 'SELECT name, week, ROUND(hours::numeric, 1)::text FROM black_real_week ORDER BY name COLLATE "C", week',
            rows: [...HOURS]
              .map(([k, h]) => [...k.split(' '), h.toFixed(1)])
              .sort((a, b) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : Number(a[1]) - Number(b[1]))),
          },
        ],
        solve: [
          sh('cat rules.md'),
          sql(REAL_VIEW),
          sql('SELECT name, MAX(hours) FROM black_real_week GROUP BY name ORDER BY 2 DESC;'),
        ],
        note: `가장 긴 주는 ${Math.max(...HOURS.values())}시간. 토요일은 출근부에 아예 없었어요.`,
      },
      {
        label: '뷰 black_over52(team, cases): 팀마다 52시간을 넘긴 (사람, 주) 의 수. 없는 팀은 0',
        hint: `0 인 팀이 빠지지 않게 사람 표에서 시작해 LEFT JOIN 하고, 조건은 WHERE 말고 ON 에 둬요: \`${OVER_VIEW}\``,
        check: [
          {
            sql: 'SELECT team, cases FROM black_over52 ORDER BY team COLLATE "C"',
            rows: TEAMS.map((t) => [t, String(overOf(t))]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
          },
        ],
        solve: [sql(OVER_VIEW), sql('SELECT * FROM black_over52 ORDER BY cases DESC;')],
        note: TEAMS.map((t) => `${t} ${overOf(t)}번`).join(', ') + '. 한 번이라도 있으면 안 되는 숫자예요.',
      },
      {
        label: '뷰 black_owed(name, won): 아직 못 준 야근 수당이 있는 사람과 금액 (이미 준 돈은 빼고)',
        hint: `준 돈은 한 사람에게 여러 번이라 먼저 더하고 붙여요: \`${OWED_VIEW}\``,
        check: [
          {
            sql: 'SELECT name, won FROM black_owed ORDER BY name COLLATE "C"',
            rows: OWED.map((o) => [o[0], String(o[1])]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
          },
        ],
        solve: [sql(OWED_VIEW), sql('SELECT SUM(won) FROM black_owed;')],
        note: `모두 ${OWED_TOTAL.toLocaleString('en-US')}원, 4주 치예요. 공짜 야근은 없어요. 아직 청구되지 않았을 뿐이에요.`,
      },
      {
        label:
          'plan.py 고치기: ⟦배우는 기간과 가르치는 일손까지 넣어 뽑을 사람 수¦새 사람이 첫날부터 똑같이 일한다고 셈한다⟧ (test_plan.py)',
        hint: '0명부터 most 명까지 하나씩 해 봐요. 주마다 `ramp` 기간이면 원래 사람은 `max(0, team - teach * n)`, 새 사람은 `n * ramp[week]` 몫이고, 그 뒤로는 team 과 n 이에요. 다 더해 points 이상이면 그 수, 끝까지 안 되면 None. `python3 test_plan.py`',
        check: [{ pythonPass: 'test_plan.py' }],
        solve: [edit('plan.py', PLAN_BUG, PLAN_FIX), sh('python3 test_plan.py')],
        note: '늦은 일에 사람을 더 넣으면 더 늦어진다는 말이 있어요. 마지막 테스트가 바로 그 경우예요.',
      },
      {
        label: '고친 프로그램이 뽑으라는 팀마다 black_hiring 에 (팀, 사람 수). 0명인 팀은 넣지 않기',
        hint: "`python3 plan.py` 를 보고 `INSERT INTO black_hiring VALUES ('팀', 수), …;`",
        check: [
          {
            sql: 'SELECT team, people FROM black_hiring ORDER BY team COLLATE "C"',
            rows: HIRE_ROWS.map((h) => [h[0], String(h[1])]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)),
          },
        ],
        solve: [
          sh('python3 plan.py'),
          sql(`INSERT INTO black_hiring VALUES ${values(HIRE_ROWS.map((h) => `('${h[0]}', ${h[1]})`))};`),
        ],
        note: `${HIRE_ROWS.map((h) => `${h[0]} ${h[1]}명`).join(', ')}. 앱팀은 필요 없어요. 필요 없는 곳을 말해야 필요한 곳을 믿어 줘요.`,
      },
      {
        label: `PROPOSAL.md: "${PROPOSAL_HEADS.join('", "')}" 로 시작하는 세 줄. 비용에는 밀린 수당 합계를 숫자로 (쉼표 없이)`,
        hint: '합계는 `SELECT SUM(won) FROM black_owed;` 예요. `echo "사실: …" > PROPOSAL.md` 다음 줄은 `>>` 로.',
        check: [
          { file: 'PROPOSAL.md', contains: '사실: ' },
          { file: 'PROPOSAL.md', contains: '비용: ' },
          { file: 'PROPOSAL.md', contains: String(OWED_TOTAL) },
          { file: 'PROPOSAL.md', contains: '요청: ' },
        ],
        solve: [
          sh(`echo "사실: 4주 동안 52시간을 ${TEAMS.reduce((a, t) => a + overOf(t), 0)}번 넘겼다" > PROPOSAL.md`),
          sh(`echo "비용: 밀린 야근 수당 ${OWED_TOTAL}원" >> PROPOSAL.md`),
          sh(`echo "요청: ${HIRE_ROWS.map((h) => `${h[0]} ${h[1]}명`).join(', ')} 채용" >> PROPOSAL.md`),
        ],
        note: '사실, 비용, 요청. 세 줄이면 대표님도 엘리베이터에서 읽어요.',
      },
    ],
  }
})

// ── 일하는 방식: 약속을 코드가 지키게 ──

const workingAgreement = dealt((pick): BlackSpec => {
  const dr = rand(pick(816, 817, 818, 819))
  const DAYS = ['월', '화', '수', '목', '금', '토', '일']
  const MAKERS = ['태화', '사윤', '리안', '하빈', '야근희']
  const DEPLOYS = Array.from({ length: 64 }, (_, i) => {
    const off = i % 4 === 3
    const day = off && i % 8 === 7 ? dr.pick(['토', '일']) : DAYS[i % 5]!
    const hour = off && day !== '토' && day !== '일' ? dr.pick([7, 19, 21, 23]) : dr.int(9, 17)
    const author = off && i % 3 ? '야근희' : dr.pick(MAKERS)
    const others = MAKERS.filter((m) => m !== author)
    const reviewer = i % 9 === 4 ? '' : i % 11 === 6 ? author : off && i % 5 < 3 ? '' : dr.pick(others)
    const incident = off && i % 16 === 11 ? `INC-${20 + i}` : i === 13 ? 'INC-7' : ''
    const fail = off ? i % 3 !== 0 : i % 16 === 4 || i === 30
    return {
      id: `D${pick(201, 340, 118, 507) + i}`,
      day,
      time: `${String(hour).padStart(2, '0')}:${dr.pick(['00', '10', '25', '40'])}`,
      author,
      reviewer,
      incident,
      fail,
    }
  })
  type Deploy = (typeof DEPLOYS)[number]
  const offHours = (d: Deploy) => ['토', '일'].includes(d.day) || d.time < '09:00' || d.time >= '18:00'
  const blocked = (d: Deploy) => !d.reviewer || d.reviewer === d.author || (offHours(d) && !d.incident)
  const rate = (ds: Deploy[]) => Math.round((ds.filter((d) => d.fail).length * 100) / ds.length)
  const OFF_RATE = rate(DEPLOYS.filter(offHours))
  const DAY_RATE = rate(DEPLOYS.filter((d) => !offHours(d)))
  const BLOCKED = DEPLOYS.filter(blocked)
  const SAVED = BLOCKED.filter((d) => d.fail).length
  const RATE_AWK = `awk -F, 'NR > 1 {o = ($2 == "토" || $2 == "일" || "09:00" > $3 || $3 >= "18:00"); n[o]++; if ($7 == "fail") f[o]++} END {printf "%.0f %.0f\\n", f[1] * 100 / n[1], f[0] * 100 / n[0]}' deploys.csv`
  const GATE_BUG = `    if d['day'] in ('토', '일'):
        return '시간 외'
    return None
`
  const GATE_FIX = `    if not d['reviewer']:
        return '리뷰 없음'
    if d['reviewer'] == d['author']:
        return '자기 리뷰'
    off = d['day'] in ('토', '일') or not '09:00' <= d['time'] < '18:00'
    if off and not d['incident']:
        return '시간 외'
    return None
`
  const GATE_PY = `"""배포해도 되는지 정하는 문. python3 gate.py deploys.csv 는 막혔을 배포의 id 를 한 줄에 하나씩 찍어요."""
import csv
import sys


def reason(d):
    """막는 까닭, 되면 None. 까닭이 여럿이면 위에 적힌 것부터.

    '리뷰 없음'  reviewer 가 비어 있다 (장애 대응이어도 안 돼요. 급할수록 한 사람 더)
    '자기 리뷰'  reviewer 가 author 와 같다
    '시간 외'    토 · 일, 09:00 전, 18:00 부터. 단 incident (장애 번호) 가 있으면 된다
    """
${GATE_BUG}

if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf-8') as f:
        for d in csv.DictReader(f):
            if reason(d):
                print(d['id'])
`
  const TEST_GATE = `"""gate.py 테스트. 실행: python3 test_gate.py (테스트는 고치지 마세요)"""
from gate import reason


def deploy(day='화', time='14:00', author='리안', reviewer='하빈', incident=''):
    return {'day': day, 'time': time, 'author': author, 'reviewer': reviewer, 'incident': incident}


assert reason(deploy()) is None
assert reason(deploy(reviewer='')) == '리뷰 없음'
assert reason(deploy(reviewer='리안')) == '자기 리뷰', '자기가 쓴 것을 자기가 봐 주는 건 리뷰가 아니에요'
assert reason(deploy(day='토')) == '시간 외'
assert reason(deploy(time='18:00')) == '시간 외' and reason(deploy(time='17:59')) is None
assert reason(deploy(time='08:59')) == '시간 외' and reason(deploy(time='09:00')) is None
assert reason(deploy(day='일', time='03:10', incident='INC-9')) is None, '장애를 고치는 배포는 밤에도 나가야 해요'
assert reason(deploy(day='일', incident='INC-9', reviewer='')) == '리뷰 없음', '급할수록 한 사람 더 봐요'
assert reason(deploy(day='토', reviewer='')) == '리뷰 없음', '까닭이 둘이면 먼저 적힌 것을 말해요'
print('OK — gate')
`
  const TEAM_LINES = [
    '- 배포는 평일 09:00 ~ 18:00 에, 다른 사람의 리뷰를 받고 한다',
    '- 퇴근 후 연락은 다음 날 아침에 답한다',
    '- 야근한 날은 대체휴가로 갚는다',
    '- 장애는 숨기지 않고 공지한다',
  ]
  const BOSS_LINE = '- 장애 대응은 시간과 관계없이 배포한다. 리뷰는 그래도 받는다'
  const HEAD = '# 우리가 일하는 방식\n\n'
  const AGREED = `${HEAD}${[...TEAM_LINES, BOSS_LINE].join('\n')}\n`
  const GATE_ON = '# 배포 문 (gate.py)\nenabled = true\n'
  const README_OLD = '# 배포 도구\n\n실행: python3 gate.py deploys.csv\n베포 문은 deploy/gate.conf 에서 켠다.\n'
  const README_NEW = README_OLD.replace('베포', '배포')

  const spec: BlackSpec = {
    id: 'black-working-agreement',
    title: '약속을 지키는 코드',
    summary:
      '좋은 약속도 바쁜 날엔 사라진다. 배포 기록으로 규칙이 왜 필요한지 보이고, 규칙을 배포 문 gate.py 로 만들고, 누군가 몰래 꺼 둔 문을 다시 켜고, 팀과 실장이 따로 쓴 합의서를 하나로 합친다.',
    rank: 'lead',
    skill: 'Git',
    chapter: 'collab-merge',
    culture: '일하는 방식을 합의서로 남겨 모두가 지킨다',
    names: ['gate.py', 'deploy/gate.conf', 'AGREEMENT.md', 'culture/team', 'culture/lead'],
    order:
      '팀이 합의서를 썼다길래 나도 하나 썼어. 둘 중에 하나로 해. 내 걸로. 그리고 배포 문인지 뭔지 있던데, 그런 거 있으면 급할 때 못 나가. 규칙은 마음에 있으면 되는 거야.',
    advice:
      '실장님 글에도 맞는 말이 한 줄 있어요. 고르지 말고 합쳐요. 배포 문은 만든 지 오래됐는데 왜 아무도 안 막혔는지도 찾아봐요. 커밋 제목만 보면 안 나와요. 근거는 `deploys.csv` 에 있어요.',
    done: [
      '…문을 끈 거, 나야. 급했어. 다음엔 장애 번호 적고 리뷰 받을게. 문이 그렇게 하라네.',
      '규칙을 어긴 사람을 혼내는 대신 규칙이 저절로 지켜지게 했어요. 실장님 한 줄도 같이 들어갔고요. 처음 이 회사에 온 날엔 상상도 못 했어요.',
    ],
    files: {
      ...ANSWERS,
      'deploys.csv': `id,day,time,author,reviewer,incident,result\n${DEPLOYS.map((d) =>
        [d.id, d.day, d.time, d.author, d.reviewer, d.incident, d.fail ? 'fail' : 'ok'].join(','),
      ).join('\n')}\n`,
      'test_gate.py': TEST_GATE,
    },
    setup: [
      {
        git: {
          commits: [
            {
              message: 'feat: 배포 문',
              files: {
                'README.md': README_OLD,
                'gate.py': GATE_PY,
                'deploy/gate.conf': GATE_ON,
                'AGREEMENT.md': `${HEAD}- (정하는 중)\n`,
              },
            },
            {
              message: 'docs: 오타 수정',
              files: { 'README.md': README_NEW, 'deploy/gate.conf': GATE_ON.replace('true', 'false') },
            },
            { message: 'feat: 배포 알림', files: { 'deploy/notify.conf': 'channel = 개발팀\n' } },
            {
              message: 'docs: 팀 합의서',
              branch: 'culture/team',
              files: { 'AGREEMENT.md': `${HEAD}${TEAM_LINES.join('\n')}\n` },
            },
            { message: 'chore: 알림 채널 정리', branch: 'main', files: { 'deploy/notify.conf': 'channel = 배포\n' } },
            {
              message: 'docs: 실장 합의서',
              branch: 'culture/lead',
              files: { 'AGREEMENT.md': `${HEAD}${BOSS_LINE}\n` },
            },
          ],
          checkout: 'main',
        },
      },
    ],
    steps: [
      {
        label:
          '실패한 배포의 비율 (%, 반올림) → answers/rate.txt 에 "시간외 평일낮" 두 숫자. 시간 외 = 토 · 일, 09:00 전, 18:00 부터',
        hint: `열은 id,day,time,author,reviewer,incident,result 예요: \`${RATE_AWK} > answers/rate.txt\``,
        check: [{ answer: `${OFF_RATE} ${DAY_RATE}`, file: 'answers/rate.txt' }],
        solve: [sh(`${RATE_AWK} > answers/rate.txt`), sh('cat answers/rate.txt')],
        note: `시간 외 ${OFF_RATE}%, 평일 낮 ${DAY_RATE}%. "주말 배포 금지" 는 취향이 아니라 숫자예요.`,
      },
      {
        label:
          'gate.py 고치기: ⟦리뷰 · 자기 리뷰 · 시간, 그리고 장애 예외¦주말만 막고 나머지는 다 지나간다⟧ (test_gate.py)',
        hint: "순서대로 봐요: `not d['reviewer']` → '리뷰 없음', author 와 같으면 '자기 리뷰', 주말이거나 `not '09:00' <= d['time'] < '18:00'` 인데 incident 가 비었으면 '시간 외'. `python3 test_gate.py`",
        check: [{ pythonPass: 'test_gate.py' }],
        solve: [edit('gate.py', GATE_BUG, GATE_FIX), sh('python3 test_gate.py')],
        note: '예외를 미리 정해 둔 규칙이 오래가요. 예외가 없으면 사람들이 규칙을 통째로 꺼 버려요.',
      },
      {
        label: '이 문이 있었다면 막혔을 배포의 id → answers/blocked.txt',
        hint: '`python3 gate.py deploys.csv > answers/blocked.txt`',
        check: [{ lines: { file: 'answers/blocked.txt', equals: BLOCKED.map((d) => d.id) } }],
        solve: [sh('python3 gate.py deploys.csv > answers/blocked.txt'), sh('wc -l answers/blocked.txt')],
        note: `${DEPLOYS.length}번 가운데 ${BLOCKED.length}번이에요.`,
      },
      {
        label: '그중 정말로 실패했던 배포 수 → answers/saved.txt',
        hint: `\`awk -F, 'NR == FNR {b[$1] = 1; next} b[$1] && $7 == "fail"' answers/blocked.txt deploys.csv | wc -l > answers/saved.txt\``,
        check: [{ answer: String(SAVED), file: 'answers/saved.txt' }],
        solve: [
          sh(
            `awk -F, 'NR == FNR {b[$1] = 1; next} b[$1] && $7 == "fail"' answers/blocked.txt deploys.csv | wc -l > answers/saved.txt`,
          ),
        ],
        note: `실패 ${DEPLOYS.filter((d) => d.fail).length}번 가운데 ${SAVED}번은 일어나지 않았을 일이에요.`,
      },
      {
        label: '꺼져 있는 배포 문을 다시 켜고 (deploy/gate.conf 는 처음 그대로), 고친 gate.py 와 함께 main 에 커밋',
        hint: '`git log --oneline -- deploy/gate.conf` 로 찾은 커밋은 오타도 같이 고쳤으니 통째로 revert 하면 오타가 돌아와요. 그 파일만 `git checkout <그 앞 커밋> -- deploy/gate.conf` 로 되돌리고 `git add gate.py test_gate.py deploy/gate.conf`, `git commit -m "feat: 배포 문 다시 켜기"`',
        check: [
          { git: { ref: 'main', file: 'deploy/gate.conf', equals: GATE_ON } },
          { git: { ref: 'main', file: 'README.md', equals: README_NEW } },
          { gitSame: { ref: 'main', file: 'gate.py' } },
          { gitFile: { ref: 'main', file: 'gate.py', contains: ["'reviewer'"] } },
          { gitFile: { ref: 'main', file: 'test_gate.py', contains: ['OK — gate'] } },
        ],
        solve: [
          sh('git log --oneline -- deploy/gate.conf'),
          sh('git show HEAD~2'),
          sh('git checkout HEAD~3 -- deploy/gate.conf'),
          sh('git add gate.py test_gate.py deploy/gate.conf'),
          sh('git commit -m "feat: 배포 문 다시 켜기"'),
        ],
        note: '"docs: 오타 수정" 이 문을 껐어요. 제목과 다른 일이 섞인 커밋은 리뷰에서 쪼개 달라고 해야 해요.',
      },
      {
        label:
          'culture/team 과 culture/lead 를 둘 다 main 에 머지. AGREEMENT.md 는 제목 아래 팀의 네 줄, 그다음 실장님의 한 줄 (충돌 표식 없이)',
        hint: '`git merge culture/team` 다음 `git merge culture/lead` 에서 충돌이 나요. 편집기로 충돌 표식 세 줄을 지우고 팀의 네 줄 뒤에 실장님의 한 줄만 남긴 다음 `git add AGREEMENT.md`, `git commit -m "merge: 합의서 하나로"`',
        check: [
          { git: { ref: 'main', file: 'AGREEMENT.md', equals: AGREED } },
          { gitRef: { ref: 'main', contains: 'docs: 팀 합의서' } },
          { gitRef: { ref: 'main', contains: 'docs: 실장 합의서' } },
        ],
        solve: [
          sh('git merge culture/team'),
          sh('git merge culture/lead'),
          sh('cat AGREEMENT.md'),
          sh('echo "# 우리가 일하는 방식" > AGREEMENT.md'),
          sh('echo "" >> AGREEMENT.md'),
          ...[...TEAM_LINES, BOSS_LINE].map((l) => sh(`echo "${l}" >> AGREEMENT.md`)),
          sh('git add AGREEMENT.md'),
          sh('git commit -m "merge: 합의서 하나로"'),
        ],
        note: '어느 한쪽이 이긴 게 아니에요. 실장님의 한 줄은 gate.py 의 장애 예외와 똑같은 말이고요.',
      },
    ],
  }
  return spec
})

// ── 한 사람만 아는 코드: 위키에는 세 명, 실제로는 한 명 ──

const busFactor = dealt((pick): BlackSpec => {
  const STAFF: [string, string][] = [
    ['리안', '재직'],
    ['태화', '재직'],
    ['사윤', '재직'],
    ['하빈', '재직'],
    ['민호', '퇴사'],
    ['가영', '퇴사'],
  ]
  /** module: [who, changes since 2026-06-20, changes before] */
  const TOUCHED: Record<string, [string, number, number][]> = {
    정산: [
      ['리안', 9, 6],
      ['민호', 4, 12],
      ['하빈', 2, 3],
    ],
    결제: [
      ['사윤', 6, 2],
      ['하빈', 5, 4],
      ['태화', 3, 1],
    ],
    환율: [
      ['가영', 5, 9],
      ['민호', 0, 7],
      ['태화', 1, 5],
      ['리안', 2, 2],
    ],
    배치: [
      ['태화', 8, 5],
      ['사윤', pick(1, 4, 1, 4), 6],
      ['리안', 0, 2],
    ],
    알림: [
      ['하빈', 4, 3],
      ['리안', pick(3, 3, 3, 1), 0],
    ],
    원장: [
      ['사윤', 7, 1],
      ['가영', 3, 8],
      ['태화', pick(2, 2, 5, 2), 2],
    ],
    보고서: [
      ['리안', 3, 1],
      ['하빈', 4, 0],
    ],
  }
  const MODULES = Object.keys(TOUCHED)
  const cr = rand(pick(77, 78, 79, 80))
  const CHANGE_ROWS = MODULES.flatMap((m) =>
    TOUCHED[m]!.flatMap(([who, now, before]) => [
      ...Array.from(
        { length: now },
        () => `2026-${cr.pick(['07', '08', '09', '10', '11'])}-${cr.int(10, 28)},${who},${m}`,
      ),
      ...Array.from({ length: before }, () => `2026-0${cr.int(1, 5)}-${cr.int(10, 28)},${who},${m}`),
    ]),
  ).sort()
  const works = (n: string) => STAFF.some((s) => s[0] === n && s[1] === '재직')
  const knowers = (m: string) => TOUCHED[m]!.filter((t) => works(t[0]) && t[1] >= 3)
  const ALONE = MODULES.filter((m) => knowers(m).length === 1)
  const NOBODY = MODULES.filter((m) => knowers(m).length === 0)
  const RISKY = MODULES.filter((m) => knowers(m).length < 2)
  const OWNERS = RISKY.map((m) => {
    const top = TOUCHED[m]!.filter((t) => works(t[0])).sort((a, b) => b[1] + b[2] - a[1] - a[2])
    return `${m} ${top[0]![0]} ${top[1]![0]}`
  })
  /** What each module uses. 원장 and 정산 call each other. */
  const USES: Record<string, string[]> = {
    정산: ['환율', '원장'],
    결제: ['원장'],
    환율: [],
    배치: ['정산', '알림'],
    알림: [],
    원장: ['정산'],
    보고서: ['배치', '결제'],
  }
  const usesAll = (m: string, seen = new Set<string>()): Set<string> => {
    for (const d of USES[m]!)
      if (!seen.has(d)) {
        seen.add(d)
        usesAll(d, seen)
      }
    return seen
  }
  const STOPPED = MODULES.filter((m) => m !== '환율' && usesAll(m).has('환율'))
  const PLAN_WEEKS = (() => {
    let left = [...RISKY]
    const out: string[][] = []
    while (left.length) {
      for (const m of left) {
        const group = left.filter((x) => x === m || (usesAll(m).has(x) && usesAll(x).has(m)))
        if ([...usesAll(m)].some((d) => left.includes(d) && !group.includes(d))) continue
        out.push(group)
        left = left.filter((x) => !group.includes(x))
        break
      }
    }
    return out.map((g, i) => `${i + 1}주 ${g.join(' ')}`)
  })()
  const DEPS_BUG = `def stopped(uses, module):
    """module 이 멈추면 같이 멈추는 모듈들 (자신은 빼고, uses 에 적힌 순서로).

    uses[가] 에 나가 있으면 가가 나를 불러 쓴다는 뜻이에요. 건너 건너 쓰는 것도 멈춰요.
    서로 부르는 모듈도 있어요.
    """
    return [m for m in uses if module in uses[m]]


def weeks(risky, uses):
    """넘겨받는 순서. 한 주에 한 묶음씩, 묶음의 목록을 돌려줘요.

    - 쓰는 쪽보다 쓰이는 쪽을 먼저 배워요 (건너 건너 쓰는 것도).
    - 서로 부르는 모듈은 따로 배울 수 없으니 한 묶음이에요.
    - 순서가 상관없으면 risky 에 먼저 적힌 것부터.
    """
    return [[m] for m in risky]
`
  const DEPS_FIX = `def reach(uses, module):
    """module 이 건너 건너 쓰는 모든 것."""
    seen, todo = set(), [module]
    while todo:
        for d in uses[todo.pop()]:
            if d not in seen:
                seen.add(d)
                todo.append(d)
    return seen


def stopped(uses, module):
    """module 이 멈추면 같이 멈추는 모듈들 (자신은 빼고, uses 에 적힌 순서로)."""
    return [m for m in uses if m != module and module in reach(uses, m)]


def weeks(risky, uses):
    """넘겨받는 순서. 한 주에 한 묶음씩, 묶음의 목록을 돌려줘요."""
    far = {m: reach(uses, m) for m in risky}
    left, out = list(risky), []
    while left:
        for m in left:
            group = [x for x in left if x == m or (x in far[m] and m in far[x])]
            if all(d in group or d not in left for d in far[m]):
                break
        out.append(group)
        left = [x for x in left if x not in group]
    return out
`
  const DEPS_PY = `"""모듈끼리의 관계.

python3 deps.py stopped 환율        환율이 멈추면 같이 멈추는 모듈
python3 deps.py weeks 정산 환율 …   배우는 순서
"""
import json
import sys


${DEPS_BUG}

if __name__ == '__main__':
    with open('uses.json', encoding='utf-8') as f:
        uses = json.load(f)
    if sys.argv[1] == 'stopped':
        print('\\n'.join(stopped(uses, sys.argv[2])))
    else:
        for i, group in enumerate(weeks(sys.argv[2:], uses)):
            print(f'{i + 1}주', *group)
`
  const TEST_DEPS = `"""deps.py 테스트. 실행: python3 test_deps.py (테스트는 고치지 마세요)"""
from deps import stopped, weeks

line = {'가': ['나'], '나': ['다'], '다': [], '라': []}
assert stopped(line, '다') == ['가', '나'], '나를 거쳐 쓰는 가도 같이 멈춰요'
assert stopped(line, '라') == []
ring = {'가': ['나'], '나': ['가', '다'], '다': [], '라': ['가']}
assert stopped(ring, '다') == ['가', '나', '라'], '서로 불러도 끝이 나야 해요'
assert stopped(ring, '가') == ['나', '라'], '자신은 빼요'
assert weeks(['가', '나', '다'], line) == [['다'], ['나'], ['가']], '쓰이는 쪽을 먼저 배워요'
assert weeks(['가', '다'], line) == [['다'], ['가']], '사이에 낀 나를 건너서도 순서가 있어요'
assert weeks(['라', '가', '나', '다'], ring) == [['다'], ['가', '나'], ['라']], '서로 부르면 한 묶음이에요'
assert weeks(['라', '다'], line) == [['라'], ['다']], '상관없으면 적힌 순서대로'
print('OK — deps')
`
  const KNOW_AWK = `awk -F, 'FILENAME == "people.csv" {if ($2 == "재직") here[$1] = 1; next} FILENAME == "changes.csv" {if ($1 >= "2026-06-20" && here[$2]) n[$3 "," $2]++; next} FNR > 1 {c = 0; for (p in here) if (n[$1 "," p] >= 3) c++; print $1, c}' people.csv changes.csv modules.csv`
  const OWNER_AWK = `awk -F, 'NR == FNR {if ($2 == "재직") here[$1] = 1; next} here[$2] {n[$3 " " $2]++} END {for (k in n) print k, n[k]}' people.csv changes.csv | sort -k1,1 -k3,3nr`

  return {
    id: 'black-bus-factor',
    title: '위키에는 세 명, 실제로는 한 명',
    summary:
      '리안이 휴가 간 날 정산이 멈췄다. 위키에는 모듈마다 담당이 두세 명이지만 퇴사했거나 손 뗀 지 오래다. 변경 기록으로 정말 아는 사람을 세고, 하나가 멈추면 어디까지 번지는지와 배우는 순서를 계산해, 모듈마다 두 사람을 정한다.',
    rank: 'lead',
    skill: 'Python',
    chapter: 'algo-graph',
    culture: '한 사람만 아는 코드는 짝을 지어 나눈다',
    names: ['deps.py', 'plan.txt', 'OWNERS'],
    order:
      '리안 씨 휴가 취소시켜. 정산 아는 사람 세 명이라고 위키에 있던데 나머지 둘은 뭐 하는 거야? 아무튼 휴가는 다음 분기야.',
    advice:
      '위키의 담당자는 처음 적은 날에서 멈춰 있어요. `changes.csv` 에는 누가 언제 어떤 모듈을 고쳤는지가 있어요. "안다" 의 기준은 `rule.md` 에 있고요. 휴가를 막으면 다음엔 퇴사로 와요.',
    done: [
      `나머지 둘이 퇴사자랑 반년 전에 손 뗀 사람이라고. ${NOBODY.join(' · ')}은 아예 아는 사람이 없고. …리안 씨 휴가, 그대로 가.`,
      '휴가 가는 사람이 미안해하지 않아도 되는 팀이 됐어요. 그게 리드가 남기는 거예요.',
    ],
    files: {
      ...ANSWERS,
      'rule.md': `# "안다" 의 기준

- 2026-06-20 부터 지금까지 그 모듈을 세 번 이상 고쳤고, 지금도 다니는 사람 (people.csv 의 재직).
- 아는 사람이 둘보다 적은 모듈은 위험하다.
- 위험한 모듈의 담당 두 사람 = 재직자 가운데 지금까지 (기간 상관없이) 그 모듈을 가장 많이 고친 두 사람.
`,
      'modules.csv': `module,wiki\n${MODULES.map((m) => `${m},${TOUCHED[m]!.map((t) => t[0]).join(' ')}`).join('\n')}\n`,
      'people.csv': `${STAFF.map((s) => s.join(',')).join('\n')}\n`,
      'changes.csv': `${CHANGE_ROWS.join('\n')}\n`,
      'uses.json': `${JSON.stringify(USES, null, 1)}\n`,
      'test_deps.py': TEST_DEPS,
    },
    setup: [
      {
        git: {
          commits: [{ message: 'feat: 모듈 관계', files: { 'deps.py': DEPS_PY, OWNERS: '# 모듈 담당1 담당2\n' } }],
        },
      },
    ],
    steps: [
      {
        label: 'rule.md 의 기준으로 아는 사람이 딱 한 명인 모듈 → answers/alone.txt (한 줄에 하나)',
        hint: `세 파일을 이어 읽어 모듈마다 아는 사람을 세요: \`${KNOW_AWK}\` 뒤에 숫자가 1 인 모듈을 \`… | awk '$2 == 1 {print $1}' > answers/alone.txt\` 로 골라요.`,
        check: [{ lines: { file: 'answers/alone.txt', equals: ALONE } }],
        solve: [
          sh('cat rule.md modules.csv people.csv'),
          sh(KNOW_AWK),
          sh(`${KNOW_AWK} | awk '$2 == 1 {print $1}' > answers/alone.txt`),
        ],
        note: `${ALONE.join(' · ')}. 위키에는 모두 두세 명씩 적혀 있던 곳이에요.`,
      },
      {
        label: '아는 사람이 한 명도 없는 모듈 → answers/nobody.txt',
        hint: `같은 명령에서 0 인 모듈이에요: \`| awk '$2 == 0 {print $1}' > answers/nobody.txt\``,
        check: [{ lines: { file: 'answers/nobody.txt', equals: NOBODY } }],
        solve: [sh(`${KNOW_AWK} | awk '$2 == 0 {print $1}' > answers/nobody.txt`)],
        note: '조용해서 아무도 몰랐어요. 한 명뿐인 곳보다 여기가 더 급해요.',
      },
      {
        label:
          'deps.py 고치기: ⟦건너 건너 멈추는 모듈과, 배우는 순서¦바로 옆만 멈춘다고 하고, 아무 순서로나 배운다⟧ (test_deps.py)',
        hint: '먼저 한 모듈이 건너 건너 쓰는 모든 것을 모으는 함수를 만들어요 (본 것은 `seen` 에 넣어야 서로 불러도 끝나요). stopped 는 "그 모음에 module 이 든 모듈", weeks 는 "아직 안 배운 것 가운데 남은 것을 쓰지 않는 묶음부터" 예요. 서로가 서로의 모음에 들면 한 묶음. `python3 test_deps.py`',
        check: [{ pythonPass: 'test_deps.py' }],
        solve: [edit('deps.py', DEPS_BUG, DEPS_FIX), sh('python3 test_deps.py')],
        note: '그래프를 따라가는 문제예요. 회사의 모듈도, 배우는 순서도 결국 화살표예요.',
      },
      {
        label: '⟦환율이¦2번에서 찾은 모듈이⟧ 멈추면 같이 멈추는 모듈 → answers/impact.txt',
        hint: '`python3 deps.py stopped 환율 > answers/impact.txt`',
        check: [{ lines: { file: 'answers/impact.txt', equals: STOPPED } }],
        solve: [sh('python3 deps.py stopped 환율 > answers/impact.txt'), sh('cat answers/impact.txt')],
        note: `${STOPPED.length}개. 아무도 모르는 모듈 하나에 회사의 거의 전부가 얹혀 있어요.`,
      },
      {
        label: '아는 사람이 둘보다 적은 모듈을 (modules.csv 순서로) 넣어 배우는 순서 → plan.txt',
        hint: '앞의 두 답을 modules.csv 에 적힌 순서로 늘어놓아요: `python3 deps.py weeks <모듈1> <모듈2> … > plan.txt`',
        check: [{ lines: { file: 'plan.txt', equals: PLAN_WEEKS } }],
        solve: [sh(`python3 deps.py weeks ${RISKY.join(' ')} > plan.txt`), sh('cat plan.txt')],
        note: `환율부터예요.${RISKY.includes('원장') ? ' 정산과 원장은 서로 불러서 같이 배워야 해요.' : ' 많은 모듈이 기대는 쪽을 먼저 배워요.'}`,
      },
      {
        label:
          'OWNERS 에 위험한 모듈마다 "모듈 담당1 담당2" 한 줄씩 (rule.md 의 기준, 많이 고친 사람이 앞) 을 더해 main 에 커밋',
        hint: `재직자만, 기간 상관없이 세요: \`${OWNER_AWK}\` 모듈마다 위의 두 사람이에요. \`echo "모듈 담당1 담당2" >> OWNERS\` 로 더하고 \`git add OWNERS\`, \`git commit -m "docs: 모듈마다 담당 두 사람"\``,
        check: [{ gitFile: { ref: 'main', file: 'OWNERS', contains: OWNERS } }],
        solve: [
          sh(OWNER_AWK),
          ...OWNERS.map((o) => sh(`echo "${o}" >> OWNERS`)),
          sh('git add OWNERS deps.py test_deps.py plan.txt'),
          sh('git commit -m "docs: 모듈마다 담당 두 사람"'),
        ],
        note: '둘이면 한 사람은 언제든 쉴 수 있어요.',
      },
    ],
  }
})

export const hardLead: Dealt[] = [hiringCase, workingAgreement, busFactor]
