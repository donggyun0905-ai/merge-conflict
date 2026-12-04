/**
 * What the player thinks when poking things in the office, at home or on the PC.
 * Pure flavor: nothing here changes the game. Each object gets a list of lines
 * built from the situation; clicking again shows the next one.
 */

export interface ReactionContext {
  /** Minutes since midnight. */
  clock: number
  day: number
  condition: number
  coffeeToday: number
  cash: number
  rank: string
  /** An emergency is running. */
  incident: boolean
  unread: number
  hasWork: boolean
  affinity: { angel: number; devil: number }
  /** Days until the next payday (0 = today). */
  payIn: number
}

export type TimeOfDay = 'dawn' | 'morning' | 'day' | 'evening' | 'night'

export function timeOfDay(clock: number): TimeOfDay {
  const h = clock / 60
  if (h < 7) return 'dawn'
  if (h < 12) return 'morning'
  if (h < 17) return 'day'
  if (h < 19.5) return 'evening'
  return 'night'
}

const hhmm = (m: number) => `${Math.floor(m / 60)}시간 ${m % 60}분`
const tired = (c: ReactionContext) => c.condition < 30

type Lines = (c: ReactionContext) => (string | false)[]

export const officeReactions: Record<string, Lines> = {
  clock: (c) => {
    const left = 18 * 60 - c.clock
    return [
      left > 0 ? `퇴근까지 ${hhmm(left)}… 시계가 멈춘 것 같다.` : '이미 퇴근 시간 지났다. 시계도 나도 야근 중.',
      c.clock < 12 * 60 && `점심까지 ${hhmm(12 * 60 - c.clock)}. 오늘 메뉴는 뭘까.`,
      '시계 초침 소리가 유난히 크게 들린다.',
      c.incident && '장애 중엔 시간이 두 배로 빨리 간다…',
    ]
  },
  window: (c) => {
    const t = timeOfDay(c.clock)
    return [
      t === 'morning' && '아침 햇살. 오늘은 커밋 메시지 오타 없이 가 보자.',
      t === 'day' && '날씨 좋다… 맑은 출근길 앱 미세먼지 지수는 몇일까.',
      t === 'evening' && '노을이 진다. 다른 건물도 아직 불이 켜져 있네.',
      (t === 'night' || t === 'dawn') && '밖이 깜깜하다. 이 시간까지 있는 건 나랑 서버뿐.',
      '저 건물 어딘가에도 git push 하는 사람이 있겠지.',
      '창밖을 3초 봤다. 눈이 좀 쉬었다.',
    ]
  },
  poster: () => [
    'AI · DATA · TRUST. …TRUST가 제일 어렵다.',
    '포스터 그래프가 우상향이다. 내 연봉도 좀.',
    '액자가 살짝 삐뚤어졌다. 고쳐 놓자.',
  ],
  books: (c) => [
    '「git log --oneline」 한 줄 요약이 제일 보기 편하다.',
    '「git diff --staged」 커밋 전에 한 번 더 확인.',
    '「SELECT 전에 WHERE부터 생각하기」 — 누가 메모를 붙여놨다.',
    '「DELETE 전엔 BEGIN;」 이 책 귀퉁이가 다 접혀 있다.',
    c.rank === '인턴' && '『주니어를 위한 SQL』. 아직 랩핑도 안 뜯었다.',
    '「main 브랜치에 직접 push 금지」 표지에 빨간 펜으로 써 있다.',
  ],
  shelfPlant: () => ['작은 화분. 이름을 붙여 줄까… "커밋이".', '잎이 반짝인다. 나보다 건강해 보인다.'],
  floorPlant: (c) => [
    '몬스테라가 오늘도 자란다. 나도 자라고 있겠지.',
    c.day > 10 && '입사 때보다 잎이 두 장 늘었다.',
    '잎을 만지니 먼지가 묻어난다. 누가 물은 주는 걸까.',
  ],
  deskPlant: () => ['책상 위 다육이. 물은 한 달에 한 번이면 된대.', '살짝 돌려 놓으니 햇빛을 더 받는다.'],
  mug: (c) => [
    c.coffeeToday > 0 ? '따뜻하다. 한 모금… 살 것 같다.' : '머그가 비어 있다. 카페 다녀올까?',
    c.coffeeToday >= 3 && '오늘만 세 잔째. 심장이 콩닥거린다.',
    '머그에 "다티부스 1주년" 이라고 써 있다.',
  ],
  lamp: () => ['딸깍.'],
  drawer: (c) => [
    '서랍 안: 볼펜 3자루, 포스트잇, 반쯤 남은 초코바.',
    c.cash < 30_000 ? '서랍에서 천 원짜리를 찾았다! …아, 영수증이다.' : '서랍 안에 사원증 예비 케이스가 있다.',
    '서랍 깊숙이 "온보딩 체크리스트" 종이가 있다. 다 체크했나?',
  ],
  keyboard: (c) => [
    '타닥타닥. 손이 기억하는 단축키: Ctrl+C, Ctrl+V.',
    c.hasWork ? '키보드만 두드린다고 업무가 끝나진 않는다. 모니터를 보자.' : '할 일이 없을 땐 키보드 청소를.',
    'Esc 키가 반들반들하다. 많이 도망쳤구나.',
  ],
  chair: (c) => [
    '의자를 한 바퀴 돌렸다. 기분 전환 완료.',
    tired(c) ? '의자에 등을 기대니 그대로 잠들 것 같다.' : '허리를 펴고 앉았다. 자세가 반이다.',
  ],
  player: (c) => [
    tired(c) ? '눈이 감긴다… 커피가 필요해.' : '쭉— 기지개를 켰다.',
    c.unread > 0 ? `안 읽은 메시지 ${c.unread}개. 모른 척할 수는 없다.` : '메신저가 조용하다. 폭풍 전야일까.',
    c.payIn === 0 ? '오늘 월급날이다. 퇴근할 때 입금된다!' : `다음 주급까지 ${c.payIn}일.`,
    c.affinity.devil < 30 && '실장님 표정이 계속 떠오른다…',
    c.affinity.angel >= 80 && '팀장님이 아까 엄지척 해 줬다. 힘이 난다.',
  ],
}

export const homeReactions: Record<string, Lines> = {
  window: (c) => [
    timeOfDay(c.clock) === 'night' ? '도시 불빛이 반짝인다. 저 중에 몇 개는 야근 중이겠지.' : '아직 하늘이 밝다.',
    '오늘 하루도 끝났다. 내일 날씨는 맑았으면.',
  ],
  shelf: () => [
    '책장 맨 위 칸: 대학 때 전공책. 먼지가 쌓였다.',
    '「클린 코드」. 읽은 척만 3년째.',
    '공부할수록 책장이 채워진다.',
  ],
  bed: (c) => [
    c.clock >= 23 * 60 && '이미 늦었다. 늦게 자면 내일 컨디션이 덜 돌아온다.',
    tired(c) && '침대가 부른다… 오늘은 일찍 자자.',
    c.clock < 22 * 60 && !tired(c) && '아직 잘 시간은 아니다.',
    '베개가 폭신하다.',
  ],
  lamp: () => ['딸깍.'],
  laptop: (c) => [
    c.hasWork ? '노트북에 못 끝낸 업무가 떠 있다. 재택 야근…?' : '노트북. 사이드 프로젝트 하기 좋은 밤.',
    '노트북 팬이 조용히 돈다.',
  ],
  mug: () => ['집 머그엔 보리차. 카페인은 회사에서만.'],
}

export const desktopReactions: Record<string, Lines> = {
  wallpaper: () => ['DATIVUS 로고를 클릭했다. 아무 일도 일어나지 않았다.', '배경화면은 우클릭으로 바꿀 수 있다.'],
}

/** Clicks so far, per object, so repeated clicks walk through the lines. */
const seen: Record<string, number> = {}

export function pickLine(lines: Lines, ctx: ReactionContext, key: string): string {
  const options = lines(ctx).filter((l): l is string => !!l)
  if (!options.length) return '…'
  const i = seen[key] ?? 0
  seen[key] = i + 1
  return options[i % options.length]!
}
