import { HOME } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { DUST_GRADE_PATH } from '../terminal/seed'
import type { Workspace } from '../terminal/workspace'
import { aheadOfMain, fileAt, pushedFile, workBranch, workingFile } from './helpers'
import type { MissionDef } from './types'

const BUS = 'src/BusService.java'
const fixed = (src: string | null) => !!src && /new Cache<>\(\s*10\s*\)/.test(src)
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
  summary: '버스 도착 정보 캐시를 30초에서 10초로 줄이고, 규칙에 맞는 커밋 메시지로 올린다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'collab-message',
  parSeconds: 200,
  parCommands: 9,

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
      text: 'PR 제목도 커밋 메시지 규칙을 따라요.',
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
    },
    complete: [
      { from: 'devil', text: 'PR 머지했어. 버스 민원 줄었다. 커밋 메시지는 계속 그렇게 써.' },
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
