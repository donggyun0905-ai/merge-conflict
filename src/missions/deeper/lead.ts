import { DEPLOY_ROWS } from '../doraMetrics'
import { LOG_ROWS } from '../leadAppraisal'
import { DELAY, ERR, P95 } from '../leadOkr'
import { pushedOut } from '../sprintPlan'
import { dayAfter, dice, duck, median, perGame, stamp, table, total } from './kit'
import type { Pack } from './kit'

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const secs = (t: string) => Date.parse(`${t.replace(' ', 'T')}Z`) / 1000
const clock = (day: string, hhmm: string, s = 0) =>
  stamp(day, Number(hhmm.slice(0, 2)) * 3600 + Number(hhmm.slice(3)) * 60 + s)

// ── 스프린트 계획 ──────────────────────────────────────────────────────────────────────────

const sprint = perGame((n) => {
  const d = dice(101 + n)
  const workdays = d.mix([10, 9, 10, 7, 10, 8])
  const history: [number, string, number, string][] = []
  workdays.forEach((w, i) => {
    let done = 0
    let k = 0
    while (done < w * 1.7) {
      const points = d.one([1, 2, 3, 5])
      history.push([42 + i, `T-${42 + i}${pad(++k)}`, points, 'done'])
      done += points
    }
    for (let c = d.int(1, 3); c > 0; c--)
      history.push([42 + i, `T-${42 + i}${pad(++k)}`, d.one([3, 5]), d.one(['carried', 'dropped'])])
  })
  const donePoints = total(history.filter((h) => h[3] === 'done').map((h) => h[2]))
  const velocity = ((donePoints * 10) / total(workdays)).toFixed(1)

  // P-n are other teams' jobs that wait for ours; some wait for one another.
  const ids = d.mix(range(9).map((i) => `P-${i + 1}`))
  const out = pushedOut()
  const needs: [string, string][] = [
    [ids[0]!, out[0]!],
    [ids[1]!, ids[0]!],
    [ids[2]!, ids[1]!],
    [ids[3]!, out[1] ?? out[0]!],
    [ids[4]!, 'B-101'],
    [ids[5]!, ids[4]!],
    [ids[6]!, 'B-103'],
    [ids[7]!, n % 2 ? ids[3]! : ids[6]!],
    [ids[8]!, 'B-102'],
    [ids[2]!, 'B-103'],
  ]
  const stopped = new Set(out)
  for (let grew = true; grew;) {
    grew = false
    for (const [id, need] of needs) if (stopped.has(need) && !stopped.has(id)) grew = !!stopped.add(id)
  }
  return {
    history: table('sprint,id,points,state', history),
    calendar: table(
      'sprint,workdays',
      workdays.map((w, i) => [42 + i, w]),
    ),
    depends: table('id,needs', d.mix(needs)),
    velocity,
    stopped: [...stopped].filter((x) => x.startsWith('P-')).sort(),
  }
})

export const sprintPack: Pack = {
  dir: '~/sprint-48',
  files: {
    'history.csv': () => sprint().history,
    'calendar.csv': () => sprint().calendar,
    'depends.csv': () => sprint().depends,
  },
  asks: [
    {
      id: 'velocity',
      label:
        '팀의 진짜 속도: 지난 여섯 스프린트에서 끝낸 (done) 점수를 일한 날 10일 기준으로 환산 (전체 점수 ÷ 전체 일한 날 × 10, 소수 한 자리)',
      file: 'velocity.txt',
      form: '숫자 하나',
      answer: () => [sprint().velocity],
      run: duck(
        "SELECT round((SELECT sum(points) FROM 'history.csv' WHERE state = 'done') * 10.0 / (SELECT sum(workdays) FROM 'calendar.csv'), 1) AS velocity",
      ),
      how: '점수는 `history.csv`, 일한 날은 `calendar.csv` 에 있어요. 두 표를 바로 붙이면 일한 날이 일의 수만큼 여러 번 더해져요. 따로 더한 뒤 나눠요.',
      trap: '못 끝낸 일 (carried · dropped) 이 섞였거나, 일한 날을 여러 번 더하지 않았는지 봐요.',
      title: '지난 기록으로 속도 보기',
      text: '용량 표는 "할 수 있다고 적은" 점수예요. 지난 기록이 "실제로 끝낸" 점수고요.',
    },
    {
      id: 'stopped',
      label: '요청을 넣어서 미뤄진 우리 일 때문에 멈추는 다른 팀 일 모두 (건너서 기다리는 것까지)',
      file: 'stopped.txt',
      form: '한 줄에 id 하나',
      answer: () => sprint().stopped,
      run: duck(
        `WITH RECURSIVE s(id) AS (SELECT unnest([${pushedOut()
          .map((x) => `'${x}'`)
          .join(
            ', ',
          )}]) UNION SELECT d.id FROM 'depends.csv' d JOIN s ON d.needs = s.id) SELECT id FROM s WHERE id LIKE 'P-%' ORDER BY id`,
      ),
      how: '`depends.csv` 는 "id 는 needs 가 끝나야 시작한다" 예요. 요청 전과 후의 계획을 비교해 미뤄진 일을 찾고, 거기서부터 더 늘지 않을 때까지 따라가요 (`WITH RECURSIVE` 나 여러 번 찾기).',
      trap: '미뤄진 일이 하나가 아닐 수 있고, 멈춘 일을 기다리는 일도 함께 멈춰요.',
      title: '누가 함께 멈추나',
      text: '우리 일 두 개를 미루면 다른 팀의 일도 줄줄이 멈춰요. 기획팀이 모르던 값이에요.',
    },
  ],
  doc: {
    file: '~/sprint-48/REPLY.md',
    label: '실제로 끝내 온 속도 (velocity.txt)',
    says: () => [sprint().velocity],
    line: () => `- 참고: 지난 여섯 스프린트에서 실제로 끝낸 속도는 10일에 ${sprint().velocity}점이에요.`,
  },
}

// ── 장애 지휘 ──────────────────────────────────────────────────────────────────────────────

const DAY = '2026-12-07'
const incident = perGame((n) => {
  const d = dice(211 + n)
  const pids = d.mix(range(26).map((i) => 4200 + i * 7))
  const root = 4182
  const other = 3907
  const waits: [number, number | string, string][] = [
    [root, '', 'batch/daily_stats'],
    [other, '', 'admin/export'],
  ]
  const behind = (first: number, count: number, from: number) => {
    const chain = [first]
    for (let i = 0; i < count; i++) {
      const pid = pids[from + i]!
      waits.push([pid, d.one(chain), d.one(['commute-api', 'commute-api', 'weather-api', 'report-view'])])
      chain.push(pid)
    }
  }
  const held = d.int(11, 17)
  behind(root, held, 0)
  behind(other, d.int(4, 7), held)

  const before = d.int(18, 26)
  const after = before + d.int(9, 16)
  const servers = ['commute-api-1', 'commute-api-2', 'commute-api-3']
  const requests: [string, string, number, number][] = []
  for (let m = 9 * 60 + 58; m <= 10 * 60 + 9; m++) {
    const rate = m < 601 ? 1 : m < 604 ? before : m < 606 ? 60 : after
    servers.forEach((s, i) => {
      const all = [900, 420, 130][i]! + d.int(0, 60)
      requests.push([
        `${pad(Math.floor(m / 60))}:${pad(m % 60)}`,
        s,
        all,
        Math.round((all * (rate + [6, -8, -15][i]!)) / 100 > 0 ? (all * (rate + [6, -8, -15][i]!)) / 100 : 0),
      ])
    })
  }
  const rate = (from: string, to: string) => {
    const rows = requests.filter((r) => r[0] >= from && r[0] <= to)
    return ((100 * total(rows.map((r) => r[3]))) / total(rows.map((r) => r[2]))).toFixed(1)
  }

  const people = ['오태식', '윤성호', '이서준', '김하늘', '박지훈', '서지윤', '강보라', '문재현']
  const quiet = d.mix(people.slice(3))
  const [never, late] = quiet
  const pages: [string, string, string, string][] = []
  for (const p of people) {
    const sent = d.int(0, 100)
    pages.push(['INC-1207', p, 'sent', clock(DAY, '10:04', sent)])
    if (p === never) pages.push(['INC-1206', p, 'ack', clock(DAY, '10:05', sent)])
    else pages.push(['INC-1207', p, 'ack', clock(DAY, '10:04', sent + (p === late ? 340 : d.int(20, 290)))])
  }
  // Paged a second time: it is the first call that counts.
  pages.push(['INC-1207', late!, 'sent', clock(DAY, '10:08', 30)])
  return {
    locks: table('pid,waits_for,app', d.mix(waits)),
    requests: table('minute,server,total,failed', requests),
    pages: table(
      'incident,person,event,ts',
      pages.sort((a, b) => a[3].localeCompare(b[3])),
    ),
    held,
    before: rate('10:01', '10:03'),
    after: rate('10:06', '10:08'),
    silent: [never!, late!].sort(),
  }
})

export const incidentPack: Pack = {
  dir: '~/incident/INC-1207',
  files: {
    'locks.csv': () => incident().locks,
    'requests.csv': () => incident().requests,
    'pages.csv': () => incident().pages,
  },
  asks: [
    {
      id: 'held',
      label:
        '락을 쥔 배치 하나 때문에 기다리는 세션은 모두 몇 개인지 (그 세션을 또 기다리는 세션까지, 배치 자신은 빼고)',
      file: 'held.txt',
      form: '숫자 하나',
      answer: () => [String(incident().held)],
      run: duck(
        "WITH RECURSIVE w(pid) AS (SELECT 4182 UNION SELECT l.pid FROM 'locks.csv' l JOIN w ON l.waits_for = w.pid) SELECT count(*) - 1 AS held FROM w",
      ),
      how: '`alerts.log` 에서 락을 쥔 pid 를 찾고, `locks.csv` 의 `waits_for` 를 거꾸로 따라가요. 아무것도 기다리지 않는 세션이 하나 더 있는데 이번 원인과는 다른 줄이에요 (`WITH RECURSIVE`).',
      trap: '바로 뒤에서 기다리는 세션만 세지 않았는지, 다른 락의 줄까지 세지 않았는지 봐요.',
      title: '락 뒤에 선 줄',
      text: '배치 하나 뒤로 세션이 줄줄이 서 있어요. API 를 다시 켜도 새 세션이 같은 줄 끝에 설 뿐이에요.',
    },
    {
      id: 'restart',
      label:
        '재시작이 효과가 있었는지: 재시작 앞 3분 (10:01 ~ 10:03) 과 뒤 3분 (10:06 ~ 10:08) 의 전체 실패율 (%, 소수 한 자리)',
      file: 'restart.txt',
      form: '두 줄: `앞 숫자` · `뒤 숫자`',
      answer: () => [`앞 ${incident().before}`, `뒤 ${incident().after}`],
      run: duck(
        "SELECT CASE WHEN minute <= '10:03' THEN '앞' ELSE '뒤' END AS part, round(100.0 * sum(failed) / sum(total), 1) AS pct FROM 'requests.csv' WHERE minute BETWEEN '10:01' AND '10:03' OR minute BETWEEN '10:06' AND '10:08' GROUP BY part ORDER BY part",
      ),
      how: '`requests.csv` 는 서버마다 한 줄이에요. 서버마다 요청 수가 크게 달라서, 비율을 평균 내지 말고 실패와 전체를 각각 더한 다음 나눠요.',
      trap: '서버별 실패율을 평균 내면 요청이 적은 서버가 너무 크게 들어가요. 시각 범위도 다시 봐요.',
      title: '재시작 앞과 뒤',
      text: '세 번 재시작한 뒤 실패율이 오히려 올랐어요. "한 번 더 할까요" 의 답은 숫자에 있어요.',
    },
    {
      id: 'silent',
      label: '이번 장애 (INC-1207) 의 첫 호출을 받고 5분 안에 응답 (ack) 하지 않은 사람 모두',
      file: 'silent.txt',
      form: '한 줄에 이름 하나',
      answer: () => incident().silent,
      run: duck(
        "SELECT s.person FROM (SELECT person, min(ts) AS ts FROM 'pages.csv' WHERE incident = 'INC-1207' AND event = 'sent' GROUP BY person) s LEFT JOIN 'pages.csv' a ON a.person = s.person AND a.incident = 'INC-1207' AND a.event = 'ack' AND a.ts <= s.ts + INTERVAL 5 MINUTE WHERE a.person IS NULL ORDER BY 1",
      ),
      how: '`pages.csv` 에서 사람마다 첫 `sent` 를 찾고, 5분 안의 `ack` 가 없는 사람만 남겨요 (`LEFT JOIN` 뒤 `IS NULL`). 다른 장애의 `ack` 도 섞여 있어요.',
      trap: '두 번 부른 사람은 첫 호출부터 재고, 다른 장애에 응답한 것은 세지 않아요.',
      title: '아직 응답 없는 사람',
      text: '역할을 주기 전에 누가 듣고 있는지부터 봐요. 원인 조사 · 복구 · 소통을 맡을 세 사람은 응답했어요.',
    },
  ],
  doc: {
    file: '~/incident/INC-1207/STATUS.md',
    label: '락 뒤에서 기다리는 세션 수 (held.txt)',
    says: () => [incident().held],
    line: () => `- 지금 락 뒤에 세션 ${incident().held}개가 기다리는 중. 풀리면 다시 공유합니다.`,
  },
}

// ── 배포 지표 ──────────────────────────────────────────────────────────────────────────────

const full = (t: string) => `2026-${t}:00`
const dora = perGame((n) => {
  const d = dice(307 + n)
  const worst = ['review', 'qa', 'approval', 'review'][n]!
  const stages: [string, string, string, string][] = []
  for (const r of DEPLOY_ROWS) {
    const from = secs(full(r.committed))
    const hours = (secs(full(r.deployed)) - from) / 3600
    const names = ['coding', 'review', 'qa', 'approval']
    const share = names.map((s) => (s === worst ? d.int(40, 52) : d.int(8, 22)))
    let at = from
    names.forEach((s, i) => {
      const end = i === 3 ? from + hours * 3600 : at + Math.round((hours * 60 * share[i]!) / total(share)) * 60
      stages.push([r.id, s, stamp('1970-01-01', at), stamp('1970-01-01', end)])
      at = end
    })
  }
  const spent = new Map<string, number>()
  for (const [, s, a, b] of stages) spent.set(s, (spent.get(s) ?? 0) + secs(b) - secs(a))
  const top = [...spent].sort((a, b) => b[1] - a[1])[0]!

  const fine = DEPLOY_ROWS.filter((r) => !r.failed)
  const hidden = d
    .mix(fine)
    .slice(0, 2 + (n % 2))
    .map((r) => r.id)
  const incidents: [string, string][] = []
  for (const r of DEPLOY_ROWS) {
    const at = secs(full(r.deployed))
    if (r.failed) incidents.push([stamp('1970-01-01', at + d.int(2, 20) * 60), '배포한 화면 오류'])
    else if (hidden.includes(r.id))
      incidents.push([stamp('1970-01-01', at + d.int(15, 58) * 60), d.one(['결제 화면 오류', '검색 응답 없음'])])
    else if (d.rnd() < 0.5)
      incidents.push([
        stamp('1970-01-01', at + d.one([-40, -15, 75, 130]) * 60),
        d.one(['외부 지도 API 지연', '디스크 경고']),
      ])
  }
  incidents.sort((a, b) => a[0].localeCompare(b[0]))
  return {
    stages: table('id,stage,started,ended', stages),
    incidents: table(
      'incident,started,title',
      incidents.map(([t, c], i) => [`I-${pad(i + 1)}`, t, c]),
    ),
    top: `${top[0]} ${Math.round((100 * top[1]) / total([...spent.values()]))}`,
    hidden: hidden.sort(),
    rate: ((100 * (DEPLOY_ROWS.filter((r) => r.failed).length + hidden.length)) / DEPLOY_ROWS.length).toFixed(1),
  }
})

export const doraPack: Pack = {
  dir: '~/team-metrics',
  files: { 'stages.csv': () => dora().stages, 'incidents.csv': () => dora().incidents },
  asks: [
    {
      id: 'stage',
      label: '리드 타임을 가장 많이 먹는 단계와, 그 단계가 전체 시간에서 차지하는 비율 (%, 정수로 반올림)',
      file: 'stage.txt',
      form: '`단계 비율`',
      answer: () => [dora().top],
      run: duck(
        "SELECT stage, round(100.0 * sum(epoch(ended - started)) / sum(sum(epoch(ended - started))) OVER ()) AS pct FROM 'stages.csv' GROUP BY stage ORDER BY pct DESC",
      ),
      how: '`stages.csv` 에서 단계마다 걸린 시간을 모두 더하고, 전체 합으로 나눠요. 묶은 합을 다시 전체로 더하려면 창 함수 `sum(…) OVER ()` 를 써요. 두 시각의 차이는 `epoch(…)` 로 초가 돼요.',
      trap: '배포마다 낸 비율을 평균 내지 말고, 걸린 시간을 모두 더해서 나눠요. 비율은 정수예요.',
      title: '시간은 어디서 가나',
      text: '코드 쓰는 시간보다 기다리는 시간이 길어요. "더 열심히" 로는 줄지 않는 시간이에요.',
    },
    {
      id: 'hidden',
      label: '실패로 적히지 않은 (failed=0) 배포 가운데, 배포하고 60분 안에 장애가 시작된 배포 모두',
      file: 'hidden.txt',
      form: '한 줄에 id 하나',
      answer: () => dora().hidden,
      run: duck(
        "SELECT DISTINCT d.id FROM 'deploys.csv' d JOIN 'incidents.csv' i ON i.started BETWEEN d.deployed AND d.deployed + INTERVAL 60 MINUTE WHERE d.failed = 0 ORDER BY 1",
      ),
      how: '`deploys.csv` 와 `incidents.csv` 는 이어 주는 id 가 없어요. 시각의 범위로 붙여요 (`JOIN … ON … BETWEEN … AND … + INTERVAL`).',
      trap: '배포보다 먼저 난 장애와 60분이 지나 난 장애는 빼고, 이미 실패로 적힌 배포도 빼요.',
      title: '빠진 실패 찾기',
      text: '사람이 손으로 적는 칸은 빠지기 쉬워요. 장애 기록과 시각을 맞춰 보면 드러나요.',
    },
  ],
  doc: {
    file: '~/team-metrics/REPORT.md',
    label: '빠진 실패까지 넣은 변경 실패율 (%, 소수 한 자리)',
    says: () => [dora().rate],
    line: () => `- 기록에서 빠진 배포까지 넣으면 실제 변경 실패율은 ${dora().rate}% 예요.`,
  },
}

// ── 1:1 ────────────────────────────────────────────────────────────────────────────────────

const TEAM = ['박지훈', '최유나', '김하늘', '이서준'] as const
const oneOnOne = perGame((n) => {
  const d = dice(401 + n)
  const nights = [3, 5, [9, 11, 8, 10][n]!, 2]
  const commits: [string, string, string][] = []
  TEAM.forEach((name, i) => {
    const days = d.mix(range(26)).slice(0, nights[i])
    for (const day of days) {
      // One night runs over midnight; 최유나 pushes many small ones in a few evenings.
      for (let k = name === '최유나' ? d.int(6, 8) : d.int(1, 3); k > 0; k--)
        commits.push([
          name,
          d.one(['commute-app', 'dativus']),
          stamp(dayAfter('2026-11-02', day), 22 * 3600 + d.int(60, 7.9 * 3600)),
        ])
      if (name === '김하늘')
        commits.push([name, 'dativus', stamp(dayAfter('2026-11-02', day), 24 * 3600 + d.int(600, 5 * 3600))])
    }
    for (let k = d.int(25, 35); k > 0; k--)
      commits.push([
        name,
        d.one(['commute-app', 'dativus']),
        stamp(dayAfter('2026-11-02', d.int(0, 26)), d.int(8 * 3600, 21 * 3600)),
      ])
  })
  commits.sort((a, b) => a[2].localeCompare(b[2]))

  const busy = d.one(TEAM)
  const reviews: [string, string, string, string][] = []
  range(70).forEach((i) => {
    const reviewer = d.rnd() < 0.5 ? busy : d.one(TEAM)
    const author = d.one(TEAM.filter((t) => t !== reviewer))
    reviews.push([`PR-${300 + i}`, author, reviewer, d.one(['done', 'done', 'done', 'cancelled'])])
  })
  const kept = reviews.filter((r) => r[3] === 'done')
  const share = TEAM.map((t) => [t, kept.filter((r) => r[2] === t).length] as const).sort((a, b) => b[1] - a[1])[0]!

  const order = d.mix(TEAM)
  const streak = 3 + (n % 2)
  // One person holds the phone several weeks running, another twice as often but apart.
  const weeks = [
    order[1],
    order[2],
    order[1],
    order[3],
    order[1],
    ...range(streak).map(() => order[0]),
    order[1],
    order[2],
    order[1],
    order[3],
  ].slice(0, 13) as string[]
  return {
    commits: table('name,repo,ts', commits),
    reviews: table('pr,author,reviewer,state', reviews),
    roster: table(
      'week,name',
      weeks.map((w, i) => [dayAfter('2026-12-07', i * 7), w]),
    ),
    nights: nights[2]!,
    share: `${share[0]} ${Math.round((100 * share[1]) / kept.length)}`,
    streak: `${order[0]} ${streak}`,
  }
})

export const oneOnOnePack: Pack = {
  dir: '~/team',
  files: {
    'commits.csv': () => oneOnOne().commits,
    'reviews.csv': () => oneOnOne().reviews,
    'roster.csv': () => oneOnOne().roster,
  },
  asks: [
    {
      id: 'nights',
      label: '밤 10시부터 다음 날 아침 6시 전까지 커밋이 있던 밤이 가장 많은 사람과 그 밤 수 (자정을 넘겨도 한 밤)',
      file: 'nights.txt',
      form: '`이름 밤수`',
      answer: () => [`김하늘 ${oneOnOne().nights}`],
      run: duck(
        "SELECT name, count(DISTINCT CAST(ts - INTERVAL 6 HOUR AS DATE)) AS nights FROM 'commits.csv' WHERE hour(ts) >= 22 OR hour(ts) < 6 GROUP BY name ORDER BY nights DESC",
      ),
      how: '`commits.csv` 에서 밤 시간만 남긴 다음, 새벽 커밋이 전날 밤으로 세어지게 시각을 6시간 당겨서 날짜를 서로 다르게 세요 (`count(DISTINCT …)`).',
      trap: '커밋 수가 아니라 밤의 수예요. 밤 11시와 새벽 1시의 커밋은 같은 밤이에요.',
      title: '밤에 일한 날',
      text: '커밋이 가장 많은 사람과 밤이 가장 많은 사람은 달라요. 야근 시간표에 안 적힌 밤이 보여요.',
    },
    {
      id: 'reviews',
      label: '리뷰가 한 사람에게 몰리는지: 끝난 (done) 리뷰를 가장 많이 한 사람과 전체에서의 비율 (%, 정수로 반올림)',
      file: 'reviews.txt',
      form: '`이름 비율`',
      answer: () => [oneOnOne().share],
      run: duck(
        "SELECT reviewer, round(100.0 * count(*) / sum(count(*)) OVER ()) AS pct FROM 'reviews.csv' WHERE state = 'done' GROUP BY reviewer ORDER BY pct DESC",
      ),
      how: '`reviews.csv` 에서 취소된 요청을 빼고 리뷰한 사람마다 세서, 전체로 나눠요.',
      trap: '취소된 (cancelled) 요청은 위아래 모두에서 빼고, 쓴 사람이 아니라 리뷰한 사람으로 묶어요.',
      title: '리뷰는 누가 하나',
      text: '야근표에는 안 보이는 일이에요. 나눌 수 있는 일인지 1:1 에서 물어봐요.',
    },
    {
      id: 'streak',
      label: '앞으로의 온콜 표에서 가장 오래 연달아 온콜을 서는 사람과 몇 주 연속인지',
      file: 'streak.txt',
      form: '`이름 주수`',
      answer: () => [oneOnOne().streak],
      run: duck(
        "SELECT name, count(*) AS weeks FROM (SELECT name, row_number() OVER (ORDER BY week) - row_number() OVER (PARTITION BY name ORDER BY week) AS g FROM 'roster.csv') GROUP BY name, g ORDER BY weeks DESC LIMIT 3",
      ),
      how: '`roster.csv` 에서 이어진 주끼리 묶어요. 전체 순번에서 그 사람만의 순번을 빼면 이어진 주끼리 같은 값이 나와요 (`row_number()` 두 번).',
      trap: '온콜을 가장 자주 서는 사람이 아니라, 쉬는 주 없이 가장 길게 이어진 사람이에요.',
      title: '연달아 서는 온콜',
      text: '횟수는 고르게 보여도 연달아 서면 쉴 틈이 없어요. 리드가 바로 바꿀 수 있는 것이에요.',
    },
  ],
  doc: {
    file: '~/team/AGENDA.md',
    label: '밤에 일한 밤 수 (nights.txt)',
    says: () => [oneOnOne().nights],
    line: () => `- 4주 동안 밤 커밋이 있던 밤이 ${oneOnOne().nights}번: 그 시간에 하는 일부터 줄이기`,
  },
}

// ── 채용 ───────────────────────────────────────────────────────────────────────────────────

const hiring = perGame((n) => {
  const people = ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']
  const judges = ['박지훈', '서지윤', '윤성호']
  for (let seed = 503 + n * 1000; ; seed++) {
    const d = dice(seed)
    const strict = d.mix([-1.4, 0, 1.3])
    const skill = people.map(() => d.int(50, 85) / 10)
    const scores: [string, string, number][] = []
    judges.forEach((j, k) =>
      people.forEach((p, i) => {
        // Not every interviewer met everyone: the strict one saw some, the generous one others.
        if ((i + k + n) % 3 === 0) return
        scores.push([j, p, Math.min(10, Math.max(1, Math.round((skill[i]! + strict[k]! + (d.rnd() - 0.5)) * 2) / 2))])
      }),
    )
    const mean = (xs: number[]) => total(xs) / xs.length
    const of = new Map(judges.map((j) => [j, mean(scores.filter((s) => s[0] === j).map((s) => s[2]))]))
    const rank = (value: (s: [string, string, number]) => number) =>
      people.map((p) => [p, mean(scores.filter((s) => s[1] === p).map(value))] as const).sort((a, b) => b[1] - a[1])
    const raw = rank((s) => s[2])
    const fair = rank((s) => s[2] - of.get(s[0])!)
    const two = (r: typeof raw) => [r[0]![0], r[1]![0]].sort().join()
    if (fair[1]![1] - fair[2]![1] < 0.1 || raw[1]![1] - raw[2]![1] < 0.1 || two(raw) === two(fair)) continue

    const sources = [
      ['추천', 14, 5],
      ['채용공고', 60, 9],
      ['부트캠프', 22, 5 + (n % 3)],
      ['학교', 18, 3],
      ['지인', 4, 3],
    ] as const
    const stages: [string, string, string, string][] = []
    let id = 100
    for (const [source, all, passed] of d.mix(sources))
      range(all).forEach((i) => {
        const who = `C-${++id}`
        const day = d.int(0, 40)
        stages.push([who, source, 'applied', dayAfter('2026-09-01', day)])
        // Some apply again after a typo in the form.
        if (d.rnd() < (source === '부트캠프' ? 0.5 : 0.1))
          stages.push([who, source, 'applied', dayAfter('2026-09-01', day + 1)])
        if (i < passed + 6) stages.push([who, source, 'interview', dayAfter('2026-09-01', day + 9)])
        if (i < passed) stages.push([who, source, 'offer', dayAfter('2026-09-01', day + 20)])
      })
    const best = sources
      .filter((s) => s[1] >= 10)
      .map(([s, all, ok]) => [s, (100 * ok) / all] as const)
      .sort((a, b) => b[1] - a[1])[0]!
    return {
      scores: table('interviewer,candidate,score', scores),
      funnel: table('candidate,source,stage,ts', stages),
      top: [fair[0]![0], fair[1]![0]].sort(),
      source: `${best[0]} ${best[1].toFixed(1)}`,
    }
  }
})

export const hiringPack: Pack = {
  dir: '~/hiring',
  files: { 'interview-scores.csv': () => hiring().scores, 'funnel.csv': () => hiring().funnel },
  asks: [
    {
      id: 'fair',
      label:
        '지난주 1차 면접을 본 여덟 명 (E ~ L) 가운데 상위 두 명: 점수마다 그 면접관의 평균을 뺀 값을 지원자별로 평균 낸 순서로',
      file: 'fair.txt',
      form: '한 줄에 지원자 하나',
      answer: () => hiring().top,
      run: duck(
        "SELECT candidate, round(avg(score - m), 2) AS fair FROM (SELECT *, avg(score) OVER (PARTITION BY interviewer) AS m FROM 'interview-scores.csv') GROUP BY candidate ORDER BY fair DESC",
      ),
      how: '`interview-scores.csv` 의 면접관마다 점수가 짠 정도가 달라요. 줄마다 그 면접관의 평균을 옆에 붙이고 (`avg(…) OVER (PARTITION BY …)`), 뺀 값으로 지원자별 평균을 내요.',
      trap: '점수를 그대로 평균 내면 후한 면접관을 만난 사람이 올라와요.',
      title: '면접관의 짠 정도 빼기',
      text: '점수를 그대로 평균 낸 두 명과 달라요. 누구를 만났는지가 결과를 정하면 안 되니까요.',
    },
    {
      id: 'source',
      label: '지원자가 10명 이상인 경로 가운데 합격 (offer) 비율이 가장 높은 경로와 비율 (%, 소수 한 자리)',
      file: 'source.txt',
      form: '`경로 비율`',
      answer: () => [hiring().source],
      run: duck(
        "SELECT source, count(DISTINCT candidate) AS people, round(100.0 * count(DISTINCT candidate) FILTER (WHERE stage = 'offer') / count(DISTINCT candidate), 1) AS pct FROM 'funnel.csv' GROUP BY source HAVING count(DISTINCT candidate) >= 10 ORDER BY pct DESC",
      ),
      how: '`funnel.csv` 는 사람이 아니라 일어난 일마다 한 줄이에요. 사람을 서로 다르게 세고 (`count(DISTINCT …)`), 사람이 너무 적은 경로는 빼요 (`HAVING`).',
      trap: '두 번 지원한 사람이 있어서 줄을 세면 비율이 낮게 나와요. 몇 명 안 되는 경로는 빼고요.',
      title: '어디서 온 사람이 붙나',
      text: '몇 명 안 되는 경로의 높은 비율은 우연이에요. 다음 공고를 어디에 낼지는 이 숫자로 정해요.',
    },
  ],
}

// ── 회고 ───────────────────────────────────────────────────────────────────────────────────

const postmortem = perGame((n) => {
  const d = dice(601 + n)
  const longest = 6 + n
  const runs = d.mix([longest, 4, 3, 3 + (n % 2), 2, 2, 1, 1, 1])
  const minutes: [string, number, number][] = []
  range(5).forEach((day) => {
    const date = dayAfter('2026-03-02', day)
    const bad = new Set<number>()
    // Two noisy stretches a day; the last one of a day ends with the record, and the next day opens with one.
    const [a, b] = [runs[day * 2], runs[day * 2 + 1]]
    if (a) range(a).forEach((i) => bad.add((day % 2 ? 0 : 20) + i))
    if (b) range(b).forEach((i) => bad.add(119 - i))
    range(120).forEach((m) => {
      const all = d.int(300, 480)
      const pct = bad.has(m) ? d.int(52, 110) / 10 : d.int(0, 45) / 10
      minutes.push([stamp(date, 7 * 3600 + m * 60), all, Math.round((all * pct) / 100)])
    })
  })
  const flags = minutes.map(([, all, e]) => (e * 100) / all >= 5)
  const lengths: number[] = []
  flags.forEach((f, i) => {
    if (!f) return
    if (i % 120 && flags[i - 1]) lengths[lengths.length - 1]!++
    else lengths.push(1)
  })

  const past: [string, string, string][] = []
  const actions: [string, string, string, string][] = []
  const kinds = ['config', 'migration', 'certificate', 'disk', 'external']
  const again: string[] = []
  d.mix(range(10)).forEach((i, at) => {
    const kind = kinds[i % 5]!
    const id = `A-${pad(at + 1)}`
    const due = dayAfter('2025-06-10', at * 21 + d.int(0, 9))
    // 0-3: never done and it happened again; 4-6: done late; 7-9: not done, nothing since.
    const open = i < 2 + (n % 3)
    if (open) again.push(id)
    actions.push([id, `${kind}-${i}`, due, open || i > 6 ? '' : dayAfter(due, d.int(-6, 9))])
    past.push([dayAfter(due, -d.int(20, 40)), `${kind}-${i}`, String(d.int(5, 60))])
    if (open || (i >= 4 && i <= 5)) past.push([dayAfter(due, d.int(12, 60)), `${kind}-${i}`, String(d.int(5, 60))])
  })
  past.sort((a, b) => a[0].localeCompare(b[0]))
  return {
    minutes: table('ts,total,errors', minutes),
    past: table(
      'incident,date,cause,minutes',
      past.map((p, i) => [`F-${pad(i + 1)}`, ...p]),
    ),
    actions: table('id,cause,due,done', actions),
    rings: lengths.filter((l) => l >= 3).length,
    quiet: Math.max(...lengths) + 1,
    again: again.sort(),
  }
})

export const postmortemPack: Pack = {
  dir: '~/postmortem',
  files: {
    'last-week.csv': () => postmortem().minutes,
    'past-incidents.csv': () => postmortem().past,
    'past-actions.csv': () => postmortem().actions,
  },
  asks: [
    {
      id: 'alert',
      label:
        '"실패율 5% 이상" 알림을 켰다면: 지난주에 3분 이상 이어져 울렸을 횟수와, 지난주에 한 번도 안 울리려면 몇 분 이상 이어질 때로 정해야 하는지',
      file: 'alert.txt',
      form: '두 줄: `횟수 숫자` · `기준 숫자`',
      answer: () => [`횟수 ${postmortem().rings}`, `기준 ${postmortem().quiet}`],
      run: duck(
        "SELECT count(*) FILTER (WHERE m >= 3) AS rings, max(m) + 1 AS quiet FROM (SELECT count(*) AS m FROM (SELECT ts - row_number() OVER (ORDER BY ts) * INTERVAL 1 MINUTE AS g FROM 'last-week.csv' WHERE errors * 100.0 / total >= 5) GROUP BY g)",
      ),
      how: '`last-week.csv` 에서 5% 이상인 분만 남기고, 이어진 분끼리 묶어요: 시각에서 순번만큼의 분을 빼면 이어진 분은 같은 값이 돼요. 그 묶음의 길이를 세요.',
      trap: '날이 바뀌면 이어진 게 아니에요. 기준은 가장 길게 이어진 것보다 1분 길어야 안 울려요.',
      title: '알림을 켜기 전에 지난주로 돌려 보기',
      text: '3분으로 켜면 평소에도 울려서 아무도 안 보게 돼요. 이번 장애는 23분이니 더 길게 잡아도 잡혀요.',
    },
    {
      id: 'again',
      label:
        '지난 회고의 액션 가운데, 아직 안 끝났고 (done 없음) 기한 (due) 이 지난 뒤 같은 원인 (cause) 의 장애가 또 난 것 모두',
      file: 'again.txt',
      form: '한 줄에 액션 id 하나',
      answer: () => postmortem().again,
      run: duck(
        "SELECT DISTINCT a.id FROM 'past-actions.csv' a JOIN 'past-incidents.csv' p ON p.cause = a.cause AND p.date > a.due WHERE a.done IS NULL ORDER BY 1",
      ),
      how: '`past-actions.csv` 의 안 끝난 액션과 `past-incidents.csv` 를 원인으로 붙이고, 기한보다 뒤에 난 장애만 남겨요.',
      trap: '액션이 나오게 만든 첫 장애 (기한보다 앞) 는 "또 난 것" 이 아니에요. 늦게라도 끝난 액션도 빼요.',
      title: '안 지킨 약속',
      text: '적어 두고 안 한 액션이 같은 장애를 다시 불렀어요. 그래서 담당과 기한이 있어야 해요.',
    },
  ],
  doc: {
    file: '~/postmortem/POSTMORTEM.md',
    label: '지난주에 헛울림이 없는 알림 기준 (alert.txt 의 기준, 분)',
    says: () => [`${postmortem().quiet}분`],
    line: () => `- 실패율 5% 이상이 ${postmortem().quiet}분 이어지면 알림 (오태식, 2026-03-31)`,
  },
}

// ── OKR ────────────────────────────────────────────────────────────────────────────────────

const METRICS = [
  ['p95_ms', P95],
  ['errors_per_10k', ERR],
  ['delay_min', DELAY],
] as const
const diff = (xs: readonly number[]) => xs.slice(1).map((x, i) => x - xs[i]!)
const corr = (a: readonly number[], b: readonly number[]) => {
  const [ma, mb] = [total([...a]) / a.length, total([...b]) / b.length]
  const cov = total(a.map((x, i) => (x - ma) * (b[i]! - mb)))
  return cov / Math.sqrt(total(a.map((x) => (x - ma) ** 2)) * total(b.map((x) => (x - mb) ** 2)))
}
const okr = perGame((n) => {
  const key = [2, 1, 2, 1][n]!
  const others = [0, 1, 2].filter((i) => i !== key)
  for (let seed = 701 + n * 1000; ; seed++) {
    const d = dice(seed)
    const step = [0.1, 14, 9][key]!
    let v = d.int(40, 60)
    const asked = [v]
    // Everything went up this quarter; only one metric's own weekly steps are followed by the letters.
    for (const s of diff(METRICS[key]![1])) asked.push((v += Math.round(s * step + d.int(-2, 2) + 2)))
    const weekly = METRICS.map((m) => corr(diff(asked), diff(m[1])))
    const level = METRICS.map((m) => corr(asked, m[1]))
    if (weekly[key]! < 0.8 || others.some((i) => weekly[i]! > 0.6) || !others.some((i) => level[i]! > 0.95)) continue
    return {
      inquiries: table(
        'week,inquiries',
        asked.map((a, i) => [i + 1, a]),
      ),
      driver: `${METRICS[key]![0]} ${weekly[key]!.toFixed(2)}`,
    }
  }
})
const p95At = (week: number) => {
  const weeks = P95.map((_, i) => i + 1)
  const [mx, my] = [total(weeks) / weeks.length, total(P95) / P95.length]
  const slope = total(weeks.map((w, i) => (w - mx) * (P95[i]! - my))) / total(weeks.map((w) => (w - mx) ** 2))
  return Math.round(my + slope * (week - mx))
}

export const okrPack: Pack = {
  dir: '~/okr',
  files: { 'inquiries.csv': () => okr().inquiries },
  asks: [
    {
      id: 'driver',
      label:
        '"버스 시간이 틀려요" 문의와 가장 같이 움직이는 지표: 셋 다 분기 내내 올랐으니, 지난주보다 변한 만큼끼리의 상관계수로 (소수 둘째 자리)',
      file: 'driver.txt',
      form: '`metrics.csv 의 열이름 상관계수`',
      answer: () => [okr().driver],
      run: duck(
        "WITH d AS (SELECT inquiries - lag(inquiries) OVER w AS i, p95_ms - lag(p95_ms) OVER w AS p, errors_per_10k - lag(errors_per_10k) OVER w AS e, delay_min - lag(delay_min) OVER w AS m FROM 'metrics.csv' JOIN 'inquiries.csv' USING (week) WINDOW w AS (ORDER BY week)) SELECT round(corr(i, p), 2) AS p95_ms, round(corr(i, e), 2) AS errors_per_10k, round(corr(i, m), 2) AS delay_min FROM d",
      ),
      how: '`metrics.csv` 와 `inquiries.csv` 를 주로 붙이고, 줄마다 지난주 값을 빼요 (`lag(…) OVER (ORDER BY week)`). 그 차이끼리 `corr(…, …)`.',
      trap: '값을 그대로 넣으면 함께 오르기만 해도 상관계수가 1 에 가까워요. 지난주와의 차이로 봐요.',
      title: '무엇이 문의를 부르나',
      text: '같은 분기에 다 같이 나빠지면 무엇이든 원인처럼 보여요. 변한 만큼끼리 보면 갈려요.',
    },
    {
      id: 'forecast',
      label: '아무것도 안 하면: 13주의 추세 직선 (최소제곱) 으로 본 다음 분기 마지막 주 (26주) 의 p95 (ms, 정수)',
      file: 'forecast.txt',
      form: '숫자 하나',
      answer: () => [String(p95At(26))],
      run: duck("SELECT round(regr_intercept(p95_ms, week) + regr_slope(p95_ms, week) * 26) AS p95 FROM 'metrics.csv'"),
      how: '`metrics.csv` 의 주와 p95 로 직선을 그어요. DuckDB 에는 기울기 `regr_slope(y, x)` 와 절편 `regr_intercept(y, x)` 가 있어요.',
      trap: '함수에 넣는 순서는 (세로 값, 가로 값) 이에요. 26주까지의 직선 위 값을 정수로 적어요.',
      title: '그대로 두면',
      text: '목표만 적으면 왜 지금인지 안 보여요. 그대로 뒀을 때의 숫자가 옆에 있어야 해요.',
    },
  ],
  doc: {
    file: '~/okr/OKR.md',
    label: '아무것도 안 했을 때 26주의 p95 (forecast.txt)',
    says: () => [p95At(26)],
    line: () => `- 참고: 지금 추세 그대로면 다음 분기 끝 p95 는 ${p95At(26)}ms 예요.`,
  },
}

// ── 평가 ───────────────────────────────────────────────────────────────────────────────────

const appraisal = perGame((n) => {
  const d = dice(809 + n)
  const team = ['박지훈', '이서준', '최유나', '김하늘']
  const comments: [string, string, string, string, number, string][] = []
  let bugs = 0
  range(46).forEach((i) => {
    const reviewer = i % 3 === 0 ? '이서준' : d.one(team)
    const author = d.rnd() < 0.15 ? reviewer : d.one(team.filter((t) => t !== reviewer))
    const kind = d.one(['bug', 'bug', 'nit', 'question'])
    const fixed = d.rnd() < 0.7 ? 'yes' : 'no'
    const row: (typeof comments)[number] = [`PR-${200 + i}`, author, reviewer, kind, d.int(3, 180), fixed]
    comments.push(row)
    const counts = reviewer === '이서준' && author !== reviewer && kind === 'bug' && fixed === 'yes'
    if (counts) bugs++
    // Asked about the same line once more before it was fixed.
    if (counts ? bugs % 2 : d.rnd() < 0.1) comments.push([...row])
  })

  const rest = team.filter((t) => t !== '이서준').concat('오태식')
  const rate = [100, 75, 60, 50].map((r, i) => [rest[(i + n) % 4]!, r] as const)
  const tasks: [string, string, string, string][] = []
  let id = 0
  for (const [name, r] of rate) {
    const all = r === 75 ? 8 : r === 60 ? 10 : r === 50 ? 6 : 5
    range(all).forEach((i) => {
      const due = dayAfter('2026-01-08', d.int(0, 70))
      tasks.push([`K-${pad(++id)}`, name, due, dayAfter(due, i < (all * r) / 100 ? -d.int(0, 3) : d.int(1, 6))])
    })
    tasks.push([`K-${pad(++id)}`, name, '2026-03-30', ''])
  }
  const own = LOG_ROWS.filter((r) => r[4] && r[5])
  const mine = (100 * own.filter((r) => r[5] <= r[4]).length) / own.length
  return {
    comments: table('pr,author,reviewer,kind,line,fixed', comments),
    tasks: table('id,name,due,done', d.mix(tasks)),
    bugs,
    place: `${mine.toFixed(1)} ${rate.filter((r) => r[1] > mine).length + 1}`,
  }
})

export const appraisalPack: Pack = {
  dir: '~/appraisal',
  files: { 'review-comments.csv': () => appraisal().comments, 'team-tasks.csv': () => appraisal().tasks },
  asks: [
    {
      id: 'bugs',
      label:
        '이서준이 다른 사람의 PR 에서 찾아 실제로 고쳐진 버그 수 (kind=bug, fixed=yes, 같은 PR 의 같은 줄은 한 번만)',
      file: 'bugs.txt',
      form: '숫자 하나',
      answer: () => [String(appraisal().bugs)],
      run: duck(
        "SELECT count(DISTINCT (pr, line)) AS bugs FROM 'review-comments.csv' WHERE reviewer = '이서준' AND author <> reviewer AND kind = 'bug' AND fixed = 'yes'",
      ),
      how: '`review-comments.csv` 에는 자기 PR 에 단 말과, 같은 줄에 두 번 단 말이 섞여 있어요. 조건으로 거른 뒤 PR 과 줄의 짝을 서로 다르게 세요.',
      trap: '자기 PR 에 단 말은 빼고, 같은 PR 의 같은 줄은 한 번만 세요.',
      title: '기록에 안 보이는 일',
      text: '업무 기록에는 자기 PR 만 남아요. 남의 코드에서 막은 버그는 찾아야 보여요.',
    },
    {
      id: 'ontime',
      label:
        '이서준이 기한을 지킨 비율 (worklog.csv, %, 소수 한 자리) 과 팀 다섯 명 가운데 몇 번째인지 (나머지는 team-tasks.csv, 기한과 끝낸 날이 다 있는 일만)',
      file: 'ontime.txt',
      form: '`비율 순위`',
      answer: () => [appraisal().place],
      run: duck(
        "WITH t AS (SELECT name, due, done FROM 'team-tasks.csv' UNION ALL SELECT '이서준', due, done FROM 'worklog.csv') SELECT name, round(100.0 * count(*) FILTER (WHERE done <= due) / count(*), 1) AS pct, rank() OVER (ORDER BY 1.0 * count(*) FILTER (WHERE done <= due) / count(*) DESC) AS place FROM t WHERE due IS NOT NULL AND done IS NOT NULL GROUP BY name ORDER BY place",
      ),
      how: '`team-tasks.csv` 와 `worklog.csv` 를 같은 모양으로 이어 붙이고 (`UNION ALL`), 사람마다 기한 안에 끝낸 비율을 내서 줄 세워요 (`rank() OVER`).',
      trap: '아직 안 끝난 일과 기한이 없는 일은 위아래 모두에서 빼요.',
      title: '팀 안에서 보기',
      text: '늦은 일 하나만 보면 커 보여요. 같은 잣대로 팀을 함께 봐야 등급이 공정해요.',
    },
  ],
  doc: {
    file: '~/appraisal/APPRAISAL.md',
    label: '남의 PR 에서 막은 버그 수 (bugs.txt)',
    says: () => [appraisal().bugs],
    line: () => `- 참고: 동료 PR 에서 찾아 고쳐진 버그 ${appraisal().bugs}개`,
  },
}

// ── 온보딩 ─────────────────────────────────────────────────────────────────────────────────

const onboarding = perGame((n) => {
  const d = dice(907 + n)
  const names = ['N-01', 'N-02', 'N-03', 'N-04', 'N-05', 'N-06', 'N-07', 'N-08', 'N-09', 'N-10']
  const mentored = new Set(d.mix(names).slice(0, 5))
  const good = d.mix([2, 3, 4, 5, 9].map((x) => x + (n % 3)))
  const bad = d.mix([8, 11, 13, 16, 30].map((x) => x + n))
  const hires = names.map(
    (name, i) => [name, dayAfter('2025-03-03', i * 28), mentored.has(name) ? 'yes' : 'no'] as const,
  )
  const prs: [string, string, string, string][] = []
  const log: [string, string, string][] = []
  const wide = d.mix(['git-push', 'grafana-view', 'airflow-view', 'jira']).slice(0, 3)
  const need = ['db-read', ...wide].sort()
  let id = 500
  hires.forEach(([name, joined, m], i) => {
    const first = (m === 'yes' ? good : bad).pop()!
    if (first > 3) prs.push([`PR-${++id}`, name, 'closed', dayAfter(joined, first - 2)])
    prs.push([`PR-${++id}`, name, 'merged', dayAfter(joined, first)])
    range(d.int(1, 3)).forEach((k) => prs.push([`PR-${++id}`, name, 'merged', dayAfter(joined, first + 3 + k * 4)]))
    need.forEach((p, k) => {
      if ((i + k) % 4) range(d.int(1, 4)).forEach(() => log.push([name, p, dayAfter(joined, d.int(0, 29))]))
    })
    // Asked for on the first day, first used months later; and one person's odd job.
    if (i % 2) log.push([name, 'db-write', dayAfter(joined, d.int(45, 120))])
    if (i % 3 === 0) log.push([name, 'k8s-admin', dayAfter(joined, d.int(40, 90))])
    if (i === n) range(3).forEach(() => log.push([name, 'billing-view', dayAfter(joined, d.int(3, 20))]))
  })
  const firstOf = (yes: string) =>
    median(
      hires
        .filter((h) => h[2] === yes)
        .map((h) => {
          const at = prs.filter((p) => p[1] === h[0] && p[2] === 'merged').map((p) => p[3])
          return Math.round((secs(`${at.sort()[0]} 00:00:00`) - secs(`${h[1]} 00:00:00`)) / 86_400)
        }),
    )
  return {
    hires: table(
      'name,joined,mentor',
      hires.map((h) => [...h]),
    ),
    prs: table('pr,name,state,closed_on', prs),
    log: table('name,permission,used_on', d.mix(log)),
    need,
    withMentor: firstOf('yes'),
    without: firstOf('no'),
  }
})

export const onboardingPack: Pack = {
  dir: '~/onboarding',
  files: {
    'hires.csv': () => onboarding().hires,
    'first-prs.csv': () => onboarding().prs,
    'permission-log.csv': () => onboarding().log,
  },
  asks: [
    {
      id: 'perms',
      label: '첫날 줄 권한: 지난 신입들이 입사하고 30일이 되기 전에 실제로 쓴 권한 가운데, 두 명 이상이 쓴 것 모두',
      file: 'perms.txt',
      form: '한 줄에 권한 하나',
      answer: () => onboarding().need,
      run: duck(
        "SELECT l.permission FROM 'permission-log.csv' l JOIN 'hires.csv' h USING (name) WHERE l.used_on < h.joined + 30 GROUP BY 1 HAVING count(DISTINCT l.name) >= 2 ORDER BY 1",
      ),
      how: '`permission-log.csv` 와 `hires.csv` 를 이름으로 붙여 사람마다 다른 입사일에서 30일을 재요. 쓴 횟수가 아니라 사람 수로 걸러요 (`HAVING count(DISTINCT …)`).',
      trap: '한 사람이 여러 번 쓴 권한은 한 명이에요. 30일이 지나서야 처음 쓴 권한도 빼요.',
      title: '정말 필요한 권한',
      text: 'db-write 는 아무도 첫 달에 안 썼어요. "귀찮으니 한 번에" 의 답이에요.',
    },
    {
      id: 'mentor',
      label:
        '입사일부터 첫 PR 이 머지될 때까지 걸린 날의 중앙값: 멘토가 있던 신입과 없던 신입 (닫히기만 한 PR 은 빼고)',
      file: 'mentor.txt',
      form: '두 줄: `있음 숫자` · `없음 숫자`',
      answer: () => [`있음 ${onboarding().withMentor}`, `없음 ${onboarding().without}`],
      run: duck(
        "SELECT mentor, median(days) AS days FROM (SELECT h.name, h.mentor, date_diff('day', h.joined, min(p.closed_on)) AS days FROM 'hires.csv' h JOIN 'first-prs.csv' p ON p.name = h.name AND p.state = 'merged' GROUP BY h.name, h.mentor, h.joined) GROUP BY mentor",
      ),
      how: '`first-prs.csv` 에서 사람마다 가장 먼저 머지된 날을 찾아 `hires.csv` 의 입사일을 빼고, 멘토가 있고 없고로 나눠 `median(…)` 을 내요.',
      trap: 'state 가 merged 인 것만, 사람마다 첫 번째 하나만 써요. 평균이 아니라 중앙값이에요.',
      title: '멘토가 바꾸는 것',
      text: '중앙값으로 보면 멘토가 있는 쪽이 훨씬 빨라요. 한두 명의 긴 날은 평균을 끌고 가요.',
    },
  ],
  doc: {
    file: '~/onboarding/ONBOARDING.md',
    label: '멘토가 있을 때와 없을 때 첫 머지까지 걸린 날 (mentor.txt 의 두 숫자)',
    says: () => [onboarding().withMentor, onboarding().without],
    line: () =>
      `- 참고: 첫 머지까지 멘토가 있으면 ${onboarding().withMentor}일, 없으면 ${onboarding().without}일 걸렸어요 (중앙값).`,
  },
}

// ── 기술 부채 ──────────────────────────────────────────────────────────────────────────────

const CLAIMED: [string, number][] = [
  ['TD-1', 24],
  ['TD-2', 30],
  ['TD-3', 40],
  ['TD-4', 6],
  ['TD-5', 2],
  ['TD-6', 10],
]
const debt = perGame((n) => {
  const d = dice(1009 + n)
  const real = [11, 8, 13, 10][n]!
  const log: [string, string, string, number][] = []
  for (const [id, claimed] of CLAIMED) {
    let left = (id === 'TD-2' ? real : claimed + d.one([0, 1, -1])) * 3 * 60
    while (left > 0) {
      const minutes = Math.min(left, d.int(3, 24) * 5)
      log.push([dayAfter('2026-09-01', d.int(0, 90)), d.one(['박지훈', '이서준', '최유나', '김하늘']), id, minutes])
      left -= minutes
    }
  }
  // Written down for debts that are already paid.
  range(12).forEach(() => log.push([dayAfter('2026-09-01', d.int(0, 90)), '박지훈', 'TD-0', d.int(3, 20) * 5]))
  return {
    log: table(
      'date,who,debt,minutes',
      log.sort((a, b) => a[0].localeCompare(b[0])),
    ),
    real,
    payback: ((40 * 8) / real).toFixed(1),
  }
})

export const debtPack: Pack = {
  dir: '~/tech-debt',
  files: { 'time-log.csv': () => debt().log },
  asks: [
    {
      id: 'claimed',
      label:
        '적어 온 한 달 손실 시간 (debt.csv) 과 실제 기록 (time-log.csv, 석 달) 의 한 달 평균이 가장 크게 다른 부채와, 실제 한 달 시간 (정수)',
      file: 'claimed.txt',
      form: '`id 시간`',
      answer: () => [`TD-2 ${debt().real}`],
      run: duck(
        "SELECT d.id, d.hours_per_month AS claimed, round(sum(t.minutes) / 60.0 / 3) AS actual FROM 'debt.csv' d JOIN 'time-log.csv' t ON t.debt = d.id GROUP BY d.id, d.hours_per_month ORDER BY abs(d.hours_per_month - sum(t.minutes) / 60.0 / 3) DESC",
      ),
      how: '`time-log.csv` 는 분 단위이고 석 달 치예요. 부채마다 더해서 한 달 시간으로 바꾼 뒤 `debt.csv` 의 숫자와 비교해요.',
      trap: '분을 시간으로, 석 달을 한 달로 바꿨는지 봐요.',
      title: '적어 온 숫자 확인하기',
      text: '밀고 싶은 일일수록 숫자가 커지기 쉬워요. 기록은 다르게 말하고 있어요.',
    },
    {
      id: 'payback',
      label:
        '그 부채를 갚으면 몇 달 뒤에 본전인지: 고치는 데 드는 시간 (하루 8시간) ÷ 실제 한 달 손실 시간 (소수 한 자리)',
      file: 'payback.txt',
      form: '숫자 하나',
      answer: () => [debt().payback],
      run: duck(
        "SELECT round(max(d.fix_days) * 8 / (sum(t.minutes) / 60.0 / 3), 1) AS months FROM 'debt.csv' d JOIN 'time-log.csv' t ON t.debt = d.id WHERE d.id = 'TD-2'",
      ),
      how: '고치는 날은 `debt.csv` 에 있어요. 붙인 줄마다 같은 날 수가 되풀이되니 더하지 말고 한 번만 써요.',
      trap: '적어 온 시간이 아니라 실제 기록의 시간으로 나눠요. 하루는 8시간이에요.',
      title: '본전은 언제',
      text: '두 해가 넘어야 본전이에요. "지금은 아니다" 를 느낌이 아니라 달 수로 말할 수 있어요.',
    },
  ],
  doc: {
    file: '~/tech-debt/PROPOSAL.md',
    label: '큰 재작성이 본전이 되는 달 수 (payback.txt)',
    says: () => [debt().payback],
    line: () => `- 참고: 전면 재작성은 실제 기록으로 보면 본전까지 ${debt().payback}달이 걸려요.`,
  },
}

// ── 실시간 대시보드 ────────────────────────────────────────────────────────────────────────

const realtime = perGame((n) => {
  const d = dice(1103 + n)
  const start = 8 * 3600
  const long = [37, 46, 29, 41][n]!
  const from = d.int(200, 330)
  const bursts = [
    [from, long],
    [from - 60, 21],
    [from + 90, 26],
    [40, 12],
  ] as const
  const seconds = range(480).map((s) => {
    const high = bursts.some(([a, len]) => s >= a && s < a + len)
    return [stamp('2026-12-01', start + s).slice(11), high ? d.int(5010, 5390) : d.int(2600, 4980)] as [string, number]
  })
  seconds[from + 9]![1] = 5400
  // A single quiet second cuts a longer stretch in two.
  seconds[from + long]![1] = 4300
  range(9).forEach((i) => (seconds[from + long + 1 + i]![1] = d.int(5010, 5300)))

  const events: [string, string, string][] = []
  const total_ = 240
  let missed = 0
  const share = [0.42, 0.51, 0.47, 0.38][n]!
  range(total_).forEach((i) => {
    const at = 7 * 3600 + d.int(0, 7200)
    const batch = Math.ceil(at / 300) * 300
    const late = d.rnd() < share
    const bus = late ? d.int(at + 1, Math.max(at + 1, batch - 1)) : batch + d.int(1, 600)
    if (bus < batch) missed++
    events.push([`E-${pad(i + 1, 3)}`, stamp('2026-12-01', at), stamp('2026-12-01', bus)])
  })
  // What a consumer of 5,000 a second is behind by, second after second.
  let behind = 0
  let backlog = 0
  for (const [, count] of seconds) {
    behind = Math.max(0, behind + count - 5000)
    backlog = Math.max(backlog, behind)
  }
  return {
    backlog: `${backlog}`,
    seconds: table('ts,events', seconds),
    events: table('event,occurred,bus_leaves', events),
    burst: `${seconds[from]![0]} ${long}`,
    missed: ((100 * missed) / total_).toFixed(1),
  }
})

export const realtimePack: Pack = {
  dir: '~/realtime-adr',
  files: { 'load-test.csv': () => realtime().seconds, 'alerts-sample.csv': () => realtime().events },
  asks: [
    {
      id: 'burst',
      label: '부하 기록에서 초당 5,000건을 넘는 시간이 가장 길게 이어진 구간: 시작 시각과 몇 초였는지',
      file: 'burst.txt',
      form: '`시:분:초 초수`',
      answer: () => [realtime().burst],
      run: duck(
        "SELECT min(ts) AS from_ts, count(*) AS secs FROM (SELECT ts, ts - row_number() OVER (ORDER BY ts) * INTERVAL 1 SECOND AS g FROM 'load-test.csv' WHERE events > 5000) GROUP BY g ORDER BY secs DESC LIMIT 3",
      ),
      how: '`load-test.csv` 는 1초에 한 줄이에요. 5,000 을 넘는 초만 남기고, 시각에서 순번만큼의 초를 빼서 이어진 초끼리 묶어요.',
      trap: '1초라도 5,000 이하로 내려가면 거기서 끊겨요.',
      title: '최대가 얼마나 이어지나',
      text: '한순간 튀는 게 아니라 수십 초 이어져요. 평균에 맞춰 컨슈머를 두면 그동안 계속 밀려요.',
    },
    {
      id: 'backlog',
      label: '컨슈머가 초당 5,000건씩 처리한다면, 가장 많이 밀렸을 때 몇 건이 쌓이는지',
      file: 'backlog.txt',
      form: '숫자 하나',
      answer: () => [realtime().backlog],
      run: duck(
        "WITH a AS (SELECT ts, sum(events - 5000) OVER (ORDER BY ts) AS s FROM 'load-test.csv'), b AS (SELECT s - least(0, min(s) OVER (ORDER BY ts)) AS behind FROM a) SELECT max(behind) AS backlog FROM b",
      ),
      how: '초마다 `events - 5000` 만큼 늘거나 줄어요. 처음부터 더한 값 (누적 합) 에서, 그때까지의 가장 작은 값을 빼면 그 순간 밀린 건수예요.',
      trap: '밀린 건수는 0 아래로 내려가지 않아요. 한가할 때 미리 처리해 둘 수는 없으니까요.',
      title: '얼마나 쌓이나',
      text: '컨슈머 랙이 이만큼까지 올라갔다가 한가해지면 줄어요. 이 숫자를 처리 속도로 나누면 알림이 몇 초 늦는지 나와요.',
    },
    {
      id: 'missed',
      label:
        '알림을 5분 배치로 보냈다면: 다음 정각 5분 (08:00, 08:05 …) 에야 나가서, 이미 버스가 떠난 (bus_leaves 가 더 이른) 알림의 비율 (%, 소수 한 자리)',
      file: 'missed.txt',
      form: '숫자 하나',
      answer: () => [realtime().missed],
      run: duck(
        "SELECT round(100.0 * count(*) FILTER (WHERE bus_leaves < to_timestamp(ceil(epoch(occurred) / 300) * 300)::TIMESTAMP) / count(*), 1) AS pct FROM 'alerts-sample.csv'",
      ),
      how: '`alerts-sample.csv` 의 발생 시각을 5분 (300초) 단위로 올림해 배치가 나가는 시각을 만들고, 버스가 떠나는 시각과 비교해요 (`ceil(epoch(…) / 300) * 300`).',
      trap: '발생 시각에 5분을 더하는 게 아니라, 다음 정각 5분으로 올려요.',
      title: '배치였다면',
      text: '알림의 절반쯤이 버스가 떠난 뒤에 와요. "10초 안" 이라는 요구가 어디서 왔는지 보여 주는 숫자예요.',
    },
  ],
  doc: {
    file: '~/realtime-adr/ADR-012-realtime.md',
    label: '배치였다면 늦었을 알림의 비율 (missed.txt)',
    says: () => [realtime().missed],
    line: () => `지연 알림을 5분 배치로 돌리는 안은 알림의 ${realtime().missed}% 가 늦어서 다시 보지 않는다.`,
  },
}
