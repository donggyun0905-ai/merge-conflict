import { SERVERS, savings, toStop, total as bill } from '../ctoCloudCost'
import { TRAFFIC_NOW, breakEven } from '../ctoAdr'
import { FAILED, rows as requests } from '../ctoNotice'
import { TCO } from '../ctoBuyBuild'
import { IDEAS, plan } from '../ctoRoadmap'
import { dayAfter, dice, duck, perGame, stamp, table, total } from './kit'
import type { Pack } from './kit'

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const monthAfter = (y: number, m: number, n: number) => {
  const i = y * 12 + m - 1 + n
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`
}

// ── ADR-007 ────────────────────────────────────────────────────────────────────────────────

const adr = perGame((n) => {
  const d = dice(2003 + n)
  const rate = [1.05, 1.03, 1.08, 1.024][n]!
  const history = range(7).map((i) => [
    monthAfter(2026, 6, i),
    i === 6 ? TRAFFIC_NOW : Math.round((TRAFFIC_NOW / rate ** (6 - i)) * (i ? 1 + (d.rnd() - 0.5) * 0.05 : 1)),
  ]) as [string, number][]
  const grown = (TRAFFIC_NOW / history[0]![1]) ** (1 / 6)
  const months = Math.ceil(Math.log(breakEven() / TRAFFIC_NOW) / Math.log(grown))

  const down: [string, string, number, number][] = []
  let clean = 0
  range(9).forEach((i) => {
    const at = i * 4 * 86_400 + d.int(3600, 80_000)
    const long = d.int(12, 55) * 60
    down.push(['chat', 'major', at, at + long])
    clean += long / 60
    // A second notice about the same hour: inside the first, or running on after it.
    if (i % 3 === 0) down.push(['chat', 'partial', at + 300, at + long - 120])
    if (i % 3 === 1) {
      const more = d.int(6, 25)
      down.push(['chat', 'major', at + long - 240, at + long + more * 60])
      clean += more
    }
    if (i % 2) down.push([d.one(['audio', 'console']), 'major', at + 7200, at + 7200 + d.int(20, 90) * 60])
  })
  return {
    history: table('month,requests', history),
    status: table(
      'id,component,level,started,ended',
      down
        .sort((a, b) => a[2] - b[2])
        .map(([c, l, a, b], i) => [`S-${pad(i + 1)}`, c, l, stamp('2026-11-01', a), stamp('2026-11-01', b)]),
    ),
    months,
    minutes: clean,
  }
})

export const adrPack: Pack = {
  dir: '~/adr',
  files: { 'history.csv': () => adr().history, 'groq-status.csv': () => adr().status },
  asks: [
    {
      id: 'when',
      label:
        '손익분기 요청 수를 처음 넘는 건 몇 달 뒤인지: 지난 여섯 달의 평균 성장률 (처음과 끝으로 낸 한 달 복리) 이 이어진다면',
      file: 'when.txt',
      form: '달 수, 정수',
      answer: () => [String(adr().months)],
      run: duck(
        `SELECT ceil(ln(${breakEven()} / last) / (ln(last / first) / 6)) AS months FROM (SELECT arg_min(requests, month) AS first, arg_max(requests, month) AS last FROM 'history.csv')`,
      ),
      how: '`python3 cost.py` 의 손익분기와 `history.csv` 를 써요. 여섯 달 동안의 배수를 여섯 제곱근으로 한 달 성장률로 바꾸고, 그 배율을 몇 번 곱해야 손익분기를 넘는지 봐요 (`ln` 으로 풀거나 표로 곱해 봐요).',
      trap: '달마다의 성장률을 더해서 평균 내지 않고, 처음과 끝의 비율에서 여섯 제곱근을 내요. 넘는 첫 달이니 올림이에요.',
      title: '손익분기는 언제 오나',
      text: '"내년" 이라는 말보다 "몇 달 뒤" 가 다시 볼 날짜를 정해 줘요.',
    },
    {
      id: 'outage',
      label:
        '최근 기록에서 Groq 의 chat 이 멈춰 있던 시간 (분): 겹치는 장애 공지는 한 번만, 다른 기능 (audio · console) 은 빼고',
      file: 'outage.txt',
      form: '분, 정수',
      answer: () => [String(adr().minutes)],
      run: duck(
        "WITH a AS (SELECT started, ended, max(ended) OVER (ORDER BY started, ended ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS seen FROM 'groq-status.csv' WHERE component = 'chat') SELECT sum(greatest(0, epoch(ended) - greatest(epoch(started), coalesce(epoch(seen), 0)))) / 60 AS minutes FROM a",
      ),
      how: '`groq-status.csv` 를 시작 시각 순서로 보면서, 앞에서 이미 센 시각까지는 빼고 더해요. 앞줄들의 가장 늦은 끝은 창 함수 `max(…) OVER (… ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)` 로 구해요.',
      trap: '한 장애 안에 든 공지와, 끝나기 전에 이어진 공지를 두 번 세지 않았는지 봐요.',
      title: '남의 손에 있다는 것',
      text: '돈으로는 Groq 가 싸지만, 멈춘 시간은 우리가 줄일 수 없어요. 대가 칸에 적을 숫자예요.',
    },
  ],
  doc: {
    file: '~/adr/ADR-007-llm.md',
    label: '손익분기까지 남은 달 수 (when.txt, `N달`)',
    says: () => [`${adr().months}달`],
    line: () => `지금 성장률이면 ${adr().months}달 뒤에 손익분기를 넘으므로, 그 전에 다시 본다.`,
  },
}

// ── 에러 예산 ──────────────────────────────────────────────────────────────────────────────

const slo = perGame((n) => {
  const d = dice(2111 + n)
  const plan = [
    ['commute-app', 0.001, 90_000, [134, 121, 146, 128][n]!],
    ['weather-api', 0.001, 40_000, [61, 74, 52, 68][n]!],
    ['admin', 0.005, 900, [83, 71, 88, 79][n]!],
  ] as const
  const rows: [string, string, number, number][] = []
  const used: string[] = []
  let left = ''
  for (const [service, allow, size, percent] of plan) {
    const totals = range(30).map((i) => Math.round(size * (i % 7 > 4 ? 0.55 : 1) * (0.9 + d.rnd() * 0.2)))
    const fails = Math.round((total(totals) * allow * percent) / 100)
    const heavy = d.mix(range(30)).slice(0, 5)
    const weight = totals.map((_, i) => (heavy.includes(i) ? 12 : 1) * (0.5 + d.rnd()))
    const failed = weight.map((w) => Math.floor((fails * w) / total(weight)))
    range(30).forEach((i) => rows.push([dayAfter('2026-11-01', i), service, totals[i]!, failed[i]!]))
    used.push(`${service} ${Math.round((100 * total(failed)) / (total(totals) * allow))}`)
    if (service === 'weather-api') {
      const daily = total(failed.slice(-7)) / 7
      left = ((total(totals) * allow) / daily).toFixed(1)
    }
  }
  return { rows: table('date,service,total,failed', rows), used, left }
})

export const sloPack: Pack = {
  dir: '~/slo',
  files: { 'requests-2026-11.csv': () => slo().rows },
  asks: [
    {
      id: 'used',
      label:
        '시간이 아니라 요청으로 다시: 서비스마다 실패해도 되는 요청 (전체 × (1 - SLO)) 가운데 실제로 실패한 비율 (%, 정수로 반올림)',
      file: 'used.txt',
      form: '세 줄: `서비스 비율`',
      answer: () => slo().used,
      run: duck(
        "SELECT service, round(100.0 * sum(failed) / (sum(total) * (100 - max(slo_percent)) / 100.0)) AS used FROM 'requests-2026-11.csv' JOIN 'slo.csv' USING (service) GROUP BY service",
      ),
      how: '`requests-2026-11.csv` 를 서비스마다 더하고 `slo.csv` 의 약속과 붙여요. 약속이 99.9% 면 천 건에 한 건까지가 예산이에요.',
      trap: 'SLO 가 서비스마다 달라요. 100 이 넘으면 예산을 넘긴 것이에요.',
      title: '요청으로 다시 보기',
      text: '새벽 40분과 출근 시간 20분은 같은 시간이 아니에요. 요청으로 세도 결론이 같은지 확인했어요.',
    },
    {
      id: 'burn',
      label:
        '다음에 넘칠 곳: weather-api 가 마지막 7일의 하루 평균 실패 수로 계속 실패하면, 한 달 예산이 며칠이면 바닥나는지 (소수 한 자리)',
      file: 'burn.txt',
      form: '숫자 하나',
      answer: () => [slo().left],
      run: duck(
        "SELECT round((sum(total) * 0.001) / (sum(failed) FILTER (WHERE date >= DATE '2026-11-24') / 7.0), 1) AS days FROM 'requests-2026-11.csv' WHERE service = 'weather-api'",
      ),
      how: '한 달 예산 (실패해도 되는 요청 수) 을 먼저 구하고, 마지막 7일 (11월 24일부터) 의 실패를 7로 나눈 값으로 나눠요.',
      trap: '예산은 11월 전체 요청으로, 속도는 마지막 7일로 내요.',
      title: '타는 속도',
      text: '이번 달은 넘기지 않았어도 속도를 보면 다음에 어디를 봐야 할지 보여요.',
    },
  ],
  doc: {
    file: '~/slo/DECISION.md',
    label: '요청으로 센 commute-app 의 예산 사용률 (used.txt, %)',
    says: () => [slo().used[0]!.split(' ')[1]!],
    line: () => `- 참고: 요청으로 세도 예산의 ${slo().used[0]!.split(' ')[1]}% 를 써서 결론이 같다.`,
  },
}

// ── ISMS-P ─────────────────────────────────────────────────────────────────────────────────

const isms = perGame((n) => {
  const d = dice(2203 + n)
  const gone = new Set<number>()
  const long = [6, 9, 7, 11][n]!
  const from = d.int(60, 110)
  range(long).forEach((i) => gone.add(from + i))
  for (const at of [15, 34, 140, 160]) range(d.int(1, long - 2)).forEach((i) => gone.add(at + i))
  const days: [string, number][] = range(180)
    .filter((i) => !gone.has(i))
    .map((i) => [dayAfter('2026-06-04', i), d.int(800, 9000)])

  const names = ['declare', 'dns-switch', 'db-promote', 'app-start', 'data-check', 'notice']
  const planned = [10, 20, 60, 50, 80, 20]
  const worst = [2, 3, 2, 4][n]!
  const extra = [0, 0, 0, 0, 0, 0]
  // 2024-05-20: 6 hours 12 minutes instead of 4 hours.
  let rest = 132
  extra[worst] = d.int(58, 80)
  rest -= extra[worst]!
  const others = [1, 2, 3, 4].filter((i) => i !== worst)
  extra[others[0]!] = d.int(10, 20)
  extra[others[1]!] = d.int(10, 20)
  extra[others[2]!] = rest - extra[others[0]!]! - extra[others[1]!]!
  let at = 9 * 3600
  const drill = names.map((s, i) => {
    const row = [s, planned[i]!, stamp('2024-05-20', at), stamp('2024-05-20', at + (planned[i]! + extra[i]!) * 60)]
    at += (planned[i]! + extra[i]!) * 60
    return row
  })

  const people = d.mix(['u-seong', 'u-taesik', 'u-hana', 'u-jihun', 'u-yuna', 'u-bora', 'u-jiyun', 'u-minho'])
  const holders = people.slice(0, 3).sort()
  const grants: [string, string, string, string][] = []
  const day = (a: number, b: number) => stamp(dayAfter('2025-01-06', d.int(a, b)), d.int(9 * 3600, 18 * 3600))
  people.forEach((p, i) => {
    grants.push([day(0, 60), p, 'db-read', 'grant'])
    if (i < 6) grants.push([day(0, 90), p, 'db-write', 'grant'])
    if (i >= 3 && i < 6) grants.push([day(200, 300), p, 'db-write', 'revoke'])
    // Taken back once and given again; asked for twice.
    if (i === 0) grants.push([day(150, 200), p, 'db-write', 'revoke'], [day(320, 400), p, 'db-write', 'grant'])
    if (i === 4) grants.push([day(120, 180), p, 'db-write', 'grant'])
    if (i === 6) grants.push([day(300, 400), p, 'db-read', 'revoke'])
  })
  return {
    days: table('date,rows', days),
    drill: table('step,planned_min,started,ended', drill),
    grants: table(
      'ts,account,permission,action',
      grants.sort((a, b) => a[0].localeCompare(b[0])),
    ),
    gap: `${dayAfter('2026-06-04', from)} ${long}`,
    worst: `${names[worst]} ${extra[worst]}`,
    holders,
  }
})

export const ismsPack: Pack = {
  dir: '~/isms',
  files: {
    'access-log-days.csv': () => isms().days,
    'dr-drill-2024.csv': () => isms().drill,
    'grants.csv': () => isms().grants,
  },
  asks: [
    {
      id: 'holders',
      label: '2.5.6 확인: 권한을 주고 거둔 기록으로 보면 지금 db-write 를 가진 계정 모두 (증적에는 3명)',
      file: 'holders.txt',
      form: '한 줄에 계정 하나',
      answer: () => isms().holders,
      run: duck(
        "SELECT account FROM 'grants.csv' WHERE permission = 'db-write' GROUP BY account HAVING arg_max(action, ts) = 'grant' ORDER BY 1",
      ),
      how: '`grants.csv` 는 일어난 순서대로 쌓인 기록이에요. 계정마다 마지막 db-write 기록이 grant 인지 봐요 (`arg_max(…, ts)` 또는 `row_number()`).',
      trap: '한 번 거뒀다가 다시 준 계정이 있고, 두 번 준 계정을 한 번 거두면 없는 거예요.',
      title: '증적이 지금과 같은가',
      text: '심사원은 문서와 실제가 같은지 봐요. 기록을 끝까지 따라가 보니 셋이 맞아요.',
    },
    {
      id: 'gap',
      label: '2.9.4 확인: 접속기록이 하루도 안 남은 날이 가장 길게 이어진 구간: 첫날과 며칠인지',
      file: 'gap.txt',
      form: '`YYYY-MM-DD 일수`',
      answer: () => [isms().gap],
      run: duck(
        "SELECT prev + 1 AS from_day, date - prev - 1 AS days FROM (SELECT date, lag(date) OVER (ORDER BY date) AS prev FROM 'access-log-days.csv') WHERE date - prev > 1 ORDER BY days DESC LIMIT 3",
      ),
      how: '`access-log-days.csv` 에는 기록이 있는 날만 있어요. 없는 날은 줄이 없으니, 앞줄 날짜와의 차이 (`lag(date) OVER (ORDER BY date)`) 가 하루보다 큰 곳을 찾아요.',
      trap: '첫날은 기록이 있는 마지막 날의 다음 날이고, 일수는 날짜 차이보다 하나 적어요.',
      title: '빈 날 찾기',
      text: '보관 기간만이 아니라 빠진 날도 있었어요. 심사원이 찾기 전에 우리가 먼저 말해요.',
    },
    {
      id: 'drill',
      label: '2.12.2 확인: 마지막 훈련에서 계획보다 가장 많이 늦은 단계와 늦은 분',
      file: 'drill.txt',
      form: '`단계 분`',
      answer: () => [isms().worst],
      run: duck(
        "SELECT step, epoch(ended - started) / 60 - planned_min AS late FROM 'dr-drill-2024.csv' ORDER BY late DESC",
      ),
      how: '`dr-drill-2024.csv` 의 끝과 시작으로 걸린 분을 내고 계획을 빼요. 가장 오래 걸린 단계와 가장 늦은 단계는 다를 수 있어요.',
      trap: '오래 걸린 단계가 아니라 계획보다 더 걸린 단계예요.',
      title: '훈련에서 배울 것',
      text: '결함에 붙일 조치는 "훈련을 다시" 가 아니라 "이 단계를 줄여서 다시" 여야 해요.',
    },
  ],
  doc: {
    file: '~/isms/ANSWERS.md',
    label: '훈련에서 가장 늦은 단계 이름 (drill.txt)',
    says: () => [isms().worst.split(' ')[0]!],
    line: () => `- 지난 훈련에서 가장 늦은 ${isms().worst.split(' ')[0]} 단계부터 줄인 뒤 다시 훈련`,
  },
}

// ── 장애 공지 ──────────────────────────────────────────────────────────────────────────────

const failedUsers = () =>
  new Set(
    requests()
      .filter((r) => r[2] >= 500)
      .map((r) => r[0]),
  )
/** The last thing they saw was an error. */
const gaveUp = () => {
  const last = new Map<string, number>()
  for (const [user, , status] of requests()) last.set(user, status)
  return [...last.values()].filter((s) => s >= 500).length
}
const notice = perGame((n) => {
  const d = dice(2309 + n)
  const hit = failedUsers()
  const passes: [string, string, number, string, string][] = []
  let people = 0
  let won = 0
  range(400).forEach((i) => {
    if (d.rnd() < 0.55) return
    const user = `u${i}`
    const [plan, price] = d.one([
      ['basic', 4900],
      ['plus', 9900],
      ['family', 14900],
    ] as const)
    const over = d.rnd() < 0.2
    passes.push([user, plan, price, '2026-08-01', over ? '2026-11-30' : ''])
    // Changed plans: the old pass ended, the new one is the one in use.
    const changed = over && d.rnd() < 0.5
    if (changed) passes.push([user, 'plus', 9900, '2026-12-01', ''])
    if (hit.has(user) && (!over || changed)) {
      people++
      won += Math.floor((changed ? 9900 : price) / 30)
    }
  })
  return { passes: table('user,plan,monthly_won,started,ended', d.mix(passes)), people, won }
})

export const noticePack: Pack = {
  dir: '~/notice',
  files: { 'passes.csv': () => notice().passes },
  asks: [
    {
      id: 'gave-up',
      label: '실패를 보고 돌아오지 않은 이용자 수: 기록에 남은 마지막 요청이 5xx 였던 사람',
      file: 'gave-up.txt',
      form: '숫자 하나',
      answer: () => [String(gaveUp())],
      run: duck(
        `SELECT count(*) AS people FROM (SELECT \\"user\\", arg_max(status, minute) AS last FROM 'requests.csv' GROUP BY \\"user\\") WHERE last >= 500`,
      ),
      how: '`requests.csv` 에서 이용자마다 마지막 요청의 상태를 봐요 (`arg_max(status, minute)`). `user` 는 SQL 이 쓰는 말이라 큰따옴표로 감싸야 열 이름이 돼요.',
      trap: `실패한 요청 ${FAILED}건이나 실패를 겪은 사람 모두가 아니라, 마지막이 실패였던 사람만이에요.`,
      title: '그대로 떠난 사람',
      text: '실패를 겪고도 다시 온 사람과 그대로 떠난 사람은 달라요. 공지를 누구에게 꼭 보내야 하는지 알려 줘요.',
    },
    {
      id: 'refund',
      label:
        '보상할 사람 수와 금액: 실패를 겪었고 지금 정기권이 있는 (ended 가 빈) 사람에게 하루치씩 (월 요금 ÷ 30, 사람마다 원 아래 버림)',
      file: 'refund.txt',
      form: '`명수 원`',
      answer: () => [`${notice().people} ${notice().won}`],
      run: duck(
        `SELECT count(*) AS people, sum(floor(monthly_won / 30.0)) AS won FROM 'passes.csv' WHERE ended IS NULL AND \\"user\\" IN (SELECT \\"user\\" FROM 'requests.csv' WHERE status >= 500)`,
      ),
      how: '`passes.csv` 에서 지금 쓰는 정기권만 남기고, 실패를 겪은 사람인지는 `IN (SELECT …)` 로 봐요. 그대로 `JOIN` 하면 실패한 횟수만큼 여러 번 더해져요.',
      trap: '끝난 정기권은 빼고, 여러 번 실패한 사람도 한 번만 보상해요. 버림은 더하기 전에 사람마다 해요.',
      title: '보상은 얼마나',
      text: '금액을 알고 약속해야 재무팀에 다시 묻지 않아요.',
    },
  ],
  doc: {
    file: '~/notice/NOTICE.md',
    label: '보상 받는 사람 수 (refund.txt, `N명`)',
    says: () => [`${notice().people}명`],
    line: () => `정기권을 쓰시는 ${notice().people}명께는 신청 없이 하루치 요금을 돌려드립니다.`,
  },
}

// ── 사서 쓸까 만들까 ───────────────────────────────────────────────────────────────────────

const FREE = 50_000_000
const buyBuild = perGame((n) => {
  const d = dice(2411 + n)
  const step = [1_300_000, 1_500_000, 1_200_000, 1_400_000][n]!
  const last = [31_000_000, 28_500_000, 33_200_000, 30_300_000][n]!
  const per = [25, 20, 30, 22][n]!
  const sends = range(13).map((i) => [
    monthAfter(2025, 12, i),
    last - step * (12 - i) + (i === 0 || i === 12 ? 0 : d.int(-9, 9) * 100_000),
  ]) as [string, number][]
  const over = range(36).map((i) => Math.max(0, last + step * (i + 1) - FREE))
  const first = over.findIndex((x) => x > 0) + 1
  const license = 300 * 12 * (1 + 1.1 + 1.21)
  const extra = Math.round((total(over) / 1000) * per) / 10_000
  return {
    sends: table('month,sends', sends),
    terms: `# 계약 조건 (구매팀, 견적서 작은 글씨)

- 이용료: 첫해 월 300만원, 해마다 10%씩 오름 (둘째 해 330, 셋째 해 363)
- 월 5천만 건을 넘는 건은 1천 건에 ${per}원 (넘은 만큼만)
- 계약 시작: 2027-01
`,
    first,
    worst: Math.round(0.5 * 1000 + license + extra + 0.1 * 1000 * 36),
    per,
  }
})

export const buyBuildPack: Pack = {
  dir: '~/buy-or-build',
  files: { 'sends.csv': () => buyBuild().sends, 'contract-terms.md': () => buyBuild().terms },
  asks: [
    {
      id: 'over',
      label:
        '월 5천만 건을 처음 넘는 건 계약 몇 번째 달인지: 지난 열두 달의 한 달 평균 증가 건수 (처음과 끝으로) 가 이어진다면 (2027-01 이 1)',
      file: 'over.txt',
      form: '몇 번째 달, 정수',
      answer: () => [String(buyBuild().first)],
      run: duck(
        "SELECT min(i) AS month FROM (SELECT i, last + (last - first) / 12.0 * i AS s FROM (SELECT arg_min(sends, month) AS first, arg_max(sends, month) AS last FROM 'sends.csv'), range(1, 37) t(i)) WHERE s > 50000000",
      ),
      how: '`sends.csv` 의 처음과 끝 차이를 열두 달로 나눈 만큼 매달 늘어나요. 다음 36달을 한 줄씩 만들어서 (`range(1, 37)`) 5천만을 넘는 첫 달을 봐요.',
      trap: '열세 달의 기록 사이에는 열두 번의 증가가 있어요. 마지막 기록 (2026-12) 의 다음 달이 1이에요.',
      title: '언제 추가 요금이 붙나',
      text: '견적의 "월 5천만 건까지" 가 영원하지 않아요. 언제부터인지 알아야 비교가 돼요.',
    },
    {
      id: 'worst',
      label:
        '계약 조건 (contract-terms.md) 대로 다시 낸 buy-saas 의 3년 총비용 (만원, 반올림): 붙이는 일 + 오르는 이용료 + 5천만 건을 넘은 만큼의 추가 요금 + 운영하는 사람',
      file: 'worst.txt',
      form: '숫자 하나',
      answer: () => [String(buyBuild().worst)],
      get run() {
        return duck(
          `SELECT round(500 + 300 * 12 * (1 + 1.1 + 1.21) + 100 * 36 + sum(greatest(0, last + (last - first) / 12.0 * i - 50000000)) / 1000 * ${buyBuild().per} / 10000) AS total FROM (SELECT arg_min(sends, month) AS first, arg_max(sends, month) AS last FROM 'sends.csv'), range(1, 37) t(i)`,
        )
      },
      how: '붙이는 일과 운영하는 사람은 `tco.py` 의 buy-saas 와 같아요 (1인월 1,000만원). 이용료는 해마다 다르게, 추가 요금은 달마다 넘은 건수를 더해 1천 건 단위 요금을 곱해요. 원과 만원을 맞춰요.',
      trap: '이용료는 둘째 해 10%, 셋째 해는 거기서 또 10% 올라요. 추가 요금은 원이라 만 원으로 나눠야 해요.',
      title: '나쁜 쪽으로 다시 계산',
      text: `불리한 조건을 다 넣어도 open-source (${TCO['open-source']}만원) 보다 싸요. 그래서 결정이 흔들리지 않아요.`,
    },
  ],
  doc: {
    file: '~/buy-or-build/DECISION.md',
    label: '계약 조건을 다 넣은 buy-saas 의 3년 비용 (worst.txt)',
    says: () => [buyBuild().worst],
    line: () => `- 참고: 이용료 인상과 추가 요금을 다 넣어도 3년 ${buyBuild().worst}만원. 이보다 커지면 다시 계산한다.`,
  },
}

// ── 클라우드 비용 ──────────────────────────────────────────────────────────────────────────

const STAGING = 'staging-1'
const cloud = perGame((n) => {
  const d = dice(2503 + n)
  const lines: [string, string, string, number][] = []
  const compute = new Map<string, number>()
  for (const s of SERVERS) {
    const disk = Math.round((s.monthlyCost * d.int(14, 22)) / 100 / 30) * 30
    compute.set(s.name, s.monthlyCost - disk)
    for (const [kind, won] of [
      ['disk', disk],
      ['compute', s.monthlyCost - disk],
    ] as const) {
      let left = won
      range(30).forEach((i) => {
        const day = i === 29 ? left : Math.round((won / 30) * (0.9 + d.rnd() * 0.2))
        lines.push([s.name, dayAfter('2026-11-01', i), kind, day])
        left -= day
      })
    }
  }
  const real = total(toStop().map((x) => compute.get(x)!))
  const nights = Math.round((compute.get(STAGING)! * 118) / 168)

  const teams = ['데이터', '서비스개발', '플랫폼', '인프라', '고객지원', '보안']
  const using = d.mix(teams).slice(0, 2 + (n % 2))
  const logins: [string, string, string, string][] = []
  const at = (a: number, b: number) => stamp(dayAfter('2026-09-20', d.int(a, b)), d.int(9 * 3600, 20 * 3600))
  const stop = toStop()
  using.forEach((team, i) =>
    range(d.int(1, 4)).forEach(() => logins.push([stop[(i + n) % stop.length]!, `p${i}`, team, at(43, 70)])),
  )
  for (const team of teams.filter((t) => !using.includes(t))) {
    logins.push([d.one(stop), 'p9', team, at(0, 39)])
    logins.push(['commute-api-1', 'p9', team, at(45, 70)])
  }
  for (const s of stop) range(6).forEach(() => logins.push([s, 'monitor', '보안', at(43, 70)]))
  return {
    lines,
    logins: d.mix(logins),
    real: `${real} ${((100 * real) / bill()).toFixed(1)}`,
    with: `${nights} ${((100 * (real + nights)) / bill()).toFixed(1)}`,
    // 보안 is there for the monitor's own logins only, unless one of its people came too.
    teams: using.sort(),
  }
})

const quoted = (rows: (string | number)[][]) =>
  rows.map((r) => `(${r.map((v) => (typeof v === 'number' ? v : `'${v}'`)).join(', ')})`).join(',\n  ')

const STOPPED_COMPUTE = `SELECT sum(l.won) FROM cloud_billing l JOIN cloud_servers s ON s.name = l.server WHERE s.status = 'stopped' AND l.kind = 'compute'`

export const cloudPack: Pack = {
  dir: '~/cloud',
  last: true,
  async db(db) {
    await db.exec(`
      DROP TABLE IF EXISTS cloud_billing, cloud_logins;
      CREATE TABLE cloud_billing (server text NOT NULL, day date NOT NULL, kind text NOT NULL, won int NOT NULL);
      INSERT INTO cloud_billing VALUES
  ${quoted(cloud().lines)};
      CREATE TABLE cloud_logins (server text NOT NULL, who text NOT NULL, team text NOT NULL, at timestamp NOT NULL);
      INSERT INTO cloud_logins VALUES
  ${quoted(cloud().logins)};
    `)
  },
  asks: [
    {
      id: 'real',
      label:
        '진짜 절감액: 멈춰도 디스크 값은 계속 나가요. 멈춘 서버들의 11월 청구서 (cloud_billing) 에서 compute 만 더한 금액과, 전체 청구액에서의 비율 (%, 소수 한 자리)',
      file: 'real.txt',
      form: '`원 비율`',
      answer: () => [cloud().real],
      sql: true,
      run: `SELECT sum(l.won) FILTER (WHERE s.status = 'stopped' AND l.kind = 'compute') AS won, round(100.0 * sum(l.won) FILTER (WHERE s.status = 'stopped' AND l.kind = 'compute') / sum(l.won), 1) AS pct FROM cloud_billing l JOIN cloud_servers s ON s.name = l.server;`,
      how: '`cloud_billing` 을 `cloud_servers` 와 서버 이름으로 붙여요. 위는 멈춘 서버의 compute 만, 아래는 모든 줄의 합이에요 (`sum(…) FILTER (WHERE …)`).',
      trap: '멈춘 서버의 월 비용을 그대로 더하면 디스크 값까지 줄어든 것처럼 보여요. 나누는 쪽은 디스크도 들어간 전체예요.',
      title: '멈춘다고 다 줄지는 않는다',
      text: `목록의 월 비용으로는 ${savings().toLocaleString()}원이지만 디스크 값은 그대로 나가요. 30% 에 조금 모자라요.`,
    },
    {
      id: 'nights',
      label: `모자란 만큼: ${STAGING} 을 평일 09시 ~ 19시에만 켜면 줄어드는 compute 금액 (일주일 168시간 기준, 원으로 반올림) 과, 앞의 절감액까지 더한 비율 (%, 소수 한 자리)`,
      file: 'nights.txt',
      form: '`원 비율`',
      answer: () => [cloud().with],
      sql: true,
      run: `SELECT round(sum(won) FILTER (WHERE server = '${STAGING}' AND kind = 'compute') * 118 / 168.0) AS won, round(100.0 * (sum(won) FILTER (WHERE server = '${STAGING}' AND kind = 'compute') * 118 / 168.0 + (${STOPPED_COMPUTE})) / sum(won), 1) AS pct FROM cloud_billing;`,
      how: '켜 두는 시간은 하루 10시간씩 닷새예요. 나머지 시간의 몫만큼 그 서버의 compute 가 줄어요. 그 금액에 앞에서 구한 절감액을 더해 전체로 나눠요.',
      trap: '줄어드는 건 꺼 둔 시간의 몫이에요. 디스크 값은 여기서도 그대로예요.',
      title: '밤과 주말에 끄기',
      text: '없애지 않아도 안 쓰는 시간에 끄면 줄어요. 이것까지 하면 약속한 30% 를 넘어요.',
    },
    {
      id: 'teams',
      label:
        '멈췄다고 먼저 알려야 할 팀 모두: 멈춘 서버에 11월에 사람이 들어온 적이 있는 팀 (cloud_logins, 자동 점검 계정 monitor 는 빼고)',
      file: 'teams.txt',
      form: '한 줄에 팀 하나',
      answer: () => cloud().teams,
      sql: true,
      run: `SELECT DISTINCT l.team FROM cloud_logins l JOIN cloud_servers s ON s.name = l.server WHERE s.status = 'stopped' AND l.who <> 'monitor' AND l.at >= '2026-11-01' AND l.at < '2026-12-01' ORDER BY 1;`,
      how: '`cloud_logins` 에서 멈춘 서버, 11월, 사람 계정으로 세 번 걸러요. CPU 가 놀아도 누군가는 쓰고 있을 수 있어요.',
      trap: '예전에만 들어온 팀과, 멈추지 않은 서버에 들어온 팀은 빼요. monitor 는 사람이 아니에요.',
      title: '누구에게 말해야 하나',
      text: '서버 주인 팀과 실제로 쓰는 팀은 달라요. 멈추기 전에 말해 두면 월요일 아침이 조용해요.',
    },
  ],
}

// ── 로드맵 ─────────────────────────────────────────────────────────────────────────────────

const roadmap = perGame((n) => {
  const d = dice(2609 + n)
  const { picked } = plan()
  const bloated = 'R-2'
  const share = [0.24, 0.31, 0.19, 0.27][n]!
  const rows: [string, string, string][] = []
  let people = 0
  IDEAS.forEach((idea) => {
    const seen = Math.round((idea.reach / 100) * (idea.id === bloated ? share : 0.9 + d.rnd() * 0.08))
    if (idea.id === bloated) people = seen
    const users = d.mix(range(Math.max(seen, 520))).slice(0, seen)
    for (const u of users)
      for (let k = idea.id === bloated ? d.int(3, 5) : d.rnd() < 0.2 ? 2 : 1; k > 0; k--)
        rows.push([`u${u}`, idea.id, dayAfter('2026-11-01', d.int(0, 29))])
  })

  const tasks: [string, string, number, string][] = []
  const names = new Map<string, string[]>()
  for (const idea of IDEAS) {
    const mine = range(idea.id === 'R-1' ? 4 : 2).map((i) => `${idea.id}-${'abcd'[i]}`)
    names.set(idea.id, mine)
    mine.forEach((t, i) => tasks.push([t, idea.id, d.int(2, 7), i ? mine[i - 1]! : '']))
  }
  const need = (task: string, on: string) => {
    const t = tasks.find((x) => x[0] === task)!
    t[3] = t[3] ? `${t[3]};${on}` : on
  }
  const [a, b, c] = d.mix(picked)
  need(names.get(b!)![0]!, names.get(a!)![0]!)
  need(names.get(c!)![1]!, names.get(b!)![0]!)
  const end = (t: string): number => {
    const [, , weeks, needs] = tasks.find((x) => x[0] === t)!
    return weeks + Math.max(0, ...needs.split(';').filter(Boolean).map(end))
  }
  const weeks = Math.max(...tasks.filter((t) => picked.includes(t[1])).map((t) => end(t[0])))
  return {
    sample: table('user,idea,day', d.mix(rows)),
    tasks: table('task,idea,weeks,needs', d.mix(tasks)),
    bloated: `${bloated} ${people * 100}`,
    weeks,
  }
})

export const roadmapPack: Pack = {
  dir: '~/roadmap',
  files: { 'usage-sample.csv': () => roadmap().sample, 'tasks.csv': () => roadmap().tasks },
  asks: [
    {
      id: 'reach',
      label:
        '적어 온 도달 (reach) 이 가장 부풀려진 아이디어와 실제 도달: 이용자 1% 표본 (usage-sample.csv) 에서 그 화면을 찾은 사람 수 × 100',
      file: 'reach.txt',
      form: '`id 사람수`',
      answer: () => [roadmap().bloated],
      run: duck(
        `SELECT i.id, i.reach, count(DISTINCT s.\\"user\\") * 100 AS actual FROM 'ideas.csv' i JOIN 'usage-sample.csv' s ON s.idea = i.id GROUP BY i.id, i.reach ORDER BY 1.0 * i.reach / count(DISTINCT s.\\"user\\") DESC`,
      ),
      how: '`usage-sample.csv` 는 볼 때마다 한 줄이라 사람을 서로 다르게 세야 해요. `ideas.csv` 의 reach 와의 비율로 줄 세워요. `user` 는 큰따옴표로 감싸야 열 이름이 돼요.',
      trap: '줄 수로 세면 여러 번 본 사람 때문에 부풀린 게 가려져요. 표본은 1% 예요.',
      title: '도달은 정말 그만큼인가',
      text: 'RICE 는 넣은 숫자만큼만 맞아요. 적어 온 사람도 모르게 부풀어 있곤 해요.',
    },
    {
      id: 'weeks',
      label:
        '"한다" 로 고른 아이디어를 모두 끝내는 데 걸리는 가장 짧은 주 수: 순서가 정해진 일 (tasks.csv 의 needs) 말고는 다 같이 할 수 있다면',
      file: 'weeks.txt',
      form: '숫자 하나',
      answer: () => [String(roadmap().weeks)],
      run: duck(
        `WITH RECURSIVE e AS (SELECT task, weeks, unnest(string_split(needs, ';')) AS need FROM 'tasks.csv' WHERE needs IS NOT NULL), f(task, done) AS (SELECT task, weeks FROM 'tasks.csv' WHERE needs IS NULL UNION ALL SELECT e.task, f.done + e.weeks FROM f JOIN e ON e.need = f.task) SELECT max(done) AS weeks FROM f JOIN 'tasks.csv' t USING (task) WHERE t.idea IN (${plan()
          .picked.map((x) => `'${x}'`)
          .join(', ')})`,
      ),
      how: '`tasks.csv` 의 `needs` 는 먼저 끝나야 하는 일이고 `;` 로 여럿일 수 있어요. 일마다 "먼저 할 일이 모두 끝난 때 + 자기 주 수" 를 구하면 가장 늦은 것이 답이에요. 파이썬 함수로 풀어도 되고 `WITH RECURSIVE` 로 이어 가도 돼요.',
      trap: '주 수를 다 더하는 게 아니라 가장 긴 줄기예요. 다른 아이디어의 일을 기다리는 일도 있어요.',
      title: '가장 긴 줄기',
      text: '인월이 남아도 순서 때문에 더 당길 수 없는 날짜가 있어요. 대표님께 말할 날짜는 이것이에요.',
    },
  ],
  doc: {
    file: '~/roadmap/ROADMAP-2027-H1.md',
    label: '모두 끝나는 데 걸리는 주 수 (weeks.txt, `N주`)',
    says: () => [`${roadmap().weeks}주`],
    line: () => `시작하고 ${roadmap().weeks}주 뒤면 고른 것이 모두 나옵니다.`,
  },
}
