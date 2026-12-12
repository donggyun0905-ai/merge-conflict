import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import { hostRoot } from '../../net/hosts'
import { SSH_DIR } from '../../net/ssh'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 서버 접속 (docs/GAPS_PLAN.md G-4b, 주니어, before `api-timeout-logs`), taught by 오태식:
 * make a key pair, put the public key on the bastion and (through it) on web-01, log in to web-01
 * and ask its name, then copy its API log home with scp. Judged by the files on the servers, the
 * copied log and the command log, so the server admin app's 서버 목록 tab counts too.
 */
export const EDU_SSH_DIR = `${HOME}/edu-ssh`
const LOG = '/var/log/commute-api/app.log'
const PUB = `${SSH_DIR}/id_ed25519.pub`

async function prepare(disk: Disk, fresh: boolean) {
  await disk.mkdirp(EDU_SSH_DIR)
  if (!fresh) return
  // Practice starts with no key and no server knowing it.
  for (const f of [`${SSH_DIR}/id_ed25519`, PUB, `${EDU_SSH_DIR}/app.log`])
    if (await disk.exists(f)) await disk.pfs.unlink(f)
  for (const h of ['bastion', 'web-01']) {
    const keys = `${hostRoot(h)}${SSH_DIR}/authorized_keys`
    if (await disk.exists(keys)) await disk.pfs.unlink(keys)
  }
}

async function myKey(ws: Workspace): Promise<string | null> {
  if (!(await ws.disk.exists(PUB))) return null
  return (await ws.disk.readText(PUB)).trim().split(/\s+/).slice(0, 2).join(' ')
}

async function keyedOn(ws: Workspace, host: string): Promise<boolean> {
  const key = await myKey(ws)
  const file = `${hostRoot(host)}${SSH_DIR}/authorized_keys`
  if (!key || !(await ws.disk.exists(file))) return false
  return (await ws.disk.readText(file)).includes(key)
}

const loggedIn = async (ws: Workspace) =>
  ranCommand(ws, ['shell'], /^\[web-01\] hostname\b/) || ranCommand(ws, ['shell'], /^ssh\b.*\bweb-01\b.*\bhostname\b/)

async function copied(ws: Workspace): Promise<boolean> {
  const file = `${EDU_SSH_DIR}/app.log`
  const server = `${hostRoot('web-01')}${LOG}`
  if (!(await ws.disk.exists(file)) || !(await ws.disk.exists(server))) return false
  return (await ws.disk.readText(file)) === (await ws.disk.readText(server))
}

export const sshTraining: MissionDef = {
  id: 'edu-ssh-basics',
  title: '기초 교육: 서버 접속 (ssh · 키 · bastion · scp)',
  summary:
    '내 키 한 쌍을 만들고, 공개 키를 bastion 과 web-01 에 등록한 뒤, bastion 을 거쳐 web-01 에 들어가 hostname 을 확인하고, scp 로 API 로그를 ~/edu-ssh 로 가져온다.',
  rank: '주니어',
  skill: 'Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-ssh',
  names: ['bastion', 'web-01', EDU_SSH_DIR],
  parSeconds: 360,
  parCommands: 6,

  setup: (disk) => prepare(disk, true),
  prepareWork: (disk) => prepare(disk, false),

  steps: [
    {
      id: 'key',
      label: '내 키 한 쌍 만들기 (ssh-keygen)',
      hint: "`ssh-keygen -t ed25519 -N ''`. ~/.ssh/id_ed25519 (개인 키) 와 id_ed25519.pub (공개 키) 가 생겨요.",
      gui: '바탕화면 **서버 관리** → `서버 목록` 탭 → `내 키 만들기`.',
      check: async (ws) => !!(await myKey(ws)),
    },
    {
      id: 'bastion',
      label: '공개 키를 bastion 에 등록하기',
      hint: '`ssh-copy-id bastion`. 공개 키 (.pub) 가 bastion 의 ~/.ssh/authorized_keys 에 들어가요.',
      gui: '서버 관리 → `서버 목록` 탭 → bastion 줄의 `키 등록`.',
      check: (ws) => keyedOn(ws, 'bastion'),
    },
    {
      id: 'web',
      label: 'bastion 을 거쳐 web-01 에도 키 등록하기',
      hint: '`ssh-copy-id web-01` 은 시간 초과가 나요 (안쪽 서버). `ssh-copy-id -J bastion web-01` 로 bastion 을 거쳐요.',
      gui: '서버 관리 → `서버 목록` 탭 → web-01 줄의 `키 등록` (bastion 을 거쳐 가요).',
      check: (ws) => keyedOn(ws, 'web-01'),
      stuck: async (ws) =>
        ranCommand(ws, ['shell'], /^ssh-copy-id\s+web-01\b/) && !(await keyedOn(ws, 'web-01'))
          ? 'web-01 은 PC 에서 바로 안 열려요. `ssh-copy-id -J bastion web-01` 처럼 bastion 을 거쳐요.'
          : null,
    },
    {
      id: 'login',
      label: 'web-01 에 들어가 hostname 확인하기',
      hint: '`ssh -J bastion web-01` 로 들어가면 프롬프트가 `dev@web-01` 로 바뀌어요. `hostname` 을 치고 `exit` 로 나와요. (한 줄로: `ssh -J bastion web-01 hostname`)',
      gui: '서버 관리 → `서버 목록` 탭 → web-01 줄의 `접속` → 터미널 탭에서 `hostname`, 다 보면 `exit`.',
      check: loggedIn,
    },
    {
      id: 'scp',
      label: `web-01 의 ${LOG} 를 ~/edu-ssh 로 가져오기 (scp)`,
      hint: `\`scp -J bastion web-01:${LOG} ~/edu-ssh/\`. \`서버:경로\` 쪽이 서버예요. 서버 안에 있다면 먼저 \`exit\`.`,
      gui: `서버 관리 → \`터미널\` 탭 (PC 에서) 에 \`scp -J bastion web-01:${LOG} ~/edu-ssh/\`.`,
      check: copied,
      stuck: async (ws) =>
        ranCommand(ws, ['shell'], /^\[web-01\] scp\b/)
          ? 'scp 는 내 PC 에서 쳐요. 서버 안에서 치면 서버끼리 복사돼요. `exit` 로 나와서 다시.'
          : null,
    },
  ],

  solution: [
    {
      title: '키 만들기 · 등록',
      commands: ["ssh-keygen -t ed25519 -N ''", 'ssh bastion', 'ssh-copy-id bastion'],
      text: '회사 서버는 비밀번호 대신 키로 들어간다. 개인 키는 내 PC 에만 (권한 600), 서버에는 공개 키 (.pub) 를 등록한다. 등록 전에는 `Permission denied (publickey)`.',
    },
    {
      title: '안쪽 서버',
      commands: ['ssh-copy-id web-01', 'ssh-copy-id -J bastion web-01'],
      text: 'web-01 · batch-01 · db-01 은 회사 안쪽에 있어서 PC 에서 바로 가면 `Connection timed out`. 밖으로 열린 문은 bastion 하나뿐이고, -J (ProxyJump) 로 거쳐 간다.',
    },
    {
      title: '들어가기',
      commands: ['ssh -J bastion web-01', 'hostname', 'tail -n 2 /var/log/nginx/access.log', 'exit'],
      text: '들어가면 프롬프트가 dev@web-01 로 바뀐다. 그동안 친 명령은 web-01 에서 돈다. 다 보면 exit.',
    },
    {
      title: '파일 가져오기',
      commands: [`scp -J bastion web-01:${LOG} ~/edu-ssh/`, 'tail -n 1 ~/edu-ssh/app.log'],
      text: 'scp 는 ssh 와 같은 키 · 같은 길로 복사한다. 서버 로그를 가져와 내 PC 에서 천천히 grep 한다. 운영 서버에서 오래 머물지 않는 습관.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '이제 로그를 서버에서 직접 봐야 할 때가 와요. 서버 접속 교육은 {{taesik}} 님이 해 줄 거예요!',
      },
      {
        from: 'taesik',
        text: '오태식입니다. 서버는 비밀번호 말고 키로 들어가요. 먼저 내 키를 만들고, 밖에서 들어오는 문인 bastion 에 등록부터 해요.',
      },
    ],
    steps: {
      key: [{ from: 'taesik', text: '확장자 없는 쪽이 개인 키예요. 그건 절대 밖으로 안 보내요. 서버에는 .pub 만.' }],
      bastion: [
        {
          from: 'taesik',
          text: '좋아요. 이제 web-01. 그냥 가면 막혀요. 안쪽 서버는 bastion 을 거쳐야 해요 (-J bastion).',
        },
      ],
      web: [
        {
          from: 'taesik',
          text: '들어가 봐요. 프롬프트가 바뀌는지 꼭 봐요. 지금 어느 서버에서 치는지가 제일 중요해요.',
        },
      ],
      login: [
        {
          from: 'taesik',
          text: '나왔으면 마지막. API 로그를 내 PC 로 가져와요. 운영 서버에 오래 있지 않는 게 습관이에요.',
        },
      ],
    },
    complete: [
      {
        from: 'taesik',
        text: '서버 접속 끝. 키 한 쌍, bastion, 프롬프트 확인, scp. 다음 로그 업무부터는 이걸로 서버에 가요.',
      },
    ],
  },
}
