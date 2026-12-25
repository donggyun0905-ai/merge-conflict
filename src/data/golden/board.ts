import { runSetup } from '../bank/run'
import type { Rand } from '../daily/rand'
import { readOr } from '../daily/types'
import { fileAnswer, fileFix, one, sqlAnswer, sqlFix } from './types'
import type { GoldenEvent } from './types'

const BRANCHES = ['강남', '홍대', '판교', '부산', '대구', '광주', '대전']

interface Sale {
  branch: string
  amount: number
}
const sales = (r: Rand, n = 6): Sale[] =>
  r.sample(BRANCHES, n).map((branch) => ({ branch, amount: r.int(210, 890) * 10 }))
const csv = (rows: Sale[]) => rows.map((x, i) => `${i + 1},${x.branch},${x.amount}`).join('\n') + '\n'

export const boardNumbers: GoldenEvent = {
  id: 'board-numbers',
  title: '발표 10분 전 숫자 오류',
  call: '10분 뒤 경영 회의인데 매출 숫자가 안 맞아요! 어디가 틀렸는지 찾아서 바로 고쳐야 해요!',
  gauge: '보고서 신뢰도',
  saved: '맞는 숫자로 발표했어요. 아무도 눈치채지 못했어요.',
  lost: '틀린 장은 빼고 발표했어요. 숫자는 회의 뒤에 마저 맞췄어요.',
  problems: [
    fileAnswer({ id: 'rush-board-diff', title: '어제와 달라진 지점', part: 'find' }, (r) => {
      const before = sales(r)
      const at = r.int(0, before.length - 1)
      const after = before.map((x, i) => (i === at ? { ...x, amount: x.amount * 10 } : x))
      return {
        text: '지난달 매출이 하룻밤 새 달라졌어요. before.csv 와 after.csv 에서 값이 다른 지점은?',
        ask: '지점 이름',
        cmd: 'diff before.csv after.csv',
        files: { 'before.csv': csv(before), 'after.csv': csv(after) },
        answer: before[at]!.branch,
      }
    }),
    fileAnswer({ id: 'rush-board-minus', title: '매출이 마이너스?', part: 'find' }, (r) => {
      const rows = sales(r)
      const bad = r.pick(rows)
      bad.amount = -bad.amount
      return {
        text: 'sales.csv (번호,지점,금액) 에서 금액이 0 보다 작은 지점은?',
        ask: '지점 이름',
        cmd: "grep ',-' sales.csv",
        files: { 'sales.csv': csv(rows) },
        answer: bad.branch,
      }
    }),
    fileAnswer({ id: 'rush-board-sum', title: '합계 다시 더하기', part: 'find', level: 2 }, (r) => {
      const rows = sales(r)
      return {
        text: 'sales.csv (번호,지점,금액) 의 금액을 모두 더하면 얼마인가요?',
        ask: '숫자만',
        cmd: "awk -F, '{s+=$3} END {print s}' sales.csv",
        files: { 'sales.csv': csv(rows) },
        answer: rows.reduce((s, x) => s + x.amount, 0),
      }
    }),
    sqlAnswer(
      { id: 'rush-board-twice', title: '두 번 들어간 지점', part: 'damage', level: 2, chapter: 'sql-group' },
      (r) => {
        const rows = sales(r)
        const twice = r.pick(rows)
        return {
          text: '지점마다 한 줄이어야 해요. 두 줄이 들어간 지점은?',
          ask: '지점 이름',
          table: {
            name: 'rush_sales',
            columns: 'branch text, amount integer',
            rows: r.shuffle([...rows, twice]).map((x) => [x.branch, x.amount]),
          },
          sql: 'SELECT branch FROM rush_sales GROUP BY branch HAVING count(*) > 1',
          answer: twice.branch,
        }
      },
    ),
    sqlAnswer({ id: 'rush-board-cancel', title: '취소를 뺀 진짜 매출', part: 'damage' }, (r) => {
      const rows = sales(r, 7).map((x, i) => ({ ...x, status: i === 1 || r.next() < 0.3 ? 'cancel' : 'done' }))
      rows[0]!.status = 'done'
      return {
        text: "취소한 매출까지 더해져 있었어요. status 가 'done' 인 것만 더하면?",
        ask: '숫자만',
        table: {
          name: 'rush_deals',
          columns: 'branch text, amount integer, status text',
          rows: rows.map((x) => [x.branch, x.amount, x.status]),
        },
        sql: "SELECT sum(amount) FROM rush_deals WHERE status = 'done'",
        answer: rows.filter((x) => x.status === 'done').reduce((s, x) => s + x.amount, 0),
      }
    }),
    sqlAnswer({ id: 'rush-board-empty', title: '비어 있는 칸', part: 'damage' }, (r) => {
      const rows = sales(r, 7).map((x, i) => [x.branch, i === 2 || r.next() < 0.3 ? null : x.amount])
      return {
        text: 'amount 가 비어 있는 (NULL) 줄은 몇 개인가요?',
        ask: '줄 수',
        table: { name: 'rush_inputs', columns: 'branch text, amount integer', rows },
        sql: 'SELECT count(*) FROM rush_inputs WHERE amount IS NULL',
        answer: rows.filter((x) => x[1] === null).length,
      }
    }),
    sqlFix({ id: 'rush-board-test', title: '시험 지점 빼기', part: 'act' }, (r) => {
      const rows = sales(r, 5).map((x) => [x.branch, x.amount])
      return {
        text: "branch 가 '테스트' 인 줄만 지워 주세요. 진짜 지점은 그대로예요.",
        table: {
          name: 'rush_branches',
          columns: 'branch text, amount integer',
          rows: r.shuffle([...rows, ['테스트', 999999], ['테스트', 1]]),
        },
        sql: "DELETE FROM rush_branches WHERE branch = '테스트'",
        after: rows,
      }
    }),
    sqlFix({ id: 'rush-board-unit', title: '단위가 다른 지점', part: 'act', level: 2 }, (r) => {
      const rows = sales(r, 5)
      const thousand = r.pick(rows)
      return {
        text: `${thousand.branch} 지점만 천 원 단위로 들어왔어요. 그 줄의 amount 에 1000 을 곱해 주세요.`,
        table: {
          name: 'rush_amounts',
          columns: 'branch text, amount integer',
          rows: rows.map((x) => [x.branch, x === thousand ? x.amount : x.amount * 1000]),
        },
        sql: `UPDATE rush_amounts SET amount = amount * 1000 WHERE branch = '${thousand.branch}'`,
        after: rows.map((x) => [x.branch, x.amount * 1000]),
      }
    }),
    {
      id: 'rush-board-restore',
      dir: 'rush-board-restore',
      title: '잘못 건드린 설정 되돌리기',
      stack: 'git',
      chapter: 'collab-restore',
      part: 'act',
      level: 1,
      make(r) {
        const month = r.int(1, 11)
        const good = `month: ${month}\nsource: sales\n`
        return {
          text: '누가 report.yml 을 고치다 말았어요. 아직 커밋 전이에요. 마지막 커밋의 내용으로 되돌려 주세요.',
          hint: '`git restore report.yml`',
          setup: (c) =>
            runSetup(c, {
              git: {
                commits: [{ message: 'feat: 월간 보고서', files: { 'report.yml': good } }],
                dirty: { 'report.yml': `month: ${month + 1}\nsource: sales_tmp\n` },
              },
            }),
          check: async (c) => (await readOr(c, 'report.yml')) === good,
          solve: one('git restore report.yml'),
        }
      },
    },
    fileFix({ id: 'rush-board-slide', title: '발표 자료 숫자 바꾸기', part: 'act' }, (r) => {
      const wrong = r.int(41, 79)
      const right = wrong - r.int(5, 20)
      const slide = (n: number) => `# 이번 달 매출\n총매출: ${n}억\n목표: 40억\n`
      return {
        text: `slide.md 의 총매출 ${wrong}억을 ${right}억으로 고쳐 주세요. 목표는 그대로예요.`,
        cmd: `sed -i 's/${wrong}억/${right}억/' slide.md`,
        files: { 'slide.md': slide(wrong) },
        file: 'slide.md',
        after: slide(right),
      }
    }),
  ],
}
