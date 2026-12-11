import { box, edge } from './helpers'
import type { DiagramDef } from './types'

/** A plan from a request: template → sections → review comments → fixed → kick-off minutes. */
const docPlan: DiagramDef = {
  id: 'doc-plan',
  title: '요청에서 계획서 · 회의록까지',
  width: 640,
  height: 280,
  nodes: [box('req', 16, 24, 150, '요청 메모', { h: 40 })],
  steps: [
    { say: '일은 **요청**으로 와요. 바로 코드를 짜지 않고 먼저 글로 맞춰요.', glow: ['req'] },
    {
      cmd: 'cp ~/templates/plan.md plan.md',
      say: '빈 종이가 아니라 팀 **템플릿**에서 시작해요. 모두 같은 순서로 읽어요.',
      add: [box('plan', 240, 24, 160, 'plan.md (템플릿)', { h: 40, tone: 'sky' }), edge('e1', 'req', 'plan')],
      glow: ['plan'],
    },
    {
      say: '배경 (왜) · 목표 (**숫자**) · 범위와 **범위 밖** · 일정 (기간 · 담당) · 위험과 대응.',
      add: [
        box('s1', 240, 84, 160, '배경 · 목표', { h: 30 }),
        box('s2', 240, 120, 160, '범위 · 범위 밖', { h: 30 }),
        box('s3', 240, 156, 160, '일정 · 담당', { h: 30 }),
        box('s4', 240, 192, 160, '위험 → 대응', { h: 30 }),
      ],
      glow: ['s1', 's2', 's3', 's4'],
    },
    {
      cmd: 'doccheck plan.md',
      say: '리뷰어가 먼저 보는 곳: 숫자 없는 목표, 담당 없는 일정, 대응 없는 위험.',
      add: [
        box('rev', 470, 84, 154, '목표에 숫자 없음', { h: 40, tone: 'warn' }),
        edge('e2', 's1', 'rev', { dashed: true }),
      ],
      glow: ['rev'],
    },
    {
      say: '고쳐서 다시 검토. **통과**하면 이 문서가 팀의 약속이 돼요.',
      relabel: [{ id: 'rev', label: '검토 통과' }],
      tone: [{ id: 'rev', tone: 'sky' }],
    },
    {
      say: '킥오프 회의 뒤엔 **회의록**: 정한 것과 할 일 (담당 · 기한) 만 남겨요.',
      add: [box('min', 470, 176, 154, 'minutes.md', { h: 40, tone: 'dark' }), edge('e3', 'rev', 'min')],
      glow: ['min'],
    },
  ],
}

export const docsDiagrams: DiagramDef[] = [docPlan]
