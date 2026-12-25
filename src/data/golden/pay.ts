import git from 'isomorphic-git'
import { runSetup } from '../bank/run'
import type { Rand } from '../daily/rand'
import { answerIs, readOr } from '../daily/types'
import { withRedis } from '../../redis/cli'
import { linux, one, pad, sqlAnswer } from './types'
import type { GoldenEvent, RushTemplate, Table } from './types'

const CARDS = ['하늘카드', '바다카드', '구름카드', '별빛카드', '나무카드']

interface PayLine {
  time: string
  card: string
  order: string
  ok: boolean
}
/** pay.log: quiet, then failures from `from` on, most of them at one card company. */
function payLog(r: Rand) {
  const bad = r.pick(CARDS)
  const hour = r.int(10, 16)
  const start = r.int(8, 14)
  const lines: PayLine[] = []
  const total = r.int(34, 46)
  let fails = 0
  let first = ''
  for (let i = 0; i < total; i++) {
    const time = `${pad(hour)}:${pad(10 + Math.floor(i / 2))}:${pad((i % 2) * 30 + r.int(0, 29))}`
    const inTrouble = i >= start
    // The first failure is always there; the other cards fail at most twice in all.
    const isBad = i === start || (inTrouble && r.next() < 0.55)
    const ok = !isBad && !(inTrouble && fails > 2 && i % 17 === 0)
    const card = isBad ? bad : r.pick(CARDS.filter((c) => c !== bad || !inTrouble))
    if (!ok) {
      fails++
      first ||= time
    }
    lines.push({ time, card, order: `P${1000 + i}`, ok })
  }
  const text = lines.map((l) => `${l.time} ${l.ok ? 'OK' : 'FAIL'} ${l.card} ${l.order}`).join('\n') + '\n'
  return { text, fails, first, bad }
}

const payProblems: RushTemplate[] = [
  {
    ...linux,
    id: 'rush-pay-count',
    part: 'find',
    level: 1,
    title: '실패가 몇 건?',
    dir: 'rush-pay-count',
    make(r) {
      const log = payLog(r)
      return {
        text: 'pay.log 에서 FAIL 이 찍힌 줄은 몇 개인가요?',
        ask: '줄 수',
        hint: '`grep -c FAIL pay.log`',
        files: { 'pay.log': log.text },
        check: (c) => answerIs(c, log.fails),
        solve: one('grep -c FAIL pay.log > answer.txt'),
      }
    },
  },
  {
    ...linux,
    id: 'rush-pay-first',
    part: 'find',
    level: 1,
    title: '언제부터?',
    dir: 'rush-pay-first',
    make(r) {
      const log = payLog(r)
      return {
        text: 'pay.log 에서 처음 FAIL 이 난 시각은 언제인가요? (시:분:초)',
        ask: '시:분:초',
        hint: '`grep -m1 FAIL pay.log` 는 처음 하나만 보여 줘요.',
        files: { 'pay.log': log.text },
        check: (c) => answerIs(c, log.first),
        solve: one("grep -m1 FAIL pay.log | cut -d' ' -f1 > answer.txt"),
      }
    },
  },
  {
    ...linux,
    id: 'rush-pay-card',
    part: 'find',
    level: 2,
    title: '어느 카드사?',
    dir: 'rush-pay-card',
    make(r) {
      const log = payLog(r)
      return {
        text: 'pay.log 에서 FAIL 이 가장 많은 카드사 이름은? (셋째 칸)',
        ask: '카드사 이름',
        hint: "`grep FAIL pay.log | cut -d' ' -f3 | sort | uniq -c | sort -rn`",
        files: { 'pay.log': log.text },
        check: (c) => answerIs(c, log.bad),
        solve: one(
          "grep FAIL pay.log | cut -d' ' -f3 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answer.txt",
        ),
      }
    },
  },
  ...damage(),
  {
    id: 'rush-pay-revert',
    stack: 'git',
    chapter: 'collab-revert',
    part: 'act',
    level: 2,
    title: '방금 나간 배포 되돌리기',
    dir: 'rush-pay-revert',
    make(r) {
      const good = r.int(8, 15)
      const conf = (n: number) => `card.timeout=${n}\ncard.retry=2\n`
      return {
        text: '마지막 커밋이 카드사 응답을 1초만 기다리게 바꿨어요. 기록은 지우지 말고, 그 커밋을 되돌리는 새 커밋을 만들어 주세요.',
        hint: '`git revert --no-edit HEAD`',
        setup: (c) =>
          runSetup(c, {
            git: {
              commits: [
                { message: 'feat: 결제 설정', files: { 'pay.conf': conf(good) } },
                { message: 'docs: 결제 안내', files: { 'README.md': '# 결제 서비스\n' } },
                { message: 'perf: 카드사 응답을 1초만 기다리기', files: { 'pay.conf': conf(1) } },
              ],
            },
          }),
        async check(c) {
          const log = await git.log({ fs: c.ws.disk.fs, dir: c.dir }).catch(() => [])
          if (log.length < 4 || !log.some((x) => x.commit.message.startsWith('perf:'))) return false
          const { blob } = await git.readBlob({
            fs: c.ws.disk.fs,
            dir: c.dir,
            oid: log[0]!.oid,
            filepath: 'pay.conf',
          })
          return new TextDecoder().decode(blob).trim() === conf(good).trim()
        },
        solve: one('git revert --no-edit HEAD'),
      }
    },
  },
  {
    ...linux,
    id: 'rush-pay-conf',
    chapter: 'term-files',
    part: 'act',
    level: 1,
    title: '기다리는 시간 늘리기',
    dir: 'rush-pay-conf',
    make(r) {
      const to = r.pick([5, 8, 12])
      return {
        text: `pay.conf 의 card.timeout 을 1 에서 ${to} 로 바꿔 주세요. 다른 줄은 그대로 둬요.`,
        hint: `\`sed -i 's/card.timeout=1/card.timeout=${to}/' pay.conf\` 또는 \`code pay.conf\``,
        files: { 'pay.conf': 'card.retry=2\ncard.timeout=1\ncard.host=pay-gw\n' },
        check: async (c) =>
          (await readOr(c, 'pay.conf'))?.trim() === `card.retry=2\ncard.timeout=${to}\ncard.host=pay-gw`,
        solve: one(`sed -i 's/card.timeout=1/card.timeout=${to}/' pay.conf`),
      }
    },
  },
  {
    id: 'rush-pay-lock',
    stack: 'redis',
    chapter: 'redis-lock',
    part: 'act',
    level: 1,
    title: '남은 잠금 풀기',
    dir: 'rush-pay-lock',
    make(r) {
      const no = r.int(1200, 9800)
      const key = `rush:lock:pay:${no}`
      return {
        text: `죽은 워커가 잡고 간 잠금 ${key} 를 지워 주세요. 다른 잠금은 일하는 중이에요.`,
        hint: `\`redis-cli DEL ${key}\``,
        setup: (c) =>
          runSetup(c, {
            redis: [
              ['SET', key, 'worker-dead'],
              ['SET', `rush:lock:pay:${no + 1}`, 'worker-2'],
            ],
          }),
        check: async (c) => {
          return withRedis(c.ws.disk, (x) => !x.keys().includes(key) && x.keys().includes(`rush:lock:pay:${no + 1}`))
        },
        solve: one(`redis-cli DEL ${key}`),
      }
    },
  },
]

/** The three questions about who was hurt, each on a table of its own (two may be laid out together). */
function damage(): RushTemplate[] {
  const pays = (r: Rand, name: string) => {
    const rows = Array.from({ length: r.int(12, 18) }, (_, i) => ({
      order: `R${200 + i}`,
      amount: r.int(3, 40) * 1000,
      status: i !== 4 && (i === 2 || r.next() < 0.4) ? 'failed' : 'paid',
    }))
    rows.push({ ...rows[4]! })
    const table: Table = {
      name,
      columns: 'order_no text, amount integer, status text',
      rows: rows.map((x) => [x.order, x.amount, x.status]),
    }
    return { table, failed: rows.filter((x) => x.status === 'failed'), twice: rows[4]!.order }
  }
  return [
    sqlAnswer({ id: 'rush-pay-failed', title: '못 낸 결제 수', part: 'damage' }, (r) => {
      const { table, failed } = pays(r, 'rush_payments')
      return {
        text: "status 가 'failed' 인 결제는 몇 건인가요?",
        ask: '건수',
        table,
        sql: "SELECT count(*) FROM rush_payments WHERE status = 'failed'",
        answer: failed.length,
      }
    }),
    sqlAnswer({ id: 'rush-pay-amount', title: '못 받은 돈', part: 'damage' }, (r) => {
      const { table, failed } = pays(r, 'rush_bills')
      return {
        text: "status 가 'failed' 인 결제의 금액 (amount) 합계는 얼마인가요?",
        ask: '숫자만',
        table,
        sql: "SELECT sum(amount) FROM rush_bills WHERE status = 'failed'",
        answer: failed.reduce((s, x) => s + x.amount, 0),
      }
    }),
    sqlAnswer(
      { id: 'rush-pay-twice', title: '두 번 결제된 주문', part: 'damage', level: 2, chapter: 'sql-group' },
      (r) => {
        const { table, twice } = pays(r, 'rush_charges')
        return {
          text: '같은 order_no 로 두 줄이 들어간 주문 번호는 무엇인가요?',
          ask: '주문 번호',
          table,
          sql: 'SELECT order_no FROM rush_charges GROUP BY order_no HAVING count(*) > 1',
          answer: twice,
        }
      },
    ),
  ]
}

export const payErrors: GoldenEvent = {
  id: 'pay-errors',
  title: '결제 오류 급증',
  call: '결제가 갑자기 안 돼요! 고객센터 전화가 불나요. 원인 찾고, 얼마나 당했는지 보고, 바로 막아야 해요!',
  gauge: '결제 성공률',
  saved: '결제가 다시 돼요. 고객센터도 조용해졌어요.',
  lost: '오태식 과장이 나머지를 이어받아 막았어요.',
  problems: payProblems,
}
