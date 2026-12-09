import type { ActorId, SceneDef, SceneStep } from '../../game/scene'
import { parseEventArg } from './events'
import type { CutsceneEntry } from './index'

/**
 * 2세 (STAGE8_PLAN.md 8-10): the child's first day. The parent sees them off at the lobby (the
 * picture the user chose: the parent from behind, handing over the lanyard), then the floor
 * recognises "그 집 아이" and 이서준, years later, is a 선임. game/save.ts queues it on the first
 * morning of a new generation; the parent's name and the generation are in the queue's `arg`.
 */

const say = (who: ActorId, text: string, mood?: 'smile' | 'surprised' | 'sigh'): SceneStep =>
  mood ? { say: who, text, mood } : { say: who, text }

/** What 마도진 remembers of the parent, by how their story ended. */
const devilLine: Record<string, string> = {
  cto: '그 CTO 집 아이라고요. 기대는 안 해요. 결과로 보여 줘요.',
  black: '자회사에서 버틴 그 사람 아이군요. 여기서는 본사 방식으로 해요.',
  founder: '회사 나가서 창업한 그 사람 아이요? …이번엔 오래 있어요.',
}

export function heirFirstDay(arg?: string): SceneDef {
  const a = parseEventArg(arg)
  const parent = a.parent || '부모님'
  const gen = Number(a.gen) || 2
  return {
    id: 'heir-first-day',
    title: '2세 · 첫 출근',
    steps: [
      { place: 'hallway' },
      { art: 'heir-first-day' },
      say('player', `다티부스 로비. ${parent} 님이 사원증 줄을 건네준다.`),
      say('player', '"main 에 바로 push 하지 마. 모르면 물어보고." 당부는 그게 다였다.'),
      say('player', gen > 2 ? `우리 집에서 ${gen}번째 다티부스 사원증이다.` : '이번엔 내 사원증이다.'),
      { place: 'desk' },
      say('angel', `어? 혹시 ${parent} 님 댁 아이예요? 눈매가 똑같네요.`, 'surprised'),
      say('seojun', '헐, 그 선배 아이라고요? 저 그 선배한테 git 처음 배웠어요! 이제 제가 선임이에요!', 'smile'),
      say('devil', devilLine[a.path ?? 'cto'] ?? devilLine.cto!),
      say('player', '같은 층, 같은 책상. 이번엔 내 차례다.'),
    ],
  }
}

export const heirCutscenes: CutsceneEntry[] = [
  {
    id: 'heir-first-day',
    group: 'big',
    title: '2세 · 첫 출근',
    art: 'heir-first-day',
    place: 'hallway',
    people: ['angel', 'seojun', 'devil'],
    make: heirFirstDay,
  },
]
