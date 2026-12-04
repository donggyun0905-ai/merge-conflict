import git from 'isomorphic-git'
import { ranSqlMatching } from '../sql/console'
import { HOME, REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { LOG_DIR, ensureServer } from '../terminal/server'
import { seedCommuteApp } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import { fileInCommit } from './helpers'
import type { MissionDef } from './types'

export const ACCESS_LOG = `${LOG_DIR}/access-1204.log`
export const TEMPLATE = `${HOME}/templates/postmortem.md`
export const DOC = 'docs/postmortem-1204.md'

const SLOW_SQL = 'SELECT * FROM commute_reports WHERE member_id = ? ORDER BY reported_at DESC LIMIT 20'

/** This morning's access log: the "my reports" screen got slow at rush hour. */
export function accessLog(): string {
  const lines: string[] = []
  for (let i = 0; i < 90; i++) {
    const t = `2026-12-04 08:${String(i % 60).padStart(2, '0')}:${String((i * 23) % 60).padStart(2, '0')}`
    if (i % 6 === 2) lines.push(`${t} WARN  SqlLogger - slow query ${3800 + ((i * 97) % 900)}ms: ${SLOW_SQL}`)
    else if (i % 4 === 1)
      lines.push(`${t} INFO  CommuteController - GET /api/me/reports 200 (${3900 + ((i * 53) % 700)}ms)`)
    else lines.push(`${t} INFO  CommuteController - GET /api/commute?station=강남 200 (${40 + ((i * 11) % 60)}ms)`)
  }
  return lines.join('\n') + '\n'
}
export const slowLines = () =>
  accessLog()
    .split('\n')
    .filter((l) => l.includes('slow query'))

export const TEMPLATE_TEXT = `# 장애 회고: 출근길 "내 제보" 화면 지연 (2026-12-04)

## 요약
(무슨 일이 있었나)

## 원인
(왜 일어났나)

## 조치
(무엇을 했나)

## 재발 방지
(다시 안 일어나게 무엇을 하나)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(`${HOME}/templates`)
  await ensureServer(disk)
  if (!(await disk.exists(ACCESS_LOG))) await disk.writeText(ACCESS_LOG, accessLog())
  if (!(await disk.exists(TEMPLATE))) await disk.writeText(TEMPLATE, TEMPLATE_TEXT)
}

/** Sections a postmortem must fill in (headings, with real text under them). */
const SECTIONS = ['요약', '원인', '조치', '재발 방지']

export function postmortemOk(doc: string | null): boolean {
  if (!doc) return false
  for (const name of SECTIONS) {
    const m = doc.match(new RegExp(`^#+\\s*${name}\\s*$([\\s\\S]*?)(?=^#|(?![\\s\\S]))`, 'm'))
    if (!m) return false
    const body = m[1]!
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^\(.*\)$/.test(l))
    if (!body.length) return false
  }
  return /member_id/.test(doc) && /인덱스|index/i.test(doc)
}

async function slowSaved(ws: Workspace): Promise<boolean> {
  let text: string
  try {
    text = await ws.disk.readText(`${HOME}/slow.txt`)
  } catch {
    return false
  }
  const saved = text.split('\n').filter((l) => l.trim())
  const want = slowLines()
  return saved.length === want.length && want.every((w) => saved.some((s) => s.endsWith(w)))
}

async function hasMemberIndex(ws: Workspace): Promise<boolean> {
  try {
    const rows = await ws.db.query<{ d: string }>(
      `SELECT indexdef AS d FROM pg_indexes WHERE tablename = 'commute_reports'`,
    )
    return rows.some((r) => /\(\s*member_id\b/i.test(r.d))
  } catch {
    return false
  }
}

/** A push of a docs branch whose head has a filled-in postmortem and a `docs:` commit message. */
async function postmortemPushed(ws: Workspace): Promise<boolean> {
  for (const p of ws.pushes) {
    if (p.branch === 'main') continue
    if (!postmortemOk(await fileInCommit(ws, p.oid, DOC))) continue
    const { commit } = await git.readCommit({ fs: ws.disk.fs, dir: REPO_DIR, oid: p.oid })
    if (commit.message.startsWith('docs:')) return true
  }
  return false
}

const FILLED = `# 장애 회고: 출근길 "내 제보" 화면 지연 (2026-12-04)

## 요약
08시 출근 시간대에 "내 제보" 화면이 4초 넘게 걸렸다.

## 원인
commute_reports 를 member_id 로 거르는 쿼리에 인덱스가 없어 매번 표 전체를 훑었다 (EXPLAIN: Seq Scan).

## 조치
commute_reports(member_id) 에 인덱스를 만들어 Index Scan 으로 바꿨다.

## 재발 방지
새 쿼리를 배포할 때 EXPLAIN 을 리뷰 체크리스트에 넣고, slow query 로그 알림을 3초로 건다.
`

export const slowPostmortem: MissionDef = {
  id: 'slow-commute-postmortem',
  title: '진급 과제: 출근길 지연 장애 대응 · 회고',
  summary: '느린 쿼리를 로그에서 찾고, 인덱스로 고친 뒤, 장애 회고 문서를 써서 올린다.',
  rank: '주니어 → 미들',
  skill: 'Linux · SQL · Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'incident-postmortem',
  names: ['~/slow.txt', 'docs/postmortem-1204.md'],
  parSeconds: 600,
  parCommands: 14,

  async setup(disk) {
    await seedCommuteApp(disk)
    await prepare(disk)
  },
  prepareWork: prepare,
  async setupDb(db) {
    // Any index on member_id from earlier play is dropped so the slowness is real.
    await db.exec(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT indexname FROM pg_indexes
                 WHERE tablename = 'commute_reports' AND indexdef ILIKE '%(member_id%' LOOP
          EXECUTE 'DROP INDEX IF EXISTS ' || quote_ident(r.indexname);
        END LOOP;
      END $$;
    `)
  },

  steps: [
    {
      id: 'slow',
      label: '느린 쿼리 로그만 골라 ~/slow.txt 로 저장',
      hint: '`grep "slow query" /var/log/commute-api/access-1204.log > ~/slow.txt` — 띄어쓰기가 있는 글자는 따옴표로 감싸요.',
      check: slowSaved,
    },
    {
      id: 'explain',
      label: '그 쿼리를 EXPLAIN 으로 확인',
      hint: 'DB 클라이언트에서 `EXPLAIN SELECT * FROM commute_reports WHERE member_id = 42 ORDER BY reported_at DESC LIMIT 20;` — Seq Scan 이 보이나요?',
      check: async (ws) => ranSqlMatching(ws, /explain[\s\S]*commute_reports[\s\S]*member_id/i),
    },
    {
      id: 'index',
      label: 'member_id 인덱스 만들기',
      hint: '`CREATE INDEX idx_reports_member ON commute_reports (member_id);`',
      check: hasMemberIndex,
    },
    {
      id: 'postmortem',
      label: '회고 문서를 docs 브랜치에 커밋해 올리기',
      hint: '브랜치 이름은 자유, 문서 경로는 `docs/postmortem-1204.md` 그대로. 예) `git switch -c docs/postmortem-1204` → `mkdir -p docs` → `cp ~/templates/postmortem.md docs/postmortem-1204.md` → `code` 로 네 칸(요약 · 원인 · 조치 · 재발 방지)을 채우고(member_id, 인덱스 언급) → `git add` · `git commit -m "docs: …"` · `git push origin docs/postmortem-1204`',
      check: postmortemPushed,
    },
  ],

  solution: [
    {
      title: '증상 모으기',
      commands: [
        'grep -c "slow query" /var/log/commute-api/access-1204.log',
        'grep "slow query" /var/log/commute-api/access-1204.log > ~/slow.txt',
        'head -n 3 ~/slow.txt',
      ],
      text: '느린 줄은 전부 같은 쿼리다: commute_reports 를 member_id 로 거르는 "내 제보" 조회. 4초 안팎이 걸린다.',
    },
    {
      title: '원인 확인과 조치',
      sql: [
        'EXPLAIN SELECT * FROM commute_reports WHERE member_id = 42 ORDER BY reported_at DESC LIMIT 20;',
        'CREATE INDEX idx_reports_member ON commute_reports (member_id);',
        'EXPLAIN SELECT * FROM commute_reports WHERE member_id = 42 ORDER BY reported_at DESC LIMIT 20;',
      ],
      text: '처음엔 Seq Scan(표 전체 훑기), 인덱스를 만든 뒤엔 Index Scan 으로 바뀐다.',
    },
    {
      title: '회고 문서',
      commands: [
        'cd ~/commute-app',
        'git switch main',
        'git switch -c docs/postmortem-1204',
        'mkdir -p docs',
        'cp ~/templates/postmortem.md docs/postmortem-1204.md',
      ],
      edit: { file: `${REPO_DIR}/${DOC}`, find: TEMPLATE_TEXT, replace: FILLED },
      text: '회고는 "누가 잘못했나"가 아니라 "무엇이 빠져 있었고 어떻게 막을까"를 쓴다. 사실(시각 · 수치) → 원인 → 조치 → 재발 방지 순서.',
    },
    {
      title: '올리기',
      commands: [
        'git add docs/postmortem-1204.md',
        'git commit -m "docs: 출근길 지연 장애 회고"',
        'git push origin docs/postmortem-1204',
      ],
      text: '회고도 코드처럼 브랜치 → 커밋 → push → 리뷰. 커밋 종류는 문서라서 docs: 다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '진급 과제다. 오늘 아침 "내 제보" 화면이 4초씩 걸렸어. 원인 찾고, 고치고, 회고까지 써서 올려. 미들은 고치는 사람이 아니라 끝까지 책임지는 사람이야.',
      },
      {
        from: 'angel',
        text: '로그는 /var/log/commute-api/access-1204.log 예요. 회고 양식은 ~/templates/postmortem.md 에 있어요. 사람 탓 말고 구조를 써요',
      },
    ],
    steps: {
      slow: [{ from: 'angel', text: '느린 쿼리가 다 똑같죠? DB 클라이언트에서 EXPLAIN 으로 왜 느린지 봐요.' }],
      explain: [{ from: 'devil', text: 'Seq Scan 이면 답 나왔네. 고쳐.' }],
      index: [{ from: 'angel', text: '빨라졌어요! 이제 회고 문서로 남겨요. 다음 사람이 같은 실수를 안 하게요.' }],
    },
    complete: [
      { from: 'devil', text: '회고 읽었다. 재발 방지에 리뷰 체크리스트까지. …면접 보자.' },
      { from: 'angel', text: '진급 과제 통과! 포털에서 면접을 시작할 수 있어요' },
    ],
  },
}
