import { rows } from './helpers'
import type { DiagramDef } from './types'

/** Password guessing: failures pour in from one IP, counted, then blocked. */
const securityBrute: DiagramDef = {
  id: 'security-brute',
  title: '비밀번호 대입 (브루트 포스)',
  width: 640,
  height: 240,
  nodes: [
    { id: 'atk', kind: 'box', x: 16, y: 30, w: 150, h: 40, label: 'IP 203.0.113.7', tone: 'warn' },
    { id: 'user', kind: 'box', x: 16, y: 170, w: 150, h: 40, label: '정상 회원' },
    { id: 'srv', kind: 'box', x: 290, y: 100, w: 160, h: 44, label: '로그인 API', tone: 'sky' },
    { id: 'e-atk', kind: 'edge', from: 'atk', to: 'srv' },
    { id: 'e-user', kind: 'edge', from: 'user', to: 'srv' },
    { id: 'fail', kind: 'bar', x: 470, y: 40, w: 110, value: 0, max: 30, label: '로그인 실패' },
  ],
  steps: [
    { say: '흔한 비밀번호를 자동으로 **수없이** 넣어 보는 공격이에요.', glow: ['atk'] },
    {
      say: '로그엔 한 IP 에서 짧은 시간에 쏟아지는 **로그인 실패**로 보여요.',
      token: { along: ['atk', 'srv'], count: 5 },
      bars: [{ id: 'fail', value: 12 }],
    },
    {
      cmd: "python3 -c \"… Counter(ip for l in open('auth.log') if 'login failed' in l) … most_common(5)\"",
      say: '`Counter` 로 IP 별 실패를 세면 범인이 맨 위에 나와요.',
      token: { along: ['atk', 'srv'], count: 5 },
      bars: [{ id: 'fail', value: 27 }],
      glow: ['fail', 'atk'],
    },
    {
      cmd: 'security.blocked-ips=203.0.113.7',
      say: '급한 불은 **차단**. 기준 (실패 20번 이상) 을 정해 정상 회원은 막지 않아요.',
      add: [
        { id: 'wall', kind: 'box', x: 200, y: 30, w: 60, h: 40, label: '차단', tone: 'dark' },
        { id: 'e-wall', kind: 'edge', from: 'atk', to: 'wall' },
      ],
      remove: ['e-atk'],
      token: { along: ['user', 'srv'] },
      glow: ['wall', 'user'],
    },
    {
      say: 'IP 차단은 땜질이에요. 근본은 **실패 횟수 제한** 과 구멍 난 코드 고치기.',
      relabel: [{ id: 'srv', label: '로그인 API + 횟수 제한' }],
      glow: ['srv'],
    },
  ],
}

/** SQL injection: input glued into SQL becomes SQL; with ? it stays a value. */
const securityInjection: DiagramDef = {
  id: 'security-injection',
  title: 'SQL 인젝션과 바인딩 (?)',
  width: 640,
  height: 240,
  nodes: [{ id: 'in', kind: 'box', x: 16, y: 20, w: 220, h: 36, label: "아이디 칸: admin'--", tone: 'warn' }],
  steps: [
    { say: "아이디 칸에 `admin'--` 를 넣었어요.", glow: ['in'] },
    {
      say: '입력을 SQL 글자에 **이어 붙이면**, 입력이 SQL 의 일부가 돼요.',
      add: [
        {
          id: 'sql',
          kind: 'code',
          x: 16,
          y: 90,
          lines: ['SELECT * FROM members', "WHERE username = 'admin'--'", "  AND password_hash = '…'"],
        },
      ],
      token: { along: ['in', 'sql'] },
      lines: { node: 'sql', lines: [2] },
    },
    {
      say: "`'` 가 문자열을 닫고, `--` 뒤 (비밀번호 조건) 는 **주석**이 돼요.",
      lines: { node: 'sql', lines: [2, 3] },
      add: [
        { id: 'pass', kind: 'box', x: 360, y: 104, w: 250, h: 40, label: '비밀번호 없이 로그인됨', tone: 'warn' },
        { id: 'e-pass', kind: 'edge', from: 'sql', to: 'pass' },
      ],
      glow: ['pass'],
    },
    {
      say: '`?` 자리에 **값으로만** 넘기면 입력은 끝까지 그냥 글자예요.',
      remove: ['sql', 'pass', 'e-pass'],
      add: [
        {
          id: 'safe',
          kind: 'code',
          x: 16,
          y: 90,
          lines: ['SELECT * FROM members', 'WHERE username = ?', '  AND password_hash = ?'],
        },
        { id: 'val', kind: 'box', x: 360, y: 20, w: 250, h: 36, label: "값: admin'-- (그냥 글자)", tone: 'sky' },
        { id: 'e-val', kind: 'edge', from: 'val', to: 'safe' },
      ],
      lines: { node: 'safe', lines: [2, 3] },
      tone: [{ id: 'in', tone: 'plain' }],
    },
    {
      say: "`admin'--` 라는 이름의 회원을 찾을 뿐이에요. 구멍이 막혔어요.",
      add: [
        { id: 'no', kind: 'box', x: 360, y: 170, w: 250, h: 40, label: '그런 아이디 없음 → 실패', tone: 'sky' },
        { id: 'e-no', kind: 'edge', from: 'safe', to: 'no' },
      ],
      glow: ['no'],
    },
  ],
}

const orig = [
  '1 · 김하늘 · haneul@mail.example · 일반',
  '2 · 문재현 · jh@corp.example · VIP',
  '3 · 강보라 · bora@mail.example · 일반',
]
const masked = ['1 · 일반 · ***@mail.example', '2 · VIP · ***@corp.example', '3 · 일반 · ***@mail.example']

/** A masking view: who may see which side. */
const securityPii: DiagramDef = {
  id: 'security-pii',
  title: '원본 표와 마스킹 뷰',
  width: 640,
  height: 250,
  nodes: [
    { id: 'oh', kind: 'box', x: 16, y: 20, w: 290, h: 28, label: 'members (원본)', tone: 'dark' },
    ...rows('o', 16, 56, 290, orig),
    { id: 'dba', kind: 'box', x: 16, y: 196, w: 140, h: 36, label: '운영 담당' },
    { id: 'e-dba', kind: 'edge', from: 'dba', to: 'o3' },
  ],
  steps: [
    { say: '원본 표엔 이름 · 이메일처럼 **사람을 알아볼 수 있는 정보**가 있어요.', glow: ['o1', 'o2', 'o3'] },
    {
      cmd: "CREATE VIEW members_for_analytics AS SELECT id, grade, '***@' || split_part(email, '@', 2) …",
      say: '뷰는 복사가 아니라 SELECT 에 이름을 붙인 것. 이름은 빼고 앞부분은 가려요.',
      add: [
        { id: 'vh', kind: 'box', x: 334, y: 20, w: 290, h: 28, label: 'members_for_analytics (뷰)', tone: 'sky' },
        ...rows('v', 334, 56, 290, masked),
      ],
      token: { along: ['o1', 'v1'] },
      glow: ['vh'],
    },
    {
      cmd: 'GRANT SELECT ON members_for_analytics TO analytics;',
      say: '분석팀에는 **뷰만** 권한을 줘요. 원본 표 권한은 주지 않아요.',
      add: [
        { id: 'ana', kind: 'box', x: 334, y: 196, w: 140, h: 36, label: '분석팀', tone: 'sky' },
        { id: 'e-ana', kind: 'edge', from: 'ana', to: 'v3' },
      ],
      glow: ['ana'],
    },
    {
      say: '원본을 열면 거절돼요. 등급 · 가입일로 세는 데는 뷰로 충분해요.',
      add: [{ id: 'e-no', kind: 'edge', from: 'ana', to: 'o3', dashed: true, label: '권한 없음' }],
      glow: ['e-no'],
    },
    {
      say: '원본이 바뀌면 뷰도 **따라** 바뀌어요. 복사본이 아니니까요.',
      relabel: [
        { id: 'o1', label: '1 · 김하늘 · haneul@mail.example · VIP' },
        { id: 'v1', label: '1 · VIP · ***@mail.example' },
      ],
      token: { along: ['o1', 'v1'] },
      glow: ['o1', 'v1'],
    },
    {
      say: '엑셀로 통째로 내보내면 그 파일은 떠돌아요. 한 번 나간 개인정보는 못 돌려요.',
      add: [{ id: 'xls', kind: 'box', x: 166, y: 196, w: 140, h: 36, label: '통째로 엑셀', tone: 'warn' }],
      glow: ['xls'],
    },
  ],
}

export const securityDiagrams: DiagramDef[] = [securityBrute, securityInjection, securityPii]
