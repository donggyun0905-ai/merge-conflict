import { balance } from '../config/balance'
import { dateOfDay } from '../data/calendar'
import { legalCourses } from '../data/legalTraining'
import { legalPassed, readGroupware, saveGroupware, stampLegal } from '../groupware/groupware'
import type { Workspace } from '../terminal/workspace'
import { on } from './events'
import { onPath } from './path'
import { post, store } from './store'

/**
 * 법정 의무교육 (docs/GAPS_PLAN.md G-2c): four short courses a year on the groupware (or `gw edu`).
 * The answers live on the work PC's disk; this side dates them with the game year and keeps what was
 * passed in the save, so the quarterly review can mark 미이수 (no money is taken).
 */

const yearOf = (day = store.career.day) => dateOfDay(day).year

/** Read the groupware's attempts, date the new ones, and keep this year's passed courses in the save. */
export async function syncLegal(ws: Workspace) {
  const s = await readGroupware(ws.disk)
  if (!s.legal.length) return
  const year = yearOf()
  if (stampLegal(s, year)) await saveGroupware(ws.disk, s)
  store.legal.done[year] = [...legalPassed(s, year)]
}

/** Every course passed this game year. */
export function legalDone(day = store.career.day): boolean {
  const done = store.legal.done[yearOf(day)] ?? []
  return legalCourses.every((c) => done.includes(c.id))
}

const REMIND_DAYS = 5
const reviewOn = (day: number) => day > 0 && day % balance.review.everyDays === 0

export function installLegalRules() {
  on('day.started', ({ day }) => {
    if (onPath('founder') || legalDone(day)) return
    if (reviewOn(day + REMIND_DAYS))
      post({
        from: 'angel',
        at: '09:01',
        text: `올해 법정 의무교육 (개인정보보호 · 정보보안 · 성희롱 예방 · 장애인 인식 개선) 을 아직 안 했어요. ${REMIND_DAYS}일 뒤 분기 평가 전까지 그룹웨어 \`의무교육\` 탭에서 해 주세요. 과목마다 5문제예요.`,
      })
  })
}
