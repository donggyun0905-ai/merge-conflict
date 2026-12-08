import { describe, expect, it } from 'vitest'
import { missionById } from '../missions'
import { placesOf, whereNote } from '../game/where'

describe('업무 카드 "볼 곳"', () => {
  const bus = missionById['bus-cache-timeout']!
  const logs = missionById['api-timeout-logs']!

  it('풀이에서 여는 파일과 그 폴더를 찾는다', () => {
    expect(placesOf(bus)).toEqual({ files: ['commute-app/src/BusService.java'], folders: ['commute-app/src'] })
  })

  it('명령으로 새로 만드는 결과 파일은 빼고, 절대 경로는 그대로 둔다', () => {
    const { files } = placesOf(logs)
    expect(files).toContain('/var/log/commute-api/app.log')
    expect(files).not.toContain('errors.txt')
  })

  it('인턴은 파일, 주니어는 폴더, 미들부터는 알려 주지 않는다', () => {
    expect(whereNote(bus, 'intern')).toEqual(['~/commute-app/src/BusService.java'])
    expect(whereNote(bus, 'junior')).toEqual(['~/commute-app/src'])
    expect(whereNote(bus, 'mid')).toEqual([])
    expect(whereNote(logs, 'junior')).toEqual(['/var/log/commute-api', '/srv/commute-api'])
  })
})
