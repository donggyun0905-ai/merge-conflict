/**
 * The notes app's templates (개발 노트). Each fills in the date and, where it helps, what happened at
 * work that day as [[업무:…]] / [[문제:…]] links.
 */
export type TemplateId = 'blank' | 'devlog' | 'til' | 'adr' | 'trouble' | 'meeting'

export interface TemplateContext {
  /** e.g. "2026-03-04 (수)" */
  date: string
  day: number
  /** Markdown list lines for what happened at work that day ("- [[업무:id|제목]]"). */
  links: string[]
}

export interface NoteTemplate {
  id: TemplateId
  name: string
  desc: string
  title: (c: TemplateContext) => string
  body: (c: TemplateContext) => string
}

const today = (c: TemplateContext) => (c.links.length ? c.links.join('\n') : '- ')

export const noteTemplates: NoteTemplate[] = [
  {
    id: 'blank',
    name: '빈 노트',
    desc: '아무 틀 없이',
    title: () => '제목 없음',
    body: () => '',
  },
  {
    id: 'devlog',
    name: '개발일지',
    desc: '개요 · 한 일 · 문제 · 배운 점 · 다음 할 일',
    title: (c) => `${c.date} 개발일지`,
    body: (c) =>
      [
        '## 개요',
        '',
        '',
        '## 오늘 한 일',
        today(c),
        '',
        '## 문제 / 원인 / 해결',
        '- 문제: ',
        '- 원인: ',
        '- 해결: ',
        '',
        '## 배운 점',
        '- ',
        '',
        '## 개선할 점',
        '- ',
        '',
        '## 다음 할 일',
        '- [ ] ',
        '',
        '#개발일지',
      ].join('\n'),
  },
  {
    id: 'til',
    name: 'TIL',
    desc: '오늘 배운 것 하나',
    title: (c) => `TIL ${c.date}`,
    body: () =>
      ['## 오늘 배운 것', '', '', '## 예시', '```', '', '```', '', '## 더 알아볼 것', '- ', '', '#TIL'].join('\n'),
  },
  {
    id: 'adr',
    name: 'ADR',
    desc: '맥락 · 선택지 · 결정 · 결과',
    title: () => 'ADR: ',
    body: (c) =>
      [
        `상태: 제안 · ${c.date}`,
        '',
        '## 맥락',
        '',
        '',
        '## 선택지',
        '| 선택지 | 장점 | 단점 |',
        '| --- | --- | --- |',
        '| A |  |  |',
        '| B |  |  |',
        '',
        '## 결정',
        '',
        '',
        '## 결과',
        '- 좋아지는 점: ',
        '- 감수할 점: ',
        '',
        '#ADR',
      ].join('\n'),
  },
  {
    id: 'trouble',
    name: '트러블슈팅',
    desc: '증상 · 확인한 것 · 원인 · 해결 · 재발 방지',
    title: (c) => `${c.date} 트러블슈팅: `,
    body: (c) =>
      [
        '## 증상',
        '',
        '',
        '## 확인한 것',
        '- [ ] ',
        '',
        '## 원인',
        '',
        '',
        '## 해결',
        '```',
        '',
        '```',
        '',
        '## 재발 방지',
        '- ',
        '',
        '## 관련',
        today(c),
        '',
        '#트러블슈팅',
      ].join('\n'),
  },
  {
    id: 'meeting',
    name: '회의록 · 1:1',
    desc: '참석 · 안건 · 결정 · 할 일',
    title: (c) => `${c.date} 회의`,
    body: () => ['참석: ', '', '## 안건', '- ', '', '## 결정', '- ', '', '## 할 일', '- [ ] ', '', '#회의'].join('\n'),
  },
]

export const templateById = Object.fromEntries(noteTemplates.map((t) => [t.id, t])) as Record<TemplateId, NoteTemplate>

/**
 * Notes ride in the save, and the cloud keeps saves up to 1 MB: notes together stay under this many
 * characters (Korean text is about 3 bytes a character in JSON's UTF-8).
 */
export const NOTES_MAX_CHARS = 150_000
export const NOTES_MAX_COUNT = 300
/** Points a quarter's review can get from 개발일지 · ADR written that quarter (one per day). */
export const NOTES_REVIEW_CAP = 6
