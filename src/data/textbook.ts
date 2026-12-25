import { algorithmsBook } from './algorithms'
import { csBook } from './csBasics'
import { systemDesignBook } from './systemDesign'
import type { ExamSkill } from './exam'
import { sqlAdvancedBook } from './sqlAdvanced'

/**
 * The company wiki ("SmartDoc") is the game's textbook: books of short chapters.
 * Text may use `code` and **bold**. Each chapter ends with one check question;
 * passing it marks the chapter learned (hints for its missions open, it can appear in the exam).
 */
export type Block =
  | { p: string }
  | { code: string }
  | { tip: string }
  | { warn: string }
  | { list: string[]; ordered?: boolean }
  | { table: [string, string][] }
  /** A moving diagram (8-13): the id in src/data/diagrams, and an optional line under it. */
  | { anim: string; caption?: string }
  /** A narrated lesson film (tools/lessons): the id in src/data/lessons.json, and an optional line under it. */
  | { video: string; caption?: string }

export interface CheckQuestion {
  question: string
  choices: string[]
  answer: number
  explain: string
}

export interface Chapter {
  id: string
  title: string
  blocks: Block[]
  check: CheckQuestion
}

export interface Book {
  id: string
  title: string
  subtitle: string
  skill: ExamSkill
  chapters: Chapter[]
}

export const books: Book[] = [
  {
    id: 'terminal',
    title: '터미널 기초',
    subtitle: '마우스 없이 파일 다루기',
    skill: 'work',
    chapters: [
      {
        id: 'term-move',
        title: '폴더 돌아다니기',
        blocks: [
          { video: 'term-move', caption: '지금 어디에 있는지, 무엇이 있는지, 어디로 갈지를 폴더 그림으로 보여 줘요.' },
          {
            p: '터미널은 글자로 컴퓨터에 명령하는 창이에요. 프롬프트 `dev@dativus:~/commute-app (main)$` 은 "누가 · 어느 폴더에서 · 어느 브랜치에" 있는지 알려줘요.',
          },
          {
            table: [
              ['`pwd`', '지금 있는 폴더'],
              ['`ls` · `ls -a`', '파일 목록 (`-a` 는 . 으로 시작하는 숨은 파일까지)'],
              ['`cd 폴더`', '폴더로 이동. `cd ..` 은 한 칸 위, `cd ~` 는 내 홈'],
              ['`cat 파일`', '파일 내용을 화면에 출력'],
            ],
          },
          { tip: '**Tab** 키로 파일 이름이 자동 완성되고, **↑ / ↓** 로 이전 명령을 다시 불러와요.' },
          { anim: 'term-move' },
        ],
        check: {
          question: '`.gitignore` 처럼 점으로 시작하는 파일까지 보려면?',
          choices: ['`ls`', '`ls -a`', '`cd -a`', '`cat .`'],
          answer: 1,
          explain: '점으로 시작하는 파일은 숨은 파일이라 `ls -a` 를 써야 보여요.',
        },
      },
      {
        id: 'term-files',
        title: '파일 고치고 만들고 지우기',
        blocks: [
          { video: 'term-files' },
          {
            table: [
              ['`code 파일`', '코드 에디터로 열기. 고친 뒤 **Ctrl+S** 로 저장'],
              ['`echo 글 > 파일`', '파일을 새로 만들거나 내용을 통째로 바꾸기'],
              ['`echo 글 >> 파일`', '파일 끝에 한 줄 덧붙이기'],
              ['`rm 파일`', '파일 지우기 (휴지통 없음!)'],
            ],
          },
          { code: 'echo "*.env" >> .gitignore   # .gitignore 끝에 한 줄 추가\ncat .gitignore' },
          { warn: '`>` 는 기존 내용을 **지우고** 써요. 덧붙이려면 꼭 `>>`.' },
          { anim: 'term-files' },
        ],
        check: {
          question: '이미 있는 `.gitignore` 의 내용을 살리고 끝에 한 줄만 더하려면?',
          choices: ['`echo "*.log" > .gitignore`', '`echo "*.log" >> .gitignore`', '`rm .gitignore`', '`cat "*.log"`'],
          answer: 1,
          explain: '`>>` 는 덧붙이기, `>` 는 덮어쓰기예요.',
        },
      },
    ],
  },
  {
    id: 'git',
    title: 'Git 기초',
    subtitle: '신입 필독',
    skill: 'git',
    chapters: [
      {
        id: 'git-why',
        title: 'Git은 왜 쓰나요?',
        blocks: [
          { video: 'git-why' },
          {
            p: '코드의 변경 기록을 저장하고, 여러 사람이 같은 코드를 동시에 고칠 수 있게 해주는 도구예요. "누가, 언제, 왜 바꿨는지"가 **커밋** 단위로 남아요.',
          },
          { code: '작업 폴더 ──git add──▶ 스테이징 ──git commit──▶ 내 저장소 ──git push──▶ 원격 저장소' },
          {
            list: [
              '**작업 폴더**: 지금 내가 고치고 있는 파일',
              '**스테이징**: 다음 커밋에 넣을 변경을 골라 담아두는 곳',
              '**커밋**: 담아둔 변경을 메시지와 함께 기록으로 저장',
              '**push**: 내 커밋을 회사 원격 저장소로 올리기',
            ],
          },
          { anim: 'git-why' },
        ],
        check: {
          question: '`git add` 를 하면 변경은 어디로 가나요?',
          choices: ['원격 저장소', '스테이징', '휴지통', '다른 브랜치'],
          answer: 1,
          explain: 'add 는 다음 커밋에 넣을 변경을 스테이징에 담아요. 커밋해야 기록이 되고, push 해야 회사에 올라가요.',
        },
      },
      {
        id: 'git-commands',
        title: '자주 쓰는 명령어',
        blocks: [
          { video: 'git-commands' },
          {
            table: [
              ['`git status`', '지금 무엇이 바뀌었는지 확인'],
              ['`git diff`', '바뀐 내용을 줄 단위로 비교 (`--staged` 는 add 한 것)'],
              ['`git add 파일`', '변경을 스테이징에 담기 (`.` 은 전부)'],
              ['`git commit -m "메시지"`', '스테이징된 변경을 커밋'],
              ['`git log --oneline`', '커밋 기록을 한 줄씩 보기'],
              ['`git switch -c 브랜치`', '새 브랜치를 만들고 이동'],
              ['`git push origin 브랜치`', '브랜치를 원격 저장소에 올리기'],
            ],
          },
          { tip: '헷갈리면 일단 `git status`. 다음에 뭘 하면 되는지 대부분 알려줘요.' },
          { anim: 'git-commands' },
        ],
        check: {
          question: '커밋 기록을 한 줄씩 짧게 보는 명령은?',
          choices: ['`git status`', '`git diff`', '`git log --oneline`', '`git push`'],
          answer: 2,
          explain: '`git log --oneline` 은 커밋 해시 앞자리와 메시지를 한 줄씩 보여줘요.',
        },
      },
      {
        id: 'git-bugfix',
        title: '우리 회사 규칙 · 버그 고치는 순서',
        blocks: [
          { video: 'git-bugfix' },
          {
            list: [
              '**main 브랜치에 직접 push 금지.** 항상 브랜치를 만들어 PR로 올려요.',
              '브랜치 이름: 버그 수정은 `fix/내용`, 기능 추가는 `feat/내용`',
              '커밋 메시지: `fix: 미세먼지 등급 기준 수정` 처럼 **종류: 내용**',
            ],
          },
          {
            ordered: true,
            list: [
              '`git switch -c fix/버그이름` 으로 작업 브랜치 만들기',
              '코드 수정 후 저장',
              '`git status`, `git diff` 로 확인',
              '`git add` → `git commit -m "fix: ..."`',
              '`git push origin fix/버그이름` 후 PR 요청',
            ],
          },
          { anim: 'git-bugfix' },
        ],
        check: {
          question: '버그를 고칠 때 가장 먼저 할 일은?',
          choices: [
            'main 에서 바로 고친다',
            '`git switch -c fix/…` 로 작업 브랜치를 만든다',
            '`git push` 부터 한다',
            '파일을 지운다',
          ],
          answer: 1,
          explain: 'main 은 모두가 쓰는 브랜치예요. 내 브랜치에서 고치고 PR 로 합쳐요.',
        },
      },
    ],
  },
  {
    id: 'collab',
    title: 'Git 협업',
    subtitle: '되돌리기 · 합치기 · 지키기',
    skill: 'git',
    chapters: [
      {
        id: 'collab-message',
        title: '커밋 메시지 규칙',
        blocks: [
          { video: 'collab-message' },
          { p: '`종류: 무엇을 했는지` 형식으로 써요. PR 제목도 같은 규칙이에요.' },
          {
            table: [
              ['`fix:`', '버그 수정 — `fix: 버스 도착 캐시 10초로 단축`'],
              ['`feat:`', '기능 추가 — `feat: 미세먼지 등급에 이모지 표시`'],
              ['`docs:` `chore:`', '문서 · 설정 같은 기타 변경'],
            ],
          },
          { tip: '새 업무는 항상 `git switch main` → `git switch -c 새-브랜치` 로 시작해요.' },
          {
            p: "주니어부터는 **티켓 키**도 넣어요: `fix: DTV-104 버스 캐시 10초로 단축`. 이슈 트래커의 티켓 (할 일 → 진행 중 → 리뷰 → 완료) 과 커밋이 이어져서, 나중에 `git log` 만 보고도 왜 바꿨는지 티켓을 찾아갈 수 있어요. 티켓은 `ticket list` · `ticket move DTV-104 진행중` · `ticket comment DTV-104 '…'` 로도 다뤄요.",
          },
          { anim: 'collab-message' },
        ],
        check: {
          question: '규칙에 맞는 커밋 메시지는?',
          choices: ['`수정함`', '`fix: 버스 캐시 10초로 단축`', '`FIX!!!`', '`버스 캐시 fix`'],
          answer: 1,
          explain: '`종류: 내용` 형식이에요. 나중에 log 만 봐도 무슨 커밋인지 알 수 있어요.',
        },
      },
      {
        id: 'collab-restore',
        title: '실수 되돌리기 (커밋 전)',
        blocks: [
          { video: 'collab-restore' },
          {
            table: [
              ['`git restore --staged 파일`', 'git add 취소. 파일 내용은 그대로'],
              ['`git restore 파일`', '작업 중인 변경을 버리고 마지막 커밋 내용으로. **되돌린 변경은 못 찾아요**'],
              ['`rm 파일`', '필요 없는 파일 지우기'],
            ],
          },
          { warn: '커밋하기 전에 `git status` 로 **내가 넣으려던 파일만** 스테이징됐는지 꼭 봐요.' },
          { anim: 'collab-restore' },
        ],
        check: {
          question: '`debug.log` 를 실수로 `git add` 했다. 파일은 남기고 스테이징만 취소하려면?',
          choices: ['`git restore --staged debug.log`', '`git restore debug.log`', '`git commit`', '`git push`'],
          answer: 0,
          explain: '`--staged` 는 스테이징만 되돌려요. 붙이지 않으면 작업 폴더의 변경을 버리는 명령이에요.',
        },
      },
      {
        id: 'collab-merge',
        title: '브랜치 합치기와 충돌 (merge)',
        blocks: [
          {
            video: 'collab-merge',
            caption:
              '회사 저장소는 첫 표시 줄에 브랜치 이름을 적어요. 보통의 Git 은 그 자리에 `HEAD` 라고 적는데, 똑같이 지금 브랜치예요.',
          },
          {
            code: 'git switch release/1.4        # 합쳐 받을 브랜치로 이동\ngit merge feat/dust-emoji      # 다른 브랜치의 커밋을 가져와 합치기',
          },
          {
            p: '두 브랜치가 **같은 줄을 서로 다르게** 고쳤으면 git이 어느 쪽이 맞는지 몰라서 멈춰요. 이게 merge conflict.',
          },
          {
            code: '<<<<<<< release/1.4\n        if (pm10 <= 30) return "좋음";      ← 지금 브랜치\n=======\n        if (pm10 <= 80) return "좋음 😀";   ← 합치려는 브랜치\n>>>>>>> feat/dust-emoji',
          },
          {
            ordered: true,
            list: [
              '`git status` 로 충돌 파일 확인 (both modified)',
              '`code 파일` 로 열어서 **두 쪽의 의도를 모두 살린** 코드로 고치기',
              '`<<<<<<<` `=======` `>>>>>>>` 표시 줄은 전부 지우기',
              '`git add 파일` → `git commit -m "merge: …"`',
            ],
          },
          { tip: '겁나면 `git merge --abort` 로 합치기 전으로 돌아갈 수 있어요.' },
          { warn: '표시 줄이 남은 채로 커밋 · push 하면 빌드가 깨져요. 커밋 전에 `git diff --staged` 로 확인!' },
          { anim: 'collab-merge' },
        ],
        check: {
          question: '충돌을 고친 파일에 `=======` 줄이 남아 있다. 어떻게 하나요?',
          choices: [
            '그대로 커밋한다',
            '표시 줄을 지우고 add · commit 한다',
            '`git push --force`',
            '파일을 통째로 지운다',
          ],
          answer: 1,
          explain: '`<<<<<<<` `=======` `>>>>>>>` 는 git 이 남긴 표시일 뿐이라 전부 지워야 컴파일돼요.',
        },
      },
      {
        id: 'collab-revert',
        title: '이미 push 한 커밋 되돌리기 (revert)',
        blocks: [
          {
            video: 'collab-revert',
            caption: '영상의 커밋 이름은 업무 "핫픽스 브랜치에서 잘못된 커밋 되돌리기" 와 같아요.',
          },
          {
            code: 'git log --oneline              # 되돌릴 커밋의 해시 찾기\ngit revert 1a2b3c4             # 그 커밋의 반대 변경을 새 커밋으로\ngit revert HEAD~1              # 해시 대신: 지금보다 한 칸 전 커밋',
          },
          {
            p: '이미 공유된 기록은 지우지 않고, "되돌리는 커밋"을 위에 쌓아요. 그래서 팀원이 받아 간 기록과 어긋나지 않고, 누가 왜 되돌렸는지도 남아요.',
          },
          { anim: 'collab-revert' },
        ],
        check: {
          question: '이미 push 한 커밋 하나만 취소하고, 그 뒤 커밋은 살리려면?',
          choices: ['브랜치를 지운다', '`git revert <그 커밋>`', '`git restore .`', '다시 처음부터 만든다'],
          answer: 1,
          explain: 'revert 는 그 커밋의 반대 변경만 새 커밋으로 쌓아요. 뒤의 커밋은 그대로예요.',
        },
      },
      {
        id: 'collab-cherry-pick',
        title: '커밋 하나만 옮겨 오기 (cherry-pick)',
        blocks: [
          {
            video: 'collab-cherry-pick',
            caption: '영상의 브랜치는 업무 "릴리스에 버그 수정 하나만 옮기기" 와 같아요. 해시는 만들 때마다 달라요.',
          },
          {
            code: 'git log --oneline feat/weather-retry   # 다른 브랜치의 기록에서 해시 찾기\ngit switch release/2.1\ngit cherry-pick 1a2b3c4                # 그 커밋의 변경만 지금 브랜치에 새 커밋으로',
          },
          {
            p: '`merge` 는 브랜치를 **통째로** 합쳐요. 릴리스 브랜치에 버그 수정 하나만 급히 넣어야 할 때, 아직 덜 된 기능까지 딸려 오면 곤란하죠. `cherry-pick` 은 고른 커밋의 **변경만** 복사해서 새 커밋을 만들어요.',
          },
          {
            tip: '옮겨 온 커밋은 해시가 달라요 (부모가 다르니까). 메시지 끝의 "(cherry picked from commit …)" 로 원본을 찾을 수 있어요.',
          },
          {
            warn: '버그 수정과 기능을 한 커밋에 섞으면 골라 옮길 수 없어요. 커밋은 **한 가지 일**만.',
          },
          {
            code: 'git reset --hard HEAD~1   # 방금 만든 커밋(또는 merge)을 버리고 한 칸 전으로',
          },
          {
            p: '**아직 push 하지 않은** 실수는 `git reset --hard` 로 없던 일로 할 수 있어요. 이미 push 했다면 팀원이 받아 갔을 수 있으니 reset 말고 `git revert`.',
          },
          { anim: 'collab-cherry-pick' },
        ],
        check: {
          question: '기능 브랜치에 "기능 A(미완성)" 와 "버그 수정 B" 커밋이 있다. 릴리스에 B만 넣으려면?',
          choices: [
            '기능 브랜치를 릴리스에 merge 한다',
            '릴리스 브랜치에서 `git cherry-pick <B의 해시>`',
            '릴리스 브랜치에서 `git revert <B의 해시>`',
            'B의 파일을 손으로 복사해 붙인다',
          ],
          answer: 1,
          explain: 'merge 는 A까지 딸려 와요. cherry-pick 은 B의 변경만 새 커밋으로 옮겨요.',
        },
      },
      {
        id: 'collab-secret',
        title: '비밀 정보는 저장소에 넣지 않기 (.gitignore)',
        blocks: [
          { video: 'collab-secret' },
          {
            code: 'git rm --cached config/push.env   # 저장소에서만 빼기 (내 PC 파일은 남음)\necho "*.env" >> .gitignore        # 앞으로 .env 파일은 git 이 무시\ngit add .gitignore\ngit commit -m "fix: 설정 파일 저장소에서 제거"',
          },
          {
            p: 'API 키 · 비밀번호가 한 번이라도 push 됐다면 **예전 커밋에 그대로 남아 있어요**. 파일을 지우는 것만으로는 부족하고, 키를 **폐기하고 새로 발급**해야 합니다.',
          },
          { tip: '새 프로젝트는 .gitignore 부터 만들어요. `*.env`, `*.log`, `node_modules/` 가 단골이에요.' },
          { anim: 'collab-secret' },
        ],
        check: {
          question: 'API 키가 든 파일을 push 해 버렸다. 파일을 지우고 다시 push 하면 끝일까?',
          choices: [
            '네, 끝이에요',
            '아니요, 예전 커밋에 남아 있으니 키를 폐기 · 재발급해야 해요',
            '브랜치 이름만 바꾸면 돼요',
            '`git log` 를 지우면 돼요',
          ],
          answer: 1,
          explain: '기록은 남아요. 유출된 키는 이미 유출된 것으로 보고 바꿔야 해요.',
        },
      },
      {
        id: 'collab-ci',
        title: 'CI: push 하면 테스트가 저절로 (GitHub Actions)',
        blocks: [
          { video: 'collab-ci' },
          {
            p: '**CI** (지속적 통합) 는 push 할 때마다 다른 PC (**러너**) 가 코드를 받아 형식 검사 · 테스트 · 빌드를 돌리는 거예요. 결과는 커밋과 PR 에 초록 ✓ · 빨강 X 로 붙고, 빨간 PR 은 머지하지 않아요. GitHub 에서는 저장소의 `.github/workflows/*.yml` 파일이 무엇을 할지 정해요 (**GitHub Actions**).',
          },
          {
            code: `name: CI
on:
  push:
    branches: ['**']        # 모든 브랜치 (main 만이면 [main])
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4      # 커밋을 받아 오기
      - name: 디버그 출력 금지
        run: grep -rn "System.out.println" src && exit 1 || echo ok
  test:
    needs: lint                        # lint 가 통과해야 돌아요
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: bash ci/test.sh`,
          },
          {
            table: [
              ['`on`', '언제 돌지: `push` · `pull_request`, `branches` 로 브랜치를 골라요'],
              ['`jobs`', '할 일 묶음. 잡마다 새 러너에서 따로 돌아요'],
              ['`needs`', '먼저 끝나야 하는 잡. 그 잡이 실패하면 이 잡은 건너뛰어요'],
              ['`steps`', '`uses` (만들어 둔 액션) 나 `run` (셸 명령). 위에서부터 차례로'],
              ['`if`', "`failure()` 실패했을 때만 · `always()` 언제나 · `github.ref == 'refs/heads/main'`"],
              ['`env`', '단계에서 쓸 환경 변수 (비밀값은 `secrets.이름` 으로, 파일에 쓰지 않아요)'],
            ],
          },
          {
            code: `gh run list                     # 최근 실행
gh run view 12                  # 잡 · 실패한 단계
gh run view 12 --log-failed     # 실패한 단계의 로그만
gh run rerun 12                 # 같은 커밋으로 다시`,
          },
          {
            tip: '`run` 은 `bash -e` 로 돌아서 **한 줄이라도 실패하면 그 단계가 멈춰요**. 내 PC 에서는 되는데 CI 에서 안 되면 대개 러너에 없는 파일 (커밋 안 한 파일 · .gitignore 된 파일) 이나 환경 변수 때문이에요.',
          },
          { anim: 'ci-pipeline' },
          {
            p: '**가끔만 실패하는 테스트** (flaky test) 는 코드가 그대로인데 실행마다 결과가 달라요. 흔한 원인은 테스트 순서 (앞 테스트가 공용 값을 바꾸고 안 되돌림) · 시간 (자정 · 시간대) · 바깥 서비스예요. "다시 돌리면 초록" 은 고친 게 아니고, 테스트를 끄는 것도 아니에요. 실패한 실행과 통과한 실행의 로그를 나란히 놓고 다른 점을 찾아요.',
          },
          {
            code: `pytest -v -p randomly                     # 순서를 섞어서 (pytest-randomly), 첫 줄에 시드
pytest -v -p randomly --randomly-seed=1307 # 그 시드의 순서 그대로: 가끔 → 언제나 실패
pytest -v -p no:randomly                  # 섞지 않고

def test_custom(monkeypatch):             # 공용 값은 monkeypatch 로: 테스트가 끝나면 되돌려요
    monkeypatch.setitem(grades.BOUNDARIES, 'normal', 75)`,
          },
          {
            p: '**CD** (지속적 배포) 는 CI 를 통과한 커밋을 잡이 서버에 내보내는 거예요. 사람이 손으로 배포하지 않아요. 순서는 **스테이징** (운영과 같은 설정의 연습 서버) → **스모크 테스트** (살아 있나 curl 몇 번) → **운영**. 단위 테스트는 설정 오타 · DB 주소 같은 환경 문제를 못 보지만, 스테이징에 띄워 보면 바로 보여요. 운영 잡에는 `environment: production` 을 써서 보호 규칙 (승인된 변경 요청) 을 걸어요.',
          },
          {
            code: `  staging:
    needs: test
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - run: deploy staging
  smoke:
    needs: staging
    steps:
      - run: curl -fsS https://commute-staging.dativus.internal/actuator/health   # -f: 503 이면 실패
  production:
    needs: smoke                       # 스모크가 통과해야
    environment: production            # 승인된 변경 요청이 있어야
    steps:
      - uses: actions/checkout@v4
      - run: deploy production`,
          },
        ],
        check: {
          question: 'push 했더니 CI 의 test 잡은 "건너뜀", lint 잡은 실패였다. test 잡이 안 돈 이유는?',
          choices: [
            '러너가 고장 났다',
            'test 잡이 `needs: lint` 라서, lint 가 실패하면 돌지 않는다',
            'test 잡에 `if: always()` 가 있어서',
            'main 브랜치가 아니라서',
          ],
          answer: 1,
          explain: '`needs` 로 이어진 잡은 앞 잡이 통과해야 돌아요. lint 를 고쳐 다시 push 하면 test 도 돌아요.',
        },
      },
      {
        id: 'code-review',
        title: '코드 리뷰 잘하기',
        blocks: [
          { video: 'code-review' },
          {
            p: '코드 리뷰는 **운영에 나가기 전 마지막 그물**이자, 팀이 서로 배우는 자리예요. 리뷰어는 직접 고치지 않고, 작성자가 고칠 수 있게 **어디가 · 왜 · 어떻게**를 남겨요.',
          },
          {
            code: `grep -n "" refund_api.py    # 줄 번호와 함께 읽기
L11: f-string 으로 SQL 을 만들면 인젝션이 돼요. 자리표시자(?)로 값을 넘겨 주세요.`,
          },
          {
            list: [
              '**PR 설명부터**: 정책 · 외부 API 안내 같은 약속을 먼저 읽고, 코드를 그 약속에 비춰 봐요',
              '**보안**: 코드에 박힌 키, 문자열로 조립한 SQL',
              '**돈 · 재시도**: 네트워크 오류 뒤 재시도하면 두 번 실행되지 않나 (Idempotency-Key)',
              '**경계값**: "이상" 과 "초과" (`>=` 와 `>`)',
            ],
          },
          { tip: '잘한 점도 꼭 적어요. 리뷰가 지적만 있으면 작성자는 다음 PR 을 올리기 무서워져요.' },
          { warn: '결론을 분명히: 승인인지 변경 요청인지. "괜찮은 것 같아요" 는 결론이 아니에요.' },
          {
            p: '**리뷰를 받을 때**는 코멘트를 할 일 목록처럼 하나씩 고쳐 **같은 브랜치에 push** 해요 (새 PR 이 아니에요). 주니어가 가장 자주 듣는 세 가지:',
          },
          {
            table: [
              [
                'SQL 인젝션',
                '`"… WHERE name = \'" + name + "\'"` 대신 `?` 와 `PreparedStatement` · `setString(1, name)`',
              ],
              ['이름', '`tmp` · `data2` 대신 담긴 것: `keyword` · `names`'],
              ['테스트', '새 public 메서드에는 테스트 하나. 정상 입력과 이상한 입력 (빈 값 · 따옴표) 을 하나씩'],
            ],
          },
          { anim: 'code-review' },
        ],
        check: {
          question: '정책이 "3만 원 이상은 상담사 승인" 일 때 코드가 `if amount > 30000` 이다. 리뷰에 뭐라고 쓸까?',
          choices: [
            '문제없어요',
            '정확히 30,000원이 자동 환불되니 >= 로 바꾸고 경계값 테스트를 넣어 주세요',
            '제가 고쳐서 커밋할게요',
            '30000 을 29999 로 바꾸세요',
          ],
          answer: 1,
          explain: '"이상" 은 >=. 무엇이 왜 문제인지와 고치는 방법, 그리고 다시 안 생기게 할 테스트까지 남겨요.',
        },
      },
    ],
  },
  {
    id: 'sql',
    title: 'SQL 기초 · 데이터 복구',
    subtitle: '데이터는 지우기 전에 세 번',
    skill: 'sql',
    chapters: [
      {
        id: 'sql-select',
        title: '조회: SELECT',
        blocks: [
          { video: 'sql-select' },
          {
            code: "SELECT * FROM members LIMIT 10;          -- 앞 10행\nSELECT count(*) FROM members;              -- 몇 행?\nSELECT name, email FROM members WHERE grade = 'VIP';\nSELECT * FROM commute_reports ORDER BY pm10 DESC LIMIT 5;",
          },
          { p: '`WHERE` 로 거르고, `ORDER BY … DESC` 로 큰 순서, `LIMIT` 로 앞 몇 줄만.' },
          { anim: 'sql-select' },
        ],
        check: {
          question: '회원이 몇 명인지 세는 쿼리는?',
          choices: [
            '`SELECT * FROM members;`',
            '`SELECT count(*) FROM members;`',
            '`COUNT members;`',
            '`SELECT members;`',
          ],
          answer: 1,
          explain: '`count(*)` 는 행 수를 셉니다.',
        },
      },
      {
        id: 'sql-group',
        title: '묶어서 세기: GROUP BY · HAVING',
        blocks: [
          { video: 'sql-group', caption: '영상의 숫자는 게임 DB 의 표와 같아요. DB 앱에서 그대로 쳐 보세요.' },
          {
            code: '-- 회원별 제보 수\nSELECT member_id, count(*) FROM commute_reports GROUP BY member_id;\n\n-- 3번 이상 제보한 회원만\nSELECT member_id FROM commute_reports GROUP BY member_id HAVING count(*) >= 3;\n\n-- 날짜 · 역별 평균 미세먼지\nSELECT reported_at::date AS day, station, round(avg(pm10))::int AS avg_pm10\nFROM commute_reports GROUP BY 1, 2 ORDER BY avg_pm10 DESC;',
          },
          { p: '`WHERE` 는 묶기 **전** 행을 거르고, `HAVING` 은 묶은 **뒤** 그룹을 걸러요.' },
          { tip: '조회 결과를 표로 남기려면 `CREATE TABLE 새이름 AS SELECT …`' },
          { anim: 'sql-group' },
        ],
        check: {
          question: '"중복 가입된 회원"(같은 member_id 가 2줄 이상)을 찾을 때 쓰는 조건은?',
          choices: [
            '`WHERE count(*) > 1`',
            '`GROUP BY member_id HAVING count(*) > 1`',
            '`ORDER BY member_id`',
            '`LIMIT 1`',
          ],
          answer: 1,
          explain: '묶은 뒤의 개수로 거르는 건 HAVING 이에요. WHERE 에는 count 를 못 써요.',
        },
      },
      {
        id: 'sql-change',
        title: '바꾸기: INSERT · UPDATE · DELETE',
        blocks: [
          { video: 'sql-change' },
          {
            code: "INSERT INTO members (id, name, email, joined_at) VALUES (999, '홍길동', 'hong@mail.example', now());\nUPDATE members SET grade = 'VIP' WHERE id = 999;\nDELETE FROM members WHERE id = 999;\n\n-- 다른 쿼리 결과로 대상 고르기\nUPDATE members SET grade = 'VIP'\nWHERE id IN (SELECT member_id FROM commute_reports GROUP BY member_id HAVING count(*) >= 3);",
          },
          {
            warn: '**UPDATE / DELETE 에 WHERE 가 없으면 테이블 전체**가 바뀝니다. 실행 전에 같은 WHERE 로 SELECT 해서 몇 행인지 먼저 보세요.',
          },
          {
            p: '같은 데이터가 다시 안 생기게 하려면 제약 조건: `ALTER TABLE signup_log ADD CONSTRAINT … UNIQUE (member_id);`',
          },
          { anim: 'sql-change' },
        ],
        check: {
          question: "`UPDATE members SET grade = 'VIP';` 를 실행하면?",
          choices: ['아무 일도 없다', '첫 번째 회원만 VIP', '모든 회원이 VIP', '오류가 난다'],
          answer: 2,
          explain: 'WHERE 가 없으면 전체 행이 대상이에요.',
        },
      },
      {
        id: 'sql-restore',
        title: '백업에서 되살리기 · 트랜잭션',
        blocks: [
          {
            video: 'sql-restore',
            caption: '영상의 120명 · 123명은 업무 "운영 DB 회원 테이블 삭제 사고" 에서 직접 되살려요.',
          },
          {
            code: '-- 컬럼 구성이 같은 테이블이면 통째로\nINSERT INTO members SELECT * FROM members_backup;\n\n-- 일부 컬럼만, 이미 있는 행은 빼고\nINSERT INTO members (id, name, email, joined_at)\nSELECT member_id, name, email, signed_up_at FROM signup_log\nWHERE member_id NOT IN (SELECT id FROM members);',
          },
          {
            code: 'BEGIN;\nDELETE FROM members WHERE id = 42;\nSELECT count(*) FROM members;   -- 확인\nROLLBACK;                       -- 취소 (괜찮으면 COMMIT)',
          },
          { p: '트랜잭션 안에서 한 변경은 `COMMIT` 전까지 확정되지 않아요. 무서운 작업은 `BEGIN` 부터.' },
          { anim: 'sql-restore' },
        ],
        check: {
          question: '백업은 어젯밤 것인데 오늘 아침 가입자도 살려야 한다. 어디서 찾나요?',
          choices: ['백업 테이블', '가입 기록(로그) 테이블에서 members 에 없는 사람만', '포기한다', '`DROP TABLE`'],
          answer: 1,
          explain: '백업 이후 변경분은 로그 테이블에 있어요. `NOT IN` / `NOT EXISTS` 로 빠진 것만 넣어요.',
        },
      },
      {
        id: 'sql-update-from',
        title: '이력으로 되돌리기: UPDATE … FROM',
        blocks: [
          { video: 'sql-update-from' },
          {
            code: "-- 변경 이력에서 이번 사고 줄만 골라 원래 값으로\nUPDATE members m SET grade = a.old_grade\nFROM grade_audit a\nWHERE a.member_id = m.id AND a.changed_by = 'jihoon';",
          },
          { p: '`UPDATE … FROM` 은 다른 테이블과 이어 붙여서 그 값으로 고쳐요.' },
          {
            warn: '한 행에 이어지는 줄이 여러 개면 **어느 줄 값이 들어갈지 몰라요**. 이번 사고 줄만 고르는 조건이 꼭 필요해요.',
          },
          { anim: 'sql-update-from' },
        ],
        check: {
          question: '`grade_audit` 으로 되돌릴 때 `changed_by` 조건을 빼면 생길 수 있는 일은?',
          choices: ['더 빨라진다', '예전 승급 기록의 old_grade 가 들어가 등급이 꼬인다', '문법 오류', '아무 차이 없다'],
          answer: 1,
          explain: '한 회원에 이력이 여러 줄이면 아무 줄이나 쓰일 수 있어요.',
        },
      },
      {
        id: 'sql-index',
        title: '느린 쿼리와 인덱스',
        blocks: [
          {
            video: 'sql-index',
            caption:
              '연습 표처럼 줄이 몇백 개뿐이면 인덱스를 만들어도 `Seq Scan` 이 나올 수 있어요. 작은 표는 다 읽는 게 더 싸다고 DB 가 판단한 거예요.',
          },
          {
            code: "EXPLAIN SELECT * FROM commute_reports WHERE station = '강남';\nCREATE INDEX idx_reports_station ON commute_reports (station);",
          },
          {
            p: '`EXPLAIN` 은 쿼리를 어떻게 실행할지 보여줘요. **Seq Scan** 은 표를 처음부터 끝까지 훑는다는 뜻. 자주 거르는 컬럼에 인덱스를 만들면 **Index Scan** 으로 바로 찾아가요.',
          },
          { anim: 'sql-index-seq' },
          { anim: 'sql-index-tree', caption: '같은 쿼리를 인덱스로. 위 그림과 막대를 비교해 보세요.' },
          { tip: '인덱스는 책 뒤의 "찾아보기"예요. 대신 쓰기(INSERT · UPDATE)는 조금 느려져요.' },
        ],
        check: {
          question: 'EXPLAIN 결과에 "Seq Scan on commute_reports" 가 보인다. 뜻은?',
          choices: ['인덱스를 쓰고 있다', '표 전체를 처음부터 훑는다', '쿼리가 틀렸다', '결과가 0행이다'],
          answer: 1,
          explain: 'Seq Scan = 순차 스캔. 자주 거르는 컬럼이면 인덱스를 고려해요.',
        },
      },
      {
        id: 'sql-psql',
        title: '터미널에서 DB: psql',
        blocks: [
          { video: 'sql-psql' },
          {
            p: '**psql** 은 PostgreSQL 의 터미널 클라이언트예요. 서버 작업 · 스크립트 · 장애 대응에서는 DB 클라이언트 앱보다 psql 을 더 자주 써요. `psql` 만 치면 `postgres=#` 프롬프트가 나오고, SQL 은 `;` 로 끝내야 실행돼요. `;` 없이 Enter 를 치면 프롬프트가 `postgres-#` 로 바뀌며 다음 줄을 기다려요.',
          },
          {
            code: "psql\npostgres=# \\dt\npostgres=# \\d commute_reports\npostgres=# \\x\npostgres=# SELECT * FROM members WHERE id = 10;\npostgres=# \\q\n\npsql -c 'SELECT count(*) FROM members'\npsql -At -c 'SELECT id FROM members LIMIT 3' > ids.txt\npsql -f migration.sql",
          },
          {
            table: [
              ['`\\dt` · `\\d 표`', '표 목록 · 표 하나의 열 · 인덱스 · 외래키'],
              ['`\\x`', '세로로 보기 (열이 많은 한 줄)'],
              ['`\\timing`', '쿼리마다 걸린 시간'],
              ['`\\i 파일` · `psql -f 파일`', '파일의 SQL 실행'],
              ['`psql -c "…"` · `-At`', '한 번만 실행 · 머리줄 없이 `a|b` 로 (스크립트용)'],
              ['`\\?` · `\\q`', 'psql 명령 도움말 · 나가기'],
            ],
          },
          {
            tip: '`\\` 로 시작하는 줄은 SQL 이 아니라 psql 이 직접 처리해요. 그래서 `;` 를 붙이지 않아요. 프롬프트가 `-#` 인데 결과가 안 나오면 `;` 를 빠뜨린 거예요.',
          },
          { anim: 'sql-psql' },
        ],
        check: {
          question:
            '`postgres=#` 에서 `SELECT count(*) FROM members` 를 치고 Enter 를 눌렀더니 프롬프트가 `postgres-#` 로 바뀌고 아무것도 안 나온다. 왜?',
          choices: ['DB 가 멈췄다', '; 가 없어서 다음 줄을 기다린다', '권한이 없다', 'members 표가 비었다'],
          answer: 1,
          explain: 'psql 은 ; 를 만나야 실행해요. 다음 줄에 ; 만 쳐도 돼요.',
        },
      },
      {
        id: 'sql-join',
        title: '두 테이블 잇기: JOIN',
        blocks: [
          { video: 'sql-join', caption: '영상의 9002번 제보는 업무 "탈퇴 회원의 제보 정리" 에서 직접 찾아요.' },
          {
            code: '-- 제보마다 회원 등급 붙이기\nSELECT r.station, m.grade\nFROM commute_reports r\nJOIN members m ON m.id = r.member_id;\n\n-- 짝이 없는 행 찾기: LEFT JOIN 후 오른쪽이 비어 있는 것\nSELECT r.*\nFROM commute_reports r\nLEFT JOIN members m ON m.id = r.member_id\nWHERE m.id IS NULL;',
          },
          {
            p: '`JOIN` 은 양쪽에 짝이 있는 행만 남겨요. `LEFT JOIN` 은 왼쪽 행을 모두 남기고, 짝이 없으면 오른쪽 칸을 **NULL** 로 채워요. 그래서 `WHERE 오른쪽.id IS NULL` 이면 "짝 없는 행"만 남아요.',
          },
          {
            tip: '`NOT EXISTS (SELECT 1 FROM members m WHERE m.id = r.member_id)` 도 같은 뜻이에요. `NOT IN` 은 안쪽에 NULL 이 하나라도 있으면 아무것도 안 나오니 조심.',
          },
          { anim: 'sql-join' },
        ],
        check: {
          question: '탈퇴해서 members 에 없는 회원의 제보만 찾으려면?',
          choices: [
            '`JOIN members ON …` 만 하면 된다',
            '`LEFT JOIN members m ON … WHERE m.id IS NULL`',
            '`WHERE member_id IS NULL`',
            '`GROUP BY member_id`',
          ],
          answer: 1,
          explain: 'LEFT JOIN 으로 짝이 없으면 members 쪽이 NULL. 그 행만 고르면 "주인 없는 제보" 예요.',
        },
      },
      {
        id: 'erd-basics',
        title: 'ERD: 표를 그려서 설계하기',
        blocks: [
          { video: 'erd-basics' },
          {
            p: '**ERD** (Entity Relationship Diagram) 는 표를 상자로, 열을 줄로, 표 사이의 관계를 선으로 그린 설계도예요. 회사에서는 기획서가 오면 화면보다 ERD 를 먼저 그리고 리뷰를 받아요. 많이 쓰는 도구는 **dbdiagram.io** (글로 쓰면 그림이 됨, DBML) · **ERDCloud** (상자를 끌어서 그림) · DBeaver (있는 DB 를 그림으로) 예요. 사내 PC 의 ERD 편집기와 `erd` 명령은 DBML 을 써요.',
          },
          {
            code: 'Table customers {\n  id integer [pk, increment]\n  email varchar [unique, not null]\n}\n\nTable orders {\n  id integer [pk, increment]\n  customer_id integer [not null]\n}\n\n// 여러 주문 > 고객 하나 (다대일)\nRef: orders.customer_id > customers.id',
          },
          {
            table: [
              ['PK (기본 키)', '줄 하나를 콕 집는 열. 표마다 하나. 두 열을 합치면 복합 키'],
              ['FK (외래 키)', '다른 표의 PK 를 가리키는 열. 1:N 이면 N 쪽 표가 가져요'],
              ['1:N (>)', '고객 하나에 주문 여럿. 그림에서 N 쪽은 까마귀발'],
              ['1:1 (-)', '회원 하나에 프로필 하나. FK 에 unique 를 붙여요'],
              ['N:M (<>)', '주문 ↔ 상품. 중간 표를 만들어 1:N 두 개로 풀어요'],
              ['필수 · 선택', 'FK 가 not null 이면 필수 (선에 |), null 이 되면 선택 (선에 o)'],
            ],
          },
          {
            p: '**식별 관계**는 FK 가 PK 의 일부인 관계 (order_items 의 order_id) 로 실선, **비식별 관계**는 FK 가 그냥 열인 관계 (orders.customer_id) 로 점선으로 그려요 (ERDCloud 방식).',
          },
          { anim: 'erd-basics' },
          {
            code: 'erd import > company.dbml      # 있는 DB 를 ERD 로\nerd check shop.dbml            # PK 없음 · 다대다 · 빠진 관계 · 타입 다름\nerd sql shop.dbml > V1__shop.sql   # CREATE TABLE (마이그레이션 파일)\nerd apply shop.dbml            # DB 에 표 만들기',
          },
          {
            tip: '실무 순서: 기획서 → 논리 ERD (무엇을 담나) → 물리 ERD (타입 · 키 · 인덱스) → DBA · 팀 리뷰 → 마이그레이션 파일 (V1__, V2__) 로 코드 리뷰 → 배포 때 적용.',
          },
          {
            warn: '다대다를 "상품 id 를 쉼표로 이어 한 칸에" 담으면 검색 · 집계 · FK 가 모두 안 돼요. 한 칸에는 값 하나 (제1 정규형).',
          },
        ],
        check: {
          question: '한 예약에 직원 여러 명이 참석하고, 한 직원은 여러 예약에 참석한다. ERD 에서는?',
          choices: [
            'reservations 에 employee_ids 열을 두고 1,2,3 처럼 쓴다',
            'employees 에 reservation_id 열을 둔다',
            '중간 표 reservation_attendees (reservation_id, employee_id) 를 만들고 두 열을 합쳐 PK 로',
            'Ref: reservations.id <> employees.id 그대로 표를 만든다',
          ],
          answer: 2,
          explain:
            '다대다는 중간 표의 1:N 두 개로 풀어요. 두 FK 를 합친 복합 키가 같은 사람이 두 번 들어가는 것도 막아 줘요.',
        },
      },
    ],
  },
  sqlAdvancedBook,
  {
    id: 'linux',
    title: '리눅스 서버',
    subtitle: '주니어부터는 서버도 내 일',
    skill: 'work',
    chapters: [
      {
        id: 'linux-logs',
        title: '로그 읽기: grep · head · tail · 파이프',
        blocks: [
          {
            video: 'linux-logs',
            caption: '영상의 로그는 업무 "버스 도착 정보 간헐적 실패 원인 찾기" 의 app.log 예요.',
          },
          {
            p: '서버 프로그램은 하는 일을 **로그 파일**에 한 줄씩 남겨요. 우리 API 서버는 `/var/log/commute-api/app.log`.',
          },
          {
            table: [
              ['`tail -n 20 파일`', '끝 20줄 (가장 최근 기록)'],
              ['`head -n 5 파일`', '앞 5줄'],
              ['`grep ERROR 파일`', 'ERROR 가 든 줄만 (`-i` 대소문자 무시, `-n` 줄 번호, `-c` 개수, `-v` 반대로)'],
              ['`wc -l 파일`', '줄 수'],
            ],
          },
          {
            code: 'grep ERROR app.log | wc -l          # 에러가 몇 줄?\ngrep ERROR app.log | tail -n 3       # 최근 에러 3개\ngrep ERROR app.log > ~/errors.txt    # 결과를 파일로 저장\ngrep WARN app.log >> ~/errors.txt    # 파일 끝에 덧붙이기',
          },
          {
            p: '`|` (파이프)는 앞 명령의 결과를 뒤 명령에 넘겨요. `>` 는 화면 대신 파일로, `>>` 는 파일 끝에 덧붙여요.',
          },
          { tip: '설정 파일(`.properties`, `.yml`)은 서버가 **켜질 때** 읽어요. 고쳤으면 재시작해야 적용돼요.' },
          { anim: 'linux-logs' },
        ],
        check: {
          question: 'app.log 에서 ERROR 줄이 몇 개인지 세는 명령은?',
          choices: ['`cat app.log`', '`grep ERROR app.log | wc -l`', '`tail ERROR`', '`rm app.log`'],
          answer: 1,
          explain: 'grep 으로 거른 결과를 파이프로 wc -l 에 넘겨 줄 수를 세요. `grep -c ERROR app.log` 도 같아요.',
        },
      },
      {
        id: 'linux-disk',
        title: '디스크와 서비스: df · du · systemctl',
        blocks: [
          { video: 'linux-disk' },
          {
            table: [
              ['`df -h`', '디스크(볼륨)별 사용량. **Use%** 가 100% 에 가까우면 위험'],
              ['`du -sh 폴더`', '폴더가 차지하는 크기'],
              ['`ls -lh 폴더`', '파일마다 크기'],
              ['`rm 폴더/app.log.*`', '`*` 패턴으로 여러 파일 한 번에 지우기'],
            ],
          },
          {
            code: 'systemctl status commute-api     # 살아 있나? 왜 죽었나? (Reason)\nsystemctl restart commute-api    # 다시 켜기 (설정 다시 읽음)\nsystemctl stop commute-api       # 끄기',
          },
          {
            warn: '디스크가 꽉 차면 서버가 로그를 못 써서 **멈춰요**. 지금 쓰고 있는 로그(`app.log`)는 지우지 말고, 날짜별로 돌려 놓은 옛 로그(`app.log.1`, `.2` …)부터 정리해요.',
          },
          { p: '같은 일이 반복되지 않게 하려면 **logrotate** 로 오래된 로그를 자동으로 압축 · 삭제해요.' },
          { anim: 'linux-disk' },
        ],
        check: {
          question: '`rm app.log.*` 를 실행하면 지워지는 것은?',
          choices: ['app.log 만', 'app.log.1 · app.log.2 … (점 뒤에 뭔가 붙은 것)', '폴더 전체', '아무것도 안 지워짐'],
          answer: 1,
          explain: '`*` 는 "아무 글자 여러 개"예요. `app.log.` 뒤에 글자가 있어야 하니 현재 로그 app.log 는 남아요.',
        },
      },
      {
        id: 'linux-http',
        title: 'HTTP · API: curl · 상태 코드 · JSON · jq',
        blocks: [
          { video: 'linux-http', caption: '영상의 curl 명령은 게임 터미널에서도 돼요. 서버를 켠 다음 쳐 보세요.' },
          {
            p: '서비스끼리, 앱과 서버는 **HTTP** 로 이야기해요. 요청 하나는 **메서드** (GET 읽기 · POST 만들기 · PUT/PATCH 고치기 · DELETE 지우기) + **주소** (호스트:포트 + 경로 + `?` 쿼리) + **헤더** + (있으면) **본문**. 응답은 **상태 코드** + 헤더 + 본문이에요. 브라우저 없이 터미널에서 직접 불러 보는 도구가 `curl`, JSON 에서 값을 꺼내는 도구가 `jq` 예요.',
          },
          {
            code: `curl localhost:8080/actuator/health                 # GET (기본)
curl -i localhost:8080/actuator/health              # 응답 헤더까지
curl -s 'localhost:8080/api/bus?station=228000710' | jq '.arrivals[0]'
curl -s -o /dev/null -w '%{http_code}\\n' localhost:8080/api/bus   # 상태 코드만
curl --json '{"station":"228000710"}' localhost:8080/api/favorites   # POST + JSON 헤더
curl -X DELETE localhost:8080/api/favorites/1
curl -H "Authorization: Bearer $(cat ~/.dativus/token)" https://api.dativus.internal/v1/me
curl -v localhost:8080/actuator/health              # > 보낸 것, < 받은 것`,
          },
          {
            table: [
              ['200 · 201 · 204', '성공 · 만들어짐 (Location 헤더에 새 주소) · 성공인데 본문 없음'],
              ['301 · 302', '다른 주소로 가요 (Location). `-L` 이면 curl 이 따라가요'],
              ['400', '요청이 틀림 (파라미터 빠짐 · JSON 문법). 본문의 메시지를 읽어요'],
              ['401 · 403', '401: 누구인지 모름 (토큰 없음 · 틀림). 403: 누구인지는 아는데 권한이 없음'],
              ['404 · 405', '없는 주소 · 그 주소에서 안 받는 메서드 (Allow 헤더에 받는 것)'],
              ['409 · 415', '이미 있음 (충돌) · 본문 형식을 안 받음 (Content-Type 확인)'],
              ['500 · 502 · 503 · 504', '서버 오류 · 뒤쪽 서버가 이상함 · 잠깐 못 받음 · 뒤쪽이 시간 안에 안 옴'],
            ],
          },
          {
            table: [
              ['`.`', '전체를 보기 좋게'],
              ['`.arrivals[0].route`', '경로로 값 하나'],
              ['`.arrivals[]`', '배열의 원소를 하나씩'],
              ['`.arrivals | length`', '개수'],
              ['`[.arrivals[] | select(.minutes < 10) | .route]`', '조건에 맞는 것만 모아 배열로'],
              ['`-r`', '문자열을 따옴표 없이 (다음 명령에 넘길 때)'],
            ],
          },
          {
            tip: "`-d` 만 쓰면 curl 은 POST 로 보내지만 Content-Type 을 **폼** (`application/x-www-form-urlencoded`) 으로 붙여요. JSON API 는 `415` 로 거절해요. `-H 'Content-Type: application/json'` 을 붙이거나 `--json` 을 써요.",
          },
          {
            warn: '토큰은 비밀번호예요. 명령에 그대로 쓰면 셸 기록에 남으니 파일에서 읽어요 (`$(cat ~/.dativus/token)`). 채팅 · 문서 · 커밋에 붙이지 않아요.',
          },
          { anim: 'http-request' },
        ],
        check: {
          question:
            '즐겨찾기를 만들려고 `curl -d \'{"station":"228000710"}\' localhost:8080/api/favorites` 를 쳤더니 415 가 왔다. 무엇을 고쳐야 할까?',
          choices: [
            '메서드를 GET 으로 바꾼다',
            "`-H 'Content-Type: application/json'` 을 붙인다 (또는 --json)",
            '토큰을 넣는다',
            '서버를 재시작한다',
          ],
          answer: 1,
          explain:
            '415 Unsupported Media Type 은 본문 형식을 안 받는다는 뜻이에요. -d 의 기본 Content-Type 은 폼이라, JSON 이라고 알려 줘야 해요. 토큰 문제면 401, 서버 문제면 5xx 예요.',
        },
      },
      {
        id: 'linux-ssh',
        title: '서버 접속: ssh · 키 · bastion · scp · vim',
        blocks: [
          { video: 'linux-ssh' },
          {
            p: '서비스는 내 PC 가 아니라 **서버** 에서 돌아요. 서버에 들어가는 문이 `ssh` 예요. 회사 서버는 비밀번호 대신 **키** 로 들어가요. 키는 한 쌍이에요. **개인 키** 는 내 PC 에만 두고 (권한 600, 아무에게도 보내지 않음), **공개 키** (`.pub`) 를 서버의 `~/.ssh/authorized_keys` 에 넣어요.',
          },
          {
            code: `ssh-keygen -t ed25519                 # ~/.ssh/id_ed25519 (개인) · id_ed25519.pub (공개)
ssh-copy-id bastion                   # 공개 키를 bastion 에 등록
ssh bastion                           # 들어가기 (프롬프트가 dev@bastion 으로 바뀜, exit 로 나옴)
ssh -J bastion web-01                 # bastion 을 거쳐 안쪽 서버로 (ProxyJump)
ssh -J bastion web-01 'tail -n 5 /var/log/nginx/access.log'   # 명령 하나만 실행하고 나오기
scp -J bastion web-01:/var/log/commute-api/app.log .           # 서버 파일을 내 PC 로
scp -r ./conf web-01:/tmp/conf                                  # 폴더를 서버로 (-r)`,
          },
          {
            table: [
              [
                '`bastion`',
                '밖 (PC) 에서 들어오는 유일한 서버. 안쪽 서버 (web-01 · batch-01 · db-01) 는 여기서만 열려요',
              ],
              [
                '`~/.ssh/config`',
                '`Host web` · `HostName web-01` · `ProxyJump bastion` 처럼 적어 두면 `ssh web` 한 마디로 가요',
              ],
              [
                '`~/.ssh/known_hosts`',
                '처음 들어간 서버의 키를 기억해요. 다음에 키가 바뀌면 경고 (중간에 누가 끼었을 수도)',
              ],
              [
                '`Permission denied (publickey)`',
                '서버에 내 공개 키가 없거나, 계정 이름이 틀렸거나, 개인 키 권한이 너무 열려 있어요',
              ],
              [
                '`Connection timed out`',
                '길이 막혔어요 (방화벽 · bastion 을 안 거침). `Connection refused` 는 서버는 있는데 그 포트에 아무도 안 들어요',
              ],
            ],
          },
          {
            p: '서버에는 코드 앱이 없어서 파일은 **vim** 으로 고쳐요. vim 은 모드가 있어요. 열면 **보통 모드** (이동 · 지우기 · 명령), `i` 로 **입력 모드**, `Esc` 로 돌아와요. `:` 로 시작하는 명령은 아래 줄에 써요.',
          },
          {
            table: [
              ['`i` · `a` · `o`', '커서 앞에 · 뒤에 · 아래 새 줄에 입력 시작 (`Esc` 로 끝)'],
              ['`h j k l` · `0` `$` · `gg` `G`', '왼 · 아래 · 위 · 오른 · 줄 처음 끝 · 파일 처음 끝'],
              ['`x` · `dd` · `yy` · `p` · `u`', '한 글자 지우기 · 줄 지우기 · 줄 복사 · 붙이기 · 되돌리기'],
              ['`/글자` · `n`', '찾기 · 다음 것'],
              ['`:wq` · `:q!` · `:w` · `:12`', '저장하고 나가기 · 버리고 나가기 · 저장만 · 12번째 줄로'],
            ],
          },
          {
            warn: '개인 키 (`id_ed25519`, 확장자 없음) 는 메신저 · 메일 · 저장소에 절대 올리지 않아요. 등록할 때 보내는 것은 언제나 `.pub` 예요.',
          },
          {
            tip: '서버에서 친 명령은 그 서버에서 돌아요. `exit` 로 나오기 전까지 프롬프트의 `dev@서버이름` 을 꼭 확인해요. 운영 서버에서 `rm` 을 치기 전에 특히.',
          },
          { anim: 'ssh-bastion' },
        ],
        check: {
          question:
            'PC 에서 `ssh web-01` 을 쳤더니 `Connection timed out` 이 났다. bastion 에는 키를 등록해 두었다. 가장 먼저 해 볼 것은?',
          choices: [
            '개인 키를 web-01 담당자에게 보낸다',
            '`ssh -J bastion web-01` 처럼 bastion 을 거쳐 간다',
            '`ssh-keygen` 으로 키를 새로 만든다',
            'web-01 을 재시작해 달라고 한다',
          ],
          answer: 1,
          explain:
            'timed out 은 길이 막혔다는 뜻이에요. 안쪽 서버는 bastion 에서만 열리니 -J bastion 으로 거쳐 가요. 키 문제였다면 Permission denied (publickey) 가 나와요. 개인 키는 누구에게도 보내지 않아요.',
        },
      },
      {
        id: 'linux-network',
        title: '네트워크 기초: ping · dig · nc · ss · ufw',
        blocks: [
          { video: 'linux-network', caption: '접속이 안 될 때 이름, 길, 문을 순서대로 좁히는 법이에요.' },
          {
            p: '"DB 에 안 붙어요" 는 원인이 셋 중 하나예요. **이름** 이 안 풀리거나 (DNS), **길** 이 막혔거나 (방화벽 · 라우팅), 그 포트에 **듣는 프로그램** 이 없거나. 도구 하나씩 차례로 써서 어디서 끊겼는지 좁혀요.',
          },
          {
            code: `ping -c 3 bastion                     # 서버가 살아 있고 길이 있나 (ICMP)
dig +short db-01.dativus.internal     # 이름 → IP (회사 DNS)
nc -zv db-01 5432                     # 그 포트가 열렸나 (TCP)
ss -tlnp                              # 이 서버가 듣고 있는 포트와 프로그램
sudo ufw status numbered              # 이 서버의 방화벽 규칙
sudo ufw allow from 10.20.1.11 to any port 5432   # web-01 만 5432 허용`,
          },
          {
            table: [
              ['`Name or service not known` · `NXDOMAIN`', '이름이 틀렸어요 (오타 · 없는 서버). DNS 문제'],
              [
                '`Connection refused`',
                '길은 있는데 그 포트에 듣는 프로그램이 없어요 (서비스가 꺼짐 · 포트가 다름). 바로 실패해요',
              ],
              [
                '`timed out` · `100% packet loss`',
                '길이 막혔어요 (방화벽이 버림 · 라우팅 없음). 한참 기다리다 실패해요',
              ],
              [
                '`127.0.0.1:8080`',
                '`ss` 에서 이 주소로 들으면 그 서버 안에서만 붙어요. 밖에서는 `0.0.0.0` 이어야 해요',
              ],
            ],
          },
          {
            tip: '방화벽 규칙은 **필요한 곳만** 열어요. `ufw allow 5432` (어디서든) 대신 `from 10.20.1.11` 처럼 붙는 서버의 주소를 써요.',
          },
          {
            p: '앱 로그에도 같은 세 가지가 다른 이름으로 나와요. Java 라면 `UnknownHostException` (이름), `Connection refused` (포트), `SocketTimeoutException: Connect timed out` (방화벽). 하나를 고치고 다시 띄웠을 때 **오류가 바뀌면** 한 칸 나아간 거예요.',
          },
          { anim: 'network-basics' },
        ],
        check: {
          question:
            'web-01 에서 `nc -zv db-01 5432` 가 한참 기다리다 timed out 이 났다. db-01 의 `ss -tlnp` 에는 `0.0.0.0:5432 postgres` 가 있다. 원인은?',
          choices: [
            'DNS 에 db-01 이 없다',
            'PostgreSQL 이 꺼져 있다',
            'db-01 의 방화벽이 web-01 에서 오는 5432 를 막는다',
            'web-01 의 개인 키가 없다',
          ],
          answer: 2,
          explain:
            '이름이 틀렸으면 Name or service not known, 꺼졌으면 Connection refused 가 바로 나와요. 듣고 있는데 timed out 이면 길 (방화벽) 이 막힌 거예요. ufw 규칙에 web-01 (10.20.1.11) 을 더해요.',
        },
      },
      {
        id: 'linux-cron',
        title: '묶기 · 줄이기 · 정해진 시각에: tar · gzip · cron',
        blocks: [
          { video: 'linux-cron' },
          {
            p: '로그는 매일 쌓여요. 오래된 것은 **묶어서 (tar) 줄이고 (gzip)**, 더 오래된 것은 지워요. 사람이 매일 할 일은 아니니 **cron** 에게 시각을 정해 맡겨요.',
          },
          {
            code: `tar -czf logs.tar.gz logs/          # c 만들기 · z gzip · f 파일 이름
tar -tzf logs.tar.gz                # t 목록 (풀지 않고 안 보기)
tar -xzf logs.tar.gz -C /tmp/out    # x 풀기, -C 어디에
gzip -k app.log                     # app.log.gz (-k: 원본도 둠)
zcat app.log.gz | grep ERROR        # 풀지 않고 읽기
find archive -name "*.gz" -mtime +7 -delete   # 7일보다 오래된 것 지우기`,
          },
          {
            table: [
              ['`0 3 * * *`', '매일 03:00 (분 시 일 월 요일)'],
              ['`*/15 9-18 * * 1-5`', '평일 9시~18시, 15분마다'],
              ['`0 0 1 * *`', '매달 1일 자정 (`@monthly`)'],
              ['`crontab -l` · `-e` · `-r`', '보기 · 고치기 (vim) · 지우기. 파일로 넣기는 `crontab 파일`'],
            ],
          },
          {
            tip: 'cron 은 **집 폴더에서, 화면 없이** 돌아요. 스크립트 안의 경로는 `/home/intern/…` 처럼 처음부터 써요. 출력은 메일로 가니 `>> 로그파일` 로 남기는 습관을 들여요.',
          },
          {
            p: '`find … -delete` 는 되돌릴 수 없어요. **`-delete` 를 빼고 먼저 돌려** 목록을 눈으로 확인한 다음 붙여요.',
          },
          {
            p: '맡긴 스크립트는 **잘됐는지를 종료 코드로** 말해야 해요 (0 이 성공). 나쁜 파일을 보고도 0 으로 끝나면 다음 단계가 그대로 돌아요.',
          },
          {
            code: `#!/bin/bash
set -euo pipefail                   # 실패하면 멈추고, 없는 변수도 오류로
bad=0
for f in "$1"/*.csv; do             # 이름에 빈칸이 있어도 되게 큰따옴표
  if [ ! -s "$f" ]; then            # -s: 있고, 비어 있지 않다
    echo "$f: 비었음"
    bad=1                           # 바로 끝내지 않고 적어 둔다
  fi
done
exit $bad                           # 하나라도 나쁘면 1`,
          },
          { anim: 'cron-archive' },
        ],
        check: {
          question: '`30 2 * * 1` 은 언제 도나?',
          choices: ['매일 2시 30분', '매주 월요일 2시 30분', '매달 1일 2시 30분', '1월 2일 30분마다'],
          answer: 1,
          explain: '칸은 분 (30) · 시 (2) · 일 (*) · 월 (*) · 요일 (1 = 월요일) 순서예요. 일요일은 0 이나 7.',
        },
      },
    ],
  },
  {
    id: 'incident',
    title: '장애 대응',
    subtitle: '침착하게, 순서대로',
    skill: 'work',
    chapters: [
      {
        id: 'incident-order',
        title: '장애 대응 순서',
        blocks: [
          { video: 'incident-order' },
          {
            ordered: true,
            list: [
              '**피해 확인**: 무엇이, 얼마나 망가졌나? (`count(*)`, `git log`)',
              '**복구 수단 찾기**: 백업 테이블, 이력 테이블, 이전 커밋',
              '**복구**: 가장 작은 범위부터, 가능하면 트랜잭션 안에서',
              '**검증**: 기대한 숫자 · 결과와 맞는지 다시 확인',
              '**회고**: 왜 일어났고 어떻게 막을지. 사람 탓이 아니라 구조를 고쳐요',
            ],
          },
          { tip: '긴급 상황엔 제한 시간이 있어요. 시간을 넘기면 다른 팀이 대신 복구하고 평가가 깎여요.' },
          { anim: 'incident-order' },
        ],
        check: {
          question: '장애가 터졌을 때 가장 먼저 할 일은?',
          choices: ['범인 찾기', '피해 범위 확인', '서버 재시작', '퇴근'],
          answer: 1,
          explain: '피해 확인 → 복구 → 검증 → 회고 순서예요.',
        },
      },
      {
        id: 'incident-postmortem',
        title: '장애 회고 쓰기',
        blocks: [
          { video: 'incident-postmortem' },
          { p: '장애가 끝나면 **회고(postmortem)** 를 써요. 목적은 벌이 아니라 **같은 장애를 다시 안 겪는 것**.' },
          {
            list: [
              '**요약**: 언제, 무엇이, 얼마나 (시각 · 영향 받은 화면 · 수치)',
              '**원인**: 왜 일어났나 — 로그 · EXPLAIN 같은 증거와 함께',
              '**조치**: 무엇을 해서 복구했나',
              '**재발 방지**: 구조를 어떻게 바꿀까 (체크리스트, 알림, 자동화)',
            ],
          },
          {
            warn: '"박 대리가 실수해서" 는 원인이 아니에요. "WHERE 없는 UPDATE 를 막는 장치가 없어서" 가 원인이에요 (blameless).',
          },
          {
            code: 'git switch -c docs/postmortem-1204\nmkdir -p docs\ncp ~/templates/postmortem.md docs/postmortem-1204.md\ncode docs/postmortem-1204.md\ngit add docs/postmortem-1204.md\ngit commit -m "docs: 출근길 지연 장애 회고"\ngit push origin docs/postmortem-1204',
          },
          { tip: '회고도 코드처럼 브랜치 · 커밋 · 리뷰를 거쳐요. 커밋 종류는 `docs:`.' },
          { anim: 'incident-postmortem' },
        ],
        check: {
          question: '좋은 장애 회고의 "원인" 칸은?',
          choices: [
            '실수한 사람의 이름',
            '무엇이 빠져 있어서 일어났는지, 증거(로그 · EXPLAIN)와 함께',
            '"앞으로 조심하겠습니다"',
            '비워 둔다',
          ],
          answer: 1,
          explain: '사람이 아니라 구조를 봐요. 그래야 재발 방지 대책이 나와요.',
        },
      },
      {
        id: 'incident-runbook',
        title: '헬스체크와 온콜 런북',
        blocks: [
          { video: 'incident-runbook' },
          {
            p: '**헬스체크**는 "지금 살아 있나?" 를 기계가 묻는 작은 프로그램이에요. 서비스가 기대는 것(외부 API, DB, 내부 서버)을 하나씩 확인하고, 하나라도 죽었으면 **종료 코드 1** 로 알려요. 알림 시스템은 이 코드를 보고 사람을 깨워요.',
          },
          {
            code: 'python3 healthcheck.py\ngroq       up\nollama     up\nvectordb   down\necho $?     # 1 → 사람이 봐야 한다',
          },
          {
            p: '**런북(runbook)** 은 "이 증상이면 이렇게 하라" 는 대응 설명서예요. 새벽 3시에 처음 보는 동료도 따라 할 수 있어야 해요.',
          },
          {
            list: [
              '**증상**: 사용자는 무엇을 보게 되나',
              '**확인**: 어떤 명령으로 어디가 죽었는지 보나 (헬스체크 사용법)',
              '**조치**: 경우별로 순서대로',
              '**연락처**: 내 손 밖의 일은 누구에게 — 부서와 이름까지',
            ],
          },
          {
            tip: '연락처는 사내 주소록에서 찾아요. "인프라팀에 문의" 보다 "인프라팀 오태식 책임" 이 새벽엔 훨씬 빨라요.',
          },
          { warn: '모르는 상태는 "살아 있다" 고 가정하지 마세요. 상태 파일이 없으면 down 으로 봐요.' },
          { anim: 'incident-runbook' },
        ],
        check: {
          question: '헬스체크가 "하나라도 죽었으면 종료 코드 1" 을 내는 이유는?',
          choices: [
            '파이썬 규칙이라서',
            '알림 시스템이 코드를 보고 사람을 부르게 하려고',
            '화면 출력을 숨기려고',
            '더 빨리 끝나려고',
          ],
          answer: 1,
          explain: '종료 코드는 다른 프로그램이 읽는 신호예요. 0 은 정상, 그 밖은 "문제 있음".',
        },
      },
      {
        id: 'incident-metrics',
        title: '모니터링: 지표 · PromQL',
        blocks: [
          { video: 'incident-metrics', caption: '평균이 숨기는 느린 사람을 p95 로 찾는 법이에요.' },
          {
            p: '**Prometheus** 는 서비스마다 15초에 한 번 숫자를 모아 **시계열** 로 쌓아요. 시계열 하나는 지표 이름 + 라벨 묶음이에요: `http_requests_total{route="/api/bus", status="504"}`. 그 위에서 **PromQL** 로 묻고, Grafana 같은 대시보드 · 알림이 같은 식을 써요. 회사 Prometheus 는 `http://prometheus:9090`, 문서 작업실의 `탐색` 탭이나 터미널 `promtool` 로 봐요.',
          },
          {
            code: `promtool query labels http://prometheus:9090 __name__        # 지표 이름 목록
promtool query instant http://prometheus:9090 'up'              # 지금 값 (1 = 살아 있음)
promtool query instant http://prometheus:9090 'rate(http_requests_total{route="/api/bus"}[5m])'
promtool query instant http://prometheus:9090 'sum by (route) (rate(http_requests_total[5m]))'
promtool query instant http://prometheus:9090 \
  'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))'`,
          },
          {
            table: [
              [
                '카운터 (`_total`)',
                '계속 늘기만 하는 수 (요청 수 · 오류 수). 값 자체보다 **얼마나 빨리 느는지** 를 봐요',
              ],
              ['게이지', '오르내리는 지금 값 (`up` · 남은 디스크 · Kafka lag)'],
              ['`rate(x[5m])`', '최근 5분 동안 초당 몇씩 늘었나. 카운터에는 거의 늘 이걸 씌워요'],
              ['`sum by (route) (…)`', '라벨 route 별로 더하기. by 에 없는 라벨은 사라져요'],
              ['`{status=~"5.."}`', '정규식으로 라벨 고르기 (`=` · `!=` · `=~` · `!~`)'],
              [
                '`histogram_quantile(0.95, …)`',
                '응답 시간 버킷 (`_bucket`, 라벨 `le`) 에서 p95 구하기. sum by 에 `le` 를 꼭 남겨요',
              ],
            ],
          },
          {
            p: '오류 비율은 **오류 rate ÷ 전체 rate** 예요: `sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))`. 평균 응답 시간 대신 **p95 · p99** 를 보는 이유는, 평균은 느린 소수를 숨기기 때문이에요.',
          },
          {
            warn: '카운터를 rate 없이 그래프로 그리면 그냥 오르는 선이라 아무것도 안 보여요. 그리고 `rate(sum(x))` 가 아니라 `sum(rate(x))` 예요. 더한 다음에는 서버가 재시작한 (카운터가 0 으로 돌아간) 걸 알 수 없어요.',
          },
          { anim: 'incident-metrics' },
        ],
        check: {
          question: '`/api/bus` 의 느린 요청을 보려고 한다. 가장 알맞은 식은?',
          choices: [
            'http_request_duration_seconds_sum{route="/api/bus"}',
            'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{route="/api/bus"}[5m])))',
            'rate(http_requests_total{route="/api/bus"}[5m])',
            'max(http_request_duration_seconds_bucket{route="/api/bus"})',
          ],
          answer: 1,
          explain:
            '응답 시간 버킷을 rate 로 바꾸고 le 별로 더한 다음 p95 를 구해요. _sum 은 누적 합이라 계속 오르기만 하고, 요청 수 rate 는 느린지 알려 주지 않아요.',
        },
      },
      {
        id: 'incident-alerts',
        title: '알림: 규칙 · for · 경로',
        blocks: [
          { video: 'incident-alerts' },
          {
            p: '사람이 대시보드를 계속 보고 있을 수는 없어요. **알림 규칙** 은 PromQL 식이 참이면 울려요. Prometheus 가 15초마다 식을 계산하고, 울린 알림은 **Alertmanager** 가 라벨을 보고 받을 곳 (팀 메신저 방 · 온콜 호출) 으로 보내요.',
          },
          {
            code: `# /etc/prometheus/rules/nodes.yml
groups:
  - name: nodes
    rules:
      - alert: DiskAlmostFull
        expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.2
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} 디스크가 20% 밑"

promtool check rules /etc/prometheus/rules/nodes.yml
curl -X POST http://prometheus:9090/-/reload       # 다시 읽어야 들어가요
curl -s http://prometheus:9090/api/v1/alerts | jq '.data.alerts[] | {a: .labels.alertname, s: .state}'
amtool config routes test severity=page            # 누가 받나`,
          },
          {
            table: [
              ['Pending', '식이 참이 됐지만 아직 `for` 만큼 지나지 않음. 알림은 안 가요'],
              ['Firing', '`for` 동안 계속 참. 이때 Alertmanager 로 가요'],
              ['`for: 5m`', '1분 튀고 끝나는 일로는 안 울리게. 없으면 참이 되는 순간 울려요'],
              ['`labels.severity`', '경로를 고르는 라벨. page = 사람을 깨움, warning = 방에만'],
              ['route · matchers', 'Alertmanager 가 위에서부터 맞는 경로를 찾아요: `matchers: [\'severity="page"\']`'],
            ],
          },
          {
            warn: '울려도 할 일이 없는 알림은 지워요. 하루 수십 번 울리는 알림은 아무도 안 봐서, 진짜 장애 때도 안 봐요 (알림 피로). 사람을 깨우는 page 는 "지금 사용자가 아프다" 일 때만.',
          },
          { anim: 'incident-alerts' },
          {
            p: '**로그 검색** (Loki · Grafana): 서버마다 들어가 grep 하는 대신, 모든 서버의 로그를 한 곳에 모아 라벨 (`host` · `job`) 로 고르고 시간순으로 봐요. 장애 때는 "그 시각에 다른 서버는 무엇을 남겼나" 를 바로 맞출 수 있어요. 터미널은 `logcli`, 문서 작업실은 `로그` 탭.',
          },
          {
            code: `logcli labels job                                         # 어떤 프로그램 로그가 있나
logcli query '{job="nginx"} |= " 502 "' --since=1h --forward  # 고르고 (|=) 거르기, 오래된 것부터
logcli query '{host=~"web-01|db-01"} |~ "ERROR|FATAL"'         # 정규식 (|~), 여러 서버 한 번에
logcli query 'sum by (host) (count_over_time({host=~".+"} |= "ERROR" [5m]))'  # 5분마다 몇 줄`,
          },
        ],
        check: {
          question: '배치 서버 부하가 5분마다 1분씩 튀어서 `node_load1 > 4` 알림이 한 시간에 12번 울린다. 어떻게 할까?',
          choices: [
            '임계값을 100 으로 올린다',
            '`for: 5m` 을 더해 잠깐 튀는 것으로는 안 울리게 한다',
            '알림을 page 로 올려 더 빨리 본다',
            'Prometheus 를 다시 시작한다',
          ],
          answer: 1,
          explain:
            '1분짜리 튐은 for: 5m 을 못 채워 Pending 에서 끝나요. 5분 넘게 계속 높을 때만 울려요. 임계값을 너무 올리면 진짜 문제도 놓쳐요.',
        },
      },
    ],
  },
  {
    id: 'python',
    title: 'Python 실무',
    subtitle: '미들부터: 반복되는 일은 코드로',
    skill: 'work',
    chapters: [
      {
        id: 'python-traceback',
        title: '실행하고 에러(Traceback) 읽기',
        blocks: [
          { video: 'python-traceback' },
          {
            p: '파이썬 파일은 터미널에서 `python3 파일.py` 로 실행해요. 짧은 코드는 `python3 -c "print(1 + 1)"`. 파일을 상대 경로(`data/x.csv`)로 여는 프로그램은 **그 폴더에서** 실행해야 해요.',
          },
          {
            code: `Traceback (most recent call last):
  File "/home/intern/commute-app/batch/daily_stats.py", line 33, in <module>
    result = summarize(load(SRC))
  File "/home/intern/commute-app/batch/daily_stats.py", line 25, in summarize
    s['delay_sum'] += int(row['delay_min'])
ValueError: invalid literal for int() with base 10: ''`,
          },
          {
            list: [
              "**맨 아래 줄**: 에러 종류와 이유 — 빈 글자 `''` 를 숫자로 바꾸려다 실패",
              '**바로 위**: 문제가 난 내 코드의 파일과 줄 번호',
              '**더 위**: 거기까지 오게 된 호출 순서',
            ],
            ordered: true,
          },
          {
            table: [
              ['`ValueError`', "값의 모양이 틀림 (예: `int('')`)"],
              ['`KeyError`', '딕셔너리에 없는 키'],
              ['`FileNotFoundError`', '파일 경로가 틀렸거나 다른 폴더에서 실행함'],
              ['`NameError`', '정의 안 된 이름 (오타, import 빠짐)'],
            ],
          },
          {
            code: `delay = row['delay_min'].strip()
if not delay:      # 빈 값은 평균에서 뺀다
    continue
total += int(delay)`,
          },
          {
            warn: '빈 값을 0으로 넣으면 에러는 사라지지만 평균이 틀어져요. "이 값이 없으면 무엇을 뜻하나?" 를 먼저 정하세요.',
          },
          { anim: 'python-traceback' },
        ],
        check: {
          question: "Traceback 맨 아래가 `ValueError: invalid literal for int() with base 10: ''` 이다. 원인은?",
          choices: ['파이썬이 설치 안 됨', '빈 글자를 숫자로 바꾸려 했다', '파일이 없다', '들여쓰기가 틀렸다'],
          answer: 1,
          explain: "`int('')` 는 실패해요. 빈 값을 어떻게 다룰지 먼저 정하고 걸러요.",
        },
      },
      {
        id: 'python-text',
        title: '글자 다루기: 정규식 · 테스트 · 출력 저장',
        blocks: [
          { video: 'python-text' },
          {
            p: '로그 한 줄에서 필요한 부분만 뽑을 땐 **정규식**(`re`)을 써요. 괄호 `( )` 로 감싼 부분이 그룹이 돼요.',
          },
          {
            code: String.raw`import re
m = re.search(r'(GET|POST) (\S+) \d{3} \((\d+)ms\)', line)
if m is None:
    return None          # 요청 줄이 아님
path = m.group(2).split('?')[0]
ms = int(m.group(3))`,
          },
          {
            table: [
              ['`\\d` · `\\d+`', '숫자 한 개 · 한 개 이상'],
              ['`\\S+`', '공백이 아닌 글자 덩어리'],
              ['`\\(` `\\)`', '진짜 괄호 글자 (그룹이 아니라)'],
              ['`A|B`', 'A 또는 B'],
            ],
          },
          {
            p: '함께 온 **테스트 파일**은 "이렇게 동작해야 한다"는 약속이에요. 먼저 돌려서 실패 메시지를 읽고, 코드를 고쳐서 통과시켜요. `assert` 가 틀리면 AssertionError 가 나요.',
          },
          {
            code: 'python3 test_slow_report.py\npython3 slow_report.py /var/log/commute-api/access-1205.log > ~/slow-endpoints.csv',
          },
          { tip: '`print` 한 결과도 셸의 `>` 로 파일에 저장돼요. 에러 메시지는 화면에 그대로 남아요.' },
          { warn: '테스트를 내 결과에 맞게 고쳐서 통과시키는 건 반칙이에요.' },
          { anim: 'python-text' },
        ],
        check: {
          question: "`m = re.search(r'\\((\\d+)ms\\)', '... 200 (53ms)')` 일 때 `m.group(1)` 은?",
          choices: ["'(53ms)'", "'53'", '53 (숫자)', "'ms'"],
          answer: 1,
          explain: "첫 번째 그룹 `(\\d+)` 에 걸린 글자 '53' 이에요. 숫자로 쓰려면 int() 로 바꿔요.",
        },
      },
      {
        id: 'python-fallback',
        title: '실패에 대비하기: try · except · 폴백',
        blocks: [
          { video: 'python-fallback' },
          {
            p: '외부 API 는 언젠가 죽어요. 에러를 그냥 두면 내 서비스까지 같이 죽어요. `try` 로 감싸고, 실패하면 **다른 길(폴백)** 로 가요.',
          },
          {
            code: `try:
    return groq_chat(question), 'groq'
except ProviderError:
    pass                      # 외부 API 실패 → 사내 서버로
try:
    return ollama_chat(question), 'ollama'
except ProviderError:
    return BUSY, 'none'       # 둘 다 실패 → 에러 대신 안내`,
          },
          {
            table: [
              ['`except ProviderError:`', '예상한 실패만 잡는다 (좋음)'],
              ['`except Exception:`', '오타 · 버그까지 삼켜 버린다 (조심)'],
              ['`except: pass`', '무슨 일이 있었는지 아무도 모른다 (나쁨)'],
            ],
          },
          {
            tip: '폴백은 느리거나 품질이 조금 낮아도 괜찮아요. "멈추는 것" 보다 "조금 느린 것" 이 사용자에겐 훨씬 나아요.',
          },
          { warn: '테스트가 실패할 때 테스트를 고쳐서 통과시키지 마세요. 테스트는 약속이에요.' },
          { anim: 'python-fallback' },
        ],
        check: {
          question: '외부 LLM API 가 503 을 낼 때 가장 좋은 처리는?',
          choices: [
            '에러를 그대로 사용자에게 보여 준다',
            'except: pass 로 조용히 넘긴다',
            '예상한 에러만 잡아 사내 모델로 넘어가고, 그것도 안 되면 안내 문구를 준다',
            '성공할 때까지 무한히 다시 부른다',
          ],
          answer: 2,
          explain: '예상한 실패만 잡고, 다른 길(폴백)과 마지막 안내까지 준비해요.',
        },
      },
      {
        id: 'python-rate-limit',
        title: '요청 제한: 토큰 버킷',
        blocks: [
          { video: 'python-rate-limit', caption: '토큰 버킷이 차고 비는 모습으로 요청 제한을 보여 줘요.' },
          {
            p: '한 고객이 요청을 쏟아부으면 서버가 모두에게 느려져요. **고객마다 따로** 속도를 제한하면, 폭주한 한 곳만 잠깐 막히고 나머지는 평소대로예요.',
          },
          {
            list: [
              '고객마다 **버킷**이 있고, 토큰이 최대 `capacity` 개 들어 있다',
              '요청 하나에 토큰 하나. 토큰이 없으면 거절 (HTTP **429** Too Many Requests)',
              '토큰은 초마다 `refill_per_sec` 개씩 다시 찬다 (가득 차면 더 안 쌓임)',
            ],
          },
          {
            code: 'tokens = min(capacity, tokens + (now - last) * refill_per_sec)\nlast = now\nif tokens >= 1:\n    tokens -= 1\n    return True\nreturn False',
          },
          {
            tip: '`capacity` 는 "잠깐 몰려도 괜찮은 양", `refill_per_sec` 은 "평소 허용 속도" 예요. 새로고침 몇 번은 받아 주고, 배치 폭주는 막아요.',
          },
          { anim: 'python-rate-limit' },
        ],
        check: {
          question:
            '토큰 버킷(capacity 5, 초당 2개)에서 1초 동안 요청이 10번 오면, 처음에 버킷이 가득 찼다면 몇 번 통과할까?',
          choices: ['2번', '약 7번 (처음 5번 + 1초 동안 다시 찬 2번)', '10번 모두', '5번'],
          answer: 1,
          explain: '쌓여 있던 5개로 순간 몰림을 받고, 그 뒤엔 초당 2개 속도로만 통과해요.',
        },
      },
    ],
  },
  algorithmsBook,
  csBook,
  systemDesignBook,
  {
    id: 'security',
    title: '보안 기초',
    subtitle: '공격은 매일 온다',
    skill: 'work',
    chapters: [
      {
        id: 'security-login',
        title: '로그인 공격: 비밀번호 대입 · SQL 인젝션',
        blocks: [
          { video: 'security-login', caption: '로그인을 계속 찔러 보는 공격과 SQL 주입을 막는 법이에요.' },
          {
            p: '**비밀번호 대입(브루트 포스)**: 흔한 아이디 · 비밀번호를 자동으로 수없이 넣어 보는 공격. 로그에는 **한 IP 에서 짧은 시간에 쏟아지는 로그인 실패**로 보여요.',
          },
          {
            code: "python3 -c \"import re, collections; c = collections.Counter(re.search(r'ip=(\\S+)', l).group(1) for l in open('auth.log') if 'login failed' in l); print(c.most_common(5))\"",
          },
          {
            tip: '`collections.Counter` 는 "몇 번 나왔나" 를 세 줘요. `most_common(5)` 는 많은 순서로 5개.',
          },
          {
            p: '급한 불은 **차단**: 공격 IP 를 설정(`security.blocked-ips=…`)에 넣고 서버를 재시작해요. 정상 회원 IP 까지 막지 않게 기준(예: 실패 20번 이상)을 정해요.',
          },
          { anim: 'security-brute' },
          {
            p: "**SQL 인젝션**: 사용자 입력을 SQL 글자에 이어 붙이면, 입력이 SQL 의 일부가 돼요. 아이디에 `admin'--` 를 넣으면 `'` 가 문자열을 닫고 `--` 뒤(비밀번호 조건)는 주석이 돼요.",
          },
          {
            code: `// 위험: 입력이 SQL 이 된다
String sql = "SELECT * FROM members WHERE username = '" + username + "' AND ...";
// 안전: ? 자리에 값으로만 넘긴다
String sql = "SELECT * FROM members WHERE username = ? AND password_hash = ?";
jdbc.queryForObject(sql, memberMapper, username, hash(password));`,
          },
          {
            warn: 'IP 차단은 땜질이에요. 공격자는 IP 를 바꿔요. 근본 조치는 구멍 난 코드를 고치는 것, 그리고 로그인 실패 횟수 제한(rate limit).',
          },
          { anim: 'security-injection' },
        ],
        check: {
          question: '사용자 입력을 SQL 에 안전하게 넣는 방법은?',
          choices: [
            '문자열 + 로 이어 붙인다',
            '? 자리표시자를 쓰고 값은 따로 넘긴다',
            '작은따옴표만 지운다',
            '입력을 대문자로 바꾼다',
          ],
          answer: 1,
          explain: '자리표시자(PreparedStatement)를 쓰면 DB 가 입력을 끝까지 "값"으로만 다뤄요.',
        },
      },
      {
        id: 'security-pii',
        title: '개인정보는 필요한 만큼만: 마스킹 뷰',
        blocks: [
          { video: 'security-pii' },
          {
            p: '이름 · 이메일 · 전화번호처럼 **사람을 알아볼 수 있는 정보**는 꼭 필요한 사람만 봐야 해요. 분석에 필요한 건 대개 등급 · 가입일 · 지역 같은 "묶어서 세는" 정보예요.',
          },
          {
            code: "CREATE VIEW members_for_analytics AS\nSELECT id, grade, joined_at,\n       '***@' || split_part(email, '@', 2) AS email   -- 앞부분은 가리고 도메인만\nFROM members;\n\nGRANT SELECT ON members_for_analytics TO analytics;  -- 원본 테이블 권한은 주지 않는다",
          },
          {
            p: '**뷰(VIEW)** 는 데이터를 복사하지 않고 SELECT 를 이름 붙여 저장한 것이에요. 원본이 바뀌면 뷰도 따라 바뀌어요. 열 구성을 바꿀 땐 `DROP VIEW` 후 다시 만들어요.',
          },
          { warn: '엑셀로 통째로 내보내면 그 파일은 메일 · 메신저로 흘러 다녀요. 한 번 나간 개인정보는 못 돌려요.' },
          { anim: 'security-pii' },
        ],
        check: {
          question: '분석팀이 회원 테이블을 달라고 한다. 가장 알맞은 방법은?',
          choices: [
            '테이블을 엑셀로 내보내 준다',
            '필요한 열만 보이고 개인정보는 가린 뷰를 만들어 그 뷰만 권한을 준다',
            '원본 테이블 읽기 권한을 준다',
            '거절한다',
          ],
          answer: 1,
          explain: '분석은 돕되, 필요한 만큼만. 뷰 + 권한으로 원본은 못 보게 해요.',
        },
      },
    ],
  },
  {
    id: 'dataplatform',
    title: '데이터 플랫폼',
    subtitle: '주니어부터: 캐시 · 문서 DB · 배치 · 파이프라인',
    skill: 'work',
    chapters: [
      {
        id: 'redis-cache',
        title: 'Redis 캐시와 TTL',
        blocks: [
          { video: 'redis-cache', caption: '캐시가 왜 빠른지, 옛날 값이 왜 남는지를 TTL 로 보여 줘요.' },
          {
            p: '**캐시**는 느린 곳(DB · 외부 API)에서 가져온 값을 빠른 곳(Redis)에 잠깐 두는 거예요. "잠깐"이 핵심이에요. 원본이 바뀌어도 캐시는 모르니까요.',
          },
          {
            code: `SET bus:arrival:101 '{"bus":"146","min":3}' EX 30   # 30초 뒤 저절로 지워짐
TTL bus:arrival:101      # 남은 초. -1 이면 만료 없음(영원히 남음), -2 면 키가 없음
EXPIRE bus:arrival:101 30  # 이미 있는 키에 TTL 걸기
DEL station:name:2204      # 원본이 바뀌었으니 캐시를 지운다 (무효화)`,
          },
          {
            table: [
              ['TTL 걸기 (만료)', '시간이 지나면 저절로 새 값으로. 그동안은 옛 값이 보일 수 있다'],
              ['지우기 (무효화)', '원본을 바꿀 때 캐시도 지운다. 다음 조회가 원본에서 새로 가져온다'],
              ['둘 다', '보통의 답. 지우기를 깜빡해도 TTL 이 안전망이 된다'],
            ],
          },
          {
            tip: '키를 찾을 땐 `KEYS *` 대신 `redis-cli --scan --pattern "bus:*"` 를 써요. KEYS 는 키가 많으면 그동안 서버 전체를 멈춰요.',
          },
          {
            warn: '`FLUSHALL` 은 캐시만이 아니라 같은 서버의 로그인 세션 · 락 · 랭킹까지 전부 지워요. 지울 키만 골라서 지워요.',
          },
          { anim: 'redis-cache' },
        ],
        check: {
          question: '`TTL bus:arrival:101` 의 답이 `(integer) -1` 이면?',
          choices: ['키가 없다', '1초 뒤에 지워진다', '만료가 없어 지우기 전까지 영원히 남는다', '이미 만료됐다'],
          answer: 2,
          explain: '-1 은 만료 없음, -2 는 키 없음이에요. 캐시 키가 -1 이면 원본이 바뀌어도 계속 옛 값을 보여 줘요.',
        },
      },
      {
        id: 'mongo-index',
        title: 'MongoDB 인덱스와 explain',
        blocks: [
          { video: 'mongo-index' },
          {
            p: '느린 쿼리는 `explain` 으로 봐요. **COLLSCAN** 은 컬렉션 전체를 읽었다는 뜻, **IXSCAN** 은 인덱스로 찾았다는 뜻이에요. **SORT** 단계가 보이면 결과를 메모리에서 다시 정렬한 거예요.',
          },
          {
            code: `db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain('executionStats')
// winningPlan: LIMIT ← SORT ← FETCH ← IXSCAN(userId_1)   메모리 정렬
// totalDocsExamined: 1200                                 20개 보려고 1200개를 읽음`,
          },
          {
            p: '복합 인덱스의 필드 순서는 **ESR**: 같다(Equality) 조건 → 정렬(Sort) → 범위(Range). 같다 조건 바로 뒤에 정렬 필드가 오면 인덱스가 이미 정렬돼 있어 SORT 가 사라지고, limit 만큼만 읽어요.',
          },
          {
            code: `db.messages.createIndex({ userId: 1, sentAt: -1 })   // 같다(userId) → 정렬(sentAt)
db.messages.getIndexes()
db.messages.dropIndex('userId_1')   // 새 인덱스의 앞부분과 같아서 필요 없어진 인덱스`,
          },
          {
            tip: '`{ userId: 1, sentAt: -1 }` 이 있으면 `{ userId: 1 }` 만 쓰는 쿼리도 이 인덱스를 써요(앞부분, prefix). 남은 `userId_1` 은 쓰기마다 갱신 비용만 들어요.',
          },
          {
            warn: '인덱스는 공짜가 아니에요. 문서를 넣고 바꿀 때마다 인덱스도 같이 고쳐요. 쓰지 않는 인덱스는 지워요.',
          },
          { anim: 'mongo-index' },
        ],
        check: {
          question: '`find({ userId: 42 }).sort({ sentAt: -1 })` 에 가장 알맞은 인덱스는?',
          choices: [
            '{ sentAt: -1 }',
            '{ sentAt: -1, userId: 1 }',
            '{ userId: 1, sentAt: -1 }',
            '{ userId: 1 } 과 { sentAt: -1 } 두 개',
          ],
          answer: 2,
          explain:
            '같다 조건(userId) 먼저, 그다음 정렬 필드(sentAt). 그러면 인덱스 순서 그대로 읽어서 메모리 정렬이 필요 없어요.',
        },
      },
      {
        id: 'redis-zset',
        title: 'Sorted Set 으로 랭킹',
        blocks: [
          { video: 'redis-zset' },
          {
            p: '**Sorted Set(ZSET)** 은 멤버마다 점수가 붙은 집합이에요. 넣을 때 정렬돼 있어서 "상위 10명", "내 순위" 가 바로 나와요. DB 에서 매번 `ORDER BY` 하지 않아도 돼요.',
          },
          {
            code: `ZINCRBY walk:day:2026-03-02 3200 user:17      # 걸음 수 더하기
ZREVRANGE walk:day:2026-03-02 0 9 WITHSCORES    # 1~10위 (점수 높은 순)
ZREVRANK walk:day:2026-03-02 user:17            # 내 순위 (0 부터)
ZUNIONSTORE walk:week:2026-W10 5 walk:day:2026-03-02 walk:day:2026-03-03 walk:day:2026-03-04 walk:day:2026-03-05 walk:day:2026-03-06
# 날짜별 랭킹 5개를 더해 주간 랭킹으로 (같은 멤버는 점수 합)`,
          },
          {
            table: [
              ['ZUNIONSTORE 대상 개수 키...', '합치기. 기본은 점수 합(AGGREGATE SUM), MAX · MIN 도 가능'],
              ['WEIGHTS 2 1 ...', '키마다 점수에 곱할 가중치'],
              ['ZINTERSTORE', '모든 키에 있는 멤버만 (예: 5일 모두 참여한 사람)'],
            ],
          },
          {
            tip: '랭킹 키는 기간이 끝나면 쓸모가 없어요. 만들 때 `EXPIRE` 로 수명을 정해 두면 메모리가 쌓이지 않아요.',
          },
          { anim: 'redis-zset' },
        ],
        check: {
          question: '`ZUNIONSTORE week 2 day1 day2` 에서 user:7 이 day1 에 100점, day2 에 50점이면 week 에서 점수는?',
          choices: ['100', '50', '150', '두 번 들어가 멤버가 2개가 된다'],
          answer: 2,
          explain: '같은 멤버는 하나로 합쳐지고, 기본 AGGREGATE 는 SUM 이라 100 + 50 = 150 이에요.',
        },
      },
      {
        id: 'mongo-migration',
        title: '문서 스키마 이관',
        blocks: [
          { video: 'mongo-migration' },
          {
            p: 'MongoDB 는 문서마다 모양이 달라도 저장돼요. 편하지만, 시간이 지나면 같은 컬렉션에 옛 모양 · 새 모양 · 오타 난 모양이 섞여요. 그래서 문서에 **schemaVersion** 을 두고, 옛 문서를 한 번에 새 모양으로 옮겨요(이관).',
          },
          {
            code: `db.members.countDocuments({ schemaVersion: { $exists: false } })   // 옛 모양이 몇 개?
db.members.aggregate([{ $out: 'members_backup_0306' }])              // 먼저 통째로 백업
db.members.updateMany(
  { schemaVersion: { $exists: false } },
  { $rename: { name: 'profile.name', phone: 'contact.phone' }, $set: { schemaVersion: 2 } }
)`,
          },
          {
            table: [
              ['$rename', '필드 이름 · 위치 바꾸기 (a → profile.a 처럼 안으로 넣기도)'],
              ['$set / $unset', '값 넣기 / 필드 빼기'],
              ['$exists', '필드가 있는(없는) 문서만 고르기: 섞인 모양 찾기에 필수'],
            ],
          },
          {
            warn: '이관 전에 모양이 몇 가지인지부터 세요. `phone` 대신 `tel` 처럼 옛날 오타가 섞여 있으면, 한 번의 updateMany 로는 일부가 빠져요.',
          },
          { tip: '`$out` 은 결과로 컬렉션을 통째로 덮어써요. 백업 이름은 날짜를 붙여 겹치지 않게 해요.' },
          { anim: 'mongo-migration' },
        ],
        check: {
          question: '이관 전에 가장 먼저 할 일은?',
          choices: [
            '인덱스를 모두 지운다',
            '컬렉션을 백업하고, 모양이 몇 가지인지 센다',
            '새 컬렉션을 만들어 앱을 바꾼다',
            'schemaVersion 을 모두 2로 바꾼다',
          ],
          answer: 1,
          explain: '되돌릴 곳(백업)과 대상(모양별 개수)을 알아야 빠진 문서 없이, 실수해도 되돌릴 수 있어요.',
        },
      },
      {
        id: 'redis-lock',
        title: '분산 락과 중복 발급',
        blocks: [
          {
            video: 'redis-lock',
            caption:
              '일이 3초를 넘기면 A 와 B 가 잠깐 같이 일하게 돼요. 그래서 "이미 받은 사람" 은 아래의 Set (`SADD`) 으로 한 번 더 막아요.',
          },
          {
            p: '서버가 여러 대면 "남은 쿠폰이 있나 보고 → 발급" 사이에 다른 서버가 끼어들어 **같은 걸 두 번** 내줘요. 한 번에 한 서버만 하도록 Redis 에 **락**을 잡아요.',
          },
          {
            code: `SET lock:coupon <내 토큰> NX PX 3000
# NX: 아무도 안 잡았을 때만   PX 3000: 3초 뒤 저절로 풀림 (잡은 서버가 죽어도)`,
          },
          {
            p: '풀 때는 **내 락일 때만** 지워요. 내가 오래 걸려 락이 만료되고 다른 서버가 잡았는데, 그냥 `DEL` 하면 남의 락을 지워 버려요. "읽고 비교하고 지우기" 를 Redis 안에서 한 번에 하는 Lua 스크립트를 써요.',
          },
          {
            code: `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`,
          },
          {
            table: [
              ['SET … NX PX', '잡기: 한 명만, 시간이 지나면 저절로 풀림'],
              ['토큰 비교 후 DEL (Lua)', '풀기: 내 것일 때만'],
              ['SADD (Set)', '이미 받은 사람 기록: 같은 멤버는 두 번 안 들어가 중복이 원천 차단'],
            ],
          },
          { warn: '락은 "동시에" 를 막을 뿐이에요. 이미 두 번 나간 쿠폰은 기록을 보고 찾아서 따로 처리해요.' },
          { anim: 'redis-lock' },
        ],
        check: {
          question: '락을 풀 때 그냥 `DEL lock:coupon` 하면 생기는 문제는?',
          choices: [
            '아무 문제 없다',
            '내 락이 이미 만료돼 다른 서버가 잡았으면, 남의 락을 지운다',
            'DEL 은 느리다',
            '락이 영원히 안 풀린다',
          ],
          answer: 1,
          explain: '토큰을 비교하지 않으면, 만료 뒤 다른 서버가 잡은 락까지 지워서 세 번째 서버가 또 들어와요.',
        },
      },
      {
        id: 'data-quality',
        title: '데이터 품질 검사',
        blocks: [
          { video: 'data-quality' },
          {
            p: '밖에서 온 파일은 **넣기 전에** 검사해요. 한번 레이크에 들어가면 대시보드 · 정산 · 모델까지 퍼져서 찾기 어려워요. 규칙을 정하고, 규칙마다 몇 줄이 걸리는지 세요.',
          },
          {
            table: [
              ['중복', 'count(*) - count(DISTINCT order_id)'],
              ['범위', 'amount <= 0, 날짜가 미래'],
              ['빈 값', 'user_id IS NULL'],
              ['허용 값', "status NOT IN ('paid', 'refunded', 'cancelled')"],
            ],
          },
          {
            code: `SUMMARIZE SELECT * FROM 'orders_0307.csv';        -- 열마다 최솟값 · 최댓값 · NULL 비율
SELECT 'negative_amount' AS rule, count(*) AS bad_rows
FROM 'orders_0307.csv' WHERE amount <= 0
UNION ALL
SELECT 'missing_user', count(*) FROM 'orders_0307.csv' WHERE user_id IS NULL;`,
          },
          {
            tip: '0 인 규칙도 보고서에 한 줄 남겨요. "검사해서 문제없음" 과 "검사 안 함" 은 달라요.',
          },
          {
            warn: '걸린 줄을 조용히 지우지 마세요. 몇 줄을 왜 뺐는지 남겨야 보낸 쪽이 고칠 수 있어요.',
          },
          { anim: 'data-quality' },
        ],
        check: {
          question: '`count(*)` 가 125, `count(DISTINCT order_id)` 가 120 이면?',
          choices: ['주문이 125개', '같은 order_id 가 두 번 이상 나온 줄이 5개 더 있다', 'NULL 이 5개', '알 수 없다'],
          answer: 1,
          explain: '서로 다른 주문은 120개인데 줄은 125개: 두 번째 이후로 나온 줄이 5개예요.',
        },
      },
      {
        id: 'batch-skew',
        title: '데이터 쏠림과 소금 치기',
        blocks: [
          { video: 'batch-skew' },
          {
            p: 'Spark 같은 배치는 키(user_id)로 데이터를 나눠 태스크 여러 개가 동시에 계산해요. **같은 키는 같은 태스크**로 가요. 한 사용자가 이벤트의 3분의 1이면 그 태스크 하나가 끝날 때까지 전체가 기다려요. 이게 **쏠림(skew)** 이에요.',
          },
          {
            code: `-- 태스크 크기 보기 (키를 8개로 나눌 때)
SELECT hash(user_id) % 8 AS part, count(*) FROM events GROUP BY part;
-- 몰린 키만 event_id 로 8조각에 흩기 (소금, salt)
SELECT CASE WHEN user_id = 7 THEN event_id % 8 ELSE hash(user_id) % 8 END AS part, count(*)
FROM events GROUP BY part;`,
          },
          {
            p: '소금을 치면 한 사용자의 이벤트가 여러 태스크에 나뉘어요. 그래서 집계를 **두 단계**로 해요: (키, 조각)별로 먼저 세고, 조각을 지운 채 다시 더해요. 답은 그대로예요.',
          },
          {
            code: `SELECT dt, user_id, sum(n) AS events
FROM (SELECT dt, user_id, event_id % 8 AS salt, count(*) AS n FROM events GROUP BY ALL)
GROUP BY dt, user_id;`,
          },
          {
            tip: '태스크 시간표에서 하나만 유독 길면 먼저 쏠림을 의심해요. 태스크 수를 늘려도 같은 키는 한 태스크에 모여서 그 하나는 줄지 않아요.',
          },
          { anim: 'batch-skew' },
        ],
        check: {
          question: '태스크 8개 중 하나만 41분이다. 태스크를 32개로 늘리면?',
          choices: [
            '4분의 1 로 준다',
            '몰린 키는 여전히 한 태스크로 가서 거의 그대로다',
            '오히려 빨라진다',
            '태스크가 모두 41분이 된다',
          ],
          answer: 1,
          explain:
            '나누는 기준이 키라서, 한 키에 몰린 데이터는 태스크를 늘려도 한 곳에 모여요. 키를 쪼개야(소금) 해요.',
        },
      },
      {
        id: 'backfill',
        title: '백필과 멱등성',
        blocks: [
          { video: 'backfill' },
          {
            p: '**백필(backfill)** 은 지난 기간을 다시 계산하는 일이에요. 실패한 날을 다시 돌리거나, 로직을 고친 뒤 과거를 다시 만들 때요. 그래서 배치는 **몇 번을 다시 돌려도 결과가 같아야(멱등)** 해요.',
          },
          {
            table: [
              ['덧붙이기 (append)', '다시 돌리면 같은 날이 두 번 들어간다'],
              ['날짜 파티션 덮어쓰기', 'dt=날짜 파일(또는 파티션)을 통째로 바꾼다. 몇 번 돌려도 같다'],
              ['지우고 넣기', "DELETE WHERE dt = '…' 후 INSERT. 한 트랜잭션으로"],
            ],
          },
          {
            code: `COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue
      FROM '/srv/lake/orders.csv'
      WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-04'
      GROUP BY category)
TO 'daily_sales/dt=2026-03-04/part-0.csv';   -- 다시 돌리면 이 파일만 덮어쓴다`,
          },
          {
            tip: '날짜를 인자로 받는 배치를 만들어요. "오늘" 을 코드 안에서 구하면 지난날을 다시 돌릴 수 없어요.',
          },
          { anim: 'backfill' },
        ],
        check: {
          question: '실패한 날을 다시 돌렸더니 그날 매출이 두 배가 됐다. 원인은?',
          choices: [
            '데이터가 늘었다',
            '결과를 덮어쓰지 않고 덧붙였다(멱등하지 않다)',
            '날짜 형식이 틀렸다',
            'DuckDB 오류',
          ],
          answer: 1,
          explain: '덧붙이는 배치는 다시 돌릴 때마다 결과가 쌓여요. 날짜 단위로 덮어쓰게 바꾸면 몇 번을 돌려도 같아요.',
        },
      },
      {
        id: 'exactly-once',
        title: '적어도 한 번과 멱등 컨슈머',
        blocks: [
          {
            video: 'exactly-once',
            caption: '업무 "새벽 2시 13분, 같은 결제가 두 번" 에서 두 번 청구된 결제를 찾고 고쳐요.',
          },
          {
            p: 'Kafka 컨슈머는 처리한 뒤 오프셋을 **커밋** 해요. 처리하고 커밋하기 전에 죽으면, 다시 켰을 때 같은 메시지를 또 받아요. 이게 **적어도 한 번(at-least-once)** 이에요.',
          },
          {
            table: [
              ['처리 → 커밋', '적어도 한 번: 중복이 생길 수 있다'],
              ['커밋 → 처리', '많아야 한 번: 죽으면 메시지가 빠진다'],
              ['처리 + 멱등 키', '중복이 와도 결과가 같다: "정확히 한 번" 처럼 동작'],
            ],
          },
          {
            code: `def handle(msg, ledger, processed):
    if msg['payment_id'] in processed:
        return                    # 이미 처리한 결제: 다시 와도 아무 일도 안 함
    ledger.append(...)
    processed.add(msg['payment_id'])   # 실제로는 청구와 같은 DB 트랜잭션에`,
          },
          {
            warn: '처리 기록(processed)을 청구와 다른 곳에 따로 쓰면, 둘 중 하나만 성공했을 때 또 어긋나요. 같은 트랜잭션에 쓰거나, payment_id 를 기본 키로 두세요.',
          },
          { anim: 'exactly-once' },
        ],
        check: {
          question: '컨슈머가 처리한 뒤 커밋 전에 재시작됐다. 다시 켜면?',
          choices: [
            '그 메시지는 사라진다',
            '같은 메시지를 다시 받는다',
            'Kafka 가 중복을 알아서 버린다',
            '그룹이 삭제된다',
          ],
          answer: 1,
          explain: '커밋된 위치부터 다시 읽으니 같은 메시지가 또 와요. 받는 쪽이 멱등해야 해요.',
        },
      },
      {
        id: 'redis-memory',
        title: 'Redis 메모리와 maxmemory-policy',
        blocks: [
          { video: 'redis-memory' },
          {
            p: 'Redis 는 데이터를 전부 메모리에 둬요. `maxmemory` 에 닿으면 `maxmemory-policy` 대로 행동해요. 기본값 **noeviction** 은 아무것도 버리지 않고 **쓰기를 거절** 해요(OOM 오류).',
          },
          {
            table: [
              ['noeviction', '가득 차면 쓰기 오류. 데이터를 잃으면 안 되는 Redis'],
              ['allkeys-lru', '모든 키 중 오래 안 쓴 것부터 버림. 캐시 전용 Redis'],
              ['volatile-lru', 'TTL 있는 키 중 오래 안 쓴 것부터. 캐시와 영구 키가 섞인 Redis'],
              ['volatile-ttl', 'TTL 있는 키 중 곧 만료될 것부터'],
            ],
          },
          {
            code: `INFO memory                        # used_memory, maxmemory
CONFIG GET maxmemory-policy
MEMORY USAGE tmp:export:2026-02:1  # 키 하나가 쓰는 바이트
CONFIG SET maxmemory-policy volatile-lru`,
          },
          {
            warn: '만료 없는 큰 키가 제일 흔한 범인이에요. 일회성 작업도 키를 쓸 땐 TTL 을 붙여요.',
          },
          { anim: 'redis-memory' },
        ],
        check: {
          question: "`OOM command not allowed when used memory > 'maxmemory'` 오류가 난다. 지금 정책은?",
          choices: ['allkeys-lru', 'volatile-lru', 'noeviction', 'volatile-ttl'],
          answer: 2,
          explain: 'noeviction 만 가득 찼을 때 쓰기를 거절해요. 나머지는 키를 버려서 자리를 만들어요.',
        },
      },
      {
        id: 'kafka-retention',
        title: 'Kafka 보존 기간과 디스크',
        blocks: [
          { video: 'kafka-retention' },
          {
            p: 'Kafka 는 메시지를 읽어도 지우지 않아요. **보존 기간(retention.ms)** 이 지나야 오래된 세그먼트부터 지워요. 그래서 디스크 사용량은 "들어오는 양 × 보존 기간" 이에요.',
          },
          {
            code: `kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --describe
kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks \\
  --alter --add-config retention.ms=86400000    # 1일
kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic clicks.debug`,
          },
          {
            table: [
              ['retention.ms=-1', '영원히 보존. 디스크가 끝없이 찬다'],
              ['너무 짧게', '밤 배치처럼 늦게 읽는 그룹이 읽기 전에 지워진다 (오프셋이 앞으로 튐)'],
              ['토픽마다 정하기', '"가장 늦게 읽는 사람이 언제 읽나" + 여유'],
            ],
          },
          {
            warn: '토픽을 지우기 전에 `kafka-consumer-groups.sh --describe --all-groups` 로 읽는 그룹이 없는지 봐요. 지운 토픽의 데이터는 돌아오지 않아요.',
          },
          { anim: 'kafka-retention' },
        ],
        check: {
          question: '`retention.ms=-1` 인 토픽은?',
          choices: ['바로 지워진다', '1일 보존', '지우지 않고 영원히 쌓는다', '읽으면 지워진다'],
          answer: 2,
          explain: '-1 은 시간으로 지우지 않는다는 뜻이에요. 디버깅용으로 잠깐 켰다면 꼭 되돌려요.',
        },
      },
      {
        id: 'streaming-design',
        title: '스트리밍이냐 배치냐',
        blocks: [
          { video: 'streaming-design' },
          {
            p: '"실시간" 은 요구 사항이 아니라 느낌이에요. **누가, 몇 초 안에** 봐야 하는지로 바꿔요. 몇 초가 중요한 것만 스트리밍하고, 나머지는 싸고 다시 돌리기 쉬운 배치로 둬요.',
          },
          {
            table: [
              ['스트리밍 (Kafka + 컨슈머)', '초 단위. 상시 운영 · 당직 · 비용이 크다'],
              ['마이크로 배치', '분 단위. 배치를 자주 돌린다'],
              ['배치 (DuckDB · Spark)', '시간 ~ 하루. 싸고, 실패하면 다시 돌리면 된다'],
            ],
          },
          {
            p: '파티션 수는 **최대 처리량 ÷ 컨슈머 하나의 처리량** 이상으로 정해요. 같은 그룹에서 파티션 하나는 컨슈머 하나만 읽으니, 파티션보다 많은 컨슈머는 놀아요.',
          },
          {
            code: `최대 초당 5,400건 ÷ 컨슈머 하나 초당 1,000건 = 5.4 → 컨슈머 6개 → 파티션 6개 이상
kafka-topics.sh --bootstrap-server localhost:9092 --create --topic bus.delay \\
  --partitions 6 --replication-factor 3 --config retention.ms=86400000`,
          },
          {
            tip: '결정은 ADR 로 남겨요: 상황 · 결정 · 숫자 근거 · 대가 · 재검토 조건. 반년 뒤 "왜 이렇게 했냐" 에 문서가 답해요.',
          },
          { anim: 'streaming-design' },
        ],
        check: {
          question: '최대 초당 3,500건, 컨슈머 하나가 초당 1,000건. 파티션은 최소 몇 개?',
          choices: ['3', '4', '35', '1'],
          answer: 1,
          explain: '3.5 → 컨슈머 4개가 필요하고, 넷이 모두 일하려면 파티션도 4개 이상이어야 해요.',
        },
      },
    ],
  },
  {
    id: 'bigdata',
    title: '빅데이터 엔지니어링',
    subtitle: '미들부터: 파일 · 분산 처리 · 흐름 관리',
    skill: 'work',
    chapters: [
      {
        id: 'columnar-storage',
        title: '행 저장과 열 저장 (Parquet)',
        blocks: [
          { video: 'columnar-storage' },
          {
            p: 'CSV 는 **한 줄에 한 건**을 적어요(행 저장). 주문 한 건을 통째로 읽고 쓰기엔 좋지만, "금액 합계" 처럼 열 하나만 필요한 분석도 파일 전체를 읽어야 해요.',
          },
          {
            p: '**Parquet** 는 같은 열의 값끼리 모아 적어요(열 저장). 필요한 열만 읽고, 비슷한 값끼리 모여 있어 압축도 잘 돼요. 파일 안에 열 이름과 타입, 조각마다 최소 · 최대값이 있어서 조건에 안 맞는 조각은 아예 건너뛰어요.',
          },
          {
            table: [
              ['CSV (행)', '사람이 읽기 쉬움 · 타입 없음 · 분석은 느림'],
              ['Parquet (열)', '필요한 열만 읽음 · 압축 잘 됨 · 타입 보존'],
              ['JSON 줄', '구조가 자주 바뀌는 로그 · 크고 느림'],
            ],
          },
          {
            code: `COPY (SELECT * FROM '/srv/lake/orders.csv') TO 'orders.parquet' (FORMAT parquet);
SELECT category, sum(amount) FROM 'orders.parquet' GROUP BY category;  -- 두 열만 읽어요`,
          },
          {
            p: 'Spark 로 쓸 때는 `partitionBy("dt")` 로 **날짜마다 폴더** (`dt=2026-03-12/`) 를 나눠요. "하루치만" 조회하면 Spark 가 그 폴더만 열어요 (파티션 가지치기, explain 의 `PartitionFilters`). 파일 안에서는 **행 그룹**마다 열의 min · max 가 있어서 조건에 안 맞는 행 그룹도 건너뛰어요 (`PushedFilters`).',
          },
          {
            code: `(df.repartition("dt")                       # 날짜마다 파일 하나로 모으고
   .write.mode("overwrite")
   .partitionBy("dt")                        # dt=… 폴더로 나눠
   .option("compression", "zstd")            # 기본은 snappy
   .parquet("lake/visits"))
parquet meta lake/visits/dt=2026-03-12      # 행 그룹 · 열마다 min/max · 크기`,
          },
          {
            table: [
              ['snappy', '기본값. 빠르고 적당히 줄어요 (매일 읽는 표)'],
              ['zstd', '더 많이 줄어요. 오래 두고 가끔 읽는 표'],
              ['gzip', '많이 줄지만 느려요. 다른 시스템이 이것만 읽을 때'],
              ['ORC', 'Parquet 와 같은 열 저장 형식. Hive 쪽에서 많이 써요. 둘 중 회사가 정한 하나로'],
            ],
          },
          {
            warn: '`partitionBy` 만 쓰면 **태스크 수 × 날짜 수** 만큼 작은 파일이 생겨요. 쓰기 전에 `repartition("dt")` 로 날짜마다 한 태스크에 모으고, 날짜처럼 값 종류가 적은 열로만 나눠요 (user_id 로 나누면 폴더가 수십만 개).',
          },
          {
            tip: '원천은 받은 그대로(CSV · JSON) 보관하고, 분석용 사본을 Parquet 로 만들어요. 변환 규칙이 바뀌면 원천에서 다시 만들면 돼요.',
          },
          { anim: 'columnar-storage' },
        ],
        check: {
          question: '열 100개짜리 큰 테이블에서 금액 합계만 구할 때 Parquet 가 CSV 보다 빠른 가장 큰 이유는?',
          choices: [
            '파일 이름이 짧아서',
            '금액 열만 읽으면 되니까',
            '행 수가 줄어들어서',
            'Parquet 는 메모리에만 있어서',
          ],
          answer: 1,
          explain: '열 저장은 필요한 열만 읽어요. 100개 중 1개면 읽는 양이 크게 줄어요.',
        },
      },
      {
        id: 'partitioning',
        title: '파티셔닝과 작은 파일 문제',
        blocks: [
          { video: 'partitioning', caption: '폴더를 나누면 왜 빨라지는지, 너무 잘게 나누면 왜 느려지는지 보여 줘요.' },
          {
            p: '매일 쌓이는 데이터는 `dt=2026-03-04/` 처럼 **날짜 폴더**로 나눠요. "3월 4일만" 읽을 때 다른 날 폴더는 열지도 않아요(파티션 가지치기). 하루를 다시 만들 때도 그 폴더만 바꿔요.',
          },
          {
            p: '파티션 열은 **거르는 조건에 자주 쓰고, 값 종류가 적당한** 것으로 골라요. 날짜는 좋고, user_id 처럼 값이 수십만 개면 폴더가 수십만 개 생겨요.',
          },
          {
            p: '파일이 너무 잘게 쪼개지면(**작은 파일 문제**) 파일을 열고 목록을 읽는 시간이 실제 데이터를 읽는 시간보다 길어져요. 스트리밍 적재가 몇 초마다 파일을 하나씩 쓰면 금방 생겨요. 주기적으로 모아서 큰 파일로 다시 써요(compaction).',
          },
          {
            table: [
              ['좋은 파티션 열', 'dt (날짜) · region 처럼 값이 수십 ~ 수천 개'],
              ['나쁜 파티션 열', 'user_id · order_id 처럼 값이 매우 많음'],
              ['파일 크기', '수십 MB ~ 1GB 정도가 무난'],
            ],
          },
          {
            code: `SELECT dt, count(*) FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true)
WHERE dt = '2026-03-04' GROUP BY dt;   -- dt=2026-03-04 폴더만 읽어요`,
          },
          { anim: 'partitioning' },
        ],
        check: {
          question: '이벤트 테이블을 user_id 로 파티셔닝하면 생기기 쉬운 문제는?',
          choices: ['날짜로 거를 수 없다', '폴더와 작은 파일이 너무 많아진다', '압축이 안 된다', 'SQL 을 못 쓴다'],
          answer: 1,
          explain: '값 종류가 너무 많은 열로 나누면 폴더 · 파일 수가 폭발해요. 목록을 읽는 데만 한참 걸려요.',
        },
      },
      {
        id: 'shuffle',
        title: '셔플: 분산 처리가 느려지는 곳',
        blocks: [
          {
            video: 'shuffle',
            caption: '작은 표를 복사하는 방법이 broadcast join, 한 지역에 몰리는 것이 데이터 쏠림 (skew) 이에요.',
          },
          {
            p: 'Spark 같은 분산 엔진은 데이터를 조각(파티션)으로 나눠 여러 서버가 동시에 처리해요. 줄마다 따로 하는 일(거르기 · 열 계산)은 서로 기다릴 필요가 없어서 빨라요.',
          },
          {
            p: '`GROUP BY` · `JOIN` · `ORDER BY` 는 다르게 같은 키를 **한 곳에 모아야** 해요. 그래서 모든 서버가 서로 데이터를 주고받아요. 이게 **셔플**이에요. 네트워크와 디스크를 가장 많이 쓰는 단계라, 느린 작업은 대개 셔플에서 느려요.',
          },
          {
            list: [
              '셔플 전에 줄이기: 거르기 · 필요한 열만 고르기를 먼저',
              '작은 테이블은 모든 서버에 복사해 셔플 없이 JOIN (broadcast join)',
              '한 키에 데이터가 몰리면 그 키를 받은 서버만 오래 걸림 → 소금 치기(salting)',
              '셔플 후 파티션 수가 너무 적으면 서버가 놀고, 너무 많으면 작은 조각만 잔뜩',
            ],
          },
          {
            p: 'DuckDB 에서도 같은 자리가 보여요. `EXPLAIN` 의 `HASH_GROUP_BY` · `HASH_JOIN` 이 셔플이 생기는 자리예요. Spark 에서 직접 보는 건 다음 장 "Spark 잡" 에서 해요.',
          },
          {
            code: `EXPLAIN SELECT u.region, sum(o.amount)
FROM '/srv/lake/orders.csv' o JOIN '/srv/lake/users.csv' u USING (user_id)
GROUP BY u.region;`,
          },
          { anim: 'shuffle' },
        ],
        check: {
          question: '다음 중 셔플이 꼭 필요한 연산은?',
          choices: ['WHERE amount > 0', 'SELECT amount * 2', 'GROUP BY user_id', 'LIMIT 10'],
          answer: 2,
          explain: '같은 user_id 를 한 곳에 모아야 셀 수 있어요. 나머지는 줄마다 따로 할 수 있어요.',
        },
      },
      {
        id: 'spark-jobs',
        title: 'Spark 잡: 파티션 · 스테이지 · Spark UI',
        blocks: [
          { video: 'spark-jobs' },
          {
            p: 'PySpark 앱은 `SparkSession` 을 만들고 DataFrame 을 변환해요. **변환**(read · filter · groupBy · join)은 계획만 세우고, **액션**(count · show · collect · write)을 부를 때 비로소 **잡**이 돌아요. 회사 PC 에서는 `spark-submit 앱.py` 로 돌리고, 잡마다 기록이 **Spark UI** 앱에 남아요.',
          },
          {
            code: `from pyspark.sql import SparkSession, functions as F
spark = SparkSession.builder.appName("plan-clicks").getOrCreate()
clicks = spark.read.csv("data/clicks.csv", header=True, inferSchema=True)
daily = clicks.groupBy("user_id").agg(F.count("*").alias("clicks"))
daily.write.mode("overwrite").csv("out/daily", header=True)  # 액션: 여기서 잡`,
          },
          {
            table: [
              ['파티션', '데이터 조각. 파티션 하나를 태스크 하나가 처리 (파일은 약 128MB 씩 나뉨)'],
              ['스테이지', '셔플 없이 이어지는 일. Exchange(셔플)에서 다음 스테이지로 끊김'],
              ['spark.sql.shuffle.partitions', '셔플 뒤 파티션 수. 기본 200'],
              ['coalesce(n)', '셔플 없이 이웃 파티션을 붙여 n 개로 (파일 수 줄이기)'],
              ['F.broadcast(df)', '작은 표를 태스크마다 복사해 큰 쪽을 셔플하지 않는 조인'],
              [
                'df.cache() · persist()',
                '처음 계산한 결과를 익스큐터 메모리에 둬요. 같은 df 를 두 번 이상 쓸 때만 (Spark UI 에 InMemoryTableScan)',
              ],
              ['df.unpersist()', '다 쓴 캐시를 비워요. 안 비우면 다른 일이 쓸 메모리를 계속 잡아요'],
              ['spark.sql.adaptive.enabled', 'AQE: 실행 중에 작은 셔플 파티션을 합치고 쏠린 조인 파티션을 쪼개요'],
            ],
          },
          {
            p: 'Spark UI 에서는 스테이지마다 태스크가 읽은 양을 봐요. 대부분 비슷한데 **하나만 크면 쏠림**이에요 (최대가 중앙값의 몇 배인지). 조인 스테이지가 쏠렸다면, 한쪽이 작을 때는 broadcast 로 셔플 자체를 없애고, 둘 다 크면 몰린 키에 소금을 쳐요.',
          },
          {
            p: 'groupBy 의 sum · count 는 태스크마다 **먼저 부분 집계**를 하고 셔플해요. 몰린 키도 태스크마다 한 줄만 보내서 쏠림이 덜해요. collect_list · countDistinct 처럼 미리 줄일 수 없는 집계와 조인이 쏠림에 약해요.',
          },
          {
            p: '결과 파일은 **파티션마다 하나**씩 생겨요. 셔플 뒤 200 파티션에 작은 결과를 쓰면 작은 파일이 잔뜩 생겨 다음 단계가 파일 목록만 읽다 느려져요. 쓰기 전에 coalesce 로 파일 하나가 수백 MB 쯤 되게 모아요.',
          },
          {
            tip: 'Spark 3 의 AQE (spark.sql.adaptive.enabled) 는 실행 중에 작은 셔플 파티션을 합치고, 쏠린 조인 파티션을 쪼개 줘요. 그래도 원리를 알아야 UI 가 읽혀요.',
          },
          {
            warn: '`spark.sql.autoBroadcastJoinThreshold = -1` 처럼 설정을 끌 때는 이유를 주석으로 남기고, 데이터 크기가 바뀌면 다시 봐요.',
          },
          {
            p: '**SQL 로도 물어요.** DataFrame 에 이름을 붙이면 (`createOrReplaceTempView`) `spark.sql("…")` 에서 표처럼 써요. 이름만 붙일 뿐 데이터를 복사하지 않고, 앱이 끝나면 사라져요. SQL 과 DataFrame 코드는 **같은 계획**이 되니 속도는 같아요. 읽기 쉬운 쪽을 골라요.',
          },
          {
            code: `clicks.createOrReplaceTempView("clicks")
latest = spark.sql("""
  SELECT user_id, page, ts
  FROM (
    SELECT *, row_number() OVER (PARTITION BY user_id ORDER BY ts DESC) AS rn
    FROM clicks
  )
  WHERE rn = 1          -- 사용자마다 가장 최근 한 줄
""")
clicks.filter("page = '/pay' AND user_id > 100")   # 조건만 SQL 로 써도 돼요`,
          },
          {
            p: '윈도 함수는 `PARTITION BY` 의 키로 **셔플**하고 정렬해요 (Spark UI 의 `Sort → Window`). `PARTITION BY` 없이 `OVER (ORDER BY day)` 만 쓰면 모든 줄이 **태스크 하나**로 모여요. 하루 한 줄짜리 집계 위에서는 괜찮지만, 원본 표에 그대로 쓰면 그 태스크가 메모리로 죽어요.',
          },
          { anim: 'spark-jobs' },
        ],
        check: {
          question: '10만 줄 클릭과 40줄 users 를 조인하는데 조인 태스크 하나만 오래 걸린다. 가장 먼저 해 볼 것은?',
          choices: [
            '익스큐터를 두 배로 늘린다',
            'users 를 broadcast 해서 클릭을 셔플하지 않고 조인한다',
            'spark.sql.shuffle.partitions 를 2000 으로 올린다',
            '클릭 파일을 하나로 합친다',
          ],
          answer: 1,
          explain:
            '한쪽이 작으면 태스크마다 복사하는 게 싸요. 큰 쪽이 셔플되지 않으니 몰린 키가 한 태스크에 모일 일도 없어요. 파티션을 늘려도 같은 키는 한 태스크로 가요.',
        },
      },
      {
        id: 'yarn-resources',
        title: 'YARN: 큐 · 컨테이너 · 메모리 초과',
        blocks: [
          { video: 'yarn-resources' },
          {
            p: '회사 클러스터에서는 Spark 가 혼자 서버를 쓰지 않아요. **YARN** 이 클러스터의 코어와 메모리를 나눠 줘요. `spark-submit --master yarn` 을 치면 **ResourceManager** 에 자리를 달라고 하고, 받은 **컨테이너** (서버 한 대의 코어 몇 개 + 메모리) 마다 드라이버나 익스큐터가 떠요.',
          },
          {
            table: [
              ['큐 (queue)', '팀마다 나눈 몫. dataplatform 50% 면 클러스터 코어 64개 중 32개까지'],
              ['ACCEPTED', '접수했지만 아직 자리가 없어 기다리는 중. 큐가 꽉 찼다는 뜻'],
              ['RUNNING · FINISHED', '도는 중 · 끝남 (끝난 상태는 SUCCEEDED · FAILED · KILLED)'],
              ['컨테이너 메모리', '`--executor-memory` + `spark.executor.memoryOverhead` (기본 10%, 최소 384MB)'],
            ],
          },
          {
            code: `yarn application -list                       # 도는 중 · 기다리는 중인 앱
yarn application -list -appStates ALL        # 끝난 앱까지
yarn application -status <앱 id>             # 큐 · 상태 · 진단 메시지
yarn logs -applicationId <앱 id> | grep -i killed
yarn queue -status dataplatform              # 큐 몫과 지금 쓰는 양
yarn application -kill <앱 id>               # 내 앱만!`,
          },
          {
            p: '`Container killed by YARN for exceeding memory limits` 는 익스큐터가 **힙 밖 메모리** (파이썬 작업자, 셔플 버퍼, collect_list 로 모은 값) 까지 합쳐 한도를 넘었다는 뜻이에요. 힙 (`--executor-memory`) 을 늘려도 안 고쳐져요. `--conf spark.executor.memoryOverhead=2g` 로 겉 메모리를 늘리거나, 한 태스크가 드는 양을 줄여요 (파티션 수를 늘리기, 몰린 키 나누기).',
          },
          {
            p: '앱이 ACCEPTED 에서 안 움직이면 `yarn queue -status` 로 큐를 봐요. 대개 누가 몫을 다 쓰고 있어요: 금요일에 켜 둔 노트북 세션, 끝난 줄 알았던 테스트 잡. 내 것이면 끄고, 남의 것이면 그 사람에게 물어요.',
          },
          {
            warn: '`yarn application -kill` 은 남의 앱도 끌 수 있어요. 밤새 돈 다른 팀 배치를 죽이면 그 팀이 처음부터 다시 돌려야 해요. **내 앱인지 (User 열) 먼저** 봐요.',
          },
          { anim: 'yarn-containers' },
        ],
        check: {
          question:
            '새벽 배치가 "Container killed by YARN for exceeding memory limits. 4.6 GB of 4.4 GB physical memory used" 로 실패했다. 먼저 고칠 것은?',
          choices: [
            '--executor-memory 를 4g 에서 8g 로 올린다',
            'spark.executor.memoryOverhead 를 늘리거나 한 태스크가 드는 양을 줄인다',
            '큐를 adhoc 으로 바꾼다',
            'yarn application -kill 로 다른 앱을 모두 끈다',
          ],
          answer: 1,
          explain:
            '한도를 넘은 것은 힙 밖 메모리 (overhead) 예요. 힙을 늘리면 컨테이너가 커져 자리만 더 차지하고 같은 곳에서 또 죽을 수 있어요. 남의 앱을 끄는 건 답이 아니에요.',
        },
      },
      {
        id: 'spark-streaming',
        title: 'Spark 스트리밍: 창 · 워터마크 · 체크포인트',
        blocks: [
          {
            video: 'spark-streaming',
            caption: '늦게 온 데이터를 언제까지 기다릴지, 워터마크가 움직이는 모습으로 보여 줘요.',
          },
          {
            p: '**Structured Streaming** 은 Kafka 토픽을 끝없는 표처럼 다뤄요. `spark.readStream` 으로 읽고, 평소의 select · filter · groupBy 를 쓰고, `writeStream.start()` 로 돌려요. Spark 는 새로 온 데이터를 **마이크로 배치** (Batch 0, 1, 2 …) 로 잘라 처리하고, 집계 결과는 배치 사이에 **상태 (state)** 로 들고 있어요.',
          },
          {
            code: `raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "dust-readings")
       .option("startingOffsets", "earliest")
       .load())
schema = "station STRING, pm10 INT, ts TIMESTAMP"
e = raw.select(F.from_json(F.col("value").cast("string"), schema).alias("e")).select("e.*")
counts = (e.withWatermark("ts", "10 minutes")
           .groupBy(F.window("ts", "10 minutes"), "station")
           .agg(F.count("*").alias("n"), F.max("pm10").alias("top")))
q = (counts.writeStream.outputMode("append").format("csv")
     .option("path", "out/dust").option("checkpointLocation", "chk/dust")
     .trigger(availableNow=True).start())
q.awaitTermination()
print(q.lastProgress["stateOperators"][0]["numRowsDroppedByWatermark"])`,
          },
          {
            table: [
              ['이벤트 시각', '데이터 안의 시각 (`ts`). Kafka 에 도착한 시각과 달라요. 창은 이벤트 시각으로 나눠요'],
              ['window("ts", "10 minutes")', '09:00–09:10, 09:10–09:20 … 처럼 10분 창마다 묶기'],
              [
                'withWatermark("ts", "10 minutes")',
                '지금까지 본 가장 늦은 시각 − 10분 = 워터마크. 그보다 이른 데이터는 버리고, 끝난 창은 상태에서 지워요',
              ],
              ['outputMode', 'append = 끝난 창만 한 번 · update = 바뀐 창 · complete = 매번 전부'],
              [
                'checkpointLocation',
                'offsets (어디까지 읽었나) · commits (끝난 배치) · state 를 적는 폴더. 다시 켜면 여기서 이어요',
              ],
            ],
          },
          {
            p: '워터마크가 없으면 Spark 는 "늦은 데이터가 또 올지 모른다" 며 창을 영원히 들고 있어요. 상태가 계속 커지고, append 모드는 아예 못 써요 (`Append output mode not supported when there are streaming aggregations … without watermark`). 워터마크 지연은 **얼마나 늦게 온 것까지 받아 줄지** 를 정하는 숫자예요.',
          },
          {
            warn: '체크포인트 폴더를 지우거나 다른 쿼리와 같이 쓰면 안 돼요. 지우면 `startingOffsets` 부터 다시 읽어서 같은 데이터를 두 번 쓰거나, latest 면 그 사이 데이터를 잃어요. 쿼리 하나에 폴더 하나예요.',
          },
          { anim: 'spark-streaming' },
        ],
        check: {
          question:
            '10분 창, 워터마크 10분인 스트리밍 집계. 지금까지 본 가장 늦은 이벤트가 09:29 이다. 08:47 에 측정된 데이터가 이제야 도착하면?',
          choices: [
            '08:40 창에 더해져 다시 출력된다',
            '워터마크 (09:19) 보다 이르니 버려진다',
            '쿼리가 오류로 멈춘다',
            '다음 날 배치에서 처리된다',
          ],
          answer: 1,
          explain:
            '워터마크는 09:29 − 10분 = 09:19 예요. 그보다 이른 이벤트는 numRowsDroppedByWatermark 로 세고 버려요. 더 늦은 것까지 받으려면 지연을 늘려요 (대신 상태가 커지고 결과가 늦게 나와요).',
        },
      },
      {
        id: 'orchestration',
        title: '흐름 관리: DAG · 재시도 · 다시 돌리기',
        blocks: [
          { video: 'orchestration' },
          {
            p: '데이터 파이프라인은 "원천 적재 → 품질 검사 → 마트 만들기 → 대시보드 갱신" 처럼 순서가 있는 작업들이에요. 이 순서를 **DAG**(방향이 있고 되돌아가지 않는 그래프)로 적고, Airflow 같은 도구가 시간마다 돌리고 실패를 관리해요.',
          },
          {
            table: [
              ['DAG', '작업과 순서 (품질 검사가 실패하면 마트를 만들지 않음)'],
              ['스케줄 · 실행 날짜', '"3월 4일 치" 작업이 언제 돌든 3월 4일 데이터만 처리'],
              ['재시도', '일시적인 실패(네트워크)는 몇 분 뒤 자동으로 다시'],
              ['백필 (catchup)', '지난 날짜들을 같은 작업으로 다시 돌리기'],
              ['SLA · 알림', '정해진 시각까지 안 끝나면 당직에게'],
            ],
          },
          {
            p: '재시도와 백필이 안전하려면 작업 하나하나가 **멱등**이어야 해요. "실행 날짜의 파티션을 통째로 덮어쓴다" 가 기본 모양이에요. 실행 날짜 대신 "지금 시각" 을 쓰는 작업은 다시 돌리면 다른 결과가 나와요.',
          },
          {
            code: `# Airflow 의 작업 하나 (개념)
extract   >> quality_check >> build_mart >> refresh_dashboard
# build_mart: COPY (... WHERE dt = '{{ ds }}') TO 'mart/dt={{ ds }}/part-0.parquet'`,
          },
          {
            warn: '품질 검사 단계를 건너뛰는 "급한 수동 실행" 이 사고의 단골이에요. 다시 돌릴 땐 DAG 를 통째로 다시 돌려요.',
          },
          { anim: 'orchestration' },
        ],
        check: {
          question: '3월 4일 치 작업을 3월 10일에 백필로 돌렸다. 멱등한 작업이라면 무엇을 처리해야 하나?',
          choices: ['3월 10일 데이터', '3월 4일 데이터', '3월 4일 ~ 10일 전부', '마지막으로 들어온 데이터'],
          answer: 1,
          explain:
            '작업은 "언제 돌았나" 가 아니라 "몇 일 치인가"(실행 날짜)로 처리해요. 그래야 언제 다시 돌려도 결과가 같아요.',
        },
      },
      {
        id: 'airflow-dags',
        title: 'Airflow: DAG 파일 · 실행 날짜 · clear · backfill',
        blocks: [
          { video: 'airflow-dags' },
          {
            p: 'Airflow 에서는 **파이썬 파일 하나가 파이프라인 하나**(DAG)예요. `with DAG(...)` 안에 작업(operator)을 만들고 `>>` 로 순서를 이어요. 파일에 적힌 순서는 실행 순서가 아니에요. 화살표가 없으면 작업끼리 기다리지 않아요.',
          },
          {
            code: `from datetime import datetime, timedelta
from airflow import DAG
from airflow.operators.python import PythonOperator

def build_daily(ds):          # ds = "2026-03-07", 그날 치
    ...

with DAG("daily_settlement", start_date=datetime(2026, 3, 1), schedule="0 2 * * *",
         default_args={"retries": 2, "retry_delay": timedelta(minutes=5)}) as dag:
    fetch = PythonOperator(task_id="fetch_payments", python_callable=fetch_payments)
    build = PythonOperator(task_id="build_daily", python_callable=build_daily)
    fetch >> build`,
          },
          {
            table: [
              [
                'logical date (ds)',
                '"어느 날 치 데이터인가". 언제 돌렸는지와 달라요. 3월 7일 치를 3월 10일에 다시 돌려도 ds 는 3월 7일',
              ],
              ['retries', '실패하면 retry_delay 뒤에 다시. 가끔 끊기는 외부 API 에 필수'],
              ['clear', '그 날짜의 작업 상태를 지워서 다시 돌게 함 (뒤 작업도: downstream)'],
              ['backfill', '지난 날짜 범위를 차례로. 이미 성공한 날은 건너뜀'],
              ['upstream_failed', '앞 작업이 실패해서 돌지 않은 작업'],
              ['skipped', '일부러 건너뛴 작업 (실패가 아니에요). 그 뒤 작업도 기본으로는 같이 건너뛰어요'],
            ],
          },
          {
            p: '**길 나누기와 실패 알림.** `BranchPythonOperator` 의 함수가 돌려준 이름의 작업만 돌고 나머지 길은 건너뛰어요. 언제 도는지는 작업마다 `trigger_rule` 이 정해요.',
          },
          {
            table: [
              ['`all_success` (기본)', '앞이 모두 성공. 하나라도 건너뛰면 같이 건너뛰어요'],
              ['`none_failed_min_one_success`', '실패가 없고 하나는 성공. 갈라진 길이 다시 만나는 작업에'],
              ['`one_failed`', '앞에서 하나라도 실패하면. 실패 알림에'],
              ['`all_done`', '성공이든 실패든 다 끝나면. 임시 파일 치우기에'],
            ],
          },
          {
            code: `day = BranchPythonOperator(task_id="is_open", python_callable=choose)   # "fetch" 나 "closed" 를 돌려줌
day >> [fetch, closed]
fetch >> build
[build, closed] >> report      # report 는 trigger_rule="none_failed_min_one_success"
[fetch, build] >> alert        # alert 는 trigger_rule="one_failed"`,
          },
          {
            warn: '**DAG 실행의 색은 맨 끝 작업들만 보고 정해요.** 맨 끝이 `all_done` 정리 작업 하나뿐이면, 가운데가 실패해도 실행은 초록이에요. 끝에 `one_failed` 로 돌며 일부러 실패하는 작업 (watcher) 을 하나 더 달아요.',
          },
          {
            p: '작업끼리 작은 값 (줄 수, 파일 경로) 은 **XCom** 으로 넘겨요. 함수가 돌려준 값은 `ti.xcom_pull(task_ids="fetch")` 로 읽어요. 데이터 자체는 파일이나 표로 두고 경로만 넘겨요.',
          },
          {
            p: 'clear · backfill 을 겁 없이 하려면 작업이 **멱등**이어야 해요. 결과 파일 이름을 `date.today()` (돌린 날) 가 아니라 `ds` (그날 치) 로 정하고, 이어 쓰기 (`"a"`) 가 아니라 덮어쓰기 (`"w"`) 로 써요.',
          },
          {
            p: '회사 PC 에서는 `airflow dags list` · `airflow dags trigger <dag> -e 날짜` · `airflow dags backfill <dag> -s 시작 -e 끝` · `airflow tasks clear <dag> -s 날짜 -e 날짜 -y` 를 터미널에서 쓰고, 바탕화면 **Airflow** 앱 그리드에서 같은 일을 버튼으로 해요. DAG 파일은 `~/airflow/dags/` 에 있어요.',
          },
          {
            tip: '아침 당직의 순서: 그리드에서 검은 칸 → 로그 맨 아래 (에러) → 고치기 → 그 날짜 clear → 밀린 날은 backfill → 재무 · 운영팀에 "몇 시에 채웠다" 알리기.',
          },
          {
            warn: '이 게임의 Airflow 는 스케줄러가 없어서 버튼 · 명령을 누르면 바로 돌아요. 진짜 Airflow 는 스케줄러가 정해진 시각에 돌리고, retry_delay 만큼 실제로 기다려요.',
          },
          { anim: 'airflow-grid' },
        ],
        check: {
          question: '3월 7일 치 정산을 3월 10일에 clear 해서 다시 돌렸다. 작업이 `date.today()` 로 파일 이름을 정하면?',
          choices: [
            '3월 7일 파일이 새로 생긴다',
            '3월 10일 파일에 3월 7일 데이터가 들어가고, 3월 7일 파일은 여전히 없다',
            'Airflow 가 알아서 고쳐 준다',
            '작업이 실패한다',
          ],
          answer: 1,
          explain: 'date.today() 는 돌린 날이에요. 그날 치 데이터는 ds 로 정해야 다시 돌려도 같은 자리에 써요.',
        },
      },
      {
        id: 'docker-images',
        title: 'Docker: 이미지 · 층 · 컨테이너',
        blocks: [
          { video: 'docker-images' },
          {
            p: '"내 PC 에선 됐는데" 를 없애려고 코드와 실행 환경 (파이썬 버전, 패키지) 을 통째로 묶은 것이 **이미지**예요. 이미지로 한 번 띄운 실행이 **컨테이너**고요. 이미지는 설계도, 컨테이너는 그걸로 지은 집 하나라고 생각하면 돼요.',
          },
          {
            code: `FROM python:3.12-slim                 # 베이스: 사내 미러에 있는 작은 이미지
WORKDIR /app                          # 컨테이너 안 작업 폴더
COPY requirements.txt .               # 드물게 바뀌는 것 먼저
RUN pip install --no-cache-dir -r requirements.txt
COPY . .                              # 자주 바뀌는 코드는 마지막
CMD ["python", "batch.py"]            # 컨테이너가 시작하면 도는 명령`,
          },
          {
            table: [
              ['docker build -t 이름:태그 .', 'Dockerfile 로 이미지 만들기. 끝의 . 은 "이 폴더를 재료 (context) 로"'],
              ['docker images · docker history 이미지', '이미지 목록, 층마다 크기 (어디서 커졌나)'],
              ['docker run --rm 이미지', '컨테이너로 한 번 돌리기. --rm 은 끝나면 컨테이너 지우기'],
              ['-v 내폴더:/data · -e 키=값', '폴더 붙이기 (여기 쓴 것만 남음) · 환경 변수 넘기기'],
              ['docker ps -a · docker logs 이름', '끝난 컨테이너까지 보기 · 그 출력'],
              ['docker tag · docker push', '레지스트리 이름으로 태그를 붙이고 올리기'],
            ],
          },
          {
            p: '**층과 캐시**: Dockerfile 한 줄이 층 하나예요. 다시 빌드할 때 위에서부터 같은 층은 그대로 쓰고 (CACHED), 처음 바뀐 줄부터 아래로는 다시 만들어요. 그래서 `COPY . .` 가 `pip install` 보다 앞이면 코드 한 줄만 고쳐도 패키지를 전부 다시 받아요.',
          },
          {
            p: '**이미지에 넣지 않을 것**: 데이터 (실행할 때 `-v` 로), 비밀번호 · 키 (실행할 때 `-e` · `--env-file` 로, 운영에서는 플랫폼의 비밀값 저장소가 넣어 줘요). `.dockerignore` 에 `data/` · `.env` 를 적으면 빌드 재료에서 빠져요. 이미지를 받는 사람은 누구나 그 안의 파일을 볼 수 있어요.',
          },
          {
            tip: '회사에서는 인터넷 대신 사내 미러 (베이스 이미지 · PyPI) 에서 받고, 이미지는 사내 레지스트리에 **버전 태그** (1.4.0, 커밋 해시) 로 올려요. latest 는 어느 코드인지 알 수 없어 운영에서 쓰지 않아요.',
          },
          {
            warn: '이 게임의 Docker 는 배치 작업용이라 컨테이너가 바로 끝까지 돌고 멈춰요 (서버 · 포트 없음). 컨테이너 안 경로는 /app · /data 처럼 맨 위 폴더 하나만 써요. 진짜 Docker 는 리눅스 커널의 격리 기능 (namespace · cgroup) 으로 돌아요.',
          },
          { anim: 'docker-layers' },
        ],
        check: {
          question:
            'batch.py 한 줄만 고쳤는데 빌드할 때마다 pip install 이 3분씩 다시 돈다. Dockerfile 에서 가장 먼저 볼 것은?',
          choices: [
            'FROM 의 베이스 이미지 버전',
            'COPY . . 가 RUN pip install 보다 앞에 있는지',
            'CMD 가 JSON 배열 모양인지',
            '.dockerignore 에 .env 가 있는지',
          ],
          answer: 1,
          explain:
            '캐시는 처음 바뀐 층부터 아래로 다시 만들어요. 코드 전체를 먼저 복사하면 코드가 바뀔 때마다 그 뒤의 pip 층도 다시 돌아요. requirements.txt 만 먼저 복사하고 설치한 뒤 코드를 복사해요.',
        },
      },
      {
        id: 'k8s-pods',
        title: 'Kubernetes: 파드 · Deployment · Job · 메모리',
        blocks: [
          {
            video: 'k8s-pods',
            caption: '영상의 512Mi 와 종료 코드 137 은 업무 "긴급: 세일 다음 날 배치가 OOMKilled" 에서 만나요.',
          },
          {
            p: 'Docker 가 "이미지로 컨테이너 하나를 한 번" 이라면, Kubernetes (k8s) 는 "이 이미지로 파드 몇 개를 서버 여러 대에서 계속" 이에요. YAML 에 **원하는 상태**를 적어 `kubectl apply` 하면, 클러스터가 그 상태를 맞추려고 파드를 만들고 노드에 앉히고 죽으면 다시 띄워요.',
          },
          {
            table: [
              ['파드 (Pod)', '컨테이너가 도는 가장 작은 단위. 언제든 죽고 새 이름으로 다시 떠요'],
              ['Deployment', '"이 파드를 N개 계속" (웹 서버 · API). 지우면 다시 만들고, scale 로 개수를 바꿔요'],
              ['Job · CronJob', '"한 번 끝까지" 도는 배치. CronJob 은 시간표대로 Job 을 만들어요'],
              ['Secret · ConfigMap', '비밀번호 · 설정을 이미지 · YAML 밖에. 파드가 뜰 때 환경 변수로 넣어요'],
              ['노드 (Node)', '파드가 도는 서버. 파드에게 줄 수 있는 메모리 (Allocatable) 가 정해져 있어요'],
            ],
          },
          {
            code: `resources:
  requests:
    memory: 384Mi   # 자리 잡을 때 보는 값: 이만큼 비어 있는 노드에 앉힘
  limits:
    memory: 512Mi   # 넘으면 OOMKilled (Exit Code 137)`,
          },
          {
            p: '**requests** 가 노드가 줄 수 있는 것보다 크면 어디에도 못 앉아 `Pending`. **limits** 를 넘게 쓰면 커널이 컨테이너를 죽여요: `OOMKilled`, Exit Code 137. 서버 (Deployment) 는 재시작을 반복하다 `CrashLoopBackOff`, 배치 (Job) 는 backoffLimit 만큼 다시 해 보고 `BackoffLimitExceeded` 로 멈춰요.',
          },
          {
            p: '장애 때 순서: `kubectl get pods` (STATUS · RESTARTS) → `kubectl describe pod 이름` (State · **Last State** · Events) → `kubectl logs 이름 --previous` (죽기 전 출력) → 고쳐서 apply. Job 은 만든 뒤 고칠 수 없어서 (field is immutable) 지우고 다시 만들어요.',
          },
          {
            tip: '회사에서는 YAML 을 Git 에 두고 리뷰를 받아요. 리뷰에서 늘 보는 것: 이미지는 버전 태그로, 비밀번호는 Secret 으로, requests · limits 는 꼭. 손으로 `kubectl set` 한 것은 YAML 에도 남겨야 다음 apply 때 되돌아가지 않아요.',
          },
          {
            warn: '이 게임의 클러스터는 노드 3대짜리 흉내예요. 파드가 하는 일은 이미지마다 정한 모양 (메모리 · 로그) 이고, 서비스 · 네트워크 · 롤링 업데이트의 단계는 없어요. 성공하는 Job 은 바로 끝나고, 죽는 파드는 몇 초 뒤에 죽어요 (재시작 간격은 진짜처럼 10초 · 20초 · 40초 … 로 늘어요).',
          },
          { anim: 'k8s-pods' },
        ],
        check: {
          question: '배치 Job 의 파드가 `OOMKilled`, Exit Code 137 로 세 번 죽고 Job 이 멈췄다. 가장 먼저 할 일은?',
          choices: [
            'requests 를 노드 메모리보다 크게 올린다',
            'describe 로 limits 와 실제 사용량을 보고, limits 를 사용량보다 여유 있게 올려 Job 을 다시 만든다',
            '같은 Job 을 한 번 더 돌려 본다',
            '노드를 한 대 더 사 달라고 한다',
          ],
          answer: 1,
          explain:
            'OOMKilled 는 limits 를 넘었다는 뜻이에요. 한도를 사용량에 맞게 올리고 (requests 는 노드에 앉을 수 있을 만큼), Job 은 고칠 수 없으니 지우고 다시 만들어요. 근본 해결은 데이터를 나눠 읽게 코드를 고치는 거예요.',
        },
      },
      {
        id: 'spc-stats',
        title: '통계 · 공정 데이터: pandas · 관리도 · 회귀',
        blocks: [
          { video: 'spc-stats' },
          {
            p: '반도체 같은 공장 데이터는 장비 · 챔버마다 센서 값 (온도 · 압력 · 두께) 과 검사 결과 (불량) 가 로트마다 쌓여요. 데이터 엔지니어는 이걸 모아 표로 만들고, **묶어 보고 (pandas)**, **시간 순서로 보고 (관리도)**, **같이 움직이는 것을 찾는 (상관 · 회귀)** 일을 해요.',
          },
          {
            code: `import pandas as pd
df = pd.read_csv("etch_lots.csv")
df.describe()                                   # 개수 · 평균 · 표준편차 · 사분위
df.groupby(["tool", "chamber"])["defects"].mean()  # 장비 · 챔버별 평균
bad = df[(df.tool == "ETCH-03") & (df.chamber == "B")]  # 조건은 & | 와 괄호
bad["defects"].corr(bad["temp"])                # 상관계수 r (-1 ~ 1)
bad["defects"].cov(bad["temp"]) / bad["temp"].var()  # 회귀 기울기`,
          },
          {
            table: [
              ['평균 · 표준편차', '가운데와 퍼짐. 평균이 같아도 한 챔버만 퍼지거나 흐를 수 있어요'],
              ['관리도 (I-MR)', '시간 순서대로 점을 찍고 중심선 ± 3σ 와 비교. σ 는 이웃한 두 점 차이의 평균 / 1.128'],
              ['기준 구간', '공정이 괜찮던 때의 점들로 한계를 정해요. 문제 구간까지 넣으면 한계가 넓어져 못 잡아요'],
              ['규칙 1 · 2 · 3', '3σ 밖 · 9개 연속 한쪽 · 6개 연속 오르거나 내림. 2 · 3 이 1 보다 먼저 흐름을 잡아요'],
              ['상관 r', '두 값이 같이 움직이는 정도. 원인이 아니라 단서예요'],
              ['회귀 기울기', '"x 가 1 오르면 y 가 얼마" (최소제곱: cov(x, y) / var(x))'],
            ],
          },
          {
            p: '조심할 것: 장비마다 설정이 다른데 다 섞어서 상관을 보면 **섞여서 생긴 상관**에 속아요 (RF 가 높은 장비가 원래 조금 지저분하면, 전체로는 RF 와 불량이 같이 움직여 보여요). 장비 · 챔버를 먼저 나누고 그 안에서 봐요. 그리고 "언제부터" (관리도) 와 "그때 무엇이 바뀌었나" (점검 · 레시피 변경) 를 같이 봐야 원인이라고 말할 수 있어요.',
          },
          {
            tip: '규칙이 울리면 영향받은 범위는 알람이 난 점이 아니라 **패턴이 시작된 점**부터예요. 공장에서는 그 범위의 로트를 출하하지 않고 멈춰 (hold) 다시 검사해요. 너무 적게 멈추면 불량이 고객에게 가고, 너무 많이 멈추면 멀쩡한 웨이퍼를 버려요.',
          },
          {
            warn: '이 게임의 pandas 는 회사 PC 용 연습판이에요 (NumPy 없이 같은 이름 · 같은 출력). 그림 (plot) 은 그리지 않아서 관리도는 터미널 `spc` 나 **공정 관리도** 앱으로 봐요. 진짜 현장에서는 X̄-R 관리도 · Cpk (공정 능력) · 다변량 분석 · 머신러닝도 써요.',
          },
          { anim: 'spc-chart' },
        ],
        check: {
          question:
            'CVD 두께가 3σ 를 넘은 로트가 나왔다. 그 장비의 관리도를 보니 그보다 8로트 앞에서 "9개 연속 중심선 위" 패턴이 시작됐다. 멈출 로트는?',
          choices: [
            '3σ 를 넘은 로트 하나',
            '3σ 를 넘은 로트부터 그 뒤 전부',
            '패턴이 시작된 로트부터 그 뒤 전부 (그 장비 것만)',
            '그날 모든 장비의 로트 전부',
          ],
          answer: 2,
          explain:
            '두께는 패턴이 시작된 때부터 이미 한쪽으로 흐르고 있었어요. 3σ 는 마지막 경보일 뿐이에요. 다른 장비는 관리 상태라면 멈출 필요가 없어요.',
        },
      },
      {
        id: 'hdfs-blocks',
        title: 'HDFS: 블록 · 복제 · NameNode',
        blocks: [
          { video: 'hdfs-blocks', caption: '큰 파일을 잘라 세 벌씩 두면 서버가 고장 나도 괜찮은 이유예요.' },
          {
            p: 'HDFS (하둡 분산 파일 시스템) 는 서버 여러 대의 디스크를 하나의 큰 파일 시스템처럼 써요. **NameNode** 한 대가 "어떤 파일이 어떤 블록이고 블록이 어느 서버에 있는지" 를 메모리에 들고 있고, **DataNode** 들이 블록을 디스크에 저장해요. 지금은 S3 같은 오브젝트 스토리지로 많이 옮겼지만, 공장 · 통신 · 금융처럼 데이터가 사내에 있어야 하는 곳은 여전히 하둡을 써요.',
          },
          {
            code: `hdfs dfs -ls -h /data/raw            # 두 번째 칸 = 복제 수
hdfs dfs -put orders.csv /data/raw/  # 올리기 (-f 덮어쓰기, - 는 표준 입력)
hdfs dfs -cat /data/logs/web/2026-03-01/* | hdfs dfs -put - /data/logs/web/2026-03-01.log
hdfs dfs -du -h /data                # 크기 · 복제까지 합친 실제 사용량
hdfs dfs -rm -r -skipTrash /tmp/old  # 휴지통 없이 지우기
hdfs dfs -setrep -w 3 /data/raw      # 복제 수 바꾸기
hdfs fsck /data -files -blocks -locations
hdfs dfsadmin -report                # 살아 있는 · 죽은 데이터노드`,
          },
          {
            table: [
              ['블록 (128MB)', '파일을 자르는 단위. 큰 파일은 여러 블록, 작은 파일도 블록 하나를 차지해요'],
              ['복제 (기본 3)', '블록마다 3벌. 한 벌은 한 랙, 두 벌은 다른 랙에 (랙 전체가 꺼져도 남게)'],
              ['NameNode', '파일 · 폴더 · 블록 하나하나를 메모리 객체 (약 150바이트) 로 들고 있어요'],
              ['DataNode 고장', '10분 30초 연락이 없으면 죽은 것으로 보고, 남은 복제본에서 다시 복제해요'],
              ['fsck', 'HEALTHY / CORRUPT, 잃은 블록 (MISSING), 복제가 모자란 블록을 보여 줘요'],
              ['휴지통', '-rm 은 /user/나/.Trash 로 옮길 뿐. 휴지통도 디스크와 NameNode 메모리를 써요'],
            ],
          },
          {
            p: '**작은 파일 문제**: 데이터 양은 같아도 파일 수가 많으면 NameNode 메모리가 차서 클러스터 전체가 멈춰요. 수집기는 파일을 모아서 크게 쓰고 (하루 한 파일, Parquet), Spark 는 coalesce 로 파일 수를 줄여요.',
          },
          {
            tip: '복제 수를 1 로 낮추는 건 "이 파일은 잃어도 된다" 는 뜻이에요. 다시 만들 수 있는 임시 파일에만 써요. 장애 때는 dfsadmin -report (죽은 노드) → fsck (깨진 파일) → 원천에서 다시 올리기 순서로 봐요.',
          },
          {
            warn: '이 게임의 HDFS 는 NameNode 1대 · DataNode 6대짜리 흉내예요. 글자 1개를 1MB 로 쳐서 블록이 생기고, 다시 복제는 노드가 죽은 것으로 판정되는 순간 바로 끝나요. 권한 · 쿼터 · 스냅숏 · HA (NameNode 2대) 는 없어요.',
          },
          { anim: 'hdfs-blocks' },
        ],
        check: {
          question:
            '데이터노드 하나가 고장 났다. fsck 는 복제 3 인 파일은 모두 HEALTHY 인데, 어젯밤 복제 1 로 올린 파일 하나가 CORRUPT 라고 한다. 할 일은?',
          choices: [
            '고장 난 노드의 디스크가 교체될 때까지 기다린다',
            '그 파일을 원천에서 다시 올리고, 복제 1 인 파일들을 3 으로 올린다',
            'hdfs fsck -delete 로 깨진 파일을 지우고 끝낸다',
            '복제 3 인 파일들의 복제를 1 로 낮춰 공간을 만든다',
          ],
          answer: 1,
          explain:
            '복제 1 의 유일한 복사본이 그 노드에 있었으니 HDFS 는 되살릴 수 없어요. 원천 (주문 DB 등) 에서 다시 올리고, 같은 일이 없게 복제 수를 3 으로 올려요. 지우기만 하면 리포트가 읽을 데이터가 없어요.',
        },
      },
      {
        id: 'hive-partitions',
        title: 'Hive · Trino: HDFS 위의 표 · 파티션',
        blocks: [
          { video: 'hive-partitions' },
          {
            p: 'HDFS 에는 파일만 있어요. **Hive** 는 "이 폴더의 CSV 는 이런 열을 가진 표" 라는 설명 (스키마) 을 **메타스토어** 에 적어 두고, 그 위에서 SQL 을 돌려요. 데이터는 그대로 두고 설명만 붙이는 표가 **외부 표 (EXTERNAL TABLE)** 예요. 같은 메타스토어를 **Trino** 도 읽어서, 같은 표를 더 빠른 엔진으로 조회해요 (Hive 는 큰 배치, Trino 는 대화형 분석).',
          },
          {
            code: `beeline -u jdbc:hive2://hive:10000
CREATE EXTERNAL TABLE app_events (user_id INT, event STRING, station STRING, ts TIMESTAMP)
PARTITIONED BY (dt STRING)
ROW FORMAT DELIMITED FIELDS TERMINATED BY ','
LOCATION 'hdfs:///warehouse/app_events'
TBLPROPERTIES ('skip.header.line.count'='1');
MSCK REPAIR TABLE app_events;     -- dt=… 폴더를 파티션으로 등록
SHOW PARTITIONS app_events;
SELECT event, count(*) FROM app_events WHERE dt = '2026-03-06' GROUP BY event;
EXPLAIN SELECT * FROM app_events WHERE dt = '2026-03-06';

trino --catalog hive --schema default --execute "SELECT count(*) FROM app_events"`,
          },
          {
            table: [
              [
                '파티션',
                '`dt=2026-03-06/` 처럼 열 값마다 나눈 폴더. `dt` 는 파일 안이 아니라 폴더 이름에 있는 열이에요',
              ],
              [
                'MSCK REPAIR TABLE',
                '폴더는 있는데 메타스토어가 모르는 파티션을 찾아 등록 (Trino 는 `CALL system.sync_partition_metadata`)',
              ],
              ['파티션 가지치기', "`WHERE dt = '…'` 이면 그 폴더만 읽어요. 조건이 없으면 모든 날짜를 읽어요"],
              ['EXPLAIN', '실행 전에 몇 개 파티션 · 파일 · 얼마나 읽을지 보기'],
              ['외부 표 DROP', '메타스토어의 설명만 지워요. HDFS 의 파일은 그대로예요'],
            ],
          },
          {
            p: "새 날짜 폴더가 생겨도 **등록하기 전에는 조회에 안 나와요.** 매일 적재하는 배치가 끝에 `MSCK REPAIR` 나 `ALTER TABLE … ADD PARTITION (dt='…')` 을 하는 이유예요.",
          },
          {
            warn: "파티션 열에 함수를 씌우면 (`substr(dt, 1, 7) = '2026-03'`, `to_date(dt) = …`) 가지치기가 안 돼서 전부 읽어요. `dt BETWEEN '2026-03-01' AND '2026-03-31'` 처럼 열을 그대로 비교해요. OR 로 다른 열과 섞어도 마찬가지예요.",
          },
          { anim: 'hive-partitions' },
        ],
        check: {
          question:
            "1년치 파티션이 있는 표에 `SELECT count(*) FROM logs WHERE substr(dt, 1, 7) = '2026-03'` 을 돌렸더니 너무 오래 걸린다. 어떻게 고칠까?",
          choices: [
            '인덱스를 만든다',
            "`WHERE dt BETWEEN '2026-03-01' AND '2026-03-31'` 로 바꾼다",
            'MSCK REPAIR TABLE 을 다시 돌린다',
            'Trino 대신 Hive 로 돌린다',
          ],
          answer: 1,
          explain:
            'dt 에 함수를 씌우면 어떤 폴더가 맞는지 미리 알 수 없어서 365개를 다 읽어요. 열을 그대로 비교하면 3월 폴더만 읽어요.',
        },
      },
      {
        id: 'cloud-governance',
        title: '클라우드 · 거버넌스: S3 · IAM · 비용 · 개인정보 등급',
        blocks: [
          { video: 'cloud-governance' },
          {
            p: '회사 데이터의 많은 부분은 클라우드의 **오브젝트 스토리지** (AWS S3, Azure Blob, GCS) 에 있어요. 파일 시스템이 아니라 **버킷 + 키 → 내용** 이고, 쓴 만큼 돈을 내요. 데이터 엔지니어는 데이터를 옮기는 것만이 아니라 **누가 볼 수 있는지 (IAM)**, **얼마가 드는지 (비용)**, **무엇이 들었는지 (데이터 등급)** 까지 책임져요. 이것을 묶어 데이터 거버넌스라고 해요.',
          },
          {
            code: `aws s3 ls s3://mc-data-lake/ --recursive --human-readable --summarize
aws s3 cp sales.csv s3://mc-edu-intern/reports/2026-03/
aws s3 cp s3://mc-edu-intern/reports/2026-03/sales.csv - | head   # 내용 보기
aws s3 presign s3://버킷/키 --expires-in 86400                    # 하루짜리 서명된 주소
aws s3api put-public-access-block --bucket 버킷 --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-lifecycle-configuration --bucket 버킷 --lifecycle-configuration file://lifecycle.json
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::123456789012:user/analyst --action-names s3:GetObject --resource-arns arn:aws:s3:::mc-data-lake/mart/x
aws ce get-cost-and-usage --group-by Type=TAG,Key=team`,
          },
          {
            table: [
              ['키 · 접두사', '폴더는 없어요. reports/2026-03/ 는 키의 앞부분. 데이터 레이크는 dt=날짜/ 로 나눠요'],
              ['IAM 정책', 'Allow 한 것만 돼요 (나머지는 implicitDeny). Deny 문장은 무엇보다 먼저 (explicitDeny)'],
              ['최소 권한', '사람 · 배치마다 일에 필요한 동작 · 리소스만. 분석가는 mart 읽기만'],
              ['공개 차단', 'Block Public Access 네 가지. 켜 두면 Principal "*" 정책을 넣어도 막혀요'],
              ['서명된 주소', '버킷을 열지 않고 한 객체를 정해진 시간 (최대 7일) 만 받게'],
              [
                '저장 등급',
                'STANDARD → STANDARD_IA → GLACIER_IR → GLACIER → DEEP_ARCHIVE. 쌀수록 꺼내기가 느리거나 비싸요',
              ],
              ['수명 주기', '접두사마다 "며칠 뒤 어느 등급으로, 며칠 뒤 지우기". put 은 규칙 전체를 바꿔요'],
              ['Object Lock', '보관 기간이 정해진 데이터 (접속 기록 등) 는 기간 안에 아무도 못 지우게'],
              [
                '태그',
                'team 으로 비용을 나누고, data-class 로 무엇이 들었는지 (public · internal · confidential · personal)',
              ],
            ],
          },
          {
            p: '**비용은 대부분 쌓인 데이터**예요. 넣을 때 "언제 옮기고 언제 지울지" 를 같이 정해요. 임시 결과는 며칠 뒤 지우고, 오래 보관해야 하는 기록은 덜 읽는 만큼 싼 등급으로 옮겨요. 개인정보 처리 시스템의 접속 기록은 법 (개인정보의 안전성 확보조치 기준) 으로 최소 1년, 정보주체가 5만 명 이상이면 2년 보관해요.',
          },
          {
            tip: '개인정보가 든 버킷: 공개 차단 켜기, 접근은 역할별 최소 권한, 밖에 줄 때는 서명된 주소나 가명 처리한 사본, data-class=personal 태그. 사고가 나면 먼저 닫고, 그다음 접근 기록으로 누가 받았는지 봐요.',
          },
          {
            p: '**코드로 적는 클라우드 (Terraform).** 콘솔에서 누른 것은 왜 그렇게 했는지 안 남아요. Terraform 은 **있어야 할 모습** 을 `.tf` 파일에 적으면, 지금 모습과 비교해 (**plan**) 다른 것만 바꿔요 (**apply**). 무엇을 맡고 있는지는 **상태 파일** (terraform.tfstate) 에 주소로 적어요.',
          },
          {
            code: `terraform init                     # 폴더마다 한 번
terraform plan -out=tfplan         # 무엇이 바뀔지 (여러 번 해도 안전)
terraform apply tfplan             # 본 계획을 그대로
terraform state list               # 맡고 있는 것의 주소
terraform import aws_s3_bucket.logs mc-access-logs   # 이미 있는 것을 맡기기

resource "aws_s3_bucket" "logs" {  # 주소는 aws_s3_bucket.logs
  bucket = "mc-access-logs"
  tags   = { team = "data" }
  lifecycle { prevent_destroy = true }
}
resource "aws_s3_bucket_public_access_block" "logs" {
  bucket                  = aws_s3_bucket.logs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_lifecycle_configuration" "logs" {
  bucket = aws_s3_bucket.logs.id
  rule {
    id     = "tmp"
    status = "Enabled"
    filter { prefix = "tmp/" }
    expiration { days = 7 }
    # 등급 옮기기: transition { days = 90, storage_class = "GLACIER_IR" } 를 줄을 나눠서
  }
}`,
          },
          {
            table: [
              ['`+` · `~` · `-`', '만들기 · 그 자리에서 바꾸기 · 지우기. **destroy 숫자를 꼭 읽어요**'],
              ['`-/+` (forces replacement)', '지우고 새로 만들기. 버킷 이름처럼 못 고치는 값을 바꾸면 이렇게 돼요'],
              ['드리프트', '콘솔에서 손으로 바꿔 코드와 달라진 것. 코드가 맞으면 apply, 손이 맞으면 코드를 고쳐요'],
              [
                'import',
                '손으로 만든 것을 맡기기. 상태 파일에만 적혀요. 그다음 plan 이 No changes 일 때까지 코드를 맞춰요',
              ],
              ['`moved { from = … to = … }`', '이름만 바꿨다고 알려 주기. 안 쓰면 지우고 새로 만들려고 해요'],
              [
                'for_each · count',
                '여러 개 만들기. for_each 는 이름이, count 는 번호가 주소라서 가운데를 빼면 뒤가 밀려요',
              ],
              ['잠금 (state lock)', '두 사람이 같이 apply 하지 못하게. 주인이 정말 없을 때만 force-unlock'],
            ],
          },
          {
            warn: '이 게임의 클라우드는 S3 · IAM · Cost Explorer 를 흉내 낸 연습용이에요. 수명 주기 규칙은 바로 돌고 (실제는 하루 한 번), 단가는 서울 리전 AWS 가격표 (2026-12) 의 저장 요금이고 요청 · 전송 요금은 없어요. 버전 관리 · 복원 (restore-object) · KMS · CloudTrail 은 없어요. Terraform 도 연습용이라 S3 · IAM 리소스 여섯 가지만 알고, module · data · 원격 backend 는 없어요.',
          },
          { anim: 'cloud-lifecycle' },
        ],
        check: {
          question:
            '마케팅팀이 경품 대행사에 당첨자 명단 (이름 · 전화) 을 주려고 버킷 정책에 Principal "*" 를 넣었다. 대행사는 내일까지만 받으면 된다. 가장 알맞은 것은?',
          choices: [
            '대행사가 받을 때까지 그대로 두고 내일 정책을 지운다',
            '공개 차단을 켜고 정책을 지운 뒤, 하루짜리 서명된 주소를 대행사에 준다',
            '버킷 이름을 아무도 모르게 길게 바꾼다',
            '명단을 GLACIER 로 옮겨 아무도 못 받게 한다',
          ],
          answer: 1,
          explain:
            'Principal "*" 는 인터넷의 모든 사람이에요. 이름을 숨겨도 공개는 공개예요. 먼저 닫고, 필요한 사람에게 필요한 동안만 받게 하는 것이 서명된 주소예요.',
        },
      },
      {
        id: 'consumer-rebalance',
        title: '컨슈머 그룹 리밸런스',
        blocks: [
          {
            video: 'consumer-rebalance',
            caption:
              '파티션이 3개면 네 번째 컨슈머는 자리가 날 때까지 놀아요. 누가 쫓겨나서 자리를 받아도, 같은 500건을 받고 똑같이 쫓겨나요.',
          },
          {
            p: '같은 그룹의 컨슈머들은 파티션을 나눠 맡아요. 누가 들어오거나 나가면 파티션을 다시 나눠요(**리밸런스**). 배포로 재시작할 때, 서버를 늘릴 때 생기는 정상적인 일이에요.',
          },
          {
            p: '문제는 **컨슈머가 살아 있는데 쫓겨날 때**예요. 컨슈머는 `max.poll.records` 만큼 가져와서 처리하고 다시 `poll()` 을 불러야 하는데, 그 사이가 `max.poll.interval.ms` 를 넘으면 그룹은 그 컨슈머가 멈췄다고 보고 내보내요. 다시 들어오면 또 리밸런스, 또 같은 배치, 또 초과. 이게 **리밸런스 폭주**예요. 커밋은 한 번도 못 해요.',
          },
          {
            code: `# 배치 하나에 걸리는 시간 = max.poll.records × 한 건 처리 시간
500건 × 1초 = 500초  >  max.poll.interval.ms 300초   → 매번 쫓겨남
100건 × 1초 = 100초  <  300초의 절반                  → 여유 있음`,
          },
          {
            list: [
              '먼저 줄일 것: max.poll.records (한 번에 가져오는 양)',
              'max.poll.interval.ms 를 크게 늘리면 폭주는 멈추지만 정말 죽은 컨슈머를 늦게 알아챔',
              'session.timeout.ms · heartbeat 는 프로세스가 살아 있는지(따로 도는 스레드), poll 간격과는 별개',
            ],
          },
          {
            table: [
              ['RangeAssignor · RoundRobin', '리밸런스마다 모든 파티션을 내려놓음 (전부 멈춤)'],
              ['CooperativeStickyAssignor', '주인이 바뀌는 파티션만 넘김 (나머지는 계속 읽음)'],
            ],
          },
          {
            code: `kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group point-settler --state
# STATE 가 계속 PreparingRebalance 이면 의심`,
          },
          { anim: 'consumer-rebalance' },
        ],
        check: {
          question: '한 건 처리에 2초, max.poll.records=300, max.poll.interval.ms=300000. 무슨 일이 생기나?',
          choices: [
            '아무 문제 없다',
            '배치가 600초라 300초를 넘어 계속 쫓겨난다',
            '파티션이 늘어난다',
            '메시지가 지워진다',
          ],
          answer: 1,
          explain: '300건 × 2초 = 600초 > 300초. poll 을 다시 부르기 전에 그룹에서 빠지고, 리밸런스가 반복돼요.',
        },
      },
      {
        id: 'schema-registry',
        title: '스키마 레지스트리와 호환성',
        blocks: [
          { video: 'schema-registry' },
          {
            p: 'Kafka 메시지를 JSON 으로 보내면 누가 필드 하나를 바꿔도 막을 곳이 없어요. **Avro** 로 보내면 메시지 앞에 **스키마 id** 만 붙고, 스키마 자체는 **Schema Registry** 에 있어요. 프로듀서는 보내기 전에 스키마를 등록하고, 레지스트리는 그 스키마가 이전 버전과 **호환되는지** 검사해서 안 되면 거절해요 (409).',
          },
          {
            code: `# 주제(subject) 이름은 보통 <토픽>-value
curl -s http://schema-registry:8081/subjects
curl -s http://schema-registry:8081/subjects/app-events-value/versions/latest
# 등록 전에 검사 (verbose=true 면 이유까지)
curl -s -X POST 'http://schema-registry:8081/compatibility/subjects/app-events-value/versions/latest?verbose=true' \\
  -H 'Content-Type: application/vnd.schemaregistry.v1+json' -d '{"schema": "…스키마 JSON 을 문자열로…"}'`,
          },
          {
            table: [
              ['BACKWARD (기본)', '새 스키마로 옛 데이터를 읽을 수 있다: 컨슈머를 먼저 올림'],
              ['FORWARD', '옛 스키마로 새 데이터를 읽을 수 있다: 프로듀서를 먼저 올림'],
              ['FULL', '둘 다: 어느 쪽을 먼저 올려도 됨'],
              ['…_TRANSITIVE', '바로 전 버전만이 아니라 모든 옛 버전과'],
            ],
          },
          {
            list: [
              '필드 추가: **"default" 를 같이** 두면 FULL 에서도 통과 (옛 데이터엔 기본값, 옛 컨슈머는 새 필드를 무시)',
              '기본값 없는 필드 추가: BACKWARD 위반 (READER_FIELD_MISSING_DEFAULT_VALUE)',
              '이름 바꾸기 = 지우고 새로 더하기, 타입 바꾸기 (string → int): 거절. int → long 처럼 넓히는 건 됨',
              '없어도 되는 값은 `["null", "string"]` 에 `"default": null`. Avro JSON 으로 보낼 때는 `{"string": "ios"}` 처럼 감싸요',
            ],
          },
          {
            code: `echo '{"user_id": 7, "event": "open", "ts": 1771000000000, "device": {"string": "ios"}}' | \\
  kafka-avro-console-producer --bootstrap-server localhost:9092 --topic app-events \\
  --property schema.registry.url=http://schema-registry:8081 --property value.schema.file=app_event.avsc`,
          },
          { anim: 'schema-registry' },
        ],
        check: {
          question: '호환성이 FULL 인 주제에 "device" (string) 필드를 기본값 없이 더해 등록하면?',
          choices: [
            '등록된다',
            '409 로 거절된다: 새 스키마로 옛 데이터를 읽을 때 device 값이 없다',
            '옛 메시지가 지워진다',
            '토픽이 새로 만들어진다',
          ],
          answer: 1,
          explain: 'FULL 은 BACKWARD 도 포함해요. 옛 메시지엔 device 가 없어서 기본값이 있어야 읽을 수 있어요.',
        },
      },
      {
        id: 'dbt',
        title: 'dbt: SQL 모델을 쌓고 지키기',
        blocks: [
          { video: 'dbt' },
          {
            p: '리포트 SQL 이 여러 개가 서로를 읽기 시작하면 "무엇을 먼저 돌려야 하나", "이 표를 바꾸면 누가 깨지나" 를 사람이 기억해야 해요. **dbt** 는 SELECT 하나를 **모델** 하나로 두고, 모델끼리 `{{ ref(\'이름\') }}` 로 읽게 해요. 그러면 dbt 가 순서를 알고, 테스트를 돌리고, 리니지 (누가 누구를 읽나) 를 그려 줘요.',
          },
          {
            code: `models/staging/sources.yml        # 원천 표: source('app', 'trip_logs')
models/staging/stg_trips.sql      # select … from {{ source('app', 'trip_logs') }}
models/marts/fct_daily_distance.sql
  select trip_date, sum(dist_m) as total_dist_m
  from {{ ref('stg_trips') }} group by trip_date
models/schema.yml                 # 열 테스트 · exposures (대시보드)`,
          },
          {
            table: [
              ['dbt run', '모델을 ref 순서대로 만들어요 (staging 은 뷰, marts 는 표처럼 폴더별 설정)'],
              ['dbt test', 'not_null · unique · accepted_values · relationships: 틀린 줄을 세는 SQL, 0 이면 PASS'],
              ['dbt build', 'run 과 test 를 같이, 실패하면 그 아래는 SKIP'],
              ['dbt ls -s x+', 'x 아래로 이어진 모든 것 (+x 는 위로). source:app.t+ 는 원천에서부터'],
              ['dbt docs generate', 'manifest.json 과 리니지 그림 (target/lineage.mmd)'],
            ],
          },
          {
            list: [
              '표 이름을 직접 쓰지 말고 ref() · source(): 그래야 순서와 리니지가 이어져요',
              '**exposure** 는 모델을 읽는 대시보드 · 리포트예요. 적어 두면 ls 로 "어느 대시보드가 깨지나" 까지 나와요',
              '원천이 바뀌면 staging 한 곳에서 흡수해요 (`distance_m as dist_m`). 마트 열 이름은 대시보드와의 약속이에요',
            ],
          },
          {
            p: '**증분 모델 (incremental).** 큰 표를 매일 처음부터 만들 수 없을 때, 새로 온 줄만 더해요. 처음 한 번 (또는 `--full-refresh`) 은 전부, 그다음부터는 `is_incremental()` 안의 조건이 붙어요. `{{ this }}` 는 이미 만들어진 그 표예요.',
          },
          {
            code: `{{ config(materialized='incremental', unique_key='order_id') }}
select order_id, amount, ordered_at, loaded_at
from {{ source('app', 'orders') }}
{% if is_incremental() %}
where loaded_at > (select max(loaded_at) from {{ this }})
{% endif %}`,
          },
          {
            warn: '무엇을 "새로 온 줄" 로 보느냐가 전부예요. **일어난 시각** (ordered_at) 으로 자르면 늦게 도착한 옛 주문을 영영 놓쳐요. **들어온 시각** (loaded_at) 으로 잘라요. 그리고 `unique_key` 가 없으면 고쳐서 다시 온 줄이 두 줄이 돼요. 틀린 채로 쌓였으면 고친 뒤 `dbt run -s 모델 --full-refresh` 한 번.',
          },
          { anim: 'dbt-lineage' },
        ],
        check: {
          question: 'stg_trips 가 실패했다. 거리 열을 쓰지 않는 fct_station_trips 는 어떻게 되나?',
          choices: [
            '상관없이 새로 만들어진다',
            'stg_trips 를 읽으므로 SKIP 되어 옛 데이터에 머문다',
            '자동으로 원천 표를 직접 읽는다',
            '지워진다',
          ],
          answer: 1,
          explain: 'dbt 는 실패한 모델 아래를 모두 건너뛰어요. 쓰는 열과 상관없이 ref 로 이어져 있으면 영향을 받아요.',
        },
      },
      {
        id: 'cdc',
        title: 'CDC: DB 변경을 Kafka 로',
        blocks: [
          { video: 'cdc', caption: '표를 통째로 옮기지 않고 바뀐 줄만 흘려보내는 법이에요.' },
          {
            p: '매일 밤 표를 통째로 덤프하는 배치는 느리고, 하루 동안 무슨 일이 있었는지 (누가 등급을 바꿨다 되돌렸는지, 언제 탈퇴했는지) 를 잃어요. **CDC** (Change Data Capture) 는 DB 의 변경 기록 (PostgreSQL 은 WAL) 을 읽어 **바뀐 줄 하나하나를 이벤트로** 보내요. 대표 도구가 Kafka Connect 위의 **Debezium** 이에요.',
          },
          {
            code: `curl -s -X POST http://connect:8083/connectors -H 'Content-Type: application/json' -d '{
  "name": "members-cdc",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "db-01", "database.port": "5432", "database.dbname": "postgres",
    "database.user": "debezium", "database.password": "…",
    "topic.prefix": "dtv",
    "table.include.list": "public.members",
    "column.exclude.list": "public.members.email"
  }}'
# 토픽: dtv.public.members (접두사.스키마.표)`,
          },
          {
            table: [
              ['r', '처음 스냅샷 (지금 있는 줄)'],
              ['c', 'INSERT: before null, after 새 줄'],
              ['u', 'UPDATE: before 옛 줄 (REPLICA IDENTITY FULL 일 때만), after 새 줄'],
              ['d', 'DELETE: before 지운 줄 (기본은 키만), after null'],
            ],
          },
          {
            list: [
              '`ALTER TABLE members REPLICA IDENTITY FULL`: 안 하면 UPDATE 의 before 가 null 이라 "무엇에서 바뀌었나" 를 몰라요',
              '`column.exclude.list`: 이메일 같은 개인정보 열은 아예 내보내지 않아요',
              'timestamp 는 마이크로초 숫자, numeric 은 기본이 base64 바이트 (`decimal.handling.mode=string` 이면 글자)',
              '커넥터를 멈춰도 (pause) 변경은 DB 쪽 슬롯에 쌓였다가 다시 켜면 이어서 와요. 대신 오래 멈추면 DB 디스크가 차요',
            ],
          },
          { anim: 'cdc-flow' },
        ],
        check: {
          question: '기본 설정의 Debezium 에서 UPDATE 이벤트의 before 가 null 이다. 왜?',
          choices: [
            '커넥터가 고장났다',
            '표의 REPLICA IDENTITY 가 기본이라 WAL 에 옛 값이 없다',
            'Kafka 가 값을 지웠다',
            '스냅샷이 아직 안 끝났다',
          ],
          answer: 1,
          explain: 'REPLICA IDENTITY DEFAULT 는 키만 남겨요. FULL 로 바꾸면 옛 줄 전체가 before 에 들어와요.',
        },
      },
      {
        id: 'iceberg',
        title: 'Iceberg: 스냅샷 · 타임 트래블 · 되돌리기',
        blocks: [
          { video: 'iceberg', caption: '스냅샷이 쌓이는 모습과, 잘못 넣은 데이터를 되돌리는 법이에요.' },
          {
            p: '**Iceberg** 표는 파일을 고치지 않아요. 쓰기 (INSERT · DELETE) 를 할 때마다 새 파일을 쓰고, "지금 표는 이 파일들" 이라는 목록 (**스냅샷**) 을 하나 더 만들어 한 번에 바꿔요. 옛 스냅샷과 그 파일이 남아 있으니 예전 표를 그대로 읽을 수 있고 (**타임 트래블**), 잘못 쓴 커밋 앞으로 **되돌릴** 수도 있어요.',
          },
          {
            code: `trino --catalog iceberg --schema lake
SELECT committed_at, snapshot_id, operation, summary FROM "store_sales$snapshots";
SELECT count(*) FROM store_sales FOR VERSION AS OF 3051729675574597004;
SELECT count(*) FROM store_sales FOR TIMESTAMP AS OF TIMESTAMP '2026-03-06 03:00:00 Asia/Seoul';
CALL iceberg.system.rollback_to_snapshot('lake', 'store_sales', 3051729675574597004);`,
          },
          {
            table: [
              ['"t$snapshots"', '커밋 목록: 시각 · id · 부모 · append/delete/replace · 몇 줄 더했나'],
              ['"t$history"', '언제 어느 스냅샷이 현재가 됐나 (되돌리기도 남음, is_current_ancestor)'],
              ['"t$files"', '현재 스냅샷의 데이터 파일 (작은 파일이 많은지)'],
              ['ADD · RENAME COLUMN', '열마다 id 가 있어서 파일을 다시 쓰지 않아요 (옛 파일의 새 열은 NULL)'],
              ['EXECUTE optimize', '작은 파일을 합친 새 스냅샷 (replace)'],
              ['EXECUTE expire_snapshots', '오래된 스냅샷과 그 파일을 지움: 그 뒤로는 거기로 못 돌아가요'],
            ],
          },
          {
            list: [
              '되돌리기는 "현재" 표시를 옮길 뿐이라, 잘못된 커밋 **뒤에** 들어온 정상 데이터도 같이 빠져요. 옛 스냅샷에서 그 부분만 다시 넣어요',
              '셸에서 `--execute` 로 쓸 때 `"t$snapshots"` 의 `$` 는 작은따옴표로 감싸야 셸이 안 건드려요',
              '재시도해도 안전하게 하려면 적재를 append 가 아니라 "그 날짜 덮어쓰기" 로 만들어요',
            ],
          },
          { anim: 'iceberg-snapshots' },
        ],
        check: {
          question: 'rollback_to_snapshot 으로 3시 커밋 앞으로 되돌렸다. 6시에 들어온 정상 데이터는?',
          choices: [
            '그대로 남는다',
            '표의 현재 줄기에서 빠진다 (옛 스냅샷에는 있다)',
            '영원히 지워진다',
            '자동으로 다시 들어간다',
          ],
          answer: 1,
          explain:
            '되돌리기는 현재 표시만 옮겨요. 6시 커밋의 파일은 남아 있으니 FOR VERSION AS OF 로 읽어 다시 넣을 수 있어요 (expire 전까지).',
        },
      },
      {
        id: 'lakehouse',
        title: '레이크하우스: 파일 위의 테이블',
        blocks: [
          { video: 'lakehouse' },
          {
            p: '레이크(폴더 + Parquet)는 싸고 크지만, 파일을 덮어쓰는 도중에 누가 읽으면 반쯤 바뀐 데이터를 봐요. 열을 하나 더하거나 잘못 쓴 데이터를 되돌리기도 어려워요.',
          },
          {
            p: '**Iceberg · Delta Lake** 같은 테이블 포맷은 파일 옆에 "지금 이 테이블은 어떤 파일들인가" 를 적은 목록(메타데이터)을 둬요. 새 파일을 다 쓴 뒤 목록만 한 번에 바꿔서, 읽는 쪽은 항상 바뀌기 전이나 후 하나만 봐요.',
          },
          {
            table: [
              ['원자적 쓰기', '다 쓰고 나서 목록을 한 번에 교체'],
              ['타임 트래블', '어제 목록으로 어제 테이블을 그대로 읽음 (사고 복구)'],
              ['스키마 변경', '열 추가 · 이름 바꾸기를 파일을 다시 쓰지 않고'],
              ['MERGE · DELETE', '바뀐 줄만 고치기 (개인정보 삭제 요청 등)'],
            ],
          },
          {
            tip: '작은 팀은 "날짜 폴더 + Parquet + 파티션 덮어쓰기" 로 충분할 때가 많아요. 동시에 쓰는 작업이 많아지거나 줄 단위 수정이 필요해질 때 테이블 포맷을 들여요.',
          },
          { anim: 'lakehouse' },
        ],
        check: {
          question: '테이블 포맷(Iceberg · Delta)이 "읽는 도중 반쯤 바뀐 데이터" 를 막는 방법은?',
          choices: [
            '파일을 잠가서 아무도 못 읽게',
            '새 파일을 다 쓴 뒤 파일 목록(메타데이터)을 한 번에 바꿔서',
            'CSV 로만 저장해서',
            '하루에 한 번만 써서',
          ],
          answer: 1,
          explain:
            '읽는 쪽은 목록을 보고 파일을 고르니, 목록이 바뀌기 전이면 예전 파일들을, 후면 새 파일들을 통째로 봐요.',
        },
      },
      {
        id: 'dw-modeling',
        title: '데이터 모델링: 스타 스키마 · SCD · 메달리온',
        blocks: [
          { video: 'dw-modeling' },
          {
            p: '서비스 DB 는 **쓰기**에 맞춰 나눠요 (정규화: 한 사실은 한 곳에만). 분석용 DW 는 **읽기**에 맞춰 모양을 다시 잡아요. 가장 흔한 모양이 가운데 **사실 테이블**, 둘레에 **차원 테이블**이 붙는 **스타 스키마**예요.',
          },
          {
            table: [
              ['사실 (fact)', '일어난 일. 키와 더할 수 있는 숫자 (수량 · 금액). 줄이 많음'],
              ['차원 (dimension)', '누가 · 무엇을 · 언제 · 어디서. 이름 · 분류 · 지역 같은 설명. 줄이 적음'],
              ['grain (단위)', '사실 한 줄이 뜻하는 것. "주문 한 건" 인지 "주문의 상품 한 줄" 인지 먼저 정함'],
              ['date_key', '20260310 같은 날짜 키. dim_date 에 요일 · 공휴일 · 분기를 미리 적어 둠'],
            ],
          },
          {
            code: `SELECT p.category, c.city, sum(f.amount) AS revenue
FROM 'fact_sales.csv' f
JOIN 'dim_product.csv'  p USING (product_id)
JOIN 'dim_customer.csv' c USING (customer_id)
GROUP BY ALL;`,
          },
          {
            p: '차원 값은 바뀌어요 (회원 등급, 상품 분류). 어떻게 반영할지가 **SCD** (천천히 바뀌는 차원) 형식이에요. **1형**은 덮어써요: 간단하지만 지난 보고서를 다시 뽑으면 숫자가 바뀌어요. **2형**은 예전 줄을 닫고 (valid_to · is_current) 새 줄을 더해요: 주문한 날의 등급으로 셀 수 있어요.',
          },
          {
            code: `-- 주문 당시 등급으로 조인 (point-in-time)
SELECT d.grade, sum(o.amount)
FROM orders o JOIN dim_member d
  ON o.member_id = d.member_id
 AND CAST(o.ordered_at AS DATE) BETWEEN d.valid_from AND d.valid_to
GROUP BY d.grade;`,
          },
          {
            p: '레이크하우스에서는 층을 셋으로 나누는 **메달리온** 구조를 많이 써요. **브론즈**는 받은 그대로 (다시 돌릴 원본), **실버**는 정리 · 중복 제거 · 타입 맞춤, **골드**는 스타 스키마 · 마트처럼 분석에 바로 쓰는 모양이에요.',
          },
          {
            tip: '2형 차원과 조인할 때는 기간 조건을 꼭 붙여요. 빠뜨리면 회원마다 줄이 여러 개라 매출이 두 번, 세 번 세져요.',
          },
          { anim: 'dw-star' },
        ],
        check: {
          question: '회원 등급 차원을 매일 덮어쓴다 (1형). 생기는 문제는?',
          choices: [
            '조인이 느려진다',
            '등급이 바뀐 회원의 지난 주문도 오늘 등급으로 세져서 지난 보고서 숫자가 바뀐다',
            '새 회원이 빠진다',
            '사실 테이블이 커진다',
          ],
          answer: 1,
          explain:
            '예전 등급이 남아 있지 않으니 "그때 등급" 을 알 수 없어요. 이력이 필요한 속성은 2형으로 줄을 닫고 새로 더해요.',
        },
      },
    ],
  },
  {
    id: 'events',
    title: '이벤트 · 메시징',
    subtitle: '시니어부터: 서비스끼리 말 걸기',
    skill: 'work',
    chapters: [
      {
        id: 'event-outbox',
        title: '이중 쓰기와 Outbox 패턴',
        blocks: [
          {
            video: 'event-outbox',
            caption: '업무 "Engram 이벤트가 사라졌다 — Outbox 패턴 (Python)" 에서 편지함을 직접 넣어 봐요.',
          },
          {
            p: '저장하고(DB) 알리는(Kafka) 일을 따로 하면 **이중 쓰기(dual write)** 문제가 생겨요. 저장한 뒤 알리기 전에 죽으면 "DB 엔 있는데 아무도 모르는" 데이터가 남아요.',
          },
          {
            code: `with transaction() as tx:
    tx.insert('conversations', conv)
publish(TOPIC, event)          # 여기서 Kafka 가 죽으면? 이벤트는 영영 사라진다`,
          },
          {
            p: '**Outbox 패턴**: 보낼 이벤트를 같은 DB 의 `outbox` 테이블에, **같은 트랜잭션**으로 남겨요. 실제 발행은 따로 도는 **릴레이**가 outbox 를 읽어서 보내고 "보냄" 표시를 해요.',
          },
          {
            code: `with transaction() as tx:
    tx.insert('conversations', conv)
    tx.insert('outbox', {'id': conv['id'], 'event': ..., 'sent': False})
# 둘 다 남거나, 둘 다 안 남는다. 발행은 relay.py 가.`,
          },
          {
            table: [
              ['저장 후 바로 발행', '발행 실패 시 이벤트 유실'],
              ['발행 후 저장', '저장 실패 시 없는 데이터의 이벤트'],
              ['Outbox + 릴레이', '유실 없음, 대신 중복 가능 (적어도 한 번)'],
            ],
          },
          {
            tip: '릴레이는 "보낸 뒤 표시하기 전" 에 죽으면 같은 이벤트를 또 보내요. 그래서 받는 쪽(컨슈머)은 **이벤트 id 로 중복을 걸러야** 해요 (멱등성).',
          },
          {
            warn: '이미 빠진 데이터는 패턴을 바꿔도 돌아오지 않아요. DB 와 발행 기록을 맞춰 보고(대사), 빠진 것을 outbox 에 다시 넣어요(백필).',
          },
          { anim: 'event-outbox' },
        ],
        check: {
          question: 'Outbox 패턴에서 이벤트가 사라지지 않는 이유는?',
          choices: [
            'Kafka 가 절대 죽지 않아서',
            '데이터와 이벤트를 같은 트랜잭션으로 DB 에 남기고, 발행은 나중에 다시 시도할 수 있어서',
            '이벤트를 먼저 보내서',
            '재시도를 무한히 해서',
          ],
          answer: 1,
          explain: '같은 트랜잭션이라 둘 다 남거나 둘 다 안 남아요. outbox 에 남은 건 릴레이가 언젠가 반드시 보내요.',
        },
      },
      {
        id: 'event-consumer-lag',
        title: 'Consumer Lag: 컨슈머가 밀릴 때',
        blocks: [
          { video: 'event-consumer-lag' },
          {
            p: '**Consumer Lag** = 토픽 끝(LOG-END-OFFSET) − 컨슈머가 처리한 곳(CURRENT-OFFSET). 들어오는 속도를 처리 속도가 못 따라가면 계속 커져요.',
          },
          {
            code: `python3 lag.py
GROUP              PARTITION  CURRENT-OFFSET  LOG-END-OFFSET     LAG
engram-classifier          2              20             320     300   # 여기만 멈춤`,
          },
          {
            table: [
              ['한 파티션만 멈춤', '그 파티션의 메시지 하나에서 컨슈머가 죽는다 (독 메시지)'],
              ['모든 파티션이 천천히 늘어남', '컨슈머 수 · 처리 속도가 부족하다'],
              ['컨슈머 > 파티션', '남는 컨슈머는 논다: 파티션 하나는 그룹 안에서 컨슈머 하나만 읽는다'],
            ],
          },
          {
            p: '**독 메시지(poison message)**: 처리할 수 없는 메시지 하나에서 컨슈머가 죽고, 재시작하면 또 같은 메시지에서 죽어요. 잡아서 **DLQ(dead letter queue)** 로 격리하고 넘어가요.',
          },
          {
            tip: '배치를 처리하다 죽으면 커밋 전 메시지를 다시 받아요. 처리는 **멱등**하게: 이미 처리한 id 면 건너뛰어요.',
          },
          { warn: 'DLQ 는 버리는 곳이 아니에요. 쌓인 메시지는 원인을 고친 뒤 사람이 확인하고 다시 넣어요.' },
          { anim: 'event-consumer-lag' },
        ],
        check: {
          question: '파티션 4개 토픽에서 컨슈머를 8개로 늘리면?',
          choices: [
            '두 배 빨라진다',
            '4개만 일하고 4개는 논다',
            '파티션이 자동으로 8개가 된다',
            '메시지가 두 번씩 처리된다',
          ],
          answer: 1,
          explain: '그룹 안에서 파티션 하나는 컨슈머 하나만 읽어요. 더 빠르게 하려면 파티션부터 늘려야 해요.',
        },
      },
    ],
  },
  {
    id: 'ai',
    title: 'AI 서비스 개발',
    subtitle: '시니어부터: LLM 을 서비스로 만들기',
    skill: 'work',
    chapters: [
      {
        id: 'agent-graph',
        title: '에이전트를 그래프로: LangGraph',
        blocks: [
          { video: 'agent-graph' },
          {
            p: '**에이전트**는 LLM 이 상황을 보고 다음 할 일(답하기, 도구 쓰기, 사람에게 넘기기)을 고르는 프로그램이에요. **LangGraph** 는 이걸 **상태 그래프**로 짜요: 노드는 상태를 바꾸는 함수, 엣지는 다음에 갈 곳, `END` 에 닿으면 끝.',
          },
          {
            code: `g.add_node('classify', classify)
g.add_conditional_edges('classify', route)   # 상태를 보고 다음 노드를 고른다
g.add_edge('do_refund', END)                 # 돈이 나간 뒤엔 반드시 끝
app = g.compile()
app.invoke({'text': '환불해 주세요', 'amount': 12000})`,
          },
          {
            table: [
              ['노드 (node)', '상태를 받아 바꿀 값을 돌려주는 함수'],
              ['조건부 엣지', '상태를 보고 다음 노드 이름을 고르는 함수'],
              ['END', '여기 닿으면 끝. 끝이 없는 길은 무한 루프'],
              ['recursion_limit', '안전장치: 이 단계를 넘으면 GraphRecursionError'],
            ],
          },
          {
            warn: '돈이 나가거나 메일을 보내는 노드(부작용)가 루프 안에 있으면, 멈추기 전까지 계속 반복돼요. 부작용 노드 뒤에는 끝이나 멈출 조건을 둬요.',
          },
          {
            tip: '되돌리기 어려운 결정(큰 환불, 계정 삭제)은 에이전트가 하지 말고 사람에게 넘겨요. 이걸 **human-in-the-loop** 라고 해요.',
          },
          { anim: 'agent-graph' },
        ],
        check: {
          question: '상담 에이전트가 같은 주문을 여러 번 환불했다. 가장 먼저 의심할 것은?',
          choices: [
            'LLM 이 환불을 너무 좋아해서',
            '환불 노드 뒤에 END 가 없어 그래프가 다시 돌아서',
            '결제사가 느려서',
            'recursion_limit 이 너무 작아서',
          ],
          answer: 1,
          explain: '부작용 노드 뒤에 끝이 없으면 recursion_limit 에 닿을 때까지 계속 반복돼요.',
        },
      },
    ],
  },
  {
    id: 'lead',
    title: '리드와 CTO 의 일',
    subtitle: '리드부터: 팀이 일하게, 회사가 고르게',
    skill: 'work',
    chapters: [
      {
        id: 'lead-planning',
        title: '용량으로 계획하고, 숫자로 협상하기',
        blocks: [
          { video: 'lead-planning' },
          {
            p: '팀이 한 스프린트에 할 수 있는 양(**용량**)은 정해져 있어요. 계획은 우선순위대로 용량 안에 담는 일이고, 새 요청은 **무엇을 빼고 넣을지**의 문제예요.',
          },
          {
            code: `python3 plan.py backlog.csv                       # 요청 전
python3 plan.py backlog.csv requests/planning.csv # 요청 후 → 무엇이 "미룸" 으로 바뀌나`,
          },
          {
            table: [
              ['P0', '꼭 해야 하는 일. 이것만으로 넘치면 계획이 아니라 경고'],
              ['P1', '이번에 하고 싶은 일'],
              ['P2', '여유가 있으면'],
            ],
          },
          {
            tip: '"안 돼요" 대신 "이걸 넣으면 B-105 가 빠져요. 어느 쪽을 고를까요?" 처럼 숫자와 선택지를 줘요. 결정은 상대와 같이 해요.',
          },
          { warn: '야근으로 용량을 늘리는 건 한 번뿐이에요. 다음 스프린트의 용량을 미리 당겨 쓰는 거예요.' },
          { anim: 'lead-planning' },
        ],
        check: {
          question: '마감 2주 전 기획팀이 P0 두 개를 추가해 달라고 한다. 리드의 첫 회신으로 가장 좋은 것은?',
          choices: [
            '팀이 야근해서 다 하겠다고 한다',
            '무조건 안 된다고 한다',
            '용량과 함께, 넣으면 어떤 항목이 빠지는지 보여 주고 선택지를 준다',
            '말없이 다른 일을 빼고 넣는다',
          ],
          answer: 2,
          explain: '영향을 숫자로 보여 주고 선택하게 하면, 신뢰를 잃지 않고 범위를 지킬 수 있어요.',
        },
      },
      {
        id: 'incident-command',
        title: '장애 지휘: 고치지 말고 정리하기',
        blocks: [
          { video: 'incident-command' },
          {
            p: '큰 장애에서 모두가 각자 고치면 같은 서버를 세 명이 재시작하고, 아무도 원인을 안 봐요. **지휘자(incident commander)** 는 직접 고치지 않고 흐름을 잡아요.',
          },
          {
            list: [
              '**역할 나누기**: 원인 조사 · 복구 · 소통, 각각 **한 사람**씩. 온콜표를 봐요',
              '**하지 말 일 정하기**: "각자 재시작 중지" 처럼 분명하게',
              '**한 채널에서 공유**: 상황 · 영향 · 추정 원인',
              '**다음 업데이트 시각 약속**: "10:30 에 다시 공유"',
            ],
            ordered: true,
          },
          {
            tip: '경보를 먼저 읽어요. "API 가 느리다" 는 증상이고, "DB 커넥션 풀 고갈 · 락" 이 원인에 가까워요. 재시작은 원인이 풀린 뒤에 한 번만.',
          },
          { warn: '지휘자가 직접 터미널을 잡으면, 그동안 팀은 누가 무엇을 하는지 몰라요.' },
          { anim: 'incident-command' },
        ],
        check: {
          question: '장애 중 세 명이 각자 서버를 재시작하고 있다. 지휘자가 가장 먼저 할 일은?',
          choices: [
            '나도 재시작을 눌러 본다',
            '재시작을 멈추게 하고, 원인 조사 · 복구 · 소통을 한 사람씩 맡긴다',
            '장애가 끝날 때까지 기다린다',
            '가장 빠른 사람에게 다 맡긴다',
          ],
          answer: 1,
          explain: '같은 일을 여러 명이 동시에 하지 않게, 역할과 하지 말 일을 먼저 정해요.',
        },
      },
      {
        id: 'lead-one-on-one',
        title: '1:1: 숫자로 알아채고, 말로 확인하기',
        blocks: [
          { video: 'lead-one-on-one' },
          {
            p: '팀원은 힘들어도 먼저 말하지 않아요. 리드는 **신호**(연속된 야근, 쌓이는 온콜 호출, 줄어든 말수)로 먼저 알아채고 **1:1** 을 잡아요.',
          },
          {
            table: [
              ['한 주 튀는 야근', '마감 주간일 수 있어요. 지켜보기'],
              ['2주 이상 연속 야근', '1:1 먼저'],
              ['온콜 호출이 한 사람에게 몰림', '순번 다시 짜기'],
            ],
          },
          {
            list: [
              '**확인한 것**: 숫자는 평가가 아니라 대화를 시작할 이유',
              '**열린 질문**: "요즘 어때요?", "제가 덜어 줄 수 있는 게 있을까요?"',
              '**조정**: 리드가 바로 바꿀 수 있는 것 (일정 · 온콜 · 업무 배분)',
            ],
          },
          { warn: '신호가 없는 사람을 "위험" 으로 부르면 불안만 커져요. 대상은 신호가 있는 사람만.' },
          { anim: 'lead-one-on-one' },
        ],
        check: {
          question: '한 팀원이 최근 2주 연속 주 15시간씩 야근했다. 리드가 먼저 할 일은?',
          choices: [
            '성실하다고 칭찬한다',
            '1:1 을 잡아 열린 질문으로 듣고, 일정이나 업무를 조정한다',
            '평가에 반영한다',
            '본인이 말할 때까지 기다린다',
          ],
          answer: 1,
          explain: '숫자로 알아채고, 말로 확인하고, 리드가 바꿀 수 있는 것을 바꿔요.',
        },
      },
      {
        id: 'lead-hiring',
        title: '채용: 채점 경우와 면접 질문',
        blocks: [
          { video: 'lead-hiring' },
          {
            p: '코딩 테스트는 **채점 경우**만큼만 사람을 가려요. 보통 경우 하나로는 모두 만점이에요. 실제 장애가 나는 곳, 즉 **경계** (빈 입력, 마지막 하나, 딱 같은 값) 를 경우로 넣어야 차이가 보여요.',
          },
          {
            table: [
              ['보통', '누구나 통과: 가르지 못함'],
              ['빈 입력 · 더 없음', 'min([]) 같은 데서 터지는지'],
              ['딱 같은 값', '> 와 >= 를 헷갈렸는지'],
            ],
          },
          {
            list: [
              '결과에는 **근거**를: 누가 어떤 경우에서 어떻게 틀렸나',
              '면접 질문은 테스트에서 갈린 것을 더 깊이: "어떤 입력에서 깨질지 어떻게 찾나요?"',
              '직무와 상관없는 것은 묻지 않아요. 채용절차법 제4조의3: 용모 · 키 · 체중, 출신 지역 · 혼인 여부 · 재산, 가족의 학력 · 직업 · 재산',
            ],
          },
          { anim: 'lead-hiring' },
        ],
        check: {
          question: '네 명이 모두 코딩 테스트 만점이다. 리드가 먼저 할 일은?',
          choices: [
            '넷 다 면접을 본다',
            '채점 경우가 경계를 다루는지 보고, 경우를 더해 다시 채점한다',
            '학교 순으로 자른다',
            '제출 시간 순으로 자른다',
          ],
          answer: 1,
          explain: '경우가 약하면 만점은 아무 뜻이 없어요. 경계 경우가 실제 실력 차이를 보여 줘요.',
        },
      },
      {
        id: 'lead-postmortem',
        title: '장애 회고: 비난 없이, 숫자와 시스템으로',
        blocks: [
          { video: 'lead-postmortem' },
          {
            p: '장애 회고 (포스트모템) 의 목적은 **같은 일이 다시 안 일어나게** 하는 거예요. 사람을 탓하면 다음 사고는 숨겨지고, 같은 구멍은 그대로 남아요. 그래서 **비난 없는 회고** (blameless) 는 "누가" 대신 "무엇이 막지 못했나" 를 물어요.',
          },
          {
            table: [
              ['영향', '언제부터 언제까지 · 몇 분 · 실패한 요청 수 (기록에서 센 숫자)'],
              ['타임라인', '시각과 일어난 일, 판단 없이'],
              ['원인', '실수를 막지 못한 시스템: 리뷰 규칙 · 검증 단계 · 되돌리기 수단'],
              ['잘한 것', '빨리 알아챈 것, 바로 연결한 것'],
              ['액션 아이템', '할 일 · 담당 · 기한. 담당 없는 할 일은 아무도 안 해요'],
            ],
          },
          { warn: '"실수 · 부주의 · 권한 회수" 가 들어간 회고는 다음 회고를 막아요.' },
          { anim: 'lead-postmortem' },
        ],
        check: {
          question: '설정 실수로 장애가 났다. 회고의 원인 칸에 쓸 것은?',
          choices: [
            '실수한 사람의 이름',
            '그 실수가 리뷰 · 검증 없이 운영까지 간 이유',
            '"다음부터 조심하기"',
            '쓰지 않는다',
          ],
          answer: 1,
          explain: '사람은 언제든 실수해요. 실수가 운영까지 가지 못하게 막는 장치가 없었던 것이 원인이에요.',
        },
      },
      {
        id: 'lead-okr',
        title: '분기 OKR: 할 일 말고 결과',
        blocks: [
          { video: 'lead-okr' },
          {
            p: 'OKR 은 **Objective** (가고 싶은 방향, 숫자 없이 한 줄) 와 **Key Results** (거기 갔는지 알 수 있는 숫자 2 ~ 5개) 예요. 팀 OKR 은 회사 Objective 에 이어져야 해요.',
          },
          {
            table: [
              ['Objective', '출근길에 믿고 보는 버스 정보 (숫자 없음)'],
              ['Key Result', 'p95 응답 시간 1150ms → 600ms (기준선 → 목표)'],
              ['이니셔티브', '캐시 서버 도입, Kafka 올리기 (KR 을 움직이는 할 일)'],
            ],
          },
          {
            p: '기준선은 **지금 모습** 이에요. 분기 평균을 쓰면 나빠지는 추세가 가려져서, 최근 몇 주의 평균을 써요.',
          },
          { warn: '"도입 · 올리기 · 만들기" 는 KR 이 아니라 할 일이에요. 다 해도 결과가 그대로면 실패예요.' },
          { anim: 'lead-okr' },
        ],
        check: {
          question: '다음 중 Key Result 로 알맞은 것은?',
          choices: ['Kafka 3.7 로 올리기', '버스 데이터 지연 10.5분 → 3분', '데이터를 더 빠르게', '대시보드 만들기'],
          answer: 1,
          explain: 'KR 은 기준선과 목표가 있는 결과예요. 나머지는 할 일이거나 잴 수 없어요.',
        },
      },
      {
        id: 'lead-appraisal',
        title: '팀원 평가: 느낌 말고 기록으로',
        blocks: [
          { video: 'lead-appraisal' },
          {
            p: '평가는 평가받는 사람이 읽고 **"맞아요"** 할 수 있어야 해요. 그래서 잘한 것 · 아쉬운 것마다 업무 기록 (티켓 · PR · 리뷰) 을 근거로 붙여요.',
          },
          {
            table: [
              ['최근 편향', '지난주 일만 기억나요. 분기 첫 달 기록부터 봐요'],
              ['성격 평가', '"태도 · 열정" 은 근거가 아니에요. 한 일과 바꿀 행동을 써요'],
              ['회고와 평가 섞기', '시스템 원인으로 정리한 장애를 사람 평가에 쓰면 다음 사고는 숨겨져요'],
              ['등급', '근거를 따라가요. 늦은 일 한 건은 미달의 이유가 아니에요'],
            ],
          },
          { anim: 'lead-appraisal' },
        ],
        check: {
          question: '분기 평가에서 "아쉬운 것" 으로 쓰기 알맞은 것은?',
          choices: [
            '태도가 아쉽다',
            'W-07 이 기한보다 6일 늦었고, 막혔을 때 일찍 말하지 않았다',
            '지난주 장애를 냈다 (회고에서 시스템 원인으로 정리됨)',
            '열정이 부족해 보인다',
          ],
          answer: 1,
          explain: '기록으로 확인되는 사실과, 다음에 바꿀 수 있는 행동이어야 해요.',
        },
      },
      {
        id: 'lead-onboarding-plan',
        title: '신입 온보딩: 첫 달을 설계하기',
        blocks: [
          { video: 'lead-onboarding-plan' },
          {
            p: '신입의 첫 달 목표는 **실력 증명이 아니라 적응** 이에요. 개발 환경을 세우고, 작은 PR 이 리뷰를 거쳐 머지되는 한 바퀴를 첫 주 안에 겪게 해요.',
          },
          {
            table: [
              ['멘토', '물어볼 사람 한 명. 최근에 같은 자리에 있던 사람이 좋아요'],
              ['첫날', '계정 · 보안 서약 · 개발 환경'],
              ['첫 주', '위험 낮고 작은 일 (오타 · 테스트 · 문구). 운영 쓰기 없음'],
              ['30일', '조금 큰 일 하나와 리드와의 1:1'],
              ['권한', '필요할 때 필요한 만큼 (최소 권한). 읽기부터'],
            ],
          },
          { warn: '"바로 실전" 으로 위험한 일을 첫 주에 주면, 실패는 신입이 아니라 계획의 실패예요.' },
          { anim: 'lead-onboarding-plan' },
        ],
        check: {
          question: '신입 첫 주에 줄 일로 가장 알맞은 것은?',
          choices: [
            '결제 모듈 리팩터링',
            '운영 DB 정리 스크립트',
            '단위 테스트 하나 추가하는 작은 PR',
            '아무 일도 주지 않는다',
          ],
          answer: 2,
          explain: '위험이 낮고 금방 머지되는 일이 첫 리뷰와 배포 흐름을 익히기에 좋아요.',
        },
      },
      {
        id: 'lead-metrics',
        title: '팀을 숫자로 보기: 배포 지표 네 가지',
        blocks: [
          { video: 'lead-metrics' },
          {
            table: [
              ['배포 빈도', '주에 몇 번 운영에 내보내나 (자주 · 작게가 좋다)'],
              ['리드 타임', '첫 커밋부터 운영 배포까지 걸린 시간 (중앙값)'],
              ['변경 실패율', '배포 중 장애 · 롤백을 낸 비율'],
              ['복구 시간', '장애가 난 배포를 되돌리기까지 걸린 평균 시간'],
            ],
          },
          {
            p: '업계에서 DORA 지표라고 불러요. 앞의 둘은 **속도**, 뒤의 둘은 **안정성**. 둘 다 좋은 팀이 잘하는 팀이에요.',
          },
          {
            tip: '보고는 네 숫자를 나열하고 끝내지 말고, **가장 나쁜 하나**와 **다음 달 바꿀 한 가지**, 그리고 그걸 무엇으로 확인할지까지.',
          },
          {
            warn: '지표는 팀의 흐름을 재는 것이지 사람을 재는 게 아니에요. 개인별 커밋 수로 평가하기 시작하면 모두가 숫자만 맞춰요.',
          },
          { anim: 'lead-metrics' },
        ],
        check: {
          question: '배포는 주 3회로 잦은데, 네 번 중 한 번 장애가 난다. 다음 달 가장 먼저 할 일은?',
          choices: [
            '배포를 월 1회로 줄인다',
            '배포 전 자동 점검(테스트)을 넣고 변경 실패율로 확인한다',
            '장애 낸 사람을 찾는다',
            '복구 시간만 줄인다',
          ],
          answer: 1,
          explain: '배포를 줄이면 한 번에 더 크게 나가서 더 위험해져요. 작게 자주, 대신 미리 걸러요.',
        },
      },
      {
        id: 'lead-tech-debt',
        title: '기술 부채: 무엇을 먼저 갚나',
        blocks: [
          { video: 'lead-tech-debt' },
          {
            p: '기술 부채는 "지금은 빨랐지만 나중에 이자를 내는" 코드 · 절차예요. 이자는 **팀이 매달 잃는 시간**으로 재요.',
          },
          {
            code: '효율 = 매달 잃는 시간 ÷ 고치는 데 드는 날\n→ 효율 높은 순으로, 이번에 쓸 수 있는 날 안에서',
          },
          {
            p: '가장 크게 보이는 문제(전면 재작성)가 가장 먼저 할 일은 아니에요. 40일 들여 한 달에 30시간을 아끼는 것보다, 2일 들여 24시간을 아끼는 게 먼저예요.',
          },
          {
            tip: '스프린트마다 팀 시간의 일정 비율(예: 20%)을 부채 상환에 떼어 두면, 기능에 밀려 영영 못 갚는 일을 막아요.',
          },
          { anim: 'lead-tech-debt' },
        ],
        check: {
          question: 'A: 2일 들여 매달 20시간 절약, B: 30일 들여 매달 40시간 절약. 예산이 5일이면?',
          choices: ['B 를 시작한다', 'A 를 먼저 한다', '둘 다 미룬다', '둘 다 반씩 한다'],
          answer: 1,
          explain: 'A 는 하루당 10시간, B 는 1.3시간. 그리고 B 는 예산 안에 끝나지도 않아요.',
        },
      },
      {
        id: 'cto-adr',
        title: '결정을 기록하기: ADR',
        blocks: [
          { video: 'cto-adr' },
          {
            p: '**ADR(Architecture Decision Record)** 은 "무엇을, 왜 그렇게 정했나" 를 남기는 짧은 문서예요. 1년 뒤 새로 온 사람도 결정의 이유를 알 수 있어요.',
          },
          {
            list: [
              '**상황**: 왜 지금 정해야 하나',
              '**결정**',
              '**근거**: 숫자로',
              '**대가**: 포기하는 것 · 위험',
              '**재검토 조건**: 언제 다시 보나',
            ],
            ordered: true,
          },
          {
            code: `한 달 비용 = 고정비 + (요청 수 / 1000) × 1천 건당 비용
손익분기   = 고정비 차이 ÷ 1천 건당 비용 차이 × 1000`,
          },
          {
            tip: '"빌려 쓸까(buy), 직접 돌릴까(build)" 는 규모에 따라 답이 바뀌어요. 지금의 답과, 답이 바뀌는 지점(손익분기)을 같이 남겨요.',
          },
          { warn: '대가가 없는 결정은 없어요. 비어 있다면 아직 덜 생각한 거예요.' },
          { anim: 'cto-adr' },
        ],
        check: {
          question: '좋은 ADR 의 "재검토 조건" 은?',
          choices: [
            '"필요하면 다시 본다"',
            '"월 요청이 145만 건을 넘으면 다시 정한다" 처럼 숫자로 된 조건',
            '"CTO 가 바뀌면"',
            '재검토하지 않는다',
          ],
          answer: 1,
          explain: '언제 결정을 바꿀지 숫자로 남기면, 그때 다시 싸우지 않고 바로 움직일 수 있어요.',
        },
      },
      {
        id: 'cto-isms-audit',
        title: 'ISMS-P 심사: 증적으로 답하고, 결함은 조치로',
        blocks: [
          { video: 'cto-isms-audit' },
          {
            p: '**ISMS-P** 는 정보보호 · 개인정보보호 관리체계 인증이에요. 심사원은 인증 기준 (예: 2.5.6 접근권한 검토, 2.9.4 로그 및 접속기록 관리, 2.9.3 백업 및 복구관리, 2.12.2 재해 복구 시험 및 개선) 마다 **증적** (기록 · 문서) 을 보고 판단해요.',
          },
          {
            table: [
              [
                '접속기록 보관',
                '기본 1년. 정보주체 5만 명 이상 또는 고유식별 · 민감정보면 2년 (개인정보의 안전성 확보조치 기준 제8조)',
              ],
              ['접속기록 점검', '월 1회 이상'],
              ['권한 부여 · 변경 · 말소 기록', '최소 3년 보관 (같은 기준 제5조)'],
            ],
          },
          {
            p: '모자란 것이 있으면 **결함** 으로 인정하고 조치 계획 (할 일 · 담당 · 기한) 을 내요. 결함이 있어도 조치가 확인되면 인증을 받을 수 있어요.',
          },
          { warn: '심사 중에 증적을 새로 만들어 날짜를 앞당기는 것은 허위 증적이에요. 드러나면 인증 자체가 위험해요.' },
          { anim: 'cto-isms-audit' },
        ],
        check: {
          question: '이용자 120만 명인 서비스의 접속기록을 180일 보관 중이다. 심사 답은?',
          choices: [
            '적합: 6개월이면 충분하다',
            '결함: 2년 보관이 필요하다. 설정을 바꾸는 조치와 담당 · 기한을 낸다',
            '적합으로 쓰고 나중에 고친다',
            '질문에 답하지 않는다',
          ],
          answer: 1,
          explain: '5만 명 이상이면 2년이에요. 결함을 인정하고 조치를 내는 것이 정직하고, 인증에도 유리해요.',
        },
      },
      {
        id: 'cto-outage-notice',
        title: '장애 대외 공지: 사과문 쓰기',
        blocks: [
          { video: 'cto-outage-notice' },
          {
            p: '큰 장애 뒤의 공지는 이용자의 신뢰를 다시 얻는 첫 글이에요. 사내 회고와 같은 사실을, 이용자가 알아야 할 말로 써요.',
          },
          {
            table: [
              ['사과', '먼저, 분명하게 ("죄송합니다")'],
              ['영향', '언제부터 언제까지 · 몇 명이 · 무엇을 못 했나 · 개인정보 유출 여부'],
              ['원인', '"저희" 가 주어. 남 탓 · 직원 이름 없이'],
              ['재발 방지', '할 일마다 언제부터 · 언제까지'],
              ['보상', '누구에게, 무엇을, 언제까지'],
            ],
          },
          {
            warn: '"일시적 · 일부 · 외부 업체의 문제" 처럼 줄이거나 남을 탓하면, 사실이 드러날 때 두 번째 사과문을 쓰게 돼요.',
          },
          { anim: 'cto-outage-notice' },
        ],
        check: {
          question: '자사 DB 작업으로 2시간 장애가 났다. 공지의 원인 문장으로 알맞은 것은?',
          choices: [
            '외부 클라우드 업체의 문제로 일시적인 지연이 있었습니다',
            '담당 직원의 실수로 장애가 발생했습니다',
            '저희가 출근 시간대에 데이터베이스 변경을 확인 없이 적용했습니다',
            '원인은 조사 중이며 밝히지 않습니다',
          ],
          answer: 2,
          explain: '사실대로, 회사를 주어로. 남 탓도 직원 탓도 하지 않아요.',
        },
      },
      {
        id: 'cto-error-budget',
        title: 'SLO 와 에러 예산',
        blocks: [
          { video: 'cto-error-budget', caption: '얼마까지 멈춰도 되는지를 숫자로 정하는 법이에요.' },
          {
            p: '**SLO** 는 "한 달에 이만큼은 살아 있겠다" 는 약속이에요. 99.9% 면 한 달 43,200분 중 **43.2분** 까지는 멈춰도 약속을 지킨 거예요. 이 허용치가 **에러 예산** 이에요.',
          },
          {
            code: `가용성(%)   = (전체 분 - 장애 분) ÷ 전체 분 × 100
에러 예산   = 전체 분 × (1 - SLO)
남은 예산   = 에러 예산 - 장애 분   (음수면 약속 위반)`,
          },
          {
            p: '예산이 남으면 새 기능을 과감히 내보내요. 예산을 다 쓰면 그 서비스만 기능 배포를 멈추고(**동결**) 안정화에 시간을 써요. 서비스마다 약속이 다르니, 장애 시간이 긴 곳이 아니라 **약속을 넘은 곳** 을 멈춰요.',
          },
          { tip: '동결을 정할 때는 언제 풀지(해제 조건)도 같이 정해요. 출구가 보이면 팀이 기다릴 수 있어요.' },
          { anim: 'cto-error-budget' },
        ],
        check: {
          question: 'A 는 SLO 99.9% 에 60분, B 는 SLO 99.5% 에 75분 멈췄어요 (한 달 43,200분). 어디를 동결하나?',
          choices: ['B: 더 오래 멈췄으니', 'A: 예산 43.2분을 넘었으니', '둘 다', '둘 다 아님'],
          answer: 1,
          explain: 'B 의 예산은 216분이라 아직 141분 남았어요. A 는 16.8분 넘었어요.',
        },
      },
      {
        id: 'cto-finops',
        title: '클라우드 비용 줄이기',
        blocks: [
          { video: 'cto-finops' },
          {
            p: '클라우드는 켜 둔 만큼 돈이 나가요. 비용을 줄일 때는 먼저 **어디에** 나가는지(팀별 · 서버별) 보고, 그다음 **놀고 있는** 것을 찾아요.',
          },
          {
            code: `SELECT team, sum(monthly_cost) FROM cloud_servers GROUP BY team ORDER BY 2 DESC;
SELECT * FROM cloud_servers WHERE cpu_avg < 5;`,
          },
          {
            warn: '재해 복구(DR) 대기 서버는 평소엔 노는 게 정상이에요. 숫자만 보고 끄면, 진짜 장애 때 넘어갈 곳이 없어요.',
          },
          { tip: '바로 지우지 말고 먼저 멈춰요(stop). "그거 쓰는데요" 하는 사람이 나오면 다시 켤 수 있게.' },
          { anim: 'cto-finops' },
        ],
        check: {
          question: 'CPU 1% 인 서버 중 끄면 안 되는 것은?',
          choices: ['시험이 끝난 GPU 서버', '옛 CI 서버', '재해 복구용 DB 대기 서버', '안 쓰는 스테이징 서버'],
          answer: 2,
          explain: 'DR 대기 서버는 평소에 놀다가 장애 때 일하려고 있는 서버예요.',
        },
      },
      {
        id: 'cto-build-or-buy',
        title: '사서 쓸까 만들까: 총비용 (TCO)',
        blocks: [
          { video: 'cto-build-or-buy' },
          {
            p: '사서 쓸지 만들지는 **같은 기간의 총비용 (TCO)** 으로 비교해요. 만드는 비용만 보면 늘 만드는 쪽이 싸 보여요. 만든 시스템은 누군가 계속 운영해야 하니까요.',
          },
          {
            code: `TCO = 만드는 비용 (인월 × 인월 단가)
    + 매달 드는 돈 (이용료 + 인프라) × 12 × 년
    + 운영하는 사람 (인원 × 인월 단가) × 12 × 년`,
          },
          {
            list: [
              '**우리의 차별점** 이면 만들 이유가 커요. 아니면 사서 쓰고 사람을 차별점에 써요.',
              '사면 **벤더 종속** 이 가장 큰 위험: 우리 API 래퍼 하나로만 부르고, 데이터를 내보낼 수 있게.',
              '**다시 볼 숫자** 를 정해 둬요 (사용량 · 가격 인상률). 결정은 영원하지 않아요.',
            ],
          },
          { anim: 'cto-build-or-buy' },
        ],
        check: {
          question: '만들기 6인월 · 인프라 월 80 · 운영 0.5명 (인월 1,000) 의 3년 TCO 는? (만원)',
          choices: ['6,000', '8,880', '24,000', '26,880'],
          answer: 3,
          explain: '6,000 + 80 × 36 + 0.5 × 1,000 × 36 = 6,000 + 2,880 + 18,000 = 26,880.',
        },
      },
      {
        id: 'cto-roadmap',
        title: '로드맵: RICE 로 고르고, 잘 거절하기',
        blocks: [
          { video: 'cto-roadmap' },
          {
            p: '하고 싶은 건 늘 할 수 있는 것보다 많아요. **RICE** 는 아이디어를 같은 잣대로 줄 세우는 점수예요.',
          },
          {
            list: [
              '**Reach**: 한 분기에 몇 명에게 닿나',
              '**Impact**: 한 명에게 얼마나 큰가 (0.25 ~ 3)',
              '**Confidence**: 위 숫자를 얼마나 믿나 (0.5 ~ 1)',
              '**Effort**: 몇 인월 드나',
            ],
          },
          { code: '점수 = Reach × Impact × Confidence ÷ Effort' },
          {
            p: '윗사람의 아이디어라도 같은 점수표로 봐요. 뺄 때는 숫자와 함께 **"언제, 어떻게라면 해 볼 수 있는지"** 를 같이 내밀면 거절이 대화가 돼요.',
          },
          { anim: 'cto-roadmap' },
        ],
        check: {
          question: '도달 2,000명 · 영향 3 · 확신 0.5 · 8인월 인 아이디어의 RICE 점수는?',
          choices: ['375', '3,000', '12,000', '24,000'],
          answer: 0,
          explain: '2,000 × 3 × 0.5 ÷ 8 = 375. 영향이 커도 닿는 사람이 적고 오래 걸리면 낮아요.',
        },
      },
    ],
  },
  {
    id: 'docs',
    title: '회사 문서',
    subtitle: '주니어부터: 계획서 · 회의록 · 흐름도 · 구조도 · 대시보드',
    skill: 'work',
    chapters: [
      {
        id: 'doc-plan',
        title: '계획서와 회의록',
        blocks: [
          { video: 'doc-plan' },
          {
            p: '회사에서는 만들기 전에 **글로 먼저 맞춰요**. 코드를 다 짠 뒤에 "그게 아니었는데" 를 들으면 며칠이 사라지니까요. 그 글이 **프로젝트 계획서**예요. 팀마다 Confluence · Notion 에 **템플릿**이 있고, 모두 같은 순서로 써서 읽는 사람이 필요한 곳을 바로 찾아요.',
          },
          {
            table: [
              ['배경', '왜 하는지. 지금 무엇이 불편하고 그래서 무엇을 잃는지'],
              ['목표', '끝났을 때 달라지는 것. **숫자로** (9시 전 · 2시간 → 0분 · 실패율 1% 아래)'],
              ['범위 · 범위 밖', '이번에 하는 것과 **하지 않는 것**. 범위 밖이 없으면 일이 끝없이 늘어남'],
              ['일정', '단계마다 기간과 **담당 한 명**. 담당이 비면 아무도 안 함'],
              ['위험과 대응', '일어날 수 있는 일 → 그때 할 일. 대응 없는 위험은 걱정일 뿐'],
            ],
          },
          {
            code: `## 목표

매일 9시 전에 어제 매출 · 주문 수 · 취소율이 대시보드에 보인다.
손으로 하는 집계 2시간 → 0분.`,
          },
          {
            p: '계획서는 **리뷰**를 받아요. 리드나 CTO 가 댓글을 달고, 고쳐서 다시 올려요. 게임에서는 `doccheck plan.md` (문서 작업실 앱의 `검토 받기`) 가 그 리뷰어예요.',
          },
          {
            p: '계획이 정해지면 **킥오프 회의**를 해요. **회의록**은 대화를 받아 적는 게 아니라 **결정**과 **할 일 (담당 · 기한)** 을 남기는 문서예요. 회의가 끝나고 바로 올려요.',
          },
          {
            tip: '"빠르게", "곧", "다음 주" 는 사람마다 뜻이 달라요. 문서에서는 숫자와 날짜로 써요.',
          },
          { anim: 'doc-plan' },
        ],
        check: {
          question: '계획서 목표로 가장 좋은 것은?',
          choices: [
            '집계를 빠르게 만든다',
            '매일 9시 전에 어제 매출이 대시보드에 보이고, 손 집계 2시간이 0분이 된다',
            '최신 기술로 집계 시스템을 만든다',
            '대표님이 만족하게 만든다',
          ],
          answer: 1,
          explain: '끝났는지 잴 수 있어야 목표예요. 언제까지 · 얼마나를 숫자로 써요.',
        },
      },
      {
        id: 'doc-diagram',
        title: '흐름도 · 구조도 · 시퀀스 다이어그램 (Mermaid)',
        blocks: [
          { video: 'doc-diagram' },
          {
            p: '말로 10분 설명할 것을 그림 한 장이 30초에 해요. 요즘 팀은 그림을 **글로** 그려요: **Mermaid** 는 GitHub · Notion · Confluence 가 바로 그림으로 바꿔 주는 문법이라, 그림이 코드와 같이 Git 에 들어가고 PR 로 리뷰돼요 (draw.io 같은 그림 도구는 고치기는 쉽지만 무엇이 바뀌었는지 diff 가 안 보여요).',
          },
          {
            table: [
              ['흐름도 (flowchart TD)', '일의 순서와 갈림길. 배치 · 업무 절차 · 장애 대응 순서'],
              ['구조도 (flowchart LR)', '서버 · 저장소가 어디 있고 데이터가 어디로 흐르는지. 영역은 subgraph'],
              ['시퀀스 (sequenceDiagram)', '누가 누구를 어떤 순서로 부르는지. API 호출 · 로그인 · 결제'],
            ],
          },
          {
            code: `flowchart TD
  start([새벽 5시]) --> read[어제 주문 읽기]
  read --> q{주문이 있나?}
  q -->|없음| alert[담당자에게 알림]
  q -->|있음| agg[매출 집계] --> save[(daily_sales)]`,
          },
          {
            table: [
              ['A[글]', '할 일 (네모)'],
              ['A([글])', '시작 · 끝'],
              ['A{글}', '갈림길 (마름모). 나가는 화살표에 -->|라벨|'],
              ['A[(글)]', '저장소 (DB 원통)'],
              ['A --> B · A -.-> B', '흐름 · 점선 (비동기 · 가끔)'],
              ['subgraph id [제목] … end', '영역 묶음 (서비스 · 데이터 · 배치)'],
            ],
          },
          {
            code: `sequenceDiagram
  participant App as 앱
  App->>API: POST /login
  API-->>App: 200 + 토큰`,
          },
          {
            p: '터미널에서는 `mmdc -i 그림.mmd -o 그림.svg` (mermaid-cli) 로 문법을 검사하고 그림 파일을 만들어요. 틀리면 `Parse error on line 3` 처럼 줄 번호가 나와요.',
          },
          { tip: '구조도는 "데이터가 흐르는 방향" 으로 화살표를 그어요. 누가 누구를 부르는지와 반대일 때도 있어요.' },
          { anim: 'doc-diagram' },
        ],
        check: {
          question: '"API 가 DB 에서 회원을 찾고, DB 가 회원 정보를 돌려준다" 를 그리기에 가장 알맞은 것은?',
          choices: ['흐름도', '구조도', '시퀀스 다이어그램', '간트 차트'],
          answer: 2,
          explain: '누가 누구를 어떤 순서로 부르고 무엇이 돌아오는지는 시퀀스 다이어그램이에요.',
        },
      },
      {
        id: 'doc-dashboard',
        title: '대시보드: 패널 · 차트 고르기 · 기준선',
        blocks: [
          { video: 'doc-dashboard' },
          {
            p: '회사의 아침은 대시보드로 시작해요. Grafana · Superset · Metabase · Tableau 모두 같은 생각이에요: **패널 하나 = 쿼리 하나 + 그릴 모양**. 데이터 엔지니어는 파이프라인 끝에서 이 쿼리가 빠르고 맞게 돌도록 마트를 만들어요.',
          },
          {
            table: [
              ['숫자 (stat)', '결과가 숫자 하나: 어제 매출 · 오늘 실패 건수'],
              ['시간 흐름 선 (timeseries)', '첫 열이 날짜: 일별 주문 수 · 지연 시간 추이'],
              ['막대 (barchart)', '첫 열이 분류: 분류별 매출 · 팀별 건수'],
              ['표 (table)', '자세한 줄 목록: 실패한 배치 목록'],
            ],
          },
          {
            code: `{
  "title": "배치 실패율",
  "type": "stat",
  "sql": "SELECT round(100.0 * count(*) FILTER (WHERE status = 'failed') / count(*), 1) FROM 'batch_runs.csv'",
  "unit": "%",
  "threshold": { "value": 5, "above": true }
}`,
          },
          {
            p: '**기준선**이 있어야 숫자가 결정이 돼요. "실패율 7%" 만으로는 좋은지 나쁜지 모르지만, "기준 5% 넘음" 이면 누군가 원인을 봐야 해요. 기준선은 알림 (alert) 과 같은 값으로 맞춰요.',
          },
          {
            p: '터미널에서는 `dash show 대시보드.json` 으로 패널 값을 글로 보고, `dash check` 로 모든 쿼리가 돌고 차트 종류가 결과와 맞는지 검사해요.',
          },
          {
            tip: '패널마다 "이걸 보고 무엇을 정하지?" 에 답해 봐요. 답이 없는 패널은 화면만 복잡하게 해요.',
          },
          { anim: 'doc-dashboard' },
        ],
        check: {
          question: '"최근 2주 동안 일별 주문 수가 늘었는지" 보여 주기에 가장 알맞은 패널은?',
          choices: ['숫자 (stat)', '시간 흐름 선 (timeseries)', '막대 (barchart)', '파이 차트'],
          answer: 1,
          explain: '날짜에 따른 변화는 선으로 그려요. 막대는 분류끼리 비교할 때예요.',
        },
      },
    ],
  },
]

export const chapters: (Chapter & { book: Book })[] = books.flatMap((b) => b.chapters.map((c) => ({ ...c, book: b })))
export const chapterById = Object.fromEntries(chapters.map((c) => [c.id, c])) as Record<
  string,
  (typeof chapters)[number]
>

/** Plain text of a chapter, for search. */
export function chapterText(c: Chapter): string {
  return c.blocks
    .map((b) =>
      'p' in b
        ? b.p
        : 'code' in b
          ? b.code
          : 'tip' in b
            ? b.tip
            : 'warn' in b
              ? b.warn
              : 'list' in b
                ? b.list.join(' ')
                : 'table' in b
                  ? b.table.flat().join(' ')
                  : (b.caption ?? ''),
    )
    .join(' ')
}
