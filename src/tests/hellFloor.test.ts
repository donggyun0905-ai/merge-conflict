import { expect, it } from 'vitest'
import { cast } from '../data/blackCast'
import { hellMini } from '../data/hellMini'
import { blackFloorPeople } from '../data/officeLife'
import { hellMiniUrl } from '../game/hellArt'

it('헬티부스 층의 모두에게 작은 그림과 자리 값이 있고, 다른 회사에서는 나오지 않는다', () => {
  cast.black = true
  for (const id of blackFloorPeople) {
    expect(hellMiniUrl(id), id).toBeTruthy()
    expect(hellMini[id], id).toBeTruthy()
  }
  cast.black = false
  expect(hellMiniUrl('park')).toBeUndefined()
})
