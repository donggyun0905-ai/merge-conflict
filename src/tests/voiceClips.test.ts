import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { actorScript, sayable, voiceCast } from '../audio/voiceCast'
import { allVoiceLines, clipKey, linesOf, voiceScenes } from '../audio/voiceLines'
import clips from '../data/voiceClips.json'
import { scoldScene } from '../data/discipline'
import { VOICE_SAMPLE, clipOf, playClip } from '../game/voice'

const manifest: Record<string, number> = clips

describe('성우 음성', () => {
  it('key 는 사람과 말로 정해지고 늘 같다', () => {
    expect(clipKey('angel', VOICE_SAMPLE)).toBe(clipKey('angel', ` ${VOICE_SAMPLE} `))
    expect(clipKey('angel', VOICE_SAMPLE)).not.toBe(clipKey('devil', VOICE_SAMPLE))
    expect(clipKey('angel', VOICE_SAMPLE)).toMatch(/^angel-[0-9a-f]{12}$/)
  })

  it('목록의 음성은 모두 파일이 있고, 지금 대사와 맞다 (바뀐 대사의 음성이 남지 않는다)', () => {
    const keys = new Set(allVoiceLines().map((l) => l.key))
    for (const [key, ms] of Object.entries(manifest)) {
      expect(keys.has(key), key).toBe(true)
      expect(existsSync(join(__dirname, '../../public/voice', `${key}.mp3`)), key).toBe(true)
      expect(ms).toBeGreaterThan(300)
    }
  })

  it('실장실 호출 · 팀장 칭찬 · 소리 설정은 모든 대사에 음성이 있다', () => {
    for (const s of voiceScenes().filter((x) => ['scold', 'praise', 'settings'].includes(x.id)))
      for (const l of linesOf(s)) expect(manifest[l.key], `${s.id} ${l.spoken}`).toBeGreaterThan(0)
    expect(clipOf('angel', VOICE_SAMPLE)).not.toBeNull()
  })

  it('바뀌는 이름이 든 대사는 이름 없이 녹음한 말로 찾는다', () => {
    const scene = scoldScene('db-drop', 'orders', { again: false, letter: false })
    const charge = scene.steps.find((s) => 'say' in s && s.text.includes('orders'))
    expect(charge && 'voice' in charge && charge.voice).toBeTruthy()
    expect(charge && 'voice' in charge && charge.voice).not.toContain('orders')
  })

  it('주인공은 목소리가 없다 (주인공 대사는 녹음하지 않는다)', () => {
    expect(voiceCast.player).toBeUndefined()
    expect(allVoiceLines().some((l) => l.who === 'player')).toBe(false)
  })

  it('사무실 말은 한국 회사식으로 읽고, 화면 글은 그대로 둔다', () => {
    expect(sayable('WHERE 없이 DB 를')).toBe('웨어 없이 디비를')
    expect(sayable('main 에 push 했죠')).toBe('메인에 푸시 했죠')
    expect(sayable('와 찐이다 ㅋㅋ 그럼 확정')).toBe('와 찐이다 그럼 확정')
    expect(sayable('WHEREVER main.ts')).toBe('WHEREVER main.ts')
    const line = allVoiceLines().find((l) => l.spoken.includes('WHERE'))!
    expect(line.spoken).toContain('WHERE')
    const script = actorScript(line, '장면')
    expect(script.endsWith(sayable(line.spoken))).toBe(true)
    expect(script).toContain(voiceCast[line.who]!.about)
  })

  it('소리를 켜기 전 (첫 클릭 전) 에는 음성을 틀지 않고 0 을 돌려준다', () => {
    expect(playClip('angel', VOICE_SAMPLE)).toBe(0)
  })
})
