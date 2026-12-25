import { runSetup } from '../bank/run'
import type { Rand } from '../daily/rand'
import { formatReply, withRedis } from '../../redis/cli'
import { fileAnswer, fileFix, one, pad, sqlAnswer, sqlFix } from './types'
import type { GoldenEvent } from './types'

/** access.log of the first minute: `시각 IP 주소 상태`. One IP and one address are far ahead of the rest. */
function accessLog(r: Rand) {
  const ip = () => `10.${r.int(1, 9)}.${r.int(10, 99)}.${r.int(10, 99)}`
  const bot = `203.0.113.${r.int(10, 240)}`
  const pages = ['/event', '/cart', '/login', '/items', '/coupon']
  const busiest = r.pick(pages)
  const lines: string[] = []
  let refused = 0
  for (let i = 0; i < 48; i++) {
    const status = i > 8 && r.next() < 0.4 ? 503 : 200
    if (status === 503) refused++
    // Every third line is the bot's; two of three lines are for the busiest page.
    const who = i % 3 === 0 ? bot : ip()
    const page = i % 3 !== 1 ? busiest : r.pick(pages)
    lines.push(`12:00:${pad(i)} ${who} ${page} ${status}`)
  }
  return { files: { 'access.log': lines.join('\n') + '\n' }, bot, busiest, refused }
}

export const eventCrowd: GoldenEvent = {
  id: 'event-crowd',
  title: '이벤트 접속 폭주',
  call: '12시 이벤트가 열리자마자 사이트가 안 떠요! 누가 몰려왔는지 보고, 피해를 세고, 문을 넓혀야 해요!',
  gauge: '접속 성공률',
  saved: '사이트가 다시 떠요. 이벤트도 무사히 이어졌어요.',
  lost: '이벤트를 잠깐 멈추고 플랫폼팀이 마저 정리했어요.',
  problems: [
    fileAnswer({ id: 'rush-crowd-bot', title: '누가 이렇게 많이?', part: 'find', level: 2 }, (r) => {
      const log = accessLog(r)
      return {
        text: 'access.log 에서 요청을 가장 많이 보낸 IP 는? (둘째 칸)',
        ask: 'IP',
        cmd: "cut -d' ' -f2 access.log | sort | uniq -c | sort -rn | head -3",
        files: log.files,
        answer: log.bot,
      }
    }),
    fileAnswer({ id: 'rush-crowd-page', title: '어디로 몰렸나', part: 'find', level: 2 }, (r) => {
      const log = accessLog(r)
      return {
        text: 'access.log 에서 요청이 가장 많은 주소는? (셋째 칸)',
        ask: '주소, 예: /home',
        cmd: "cut -d' ' -f3 access.log | sort | uniq -c | sort -rn | head -3",
        files: log.files,
        answer: log.busiest,
      }
    }),
    fileAnswer({ id: 'rush-crowd-refused', title: '몇 번이나 막혔나', part: 'find' }, (r) => {
      const log = accessLog(r)
      return {
        text: 'access.log 에서 503 (서버가 바빠서 못 받음) 으로 끝난 요청은 몇 개인가요?',
        ask: '줄 수',
        cmd: "grep -c ' 503' access.log",
        files: log.files,
        answer: log.refused,
      }
    }),
    sqlAnswer(
      { id: 'rush-crowd-twice', title: '쿠폰을 두 번 받은 회원', part: 'damage', level: 2, chapter: 'sql-group' },
      (r) => {
        const members = r.sample(
          Array.from({ length: 80 }, (_, i) => 101 + i),
          r.int(9, 14),
        )
        const twice = r.pick(members)
        return {
          text: '한 사람에 한 장인데, 쿠폰이 두 줄 들어간 회원 번호는?',
          ask: '회원 번호',
          table: {
            name: 'rush_coupons',
            columns: 'id integer, member_id integer',
            rows: r.shuffle([...members, twice]).map((m, i) => [i + 1, m]),
          },
          sql: 'SELECT member_id FROM rush_coupons GROUP BY member_id HAVING count(*) > 1',
          answer: twice,
        }
      },
    ),
    sqlAnswer({ id: 'rush-crowd-oversold', title: '재고보다 많이 팔린 상품', part: 'damage' }, (r) => {
      const items = r.sample(['우산', '텀블러', '담요', '충전기', '에코백', '머그컵'], 5)
      const over = r.pick(items)
      return {
        text: '팔린 수 (sold) 가 재고 (stock) 보다 많은 상품은?',
        ask: '상품 이름',
        table: {
          name: 'rush_stock',
          columns: 'item text, stock integer, sold integer',
          rows: items.map((item) => {
            const stock = r.int(30, 90)
            return [item, stock, item === over ? stock + r.int(1, 9) : stock - r.int(0, 20)]
          }),
        },
        sql: 'SELECT item FROM rush_stock WHERE sold > stock',
        answer: over,
      }
    }),
    sqlAnswer({ id: 'rush-crowd-waiting', title: '아직 기다리는 사람', part: 'damage', level: 2 }, (r) => {
      const rows = Array.from({ length: r.int(14, 20) }, (_, i) => [i + 1, r.int(1, 9)])
      return {
        text: '같은 사람이 여러 번 줄을 섰어요. 기다리는 회원은 서로 다른 몇 명인가요?',
        ask: '명',
        table: { name: 'rush_waits', columns: 'id integer, member_id integer', rows },
        sql: 'SELECT count(DISTINCT member_id) FROM rush_waits',
        answer: new Set(rows.map((x) => x[1])).size,
      }
    }),
    fileFix({ id: 'rush-crowd-workers', title: '일하는 프로세스 늘리기', part: 'act' }, (r) => {
      const to = r.pick([8, 12, 14])
      return {
        text: `web.conf 의 workers 를 2 에서 ${to} 로 늘려 주세요. 다른 줄은 그대로 둬요.`,
        cmd: `sed -i 's/workers=2/workers=${to}/' web.conf`,
        files: { 'web.conf': 'port=8080\nworkers=2\ntimeout=20\n' },
        file: 'web.conf',
        after: `port=8080\nworkers=${to}\ntimeout=20`,
      }
    }),
    fileFix({ id: 'rush-crowd-block', title: '몰아치는 IP 막기', part: 'act' }, (r) => {
      const bot = `203.0.113.${r.int(10, 240)}`
      return {
        text: `block.txt 맨 아래에 ${bot} 한 줄을 더해 주세요. 이미 막아 둔 IP 는 그대로 있어야 해요.`,
        cmd: `echo ${bot} >> block.txt`,
        hint: `\`echo ${bot} >> block.txt\` (\`>\` 하나면 있던 줄이 사라져요)`,
        files: { 'block.txt': '198.51.100.7\n198.51.100.23\n' },
        file: 'block.txt',
        after: `198.51.100.7\n198.51.100.23\n${bot}`,
      }
    }),
    sqlFix({ id: 'rush-crowd-close', title: '재고 떨어진 이벤트 닫기', part: 'act' }, (r) => {
      const names = r.sample(['첫구매', '타임세일', '룰렛', '친구초대'], 3)
      const shut = r.pick(names)
      return {
        text: `'${shut}' 이벤트만 is_open 을 false 로 바꿔 주세요. 나머지는 계속 열려 있어야 해요.`,
        table: { name: 'rush_events', columns: 'name text, is_open boolean', rows: names.map((n) => [n, true]) },
        sql: `UPDATE rush_events SET is_open = false WHERE name = '${shut}'`,
        after: names.map((n) => [n, n !== shut]),
      }
    }),
    {
      id: 'rush-crowd-queue',
      dir: 'rush-crowd-queue',
      title: '대기실 켜기',
      stack: 'redis',
      chapter: 'redis-cache',
      part: 'act',
      level: 1,
      make(r) {
        const size = r.pick([200, 300, 500])
        return {
          text: `한 번에 들어오는 사람을 줄여요. 키 rush:gate:limit 의 값을 ${size} 으로 바꿔 주세요.`,
          hint: `\`redis-cli SET rush:gate:limit ${size}\``,
          setup: (c) => runSetup(c, { redis: [['SET', 'rush:gate:limit', '5000']] }),
          check: (c) =>
            withRedis(c.ws.disk, (x) => formatReply(x.run(['GET', 'rush:gate:limit']), true)[0] === String(size)),
          solve: one(`redis-cli SET rush:gate:limit ${size}`),
        }
      },
    },
  ],
}
