import git from 'isomorphic-git'
import { REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { COWORKER, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import { fileInCommit } from './helpers'
import { perDeal } from './dealt'
import type { MissionDef } from './types'

export const BRANCH = 'batch/daily-stats'
export const SCRIPT = 'batch/daily_stats.py'
export const CSV = 'batch/data/reports-1204.csv'
export const OUT = 'batch/out/stats-1204.json'

const STATIONS = ['강남', '여의도', '잠실', '판교']

/** Yesterday's delay reports from the app. Reports sent without a delay have an empty delay_min. */
export function reportsCsv(): string {
  const rows = ['reported_at,station,line,delay_min']
  for (let i = 0; i < perDeal(48, 52, 45, 56); i++) {
    const station = STATIONS[(i * 3 + perDeal(0, 1, 2, 3)) % STATIONS.length]!
    const line = station === '판교' ? '신분당선' : '2호선'
    const time = `2026-12-04 0${7 + Math.floor(i / 16)}:${String((i * 7) % 60).padStart(2, '0')}`
    const delay = i % 7 === perDeal(3, 5, 1, 4) ? '' : String(2 + ((i * perDeal(5, 7, 4, 9)) % perDeal(13, 11, 15, 17)))
    rows.push(`${time},${station},${line},${delay}`)
  }
  return rows.join('\n') + '\n'
}

/** What the fixed batch should write: every report counted, delays averaged over those that have one. */
export function expectedStats(): Record<string, { reports: number; avg_delay: number }> {
  const acc: Record<string, { reports: number; sum: number; n: number }> = {}
  for (const row of reportsCsv().trim().split('\n').slice(1)) {
    const [, station, , delay] = row.split(',')
    const s = (acc[station!] ??= { reports: 0, sum: 0, n: 0 })
    s.reports++
    if (delay!.trim()) {
      s.sum += Number(delay)
      s.n++
    }
  }
  return Object.fromEntries(
    Object.entries(acc).map(([k, s]) => [k, { reports: s.reports, avg_delay: Math.round((s.sum / s.n) * 10) / 10 }]),
  )
}

const SUMMARIZE_BUGGY = `def summarize(rows):
    stats = defaultdict(lambda: {'reports': 0, 'delay_sum': 0})
    for row in rows:
        s = stats[row['station']]
        s['reports'] += 1
        s['delay_sum'] += int(row['delay_min'])
    return {
        name: {'reports': s['reports'], 'avg_delay': round(s['delay_sum'] / s['reports'], 1)}
        for name, s in sorted(stats.items())
    }
`

const SUMMARIZE_FIXED = `def summarize(rows):
    stats = defaultdict(lambda: {'reports': 0, 'delay_sum': 0, 'delays': 0})
    for row in rows:
        s = stats[row['station']]
        s['reports'] += 1
        # 지연 시간 없이 "지연 중" 만 누른 제보는 빈 칸으로 온다: 개수엔 넣고 평균에선 뺀다.
        delay = row['delay_min'].strip()
        if not delay:
            continue
        s['delay_sum'] += int(delay)
        s['delays'] += 1
    return {
        name: {
            'reports': s['reports'],
            'avg_delay': round(s['delay_sum'] / s['delays'], 1) if s['delays'] else None,
        }
        for name, s in sorted(stats.items())
    }
`

export const BATCH_PY = `"""출근길 지연 제보 일일 집계 (매일 새벽 4시 실행)

어제 제보 CSV를 읽어 역별 제보 수와 평균 지연(분)을 out/ 에 JSON으로 남긴다.
실행: batch 폴더에서 python3 daily_stats.py
"""
import csv
import json
import os
from collections import defaultdict

SRC = 'data/reports-1204.csv'
OUT = 'out/stats-1204.json'


def load(path):
    with open(path, encoding='utf-8') as f:
        return list(csv.DictReader(f))


${SUMMARIZE_BUGGY}

if __name__ == '__main__':
    result = summarize(load(SRC))
    os.makedirs('out', exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(f'{len(result)}개 역 집계 완료 → {OUT}')
`

const README = `# batch

새벽에 도는 파이썬 배치 모음. 결과물(out/)은 저장소에 올리지 않는다.

| 파일 | 하는 일 |
| --- | --- |
| daily_stats.py | 어제 지연 제보를 역별로 집계 |
`

/** 박지훈 대리's batch branch: it worked on his test data, which had no empty delays. */
async function prepare(disk: Disk) {
  if (await branchExists(disk, BRANCH)) return
  await commitToBranch(disk, {
    branch: BRANCH,
    files: {
      [SCRIPT]: BATCH_PY,
      [CSV]: reportsCsv(),
      'batch/README.md': README,
      'batch/.gitignore': 'out/\n',
    },
    message: 'feat: 지연 제보 일일 집계 배치 추가',
    author: COWORKER,
    isoDate: '2026-12-03T19:40:00+09:00',
  })
}

async function statsOk(ws: Workspace): Promise<boolean> {
  let got: Record<string, { reports?: number; avg_delay?: number | null }>
  try {
    got = JSON.parse(await ws.disk.readText(`${REPO_DIR}/${OUT}`))
  } catch {
    return false
  }
  const want = expectedStats()
  if (Object.keys(got).length !== Object.keys(want).length) return false
  return Object.entries(want).every(([k, w]) => {
    const g = got[k]
    return (
      g !== undefined &&
      g.reports === w.reports &&
      typeof g.avg_delay === 'number' &&
      Math.abs(g.avg_delay - w.avg_delay) < 0.06
    )
  })
}

/** A pushed branch (not main) whose last commit changes the batch script with a `fix:` message. */
async function fixPushed(ws: Workspace): Promise<boolean> {
  for (const p of ws.pushes) {
    if (p.branch === 'main') continue
    const text = await fileInCommit(ws, p.oid, SCRIPT)
    if (text === null || text === BATCH_PY || !/strip\(\)|if\s+not|if\s+row|try\s*:/.test(text)) continue
    const { commit } = await git.readCommit({ fs: ws.disk.fs, dir: REPO_DIR, oid: p.oid })
    if (commit.message.startsWith('fix:')) return true
  }
  return false
}

export const batchCrash: MissionDef = {
  id: 'daily-stats-batch-crash',
  title: '새벽 집계 배치가 죽었다 (Python)',
  summary: '파이썬 배치가 빈 값 하나 때문에 멈췄다. 트레이스백을 읽고 고쳐서, 집계 파일을 만들고 수정을 올린다.',
  rank: '미들',
  skill: 'Python · Git',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'python-traceback',
  names: ['batch/daily-stats'],
  parSeconds: 420,
  parCommands: 10,

  async setup(disk) {
    await seedCommuteApp(disk)
    await prepare(disk)
  },
  prepareWork: prepare,

  steps: [
    {
      id: 'stats',
      label: '배치를 고쳐 batch/out/stats-1204.json 만들기',
      hint: '`git switch batch/daily-stats` → `cd batch` → `python3 daily_stats.py`. 트레이스백 맨 아래 줄이 진짜 에러예요. 빈 delay_min 은 제보 수엔 넣고 평균에선 빼요.',
      check: statsOk,
    },
    {
      id: 'push',
      label: '고친 코드를 fix: 커밋으로 브랜치에 올리기',
      hint: '새 브랜치 이름은 자유예요. 예) `git switch -c fix/daily-stats-blank-delay` → `git add daily_stats.py` → `git commit -m "fix: …"` → `git push origin fix/daily-stats-blank-delay`',
      check: fixPushed,
    },
  ],

  solution: [
    {
      title: '재현하기',
      commands: ['cd ~/commute-app', `git switch ${BRANCH}`, 'cd batch', 'python3 daily_stats.py'],
      text: "ValueError: invalid literal for int() with base 10: '' — 트레이스백은 아래에서부터 읽는다. 맨 아래가 에러 종류, 바로 위가 내 코드의 줄 번호(int(row['delay_min'])).",
    },
    {
      title: '원인 확인',
      commands: ['grep -n ",$" data/reports-1204.csv'],
      edit: { file: `${REPO_DIR}/${SCRIPT}`, find: SUMMARIZE_BUGGY, replace: SUMMARIZE_FIXED },
      text: '줄 끝이 쉼표로 끝나는 제보 = 지연 시간이 빈 칸. 박 대리 테스트 데이터엔 이런 줄이 없었다. 빈 값은 제보 수엔 세고, 평균 계산에서만 뺀다 (0으로 넣으면 평균이 거짓말을 한다).',
    },
    {
      title: '다시 돌리기',
      commands: ['python3 daily_stats.py', 'cat out/stats-1204.json'],
      text: '역 4곳의 제보 수와 평균 지연이 나온다. out/ 은 .gitignore 에 있어서 커밋되지 않는다.',
    },
    {
      title: '올리기',
      commands: [
        'git switch -c fix/daily-stats-blank-delay',
        'git add daily_stats.py',
        'git commit -m "fix: 지연 시간 없는 제보에서 집계 배치가 죽는 문제"',
        'git push origin fix/daily-stats-blank-delay',
      ],
      text: '남의 브랜치에 바로 덮어쓰지 않고 내 브랜치로 올려 PR 을 연다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '미들 첫 업무예요! 박지훈 대리가 만든 새벽 집계 배치(브랜치 batch/daily-stats)가 오늘 새벽에 죽었대요. 박 대리는 휴가라… 대신 봐 줄래요? 터미널에서 `python3` 로 돌려 볼 수 있어요',
      },
      {
        from: 'devil',
        text: '에러 메시지 길다고 겁먹지 마. 트레이스백은 맨 아래부터 읽는 거야. 그리고 제보 수는 하나도 빠뜨리지 마. 대시보드에 그대로 나가.',
      },
    ],
    steps: {
      stats: [{ from: 'angel', text: '집계 나왔네요! 이제 고친 코드를 fix 브랜치로 올려 줘요.' }],
    },
    complete: [
      { from: 'devil', text: '빈 값 하나에 배치 전체가 죽는다. 입력은 항상 더럽다고 생각해. 그게 미들이야.' },
      { from: 'angel', text: '첫 파이썬 업무 완료! 박 대리가 돌아오면 고마워할 거예요' },
    ],
  },
}
