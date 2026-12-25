import { revertSecond } from './hellGit'
import { fileAnswer, fileFix, pad, sqlAnswer, sqlFix } from './types'
import type { Cell, GoldenEvent, RushTemplate, Table } from './types'
import type { Rand } from '../daily/rand'

/**
 * 지옥의 2분: the 골든 타임 of 지옥회사 (game/golden.ts). The same kind of rush, but each problem takes two
 * thoughts instead of one: a sum per key, a condition on a group, the second newest commit. 마도진 calls,
 * and failing costs something.
 */
const PEOPLE = ['강하린', '남도윤', '류세아', '문지호', '배서윤', '송이안', '오하준', '유나경', '임태오', '차은성']
const lines = (rows: (string | number)[][], by = ' ') => rows.map((r) => r.join(by)).join('\n') + '\n'
/** `n` different whole numbers. */
const some = (r: Rand, n: number, lo: number, hi: number) => {
  const out = new Set<number>()
  while (out.size < n) out.add(r.int(lo, hi))
  return [...out]
}

// 1. 새벽 배포: servers falling over after a deploy nobody was told about.
const SERVERS = ['api-1', 'api-2', 'api-3', 'api-4']
function nightLog(r: Rand) {
  const bad = r.pick(SERVERS)
  const at = r.int(12, 20)
  const rows: { time: string; server: string; code: number; ms: number }[] = []
  for (let i = 0; i < 48; i++) {
    const server = SERVERS[i % 4]!
    const hurt = i >= at && (server === bad || r.next() < 0.2)
    rows.push({
      time: `03:${pad(Math.floor(i / 2))}:${pad((i % 2) * 30 + r.int(0, 29))}`,
      server,
      code: hurt ? r.pick([500, 502]) : 200,
      ms: server === bad ? r.int(700, 1500) : r.int(20, 400),
    })
  }
  return { rows, bad, file: { 'night.log': lines(rows.map((x) => [x.time, x.server, x.code, x.ms])) } }
}
const slowTable = (r: Rand, name: string) => {
  const rows: Cell[][] = []
  let id = 1
  for (const [i, s] of r.shuffle(SERVERS).entries())
    for (let k = 0; k < 3 + i; k++) rows.push([id++, s, k < 3 - i ? 200 : r.pick([500, 502]), r.int(30, 900)])
  return { name, columns: 'id int, server text, code int, ms int', rows } satisfies Table
}

const night: RushTemplate[] = [
  fileAnswer({ id: 'hell-night-slow', title: '시간을 다 먹는 서버', part: 'find', level: 3 }, (r) => {
    const log = nightLog(r)
    return {
      text: 'night.log 는 "시각 서버 코드 걸린시간(ms)" 이에요. 걸린 시간을 서버마다 더했을 때 가장 큰 서버는?',
      ask: '서버 이름',
      cmd: "awk '{s[$2]+=$4} END {for (k in s) print k, s[k]}' night.log | sort -k2 -rn | head -1",
      files: log.file,
      answer: log.bad,
    }
  }),
  fileAnswer({ id: 'hell-night-count', title: '진짜 실패만 세기', part: 'find', level: 2 }, (r) => {
    const log = nightLog(r)
    return {
      text: `night.log (시각 서버 코드 ms) 에서 서버가 ${log.bad} 이고 코드가 500 이상인 줄은 몇 개인가요?`,
      ask: '줄 수',
      cmd: `awk '$2=="${log.bad}" && $3>=500' night.log | wc -l`,
      files: log.file,
      answer: log.rows.filter((x) => x.server === log.bad && x.code >= 500).length,
    }
  }),
  sqlAnswer(
    { id: 'hell-night-groups', title: '많이 틀린 서버', part: 'damage', level: 3, chapter: 'sql-group' },
    (r) => {
      const table = slowTable(r, 'rush_hell_hits')
      const by: Record<string, number> = {}
      for (const [, s, code] of table.rows) if (Number(code) >= 500) by[String(s)] = (by[String(s)] ?? 0) + 1
      return {
        text: '코드가 500 이상인 줄이 3개 이상인 서버는 몇 대인가요?',
        ask: '대수',
        table,
        sql: 'SELECT count(*) FROM (SELECT server FROM rush_hell_hits WHERE code >= 500 GROUP BY server HAVING count(*) >= 3) x',
        answer: Object.values(by).filter((n) => n >= 3).length,
      }
    },
  ),
  sqlAnswer({ id: 'hell-night-lost', title: '놓친 매출', part: 'damage', level: 2, chapter: 'sql-group' }, (r) => {
    const rows: Cell[][] = Array.from({ length: 14 }, (_, i) => [
      i + 1,
      i === 3 ? null : i % 3 ? 'done' : 'failed',
      r.int(5, 90) * 1000,
      i % 2 ? 'app' : 'web',
    ])
    return {
      text: "app 에서 들어온 주문 중 status 가 'done' 이 **아닌** 것의 amount 합은? 아직 비어 있는 (NULL) 것도 놓친 거예요.",
      ask: '합계',
      table: { name: 'rush_hell_orders', columns: 'id int, status text, amount int, channel text', rows },
      sql: "SELECT sum(amount) FROM rush_hell_orders WHERE channel = 'app' AND status IS DISTINCT FROM 'done'",
      answer: rows.filter((x) => x[3] === 'app' && x[1] !== 'done').reduce((s, x) => s + Number(x[2]), 0),
    }
  }),
  revertSecond,
  fileFix({ id: 'hell-night-conf', title: '한 구역만 고치기', part: 'act', level: 3 }, (r) => {
    const to = r.pick([20, 30, 40])
    const conf = (n: number) => `[web]\nworkers=2\ntimeout=5\n\n[api]\nworkers=${n}\ntimeout=5\n`
    return {
      text: `app.conf 에서 **[api] 아래의** workers 만 2 에서 ${to} 로 바꿔 주세요. [web] 의 것은 그대로예요.`,
      cmd: `sed -i '/\\[api\\]/,$ s/workers=2/workers=${to}/' app.conf`,
      files: { 'app.conf': conf(2) },
      file: 'app.conf',
      after: conf(to),
    }
  }),
]

// 2. 월급이 두 번: the pay run started twice.
function payRun(r: Rand) {
  const twice = r.shuffle(PEOPLE).slice(0, r.int(2, 5))
  const pay = Object.fromEntries(PEOPLE.map((p) => [p, r.int(21, 48) * 100_000]))
  const list = [...PEOPLE.map((p) => [p, pay[p]!] as const), ...twice.map((p) => [p, pay[p]!] as const)]
  return { twice, pay, list }
}
const payTable = (r: Rand, name: string) => {
  const run = payRun(r)
  const rows: Cell[][] = run.list.map(([p, amount], i) => [i + 1, p, amount])
  return { ...run, table: { name, columns: 'id int, person text, amount int', rows } satisfies Table }
}

const payTwice: RushTemplate[] = [
  fileAnswer({ id: 'hell-pay-people', title: '두 번 받은 사람 수', part: 'find', level: 2 }, (r) => {
    const run = payRun(r)
    return {
      text: 'transfer.csv 는 "이름,금액" 이에요. 이름이 두 번 나오는 사람은 몇 명인가요?',
      ask: '명',
      cmd: "cut -d',' -f1 transfer.csv | sort | uniq -d | wc -l",
      files: {
        'transfer.csv': lines(
          r.shuffle(run.list).map((x) => [...x]),
          ',',
        ),
      },
      answer: run.twice.length,
    }
  }),
  fileAnswer({ id: 'hell-pay-over', title: '한도를 넘긴 이체', part: 'find', level: 2 }, (r) => {
    const run = payRun(r)
    const limit = 3_500_000
    // Someone is always over it.
    const rows = [['한지옥', limit + r.int(1, 9) * 100_000], ...run.list] as [string, number][]
    return {
      text: `transfer.csv (이름,금액) 에서 금액이 ${limit} 보다 **큰** 줄의 금액 합은?`,
      ask: '합계',
      cmd: `awk -F, '$2>${limit} {s+=$2} END {print s}' transfer.csv`,
      files: { 'transfer.csv': lines(rows, ',') },
      answer: rows.filter((x) => x[1] > limit).reduce((s, x) => s + x[1], 0),
    }
  }),
  sqlAnswer({ id: 'hell-pay-extra', title: '돌려받을 돈', part: 'damage', level: 3, chapter: 'sql-group' }, (r) => {
    const { table, twice, pay } = payTable(r, 'rush_hell_pay')
    return {
      text: '같은 사람에게 두 번 나갔어요. 한 번씩만 나갔어야 할 때, 더 나간 금액은 모두 얼마인가요?',
      ask: '금액',
      table,
      sql: 'SELECT sum(amount) - (SELECT sum(a) FROM (SELECT max(amount) a FROM rush_hell_pay GROUP BY person) x) FROM rush_hell_pay',
      answer: twice.reduce((s, p) => s + pay[p]!, 0),
    }
  }),
  sqlAnswer(
    { id: 'hell-pay-most', title: '가장 많이 더 받은 사람', part: 'damage', level: 3, chapter: 'sql-group' },
    (r) => {
      const { list, twice } = payRun(r)
      const amounts = some(r, 12, 20, 60)
      const pay = Object.fromEntries(PEOPLE.map((p, i) => [p, amounts[i]! * 100_000]))
      const rows: Cell[][] = list.map(([p], i) => [i + 1, p, pay[p]!])
      return {
        text: '두 번 받은 사람 중에서 한 번에 받은 금액이 가장 큰 사람은 누구인가요?',
        ask: '이름',
        table: { name: 'rush_hell_twice', columns: 'id int, person text, amount int', rows },
        sql: 'SELECT person FROM rush_hell_twice GROUP BY person HAVING count(*) > 1 ORDER BY max(amount) DESC LIMIT 1',
        answer: [...twice].sort((a, b) => pay[b]! - pay[a]!)[0]!,
      }
    },
  ),
  sqlFix({ id: 'hell-pay-delete', title: '두 번째 것만 지우기', part: 'act', level: 3 }, (r) => {
    const { table } = payTable(r, 'rush_hell_runs')
    const seen = new Set<Cell>()
    return {
      text: '사람마다 id 가 가장 작은 줄만 남기고, 두 번째로 들어간 줄을 지워 주세요.',
      table,
      sql: 'DELETE FROM rush_hell_runs WHERE id NOT IN (SELECT min(id) FROM rush_hell_runs GROUP BY person)',
      after: table.rows.filter((x) => !seen.has(x[1]!) && seen.add(x[1]!)),
    }
  }),
  sqlFix({ id: 'hell-pay-hold', title: '아직 안 나간 것만 멈추기', part: 'act', level: 2 }, (r) => {
    const rows: Cell[][] = Array.from({ length: 9 }, (_, i) => [
      i + 1,
      i === 2 ? 2 : i === 5 ? 1 : r.int(1, 2),
      i === 2 || (i !== 5 && r.next() < 0.5) ? 'wait' : 'sent',
    ])
    return {
      text: "두 번째 실행 (run 이 2) 에서 아직 'wait' 인 줄만 status 를 'hold' 로 바꿔 주세요. 나머지는 그대로예요.",
      table: { name: 'rush_hell_queue', columns: 'id int, run int, status text', rows },
      sql: "UPDATE rush_hell_queue SET status = 'hold' WHERE run = 2 AND status = 'wait'",
      after: rows.map(([id, run, s]) => [id!, run!, run === 2 && s === 'wait' ? 'hold' : s!]),
    }
  }),
]

// 3. 고객 명단: someone is taking the customer list out, page by page.
function takenLog(r: Rand) {
  const [thief, ...others] = some(r, 5, 11, 240).map((n) => `10.6.6.${n}`)
  const rows: { ip: string; user: string; page: number; kb: number }[] = []
  for (let i = 0; i < 44; i++) {
    // Fewer calls than the busiest one, but far more taken away.
    const ip = i % 4 === 0 ? thief! : i % 4 === 1 ? others[0]! : r.pick(others)
    rows.push({
      ip,
      user: `u${r.int(1, 9)}`,
      page: i + 1,
      kb: ip === thief ? r.int(700, 990) : r.int(5, 90),
    })
  }
  return { thief: thief!, rows, file: { 'export.log': lines(rows.map((x) => [x.ip, x.user, x.page, x.kb])) } }
}

const taken: RushTemplate[] = [
  fileAnswer({ id: 'hell-taken-ip', title: '가장 많이 빼 간 곳', part: 'find', level: 3 }, (r) => {
    const log = takenLog(r)
    return {
      text: 'export.log 는 "IP 계정 쪽 KB" 예요. 줄 수가 아니라 **KB 의 합** 이 가장 큰 IP 는?',
      ask: 'IP',
      cmd: "awk '{s[$1]+=$4} END {for (k in s) print k, s[k]}' export.log | sort -k2 -rn | head -1",
      files: log.file,
      answer: log.thief,
    }
  }),
  fileAnswer({ id: 'hell-taken-users', title: '몇 개의 계정으로?', part: 'find', level: 2 }, (r) => {
    const log = takenLog(r)
    return {
      text: `export.log (IP 계정 쪽 KB) 에서 ${log.thief} 가 쓴 계정은 서로 다른 것이 몇 개인가요?`,
      ask: '개수',
      cmd: `awk '$1=="${log.thief}" {print $2}' export.log | sort -u | wc -l`,
      files: log.file,
      answer: new Set(log.rows.filter((x) => x.ip === log.thief).map((x) => x.user)).size,
    }
  }),
  sqlAnswer(
    { id: 'hell-taken-customers', title: '알려야 할 고객 수', part: 'damage', level: 2, chapter: 'sql-group' },
    (r) => {
      const rows: Cell[][] = Array.from({ length: 20 }, (_, i) => [
        i + 1,
        r.int(1, 9),
        i % 3 ? 'export' : 'view',
        i % 5 === 4 ? '회사' : '밖',
      ])
      return {
        text: "회사 '밖' 에서 'export' 된 고객은 몇 명인가요? 같은 고객이 여러 번 나와도 한 명이에요.",
        ask: '명',
        table: { name: 'rush_hell_seen', columns: 'id int, customer_id int, action text, place text', rows },
        sql: "SELECT count(DISTINCT customer_id) FROM rush_hell_seen WHERE action = 'export' AND place = '밖'",
        answer: new Set(rows.filter((x) => x[2] === 'export' && x[3] === '밖').map((x) => x[1])).size,
      }
    },
  ),
  sqlAnswer({ id: 'hell-taken-first', title: '몇 번째부터?', part: 'damage', level: 3 }, (r) => {
    const at = r.int(7, 12)
    const sizes = Array.from({ length: 16 }, (_, i) => (i + 1 < at ? r.int(10, 90) : r.int(300, 900)))
    return {
      text: '바로 앞 줄보다 kb 가 **200 넘게** 뛴 첫 줄의 id 는? (줄은 id 순서예요)',
      ask: 'id',
      table: { name: 'rush_hell_jump', columns: 'id int, kb int', rows: sizes.map((kb, i) => [i + 1, kb]) },
      sql: 'SELECT id FROM (SELECT id, kb - lag(kb) OVER (ORDER BY id) d FROM rush_hell_jump) x WHERE d > 200 ORDER BY id LIMIT 1',
      answer: at,
    }
  }),
  sqlFix(
    { id: 'hell-taken-revoke', title: '쓰인 열쇠만 막기', part: 'act', level: 3, chapter: 'sql-update-from' },
    (r) => {
      const thief = `10.6.6.${r.int(11, 240)}`
      const rows: Cell[][] = Array.from({ length: 9 }, (_, i) => [
        i + 1,
        i % 3 === 1 ? thief : '10.6.6.2',
        i === 1 || i % 2 === 0,
      ])
      return {
        text: `last_ip 가 ${thief} 인 열쇠의 active 를 false 로 바꿔 주세요. 다른 열쇠는 그대로 둬요.`,
        table: { name: 'rush_hell_keys', columns: 'id int, last_ip text, active boolean', rows },
        sql: `UPDATE rush_hell_keys SET active = false WHERE last_ip = '${thief}'`,
        after: rows.map(([id, ip, a]) => [id!, ip!, ip === thief ? false : a!]),
      }
    },
  ),
  fileFix({ id: 'hell-taken-allow', title: '허락 명단에서 빼기', part: 'act', level: 3 }, (r) => {
    const [a, b] = some(r, 2, 3, 9)
    // 10.6.6.5 must go, 10.6.6.50 must stay.
    const all = [`allow 10.6.6.${b}`, `allow 10.6.6.${a}`, `allow 10.6.6.${a}0`, `allow 10.6.1.${a}`, 'deny all']
    return {
      text: `allow.conf 에서 10.6.6.${a} 를 허락하는 줄만 지워 주세요. 10.6.6.${a}0 은 우리 서버라 남아야 해요.`,
      cmd: `sed -i '/6\\.6\\.${a}$/d' allow.conf`,
      files: { 'allow.conf': all.join('\n') + '\n' },
      file: 'allow.conf',
      after: all.filter((l) => l !== `allow 10.6.6.${a}`).join('\n'),
    }
  }),
]

/** In the order they come, over and over. `call`, `saved` and `lost` are the director's words (polite there, and no kinder for it). */
export const hellEvents: GoldenEvent[] = [
  {
    id: 'hell-night',
    title: '새벽에 몰래 나간 배포',
    call: '새벽 3시에 누가 말도 없이 배포했네요. 서버가 쓰러지는 중이에요. 2분 드릴게요. 누가 했는지는 나중에 물을게요.',
    gauge: '살아 있는 서버',
    saved: '2분 안에 되네요? 그럼 다음부턴 늘 2분이면 되겠어요.',
    lost: '서버도 못 지키고 시간도 못 지켰네요. 시말서는 오늘 안에 받을게요.',
    problems: night,
  },
  {
    id: 'hell-pay',
    title: '월급이 두 번 나갔습니다',
    call: '월급이 두 번 나갔대요. 우리 회사가 돈을 더 주다니, 있을 수 없는 일이죠. 2분 안에 되돌려 주세요.',
    gauge: '통장 잔액',
    saved: '한 푼도 안 샜네요. 이 솜씨로 야근 수당도 좀 줄여 볼까요?',
    lost: '새 나간 만큼은 누구 월급에서 빠질까요? 맞혀 보세요.',
    problems: payTwice,
  },
  {
    id: 'hell-taken',
    title: '고객 명단이 새고 있습니다',
    call: '고객 명단이 밖으로 나가고 있어요. 기자가 전화하기 전에 끝내 주세요. 2분이에요.',
    gauge: '남은 고객 명단',
    saved: '막았네요. 고객에게 알리는 건 법대로 하세요. 그건 저도 못 줄여요.',
    lost: '명단이 다 나갔네요. 신고서는 직접 쓰세요. 이름도 본인 이름으로요.',
    problems: taken,
  },
]
