import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { lookup } from '../net/hosts'
import { netLog, readUfw, saveUfw } from '../net/network'
import { installKey } from '../net/ssh'
import {
  APP_LOG,
  CONF,
  DEFAULT_CONF,
  ensureServer,
  readState,
  restartService,
  textSetting,
  writeState,
} from '../terminal/server'
import { ranCommand } from '../terminal/workspace'
import type { HttpRecord, Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 미들 긴급 · 네트워크 (docs/GAPS_PLAN.md G-4d): the 13:30 deploy changed the database address in
 * commute-api's settings and the service will not start. The new address has two mistakes: a typo
 * in the name (`interal`, so DNS has no answer: UnknownHostException) and pgbouncer's port 6432,
 * which the firewall already lets through for next week's pgbouncer but where nothing listens yet,
 * so once the name is fixed db-01 answers at once: Connection refused. Read the
 * error, check the name with dig, fix it, read the next error, check the port with ss on db-01,
 * fix it, restart, and write the incident update saying which failure it was (not the firewall).
 */
export const UPDATE_FILE = `${HOME}/oncall/db/update.md`
export const DB_HOST_MARK = '/srv/commute-api/.scenario-db-host'
export const GOOD_HOST = 'db-01.dativus.internal'
export const BAD_HOST = 'db-01.dativus.interal'
export const GOOD_URL = `jdbc:postgresql://${GOOD_HOST}:5432/commute`
export const BAD_URL = `jdbc:postgresql://${BAD_HOST}:6432/commute`
const WEB_IP = lookup('web-01')!.ip
const DUST = "'localhost:8080/api/dust?region=수원'"

const confWith = (url: string) =>
  `${DEFAULT_CONF}spring.datasource.url=${url}\nspring.datasource.username=commute_app\n`

/** The JDBC address's name and port, or null when the line is missing or not a postgres address. */
export function dbAddress(conf: string): { host: string; port: number } | null {
  const url = textSetting(conf, 'spring.datasource.url') ?? ''
  const m = /^jdbc:postgresql:\/\/([^:/]+)(?::(\d+))?\//.exec(url)
  return m ? { host: m[1]!, port: Number(m[2] ?? 5432) } : null
}

const hostOk = (conf: string) => {
  const a = dbAddress(conf)
  return !!a && lookup(a.host)?.name === 'db-01'
}
const addressOk = (conf: string) => hostOk(conf) && dbAddress(conf)?.port === 5432

function deployLog(): string {
  return [
    '2026-12-14 13:30:41 INFO  Deployer - commute-api v2.14.0 배포 시작 (설정: DB 접속 주소 변경, PR #482)',
    '2026-12-14 13:30:58 INFO  Application - Starting CommuteApiApplication v2.14.0',
    '2026-12-14 13:31:02 INFO  HikariDataSource - HikariPool-1 - Starting...',
    `2026-12-14 13:31:02 ERROR HikariPool - HikariPool-1 - Exception during pool initialization: org.postgresql.util.PSQLException: The connection attempt failed. Caused by: java.net.UnknownHostException: ${BAD_HOST}`,
    '2026-12-14 13:31:02 ERROR SpringApplication - Application run failed',
    '',
  ].join('\n')
}

async function prepare(disk: Disk) {
  await disk.mkdirp(HOME)
  await ensureServer(disk)
  await installKey(disk, ['bastion', 'web-01', 'db-01'])
  if (await disk.exists(DB_HOST_MARK)) return
  // Infra already opened 6432 for the pgbouncer planned for next week (not installed yet).
  const ufw = await readUfw(disk, 'db-01')
  if (!ufw.rules.some((r) => r.port === 6432))
    await saveUfw(disk, 'db-01', { ...ufw, rules: [...ufw.rules, { action: 'allow', port: 6432, from: WEB_IP }] })
  const conf = confWith(BAD_URL)
  await disk.writeText(CONF, conf)
  await disk.writeText(APP_LOG, deployLog())
  const s = await readState(disk)
  await writeState(disk, {
    ...s,
    status: 'failed',
    reason: `org.postgresql.util.PSQLException: The connection attempt failed. Caused by: java.net.UnknownHostException: ${BAD_HOST}`,
    config: conf,
  })
  if (await disk.exists(UPDATE_FILE)) await disk.pfs.unlink(UPDATE_FILE)
  await disk.writeText(DB_HOST_MARK, 'prepared')
}

/** When time runs out, 오태식 puts the old address back and restarts the service. */
export async function recoverDbHost(disk: Disk) {
  const conf = (await disk.readText(CONF).catch(() => confWith(BAD_URL))).replace(
    /^spring\.datasource\.url=.*$/m,
    `spring.datasource.url=${GOOD_URL}`,
  )
  await disk.writeText(CONF, conf)
  await restartService(disk)
}

const commute = (r: HttpRecord) => /^http:\/\/(localhost|127\.0\.0\.1|commute-api):8080\/api\//.test(r.url)

const FIELDS = ['영향', '원인', '조치', '다음']

async function updateWritten(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(UPDATE_FILE).catch(() => '')
  if (!FIELDS.every((f) => new RegExp(`^[-*\\s]*${f}\\s*:\\s*\\S`, 'm').test(text))) return false
  const cause = /^[-*\s]*원인\s*:(.*)$/m.exec(text)?.[1] ?? ''
  return /DNS|오타|UnknownHost|이름|호스트/i.test(cause)
}

const readConf = (ws: Workspace) => ws.disk.readText(CONF).catch(() => '')

export const dbHostTypo: MissionDef = {
  id: 'db-host-typo',
  title: '[긴급] 배포 뒤 API 서버가 DB 에 못 붙어요',
  summary:
    '13시 30분 배포 뒤 commute-api 가 뜨지 않는다. 오류가 이름 (DNS) · 포트 (Connection refused) · 방화벽 (타임아웃) 중 무엇인지 dig · ss 로 가려 DB 주소를 고치고, 다시 띄운 뒤 상황 공유 글을 쓴다.',
  rank: '미들',
  skill: '네트워크 · Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'linux-network',
  names: ['/srv/commute-api/application.properties', 'spring.datasource.url', '~/oncall/db/update.md'],
  parSeconds: 600,
  parCommands: 12,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'why',
      label: '왜 안 뜨는지 오류 읽기 (systemctl status · journalctl)',
      hint: '`systemctl status commute-api` 또는 `journalctl -u commute-api -p err -n 3`. `UnknownHostException` 은 "그런 이름은 없다" 는 뜻이에요.',
      gui: '**서버 관리** 앱 `개요` 에서 commute-api 의 Reason, 또는 `로그` 탭에서 ERROR 만 보기.',
      check: async (ws) =>
        ranCommand(ws, ['shell'], /\bsystemctl\s+status\s+commute-api/) ||
        ranCommand(ws, ['shell'], /\bjournalctl\b.*commute-api/) ||
        ranCommand(ws, ['shell'], /\b(grep|tail|cat)\b.*\/var\/log\/commute-api/),
    },
    {
      id: 'dns',
      label: `설정의 이름을 DNS 에 물어보기⟦: dig ${BAD_HOST} (NXDOMAIN)⟧`,
      hint: `\`dig ${BAD_HOST}\` 는 status: NXDOMAIN (그런 이름 없음). \`dig +short ${GOOD_HOST}\` 와 비교해 봐요. 오타예요.`,
      gui: `터미널 앱에서 \`dig ${BAD_HOST}\` 다음 \`dig +short ${GOOD_HOST}\`.`,
      check: async (ws) => netLog(ws).some((e) => /interal/i.test(e.target) && /NXDOMAIN|unknown/.test(e.result)),
    },
    {
      id: 'host',
      label: '설정 파일의 DB 이름 고치기 (spring.datasource.url)',
      hint: `\`code /srv/commute-api/application.properties\` 에서 \`${BAD_HOST}\` 를 \`${GOOD_HOST}\` 로. 또는 \`sed -i 's/interal/internal/' /srv/commute-api/application.properties\`.`,
      gui: '코드 앱 위 칸에 `/srv/commute-api/application.properties` 를 쓰고 열어 이름을 고치고 저장.',
      check: async (ws) => hostOk(await readConf(ws)),
      async stuck(ws) {
        const a = dbAddress(await readConf(ws))
        if (!a) return '`spring.datasource.url=jdbc:postgresql://이름:포트/commute` 모양은 그대로 둬요. 이름만 바꿔요.'
        if (!lookup(a.host)) return `\`${a.host}\` 도 DNS 에 없어요. \`dig +short ${GOOD_HOST}\` 가 답하는 이름을 써요.`
        return null
      },
    },
    {
      id: 'port',
      label: 'Connection refused: db-01 이 정말 듣는 포트 확인 (ss -tlnp)',
      hint: '이름을 고치고 다시 띄우면 이번엔 `Connection refused` 예요. 서버에는 닿았는데 그 포트에 듣는 프로그램이 없다는 뜻. `ssh -J bastion db-01 ss -tlnp` 로 postgres 가 듣는 포트를 봐요.',
      gui: '서버 관리 앱 → `서버 목록` → db-01 `접속` → 터미널 탭에서 `ss -tlnp`.',
      check: async (ws) =>
        netLog(ws).some((e) => e.tool === 'ss' && e.from === 'db-01') ||
        netLog(ws).some((e) => e.tool === 'nc' && e.target === 'db-01:5432' && e.result === 'open'),
    },
    {
      id: 'restart',
      label: '포트를 ⟦5432 로¦실제로 듣는 것으로⟧ 고치고 다시 띄워 curl 로 200 확인',
      hint: `\`sed -i 's/:6432/:5432/' /srv/commute-api/application.properties\` → \`systemctl restart commute-api\` → \`curl -s -o /dev/null -w '%{http_code}\\n' ${DUST}\`.`,
      gui: '코드 앱에서 포트를 고쳐 저장 → 서버 관리 앱 `개요` 의 commute-api `재시작` → API 클라이언트에서 `미세먼지` 보내기.',
      check: async (ws) => {
        const s = await readState(ws.disk)
        const last = (ws.httpLog ?? []).filter(commute).at(-1)
        return s.status === 'active' && addressOk(s.config) && last?.status === 200
      },
      async stuck(ws) {
        const s = await readState(ws.disk)
        const conf = await readConf(ws)
        if (s.status !== 'active' && addressOk(conf) && !addressOk(s.config))
          return '설정 파일은 고쳤어요. 서버는 켜질 때만 설정을 읽어요: `systemctl restart commute-api`.'
        if (/timed out/i.test(s.reason))
          return '이번엔 타임아웃이에요. 이름도 맞고 서버도 있는데 방화벽이 조용히 버려요 (DROP). 우리 경우는 포트가 틀렸을 뿐이니 5432 로 돌려요. 방화벽 규칙은 건드리지 않아요.'
        if (/refused/i.test(s.reason))
          return '`Connection refused`: db-01 에는 닿았지만 그 포트에 듣는 프로그램이 없어요. postgres 는 5432 에서 들어요 (6432 의 pgbouncer 는 아직 설치 전).'
        return null
      },
    },
    {
      id: 'update',
      label: '상황 공유: ~/oncall/db/update.md 에 영향 · 원인 (어떤 실패였는지) · 조치 · 다음',
      hint: "`mkdir -p ~/oncall/db` 그다음 한 줄씩 `echo '- 영향: …' >> ~/oncall/db/update.md`. 원인에는 무엇이었는지 (DB 이름 오타로 DNS 가 못 찾음, 포트도 아직 안 깐 pgbouncer 의 6432, 방화벽은 아님) 를 써요.",
      gui: '코드 앱 위 칸에 `~/oncall/db/update.md` 를 쓰면 새 파일이 열려요. 네 줄을 쓰고 저장.',
      check: updateWritten,
      async stuck(ws) {
        const text = await ws.disk.readText(UPDATE_FILE).catch(() => '')
        if (FIELDS.every((f) => new RegExp(`^[-*\\s]*${f}\\s*:\\s*\\S`, 'm').test(text)))
          return '원인 줄에 어떤 실패였는지 써요: 이름 오타 (DNS · UnknownHost) 인지, 포트인지, 방화벽인지.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '오류 읽기',
      commands: ['systemctl status commute-api', 'journalctl -u commute-api -p err -n 2'],
      text: '`UnknownHostException: db-01.dativus.interal`. 서버나 방화벽까지 가기도 전에, 이름을 주소로 바꾸지 못했어요.',
    },
    {
      title: '이름 확인',
      commands: [`dig ${BAD_HOST}`, `dig +short ${GOOD_HOST}`],
      text: 'NXDOMAIN: DNS 에 그런 이름이 없어요. 바른 이름은 10.20.3.31 로 답해요. 오타예요 (interal → internal).',
    },
    {
      title: '이름 고치고 다시 띄우기',
      commands: [
        "sed -i 's/interal/internal/' /srv/commute-api/application.properties",
        'systemctl restart commute-api',
        'systemctl status commute-api',
      ],
      text: '이번엔 `Connection refused`. 이름도 찾았고 db-01 까지 닿았는데, 6432 (다음 주에 깔 pgbouncer 자리) 에 듣는 프로그램이 없다는 바로 온 거절이에요. 방화벽이면 거절 없이 기다리다 타임아웃이 나요.',
    },
    {
      title: '듣는 포트 보기',
      commands: ['ssh -J bastion db-01 ss -tlnp', 'ssh -J bastion web-01 nc -zv -w 3 db-01 5432'],
      text: 'postgres 는 5432 에서 들어요. web-01 에서 5432 로는 열려 있어요. 방화벽은 문제가 아니에요.',
    },
    {
      title: '포트 고치고 확인',
      commands: [
        "sed -i 's/:6432/:5432/' /srv/commute-api/application.properties",
        'systemctl restart commute-api',
        `curl -s -o /dev/null -w '%{http_code}\\n' ${DUST}`,
      ],
      text: '200. 다시 살았어요.',
    },
    {
      title: '상황 공유',
      commands: [
        'mkdir -p ~/oncall/db',
        "echo '- 영향: 13:30 배포 뒤 commute-api 가 뜨지 않아 앱 전체 응답 없음' >> ~/oncall/db/update.md",
        "echo '- 원인: DB 주소 오타 (interal) 로 DNS 가 이름을 못 찾음 (UnknownHost), 포트도 아직 설치 전인 pgbouncer 의 6432 로 바뀜. 방화벽은 정상' >> ~/oncall/db/update.md",
        "echo '- 조치: spring.datasource.url 을 db-01.dativus.internal:5432 로 고치고 재시작, 200 확인' >> ~/oncall/db/update.md",
        "echo '- 다음: 배포 전 설정 검사에 DB 접속 확인 넣기, PR #482 리뷰 체크리스트에 주소 확인 추가' >> ~/oncall/db/update.md",
      ],
      text: '"DB 가 안 돼요" 보다 "이름 오타였고 방화벽은 정상" 이 다음 사람을 살려요. 세 실패 (이름 · 포트 · 방화벽) 는 오류 글만 봐도 갈라져요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '[긴급] 13시 30분 배포 뒤로 commute-api 가 안 떠. 앱이 통째로 먹통. 60분 안에 살려.',
      },
    ],
    steps: {
      why: [
        {
          from: 'taesik',
          text: 'UnknownHost 면 네트워크 문제처럼 보여도 아직 아무 데도 안 간 거예요. 이름부터 dig 로 물어봐요.',
        },
      ],
      dns: [{ from: 'taesik', text: 'NXDOMAIN 이네요. 설정 파일의 이름이 틀렸어요. 고쳐 봐요.' }],
      host: [
        {
          from: 'sungho',
          text: 'DB 쪽은 멀쩡해요. 다시 띄워서 오류가 바뀌는지 봐요. 오류가 바뀌면 한 걸음 나아간 거예요.',
        },
      ],
      port: [
        {
          from: 'sungho',
          text: '6432 는 다음 주에 깔 pgbouncer 자리예요. 방화벽은 미리 열어 뒀는데 아직 아무도 안 들어요. 지금은 postgres 5432 로 바로 붙어요.',
        },
      ],
      restart: [
        {
          from: 'devil',
          text: '살았네. ~/oncall/db/update.md 에 정리해. 원인에 "무슨 실패였는지" 꼭 쓰고.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '"DB 가 안 돼요" 가 아니라 "이름 오타였고 방화벽은 정상" 이라고 쓰는 사람, 그게 미들이야.',
      },
      { from: 'angel', text: '오류가 바뀔 때마다 한 칸씩 좁혀 간 거, 정말 좋았어요!' },
    ],
  },
}
