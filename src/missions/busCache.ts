import { prFor, readPrs } from '../pr/engine'
import { HOME, REPO_DIR } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { DUST_GRADE_PATH } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import { aheadOfMain, fileAt, pushedFile, workBranch, workingFile } from './helpers'
import type { MissionDef } from './types'

const BUS = 'src/BusService.java'
const TEST = 'test/BusServiceTest.java'
/** 한결's way: a test that pins the 10 seconds. */
const pinsTen = (t: string) => t.includes('@Test') && /\b10\b|CACHE_SECONDS/.test(t)
const TEST_LINES = [
  'package commute;',
  'class BusServiceTest {',
  '    @Test void cacheIsTenSeconds() { assertEquals(10, BusService.cacheSeconds()); }',
  '}',
]
/** 10 seconds: `new Cache<>(10)`, or a named constant that is 10 (what the review asks for). */
function fixed(src: string | null): boolean {
  const arg = src && /new Cache<>\(\s*(\w+)\s*\)/.exec(src)?.[1]
  if (!arg) return false
  return arg === '10' || new RegExp(`\\b${arg}\\s*=\\s*10\\s*;`).test(src)
}
const named = (src: string | null) => fixed(src) && !/new Cache<>\(\s*\d+\s*\)/.test(src!)
/** The PR of today's branch (pr/engine.ts). */
async function myPr(ws: Workspace) {
  const b = await freshBranch(ws)
  return b ? (prFor(await readPrs(ws.disk), REPO_DIR, b) ?? null) : null
}
/** `fix: …` (a space after the colon is the convention, but `fix:…` is accepted too). */
const CONVENTION = /^(fix|perf)(\([^)]*\))?:\s*\S/i

/** A work branch cut fresh from main (not yesterday's branch with the dust fix on it). */
async function freshBranch(ws: Workspace): Promise<string | null> {
  const b = await workBranch(ws)
  if (!b) return null
  const same = (await fileAt(ws, b, DUST_GRADE_PATH)) === (await fileAt(ws, 'main', DUST_GRADE_PATH))
  return same ? b : null
}

export const busCache: MissionDef = {
  id: 'bus-cache-timeout',
  title: '버스 도착 시간이 늦게 바뀌는 문제',
  summary:
    '버스 도착 정보 캐시를 30초에서 10초로 줄이고, 규칙에 맞는 커밋 메시지로 올린 뒤 PR 을 만들어 박지훈 대리의 리뷰 (매직 넘버를 상수로) 를 반영해 승인받는다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'collab-message',
  parSeconds: 320,
  parCommands: 14,
  fork: {
    before: 'pr',
    test: {
      id: 'fork-test',
      label: `테스트도 같이: ${TEST} 에 10초를 확인하는 테스트를 써서 같이 push 하기`,
      hint: `\`mkdir -p test\` 다음 \`code ${TEST}\` 로 \`@Test\` 하나를 써요. 예) \`@Test void cacheIsTenSeconds() { assertEquals(10, BusService.cacheSeconds()); }\`. 저장하고 \`git add test\` → \`git commit -m "test: 버스 캐시 10초 테스트"\` → 같은 브랜치에 push.`,
      check: (ws) => pushedFile(ws, TEST, pinsTen),
      async stuck(ws) {
        const here = await workingFile(ws, TEST)
        if (!here?.trim()) return null // just made; still writing
        if (!pinsTen(here)) return '테스트 파일에 `@Test` 와 확인할 값 10 이 들어가야 해요.'
        return '테스트 파일은 만들었어요. `git add test` → `git commit` → `git push` 까지 해야 PR 에 같이 올라가요.'
      },
    },
    testSolution: {
      title: '테스트 먼저 (한결 길)',
      commands: [
        'mkdir -p test',
        ...TEST_LINES.map((line, i) => `echo '${line}' ${i ? '>>' : '>'} ${TEST}`),
        'git add test',
        'git commit -m "test: 버스 캐시 10초 테스트"',
        'git push origin fix/bus-cache',
      ],
      text: '고친 값이 다시 바뀌면 바로 빨간불이 켜지게 테스트를 같이 올려요. 한 단계 더 들지만, 누가 나중에 숫자를 건드려도 CI 가 잡아 줘요.',
    },
    solutionBefore: 5,
    followUp: 'bus-cache-regression',
    chance: 0.6,
  },

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
  },

  steps: [
    {
      id: 'branch',
      label: '새 작업 브랜치 만들기',
      hint: '어제 브랜치 말고, main으로 돌아가서(`git switch main`) 새 브랜치를 따요. 이름은 자유예요. 예) `git switch -c fix/bus-cache`. 어제 브랜치 위에서 이미 만들었다면 `git branch -D <이름>` 으로 지우고 다시 따거나, 다른 이름을 써요.',
      check: async (ws) => !!(await freshBranch(ws)),
      async stuck(ws) {
        const b = await workBranch(ws)
        if (!b || (await freshBranch(ws))) return null
        // Still on yesterday's (pushed) branch. Normal when the work arrives; only once today's fix
        // is being made there (edited or committed on it) is it worth saying.
        if (ws.pushes.some((p) => p.branch === b)) {
          if (fixed(await fileAt(ws, b, BUS)))
            return `오늘 수정을 어제 브랜치(${b})에 커밋했어요. 오늘 업무는 새 브랜치에 올려야 해요: \`git switch main\` → \`git switch -c fix/bus-cache\` 다음 다시 고쳐서 커밋해요.`
          if (fixed(await workingFile(ws, BUS)))
            return `지금 터미널은 어제 브랜치(${b})에 있어요. 고친 파일은 그대로 두고 \`git switch main\` → \`git switch -c fix/bus-cache\` 하면 바뀐 내용이 새 브랜치로 따라와요.`
          return null
        }
        // A branch made today that still carries yesterday's fix: cut from the wrong place.
        return `브랜치 이름(${b})은 괜찮아요! 다만 어제 미세먼지 브랜치 위에서 따서 어제 수정까지 딸려 있어요. \`git switch main\` 으로 돌아가서 다시 따 주세요. 지금 브랜치는 \`git branch -D ${b}\` 로 지워도 돼요.`
      },
    },
    {
      id: 'fix',
      label: '캐시 시간을 10초로 바꾸기',
      hint: '`code src/BusService.java` 에서 `new Cache<>(30)` 을 `new Cache<>(10)` 으로 바꾸고 Ctrl+S.',
      check: async (ws) => fixed(await workingFile(ws, BUS)),
    },
    {
      id: 'commit',
      label: '규칙대로 커밋하기 (fix: …)',
      hint: '커밋 메시지는 `fix: 설명` 형식이에요. 예) `git commit -am "fix: 버스 도착 캐시 10초로 단축"`. 메시지를 틀렸으면 `git commit --amend -m "fix: …"` 로 마지막 커밋 메시지를 고쳐요.',
      check: async (ws) => {
        const b = await freshBranch(ws)
        if (!b || !fixed(await fileAt(ws, b, BUS))) return false
        return (await aheadOfMain(ws, b)).some((c) => CONVENTION.test(c.commit.message.trim()))
      },
      async stuck(ws) {
        // Committed the fix, but the message does not start with a type.
        const b = await freshBranch(ws)
        if (!b || !fixed(await fileAt(ws, b, BUS))) return null
        const last = (await aheadOfMain(ws, b))[0]
        if (!last) return null
        const msg = last.commit.message.trim().split('\n')[0]
        return `커밋은 됐어요! 다만 메시지(${msg})가 규칙과 달라요. 맨 앞에 종류를 붙여요: \`git commit --amend -m "fix: 버스 도착 캐시 10초로 단축"\` 으로 마지막 커밋 메시지만 고칠 수 있어요.`
      },
    },
    {
      id: 'push',
      label: '원격 저장소에 push 하기',
      hint: '`git push origin <브랜치 이름>`',
      check: async (ws) => pushedFile(ws, BUS, (t) => fixed(t)),
    },
    {
      id: 'pr',
      label: 'PR 만들기 (gh pr create)',
      hint: '`gh pr create --title "fix: 버스 도착 캐시 10초로 단축" --body "버스 도착 정보가 30초 늦게 바뀌던 문제"`. push 한 브랜치에서 만들어요.',
      check: async (ws) => !!(await myPr(ws)),
    },
    {
      id: 'review',
      label: '리뷰 반영하고 승인 받기',
      hint: '`gh pr view --comments` 로 코멘트를 보고, `private static final int CACHE_SECONDS = 10;` 을 만들어 `new Cache<>(CACHE_SECONDS)` 로 바꿔요. 커밋하고 같은 브랜치에 push 하면 다시 리뷰해요.',
      check: async (ws) => (await myPr(ws))?.state === 'approved' && (await pushedFile(ws, BUS, named)),
      async stuck(ws) {
        const pr = await myPr(ws)
        if (!pr || pr.state === 'approved') return null
        if (named(await workingFile(ws, BUS)) && !named(await fileAt(ws, pr.branch, BUS)))
          return '상수로 고친 건 아직 커밋 전이에요. `git commit -am "refactor: 캐시 시간을 상수로"` 하고 push 해요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: 'main에서 새 브랜치',
      commands: ['cd commute-app', 'git switch main', 'git switch -c fix/bus-cache'],
      text: '새 업무는 항상 최신 main에서 새 브랜치로 시작해요. 어제 브랜치에 이어서 하면 두 작업이 한 PR에 섞여요.',
    },
    {
      title: '원인 보기',
      commands: ['cat src/BusService.java'],
      text: '`new Cache<>(30)` — 도착 정보를 30초 동안 재사용해서 화면이 늦게 바뀌어요.',
    },
    {
      title: '10초로 고치기',
      commands: ['code src/BusService.java'],
      edit: {
        file: '/home/intern/commute-app/src/BusService.java',
        find: 'new Cache<>(30)',
        replace: 'new Cache<>(10)',
      },
      text: '숫자만 바꾸고 Ctrl+S.',
    },
    {
      title: '규칙대로 커밋',
      commands: ['git diff', 'git commit -am "fix: 버스 도착 캐시 10초로 단축"'],
      text: '`-a` 는 이미 추적 중인 파일의 변경을 한 번에 add 해요. 메시지는 `fix:` + 무엇을 왜 바꿨는지.',
    },
    {
      title: 'push',
      commands: ['git push origin fix/bus-cache'],
      text: 'push 만으로는 main 에 들어가지 않아요. PR 을 만들어 리뷰를 받아야 해요.',
    },
    {
      title: 'PR 만들기',
      commands: [
        'gh pr create --title "fix: 버스 도착 캐시 10초로 단축" --body "버스 도착 정보가 30초 늦게 바뀌던 문제"',
        'gh pr view --comments',
      ],
      edit: {
        file: '/home/intern/commute-app/src/BusService.java',
        find: '    private final Cache<String, BusArrival> cache = new Cache<>(10); // seconds',
        replace:
          '    private static final int CACHE_SECONDS = 10;\n\n    private final Cache<String, BusArrival> cache = new Cache<>(CACHE_SECONDS);',
      },
      text: 'PR 제목도 커밋 메시지 규칙을 따라요. 리뷰어는 바뀐 줄을 보고 줄 번호에 코멘트를 남겨요. "10" 만 있으면 다음 사람은 10초인지 10개인지 몰라요. 이름 있는 상수로.',
    },
    {
      title: '리뷰 반영',
      commands: ['git commit -am "refactor: 버스 캐시 시간을 상수로"', 'git push origin fix/bus-cache', 'gh pr view'],
      text: '같은 브랜치에 push 하면 PR 이 그 커밋까지 따라가요. 새 PR 을 만들지 않아요. 고친 코멘트는 해결되고 리뷰어가 승인해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        at: '09:04',
        text: '어제 첫 PR 고생했어요! 오늘은 버스 쪽이에요. 버스가 이미 도착했는데 앱에는 "3분 후"로 떠 있대요. `src/BusService.java`의 캐시 시간을 봐 주세요.',
        prompt: 'a-bus-start',
      },
      {
        from: 'angel',
        at: '09:05',
        text: '아, 터미널은 어제 있던 브랜치에 그대로 있어요. 새 업무는 `git switch main` 으로 돌아가서 새 브랜치를 따요. 이름은 `fix/bus-cache` 로 해요 (push 할 때도 이 이름이에요). 그리고 커밋 메시지 규칙! `fix: 무엇을 고쳤는지` 처럼 앞에 종류를 붙여요. 기능 추가는 `feat:`, 문서는 `docs:`.',
      },
    ],
    steps: {
      branch: [{ from: 'angel', text: '새 업무 = 새 브랜치, 잘했어요' }],
      commit: [{ from: 'devil', text: '커밋 메시지 봤어. 규칙 지켰네. 이제 올려.' }],
      push: [
        {
          from: 'angel',
          text: 'push 했으면 PR 을 만들어요. `gh pr create --title "…" --body "…"`, 아니면 소스 제어 앱 `PR` 탭. 리뷰는 {{park}} 님이 봐 줄 거예요.',
        },
      ],
      pr: [
        {
          from: 'park',
          text: '박지훈입니다. 리뷰 남겼어요. 숫자 하나지만 이름은 있어야 해요. `gh pr view --comments` 로 봐 주세요.',
        },
      ],
    },
    complete: [
      { from: 'devil', text: '승인 났길래 PR 머지했어. 버스 민원 줄었다. 커밋 메시지는 계속 그렇게 써.' },
      {
        from: 'angel',
        text: '두 번째 PR까지 완료! 이제 브랜치 → 수정 → 커밋 → push 흐름은 익숙해졌죠?',
        prompt: 'a-bus-done',
      },
    ],
    prompts: {
      'a-bus-start': [
        {
          text: '캐시를 줄이면 API 호출이 늘지 않을까요?',
          effects: { angel: 5, devil: 3 },
          reactions: [
            { from: 'angel', text: '오, 좋은 질문! 10초 정도는 괜찮다고 인프라팀이 확인해 줬어요.' },
            { from: 'devil', text: '(지나가며) 그런 걸 먼저 묻는 건 좋은 습관이야.' },
          ],
        },
        {
          text: '바로 볼게요!',
          effects: { angel: 3 },
          reactions: [{ from: 'angel', text: '화이팅!' }],
        },
      ],
      'a-bus-done': [
        {
          text: '네! 이제 혼자서도 할 수 있을 것 같아요.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '그럼 다음엔 조금 어려운 걸 줘 볼게요' }],
        },
        {
          text: '아직 커밋 메시지가 헷갈려요.',
          effects: { angel: 2 },
          reactions: [{ from: 'angel', text: '위키 Git 문서에 예시 모아 뒀어요. 자주 보면 금방 익숙해져요.' }],
        },
      ],
    },
  },
}
