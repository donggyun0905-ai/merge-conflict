import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import lessons from '../data/lessons.json'
import { chapters } from '../data/textbook'

const dir = join(__dirname, '../../public/lessons')
const used = chapters.flatMap((c) => c.blocks.flatMap((b) => ('video' in b ? [b.video] : [])))

describe('위키 교육 영상', () => {
  it('장에 넣은 영상은 목록에 있고, 목록의 영상은 모두 어느 장에 있다', () => {
    expect(new Set(used)).toEqual(new Set(Object.keys(lessons)))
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
