import { afterEach, describe, expect, it } from 'vitest'
import { blackVoice, cast } from '../data/blackCast'
import { coworkerIds, farewells, helpRequests } from '../data/bond'
import { staffById } from '../data/staff'
import { voiceOf, voices } from '../data/voices'

const all = (id: (typeof coworkerIds)[number]) => {
  const v = voices[id]
  return [
    v.hint('H'),
    v.tip('cmd'),
    v.look('T'),
    v.secret,
    v.notMine('누구'),
    v.idle,
    v.outro,
    ...v.news,
    v.later,
    v.liked('Tech'),
    v.hard('L', 'how'),
    v.noHard,
  ]
}

describe('본사 동료들의 말투', () => {
  afterEach(() => {
    cast.black = false
  })

  it('동료마다 말투가 있고, 서로 겹치지 않는다', () => {
    for (const id of coworkerIds) {
      expect(voices[id].persona.length).toBeGreaterThan(20)
      expect(staffById[id].talk!.length).toBeGreaterThanOrEqual(5)
    }
    // Two people never say the same thing in the same moment.
    for (const key of ['idle', 'secret', 'intro'] as const) {
      const lines = coworkerIds.map((id) => voices[id][key])
      expect(new Set(lines).size).toBe(lines.length)
    }
  })

  it('힌트 · 명령어 · 이름은 말투가 바뀌어도 그대로 들어간다', () => {
    for (const id of coworkerIds) {
      const v = voices[id]
      expect(v.hint('`git status` 부터')).toContain('`git status` 부터')
      expect(v.tip('ls -la')).toContain('`ls -la`')
      expect(v.notMine('플랫폼팀 최유나 선임')).toContain('최유나')
      expect(v.liked('DuckDB')).toContain('DuckDB')
      expect(v.hard('첫 단계', '`du -sh *` 부터 해 보세요')).toContain('`du -sh *`')
    }
  })

  it('게임 화면에 이모지는 없다', () => {
    const pictograph = /\p{Extended_Pictographic}/u
    for (const id of coworkerIds) {
      for (const line of [...all(id), ...staffById[id].talk!, farewells[id]]) expect(line).not.toMatch(pictograph)
    }
    for (const r of helpRequests) expect([r.ask, r.thanks, r.wrong].join(' ')).not.toMatch(pictograph)
  })

  it('블랙기업에서는 본사 말버릇이 따라오지 않는다', () => {
    cast.black = true
    expect(voiceOf('park').hint('H')).toBe('아, 그거요. H')
    expect(blackVoice('park', '아 그거 ㅋㅋ 헐 대박 `ls` 쳐요ㅠㅠ')).not.toMatch(/ㅋ|ㅠ|헐|대박/)
    expect(blackVoice('park', '아 그거 ㅋㅋ `ls` 쳐요')).toContain('`ls`')
    cast.black = false
    expect(voiceOf('park').hint('H')).toContain('ㅋㅋ')
  })
})
