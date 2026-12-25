import type { Dealt } from './deal'
import {
  ANSWERS,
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
  two,
  values,
  writeDoc,
} from './parts'

/** 하드 100 (docs/HELL100_PLAN.md) 리드 둘째 묶음: 밖과의 약속. 날짜, 데이터, 돈, 옛 시스템, 떠나는 손님. */

// ── 1. 며칠 걸려요 ──

export const howLong = job((pick) => {
  const step = pick(3, 9, 11, 13)
  /** Days each finished piece really took: most are short, a few very long. */
  const done = range(40).map((i) => ({
    id: i + 1,
    guess: 1 + ((i * step) % 4),
    days: i % 10 === 7 ? 14 + ((i * step) % 9) : 1 + ((i * step) % 7),
  }))
  const sorted = done.map((d) => d.days).sort((a, b) => a - b)
  const pct = (p: number) => sorted[Math.ceil((p * sorted.length) / 100) - 1]!
  const weeks = range(12).map((w) => ({ w: w + 1, n: [4, 2, 5, 3, 0, 4, 3, 5, 1, 4, 2, 3][(w + step) % 12]! }))
  const LEFT = pick(18, 22, 16, 20)
  const over = Math.floor((sum(done.map((d) => d.days)) * 100) / sum(done.map((d) => d.guess)))
  const SETUP = `DROP TABLE IF EXISTS black_long_done, black_long_week;
CREATE TABLE black_long_done (id int PRIMARY KEY, guess int NOT NULL, days int NOT NULL);
INSERT INTO black_long_done VALUES ${values(done.map((d) => [d.id, d.guess, d.days]))};
CREATE TABLE black_long_week (week int PRIMARY KEY, finished int NOT NULL);
INSERT INTO black_long_week VALUES ${values(weeks.map((x) => [x.w, x.n]))};`
  /** The same small generator the player's code uses, so both land on the same weeks. */
  const forecast = (left: number, hist: number[], sure: number) => {
    let seed = 7
    const ends: number[] = []
    for (let t = 0; t < 1000; t++) {
      let rest = left
      let w = 0
      while (rest > 0) {
        seed = (seed * 48271) % 2147483647
        rest -= hist[seed % hist.length]!
        w++
      }
      ends.push(w)
    }
    ends.sort((a, b) => a - b)
    return ends[Math.ceil((sure * 1000) / 100) - 1]!
  }
  const hist = weeks.map((x) => x.n)
  const half = forecast(LEFT, hist, 50)
  const safe = forecast(LEFT, hist, 85)
  const BUG = `    return -(-left // (sum(history) // len(history)))
`
  const FIX = `    if left <= 0:
        return 0
    if not any(history):
        raise ValueError('끝낸 일이 하나도 없어요')
    pick = picker()
    ends = []
    for _ in range(TRIES):
        rest, weeks = left, 0
        while rest > 0:
            rest -= history[pick() % len(history)]
            weeks += 1
        ends.append(weeks)
    ends.sort()
    return ends[-(-sure * TRIES // 100) - 1]
`
  return {
    id: 'black-how-long',
    title: '그래서 며칠 걸려요?',
    summary:
      '"이틀이면 돼요" 가 언제나 일주일이 된다. 어림이 얼마나 빗나갔는지 재고, ⟦어림 대신 지난 석 달에 실제로 끝낸 속도로 천 번 돌려 보아, "반반" 인 날짜와 "거의 확실한" 날짜를 나눠 말한다.¦지킬 수 있는 날짜를 말하는 법을 만든다.⟧',
    rank: 'lead',
    skill: '예측 · SQL · Python',
    chapter: 'lead-planning',
    culture: '날짜는 하나가 아니라 얼마나 확실한지와 함께 말한다',
    names: ['when.py', 'black_long_done'],
    order: `남은 일이 ${LEFT}개? 평균 내서 딱 날짜 하나로 말해. 대표님은 숫자 두 개 싫어해.`,
    advice:
      '평균 날짜는 반은 늦는 날짜예요. 일은 대개 금방 끝나지만 몇 개가 아주 오래 걸려요. 어림한 날짜를 더하지 말고, 지난 주들에 실제로 몇 개를 끝냈는지를 뽑아 여러 번 돌려 보세요. 그러면 "85% 는 이 안에" 라고 말할 수 있어요.',
    done: [
      '"85% 는 이 안에 끝나요" 했더니 대표님이 "15% 는 뭔데" 래. 그래서 그걸 이야기했어. 회의가 이상하게 좋았어.',
      '늦을 수 있는 까닭을 미리 이야기하면, 늦어도 거짓말이 아니에요.',
    ],
    files: {
      ...ANSWERS,
      'test_when.py': `"""when.py 테스트. 실행: python3 test_when.py (테스트는 고치지 마세요)"""
from when import weeks_for

assert weeks_for(10, [5, 5], 85) == 2 and weeks_for(11, [5, 5], 85) == 3
assert weeks_for(0, [3], 85) == 0
mixed = [0, 0, 0, 12]
assert weeks_for(12, mixed, 50) < weeks_for(12, mixed, 85) < weeks_for(12, mixed, 99), '더 확실하게 말하려면 더 뒤로'
assert weeks_for(12, mixed, 85) >= 6, ('평균은 한 주에 3개라 4주지만, 0개인 주가 이어질 수 있어요', weeks_for(12, mixed, 85))
assert weeks_for(12, mixed, 85) == weeks_for(12, mixed, 85), '물을 때마다 달라지면 아무도 안 믿어요'
try:
    weeks_for(3, [0, 0], 50)
except ValueError:
    pass
else:
    raise AssertionError('한 개도 못 끝낸 기록으로는 알 수 없어요 (영영 돌면 안 돼요)')
print('OK — when')
`,
    },
    setup: [
      repo('feat: 언제 끝나나', {
        'when.py': `"""지난 속도로 언제 끝날지 천 번 돌려 보기. 실행: python3 when.py <남은 수> <몇 %> <주마다 끝낸 수> …"""
import sys

TRIES = 1000


def picker():
    """부를 때마다 다음 (아무렇게나 섞인) 수를 주는 함수. 처음부터 다시 부르면 늘 같은 순서예요."""
    now = 7

    def pick():
        nonlocal now
        now = now * 48271 % 2147483647
        return now

    return pick


def weeks_for(left, history, sure):
    """남은 left 개를 sure % 로 끝낼 수 있는 가장 적은 주 수. history: 지난 주마다 끝낸 수.

    - TRIES 번 해 봐요. 한 번마다: 남은 것이 0 이하가 될 때까지 history[pick() % 길이] 를 빼며 주를 세요.
    - 작은 것부터 줄 세워, 앞에서 (sure * TRIES / 100 을 올림) 번째. picker() 는 한 번만 만들어 계속 써요.
    - left 가 0 이면 0. history 가 모두 0 이면 ValueError.
    """
${BUG}

if __name__ == '__main__':
    print(weeks_for(int(sys.argv[1]), [int(n) for n in sys.argv[3:]], int(sys.argv[2])))
`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '실제로 걸린 날의 합은 어림 (guess) 의 합의 몇 % 인가 (소수점 버림)',
        'over.txt',
        [over],
        { sql: 'SELECT sum(days) * 100 / sum(guess) FROM black_long_done' },
        '게을러서가 아니에요. 어림은 "아무 일도 안 생기면" 의 날짜라서 그래요.',
      ),
      lookUp(
        '일 하나가 끝나는 데 걸린 날: 절반이 끝나는 날 (50%) 과 85% 가 끝나는 날 (percentile_disc)',
        'days.txt',
        [`${pct(50)} ${pct(85)}`],
        {
          sql: 'SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY days), percentile_disc(0.85) WITHIN GROUP (ORDER BY days) FROM black_long_done',
          hint: '`SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY days), percentile_disc(0.85) WITHIN GROUP (ORDER BY days) FROM black_long_done`. 두 수를 빈칸으로 띄워 한 줄에.',
        },
        '"하나에 며칠이에요?" 에도 두 숫자로 답하면 돼요.',
      ),
      fixCode(
        '⟦천 번 돌려 보고 답하기¦평균으로 나눠 날짜 하나만 말한다⟧',
        'when.py',
        'test_when.py',
        BUG,
        FIX,
        '`pick = picker()` 를 한 번 만들고, TRIES 번 되풀이하며 끝난 주 수를 모아 줄 세워요. 몇 번째인지는 `-(-sure * TRIES // 100) - 1`. 0개인 기록만 있으면 끝나지 않으니 먼저 막아요.',
        '이런 방법을 몬테카를로라고 해요. 어려운 식 대신 많이 해 보는 거예요.',
      ),
      {
        label: `남은 ${LEFT}개를 지난 12주의 기록 (black_long_week) 으로: 50% 와 85% 의 주 수 → answers/weeks.txt (예: 3 4)`,
        hint: `\`SELECT string_agg(finished::text, ' ' ORDER BY week) FROM black_long_week\` 로 기록을 보고 \`python3 when.py ${LEFT} 50 ${hist.join(' ')}\` 과 \`… ${LEFT} 85 …\``,
        check: [{ answer: `${half} ${safe}`, file: 'answers/weeks.txt' }],
        solve: [
          sql("SELECT string_agg(finished::text, ' ' ORDER BY week) FROM black_long_week"),
          sh(`python3 when.py ${LEFT} 50 ${hist.join(' ')}`),
          sh(`python3 when.py ${LEFT} 85 ${hist.join(' ')}`),
          sh(`echo "${half} ${safe}" > answers/weeks.txt`),
        ],
        note: '0개를 끝낸 주도 기록에서 빼지 않았어요. 아픈 주도, 장애가 난 주도 앞으로 또 와요.',
      },
      writeDoc(
        `WHEN.md: "반반: ⟦${half}¦N⟧주", "거의 확실: ⟦${safe}¦N⟧주", "당기려면: " (무엇을 빼면) 세 줄`,
        'WHEN.md',
        [
          `반반: ${half}주. 이 날짜로 약속하면 두 번에 한 번은 늦어요`,
          `거의 확실: ${safe}주 (85%). 밖에 말할 날짜예요`,
          '당기려면: 사람이 아니라 남은 일의 수를 줄여요. 없어도 되는 것 넷을 다음으로',
        ],
        [`반반: ${half}주`, `거의 확실: ${safe}주`, '당기려면: '],
        '날짜를 바꿀 수 있는 손잡이는 "몇 개를 하느냐" 예요.',
        '"더 열심히" 는 손잡이가 아니에요.',
      ),
      saveWork(
        ['when.py', 'test_when.py', 'WHEN.md'],
        'feat: 두 날짜로 말하기',
        '이제 매주 월요일에 다시 돌려 봐요. 날짜는 살아 있는 숫자예요.',
      ),
    ],
  }
})

// ── 2. 데이터 약속 ──

export const dataContract = job((pick) => {
  const [a, b, c, d] = pick(
    ['total', 'coupon', 'city', 'memo'],
    ['price', 'point', 'area', 'note'],
    ['amount', 'gift', 'zone', 'tag'],
    ['cost', 'sale', 'region', 'label'],
  )
  const teams = pick(
    ['정산', '추천', '통계', '배송'],
    ['회계', '광고', '분석', '물류'],
    ['세금', '알림', '보고', '창고'],
    ['환불', '검색', '예측', '포장'],
  )
  const step = pick(1, 2, 3, 4)
  /** Which fields each team reads. */
  const reads: [string, string][] = [
    [teams[0]!, a!],
    [teams[0]!, 'id'],
    [teams[1]!, b!],
    [teams[1]!, 'id'],
    [teams[2]!, c!],
    [teams[2]!, a!],
    [teams[3]!, 'id'],
    [teams[3]!, c!],
  ]
  const OLD = { id: 'int', [a!]: 'int', [b!]: 'int?', [c!]: 'text' }
  const NEW = { id: 'int', [a!]: 'text', [c!]: 'text?', [d!]: 'text' }
  const rows = range(12).map(
    (i) =>
      [
        900 + i,
        `${((i * step) % 9) + (i === 7 ? 12 : 1)},${two((i * 7) % 90)}0`,
        i % 4 === 1 ? null : ['서울', '부산', '대구'][i % 3]!,
        'x',
      ] as [number, string, string | null, string],
  )
  const real = rows.map((r) => Number(r[1].replace(',', '')))
  const SETUP = `DROP VIEW IF EXISTS black_pact_v1; DROP TABLE IF EXISTS black_pact_read, black_pact_v2;
CREATE TABLE black_pact_read (team text NOT NULL, field text NOT NULL);
INSERT INTO black_pact_read VALUES ${values(reads)};
CREATE TABLE black_pact_v2 (id int PRIMARY KEY, ${a} text NOT NULL, ${c} text, ${d} text NOT NULL);
INSERT INTO black_pact_v2 VALUES ${values(rows)};`
  const BUG = `    return [] if set(new) >= set(old) else ['필드가 없어졌어요']
`
  const FIX = `    out = []
    for name in sorted(old):
        if name not in new:
            out.append((name, '없어짐'))
            continue
        was, now = old[name], new[name]
        if was.rstrip('?') != now.rstrip('?') and (was.rstrip('?'), now.rstrip('?')) not in WIDER:
            out.append((name, '타입이 바뀜'))
        elif now.endswith('?') and not was.endswith('?'):
            out.append((name, '비어 있을 수 있음'))
    return out
`
  const broken = [a!, b!, c!].sort()
  const hurt = [...new Set(reads.filter((r) => broken.includes(r[1])).map((r) => r[0]))]
  const VIEW = `CREATE VIEW black_pact_v1 AS SELECT id, replace(${a}, ',', '')::int AS ${a}, NULL::int AS ${b}, coalesce(${c}, '모름') AS ${c} FROM black_pact_v2`
  return {
    id: 'black-data-contract',
    title: '말없이 바뀐 칸',
    summary:
      '주문 팀이 표를 "정리" 한 다음 날, 다른 네 팀의 보고서가 깨졌다. 무엇이 깨지는 변경인지 가려내고, 누가 다치는지 세고, 옛 모양의 뷰로 다리를 놓고, 약속을 어기면 배포가 멈추게 한다.',
    rank: 'lead',
    skill: '데이터 계약 · SQL · Python',
    chapter: 'schema-registry',
    culture: '남이 읽는 칸은 내 마음대로 바꾸지 않는다',
    names: ['pact.py', 'black_pact_v1'],
    order: '주문 팀이 자기 표 고친 건데 왜 딴 팀이 난리야? 각자 알아서 맞추라고 해. 요즘 애들은 유연성이 없어.',
    advice:
      '칸을 더하는 건 괜찮아요. 없애거나, 타입을 바꾸거나, 없던 빈 값이 생기는 게 깨지는 변경이에요. 누가 무엇을 읽는지 표가 있으니 다치는 팀을 셀 수 있어요. 옛 모양의 뷰를 두고 두 달 동안 함께 가면 아무도 밤을 안 새워요.',
    done: [
      '유연성은 내가 없었네. 뷰 하나면 되는 걸 네 팀을 밤새울 뻔했어.',
      '이제 깨지는 변경은 배포 전에 빨간불이 떠요. 그리고 누구에게 말해야 하는지도 나와요.',
    ],
    files: {
      ...ANSWERS,
      'test_pact.py': `"""pact.py 테스트. 실행: python3 test_pact.py (테스트는 고치지 마세요)"""
from pact import breaks

old = {'a': 'int', 'b': 'text?', 'c': 'int', 'd': 'text'}
assert breaks(old, dict(old)) == []
assert breaks(old, {**old, 'z': 'text'}) == [], '더하는 것은 괜찮아요'
assert breaks(old, {k: v for k, v in old.items() if k != 'b'}) == [('b', '없어짐')]
assert breaks(old, {**old, 'a': 'text'}) == [('a', '타입이 바뀜')]
assert breaks(old, {**old, 'a': 'bigint'}) == [], 'int 를 bigint 로 넓히는 것은 괜찮아요'
assert breaks({'a': 'bigint'}, {'a': 'int'}) == [('a', '타입이 바뀜')], '좁히는 것은 안 돼요'
assert breaks(old, {**old, 'd': 'text?'}) == [('d', '비어 있을 수 있음')]
assert breaks(old, {**old, 'b': 'text'}) == [], '빈 값이 없어지는 것은 읽는 쪽에 괜찮아요'
assert breaks(old, {'a': 'text?', 'd': 'text'}) == [('a', '타입이 바뀜'), ('b', '없어짐'), ('c', '없어짐')], '칸마다 하나씩, 이름순'
print('OK — pact')
`,
      'v1.json': JSON.stringify(OLD) + '\n',
      'v2.json': JSON.stringify(NEW) + '\n',
    },
    setup: [
      repo('feat: 약속', {
        'pact.py': `"""표의 모양이 읽는 사람을 깨뜨리나. 실행: python3 pact.py v1.json v2.json (깨지는 게 있으면 끝 값 1)"""
import json
import sys

WIDER = {('int', 'bigint')}


def breaks(old, new):
    """old · new: {칸: 타입} (빈 값이 될 수 있으면 끝에 '?'). 깨지는 것 [(칸, 말)] 을 칸 이름순으로, 칸마다 하나.

    '없어짐' · '타입이 바뀜' (WIDER 로 넓히는 것은 괜찮음) · '비어 있을 수 있음' (없던 ? 가 생김). 이 순서로 봐요.
    """
${BUG}

if __name__ == '__main__':
    shapes = []
    for path in sys.argv[1:3]:
        with open(path, encoding='utf-8') as f:
            shapes.append(json.load(f))
    found = breaks(*shapes)
    for name, why in found:
        print(name, why)
    sys.exit(1 if found else 0)
`,
      }),
      { sql: SETUP },
    ],
    steps: [
      fixCode(
        '⟦깨지는 변경만 가려내기¦칸이 사라진 것만 알고, 뜻이 바뀐 것은 모른다⟧',
        'pact.py',
        'test_pact.py',
        BUG,
        FIX,
        "옛 칸을 이름순으로 하나씩 봐요. 없으면 없어짐. `rstrip('?')` 로 뗀 타입이 다르고 넓히는 것도 아니면 타입이 바뀜. 아니면 `?` 가 새로 생겼는지.",
        '더해진 칸은 묻지 않아요. 그래야 주문 팀도 자유롭게 더할 수 있어요.',
      ),
      {
        label: '이번 변경 (v1.json → v2.json) 에서 깨지는 칸 이름 → answers/broken.txt (한 줄에 하나)',
        hint: '`python3 pact.py v1.json v2.json` 의 첫 낱말들이에요.',
        check: [{ lines: { file: 'answers/broken.txt', equals: broken } }],
        solve: [
          sh("python3 pact.py v1.json v2.json | cut -d' ' -f1 > answers/broken.txt"),
          sh('cat answers/broken.txt'),
        ],
        note: `${d} 칸은 새로 생긴 것이라 목록에 없어요.`,
      },
      lookUp(
        '깨지는 칸을 하나라도 읽는 팀 (black_pact_read)',
        'teams.txt',
        hurt,
        {
          sql: `SELECT DISTINCT team FROM black_pact_read WHERE field IN (${broken.map((x) => `'${x}'`).join(', ')}) ORDER BY 1`,
        },
        '바꾸기 전에 이 팀들에게 물었으면 됐어요.',
      ),
      {
        label: `옛 모양의 뷰 black_pact_v1 ⟦(id, ${a} int, ${b} int, ${c}): ${josa(a, '은', '는')} 쉼표를 뺀 수로, 없어진 ${josa(b, '은', '는')} NULL, 빈 ${josa(c, '은', '는')} '모름'¦(v1.json 의 칸 이름 그대로): 글자가 된 금액은 쉼표를 뺀 int 로, 없어진 칸은 int 의 NULL, 비어도 되게 바뀐 칸의 빈 값은 '모름'⟧`,
        hint: `\`${VIEW}\``,
        check: [
          {
            sql: `SELECT id::text, (${a} + 0)::text, ${b}::text, ${c} FROM black_pact_v1 ORDER BY black_pact_v1.id`,
            rows: rows.map((r, i) => [String(r[0]), String(real[i]), null, r[2] ?? '모름']),
          },
        ],
        solve: [sql(VIEW), sql('SELECT * FROM black_pact_v1 LIMIT 3')],
        note: '읽는 팀은 이름만 black_pact_v1 로 바꾸면 돼요. 네 팀이 아니라 한 팀이 한 번 일했어요.',
      },
      lookUp(
        `새 표 그대로 (글자로) 셌을 때와 진짜 수로 셌을 때, 가장 큰 ⟦${josa(a, '이', '가')}¦금액이⟧ 다르다. 진짜 가장 큰 값`,
        'max.txt',
        [Math.max(...real)],
        { sql: `SELECT max(${a}) FROM black_pact_v1` },
        "글자로는 '9' 로 시작하는 것이 언제나 가장 커요. 에러도 안 나고 틀리는 숫자예요.",
      ),
      writeDoc(
        'PACT.md: "괜찮은 것: ", "깨지는 것: ", "깨야 할 때: " (새 표를 옆에 만들고 얼마 동안 함께 두나) 세 줄',
        'PACT.md',
        [
          '괜찮은 것: 칸을 더하기, int 를 bigint 로 넓히기',
          '깨지는 것: 칸 없애기, 타입 바꾸기, 빈 값이 생기기',
          '깨야 할 때: 새 표를 옆에 만들고, 읽는 팀 모두에게 알리고, 60일 동안 함께 둬요',
        ],
        ['괜찮은 것: ', '깨지는 것: ', '깨야 할 때: '],
        '바꾸지 말자가 아니라 바꾸는 방법을 정하는 글이에요.',
        '약속이 있으면 오히려 더 자주 바꿀 수 있어요.',
      ),
      saveWork(
        ['pact.py', 'test_pact.py', 'PACT.md'],
        'feat: 데이터 약속 검사',
        '이 검사를 주문 팀의 배포에 넣었어요.',
      ),
    ],
  }
})

// ── 3. 클라우드 청구서 ──

export const cloudBill = job((pick) => {
  const svc = pick(
    ['web', 'db', 'log', 'image', 'test'],
    ['api', 'cache', 'trace', 'video', 'lab'],
    ['shop', 'store', 'audit', 'photo', 'demo'],
    ['app', 'mart', 'event', 'media', 'stage'],
  )
  const base = pick(
    [310, 480, 90, 150, 220],
    [420, 260, 120, 340, 180],
    [280, 530, 70, 210, 240],
    [360, 410, 110, 190, 260],
  )
  const up = pick(2, 2, 2, 2)
  const step = pick(3, 5, 7, 11)
  const now = base.map((b, i) => (i === up ? b * 6 : b + ((i * step) % 5) * 8))
  /** [이름, 종류, 주인, 붙은 곳, 만 원] */
  const things = range(20).map((i) => {
    const kind = ['disk', 'server', 'ip', 'disk', 'server'][i % 5]!
    return {
      name: `${kind}-${i + 1}`,
      kind,
      owner: i % 6 === step % 6 ? null : svc[(i * step) % 5]!,
      on: kind === 'server' ? 'run' : i % 3 === 0 ? null : `server-${2 + 5 * (i % 4)}`,
      busy: kind === 'server' ? [3, 55, 62, 2, 48, 71, 4, 39][(i + step) % 8]! : null,
      won: 4 + ((i * step) % 13) * 3,
    }
  })
  const loose = things.filter((t) => t.on === null)
  const idle = things.filter((t) => t.kind === 'server' && t.busy! < 5)
  const SETUP = `DROP TABLE IF EXISTS black_bill_month, black_bill_thing;
CREATE TABLE black_bill_month (service text PRIMARY KEY, before int NOT NULL, now int NOT NULL);
INSERT INTO black_bill_month VALUES ${values(svc.map((s, i) => [s, base[i]!, now[i]!]))};
CREATE TABLE black_bill_thing (name text PRIMARY KEY, kind text NOT NULL, owner text, attached text, busy int, won int NOT NULL, state text NOT NULL DEFAULT 'keep');
INSERT INTO black_bill_thing (name, kind, owner, attached, busy, won) VALUES ${values(things.map((t) => [t.name, t.kind, t.owner, t.on, t.busy, t.won]))};`
  const all = sum(now)
  const GB = pick(900, 1100, 700, 1300)
  const BUG = `    return level >= 'DEBUG'
`
  const FIX = `    if LEVELS.index(level) >= LEVELS.index('WARN'):
        return True
    if level == 'DEBUG':
        return False
    return zlib.crc32(request.encode()) % 100 < percent
`
  const PLAN_BUG = `    return min(hours)
`
  const PLAN_FIX = `    def bill(n):
        return sum(n * reserved + max(0, h - n) * normal for h in hours)

    return min(range(max(hours, default=0) + 1), key=lambda n: (bill(n), n))
`
  return {
    id: 'black-cloud-bill',
    title: '청구서가 두 배가 됐다',
    summary:
      '클라우드 청구서가 뛰었다. 가장 큰 것이 아니라 가장 많이 늘어난 것을 찾고, 아무 데도 안 붙은 디스크와 노는 서버를 골라 표시하고, 로그를 덜 남기고, 미리 사 두는 대수를 셈한다.',
    rank: 'lead',
    skill: 'FinOps · SQL · Python',
    chapter: 'cto-finops',
    culture: '쓰는 팀이 자기 청구서를 본다',
    names: ['cost.py', 'black_bill_thing'],
    order: `제일 비싼 게 ${svc[now.indexOf(Math.max(...now.filter((_, i) => i !== up)))]}네! 그거 반으로 줄여. 그리고 주인 없는 건 지금 다 꺼. 콘센트 뽑듯이.`,
    advice:
      '원래 비싼 것과 갑자기 비싸진 것은 달라요. 늘어난 것부터 봐요. 그리고 주인이 안 적힌 것이 안 쓰는 것은 아니에요. 정말 붙은 곳이 없는지 보고, 끄기 전에 사진 (스냅샷) 을 남기고 일주일 기다려요.',
    done: [
      '콘센트 뽑았으면 결제 서버가 꺼졌겠네. 그건 주인이 안 적혀 있었을 뿐이고…',
      `로그에 ${GB}GB 를 쓰고 아무도 안 읽고 있었어요. 이제 팀마다 자기 청구서를 매주 봐요.`,
    ],
    files: {
      ...ANSWERS,
      'test_log.py': `"""cost.py 의 keep 테스트. 실행: python3 test_log.py (테스트는 고치지 마세요)"""
from cost import keep

assert keep('ERROR', 'r1', 0) and keep('WARN', 'r1', 0), '경고부터는 언제나 남겨요'
assert not any(keep('DEBUG', f'r{i}', 100) for i in range(50))
ids = [f'r{i}' for i in range(3000)]
some = {r for r in ids if keep('INFO', r, 10)}
assert 220 < len(some) < 380, ('10% 근처', len(some))
assert some == {r for r in ids if keep('INFO', r, 10)}, '한 요청의 로그는 다 남거나 다 안 남아야 따라가 볼 수 있어요'
assert all(keep('INFO', r, 100) for r in ids) and not any(keep('INFO', r, 0) for r in ids)
print('OK — log')
`,
      'test_buy.py': `"""cost.py 의 buy 테스트. 실행: python3 test_buy.py (테스트는 고치지 마세요)"""
from cost import buy

assert buy([10, 10, 10, 10], 60, 100) == 10
assert buy([2, 2, 2, 10], 60, 100) == 2, '하루 한 시간만 붐비는 것까지 미리 사면 손해'
assert buy([2, 10, 10, 10], 60, 100) == 10, '가장 적은 때에 맞추는 게 언제나 싼 건 아니에요'
assert buy([5, 5], 100, 100) == 0, '값이 같으면 적게 사요 (묶이지 않게)'
assert buy([], 60, 100) == 0
print('OK — buy')
`,
    },
    setup: [
      repo('feat: 비용', {
        'cost.py': `"""돈 새는 곳 막기."""
import zlib

LEVELS = ['DEBUG', 'INFO', 'WARN', 'ERROR']


def keep(level, request, percent):
    """이 로그를 남기나요? WARN 부터는 언제나, DEBUG 는 안 남겨요. INFO 는 요청 번호로 정해 percent % 만 (같은 요청은 늘 같은 답)."""
${BUG}

def buy(hours, reserved, normal):
    """미리 사 둘 서버 수. hours: 시간마다 필요한 수. 미리 산 것은 쓰든 안 쓰든 시간마다 reserved 원,

    모자란 것은 normal 원. 모두 합쳐 가장 싼 수 (같으면 적은 쪽)."""
${PLAN_BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '지난달보다 가장 많이 (만 원) 늘어난 서비스와 늘어난 돈 (예: abc 100)',
        'grew.txt',
        [`${svc[up]} ${now[up]! - base[up]!}`],
        { sql: 'SELECT service, now - before AS more, now FROM black_bill_month ORDER BY 2 DESC' },
        `전체는 ${all}만 원이고, 늘어난 돈의 거의 전부가 여기예요. 누가 DEBUG 로그를 켜 두었어요.`,
      ),
      fixCode(
        '⟦로그를 덜 남기기¦모든 로그를 다 남겨 돈을 낸다⟧',
        'cost.py',
        'test_log.py',
        BUG,
        FIX,
        "글자끼리 견주면 'ERROR' 가 'DEBUG' 보다 크고 'INFO' 는… 순서가 엉켜요. LEVELS 의 자리로 견줘요. INFO 는 `zlib.crc32(request.encode()) % 100 < percent`.",
        '줄마다 주사위를 굴리면 한 요청의 로그가 이 빠진 것처럼 남아요.',
      ),
      lookUp(
        '아무 데도 안 붙은 (attached 가 NULL) 디스크 · IP 들의 한 달 값 합 (만 원)',
        'loose.txt',
        [sum(loose.map((t) => t.won))],
        { sql: 'SELECT sum(won) FROM black_bill_thing WHERE attached IS NULL' },
        '서버를 지울 때 디스크는 안 따라 지워져요. 그렇게 쌓인 것들이에요.',
      ),
      {
        label:
          "안 붙은 것은 state 'snapshot', 노는 서버 (server 이고 busy 5 미만) 는 'ask' 로. 주인이 없다는 까닭만으로는 건드리지 않기",
        hint: "`UPDATE black_bill_thing SET state = CASE WHEN attached IS NULL THEN 'snapshot' ELSE 'ask' END WHERE attached IS NULL OR (kind = 'server' AND busy < 5)`",
        check: [
          {
            sql: 'SELECT name FROM black_bill_thing WHERE state = \'snapshot\' ORDER BY won, name COLLATE "C"',
            rows: [...loose].sort((x, y) => x.won - y.won || (x.name < y.name ? -1 : 1)).map((t) => [t.name]),
          },
          {
            sql: 'SELECT name FROM black_bill_thing WHERE state = \'ask\' ORDER BY won, name COLLATE "C"',
            rows: [...idle].sort((x, y) => x.won - y.won || (x.name < y.name ? -1 : 1)).map((t) => [t.name]),
          },
        ],
        solve: [
          sql(
            "UPDATE black_bill_thing SET state = CASE WHEN attached IS NULL THEN 'snapshot' ELSE 'ask' END WHERE attached IS NULL OR (kind = 'server' AND busy < 5)",
          ),
        ],
        note: '노는 서버는 한 달에 한 번 도는 정산일 수도 있어요. 그래서 끄지 않고 물어요.',
      },
      fixCode(
        '⟦미리 사 둘 대수¦가장 한가한 시간만큼만 사 둔다⟧',
        'cost.py',
        'test_buy.py',
        PLAN_BUG,
        PLAN_FIX,
        '0대부터 가장 많이 필요한 수까지, 저마다 하루 값을 다 셈해 가장 싼 것을 골라요. `min(range(…), key=lambda n: (값(n), n))`.',
        '식을 외우는 것보다 다 해 보는 게 안 틀려요. 서버 수는 몇백까지니까요.',
      ),
      writeDoc(
        'BILL.md: "이번에: ", "매주: ", "이름표: " 세 줄 (이름표는 주인 적기를 어떻게 지키게 하나)',
        'BILL.md',
        [
          `이번에: ${svc[up]} 의 DEBUG 로그를 끄고, 안 붙은 디스크는 사진을 남기고 일주일 뒤 지워요`,
          '매주: 팀마다 자기 청구서와 지난주 차이를 봐요',
          '이름표: 주인이 안 적힌 것은 새로 만들 수 없게 막아요',
        ],
        ['이번에: ', '매주: ', '이름표: '],
        '한 번 줄이는 것보다 다시 안 늘게 하는 쪽이 커요.',
        '쓰는 사람이 값을 보면 말하지 않아도 줄어요.',
      ),
      saveWork(
        ['cost.py', 'test_log.py', 'test_buy.py', 'BILL.md'],
        'feat: 청구서 돌보기',
        '원래 비싼 서비스는 건드리지 않았어요. 제 값을 하고 있었거든요.',
      ),
    ],
  }
})

// ── 4. 리뷰 병목 ──

export const reviewNeck = job((pick) => {
  const P = pick(
    ['ara', 'bom', 'chan', 'dan', 'eun'],
    ['jin', 'kang', 'lia', 'min', 'noa'],
    ['rin', 'sol', 'tae', 'uri', 'wook'],
    ['bin', 'cho', 'doh', 'eon', 'gaon'],
  )
  const neck = pick(2, 0, 4, 1)
  const step = pick(3, 7, 9, 11)
  const prs = range(48).map((i) => {
    const by = (i * 7 + (i >> 2)) % 5
    let rev = i % 5 < 3 ? neck : (i * step + 1) % 5
    if (rev === by) rev = (rev + 1) % 5
    const size = i % 4 === 1 ? 600 + ((i * step) % 9) * 50 : 20 + ((i * step) % 11) * 20
    const wait = (rev === neck ? 20 : 3) + (size > 400 ? 30 : 0) + ((i * step) % 5)
    return { id: i + 1, by: P[by]!, rev: P[rev]!, size, wait }
  })
  const n = (p: string) => prs.filter((x) => x.rev === p).length
  const most = [...P].sort((a, b) => n(b) - n(a))[0]!
  const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length / 2) - 1]!
  const big = mid(prs.filter((x) => x.size > 400).map((x) => x.wait))
  const small = mid(prs.filter((x) => x.size <= 400).map((x) => x.wait))
  const SETUP = `DROP TABLE IF EXISTS black_review_pr;
CREATE TABLE black_review_pr (id int PRIMARY KEY, author text NOT NULL, reviewer text NOT NULL, lines int NOT NULL, wait_h int NOT NULL);
INSERT INTO black_review_pr VALUES ${values(prs.map((x) => [x.id, x.by, x.rev, x.size, x.wait]))};`
  const BUG = `    return knows[0]
`
  const FIX = `    team = [p for p in load if p != author and p not in away]
    if not team:
        return None
    able = [p for p in team if p in knows]
    if able and min(load[p] for p in able) < MOST:
        team = able
    return min(team, key=lambda p: (load[p], p))
`
  return {
    id: 'black-review-neck',
    title: '모두 한 사람을 기다린다',
    summary: `코드는 다 짰는데 리뷰를 못 받아 사흘을 기다린다. 리뷰의 절반 넘게를 ${most} 혼자 하고 있다. 어디서 막히는지, 큰 변경이 얼마나 더 기다리는지 재고, 고르게 나누는 규칙과 작게 내는 약속을 만든다.`,
    rank: 'lead',
    skill: '리뷰 문화 · SQL · Python',
    chapter: 'code-review',
    culture: '리뷰는 한 사람의 도장이 아니라 모두의 일이다',
    names: ['assign.py', 'black_review_pr'],
    order: `리뷰가 느리다고? ${most} 한테 주말에 몰아서 하라고 해. 아니면 리뷰를 없애. 다 어른인데 알아서 잘 짜겠지.`,
    advice: `${most} 님은 이미 다른 사람의 몇 배를 보고 있어요. 주말까지 쓰게 하면 이번엔 사람이 떠나요. 없애면 배포가 깨지고요. 골고루 나누되 처음 보는 사람이 볼 때도 있게 해요. 그래야 아는 사람이 늘어요. 그리고 600줄짜리는 누가 봐도 느려요.`,
    done: [
      `${josa(most, '이', '가')} 저번 주에 처음으로 여섯 시에 갔어. 배웅해 줬더니 놀라더라.`,
      '리뷰를 처음 하는 사람이 가장 좋은 질문을 해요. "이건 왜 이래요?" 요.',
    ],
    files: {
      ...ANSWERS,
      'test_assign.py': `"""assign.py 테스트. 실행: python3 test_assign.py (테스트는 고치지 마세요)"""
from assign import MOST, reviewer

load = {'a': 1, 'b': 0, 'c': 2, 'd': 0}
assert reviewer('d', ['a', 'c'], load, set()) == 'a', '아는 사람 가운데 가장 한가한 사람'
assert reviewer('a', ['a', 'c'], load, set()) == 'c', '자기 것은 못 봐요'
assert reviewer('d', ['a', 'c'], load, {'a'}) == 'c', '쉬는 사람에게 맡기지 않아요'
assert reviewer('d', ['a'], {**load, 'a': MOST}, set()) == 'b', '아는 사람이 꽉 찼으면 다른 사람이 배우며 봐요'
assert reviewer('a', ['z'], load, set()) == 'b', '아는 사람이 떠났을 수도 있어요. 같으면 이름순'
assert reviewer('a', ['a'], {'a': 0}, set()) is None and reviewer('a', [], {'a': 0, 'b': 1}, {'b'}) is None
print('OK — assign')
`,
    },
    setup: [
      repo('feat: 리뷰 맡기기', {
        'assign.py': `"""리뷰를 누구에게 맡길까."""

MOST = 3


def reviewer(author, knows, load, away):
    """load: {팀원: 지금 맡은 리뷰 수}, knows: 그 코드를 아는 사람들 (팀을 떠난 사람이 있을 수 있음), away: 쉬는 사람들.

    - 쓴 사람과 쉬는 사람은 빼요. 남는 사람이 없으면 None.
    - 아는 사람 가운데 MOST 개보다 적게 맡은 사람이 있으면 그중에서, 없으면 팀 모두에서.
    - 가장 적게 맡은 사람. 같으면 이름순.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '리뷰를 가장 많이 맡은 사람과 그 수 (예: abc 10)',
        'neck.txt',
        [`${most} ${n(most)}`],
        { sql: 'SELECT reviewer, count(*) FROM black_review_pr GROUP BY reviewer ORDER BY 2 DESC' },
        `모두 ${prs.length}개예요. 가장 잘 아는 사람에게 다 보내면 그 사람이 문이 돼요.`,
      ),
      lookUp(
        '400줄이 넘는 변경과 그 밖의 변경이 기다린 시간의 가운데 값 (percentile_disc 0.5, 예: big 10)',
        'wait.txt',
        [`big ${big}`, `small ${small}`],
        {
          sql: "SELECT CASE WHEN lines > 400 THEN 'big' ELSE 'small' END, percentile_disc(0.5) WITHIN GROUP (ORDER BY wait_h) FROM black_review_pr GROUP BY 1 ORDER BY 1",
        },
        '큰 변경은 "나중에 시간 날 때 봐야지" 가 돼요. 그 시간은 안 와요.',
      ),
      fixCode(
        '⟦고르게, 하지만 아는 사람부터¦늘 첫 번째 사람에게만 간다⟧',
        'assign.py',
        'test_assign.py',
        BUG,
        FIX,
        '먼저 뺄 사람을 빼고, 아는 사람 가운데 MOST 보다 적게 맡은 사람이 하나라도 있으면 후보를 그쪽으로 좁혀요. `min(후보, key=lambda p: (load[p], p))`.',
        '아는 사람이 꽉 찼을 때 모르는 사람이 보게 돼요. 그게 두 번째 아는 사람이 생기는 길이에요.',
      ),
      {
        label: `${josa(most, '이', '가')} 맡은 것 가운데 아직 안 나눈 큰 변경 (400줄 넘음) 의 번호 → answers/split.txt (한 줄에 하나)`,
        hint: `\`SELECT id FROM black_review_pr WHERE reviewer = '${most}' AND lines > 400 ORDER BY id\``,
        check: [
          {
            lines: {
              file: 'answers/split.txt',
              equals: prs.filter((x) => x.rev === most && x.size > 400).map((x) => String(x.id)),
            },
          },
        ],
        solve: [
          sql(`SELECT id FROM black_review_pr WHERE reviewer = '${most}' AND lines > 400 ORDER BY id`),
          ...prs
            .filter((x) => x.rev === most && x.size > 400)
            .map((x, i) => sh(`echo ${x.id} ${i ? '>>' : '>'} answers/split.txt`)),
        ],
        note: '쓴 사람에게 나눠 달라고 부탁해요. 나누면 쓴 사람도 스스로 잘못을 찾아요.',
      },
      writeDoc(
        `REVIEW.md: "크기: " (400줄), "첫 답: " (몇 시간 안에), "맡기기: ", "안 할 것: " 네 줄`,
        'REVIEW.md',
        [
          '크기: 400줄까지. 넘으면 나눠서 내요',
          '첫 답: 4시간 안에 한 마디라도. 다 못 봐도 언제 볼지 말해요',
          '맡기기: assign.py 가 골라요. 사람을 고르느라 고민하지 않아요',
          '안 할 것: 주말에 몰아서 보기, 리뷰 없이 넘기기',
        ],
        ['크기: ', '400', '첫 답: ', '맡기기: ', '안 할 것: '],
        '숫자가 있어야 지켰는지 알 수 있어요.',
        '빨리 보라는 말보다 작게 내라는 약속이 더 빨라요.',
      ),
      saveWork(
        ['assign.py', 'test_assign.py', 'REVIEW.md'],
        'feat: 고르게 나누는 리뷰',
        '한 사람의 문이 다섯 개의 문이 됐어요.',
      ),
    ],
  }
})

// ── 5. 옛 시스템 옮기기 ──

export const strangler = job((pick) => {
  const parts = pick(
    ['잔액', '주문', '환불', '포인트', '명세서'],
    ['회원', '예약', '취소', '쿠폰', '영수증'],
    ['재고', '입고', '반품', '세일', '송장'],
    ['계좌', '이체', '정산', '수수료', '증명서'],
  )
  const step = pick(3, 5, 7, 11)
  /** For every shadow call: what the old one said and what the new one said. */
  const bad = pick(2, 1, 4, 3)
  const shadow = range(100).map((i) => {
    const p = i % 5
    const old = 1000 + ((i * step) % 47) * 10
    const diff = p === bad && (i * step) % 4 === 1 ? 1 : 0
    return { id: i + 1, part: parts[p]!, old, fresh: old + diff, half: old % 100 === 50 }
  })
  const writes = parts.map((p, i) => ({
    p,
    write: i === 0 || i === 4 ? 0 : 1,
    calls: [900, 300, 40, 200, 700][i]! + step * i,
    needs: [null, parts[0]!, parts[1]!, parts[1]!, null][i]!,
  }))
  const SETUP = `DROP TABLE IF EXISTS black_strangle_shadow, black_strangle_part;
CREATE TABLE black_strangle_shadow (id int PRIMARY KEY, part text NOT NULL, old_won int NOT NULL, new_won int NOT NULL);
INSERT INTO black_strangle_shadow VALUES ${values(shadow.map((s) => [s.id, s.part, s.old, s.fresh]))};
CREATE TABLE black_strangle_part (part text PRIMARY KEY, writes boolean NOT NULL, calls int NOT NULL, needs text, percent int NOT NULL DEFAULT 0);
INSERT INTO black_strangle_part (part, writes, calls, needs) SELECT p, w = 1, c, n FROM (VALUES ${values(writes.map((w) => [w.p, w.write, w.calls, w.needs]))}) v(p, w, c, n);`
  const wrong = shadow.filter((s) => s.old !== s.fresh)
  /** Read-only and matching first; the busier the more it teaches. */
  const first = writes.filter((w) => !w.write && !wrong.some((s) => s.part === w.p)).sort((a, b) => b.calls - a.calls)
  const BUG = `    return new(req)
`
  const FIX = `    pick = zlib.crc32(str(req['user']).encode()) % 100 < percent
    if req['write']:
        return (new if pick else old)(req)
    if not pick:
        answer = old(req)
        try:
            other = new(req)
        except Exception as e:
            other = repr(e)
        if other != answer:
            log.append((req['user'], answer, other))
        return answer
    try:
        return new(req)
    except Exception as e:
        log.append((req['user'], 'old', repr(e)))
        return old(req)
`
  return {
    id: 'black-strangler',
    title: '15년 된 시스템 옮기기',
    summary:
      '아무도 다 모르는 옛 시스템을 "이번 연휴에 한 번에" 바꾸자고 한다. 앞에 문을 하나 두고 조금씩 새것으로 보낸다. 새것의 답을 몰래 견줘 틀린 곳을 찾고, 쓰는 요청은 절대 두 번 가지 않게 한다.',
    rank: 'lead',
    skill: '이전 · SQL · Python',
    chapter: 'lead-tech-debt',
    culture: '한 번에 바꾸지 않고, 조금씩 자라게 한다',
    names: ['door.py', 'black_strangle_part'],
    order: '연휴 사흘 동안 옛날 걸 확 내리고 새 걸로 싹 갈아. 연휴니까 손님도 없고 다들 시간도 많잖아.',
    advice:
      '한 번에 바꾸면 되돌릴 곳이 없어요. 앞에 문을 두고, 같은 요청을 새것에게도 몰래 물어 답이 같은지부터 봐요. 다만 "쓰기" 는 몰래 두 번 하면 돈이 두 번 나가요. 읽기만 견주고, 읽기부터 옮기고, 쓰기는 마지막이에요.',
    done: [
      '연휴에 진짜 쉬었어. 그런데 옛 시스템은 언제 끄냐고? 글쎄, 이제 아무도 안 가던데.',
      '큰 스위치를 내리는 날은 안 와요. 어느 날 보니 비어 있는 거예요.',
    ],
    files: {
      ...ANSWERS,
      'test_door.py': `"""door.py 테스트. 실행: python3 test_door.py (테스트는 고치지 마세요)"""
from door import go

calls = []


def make(name, answer=1, broken=False):
    def run(req):
        calls.append(name)
        if broken:
            raise RuntimeError(name)
        return answer

    return run


def ask(percent, write=False, old=None, new=None, user=7):
    del calls[:]
    log = []
    got = go({'user': user, 'write': write}, percent, old or make('old'), new or make('new'), log)
    return got, list(calls), log


assert ask(0) == (1, ['old', 'new'], []), '읽기는 몰래 새것에게도 물어봐요'
got, _, log = ask(0, new=make('new', 2))
assert got == 1 and log == [(7, 1, 2)], '손님께는 옛 답, 다른 것은 기록'
got, _, log = ask(0, new=make('new', broken=True))
assert got == 1 and len(log) == 1, '몰래 물은 것이 죽어도 손님은 몰라야 해요'
assert ask(100) == (1, ['new'], [])
got, seen, log = ask(100, new=make('new', broken=True))
assert got == 1 and seen == ['new', 'old'] and len(log) == 1, '읽기는 새것이 죽으면 옛것으로'
assert ask(0, write=True)[1] == ['old'] and ask(100, write=True)[1] == ['new'], '쓰기는 언제나 한쪽만'
try:
    ask(100, write=True, new=make('new', broken=True))
except RuntimeError:
    assert calls == ['new'], '쓰다가 죽으면 됐는지 안 됐는지 몰라요. 옛것에 또 쓰면 안 돼요'
else:
    raise AssertionError('쓰기의 실패는 숨기지 않아요')
on = [u for u in range(1000) if ask(30, write=True, user=u)[1] == ['new']]
assert 240 < len(on) < 360 and on == [u for u in range(1000) if ask(30, write=True, user=u)[1] == ['new']], '사람마다 늘 같은 쪽'
print('OK — door')
`,
    },
    setup: [
      repo('feat: 문', {
        'door.py': `"""옛 시스템과 새 시스템 앞의 문."""
import zlib


def go(req, percent, old, new, log):
    """req: {'user', 'write'}. percent % 의 사람 (늘 같은 사람) 을 새것으로 보내고 답을 돌려줘요.

    - 쓰기 (write): 정해진 한쪽에만 한 번. 실패하면 그대로 예외를 올려요.
    - 읽기, 옛것으로 정해진 사람: 옛 답을 주고, 새것에게도 물어 다르거나 죽으면 log 에 (user, 옛 답, 새 답 또는 까닭).
    - 읽기, 새것으로 정해진 사람: 새것이 죽으면 log 에 남기고 옛것의 답을 줘요.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        '몰래 견준 기록 (black_strangle_shadow) 에서 두 답이 다른 부분 (part) 과 그 수 (예: abc 3)',
        'diff.txt',
        [`${parts[bad]} ${wrong.length}`],
        { sql: 'SELECT part, count(*) FROM black_strangle_shadow WHERE old_won <> new_won GROUP BY part' },
        '한 번에 갈아 끼웠다면 연휴 뒤 첫 월급날에 알았을 거예요.',
      ),
      lookUp(
        '다른 것들은 모두 몇 원씩 차이 나나',
        'won.txt',
        [1],
        { sql: 'SELECT DISTINCT new_won - old_won FROM black_strangle_shadow WHERE old_won <> new_won' },
        '반올림하는 방법이 달랐어요. 문서에는 없고, 15년 전 코드에만 있던 규칙이에요.',
      ),
      fixCode(
        '⟦몰래 견주고, 조금씩 보내고, 쓰기는 한 번만¦첫날부터 모두 새것으로 보낸다⟧',
        'door.py',
        'test_door.py',
        BUG,
        FIX,
        '`zlib.crc32(str(user).encode()) % 100 < percent` 로 쪽을 정해요. 쓰기를 가장 먼저 처리하고 (try 없이), 그다음 옛것 쪽 읽기, 새것 쪽 읽기 순서로 써요.',
        '이 문이 있으면 percent 를 0 으로 되돌리는 것이 "되돌리기" 의 전부예요.',
      ),
      lookUp(
        '먼저 옮길 부분: 쓰지 않고 (writes 가 false) 답이 모두 같은 것을, 부르는 수가 많은 순서로',
        'first.txt',
        first.map((w) => w.p),
        {
          sql: 'SELECT part, calls FROM black_strangle_part p WHERE NOT writes AND NOT EXISTS (SELECT 1 FROM black_strangle_shadow s WHERE s.part = p.part AND s.old_won <> s.new_won) ORDER BY calls DESC',
        },
        '많이 불리는 읽기부터 옮기면, 가장 안전하게 가장 많이 배워요.',
      ),
      {
        label: `그 가운데 첫째⟦ (${first[0]!.p})⟧ 만 percent 5 로 켜기`,
        hint: `\`UPDATE black_strangle_part SET percent = 5 WHERE part = '${first[0]!.p}'\``,
        check: [
          { sql: 'SELECT part, percent::text FROM black_strangle_part WHERE percent > 0', rows: [[first[0]!.p, '5']] },
        ],
        solve: [sql(`UPDATE black_strangle_part SET percent = 5 WHERE part = '${first[0]!.p}'`)],
        note: '15년 만에 처음으로 옛 시스템의 짐이 5% 줄었어요.',
      },
      writeDoc(
        'MOVE.md: "1. ", "2. ", "3. " 옮기는 순서와 "끄는 날: " (무엇이 며칠 동안 0 이면 끄나) 네 줄',
        'MOVE.md',
        [
          '1. 읽기를 몰래 견줘요. 다른 답이 0 이 될 때까지',
          '2. 읽기를 5%, 30%, 100% 로 옮겨요',
          '3. 쓰기를 한 부분씩 옮겨요. 남이 기대는 것 먼저',
          '끄는 날: 옛 시스템을 부르는 수가 30일 동안 0 이면 꺼요',
        ],
        ['1. ', '2. ', '3. ', '끄는 날: '],
        '끝나는 조건이 없으면 두 시스템을 영원히 돌봐요.',
        '옮기다 만 것이 가장 비싸요. 그래서 끄는 날을 처음부터 적어요.',
      ),
      saveWork(['door.py', 'test_door.py', 'MOVE.md'], 'feat: 옛 시스템 앞의 문', '연휴에는 다들 쉬었어요.'),
    ],
  }
})

// ── 6. 지워 달라는 손님 ──

export const forgetMe = job((pick) => {
  const me = pick(41, 72, 18, 95)
  const [other, other2] = pick([42, 7], [73, 9], [19, 5], [96, 3])
  const name = pick('하람', '소이', '지안', '로운')
  const phone = pick('010-2222-7788', '010-3333-1290', '010-4444-5601', '010-5555-8834')
  const now = pick(2026, 2027, 2026, 2028)
  const orders = [
    [1, me, now - 7, 30000],
    [2, me, now - 1, pick(42000, 51000, 38000, 67000)],
    [3, other, now - 6, 12000],
    [4, me, now - 6, 9000],
    [5, me, now, pick(18000, 23000, 15000, 29000)],
    [6, other2, now, 77000],
  ] as [number, number, number, number][]
  const keep = orders.filter((o) => o[1] === me && o[2] >= now - 5)
  const drop = orders.filter((o) => o[1] === me && o[2] < now - 5)
  const chats = [
    [1, me, `안녕하세요 ${name} 이에요. ${phone} 로 전화 주세요`],
    [2, other, '배송 언제 오나요'],
    [3, other2, `친구 ${name} (${phone}) 추천으로 왔어요`],
  ] as [number, number, string][]
  const SETUP = `DROP TABLE IF EXISTS black_forget_member, black_forget_order, black_forget_chat, black_forget_coupon, black_forget_log;
CREATE TABLE black_forget_member (id int PRIMARY KEY, name text, phone text, state text NOT NULL DEFAULT 'on');
INSERT INTO black_forget_member (id, name, phone) VALUES ${values([
    [me, name, phone],
    [other!, '보리', '010-1111-0001'],
    [other2!, '콩이', '010-1111-0002'],
  ])};
CREATE TABLE black_forget_order (id int PRIMARY KEY, member int NOT NULL, year int NOT NULL, won int NOT NULL);
INSERT INTO black_forget_order VALUES ${values(orders)};
CREATE TABLE black_forget_chat (id int PRIMARY KEY, member int NOT NULL, body text NOT NULL);
INSERT INTO black_forget_chat VALUES ${values(chats)};
CREATE TABLE black_forget_coupon (code text PRIMARY KEY, member int NOT NULL, phone text);
INSERT INTO black_forget_coupon VALUES ('C1', ${me}, '${phone}'), ('C2', ${other}, NULL);
CREATE TABLE black_forget_log (id serial PRIMARY KEY, member int NOT NULL, done text NOT NULL);`
  const BUG = `    return {'delete': tables, 'keep': []}
`
  const FIX = `    out = {'delete': [], 'mask': [], 'keep': []}
    for name in sorted(tables):
        t = tables[name]
        if t.get('law', 0) > year - t['year']:
            out['mask' if t['personal'] else 'keep'].append(name)
        else:
            out['delete'].append(name)
    return out
`
  const LEFT = `SELECT 'chat' AS place, count(*) AS n FROM black_forget_chat WHERE body LIKE '%${phone}%' OR body LIKE '%${name}%' UNION ALL SELECT 'coupon', count(*) FROM black_forget_coupon WHERE phone = '${phone}' UNION ALL SELECT 'member', count(*) FROM black_forget_member WHERE phone = '${phone}' ORDER BY 1`
  return {
    id: 'black-forget-me',
    title: '저를 지워 주세요',
    summary:
      '탈퇴한 손님이 자기 정보를 모두 지워 달라고 했다. 회원 표만 지우면 상담 글과 쿠폰에 번호가 남고, 다 지우면 법으로 남겨야 하는 거래 기록까지 사라진다. 지울 것 · 가릴 것 · 남길 것을 나눈다.',
    rank: 'lead',
    skill: '개인정보 · SQL · Python',
    chapter: 'security-pii',
    culture: '지워 달라고 하면 정말 지우고, 못 지우는 것은 까닭을 말한다',
    names: ['forget.py', 'black_forget_log'],
    order: '탈퇴했으면 됐지 뭘 또 지워. 화면에서만 안 보이게 해. 나중에 또 올지도 모르잖아, 그때 광고 보내야지.',
    advice: `안 보이게만 하는 건 지운 게 아니에요. 그런데 다 지워도 안 돼요. 거래 기록은 정한 해 동안 남겨야 해요 (여기서는 5년으로 해요). 이름과 번호는 남의 글에도 적혀 있을 수 있어요. 어디 있는지부터 찾아야 해요.`,
    done: [
      '정말 다 지웠어? 광고 하나만… 아니야. 알았어. 지웠으면 지운 거지.',
      '"이것은 지웠고, 이것은 5년 뒤에 지워져요" 라고 답장했어요. 고맙다고 하시더라고요.',
    ],
    files: {
      ...ANSWERS,
      'test_forget.py': `"""forget.py 테스트. 실행: python3 test_forget.py (테스트는 고치지 마세요)"""
from forget import plan

t = {
    'chat': {'year': 2020, 'personal': True},
    'order': {'year': 2024, 'personal': False, 'law': 5},
    'ship': {'year': 2024, 'personal': True, 'law': 5},
    'old_order': {'year': 2021, 'personal': False, 'law': 5},
}
assert plan(t, 2026) == {'delete': ['chat', 'old_order'], 'mask': ['ship'], 'keep': ['order']}, plan(t, 2026)
assert plan({'x': {'year': 2026, 'personal': False}}, 2026)['delete'] == ['x'], '남길 까닭이 없으면 개인 정보가 아니어도 지워요'
assert plan({'x': {'year': 2022, 'personal': False, 'law': 5}}, 2026)['keep'] == ['x']
assert plan({}, 2026) == {'delete': [], 'mask': [], 'keep': []}
print('OK — forget')
`,
    },
    setup: [
      repo('feat: 잊기', {
        'forget.py': `"""한 사람을 잊는 계획. 여기의 해 수는 우리 회사가 정한 값이에요. 진짜 일에서는 법무 담당에게 물어요."""


def plan(tables, year):
    """tables: {표: {'year': 생긴 해, 'personal': 이름 · 번호가 있나, 'law': 남겨야 하는 해 수 (없을 수 있음)}}.

    {'delete' · 'mask' · 'keep': [표 이름순]}.
    - 남겨야 하는 해가 아직 안 지났으면 (law 가 지난 해 수보다 크면): 이름 · 번호가 있으면 mask, 없으면 keep.
    - 그 밖에는 모두 delete.
    """
${BUG}`,
      }),
      { sql: SETUP },
    ],
    steps: [
      lookUp(
        `손님 (회원 ${me}) 의 이름 "${name}" 또는 번호 ${phone} 가 적힌 상담 글 (black_forget_chat) 의 id`,
        'chat.txt',
        [1, 3],
        {
          sql: `SELECT id, member FROM black_forget_chat WHERE body LIKE '%${name}%' OR body LIKE '%${phone}%' ORDER BY 1`,
        },
        '하나는 다른 손님이 쓴 글이에요. 회원 번호로만 찾으면 못 찾아요.',
      ),
      fixCode(
        '⟦지울 것 · 가릴 것 · 남길 것¦남겨야 하는 거래 기록까지 다 지운다⟧',
        'forget.py',
        'test_forget.py',
        BUG,
        FIX,
        "지난 해 수는 `year - t['year']`. `t.get('law', 0)` 이 그보다 크면 아직 남겨야 해요. 그중 이름 · 번호가 있으면 mask.",
        '"혹시 몰라서" 남기는 칸은 없어요. 남기려면 까닭이 있어야 해요.',
      ),
      {
        label: `다른 손님이 쓴 글은 지우지 않고 이름과 번호만 '***' 로 가리고, 이 손님이 쓴 글은 지우기`,
        hint: `\`UPDATE black_forget_chat SET body = replace(replace(body, '${name}', '***'), '${phone}', '***') WHERE member <> ${me}\` 다음 \`DELETE FROM black_forget_chat WHERE member = ${me}\``,
        check: [
          {
            sql: 'SELECT id::text, body FROM black_forget_chat ORDER BY black_forget_chat.id',
            rows: [
              ['2', '배송 언제 오나요'],
              ['3', '친구 *** (***) 추천으로 왔어요'],
            ],
          },
        ],
        solve: [
          sql(
            `UPDATE black_forget_chat SET body = replace(replace(body, '${name}', '***'), '${phone}', '***') WHERE member <> ${me}`,
          ),
          sql(`DELETE FROM black_forget_chat WHERE member = ${me}`),
        ],
        note: '남의 글은 남의 것이에요. 그 안의 이 손님 정보만 지워요.',
      },
      {
        label: `쿠폰은 지우고, 주문은 5년이 지난 (${now} - year > 5) 것만 지우고, 회원 줄은 이름 · 번호를 NULL, state 를 'gone' 으로`,
        hint: `\`DELETE FROM black_forget_coupon WHERE member = ${me}\`, \`DELETE FROM black_forget_order WHERE member = ${me} AND ${now} - year > 5\`, \`UPDATE black_forget_member SET name = NULL, phone = NULL, state = 'gone' WHERE id = ${me}\``,
        check: [
          {
            sql: `SELECT id::text FROM black_forget_order ORDER BY black_forget_order.id`,
            rows: orders.filter((o) => !drop.includes(o)).map((o) => [String(o[0])]),
          },
          { sql: 'SELECT code FROM black_forget_coupon', rows: [['C2']] },
          { sql: `SELECT name, phone, state FROM black_forget_member WHERE id = ${me}`, rows: [[null, null, 'gone']] },
          {
            sql: "SELECT count(*)::text FROM black_forget_member WHERE state = 'on' AND phone IS NOT NULL",
            rows: [['2']],
          },
        ],
        solve: [
          sql(`DELETE FROM black_forget_coupon WHERE member = ${me}`),
          sql(`DELETE FROM black_forget_order WHERE member = ${me} AND ${now} - year > 5`),
          sql(`UPDATE black_forget_member SET name = NULL, phone = NULL, state = 'gone' WHERE id = ${me}`),
        ],
        note: `주문 ${keep.length}건은 남았지만, 이제 누구의 것인지는 몰라요. 회원 줄을 통째로 지우면 이 주문들이 가리킬 곳이 없어져요.`,
      },
      lookUp(
        '아직 어딘가에 이름이나 번호가 남아 있는 곳의 수 (chat · coupon · member 를 모두 더해)',
        'left.txt',
        [0],
        {
          sql: LEFT,
        },
        '지웠다고 말하기 전에 찾아봤어요. 0 이어야 답장할 수 있어요.',
      ),
      {
        label: `black_forget_log 에 이 손님 (${me}) 의 일을 한 줄로. 이름과 번호는 적지 않기`,
        hint: `\`INSERT INTO black_forget_log (member, done) VALUES (${me}, 'chat · coupon 지움, order ${keep.length}건은 5년까지 남김')\``,
        check: [
          {
            sql: `SELECT member::text, (done LIKE '%${name}%' OR done LIKE '%${phone}%')::text AS a, (length(done) > 5)::text AS b FROM black_forget_log`,
            rows: [[String(me), 'false', 'true']],
          },
        ],
        solve: [
          sql(
            `INSERT INTO black_forget_log (member, done) VALUES (${me}, 'chat · coupon 지움, order ${keep.length}건은 5년까지 남김')`,
          ),
        ],
        note: '백업에서 되살릴 때 이 표를 다시 돌려요. 안 그러면 지운 손님이 돌아와요.',
      },
      writeDoc(
        'REPLY.md: 손님께 보낼 답. "지운 것: ", "남긴 것: ", "까닭: " 세 줄',
        'REPLY.md',
        [
          '지운 것: 이름, 전화번호, 상담 글, 쿠폰',
          `남긴 것: 최근 5년의 주문 ${keep.length}건. 이름과 이어지지 않게 했어요`,
          '까닭: 거래 기록은 정해진 기간 동안 남겨야 해요. 기간이 지나면 저절로 지워져요',
        ],
        ['지운 것: ', '남긴 것: ', '까닭: '],
        '못 지운 것을 숨기지 않아요.',
        '"다 지웠어요" 라고 했다가 하나가 나오면 아무 말도 안 믿어요.',
      ),
      saveWork(
        ['forget.py', 'test_forget.py', 'REPLY.md'],
        'feat: 정말 잊기',
        '다음 손님부터는 이 계획대로 하루면 돼요.',
      ),
    ],
  }
})

export const moreLead2: Dealt[] = [howLong, dataContract, cloudBill, reviewNeck, strangler, forgetMe]
