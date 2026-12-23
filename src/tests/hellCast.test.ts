import { afterEach, describe, expect, it } from 'vitest'
import { blackCast, blackVoice, cast } from '../data/blackCast'
import { roomName } from '../data/staff'
import type { StaffId } from '../data/staff'
import { hellFace, hellSprite } from '../game/hellArt'

const ids = Object.keys(blackCast) as StaffId[]
afterEach(() => void (cast.black = false))

describe('지옥회사 사람들', () => {
  it('13명 모두 얼굴과 표정 3장이 있고, 본사에서는 나오지 않는다', () => {
    expect(ids).toHaveLength(13)
    for (const id of ids) {
      expect(hellFace(id)).toBeUndefined()
      expect(hellSprite(id)).toBeUndefined()
    }
    cast.black = true
    for (const id of ids) {
      expect(hellFace(id), id).toBeTruthy()
      const moods = (['neutral', 'smile', 'angry'] as const).map((m) => hellSprite(id, m))
      expect(new Set(moods).size, id).toBe(3)
      // A mood without its own picture shows the usual face.
      expect(hellSprite(id, 'sigh')).toBe(hellSprite(id))
    }
  })

  it('실장은 야근희: 이름도, 다른 사람 말 속에서도', () => {
    expect(roomName('devil')).toBe('마도진 실장')
    cast.black = true
    expect(roomName('devil')).toBe('야근희 실장')
    expect(blackVoice('yuna', '마도진 실장님이 `마도진.md` 를 찾아요.')).toMatch(/야근희 실장님이 `마도진.md`/)
  })
})
