import { runSetup } from '../bank/run'
import type { Rand } from '../daily/rand'
import { exists, readOr } from '../daily/types'
import { withRedis } from '../../redis/cli'
import { fileAnswer, fileFix, one, pad, sqlAnswer, sqlFix } from './types'
import type { GoldenEvent } from './types'

const STEPS = ['extract', 'clean', 'join', 'dedupe', 'summary', 'export']
const TABLES = ['orders', 'members', 'coupons', 'visits', 'refunds', 'stores']

/** Whole numbers from `lo` to `hi`, all different. */
const distinct = (r: Rand, n: number, lo: number, hi: number) =>
  r.sample(
    Array.from({ length: hi - lo + 1 }, (_, i) => lo + i),
    n,
  )

export const lateBatch: GoldenEvent = {
  id: 'late-batch',
  title: '새벽 배치 지연',
  call: '새벽 집계가 아직 안 끝났어요! 곧 전 직원이 대시보드를 열어요. 막힌 곳을 찾아 다시 돌려야 해요!',
  gauge: '제때 끝날 확률',
  saved: '집계가 제때 끝났어요. 대시보드에 오늘 숫자가 떴어요.',
  lost: '대시보드에 "집계 중" 을 띄우고 데이터팀이 마저 돌렸어요.',
  problems: [
    fileAnswer({ id: 'rush-batch-slow', title: '제일 오래 걸린 단계', part: 'find', level: 2 }, (r) => {
      const seconds = distinct(r, STEPS.length, 30, 900)
      const top = STEPS[seconds.indexOf(Math.max(...seconds))]!
      return {
        text: 'batch.log 는 시각 · 단계 · 걸린 초예요. 가장 오래 걸린 단계는?',
        ask: '단계 이름',
        cmd: 'sort -k3 -nr batch.log | head -1',
        files: { 'batch.log': STEPS.map((s, i) => `03:${pad(i * 7)}:00 ${s} ${seconds[i]}`).join('\n') + '\n' },
        answer: top,
      }
    }),
    fileAnswer({ id: 'rush-batch-stuck', title: '어디서 멈췄나', part: 'find' }, (r) => {
      const at = r.int(2, STEPS.length - 1)
      const lines = STEPS.slice(0, at).flatMap((s, i) => [
        `03:${pad(i * 8)} START ${s}`,
        `03:${pad(i * 8 + 6)} DONE ${s}`,
      ])
      lines.push(`03:${pad(at * 8)} START ${STEPS[at]}`)
      return {
        text: 'batch.log 의 맨 끝에, 시작 (START) 만 하고 끝나지 않은 단계는?',
        ask: '단계 이름',
        cmd: 'tail -3 batch.log',
        files: { 'batch.log': lines.join('\n') + '\n' },
        answer: STEPS[at]!,
      }
    }),
    fileAnswer(
      { id: 'rush-batch-disk', title: '디스크를 먹은 폴더', part: 'find', level: 2, chapter: 'linux-disk' },
      (r) => {
        const names = r.sample(['/tmp/spill', '/data/raw', '/data/mart', '/var/log', '/backup', '/home'], 6)
        const sizes = distinct(r, 6, 3, 480)
        return {
          text: 'du.txt 는 크기 (GB) 와 폴더예요. 가장 큰 폴더는?',
          ask: '폴더 경로',
          cmd: 'sort -nr du.txt | head -1',
          files: { 'du.txt': names.map((n, i) => `${sizes[i]} ${n}`).join('\n') + '\n' },
          answer: names[sizes.indexOf(Math.max(...sizes))]!,
        }
      },
    ),
    sqlAnswer({ id: 'rush-batch-empty', title: '한 줄도 안 들어온 표', part: 'damage' }, (r) => {
      const names = r.sample(TABLES, 5)
      const empty = r.pick(names)
      return {
        text: '오늘 들어온 줄 (row_count) 이 0 인 표의 이름은?',
        ask: '표 이름',
        table: {
          name: 'rush_loads',
          columns: 'table_name text, row_count integer',
          rows: names.map((n) => [n, n === empty ? 0 : r.int(200, 9000)]),
        },
        sql: 'SELECT table_name FROM rush_loads WHERE row_count = 0',
        answer: empty,
      }
    }),
    sqlAnswer({ id: 'rush-batch-late', title: '늦은 작업 수', part: 'damage' }, (r) => {
      const rows = Array.from({ length: r.int(9, 14) }, (_, i) => [
        `job_${i + 1}`,
        i === 3 ? 'late' : r.pick(['done', 'late', 'done', 'running']),
      ])
      return {
        text: "status 가 'late' 인 작업은 몇 개인가요?",
        ask: '개',
        table: { name: 'rush_jobs', columns: 'job text, status text', rows },
        sql: "SELECT count(*) FROM rush_jobs WHERE status = 'late'",
        answer: rows.filter((x) => x[1] === 'late').length,
      }
    }),
    sqlAnswer(
      { id: 'rush-batch-last', title: '마지막으로 성공한 날', part: 'damage', level: 2, chapter: 'backfill' },
      (r) => {
        const last = r.int(8, 24)
        const rows = Array.from({ length: 6 }, (_, i) => {
          const day = last - 3 + i
          return [`2026-03-${pad(day)}`, day <= last]
        })
        return {
          text: 'ok 가 true 인 날 가운데 가장 늦은 day 는?',
          ask: '2026-03-01 처럼',
          table: { name: 'rush_runs', columns: 'day text, ok boolean', rows: r.shuffle(rows) },
          sql: 'SELECT max(day) FROM rush_runs WHERE ok',
          answer: `2026-03-${pad(last)}`,
        }
      },
    ),
    {
      id: 'rush-batch-lockfile',
      dir: 'rush-batch-lockfile',
      title: '남은 잠금 파일 지우기',
      stack: 'linux',
      chapter: 'linux-cron',
      part: 'act',
      level: 1,
      make(r) {
        const pid = r.int(2000, 9800)
        const conf = `retry=2\nowner=batch\n`
        return {
          text: `죽은 작업 (${pid}) 이 batch.lock 을 두고 가서 새로 못 떠요. 그 파일만 지워 주세요.`,
          hint: '`rm batch.lock`',
          files: { 'batch.lock': `${pid}\n`, 'batch.conf': conf },
          check: async (c) => !(await exists(c, 'batch.lock')) && (await readOr(c, 'batch.conf')) === conf,
          solve: one('rm batch.lock'),
        }
      },
    },
    fileFix({ id: 'rush-batch-parallel', title: '나눠서 돌리기', part: 'act' }, (r) => {
      const to = r.pick([4, 5, 8])
      return {
        text: `batch.conf 의 parallel 을 1 에서 ${to} 로 바꿔 주세요. 다른 줄은 그대로 둬요.`,
        cmd: `sed -i 's/parallel=1/parallel=${to}/' batch.conf`,
        files: { 'batch.conf': 'retry=2\nparallel=1\nowner=batch\n' },
        file: 'batch.conf',
        after: `retry=2\nparallel=${to}\nowner=batch`,
      }
    }),
    sqlFix({ id: 'rush-batch-again', title: '실패한 작업만 다시', part: 'act', chapter: 'backfill' }, (r) => {
      const jobs = r.sample(STEPS, 5).map((s, i) => [s, i < 2 ? 'failed' : 'done'])
      return {
        text: "status 가 'failed' 인 작업만 'ready' 로 바꿔 주세요. 끝난 (done) 것은 다시 돌면 안 돼요.",
        table: { name: 'rush_reruns', columns: 'job text, status text', rows: r.shuffle(jobs) },
        sql: "UPDATE rush_reruns SET status = 'ready' WHERE status = 'failed'",
        after: jobs.map(([s, state]) => [s!, state === 'failed' ? 'ready' : 'done']),
      }
    }),
    {
      id: 'rush-batch-lock',
      dir: 'rush-batch-lock',
      title: '죽은 배치의 잠금 풀기',
      stack: 'redis',
      chapter: 'redis-lock',
      part: 'act',
      level: 1,
      make(r) {
        const day = pad(r.int(2, 27))
        const key = `rush:batch:2026-03-${day}`
        return {
          text: `${key} 잠금이 남아 다시 못 돌아요. 그 키만 지워 주세요. rush:batch:owner 는 남겨 둬요.`,
          hint: `\`redis-cli DEL ${key}\``,
          setup: (c) =>
            runSetup(c, {
              redis: [
                ['SET', key, 'dead'],
                ['SET', 'rush:batch:owner', 'data'],
              ],
            }),
          check: (c) => withRedis(c.ws.disk, (x) => !x.keys().includes(key) && x.keys().includes('rush:batch:owner')),
          solve: one(`redis-cli DEL ${key}`),
        }
      },
    },
  ],
}
