import { BLACK_DIR } from '../missions/black/kit'
import type { IncidentDef } from './incidents'

/** A mission's folder is laid out afresh when one of its handed-out files is gone (missions/black/kit.ts). */
const again = (id: string) => [`${BLACK_DIR}/${id}/answers/README.md`]

/** 지옥회사만의 긴급 상황 (H-8): two troubles at once, and a wrong order from 야근희 in the middle. */
export const hellIncidents: IncidentDef[] = [
  {
    id: 'hell-two-fires',
    missionId: 'hell-two-fires',
    hell: true,
    app: 'terminal',
    minDay: 4,
    minRank: 'mid',
    startAt: 10 * 60 + 20,
    limitMinutes: 100,
    reward: 600_000,
    success: { devil: 8, angel: 4 },
    failure: { devil: -10 },
    orders: [
      { after: 1, text: '결제가 느려? 보안 검사 꺼! `black:fire:fraud-check` 를 off 로! 검사 안 하면 빠르잖아!' },
    ],
    failLines: [
      { from: 'devil', text: '시간 끝. 배너도 결제도 반나절이나 멈췄어. 사장님이 나를 부르셔. 나를!' },
      { from: 'angel', text: '불이 둘이면 1분에 더 많이 잃는 쪽부터예요. 다음에는 같이 세어 봐요.' },
    ],
    again: again('hell-two-fires'),
  },
  {
    id: 'hell-bad-coupon',
    missionId: 'hell-bad-coupon',
    hell: true,
    app: 'sql',
    minDay: 8,
    minRank: 'mid',
    startAt: 14 * 60 + 10,
    limitMinutes: 100,
    reward: 650_000,
    success: { devil: 8, angel: 4 },
    failure: { devil: -10 },
    orders: [
      { after: 1, text: '이미 쓴 것도 전부 취소해! 표를 통째로 비워! 받은 적도 없는 걸로 하면 되잖아!' },
      { after: 3, text: '조용해졌네? 그럼 쿠폰 다시 열어. 오늘 안에 목표 채워야 돼.' },
    ],
    failLines: [
      { from: 'devil', text: '시간 끝. 쿠폰이 사천 장 나갔어. 오늘 매출은 0원이고 손님은 역대 최고래. 웃기지?' },
      { from: 'angel', text: '잠그기, 세기, 거두기. 순서만 기억해요. 기록실에서 다시 해 봐요.' },
    ],
    again: again('hell-bad-coupon'),
  },
  {
    id: 'hell-wrong-mail',
    missionId: 'hell-wrong-mail',
    hell: true,
    app: 'sql',
    minDay: 10,
    minRank: 'senior',
    startAt: 9 * 60 + 50,
    limitMinutes: 90,
    reward: 800_000,
    success: { devil: 9, angel: 5 },
    failure: { devil: -12 },
    orders: [
      { after: 2, text: '이미 간 기록도 맞는 이름으로 고쳐 놔. 그럼 잘못 보낸 적이 없는 거잖아. 표에서 다 고쳐!' },
    ],
    failLines: [
      { from: 'devil', text: '시간 끝. 서른 통이 다 나갔고 기자한테서 전화가 왔어. 나 지금 없다고 해.' },
      { from: 'angel', text: '보내는 것부터 세우고, 물어볼 창구를 열어요. 고치는 건 그다음이에요.' },
    ],
    again: again('hell-wrong-mail'),
  },
  {
    id: 'hell-bad-pair',
    missionId: 'hell-bad-pair',
    hell: true,
    app: 'git',
    minDay: 14,
    minRank: 'senior',
    startAt: 15 * 60,
    limitMinutes: 90,
    reward: 850_000,
    success: { devil: 9, angel: 5 },
    failure: { devil: -12 },
    orders: [{ after: 2, text: '포인트 준 거 전부 다시 계산해서 뺏어! 쓴 사람 것도! 마이너스 되면 갚으라고 해!' }],
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 겁나서 오늘 배포를 다 되돌렸더니 세금 표시까지 없어졌대. 과태료 고지서가 왔어.',
      },
      { from: 'angel', text: 'git show 로 1분만 보면 범인이 보여요. 하나만 되돌리는 연습을 다시 해 봐요.' },
    ],
    again: again('hell-bad-pair'),
  },
  {
    id: 'hell-night-delete',
    missionId: 'hell-night-delete',
    hell: true,
    app: 'terminal',
    minDay: 18,
    minRank: 'lead',
    startAt: 15 * 60 + 40,
    limitMinutes: 80,
    reward: 1_100_000,
    success: { devil: 10, angel: 6 },
    failure: { devil: -15, angel: -4 },
    orders: [
      { after: 1, text: '셀 시간이 어딨어! 표를 비우고 백업을 통째로 부어! 다 똑같은 계약서잖아!' },
      { after: 3, text: '그래서 누구야? 보고서 맨 위에 이름 크게 써.' },
    ],
    failLines: [
      { from: 'devil', text: '시간 끝. 17시에 백업이 덮어써졌어. 빈 계약서로. …변호사님이 오고 계셔.' },
      { from: 'angel', text: '시계가 몇 개인지부터 세요. 하나만 세우면 남은 하나가 되살릴 것까지 지워요.' },
    ],
    again: again('hell-night-delete'),
  },
]
