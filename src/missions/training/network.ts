import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { lookup } from '../../net/hosts'
import { DEFAULT_UFW, inRange, netLog, readUfw, resetUfw, tcp } from '../../net/network'
import { installKey } from '../../net/ssh'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 네트워크 (docs/GAPS_PLAN.md G-4c, 미들, before `slow-endpoint-report`), taught by 오태식:
 * last night someone tidied db-01's firewall and web-01's line for PostgreSQL went with it. Find where
 * it breaks one tool at a time: the path from the PC (ping), the name (dig), the port from web-01
 * (nc, timed out), what db-01 listens on (ss), then one firewall line that lets web-01 in, and only
 * web-01. Judged by what the tools answered (net/network.ts) and db-01's firewall.
 */

const WEB_IP = '10.20.1.11'
/** db-01's firewall with web-01's line gone (the night's mistake). */
const BROKEN = (DEFAULT_UFW['db-01'] ?? []).filter((r) => r.from !== WEB_IP)

async function prepare(disk: Disk) {
  await installKey(disk, ['bastion', 'web-01', 'db-01'])
  await resetUfw(disk, 'db-01', BROKEN)
}

const saw = (ws: Workspace, test: (e: ReturnType<typeof netLog>[number]) => boolean) => netLog(ws).some(test)

const dbOpenFromWeb = async (ws: Workspace) => (await tcp(ws.disk, 'web-01', lookup('db-01')!, 5432)) === 'open'

/** The rule that opened it lets web-01 in without opening 5432 to everyone. */
async function narrow(ws: Workspace) {
  const u = await readUfw(ws.disk, 'db-01')
  return !u.rules.some(
    (r) => r.port === 5432 && r.action === 'allow' && (r.from === 'any' || r.from === '10.20.0.0/16'),
  )
}

export const networkTraining: MissionDef = {
  id: 'edu-network-basics',
  title: '기초 교육: 네트워크 (ping · dig · nc · ss · ufw)',
  summary:
    'web-01 에서 DB 에 안 붙는다는 연락. ping 으로 길, dig 로 이름, web-01 에서 nc 로 5432 포트, db-01 에서 ss 로 듣는 포트를 차례로 보고, db-01 방화벽에 web-01 만 허용하는 규칙을 더한다.',
  rank: '미들',
  skill: 'Linux · 네트워크',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-network',
  names: ['db-01', 'web-01', '5432'],
  parSeconds: 420,
  parCommands: 8,

  async setup(disk) {
    await prepare(disk)
  },
  async prepareWork(disk) {
    await prepare(disk)
  },

  steps: [
    {
      id: 'ping',
      label: 'PC 에서 ping 으로 bastion 과 db-01 보기',
      hint: '`ping -c 3 bastion` 은 답이 오고, `ping -c 3 db-01` 은 100% packet loss. 안쪽 서버는 PC 에서 길이 없어요 (ssh 와 같아요).',
      gui: '**터미널** 앱에서 `ping -c 3 bastion` 다음 `ping -c 3 db-01`.',
      check: async (ws) => saw(ws, (e) => e.tool === 'ping' && e.from === null && e.target === 'db-01'),
    },
    {
      id: 'dig',
      label: 'dig 로 db-01 의 IP 확인하기',
      hint: '`dig +short db-01.dativus.internal` → `10.20.3.31`. 이름은 잘 풀려요 (DNS 문제는 아님).',
      gui: '터미널 앱에서 `dig +short db-01.dativus.internal`.',
      check: async (ws) => saw(ws, (e) => e.tool === 'dig' && /^db-01/.test(e.target) && e.result !== 'NXDOMAIN'),
    },
    {
      id: 'nc',
      label: 'web-01 에서 nc 로 db-01 5432 포트 보기',
      hint: '`ssh -J bastion web-01 nc -zv -w 3 db-01 5432` (또는 web-01 에 들어가서 `nc -zv -w 3 db-01 5432`). 기다리다 timed out 이면 길이 막힌 거예요.',
      gui: '**서버 관리** 앱 → `서버 목록` → web-01 `접속` → 터미널 탭에서 `nc -zv -w 3 db-01 5432`.',
      check: async (ws) =>
        saw(ws, (e) => e.tool === 'nc' && e.from === 'web-01' && e.target === 'db-01:5432' && e.result === 'timeout'),
      stuck: async (ws) =>
        saw(ws, (e) => e.tool === 'nc' && e.from === null && e.target === 'db-01:5432')
          ? 'PC 에서는 db-01 로 길이 아예 없어요. web-01 에서 쳐야 해요: ssh -J bastion web-01 nc -zv -w 3 db-01 5432'
          : null,
    },
    {
      id: 'ss',
      label: 'db-01 에서 ss 로 듣는 포트 보기',
      hint: '`ssh -J bastion db-01 ss -tlnp`. postgres 가 `0.0.0.0:5432` 로 듣고 있으면 꺼진 게 아니에요 (꺼졌다면 refused).',
      gui: '서버 관리 앱 → `서버 목록` → db-01 `접속` → 터미널 탭에서 `ss -tlnp`.',
      check: async (ws) => saw(ws, (e) => e.tool === 'ss' && e.from === 'db-01'),
    },
    {
      id: 'ufw',
      label: 'db-01 방화벽에 web-01 만 5432 허용하고 다시 nc 로 확인하기',
      hint: `\`ssh -J bastion db-01 sudo ufw status numbered\` 로 규칙을 보고 \`ssh -J bastion db-01 sudo ufw allow from ${WEB_IP} to any port 5432\`. 그다음 web-01 에서 다시: \`ssh -J bastion web-01 nc -zv db-01 5432\` → succeeded.`,
      gui: `서버 관리 앱의 db-01 터미널 탭에서 \`sudo ufw allow from ${WEB_IP} to any port 5432\`, web-01 탭에서 \`nc -zv db-01 5432\`.`,
      check: async (ws) =>
        (await dbOpenFromWeb(ws)) &&
        (await narrow(ws)) &&
        saw(ws, (e) => e.tool === 'nc' && e.from === 'web-01' && e.target === 'db-01:5432' && e.result === 'open'),
      stuck: async (ws) => {
        if (!(await narrow(ws)))
          return `5432 를 너무 넓게 열었어요. 그 규칙은 지우고 (sudo ufw status numbered → sudo ufw delete 번호) web-01 (${WEB_IP}) 만 허용해요.`
        if (await dbOpenFromWeb(ws)) return '규칙은 됐어요. web-01 에서 nc -zv db-01 5432 로 succeeded 를 확인해요.'
        const u = await readUfw(ws.disk, 'db-01')
        if (u.rules.some((r) => r.port === 5432 && inRange('10.20.3.31', r.from) && !inRange(WEB_IP, r.from)))
          return `from 에는 붙는 쪽 (web-01, ${WEB_IP}) 의 주소를 써요. db-01 자기 주소가 아니에요.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '길과 이름',
      commands: ['ping -c 2 bastion', 'ping -c 2 db-01', 'dig +short db-01.dativus.internal'],
      text: 'PC 에서 안쪽 서버로는 길이 없다 (bastion 만 열려 있다). 이름은 DNS 가 10.20.3.31 로 잘 푼다. 이름 문제는 아니다.',
    },
    {
      title: '포트',
      commands: ['ssh -J bastion web-01 nc -zv -w 3 db-01 5432', 'ssh -J bastion db-01 ss -tlnp'],
      text: 'web-01 에서 5432 가 timed out. 그런데 db-01 의 postgres 는 0.0.0.0:5432 로 듣고 있다. 프로그램은 살아 있고, 그 사이 (방화벽) 가 버리고 있다.',
    },
    {
      title: '방화벽 한 줄',
      commands: [
        'ssh -J bastion db-01 sudo ufw status numbered',
        `ssh -J bastion db-01 sudo ufw allow from ${WEB_IP} to any port 5432`,
        'ssh -J bastion web-01 nc -zv db-01 5432',
      ],
      text: '규칙은 필요한 곳만 연다. 어디서든 (ufw allow 5432) 열면 사내 아무 PC 에서나 운영 DB 포트에 붙을 수 있게 된다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '아침부터 web-01 에서 DB 에 안 붙는대요. {{taesik}} 님이 네트워크 보는 법을 알려 줄 거예요!',
      },
      {
        from: 'taesik',
        text: '오태식입니다. 어젯밤 db-01 방화벽 정리하다 뭔가 빠진 것 같아요. 바로 고치지 말고 하나씩 봅시다. 먼저 PC 에서 ping.',
      },
    ],
    steps: {
      ping: [{ from: 'taesik', text: 'db-01 은 PC 에서 원래 안 보여요. 길이 없어요. 이름은 맞게 풀리나 dig.' }],
      dig: [{ from: 'taesik', text: '이름은 멀쩡하네요. 이제 실제로 붙는 쪽, web-01 에서 nc 로 5432.' }],
      nc: [{ from: 'taesik', text: '기다리다 timed out. 꺼진 거면 refused 가 바로 와요. db-01 이 듣고 있는지 ss.' }],
      ss: [{ from: 'taesik', text: 'postgres 는 듣고 있어요. 그럼 남은 건 방화벽. web-01 만 열어 주세요.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: '이름, 길, 포트. 이 순서면 어디서 끊겼는지 금방 나와요. 방화벽은 필요한 곳만. 수고했어요.',
      },
    ],
  },
}
