import type { CutsceneEntry } from './index'

/** A short scene to try the cutscene parts with (the debug panel queues it). */
export const demoCutscenes: CutsceneEntry[] = [
  {
    id: 'demo-rooftop',
    group: 'daily',
    title: '옥상에서 잠깐',
    art: 'place-rooftop',
    place: 'rooftop',
    people: ['angel'],
    dev: true,
    make: () => ({
      id: 'demo-rooftop',
      title: '옥상에서 잠깐',
      steps: [
        { place: 'rooftop' },
        { enter: 'player', at: 'left', from: 'left' },
        { enter: 'angel', at: 'right', mood: 'smile' },
        { say: 'angel', text: '여기 있었네요. 바람 쐬러 왔어요?' },
        { say: 'player', text: '네, 머리 좀 식히려고요.' },
        { say: 'angel', text: '아까 고친 거 봤어요. 커밋 메시지까지 깔끔하던데요.' },
        { mood: 'player', is: 'surprised' },
        { say: 'player', text: '보셨어요?' },
        { say: 'angel', text: '그럼요. 내일도 그렇게만 해요.', mood: 'smile' },
        { exit: 'angel', to: 'right' },
      ],
    }),
  },
]
