import { computed } from 'vue'
import { WEEKDAYS, dateOfDay } from '../data/calendar'
import { dailyById } from '../data/daily'
import { NOTES_MAX_CHARS, NOTES_MAX_COUNT, NOTES_REVIEW_CAP, templateById } from '../data/notes'
import type { TemplateId } from '../data/notes'
import { missionById } from '../missions'
import { linksOf, tagsOf } from '../notes/markdown'
import { zip } from '../notes/zip'
import type { ZipFile } from '../notes/zip'
import { on } from './events'
import { say, store } from './store'

/**
 * 개발 노트: the player's own notes, kept in the save (so each slot has its own and they travel
 * with the cloud save). Markdown with [[links]], #tags and templates; exported as an Obsidian vault.
 */
export interface Note {
  id: string
  title: string
  body: string
  template: TemplateId
  /** Working day it was written / last changed. */
  created: number
  updated: number
}

const sizeOf = (n: Pick<Note, 'title' | 'body'>) => n.title.length + n.body.length

/** Characters used by all notes, against NOTES_MAX_CHARS. */
export const notesUsed = computed(() => store.notes.items.reduce((s, n) => s + sizeOf(n), 0))

export function dateLabel(day: number): string {
  const d = dateOfDay(day)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.year}-${pad(d.month)}-${pad(d.date)} (${WEEKDAYS[d.weekday]})`
}

/** What happened at work today, as link lines for a template. */
export function todaysLinks(day = store.career.day): string[] {
  const lines: string[] = []
  const seen = new Set<string>()
  const add = (line: string, key: string) => {
    if (seen.has(key)) return
    lines.push(line)
    seen.add(key)
  }
  for (const [id, r] of Object.entries(store.records))
    if (r.doneAt.startsWith(`Day ${day} `) && missionById[id])
      add(`- [[업무:${id}|${missionById[id]!.title.trim()}]] 끝냄`, id)
  const current = store.work.current
  if (current && missionById[current] && !store.records[current])
    add(`- [[업무:${current}|${missionById[current]!.title.trim()}]] 진행 중`, current)
  if (store.daily.day === day)
    for (const it of store.daily.items) {
      const t = dailyById[it.id]
      if (t) add(`- [[문제:${it.id}|${t.title}]] ${it.done ? '풀었음' : '못 풀었음'}`, it.id)
    }
  return lines
}

/** A new note from a template (it opens at the top of the list). Returns it, or why not. */
export function createNote(template: TemplateId = 'blank'): Note | string {
  if (store.notes.items.length >= NOTES_MAX_COUNT) return `노트는 ${NOTES_MAX_COUNT}개까지예요.`
  const t = templateById[template]
  const day = store.career.day
  const ctx = { day, date: dateLabel(day), links: todaysLinks(day) }
  const note: Note = {
    id: `n${++store.notes.seq}`,
    title: t.title(ctx),
    body: t.body(ctx),
    template,
    created: day,
    updated: day,
  }
  if (notesUsed.value + sizeOf(note) > NOTES_MAX_CHARS) return '노트 저장 공간이 꽉 찼어요. 오래된 노트를 지워 주세요.'
  store.notes.items.unshift(note)
  return note
}

/** Change a note's title and text. Returns why not (space), or null. */
export function updateNote(id: string, change: { title?: string; body?: string }): string | null {
  const n = store.notes.items.find((x) => x.id === id)
  if (!n) return '없는 노트예요.'
  const next = { title: change.title ?? n.title, body: change.body ?? n.body }
  if (sizeOf(next) > sizeOf(n) && notesUsed.value - sizeOf(n) + sizeOf(next) > NOTES_MAX_CHARS)
    return '노트 저장 공간이 꽉 찼어요.'
  n.title = next.title
  n.body = next.body
  n.updated = store.career.day
  return null
}

export function deleteNote(id: string) {
  store.notes.items = store.notes.items.filter((n) => n.id !== id)
}

const norm = (s: string) => s.trim().toLowerCase()

export function noteByTitle(title: string): Note | undefined {
  return store.notes.items.find((n) => norm(n.title) === norm(title))
}

/** Notes that link to this one with [[its title]]. */
export function backlinks(note: Note): Note[] {
  return store.notes.items.filter((n) => n.id !== note.id && linksOf(n.body).some((l) => norm(l) === norm(note.title)))
}

/** Every tag with how many notes use it, most used first. */
export const allTags = computed(() => {
  const count = new Map<string, number>()
  for (const n of store.notes.items) for (const t of tagsOf(n.body)) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, n]) => ({ tag, n }))
})

/** Notes matching the search words (title or text) and tag. */
export function searchNotes(query: string, tag: string | null = null): Note[] {
  const words = norm(query).split(/\s+/).filter(Boolean)
  return store.notes.items.filter(
    (n) =>
      (!tag || tagsOf(n.body).includes(tag)) &&
      words.every((w) => norm(n.title).includes(w) || norm(n.body).includes(w)),
  )
}

// ── Export ──

/** A file name Obsidian and every OS accept. */
export function fileNameOf(title: string): string {
  const name = title
    .replace(/[\\/:*?"<>|#^[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return name || '제목 없음'
}

/** A note as Obsidian markdown: front matter, links into the game turned into plain text. */
export function noteMarkdown(n: Note): string {
  const tags = tagsOf(n.body)
  const front = ['---', `created: ${dateLabel(n.created).slice(0, 10)}`, `day: ${n.created}`]
  if (tags.length) front.push(`tags: [${tags.join(', ')}]`)
  front.push('---', '')
  const body = n.body.replace(
    /\[\[(업무|장애|문제):([^\]|]+)(?:\|([^\]]+))?\]\]/g,
    (_, kind, id, label) => `${kind}: ${(label ?? id).trim()}`,
  )
  return `${front.join('\n')}# ${n.title}\n\n${body}\n`
}

export function exportFiles(notes: Note[] = store.notes.items): ZipFile[] {
  const used = new Set<string>()
  return notes.map((n) => {
    const base = fileNameOf(n.title)
    let name = base
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} ${i}`
    used.add(name.toLowerCase())
    return { name: `개발노트/${name}.md`, text: noteMarkdown(n) }
  })
}

/** Download every note as a .zip (a folder Obsidian opens as a vault). */
export function downloadNotes() {
  const bytes = zip(exportFiles())
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `개발노트-Day${store.career.day}.zip`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ── In the game ──

/** Review points: one per day this quarter with a 개발일지 or ADR written, up to the cap. */
export function notesReviewPoints(): number {
  const from = store.review.quarter.startDay
  const days = new Set(
    store.notes.items
      .filter((n) => (n.template === 'devlog' || n.template === 'adr') && n.created >= from)
      .map((n) => n.created),
  )
  return Math.min(NOTES_REVIEW_CAP, days.size)
}

/** Devlogs written on this many different days get a word from 한결 (once each). */
export const DEVLOG_MILESTONES = [1, 5, 10, 20, 40]

export function installNotesRules() {
  on('day.ended', ({ day }) => {
    const said = store.notes.said
    const devlogDays = new Set(store.notes.items.filter((n) => n.template === 'devlog').map((n) => n.created))
    const wroteToday = store.notes.items.find((n) => n.template === 'devlog' && n.created === day)
    const milestone = DEVLOG_MILESTONES.find((m) => devlogDays.size === m && !said.includes(`devlog-${m}`))
    if (wroteToday && milestone) {
      said.push(`devlog-${milestone}`)
      say(
        'angel',
        milestone === 1
          ? `「${wroteToday.title}」 읽어 봤어요. 이렇게 매일 남기면 분기 평가 때 큰 힘이 돼요!`
          : `개발일지가 벌써 ${milestone}일 치예요. 꾸준함이 제일 어려운데, 대단해요.`,
      )
    }
    const adr = store.notes.items.find((n) => n.template === 'adr' && n.created === day)
    if (adr && !said.includes('adr-1')) {
      said.push('adr-1')
      say('devil', `「${adr.title}」 봤다. 선택지를 비교해서 남긴 건 좋아. 결정의 결과도 나중에 꼭 적어.`)
    }
  })
}
