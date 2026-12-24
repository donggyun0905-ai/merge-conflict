import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/** 지옥회사 리드의 새 하드 업무 (H-7): 외주 코드 · 약속한 날짜 · 접을 프로젝트 · 알림 400개 · 첫 주 배포 · 끊긴 API · 감사 전날. */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const edit = (file: string, find: string, replace: string) => ({ edit: { file, find, replace } })
const csv = (head: string, rows: (string | number)[][]) => [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'
const values = (rows: string[]) => rows.join(', ')
const commit = (files: string, message: string) => [sh(`git add ${files}`), sh(`git commit -m "${message}"`)]
/** Lines written one by one into a file (`echo … > f`, then `>>`). */
const write = (file: string, lines: string[]) => lines.map((l, i) => sh(`echo "${l}" ${i ? '>>' : '>'} ${file}`))
const lineOf = (text: string, part: string) => text.split('\n').findIndex((l) => l.includes(part)) + 1

// ── 1. 외주사가 두고 간 코드 ──

export const vendorReview = dealt((pick): BlackSpec => {
  const REST = pick('20000000', '15000000', '24000000', '18000000')
  /** What the vendor wrote above the code: it moves every line number. */
  const TOP = pick('', '# 2차 납품\n', '"""외주 납품 코드."""\n\n', '# 납품: 외주사\n# 검수: 우리\n\n')
  const [UNDO, CLOSE] = pick(
    [
      ['환불 취소', 'cancel_refund'],
      ['하루 정산', 'daily_close'],
    ],
    [
      ['부분 환불', 'partial_refund'],
      ['월 정산', 'monthly_close'],
    ],
    [
      ['환불 내역', 'list_refunds'],
      ['회원 탈퇴', 'leave_member'],
    ],
    [
      ['주소 바꾸기', 'move_shipping'],
      ['하루 정산', 'daily_close'],
    ],
  )
  const VENDOR_BUG = `${TOP}import sqlite3
import urllib.request

API_KEY = 'live-9f27-do-not-share'


def find_member(db, name):
    rows = db.execute("SELECT id, name FROM members WHERE name = '" + name + "'")
    return rows.fetchall()


def refund(db, member_id, amount):
    db.execute('UPDATE wallets SET balance = balance + ? WHERE member_id = ?', (amount, member_id))
    db.commit()
    db.execute('INSERT INTO refunds VALUES (?, ?)', (member_id, amount))
    db.commit()


def shipping(order_id):
    return urllib.request.urlopen('https://ship.example/orders/' + str(order_id)).read()
`
  const VENDOR_FIX = `import os
import urllib.request

API_KEY = os.environ.get('SHIP_API_KEY', '')


def find_member(db, name):
    return db.execute('SELECT id, name FROM members WHERE name = ?', (name,)).fetchall()


def refund(db, member_id, amount):
    if amount <= 0:
        raise ValueError('환불은 0보다 커야 해요')
    with db:
        db.execute('UPDATE wallets SET balance = balance + ? WHERE member_id = ?', (amount, member_id))
        db.execute('INSERT INTO refunds VALUES (?, ?)', (member_id, amount))


def shipping(order_id):
    return urllib.request.urlopen('https://ship.example/orders/' + str(order_id), timeout=3).read()
`
  const TEST_VENDOR = `"""외주 코드 인수 시험. 실행: python3 test_vendor.py (테스트는 고치지 마세요)"""
import sqlite3

import vendor

db = sqlite3.connect(':memory:')
db.executescript('''
CREATE TABLE members (id INTEGER, name TEXT);
CREATE TABLE wallets (member_id INTEGER, balance INTEGER);
CREATE TABLE refunds (member_id INTEGER, amount INTEGER CHECK (amount < 1000000));
INSERT INTO members VALUES (1, '하빈'), (2, '리안');
INSERT INTO wallets VALUES (1, 100), (2, 100);
''')
balance = lambda: db.execute('SELECT balance FROM wallets WHERE member_id = 1').fetchone()[0]

assert vendor.find_member(db, '하빈') == [(1, '하빈')]
assert vendor.find_member(db, "x' OR '1'='1") == [], '이름 칸에 쓴 글이 명령이 되면 안 돼요 (? 로 넘겨요)'
vendor.refund(db, 1, 50)
assert balance() == 150
for amount in (2_000_000, -30, 0):
    try:
        vendor.refund(db, 1, amount)
    except Exception:
        db.rollback()
    else:
        raise AssertionError(f'{amount}원 환불이 통과했어요')
    assert balance() == 150, '환불 기록이 실패하면 지갑도 그대로여야 해요 (한 트랜잭션)'

text = open('vendor.py', encoding='utf-8').read()
assert 'live-' not in text and 'environ' in text, '키는 코드가 아니라 환경 변수에서 읽어요'
asked = {}


class Reply:
    def read(self):
        return b'ok'


def urlopen(url, timeout=None, **more):
    asked['timeout'] = timeout
    return Reply()


vendor.urllib.request.urlopen = urlopen
assert vendor.shipping(7) == b'ok'
assert asked['timeout'] and asked['timeout'] <= 10, '남의 서버를 끝없이 기다리면 안 돼요 (timeout)'
print('OK — vendor')
`
  const CONTRACT: [string, string, string][] = [
    ['회원 찾기', '있음', 'find_member'],
    ['환불', '있음', 'refund'],
    ['배송 조회', '있음', 'shipping'],
    [UNDO[0]!, '있음', UNDO[1]!],
    [CLOSE[0]!, '있음', CLOSE[1]!],
  ]
  const MISSING = CONTRACT.filter((c) => !VENDOR_BUG.includes(`def ${c[2]}(`)).map((c) => c[2])
  const FINDINGS = [
    lineOf(VENDOR_BUG, 'API_KEY ='),
    lineOf(VENDOR_BUG, "WHERE name = '"),
    lineOf(VENDOR_BUG, 'urlopen('),
  ].map(String)

  return {
    id: 'black-vendor-review',
    title: '외주사는 떠났다',
    summary:
      '잔금을 치르기 전날 받은 외주 코드. 약속한 기능이 다 있는지 세고, 위험한 줄을 짚고, 인수 시험을 통과하게 고친 뒤, 잔금을 어떻게 할지 숫자로 적는다.',
    rank: 'lead',
    skill: '코드 리뷰 · 보안 · Python',
    chapter: 'code-review',
    culture: '받은 코드는 시험을 통과해야 우리 코드가 된다',
    names: ['vendor.py', 'ACCEPT.md'],
    order:
      '외주 코드 왔어. 내일 잔금 나가니까 오늘 "검수 완료" 도장만 찍어. 읽어 볼 필요 없어. 비싸게 줬으니까 잘했겠지.',
    advice:
      '도장을 찍으면 그때부터 우리 잘못이에요. 계약서의 기능이 다 있는지, 위험한 줄은 없는지 먼저 봐요. 외주사를 혼내려는 게 아니라, 무엇이 남았는지 적어 주려는 거예요.',
    done: [
      '없는 기능이 두 개? 표에는 다 "있음" 이라며. …잔금은 다 되면 준다고 해.',
      '무엇이 되고 무엇이 남았는지 한 장이에요. 외주사도 "차라리 고맙다" 고 했어요.',
    ],
    files: {
      ...ANSWERS,
      'contract.csv': csv('기능,외주사 보고,함수', CONTRACT),
      'money.txt': `계약금: 40000000\n잔금: ${REST}\n`,
      'test_vendor.py': TEST_VENDOR,
    },
    setup: [{ git: { commits: [{ message: 'feat: 외주사 납품', files: { 'vendor.py': VENDOR_BUG } }] } }],
    steps: [
      {
        label: '계약서에는 있는데 코드에는 없는 함수 → answers/missing.txt (한 줄에 하나)',
        hint: '`grep "^def" vendor.py` 와 `cut -d, -f3 contract.csv` 를 나란히 놓고, 코드에 없는 이름을 `echo 이름 >> answers/missing.txt` 로 적어요.',
        check: [{ lines: { file: 'answers/missing.txt', equals: MISSING } }],
        solve: [sh('grep "^def" vendor.py'), sh('cat contract.csv'), ...write('answers/missing.txt', MISSING)],
        note: '보고서의 "있음" 다섯 개 중 둘은 코드에 없어요. 검수는 보고서가 아니라 물건을 보는 일이에요.',
      },
      {
        label:
          'vendor.py 의 위험한 세 줄 번호 → answers/lines.txt: 코드에 박힌 키, 글자를 이어 붙인 SQL, 끝없이 기다리는 요청',
        hint: '`cat -n vendor.py` 로 줄 번호를 봐요. 번호만 한 줄에 하나씩 적어요.',
        check: [{ lines: { file: 'answers/lines.txt', equals: FINDINGS } }],
        solve: [sh('cat -n vendor.py'), ...write('answers/lines.txt', FINDINGS)],
        note: '리뷰는 "별로예요" 가 아니라 "몇 번째 줄이, 왜" 예요. 받은 쪽이 바로 고칠 수 있게요.',
      },
      {
        label: 'vendor.py 고치기: 인수 시험 통과 (test_vendor.py)',
        hint: "키는 `os.environ.get('SHIP_API_KEY', '')`. SQL 은 `WHERE name = ?` 에 `(name,)`. 환불은 0 이하면 `raise ValueError`, 두 문장은 `with db:` 안에 함께 (commit 두 번은 지워요). urlopen 에는 `timeout=3`. `python3 test_vendor.py` 가 남은 것을 알려 줘요.",
        check: [{ pythonPass: 'test_vendor.py' }],
        solve: [edit('vendor.py', VENDOR_BUG, VENDOR_FIX), sh('python3 test_vendor.py')],
        note: '환불은 돈이 먼저 나가고 기록이 실패할 수 있었어요. 테스트가 없었다면 정산 날에야 알았을 거예요.',
      },
      {
        label: '이 키는 이미 외주사 저장소에도 있어요. 할 일을 answers/key.txt 에 한 낱말로: 삭제 / 교체 / 유지',
        hint: '코드에서 지워도 본 사람의 기억과 Git 기록에는 남아요. 이미 샌 키를 못 쓰게 하는 방법은 하나예요.',
        check: [{ answer: '교체', file: 'answers/key.txt' }],
        solve: [sh('echo 교체 > answers/key.txt')],
        note: '코드에서 지우는 것은 다음에 안 새게 하는 일이고, 이미 샌 것은 새 키로 바꿔야 끝나요.',
      },
      {
        label:
          'ACCEPT.md: "통과: ", "남은 것: ", "잔금: " 세 줄. 남은 것에는 없는 함수 이름을 모두, 잔금에는 보류할 금액 (숫자, 쉼표 없이)',
        hint: '`cat money.txt` 의 잔금을 남은 것이 다 될 때까지 보류해요. `echo "통과: …" > ACCEPT.md`, 다음 줄부터는 `>>`',
        check: [
          { file: 'ACCEPT.md', contains: '통과: ' },
          ...MISSING.map((contains) => ({ file: 'ACCEPT.md', contains })),
          { file: 'ACCEPT.md', contains: '남은 것: ' },
          { file: 'ACCEPT.md', contains: '잔금: ' },
          { file: 'ACCEPT.md', contains: REST },
        ],
        solve: [
          sh('cat money.txt'),
          ...write('ACCEPT.md', [
            '통과: 회원 찾기, 환불, 배송 조회 (인수 시험)',
            `남은 것: ${MISSING.join(', ')}`,
            `잔금: ${REST} 보류, 남은 것이 시험을 통과하면 지급`,
          ]),
        ],
        note: '"못 준다" 가 아니라 "이게 되면 준다" 예요. 끝나는 조건이 적혀 있으면 싸울 일이 줄어요.',
      },
      {
        label: 'vendor.py · test_vendor.py · ACCEPT.md 를 main 에 커밋',
        hint: '`git add vendor.py test_vendor.py ACCEPT.md` 다음 `git commit -m "fix: 외주 코드 인수"`',
        check: [
          { gitSame: { ref: 'main', file: 'vendor.py' } },
          { gitFile: { ref: 'main', file: 'vendor.py', contains: ['environ'] } },
          { gitFile: { ref: 'main', file: 'test_vendor.py', contains: ['vendor.shipping'] } },
          { gitFile: { ref: 'main', file: 'ACCEPT.md', contains: ['남은 것: '] } },
        ],
        solve: commit('vendor.py test_vendor.py ACCEPT.md', 'fix: 외주 코드 인수'),
        note: '이제 이 코드는 우리 것이에요. 시험도 같이 받았으니까요.',
      },
    ],
  }
})

// ── 2. 이미 약속해 버린 날짜 ──

export const promisedDate = dealt((pick): BlackSpec => {
  /** task, days, after, who, needed for the first release */
  const PLAN: [string, number, string, string, 'must' | 'nice'][] = [
    ['design', pick(3, 4, 2, 5), '', '그림', 'must'],
    ['api', 6, 'design', '리안', 'must'],
    ['app', pick(8, 9, 14, 10), 'design', '하빈', 'must'],
    ['payment', 5, 'api', '리안', 'must'],
    ['review-page', pick(4, 4, 4, 3), 'app', '하빈', 'nice'],
    ['link', 3, 'app payment', '리안', 'must'],
    ['event-banner', 2, 'link review-page', '하빈', 'nice'],
    ['qa', pick(4, 5, 3, 6), 'link review-page event-banner', '백야', 'must'],
  ]
  /** The day each task is done. */
  const endsOf = (rows: typeof PLAN) => {
    const end = new Map<string, number>()
    for (const [name, days, after] of rows)
      end.set(name, days + Math.max(0, ...after.split(' ').map((a) => end.get(a) ?? 0)))
    return end
  }
  const finish = (rows: typeof PLAN) => Math.max(...endsOf(rows).values())
  const ALL_DAYS = finish(PLAN)
  const MUST_DAYS = finish(PLAN.filter((p) => p[4] === 'must'))
  const PROMISED = MUST_DAYS + 1
  const NICE = PLAN.filter((p) => p[4] === 'nice').map((p) => p[0])
  /** The longest chain when everything is done. */
  const ENDS = endsOf(PLAN)
  const CHAIN = (() => {
    const end = ENDS
    const out: string[] = []
    let at = [...end].sort((a, b) => b[1] - a[1])[0]![0]
    while (at) {
      out.unshift(at)
      const before = PLAN.find((p) => p[0] === at)![2]
        .split(' ')
        .filter(Boolean)
      at = before.sort((a, b) => end.get(b)! - end.get(a)!)[0] ?? ''
    }
    return out
  })()
  const PLAN_BUG = `    return sum(t['days'] for t in tasks.values())
`
  const PLAN_FIX = `    done = {}

    def end(name):
        if name not in done:
            t = tasks[name]
            done[name] = t['days'] + max((end(a) for a in t['after'] if a in tasks), default=0)
        return done[name]

    return max((end(name) for name in tasks), default=0)
`
  const PLAN_PY = `"""며칠 걸리나. 실행: python3 plan.py [must]  (must: 꼭 필요한 일만)"""
import csv
import sys


def days_needed(tasks):
    """tasks: {이름: {'days': 일수, 'after': [먼저 끝나야 하는 일]}}.

    서로 기다리지 않는 일은 함께 해요. 목록에 없는 앞일은 없는 셈 쳐요.
    """
${PLAN_BUG}

def read(path, only_must=False):
    with open(path, encoding='utf-8') as f:
        return {
            r['task']: {'days': int(r['days']), 'after': r['after'].split()}
            for r in csv.DictReader(f)
            if not only_must or r['need'] == 'must'
        }


if __name__ == '__main__':
    print(days_needed(read('plan.csv', 'must' in sys.argv[1:])))
`
  const TEST_PLAN = `"""plan.py 테스트. 실행: python3 test_plan.py (테스트는 고치지 마세요)"""
from plan import days_needed


def t(days, *after):
    return {'days': days, 'after': list(after)}


assert days_needed({}) == 0
assert days_needed({'a': t(3), 'b': t(5)}) == 5, '서로 기다리지 않으면 함께 해요'
assert days_needed({'c': t(2, 'b', 'a'), 'a': t(3), 'b': t(5, 'a')}) == 10, '가장 긴 줄이 걸리는 날이에요'
assert days_needed({'b': t(5, '뺀-일')}) == 5, '목록에서 뺀 일은 기다리지 않아요'
print('OK — plan')
`

  return {
    id: 'black-promised-date',
    title: '이미 약속한 날짜',
    summary: `실장이 묻지도 않고 ${PROMISED}일 뒤 출시를 약속했다. ⟦가장 긴 줄을 찾아 정말 며칠이 걸리는지 셈하고, 사람을 더 붙여도 줄지 않는 까닭을 보이고,¦정말 며칠이 걸리는지, 사람을 더 붙이면 줄어드는지 셈하고,⟧ 지킬 수 있는 안 둘을 만들어 다시 이야기한다.`,
    rank: 'lead',
    skill: '일정 · 협상 · Python',
    chapter: 'lead-planning',
    culture: '날짜는 팀이 셈한 뒤에 약속한다',
    names: ['plan.py', 'OFFER.md'],
    order: `고객사에 ${PROMISED}일 뒤에 다 나온다고 했어. 이미 말했으니까 못 바꿔. 사람 둘 더 붙여 줄게. 그럼 반으로 줄지?`,
    advice:
      '사람을 늘려도 앞일을 기다리는 줄은 안 줄어요. 가장 긴 줄이 며칠인지 보고, "안 돼요" 대신 "이 날짜면 이만큼, 다 하려면 이 날짜" 두 가지를 들고 가요.',
    done: [
      '…고객사가 첫 번째 안이 좋대. 배너는 자기들도 필요 없었대. 나는 왜 약속했지?',
      '날짜를 지켰어요. 밤을 새워서가 아니라, 무엇이 꼭 필요한지 물어봐서요.',
    ],
    files: {
      ...ANSWERS,
      'plan.csv': csv('task,days,after,who,need', PLAN),
      'test_plan.py': TEST_PLAN,
    },
    setup: [{ git: { commits: [{ message: 'docs: 일정', files: { 'plan.py': PLAN_PY } }] } }],
    steps: [
      {
        label:
          'plan.py 고치기: ⟦함께 할 수 있는 일은 함께, 가장 긴 줄의 날수¦모든 일을 한 줄로 세워 더한다⟧ (test_plan.py)',
        hint: '어떤 일이 끝나는 날 = 그 일의 날수 + 앞일들이 끝나는 날 중 가장 늦은 것. 자기를 부르는 함수 `end(name)` 로 쓰고 `max(..., default=0)`. 목록에 없는 앞일은 `if a in tasks` 로 걸러요. `python3 test_plan.py`',
        check: [{ pythonPass: 'test_plan.py' }],
        solve: [edit('plan.py', PLAN_BUG, PLAN_FIX), sh('python3 test_plan.py')],
        note: '모두 더하면 한 사람이 할 때의 날수예요. 팀의 날수는 가장 긴 줄 (크리티컬 패스) 이 정해요.',
      },
      {
        label: '전부 하면 며칠 → answers/all.txt, 꼭 필요한 일만 하면 며칠 → answers/must.txt',
        hint: '`python3 plan.py > answers/all.txt` 와 `python3 plan.py must > answers/must.txt`',
        check: [
          { answer: String(ALL_DAYS), file: 'answers/all.txt' },
          { answer: String(MUST_DAYS), file: 'answers/must.txt' },
        ],
        solve: [sh('python3 plan.py > answers/all.txt'), sh('python3 plan.py must > answers/must.txt')],
        note: `전부는 ${ALL_DAYS}일, 꼭 필요한 것만이면 ${MUST_DAYS}일. 약속한 날은 ${PROMISED}일이에요.`,
      },
      {
        label: '전부 할 때 가장 긴 줄에 있는 일들 → answers/chain.txt (한 줄에 하나)',
        hint: `\`cat plan.csv\` 의 맨 끝 qa 부터 거꾸로, 앞일 중 가장 늦게 끝나는 것을 따라가요.⟦ ${[...ENDS]
          .filter(([n]) => n !== 'qa')
          .map(([n, d]) => `${n} ${d}일`)
          .join(', ')}에 끝나요.⟧`,
        check: [{ lines: { file: 'answers/chain.txt', equals: CHAIN } }],
        solve: [sh('cat plan.csv'), ...write('answers/chain.txt', CHAIN)],
        note: '이 줄에 없는 일은 하루 이틀 늦어도 출시가 안 늦어요. 반대로 이 줄의 하루는 그대로 출시의 하루예요.',
      },
      {
        label:
          'api 에 사람을 더 붙여 이틀로 줄이면 전부 하는 데 며칠 → answers/more.txt (셈이 끝나면 plan.csv 는 원래대로)',
        hint: '복사본으로 해 봐요: `cp plan.csv keep.csv`, `sed -i "s/^api,6/api,2/" plan.csv`, `python3 plan.py > answers/more.txt`, `mv keep.csv plan.csv` (원래대로)',
        check: [
          {
            answer: String(finish(PLAN.map((p) => (p[0] === 'api' ? [p[0], 2, p[2], p[3], p[4]] : p)))),
            file: 'answers/more.txt',
          },
          { file: 'plan.csv', contains: 'api,6,' },
        ],
        solve: [
          sh('cp plan.csv keep.csv'),
          sh('sed -i "s/^api,6/api,2/" plan.csv'),
          sh('python3 plan.py > answers/more.txt'),
          sh('mv keep.csv plan.csv'),
        ],
        note: '나흘을 줄인 일이 출시를 며칠이나 당겼는지 보세요. 사람을 붙이는 자리가 어디냐가 몇 명이냐보다 중요해요.',
      },
      {
        label:
          'OFFER.md: "1안: " (약속한 날수, 뺄 일의 이름 둘을 모두) 과 "2안: " (전부, 걸리는 날수) 와 "추천: " 세 줄',
        hint: `\`grep nice plan.csv\` 의 두 일을 나중으로 미루는 것이 1안이에요. \`echo "1안: ${PROMISED}일, …" > OFFER.md\`, 다음 줄부터는 \`>>\``,
        check: [
          ...['1안: ', '2안: ', '추천: ', ...NICE, `${PROMISED}일`, `${ALL_DAYS}일`].map((contains) => ({
            file: 'OFFER.md',
            contains,
          })),
        ],
        solve: [
          sh('grep nice plan.csv'),
          ...write('OFFER.md', [
            `1안: ${PROMISED}일, ${NICE.join(' 와 ')} 는 다음 출시로`,
            `2안: ${ALL_DAYS}일, 전부`,
            '추천: 1안. 하루 남는 여유는 qa 에 써요',
          ]),
        ],
        note: '안 된다는 말로 끝나면 날짜 싸움이 되고, 고를 수 있는 안을 주면 무엇이 중요한지 이야기하게 돼요.',
      },
      {
        label: 'plan.py · test_plan.py · plan.csv · OFFER.md 를 main 에 커밋',
        hint: '`git add plan.py test_plan.py plan.csv OFFER.md` 다음 `git commit -m "docs: 다시 셈한 일정"`',
        check: [
          { gitSame: { ref: 'main', file: 'plan.py' } },
          { gitFile: { ref: 'main', file: 'test_plan.py', contains: ['days_needed'] } },
          { gitFile: { ref: 'main', file: 'plan.csv', contains: ['api,6,'] } },
          { gitFile: { ref: 'main', file: 'OFFER.md', contains: ['1안: ', '2안: '] } },
        ],
        solve: commit('plan.py test_plan.py plan.csv OFFER.md', 'docs: 다시 셈한 일정'),
        note: '다음 약속 전에 돌려 볼 셈틀이 생겼어요.',
      },
    ],
  }
})

// ── 3. 접자고 말하기 ──

export const sunkCost = dealt((pick): BlackSpec => {
  const SPENT = pick(340_000_000, 420_000_000, 280_000_000, 370_000_000)
  const SPENT_WORDS = pick('3억 4천', '4억 2천', '2억 8천', '3억 7천')
  const BOSS_USERS = 12_000
  /** Eight weeks of people who came back: signups look fine, staying does not. */
  const WEEKS = Array.from({ length: 8 }, (_, w) => ({
    week: w + 1,
    signups: pick(900, 1000, 850, 950) + w * 60,
    back: Math.round(90 - w * 9),
  }))
  const COST = pick(28_000_000, 31_000_000, 24_000_000, 35_000_000)
  const EARN = pick(3_100, 2_900, 3_300, 3_000)
  const LAST = WEEKS[7]!
  const PAYING = pick(260, 310, 220, 280)
  const MONTH_LOSS = COST - PAYING * EARN
  const SUNK_SQL = `DROP TABLE IF EXISTS black_sunk_weeks, black_sunk_users;
CREATE TABLE black_sunk_weeks (week int PRIMARY KEY, signups int NOT NULL, came_back int NOT NULL);
INSERT INTO black_sunk_weeks VALUES ${values(WEEKS.map((w) => `(${w.week}, ${w.signups}, ${w.back})`))};
CREATE TABLE black_sunk_users (id int PRIMARY KEY, plan text NOT NULL, prepaid_months int NOT NULL);
INSERT INTO black_sunk_users SELECT g, CASE WHEN g <= ${PAYING} THEN 'paid' ELSE 'free' END, CASE WHEN g <= ${PAYING} THEN g % 4 ELSE 0 END FROM generate_series(1, 900) g;`
  const PREPAID = Array.from({ length: PAYING }, (_, i) => (i + 1) % 4).reduce((a, b) => a + b, 0)
  const RATE = (w: (typeof WEEKS)[number]) => (Math.round((w.back * 1000) / w.signups) / 10).toFixed(1)
  const CLOSE_LINES = ['결론: ', '근거: ', '이미 쓴 돈: ', '손님께: ', '팀은: ']

  return {
    id: 'black-sunk-cost',
    title: '아까워서 못 접는 프로젝트',
    summary:
      '가입자만 자랑하는 서비스가 달마다 돈을 태운다. 남는 손님과 매달의 손해를 셈하고, 이미 쓴 돈을 빼고 판단해, 손님과 팀을 지키며 접는 길을 제안한다.',
    rank: 'lead',
    skill: '의사결정 · SQL · 지표',
    chapter: 'lead-metrics',
    culture: '이미 쓴 돈은 앞으로 쓸 이유가 되지 않는다',
    names: ['DECISION.md'],
    order: `악마의 다이어리, ${SPENT_WORDS}이나 들었어. 접는다는 말은 꺼내지도 마. 가입자는 늘고 있잖아! 사람 셋 더 넣고 여섯 달만 더 해 봐.`,
    advice: `${SPENT_WORDS}은 계속해도 접어도 돌아오지 않아요. 그러니 저울에 올리지 않아요. 볼 것은 앞으로예요: 들어온 사람이 다음 주에도 오는지, 달마다 얼마가 나가는지.`,
    done: [
      '…내 첫 프로젝트였어. 아까워서 못 접은 게 아니라, 틀렸다는 말이 하기 싫었나 봐.',
      '손님께 돈을 돌려드리고, 팀은 다음 일로 갔어요. 잘 접는 것도 리드의 일이에요.',
    ],
    files: {
      ...ANSWERS,
      'cost.txt': `지금까지 쓴 돈: ${SPENT}\n달마다 드는 돈: ${COST}\n유료 손님 한 명이 한 달에 내는 돈: ${EARN}\n`,
    },
    setup: [
      { git: { commits: [{ message: 'docs: 악마의 다이어리', files: { 'README.md': '# 악마의 다이어리\n' } }] } },
      { sql: SUNK_SQL },
    ],
    steps: [
      {
        label: '첫 주와 마지막 주에 다시 온 비율 (%, 소수 한 자리) → answers/stay.txt 두 줄',
        hint: '`SELECT week, round(100.0 * came_back / signups, 1) FROM black_sunk_weeks ORDER BY week` 의 1주와 8주 숫자를 (소수 한 자리까지) 한 줄에 하나씩 적어요.',
        check: [{ lines: { file: 'answers/stay.txt', equals: [RATE(WEEKS[0]!), RATE(LAST)] } }],
        solve: [
          sql('SELECT week, round(100.0 * came_back / signups, 1) FROM black_sunk_weeks ORDER BY week'),
          ...write('answers/stay.txt', [RATE(WEEKS[0]!), RATE(LAST)]),
        ],
        note: '가입은 늘고 있는 게 맞아요. 그런데 백 명이 오면 이제 두 명만 남아요. 늘어나는 숫자만 고르면 무엇이든 잘되는 것처럼 보여요.',
      },
      {
        label: '달마다 나는 손해 (원, 숫자만) → answers/loss.txt',
        hint: "유료 손님은 `SELECT count(*) FROM black_sunk_users WHERE plan = 'paid'`, 돈은 `cat cost.txt`. 드는 돈 − 손님 수 × 한 명이 내는 돈.",
        check: [{ answer: String(MONTH_LOSS), file: 'answers/loss.txt' }],
        solve: [
          sql("SELECT count(*) FROM black_sunk_users WHERE plan = 'paid'"),
          sh('cat cost.txt'),
          sh(`python3 -c "print(${COST} - ${PAYING} * ${EARN})" > answers/loss.txt`),
        ],
        note: '가만히 있으면 달마다 나가는 돈이에요. 아까운 것은 이미 쓴 돈이 아니라 다음 달의 이 돈이에요.',
      },
      {
        label: '손해가 안 나려면 필요한 유료 손님 수 (올림) → answers/need.txt',
        hint: `드는 돈 ÷ 한 명이 내는 돈: \`python3 -c "import math; print(math.ceil(${COST} / ${EARN}))"\``,
        check: [{ answer: String(Math.ceil(COST / EARN)), file: 'answers/need.txt' }],
        solve: [sh(`python3 -c "import math; print(math.ceil(${COST} / ${EARN}))" > answers/need.txt`)],
        note: `지금은 ${PAYING}명이에요. 서른 배가 넘어야 겨우 0 이에요. 사람을 셋 더 넣으면 이 숫자는 더 커져요.`,
      },
      {
        label: '접을 때 유료 손님께 돌려드릴 돈 (미리 낸 달 수 × 한 달 값, 원) → answers/back.txt',
        hint: `\`SELECT sum(prepaid_months) * ${EARN} FROM black_sunk_users\``,
        check: [{ answer: String(PREPAID * EARN), file: 'answers/back.txt' }],
        solve: [
          sql(`SELECT sum(prepaid_months) * ${EARN} FROM black_sunk_users`),
          sh(`echo ${PREPAID * EARN} > answers/back.txt`),
        ],
        note: '접는 데에도 값이 있어요. 숨기지 않고 셈에 넣어요. 그래도 한 달 손해보다 훨씬 작아요.',
      },
      {
        label: `DECISION.md 다섯 줄: "${CLOSE_LINES.map((l) => l.trim()).join('", "')}". 근거에는 달마다 나는 손해 (숫자), 손님께에는 돌려드릴 돈 (숫자), 이미 쓴 돈에는 "판단에서 뺌"`,
        hint: '`echo "결론: …" > DECISION.md`, 다음 줄부터는 `>>`. 숫자는 앞에서 구한 것을 쉼표 없이 적어요.',
        check: [
          ...CLOSE_LINES.map((contains) => ({ file: 'DECISION.md', contains })),
          { file: 'DECISION.md', contains: String(MONTH_LOSS) },
          { file: 'DECISION.md', contains: String(PREPAID * EARN) },
          { file: 'DECISION.md', contains: '이미 쓴 돈: 판단에서 뺌' },
        ],
        solve: write('DECISION.md', [
          '결론: 다음 달 말에 접어요',
          `근거: 달마다 ${MONTH_LOSS}원 손해, 다시 오는 손님 ${RATE(LAST)}%`,
          '이미 쓴 돈: 판단에서 뺌 (어느 쪽이든 돌아오지 않아요)',
          `손님께: 한 달 전에 알리고 ${PREPAID * EARN}원을 돌려드려요. 쓴 일기는 내려받게 해요`,
          '팀은: 정산팀으로, 배운 것은 회고로 남겨요',
        ]),
        note: '"실패했다" 가 아니라 "언제, 왜, 누구를 어떻게 지키며" 예요. 접는 문서에 사람이 두 번 나와요.',
      },
      {
        label: 'DECISION.md 를 main 에 커밋',
        hint: '`git add DECISION.md` 다음 `git commit -m "docs: 접는 결정"`',
        check: [{ gitFile: { ref: 'main', file: 'DECISION.md', contains: CLOSE_LINES } }],
        solve: commit('DECISION.md', 'docs: 접는 결정'),
        note: `나중에 "그때 가입자가 ${BOSS_USERS}명이었는데" 라는 말이 나오면 이 숫자들을 열어 봐요.`,
      },
    ],
  }
})

// ── 4. 하루 400개의 알림 ──

export const alertDiet = dealt((pick): BlackSpec => {
  /** rule, how many a day, needs a person right now, how it usually ends */
  const RULES: [string, number, 'yes' | 'no', string][] = [
    ['cpu-over-70', pick(164, 152, 171, 143), 'no', '저절로 내려감'],
    ['pay-fail', pick(3, 4, 2, 5), 'yes', '롤백'],
    ['disk-over-80', pick(58, 66, 49, 71), 'no', '아침에 정리'],
    ['queue-delay', pick(5, 7, 6, 4), 'yes', '일꾼 늘림'],
    ['login-slow', pick(92, 88, 94, 97), 'no', '저절로 내려감'],
    ['db-down', pick(1, 2, 2, 3), 'yes', '바로 전환'],
    ['cert-soon', pick(77, 81, 76, 77), 'no', '30일 전부터 매시간'],
  ]
  const TOTAL_ALERTS = RULES.reduce((n, r) => n + r[1], 0)
  const REAL_ALERTS = RULES.filter((r) => r[2] === 'yes').reduce((n, r) => n + r[1], 0)
  const GROUP_BUG = `    return list(alerts)
`
  const GROUP_FIX = `    out, open_at = [], {}
    for at, rule, host in alerts:
        kept = open_at.get(rule)
        if kept is None or at - kept['at'] >= WINDOW:
            kept = {'at': at, 'rule': rule, 'hosts': []}
            open_at[rule] = kept
            out.append(kept)
        if host not in kept['hosts']:
            kept['hosts'].append(host)
    return out
`
  const GROUP_PY = `"""같은 까닭의 알림을 하나로 묶기."""

WINDOW = 300


def group(alerts):
    """alerts: 시각순 [(초, 규칙, 서버)].

    같은 규칙이 처음 울린 때부터 WINDOW 초가 되기 전까지는 하나로 묶어요.
    [{'at': 처음 울린 때, 'rule': 규칙, 'hosts': [울린 서버, 겹치지 않게, 온 순서]}]
    """
${GROUP_BUG}`
  const TEST_GROUP = `"""group.py 테스트. 실행: python3 test_group.py (테스트는 고치지 마세요)"""
from group import group

out = group([(0, 'db', 'a'), (10, 'db', 'b'), (20, 'pay', 'a'), (30, 'db', 'a'), (299, 'db', 'c'), (300, 'db', 'a')])
assert [(g['at'], g['rule'], g['hosts']) for g in out] == [
    (0, 'db', ['a', 'b', 'c']),
    (20, 'pay', ['a']),
    (300, 'db', ['a']),
], out
storm = [(i, 'net', f'web-{i % 40}') for i in range(200)]
assert len(group(storm)) == 1 and len(group(storm)[0]['hosts']) == 40, '서버 40대가 함께 울면 알림은 하나, 서버 이름은 40개'
assert group([]) == []
print('OK — group')
`

  const TEST_ESCALATE = `"""answers/escalate.txt 확인. 실행: python3 test_escalate.py"""
minutes = int(open('answers/escalate.txt', encoding='utf-8').read().strip())
assert 5 <= minutes <= 15, '5분에서 15분 사이로 정해요'
print('OK — escalate')
`

  return {
    id: 'black-alert-diet',
    title: '하루 400개의 알림',
    summary: `하루 ${TOTAL_ALERTS}개가 울려서 아무도 안 보는 알림방. 지금 사람이 필요한 것만 남기고, 나머지는 아침 모음으로 옮기고, 함께 터진 것은 하나로 묶는다.`,
    rank: 'lead',
    skill: 'SRE · 알림 · Python',
    chapter: 'incident-alerts',
    culture: '알림이 울리면 할 일이 있다',
    names: ['routes.csv', 'group.py', 'ALERTS.md'],
    order: '지난주 결제 장애 알림을 아무도 못 봤대. 그러니까 알림을 더 늘려. 전부 다 울리게 하면 하나는 보겠지.',
    advice:
      '못 본 게 아니라 안 보게 된 거예요. 하루 400개면 1분에 하나씩 낮 내내 울려요. 울렸을 때 지금 할 일이 있는지, 그 하나만 물어봐요.',
    done: [
      `${TOTAL_ALERTS}개가 ${REAL_ALERTS}개로? 오늘 방이 조용해서 고장 난 줄 알았잖아.`,
      '오늘 울린 알림에는 1분 만에 답이 달렸어요. 조용해지니까 소리가 들려요.',
    ],
    files: {
      ...ANSWERS,
      'alerts.csv': csv('rule,per_day,act_now,how_it_ends', RULES),
      'test_group.py': TEST_GROUP,
      'test_escalate.py': TEST_ESCALATE,
    },
    setup: [{ git: { commits: [{ message: 'feat: 알림', files: { 'group.py': GROUP_PY } }] } }],
    steps: [
      {
        label:
          '하루에 울리는 알림 수 → answers/total.txt, 그중 지금 할 일이 있는 (act_now = yes) 수 → answers/real.txt',
        hint: "`awk -F, 'NR > 1 {s += $2} END {print s}' alerts.csv` 와 `awk -F, '$3 == \"yes\" {s += $2} END {print s}' alerts.csv`",
        check: [
          { answer: String(TOTAL_ALERTS), file: 'answers/total.txt' },
          { answer: String(REAL_ALERTS), file: 'answers/real.txt' },
        ],
        solve: [
          sh("awk -F, 'NR > 1 {s += $2} END {print s}' alerts.csv > answers/total.txt"),
          sh(`awk -F, '$3 == "yes" {s += $2} END {print s}' alerts.csv > answers/real.txt`),
        ],
        note: `${Math.round(TOTAL_ALERTS / REAL_ALERTS)}번 중 한 번만 진짜였어요. 이러면 사람은 배워요. "안 봐도 된다" 고.`,
      },
      {
        label: 'routes.csv: 규칙마다 한 줄, "규칙,보낼 곳". 지금 할 일이 있으면 page, 없으면 morning',
        hint: '`awk -F, \'NR > 1 {print $1 "," ($3 == "yes" ? "page" : "morning")}\' alerts.csv > routes.csv`',
        check: [
          { lines: { file: 'routes.csv', equals: RULES.map((r) => `${r[0]},${r[2] === 'yes' ? 'page' : 'morning'}`) } },
        ],
        solve: [
          sh(`awk -F, 'NR > 1 {print $1 "," ($3 == "yes" ? "page" : "morning")}' alerts.csv > routes.csv`),
          sh('cat routes.csv'),
        ],
        note: '지우지 않고 옮겼어요. 디스크와 인증서는 중요하지만 새벽에 중요한 건 아니에요. 아침에 한 번 모아서 봐요.',
      },
      {
        label: 'group.py 고치기: ⟦함께 터진 같은 알림은 하나로¦한 가지 일에 수십 번 울린다⟧ (test_group.py)',
        hint: "규칙마다 마지막으로 연 묶음을 dict 에 기억해요. 없거나 `at - kept['at'] >= WINDOW` 이면 새 묶음을 만들어 결과에 넣고, 서버 이름은 없을 때만 더해요. `python3 test_group.py`",
        check: [{ pythonPass: 'test_group.py' }],
        solve: [edit('group.py', GROUP_BUG, GROUP_FIX), sh('python3 test_group.py')],
        note: '네트워크가 끊기면 서버 마흔 대가 함께 울어요. 까닭은 하나인데요. 하나로 묶고 어디인지만 붙여요.',
      },
      {
        label: 'ALERTS.md: page 로 가는 규칙마다 한 줄씩 "규칙: 울리면 할 일" (세 줄)',
        hint: '`grep page routes.csv` 의 규칙 셋이에요. 무엇을 할지는 `alerts.csv` 의 마지막 칸을 봐요. `echo "pay-fail: …" > ALERTS.md`, 다음 줄부터는 `>>`',
        check: RULES.filter((r) => r[2] === 'yes').map((r) => ({ file: 'ALERTS.md', contains: `${r[0]}: ` })),
        solve: [
          sh('grep page routes.csv'),
          ...write(
            'ALERTS.md',
            RULES.filter((r) => r[2] === 'yes').map((r) => `${r[0]}: ${r[3]}`),
          ),
        ],
        note: '할 일을 못 적는 알림은 울릴 자격이 없어요. 새 알림을 만들 때도 이 줄부터 써요.',
      },
      {
        label:
          '알림을 받을 사람이 몇 분 안에 "봤음" 을 누르지 않으면 다음 사람에게 넘길까 → answers/escalate.txt (분, 5 ~ 15 사이 숫자. 적고 나서 python3 test_escalate.py)',
        hint: '너무 짧으면 화장실도 못 가고, 너무 길면 지난주처럼 돼요. 많이 쓰는 값은 5, 10, 15 예요. `echo 10 > answers/escalate.txt` 다음 `python3 test_escalate.py`',
        check: [{ pythonPass: 'test_escalate.py' }],
        solve: [sh('echo 10 > answers/escalate.txt'), sh('python3 test_escalate.py')],
        note: '한 사람이 못 볼 수도 있어요. 사람을 탓하지 않고 다음 사람에게 넘어가게 만들어요.',
      },
      {
        label: 'routes.csv · group.py · test_group.py · ALERTS.md 를 main 에 커밋',
        hint: '`git add routes.csv group.py test_group.py ALERTS.md` 다음 `git commit -m "feat: 알림 줄이기"`',
        check: [
          { gitSame: { ref: 'main', file: 'group.py' } },
          { gitFile: { ref: 'main', file: 'routes.csv', contains: ['pay-fail,page', 'cpu-over-70,morning'] } },
          { gitFile: { ref: 'main', file: 'test_group.py', contains: ['storm'] } },
          { gitFile: { ref: 'main', file: 'ALERTS.md', contains: ['db-down: '] } },
        ],
        solve: commit('routes.csv group.py test_group.py ALERTS.md', 'feat: 알림 줄이기'),
        note: '한 달 뒤에 다시 세어 봐요. 알림은 가만두면 또 늘어나요.',
      },
    ],
  }
})
// ── 5. 신입의 첫 주 ──

export const firstWeek = dealt((pick): BlackSpec => {
  /** step, minutes it took the last three people, blocked waiting for someone */
  const JOIN = [
    ['노트북 받기', 60, 45, 60, '아니요'],
    ['저장소 권한', 1440, 2880, 960, '실장 승인'],
    ['설치 문서 따라 하기', 480, 600, 540, '문서가 틀림'],
    ['첫 화면 띄우기', ...pick([120, 90, 150], [300, 240, 360], [120, 90, 150], [150, 120, 90]), '아니요'],
    ['코드 설명 듣기', ...pick([180, 240, 180], [300, 420, 360], [900, 960, 840], [480, 360, 420]), '아니요'],
    ['첫 배포', 4320, 7200, 5760, '맡길 만한 작은 일이 없음'],
  ] as [string, number, number, number, string][]
  const JOIN_AVG = JOIN.map((j) => [j[0], (j[1] + j[2] + j[3]) / 3] as const)
  const WAITS = JOIN.filter((j) => j[4] !== '아니요').map((j) => j[0])
  const WAIT_SHARE = Math.floor(
    (JOIN_AVG.filter((j) => WAITS.includes(j[0])).reduce((n, j) => n + j[1], 0) * 100) /
      JOIN_AVG.reduce((n, j) => n + j[1], 0),
  )
  const SETUP_BUG = `NEED = ['.env', 'data']


def setup(root):
    os.mkdir(os.path.join(root, 'data'))
    open(os.path.join(root, '.env'), 'w').write('PORT=\\n')
`
  const SETUP_FIX = `NEED = ['.env', 'data']


def setup(root):
    os.makedirs(os.path.join(root, 'data'), exist_ok=True)
    env = os.path.join(root, '.env')
    if not os.path.exists(env):
        with open(os.path.join(root, '.env.example'), encoding='utf-8') as f:
            text = f.read()
        with open(env, 'w', encoding='utf-8') as f:
            f.write(text)
    return [name for name in NEED if not os.path.exists(os.path.join(root, name))]
`
  const SETUP_PY = `"""새로 온 사람의 PC 를 한 번에 준비해요: python3 setup_dev.py

- data 폴더를 만들고, .env.example 을 .env 로 복사해요.
- 몇 번을 다시 돌려도 괜찮고, 이미 고쳐 쓴 .env 는 건드리지 않아요.
- 빠진 것의 이름 목록을 돌려줘요 (다 있으면 []).
"""
import os

${SETUP_BUG}

if __name__ == '__main__':
    missing = setup('.')
    print('준비 끝' if not missing else f'빠진 것: {missing}')
`
  const TEST_SETUP = `"""setup_dev.py 테스트. 실행: python3 test_setup.py (테스트는 고치지 마세요)"""
import os
import tempfile

from setup_dev import setup

root = tempfile.mkdtemp()
example = os.path.join(root, '.env.example')
env = os.path.join(root, '.env')
open(example, 'w').write('PORT=8080\\nDB=local\\n')
assert setup(root) == []
assert open(env).read() == 'PORT=8080\\nDB=local\\n', '.env.example 의 내용이 그대로 있어야 해요'
assert os.path.isdir(os.path.join(root, 'data'))
open(env, 'w').write('PORT=9999\\n')
assert setup(root) == [], '두 번 돌려도 괜찮아야 해요'
assert open(env).read() == 'PORT=9999\\n', '이미 고쳐 쓴 .env 를 덮어쓰면 안 돼요'
print('OK — setup')
`
  /** title, hours, risk, someone to ask */
  const FIRSTS: [string, number, string, string][] = [
    ['결제 모듈 새로 짜기', 80, '높음', '없음'],
    ['로그인 오류 문구 고치기', pick(3, 3, 12, 3), '낮음', pick('하빈', '하빈', '하빈', '없음')],
    ['정산 표 옮기기', 24, '높음', '리안'],
    ['도움말 링크 고치기', 2, '낮음', pick('없음', '사윤', '없음', '사윤')],
    ['배너 닫기 버튼', 4, '낮음', '안나'],
  ]
  const FIRST_OK = FIRSTS.filter((f) => f[1] <= 4 && f[2] === '낮음' && f[3] !== '없음').map((f) => f[0])
  const WEEK = ['첫날: ', '둘째 날: ', '셋째 날: ', '넷째 날: ', '다섯째 날: ']

  return {
    id: 'black-first-week',
    title: '첫 주에 배포하기',
    summary:
      '신입이 첫 배포까지 평균 엿새 가까이 걸린다. 어디서 기다리는지 재고, 준비를 명령 하나로 만들고, 작고 안전한 첫 일을 골라 닷새 계획을 짠다.',
    rank: 'lead',
    skill: 'Python · 팀 온보딩',
    chapter: 'lead-onboarding-plan',
    culture: '새로 온 사람은 첫 주에 배포한다',
    names: ['setup_dev.py', 'FIRST_WEEK.md'],
    order: '내일 신입 온다. 자리만 주고 알아서 하라고 해. 우리 때는 다 그렇게 컸어. 한 달 안에 못 하면 안 맞는 거고.',
    advice:
      '느린 건 신입이 아니라 기다림이에요. 지난 세 사람이 어디서 몇 분을 썼는지 적어 뒀어요. 일한 시간과 기다린 시간을 나눠 봐요.',
    done: [
      '신입이 사흘째에 배포했다고? 나는 첫 배포를 1년 차에… 아니다.',
      '배너 닫기 버튼 하나였는데, 본인은 온 회사에 자랑했어요. 그 얼굴이면 충분해요.',
    ],
    files: {
      ...ANSWERS,
      'join.csv': csv('step,first_min,second_min,third_min,waiting', JOIN),
      'todo.csv': csv('title,hours,risk,ask', FIRSTS),
      'test_setup.py': TEST_SETUP,
    },
    setup: [
      {
        git: {
          commits: [
            {
              message: 'chore: 준비 도구',
              files: { 'setup_dev.py': SETUP_PY, '.env.example': 'PORT=8080\nDB=local\n' },
            },
          ],
        },
      },
    ],
    steps: [
      {
        label: '일이 아니라 기다림이었던 (waiting 이 "아니요" 가 아닌) 단계 → answers/waits.txt (한 줄에 하나)',
        hint: '`awk -F, \'NR > 1 && $5 != "아니요" {print $1}\' join.csv > answers/waits.txt`',
        check: [{ lines: { file: 'answers/waits.txt', equals: WAITS } }],
        solve: [sh('cat join.csv'), sh(`awk -F, 'NR > 1 && $5 != "아니요" {print $1}' join.csv > answers/waits.txt`)],
        note: '승인, 틀린 문서, 맡길 일 없음. 셋 다 신입이 고칠 수 없는 것들이에요.',
      },
      {
        label: '첫 배포까지의 시간 중 그 기다림이 몇 % (소수점 아래 버림) → answers/share.txt',
        hint: '`awk -F, \'NR > 1 {t = $2 + $3 + $4; s += t; if ($5 != "아니요") w += t} END {print int(w * 100 / s)}\' join.csv`',
        check: [{ answer: String(WAIT_SHARE), file: 'answers/share.txt' }],
        solve: [
          sh(
            `awk -F, 'NR > 1 {t = $2 + $3 + $4; s += t; if ($5 != "아니요") w += t} END {print int(w * 100 / s)}' join.csv > answers/share.txt`,
          ),
        ],
        note: '열심히 하라는 말로 줄일 수 있는 시간은 나머지 조금뿐이에요.',
      },
      {
        label:
          'setup_dev.py 고치기: ⟦명령 하나로 준비, 몇 번 돌려도 안전하게¦두 번 돌리면 죽거나, 적어 둔 설정을 지운다⟧ (test_setup.py)',
        hint: '`os.makedirs(..., exist_ok=True)` 로 폴더를 만들고, `.env` 가 없을 때만 `.env.example` 의 글을 옮겨 써요. 끝에 `NEED` 중 아직 없는 것의 목록을 돌려줘요. `python3 test_setup.py`',
        check: [{ pythonPass: 'test_setup.py' }],
        solve: [edit('setup_dev.py', SETUP_BUG, SETUP_FIX), sh('python3 test_setup.py')],
        note: '문서 열두 쪽이 명령 하나가 됐어요. 문서는 낡지만, 매번 돌리는 명령은 고장 나면 바로 알아요.',
      },
      {
        label: '첫 일로 좋은 것 → answers/first.txt (4시간 안, 위험 낮음, 물어볼 사람 있음. 한 줄에 하나)',
        hint: '`awk -F, \'NR > 1 && $2 <= 4 && $3 == "낮음" && $4 != "없음" {print $1}\' todo.csv > answers/first.txt`',
        check: [{ lines: { file: 'answers/first.txt', equals: FIRST_OK } }],
        solve: [
          sh(`awk -F, 'NR > 1 && $2 <= 4 && $3 == "낮음" && $4 != "없음" {print $1}' todo.csv > answers/first.txt`),
        ],
        note: '작아도 진짜 손님에게 나가는 일이에요. 연습 문제보다 버튼 하나를 배포하는 게 더 많이 가르쳐요.',
      },
      {
        label: `FIRST_WEEK.md 다섯 줄: "${WEEK.map((w) => w.trim()).join('", "')}". 첫날에는 "저장소 권한" 을 미리, 어딘가에 "첫 일: 이름"`,
        hint: '권한은 오기 전에 만들어 둬요. `echo "첫날: 저장소 권한은 미리, python3 setup_dev.py" > FIRST_WEEK.md`, 다음 줄부터는 `>>`',
        check: [
          ...WEEK.map((contains) => ({ file: 'FIRST_WEEK.md', contains })),
          { file: 'FIRST_WEEK.md', contains: '저장소 권한' },
          { file: 'FIRST_WEEK.md', contains: '첫 일: ' },
        ],
        solve: write('FIRST_WEEK.md', [
          '첫날: 저장소 권한은 오기 전에 미리, 준비는 python3 setup_dev.py',
          `둘째 날: 하빈 님과 짝으로 코드 보기. 첫 일: ${FIRST_OK[0]}`,
          '셋째 날: 첫 PR 과 리뷰, 배포',
          '넷째 날: 막혔던 곳을 문서에 직접 고치기',
          '다섯째 날: 리드와 30분, 무엇이 이상했는지 듣기',
        ]),
        note: '새로 온 사람은 이상한 것을 이상하게 볼 수 있는 마지막 사람이에요. 다섯째 날에 꼭 물어봐요.',
      },
      {
        label: 'setup_dev.py · test_setup.py · FIRST_WEEK.md 를 main 에 커밋',
        hint: '`git add setup_dev.py test_setup.py FIRST_WEEK.md` 다음 `git commit -m "docs: 첫 주"`',
        check: [
          { gitSame: { ref: 'main', file: 'setup_dev.py' } },
          { gitFile: { ref: 'main', file: 'test_setup.py', contains: ['PORT=9999'] } },
          { gitFile: { ref: 'main', file: 'FIRST_WEEK.md', contains: WEEK } },
        ],
        solve: commit('setup_dev.py test_setup.py FIRST_WEEK.md', 'docs: 첫 주'),
        note: '다음 신입은 이 계획의 넷째 날에, 이 계획을 고칠 거예요.',
      },
    ],
  }
})

// ── 6. 갑자기 끊긴 외부 API ──

export const apiGone = dealt((pick): BlackSpec => {
  /** The cheapest one's uptime in percent, and the hours it is down in a month of 30 days. */
  const CHEAP = pick(97, 96, 98, 95)
  const DOWN = ((720 * (100 - CHEAP)) / 100).toFixed(1)
  /** name, price a month, answers within (ms), uptime %, days to switch, stores data in Korea */
  const MAPS: [string, number, number, number, number, 'yes' | 'no'][] = [
    ['지도천국', 300_000, 900, CHEAP, 3, 'yes'],
    ['길잡이', 1_200_000, 120, 99.95, pick(12, 9, 14, 8), 'yes'],
    ['worldmap', 700_000, 180, 99.9, 6, 'no'],
    ['다봄지도', 900_000, pick(200, 380, 240, 410), 99.9, 8, 'yes'],
  ]
  const FIT = MAPS.filter((m) => m[2] <= 300 && m[3] >= 99.9 && m[4] <= 10 && m[5] === 'yes').map((m) => m[0])
  /** Calls yesterday by what they were for; most ask the same address again. */
  const ASKED = Array.from(
    { length: pick(60, 70, 80, 50) },
    (_, i) => `addr-${[1, 1, 2, 3, 1, 4, 2, 5, 1, 6][i % 10]! + (i % 10 === 9 ? i : 0)}`,
  )
  const UNIQUE = new Set(ASKED).size
  const FALL_BUG = `    def ask(self, address, now):
        return self.call(address)
`
  const FALL_FIX = `    def ask(self, address, now):
        if now >= self.closed_until:
            try:
                self.kept[address] = self.call(address)
                self.fails = 0
                return self.kept[address], 'live'
            except Exception:
                self.fails += 1
                if self.fails >= self.limit:
                    self.closed_until = now + self.rest
                    self.fails = 0
        if address in self.kept:
            return self.kept[address], 'kept'
        return None, 'none'
`
  const FALL_PY = `"""밖의 지도 API 를 부르되, 끊겨도 우리는 서 있기."""


class MapClient:
    """ask(주소, now) 는 (답, 어디서 왔나) 를 돌려줘요.

    - 되면 (답, 'live'), 답은 기억해 둬요.
    - 안 되면 기억해 둔 답 (답, 'kept'), 그것도 없으면 (None, 'none'). 예외는 밖으로 안 나가요.
    - 잇달아 limit 번 실패하면 rest 초 동안은 부르지 않고 바로 기억에서 찾아요 (차단기).
    """

    def __init__(self, call, limit=3, rest=30):
        self.call = call
        self.limit = limit
        self.rest = rest
        self.kept = {}
        self.fails = 0
        self.closed_until = 0

${FALL_BUG}`
  const TEST_FALL = `"""mapclient.py 테스트. 실행: python3 test_mapclient.py (테스트는 고치지 마세요)"""
from mapclient import MapClient

state = {'up': True, 'calls': 0}


def call(address):
    state['calls'] += 1
    if not state['up']:
        raise TimeoutError('응답 없음')
    return f'{address} 의 좌표'


m = MapClient(call, limit=3, rest=30)
assert m.ask('강남', 0) == ('강남 의 좌표', 'live')
state['up'] = False
assert m.ask('강남', 1) == ('강남 의 좌표', 'kept'), '끊기면 기억해 둔 답을 줘요'
assert m.ask('부산', 2) == (None, 'none'), '모르는 주소는 None. 예외로 화면을 죽이지 않아요'
m.ask('강남', 3)
n = state['calls']
for t in range(4, 33):
    m.ask('강남', t)
assert state['calls'] == n, '세 번 잇달아 실패하면 30초는 부르지 않아요'
state['up'] = True
assert m.ask('부산', 33) == ('부산 의 좌표', 'live'), '쉬고 나면 다시 불러 봐요'
state['up'] = False
m.ask('강남', 34), m.ask('강남', 35)
state['up'] = True
assert m.ask('강남', 36)[1] == 'live', '한 번 되면 실패 수는 0부터예요'
state['up'] = False
m.ask('강남', 37), m.ask('강남', 38)
state['up'] = True
assert m.ask('강남', 39)[1] == 'live'
print('OK — mapclient')
`

  return {
    id: 'black-api-gone',
    title: '오늘부로 서비스를 종료합니다',
    summary:
      '배송 화면이 기대던 지도 API 가 하루아침에 끊겼다. 끊겨도 서 있게 만들어 시간을 벌고, 정말 필요한 양을 재고, 조건에 맞는 곳으로 옮길 계획을 세운다.',
    rank: 'lead',
    skill: 'Python · 기술 전략',
    chapter: 'python-fallback',
    culture: '밖의 서비스는 언젠가 끊긴다고 보고 짠다',
    names: ['mapclient.py', 'SWITCH.md'],
    order: '지도가 안 나온다고 난리야. 제일 싼 데로 오늘 바꿔. 계약? 읽지 말고 눌러. 그동안 배송 화면은 그냥 꺼 둬.',
    advice:
      '두 가지 일을 나눠요. 오늘은 끊긴 채로도 화면이 뜨게 하고, 이번 주에 어디로 옮길지 골라요. 급할 때 고른 것이 또 끊겨요.',
    done: [
      '지도가 끊겼는데 배송 화면은 떠 있다고? …그럼 급한 게 아니었네.',
      `다음에 끊기면 손님은 모를 거예요. ${FIT[0]} 쪽이 끊겨도요.`,
    ],
    files: {
      ...ANSWERS,
      'maps.csv': csv('name,won_per_month,ms,uptime,days_to_switch,data_in_korea', MAPS),
      'need.txt':
        '300ms 안에 답할 것\n가동률 99.9 이상\n열흘 안에 옮길 수 있을 것\n주소 (개인정보) 를 나라 밖에 두지 않을 것\n',
      'asked.log': ASKED.join('\n') + '\n',
      'test_mapclient.py': TEST_FALL,
      'limits.txt': 'timeout_ms: 300\nkept_days: 무제한\n',
    },
    setup: [{ git: { commits: [{ message: 'feat: 지도', files: { 'mapclient.py': FALL_PY } }] } }],
    fork: {
      ask: '기억해 둔 답에 기한? 좌표가 상해? 건물이 걸어 다녀? 그런 거 빼고 오늘 바로 올려. 어떻게 할지 답해.',
      followUp: 'hell-old-address',
      step: {
        label: 'limits.txt: 기억해 둔 답은 7일까지만 믿기 (kept_days: 7, timeout_ms 는 그대로)',
        hint: '`cat limits.txt` 다음 `sed -i "s/^kept_days: .*/kept_days: 7/" limits.txt`',
        check: [{ lines: { file: 'limits.txt', equals: ['timeout_ms: 300', 'kept_days: 7'] } }],
        solve: [sh('cat limits.txt'), sh('sed -i "s/^kept_days: .*/kept_days: 7/" limits.txt')],
        note: '건물은 안 걸어 다니지만 손님은 이사를 가요.',
      },
    },
    steps: [
      {
        label:
          'mapclient.py 고치기: ⟦끊기면 기억해 둔 답, 잇달아 실패하면 잠시 부르지 않기¦지도 API 가 끊기면 화면도 같이 죽는다⟧ (test_mapclient.py)',
        hint: "`now >= self.closed_until` 일 때만 `try` 로 불러요. ⟦되면 `kept` 에 넣고 `fails = 0`, `(답, 'live')`. 안 되면 `fails += 1`, limit 에 닿으면 `closed_until = now + self.rest` 와 `fails = 0`. 그다음은 기억에서 찾아 `'kept'`, 없으면 `(None, 'none')`.¦되면 답을 기억하고 실패 수를 0 으로 돌려요. 안 되면 실패를 세고, limit 에 닿으면 언제까지 쉴지 (`closed_until`) 적어요. 그다음은 기억에서 찾고, 없으면 답이 없다고 해요.⟧ `python3 test_mapclient.py`",
        check: [{ pythonPass: 'test_mapclient.py' }],
        solve: [edit('mapclient.py', FALL_BUG, FALL_FIX), sh('python3 test_mapclient.py')],
        note: '차단기 (circuit breaker) 가 없으면 죽은 곳을 부르며 기다리느라 멀쩡한 우리 서버까지 멈춰요.',
      },
      {
        label: '어제 물은 주소 중 서로 다른 것은 몇 개 → answers/unique.txt (asked.log)',
        hint: '`sort -u asked.log | wc -l`',
        check: [{ answer: String(UNIQUE), file: 'answers/unique.txt' }],
        solve: [sh('sort -u asked.log | wc -l'), sh(`echo ${UNIQUE} > answers/unique.txt`)],
        note: `${ASKED.length}번 물었지만 다른 주소는 ${UNIQUE}개예요. 기억해 두기만 해도 새 계약은 훨씬 작아도 돼요.`,
      },
      {
        label: 'need.txt 의 네 조건을 모두 지키는 곳 → answers/pick.txt',
        hint: '`awk -F, \'NR > 1 && $3 <= 300 && $4 >= 99.9 && $5 <= 10 && $6 == "yes" {print $1}\' maps.csv`',
        check: [{ answer: FIT[0]!, file: 'answers/pick.txt' }],
        solve: [
          sh('cat need.txt maps.csv'),
          sh(
            `awk -F, 'NR > 1 && $3 <= 300 && $4 >= 99.9 && $5 <= 10 && $6 == "yes" {print $1}' maps.csv > answers/pick.txt`,
          ),
        ],
        note: '가장 싼 곳은 한 달에 열 시간 넘게 멈춰요. 조건을 먼저 적고 값은 나중에 봐요.',
      },
      {
        label: `가장 싼 곳 (가동률 ${CHEAP}%) 은 30일에 몇 시간 멈추나 → answers/down.txt (소수 한 자리)`,
        hint: `30일은 720시간이에요: \`python3 -c "print(round(720 * (100 - ${CHEAP}) / 100, 1))"\``,
        check: [{ answer: DOWN, file: 'answers/down.txt' }],
        solve: [sh(`python3 -c "print(round(720 * (100 - ${CHEAP}) / 100, 1))" > answers/down.txt`)],
        note: `${CHEAP}% 는 높아 보이지만 ${DOWN}시간이에요. 99.9% 는 43분이고요. 가동률은 멈추는 시간으로 바꿔 읽어요.`,
      },
      {
        label: 'SWITCH.md: "오늘: ", "이번 주: ", "옮길 곳: " (이름까지), "돌아갈 길: " 네 줄',
        hint: '돌아갈 길은 새 곳이 안 될 때 어떻게 할지예요. `echo "오늘: …" > SWITCH.md`, 다음 줄부터는 `>>`',
        check: ['오늘: ', '이번 주: ', `옮길 곳: ${FIT[0]}`, '돌아갈 길: '].map((contains) => ({
          file: 'SWITCH.md',
          contains,
        })),
        solve: write('SWITCH.md', [
          '오늘: 기억해 둔 좌표로 배송 화면 유지, 모르는 주소는 글로만 보여 주기',
          '이번 주: 손님 10% 부터 새 지도로, 틀린 좌표가 없는지 견주기',
          `옮길 곳: ${FIT[0]}`,
          '돌아갈 길: 스위치 하나로 기억해 둔 좌표만 쓰기',
        ]),
        note: '옮기는 날보다 돌아올 길을 먼저 적으면, 옮기는 날이 덜 무서워요.',
      },
      {
        label: 'mapclient.py · test_mapclient.py · SWITCH.md 를 main 에 커밋',
        hint: '`git add mapclient.py test_mapclient.py SWITCH.md` 다음 `git commit -m "feat: 끊겨도 서 있는 지도"`',
        check: [
          { gitSame: { ref: 'main', file: 'mapclient.py' } },
          { gitFile: { ref: 'main', file: 'test_mapclient.py', contains: ["'kept'"] } },
          { gitFile: { ref: 'main', file: 'SWITCH.md', contains: ['돌아갈 길: '] } },
        ],
        solve: commit('mapclient.py test_mapclient.py SWITCH.md', 'feat: 끊겨도 서 있는 지도'),
        note: '밖의 서비스마다 이 네 줄이 있으면, 종료 메일은 사고가 아니라 할 일이에요.',
      },
    ],
  }
})

// ── 7. 감사 전날 ──

export const auditEve = dealt((pick): BlackSpec => {
  /** login, job, right, last used (days ago) */
  const RIGHTS: [string, string, string, number][] = [
    ['rian', '개발', 'read-log', 1],
    ['rian', '개발', 'approve-pay', pick(210, 180, 240, 195)],
    ['sayun', '개발', 'read-log', pick(3, 120, 5, 130)],
    ['sayun', '개발', 'write-prod', pick(2, 4, 3, 101)],
    ['anna', '운영', 'request-pay', 1],
    ['anna', '운영', 'approve-pay', 1],
    ['seohee', '재무', 'approve-pay', 1],
    ['seohee', '재무', 'read-log', pick(160, 145, 12, 170)],
    ['boss', '실장', 'write-prod', 400],
    ['boss', '실장', 'approve-pay', 30],
    ['boss', '실장', 'request-pay', 95],
  ]
  const OLD_DAYS = 90
  const STALE = RIGHTS.filter((r) => r[3] > OLD_DAYS)
  /** Who can both ask for a payment and approve it, once the unused rights are gone. */
  const LIVE_RIGHTS = RIGHTS.filter((r) => r[3] <= OLD_DAYS)
  const BOTH = [...new Set(LIVE_RIGHTS.map((r) => r[0]))].filter((w) =>
    ['request-pay', 'approve-pay'].every((x) => LIVE_RIGHTS.some((r) => r[0] === w && r[2] === x)),
  )
  const KEPT_RIGHTS = LIVE_RIGHTS.filter((r) => !(BOTH.includes(r[0]) && r[2] === 'approve-pay'))
  /** Quarterly reviews: two were never done. */
  const REVIEWS: [string, string | null][] = [
    ['2025-Q2', '2025-06-27'],
    ['2025-Q3', null],
    ['2025-Q4', null],
    ['2026-Q1', null],
  ]
  const TODAY = '2026-03-27'
  const NOT_DONE = ['2025-Q3', '2025-Q4']
  const AUDIT_SQL = `DROP TABLE IF EXISTS black_audit_rights, black_audit_removed, black_audit_reviews;
CREATE TABLE black_audit_rights (login text NOT NULL, job text NOT NULL, name text NOT NULL, used_days_ago int NOT NULL, PRIMARY KEY (login, name));
INSERT INTO black_audit_rights VALUES ${values(RIGHTS.map((r) => `('${r[0]}', '${r[1]}', '${r[2]}', ${r[3]})`))};
CREATE TABLE black_audit_removed (login text NOT NULL, name text NOT NULL, why text NOT NULL);
CREATE TABLE black_audit_reviews (quarter text PRIMARY KEY, done_on date);
INSERT INTO black_audit_reviews VALUES ${values(REVIEWS.map((r) => `('${r[0]}', ${r[1] ? `'${r[1]}'` : 'NULL'})`))};`
  const TAKE_OLD = `WITH gone AS (DELETE FROM black_audit_rights WHERE used_days_ago > ${OLD_DAYS} RETURNING login, name) INSERT INTO black_audit_removed SELECT login, name, '안 씀' FROM gone;`
  const TAKE_BOTH = `WITH gone AS (DELETE FROM black_audit_rights WHERE login = '${BOTH[0]}' AND name = 'approve-pay' RETURNING login, name) INSERT INTO black_audit_removed SELECT login, name, '겸함' FROM gone;`
  const RIGHT_BUG = `    return True
`
  const RIGHT_FIX = `    if reviewer is None or reviewer == login:
        return False
    after = set(have) | {want}
    return not any(pair <= after for pair in APART)
`
  const RIGHT_PY = `"""권한을 줘도 되나."""

# 한 사람이 함께 가지면 안 되는 짝
APART = [{'request-pay', 'approve-pay'}, {'write-prod', 'approve-deploy'}]


def may_give(login, have, want, reviewer):
    """login 에게 want 권한을 줘도 되나. have: 이미 가진 것.

    - 다른 사람이 봐 줘야 해요 (본인은 안 돼요).
    - 주고 나서 함께 가지면 안 되는 짝이 생기면 안 돼요.
    """
${RIGHT_BUG}`
  const TEST_RIGHT = `"""rights.py 테스트. 실행: python3 test_rights.py (테스트는 고치지 마세요)"""
from rights import may_give

assert may_give('anna', ['request-pay'], 'read-log', 'rian') is True
assert may_give('anna', ['request-pay'], 'approve-pay', 'rian') is False, '신청하는 사람이 승인까지 하면 안 돼요'
assert may_give('anna', ['approve-pay', 'read-log'], 'request-pay', 'rian') is False
assert may_give('anna', [], 'read-log', 'anna') is False, '자기 권한을 자기가 줄 수 없어요'
assert may_give('anna', [], 'read-log', None) is False
assert may_give('boss', ['approve-deploy'], 'write-prod', 'rian') is False, '실장님도 똑같아요'
print('OK — rights')
`

  return {
    id: 'black-audit-eve',
    title: '감사 전날 밤',
    summary:
      '내일이 감사인데 권한은 엉망이고 분기 점검은 두 번 빠졌다. 안 쓰는 권한과 겹치면 안 되는 권한을 걷어 내고 기록을 남기되, 하지 않은 점검은 하지 않았다고 적는다.',
    rank: 'lead',
    skill: '보안 · SQL · 설계',
    chapter: 'cto-isms-audit',
    culture: '하지 않은 일은 하지 않았다고 적는다',
    names: ['rights.py', 'AUDIT.md', 'black_audit_removed'],
    order:
      '내일 감사야. 작년 점검 두 번 빼먹은 거, 날짜 적당히 넣어서 한 걸로 만들어. 내 권한은 건드리지 말고. 오늘 밤 안에.',
    advice:
      '빠진 점검은 지적 한 줄이지만, 지어낸 날짜는 조작이에요. 오늘 할 수 있는 건 오늘 하고, 못 한 건 못 했다고 적고, 언제부터 어떻게 할지를 붙여요. 감사하는 사람도 그걸 더 믿어요.',
    done: [
      '지적 두 건에 "스스로 먼저 밝힘" 이라고 적혔대. 칭찬이래, 그게. …내 권한도 빼 갔네?',
      '날짜를 지어내지 않은 덕분에 나머지 기록도 다 믿어 줬어요. 믿음은 한 줄로도 무너지니까요.',
    ],
    files: { ...ANSWERS, 'test_rights.py': TEST_RIGHT, 'today.txt': `${TODAY}\n` },
    setup: [{ git: { commits: [{ message: 'feat: 권한', files: { 'rights.py': RIGHT_PY } }] } }, { sql: AUDIT_SQL }],
    steps: [
      {
        label: `${OLD_DAYS}일 넘게 안 쓴 권한은 몇 개 → answers/stale.txt`,
        hint: `\`SELECT * FROM black_audit_rights WHERE used_days_ago > ${OLD_DAYS}\``,
        check: [{ answer: String(STALE.length), file: 'answers/stale.txt' }],
        solve: [
          sql(`SELECT * FROM black_audit_rights WHERE used_days_ago > ${OLD_DAYS}`),
          sh(`echo ${STALE.length} > answers/stale.txt`),
        ],
        note: '실장님 것도 둘 있어요. 안 쓰는 큰 권한은 잃어버린 열쇠와 같아요.',
      },
      {
        label: `그 권한들을 걷고 black_audit_removed (login, name, why = '안 씀') 에 남기기`,
        hint: `지운 것을 그대로 옮겨 적어요: \`${TAKE_OLD}\``,
        check: [
          { sql: `SELECT count(*) FROM black_audit_rights WHERE used_days_ago > ${OLD_DAYS}`, rows: [['0']] },
          {
            sql: "SELECT login, name FROM black_audit_removed WHERE why = '안 씀' ORDER BY login, name",
            rows: STALE.map((r) => [r[0], r[2]]).sort((a, b) => (a.join() < b.join() ? -1 : 1)),
          },
        ],
        solve: [sql(TAKE_OLD)],
        note: '걷은 기록이 있으면 필요하다는 사람에게 바로 돌려줄 수 있어요. 그래서 겁내지 않고 걷어요.',
      },
      {
        label:
          "돈을 신청하고 승인까지 하는 사람에게서 승인 (approve-pay) 을 걷고 why = '겸함' 으로 남기기 (다른 사람 것은 그대로)",
        hint: `\`SELECT login FROM black_audit_rights WHERE name IN ('request-pay', 'approve-pay') GROUP BY login HAVING count(*) = 2\` 로 찾고: \`${TAKE_BOTH}\``,
        check: [
          {
            sql: 'SELECT login, name FROM black_audit_rights ORDER BY login, name',
            rows: KEPT_RIGHTS.map((r) => [r[0], r[2]]).sort((a, b) => (a.join() < b.join() ? -1 : 1)),
          },
          { sql: "SELECT login, name FROM black_audit_removed WHERE why = '겸함'", rows: [[BOTH[0]!, 'approve-pay']] },
        ],
        solve: [
          sql(
            "SELECT login FROM black_audit_rights WHERE name IN ('request-pay', 'approve-pay') GROUP BY login HAVING count(*) = 2",
          ),
          sql(TAKE_BOTH),
        ],
        note: '안나 님을 못 믿어서가 아니에요. 혼자 다 할 수 있으면, 사고가 났을 때 안나 님도 스스로를 지킬 수 없어요.',
      },
      {
        label:
          'rights.py 고치기: ⟦남이 봐 주고, 겹치면 안 되는 짝은 안 되게¦누가 무엇을 달라고 해도 다 준다⟧ (test_rights.py)',
        hint: '`reviewer` 가 없거나 본인이면 False. `after = set(have) | {want}` 를 만들고, `APART` 의 어느 짝이라도 `pair <= after` (모두 들어 있음) 면 False. `python3 test_rights.py`',
        check: [{ pythonPass: 'test_rights.py' }],
        solve: [edit('rights.py', RIGHT_BUG, RIGHT_FIX), sh('python3 test_rights.py')],
        note: '오늘 걷은 것이 내일 다시 생기지 않게 하는 쪽이 진짜 감사 준비예요.',
      },
      {
        label: `이번 분기 (2026-Q1) 점검은 오늘 했으니 done_on 을 오늘 (${TODAY}) 로. 빠진 두 분기는 그대로`,
        hint: `\`UPDATE black_audit_reviews SET done_on = '${TODAY}' WHERE quarter = '2026-Q1';\` 하지 않은 분기는 NULL 로 둬요.`,
        check: [
          {
            sql: 'SELECT quarter, done_on::text FROM black_audit_reviews ORDER BY quarter',
            rows: REVIEWS.map((r) => [r[0], r[0] === '2026-Q1' ? TODAY : r[1]]),
          },
        ],
        solve: [
          sql('SELECT * FROM black_audit_reviews ORDER BY quarter'),
          sql(`UPDATE black_audit_reviews SET done_on = '${TODAY}' WHERE quarter = '2026-Q1';`),
        ],
        note: '빈칸은 지적을 받지만 거짓말은 아니에요. 지어낸 날짜는 다른 모든 날짜까지 의심받게 해요.',
      },
      {
        label:
          'AUDIT.md: "한 것: ", "못 한 것: " (빠진 분기 둘을 이름으로), "앞으로: " 세 줄을 쓰고 rights.py · test_rights.py 와 main 에 커밋',
        hint: '`echo "한 것: …" > AUDIT.md`, 다음 줄부터는 `>>`. 못 한 것에는 `2025-Q3`, `2025-Q4`. 그리고 `git add AUDIT.md rights.py test_rights.py`, `git commit -m "docs: 감사 준비"`',
        check: [
          { gitFile: { ref: 'main', file: 'AUDIT.md', contains: ['한 것: ', '못 한 것: ', '앞으로: ', ...NOT_DONE] } },
          { gitSame: { ref: 'main', file: 'rights.py' } },
          { gitFile: { ref: 'main', file: 'test_rights.py', contains: ['may_give'] } },
        ],
        solve: [
          ...write('AUDIT.md', [
            `한 것: 안 쓰는 권한 ${STALE.length}개와 겸한 권한 1개를 걷음, 2026-Q1 점검`,
            `못 한 것: ${NOT_DONE.join(', ')} 점검을 하지 않음`,
            '앞으로: 분기 첫 주 월요일에 점검, 일정에 넣고 담당은 돌아가며',
          ]),
          ...commit('AUDIT.md rights.py test_rights.py', 'docs: 감사 준비'),
        ],
        note: '감사가 끝나도 남는 문서예요. 다음 분기의 우리에게 쓰는 편지이기도 하고요.',
      },
    ],
  }
})

export const hardLead2: Dealt[] = [vendorReview, promisedDate, sunkCost, alertDiet, firstWeek, apiGone, auditEve]
