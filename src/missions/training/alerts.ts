import { AM_CONF, DEFAULT_AM, parseAm, readAm, receiversFor } from '../../metrics/alertmanager'
import { readChecks } from '../../metrics/cli'
import { RULES_DIR, evalRule, parseRules, readLoaded, reload } from '../../metrics/rules'
import type { AlertRule } from '../../metrics/rules'
import { allSeries, nowSec, readEnv } from '../../metrics/series'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 알림 (docs/GAPS_PLAN.md G-5b, 시니어, before `gateway-rate-limit`), taught by 오태식:
 * the team's rules file already has a noisy HighLoad rule (no `for`, it fired 12+ times in the hour).
 * Add a disk rule that pages, check and reload, quiet HighLoad with `for: 5m`, and send page alerts
 * to the on-call receiver in Alertmanager. Judged by the files, what Prometheus has loaded, the
 * promtool check log and the command log.
 */
export const FILE = `${RULES_DIR}/batch.yml`

export const STARTER = `# 배치 서버 알림 (오태식) · 고치면: promtool check rules → curl -X POST http://prometheus:9090/-/reload
groups:
  - name: batch
    rules:
      - alert: HighLoad
        expr: node_load1{instance="batch-01:9100"} > 4
        labels:
          severity: warning
        annotations:
          summary: "batch-01 부하가 4 를 넘었어요"
`

async function prepare(disk: Disk) {
  await disk.mkdirp(RULES_DIR)
  await disk.writeText(FILE, STARTER)
  await disk.mkdirp(AM_CONF.slice(0, AM_CONF.lastIndexOf('/')))
  await disk.writeText(AM_CONF, DEFAULT_AM)
  await reload(disk)
}

const onDisk = async (ws: Workspace): Promise<AlertRule[]> => {
  try {
    return parseRules(await ws.disk.readText(FILE), FILE)
  } catch {
    return []
  }
}
const loaded = async (ws: Workspace) => (await readLoaded(ws.disk)).rules
const series = async (ws: Workspace) => allSeries(await readEnv(ws.disk))

/** A disk rule that pages and fires for batch-01 (19% free) now. */
async function diskRuleOk(ws: Workspace, rules: AlertRule[]) {
  const s = await series(ws)
  return rules.some((r) => {
    if (!/node_filesystem_avail_bytes/.test(r.expr) || r.labels.severity !== 'page') return false
    const st = evalRule(s, nowSec(), r)
    return !st.error && st.alerts.some((a) => a.labels.instance === 'batch-01:9100')
  })
}

async function quiet(ws: Workspace, rules: AlertRule[]) {
  const r = rules.find((x) => x.alert === 'HighLoad')
  if (!r || r.for < 300) return false
  // Still about the load (the threshold not raised out of the way).
  if (!/node_load1/.test(r.expr)) return false
  return evalRule(await series(ws), nowSec(), r).firings === 0
}

export const alertsTraining: MissionDef = {
  id: 'edu-alerts-basics',
  title: '기초 교육: 알림 규칙 (Prometheus · Alertmanager)',
  summary:
    '배치 서버 알림 규칙 파일에 디스크 알림을 더하고, promtool 로 검사한 뒤 Prometheus 를 다시 읽게 하고, 한 시간에 12번 울리는 부하 알림에 for: 5m 을 붙이고, 사람을 깨우는 page 알림은 온콜로 가게 Alertmanager 경로를 더한다.',
  rank: '시니어',
  skill: 'Prometheus · 알림 · Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'incident-alerts',
  names: [FILE, AM_CONF],
  parSeconds: 720,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'rule',
      label: '디스크 알림 DiskAlmostFull 을 더하고 promtool 로 검사',
      hint: `\`code ${FILE}\` (또는 vim) 에서 rules 아래에 \`- alert: DiskAlmostFull\`, \`expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.2\`, \`for: 5m\`, \`labels: {severity: page}\`. 들여쓰기는 HighLoad 와 같게. 저장 → \`promtool check rules ${FILE}\` 가 \`SUCCESS: 2 rules found\`.`,
      gui: `**코드** 앱에서 \`${FILE}\` 를 고치고, 문서 작업실 \`알림\` 탭 \`규칙 검사\`.`,
      check: async (ws) => {
        if (!(await diskRuleOk(ws, await onDisk(ws)))) return false
        // Checked after the last save.
        const saved = (await ws.disk.pfs.stat(FILE)).mtimeMs
        return (await readChecks(ws.disk)).some(
          (c) => c.ok && c.time >= saved && c.files.some((f) => f.endsWith('batch.yml') || f.includes('*')),
        )
      },
      stuck: async (ws) => {
        const checks = await readChecks(ws.disk)
        if (checks.at(-1)?.ok === false)
          return 'promtool 이 FAILED 를 냈어요. 줄 번호 · 들여쓰기 (스페이스 두 칸씩) · 식의 괄호를 봐요.'
        const rules = await onDisk(ws)
        const d = rules.find((r) => /node_filesystem_avail_bytes/.test(r.expr))
        if (d && d.labels.severity !== 'page') return '디스크가 차면 사람을 깨워야 해요. labels 에 severity: page.'
        return null
      },
    },
    {
      id: 'reload',
      label: 'Prometheus 다시 읽기 (reload) → 디스크 알림이 울리는지 보기',
      hint: "`curl -X POST http://prometheus:9090/-/reload` → `curl -s http://prometheus:9090/api/v1/alerts | jq '.data.alerts[] | {a: .labels.alertname, s: .state, i: .labels.instance}'`. batch-01 디스크가 19% 남아서 firing 이에요. 파일만 저장하면 Prometheus 는 몰라요.",
      gui: '문서 작업실 `알림` 탭 `규칙 다시 읽기`. DiskAlmostFull 이 "울림".',
      check: async (ws) => diskRuleOk(ws, await loaded(ws)),
    },
    {
      id: 'for',
      label: 'HighLoad 에 for: 5m 을 붙여 깜빡임 없애기 (다시 읽기까지)',
      hint: 'HighLoad 는 `for` 가 없어 batch-01 이 5분마다 1분씩 튈 때마다 울려요 (알림 탭에 "지난 1시간 12번"). `for: 5m` 을 expr 아래에 더하고 → check → reload. 울린 횟수가 0 이 돼요.',
      gui: '**코드** 앱에서 고치고 알림 탭 `규칙 검사` → `규칙 다시 읽기`.',
      check: async (ws) => quiet(ws, await loaded(ws)),
      stuck: async (ws) => {
        const file = (await onDisk(ws)).find((r) => r.alert === 'HighLoad')
        const live = (await loaded(ws)).find((r) => r.alert === 'HighLoad')
        if (file && file.for >= 300 && (!live || live.for < 300))
          return '파일은 고쳤어요. 다시 읽어야 (curl -X POST …/-/reload) Prometheus 에 들어가요.'
        if (file && /> *([7-9]|\d\d)/.test(file.expr))
          return '임계값을 올리면 진짜 높은 부하도 놓쳐요. 4 는 두고 for: 5m 으로 "5분 넘게 계속" 일 때만 울리게 해요.'
        return null
      },
    },
    {
      id: 'route',
      label: 'severity=page 는 oncall-pager 로 가게 Alertmanager 경로 더하기',
      hint: `\`code ${AM_CONF}\` 의 \`routes: []\` 를 \`routes:\` 아래 \`- matchers: ['severity="page"']\` · \`receiver: oncall-pager\` 로. \`amtool check-config ${AM_CONF}\` → \`amtool config routes test severity=page\` 가 oncall-pager, \`severity=warning\` 은 team-alerts.`,
      gui: '**코드** 앱에서 alertmanager.yml 을 고치고 터미널에서 amtool 두 줄. 알림 탭의 "→ 받는 곳" 도 바뀌어요.',
      check: async (ws) => {
        try {
          const c = parseAm(await readAm(ws.disk))
          return (
            receiversFor(c, { severity: 'page' }).join() === 'oncall-pager' &&
            receiversFor(c, { severity: 'warning' }).join() === 'team-alerts' &&
            ranCommand(ws, ['shell'], /amtool config routes test/)
          )
        } catch {
          return false
        }
      },
      stuck: async (ws) => {
        try {
          const c = parseAm(await readAm(ws.disk))
          if (receiversFor(c, { severity: 'warning' }).join() === 'oncall-pager')
            return 'warning 도 온콜로 가요. 루트 receiver 는 team-alerts 그대로 두고, page 만 고르는 경로를 routes 에 더해요.'
        } catch (e) {
          return `alertmanager.yml 이 깨졌어요: ${(e as Error).message}`
        }
        return null
      },
    },
  ],

  solution: [
    {
      title: '디스크 알림',
      commands: [`promtool check rules ${FILE}`],
      edit: {
        file: FILE,
        find: `          summary: "batch-01 부하가 4 를 넘었어요"
`,
        replace: `          summary: "batch-01 부하가 4 를 넘었어요"
      - alert: DiskAlmostFull
        expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.2
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} 디스크가 20% 밑"
`,
      },
      text: '고치기 전 파일은 1 rules found. 다음 단계에서 고친 파일을 다시 검사한다.',
    },
    {
      title: '검사 · 다시 읽기',
      commands: [
        `promtool check rules ${FILE}`,
        'curl -X POST http://prometheus:9090/-/reload',
        "curl -s http://prometheus:9090/api/v1/alerts | jq '.data.alerts[] | {a: .labels.alertname, s: .state}'",
      ],
      edit: {
        file: FILE,
        find: `        expr: node_load1{instance="batch-01:9100"} > 4
`,
        replace: `        expr: node_load1{instance="batch-01:9100"} > 4
        for: 5m
`,
      },
      text: 'Prometheus 는 reload 해야 규칙 파일을 다시 읽는다. batch-01 디스크 알림이 firing. 그다음 HighLoad 에 for: 5m.',
    },
    {
      title: 'for 반영',
      commands: [`promtool check rules ${FILE}`, 'curl -X POST http://prometheus:9090/-/reload'],
      edit: {
        file: AM_CONF,
        find: '  routes: []                     # 여기에 심각도별 경로를 더해요',
        replace: `  routes:
    - matchers: ['severity="page"']
      receiver: oncall-pager`,
      },
      text: '1분짜리 튐은 for 5분을 못 채워 Pending 에서 끝난다. 그다음 page 를 온콜로 보내는 경로.',
    },
    {
      title: '경로',
      commands: [
        `amtool check-config ${AM_CONF}`,
        'amtool config routes test severity=page',
        'amtool config routes test severity=warning',
      ],
      text: 'Alertmanager 는 위에서부터 맞는 경로를 찾고, 없으면 루트 receiver (team-alerts) 로 보낸다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '알림은 장애를 제일 먼저 알려 주는 거예요. {{taesik}} 님이 배치 서버 알림을 같이 정리하재요!',
      },
      {
        from: 'taesik',
        text: '배치 서버 부하 알림이 한 시간에 열 번 넘게 울려서 다들 꺼 놨어요. 그러다 디스크가 차는 걸 아무도 몰랐고요. 오늘 둘 다 고쳐요.',
      },
    ],
    steps: {
      reload: [
        {
          from: 'taesik',
          text: 'batch-01 디스크 19%. 이게 진짜 알림이에요. 파일만 고치고 reload 를 빼먹는 일이 많아요.',
        },
      ],
      for: [{ from: 'taesik', text: '0번. 이제 HighLoad 가 울리면 진짜 5분 넘게 높은 거예요.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: '디스크는 새벽에도 깨우고, 부하는 방에만. 울려도 할 일이 없는 알림은 지우는 게 맞아요.',
      },
    ],
  },
}
