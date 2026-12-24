import type { Dealt } from './deal'
import {
  ANSWERS,
  csv,
  edit,
  fixCode,
  job,
  josa,
  lookUp,
  range,
  repo,
  saveWork,
  sh,
  sql,
  sum,
  values,
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 리드 셋째 묶음: 무엇을 먼저, 누구에게 얼마를, 어떤 숫자를 믿고. */

// ── 1. AI 요금 ──

export const aiBill = job((pick) => {
  const feats = pick(
    ['상담 요약', '글 검사', '추천 글', '번역'],
    ['메모 정리', '분류', '제목 짓기', '답장 초안'],
    ['회의 정리', '감정 보기', '소개 글', '교정'],
    ['질문 답', '꼬리표', '홍보 글', '풀이'],
  )
  const step = pick(3, 5, 7, 9)
  const big = pick(1, 2, 0, 3)
  /** Per feature a day: calls, tokens in (and how much of it is the same every time), tokens out. */
  const use = feats.map((f, i) => ({
    f,
    calls: (i === big ? 9000 : 700) + step * 10 * (i + 1),
    tin: i === big ? 3000 : 1500 + i * 200,
    same: i === big ? 2500 : 200,
    out: 100 + i * 50,
  }))
  /** Prices are made up for the job: won per million tokens. */
  const PRICE = { large: { tin: 4000, out: 20000, same: 400 }, small: { tin: 400, out: 2000, same: 40 } }
  const won = (u: (typeof use)[number], m: 'large' | 'small', cached: boolean) => {
    const p = PRICE[m]
    const inWon = cached ? (u.tin - u.same) * p.tin + u.same * p.same : u.tin * p.tin
    return Math.floor((u.calls * (inWon + u.out * p.out)) / 1_000_000)
  }
  /** Of 200 graded answers per feature, how many each model got right, and what the feature needs. */
  const grade = feats.map((f, i) => {
    const large = 188 + ((i * step) % 7)
    const small = i === big || i === (big + 1) % 4 ? large - 3 : large - 60
    return { f, large, small, need: 180 }
  })
  const fits = grade.filter((g) => g.small >= g.need).map((g) => g.f)
  const SETUP = `DROP TABLE IF EXISTS black_ai_use, black_ai_grade, black_ai_route;
CREATE TABLE black_ai_use (feature text PRIMARY KEY, calls int NOT NULL, tokens_in int NOT NULL, same_in int NOT NULL, tokens_out int NOT NULL);
INSERT INTO black_ai_use VALUES ${values(use.map((u) => [u.f, u.calls, u.tin, u.same, u.out]))};
CREATE TABLE black_ai_grade (feature text PRIMARY KEY, large_ok int NOT NULL, small_ok int NOT NULL, need int NOT NULL);
INSERT INTO black_ai_grade VALUES ${values(grade.map((g) => [g.f, g.large, g.small, g.need]))};
CREATE TABLE black_ai_route (feature text PRIMARY KEY, model text NOT NULL);`
  const WON = 'calls::bigint * (tokens_in * 4000 + tokens_out * 20000) / 1000000'
  const before = sum(use.map((u) => won(u, 'large', false)))
  const after = sum(use.map((u) => won(u, fits.includes(u.f) ? 'small' : 'large', true)))
  const ROUTE =
    "INSERT INTO black_ai_route SELECT feature, CASE WHEN small_ok >= need THEN 'small' ELSE 'large' END FROM black_ai_grade"
  const AFTER =
    "SELECT sum(calls::bigint * ((tokens_in - same_in) * CASE model WHEN 'small' THEN 400 ELSE 4000 END + same_in * CASE model WHEN 'small' THEN 40 ELSE 400 END + tokens_out * CASE model WHEN 'small' THEN 2000 ELSE 20000 END) / 1000000) FROM black_ai_use JOIN black_ai_route USING (feature)"
  const BUG = `    return large(text)
`
  const FIX = `    if key in memory:
        return memory[key]
    if spent['won'] + SMALL > LIMIT:
        return None
    spent['won'] += SMALL
    answer = small(text)
    if not ok(answer) and spent['won'] + LARGE <= LIMIT:
        spent['won'] += LARGE
        answer = large(text)
    if not ok(answer):
        return None
    memory[key] = answer
    return answer
`
  return {
    id: 'black-ai-bill',
    title: 'AI 요금 폭탄',
    summary:
      '모든 기능이 가장 비싼 AI 를 쓰고, 매번 같은 긴 설명을 새로 보낸다. 어디서 돈이 나가는지 셈하고, 채점표로 작은 AI 로도 되는 기능을 고르고, 하루 한도와 기억을 붙인다.',
    rank: 'lead',
    skill: 'AI 운영 · SQL · Python',
    chapter: 'cto-finops',
    culture: '비싼 것을 끄기 전에, 어디에 꼭 필요한지 채점한다',
    names: ['ask.py', 'black_ai_route'],
    order: 'AI 요금이 월급보다 많아! 다 꺼. 아니면 전부 제일 싼 걸로 바꿔. 뭐가 다르겠어, 다 AI 인데.',
    advice:
      '전부 싼 것으로 바꾸면 틀린 답이 손님께 가요. 기능마다 200개씩 채점해 둔 표가 있어요. 작은 것으로도 충분한 기능만 옮겨요. 그리고 매번 똑같이 보내는 긴 설명은 기억시켜 두면 거의 공짜예요. (여기 값은 연습용으로 정한 거예요.)',
    done: [
      '끄지도 않았는데 요금이 확 줄었어? 그럼 남은 돈으로… 아니야, 아무것도 안 해.',
      '틀린 답은 하나도 안 늘었어요. 채점표가 없었으면 자신 있게 말하지 못했을 거예요.',
    ],
    files: {
      ...ANSWERS,
      'test_ask.py': `"""ask.py 테스트. 실행: python3 test_ask.py (테스트는 고치지 마세요)"""
import ask
from ask import LARGE, SMALL, answer

calls = []


def ai(name, says):
    def run(text):
        calls.append(name)
        return says

    return run


def go(small_says='good', large_says='good', won=0, key='k', memory=None):
    del calls[:]
    spent = {'won': won}
    memory = {} if memory is None else memory
    got = answer('글', key, ai('small', small_says), ai('large', large_says), lambda a: a == 'good', memory, spent)
    return got, list(calls), spent['won'], memory


assert go() == ('good', ['small'], SMALL, {'k': 'good'}), '작은 것부터 물어봐요'
assert go('bad') == ('good', ['small', 'large'], SMALL + LARGE, {'k': 'good'}), '이상하면 큰 것에게'
assert go('bad', 'bad') == (None, ['small', 'large'], SMALL + LARGE, {}), '둘 다 이상하면 사람에게. 틀린 답을 기억하면 안 돼요'
assert go(memory={'k': 'old'}) == ('old', [], 0, {'k': 'old'}), '같은 물음은 돈을 안 써요'
assert go(won=ask.LIMIT) == (None, [], ask.LIMIT, {}), '한도를 넘기 전에 멈춰요'
assert go(won=ask.LIMIT, memory={'k': 'old'})[0] == 'old', '한도를 다 써도 기억한 것은 줘요'
assert go('bad', won=ask.LIMIT - SMALL) == (None, ['small'], ask.LIMIT, {}), '큰 것을 부를 돈이 없으면 사람에게'
print('OK — ask')
`,
    },
    setup: [
      repo('feat: 묻기', {
        'ask.py': `"""AI 에게 묻기. 값은 한 번에 드는 원 (연습용)."""

SMALL = 1
LARGE = 12
LIMIT = 50000  # 하루


def answer(text, key, small, large, ok, memory, spent):
    """답 (글), 없으면 None (사람이 봐요).

    - memory 에 key 가 있으면 그것. (괜찮은 답만 기억해요)
    - 작은 것에게 먼저 묻고, ok(답) 이 False 면 큰 것에게. 그것도 아니면 None.
    - 부르기 전에 spent['won'] 에 값을 더하고, 더하면 LIMIT 을 넘을 때는 부르지 않아요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '모두 큰 AI 로, 하루에 돈 (원) 을 가장 많이 쓰는 기능 (백만 토큰에 넣는 것 4000원, 나오는 것 20000원)',
        'top.txt',
        [feats[big]!],
        { sql: `SELECT feature, ${WON} AS won FROM black_ai_use ORDER BY 2 DESC` },
        '한 번에 0.1원 단위라도 하루 만 번이면 커요. 넣는 글이 긴 것도 한몫해요.',
      ),
      lookUp(
        '지금 하루 요금 (원, 기능마다 소수점을 버리고 더함)',
        'before.txt',
        [before],
        { sql: `SELECT sum(${WON}) FROM black_ai_use` },
        '한 달이면 여기에 30 을 곱해요.',
      ),
      {
        label:
          "black_ai_route 에 기능마다 model: 채점 (200개) 에서 작은 것이 맞힌 수 (small_ok) 가 필요한 수 (need) 이상이면 'small', 아니면 'large'",
        hint: `\`${ROUTE}\``,
        check: [
          {
            sql: 'SELECT feature, model FROM black_ai_route JOIN black_ai_use USING (feature) ORDER BY calls',
            rows: [...use].sort((a, b) => a.calls - b.calls).map((u) => [u.f, fits.includes(u.f) ? 'small' : 'large']),
          },
        ],
        solve: [sql(ROUTE)],
        note: '큰 것이 몇 개 더 맞히는 기능도 있어요. 하지만 필요한 만큼을 넘으면 그걸로 충분해요.',
      },
      lookUp(
        '바꾼 뒤의 하루 요금: 매번 같은 부분 (same_in) 은 기억된 값 (큰 것 400원, 작은 것 40원), 작은 것은 넣기 400원 · 나오기 2000원',
        'after.txt',
        [after],
        { sql: AFTER },
        `${before}원에서 ${after}원이 됐어요. 기능은 하나도 안 껐어요.`,
      ),
      fixCode(
        '⟦작은 것부터, 한도까지, 괜찮은 답만 기억¦모든 질문을 가장 비싼 AI 에 새로 묻는다⟧',
        'ask.py',
        'test_ask.py',
        BUG,
        FIX,
        '순서대로: 기억에 있나 → 한도 안에서 작은 것 → 이상하면 한도 안에서 큰 것 → 그래도 이상하면 None. 값은 부르기 전에 더해요.',
        '부른 뒤에 더하면, 오래 걸리는 답 백 개가 함께 돌 때 한도를 훌쩍 넘어요.',
      ),
      writeDoc(
        'AI.md: "채점: ", "한도: ", "바꿀 때: " (새 모델로 바꾸려면) 세 줄',
        'AI.md',
        [
          '채점: 기능마다 사람이 답을 단 200개로 봐요. 매달 20개씩 새것으로 바꿔요',
          '한도: 하루 5만 원. 80% 면 알리고, 넘으면 사람에게 넘겨요',
          '바꿀 때: 같은 200개를 다시 채점해 필요한 수를 넘을 때만 바꿔요',
        ],
        ['채점: ', '한도: ', '바꿀 때: '],
        '새 모델은 자꾸 나와요. 갈아탈 때마다 감으로 정하지 않게요.',
        '채점표가 있으면 새 모델이 나온 날 한 시간이면 답이 나와요.',
      ),
      saveWork(['ask.py', 'test_ask.py', 'AI.md'], 'feat: 작은 것부터 묻기', '"다 꺼" 대신 "여기에만 써" 가 됐어요.'),
    ],
  }
})

// ── 2. 지표 놀이 ──

export const gamedMetric = job((pick) => {
  const P = pick(
    ['ara', 'bom', 'chan', 'dan'],
    ['jin', 'kang', 'lia', 'min'],
    ['rin', 'sol', 'tae', 'uri'],
    ['bin', 'cho', 'doh', 'eon'],
  )
  const star = pick(1, 3, 0, 2)
  const real = pick(2, 0, 3, 1)
  const step = pick(3, 5, 7, 11)
  /** [번호, 누가, 닫은 분, 다시 열린 횟수, 난이도 1~3] */
  const tickets = range(60).map((i) => {
    const who = i % 5 < 2 ? star : i % 5 === 2 ? real : (i * step) % 4
    return {
      id: i + 1,
      who: P[who]!,
      mins: who === star ? 2 + (i % 4) : 40 + ((i * step) % 90),
      again: who === star ? (i % 7 < 4 ? 1 + (i % 2) : 0) : (i * 7 + step) % 11 === 0 ? 1 : 0,
      hard: who === star ? 1 : who === real ? 3 : 1 + (i % 3),
    }
  })
  const n = (p: string) => tickets.filter((t) => t.who === p)
  const good = (p: string) =>
    sum(
      n(p)
        .filter((t) => !t.again)
        .map((t) => t.hard),
    )
  const rank = [...P].sort((a, b) => good(b) - good(a) || (a < b ? -1 : 1))
  const most = [...P].sort((a, b) => n(b).length - n(a).length)[0]!
  const back = Math.floor((n(most).filter((t) => t.again).length * 100) / n(most).length)
  const SETUP = `DROP VIEW IF EXISTS black_game_real; DROP TABLE IF EXISTS black_game_ticket;
CREATE TABLE black_game_ticket (id int PRIMARY KEY, who text NOT NULL, mins int NOT NULL, reopened int NOT NULL, hard int NOT NULL);
INSERT INTO black_game_ticket VALUES ${values(tickets.map((t) => [t.id, t.who, t.mins, t.again, t.hard]))};`
  const VIEW =
    'CREATE VIEW black_game_real AS SELECT who, coalesce(sum(hard) FILTER (WHERE reopened = 0), 0) AS points FROM black_game_ticket GROUP BY who'
  const BUG = `    return []
`
  const FIX = `    out = []
    for name, up, guard, worse in pairs:
        if name not in now or guard not in now or not before.get(name):
            continue
        gain = (now[name] - before[name]) / before[name]
        if not up:
            gain = -gain
        was = before.get(guard, 0)
        moved = now[guard] - was if worse == 'up' else was - now[guard]
        if gain >= 0.2 and moved > 0 and moved >= 0.1 * abs(was):
            out.append((name, guard))
    return out
`
  return {
    id: 'black-gamed-metric',
    title: '닫은 티켓 수 1등',
    summary: `상담 티켓을 많이 닫은 사람에게 상을 주자 모두 티켓을 "닫기만" 한다. 1등 ${most} 의 티켓은 절반 넘게 다시 열렸다. 진짜 해결을 세는 숫자를 만들고, 숫자마다 짝이 되는 숫자를 붙여 놀이를 막는다.`,
    rank: 'lead',
    skill: '지표 · SQL · Python',
    chapter: 'lead-metrics',
    culture: '숫자 하나로 사람을 줄 세우지 않는다',
    names: ['pair.py', 'black_game_real'],
    order: `${josa(most, '이', '가')} 또 1등이네! 상 줘. 그리고 꼴찌는 불러와. 하루에 몇 개 닫았는지 벽에 붙여 놓자.`,
    advice: `${most} 님 잘못이 아니에요. 닫은 수로 상을 준다고 하니까 닫은 거예요. 다시 열린 것을 빼고, 어려운 것을 더 쳐서 다시 세어 보세요. 그리고 숫자를 목표로 삼을 때는 그걸 속일 때 나빠지는 숫자를 꼭 옆에 둬요.`,
    done: [
      `벽에 붙였던 거 뗐어. ${josa(rank[0]!, '이', '가')} 제일 어려운 걸 조용히 다 하고 있었더라. 몰랐네.`,
      '이제 상은 "다시 안 열린 것" 에 줘요. 아니, 상 자체를 없애도 될 것 같아요.',
    ],
    files: {
      ...ANSWERS,
      'test_pair.py': `"""pair.py 테스트. 실행: python3 test_pair.py (테스트는 고치지 마세요)"""
from pair import suspect

pairs = [('closed', True, 'reopened', 'up'), ('wait', False, 'happy', 'down')]
was = {'closed': 100, 'reopened': 10, 'wait': 50, 'happy': 80}
assert suspect(was, dict(was), pairs) == []
assert suspect(was, {**was, 'closed': 130, 'reopened': 15}, pairs) == [('closed', 'reopened')], '좋아졌는데 짝이 나빠졌어요'
assert suspect(was, {**was, 'closed': 130}, pairs) == [], '짝이 그대로면 정말 좋아진 거예요'
assert suspect(was, {**was, 'closed': 119, 'reopened': 90}, pairs) == [], '20% 넘게 좋아졌을 때만 봐요'
assert suspect(was, {**was, 'wait': 40, 'happy': 72}, pairs) == [('wait', 'happy')], '작을수록 좋은 숫자도'
assert suspect(was, {**was, 'wait': 40, 'happy': 73}, pairs) == [], '짝이 10% 보다 적게 움직인 건 흔들림'
assert suspect({**was, 'reopened': 0}, {**was, 'closed': 200, 'reopened': 1}, pairs) == [('closed', 'reopened')], '0 에서 생긴 것도'
assert suspect({**was, 'closed': 0}, {**was, 'closed': 5}, pairs) == [] and suspect({}, {}, pairs) == [], '견줄 것이 없으면 말하지 않아요'
print('OK — pair')
`,
    },
    setup: [
      repo('feat: 짝 숫자', {
        'pair.py': `"""좋아 보이는 숫자 의심하기."""


def suspect(before, now, pairs):
    """pairs: [(숫자, 클수록 좋은가, 짝 숫자, 짝이 나빠지는 쪽 'up' · 'down')]. 놀이가 의심되는 (숫자, 짝) 을 pairs 순서로.

    - 숫자가 20% 이상 좋아졌고, 짝이 (예전 값의) 10% 이상 나빠졌을 때. 짝의 예전 값이 0 이면 조금이라도 나빠졌을 때.
    - 숫자의 예전 값이 없거나 0 이거나, 지금 값이 없으면 넘어가요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '티켓을 가장 많이 닫은 사람과 그 수 (예: abc 10)',
        'most.txt',
        [`${most} ${n(most).length}`],
        { sql: 'SELECT who, count(*) FROM black_game_ticket GROUP BY who ORDER BY 2 DESC' },
        '벽에 붙은 표가 이거예요.',
      ),
      lookUp(
        '그 사람이 닫은 것 가운데 다시 열린 것은 몇 % (소수점 버림)',
        'again.txt',
        [back],
        {
          sql: `SELECT count(*) FILTER (WHERE reopened > 0) * 100 / count(*) FROM black_game_ticket WHERE who = '${most}'`,
        },
        '평균 몇 분 만에 닫았어요. 읽지도 못할 시간이에요.',
      ),
      {
        label: 'black_game_real 뷰 (who, points): 다시 열리지 않은 티켓의 난이도 (hard) 합. 하나도 없으면 0',
        hint: `\`${VIEW}\``,
        check: [
          {
            sql: 'SELECT who, points::text FROM black_game_real ORDER BY black_game_real.points DESC, who',
            rows: rank.map((p) => [p, String(good(p))]),
          },
        ],
        solve: [sql(VIEW), sql('SELECT * FROM black_game_real ORDER BY points DESC')],
        note: '`FILTER` 로 빼면 0점인 사람도 줄에 남아요. WHERE 로 빼면 사람이 통째로 사라져요.',
      },
      lookUp(
        '그 뷰의 1등',
        'real.txt',
        [rank[0]!],
        { sql: 'SELECT who FROM black_game_real ORDER BY points DESC LIMIT 1' },
        '이 사람은 벽의 표에서는 눈에 띄지 않았어요.',
      ),
      fixCode(
        '⟦좋아 보이는 숫자의 짝 보기¦숫자 하나만 좋으면 아무 말도 안 한다⟧',
        'pair.py',
        'test_pair.py',
        BUG,
        FIX,
        '얼마나 좋아졌는지는 `(지금 - 예전) / 예전`, 작을수록 좋은 숫자면 부호를 뒤집어요. 짝은 나빠진 만큼 (양수면 나쁨) 을 구해 0 보다 크고 예전의 10% 이상인지 봐요.',
        '빠르게는 정확하게와, 많이는 오래 가게와 짝이에요.',
      ),
      writeDoc(
        'METRIC.md: "볼 것: ", "짝: ", "안 할 것: " 세 줄 (사람을 줄 세우지 않기)',
        'METRIC.md',
        [
          '볼 것: 다시 열리지 않은 티켓. 팀 전체로만 봐요',
          '짝: 닫은 수와 다시 열린 수, 걸린 시간과 손님 점수',
          '안 할 것: 사람마다 줄 세워 벽에 붙이기, 숫자 하나로 상 주기',
        ],
        ['볼 것: ', '짝: ', '안 할 것: ', '줄'],
        '숫자는 일을 보려고 재는 거예요.',
        '숫자가 목표가 되는 순간 좋은 숫자이기를 그만둬요. 굿하트의 법칙이라고 해요.',
      ),
      saveWork(
        ['pair.py', 'test_pair.py', 'METRIC.md'],
        'feat: 짝이 있는 지표',
        '꼴찌는 부르지 않았어요. 부를 까닭이 없었어요.',
      ),
    ],
  }
})

// ── 3. 무엇부터 ──

export const whatFirst = job((pick) => {
  const names = pick(
    ['로그인 고침', '새 첫 화면', '결제 빠르게', '실장 아이디어', '보안 구멍', '검색 추천'],
    ['가입 고침', '새 색깔', '환불 빠르게', '실장의 꿈', '권한 구멍', '친구 초대'],
    ['주문 고침', '새 로고', '배송 알림', '실장 메모', '암호 구멍', '선물하기'],
    ['알림 고침', '새 글꼴', '정산 빠르게', '실장 낙서', '접속 구멍', '별점 달기'],
  )
  const k = pick(0, 1, 2, 3)
  /** [일주일 늦을 때마다 잃는 돈 (만 원), 걸리는 주, 먼저 끝나야 하는 것] */
  const cost = [40 + k * 3, 6 + k, 60 + k * 5, 2 + k, 90 + k * 4, 30 + k * 2]
  const weeks = [1, 3, 4, 6, 2, 2]
  const needs = [null, 0, 4, null, null, 0]
  const items = names.map((n, i) => ({
    n,
    cost: cost[i]!,
    weeks: weeks[i]!,
    needs: needs[i] === null ? null : names[needs[i]!]!,
  }))
  const wasted = (order: string[]) => {
    let t = 0
    let lost = 0
    for (const n of order) {
      const x = items.find((i) => i.n === n)!
      t += x.weeks
      lost += t * x.cost
    }
    return lost
  }
  const plan: string[] = []
  while (plan.length < items.length)
    plan.push(
      items
        .filter((i) => !plan.includes(i.n) && (!i.needs || plan.includes(i.needs)))
        .sort((a, b) => b.cost / b.weeks - a.cost / a.weeks || (a.n < b.n ? -1 : 1))[0]!.n,
    )
  const boss = [names[3]!, names[1]!, names[5]!, names[2]!, names[0]!, names[4]!]
  const SETUP = `DROP TABLE IF EXISTS black_first_item;
CREATE TABLE black_first_item (name text PRIMARY KEY, lost_per_week int NOT NULL, weeks int NOT NULL, needs text, boss_order int NOT NULL);
INSERT INTO black_first_item VALUES ${values(items.map((i) => [i.n, i.cost, i.weeks, i.needs, boss.indexOf(i.n) + 1]))};`
  const LOST = (by: string) =>
    `SELECT sum(done * lost_per_week) FROM (SELECT lost_per_week, sum(weeks) OVER (ORDER BY ${by}) AS done FROM black_first_item) x`
  const BUG = `    return [i['name'] for i in sorted(items, key=lambda i: -i['lost'])]
`
  const FIX = `    out, left = [], {i['name']: i for i in items}
    while left:
        ready = [i for i in left.values() if not i['needs'] or i['needs'] not in left]
        if not ready:
            raise ValueError('서로 기다려요')
        best = min(ready, key=lambda i: (-Fraction(i['lost'], i['weeks']), i['name']))
        out.append(best['name'])
        del left[best['name']]
    return out
`
  return {
    id: 'black-what-first',
    title: '전부 1순위',
    summary:
      '할 일 여섯 개가 전부 "1순위" 다. 늦어질 때마다 잃는 돈과 걸리는 시간으로 순서를 셈하고, 실장이 정한 순서가 얼마를 더 잃는지 보여 준 뒤, 하지 않을 것을 함께 정한다.',
    rank: 'lead',
    skill: '우선순위 · SQL · Python',
    chapter: 'cto-roadmap',
    culture: '무엇을 안 할지 함께 정한다',
    names: ['first.py', 'black_first_item'],
    order: `다 급해! 전부 1순위야. 그래도 굳이 고르라면 "${names[3]}" 부터. 어젯밤에 떠올랐거든. 대박이야.`,
    advice:
      '다 1순위면 1순위가 없는 거예요. 한 주 늦을 때마다 얼마를 잃는지를 걸리는 주로 나눠 보세요. 짧고 값진 것이 먼저예요. 길고 값진 것을 앞에 두면 뒤의 것이 다 기다리니까요. 먼저 끝나야 하는 일이 있는지도 봐요.',
    done: [
      `꼴찌가 "${names[3]}"네. …음, 다시 보니까 그렇게 대박은 아니다.`,
      '안 할 일을 정하니까 할 일이 빨라졌어요. 여섯 개를 함께 하면 여섯 개가 다 늦어요.',
    ],
    files: {
      ...ANSWERS,
      'test_first.py': `"""first.py 테스트. 실행: python3 test_first.py (테스트는 고치지 마세요)"""
from first import order


def i(name, lost, weeks, needs=None):
    return {'name': name, 'lost': lost, 'weeks': weeks, 'needs': needs}


assert order([i('big', 50, 10), i('small', 20, 1)]) == ['small', 'big'], '한 주에 버는 돈으로'
assert order([i('b', 10, 2), i('a', 5, 1)]) == ['a', 'b'], '같으면 이름순'
assert order([i('z', 90, 1, 'y'), i('y', 1, 1), i('x', 10, 1)]) == ['x', 'y', 'z'], '먼저 할 것이 끝나야 해요'
assert order([i('z', 90, 1, 'gone')]) == ['z'], '이미 끝나 목록에 없는 것은 기다리지 않아요'
assert order([i('p', 1, 3), i('q', 1000000000000001, 3000000000000003)]) == ['p', 'q'], '아주 조금 다른 것도 (소수로 나누면 같아 보여요)'
try:
    order([i('a', 1, 1, 'b'), i('b', 1, 1, 'a')])
except ValueError:
    pass
else:
    raise AssertionError('서로 기다리면 ValueError')
assert order([]) == []
print('OK — first')
`,
      'items.csv': csv(
        'name,lost,weeks,needs',
        items.map((i) => [i.n, i.cost, i.weeks, i.needs ?? '']),
      ),
    },
    setup: [
      repo('feat: 순서', {
        'first.py': `"""무엇부터 할까. 실행: python3 first.py items.csv"""
import csv
import sys
from fractions import Fraction


def order(items):
    """items: [{'name', 'lost' (한 주 늦을 때 잃는 돈), 'weeks', 'needs' (먼저 끝나야 하는 것의 이름, 없으면 None)}].

    지금 할 수 있는 것 가운데 lost / weeks 가 가장 큰 것부터 하나씩 이름을. 같으면 이름순. 서로 기다리면 ValueError.
    lost / weeks 는 Fraction(lost, weeks) 로 견줘요 (소수는 아주 가까운 두 값을 못 가려요).
    """
${BUG}

if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf-8') as f:
        rows = [{**r, 'lost': int(r['lost']), 'weeks': int(r['weeks']), 'needs': r['needs'] or None} for r in csv.DictReader(f)]
    print('\\n'.join(order(rows)))
`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '실장의 순서 (boss_order) 로 하나씩 하면 잃는 돈 모두 (만 원): 일마다 "끝나는 주 × 한 주에 잃는 돈" 의 합',
        'boss.txt',
        [wasted(boss)],
        { sql: LOST('boss_order') },
        '실장의 순서는 먼저 끝나야 하는 것도 안 지켰어요. 실제로는 더 잃어요.',
      ),
      lookUp(
        '한 주 일해서 가장 많이 막는 일 (lost_per_week / weeks 가 가장 큰 것)',
        'best.txt',
        [[...items].sort((a, b) => b.cost / b.weeks - a.cost / a.weeks)[0]!.n],
        { sql: 'SELECT name, round(lost_per_week::numeric / weeks, 1) FROM black_first_item ORDER BY 2 DESC' },
        '가장 비싼 일이 아니라, 걸리는 시간에 견줘 가장 비싼 일이에요.',
      ),
      fixCode(
        '⟦값 ÷ 걸리는 주, 기다리는 것도 지키며¦잃는 돈만 보고, 걸리는 시간과 먼저 할 일은 안 본다⟧',
        'first.py',
        'test_first.py',
        BUG,
        FIX,
        '남은 것 가운데 needs 가 없거나 이미 끝난 (남은 것에 없는) 것만 모아 `min(…, key=lambda i: (-Fraction(lost, weeks), name))` 하나를 꺼내요. 다 꺼낼 때까지 되풀이해요.',
        '이렇게 하나씩 고르는 순서를 WSJF 라고 불러요. 짧고 값진 것부터.',
      ),
      {
        label: '이 여섯 개의 순서를 plan.txt 로',
        hint: '`python3 first.py items.csv > plan.txt`',
        check: [{ file: 'plan.txt', equals: plan.join('\n') + '\n' }],
        solve: [sh('python3 first.py items.csv > plan.txt'), sh('cat plan.txt')],
        note: `보안 구멍을 막는 "${names[4]}" 일이 맨 앞쪽으로 왔어요.`,
      },
      {
        label:
          'black_first_item 에 my_order (int) 칸을 더해 이 순서를 1부터 넣고, 이 순서로 잃는 돈을 answers/mine.txt 에',
        hint: `\`ALTER TABLE black_first_item ADD COLUMN my_order int\`, \`UPDATE black_first_item SET my_order = CASE name WHEN '${plan[0]}' THEN 1 WHEN '${plan[1]}' THEN 2 … END\`, 그다음 앞의 셈에서 boss_order 를 my_order 로 바꿔요.`,
        check: [
          {
            sql: 'SELECT name FROM black_first_item WHERE my_order IS NOT NULL ORDER BY my_order',
            rows: plan.map((n) => [n]),
          },
          { answer: String(wasted(plan)), file: 'answers/mine.txt' },
        ],
        solve: [
          sql('ALTER TABLE black_first_item ADD COLUMN my_order int'),
          sql(
            `UPDATE black_first_item SET my_order = CASE name ${plan.map((n, i) => `WHEN '${n}' THEN ${i + 1}`).join(' ')} END`,
          ),
          sql(LOST('my_order')),
          sh(`echo ${wasted(plan)} > answers/mine.txt`),
        ],
        note: `같은 사람이 같은 여섯 가지를 했는데, 순서만으로 ${wasted(boss) - wasted(plan)}만 원이 달라요.`,
      },
      writeDoc(
        `PLAN.md: "지금: " (첫째), "다음: " (둘째), "안 할 것: ${names[3]}", 그리고 까닭`,
        'PLAN.md',
        [
          `지금: ${plan[0]}. 이것 하나만 해요`,
          `다음: ${plan[1]}`,
          `안 할 것: ${names[3]}. 여섯 주 걸리는데 늦어도 잃는 게 거의 없어요. 석 달 뒤 다시 물어봐요`,
        ],
        [`지금: ${plan[0]}`, `다음: ${plan[1]}`, `안 할 것: ${names[3]}`],
        '"나중에" 가 아니라 "안 할 것" 이라고 적어요.',
        '언제 다시 물어볼지를 적으면 "안 해요" 를 듣기가 쉬워요.',
      ),
      saveWork(['first.py', 'test_first.py', 'plan.txt', 'PLAN.md'], 'docs: 하나씩 하는 순서', '1순위는 하나예요.'),
    ],
  }
})

// ── 4. 장애 훈련 ──

export const fireDrill = job((pick) => {
  const day = pick('06-12', '07-03', '09-18', '11-05')
  const [a, b, c, d, e] = pick([4, 11, 9, 27, 6], [7, 5, 14, 31, 8], [3, 16, 8, 22, 11], [6, 9, 12, 35, 5])
  const LOSS = pick(14, 23, 9, 31)
  const steps = [
    ['알아채기', a!, 'ok'],
    ['당직 부르기', b!, 'ok'],
    ['백업 찾기', c!, 'wrong'],
    ['되살리기', d!, 'ok'],
    ['확인하기', e!, 'ok'],
  ] as [string, number, string][]
  const total = sum(steps.map((s) => s[1]))
  const GOAL = pick(45, 50, 45, 60)
  const LOST = pick(10, 15, 5, 20)
  const people = pick(['ara', 'bom', 'chan'], ['jin', 'kang', 'lia'], ['rin', 'sol', 'tae'], ['bin', 'cho', 'doh'])
  const BOOK = `# 되살리는 법

1. ssh db-old 로 들어간다
2. /backup/latest 를 쓴다
3. restore.sh 를 돌린다
`
  const NEW = [
    '# 되살리는 법',
    '',
    '0. 누가 부르나: 당직이 5분 안에 안 받으면 다음 사람. 순서는 당직표에',
    '1. ssh db-new 로 들어간다',
    '2. /backup/daily/<가장 새 날짜> 를 쓴다. latest 는 옛것을 가리킨다',
    '3. restore.sh 를 돌린다',
    '4. 확인: 주문 수와 가장 새 주문의 시각을 어제와 견준다',
    '5. 못 되살린 시간: 카드사 기록으로 채운다',
  ]
  const log = [
    `${day} 14:00 drill start: orders db is gone (practice copy)`,
    `${day} ssh db-old: host not found, asked ${people[1]}, used db-new`,
    `${day} /backup/latest points to a 3 month old file`,
    `${day} used /backup/daily, newest row is ${LOSS} minutes before start`,
    `${day} nobody knew how to check, compared order counts by hand`,
    `${day} drill end`,
  ]
  const BUG = `    return {'ok': True}
`
  const FIX = `    time = sum(s['mins'] for s in steps)
    slow = max(steps, key=lambda s: s['mins'])['name'] if steps else None
    fix = [s['name'] for s in steps if not s['by_book']]
    alone = sorted({s['who'] for s in steps if not s['by_book'] and s['who']})
    return {'time': time, 'ok': bool(steps) and time <= goal and lost <= most_lost and not fix, 'slow': slow, 'fix': fix, 'alone': alone}
`
  return {
    id: 'black-fire-drill',
    title: '불 끄는 연습',
    summary:
      '되살리는 문서가 있어서 안심하고 있었는데, 연습용 DB 를 지우고 해 보니 문서대로 되는 게 없다. 연습 기록으로 정말 걸린 시간과 잃은 데이터를 재고, 문서를 고치고, 다음 연습을 채점하는 틀을 만든다.',
    rank: 'lead',
    skill: '장애 훈련 · Linux · Python',
    chapter: 'incident-runbook',
    culture: '문서는 따라 해 본 날까지만 믿는다',
    names: ['RUNBOOK.md', 'grade.py', 'drill.log', 'steps.csv'],
    order: '되살리는 문서 있잖아. 그럼 됐지 연습은 뭐 하러 해. 진짜로 터지면 그때 다들 집중력이 올라가.',
    advice:
      '진짜 새벽에는 집중력이 아니라 문서대로만 해요. 그래서 문서가 틀리면 안 돼요. 어제 연습용 복사본으로 해 봤는데, 서버 이름부터 틀려 있었어요. 기록을 보고 무엇이 틀렸는지, 목표 안에 들었는지 재 봐요. 실제 DB 는 건드리지 않았어요.',
    done: [
      '문서대로 하니까 나도 되살렸어! 내가! 이거 자격증 같은 거 없나?',
      `가장 잘한 건 문서를 처음 보는 사람이 해 본 거예요. ${people[1]} 님이 없어도 되니까요.`,
    ],
    files: {
      ...ANSWERS,
      'drill.log': log.join('\n') + '\n',
      'steps.csv': csv('name,mins,book', steps),
      'test_grade.py': `"""grade.py 테스트. 실행: python3 test_grade.py (테스트는 고치지 마세요)"""
from grade import grade


def s(name, mins, by_book=True, who=''):
    return {'name': name, 'mins': mins, 'by_book': by_book, 'who': who}


good = grade([s('a', 10), s('b', 20)], 5, 30, 5)
assert good == {'time': 30, 'ok': True, 'slow': 'b', 'fix': [], 'alone': []}, good
assert grade([s('a', 31)], 0, 30, 5)['ok'] is False, '목표보다 오래'
assert grade([s('a', 1)], 6, 30, 5)['ok'] is False, '데이터를 너무 많이 잃음'
bad = grade([s('a', 5, False, 'kim'), s('b', 5), s('c', 5, False, 'kim'), s('d', 1, False)], 0, 30, 5)
assert bad['ok'] is False, '시간 안에 됐어도 문서대로 안 됐으면 다음엔 안 될 수 있어요'
assert bad['fix'] == ['a', 'c', 'd'] and bad['alone'] == ['kim'], ('그 사람 머릿속에만 있던 것', bad)
assert bad['slow'] == 'a', '같으면 먼저 나온 것'
assert grade([], 0, 30, 5) == {'time': 0, 'ok': False, 'slow': None, 'fix': [], 'alone': []}, '안 한 연습은 통과가 아니에요'
print('OK — grade')
`,
    },
    setup: [
      repo('docs: 되살리는 법', {
        'RUNBOOK.md': BOOK,
        'grade.py': `"""훈련 채점."""


def grade(steps, lost, goal, most_lost):
    """steps: [{'name', 'mins', 'by_book' (문서대로 됐나), 'who' (문서 대신 물어본 사람, 없으면 '')}].

    lost: 잃은 분, goal: 목표 시간 (분), most_lost: 잃어도 되는 분. 돌려주는 것:
    - time: 모두 걸린 분 · slow: 가장 오래 걸린 단계 (같으면 먼저 나온 것, 없으면 None)
    - fix: 문서대로 안 된 단계들 · alone: 그때 물어본 사람들 (이름순, 한 번씩)
    - ok: 단계가 있고, 시간과 잃은 분이 목표 안이고, 모두 문서대로 됐을 때만 True
    """
${BUG}`,
      }),
    ],
    steps: [
      {
        label: `연습에서 모두 걸린 시간 (분, steps.csv) → answers/time.txt. 목표는 ${GOAL}분`,
        hint: "`tail -n +2 steps.csv | awk -F, '{s += $2} END {print s}'`",
        check: [{ answer: String(total), file: 'answers/time.txt' }],
        solve: [
          sh("tail -n +2 steps.csv | awk -F, '{s += $2} END {print s}' > answers/time.txt"),
          sh('cat answers/time.txt'),
        ],
        note: `목표는 ${GOAL}분이었어요. ${total > GOAL ? '못 맞췄어요' : '맞췄지만 물어볼 사람이 있어서였어요'}.`,
      },
      {
        label: `잃은 데이터 (분, drill.log). 잃어도 되는 것은 ${LOST}분 → answers/lost.txt`,
        hint: '`grep newest drill.log`',
        check: [{ answer: String(LOSS), file: 'answers/lost.txt' }],
        solve: [sh('grep newest drill.log'), sh(`echo ${LOSS} > answers/lost.txt`)],
        note: '얼마 만에 돌아오나 (RTO) 와 얼마를 잃나 (RPO) 는 다른 약속이에요. 둘 다 재야 해요.',
      },
      fixCode(
        '⟦훈련 채점하기¦무엇을 해도 합격이다⟧',
        'grade.py',
        'test_grade.py',
        BUG,
        FIX,
        '`max` 는 같으면 먼저 나온 것을 줘요. ok 는 네 가지가 다 맞아야 해요: 단계가 있음, 시간, 잃은 분, fix 가 비어 있음.',
        '운 좋게 시간 안에 끝난 연습이 가장 위험해요. "됐네" 하고 덮거든요.',
      ),
      {
        label:
          'RUNBOOK.md 고치기: 서버 이름 (db-new), 백업 자리 (/backup/daily), 확인하는 법 ("확인: "), 사람을 부르는 법 ("누가 부르나: "). 옛 이름 db-old 가 남은 줄 수 (0) → answers/old.txt',
        hint: '`cat drill.log` 에 틀린 곳이 하나씩 있어요. 편집기에서 고치고 db-old 는 지워요. 다 지웠는지 `grep -c db-old RUNBOOK.md > answers/old.txt` 로 세어요.',
        check: [
          { file: 'RUNBOOK.md', contains: 'db-new' },
          { file: 'RUNBOOK.md', contains: '/backup/daily' },
          { file: 'RUNBOOK.md', contains: '확인: ' },
          { file: 'RUNBOOK.md', contains: '누가 부르나: ' },
          { file: 'answers/old.txt', equals: '0\n' },
        ],
        solve: [
          sh('cat drill.log'),
          edit('RUNBOOK.md', BOOK, NEW.join('\n') + '\n'),
          sh('grep -c db-old RUNBOOK.md > answers/old.txt'),
        ],
        note: '읽어 보기만 했다면 다 맞아 보였을 거예요. 따라 해 봐야 틀린 곳이 나와요.',
      },
      writeDoc(
        'NEXT.md: "언제: ", "누가: " (문서를 처음 보는 사람), "무엇이: ", "멈추기: " 네 줄',
        'NEXT.md',
        [
          `언제: 석 달마다 한 번. 낮에, 미리 알리고`,
          `누가: 이 문서를 처음 보는 사람. ${josa(people[1]!, '은', '는')} 옆에서 말하지 않고 적기만`,
          '무엇이: 다음에는 카드사 연결이 끊긴 것으로',
          '멈추기: 진짜 장애가 나면 바로 그만둬요. 연습용 복사본에서만 해요',
        ],
        ['언제: ', '누가: ', '무엇이: ', '멈추기: '],
        '잘 아는 사람이 하면 문서의 구멍이 안 보여요.',
        '멈추는 법이 없는 연습은 장애가 돼요.',
      ),
      saveWork(
        ['RUNBOOK.md', 'grade.py', 'test_grade.py', 'NEXT.md'],
        'docs: 해 본 대로 고친 문서',
        '이 문서는 이제 해 본 날짜가 있어요.',
      ),
    ],
  }
})

// ── 5. 이사 순서 ──

export const moveOrder = job((pick) => {
  const s = pick(
    ['web', 'order', 'pay', 'stock', 'mail', 'log'],
    ['app', 'cart', 'bill', 'goods', 'push', 'audit'],
    ['site', 'book', 'card', 'room', 'chat', 'trace'],
    ['shop', 'ship', 'bank', 'depot', 'sms', 'event'],
  )
  /** Who calls whom, a second. 1 and 2 call each other all the time; so do they with 3 a little. */
  const heavy = pick(900, 1200, 750, 1500)
  const calls: [string, string, number][] = [
    [s[0]!, s[1]!, 40],
    [s[1]!, s[2]!, heavy],
    [s[2]!, s[1]!, heavy - 100],
    [s[1]!, s[3]!, pick(30, 20, 45, 25)],
    [s[1]!, s[4]!, 5],
    [s[2]!, s[5]!, pick(12, 9, 14, 8)],
    [s[3]!, s[5]!, 10],
    [s[0]!, s[5]!, 7],
  ]
  const shift = pick(0, 3, 5, 2)
  const mixed = calls.map((_, i) => calls[(i * 3 + shift) % calls.length]!)
  const MS = pick(8, 12, 6, 15)
  /** Together or not at all: more than 500 calls a second between them. */
  const group = (n: string) => (n === s[1] || n === s[2] ? [s[1]!, s[2]!].sort() : [n])
  const waves: string[][] = []
  const gone = new Set<string>()
  while (gone.size < 6) {
    const ready = s.filter(
      (n) =>
        !gone.has(n) && group(n).every((g) => calls.every(([a, b]) => a !== g || gone.has(b) || group(g).includes(b))),
    )
    waves.push([...ready].sort())
    ready.forEach((n) => gone.add(n))
  }
  const BUG = `    return [sorted({a for a, _, _ in calls} | {b for _, b, _ in calls})]
`
  const FIX = `    names = {n for a, b, _ in calls for n in (a, b)}
    boss = {n: n for n in names}

    def top(n):
        while boss[n] != n:
            n = boss[n]
        return n

    for a, b, many in calls:
        if many > HEAVY:
            x, y = sorted((top(a), top(b)))
            boss[y] = x
    needs = {}
    for a, b, _ in calls:
        if top(a) != top(b):
            needs.setdefault(top(a), set()).add(top(b))
    out, gone = [], set()
    while len(gone) < len(names):
        ready = {n for n in names if n not in gone and needs.get(top(n), set()) <= gone_tops(gone, top)}
        if not ready:
            raise ValueError('서로 기다려요')
        out.append(sorted(ready))
        gone |= ready
    return out


def gone_tops(gone, top):
    return {top(n) for n in gone}
`
  return {
    id: 'black-move-order',
    title: '서버 이사하는 날',
    summary:
      '서버를 다른 곳으로 옮긴다. 아무거나 먼저 옮기면 서로 부르는 거리가 멀어져 화면이 몇 초씩 걸린다. 누가 누구를 얼마나 부르는지 보고, 꼭 함께 가야 하는 짝과 이사 순서를 정한다.',
    rank: 'lead',
    skill: '이전 계획 · Python · Linux',
    chapter: 'algo-graph',
    culture: '자주 이야기하는 것끼리 함께 옮긴다',
    names: ['waves.py', 'calls.csv', 'waves.txt'],
    order: `제일 중요한 게 ${s[2]} 잖아. ${s[2]} 부터 옮겨. 하나씩 하나씩. 천천히 하면 안전하잖아.`,
    advice: `${josa(s[1]!, '과', '와')} ${josa(s[2]!, '은', '는')} 1초에 ${heavy}번을 불러요. 하나만 옮기면 부를 때마다 두 건물 사이를 오가요. 이 둘은 함께 가야 해요. 그리고 누군가 기대는 것 (불리는 쪽) 이 먼저 가 있어야 해요.`,
    done: [
      '이사했다며? 언제? 어제? 나 어제 하루 종일 썼는데?',
      '둘을 떼어 놨으면 주문 하나에 몇 초씩 걸렸을 거예요. 함께 가니까 아무도 몰랐어요.',
    ],
    files: {
      ...ANSWERS,
      'calls.csv': csv('from,to,per_sec', mixed),
      'test_waves.py': `"""waves.py 테스트. 실행: python3 test_waves.py (테스트는 고치지 마세요)"""
from waves import waves

assert waves([('a', 'b', 1)]) == [['b'], ['a']], '불리는 쪽이 먼저 가 있어야 해요'
assert waves([('a', 'b', 1), ('c', 'b', 1), ('d', 'a', 1)]) == [['b'], ['a', 'c'], ['d']], '함께 갈 수 있으면 같은 날'
assert waves([('a', 'b', 900), ('b', 'a', 900), ('b', 'c', 1)]) == [['c'], ['a', 'b']], '자주 부르는 둘은 함께'
assert waves([('a', 'b', 900), ('b', 'c', 900), ('c', 'a', 1), ('c', 'd', 1), ('e', 'b', 1)]) == [['d'], ['a', 'b', 'c'], ['e']], '셋이 이어져도'
assert waves([('a', 'b', 500)]) == [['b'], ['a']], '500 까지는 떨어져도 돼요'
assert waves([('a', 'b', 900), ('a', 'x', 1), ('y', 'b', 1)]) == [['x'], ['a', 'b'], ['y']], '짝 하나가 기다리면 둘 다 기다려요'
try:
    waves([('a', 'b', 1), ('b', 'a', 1)])
except ValueError:
    pass
else:
    raise AssertionError('가끔 서로 부르면 순서가 없어요')
assert waves([]) == []
print('OK — waves')
`,
    },
    setup: [
      repo('feat: 이사 순서', {
        'waves.py': `"""서버 이사 순서. 실행: python3 waves.py calls.csv (하루가 한 줄)"""
import csv
import sys

HEAVY = 500


def waves(calls):
    """calls: [(부르는 쪽, 불리는 쪽, 1초에 몇 번)]. 날마다 옮길 이름들 [[이름순], …].

    - 1초에 HEAVY 번 넘게 부르는 둘은 같은 날 (이어지면 모두 한 묶음).
    - 묶음은 자기가 부르는 다른 묶음이 모두 앞선 날에 갔을 때 가요. 갈 수 있으면 바로 그날.
    - 묶음끼리 서로 기다리면 ValueError.
    """
${BUG}

if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf-8') as f:
        rows = [(r['from'], r['to'], int(r['per_sec'])) for r in csv.DictReader(f)]
    for day in waves(rows):
        print(' '.join(day))
`,
      }),
    ],
    steps: [
      {
        label: '1초에 가장 많이 부르는 줄: 부르는 쪽과 불리는 쪽 → answers/pair.txt (예: a b)',
        hint: '`sort -t, -k3 -n -r calls.csv | head -2`',
        check: [{ answer: `${s[1]} ${s[2]}`, file: 'answers/pair.txt' }],
        solve: [sh('sort -t, -k3 -n -r calls.csv | head -2'), sh(`echo "${s[1]} ${s[2]}" > answers/pair.txt`)],
        note: '반대쪽으로도 거의 그만큼 불러요. 둘은 사실 한 덩어리예요.',
      },
      {
        label: `두 건물 사이는 한 번에 ${MS}ms 가 더 걸린다. 주문 하나가 이 둘 사이를 ${pick(60, 45, 80, 50)}번 오간다면, 떼어 놓았을 때 더 걸리는 ms → answers/slow.txt`,
        hint: `곱하기예요. \`python3 -c "print(${MS} * ${pick(60, 45, 80, 50)})"\``,
        check: [{ answer: String(MS * pick(60, 45, 80, 50)), file: 'answers/slow.txt' }],
        solve: [
          sh(`python3 -c "print(${MS} * ${pick(60, 45, 80, 50)})" > answers/slow.txt`),
          sh('cat answers/slow.txt'),
        ],
        note: '한 번은 눈에 안 보이지만 수십 번이면 화면이 멈춘 것처럼 보여요.',
      },
      fixCode(
        '⟦함께 갈 묶음과 순서¦전부를 하루에 옮기라고 한다⟧',
        'waves.py',
        'test_waves.py',
        BUG,
        FIX,
        '먼저 HEAVY 를 넘는 짝끼리 대표를 하나로 이어요. 그다음 묶음마다 "내가 부르는 다른 묶음" 을 모으고, 그것이 모두 떠난 묶음을 하루씩 보내요. 아무도 못 가는데 남아 있으면 ValueError.',
        '묶기 (유니온 파인드) 와 줄 세우기 (위상 정렬) 를 이어 붙인 거예요.',
      ),
      {
        label: '이사 순서를 waves.txt 로 (하루가 한 줄)',
        hint: '`python3 waves.py calls.csv > waves.txt`',
        check: [{ file: 'waves.txt', equals: waves.map((w) => w.join(' ')).join('\n') + '\n' }],
        solve: [sh('python3 waves.py calls.csv > waves.txt'), sh('cat waves.txt')],
        note: `실장 말대로 ${s[2]} 부터였다면 첫날에 가장 큰 사고가 났어요.`,
      },
      writeDoc(
        'MOVING.md: "며칠: " (숫자), "함께: " (두 이름), "되돌리기: ", "그날 볼 것: " 네 줄',
        'MOVING.md',
        [
          `며칠: ${waves.length}일. 하루에 한 묶음씩, 사이에 하루씩 지켜봐요`,
          `함께: ${josa(s[1]!, '과', '와')} ${s[2]}. 떼어 놓지 않아요`,
          '되돌리기: 옛 서버는 2주 동안 켜 두고, 주소만 되돌리면 돌아와요',
          '그날 볼 것: 주문 하나에 걸리는 시간, 오류 비율',
        ],
        [`며칠: ${waves.length}`, '함께: ', s[1]!, s[2]!, '되돌리기: ', '그날 볼 것: '],
        '이사하는 날 아침에 모두가 볼 글이에요.',
        '되돌아올 길이 있으면 떠나는 게 안 무서워요.',
      ),
      saveWork(
        ['waves.py', 'test_waves.py', 'waves.txt', 'MOVING.md'],
        'feat: 함께 가는 이사',
        '가장 중요한 것은 처음도 끝도 아니고, 짝과 함께 갔어요.',
      ),
    ],
  }
})

// ── 6. 연봉 차이 ──

export const payGap = job((pick) => {
  const step = pick(3, 5, 9, 11)
  const LEVEL = ['주니어', '미들', '시니어']
  const mid = pick([3600, 5000, 7000], [3800, 5200, 7200], [3400, 4800, 6800], [3700, 5400, 7600])
  /** Two ways people came in: hired new, or grown here. Those grown here fell behind. */
  const people = range(36).map((i) => {
    const lv = i % 3
    const grown = lv === 2 ? i % 2 === 0 : lv === 1 ? i % 4 !== 1 : i % 6 !== 0
    return {
      id: 101 + i,
      lv: LEVEL[lv]!,
      way: grown ? '자람' : '새로',
      won: mid[lv]! + ((i * step) % 7) * 50 - (grown && lv ? 600 : 0),
    }
  })
  const of = (f: (p: (typeof people)[number]) => boolean) => people.filter(f).map((p) => p.won)
  const avg = (xs: number[]) => Math.floor(sum(xs) / xs.length)
  const raw = avg(of((p) => p.way === '새로')) - avg(of((p) => p.way === '자람'))
  const gap = LEVEL.map(
    (l) =>
      [l, avg(of((p) => p.lv === l && p.way === '새로')) - avg(of((p) => p.lv === l && p.way === '자람'))] as const,
  )
  const floor = mid.map((m) => m - pick(100, 150, 120, 80))
  const low = people.filter((p) => p.won < floor[LEVEL.indexOf(p.lv)]!)
  const need = sum(low.map((p) => floor[LEVEL.indexOf(p.lv)]! - p.won))
  const SETUP = `DROP TABLE IF EXISTS black_gap_pay, black_gap_band, black_gap_fix;
CREATE TABLE black_gap_pay (id int PRIMARY KEY, level text NOT NULL, way text NOT NULL, won int NOT NULL);
INSERT INTO black_gap_pay VALUES ${values(people.map((p) => [p.id, p.lv, p.way, p.won]))};
CREATE TABLE black_gap_band (level text PRIMARY KEY, low int NOT NULL);
INSERT INTO black_gap_band VALUES ${values(LEVEL.map((l, i) => [l, floor[i]!]))};
CREATE TABLE black_gap_fix (id int PRIMARY KEY, raise int NOT NULL CHECK (raise > 0));`
  const GAP =
    "SELECT level, floor(avg(won) FILTER (WHERE way = '새로'))::int - floor(avg(won) FILTER (WHERE way = '자람'))::int AS gap FROM black_gap_pay GROUP BY level"
  const FIXSQL =
    'INSERT INTO black_gap_fix SELECT p.id, b.low - p.won FROM black_gap_pay p JOIN black_gap_band b USING (level) WHERE p.won < b.low'
  const BUG = `    return {g: sum(xs) // len(xs) for g, xs in groups.items()}
`
  const FIX = `    small = [g for g, xs in groups.items() if 0 < len(xs) < MOST]
    out = {g: sum(xs) // len(xs) for g, xs in groups.items() if len(xs) >= MOST}
    if len(small) == 1 and out:
        least = min(out, key=lambda g: (len(groups[g]), g))
        del out[least]
    return out
`
  const SPLIT_BUG = `    return {i: money // len(gaps) for i in gaps}
`
  const SPLIT_FIX = `    left, out = money, {}
    for i in sorted(gaps, key=lambda i: (-gaps[i], i)):
        give = min(gaps[i], left // UNIT * UNIT)
        if give <= 0:
            break
        out[i] = give
        left -= give
    return out
`
  return {
    id: 'black-pay-gap',
    title: '오래 다니면 손해',
    summary:
      '같은 일을 하는데 새로 온 사람이 더 받는다. 전체 평균으로 보면 차이가 작거나 엉뚱해 보인다. 직급마다 나눠 다시 재고, 바닥보다 낮은 사람을 찾아 드는 돈을 셈하고, 한 사람의 연봉이 드러나지 않게 알린다.',
    rank: 'lead',
    skill: '보상 · SQL · Python',
    chapter: 'lead-appraisal',
    culture: '달라고 하는 사람에게만 주지 않는다',
    names: ['share.py', 'black_gap_fix'],
    order:
      '오래 다닌 사람들이 불만이래. 그만둔다고 하는 사람만 조용히 올려 줘. 나머지는 모르게. 그리고 연봉표 전체 메일로 돌려서 별 차이 없다고 보여 줘.',
    advice:
      '그만둔다고 해야 올려 주면 모두 이력서를 쓰게 돼요. 직급을 섞어 평균을 내면 진짜 차이가 안 보이니 직급마다 견주세요. 그리고 연봉은 남의 것이에요. 사람이 적은 묶음의 평균은 그 사람의 연봉을 말하는 것과 같아서 보여 주면 안 돼요.',
    done: [
      '말 안 한 사람까지 올려 줬더니 나간다던 사람이 안 나간대. 이상하지, 돈을 더 썼는데 덜 나갔어.',
      '한 사람을 새로 뽑는 돈보다 적었어요. 그리고 다들 "먼저 봐 줬다" 고 했어요.',
    ],
    files: {
      ...ANSWERS,
      'test_show.py': `"""share.py 의 show 테스트. 실행: python3 test_show.py (테스트는 고치지 마세요)"""
from share import show

five, six = [10] * 5, [20] * 6
assert show({'a': five, 'b': six}) == {'a': 10, 'b': 20}
assert show({'a': five, 'b': six, 'c': [99] * 4, 'd': [50] * 3}) == {'a': 10, 'b': 20}, '다섯보다 적은 묶음은 숨겨요'
got = show({'a': five, 'b': six, 'c': [99] * 4})
assert got == {'b': 20}, ('하나만 숨기면 전체에서 빼서 알아낼 수 있어요. 가장 작은 하나를 더 숨겨요', got)
assert show({'a': five, 'b': [30] * 5, 'c': [99]}) == {'b': 30}, '크기가 같으면 이름순 첫째'
assert show({'c': [99] * 2}) == {} and show({}) == {}
assert show({'a': five, 'b': six, 'e': []}) == {'a': 10, 'b': 20}, '빈 묶음은 숨길 것도 없어요'
print('OK — show')
`,
      'test_split.py': `"""share.py 의 split 테스트. 실행: python3 test_split.py (테스트는 고치지 마세요)"""
from share import split

assert split({1: 300, 2: 100}, 1000) == {1: 300, 2: 100}, '넉넉해도 모자란 만큼만'
assert split({1: 100, 2: 300, 3: 200}, 400) == {2: 300, 3: 100}, '가장 뒤처진 사람부터'
assert split({2: 100, 1: 100}, 100) == {1: 100}, '같으면 번호순'
assert split({1: 300}, 125) == {1: 120}, '10 만 원 단위로 (10 의 배수로 내림)'
assert split({1: 300}, 9) == {} and split({}, 100) == {}
print('OK — split')
`,
    },
    setup: [
      repo('feat: 보상', {
        'share.py': `"""연봉을 다루는 두 가지. 돈은 만 원."""

MOST = 5
UNIT = 10


def show(groups):
    """groups: {묶음: [연봉]}. 보여 줘도 되는 {묶음: 평균 (소수점 버림)}.

    - 사람이 MOST 보다 적은 묶음은 숨겨요.
    - 숨긴 묶음이 딱 하나면 전체에서 빼서 알 수 있으니, 보이는 것 중 사람이 가장 적은 (같으면 이름순) 하나를 더 숨겨요.
    - 빈 묶음은 보여 주지 않고, 숨긴 것으로 세지도 않아요.
    """
${BUG.replace('len(xs) for g, xs in groups.items()}', 'max(1, len(xs)) for g, xs in groups.items()}')}

def split(gaps, money):
    """gaps: {번호: 모자란 만 원}. money 안에서 가장 많이 모자란 사람부터 (같으면 번호순) 채워요. {번호: 올릴 만 원}.

    모자란 만큼까지만. 돈이 모자라면 UNIT 의 배수로 내려서 주고, 0 이면 멈춰요.
    """
${SPLIT_BUG.replace('len(gaps)', 'max(1, len(gaps))')}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `직급을 안 나누고 견주면: "새로" 온 사람의 평균 - 여기서 "자람" 의 평균 (만 원, 저마다 소수점 버림)`,
        'raw.txt',
        [raw],
        {
          sql: "SELECT floor(avg(won) FILTER (WHERE way = '새로'))::int - floor(avg(won) FILTER (WHERE way = '자람'))::int FROM black_gap_pay",
        },
        '새로 온 사람 중에 시니어가 많으면 평균이 저절로 높아져요. 이 숫자로는 아무 말도 할 수 없어요.',
      ),
      lookUp(
        '직급마다 나눠서 다시 (미들, 시니어 순서로 예: 미들 100)',
        'gap.txt',
        gap.slice(1).map((g) => `${g[0]} ${g[1]}`),
        { sql: `${GAP} ORDER BY 1` },
        '같은 일을 하는 사람끼리 견줘야 진짜 차이가 보여요.',
      ),
      {
        label: 'black_gap_fix 에 직급의 바닥 (black_gap_band 의 low) 보다 적게 받는 모두와 모자란 만큼 (raise) 넣기',
        hint: `\`${FIXSQL}\``,
        check: [
          {
            sql: 'SELECT id::text, raise::text FROM black_gap_fix ORDER BY black_gap_fix.id',
            rows: low.map((p) => [String(p.id), String(floor[LEVEL.indexOf(p.lv)]! - p.won)]),
          },
        ],
        solve: [sql(FIXSQL)],
        note: '그만둔다고 말한 사람이 아니라 바닥보다 낮은 사람 모두예요. 말하지 않은 사람이 더 많아요.',
      },
      lookUp(
        '모두 채우는 데 드는 한 해의 돈 (만 원)',
        'need.txt',
        [need],
        { sql: 'SELECT sum(raise) FROM black_gap_fix' },
        '시니어 한 명이 나가고 새로 뽑을 때까지의 손해보다 적어요.',
      ),
      fixCode(
        '⟦한 사람의 연봉이 드러나지 않게 보여 주기¦한 명뿐인 직급은 그 사람 연봉이 그대로 보인다⟧',
        'share.py',
        'test_show.py',
        BUG.replace('len(xs) for g, xs in groups.items()}', 'max(1, len(xs)) for g, xs in groups.items()}'),
        FIX,
        '사람이 1 ~ 4명인 묶음을 세고, 5명 이상만 평균을 내요. 숨긴 게 딱 하나면 보이는 것 가운데 `min(…, key=lambda g: (사람 수, g))` 하나를 더 지워요.',
        '전체 평균과 나머지 묶음을 알면 숨긴 하나는 빼기로 나와요.',
      ),
      fixCode(
        '⟦돈이 모자랄 때는 가장 뒤처진 사람부터¦돈을 모두에게 똑같이 나눈다⟧',
        'share.py',
        'test_split.py',
        SPLIT_BUG.replace('len(gaps)', 'max(1, len(gaps))'),
        SPLIT_FIX,
        '`(-모자란 만큼, 번호)` 로 줄 세워, 하나씩 `min(모자란 만큼, 남은 돈을 10 단위로 내린 것)` 을 줘요. 0 이면 멈춰요.',
        '똑같이 나누면 조금 모자란 사람은 넘치고 많이 모자란 사람은 그대로예요.',
      ),
      writeDoc(
        `PAY.md: "드는 돈: ⟦${need}¦N⟧만 원", "누구에게: ", "앞으로: " 세 줄. 사람 번호나 한 사람의 연봉은 적지 않기`,
        'PAY.md',
        [
          `드는 돈: ${need}만 원 (한 해)`,
          `누구에게: 직급의 바닥보다 낮은 ${low.length}명 모두. 말했든 안 했든`,
          '앞으로: 해마다 새로 뽑는 연봉과 견줘 바닥을 다시 정하고, 뒤처진 사람을 먼저 찾아가요',
        ],
        [`드는 돈: ${need}만 원`, '누구에게: ', '앞으로: '],
        '대표님께 올릴 글이라 연봉표를 붙이지 않아도 되게 써요.',
        '연봉표 메일은 보내지 않았어요. 필요한 건 표가 아니라 고친다는 약속이에요.',
      ),
      saveWork(
        ['share.py', 'test_show.py', 'test_split.py', 'PAY.md'],
        'docs: 먼저 찾아가는 보상',
        '커밋에 연봉은 한 줄도 없어요.',
      ),
    ],
  }
})

export const moreLead3: Dealt[] = [aiBill, gamedMetric, whatFirst, fireDrill, moveOrder, payGap]
