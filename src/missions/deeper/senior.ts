import { dayAfter, dice, duck, perGame, stamp, table, total } from './kit'
import type { Pack } from './kit'

/**
 * 시니어 앞쪽 업무의 확인 단계 (docs/GAPS_PLAN.md G-19): after the fix, its effect or the same trouble elsewhere is
 * looked for in the records. They come after the job's own steps (`last`).
 */
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const time = (seconds: number) => stamp('2026-03-05', seconds).slice(11)

// ── Outbox ────────────────────────────────────────────────────────────────────────────────

const outbox = perGame((n) => {
  const d = dice(3101 + n)
  const saved: [string, string][] = []
  const sent: [string, string][] = []
  let at = 9 * 3600
  let late = 0
  let lost = 0
  const stop = d.int(70, 110)
  range(160).forEach((i) => {
    at += d.int(8, 55)
    const id = `c-${pad(i + 1, 3)}`
    saved.push([id, stamp('2026-03-05', at)])
    const roll = d.rnd()
    // One stretch where nothing was sent; the rest of the lost and late ones are spread over the day.
    if (roll < 0.06) return void lost++
    const wait = roll < 0.16 ? d.int(61, 400) : d.int(1, 60)
    if (wait > 60) late++
    sent.push([id, stamp('2026-03-05', at + wait)])
    // An event sent twice is still one conversation.
    if (d.rnd() < 0.08) sent.push([id, stamp('2026-03-05', at + wait + d.int(1, 20))])
    if (i === stop) at += d.int(1000, 1500)
  })
  const times = sent.map((s) => s[1]).sort()
  let gap = 0
  let from = ''
  times.forEach((t, i) => {
    const s = i ? (Date.parse(`${t.replace(' ', 'T')}Z`) - Date.parse(`${times[i - 1]!.replace(' ', 'T')}Z`)) / 1000 : 0
    if (s > gap) [gap, from] = [s, times[i - 1]!]
  })
  return {
    saved: table('conversation,saved_at', saved),
    sent: table('conversation,sent_at', d.mix(sent)),
    missed: `${late} ${lost}`,
    gap: `${from.slice(11)} ${gap}`,
  }
})

export const outboxPack: Pack = {
  dir: '~/engram',
  last: true,
  files: { 'week-saved.csv': () => outbox().saved, 'week-sent.csv': () => outbox().sent },
  asks: [
    {
      id: 'late-lost',
      label:
        '다른 서비스의 저장 기록 (week-saved.csv) 과 발행 기록 (week-sent.csv) 을 맞춰서, 첫 발행이 저장보다 60초 넘게 늦은 대화의 수와 아예 발행되지 않은 대화의 수',
      file: 'missed.txt',
      form: '`늦은수 빠진수`',
      answer: () => [outbox().missed],
      run: duck(
        "WITH s AS (SELECT conversation, min(sent_at) AS sent_at FROM 'week-sent.csv' GROUP BY conversation) SELECT count(*) FILTER (WHERE date_diff('second', saved_at, s.sent_at) > 60) AS late, count(*) FILTER (WHERE s.sent_at IS NULL) AS lost FROM 'week-saved.csv' w LEFT JOIN s USING (conversation)",
      ),
      how: '발행 기록을 대화마다 가장 이른 것 하나로 줄인 다음, 저장 기록에 LEFT JOIN 해요. 짝이 없는 줄이 빠진 대화예요.',
      trap: '한 대화가 두 번 발행되기도 해요. 묶지 않고 붙이면 두 번 세요. 그냥 JOIN 을 쓰면 빠진 대화가 사라져요.',
      title: '다른 서비스는 괜찮은가',
      text: '저장과 발행을 따로 하는 서비스는 어디나 같은 구멍이 있다. 기록 둘을 맞춰 보면 드러난다.',
    },
    {
      id: 'silence',
      label: '발행이 가장 오래 멈춘 구간이 몇 시 몇 분 몇 초의 발행 뒤이고, 다음 발행까지 몇 초인지',
      file: 'silence.txt',
      form: '`시:분:초 초수`',
      answer: () => [outbox().gap],
      run: duck(
        "SELECT lag(sent_at) OVER (ORDER BY sent_at) AS after_this, date_diff('second', lag(sent_at) OVER (ORDER BY sent_at), sent_at) AS gap FROM 'week-sent.csv' ORDER BY gap DESC NULLS LAST LIMIT 3",
      ),
      how: '발행 시각을 순서대로 놓고, 바로 앞 줄의 시각 (`lag`) 과의 차이를 재서 가장 큰 것을 찾아요.',
      trap: '파일은 시각 순서가 아니에요. 창 함수 안에서 시각으로 줄을 세워요. 적는 시각은 멈추기 바로 앞의 발행이에요.',
      title: '언제 멈췄나',
      text: '빠진 대화가 몰린 때를 알면 그 시각의 배포나 장애와 맞춰 볼 수 있다.',
    },
  ],
}

// ── 알림 줄이기 ───────────────────────────────────────────────────────────────────────────

const pages = perGame((n) => {
  const d = dice(3201 + n)
  const rules = d.mix(['HighLoad', 'SlowQuery', 'QueueLag', 'CertExpiry', 'CacheMiss', 'PodRestart'])
  const rows: [number, string, string, string][] = []
  const rates: [string, number][] = []
  rules.forEach((rule, k) => {
    // The last one never led to anything either, but it only rang a few times.
    const count = k === 5 ? 4 : d.int(25, 40)
    const acted = k === 5 ? 0 : k === 0 ? d.int(1, 2) : d.int(6, 18)
    const which = d.mix(range(count))
    let at = d.int(0, 20_000)
    range(count).forEach((i) => {
      // Some ring again within half an hour, others hours later.
      at += d.rnd() < 0.45 ? d.int(120, 1700) : d.int(4000, 22_000)
      rows.push([at, rule, `web-${d.int(1, 2)}`, which[i]! < acted ? d.one(['restart', 'rollback', 'scale']) : 'none'])
    })
    if (count >= 10) rates.push([rule, (100 * acted) / count])
  })
  rates.sort((a, b) => a[1] - b[1])
  rows.sort((a, b) => a[0] - b[0])
  let wakes = 0
  const before = new Map<string, number>()
  for (const [at, rule, server] of rows) {
    const key = `${rule} ${server}`
    const hour = Math.floor((at % 86_400) / 3600)
    const first = before.get(key) === undefined || at - before.get(key)! > 1800
    if (first && (hour >= 22 || hour < 7)) wakes++
    before.set(key, at)
  }
  return {
    pages: table(
      'fired_at,rule,server,action',
      rows.map((r) => [stamp('2026-02-20', r[0]), r[1], r[2], r[3]]),
    ),
    useless: `${rates[0]![0]} ${rates[0]![1].toFixed(1)}`,
    wakes: `${wakes}`,
  }
})

export const pagesPack: Pack = {
  dir: '~/oncall',
  last: true,
  files: { 'pages.csv': () => pages().pages },
  asks: [
    {
      id: 'useless',
      label:
        '다른 팀의 알림 기록 (pages.csv) 에서 10번 이상 울린 규칙 가운데, 조치 (action 이 none 이 아님) 로 이어진 비율이 가장 낮은 규칙과 그 비율 (%, 소수 한 자리)',
      file: 'useless.txt',
      form: '`규칙 비율`',
      answer: () => [pages().useless],
      run: duck(
        "SELECT rule, round(100.0 * count(*) FILTER (WHERE action <> 'none') / count(*), 1) AS acted FROM 'pages.csv' GROUP BY rule HAVING count(*) >= 10 ORDER BY acted LIMIT 3",
      ),
      how: '규칙마다 조치한 수를 전체 수로 나눠요. 묶은 다음의 조건 (10번 이상) 은 `HAVING` 에 써요.',
      trap: '몇 번 안 울린 규칙은 비율이 0 이어도 아직 몰라요. 10번 이상인 것만 봐요.',
      title: '아무도 움직이지 않는 알림',
      text: '울려도 아무 일도 안 하는 알림은 다음 진짜 알림까지 못 믿게 만든다. 지울 것을 고르는 근거가 된다.',
    },
    {
      id: 'wakes',
      label:
        '당직을 밤 (22시부터 7시 전) 에 깨운 사건의 수. 같은 규칙과 서버가 바로 앞 알림에서 30분 안에 다시 울린 것은 앞 사건에 묶고, 사건이 시작한 시각으로 밤인지 정해요',
      file: 'wakes.txt',
      form: '숫자 하나',
      answer: () => [pages().wakes],
      run: duck(
        "WITH p AS (SELECT fired_at, lag(fired_at) OVER (PARTITION BY rule, server ORDER BY fired_at) AS prev FROM 'pages.csv') SELECT count(*) AS wakes FROM p WHERE (prev IS NULL OR fired_at - prev > INTERVAL 30 MINUTE) AND (hour(fired_at) >= 22 OR hour(fired_at) < 7)",
      ),
      how: '규칙과 서버마다 바로 앞 알림의 시각을 옆에 붙이고, 앞이 없거나 30분 넘게 떨어진 줄만 남기면 사건의 시작이에요.',
      trap: '밤만 먼저 거르고 앞 알림을 찾으면, 22시 전에 시작한 사건을 새로 세게 돼요. 묶기가 먼저, 밤 거르기가 나중이에요.',
      title: '밤에 몇 번 깨웠나',
      text: '알림의 수가 아니라 사람이 깬 횟수가 당직의 부담이다. 줄인 뒤에 같은 방법으로 다시 재면 효과가 보인다.',
    },
  ],
}

// ── 상담 에이전트 ─────────────────────────────────────────────────────────────────────────

const agent = perGame((n) => {
  const d = dice(3301 + n)
  const traces: [string, number, string, number][] = []
  let runs = 0
  let tokens = 0
  range(40).forEach((i) => {
    const run = `r-${pad(i + 1, 3)}`
    const loops = d.rnd() < 0.22 ? d.int(3, 7) : d.int(1, 2)
    const nodes = ['classify', ...range(loops).flatMap(() => ['lookup', 'answer']), 'end']
    const cost = nodes.map(() => d.int(120, 900))
    nodes.forEach((node, s) => traces.push([run, s + 1, node, cost[s]!]))
    if (loops >= 3) {
      runs++
      tokens += total(cost)
    }
  })

  const refunds: [string, number, string][] = []
  let orders = 0
  let won = 0
  range(34).forEach((i) => {
    const order = `A-${3001 + i}`
    const split = d.rnd() < 0.3
    const parts = split ? range(d.int(2, 3)).map(() => d.int(90, 290) * 100) : [d.int(50, 520) * 100]
    const by = d.rnd() < 0.45 ? d.one(['sungho', 'eunbi']) : ''
    parts.forEach((p) => refunds.push([order, p, by]))
    if (!by && total(parts) >= 30_000) {
      orders++
      won += total(parts)
    }
  })
  return {
    traces: table('run,step,node,tokens', traces),
    refunds: table('order_id,amount,approved_by', d.mix(refunds)),
    loops: `${runs} ${tokens}`,
    unapproved: `${orders} ${won}`,
  }
})

export const agentPack: Pack = {
  dir: '~/support-agent',
  last: true,
  files: { 'prod-traces.csv': () => agent().traces, 'prod-refunds.csv': () => agent().refunds },
  asks: [
    {
      id: 'loops',
      label:
        '옛 에이전트의 운영 기록 (prod-traces.csv) 에서, 한 실행이 같은 노드를 3번 이상 돈 실행의 수와 그 실행들이 쓴 토큰의 합 (그 실행의 모든 단계)',
      file: 'loops.txt',
      form: '`실행수 토큰`',
      answer: () => [agent().loops],
      run: duck(
        "WITH l AS (SELECT DISTINCT run FROM (SELECT run FROM 'prod-traces.csv' GROUP BY run, node HAVING count(*) >= 3)) SELECT count(DISTINCT run) AS runs, sum(tokens) AS tokens FROM 'prod-traces.csv' JOIN l USING (run)",
      ),
      how: '실행과 노드로 묶어 3번 이상인 실행을 먼저 찾고, 그 실행들의 모든 단계를 다시 읽어 토큰을 더해요.',
      trap: '한 실행에서 노드 둘이 다 3번 이상 돌 수 있어요. 실행 목록의 겹침을 지우지 않으면 토큰이 두 배가 돼요.',
      title: '헛돈 실행',
      text: '끝나지 않는 그래프는 멈춘 것만 문제가 아니다. 끝나긴 했어도 헛돈 만큼 토큰 값이 나갔다.',
    },
    {
      id: 'split-refunds',
      label:
        '환불 기록 (prod-refunds.csv) 에서, 주문마다 합한 금액이 3만 원 이상인데 승인한 사람 (approved_by) 이 없는 주문의 수와 그 금액의 합',
      file: 'unapproved.txt',
      form: '`주문수 금액`',
      answer: () => [agent().unapproved],
      run: duck(
        "SELECT count(*) AS orders, sum(won) AS won FROM (SELECT order_id, sum(amount) AS won FROM 'prod-refunds.csv' GROUP BY order_id HAVING sum(amount) >= 30000 AND count(approved_by) = 0)",
      ),
      how: '주문으로 묶어 금액을 더하고, 묶은 값에 조건을 걸어요. 승인한 사람이 없으면 `count(approved_by)` 가 0 이에요.',
      trap: '한 건씩은 3만 원이 안 되게 나뉜 환불이 있어요. 줄마다 거르면 놓쳐요.',
      title: '나눠서 빠져나간 환불',
      text: '한도를 건마다 보면 나눠서 넘어갈 수 있다. 사람에게 넘기는 기준은 주문의 합으로 봐야 한다.',
    },
  ],
}

// ── 마스킹 뷰 ─────────────────────────────────────────────────────────────────────────────

const masked = perGame((n) => {
  const d = dice(3401 + n)
  const rows = range(150).map((i): [string, string, string] => {
    // A few small company domains give their only member away.
    const domain =
      i < 14 ? `${d.one(['han', 'dan', 'bit', 'sol'])}${d.int(1, 60)}.co.kr` : d.one(['gmail.com', 'naver.com'])
    return [d.one(['basic', 'vip', 'gold']), `2025-${pad(d.int(1, 6))}`, domain]
  })
  const seen = new Map<string, number>()
  for (const r of rows) seen.set(r.join(), (seen.get(r.join()) ?? 0) + 1)

  const made = 10 * 3600 + d.int(0, 3000)
  const team = d.mix(['haeun', 'junho', 'minseo', 'taeyang', 'yuna'])
  const log: [number, string, string, string][] = []
  const counts = new Map<string, number>()
  team.forEach((p, k) => {
    range(d.int(2, 5)).forEach(() => log.push([made - d.int(60, 7000), p, 'analytics', 'members']))
    range(d.int(2, 6)).forEach(() => log.push([made + d.int(60, 20_000), p, 'analytics', 'members_masked']))
    if (k > 1) return
    const times = d.int(2, 7)
    range(times).forEach(() => log.push([made + d.int(60, 20_000), p, 'analytics', 'members']))
    counts.set(p, times)
  })
  range(12).forEach(() => log.push([made + d.int(-7000, 20_000), 'sungho', 'platform', 'members']))
  log.sort((a, b) => a[0] - b[0])
  return {
    rows: table('grade,joined_month,email_domain', rows),
    log: table(
      'seen_at,person,team,object',
      log.map((l) => [stamp('2026-03-05', l[0]), l[1], l[2], l[3]]),
    ),
    made: time(made),
    alone: `${[...seen.values()].filter((x) => x === 1).length}`,
    still: [...counts].map(([p, c]) => `${p} ${c}`),
  }
})

export const maskedPack: Pack = {
  dir: '~/masking',
  last: true,
  files: {
    'view-rows.csv': () => masked().rows,
    'access-log.csv': () => masked().log,
    'README.md': () =>
      `# 뷰를 만든 뒤 확인\n\n- view-rows.csv: 분석팀에 나갈 뷰의 줄 (등급, 가입한 달, 이메일 도메인)\n- access-log.csv: 3월 5일의 조회 기록. 뷰는 그날 ${masked().made} 에 열렸다.\n`,
  },
  asks: [
    {
      id: 'alone',
      label:
        '이름이 없어도 누군지 알 수 있는 줄이 있는지: view-rows.csv 에서 등급 · 가입한 달 · 도메인이 모두 같은 줄이 자기 하나뿐인 줄의 수',
      file: 'alone.txt',
      form: '숫자 하나',
      answer: () => [masked().alone],
      run: duck(
        "SELECT count(*) AS alone FROM (SELECT 1 FROM 'view-rows.csv' GROUP BY grade, joined_month, email_domain HAVING count(*) = 1)",
      ),
      how: '세 열을 함께 묶고, 묶음에 한 줄만 있는 것을 세요.',
      trap: '열 하나씩 보면 안 돼요. 저마다 흔한 값이라도 셋이 겹치면 한 사람만 남을 수 있어요.',
      title: '가렸는데도 알아볼 수 있나',
      text: '이름을 빼도 조합이 하나뿐이면 누군지 알 수 있다 (재식별). 가입일을 달이나 해로 뭉개는 까닭이다.',
    },
    {
      id: 'still-raw',
      label:
        '뷰가 열린 뒤 (README.md 의 시각) 에도 원본 members 를 조회한 분석팀 (analytics) 사람과 횟수 (access-log.csv)',
      file: 'still.txt',
      form: '한 줄에 하나씩 `사람 횟수`',
      answer: () => masked().still,
      get run() {
        return duck(
          `SELECT person, count(*) AS n FROM 'access-log.csv' WHERE team = 'analytics' AND object = 'members' AND seen_at > '2026-03-05 ${masked().made}' GROUP BY person ORDER BY n DESC`,
        )
      },
      how: '팀, 본 표, 시각 셋으로 거르고 사람마다 세요. 뷰가 열린 시각은 README.md 에 있어요.',
      trap: '뷰가 열리기 전의 조회는 어쩔 수 없었던 것이라 빼요. 다른 팀과, 뷰 (members_masked) 를 본 것도 빼요.',
      title: '아직 원본을 보는 사람',
      text: '뷰를 만들기만 하면 끝이 아니다. 원본의 권한을 걷기 전에, 누구의 쿼리가 깨질지 먼저 알린다.',
    },
  ],
}

// ── Airflow 정산 ──────────────────────────────────────────────────────────────────────────

const settle = perGame((n) => {
  const d = dice(3501 + n)
  const nights = range(14).map((i) => dayAfter('2026-02-10', i))
  const worst = d.int(3, 12)
  const tries: [string, string, number, string, string, string][] = []
  const spans: [string, number][] = []
  nights.forEach((day, i) => {
    let at = 2 * 3600 + d.int(0, 300)
    const start = at
    for (const task of ['fetch', 'build_daily', 'report']) {
      // The worst night waited between its retries, so adding up the running time does not show it.
      const fails = i === worst && task === 'fetch' ? 3 : d.rnd() < 0.2 ? 1 : 0
      range(fails + 1).forEach((k) => {
        const run = i === worst ? d.int(60, 200) : d.int(200, 600)
        const ok = k === fails
        tries.push([day, task, k + 1, stamp(day, at), stamp(day, at + run), ok ? 'success' : 'failed'])
        at += run + (ok ? 5 : i === worst ? 1800 : 300)
      })
    }
    spans.push([day, Math.floor((at - 5 - start) / 60)])
  })
  spans.sort((a, b) => b[1] - a[1])

  const pays: [string, number][] = []
  const files: [string, number][] = []
  const off = d
    .mix(range(14))
    .slice(0, 2)
    .sort((a, b) => a - b)
  const wrong: string[] = []
  nights.forEach((day, i) => {
    const amounts = range(d.int(5, 9)).map(() => d.int(20, 900) * 100)
    amounts.forEach((a) => pays.push([stamp(day, d.int(0, 86_399)), a]))
    const miss = off.includes(i) ? amounts[0]! * (off.indexOf(i) ? -1 : 1) : 0
    files.push([day, total(amounts) - miss])
    if (miss) wrong.push(`${day} ${-miss}`)
  })
  return {
    tries: table('ds,task,try,started_at,ended_at,state', tries),
    pays: table('paid_at,amount', d.mix(pays)),
    files: table('ds,total', files),
    longest: `${spans[0]![0]} ${spans[0]![1]}`,
    wrong,
  }
})

export const settlePack: Pack = {
  dir: '~/settle',
  last: true,
  files: {
    'task-tries.csv': () => settle().tries,
    'paid.csv': () => settle().pays,
    'daily-files.csv': () => settle().files,
  },
  asks: [
    {
      id: 'longest-night',
      label:
        '2월의 실행 기록 (task-tries.csv) 에서, 첫 작업의 시작부터 마지막 끝까지 (재시도와 기다린 시간도) 가장 오래 걸린 밤의 날짜와 걸린 분 (초는 버림)',
      file: 'longest.txt',
      form: '`날짜 분`',
      answer: () => [settle().longest],
      run: duck(
        "SELECT ds, floor(date_diff('second', min(started_at), max(ended_at)) / 60) AS minutes FROM 'task-tries.csv' GROUP BY ds ORDER BY minutes DESC LIMIT 3",
      ),
      how: '밤마다 가장 이른 시작과 가장 늦은 끝을 구해 그 사이를 재요.',
      trap: '작업마다 돈 시간을 더하면 재시도 사이에 기다린 시간이 빠져요. 처음과 끝의 차이를 재요.',
      title: '재시도의 값',
      text: '재시도는 실패를 숨겨 주는 대신 끝나는 시각을 늦춘다. 다음 배치와 겹치지 않는지 같이 봐야 한다.',
    },
    {
      id: 'wrong-days',
      label:
        '이미 나간 일 합계 (daily-files.csv) 를 결제 기록 (paid.csv) 과 맞춰서, 다른 날짜와 차이 (일 합계 − 결제 합, 원)',
      file: 'wrong.txt',
      form: '한 줄에 하나씩 `날짜 차이`',
      answer: () => settle().wrong,
      run: duck(
        "WITH p AS (SELECT CAST(paid_at AS DATE) AS ds, sum(amount) AS paid FROM 'paid.csv' GROUP BY 1) SELECT f.ds, f.total - p.paid AS diff FROM 'daily-files.csv' f JOIN p ON p.ds = f.ds WHERE f.total <> p.paid ORDER BY f.ds",
      ),
      how: '결제 시각을 날짜로 바꿔 하루씩 더하고, 일 합계와 날짜로 붙여서 값이 다른 줄만 남겨요.',
      trap: '모자란 날은 음수, 남는 날은 양수예요. 빼는 순서 (일 합계 − 결제 합) 를 지켜요.',
      title: '이미 나간 숫자는 맞나',
      text: '고친 뒤의 밤만 보면 안 된다. 틀린 채 나간 날을 찾아서 그날만 다시 돌리고 알린다.',
    },
  ],
}

// ── 느린 Spark 조인 ───────────────────────────────────────────────────────────────────────

const queue = perGame((n) => {
  const d = dice(3601 + n)
  const apps = d.mix(['fare-close', 'route-rank', 'ads-join', 'push-mart', 'visit-mart', 'risk-score'])
  const usage: [string, string, number, number, number][] = []
  const idle: [string, number][] = []
  apps.forEach((app, k) => {
    let had = 0
    let busy = 0
    range(5).forEach((i) => {
      const cores = [16, 8, 24, 12, 8, 32][k]!
      const wall = d.int(200, 900)
      // The first asks for little yet leaves most of it idle; the largest wastes the most seconds in all.
      const used = Math.round(cores * wall * (k === 0 ? 0.08 + d.rnd() * 0.07 : 0.4 + d.rnd() * 0.45))
      usage.push([app, dayAfter('2026-03-01', i), cores, wall, used])
      had += cores * wall
      busy += used
    })
    idle.push([app, 100 * (1 - busy / had)])
  })
  idle.sort((a, b) => b[1] - a[1])

  const runs = range(18).map((i): [string, number, number, number] => {
    const from = 3600 + d.int(0, 10_000)
    return [`${d.one(apps)}-${pad(i + 1)}`, from, from + d.int(600, 3600), d.one([4, 8, 12, 16])]
  })
  const used = (at: number) => total(runs.filter((r) => r[1] <= at && at < r[2]).map((r) => r[3]))
  const peak = Math.max(...runs.map((r) => used(r[1])))
  return {
    usage: table('app,day,cores,wall_seconds,busy_core_seconds', usage),
    runs: table(
      'run,started_at,ended_at,cores',
      runs.map((r) => [r[0], stamp('2026-03-05', r[1]), stamp('2026-03-05', r[2]), r[3]]),
    ),
    idle: `${idle[0]![0]} ${idle[0]![1].toFixed(1)}`,
    peak: `${peak}`,
  }
})

export const queuePack: Pack = {
  dir: '~/settle-job',
  last: true,
  files: { 'app-usage.csv': () => queue().usage, 'queue-runs.csv': () => queue().runs },
  asks: [
    {
      id: 'idle-cores',
      label:
        '같은 큐를 쓰는 앱의 기록 (app-usage.csv) 에서, 받은 코어 시간 (코어 × 걸린 초) 가운데 놀린 비율이 닷새를 통틀어 가장 높은 앱과 그 비율 (%, 소수 한 자리)',
      file: 'idle.txt',
      form: '`앱 비율`',
      answer: () => [queue().idle],
      run: duck(
        "SELECT app, round(100 * (1 - sum(busy_core_seconds) / sum(cores * wall_seconds)), 1) AS idle FROM 'app-usage.csv' GROUP BY app ORDER BY idle DESC LIMIT 3",
      ),
      how: '앱마다 닷새의 일한 시간과 받은 시간을 저마다 더한 다음 한 번만 나눠요.',
      trap: '날마다 비율을 내서 평균하면 짧게 돈 날이 너무 크게 쳐져요. 더한 다음 나눠요.',
      title: '코어를 놀리는 앱',
      text: '실행기를 늘리기 전에 받은 것을 다 쓰는지 본다. 쏠림이 있으면 늘린 코어는 기다리기만 한다.',
    },
    {
      id: 'queue-peak',
      label: '밤새 돈 실행 (queue-runs.csv) 이 겹쳐서, 큐의 코어를 동시에 가장 많이 쓴 순간의 코어 수',
      file: 'peak.txt',
      form: '숫자 하나',
      answer: () => [queue().peak],
      run: duck(
        "WITH e AS (SELECT started_at AS t, cores AS c FROM 'queue-runs.csv' UNION ALL SELECT ended_at, -cores FROM 'queue-runs.csv'), s AS (SELECT t, sum(c) AS c FROM e GROUP BY t) SELECT max(used) AS peak FROM (SELECT sum(c) OVER (ORDER BY t) AS used FROM s)",
      ),
      how: '시작을 더하기, 끝을 빼기로 바꿔 한 줄로 세우고 (UNION ALL), 시각 순서로 누적하면 순간마다 쓰는 코어 수예요.',
      trap: '한 시간씩 묶어 더하면 그 시간 안에서 겹치지 않은 것까지 더해져요. 시작과 끝의 순간으로 재요.',
      title: '큐는 언제 꽉 차나',
      text: '빨라진 잡을 어느 때에 둘지 정하려면 평균이 아니라 가장 붐비는 순간을 알아야 한다.',
    },
  ],
}

// ── K8s 메모리 ────────────────────────────────────────────────────────────────────────────

const memory = perGame((n) => {
  const d = dice(3701 + n)
  const apps = d.mix(['gateway', 'chat-api', 'push', 'search', 'report', 'auth', 'station', 'billing'])
  const specs: [string, number, number, number][] = []
  const usage: [string, string, number][] = []
  const risky: string[] = []
  const waste: [string, number][] = []
  apps.forEach((app, k) => {
    const limit = d.one([512, 1024, 2048])
    const pods = k === 3 ? 6 : d.int(2, 4)
    // Two come close to their limit now and then; the fourth asks for far more than it ever uses.
    const top = Math.round(limit * (k < 2 ? 0.91 + d.rnd() * 0.07 : k === 3 ? 0.2 : 0.55 + d.rnd() * 0.25))
    const request = k === 3 ? limit : Math.round(limit * (k < 2 ? 0.95 : 0.85))
    specs.push([app, pods, request, limit])
    const hot = d.int(0, pods * 12 - 1)
    range(pods * 12).forEach((i) => {
      const mb = i === hot ? top : Math.round(top * (0.5 + d.rnd() * 0.4))
      usage.push([app, `${app}-${(i % pods) + 1}`, mb])
    })
    if (top / limit > 0.9) risky.push(`${app} ${((100 * top) / limit).toFixed(1)}`)
    waste.push([app, (request - top) * pods])
  })
  waste.sort((a, b) => b[1] - a[1])
  return {
    specs: table('app,pods,request_mb,limit_mb', specs),
    usage: table('app,pod,used_mb', d.mix(usage)),
    risky,
    waste: `${waste[0]![0]} ${waste[0]![1]}`,
  }
})

export const memoryPack: Pack = {
  dir: '~/visits-batch/k8s',
  last: true,
  files: { 'app-specs.csv': () => memory().specs, 'pod-memory.csv': () => memory().usage },
  asks: [
    {
      id: 'near-limit',
      label:
        '클러스터의 다른 앱에서, 파드 하나라도 메모리를 limit 의 90% 넘게 쓴 적이 있는 앱과 그 최고 비율 (%, 소수 한 자리) (pod-memory.csv, app-specs.csv)',
      file: 'near-limit.txt',
      form: '한 줄에 하나씩 `앱 비율`',
      answer: () => memory().risky,
      run: duck(
        "SELECT app, round(100.0 * max(used_mb) / any_value(limit_mb), 1) AS pct FROM 'pod-memory.csv' JOIN 'app-specs.csv' USING (app) GROUP BY app HAVING max(used_mb) > any_value(limit_mb) * 0.9 ORDER BY pct DESC",
      ),
      how: '두 파일을 앱으로 붙이고, 앱마다 가장 많이 쓴 값을 limit 과 비교해요.',
      trap: '평균은 넉넉해 보여요. 메모리는 한 번만 넘어도 죽으니 (OOMKilled) 최고값으로 봐요. request 가 아니라 limit 과 비교해요.',
      title: '다음에 죽을 앱',
      text: 'CPU 는 넘으면 느려지고 말지만 메모리는 넘으면 죽는다. 그래서 최고값과 limit 의 사이를 본다.',
    },
    {
      id: 'waste',
      label: '받아 놓고 안 쓰는 메모리가 가장 많은 앱과 그 크기 (MB): (request − 가장 많이 쓴 값) × 파드 수',
      file: 'waste.txt',
      form: '`앱 MB`',
      answer: () => [memory().waste],
      run: duck(
        "SELECT app, (any_value(request_mb) - max(used_mb)) * any_value(pods) AS mb FROM 'pod-memory.csv' JOIN 'app-specs.csv' USING (app) GROUP BY app ORDER BY mb DESC LIMIT 3",
      ),
      how: '앞에서 붙인 표에서 앱마다 request 와 최고값의 차이를 구하고 파드 수를 곱해요.',
      trap: '파드 수를 곱하지 않으면 순서가 달라져요. 스케줄러는 쓴 만큼이 아니라 request 만큼 자리를 잡아 둬요.',
      title: '자리만 잡아 둔 앱',
      text: 'request 는 예약이라, 안 써도 다른 파드가 못 들어온다. 새 배치의 자리는 여기서 나온다.',
    },
  ],
}

// ── 리밸런스 폭주 ─────────────────────────────────────────────────────────────────────────

const lag = perGame((n) => {
  const d = dice(3801 + n)
  const stuck = d.int(0, 5)
  const since = d.int(12, 30)
  const rows: [string, number, number, number][] = []
  const now: number[] = []
  range(6).forEach((p) => {
    let end = d.int(4000, 9000)
    // The stuck one is behind by less than the largest: standing still is what gives it away.
    let committed = end - (p === stuck ? 20 : d.int(1300, 1800))
    range(50).forEach((m) => {
      end += d.int(20, 40)
      if (p !== stuck) committed = Math.min(end, committed + d.int(18, 34))
      else if (m <= since) committed = end - d.int(5, 15)
      rows.push([time(10 * 3600 + m * 60).slice(0, 5), p, end, committed])
    })
    now.push(end - committed)
  })
  const incoming = d.int(150, 190)
  const speed = incoming + d.int(35, 70)
  const behind = total(now)
  return {
    offsets: table(
      'minute,topic_partition,end_offset,committed',
      rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]),
    ),
    readme: `# 고친 다음\n\n- offsets.csv: 고치기 전, 1분마다 파티션 여섯 개의 끝 오프셋과 커밋한 오프셋\n- 지금 새로 들어오는 메시지: 1분에 ${incoming}건\n- 고친 컨슈머 세 대가 처리하는 속도: 1분에 모두 ${speed}건\n`,
    stuck: `${stuck} ${time(10 * 3600 + since * 60).slice(0, 5)}`,
    catchUp: `${behind} ${Math.ceil(behind / (speed - incoming))}`,
    speed: speed - incoming,
  }
})

export const lagPack: Pack = {
  dir: '~/point-lag',
  last: true,
  files: { 'offsets.csv': () => lag().offsets, 'README.md': () => lag().readme },
  asks: [
    {
      id: 'stuck-partition',
      label: '고치기 전의 기록 (offsets.csv) 에서, 커밋이 완전히 멈춘 파티션과 마지막으로 커밋이 앞으로 간 시각',
      file: 'stuck.txt',
      form: '`파티션 시:분`',
      answer: () => [lag().stuck],
      run: duck(
        "SELECT topic_partition, min(minute) AS since FROM 'offsets.csv' o WHERE committed = (SELECT max(committed) FROM 'offsets.csv' m WHERE m.topic_partition = o.topic_partition) GROUP BY topic_partition ORDER BY since LIMIT 2",
      ),
      how: '파티션마다 커밋한 오프셋의 마지막 값을 구하고, 그 값에 처음 닿은 시각을 찾아요. 멈춘 파티션만 그 시각이 한참 앞이에요.',
      trap: '밀린 건수가 가장 큰 파티션이 멈춘 파티션이라는 법은 없어요. 커밋이 움직이는지를 봐요.',
      title: '정말 멈춘 곳',
      text: '밀리기만 하는 파티션은 느린 것이고, 커밋이 서 있는 파티션은 아무도 읽지 않는 것이다.',
    },
    {
      id: 'catch-up',
      label:
        '기록의 마지막 시각에 여섯 파티션에 밀린 건수의 합과, 고친 컨슈머가 그것을 다 따라잡는 데 걸리는 분 (README.md 의 속도, 올림)',
      file: 'catch-up.txt',
      form: '`건수 분`',
      answer: () => [lag().catchUp],
      get run() {
        return duck(
          `SELECT sum(end_offset - committed) AS behind, ceil(sum(end_offset - committed) / ${lag().speed}.0) AS minutes FROM 'offsets.csv' WHERE minute = (SELECT max(minute) FROM 'offsets.csv')`,
        )
      },
      how: '마지막 시각의 여섯 줄만 남겨 (끝 − 커밋) 을 더해요. 따라잡는 속도는 처리하는 속도에서 새로 들어오는 속도를 뺀 만큼이에요.',
      trap: '처리 속도로만 나누면 너무 빨라요. 따라잡는 동안에도 새 메시지가 들어와요.',
      title: '언제 다 따라잡나',
      text: '고쳤다는 말 다음에 꼭 나오는 질문이다. 밀린 양 ÷ (처리 속도 − 들어오는 속도) 로 답한다.',
    },
  ],
}

export const seniorPacks: Record<string, Pack> = {
  'engram-outbox': outboxPack,
  'alert-noise': pagesPack,
  'support-agent-graph': agentPack,
  'analytics-masked-view': maskedPack,
  'airflow-night-settlement': settlePack,
  'spark-slow-join': queuePack,
  'k8s-cronjob-deploy': memoryPack,
  'rebalance-storm': lagPack,
}
