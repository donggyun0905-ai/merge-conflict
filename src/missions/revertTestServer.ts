import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { COWORKER, HANGYEOL, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { aheadOfMain, commitsOn, fileInCommit, onBranch, pushedFile } from './helpers'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

const BRANCH = 'hotfix/weather'
const CONFIG = 'src/ApiConfig.java'
const BUS = 'src/BusService.java'
const REAL = 'https://apis.data.go.kr'
const TEST = 'http://localhost:8080/mock'

const config = (url: string) => `package commute;

public final class ApiConfig {
    public static final String WEATHER_BASE = "${url}";
    public static final int TIMEOUT_MS = 3000;
}
`
const BUS_WITH_NOTICE = `package commute;

public class BusService {

    private final Cache<String, BusArrival> cache = new Cache<>(30); // seconds

    public BusArrival arrival(String stationId) {
        return cache.getOrLoad(stationId, () -> BusApi.fetch(stationId));
    }

    public String notice(BusArrival a) {
        return a.minutes() <= 1 ? "곧 도착해요! 🏃" : a.minutes() + "분 후 도착";
    }
}
`

/** Three commits on a hotfix branch; the middle one points the app at a test server. */
async function prepareHotfix(disk: Disk) {
  if (await branchExists(disk, BRANCH)) return
  const base = { branch: BRANCH }
  await commitToBranch(disk, {
    ...base,
    files: { [CONFIG]: config(REAL) },
    message: 'feat: 날씨 API 설정 분리, 타임아웃 3초',
    author: HANGYEOL,
    isoDate: '2026-12-01T10:12:00+09:00',
  })
  await commitToBranch(disk, {
    ...base,
    files: { [CONFIG]: config(TEST) },
    message: 'chore: 로컬 테스트 서버로 변경',
    author: COWORKER,
    isoDate: '2026-12-01T16:40:00+09:00',
  })
  await commitToBranch(disk, {
    ...base,
    files: { [BUS]: BUS_WITH_NOTICE },
    message: 'feat: 버스 곧 도착 알림 문구',
    author: COWORKER,
    isoDate: '2026-12-01T17:05:00+09:00',
  })
}

/** Real server again, while the later bus change is kept. */
async function fixedAt(ws: Workspace, oid: string): Promise<boolean> {
  const cfg = await fileInCommit(ws, oid, CONFIG)
  const bus = await fileInCommit(ws, oid, BUS)
  return !!cfg && cfg.includes(REAL) && !cfg.includes(TEST) && !!bus && bus.includes('곧 도착해요')
}

async function reverted(ws: Workspace): Promise<boolean> {
  const head = (await commitsOn(ws, BRANCH))[0]
  if (!head || !(await fixedAt(ws, head.oid))) return false
  // History is kept: the bad commit is still there, undone by a newer one.
  const msgs = (await aheadOfMain(ws, BRANCH)).map((c) => c.commit.message)
  return msgs.some((m) => m.startsWith('chore: 로컬 테스트 서버로 변경'))
}

export const revertTestServer: MissionDef = {
  id: 'revert-test-server',
  title: '핫픽스 브랜치에서 잘못된 커밋 되돌리기',
  summary: 'hotfix/weather 에 섞여 들어간 "테스트 서버로 변경" 커밋만 git revert 로 되돌리고 push 한다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-revert',
  names: ['hotfix/weather'],
  parSeconds: 240,
  parCommands: 8,

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
    await prepareHotfix(disk)
  },
  prepareWork: prepareHotfix,

  steps: [
    {
      id: 'switch',
      label: 'hotfix/weather 브랜치로 이동하기',
      hint: '`git switch hotfix/weather`',
      check: async (ws) => (await onBranch(ws, BRANCH)) || (await reverted(ws)),
    },
    {
      id: 'revert',
      label: '테스트 서버 커밋만 되돌리기',
      hint: '`git log --oneline` 으로 "로컬 테스트 서버로 변경" 커밋의 해시(앞 7자리)를 찾아 `git revert <해시>`. 그 뒤 커밋(버스 알림)은 살아 있어야 해요.',
      check: reverted,
    },
    {
      id: 'push',
      label: 'hotfix/weather push 하기',
      hint: '`git push origin hotfix/weather`',
      check: async (ws) =>
        (await pushedFile(ws, CONFIG, (t) => t.includes(REAL) && !t.includes(TEST), BRANCH)) &&
        (await pushedFile(ws, BUS, (t) => t.includes('곧 도착해요'), BRANCH)),
    },
  ],

  solution: [
    {
      title: '브랜치 이동, 기록 보기',
      commands: ['cd commute-app', 'git switch hotfix/weather', 'git log --oneline'],
      text: '위에서 두 번째, "chore: 로컬 테스트 서버로 변경" 이 범인이에요. 그 뒤 커밋(버스 알림)은 지키면서 이것만 없애야 해요.',
    },
    {
      title: '되돌리기',
      commands: ['git revert HEAD~1', 'git log --oneline', 'cat src/ApiConfig.java'],
      text: '해시(예: `git revert 1a2b3c4`) 대신 `HEAD~1`(지금보다 한 칸 전 커밋)로 가리켜도 돼요. `git revert` 는 그 커밋의 반대 변경을 새 커밋으로 만들어요. 이미 push 된 기록을 지우지 않으니 팀원과 충돌이 안 나요.',
    },
    {
      title: 'push',
      commands: ['git push origin hotfix/weather'],
      text: '기록은 "잘못 → 되돌림" 순서로 남아요. 누가 왜 되돌렸는지 나중에도 알 수 있어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        at: '09:01',
        text: '`hotfix/weather` 배포하려는데 날씨가 안 나와. 누가 테스트 서버 주소를 커밋해 놨어. 그 커밋만 빼. 나머지는 건드리지 마.',
        prompt: 'd-revert',
      },
      {
        from: 'angel',
        at: '09:05',
        text: '이미 push 된 커밋은 지우는 게 아니라 `git revert` 로 "되돌리는 커밋"을 새로 만드는 게 안전해요. `git log --oneline` 으로 해시부터 찾아봐요!',
      },
    ],
    steps: {
      revert: [
        { from: 'angel', text: '되돌림 커밋 생겼네요! `cat src/ApiConfig.java` 로 주소 한 번 확인하고 push 해요.' },
      ],
    },
    complete: [
      { from: 'devil', text: '날씨 다시 나온다. 버스 알림도 살아 있고. 잘했어.' },
      { from: 'angel', text: 'revert까지 마스터! 이제 실수해도 되돌릴 수 있으니 무서울 게 없죠?' },
    ],
    prompts: {
      'd-revert': [
        {
          text: '네, 그 커밋만 정확히 되돌리겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '정확히. 그게 핵심이야.' }],
        },
        {
          text: '브랜치를 지우고 새로 만들면 안 될까요?',
          effects: { devil: -4 },
          reactions: [{ from: 'devil', text: '다른 사람 커밋까지 날리게? 안 돼.' }],
        },
      ],
    },
  },
}
