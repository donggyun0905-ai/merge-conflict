import type { DiagramDef } from './types'

/** The review flow is people, not Git commands, so it is drawn by hand. */
const codeReview: DiagramDef = {
  id: 'code-review',
  title: 'PR 이 merge 되기까지',
  width: 640,
  height: 230,
  nodes: [
    { id: 'pr', kind: 'box', x: 20, y: 120, w: 125, h: 40, label: 'PR: 환불 API', tone: 'sky' },
    { id: 'review', kind: 'box', x: 180, y: 120, w: 105, h: 40, label: '리뷰' },
    { id: 'e-pr', kind: 'edge', from: 'pr', to: 'review' },
  ],
  steps: [
    { say: '작성자가 PR 을 올려요. 리뷰는 운영에 나가기 전 **마지막 그물**이에요.', glow: ['pr'] },
    {
      say: '리뷰어는 직접 고치지 않고 **어디가 · 왜 · 어떻게** 를 댓글로 남겨요.',
      token: { along: ['pr', 'review'] },
      add: [
        { id: 'c1', kind: 'box', x: 150, y: 20, w: 165, h: 30, label: '12줄: 왜 · 어떻게 고칠지' },
        { id: 'e-c1', kind: 'edge', from: 'review', to: 'c1', dashed: true },
      ],
      glow: ['c1'],
    },
    {
      say: '**잘한 점**도 적어요. 지적만 있으면 다음 PR 을 올리기 무서워져요.',
      add: [
        { id: 'c2', kind: 'box', x: 330, y: 20, w: 150, h: 30, label: '잘한 점: 테스트', tone: 'sky' },
        { id: 'e-c2', kind: 'edge', from: 'review', to: 'c2', dashed: true },
      ],
      glow: ['c2'],
    },
    {
      say: '작성자가 댓글대로 고쳐 **커밋을 더해** 같은 PR 에 올려요.',
      add: [
        { id: 'fix', kind: 'box', x: 320, y: 120, w: 105, h: 40, label: '고침 커밋' },
        { id: 'e-fix', kind: 'edge', from: 'review', to: 'fix' },
      ],
      token: { along: ['review', 'fix'] },
      glow: ['fix'],
    },
    {
      say: '다시 보고 결론을 분명히: **승인** 또는 **변경 요청**. "괜찮은 듯" 은 결론이 아니에요.',
      add: [
        { id: 'ok', kind: 'box', x: 460, y: 120, w: 70, h: 40, label: '승인', tone: 'dark' },
        { id: 'e-ok', kind: 'edge', from: 'fix', to: 'ok' },
      ],
      token: { along: ['fix', 'ok'] },
      glow: ['ok'],
    },
    {
      say: '승인된 PR 만 `main` 에 merge 돼요.',
      add: [
        { id: 'main', kind: 'box', x: 560, y: 120, w: 65, h: 40, label: 'main', tone: 'sky' },
        { id: 'e-main', kind: 'edge', from: 'ok', to: 'main' },
      ],
      token: { along: ['pr', 'review', 'fix', 'ok', 'main'], label: 'merge' },
      glow: ['main'],
    },
  ],
}

/** A push starts the workflow: checkout, lint and test on a runner, red or green on the commit. */
const ciPipeline: DiagramDef = {
  id: 'ci-pipeline',
  title: 'push 하면 CI 가 돈다',
  width: 640,
  height: 240,
  nodes: [
    { id: 'me', kind: 'box', x: 20, y: 30, w: 130, h: 44, label: 'git push' },
    { id: 'runner', kind: 'box', x: 250, y: 30, w: 140, h: 44, label: '러너 (새 PC)' },
    { id: 'result', kind: 'box', x: 490, y: 30, w: 130, h: 44, label: '커밋 · PR' },
    { id: 'go', kind: 'edge', from: 'me', to: 'runner' },
    { id: 'back', kind: 'edge', from: 'runner', to: 'result' },
  ],
  steps: [
    {
      cmd: 'git push origin fix/dust-grade',
      say: 'push 하면 저장소의 `.github/workflows/*.yml` 이 정한 **워크플로**가 시작돼요.',
      token: { along: ['me', 'runner'], label: 'push' },
      glow: ['runner'],
    },
    {
      cmd: 'uses: actions/checkout@v4',
      say: '러너는 **깨끗한 새 PC** 예요. 그 커밋의 파일을 받아 오는 게 첫 단계 (내 PC 에만 있는 파일은 없어요).',
      add: [{ id: 'steps', kind: 'code', x: 230, y: 100, lines: ['checkout', 'lint', 'test'] }],
    },
    {
      cmd: 'run: bash ci/test.sh',
      say: '`run` 줄은 셸에서 그대로 실행돼요. 한 줄이라도 0 이 아닌 코드로 끝나면 그 단계는 **실패**, 뒤 단계는 건너뛰어요.',
      tone: [{ id: 'runner', tone: 'warn' }],
      relabel: [{ id: 'result', label: '빨강 X' }],
      token: { along: ['runner', 'result'], label: 'X' },
    },
    {
      cmd: 'gh run view --log-failed',
      say: '빨간불이면 **실패한 단계의 로그**부터 읽어요. 마지막 줄 근처에 이유가 있어요.',
      glow: ['steps'],
    },
    {
      cmd: 'git commit -am "fix: …" && git push',
      say: '고쳐서 다시 push 하면 새 실행이 돌고 **초록**이 되면 리뷰 · 머지로 가요.',
      tone: [{ id: 'runner', tone: 'sky' }],
      relabel: [{ id: 'result', label: '초록 ✓' }],
      token: { along: ['me', 'runner', 'result'], label: '✓' },
    },
  ],
}

export const collabDiagrams: DiagramDef[] = [codeReview, ciPipeline]
