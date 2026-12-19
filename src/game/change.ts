import { dateOfDay, isoOf } from '../data/calendar'
import { freezeOn, setToday } from '../groupware/change'
import type { Workspace } from '../terminal/workspace'
import { on } from './events'
import { onPath } from './path'
import { post, store } from './store'
import { mainWorkspace } from './workspaces'

/**
 * 배포 승인 · 코드 프리즈 (docs/GAPS_PLAN.md G-2e, groupware/change.ts): the game tells the work PC what
 * day it is, so the change requests know whether the code is frozen, and 마도진 says so the first
 * morning of a freeze.
 */

const todayIso = (day = store.career.day) => isoOf(dateOfDay(day))

export const syncChangeDay = (ws: Workspace) => setToday(ws.disk, todayIso())

export function installChangeRules() {
  on('day.started', ({ day }) => {
    void setToday(mainWorkspace.disk, todayIso(day)).catch(() => {})
    if (onPath('founder')) return
    const f = freezeOn(todayIso(day))
    if (f && f.from === todayIso(day))
      post({
        from: 'devil',
        at: '09:00',
        text: `오늘부터 ${f.to} 까지 코드 프리즈입니다. ${f.why}. 운영 배포는 핫픽스만, 변경 요청서 (그룹웨어 배포 승인 · gw change request --hotfix) 를 제가 승인한 것만 나갑니다.`,
      })
  })
}
