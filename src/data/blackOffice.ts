import { balance } from '../config/balance'
import type { ReactionContext } from './reactions'

/**
 * The subsidiary's office on the 블랙기업 path (OfficeScene draws it): blinds down, a quota poster,
 * grey binders, the last person's box, paper cups and energy drinks. What the player thinks when
 * poking things there.
 */

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** The sticker under the clock: when the day ends here. */
export const workEndText = hhmm(balance.black.workEnd)

type Lines = (c: ReactionContext) => (string | false)[]

/** Thoughts in the subsidiary's office (they replace the head office's for the same things). */
export const blackOfficeReactions: Record<string, Lines> = {
  window: (c) => [
    '블라인드가 3분의 2쯤 내려와 있다. 올리면 "모니터 반사된다"고 누가 다시 내린다.',
    '휘어진 블라인드 사이로 바깥이 조금 보인다. 밖에도 사람이 산다.',
    c.clock >= balance.black.workEnd ? '창밖 건물들은 다 불이 꺼졌다. 여기만 환하다.' : false,
  ],
  poster: () => [
    '"목표 200%". 작년 목표가 뭐였는지는 아무도 모른다.',
    '"퇴근은 일이 끝나면". 일은 끝나지 않는다.',
    '그래프가 내려가고 있다. 포스터를 거꾸로 붙인 건 아닐까.',
  ],
  clock: (c) => [
    `시계 밑 메모: "퇴근 ${workEndText}". 손글씨 위에 누가 "(예정)"을 덧붙였다.`,
    c.clock < 9 * 60 ? '아직 9시 전인데 다들 와 있다.' : false,
    c.clock >= balance.black.workEnd ? '퇴근 시간이 지났다. 아무도 일어나지 않는다.' : false,
  ],
  books: () => [
    '회색 바인더. "업무 매뉴얼 v3 (최종)(진짜최종)".',
    '바인더 안에 전임자가 남긴 포스트잇: "이거 다 틀림".',
  ],
  papers: () => [
    '출력해 둔 요구사항이 쌓여 있다. 맨 위 장이 제일 최신은 아니다.',
    '서류 더미가 기울었다. 건드리지 말자.',
  ],
  box: () => [
    '"전임자 짐" 상자. 3달째 여기 있다.',
    '상자 안에 사원증 목걸이와 위장약이 들어 있다.',
    '전임자는 어디로 갔을까. 아무도 말해 주지 않는다.',
  ],
  cups: (c) => [
    c.coffeeToday > 0 ? '오늘 마신 커피 컵이 하나 더 늘었다.' : '어제 마신 종이컵이 아직 그대로다.',
    '종이컵 탑. 치우면 오늘 몇 잔 마셨는지 모르게 된다.',
  ],
  cans: (c) => [
    '에너지 드링크 세 캔. 하나는 아직 안 땄다. 비상용이다.',
    c.condition < 40
      ? '하나 더 딸까… 아니다. 심장이 벌써 빠르다.'
      : '캔을 흔들어 봤다. 빈 줄 알았는데 조금 남아 있었다.',
  ],
  chair: () => [
    '의자 바퀴 하나가 헛돈다. 신청서는 3주째 결재 대기.',
    '등받이가 뒤로 젖혀지지 않는다. 쉬지 말라는 뜻일까.',
  ],
  drawer: () => [
    '서랍 안: 두통약, 칫솔, 여벌 양말. 여기서 자는 사람이 있다.',
    '서랍이 끝까지 안 열린다. 누가 뭘 끼워 뒀다.',
  ],
}
