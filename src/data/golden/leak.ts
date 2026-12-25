import git from 'isomorphic-git'
import { runSetup } from '../bank/run'
import type { Rand } from '../daily/rand'
import { exists } from '../daily/types'
import { withRedis } from '../../redis/cli'
import { fileAnswer, fileFix, one, pad, sqlAnswer, sqlFix } from './types'
import type { GoldenEvent } from './types'

/** key.log: `시각 IP 키 한 일`. The leaked key is used from inside (10.*) and from one stranger. */
function keyLog(r: Rand) {
  const leaked = `key-${r.int(1200, 9800)}`
  const stranger = `198.51.100.${r.int(10, 240)}`
  let used = 0
  const lines = Array.from({ length: 30 }, (_, i) => {
    const isLeaked = i % 4 === 0 || r.next() < 0.25
    if (isLeaked) used++
    const from = isLeaked && i > 10 ? stranger : `10.0.${r.int(1, 9)}.${r.int(10, 99)}`
    return `02:${pad(i)} ${from} ${isLeaked ? leaked : 'key-0001'} ${r.pick(['read', 'list', 'download'])}`
  })
  return { files: { 'key.log': lines.join('\n') + '\n' }, leaked, stranger, used }
}
const actions = ['read', 'download', 'read', 'list']

export const keyLeak: GoldenEvent = {
  id: 'key-leak',
  title: '비밀 키 유출',
  call: '우리 비밀 키가 공개 저장소에 올라갔어요! 벌써 누가 쓰고 있어요. 어디까지 봤는지 확인하고 키를 막아야 해요!',
  gauge: '안전한 정보',
  saved: '키를 막았어요. 새 키로 바꾸고 유출 신고 자료도 모았어요.',
  lost: '보안 담당자가 키를 모두 막고 나머지를 이어받았어요.',
  problems: [
    fileAnswer({ id: 'rush-leak-file', title: '키가 적힌 파일', part: 'find', chapter: 'collab-secret' }, (r) => {
      const places = ['src/pay/client.js', 'src/mail/send.js', 'src/login/token.js', 'src/push/topic.js']
      const at = r.pick(places)
      const files = Object.fromEntries(
        places.map((p) => [
          p,
          p === at ? `const key = 'sk_live_${r.int(1000, 9999)}'\n` : `const key = process.env.KEY\n`,
        ]),
      )
      return {
        text: 'src 폴더 안에서 비밀 키 (sk_live 로 시작) 가 그대로 적힌 파일은?',
        ask: '파일 경로, 예: src/a.js',
        cmd: 'grep -rl sk_live src',
        files,
        answer: at,
      }
    }),
    fileAnswer(
      { id: 'rush-leak-stranger', title: '모르는 IP', part: 'find', level: 2, chapter: 'security-login' },
      (r) => {
        const log = keyLog(r)
        return {
          text: `key.log 에서 새어 나간 ${log.leaked} 를 쓴 바깥 IP 는? 회사 안은 10. 으로 시작해요.`,
          ask: 'IP',
          cmd: `grep ${log.leaked} key.log | grep -v ' 10\\.'`,
          files: log.files,
          answer: log.stranger,
        }
      },
    ),
    fileAnswer({ id: 'rush-leak-used', title: '몇 번이나 썼나', part: 'find' }, (r) => {
      const log = keyLog(r)
      return {
        text: `key.log 에서 ${log.leaked} 가 쓰인 줄은 모두 몇 개인가요?`,
        ask: '줄 수',
        cmd: `grep -c ${log.leaked} key.log`,
        files: log.files,
        answer: log.used,
      }
    }),
    sqlAnswer(
      { id: 'rush-leak-members', title: '정보를 본 회원 수', part: 'damage', level: 2, chapter: 'security-pii' },
      (r) => {
        const stranger = `198.51.100.${r.int(10, 240)}`
        const rows = Array.from({ length: r.int(14, 20) }, (_, i) => [i % 2 ? stranger : '10.0.1.20', r.int(1, 9)])
        return {
          text: `${stranger} 가 본 회원은 서로 다른 몇 명인가요?`,
          ask: '명',
          table: { name: 'rush_views', columns: 'ip text, member_id integer', rows },
          sql: `SELECT count(DISTINCT member_id) FROM rush_views WHERE ip = '${stranger}'`,
          answer: new Set(rows.filter((x) => x[0] === stranger).map((x) => x[1])).size,
        }
      },
    ),
    sqlAnswer({ id: 'rush-leak-download', title: '내려받은 횟수', part: 'damage' }, (r) => {
      const rows = Array.from({ length: r.int(10, 16) }, (_, i) => [i + 1, i === 2 ? 'download' : r.pick(actions)])
      return {
        text: "action 이 'download' 인 기록은 몇 건인가요?",
        ask: '건수',
        table: { name: 'rush_actions', columns: 'id integer, action text', rows },
        sql: "SELECT count(*) FROM rush_actions WHERE action = 'download'",
        answer: rows.filter((x) => x[1] === 'download').length,
      }
    }),
    sqlAnswer({ id: 'rush-leak-first', title: '처음 들어온 시각', part: 'damage' }, (r) => {
      const stranger = `198.51.100.${r.int(10, 240)}`
      const first = r.int(11, 40)
      const rows = [first, first + 3, first + 9].map((m) => [`02:${pad(m)}`, stranger])
      rows.push([`02:${pad(first - 6)}`, '10.0.1.20'], ['02:03', '10.0.1.31'])
      return {
        text: `신고서에 적을 거예요. ${stranger} 가 처음 들어온 시각 (at) 은?`,
        ask: '시:분',
        table: { name: 'rush_visits', columns: 'at text, ip text', rows: r.shuffle(rows) },
        sql: `SELECT min(at) FROM rush_visits WHERE ip = '${stranger}'`,
        answer: `02:${pad(first)}`,
      }
    }),
    sqlFix({ id: 'rush-leak-off', title: '새어 나간 키 막기', part: 'act', chapter: 'collab-secret' }, (r) => {
      const keys = distinctKeys(r)
      const leaked = r.pick(keys)
      return {
        text: `${leaked} 만 active 를 false 로 바꿔 주세요. 다른 키는 서비스가 쓰고 있어요.`,
        table: { name: 'rush_keys', columns: 'name text, active boolean', rows: keys.map((k) => [k, true]) },
        sql: `UPDATE rush_keys SET active = false WHERE name = '${leaked}'`,
        after: keys.map((k) => [k, k !== leaked]),
      }
    }),
    fileFix({ id: 'rush-leak-new', title: '새 키로 바꾸기', part: 'act', chapter: 'collab-secret' }, (r) => {
      const was = r.int(1200, 4900)
      const now = r.int(5000, 9800)
      return {
        text: `.env 의 API_KEY 를 key-${was} 에서 새로 받은 key-${now} 로 바꿔 주세요.`,
        cmd: `sed -i 's/key-${was}/key-${now}/' .env`,
        files: { '.env': `HOST=api\nAPI_KEY=key-${was}\n` },
        file: '.env',
        after: `HOST=api\nAPI_KEY=key-${now}`,
      }
    }),
    {
      id: 'rush-leak-untrack',
      dir: 'rush-leak-untrack',
      title: 'Git 이 .env 를 그만 보게',
      stack: 'git',
      chapter: 'collab-secret',
      part: 'act',
      level: 2,
      make(r) {
        const env = `API_KEY=key-${r.int(1200, 9800)}\n`
        return {
          text: 'Git 이 .env 를 더는 추적하지 않게 해 주세요. 파일 자체는 폴더에 남아 있어야 해요. (커밋은 안 해도 돼요)',
          hint: '`git rm --cached .env`',
          setup: (c) =>
            runSetup(c, {
              git: { commits: [{ message: 'feat: 첫 배포', files: { '.env': env, 'app.js': 'start()\n' } }] },
            }),
          async check(c) {
            const files = await git.listFiles({ fs: c.ws.disk.fs, dir: c.dir }).catch(() => ['.env'])
            return !files.includes('.env') && files.includes('app.js') && (await exists(c, '.env'))
          },
          solve: one('git rm --cached .env'),
        }
      },
    },
    {
      id: 'rush-leak-session',
      dir: 'rush-leak-session',
      title: '침입자 내보내기',
      stack: 'redis',
      chapter: 'redis-cache',
      part: 'act',
      level: 1,
      make(r) {
        const no = r.int(100, 900)
        const key = `rush:session:${no}`
        const mine = `rush:session:${no + 1}`
        return {
          text: `침입자의 로그인 ${key} 를 지워 주세요. 다른 사람의 로그인은 그대로 둬요.`,
          hint: `\`redis-cli DEL ${key}\``,
          setup: (c) =>
            runSetup(c, {
              redis: [
                ['SET', key, 'stranger'],
                ['SET', mine, 'haneul'],
              ],
            }),
          check: (c) => withRedis(c.ws.disk, (x) => !x.keys().includes(key) && x.keys().includes(mine)),
          solve: one(`redis-cli DEL ${key}`),
        }
      },
    },
  ],
}

function distinctKeys(r: Rand) {
  const start = r.int(120, 700)
  return [0, 1, 2, 3].map((i) => `key-${start + i * 37}`)
}
