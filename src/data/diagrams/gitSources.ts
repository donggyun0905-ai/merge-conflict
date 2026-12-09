import type { GitDiagramSource } from './gitTypes'

/**
 * Git diagrams for the git and collab books (8-13b). Each step's commands really run in the
 * game's Git engine; after changing anything here run `npm run diagrams` to rebuild git.gen.json.
 * Commits get ids c1, c2, … in the order they were made (setup commits included), and
 * `glow` may name them, a branch tag (`b:main`), a file (`f:dust.txt`) or an area (`area:stage`).
 */
export const gitSources: GitDiagramSource[] = [
  {
    id: 'git-why',
    title: '세 칸을 건너가는 파일',
    areas: true,
    setup: [],
    steps: [
      {
        run: [],
        say: '**작업 폴더** (고치는 곳) · **스테이징** (커밋에 담을 것) · **저장소** (기록).',
        glow: ['area:work', 'area:stage', 'area:repo'],
      },
      {
        run: ['echo "맑음" > weather.txt'],
        say: '파일을 만들면 **작업 폴더**에만 있어요. git 은 아직 기록하지 않아요.',
      },
      { run: ['git add weather.txt'], say: '`git add` 로 **스테이징**에 담아요. 다음 커밋에 들어갈 것이에요.' },
      {
        run: ['git commit -m "feat: 날씨"'],
        say: '`git commit` 하면 담은 것이 **커밋** 하나가 되어 저장소에 쌓여요.',
      },
      {
        run: ['echo "흐림" >> weather.txt', 'git add weather.txt', 'git commit -m "fix: 흐림"'],
        show: 'git add weather.txt  →  git commit -m "fix: 흐림"',
        say: '고치고 add · commit 할 때마다 커밋 동그라미가 하나씩 늘어요.',
      },
    ],
  },
  {
    id: 'git-commands',
    title: '자주 쓰는 명령이 바꾸는 것',
    areas: true,
    setup: ['echo "맑음" > weather.txt', 'git add weather.txt', 'git commit -m "feat: 날씨"'],
    steps: [
      { run: [], show: '', say: '커밋이 하나 있고 작업 폴더 · 스테이징은 깨끗해요.' },
      { run: ['echo "흐림" >> weather.txt'], say: '파일을 고쳤어요. 작업 폴더에 **고친 파일**이 생겨요.' },
      {
        run: ['git status'],
        say: '`git status` 는 어느 칸에 무엇이 있는지 알려 줘요. 헷갈리면 일단 이것부터.',
        glow: ['area:work', 'area:stage'],
      },
      {
        run: ['git diff'],
        say: '`git diff` 는 작업 폴더에서 **무엇이 바뀌었는지** 줄 단위로 보여 줘요.',
        glow: ['f:weather.txt'],
      },
      { run: ['git add weather.txt'], say: '`git add` 로 스테이징에. 담은 것은 `git diff --staged` 로 봐요.' },
      { run: ['git commit -m "fix: 흐림"'], say: '`git commit` 으로 커밋이 하나 늘고, 두 칸은 다시 깨끗해요.' },
      {
        run: ['git log --oneline'],
        say: '`git log --oneline` 은 커밋을 최신부터 한 줄씩 보여 줘요.',
        glow: ['c1', 'c2'],
      },
      {
        run: ['git switch -c fix/rain'],
        say: '`git switch -c` 는 새 브랜치를 만들고 옮겨 가요. 지금 커밋을 함께 가리켜요.',
      },
    ],
  },
  {
    id: 'git-bugfix',
    title: '버그 고치는 순서 (회사 규칙)',
    areas: true,
    setup: [
      'echo "좋음 30" > dust.txt',
      'git add dust.txt',
      'git commit -m "feat: 등급"',
      'echo "예보" > forecast.txt',
      'git add forecast.txt',
      'git commit -m "feat: 예보"',
    ],
    steps: [
      { run: [], show: '', say: '`main` 에 커밋 두 개. 규칙: **main 에서 바로 고치지 않아요.**', glow: ['b:main'] },
      { run: ['git switch -c fix/dust'], say: '1. `git switch -c fix/…` 로 작업 브랜치부터 만들어요.' },
      { run: ['echo "좋음 80" > dust.txt'], say: '2. 코드를 고치고 저장. 작업 폴더에 고친 파일이 생겨요.' },
      {
        run: ['git status', 'git diff'],
        show: 'git diff',
        say: '3. `git status` · `git diff` 로 내가 고친 것만 바뀌었는지 봐요.',
        glow: ['f:dust.txt'],
      },
      {
        run: ['git add dust.txt', 'git commit -m "fix: 기준 80"'],
        show: 'git commit -m "fix: 기준 80"',
        say: '4. add → commit. 커밋은 `fix/dust` 에만 생기고 `main` 은 그대로예요.',
        glow: ['b:main'],
      },
      {
        run: ['git switch main', 'git merge fix/dust'],
        show: 'git merge fix/dust',
        say: '5. push · PR 리뷰 뒤 `main` 에 합쳐져요. `main` 이 고친 커밋으로 와요.',
      },
    ],
  },
  {
    id: 'collab-message',
    title: '나쁜 메시지 · 좋은 메시지',
    setup: ['echo "시작" > app.txt', 'git add app.txt', 'git commit -m "시작"'],
    steps: [
      { run: [], show: '', say: '같은 일을 두 사람이 했어요. 커밋 메시지만 달라요.' },
      {
        run: [
          'git switch -c try/a',
          'echo 1 >> app.txt',
          'git add app.txt',
          'git commit -m "수정"',
          'echo 2 >> app.txt',
          'git add app.txt',
          'git commit -m "최종"',
        ],
        show: 'git commit -m "최종"',
        say: '`수정` · `최종`: 나중에 log 를 봐도 **무엇을 왜** 했는지 몰라요.',
      },
      {
        run: [
          'git switch main',
          'git switch -c feat/emoji',
          'echo 1 >> app.txt',
          'git add app.txt',
          'git commit -m "fix: 기준 80"',
          'echo 2 >> app.txt',
          'git add app.txt',
          'git commit -m "feat: 이모지"',
        ],
        show: 'git commit -m "feat: 이모지"',
        say: '`종류: 무엇을` 으로 쓰면 log 만 봐도 무슨 커밋인지 알아요.',
      },
      {
        run: ['git log --oneline'],
        say: '`git log --oneline` 은 메시지 첫 줄만 보여요. **한 커밋엔 한 가지 일**만.',
        glow: ['c4', 'c5'],
      },
    ],
  },
  {
    id: 'collab-restore',
    title: '커밋 전에 되돌리기 (restore)',
    areas: true,
    setup: ['echo "맑음" > weather.txt', 'git add weather.txt', 'git commit -m "feat: 날씨"'],
    steps: [
      {
        run: ['echo "실수" >> weather.txt', 'echo "로그" > debug.log', 'git add .'],
        show: 'git add .',
        say: '`git add .` 로 **전부** 담았더니 `debug.log` 까지 스테이징됐어요.',
        glow: ['f:debug.log'],
      },
      {
        run: ['git restore --staged debug.log'],
        say: '`restore --staged` 는 **스테이징에서만** 빼요. 파일 내용은 그대로예요.',
      },
      {
        run: ['git restore --staged weather.txt'],
        say: '`weather.txt` 도 빼요. 이제 둘 다 작업 폴더에 있어요.',
      },
      {
        run: ['git restore weather.txt'],
        say: '`git restore 파일` 은 변경을 **버리고** 마지막 커밋으로. 되찾을 수 없어요.',
        glow: ['f:weather.txt'],
      },
      { run: ['rm debug.log'], say: '필요 없는 파일은 `rm`. `git status` 가 다시 깨끗해요.' },
    ],
  },
  {
    id: 'collab-merge',
    title: '갈라진 브랜치가 만나기 (merge · 충돌)',
    areas: true,
    setup: [
      'echo "좋음 30" > dust.txt',
      'git add dust.txt',
      'git commit -m "feat: 등급"',
      'git switch -c feat/emoji',
      'echo "좋음 80 :)" > dust.txt',
      'git add dust.txt',
      'git commit -m "feat: 표정"',
    ],
    steps: [
      { run: [], show: '', say: '`feat/emoji` 에서 `dust.txt` 의 한 줄을 고쳐 커밋했어요.', glow: ['c2'] },
      {
        run: ['git switch main', 'echo "좋음 50" > dust.txt', 'git add dust.txt', 'git commit -m "fix: 기준 50"'],
        show: 'git commit -m "fix: 기준 50"',
        say: '그사이 `main` 에서도 **같은 줄**을 다르게 고쳤어요. 두 갈래가 됐어요.',
      },
      {
        run: ['git merge feat/emoji'],
        say: '`git merge` 가 멈춰요. 같은 줄을 서로 다르게 고쳐서 **충돌**이에요.',
      },
      {
        run: ['echo "좋음 50 :)" > dust.txt', 'git add dust.txt'],
        show: 'git add dust.txt',
        say: '표시 줄을 지우고 맞는 내용으로 고친 뒤 `git add` 로 해결을 알려요.',
      },
      {
        run: ['git commit -m "merge: 표정"'],
        say: '커밋하면 **부모가 둘인** merge 커밋이 생기며 두 갈래가 만나요.',
      },
    ],
  },
  {
    id: 'collab-revert',
    title: 'revert (기록 남김) 와 reset (없던 일)',
    setup: [
      'echo 1 > app.txt',
      'git add app.txt',
      'git commit -m "feat: 날씨"',
      'echo 2 >> app.txt',
      'git add app.txt',
      'git commit -m "feat: 등급"',
      'echo 3 >> app.txt',
      'git add app.txt',
      'git commit -m "fix: 버그"',
    ],
    steps: [
      {
        run: [],
        show: '',
        say: '세 번째 커밋이 문제예요. 이미 push 해서 팀원이 받아 갔어요.',
        glow: ['c3'],
      },
      {
        run: ['git revert HEAD'],
        say: '`git revert` 는 지우지 않고 **반대로 고치는 커밋**을 새로 붙여요.',
      },
      {
        run: ['git switch -c local', 'echo 4 >> app.txt', 'git add app.txt', 'git commit -m "wip: 실수"'],
        show: 'git commit -m "wip: 실수"',
        say: '이번엔 **아직 push 안 한** 내 브랜치에 실수 커밋이 생겼어요.',
      },
      {
        run: ['git reset --hard HEAD~1'],
        say: '`reset --hard` 는 커밋을 **없던 일로** 해요. push 하기 전에만 써요.',
      },
    ],
  },
  {
    id: 'collab-cherry-pick',
    title: '커밋 하나만 옮겨 오기 (cherry-pick)',
    setup: [
      'echo 1 > app.txt',
      'git add app.txt',
      'git commit -m "v2.1"',
      'git switch -c release/2.1',
      'git switch main',
      'git switch -c feat/retry',
      'echo "재시도" > retry.txt',
      'git add retry.txt',
      'git commit -m "feat: 재시도"',
      'echo "시간 초과 10초" > timeout.txt',
      'git add timeout.txt',
      'git commit -m "fix: 시간 초과"',
    ],
    steps: [
      {
        run: [],
        show: '',
        say: '`feat/retry` 에 덜 된 기능과 **급한 버그 수정**이 같이 있어요.',
        glow: ['c3'],
      },
      { run: ['git switch release/2.1'], say: '릴리스 브랜치로 가요. 덜 된 기능은 아직 넣으면 안 돼요.' },
      {
        run: ['git cherry-pick feat/retry'],
        say: '`cherry-pick` 은 그 커밋의 변경만 **복사**해 지금 브랜치 끝에 붙여요.',
      },
      {
        run: [],
        show: '',
        say: '내용은 같아도 부모가 달라 **새 커밋 (새 해시)**. 원래 커밋도 그대로예요.',
        glow: ['c3', 'c4'],
      },
    ],
  },
  {
    id: 'collab-secret',
    title: '비밀 파일과 .gitignore',
    areas: true,
    setup: ['echo "앱" > app.txt', 'git add app.txt', 'git commit -m "feat: 앱"'],
    steps: [
      {
        run: ['echo "KEY=abc" > push.env', 'git add .', 'git commit -m "feat: 푸시"'],
        show: 'git commit -m "feat: 푸시"',
        say: '실수로 비밀 키 파일 `push.env` 를 커밋했어요.',
        glow: ['f:push.env'],
      },
      {
        run: ['git rm --cached push.env'],
        say: '`git rm --cached` 는 저장소에서만 빼요. 내 PC 의 파일은 남아요.',
      },
      {
        run: ['echo "*.env" >> .gitignore', 'git add .gitignore', 'git commit -m "chore: env 무시"'],
        show: 'git commit -m "chore: env 무시"',
        say: '`.gitignore` 에 `*.env` 를 넣고 커밋. 이제 git 이 `.env` 를 못 본 척해요.',
      },
      {
        run: ['git add .'],
        say: '`git add .` 를 해도 `push.env` 는 스테이징에 **못 들어가요**.',
        glow: ['area:stage'],
      },
      {
        run: [],
        show: '',
        say: '하지만 예전 커밋엔 키가 **그대로** 있어요. 키는 폐기하고 새로 받아요.',
        glow: ['c2'],
      },
    ],
  },
]
