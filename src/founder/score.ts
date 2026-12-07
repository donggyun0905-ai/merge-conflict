import type { TemplateId } from '../data/notes'
import { tagsOf } from '../notes/markdown'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { judgeBehavior, judgeTests } from './judge'
import type { BehaviorScore, TestsScore } from './judge'
import type { FounderTopic } from './types'

/**
 * The automatic 80 points of a founder project (docs/FOUNDER.md 4~5장): 동작 30 · 테스트 15 ·
 * 코드 품질 15 · 문서 10 · 기록 10. The other 20 (설계 · 완성도) come from the AI review, later.
 */

export const STARTUP_DIR = `${HOME}/startup`
export const projectDir = (t: FounderTopic) => `${STARTUP_DIR}/${t.id}`

export interface Check {
  label: string
  ok: boolean
  points: number
}

const earned = (checks: Check[]) => checks.reduce((s, c) => s + (c.ok ? c.points : 0), 0)

// ── 코드 품질 15 ──

/** Each `def` and the lines of its body. */
function functions(code: string): { name: string; lines: number; documented: boolean }[] {
  const lines = code.split('\n')
  const out: { name: string; lines: number; documented: boolean }[] = []
  lines.forEach((line, i) => {
    const m = /^(\s*)def\s+(\w+)/.exec(line)
    if (!m) return
    const indent = m[1]!.length
    let end = i + 1
    while (end < lines.length) {
      const l = lines[end]!
      if (l.trim() && l.length - l.trimStart().length <= indent) break
      end++
    }
    const next = lines.slice(i + 1).find((l) => l.trim())
    out.push({ name: m[2]!, lines: end - i, documented: !!next && /^\s*("""|''')/.test(next) })
  })
  return out
}

export function qualityChecks(t: FounderTopic, code: string): Check[] {
  const lines = code.split('\n')
  if (t.lang === 'sql') {
    const noComments = code.replace(/--.*$/gm, '')
    return [
      { label: '기본 키 (PRIMARY KEY)', ok: /\bprimary\s+key\b/i.test(noComments), points: 4 },
      { label: '외래 키 (REFERENCES)', ok: /\breferences\b/i.test(noComments), points: 4 },
      {
        label: `계약의 뷰 이름 (${t.views.join(', ')})`,
        ok: t.views.every((v) => new RegExp(`create\\s+(or\\s+replace\\s+)?view\\s+${v}\\b`, 'i').test(noComments)),
        points: 4,
      },
      { label: 'SELECT * 쓰지 않기', ok: !/select\s+\*/i.test(noComments), points: 3 },
    ]
  }
  const fns = functions(code)
  return [
    { label: '함수마다 설명(docstring)', ok: fns.length > 0 && fns.every((f) => f.documented), points: 3 },
    { label: '한 줄 100자 이하', ok: lines.every((l) => [...l].length <= 100), points: 2 },
    { label: 'TODO · NotImplementedError 남기지 않기', ok: !/TODO|NotImplementedError/.test(code), points: 2 },
    { label: '디버깅용 print 남기지 않기', ok: !/^\s*print\(/m.test(code), points: 2 },
    { label: '함수 하나 40줄 이하', ok: fns.every((f) => f.lines <= 40), points: 2 },
    { label: '맨 except: 쓰지 않기', ok: !/^\s*except\s*:/m.test(code), points: 2 },
    { label: '함수 이름은 snake_case', ok: fns.every((f) => /^_?[a-z][a-z0-9_]*$/.test(f.name)), points: 2 },
  ]
}

// ── 문서 10 ──

/** Headings (## or ###) and the text under each. */
function sections(md: string): { title: string; body: string }[] {
  const out: { title: string; body: string }[] = []
  for (const line of md.split('\n')) {
    const h = /^#{2,3}\s+(.*)$/.exec(line)
    if (h) out.push({ title: h[1]!.trim(), body: '' })
    else if (out.length) out[out.length - 1]!.body += line + '\n'
  }
  return out
}

export function docsChecks(readme: string): Check[] {
  const lines = readme.split('\n')
  const titleAt = lines.findIndex((l) => /^#\s+\S/.test(l))
  const intro = (titleAt === -1 ? [] : lines.slice(titleAt + 1))
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#'))
  const secs = sections(readme)
  const under = (re: RegExp) => secs.filter((s) => re.test(s.title))
  const hasCode = (b: string) => /```[\s\S]*?```/.test(b)
  return [
    { label: '제목 다음에 한 줄 소개', ok: !!intro && intro.length >= 10 && !intro.startsWith('```'), points: 2 },
    { label: '실행 방법 (제목 + 코드 블록)', ok: under(/실행|설치|시작/).some((s) => hasCode(s.body)), points: 2 },
    {
      label: '사용 예시 (제목 + 코드 블록 또는 표)',
      ok: under(/예시|사용/).some((s) => hasCode(s.body) || /^\s*\|.*\|\s*$/m.test(s.body)),
      points: 2,
    },
    {
      label: '설계 결정 (설계 제목 또는 ADR 링크)',
      ok: under(/설계/).length > 0 || /\[\[[^\]]+\]\]|ADR/.test(readme),
      points: 2,
    },
    { label: '한계와 다음 할 일 (제목)', ok: under(/한계|다음 할 일|앞으로/).length > 0, points: 2 },
  ]
}

// ── 기록 10 ──

export interface NoteLike {
  title: string
  body: string
  template: TemplateId
  created: number
}

/** A section of a note is filled when it has words of its own, not just the template's labels. */
function filled(body: string, heading: string): boolean {
  const sec = sections(body).find((s) => s.title.startsWith(heading))
  if (!sec) return false
  const words = sec.body
    .split('\n')
    .map((l) =>
      l
        .trim()
        .replace(/^[-*]\s*(\[[ x]\]\s*)?/, '')
        .replace(/^[^:|]{1,12}:\s*/, ''),
    )
    .filter((l) => l && !/^\|?[\s|:-]*\|?$/.test(l) && !/^\|\s*[AB]\s*\|/.test(l))
    .join('')
  return words.length >= 5
}

export function recordChecks(notes: NoteLike[], tag: string): Check[] {
  const mine = notes.filter((n) => tagsOf(n.body).includes(tag.toLowerCase()))
  const logDays = new Set(mine.filter((n) => n.template === 'devlog').map((n) => n.created)).size
  const adrs = mine.filter(
    (n) => n.template === 'adr' && ['맥락', '결정', '결과'].every((h) => filled(n.body, h)),
  ).length
  const troubles = mine.filter((n) => n.template === 'trouble').length
  return [
    { label: `개발일지 5일 이상 (지금 ${Math.min(logDays, 5)}일)`, ok: logDays >= 5, points: 4 },
    { label: `ADR 2개 이상, 맥락 · 결정 · 결과를 채워서 (지금 ${Math.min(adrs, 2)}개)`, ok: adrs >= 2, points: 4 },
    { label: '트러블슈팅 1개 이상', ok: troubles >= 1, points: 2 },
  ]
}

// ── 합계 ──

export interface ProjectScore {
  behavior: BehaviorScore
  tests: TestsScore
  quality: Check[]
  docs: Check[]
  records: Check[]
  points: { behavior: number; tests: number; quality: number; docs: number; records: number }
  /** The automatic part, out of 80. */
  auto: number
}

export interface ProjectFiles {
  code: string
  tests: string
  readme: string
}

/** The project's files as they are on the disk now (missing ones read as empty). */
export async function readProject(disk: Disk, t: FounderTopic): Promise<ProjectFiles> {
  const read = (name: string) => disk.readText(`${projectDir(t)}/${name}`).catch(() => '')
  return { code: await read(t.codeFile), tests: await read(t.testsFile), readme: await read('README.md') }
}

export async function scoreProject(
  disk: Disk,
  t: FounderTopic,
  files: ProjectFiles,
  notes: NoteLike[],
): Promise<ProjectScore> {
  const behavior = await judgeBehavior(disk, t, files.code)
  const tests = await judgeTests(disk, t, files.code, files.tests)
  const quality = qualityChecks(t, files.code)
  const docs = docsChecks(files.readme)
  const records = recordChecks(notes, t.tag)
  const points = {
    behavior: behavior.points,
    tests: tests.points,
    // Neat code that does nothing is not quality: it counts once something works.
    quality: behavior.points > 0 ? earned(quality) : 0,
    docs: earned(docs),
    records: earned(records),
  }
  const auto = Object.values(points).reduce((a, b) => a + b, 0)
  return { behavior, tests, quality, docs, records, points, auto }
}
