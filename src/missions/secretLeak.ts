import type { Disk } from '../terminal/fs'
import { COWORKER, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { fileAt, gitignores, onBranch } from './helpers'
import type { MissionDef } from './types'
import type { Workspace } from '../terminal/workspace'

const BRANCH = 'feat/push-alert'
const ENV = 'config/push.env'
const PUSH = 'src/PushService.java'

const PUSH_SERVICE = `package commute;

public class PushService {

    private final String apiKey = System.getenv("PUSH_API_KEY");

    public void send(String memberId, String text) {
        PushApi.send(apiKey, memberId, text);
    }
}
`
// A made-up key for the story; nothing real.
const ENV_FILE = `PUSH_API_KEY=dtv_live_FAKE_7f3a9c21e04b
PUSH_SENDER=commute-app
`

async function prepareBranch(disk: Disk) {
  if (await branchExists(disk, BRANCH)) return
  await commitToBranch(disk, {
    branch: BRANCH,
    files: { [PUSH]: PUSH_SERVICE },
    message: 'feat: 버스 도착 푸시 알림 서비스',
    author: COWORKER,
    isoDate: '2026-12-04T09:40:00+09:00',
  })
  await commitToBranch(disk, {
    branch: BRANCH,
    files: { [ENV]: ENV_FILE },
    message: 'chore: 푸시 설정 추가',
    author: COWORKER,
    isoDate: '2026-12-04T10:20:00+09:00',
  })
}

/** At `ref`: the key file is out of the repository, .gitignore keeps it out, and the feature is still there. */
async function cleanAt(ws: Workspace, ref: string): Promise<boolean> {
  return (
    (await fileAt(ws, ref, ENV)) === null &&
    gitignores(await fileAt(ws, ref, '.gitignore'), ENV) &&
    (await fileAt(ws, ref, PUSH)) !== null
  )
}

export const secretLeak: MissionDef = {
  id: 'secret-leak',
  title: 'API 키 유출',
  summary: '동료가 푸시 API 키가 든 설정 파일을 커밋해 올렸다. 저장소에서 빼고 다시는 안 올라가게 막는다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-secret',
  names: ['feat/push-alert'],
  parSeconds: 240,
  parCommands: 7,

  async setup(disk) {
    await seedCommuteApp(disk)
    await prepareBranch(disk)
  },
  prepareWork: prepareBranch,

  steps: [
    {
      id: 'switch',
      label: 'feat/push-alert 브랜치로 이동',
      hint: '`git switch feat/push-alert` 후 `git log --oneline` 으로 어떤 커밋이 키를 올렸는지 봐요.',
      check: (ws) => onBranch(ws, BRANCH),
    },
    {
      id: 'untrack',
      label: '키 파일을 저장소에서 빼고 .gitignore 에 등록해 커밋',
      hint: '`git rm --cached config/push.env` 로 저장소에서만 빼고, `.gitignore` 파일에 `*.env` 한 줄을 넣어 `git add .gitignore` 한 뒤 커밋해요. 파일은 `echo "*.env" >> .gitignore` 로 만들 수 있어요.',
      check: (ws) => cleanAt(ws, BRANCH),
    },
    {
      id: 'push',
      label: '정리한 브랜치 올리기',
      hint: '`git push origin feat/push-alert`',
      check: async (ws) => {
        for (const p of ws.pushes) if (p.branch === BRANCH && (await cleanAt(ws, p.oid))) return true
        return false
      },
    },
  ],

  solution: [
    {
      title: '무엇이 올라갔나',
      commands: ['cd ~/commute-app', 'git switch feat/push-alert', 'git log --oneline', 'cat config/push.env'],
      text: '"chore: 푸시 설정 추가" 커밋에 PUSH_API_KEY 가 그대로 들어 있다. 원격에 올라간 순간 저장소를 볼 수 있는 모두에게 키가 노출된 것이다.',
    },
    {
      title: '저장소에서 빼고 막기',
      commands: ['git rm --cached config/push.env', 'echo "*.env" >> .gitignore', 'git add .gitignore'],
      text: '`--cached` 는 저장소(인덱스)에서만 빼고 내 PC의 파일은 남긴다 — 로컬 실행엔 키가 필요하니까. .gitignore 에 *.env 를 넣으면 앞으로 git add . 를 해도 설정 파일이 안 올라간다.',
    },
    {
      title: '커밋하고 올리기',
      commands: ['git commit -m "fix: 푸시 API 키 파일 저장소에서 제거"', 'git push origin feat/push-alert'],
      text: '중요: 지금 커밋으로 지워도 예전 커밋에는 키가 남아 있다. 그래서 키는 반드시 폐기하고 새로 발급해야 한다 (이번엔 보안팀이 처리). 키는 처음부터 환경 변수나 비밀 저장소에 두자.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '보안 경보. feat/push-alert 브랜치에 푸시 API 실서비스 키가 올라갔어. 키 폐기는 보안팀에 요청했고, 넌 1시간 반 안에 저장소부터 정리해.',
      },
      {
        from: 'angel',
        text: '브랜치로 가서 `git log --oneline` 으로 키가 든 커밋부터 찾아봐요. 파일은 내 PC엔 남기고 저장소에서만 빼야 해요 — `git rm --cached` 를 써 봐요.',
      },
    ],
    steps: {
      switch: [
        {
          from: 'angel',
          text: 'config/push.env 가 보이죠? 저장소에서 빼고, .gitignore 에 *.env 를 넣어서 다시는 못 올라가게 막아요.',
        },
      ],
      untrack: [
        {
          from: 'devil',
          text: '커밋했다고 끝 아냐. 예전 커밋엔 키가 그대로 남아 있어. 그래서 키 폐기가 먼저인 거고. 이제 올려.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '확인했어. 보안팀이 새 키 발급했고 서버 환경 변수에 넣었다. 키는 절대 커밋하지 마. 누구든.',
      },
      {
        from: 'angel',
        text: '침착하게 잘 처리했어요! 오늘 배운 .gitignore 는 새 프로젝트 만들 때 제일 먼저 챙겨요',
      },
    ],
  },
}
