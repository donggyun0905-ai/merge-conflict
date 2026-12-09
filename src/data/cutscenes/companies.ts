import type { SceneDef } from '../../game/scene'
import { companyById } from '../companies'
import type { CompanyId } from '../companies'
import { parseEventArg } from './events'
import type { CutsceneEntry } from './index'

/**
 * 회사 인수 (STAGE8_PLAN.md 8-11): once a company reaches 51%, its office and its
 * 대표's handshake (the picture the user chose, first person). game/companies.ts queues it with
 * the company's id in `arg`.
 */
export function acquireScene(arg?: string): SceneDef {
  const c = companyById[parseEventArg(arg).id as CompanyId] ?? companyById.jejari
  return {
    id: 'company-acquire',
    title: `회사 인수 · ${c.name}`,
    steps: [
      { place: 'street' },
      { say: 'player', text: `${c.name} 사무실. 문 앞 명패에 아직 잉크 냄새가 난다.` },
      { art: 'acquire-generic', caption: c.name },
      { say: 'player', text: `대표가 먼저 손을 내민다. "${c.ceoLine}"` },
      { say: 'player', text: `책상마다 ${c.stack.split(' · ').slice(0, 2).join(', ')} 화면이 떠 있다.` },
      { say: 'player', text: '지분 51%. 오늘부터 이 사람들의 일이 내 일이기도 하다.' },
    ],
  }
}

export const companyAcquireCutscenes: CutsceneEntry[] = [
  {
    id: 'company-acquire',
    group: 'big',
    title: '회사 인수',
    art: 'acquire-generic',
    place: 'street',
    make: acquireScene,
  },
]
