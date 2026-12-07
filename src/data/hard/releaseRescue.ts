import type { HardMission } from './types'

/**
 * CTO · Git: Friday evening, release 2.0 is a mess. An experiment that zeroes the payment fee,
 * a production secret committed, a refund fix stuck on develop, and main moved on with a hotfix.
 * Untangle it without rewriting shared history, ship 2.0.0 and bring develop up to date.
 */
const FEE = 'card_fee_percent: 2.2\nbank_fee_won: 300\n'
const FEE_ZERO = 'card_fee_percent: 0\nbank_fee_won: 0\n'
const REFUND = `def refund_amount(paid, used_days, total_days):
    return int(paid * (total_days - used_days) / total_days)
`
const REFUND_FIX = `def refund_amount(paid, used_days, total_days):
    return round(paid * (total_days - used_days) / total_days)
`
const APP = 'print("dativus pay")\n'
const APP_DEV = 'print("dativus pay")\nprint("beta: 분할 결제")\n'
const IGNORE = 'node_modules/\n'
const IGNORE_FIX = 'node_modules/\n.env.production\n'
const ENV = 'PG_SECRET=live_sk_9f2c4e81\n'
const LOG0 = '# 변경 기록\n'
const LOG_HOTFIX = '# 변경 기록\n- 1.9.1 결제 영수증 시간대 수정\n'
const LOG_RELEASE = '# 변경 기록\n- 2.0.0 정기 결제\n'
const LOG_BOTH = '# 변경 기록\n- 2.0.0 정기 결제\n- 1.9.1 결제 영수증 시간대 수정\n'

const BASE = {
  'version.txt': '1.9.0\n',
  'config/fee.yml': FEE,
  'src/refund.py': REFUND,
  'src/app.py': APP,
  '.gitignore': IGNORE,
  'CHANGELOG.md': LOG0,
}
const REL = 'release/2.0'
const on = (ref: string, file: string, equals: string | null) => ({ git: { ref, file, equals } })
/** What main must hold once 2.0 is in. */
const SHIPPED = (ref: string) => [
  on(ref, 'version.txt', '2.0.0\n'),
  on(ref, 'config/fee.yml', FEE),
  on(ref, 'src/refund.py', REFUND_FIX),
  on(ref, '.env.production', null),
  on(ref, 'CHANGELOG.md', LOG_BOTH),
]

export const releaseRescue: HardMission = {
  id: 'release-rescue',
  title: '금요일 저녁, 릴리스 2.0 을 살려라',
  rank: 'cto',
  stack: 'git',
  minMastery: 45,
  from: 'yuna',
  brief: `정리해서 말할게요. 오늘 밤 2.0 을 내야 하는데 ${REL} 이 엉망이에요. 수수료를 0 으로 만든 실험 커밋이 들어갔고, 운영 비밀값(.env.production)이 커밋됐고, develop 에만 있는 환불 반올림 수정이 필요해요. main 에는 그사이 1.9.1 핫픽스가 들어갔어요. 이미 다들 받아 간 브랜치라 이력은 다시 쓰지 말아 주세요.`,
  setup: [
    {
      git: {
        commits: [
          { message: 'chore: 1.9.0', files: BASE },
          {
            message: 'chore: 2.0.0 준비',
            files: { 'version.txt': '2.0.0\n', 'CHANGELOG.md': LOG_RELEASE },
            branch: REL,
          },
          { message: 'feat: 결제 수수료 0원 실험', files: { 'config/fee.yml': FEE_ZERO } },
          { message: 'chore: 운영 설정', files: { '.env.production': ENV } },
          { message: 'fix: 1.9.1 결제 영수증 시간대', files: { 'CHANGELOG.md': LOG_HOTFIX }, branch: 'main' },
          { message: 'feat: 분할 결제 베타', files: { 'src/app.py': APP_DEV }, branch: 'develop' },
          { message: 'fix: 환불 금액 반올림', files: { 'src/refund.py': REFUND_FIX } },
          { message: 'chore: 개발 로그 정리', files: { 'src/app.py': APP_DEV + '# TODO\n' } },
        ],
        checkout: 'main',
      },
    },
  ],
  steps: [
    {
      label: `${REL} 에서 "수수료 0원 실험" 을 되돌리기 (이력은 남기고)`,
      check: [on(REL, 'config/fee.yml', FEE), { gitRef: { ref: REL, contains: 'feat: 결제 수수료 0원 실험' } }],
      solve: [{ sh: `git switch ${REL}` }, { sh: 'git revert --no-edit HEAD~1' }],
    },
    {
      label: `${REL} 에서 .env.production 을 빼고 .gitignore 에 추가해 커밋`,
      check: [on(REL, '.env.production', null), on(REL, '.gitignore', IGNORE_FIX)],
      solve: [
        { sh: 'git rm .env.production' },
        { sh: 'echo .env.production >> .gitignore' },
        { sh: 'git add .gitignore' },
        { sh: 'git commit -m "chore: 운영 비밀값을 저장소에서 제거"' },
      ],
    },
    {
      label: `develop 의 "환불 금액 반올림" 수정만 ${REL} 로 가져오기`,
      check: [on(REL, 'src/refund.py', REFUND_FIX), on(REL, 'src/app.py', APP)],
      solve: [{ sh: 'git cherry-pick develop~1' }],
    },
    {
      label: `main 에 1.9.1 핫픽스가 있어요. 1.9.1 줄도 2.0.0 줄도 살려서 ${REL} 을 main 에 머지 (CHANGELOG 는 2.0.0 이 위)`,
      check: SHIPPED('main'),
      solve: [
        { sh: 'git switch main' },
        { sh: `git merge ${REL}` },
        { sh: 'echo "# 변경 기록" > CHANGELOG.md' },
        { sh: 'echo "- 2.0.0 정기 결제" >> CHANGELOG.md' },
        { sh: 'echo "- 1.9.1 결제 영수증 시간대 수정" >> CHANGELOG.md' },
        { sh: 'git add CHANGELOG.md' },
        { sh: 'git commit -m "merge: release/2.0"' },
      ],
    },
    {
      label: 'main 에 v2.0.0 태그',
      check: SHIPPED('v2.0.0'),
      solve: [{ sh: 'git tag v2.0.0' }],
    },
    {
      label: 'develop 에 main 을 머지해 2.0 과 1.9.1 을 반영 (분할 결제 베타는 그대로)',
      check: [
        on('develop', 'version.txt', '2.0.0\n'),
        on('develop', 'CHANGELOG.md', LOG_BOTH),
        on('develop', 'config/fee.yml', FEE),
        on('develop', 'src/app.py', APP_DEV + '# TODO\n'),
      ],
      solve: [{ sh: 'git switch develop' }, { sh: 'git merge main' }],
    },
  ],
  prize: 3_000_000,
  mastery: 12,
  badge: '릴리스 구조대',
  done: '되돌리기 · 비밀값 · 체리픽 · 충돌 · 태그 · 역머지까지, 이력 하나 안 지우고 해냈어요. 이 순서 그대로 런북에 적어 둘게요.',
}
