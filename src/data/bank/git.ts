import { ANSWER, numbered } from './kit'
import type { Spec } from './kit'
import type { BankCommit } from './types'

/**
 * Git problems. Each starts inside a repository the morning made (the PC's git has no `init`):
 * a coworker's commits, sometimes a branch or an unfinished change.
 */
interface Service {
  key: string
  name: string
  file: string
  setting: string
  values: [number, number, number]
}

const SERVICES: Service[] = [
  { key: 'bus', name: '버스 도착', file: 'config/bus.yml', setting: 'timeout', values: [3, 5, 8] },
  { key: 'login', name: '로그인', file: 'config/login.yml', setting: 'max_attempts', values: [5, 3, 10] },
  { key: 'coupon', name: '쿠폰', file: 'config/coupon.yml', setting: 'daily_limit', values: [100, 300, 50] },
  { key: 'notice', name: '공지', file: 'config/notice.yml', setting: 'page_size', values: [20, 50, 10] },
  { key: 'push', name: '푸시 알림', file: 'config/push.yml', setting: 'batch_size', values: [500, 1000, 200] },
]

const yml = (s: Service, v: number) => `service: ${s.key}\n${s.setting}: ${v}\nenabled: true\n`
const readme = (s: Service) => `# ${s.key}-api\n\n맑은 출근길 ${s.name} 서비스예요.\n`
const start = (s: Service): BankCommit => ({
  message: 'chore: 저장소 시작',
  files: { 'README.md': readme(s), [s.file]: yml(s, s.values[0]) },
})

function forService(s: Service): Spec[] {
  const [v0, v1, v2] = s.values
  return [
    {
      level: 1,
      title: `${s.name} 기능 브랜치`,
      text: `feature/${s.key}-guide 브랜치를 만들어 docs/${s.key}.md 를 커밋해 주세요(내용 자유). main 에는 커밋하지 않아요.`,
      hint: 'git switch -c 새브랜치 → 파일 만들기 → git add → git commit -m "…"',
      setup: [{ git: { commits: [start(s)] } }],
      check: [
        { git: { ref: `feature/${s.key}-guide`, file: `docs/${s.key}.md`, equals: `# ${s.key}\n` } },
        { git: { ref: 'main', file: `docs/${s.key}.md`, equals: null } },
      ],
      solve: [
        { sh: `git switch -c feature/${s.key}-guide` },
        { sh: 'mkdir -p docs' },
        { sh: `echo "# ${s.key}" > docs/${s.key}.md` },
        { sh: `git add docs/${s.key}.md` },
        { sh: `git commit -m "docs: ${s.key} 안내"` },
      ],
    },
    {
      level: 1,
      title: `${s.name} 커밋 수 세기`,
      text: `main 브랜치에 커밋이 모두 몇 개 있나요? 답은 ${ANSWER} 에 적어 주세요.`,
      hint: 'git log --oneline 은 커밋 하나가 한 줄이에요. wc -l 로 세요.',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: `feat: ${s.key} 목록`, files: { [`src/${s.key}/list.ts`]: 'export const list = []\n' } },
              {
                message: `fix: ${s.key} 빈 화면`,
                files: { [`src/${s.key}/list.ts`]: 'export const list: string[] = []\n' },
              },
              { message: 'docs: README', files: { 'README.md': readme(s) + '\n실행: npm run dev\n' } },
            ],
          },
        },
      ],
      check: [{ answer: '4' }],
      solve: [{ sh: `git log --oneline | wc -l > ${ANSWER}` }],
    },
    {
      level: 2,
      title: `${s.name} 머지 충돌 해결`,
      text: `feature/${s.key}-tune 을 main 에 합치면 ${s.file} 의 ${s.setting} 에서 충돌이 나요. 리뷰에서 정한 값 ${v2} 로 해결해서 머지를 끝내 주세요.`,
      hint: `git merge 브랜치 → 충돌난 파일을 열어 <<<<<<< ======= >>>>>>> 표시를 지우고 ${s.setting}: ${v2} 만 남겨요 → git add 파일 → git commit.`,
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: `perf: ${s.setting} 조정`, branch: `feature/${s.key}-tune`, files: { [s.file]: yml(s, v2) } },
              { message: `fix: ${s.setting} 임시 변경`, branch: 'main', files: { [s.file]: yml(s, v1) } },
            ],
          },
        },
      ],
      check: [
        { git: { ref: 'main', file: s.file, equals: yml(s, v2) } },
        { gitRef: { ref: 'main', contains: `perf: ${s.setting} 조정` } },
      ],
      solve: [
        { sh: `git merge feature/${s.key}-tune` },
        { sh: `echo "service: ${s.key}" > ${s.file}` },
        { sh: `echo "${s.setting}: ${v2}" >> ${s.file}` },
        { sh: `echo "enabled: true" >> ${s.file}` },
        { sh: `git add ${s.file}` },
        { sh: `git commit -m "merge: feature/${s.key}-tune"` },
      ],
    },
    {
      level: 3,
      title: `${s.name} 충돌, 양쪽 다 살리기`,
      text: `feature/${s.key}-flag 는 README.md 끝에 "배포: 금요일 금지" 를, main 은 같은 자리에 "문의: #${s.key}-dev" 를 넣었어요. 머지하면서 두 줄을 모두 남겨 주세요(문의 줄이 먼저).`,
      hint: 'git merge 로 충돌을 낸 뒤 README.md 를 고쳐 두 줄 다 남기고 충돌 표시를 지워요. git add → git commit.',
      setup: [
        {
          git: {
            commits: [
              start(s),
              {
                message: 'docs: 배포 규칙',
                branch: `feature/${s.key}-flag`,
                files: { 'README.md': readme(s) + '배포: 금요일 금지\n' },
              },
              {
                message: 'docs: 문의 채널',
                branch: 'main',
                files: { 'README.md': readme(s) + `문의: #${s.key}-dev\n` },
              },
            ],
          },
        },
      ],
      check: [
        { git: { ref: 'main', file: 'README.md', equals: readme(s) + `문의: #${s.key}-dev\n배포: 금요일 금지\n` } },
        { gitRef: { ref: 'main', contains: 'docs: 배포 규칙' } },
      ],
      solve: [
        { sh: `git merge feature/${s.key}-flag` },
        { sh: `echo "# ${s.key}-api" > README.md` },
        { sh: 'echo "" >> README.md' },
        { sh: `echo "맑은 출근길 ${s.name} 서비스예요." >> README.md` },
        { sh: `echo "문의: #${s.key}-dev" >> README.md` },
        { sh: 'echo "배포: 금요일 금지" >> README.md' },
        { sh: 'git add README.md' },
        { sh: `git commit -m "merge: feature/${s.key}-flag"` },
      ],
    },
    {
      level: 2,
      title: `${s.name} 중간 커밋 되돌리기`,
      text: `두 커밋 전 "chore: ${s.setting} ${v1}" 이 잘못됐어요(값은 ${v0} 이어야 해요). 그 뒤 커밋은 살리고, 그 커밋만 되돌리는 새 커밋을 만들어 주세요.`,
      hint: 'git revert 는 커밋 하나를 거꾸로 하는 새 커밋을 만들어요. HEAD~1 은 "하나 전 커밋" 이에요. --no-edit 로 메시지는 그대로.',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: `chore: ${s.setting} ${v1}`, files: { [s.file]: yml(s, v1) } },
              { message: 'docs: 실행 방법', files: { 'README.md': readme(s) + '\n실행: npm run dev\n' } },
            ],
          },
        },
      ],
      check: [
        { git: { ref: 'main', file: s.file, equals: yml(s, v0) } },
        { git: { ref: 'main', file: 'README.md', equals: readme(s) + '\n실행: npm run dev\n' } },
        { gitRef: { ref: 'main', commits: 4, contains: `chore: ${s.setting} ${v1}` } },
      ],
      solve: [{ sh: 'git revert --no-edit HEAD~1' }],
    },
    {
      level: 2,
      title: `${s.name} 올리기 전 커밋 취소`,
      text: '방금 한 커밋 "wip: 디버그 출력" 은 아직 push 하지 않았어요. 기록에서 아예 없애고 그 전 상태로 돌아가 주세요.',
      hint: 'push 전이면 git reset --hard HEAD~1 로 마지막 커밋을 버릴 수 있어요(이미 공유했다면 revert).',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: 'wip: 디버그 출력', files: { [`src/${s.key}/debug.ts`]: "console.log('여기까지 옴')\n" } },
            ],
          },
        },
      ],
      check: [
        { gitRef: { ref: 'main', commits: 1, lacks: 'wip: 디버그 출력' } },
        { file: `src/${s.key}/debug.ts`, missing: true },
      ],
      solve: [{ sh: 'git reset --hard HEAD~1' }],
    },
    {
      level: 1,
      title: `${s.name} 커밋 메시지 고치기`,
      text: `마지막 커밋 메시지에 오타가 있어요("fix: ${s.key} 오류 수정ㅇ"). 아직 push 전이에요. 메시지를 "fix: ${s.key} 오류 수정" 으로 고쳐 주세요.`,
      hint: 'git commit --amend -m "새 메시지" 는 마지막 커밋을 고쳐요.',
      setup: [
        { git: { commits: [start(s), { message: `fix: ${s.key} 오류 수정ㅇ`, files: { [s.file]: yml(s, v1) } }] } },
      ],
      check: [
        {
          gitRef: { ref: 'main', commits: 2, contains: `fix: ${s.key} 오류 수정`, lacks: `fix: ${s.key} 오류 수정ㅇ` },
        },
      ],
      solve: [{ sh: `git commit --amend -m "fix: ${s.key} 오류 수정"` }],
    },
    {
      level: 2,
      title: `${s.name} 태그 시점의 값`,
      text: `v1.0.0 태그를 달 때 ${s.file} 의 ${s.setting} 값은 얼마였나요? 숫자만 ${ANSWER} 에 적어 주세요.`,
      hint: 'git show 태그:파일 은 그 시점의 파일 내용을 보여 줘요. grep 으로 줄을 찾고 cut 으로 값만.',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: `release: v1.0.0`, files: { [s.file]: yml(s, v1) } },
              { message: 'chore: 값 조정', files: { [s.file]: yml(s, v2) } },
            ],
            tags: { 'v1.0.0': 1 },
          },
        },
      ],
      check: [{ answer: String(v1) }],
      solve: [{ sh: `git show v1.0.0:${s.file} | grep ${s.setting} | cut -d' ' -f2 > ${ANSWER}` }],
    },
    {
      level: 1,
      title: `${s.name} 비밀 파일 빼기`,
      text: '.env.local 이 실수로 저장소에 들어갔어요. 저장소에서 지우는 커밋을 만들어 주세요.',
      hint: 'git rm 파일 은 파일을 지우고 그 삭제를 스테이징해요. 그다음 git commit.',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: 'chore: 설정 추가', files: { '.env.local': `${s.key.toUpperCase()}_KEY=secret\n` } },
            ],
          },
        },
      ],
      check: [{ git: { ref: 'main', file: '.env.local', equals: null } }, { file: '.env.local', missing: true }],
      solve: [{ sh: 'git rm .env.local' }, { sh: 'git commit -m "chore: .env.local 제거"' }],
    },
    {
      level: 1,
      title: `${s.name} 다 쓴 브랜치 정리`,
      text: `feature/${s.key}-old 는 이미 main 에 합쳐졌어요. 그 브랜치를 지워 주세요.`,
      hint: 'git branch -d 브랜치 로 지워요. 지금 있는 브랜치는 못 지우니 main 에서 해요.',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: 'feat: 예전 기능', branch: `feature/${s.key}-old`, files: { 'old.txt': 'x\n' } },
            ],
            checkout: 'main',
          },
        },
      ],
      check: [{ gitRef: { ref: `feature/${s.key}-old`, absent: true } }, { gitRef: { ref: 'main' } }],
      solve: [{ sh: `git branch -d feature/${s.key}-old` }],
    },
    {
      level: 3,
      title: `${s.name} 수정만 골라 오기`,
      text: `develop 의 가운데 커밋 "fix: ${s.setting} 복구" 만 main 으로 가져와 주세요. 나머지 develop 커밋은 아직 배포하면 안 돼요.`,
      hint: 'git log --oneline develop 으로 커밋을 보고, git cherry-pick 커밋번호 (develop~1 처럼 써도 돼요).',
      setup: [
        {
          git: {
            commits: [
              start(s),
              { message: 'feat: 실험 화면', branch: 'develop', files: { 'src/beta.ts': 'export const beta = true\n' } },
              { message: `fix: ${s.setting} 복구`, branch: 'develop', files: { [s.file]: yml(s, v2) } },
              {
                message: 'feat: 실험 알림',
                branch: 'develop',
                files: { 'src/beta-push.ts': 'export const on = true\n' },
              },
            ],
            checkout: 'main',
          },
        },
      ],
      check: [
        { git: { ref: 'main', file: s.file, equals: yml(s, v2) } },
        { git: { ref: 'main', file: 'src/beta.ts', equals: null } },
        { git: { ref: 'main', file: 'src/beta-push.ts', equals: null } },
      ],
      solve: [{ sh: 'git cherry-pick develop~1' }],
    },
  ]
}

export const gitBank = numbered('git', SERVICES.flatMap(forService))
