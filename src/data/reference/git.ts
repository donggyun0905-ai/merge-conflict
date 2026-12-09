import type { RefEntry } from './types'

/** Git: the 20 commands of an ordinary working day. Examples run in commute-app (setup ones at home). */
export const gitEntries: RefEntry[] = [
  {
    id: 'git-config',
    name: 'git config',
    summary: 'Git 버전 확인 · 내 이름과 이메일 등록',
    syntax: ['git --version', 'git config --global user.name "이름"', 'git config --global --list'],
    body: 'Git 을 처음 쓰면 커밋에 남을 이름과 이메일부터 등록해요. `--global` 은 이 PC 의 모든 저장소에 쓰는 설정이라 저장소 밖에서도 돼요 (~/.gitconfig 에 저장). `--global` 없이 치면 지금 저장소에만 적용돼요.',
    options: [
      ['--global', '이 PC 전체 설정 (~/.gitconfig)'],
      ['--list', '설정 목록 보기'],
    ],
    examples: [
      {
        title: '설치 확인 · 이름 등록',
        cwd: 'home',
        steps: [
          { cmd: 'git --version', out: 'git version 2.43.0' },
          { cmd: 'git config --global user.name "김인턴"', out: '' },
          { cmd: 'git config --global user.email "intern@dativus.example"', out: '' },
          { cmd: 'git config --global --list', out: 'user.name=김인턴\nuser.email=intern@dativus.example' },
        ],
      },
    ],
    cautions: ['이름은 공개 저장소에 그대로 남아요. 회사 저장소에는 회사 이메일을 써요.'],
    chapters: ['git-why'],
    seeAlso: ['git-init', 'git-commit'],
  },
  {
    id: 'git-init',
    name: 'git init',
    summary: '지금 폴더를 새 Git 저장소로',
    syntax: ['git init', 'git init <폴더>'],
    body: '폴더 안에 숨은 `.git` 폴더를 만들어서 기록을 시작해요. 이미 있는 회사 저장소는 init 하지 않고 받아(clone) 와요. 내 연습 · 새 프로젝트를 시작할 때 써요.',
    options: [['-b 이름', '첫 브랜치 이름 (기본 main)']],
    examples: [
      {
        title: '연습 저장소 만들기',
        cwd: 'home',
        steps: [
          { cmd: 'mkdir git-practice', out: '' },
          { cmd: 'cd git-practice', out: '' },
          { cmd: 'git init', out: 'Initialized empty Git repository in /home/intern/git-practice/.git/' },
          { cmd: 'ls -a', out: '.git/' },
        ],
      },
    ],
    cautions: ['저장소 안에서 또 init 하지 않아요. 이미 있으면 "Reinitialized" 라고 나와요.'],
    chapters: ['git-commands'],
    seeAlso: ['git-config', 'git-add', 'git-status'],
  },
  {
    id: 'git-clone',
    name: 'git clone',
    summary: '서버의 저장소를 내 PC 로 받아 오기',
    syntax: ['git clone <주소>', 'git clone <주소> <폴더>'],
    body: '서버에 있는 저장소를 커밋 기록까지 통째로 복사해 와요. 회사에 들어오면 init 이 아니라 clone 으로 시작해요. 받은 저장소에는 origin (받아 온 주소) 이 자동으로 설정돼서 바로 pull · push 할 수 있어요. 폴더 이름을 안 쓰면 주소 끝 이름 (commute-app) 으로 받아요.',
    options: [],
    examples: [
      {
        title: '회사 저장소를 다른 이름으로 받기',
        cwd: 'home',
        steps: [
          {
            cmd: 'git clone https://git.dativus.example/dativus/commute-app.git commute-copy',
            out: "Cloning into 'commute-copy'...\nremote: Enumerating objects: 14, done.\nReceiving objects: 100% (14/14), done.",
          },
          { cmd: 'cd commute-copy', out: '' },
          {
            cmd: 'git remote -v',
            out: 'origin\thttps://git.dativus.example/dativus/commute-app.git (fetch)\norigin\thttps://git.dativus.example/dativus/commute-app.git (push)',
          },
        ],
      },
    ],
    cautions: ['같은 이름의 폴더가 이미 있으면 받지 않아요 ("already exists"). 다른 폴더 이름을 붙여요.'],
    chapters: ['git-commands'],
    seeAlso: ['git-init', 'git-push', 'git-log'],
  },
  {
    id: 'git-status',
    name: 'git status',
    summary: '지금 무엇이 바뀌었고 무엇이 커밋될지',
    syntax: ['git status'],
    body: '가장 자주 치는 Git 명령. 지금 브랜치, 바뀐 파일, 스테이징된 파일(다음 커밋에 들어갈 것), Git 이 아직 모르는 새 파일을 보여 줘요. 무언가 하기 전후로 습관처럼 확인해요.',
    options: [],
    examples: [
      {
        title: '깨끗한 상태',
        cwd: 'repo',
        steps: [{ cmd: 'git status', out: 'On branch main\nnothing to commit, working tree clean' }],
      },
      {
        title: '고친 파일 · 새 파일 · 스테이징',
        cwd: 'repo',
        setup: ['echo "// 메모" >> README.md', 'touch src/Todo.java'],
        steps: [
          {
            cmd: 'git status',
            out: 'On branch main\nChanges not staged for commit:\n  (use "git add <file>..." to update what will be committed)\n\tmodified:   README.md\n\nUntracked files:\n\tsrc/Todo.java',
          },
          { cmd: 'git add README.md', out: '' },
          {
            cmd: 'git status',
            out: 'On branch main\nChanges to be committed:\n  (use "git restore --staged <file>..." to unstage)\n\tmodified:   README.md\n\nUntracked files:\n\tsrc/Todo.java',
          },
        ],
      },
    ],
    cautions: ['"Changes to be committed" 에 있는 것만 다음 커밋에 들어가요.'],
    chapters: ['git-commands'],
    seeAlso: ['git-add', 'git-diff'],
  },
  {
    id: 'git-add',
    name: 'git add',
    summary: '바뀐 파일을 다음 커밋에 담기 (스테이징)',
    syntax: ['git add <파일|폴더...>', 'git add .'],
    body: '커밋은 "스테이징된 것"만 저장해요. `git add` 로 이번 커밋에 넣을 변경을 골라 담아요. 관련 있는 변경끼리 나눠 담으면 커밋 기록이 읽기 쉬워져요.',
    options: [
      ['.', '지금 폴더 아래 바뀐 것 전부'],
      ['-A', '저장소 전체의 바뀐 것 전부 (지운 파일 포함)'],
    ],
    examples: [
      {
        title: '하나만 담기',
        cwd: 'repo',
        setup: ['echo "// a" >> README.md', 'echo "// b" >> src/BusService.java'],
        steps: [
          { cmd: 'git add README.md', out: '' },
          {
            cmd: 'git status',
            out: 'On branch main\nChanges to be committed:\n  (use "git restore --staged <file>..." to unstage)\n\tmodified:   README.md\n\nChanges not staged for commit:\n  (use "git add <file>..." to update what will be committed)\n\tmodified:   src/BusService.java',
          },
        ],
      },
    ],
    cautions: [
      '`git add .` 은 편하지만 비밀번호 파일 · 로그 같은 것까지 담길 수 있어요. 커밋 전에 `git status` 로 확인.',
      '담은 걸 다시 빼려면 `git restore --staged <파일>`.',
    ],
    chapters: ['git-commands', 'collab-secret'],
    seeAlso: ['git-status', 'git-commit', 'git-restore'],
    anim: 'git-why',
  },
  {
    id: 'git-commit',
    name: 'git commit',
    summary: '담아 둔 변경을 기록으로 저장',
    syntax: ['git commit -m "메시지"', 'git commit -am "메시지"', 'git commit --amend'],
    body: '스테이징된 변경을 하나의 커밋으로 저장해요. 메시지는 "무엇을 왜" — 팀 규칙은 `fix: …`, `feat: …` 처럼 종류를 앞에 붙여요.',
    options: [
      ['-m "메시지"', '커밋 메시지'],
      ['-a', '이미 Git 이 아는 파일의 변경은 add 없이 함께 (새 파일은 안 됨)'],
      ['--amend', '마지막 커밋을 고치기 (메시지 · 빠뜨린 파일)'],
    ],
    examples: [
      {
        title: '담고 커밋',
        cwd: 'repo',
        setup: ['echo "// 메모" >> README.md'],
        steps: [
          { cmd: 'git add README.md', out: '' },
          {
            cmd: 'git commit -m "docs: README 메모 추가"',
            out: '[main 2e8dc9d] docs: README 메모 추가\n 1 file changed',
          },
        ],
      },
      {
        title: '아무것도 안 담았을 때',
        cwd: 'repo',
        setup: ['echo "// 메모" >> README.md'],
        steps: [
          {
            cmd: 'git commit -m "docs: 메모"',
            out: 'On branch main\nnothing added to commit (use "git add" to track)',
          },
        ],
      },
    ],
    cautions: [
      '이미 push 한 커밋을 `--amend` 로 고치면 원격과 기록이 달라져요. 공유된 커밋은 고치지 말고 새 커밋으로.',
    ],
    chapters: ['git-commands', 'collab-message'],
    seeAlso: ['git-add', 'git-log', 'git-push'],
    anim: 'git-commands',
  },
  {
    id: 'git-log',
    name: 'git log',
    summary: '커밋 기록 보기',
    syntax: ['git log [--oneline] [--graph] [-n 수] [브랜치|태그]'],
    body: '커밋을 최신부터 보여 줘요. 누가 · 언제 · 무엇을 했는지. `--oneline` 은 한 줄씩 짧게, `--graph` 는 브랜치가 갈라지고 합쳐진 모양까지.',
    options: [
      ['--oneline', '짧은 해시와 제목만'],
      ['--graph', '갈라짐 · 합침을 선으로'],
      ['-n 3 · -3', '최근 3개만'],
    ],
    examples: [
      {
        title: '짧게 · 최근 것만',
        cwd: 'repo',
        steps: [
          {
            cmd: 'git log --oneline',
            out: 'df37d3e feat: 미세먼지 등급 표시\ncb421b8 feat: 에어코리아 미세먼지 수집 추가\n7b19bd5 feat: 출근길 앱 초기 구조',
          },
          {
            cmd: 'git log -n 1',
            out: 'commit df37d3e272b30d4d76ca3baa176c69ee79a25a62\nAuthor: 전임자 <former@dativus.example>\nDate:   2025. 6. 20. 오후 6:55:00\n\n    feat: 미세먼지 등급 표시',
          },
        ],
      },
      {
        title: '합친 기록을 그림으로',
        cwd: 'repo',
        setup: [
          'git switch -c feat/bus',
          'echo "// 버스" >> src/BusService.java',
          'git commit -am "feat: 버스 도착 알림"',
          'git switch main',
          'echo "// 메모" >> README.md',
          'git commit -am "docs: 메모"',
          'git merge feat/bus',
        ],
        steps: [
          {
            cmd: 'git log --oneline --graph',
            out: "* 6b2a105 Merge branch 'feat/bus' into main\n|\\\n| * 00176e5 feat: 버스 도착 알림\n* | b178a90 docs: 메모\n|/\n* df37d3e feat: 미세먼지 등급 표시\n* cb421b8 feat: 에어코리아 미세먼지 수집 추가\n* 7b19bd5 feat: 출근길 앱 초기 구조",
          },
        ],
      },
    ],
    cautions: [],
    chapters: ['git-commands'],
    seeAlso: ['git-show'],
  },
  {
    id: 'git-diff',
    name: 'git diff',
    summary: '무엇이 바뀌었는지 줄 단위로',
    syntax: ['git diff', 'git diff --staged'],
    body: '마지막 커밋 이후 바뀐 내용을 보여 줘요. `-` 는 지운 줄, `+` 는 더한 줄, `@@ -11,3 +11,4 @@` 은 "원래 11번째 줄부터 3줄이, 새 파일에서는 11번째 줄부터 4줄이 됐다"는 뜻이에요.',
    options: [
      ['(없음)', '아직 add 하지 않은 변경'],
      ['--staged', 'add 한 변경 (다음 커밋에 들어갈 것)'],
    ],
    examples: [
      {
        title: '고친 내용 확인',
        cwd: 'repo',
        setup: ['echo "## 연락처" >> README.md'],
        steps: [
          {
            cmd: 'git diff',
            out: 'diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n@@ -11,3 +11,4 @@\n ## 브랜치 규칙\n - main 브랜치에 직접 push 금지\n - 버그 수정: fix/<내용>, 기능 추가: feat/<내용>\n+## 연락처',
          },
        ],
      },
      {
        title: 'add 하고 나면 --staged 로',
        cwd: 'repo',
        setup: ['echo "## 연락처" >> README.md', 'git add README.md'],
        steps: [
          { cmd: 'git diff', out: '' },
          {
            cmd: 'git diff --staged',
            out: 'diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n@@ -11,3 +11,4 @@\n ## 브랜치 규칙\n - main 브랜치에 직접 push 금지\n - 버그 수정: fix/<내용>, 기능 추가: feat/<내용>\n+## 연락처',
          },
        ],
      },
    ],
    cautions: ['커밋하기 전에 `git diff --staged` 로 한 번 훑어보면 실수(디버그 출력 · 비밀번호)를 잡아요.'],
    chapters: ['git-commands', 'git-bugfix'],
    seeAlso: ['git-status', 'git-show'],
  },
  {
    id: 'git-show',
    name: 'git show',
    summary: '커밋 하나를 자세히',
    syntax: ['git show [커밋|태그]', 'git show <커밋>:<파일>'],
    body: '커밋 하나의 정보와 그 커밋이 바꾼 내용을 보여 줘요. 커밋은 해시 · 브랜치 · 태그 · `HEAD~1`(하나 전) 로 가리켜요. `커밋:파일` 은 그때의 파일 내용.',
    options: [
      ['HEAD', '지금 커밋 (기본)'],
      ['HEAD~2', '두 개 전 커밋'],
      ['커밋:경로', '그 커밋 시점의 파일'],
    ],
    examples: [
      {
        title: '하나 전 커밋이 바꾼 것',
        cwd: 'repo',
        steps: [
          {
            cmd: 'git show HEAD~1',
            out: 'commit cb421b8db729ea33784a3ec2253867b87286813e\nAuthor: 한결 <hangyeol@dativus.example>\nDate:   2025. 5. 10. 오후 3:30:00\n\n    feat: 에어코리아 미세먼지 수집 추가\n\ndiff --git a/src/DustService.java b/src/DustService.java\n--- /dev/null\n+++ b/src/DustService.java\n@@ -0,0 +1,9 @@\n+package commute;\n+\n+public class DustService {\n+\n+    public int pm10(String station) {\n+        String xml = HttpClient.get(AirKoreaApi.URL, station);\n+        return AirKoreaParser.pm10(xml);\n+    }\n+}',
          },
        ],
      },
      {
        title: '예전 파일 내용',
        cwd: 'repo',
        steps: [
          {
            cmd: 'git show HEAD~2:README.md | head -3',
            out: '# 맑은 출근길 (commute-app)\n\n출근길 날씨 · 미세먼지 · 버스 도착 정보를 한 화면에 보여주는 사내 데스크톱 앱.',
          },
        ],
      },
    ],
    cautions: [],
    chapters: ['git-commands'],
    seeAlso: ['git-log', 'git-diff'],
  },
  {
    id: 'git-branch',
    name: 'git branch',
    summary: '브랜치 목록 · 만들기 · 지우기',
    syntax: ['git branch', 'git branch <이름>', 'git branch -d <이름>'],
    body: '브랜치는 main 을 건드리지 않고 작업하는 갈래예요. 이름 없이 치면 목록(`*` 가 지금 브랜치), 이름을 주면 지금 위치에서 새 브랜치를 만들어요(이동은 안 함).',
    options: [['-d 이름', '브랜치 지우기 (지금 브랜치 · main 은 못 지움)']],
    examples: [
      {
        title: '만들고 · 보고 · 지우기',
        cwd: 'repo',
        steps: [
          {
            cmd: 'git branch fix/dust-grade',
            out: "브랜치 'fix/dust-grade' 를 만들었어요 (아직 옮겨 가지 않음). 옮겨 가려면 git switch fix/dust-grade",
          },
          { cmd: 'git branch', out: '  fix/dust-grade\n* main' },
          { cmd: 'git branch -d fix/dust-grade', out: 'Deleted branch fix/dust-grade (was df37d3e).' },
        ],
      },
    ],
    cautions: ['만들고 바로 이동하려면 `git switch -c <이름>` 이 한 번에 해요.'],
    chapters: ['git-bugfix'],
    seeAlso: ['git-switch', 'git-merge'],
  },
  {
    id: 'git-switch',
    name: 'git switch',
    summary: '브랜치 이동 (-c: 만들면서)',
    syntax: ['git switch <브랜치>', 'git switch -c <새 브랜치>'],
    body: '다른 브랜치로 옮겨 가요. 파일들이 그 브랜치의 내용으로 바뀌어요. 새 작업은 보통 `git switch -c fix/…` 로 시작해요. 예전 명령 `git checkout` 과 같은 일을 해요.',
    options: [['-c 이름', '새 브랜치를 만들고 바로 이동']],
    examples: [
      {
        title: '작업 브랜치 시작',
        cwd: 'repo',
        steps: [
          { cmd: 'git switch -c fix/dust-grade', out: "Switched to a new branch 'fix/dust-grade'" },
          { cmd: 'git switch main', out: "Switched to branch 'main'" },
          { cmd: 'git switch nope', out: 'fatal: invalid reference: nope' },
        ],
      },
    ],
    cautions: ['커밋하지 않은 변경이 있으면 따라가거나 막혀요. 먼저 커밋하거나 `git stash` 로 치워 두세요.'],
    chapters: ['git-bugfix'],
    seeAlso: ['git-branch', 'git-stash'],
  },
  {
    id: 'git-merge',
    name: 'git merge',
    summary: '다른 브랜치를 지금 브랜치로 합치기',
    syntax: ['git merge <브랜치>', 'git merge --abort'],
    body: '다른 브랜치의 커밋들을 지금 브랜치로 가져와요. 지금 브랜치가 그대로면 앞으로 당기기만 하고(Fast-forward), 양쪽 다 바뀌었으면 합치는 커밋을 만들어요. 같은 줄을 둘 다 고쳤으면 충돌.',
    options: [['--abort', '충돌 난 합치기를 취소하고 원래대로']],
    examples: [
      {
        title: 'Fast-forward',
        cwd: 'repo',
        setup: [
          'git switch -c feat/bus',
          'echo "// 버스" >> src/BusService.java',
          'git commit -am "feat: 버스 알림"',
          'git switch main',
        ],
        steps: [{ cmd: 'git merge feat/bus', out: 'Updating df37d3e..78c8d01\nFast-forward' }],
      },
      {
        title: '충돌',
        cwd: 'repo',
        setup: [
          'git switch -c a',
          "sed -i 's/출근길/퇴근길/' README.md",
          'git commit -am "docs: a"',
          'git switch main',
          "sed -i 's/출근길/등굣길/' README.md",
          'git commit -am "docs: main"',
        ],
        steps: [
          {
            cmd: 'git merge a',
            out: 'Auto-merging README.md\nCONFLICT (content): Merge conflict in README.md\nAutomatic merge failed; fix conflicts and then commit the result.',
          },
          { cmd: 'git merge --abort', out: '합치기를 취소했습니다.' },
        ],
      },
    ],
    cautions: [
      '충돌 난 파일에는 `<<<<<<<` `=======` `>>>>>>>` 표시가 생겨요. 원하는 내용만 남기고 표시를 지운 뒤 add · commit.',
      '회사에서 main 으로 합치는 건 보통 직접 merge 가 아니라 PR 리뷰를 거쳐서예요.',
    ],
    chapters: ['collab-merge'],
    seeAlso: ['git-branch', 'git-switch'],
    anim: 'collab-merge',
  },
  {
    id: 'git-push',
    danger:
      'main 에 직접 push 하지 않아요. 브랜치를 올리고 PR 로 합쳐요. 비밀값이 든 커밋은 올리는 순간 키를 바꿔야 해요.',
    name: 'git push',
    summary: '내 커밋을 원격 저장소로 올리기',
    syntax: ['git push origin <브랜치>'],
    body: '내 PC의 커밋을 회사 Git 서버(origin)로 올려요. 새 브랜치를 처음 올리면 PR 을 만들 주소가 나와요. 다른 사람은 push 된 것만 볼 수 있어요.',
    options: [['origin', '원격 저장소 이름 (회사 서버)']],
    examples: [
      {
        title: '작업 브랜치 올리기',
        cwd: 'repo',
        setup: [
          'git switch -c fix/dust-grade',
          'echo "// fix" >> src/DustGrade.java',
          'git commit -am "fix: 등급 기준 수정"',
        ],
        steps: [
          {
            cmd: 'git push origin fix/dust-grade',
            out: "Enumerating objects: 5, done.\nWriting objects: 100% (3/3), done.\nTo https://git.dativus.example/dativus/commute-app.git\n * [new branch]      fix/dust-grade -> fix/dust-grade\nremote:\nremote: Create a pull request for 'fix/dust-grade':\nremote:   https://git.dativus.example/dativus/commute-app/pull/new/fix/dust-grade",
          },
        ],
      },
      {
        title: 'main 은 직접 못 올려요',
        cwd: 'repo',
        steps: [
          {
            cmd: 'git push origin main',
            out: 'remote: error: GH006: Protected branch update failed for refs/heads/main.\nremote: main 브랜치에는 직접 push할 수 없습니다. 브랜치를 만들어 PR로 올려주세요.\nTo https://git.dativus.example/dativus/commute-app.git\n ! [remote rejected] main -> main (protected branch hook declined)',
          },
        ],
      },
    ],
    cautions: ['push 한 커밋은 다른 사람이 이미 받았을 수 있어요. 되돌릴 때는 `reset` 이 아니라 `revert`.'],
    chapters: ['git-bugfix'],
    seeAlso: ['git-commit', 'git-revert'],
  },
  {
    id: 'git-restore',
    name: 'git restore',
    summary: '고친 것 되돌리기 · 담은 것 빼기',
    syntax: ['git restore <파일>', 'git restore --staged <파일>'],
    body: '아직 커밋하지 않은 변경을 되돌려요. 옵션 없이는 파일을 마지막 커밋 상태로(고친 내용이 사라져요), `--staged` 는 add 한 것만 다시 빼요(내용은 그대로).',
    options: [['--staged', '스테이징만 취소 (파일 내용은 유지)']],
    examples: [
      {
        title: '담은 것 빼기',
        cwd: 'repo',
        setup: ['echo "// 메모" >> README.md', 'git add README.md'],
        steps: [
          { cmd: 'git restore --staged README.md', out: '' },
          {
            cmd: 'git status',
            out: 'On branch main\nChanges not staged for commit:\n  (use "git add <file>..." to update what will be committed)\n\tmodified:   README.md',
          },
        ],
      },
      {
        title: '고친 것 버리기',
        cwd: 'repo',
        setup: ['echo "// 실수" >> README.md'],
        steps: [
          { cmd: 'git restore README.md', out: '' },
          { cmd: 'git status', out: 'On branch main\nnothing to commit, working tree clean' },
        ],
      },
    ],
    cautions: ['`git restore <파일>` 로 버린 내용은 되찾을 수 없어요.'],
    chapters: ['collab-restore'],
    seeAlso: ['git-status', 'git-stash'],
    anim: 'collab-restore',
  },
  {
    id: 'git-stash',
    name: 'git stash',
    summary: '하던 변경을 잠시 치워 두기',
    syntax: ['git stash [-m "메모"]', 'git stash list', 'git stash pop'],
    body: '급한 일로 브랜치를 옮겨야 하는데 하던 작업이 커밋할 상태가 아닐 때, 변경을 잠시 치워 두고 깨끗한 상태로 만들어요. 돌아와서 `pop` 으로 다시 꺼내요.',
    options: [
      ['-m "메모"', '무엇을 치웠는지 메모'],
      ['list', '치워 둔 목록'],
      ['pop', '가장 최근 것을 꺼내고 목록에서 지우기'],
      ['apply', '꺼내되 목록에는 남기기'],
      ['drop', '꺼내지 않고 버리기'],
    ],
    examples: [
      {
        title: '치웠다가 다시 꺼내기',
        cwd: 'repo',
        setup: ['echo "// 하던 일" >> README.md'],
        steps: [
          {
            cmd: 'git stash -m "README 정리 중"',
            out: 'Saved working directory and index state On main: README 정리 중',
          },
          { cmd: 'git status', out: 'On branch main\nnothing to commit, working tree clean' },
          { cmd: 'git stash list', out: 'stash@{0}: On main: README 정리 중' },
          {
            cmd: 'git stash pop',
            out: 'On branch main\nChanges not staged for commit:\n  (use "git add <file>..." to update what will be committed)\n\tmodified:   README.md\n\nDropped refs/stash@{0}',
          },
        ],
      },
    ],
    cautions: ['Git 이 아직 모르는 새 파일(untracked)은 치워지지 않아요. 먼저 `git add` 해 두세요.'],
    chapters: ['collab-restore'],
    seeAlso: ['git-switch', 'git-restore'],
  },
  {
    id: 'git-revert',
    name: 'git revert',
    summary: '커밋을 되돌리는 새 커밋 (공유된 기록에)',
    syntax: ['git revert <커밋>'],
    body: '지난 커밋이 바꾼 것을 정반대로 바꾸는 **새 커밋**을 만들어요. 기록을 지우지 않으니 이미 push 한 커밋을 되돌릴 때 안전한 방법이에요.',
    options: [],
    examples: [
      {
        title: '방금 커밋 되돌리기',
        cwd: 'repo',
        setup: ['echo "// 잘못된 수정" >> README.md', 'git commit -am "docs: 잘못된 수정"'],
        steps: [
          { cmd: 'git revert HEAD', out: '[main 2d749bc] Revert "docs: 잘못된 수정"\n 1 file changed' },
          {
            cmd: 'git log --oneline -n 3',
            out: '2d749bc Revert "docs: 잘못된 수정"\n2933998 docs: 잘못된 수정\ndf37d3e feat: 미세먼지 등급 표시',
          },
        ],
      },
    ],
    cautions: ['그 뒤에 같은 곳이 또 바뀌었으면 충돌이 나요. 이 PC의 revert 는 충돌 해결을 지원하지 않아요.'],
    chapters: ['collab-revert'],
    seeAlso: ['git-reset', 'git-push'],
    anim: 'collab-revert',
  },
  {
    id: 'git-reset',
    danger: '--hard 는 커밋 안 한 변경을 되살릴 수 없게 지워요. 이미 push 한 커밋을 reset 하면 동료의 기록과 어긋나요.',
    name: 'git reset',
    summary: '브랜치를 예전 커밋으로 되돌리기 (push 전에만)',
    syntax: ['git reset --hard <커밋>', 'git reset --soft <커밋>'],
    body: '브랜치가 가리키는 커밋을 예전으로 옮겨요. `--hard` 는 파일까지 그 커밋 상태로 — 그 뒤 커밋과 고친 내용이 사라져요. 아직 push 하지 않은 내 커밋을 버릴 때만 써요.',
    options: [
      ['--hard', '파일까지 그 커밋으로 (변경이 사라짐)'],
      ['--soft', '커밋만 취소하고 변경은 스테이징에 남기기'],
      ['--mixed (기본)', '커밋 · 스테이징 취소, 파일 내용은 남기기'],
    ],
    examples: [
      {
        title: '방금 커밋 버리기',
        cwd: 'repo',
        setup: ['echo "// 실험" >> README.md', 'git commit -am "wip: 실험"'],
        steps: [
          { cmd: 'git reset --hard HEAD~1', out: 'HEAD is now at df37d3e feat: 미세먼지 등급 표시' },
          { cmd: 'git log --oneline -n 1', out: 'df37d3e feat: 미세먼지 등급 표시' },
        ],
      },
      {
        title: '커밋만 취소하고 변경은 남기기 (--soft)',
        readOnly: true,
        cwd: 'repo',
        steps: [
          { cmd: 'git reset --soft HEAD~1', out: '' },
          {
            cmd: 'git status',
            out: 'On branch main\nChanges to be committed:\n  (use "git restore --staged <file>..." to unstage)\n\tmodified:   README.md',
          },
        ],
      },
    ],
    cautions: [
      '이미 push 한 커밋을 reset 하면 원격과 기록이 갈라져요. 공유된 커밋은 `git revert`.',
      '이 PC에서는 `--hard` 만 실행돼요. `--soft` · `--mixed` 는 읽기 전용 예시로 보세요.',
    ],
    chapters: ['collab-revert'],
    seeAlso: ['git-revert', 'git-restore'],
    anim: 'collab-revert',
  },
  {
    id: 'git-cherry-pick',
    name: 'git cherry-pick',
    summary: '다른 브랜치의 커밋 하나만 가져오기',
    syntax: ['git cherry-pick <커밋>'],
    body: '다른 브랜치에 있는 커밋 하나의 변경만 지금 브랜치에 새 커밋으로 옮겨요. 개발 브랜치의 급한 버그 수정 하나만 배포 브랜치로 가져올 때 써요.',
    options: [],
    examples: [
      {
        title: '수정 하나만 옮기기',
        cwd: 'repo',
        setup: [
          'git switch -c develop',
          'echo "// 새 기능" >> src/BusService.java',
          'git commit -am "feat: 새 기능"',
          'echo "// 급한 수정" >> src/DustService.java',
          'git commit -am "fix: 급한 수정"',
          'git switch main',
        ],
        steps: [
          { cmd: 'git log --oneline -n 2 develop', out: '524789b fix: 급한 수정\n3575f68 feat: 새 기능' },
          { cmd: 'git cherry-pick develop', out: '[main 2d73b86] fix: 급한 수정\n 1 file changed' },
          { cmd: 'git log --oneline -n 2', out: '2d73b86 fix: 급한 수정\ndf37d3e feat: 미세먼지 등급 표시' },
        ],
      },
    ],
    cautions: ['가져온 커밋은 내용이 같아도 해시가 새로 생겨요. 원래 커밋과는 다른 커밋이에요.'],
    chapters: ['collab-cherry-pick'],
    seeAlso: ['git-revert', 'git-log'],
    anim: 'collab-cherry-pick',
  },
  {
    id: 'git-reflog',
    name: 'git reflog',
    summary: 'HEAD 가 지나온 길 (잃어버린 커밋 찾기)',
    syntax: ['git reflog [-n 숫자]', 'git reset --hard HEAD@{n}'],
    body: 'commit · switch · reset · merge · rebase 로 HEAD 가 움직일 때마다 내 PC 에만 남는 기록이에요. `reset --hard` 로 날린 커밋도 여기에는 남아 있어서, `HEAD@{n}` 으로 그때로 돌아갈 수 있어요.',
    options: [
      ['-n 숫자', '최근 몇 줄만'],
      ['HEAD@{n}', 'n 번 전 HEAD 위치 (reset · switch · log 에 그대로 써요)'],
      ['@{-1}', '바로 전 브랜치 (`git switch -` 와 같아요)'],
    ],
    examples: [
      {
        title: 'reset 으로 날린 커밋 되살리기',
        cwd: 'repo',
        setup: ['echo "// 중요한 수정" >> README.md', 'git commit -am "fix: 중요한 수정"', 'git reset --hard HEAD~1'],
        steps: [
          {
            cmd: 'git reflog -n 3',
            out: 'df37d3e (HEAD -> main) HEAD@{0}: reset: moving to HEAD~1\n8c41e0a HEAD@{1}: commit: fix: 중요한 수정',
          },
          { cmd: 'git reset --hard HEAD@{1}', out: 'HEAD is now at 8c41e0a fix: 중요한 수정' },
          { cmd: 'git log --oneline -n 1', out: '8c41e0a fix: 중요한 수정' },
        ],
      },
    ],
    cautions: [
      'reflog 는 내 PC 에만 있어요. push 되지 않고, 다른 사람의 reflog 는 볼 수 없어요.',
      '커밋한 적 없는 변경은 reflog 로도 되살릴 수 없어요.',
    ],
    chapters: ['collab-revert'],
    seeAlso: ['git-reset', 'git-log'],
  },
  {
    id: 'git-rebase',
    danger:
      '이미 push 한 브랜치를 rebase 하면 커밋 해시가 바뀌어서 `--force-with-lease` 로 다시 올려야 해요. 여럿이 같이 쓰는 브랜치(main)는 rebase 하지 않아요.',
    name: 'git rebase',
    summary: '내 커밋을 다른 브랜치 끝으로 옮겨 다시 쌓기',
    syntax: ['git rebase <브랜치>', 'git push --force-with-lease'],
    body: '내 브랜치의 커밋들을 떼어서 다른 브랜치(보통 main)의 맨 끝에 하나씩 다시 쌓아요. merge 와 달리 합친 커밋 없이 기록이 한 줄로 이어져요. PR 을 올리기 전에 최신 main 을 따라잡을 때 많이 써요.',
    options: [
      ['<브랜치>', '그 브랜치 끝 위로 옮기기'],
      ['-i', '대화형 (커밋 합치기 · 고치기) — 이 PC 에서는 지원하지 않아요'],
    ],
    examples: [
      {
        title: '최신 main 위로 옮기기',
        cwd: 'repo',
        setup: [
          'git switch -c feat/alert',
          'echo "// 알림" >> src/BusService.java',
          'git commit -am "feat: 알림"',
          'git switch main',
          'echo "// 급한 수정" >> src/DustService.java',
          'git commit -am "fix: 급한 수정"',
          'git switch feat/alert',
        ],
        steps: [
          { cmd: 'git rebase main', out: 'Successfully rebased and updated refs/heads/feat/alert.' },
          {
            cmd: 'git log --oneline -n 3',
            out: '6be0f31 feat: 알림\n41d9a7c fix: 급한 수정\ndf37d3e feat: 미세먼지 등급 표시',
          },
        ],
      },
    ],
    cautions: [
      '충돌이 나면 이 PC 에서는 rebase 를 되돌려요. 그럴 때는 `git merge` 로 합치고 충돌을 정리해요.',
      '`--force` 대신 `--force-with-lease` 를 써요. 그 사이 남이 올린 커밋이 있으면 덮어쓰지 않고 멈춰요.',
    ],
    chapters: ['collab-cherry-pick'],
    seeAlso: ['git-merge', 'git-push'],
  },
]
