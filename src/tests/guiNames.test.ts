import { describe, expect, it } from 'vitest'
import { hardMissions } from '../data/hard'
import { missions } from '../missions'
import { apps } from '../os/windows'

/**
 * A hint for the apps has to say the name that is on the icon: "Git 앱" sent the player looking for
 * an app that is called 소스 제어 (found by playing the trainings on the screen).
 */
const names = apps.map((a) => a.name)
/** Bold words that are not an app: a part of one. */
const PARTS = ['폴더 패널', '명령 잇기']

describe('앱으로 하는 힌트', () => {
  it('바탕화면에 있는 이름으로 앱을 부른다', () => {
    const wrong: string[] = []
    for (const m of [...missions, ...hardMissions])
      m.steps.forEach((s, i) => {
        const gui = 'gui' in s && typeof s.gui === 'string' ? s.gui : ''
        for (const [, bold] of gui.matchAll(/\*\*([^*]+)\*\*/g))
          if (!names.includes(bold!) && !PARTS.includes(bold!)) wrong.push(`${m.id}/${i + 1}번째 단계: ${bold}`)
        if (/Git\*?\*? 앱|에디터(?! 탭)/.test(gui.replaceAll('ERD 편집기', '')))
          wrong.push(`${m.id}/${i + 1}번째 단계: ${gui.slice(0, 60)}`)
      })
    expect(wrong).toEqual([])
  })
})
