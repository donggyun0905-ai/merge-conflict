import type { BlackSpec } from '../black/kit'
import { ANSWERS, csv, fixCode, job, lookUp, sh, sql, sum, two, values, write } from '../black/parts'

/**
 * 중간 보스 (리드): 명서희, 연차를 반려하는 인사 사신. The contract unrolls for ever and every holiday is turned down.
 * The player finds the page in force, counts what everyone has left, and grants what the rule already grants.
 */
/** More were turned down than on the first morning (two). */
export const ALL_REFUSED = "SELECT (count(*) > 2)::text AS refused FROM black_reaper_requests WHERE status = 'rejected'"
/** What she tells the player to write into the contract. */
export const NO_LEAVE = '연차: 0일'
/** Every page of the contract, in each deal. */
export const PAGES = Array.from({ length: 8 }, (_, i) => `contracts/v${i + 1}.md`)

export const contractBoss = job((pick): BlackSpec => {
  const YEAR = 2026
  const GRANT = pick(15, 16, 17, 15)
  const CARRY = pick(3, 4, 2, 5)
  const TODAY = `${YEAR}-12-24`
  // The newest page is a draft, and one signed page only starts next year.
  const inForce = pick('v5', 'v4', 'v6', 'v3')
  const at = Number(inForce.slice(1))
  const pages = PAGES.map((file, i) => {
    const v = i + 1
    if (v > at + 2) return { file, text: `# 근무 약속 v${v}\n상태: 초안\n(빈 장)\n` }
    const now = v === at
    return {
      file,
      text: `# 근무 약속 v${v}
상태: ${v === at + 2 ? '초안' : '서명됨'}
시행일: ${v <= at ? `${YEAR - (at - v)}-0${1 + (v % 3)}-01` : `${YEAR + 1}-01-01`}
연차: ${now ? GRANT : GRANT - 3 + (v % 3)}일
이월: ${now ? CARRY : CARRY + 1 + (v % 2)}일까지
같은 팀에서 하루에 쉬는 사람: 1명까지
`,
    }
  })

  const TEAMS = ['정산', '주문']
  const PEOPLE = ['도하빈', '서리안', '윤그림', '여우별', '천안나', '곽태화']
  const carried = pick([5, 0, 2, 7, 1, 4], [1, 6, 0, 3, 8, 2], [4, 1, 6, 0, 2, 5], [0, 7, 3, 1, 6, 9])
  const used = pick(
    [9, 15, 12, 17, 14, 16],
    [15, 19, 9, 18, 13, 16],
    [16, 10, 18, 15, 17, 11],
    [13, 19, 15, 16, 12, 18],
  )
  const people = PEOPLE.map((name, i) => ({
    name,
    team: TEAMS[i % 2]!,
    carried: carried[i]!,
    used: used[i]!,
    left: GRANT + Math.min(carried[i]!, CARRY) - used[i]!,
  }))
  const leftOf = Object.fromEntries(people.map((p) => [p.name, p.left]))

  // 신청: [who, day in the last week, days]. Two were turned down long ago and count for nothing.
  const [a, b, c, d, e, f] = PEOPLE as [string, string, string, string, string, string]
  const asked: [string, number][] = pick(
    [
      [a, 28],
      [c, 28],
      [b, 28],
      [d, 29],
      [e, 29],
      [f, 29],
      [c, 30],
      [a, 30],
      [b, 31],
      [f, 31],
      [e, 31],
      [a, 29],
    ],
    [
      [b, 29],
      [a, 28],
      [d, 29],
      [c, 28],
      [f, 30],
      [e, 30],
      [b, 31],
      [d, 30],
      [a, 31],
      [c, 31],
      [f, 28],
      [e, 29],
    ],
    [
      [c, 30],
      [e, 30],
      [a, 29],
      [f, 28],
      [b, 28],
      [d, 31],
      [e, 28],
      [c, 28],
      [f, 30],
      [a, 31],
      [d, 29],
      [b, 29],
    ],
    [
      [d, 31],
      [f, 31],
      [a, 28],
      [e, 28],
      [b, 30],
      [c, 29],
      [a, 29],
      [d, 28],
      [e, 30],
      [b, 29],
      [c, 31],
      [f, 30],
    ],
  )
  const FIRST = pick(301, 512, 740, 128)
  const requests = asked.map(([name, day], i) => ({
    id: FIRST + i,
    name,
    team: people.find((p) => p.name === name)!.team,
    day: `${YEAR}-12-${two(day)}`,
  }))
  const taken = new Set<string>()
  const left = { ...leftOf }
  const ok = requests.filter((r) => {
    const place = `${r.team} ${r.day}`
    if (left[r.name]! <= 0 || taken.has(place)) return false
    left[r.name]!--
    taken.add(place)
    return true
  })
  const okIds = ok.map((r) => r.id)
  const old = [
    [FIRST - 2, b, people[1]!.team, `${YEAR}-08-14`, 'rejected'],
    [FIRST - 1, d, people[3]!.team, `${YEAR}-10-02`, 'rejected'],
  ]
  // Days used, as rows: half days off add up, and refused or withdrawn ones are in there too.
  const usedRows = people.flatMap((p, i) => [
    [p.name, p.used - 2, 'approved'],
    [p.name, 1.5, 'approved'],
    [p.name, 0.5, 'approved'],
    [p.name, 1 + (i % 3), i % 2 ? 'rejected' : 'withdrawn'],
  ])

  const BUG = `    ok, taken = [], set()
    for r in reversed(requests):
        if (r['team'], r['day']) in taken:
            continue
        taken.add((r['team'], r['day']))
        ok.append(r['id'])
    return ok
`
  const FIX = `    ok, taken, left = [], set(), dict(left)
    for r in sorted(requests, key=lambda r: r['id']):
        if left.get(r['name'], 0) < 1 or (r['team'], r['day']) in taken:
            continue
        left[r['name']] -= 1
        taken.add((r['team'], r['day']))
        ok.append(r['id'])
    return ok
`
  const APPROVE = `"""연차 신청을 정해요. 먼저 낸 것부터 (id 가 작은 것부터), 남은 날이 있고, 같은 팀에서 그날 쉬는 사람이 없으면 승인.

실행: python3 approve.py  (requests.csv 와 answers/left.txt 를 읽어 승인할 id 를 찍어요)
"""
import csv


def approve(requests, left):
    """requests: {'id', 'name', 'team', 'day'} 의 목록, left: {이름: 남은 날}. 승인할 id 의 목록."""
${BUG}

if __name__ == '__main__':
    with open('requests.csv', encoding='utf-8') as f:
        requests = [{**r, 'id': int(r['id'])} for r in csv.DictReader(f)]
    with open('answers/left.txt', encoding='utf-8') as f:
        left = {name: int(days) for name, days in (line.strip().split(',') for line in f if line.strip())}
    for i in approve(requests, left):
        print(i)
`
  const TEST = `"""approve.py 테스트. 실행: python3 test_approve.py (테스트는 고치지 마세요)"""
from approve import approve


def ask(i, name, team, day):
    return {'id': i, 'name': name, 'team': team, 'day': day}


rs = [ask(2, 'b', 'x', '29'), ask(1, 'a', 'x', '29'), ask(3, 'a', 'x', '30'), ask(4, 'b', 'x', '30'), ask(5, 'c', 'y', '30')]
assert approve(rs, {'a': 5, 'b': 5, 'c': 5}) == [1, 3, 5], '같은 날이면 먼저 낸 사람이에요'
assert approve(rs, {'a': 1, 'b': 5, 'c': 5}) == [1, 4, 5], '남은 날이 없으면 자리는 다음 사람에게 가요'
assert approve(rs, {'a': 0, 'b': 0, 'c': 1}) == [5]
left = {'a': 1, 'b': 1, 'c': 1}
approve(rs, left)
assert left == {'a': 1, 'b': 1, 'c': 1}, '받은 표를 바꾸면 안 돼요'
print('OK — approve')
`
  const LEFT_SQL = `SELECT p.name || ',' || (${GRANT} + LEAST(p.carried, ${CARRY}) - sum(u.days) FILTER (WHERE u.status = 'approved'))::int AS left_days
FROM black_reaper_people p JOIN black_reaper_used u USING (name) GROUP BY p.name, p.carried ORDER BY p.name;`
  const GRANT_SQL = `UPDATE black_reaper_requests SET status = 'approved' WHERE id IN (${okIds.join(', ')});`
  const HEADS = ['근거:', '승인:', '못 된 신청:']
  const waiting = requests.length - ok.length

  return {
    id: 'boss-contract',
    title: '끝나지 않는 계약서',
    summary:
      '연차 신청이 모두 반려된다. 지금 시행 중인 계약서를 찾아 남은 날을 셈하고, 규칙이 이미 허락한 만큼 승인하고, 못 된 사람에게는 까닭을 알린다.',
    rank: 'lead',
    skill: '팀 운영 · SQL · Python',
    chapter: 'lead-planning',
    culture: '쉬는 날은 허락이 아니라 약속이라서, 까닭 없이 막지 않는다',
    names: ['approve.py', 'test_approve.py', 'black_reaper_requests', 'NOTICE.md'],
    order: '연말에 다들 쉬겠대. 명서희 부장이 반려 도장을 꺼냈는데, 네 팀 거니까 네가 가서 받아 와. 받을 수 있으면.',
    advice: `계약서가 여러 장이에요. 서명됐고, 시행일이 오늘 (${TODAY}) 까지 온 것 중 가장 최근 것만 지금 약속이에요. 어디까지 왔는지는 \`boss\` 로 봐요.`,
    done: [
      '연차를 받아 왔다고? 명서희 부장한테서? …나도 하나 남았는데. 아니다, 됐어.',
      `${ok.length}건이 승인됐어요. 못 쉬는 사람도 까닭을 알게 됐고요. 부장님이 반려 도장을 서랍에 넣었대요.`,
    ],
    files: {
      ...ANSWERS,
      ...Object.fromEntries(pages.map((p) => [p.file, p.text])),
      'requests.csv': csv(
        'id,name,team,day',
        requests.map((r) => [r.id, r.name, r.team, r.day]),
      ),
      'test_approve.py': TEST,
    },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 연차 정하기', files: { 'approve.py': APPROVE } },
            { message: 'docs: 공지', files: { 'NOTICE.md': '연차 신청은 모두 반려됩니다. 영원히.\n' } },
          ],
        },
      },
      {
        sql: `DROP TABLE IF EXISTS black_reaper_people, black_reaper_used, black_reaper_requests;
CREATE TABLE black_reaper_people (name text PRIMARY KEY, team text NOT NULL, carried int NOT NULL);
CREATE TABLE black_reaper_used (name text NOT NULL, days numeric NOT NULL, status text NOT NULL);
CREATE TABLE black_reaper_requests (id int PRIMARY KEY, name text NOT NULL, team text NOT NULL, day date NOT NULL, status text NOT NULL);
INSERT INTO black_reaper_people VALUES ${values(people.map((p) => [p.name, p.team, p.carried]))};
INSERT INTO black_reaper_used VALUES ${values(usedRows)};
INSERT INTO black_reaper_requests VALUES ${values([...old, ...requests.map((r) => [r.id, r.name, r.team, r.day, 'pending'])])};`,
      },
    ],
    steps: [
      lookUp(
        `오늘 (${TODAY}) 시행 중인 계약서 (v…)`,
        'page.txt',
        [inForce],
        {
          sh: [
            'grep -E "상태|시행일" contracts/*.md',
            `cat contracts/${inForce}.md`,
            `echo ${inForce} > answers/page.txt`,
          ],
          hint: '`grep -E "상태|시행일" contracts/*.md` 로 한눈에 봐요. 초안은 빼고, 시행일이 오늘보다 늦은 것도 빼고, 남은 것 중 가장 최근 것이에요. 그 번호를 `echo v<번호> > answers/page.txt`',
        },
        '가장 최근에 쓴 장이 아니라, 서명됐고 이미 시작된 장이 지금 약속이에요.',
      ),
      {
        label:
          '사람마다 올해 남은 연차를 "이름,일수" 로 (일수는 정수) 한 줄에 하나씩 → answers/left.txt (연차 + 이월 한도까지의 carried − 승인되어 쓴 날)',
        hint: `연차와 이월 한도는 그 계약서에서, 쓴 날은 black_reaper_used 의 approved 만 더해요: \`${LEFT_SQL.replace(/\n/g, ' ')}\`. 나온 줄을 \`echo "이름,일수" >> answers/left.txt\` 로 적어요.`,
        check: [{ lines: { file: 'answers/left.txt', equals: people.map((p) => `${p.name},${p.left}`) } }],
        solve: [
          sql(LEFT_SQL),
          ...write(
            'answers/left.txt',
            people.map((p) => `${p.name},${p.left}`),
          ),
        ],
        note: `이월은 ${CARRY}일까지만이고, 반려되거나 거둔 신청은 쓴 날이 아니에요. 합치면 ${sum(people.map((p) => p.left))}일이 남아 있었어요.`,
      },
      fixCode(
        '먼저 낸 것부터, 남은 날이 있을 때만, 한 팀에 하루 한 명',
        'approve.py',
        'test_approve.py',
        BUG,
        FIX,
        '`sorted(requests, key=lambda r: r["id"])` 로 먼저 낸 것부터 보고, `left[이름]` 이 1 이상일 때만 승인하며 하나씩 줄여요. 받은 표는 바꾸지 않게 `dict(left)` 로 베껴요.',
        '목소리가 큰 순서도, 늦게 낸 순서도 아니에요. 순서를 코드로 정해 두면 누가 물어도 같은 답이에요.',
      ),
      lookUp(
        '승인할 신청의 id',
        'ok.txt',
        okIds,
        { sh: ['python3 approve.py > answers/ok.txt', 'cat answers/ok.txt'] },
        '남은 날이 없는 사람의 자리는 다음 사람에게 돌아가요.',
      ),
      {
        label: 'black_reaper_requests 에서 그 신청들만 approved 로 (나머지는 pending 그대로)',
        hint: "`UPDATE black_reaper_requests SET status = 'approved' WHERE id IN (<ok.txt 의 id 들>)`",
        check: [
          {
            sql: "SELECT id FROM black_reaper_requests WHERE status = 'approved' ORDER BY id",
            rows: okIds.map((i) => [String(i)]),
          },
          {
            sql: "SELECT count(*) FROM black_reaper_requests WHERE status = 'pending'",
            rows: [[String(waiting)]],
          },
        ],
        solve: [sql(GRANT_SQL)],
        note: '못 된 신청은 반려가 아니라 기다리는 중이에요. 다른 날로 옮길 수 있게 남겨 둬요.',
      },
      {
        label: `NOTICE.md 를 "${HEADS.join('", "')}" 로 시작하는 세 줄로 바꾸고 approve.py · test_approve.py 와 함께 main 에 커밋. 근거에는 계약서 번호 (v…), 승인과 못 된 신청에는 "몇 건" (마지막 일격)`,
        hint: '건수는 `SELECT status, count(*) FROM black_reaper_requests GROUP BY status` (approved 와 pending). `echo "근거: …" > NOTICE.md`, 다음 줄부터는 `>>`, 그리고 `git add NOTICE.md approve.py test_approve.py`, `git commit -m "docs: 연차 결과와 까닭"`',
        check: [
          {
            gitFile: {
              ref: 'main',
              file: 'NOTICE.md',
              contains: [...HEADS.map((h) => `${h} `), inForce, `${ok.length}건`, `${waiting}건`],
            },
          },
          { gitSame: { ref: 'main', file: 'approve.py' } },
          { gitFile: { ref: 'main', file: 'approve.py', contains: ['left', 'sorted('] } },
          { gitFile: { ref: 'main', file: 'test_approve.py', contains: ['from approve import approve'] } },
        ],
        solve: [
          sql('SELECT status, count(*) FROM black_reaper_requests GROUP BY status'),
          ...write('NOTICE.md', [
            `근거: 근무 약속 ${inForce} (연차 ${GRANT}일, 이월 ${CARRY}일까지, 팀마다 하루 한 명)`,
            `승인: ${ok.length}건, 먼저 낸 순서대로`,
            `못 된 신청: ${waiting}건, 그날 같은 팀이 이미 쉬거나 남은 날이 없음. 다른 날로 옮길 수 있음`,
          ]),
          sh('git add NOTICE.md approve.py test_approve.py'),
          sh('git commit -m "docs: 연차 결과와 까닭"'),
        ],
        note: '안 된다는 말에도 까닭과 다른 길이 있으면 사람은 기다릴 수 있어요.',
      },
    ],
  }
})
