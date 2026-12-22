import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import lessons from '../data/lessons.json'
import { interviewShelf, lessonCount, lessonGroups } from '../data/lessonShelf'
import { chapters } from '../data/textbook'

const dir = join(__dirname, '../../public/lessons')
const used = chapters.flatMap((c) => c.blocks.flatMap((b) => ('video' in b ? [b.video] : [])))

describe('위키 교육 영상', () => {
  it('영상은 모두 위키 장이나 면접 공부 칸에 있고, 거기 적힌 영상은 모두 목록에 있다', () => {
    const shelf = interviewShelf.flatMap((g) => g.ids)
    expect(new Set([...used, ...shelf])).toEqual(new Set(Object.keys(lessons)))
  })

  it('영상 모음에는 모든 영상이 한 번씩 있다', () => {
    const ids = lessonGroups.flatMap((g) => g.films.map((f) => f.id))
    expect([...ids].sort()).toEqual(Object.keys(lessons).sort())
    expect(lessonCount).toBe(ids.length)
  })

  it('영상 · 표지 · 자막 파일이 있고, 영상은 Cloudflare Pages 파일 한도 (25MB) 안', () => {
    for (const id of Object.keys(lessons)) {
      for (const ext of ['mp4', 'webp', 'vtt']) expect(existsSync(join(dir, `${id}.${ext}`)), `${id}.${ext}`).toBe(true)
      expect(statSync(join(dir, `${id}.mp4`)).size).toBeLessThan(25 * 1024 * 1024)
    }
  })

  it('자막은 시간 순서이고 겹치지 않는다', () => {
    for (const [id, film] of Object.entries(lessons)) {
      const vtt = readFileSync(join(dir, `${id}.vtt`), 'utf8')
      const sec = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
      const times = [...vtt.matchAll(/^(\S+) --> (\S+)$/gm)].flatMap((m) => [sec(m[1]!), sec(m[2]!)])
      expect(times.length, id).toBeGreaterThan(10)
      expect(times, id).toEqual([...times].sort((a, b) => a - b))
      expect(times.at(-1)!, id).toBeLessThanOrEqual(film.seconds + 1)
    }
  })
})
