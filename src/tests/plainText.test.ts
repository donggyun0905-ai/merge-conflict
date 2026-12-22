import { expect, it } from 'vitest'
import { plainText } from '../data/plainText'

it('목록 미리보기와 알림에는 강조 기호가 보이지 않는다', () => {
  expect(plainText('바탕화면 **그룹웨어** 로 `git status` 를 봐요')).toBe('바탕화면 그룹웨어 로 git status 를 봐요')
  expect(plainText('2 ** 3 은 그대로')).toBe('2 ** 3 은 그대로')
})
