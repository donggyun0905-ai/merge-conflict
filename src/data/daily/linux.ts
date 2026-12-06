import { ANSWER, answerIs, exists, readOr } from './types'
import type { DailyTemplate, Rand } from './types'

const SERVICES = ['pay', 'bus', 'login', 'notice', 'coupon', 'map', 'report', 'search', 'push', 'chat']
const PATHS = ['/api/bus', '/api/login', '/api/stations', '/api/coupons', '/api/me', '/health']
const WORDS = ['cache', 'deploy', 'backup', 'nginx', 'worker', 'cron', 'session', 'metrics', 'billing', 'export']

const pad = (n: number) => String(n).padStart(2, '0')
const time = (r: Rand) => `2026-03-06 ${pad(r.int(9, 17))}:${pad(r.int(0, 59))}:${pad(r.int(0, 59))}`
const ip = (r: Rand) => `10.${r.int(0, 9)}.${r.int(0, 255)}.${r.int(1, 254)}`

/** `n` different IPs. */
function ips(r: Rand, n: number): string[] {
  const out = new Set<string>()
  while (out.size < n) out.add(ip(r))
  return [...out]
}

/** Different counts, highest first. */
function counts(r: Rand, n: number, top: [number, number]): number[] {
  const out = [r.int(top[0], top[1])]
  while (out.length < n) out.push(Math.max(1, out.at(-1)! - r.int(1, 3)))
  return out
}

const errorCount: DailyTemplate = {
  id: 'linux-error-count',
  stack: 'linux',
  level: 1,
  title: '에러 줄 세기',
  dir: 'error-count',
  make(r) {
    const total = r.int(30, 60)
    const errors = r.int(3, 12)
    const levels = r.shuffle([
      ...Array<string>(errors).fill('ERROR'),
      ...Array.from({ length: total - errors }, () => r.pick(['INFO', 'INFO', 'WARN', 'DEBUG'])),
    ])
    const lines = levels.map(
      (lv) => `${time(r)} ${lv.padEnd(5)} ${r.pick(SERVICES)}-api ${r.pick(WORDS)} ${lv === 'ERROR' ? 'failed' : 'ok'}`,
    )
    return {
      text: `app.log 에 ERROR 줄이 몇 개인지 세어 ${ANSWER} 에 숫자만 적어 주세요.`,
      hint: 'grep 의 -c 는 찾은 줄 수를 세요. 결과는 > 로 파일에 저장해요.',
      files: { 'app.log': lines.join('\n') + '\n' },
      check: (c) => answerIs(c, errors),
      solve: [{ sh: `grep -c ERROR app.log > ${ANSWER}` }],
    }
  },
}

const topIp: DailyTemplate = {
  id: 'linux-top-ip',
  stack: 'linux',
  level: 2,
  title: '요청이 제일 많은 IP',
  dir: 'top-ip',
  make(r) {
    const who = ips(r, r.int(4, 6))
    const n = counts(r, who.length, [10, 16])
    const lines = r.shuffle(
      who.flatMap((addr, i) =>
        Array.from({ length: n[i]! }, () => `${addr} - - "GET ${r.pick(PATHS)} HTTP/1.1" 200 ${r.int(200, 9000)}`),
      ),
    )
    return {
      text: `access.log 에서 요청을 가장 많이 보낸 IP 를 찾아 ${ANSWER} 에 적어 주세요.`,
      hint: '첫 열(IP)만 잘라 cut, 정렬해 sort, 같은 줄을 세어 uniq -c, 많은 순으로 sort -rn. 맨 위 한 줄의 IP 만 남기려면 awk.',
      files: { 'access.log': lines.join('\n') + '\n' },
      check: (c) => answerIs(c, who[0]!),
      solve: [{ sh: `cut -d' ' -f1 access.log | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > ${ANSWER}` }],
    }
  },
}

const cleanBak: DailyTemplate = {
  id: 'linux-clean-bak',
  stack: 'linux',
  level: 1,
  title: '백업 파일 정리',
  dir: 'clean-bak',
  make(r) {
    const names = r.sample(WORDS, 7)
    const bak = names.slice(0, r.int(3, 5))
    const keep = names.slice(bak.length)
    const files: Record<string, string> = {}
    for (const b of bak) files[`${b}.conf.bak`] = `# ${b} 옛 설정\n`
    for (const k of keep) files[`${k}.conf`] = `# ${k} 설정\nenabled=true\n`
    files['notes.txt'] = '.bak 은 지난 배포 때 남은 복사본이에요.\n'
    return {
      text: `폴더의 .bak 파일 ${bak.length}개를 모두 지우고, 나머지 파일은 남겨 주세요.`,
      hint: 'rm 에 *.bak 처럼 패턴을 쓰면 한 번에 지워요. 지우기 전에 ls *.bak 으로 먼저 확인해요.',
      files,
      async check(c) {
        for (const b of bak) if (await exists(c, `${b}.conf.bak`)) return false
        for (const k of keep) if (!(await exists(c, `${k}.conf`))) return false
        return exists(c, 'notes.txt')
      },
      solve: [{ sh: 'rm *.bak' }],
    }
  },
}

const archiveLogs: DailyTemplate = {
  id: 'linux-archive-logs',
  stack: 'linux',
  level: 1,
  title: '로그를 archive 폴더로',
  dir: 'archive-logs',
  make(r) {
    const logs = r.sample(SERVICES, r.int(3, 5)).map((s) => `${s}-0${r.int(1, 6)}.log`)
    const files: Record<string, string> = { 'README.md': '# 로그 폴더\n', 'app.conf': 'level=info\n' }
    for (const l of logs) files[l] = `${time(r)} INFO started\n`
    return {
      text: `archive 폴더를 만들고 .log 파일 ${logs.length}개를 모두 그 안으로 옮겨 주세요. 다른 파일은 그대로 둬요.`,
      hint: 'mkdir -p 로 폴더를 만들고, mv *.log 폴더/ 로 한 번에 옮겨요.',
      files,
      async check(c) {
        for (const l of logs) if ((await exists(c, l)) || !(await exists(c, `archive/${l}`))) return false
        return (await exists(c, 'README.md')) && (await exists(c, 'app.conf'))
      },
      solve: [{ sh: 'mkdir -p archive' }, { sh: 'mv *.log archive/' }],
    }
  },
}

const configPort: DailyTemplate = {
  id: 'linux-config-port',
  stack: 'linux',
  level: 1,
  title: '설정 파일 포트 바꾸기',
  dir: 'config-port',
  make(r) {
    const svc = r.pick(SERVICES)
    const from = r.pick([8080, 8000, 3000, 5000, 9000])
    const to = from + r.int(1, 9) * 10 + 1
    const conf = `# ${svc}-api 서버 설정\nname=${svc}-api\nhost=0.0.0.0\nport=${from}\nworkers=${r.int(2, 8)}\nlog=/var/log/${svc}.log\n`
    const want = conf.replace(`port=${from}`, `port=${to}`)
    return {
      text: `app.conf 의 port 를 ${from} 에서 ${to} 로 바꿔 주세요. 다른 줄은 그대로예요.`,
      hint: "sed -i 's/찾을것/바꿀것/' 파일 로 파일을 바로 고쳐요. code 로 열어 고쳐도 돼요.",
      files: { 'app.conf': conf },
      check: async (c) => (await readOr(c, 'app.conf')) === want,
      solve: [{ sh: `sed -i 's/port=${from}/port=${to}/' app.conf` }],
    }
  },
}

const sumBytes: DailyTemplate = {
  id: 'linux-sum-bytes',
  stack: 'linux',
  level: 3,
  title: '500 에러가 보낸 바이트 합',
  dir: 'sum-bytes',
  make(r) {
    const rows = Array.from({ length: r.int(25, 40) }, () => ({
      status: r.pick([200, 200, 200, 404, 500]),
      bytes: r.int(100, 5000),
    }))
    if (!rows.some((x) => x.status === 500)) rows[0]!.status = 500
    const sum = rows.filter((x) => x.status === 500).reduce((a, x) => a + x.bytes, 0)
    const lines = rows.map((x) => `${ip(r)} GET ${r.pick(PATHS)} ${x.status} ${x.bytes}`)
    return {
      text: `access.log 의 열은 IP · 메서드 · 경로 · 상태 코드 · 바이트예요. 상태가 500 인 줄의 바이트를 모두 더해 ${ANSWER} 에 적어 주세요.`,
      hint: "awk 는 조건과 합계를 같이 써요: awk '$4==500 {s+=$5} END {print s}' 처럼.",
      files: { 'access.log': lines.join('\n') + '\n' },
      check: (c) => answerIs(c, sum),
      solve: [{ sh: `awk '$4==500 {s+=$5} END {print s}' access.log > ${ANSWER}` }],
    }
  },
}

const findFile: DailyTemplate = {
  id: 'linux-find-file',
  stack: 'linux',
  level: 2,
  title: '디버그 모드가 켜진 서비스',
  dir: 'find-debug',
  make(r) {
    const svcs = r.sample(SERVICES, r.int(5, 7))
    const on = r.pick(svcs)
    const files: Record<string, string> = {}
    for (const s of svcs)
      files[`services/${s}/config.yml`] =
        `service: ${s}\nreplicas: ${r.int(1, 4)}\ndebug: ${s === on}\ntimeout: ${r.int(2, 9)}s\n`
    return {
      text: `services 아래 설정 중 "debug: true" 인 파일이 하나 있어요. 그 파일 경로(services/…/config.yml)를 ${ANSWER} 에 적어 주세요.`,
      hint: 'grep -r 은 폴더 전체를 뒤지고, -l 을 붙이면 파일 이름만 보여 줘요.',
      files,
      async check(c) {
        const text = (await readOr(c, ANSWER))?.trim().replace(/^\.\//, '')
        return text === `services/${on}/config.yml`
      },
      solve: [{ sh: `grep -rl "debug: true" services > ${ANSWER}` }],
    }
  },
}

const uniqueUsers: DailyTemplate = {
  id: 'linux-unique-users',
  stack: 'linux',
  level: 2,
  title: '오늘 접속한 사람 수',
  dir: 'unique-users',
  make(r) {
    const users = Array.from({ length: r.int(6, 14) }, (_, i) => `u${1000 + i * r.int(3, 7)}`)
    const rows = r.shuffle([...users, ...Array.from({ length: r.int(15, 30) }, () => r.pick(users))])
    const lines = rows.map((u) => `${time(r)},${u},${r.pick(['open', 'search', 'pay', 'close'])}`)
    return {
      text: `events.csv 의 열은 시각,사용자,행동 이에요. 서로 다른 사용자가 몇 명인지 ${ANSWER} 에 적어 주세요.`,
      hint: 'cut -d, -f2 로 사용자 열만, sort -u 로 겹친 줄을 지우고, wc -l 로 줄 수를 세요.',
      files: { 'events.csv': lines.join('\n') + '\n' },
      check: (c) => answerIs(c, new Set(users).size),
      solve: [{ sh: `cut -d, -f2 events.csv | sort -u | wc -l > ${ANSWER}` }],
    }
  },
}

const maxOrder: DailyTemplate = {
  id: 'linux-max-order',
  stack: 'linux',
  level: 2,
  title: '가장 큰 주문 찾기',
  dir: 'max-order',
  make(r) {
    const amounts = r.sample(
      Array.from({ length: 80 }, (_, i) => 1000 + i * 700 + r.int(0, 600)),
      r.int(10, 20),
    )
    const rows = amounts.map((a, i) => ({ id: `ord-${String(r.int(100, 999))}${i}`, user: `u${r.int(10, 99)}`, a }))
    const best = rows.reduce((m, x) => (x.a > m.a ? x : m))
    return {
      text: `orders.csv 의 열은 주문번호,사용자,금액 이에요. 금액이 가장 큰 주문의 주문번호를 ${ANSWER} 에 적어 주세요.`,
      hint: 'sort -t, -k3 -n 은 쉼표로 나눈 셋째 열을 숫자로 정렬해요. 맨 끝 줄을 tail 로, 첫 열을 cut 으로.',
      files: { 'orders.csv': rows.map((x) => `${x.id},${x.user},${x.a}`).join('\n') + '\n' },
      check: (c) => answerIs(c, best.id),
      solve: [{ sh: `sort -t, -k3 -n orders.csv | tail -1 | cut -d, -f1 > ${ANSWER}` }],
    }
  },
}

export const linuxTemplates = [
  errorCount,
  cleanBak,
  archiveLogs,
  configPort,
  topIp,
  uniqueUsers,
  findFile,
  maxOrder,
  sumBytes,
]
