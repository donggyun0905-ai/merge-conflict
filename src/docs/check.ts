/**
 * 문서 작업실: the company's document templates (Confluence · Notion style, kept as Markdown files)
 * and the reviewer that reads a filled one the way a team lead would. The desktop app's 검토 받기
 * and the terminal's `doccheck` both call `checkDoc`, so the two always agree.
 *
 * A template is a `# 종류: 제목` line, a few `- 항목: 값` lines, then `## 섹션`s. Every blank the
 * writer must fill says TODO or is a `(…)` placeholder, so "아직 안 채움" is easy to see.
 */

export type DocKind = 'plan' | 'design' | 'minutes' | 'weekly'

/** What a section must hold to pass review. */
type Rule =
  /** Some words (not only a heading). */
  | { t: 'text' }
  /** Words with at least one number in them (measurable: 언제까지 · 얼마나). */
  | { t: 'number' }
  /** A `- ` list with at least `min` items. */
  | { t: 'list'; min: number }
  /** A table with at least `min` rows, every cell filled; `dated`: columns that need a number (날짜 · 기간). */
  | { t: 'table'; min: number; dated: string[] }
  /** Text plus a line that starts with `label` and says something. */
  | { t: 'also'; label: string; why: string }
  /** A list whose every item says what we do about it (→ or 대응). */
  | { t: 'risks' }

interface SectionSpec {
  name: string
  rule: Rule
  /** What the reviewer says when the rule is not met. */
  ask: string
}

export interface DocTemplate {
  kind: DocKind
  /** The `# 종류:` word on the first line. */
  title: string
  file: string
  /** One line on when to write it. */
  when: string
  /** `- 항목:` lines under the title that must be filled. */
  meta: string[]
  sections: SectionSpec[]
  text: string
}

const PLAN = `# 프로젝트 계획서: (프로젝트 이름)

- 작성자: (이름)
- 작성일: (YYYY-MM-DD)
- 상태: 초안

## 배경

TODO: 왜 이 일을 하는지. 지금 무엇이 불편하고, 그 때문에 무엇을 잃는지.

## 목표

TODO: 끝났을 때 무엇이 달라지는지. 숫자로 (언제까지 · 얼마나).

## 범위

TODO: 이번에 하는 것.

범위 밖: TODO: 이번에 하지 않는 것.

## 일정

| 단계 | 기간 | 담당 |
| ---- | ---- | ---- |
| TODO |      |      |

## 위험과 대응

- TODO: 위험 → 대응
`

const DESIGN = `# 설계 문서: (시스템 이름)

- 작성자: (이름)
- 리뷰어: (이름)
- 상태: 리뷰 중

## 배경

TODO: 지금 구조와 문제.

## 목표

TODO: 이 설계로 얻는 것. 숫자로 (처리량 · 지연 · 비용).

목표 아님: TODO: 이번 설계가 풀지 않는 것.

## 설계

TODO: 구성 요소와 데이터가 흐르는 순서. 구조도가 있으면 링크.

## 고려한 다른 방법

- TODO: 다른 방법과 고르지 않은 이유

## 위험과 대응

- TODO: 위험 → 대응 (모니터링 · 알림 포함)
`

const MINUTES = `# 회의록: (회의 이름)

- 일시: (YYYY-MM-DD HH:MM)
- 참석자: (이름, 이름)

## 안건

- TODO

## 결정

- TODO

## 할 일

| 할 일 | 담당 | 기한 |
| ----- | ---- | ---- |
| TODO  |      |      |
`

const WEEKLY = `# 주간 보고: (팀 · 이름)

- 기간: (YYYY-MM-DD ~ YYYY-MM-DD)

## 이번 주 한 일

- TODO

## 다음 주 할 일

- TODO

## 지표

TODO: 숫자로 (처리 건수 · 실패율 · 지연).

## 이슈 · 도움 필요

TODO: 막힌 것과 누구의 도움이 필요한지. 없으면 "없음".
`

export const docTemplates: DocTemplate[] = [
  {
    kind: 'plan',
    title: '프로젝트 계획서',
    file: 'plan.md',
    when: '일을 시작하기 전에: 왜 · 무엇을 · 언제까지 · 누가',
    meta: ['작성자', '작성일'],
    sections: [
      {
        name: '배경',
        rule: { t: 'text' },
        ask: '왜 이 일을 하는지 적어 주세요. 지금 무엇이 불편한지가 있어야 우선순위를 정해요.',
      },
      {
        name: '목표',
        rule: { t: 'number' },
        ask: '목표에 숫자가 없어요. "빠르게" 대신 "매일 9시 전", "2시간 → 0분" 처럼 끝났는지 잴 수 있게 써요.',
      },
      {
        name: '범위',
        rule: { t: 'also', label: '범위 밖', why: '하지 않는 것도 적어요. 안 적으면 일이 끝없이 늘어나요.' },
        ask: '이번에 하는 것을 적어 주세요.',
      },
      {
        name: '일정',
        rule: { t: 'table', min: 2, dated: ['기간'] },
        ask: '일정 표는 단계를 2개 이상, 칸마다 기간 (날짜) 과 담당을 채워요. 담당이 비면 아무도 안 해요.',
      },
      {
        name: '위험과 대응',
        rule: { t: 'risks' },
        ask: '위험마다 대응을 붙여요 ("위험 → 대응"). 대응 없는 위험은 걱정일 뿐이에요.',
      },
    ],
    text: PLAN,
  },
  {
    kind: 'design',
    title: '설계 문서',
    file: 'design.md',
    when: '만들기 전에 구조를 리뷰받을 때 (Design Doc)',
    meta: ['작성자', '리뷰어'],
    sections: [
      { name: '배경', rule: { t: 'text' }, ask: '지금 구조와 문제를 적어 주세요.' },
      {
        name: '목표',
        rule: { t: 'also', label: '목표 아님', why: '"목표 아님" 을 적어요. 리뷰어가 범위 밖 질문을 하지 않게요.' },
        ask: '이 설계로 얻는 것을 적어 주세요.',
      },
      { name: '설계', rule: { t: 'text' }, ask: '구성 요소와 데이터가 흐르는 순서를 적어 주세요.' },
      {
        name: '고려한 다른 방법',
        rule: { t: 'list', min: 1 },
        ask: '다른 방법을 하나 이상 적고 왜 고르지 않았는지 써요. 리뷰에서 가장 먼저 묻는 곳이에요.',
      },
      { name: '위험과 대응', rule: { t: 'risks' }, ask: '위험마다 대응 (모니터링 · 알림) 을 붙여요.' },
    ],
    text: DESIGN,
  },
  {
    kind: 'minutes',
    title: '회의록',
    file: 'minutes.md',
    when: '회의가 끝나면 바로: 정한 것과 누가 언제까지 할지',
    meta: ['일시', '참석자'],
    sections: [
      { name: '안건', rule: { t: 'list', min: 1 }, ask: '무엇을 이야기했는지 안건을 적어요.' },
      { name: '결정', rule: { t: 'list', min: 1 }, ask: '결정이 없는 회의록은 대화 기록이에요. 정한 것을 적어요.' },
      {
        name: '할 일',
        rule: { t: 'table', min: 1, dated: ['기한'] },
        ask: '할 일마다 담당과 기한 (날짜) 을 채워요. 회의가 끝나고 실제로 움직이게 하는 칸이에요.',
      },
    ],
    text: MINUTES,
  },
  {
    kind: 'weekly',
    title: '주간 보고',
    file: 'weekly.md',
    when: '금요일: 한 일 · 할 일 · 지표 · 도움 필요',
    meta: ['기간'],
    sections: [
      { name: '이번 주 한 일', rule: { t: 'list', min: 1 }, ask: '이번 주 한 일을 적어요.' },
      { name: '다음 주 할 일', rule: { t: 'list', min: 1 }, ask: '다음 주 할 일을 적어요.' },
      { name: '지표', rule: { t: 'number' }, ask: '지표는 숫자로 써요 (처리 건수 · 실패율 · 지연).' },
      { name: '이슈 · 도움 필요', rule: { t: 'text' }, ask: '막힌 것을 적어요. 없으면 "없음".' },
    ],
    text: WEEKLY,
  },
]

export const templateByKind = Object.fromEntries(docTemplates.map((t) => [t.kind, t])) as Record<DocKind, DocTemplate>

/** The template a document was made from, by its first `# 종류:` line. */
export function kindOf(doc: string): DocKind | null {
  const first = doc.split('\n').find((l) => l.trim()) ?? ''
  const m = /^#\s+([^:：]+)[:：]/.exec(first.trim())
  return docTemplates.find((t) => t.title === m?.[1]?.trim())?.kind ?? null
}

export interface DocSection {
  name: string
  /** 1-based line of the `## ` heading. */
  line: number
  body: string
}

/** The `## ` sections of a document, in order. */
export function sectionsOf(doc: string): DocSection[] {
  const out: DocSection[] = []
  const lines = doc.split('\n')
  lines.forEach((l, i) => {
    const m = /^##\s+(.+?)\s*$/.exec(l)
    if (m) out.push({ name: m[1]!, line: i + 1, body: '' })
    else if (out.length) out[out.length - 1]!.body += l + '\n'
  })
  for (const s of out) s.body = s.body.trim()
  return out
}

/** Text the writer has not filled yet: TODO, or a `(…)` placeholder from the template. */
const BLANK = /TODO|\((?:프로젝트 이름|시스템 이름|회의 이름|팀 · 이름|이름(?:, 이름)?|YYYY-MM-DD[^)]*)\)/

/** Table rows of a section (header and `---` line left out), as cells. */
export function tableRows(body: string): { head: string[]; rows: string[][] } {
  const lines = body.split('\n').filter((l) => l.trim().startsWith('|'))
  const cells = (l: string) =>
    l
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim())
  if (!lines.length) return { head: [], rows: [] }
  const head = cells(lines[0]!)
  const rows = lines
    .slice(1)
    .filter((l) => !/^\|?\s*:?-{2,}/.test(l.trim()))
    .map(cells)
  return { head, rows }
}

const listItems = (body: string) =>
  body
    .split('\n')
    .map((l) => /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(l)?.[1]?.trim() ?? null)
    .filter((x): x is string => x !== null && x.length > 0)

export interface Finding {
  /** 1-based line, when the finding points at one. */
  line: number | null
  section: string | null
  text: string
}

export interface DocReview {
  kind: DocKind | null
  findings: Finding[]
  ok: boolean
}

/** Read a document as its template's reviewer would. No findings = 통과. */
export function checkDoc(doc: string): DocReview {
  const kind = kindOf(doc)
  if (!kind)
    return {
      kind,
      ok: false,
      findings: [
        {
          line: 1,
          section: null,
          text: `어떤 문서인지 모르겠어요. 첫 줄을 템플릿 제목으로 시작해요 (${docTemplates.map((t) => `# ${t.title}: …`).join(' · ')}).`,
        },
      ],
    }
  const tpl = templateByKind[kind]
  const findings: Finding[] = []
  const lines = doc.split('\n')
  const sections = sectionsOf(doc)
  const sectionAt = (line: number) => [...sections].reverse().find((s) => s.line <= line)?.name ?? null

  // Blanks anywhere: each line once.
  lines.forEach((l, i) => {
    if (BLANK.test(l))
      findings.push({
        line: i + 1,
        section: sectionAt(i + 1),
        text: i === 0 ? '제목을 채워요 (괄호 안 글을 실제 이름으로).' : `아직 안 채운 곳: ${l.trim()}`,
      })
  })

  // The `- 항목:` lines under the title.
  for (const label of tpl.meta) {
    const at = lines.findIndex((l) => new RegExp(`^\\s*-\\s*${label}\\s*:`).test(l))
    if (at < 0) findings.push({ line: null, section: null, text: `맨 위 "- ${label}:" 줄이 없어요.` })
    else if (!lines[at]!.split(/:\s*/).slice(1).join(':').trim())
      findings.push({ line: at + 1, section: null, text: `"${label}" 을 채워요.` })
  }
  const attendees = lines.find((l) => /^\s*-\s*참석자\s*:/.test(l))
  if (kind === 'minutes' && attendees && !BLANK.test(attendees) && attendees.split(/[,،、·]/).length < 2)
    findings.push({
      line: lines.indexOf(attendees) + 1,
      section: null,
      text: '참석자는 쉼표로 나눠 모두 적어요 (빠진 사람이 결정을 몰라요).',
    })

  for (const spec of tpl.sections) {
    const s = sections.find((x) => x.name === spec.name)
    if (!s) {
      findings.push({ line: null, section: spec.name, text: `"## ${spec.name}" 섹션이 없어요. ${spec.ask}` })
      continue
    }
    if (BLANK.test(s.body)) continue // already said line by line
    const say = (text: string, line = s.line) => findings.push({ line, section: spec.name, text })
    const words = s.body.replace(/[|\-:\s]/g, '')
    const r = spec.rule
    if (!words) say(spec.ask)
    else if (r.t === 'number' && !/\d/.test(s.body)) say(spec.ask)
    else if (r.t === 'list' && listItems(s.body).length < r.min) say(spec.ask)
    else if (r.t === 'risks') {
      const items = listItems(s.body)
      if (!items.length || items.some((x) => !/→|->|대응/.test(x))) say(spec.ask)
    } else if (r.t === 'also') {
      const line = s.body.split('\n').find((l) => l.trim().startsWith(r.label))
      const rest = line
        ?.trim()
        .slice(r.label.length)
        .replace(/^[\s:：]+/, '')
      if (!rest) say(r.why)
      else if (!s.body.replace(line!, '').trim()) say(spec.ask)
    } else if (r.t === 'table') {
      const { head, rows } = tableRows(s.body)
      const filled = rows.filter((row) => row.some((c) => c))
      if (filled.length < r.min || filled.some((row) => row.length < head.length || row.some((c) => !c))) say(spec.ask)
      else
        for (const col of r.dated) {
          const at = head.indexOf(col)
          if (at >= 0 && filled.some((row) => !/\d/.test(row[at] ?? ''))) {
            say(`"${col}" 칸은 날짜로 써요 (예: 03-02 ~ 03-06). "곧", "다음 주" 는 언제인지 사람마다 달라요.`)
            break
          }
        }
    }
  }
  return { kind, findings, ok: findings.length === 0 }
}

/** The review as text lines, the way `doccheck` prints it (`파일:줄  [섹션] 말`). */
export function reviewLines(name: string, review: DocReview): string[] {
  if (review.ok) return [`검토 통과: ${templateByKind[review.kind!].title} (${name})`]
  return [
    ...review.findings.map(
      (f) => `${name}${f.line ? `:${f.line}` : ''}  ${f.section ? `[${f.section}] ` : ''}${f.text}`,
    ),
    `고칠 곳 ${review.findings.length}개`,
  ]
}

/** A document cut at its `## ` headings, for the app's one-box-per-section editor. `joinDoc` puts it back exactly. */
export interface DocParts {
  /** Everything above the first `## ` (title and `- 항목:` lines); null when the text starts with a section. */
  head: string | null
  sections: { name: string; body: string }[]
}

export function splitDoc(text: string): DocParts {
  const lines = text.split('\n')
  const first = lines.findIndex((l) => /^##\s/.test(l))
  if (first < 0) return { head: text, sections: [] }
  const sections: DocParts['sections'] = []
  for (const l of lines.slice(first)) {
    const m = /^##\s+(.*)$/.exec(l)
    if (m) sections.push({ name: m[1]!, body: '' })
    else sections[sections.length - 1]!.body += '\n' + l
  }
  return { head: first ? lines.slice(0, first).join('\n') : null, sections }
}

export function joinDoc(parts: DocParts): string {
  const out: string[] = parts.head === null ? [] : [parts.head]
  for (const s of parts.sections) out.push(`## ${s.name}${s.body}`)
  return out.join('\n')
}
