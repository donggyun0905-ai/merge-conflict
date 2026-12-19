import { returnScene, transferScene } from '../black'
import { companyEvents } from '../calendar'
import { resignScene } from '../founder'
import type { CutsceneEntry } from './index'

/**
 * Scenes the game already had, put in the album too (8-4 "기록만 더해요"): the company events
 * (calendar.ts), the transfer to the subsidiary, the talk about resigning and 본사's offer (G-9e). They are played
 * where they always were; game/discipline.ts and game/founder.ts now also record them.
 */
export const companyCutscenes: CutsceneEntry[] = [
  ...companyEvents.map((e): CutsceneEntry => ({
    id: e.scene.id,
    group: 'company',
    title: e.name,
    place: 'desk',
    make: () => e.scene,
  })),
  {
    id: 'black-transfer',
    group: 'big',
    title: '자회사 전출',
    place: 'bossRoom',
    people: ['devil'],
    make: () => transferScene(null),
  },
  {
    id: 'founder-resign',
    group: 'big',
    title: '퇴사 상담',
    place: 'bossRoom',
    people: ['eunbi'],
    make: () => resignScene(null),
  },
  {
    id: 'black-return',
    group: 'big',
    title: '본사 입사 제안',
    place: 'meetingRoom',
    people: ['eunbi', 'devil'],
    make: () => returnScene(null),
  },
]
