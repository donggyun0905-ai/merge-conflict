import { prFor, readPrs } from '../pr/engine'
import { HOME, REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { COWORKER, HANGYEOL, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { aheadOfMain, commitsOn, fileInCommit, onBranch, pushedFile, workingFile } from './helpers'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

const BRANCH = 'hotfix/weather'
const CONFIG = 'src/ApiConfig.java'
const BUS = 'src/BusService.java'
const REAL = 'https://apis.data.go.kr'
const TEST = 'http://localhost:8080/mock'
/** 한결's way: a test that fails if the test server comes back. */
const CONFIG_TEST = 'test/ApiConfigTest.java'
const guardsUrl = (t: string) => t.includes('@Test') && t.includes(REAL)
const CONFIG_TEST_LINES = [
  'package commute;',
  'class ApiConfigTest {',
  `    @Test void weatherUsesRealServer() { assertTrue(ApiConfig.WEATHER_BASE.startsWith("${REAL}")); }`,
  '}',
]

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

const myPr = async (ws: Workspace) => prFor(await readPrs(ws.disk), REPO_DIR, BRANCH) ?? null
/** The pushed head is the right fix (the revert, maybe amended with a reason). */
async function pushedFix(ws: Workspace) {
  return (
    (await pushedFile(ws, CONFIG, (t) => t.includes(REAL) && !t.includes(TEST), BRANCH)) &&
    (await pushedFile(ws, BUS, (t) => t.includes('곧 도착해요'), BRANCH))
  )
}

export const revertTestServer: MissionDef = {
  id: 'revert-test-server',
  title: '핫픽스 브랜치에서 잘못된 커밋 되돌리기',
  summary:
    'hotfix/weather 에 섞여 들어간 "테스트 서버로 변경" 커밋만 git revert 로 되돌리고 push 한 뒤, PR 을 만들어 한결 팀장의 리뷰 (되돌린 이유를 커밋에) 를 반영해 승인받는다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-revert',
  names: ['hotfix/weather'],
  parSeconds: 360,
  parCommands: 13,
  fork: {
    // After the review: the reason is amended into the revert commit, so the test goes on top.
    test: {
      id: 'fork-test',
      label: `테스트 더하기: 운영 주소를 확인하는 ${CONFIG_TEST} 를 같은 PR 에 push 하기`,
      hint: `\`mkdir -p test\` 다음 \`code ${CONFIG_TEST}\` 로 \`@Test\` 하나를 써요. 예) \`@Test void weatherUsesRealServer() { assertTrue(ApiConfig.WEATHER_BASE.startsWith("${REAL}")); }\`. \`git add test\` → \`git commit -m "test: 날씨 API 운영 주소 확인"\` → \`git push origin ${BRANCH}\`.`,
      check: (ws) => pushedFile(ws, CONFIG_TEST, guardsUrl, BRANCH),
      async stuck(ws) {
        const here = await workingFile(ws, CONFIG_TEST)
        if (here === null) return null
        if (!guardsUrl(here)) return `테스트 파일에 \`@Test\` 와 운영 주소 ${REAL} 가 들어가야 해요.`
        return `테스트 파일은 만들었어요. \`git add test\` → \`git commit\` → \`git push origin ${BRANCH}\` 까지 해야 PR 에 올라가요.`
      },
    },
    testSolution: {
      title: '테스트 더하기 (한결 길)',
      commands: [
        'mkdir -p test',
        ...CONFIG_TEST_LINES.map((line, i) => `echo '${line}' ${i ? '>>' : '>'} ${CONFIG_TEST}`),
        'git add test',
        'git commit -m "test: 날씨 API 운영 주소 확인"',
        `git push origin ${BRANCH}`,
      ],
      text: '누가 다시 테스트 서버 주소를 커밋하면 이 테스트가 실패해요. 되돌린 이유는 커밋 메시지에, 다시 안 일어나게 하는 건 테스트에.',
    },
    followUp: 'weather-test-server-again',
    chance: 0.6,
  },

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
      check: pushedFix,
    },
    {
      id: 'pr',
      label: 'PR 만들기 (gh pr create)',
      hint: '`gh pr create --title "fix: 날씨 API 를 운영 주소로 되돌림" --body "테스트 서버 커밋만 revert"`',
      check: async (ws) => !!(await myPr(ws)),
    },
    {
      id: 'review',
      label: '리뷰 반영하고 승인 받기 (되돌린 이유 쓰기)',
      hint: "`gh pr view --comments`. `git commit --amend -m 'Revert \"chore: 로컬 테스트 서버로 변경\"' -m '운영 날씨 API 대신 테스트 서버를 보고 있어서 되돌림'` 처럼 두 번째 -m 에 이유를 쓰고, 기록을 고쳤으니 `git push --force-with-lease origin hotfix/weather`.",
      check: async (ws) => (await myPr(ws))?.state === 'approved' && (await reverted(ws)) && (await pushedFix(ws)),
      async stuck(ws) {
        const pr = await myPr(ws)
        if (!pr || pr.state === 'approved') return null
        const head = (await commitsOn(ws, BRANCH))[0]
        const last = [...ws.pushes].reverse().find((p) => p.branch === BRANCH)
        if (head && last && head.oid !== last.oid && head.commit.message.trim().includes('\n'))
          return '이유를 쓴 커밋은 아직 안 올라갔어요. amend 는 기록을 고쳐서 그냥 push 는 거절돼요. `git push --force-with-lease origin hotfix/weather`.'
        return null
      },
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
      text: '기록은 "잘못 → 되돌림" 순서로 남아요.',
    },
    {
      title: 'PR 과 리뷰',
      commands: [
        'gh pr create --title "fix: 날씨 API 를 운영 주소로 되돌림" --body "테스트 서버 커밋만 revert"',
        'gh pr view --comments',
      ],
      text: '리뷰어가 커밋 메시지를 봐요. `Revert "…"` 만 있으면 왜 되돌렸는지 몰라요.',
    },
    {
      title: '이유를 쓰고 다시 올리기',
      commands: [
        `git commit --amend -m 'Revert "chore: 로컬 테스트 서버로 변경"' -m '운영 날씨 API 대신 테스트 서버를 보고 있어서 되돌림'`,
        'git push origin hotfix/weather',
        'git push --force-with-lease origin hotfix/weather',
        'gh pr view',
      ],
      text: '-m 을 두 번 쓰면 두 번째가 본문이에요. amend 는 커밋을 새로 만들어서 그냥 push 는 거절되고, 내 PR 브랜치라면 --force-with-lease 로 올려요 (그사이 남이 올린 게 있으면 멈춰 줘요). 공유 브랜치 main 에는 절대 쓰지 않아요.',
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
      push: [{ from: 'angel', text: '올렸으면 PR 도 만들어요. 이번 리뷰는 제가 볼게요.' }],
      pr: [
        {
          from: 'angel',
          text: '리뷰 남겼어요! 고친 건 정확해요. 다만 커밋에 "왜" 가 없어요. `gh pr view --comments` 로 봐요.',
        },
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
