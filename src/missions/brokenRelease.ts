import type { Disk } from '../terminal/fs'
import { REPO_DIR } from '../terminal/fs'
import { hasConflictMarkers, readAtRef } from '../terminal/git'
import { COWORKER, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { fileAt, onBranch, pushedFile } from './helpers'
import type { MissionDef } from './types'

const RELEASE = 'release/1.5'
const BUS = 'src/BusService.java'

const BUS_FALLBACK = `package commute;

public class BusService {

    private final Cache<String, BusArrival> cache = new Cache<>(30); // seconds

    public BusArrival arrival(String stationId) {
        return cache.getOrLoad(stationId, () -> BusApi.fetch(stationId));
    }
}
`
const CONFLICT = `
<<<<<<< HEAD
    public String notice(BusArrival a) {
        return a.minutes() + "분 후 도착";
    }
=======
    public String notice(BusArrival a) {
        return a.minutes() <= 1 ? "곧 도착해요! 🏃" : a.minutes() + "분 후 도착";
    }
>>>>>>> feat/bus-notice
`

/** main's BusService with the half-merged notice method stuck before the closing brace. */
function broken(base: string): string {
  const end = base.lastIndexOf('}')
  return base.slice(0, end).replace(/\s*$/, '\n') + CONFLICT + '}\n'
}

/** Fixed: no markers left, one notice method, the new "곧 도착" wording kept. */
export function releaseFixed(src: string | null): boolean {
  if (!src || hasConflictMarkers(src)) return false
  return (
    (src.match(/public String notice\(/g) ?? []).length === 1 &&
    src.includes('곧 도착해요') &&
    /class BusService/.test(src)
  )
}

/** A release branch whose last commit was pushed with conflict markers in it. */
async function prepareRelease(disk: Disk) {
  if (await branchExists(disk, RELEASE)) return
  const base = (await readAtRef(disk.fs, REPO_DIR, 'main', BUS)) ?? BUS_FALLBACK
  await commitToBranch(disk, {
    branch: RELEASE,
    files: { [BUS]: broken(base) },
    message: "Merge branch 'feat/bus-notice' into release/1.5",
    author: COWORKER,
    isoDate: '2026-12-04T13:52:00+09:00',
  })
}

export const brokenRelease: MissionDef = {
  id: 'broken-release',
  title: '배포 브랜치 빌드 실패',
  summary: '충돌 표시가 남은 채로 release/1.5 에 커밋이 올라가 빌드가 깨졌다. 충돌을 정리해 다시 올린다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-merge',
  names: ['release/1.5'],
  parSeconds: 240,
  parCommands: 7,

  async setup(disk) {
    await seedCommuteApp(disk)
    await prepareRelease(disk)
  },
  prepareWork: prepareRelease,

  steps: [
    {
      id: 'switch',
      label: 'release/1.5 브랜치로 이동',
      hint: '작업 중인 변경이 있으면 먼저 커밋해 두고 `git switch release/1.5`',
      check: (ws) => onBranch(ws, RELEASE),
    },
    {
      id: 'fix',
      label: '충돌 표시를 정리해 커밋',
      hint: '`code src/BusService.java` 로 열어 <<<<<<< ======= >>>>>>> 줄을 지우고, notice 메서드는 "곧 도착해요" 쪽 하나만 남겨요. 그다음 `git add` · `git commit`',
      check: async (ws) => releaseFixed(await fileAt(ws, RELEASE, BUS)),
    },
    {
      id: 'push',
      label: '고친 release/1.5 올리기',
      hint: '`git push origin release/1.5`',
      check: (ws) => pushedFile(ws, BUS, releaseFixed, RELEASE),
    },
  ],

  solution: [
    {
      title: '깨진 브랜치로 이동',
      commands: ['cd ~/commute-app', 'git switch release/1.5', 'git log --oneline'],
      text: '맨 위 커밋이 merge 커밋인데, 충돌을 풀지 않은 채로 커밋돼서 BusService.java 에 충돌 표시가 그대로 들어갔다. 컴파일러는 <<<<<<< 를 문법 오류로 본다.',
    },
    {
      title: '충돌 정리',
      commands: ['cat src/BusService.java'],
      edit: {
        file: `${REPO_DIR}/${BUS}`,
        find: CONFLICT,
        replace: `
    public String notice(BusArrival a) {
        return a.minutes() <= 1 ? "곧 도착해요! 🏃" : a.minutes() + "분 후 도착";
    }
`,
      },
      text: 'HEAD 쪽은 원래 문구, feat/bus-notice 쪽은 새 문구다. 이번 배포는 새 알림 문구를 넣는 것이 목적이므로 아래쪽 메서드 하나만 남기고 표시 줄 3개를 지운다.',
    },
    {
      title: '커밋하고 올리기',
      commands: [
        'git add src/BusService.java',
        'git commit -m "fix: release/1.5 충돌 표시 제거"',
        'git push origin release/1.5',
      ],
      text: '이미 올라간 커밋을 고치는 게 아니라 고친 커밋을 하나 더 올린다. 다음부터는 충돌을 풀고 나서 `git status` 와 `git diff --staged` 로 표시가 남았는지 확인하고 커밋하자.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: 'release/1.5 빌드 깨졌어. 박 대리가 merge 하다가 충돌 표시를 그대로 커밋해서 올렸다. 오후 배포 전까지 2시간. 고쳐서 다시 올려.',
      },
      {
        from: 'angel',
        text: '`git switch release/1.5` 로 가서 `git log --oneline` 이랑 BusService.java 부터 봐요. <<<<<<< 같은 표시가 남아 있을 거예요. 하던 작업이 있으면 먼저 커밋해 두고요!',
      },
    ],
    steps: {
      switch: [{ from: 'angel', text: '맨 위 merge 커밋이 범인이에요. `code src/BusService.java` 로 열어 보세요.' }],
      fix: [{ from: 'devil', text: '커밋했으면 올려야 배포가 돼. 로컬에만 있는 수정은 없는 거야.' }],
    },
    complete: [
      { from: 'devil', text: '빌드 초록불 확인. 배포 들어간다. 박 대리한테는 충돌 풀고 diff 보는 습관 들이라고 했어.' },
      { from: 'angel', text: '빠르게 막았네요! 충돌 정리는 이제 완전히 익숙해졌겠어요' },
    ],
  },
}
