import { balance } from '../../config/balance'
import type { CutCtx, CutsceneVariant } from '../../game/cutscene'
import { cutCtx } from '../../game/cutscene'
import type { ActorId, Place, SceneDef, SceneStep } from '../../game/scene'
import type { Season } from '../calendar'
import type { StaffId } from '../staff'
import type { CutsceneEntry } from './index'

/**
 * 점심 · 카페 · 탕비실 (STAGE8_PLAN.md 8-3): short everyday scenes, picked from pools by the rules
 * of game/cutscene.ts (no repeats, one a day per pool, short when seen before). The game decides who
 * came along and what was ordered (game/breaks.ts) and queues the variant's id with that as `arg`
 * (`with=park&also=yuna&menu=gukbap&short=1`); the album plays them again with a sample cast.
 *
 * Lines never name anyone (the speaker changes with who came), so they read right for everyone.
 */

export type MenuId = keyof typeof balance.lunch.menus
export const menuIds = Object.keys(balance.lunch.menus) as MenuId[]

/** The pools: one scene a day each. Meeting someone at the pantry has its own pool, so it can still come after a quiet visit. */
export type DailyPool = 'lunch' | 'cafe' | 'pantry' | 'pantry-meet'

export interface DailyVariant extends CutsceneVariant {
  pool: DailyPool
  title: string
  place: Place
  /** Who plays it in the album (the game passes the real ones). */
  sample?: Partial<Pick<CutCtx, 'with' | 'also' | 'menu'>>
}

/** What the queue carries: who came along, what was ordered, and whether to play short. */
export interface DailyArg {
  with?: StaffId
  also?: StaffId
  menu?: string
  short?: boolean
}

export function encodeArg(a: DailyArg): string {
  const parts: string[] = []
  if (a.with) parts.push(`with=${a.with}`)
  if (a.also) parts.push(`also=${a.also}`)
  if (a.menu) parts.push(`menu=${a.menu}`)
  if (a.short) parts.push('short=1')
  return parts.join('&')
}

export function parseArg(arg: string | undefined): DailyArg {
  const out: DailyArg = {}
  for (const part of (arg ?? '').split('&')) {
    const [k, v] = part.split('=')
    if (!v) continue
    if (k === 'with') out.with = v as StaffId
    else if (k === 'also') out.also = v as StaffId
    else if (k === 'menu') out.menu = v
    else if (k === 'short') out.short = v === '1'
  }
  return out
}

/**
 * One thing each person says over a meal or a cup, in their own way (their work, their habits).
 * Used when the scene has room for a word of theirs.
 */
export const smallTalk: Partial<Record<StaffId, string>> = {
  park: '오전에 고친 거 있잖아요, 커밋 세 개로 나눴어요. 손이 빠르면 뭐해요, 되돌릴 때 편해야죠.',
  seojun: '요즘 화면 하나 만들 때마다 접근성 검사를 돌려 봐요. 생각보다 빨간 줄이 많더라고요.',
  yuna: '오늘 배포는 조용했어요. 조용한 배포가 제일 좋은 배포예요.',
  sungho: '점심 먹고 백업 복구 연습 한 번 더 하려고요. 되살려 본 백업만 백업이라서요.',
  haneul: '어제 새벽 배치가 숫자 하나 틀렸다가, 검증 줄이 잡아 줬어요. 그 한 줄 넣길 잘했어요.',
  jaehyun: '캐시는 냉장고 같아요. 넣는 것보다 언제 버릴지를 정하는 게 더 어려워요.',
  jiyoon: '오늘은 밀린 메시지가 0 이에요. 이런 날은 괜히 더 불안하다니까요.',
  cto: '요즘 제일 궁금한 건 기술보다 사람이에요. 다들 무엇에서 막히는지.',
  taesik: '…디스크 사용량 그래프가 오늘은 평평해요. 좋은 날이에요.',
  bora: '아까 수상한 메일 하나 걸렀어요. 링크는 누르기 전에 주소부터 보시는 거, 아시죠?',
  eunbi: '이번 달 공지는 다섯 줄로 줄였어요! 읽어 주시면 진짜 기뻐요.',
}

const seasonLine: Record<Season, string> = {
  spring: '창밖 가로수에 벚꽃이 피었다. 오늘은 창가 자리가 인기다.',
  summer: '얼음이 가득한 아이스 아메리카노. 첫 모금에 정신이 든다.',
  autumn: '바람이 선선하다. 따뜻한 걸로 시킬걸 그랬나.',
  winter: '손이 얼어서 컵부터 감싸 쥐었다. 김이 안경 없이도 눈앞을 가린다.',
}

/** The person met, or someone to read lines for when the album has nobody. */
const who = (c: CutCtx): StaffId => c.with ?? 'park'
const menuName = (c: CutCtx) => balance.lunch.menus[(c.menu ?? 'gukbap') as MenuId]?.name ?? '국밥'

/** The opening of a scene: the place, the player, and who came along. */
function open(place: Place, c: CutCtx): SceneStep[] {
  const steps: SceneStep[] = [{ place }, { enter: 'player', at: 'left', from: 'left' }]
  if (c.with) steps.push({ enter: c.with, at: 'right', mood: 'smile' })
  if (c.also) steps.push({ enter: c.also, at: 'center' })
  return steps
}

const scene = (id: string, title: string, steps: SceneStep[]): SceneDef => ({ id, title, steps })
const say = (s: ActorId, text: string, mood?: 'smile' | 'surprised' | 'sigh'): SceneStep =>
  mood ? { say: s, text, mood } : { say: s, text }
/** Their own word, if they have one. */
const theirWord = (c: CutCtx): SceneStep[] => {
  const line = c.with ? smallTalk[c.with] : undefined
  return line ? [say(c.with!, line)] : []
}
/** The second person adds a word, if there is one. */
const alsoWord = (c: CutCtx, text: string): SceneStep[] => (c.also ? [say(c.also, text, 'smile')] : [])

const company = (c: CutCtx) => !!c.with
const alone = (c: CutCtx) => !c.with
const isMenu = (m: MenuId) => (c: CutCtx) => c.menu === m

// ── 점심 ──

const lunchPlace = (c: CutCtx): Place => (c.menu === 'store' ? 'street' : c.menu === 'salad' ? 'cafe' : 'restaurant')

export const lunchVariants: DailyVariant[] = [
  {
    pool: 'lunch',
    id: 'lunch-gukbap',
    title: '점심 · 국밥 한 그릇',
    place: 'restaurant',
    sample: { with: 'sungho', menu: 'gukbap' },
    when: (c) => company(c) && isMenu('gukbap')(c),
    long: (c) =>
      scene('lunch-gukbap', '점심', [
        ...open('restaurant', c),
        say(who(c), '여기 국밥은 깍두기가 맛있어요. 국물은 두 번째고요.', 'smile'),
        say('player', '그럼 깍두기부터 먹어 볼게요.'),
        ...theirWord(c),
        ...alsoWord(c, '저는 다대기 조금만 넣어 주세요. 오후에 졸려서요.'),
        say(who(c), '뜨끈한 거 먹으면 오후 회의도 버틸 만해요.'),
      ]),
    short: (c) =>
      scene('lunch-gukbap', '점심', [
        ...open('restaurant', c),
        say(who(c), '역시 깍두기는 여기가 제일이에요.', 'smile'),
      ]),
  },
  {
    pool: 'lunch',
    id: 'lunch-donkatsu',
    title: '점심 · 돈까스',
    place: 'restaurant',
    sample: { with: 'seojun', menu: 'donkatsu' },
    when: (c) => company(c) && isMenu('donkatsu')(c),
    long: (c) =>
      scene('lunch-donkatsu', '점심', [
        ...open('restaurant', c),
        say(who(c), '소스 부어 먹어요, 찍어 먹어요?'),
        {
          choose: [
            {
              id: 'pour',
              label: '부어 먹어요.',
              then: [say(who(c), '바삭한 게 아깝지 않아요? 하긴, 그게 집 맛이죠.', 'smile')],
            },
            {
              id: 'dip',
              label: '찍어 먹어요.',
              then: [say(who(c), '역시. 마지막 조각까지 바삭해야죠.', 'smile')],
            },
          ],
        },
        ...theirWord(c),
        ...alsoWord(c, '전 양배추 리필할게요. 여기 드레싱 맛있어요.'),
      ]),
    short: (c) =>
      scene('lunch-donkatsu', '점심', [...open('restaurant', c), say(who(c), '오늘도 찍어 먹기로 해요.', 'smile')]),
  },
  {
    pool: 'lunch',
    id: 'lunch-salad',
    title: '점심 · 가벼운 샐러드',
    place: 'cafe',
    sample: { with: 'yuna', menu: 'salad' },
    when: (c) => company(c) && isMenu('salad')(c),
    long: (c) =>
      scene('lunch-salad', '점심', [
        ...open('cafe', c),
        say(who(c), '오후에 집중할 일이 있으면 가볍게 먹는 게 좋더라고요.'),
        say('player', '저도 오늘은 머리를 많이 써야 해서요.'),
        ...theirWord(c),
        say(who(c), '대신 세 시쯤 배고파지면 탕비실 과자로 버텨요.', 'smile'),
      ]),
    short: (c) =>
      scene('lunch-salad', '점심', [...open('cafe', c), say(who(c), '가볍게 먹고, 오후에 몰아서 해요.', 'smile')]),
  },
  {
    pool: 'lunch',
    id: 'lunch-store',
    title: '점심 · 편의점 도시락',
    place: 'street',
    sample: { menu: 'store' },
    when: isMenu('store'),
    long: (c) =>
      scene(
        'lunch-store',
        '점심',
        c.with
          ? [
              ...open('street', c),
              say(who(c), '편의점 도시락도 고르는 재미가 있어요. 오늘은 신상으로 했어요.'),
              say('player', '저는 늘 먹던 걸로요.'),
              say(who(c), '안전한 선택이네요. 배포도 그렇게 하면 좋은데.', 'smile'),
            ]
          : [
              { place: 'street' },
              say('player', '빨리 먹고 들어가자. 남은 일이 머릿속에서 안 떠난다.'),
              say('player', '삼각김밥 하나, 바나나 우유 하나. 영수증은 5천 원.'),
            ],
      ),
    short: () => scene('lunch-store', '점심', [{ place: 'street' }, say('player', '오늘도 편의점. 빠르고 확실하다.')]),
  },
  {
    pool: 'lunch',
    id: 'lunch-alone',
    title: '점심 · 혼밥',
    place: 'restaurant',
    sample: { menu: 'gukbap' },
    when: (c) => alone(c) && c.menu !== 'store',
    long: (c) =>
      scene('lunch-alone', '점심', [
        { place: lunchPlace(c) },
        say('player', `혼자 먹는 ${menuName(c)}. 조용해서 생각이 잘 정리된다.`),
        say('player', '오전에 막혔던 곳, 돌아가서 처음부터 다시 읽어 보자.'),
      ]),
    short: (c) =>
      scene('lunch-alone', '점심', [{ place: lunchPlace(c) }, say('player', '혼자 먹는 점심도 나쁘지 않다.')]),
  },
  {
    pool: 'lunch',
    id: 'lunch-monday',
    title: '점심 · 월요일',
    place: 'restaurant',
    sample: { with: 'park', menu: 'gukbap' },
    when: (c) => company(c) && c.weekday === 0 && c.menu !== 'store',
    long: (c) =>
      scene('lunch-monday', '점심', [
        ...open(lunchPlace(c), c),
        say(who(c), '월요일은 점심이 제일 기다려져요. 오전이 너무 길어서.', 'sigh'),
        say('player', '주간회의가 끝나야 한 주가 시작된 느낌이에요.'),
        say(who(c), '이번 주 목표 하나만 정해요. 하나만 끝내도 잘한 주예요.', 'smile'),
        ...alsoWord(c, '저는 이번 주 목표가 칼퇴예요.'),
      ]),
    short: (c) =>
      scene('lunch-monday', '점심', [
        ...open(lunchPlace(c), c),
        say(who(c), '월요일 점심은 한 주의 쉼표예요.', 'smile'),
      ]),
  },
  {
    pool: 'lunch',
    id: 'lunch-friday',
    title: '점심 · 금요일',
    place: 'restaurant',
    sample: { with: 'haneul', menu: 'donkatsu' },
    when: (c) => company(c) && c.weekday === 4 && c.menu !== 'store',
    long: (c) =>
      scene('lunch-friday', '점심', [
        ...open(lunchPlace(c), c),
        say(who(c), '오늘 퇴근하면 주급 들어오는 날이죠?', 'smile'),
        say('player', '그래서 오늘은 조금 비싼 걸로 시켰어요.'),
        say(who(c), '금요일 오후엔 큰 배포 안 하기. 이것만 지키면 주말이 지켜져요.'),
      ]),
    short: (c) =>
      scene('lunch-friday', '점심', [
        ...open(lunchPlace(c), c),
        say(who(c), '금요일엔 배포 말고 정리만 해요.', 'smile'),
      ]),
  },
  {
    pool: 'lunch',
    id: 'lunch-incident',
    title: '점심 · 장애가 끝난 날',
    place: 'restaurant',
    sample: { with: 'jiyoon', menu: 'gukbap' },
    when: (c) => company(c) && c.incidentToday && c.menu !== 'store',
    long: (c) =>
      scene('lunch-incident', '점심', [
        ...open(lunchPlace(c), c),
        say(who(c), '오전에 그 장애, 고생 많았어요. 밥이 넘어가요?', 'sigh'),
        {
          choose: [
            {
              id: 'learned',
              label: '원인을 알고 나니 오히려 개운해요.',
              then: [say(who(c), '그 감각 좋아요. 이유를 아는 장애는 다시 안 와요.', 'smile')],
            },
            {
              id: 'tired',
              label: '솔직히 아직 손이 떨려요.',
              then: [say(who(c), '다들 그래요. 오늘 저녁엔 무조건 일찍 자요.', 'smile')],
            },
          ],
        },
      ]),
    short: (c) =>
      scene('lunch-incident', '점심', [
        ...open(lunchPlace(c), c),
        say(who(c), '장애 난 날 점심은 유난히 맛있어요.', 'smile'),
      ]),
  },
  {
    pool: 'lunch',
    id: 'lunch-park',
    title: '점심 · 빠른 손의 대리님',
    place: 'restaurant',
    sample: { with: 'park', menu: 'donkatsu' },
    when: (c) => c.with === 'park' && c.menu !== 'store',
    long: (c) =>
      scene('lunch-park', '점심', [
        ...open(lunchPlace(c), c),
        say('park', '저 먹는 것도 빨라요. 천천히 드세요, 기다릴게요.', 'smile'),
        say('player', '일도 빠르시잖아요.'),
        say('park', '빠른 건 자랑이 아니더라고요. 리뷰 한 번 더 보는 게 결국 빨라요.'),
        say('park', '그거 깨닫는 데 롤백 세 번 걸렸어요.', 'sigh'),
      ]),
    short: (c) =>
      scene('lunch-park', '점심', [...open(lunchPlace(c), c), say('park', '천천히 드세요. 저는 원래 빨라요.')]),
  },
  {
    pool: 'lunch',
    id: 'lunch-cto',
    title: '점심 · 옆 테이블의 CTO',
    place: 'restaurant',
    rare: true,
    sample: { with: 'yuna', menu: 'gukbap' },
    when: (c) => company(c) && c.menu !== 'store' && c.menu !== 'salad',
    long: (c) =>
      scene('lunch-cto', '점심', [
        ...open('restaurant', c),
        say(who(c), '어… 옆 테이블에 계신 분, 혹시…', 'surprised'),
        { enter: 'cto', at: 'center', mood: 'smile' },
        say('cto', '맞아요, 저도 여기 단골이에요. 편하게 드세요.', 'smile'),
        say('cto', '요즘 무엇에서 제일 많이 막혀요? 회의실 말고 여기서 들어야 진짜 얘기가 나와서요.'),
        say('player', '로그 읽는 게 아직 느려요. 어디부터 봐야 할지 모르겠어요.'),
        say('cto', '시간부터 맞춰 보세요. 언제부터 이상했는지 알면 반은 끝난 거예요.', 'smile'),
        { exit: 'cto', to: 'right' },
      ]),
  },
]

// ── 카페 (그날 첫 커피) ──

export const cafeVariants: DailyVariant[] = [
  {
    pool: 'cafe',
    id: 'cafe-morning',
    title: '카페 · 아침 첫 잔',
    place: 'cafe',
    when: (c) => alone(c) && c.clock < 11 * 60,
    long: () =>
      scene('cafe-morning', '1층 카페', [
        { place: 'cafe' },
        say('player', '아침 첫 잔. 줄이 길지만 기다릴 만하다.'),
        say('player', '오늘 할 일을 머릿속으로 세 줄로 줄여 본다.'),
      ]),
    short: () => scene('cafe-morning', '1층 카페', [{ place: 'cafe' }, say('player', '아침 첫 잔. 이제 시작이다.')]),
  },
  {
    pool: 'cafe',
    id: 'cafe-afternoon',
    title: '카페 · 오후의 한 잔',
    place: 'cafe',
    when: (c) => alone(c) && c.clock >= 14 * 60,
    long: () =>
      scene('cafe-afternoon', '1층 카페', [
        { place: 'cafe' },
        say('player', '세 시의 졸음은 커피로도 반만 이긴다.'),
        say('player', '나머지 반은… 자리에 돌아가서 작은 일부터 끝내는 걸로.'),
      ]),
    short: () =>
      scene('cafe-afternoon', '1층 카페', [{ place: 'cafe' }, say('player', '오후의 한 잔. 반만 깨어난다.')]),
  },
  {
    pool: 'cafe',
    id: 'cafe-monday',
    title: '카페 · 월요일 사이즈',
    place: 'cafe',
    when: (c) => alone(c) && c.weekday === 0,
    long: () =>
      scene('cafe-monday', '1층 카페', [
        { place: 'cafe' },
        say('player', '월요일이니까 큰 사이즈. 아무도 뭐라 하지 않는다.'),
        say('player', '주말에 잊어버린 것들, 하나씩 다시 떠올려 보자.'),
      ]),
    short: () => scene('cafe-monday', '1층 카페', [{ place: 'cafe' }, say('player', '월요일은 큰 사이즈.')]),
  },
  {
    pool: 'cafe',
    id: 'cafe-season',
    title: '카페 · 창밖',
    place: 'cafe',
    when: alone,
    long: (c) =>
      scene('cafe-season', '1층 카페', [
        { place: 'cafe' },
        say('player', seasonLine[c.season]),
        say('player', '잠깐 창밖을 본다. 모니터 말고 먼 곳을 보는 것도 일이다.'),
      ]),
    short: (c) => scene('cafe-season', '1층 카페', [{ place: 'cafe' }, say('player', seasonLine[c.season])]),
  },
  {
    pool: 'cafe',
    id: 'cafe-incident',
    title: '카페 · 장애가 난 날',
    place: 'cafe',
    when: (c) => alone(c) && c.incidentToday,
    long: () =>
      scene('cafe-incident', '1층 카페', [
        { place: 'cafe' },
        say('player', '오늘 장애 얘기가 1층까지 들린다. 다른 층 사람들도 다 알고 있다.'),
        say('player', '그래도 고쳤다. 커피는 그 값으로 마시는 걸로.'),
      ]),
    short: () => scene('cafe-incident', '1층 카페', [{ place: 'cafe' }, say('player', '장애 난 날의 커피는 쓰다.')]),
  },
  {
    pool: 'cafe',
    id: 'cafe-plain',
    title: '카페 · 늘 먹던 걸로',
    place: 'cafe',
    when: alone,
    long: () =>
      scene('cafe-plain', '1층 카페', [
        { place: 'cafe' },
        say('player', '"늘 드시던 걸로요?" 사장님이 먼저 묻는다.'),
        say('player', '단골이 됐다는 건, 이 회사에 조금은 익숙해졌다는 뜻이겠지.'),
      ]),
    short: () =>
      scene('cafe-plain', '1층 카페', [{ place: 'cafe' }, say('player', '늘 먹던 걸로. 말하기도 전에 나온다.')]),
  },
  {
    pool: 'cafe',
    id: 'cafe-meet',
    title: '카페 · 줄에서 마주침',
    place: 'cafe',
    sample: { with: 'bora' },
    when: company,
    long: (c) =>
      scene('cafe-meet', '1층 카페', [
        ...open('cafe', c),
        say(who(c), '어, 여기서 보네요. 커피 수혈하러 왔어요?', 'smile'),
        {
          choose: [
            {
              id: 'treat',
              label: '제가 살게요. 지난번에 도와주셨잖아요.',
              then: [say(who(c), '그럼 다음엔 제가 살게요. 그렇게 이어 가요.', 'smile')],
            },
            {
              id: 'ask',
              label: '요즘 뭐 하세요? 바빠 보이시던데.',
              then: [...theirWord(c), say(who(c), '물어봐 줘서 고마워요. 말하니까 좀 정리되네요.', 'smile')],
            },
          ],
        },
      ]),
    short: (c) =>
      scene('cafe-meet', '1층 카페', [...open('cafe', c), say(who(c), '또 만났네요. 오늘은 각자 계산해요.', 'smile')]),
  },
  {
    pool: 'cafe',
    id: 'cafe-meet-late',
    title: '카페 · 늦은 오후',
    place: 'cafe',
    sample: { with: 'taesik' },
    when: (c) => company(c) && c.clock >= 16 * 60,
    long: (c) =>
      scene('cafe-meet-late', '1층 카페', [
        ...open('cafe', c),
        say(who(c), '이 시간에 커피면, 오늘 늦게까지 하려는 거죠?'),
        {
          choose: [
            {
              id: 'late',
              label: '조금만 더 하고 갈 거예요.',
              then: [say(who(c), '"조금만" 은 늘 길어져요. 알람 하나 맞춰 둬요.', 'sigh')],
            },
            {
              id: 'decaf',
              label: '디카페인이에요. 오늘은 제때 가요.',
              then: [say(who(c), '잘했어요. 내일의 내가 고마워할 거예요.', 'smile')],
            },
          ],
        },
      ]),
    short: (c) =>
      scene('cafe-meet-late', '1층 카페', [...open('cafe', c), say(who(c), '늦은 커피는 반 잔만 해요.', 'smile')]),
  },
]

// ── 탕비실 ──

export const pantryVariants: DailyVariant[] = [
  {
    pool: 'pantry',
    id: 'pantry-water',
    title: '탕비실 · 물 한 잔',
    place: 'pantry',
    long: () =>
      scene('pantry-water', '탕비실', [
        { place: 'pantry' },
        say('player', '정수기 물 한 잔. 생각보다 목이 말랐다.'),
        say('player', '모니터에서 눈을 떼니 머리가 조금 가벼워진다.'),
      ]),
    short: () => scene('pantry-water', '탕비실', [{ place: 'pantry' }, say('player', '물 한 잔. 잠깐 숨 돌리기.')]),
  },
  {
    pool: 'pantry',
    id: 'pantry-snack',
    title: '탕비실 · 과자 바구니',
    place: 'pantry',
    long: () =>
      scene('pantry-snack', '탕비실', [
        { place: 'pantry' },
        say('player', '과자 바구니가 새로 채워져 있다. 인기 있는 건 벌써 없다.'),
        say('player', '남은 건 늘 남는 그 과자. 그래도 하나 집는다.'),
      ]),
    short: () => scene('pantry-snack', '탕비실', [{ place: 'pantry' }, say('player', '과자 하나. 오늘도 남는 그 맛.')]),
  },
  {
    pool: 'pantry',
    id: 'pantry-morning',
    title: '탕비실 · 오전의 믹스커피',
    place: 'pantry',
    when: (c) => c.clock < 12 * 60,
    long: () =>
      scene('pantry-morning', '탕비실', [
        { place: 'pantry' },
        say('player', '믹스커피 한 봉. 카페 커피보다 이게 더 힘이 날 때가 있다.'),
        say('player', '종이컵을 저으면서 오전에 할 일을 하나 더 줄인다.'),
      ]),
    short: () => scene('pantry-morning', '탕비실', [{ place: 'pantry' }, say('player', '믹스커피. 달고 확실하다.')]),
  },
  {
    pool: 'pantry',
    id: 'pantry-board',
    title: '탕비실 · 게시판',
    place: 'pantry',
    when: (c) => c.clock >= 12 * 60,
    long: () =>
      scene('pantry-board', '탕비실', [
        { place: 'pantry' },
        say('player', '탕비실 게시판에 "냉장고 금요일 정리" 공지. 이름 안 쓴 반찬통은 버린다고.'),
        say('player', '…이름 없는 것부터 정리하는 건 서버도 냉장고도 같구나.'),
      ]),
    short: () =>
      scene('pantry-board', '탕비실', [{ place: 'pantry' }, say('player', '냉장고 정리 공지. 이름은 꼭 쓰자.')]),
  },
  {
    pool: 'pantry-meet',
    id: 'pantry-meet-coffee',
    title: '탕비실 · 커피 머신 앞',
    place: 'pantry',
    sample: { with: 'jaehyun' },
    when: company,
    long: (c) =>
      scene('pantry-meet-coffee', '탕비실', [
        ...open('pantry', c),
        say(who(c), '머신 비었어요. 원두 채우는 동안 같이 기다려요.'),
        {
          choose: [
            {
              id: 'work',
              label: '요즘 하시는 일 얘기 들려주세요.',
              then: [...theirWord(c), say(who(c), '듣는 사람이 있으니까 저도 정리가 되네요.', 'smile')],
            },
            {
              id: 'rest',
              label: '오늘은 일 얘기 빼고 쉬어요.',
              then: [say(who(c), '좋아요. 그럼 점심 뭐 먹었어요? 그런 얘기요.', 'smile')],
            },
          ],
        },
      ]),
    short: (c) =>
      scene('pantry-meet-coffee', '탕비실', [...open('pantry', c), say(who(c), '머신 앞에서 또 만났네요.', 'smile')]),
  },
  {
    pool: 'pantry-meet',
    id: 'pantry-meet-snack',
    title: '탕비실 · 마지막 과자',
    place: 'pantry',
    sample: { with: 'haneul' },
    when: company,
    long: (c) =>
      scene('pantry-meet-snack', '탕비실', [
        ...open('pantry', c),
        say(who(c), '어… 그 과자 마지막 하나예요.', 'surprised'),
        {
          choose: [
            {
              id: 'give',
              label: '드세요. 저는 다른 거 먹을게요.',
              then: [say(who(c), '고마워요. 다음에 바구니 채워지면 먼저 알려 줄게요.', 'smile')],
            },
            {
              id: 'half',
              label: '반 나눠 먹어요.',
              then: [say(who(c), '공평하네요. 이런 건 리뷰 없이 바로 승인이에요.', 'smile')],
            },
          ],
        },
      ]),
    short: (c) =>
      scene('pantry-meet-snack', '탕비실', [...open('pantry', c), say(who(c), '오늘은 과자가 넉넉하네요.', 'smile')]),
  },
  {
    pool: 'pantry-meet',
    id: 'pantry-meet-tired',
    title: '탕비실 · 기지개',
    place: 'pantry',
    sample: { with: 'seojun' },
    when: (c) => company(c) && c.clock >= 14 * 60,
    long: (c) =>
      scene('pantry-meet-tired', '탕비실', [
        ...open('pantry', c),
        say(who(c), '오후 세 시는 왜 이렇게 길까요.', 'sigh'),
        {
          choose: [
            {
              id: 'stretch',
              label: '같이 기지개 한 번 켜요.',
              then: [say(who(c), '…시원하다. 어깨가 모니터 쪽으로 굳어 있었네요.', 'smile')],
            },
            {
              id: 'tip',
              label: '저는 이때 작은 일부터 끝내요.',
              then: [say(who(c), '그거 좋네요. 하나 끝내면 다음 게 쉬워지죠.', 'smile')],
            },
          ],
        },
      ]),
    short: (c) =>
      scene('pantry-meet-tired', '탕비실', [...open('pantry', c), say(who(c), '기지개 한 번 켜고 가요.', 'smile')]),
  },
]

export const dailyVariants: DailyVariant[] = [...lunchVariants, ...cafeVariants, ...pantryVariants]
export const dailyPools: Record<DailyPool, DailyVariant[]> = {
  lunch: lunchVariants,
  cafe: cafeVariants,
  pantry: pantryVariants.filter((v) => v.pool === 'pantry'),
  'pantry-meet': pantryVariants.filter((v) => v.pool === 'pantry-meet'),
}
export const dailyVariantById: Record<string, DailyVariant> = Object.fromEntries(dailyVariants.map((v) => [v.id, v]))

/** Build a variant's scene from what the queue carried (the album passes nothing: the sample cast). */
export function makeDaily(v: DailyVariant, arg?: string): SceneDef {
  const a = arg === undefined ? { ...v.sample } : parseArg(arg)
  const c = cutCtx({ with: a.with, also: a.also, menu: a.menu })
  return a.short && v.short ? v.short(c) : v.long(c)
}

export const dailyCutscenes: CutsceneEntry[] = dailyVariants.map((v) => ({
  id: v.id,
  group: 'daily' as const,
  title: v.title,
  art: `place-${v.place}`,
  place: v.place,
  people: v.sample?.with ? [v.sample.with] : undefined,
  rare: v.rare,
  make: (arg?: string) => makeDaily(v, arg),
}))

// ── 집 활동 혼잣말 (그림 없이, 생각 풍선에 2~3줄) ──

const think = (id: string, lines: string[]): SceneDef => ({
  id,
  title: '혼잣말',
  steps: lines.map((text) => ({ say: 'player' as const, text })),
})

/** Pools `home-<activity id>`: a few lines the player thinks while doing it. Same pool rules (no repeats). */
export const homeMonologues: Record<string, CutsceneVariant[]> = {
  game: [
    { id: 'home-game-1', long: () => think('home-game-1', ['딱 한 판만.', '…그 말을 몇 번째 하는 거지.']) },
    {
      id: 'home-game-2',
      long: () => think('home-game-2', ['졌다. 그래도 머리는 비워졌다.', '버그도 게임처럼 다시 시작하면 좋겠다.']),
    },
    {
      id: 'home-game-3',
      when: (c) => c.weekday === 4,
      long: () => think('home-game-3', ['금요일 밤의 게임은 죄책감이 없다.', '주급도 들어왔고.']),
    },
    {
      id: 'home-game-4',
      long: () =>
        think('home-game-4', ['공략을 찾아보다가 문득 생각했다.', '공식 문서도 이렇게 열심히 읽으면 좋을 텐데.']),
    },
  ],
  gym: [
    {
      id: 'home-gym-1',
      long: () =>
        think('home-gym-1', [
          '지하 헬스장. 러닝머신 앞 TV 에서 뉴스가 나온다.',
          '비 와도 뛸 수 있다는 게 이렇게 좋을 줄이야.',
        ]),
    },
    {
      id: 'home-gym-2',
      long: () => think('home-gym-2', ['옆 러닝머신 사람, 노트북 가방이 우리 회사 거다.', '…모른 척하자.']),
    },
    {
      id: 'home-gym-3',
      long: () =>
        think('home-gym-3', [
          '덤벨을 들 때마다 오늘 고친 버그가 하나씩 떠오른다.',
          '세트 사이에 커밋 메시지를 생각하는 건 반칙일까.',
        ]),
    },
  ],
  workout: [
    {
      id: 'home-workout-1',
      long: () =>
        think('home-workout-1', ['동네 한 바퀴. 숨이 차니까 잡생각이 없다.', '아까 그 쿼리, 인덱스 문제였나?']),
    },
    {
      id: 'home-workout-2',
      long: () => think('home-workout-2', ['다리가 무겁다.', '그래도 내일 아침은 가벼울 거다.']),
    },
    {
      id: 'home-workout-3',
      when: (c) => c.season === 'winter',
      long: () => think('home-workout-3', ['입김이 하얗다.', '장갑을 챙길걸.']),
    },
    {
      id: 'home-workout-4',
      when: (c) => c.season === 'summer',
      long: () => think('home-workout-4', ['밤인데도 덥다.', '편의점 아이스크림 하나는 운동에 포함된다.']),
    },
  ],
  delivery: [
    { id: 'home-delivery-1', long: () => think('home-delivery-1', ['배달 도착 알림.', '오늘 하루, 이걸로 퉁치자.']) },
    {
      id: 'home-delivery-2',
      long: () => think('home-delivery-2', ['리뷰 이벤트 서비스 만두.', '서비스는 언제나 옳다.']),
    },
    {
      id: 'home-delivery-3',
      when: (c) => c.incidentToday,
      long: () => think('home-delivery-3', ['장애 난 날은 매운 게 당긴다.', '내일 배는 내일의 내가 책임진다.']),
    },
  ],
  study: [
    {
      id: 'home-study-1',
      long: () => think('home-study-1', ['낮에 막혔던 명령어를 다시 쳐 본다.', '아, 옵션 순서였구나.']),
    },
    {
      id: 'home-study-2',
      long: () => think('home-study-2', ['책 한 장 넘기는 데 십 분.', '그래도 어제보다는 빨라졌다.']),
    },
    {
      id: 'home-study-3',
      when: (c) => c.weekday === 0,
      long: () => think('home-study-3', ['월요일 밤 공부는 한 주를 버티는 저금이다.', '조금씩, 꾸준히.']),
    },
  ],
  'side-project': [
    {
      id: 'home-side-1',
      long: () => think('home-side-1', ['사이드 프로젝트 README 만 세 번째 고쳤다.', '…코드도 좀 쓰자.']),
    },
    {
      id: 'home-side-2',
      long: () => think('home-side-2', ['회사에서 배운 걸 내 코드에 써 본다.', '커밋을 작게 나누니 마음이 편하다.']),
    },
    {
      id: 'home-side-3',
      long: () => think('home-side-3', ['테스트 하나가 초록색이 됐다.', '오늘은 이걸로 충분하다.']),
    },
  ],
}
