import git from 'isomorphic-git'
import { HOME, REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { COWORKER, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { CONF, LOG_DIR, ensureServer, readState, restartService } from '../terminal/server'
import type { Workspace } from '../terminal/workspace'
import { fileInCommit } from './helpers'
import type { MissionDef } from './types'

export const AUTH_LOG = `${LOG_DIR}/auth.log`
export const BRANCH = 'feat/member-login'
export const AUTH_JAVA = 'src/AuthService.java'
export const ATTACKERS_FILE = `${HOME}/attackers.txt`
export const BLOCK_KEY = 'security.blocked-ips'
/** Failed logins from one address at or above this many count as an attack. */
export const ATTACK_THRESHOLD = 20

/** Addresses that hammered the login API overnight, with how many failed logins each. */
export const ATTACKERS: [ip: string, failures: number][] = [
  ['203.0.113.7', 84],
  ['198.51.100.23', 41],
  ['203.0.113.99', 26],
]
/** Real members: a few typos each, never near the threshold. */
const MEMBERS: [ip: string, user: string][] = [
  ['211.36.142.18', 'jiwoo'],
  ['121.165.20.4', 'minseo'],
  ['59.10.88.201', 'hyunwoo'],
  ['175.223.11.9', 'seoyeon'],
  ['112.170.3.77', 'doyun'],
  ['220.85.140.32', 'haeun'],
  ['61.74.12.150', 'junho'],
  ['14.52.230.6', 'yerin'],
]
export const memberIps = MEMBERS.map(([ip]) => ip)

const USERS = ['admin', 'test', 'root', 'kim1234', 'master', 'user01', 'manager', 'guest']
const INJECTION = "admin'--"

/** Last night's login log: members logging in, three addresses trying passwords, and one injection that got in. */
export function authLog(): string {
  type Ev = { t: number; line: (ts: string) => string }
  const events: Ev[] = []
  const at = (i: number, spread: number, offset: number) => offset + ((i * 7919) % spread)
  ATTACKERS.forEach(([ip, n], a) => {
    for (let i = 0; i < n; i++) {
      const user = USERS[(i + a) % USERS.length]
      events.push({
        t: at(i, 3600 * 4, 3600 * 2 + a * 900),
        line: (ts) => `${ts} WARN  AuthController - login failed user=${user} ip=${ip}`,
      })
    }
  })
  MEMBERS.forEach(([ip, user], m) => {
    const fails = m % 3
    for (let i = 0; i < fails; i++)
      events.push({
        t: 3600 * 7 + m * 300 + i * 20,
        line: (ts) => `${ts} WARN  AuthController - login failed user=${user} ip=${ip}`,
      })
    events.push({
      t: 3600 * 7 + m * 300 + fails * 20 + 15,
      line: (ts) => `${ts} INFO  AuthController - login ok user=${user} ip=${ip}`,
    })
  })
  events.push({
    t: 3600 * 5 + 1234,
    line: (ts) => `${ts} INFO  AuthController - login ok user=${INJECTION} ip=203.0.113.99`,
  })
  events.sort((a, b) => a.t - b.t)
  const stamp = (s: number) =>
    `2026-12-07 ${[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':')}`
  return events.map((e) => e.line(stamp(e.t))).join('\n') + '\n'
}

/** The addresses in `security.blocked-ips` of a properties text. */
export function blockedIps(conf: string): string[] {
  const m = conf.match(new RegExp(`^\\s*${BLOCK_KEY.replace(/\./g, '\\.')}\\s*=(.*)$`, 'm'))
  return m
    ? m[1]!
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
}

const blocksExactlyAttackers = (ips: string[]) =>
  ATTACKERS.every(([ip]) => ips.includes(ip)) && !ips.some((ip) => memberIps.includes(ip))

export const AUTH_VULNERABLE = `package kr.dativus.commute;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
    private final JdbcTemplate jdbc;
    private final MemberMapper memberMapper = new MemberMapper();

    public AuthService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** 아이디 · 비밀번호가 맞으면 회원을, 아니면 예외를 던진다. */
    public Member login(String username, String password) {
        String sql = "SELECT * FROM members WHERE username = '" + username + "' AND password_hash = '" + hash(password) + "'";
        return jdbc.queryForObject(sql, memberMapper);
    }

    private String hash(String password) {
        return Passwords.sha256(password);
    }
}
`

const LOGIN_VULNERABLE = `        String sql = "SELECT * FROM members WHERE username = '" + username + "' AND password_hash = '" + hash(password) + "'";
        return jdbc.queryForObject(sql, memberMapper);`

const LOGIN_FIXED = `        // 사용자가 보낸 값은 SQL 글자에 이어 붙이지 않고 ? 자리에 값으로만 넘긴다.
        String sql = "SELECT * FROM members WHERE username = ? AND password_hash = ?";
        return jdbc.queryForObject(sql, memberMapper, username, hash(password));`

/** No user input glued into the SQL text, and the query takes ? parameters. */
export function authSafe(text: string | null): boolean {
  if (!text) return false
  if (/\+\s*username\s*\+|'"\s*\+/.test(text)) return false
  return /username\s*=\s*\?/.test(text) && /queryForObject\([^)]*username/.test(text)
}

/** The night's attack: the log on the server, the login code on 박지훈 대리's branch, a blocklist setting not yet used. */
async function prepare(disk: Disk) {
  await disk.mkdirp(HOME)
  await ensureServer(disk)
  if (!(await disk.exists(AUTH_LOG))) await disk.writeText(AUTH_LOG, authLog())
  const conf = await disk.readText(CONF)
  if (!new RegExp(`^${BLOCK_KEY.replace(/\./g, '\\.')}=`, 'm').test(conf))
    await disk.writeText(CONF, conf.replace(/\n?$/, '\n') + `${BLOCK_KEY}=\n`)
  if (!(await branchExists(disk, BRANCH)))
    await commitToBranch(disk, {
      branch: BRANCH,
      files: { [AUTH_JAVA]: AUTH_VULNERABLE },
      message: 'feat: 회원 로그인 API',
      author: COWORKER,
      isoDate: '2026-11-28T18:20:00+09:00',
    })
}

async function attackersListed(ws: Workspace): Promise<boolean> {
  let text: string
  try {
    text = await ws.disk.readText(ATTACKERS_FILE)
  } catch {
    return false
  }
  const ips = text
    .split('\n')
    .map((l) => l.match(/\d{1,3}(?:\.\d{1,3}){3}/)?.[0])
    .filter((ip): ip is string => !!ip)
  return ips.length === ATTACKERS.length && blocksExactlyAttackers(ips)
}

async function blocked(ws: Workspace): Promise<boolean> {
  const s = await readState(ws.disk)
  return s.status === 'active' && blocksExactlyAttackers(blockedIps(s.config))
}

async function patchPushed(ws: Workspace): Promise<boolean> {
  for (const p of ws.pushes) {
    if (p.branch === 'main') continue
    if (!authSafe(await fileInCommit(ws, p.oid, AUTH_JAVA))) continue
    const { commit } = await git.readCommit({ fs: ws.disk.fs, dir: REPO_DIR, oid: p.oid })
    if (/^(fix|security)(\(.+\))?:/.test(commit.message)) return true
  }
  return false
}

const COUNT_IPS = `python3 -c "import re, collections; c = collections.Counter(re.search(r'ip=(\\S+)', l).group(1) for l in open('${AUTH_LOG}') if 'login failed' in l); [print(ip) for ip, n in c.most_common() if n >= ${ATTACK_THRESHOLD}]" > ~/attackers.txt`

export const loginAttack: MissionDef = {
  id: 'login-brute-force',
  title: '로그인 공격 — 비밀번호 대입 · SQL 인젝션',
  summary: '밤새 로그인 API에 비밀번호 대입 공격이 들어왔고, 한 번은 뚫렸다. 공격 IP를 찾아 막고, 뚫린 구멍을 막는다.',
  rank: '미들',
  skill: 'Python · Linux · 보안',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'security-login',
  names: ['~/attackers.txt'],
  parSeconds: 600,
  parCommands: 14,

  async setup(disk) {
    await seedCommuteApp(disk)
    await prepare(disk)
  },
  prepareWork: prepare,

  steps: [
    {
      id: 'find',
      label: `로그인 실패가 ${ATTACK_THRESHOLD}번 이상인 IP 만 ~/attackers.txt 에 한 줄씩`,
      hint: '실패 줄을 IP 별로 세야 해요. 파이썬 `collections.Counter` 가 딱이에요. `python3 -c "…" > ~/attackers.txt` 또는 `code ~/count_ips.py` 로 짧은 스크립트를 써요. 정상 회원은 몇 번 틀릴 뿐이에요.',
      check: attackersListed,
    },
    {
      id: 'block',
      label: '공격 IP 를 차단 설정에 넣고 서버 재시작',
      hint: '`code /srv/commute-api/application.properties` 에서 `security.blocked-ips=` 뒤에 쉼표로 이어 적고 저장 → `systemctl restart commute-api`. 정상 회원 IP 는 넣으면 안 돼요.',
      check: blocked,
    },
    {
      id: 'patch',
      label: '로그인 SQL 인젝션 구멍을 막아 fix 브랜치로 올리기',
      hint: `\`grep "login ok" ${AUTH_LOG} | grep 203.0.113\` 으로 뚫린 줄을 봐요. 코드는 \`${BRANCH}\` 브랜치의 \`${AUTH_JAVA}\`. 글자를 이어 붙이지 말고 \`username = ?\` 자리표시자 + \`queryForObject(sql, memberMapper, username, …)\` 로.`,
      check: patchPushed,
    },
  ],

  solution: [
    {
      title: '무슨 일인지 보기',
      commands: [`wc -l ${AUTH_LOG}`, `grep -c "login failed" ${AUTH_LOG}`, `tail -n 5 ${AUTH_LOG}`],
      text: '실패가 수백 줄. 시각을 보면 새벽 2시~6시에 몰려 있다. 사람은 이렇게 못 친다 — 자동화된 비밀번호 대입(브루트 포스).',
    },
    {
      title: 'IP 별로 세기 (Python)',
      commands: [COUNT_IPS, 'cat ~/attackers.txt'],
      text: 'Counter 로 IP 별 실패 횟수를 세고 20번 이상만 뽑는다. 정상 회원은 많아야 2번 틀린다. grep 만으로는 "IP 별로 세기"가 어렵다 — 이럴 때 파이썬 한 줄이 빠르다.',
    },
    {
      title: '차단하고 다시 띄우기',
      commands: ['cat /srv/commute-api/application.properties'],
      edit: {
        file: CONF,
        find: `${BLOCK_KEY}=\n`,
        replace: `${BLOCK_KEY}=${ATTACKERS.map(([ip]) => ip).join(',')}\n`,
      },
      text: '설정 파일에 공격 IP 3개를 적는다. 설정은 켜질 때 읽으니 재시작이 필요하다.',
    },
    {
      title: '뚫린 곳 찾기',
      commands: [
        'systemctl restart commute-api',
        `grep "login ok" ${AUTH_LOG} | grep 203.0.113`,
        'cd ~/commute-app',
        `git switch ${BRANCH}`,
        'git switch -c fix/login-sql-injection',
        `grep -n "username" ${AUTH_JAVA}`,
      ],
      edit: { file: `${REPO_DIR}/${AUTH_JAVA}`, find: LOGIN_VULNERABLE, replace: LOGIN_FIXED },
      text: "user=admin'-- 로 로그인 성공. 아이디 칸의 ' 가 SQL 문자열을 닫고, -- 가 뒤의 비밀번호 조건을 주석으로 지웠다. 사용자 입력을 SQL 글자에 이어 붙이면 입력이 곧 SQL 이 된다. ? 자리표시자로 값만 넘기면 입력은 끝까지 그냥 글자다.",
    },
    {
      title: '올리기',
      commands: [
        `git add ${AUTH_JAVA}`,
        'git commit -m "fix: 로그인 쿼리 SQL 인젝션 차단 (자리표시자 사용)"',
        'git push origin fix/login-sql-injection',
      ],
      text: 'IP 차단은 급한 불 끄기일 뿐 — 공격자는 IP 를 바꾼다. 진짜 조치는 구멍을 막는 코드다. 회고에는 로그인 실패 횟수 제한(rate limit)과 관리자 비밀번호 교체도 적는다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '보안팀 연락이다. 밤새 로그인 API 에 비밀번호 대입이 쏟아졌고, 한 번은 관리자 계정으로 들어왔대. /var/log/commute-api/auth.log 봐. 공격 IP 막고, 어떻게 뚫렸는지 찾아서 막아.',
      },
      {
        from: 'angel',
        text: '침착하게요! ① IP 별로 실패 횟수 세기(파이썬이 편해요) ② 설정으로 차단 ③ 뚫린 코드 고치기. 로그인 코드는 박 대리 브랜치(feat/member-login)에 있어요.',
      },
    ],
    steps: {
      find: [{ from: 'angel', text: '세 곳이네요. 이제 설정 파일 security.blocked-ips 에 넣고 서버를 다시 띄워요.' }],
      block: [
        {
          from: 'devil',
          text: "공격은 멈췄다. 근데 IP 막는 건 땜질이야. admin'-- 로 들어온 줄 봤어? 코드가 뚫려 있는 거야.",
        },
      ],
    },
    complete: [
      { from: 'devil', text: '막았네. 사용자 입력은 절대 SQL 에 이어 붙이지 마. 이건 미들이 아니라 개발자 기본이야.' },
      { from: 'angel', text: '첫 보안 사고 대응 완료! 관리자 비밀번호는 보안팀이 바꿨어요. 수고했어요' },
    ],
  },
}

/** When the deadline passes, the security team blocks the addresses (the code fix waits for 박 대리). */
export async function recoverLoginAttack(disk: Disk) {
  const conf = await disk.readText(CONF).catch(() => '')
  const line = `${BLOCK_KEY}=${ATTACKERS.map(([ip]) => ip).join(',')}`
  const next = new RegExp(`^${BLOCK_KEY.replace(/\./g, '\\.')}=.*$`, 'm').test(conf)
    ? conf.replace(new RegExp(`^${BLOCK_KEY.replace(/\./g, '\\.')}=.*$`, 'm'), line)
    : conf.replace(/\n?$/, '\n') + line + '\n'
  await disk.writeText(CONF, next)
  await restartService(disk)
}
