import { beforeAll, expect, it } from 'vitest'
import type { BankStep } from '../data/bank/types'
import { hellIncidents } from '../data/hellIncidents'
import { chapters } from '../data/textbook'
import { startBlack } from '../game/black'
import { bossReady } from '../game/boss'
import { endDay, startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { emit } from '../game/events'
import { activeIncident, checkIncident, incidentStarting } from '../game/incidents'
import {
  answerInterview,
  closeInterview,
  currentQuestion,
  interview,
  nextQuestion,
  requirementStatus,
  startInterview,
} from '../game/promotion'
import { installRules } from '../game/rules'
import { adjustAffinity, initialProgress, store } from '../game/store'
import { answerCheck, isLearned } from '../game/textbook'
import { checkWork, currentMission, finishIfDone, hasOpenWork, markStep, workPrepared } from '../game/work'
import { mainWorkspace as ws } from '../game/workspaces'
import type { MissionDef } from '../missions/types'
import { comebackSpecs } from '../missions/black/comeback'
import { inPlay } from '../missions/black/deal'
import { hardLead } from '../missions/black/hardLead'
import { hardLead2 } from '../missions/black/hardLead2'
import { hardMid } from '../missions/black/hardMid'
import { hardMid2 } from '../missions/black/hardMid2'
import { hardSenior } from '../missions/black/hardSenior'
import { moreSpecs } from '../missions/black/more'
import { hardSenior2 } from '../missions/black/hardSenior2'
import { hellIncidentSpecs } from '../missions/black/hellIncidents'
import { bossSpecs } from '../missions/boss'
import { runSql } from '../sql/console'
import { HOME } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { createShell } from '../terminal/shell'

/**
 * 지옥회사를 첫날부터 CTO 까지 한 디스크 · 한 DB 에서 이어서 한다 (H-9). 10분이 넘게 걸려서 부를 때만:
 *   HELL_RUN=1 npx vitest run src/tests/hellRun.test.ts
 *
 * 하드 업무 · 보스 · 지옥 긴급 상황은 풀이를 진짜로 치고, 풀이가 없는 업무는 끝난 것으로 넘긴다.
 * 메신저 답장과 평가 시험은 하지 않아서, 호감도와 평가 등급만 모자라면 채워 준다.
 */
const specs = Object.fromEntries(
  [
    ...[hardMid, hardMid2, hardSenior, hardSenior2, hardLead, hardLead2].flat(),
    ...moreSpecs,
    ...bossSpecs,
    ...comebackSpecs,
    ...hellIncidentSpecs,
  ].map((s) => [s.id, s]),
)
/** The job with the numbers of the deal in play. */
const specOf = (id: string) => (specs[id] ? inPlay(specs[id]) : undefined)

const sh = (line: string) => createShell({ write: () => {}, clear: () => {} }, ws).run(line)

async function play(id: string, x: BankStep) {
  ws.cwd = `${HOME}/black/${id}`
  if ('sh' in x) await sh(x.sh)
  else if ('sql' in x) await runSql(ws, x.sql)
  else {
    const path = `${ws.cwd}/${x.edit.file}`
    const text = await ws.disk.readText(path)
    expect(text, path).toContain(x.edit.find)
    await ws.disk.writeText(
      path,
      text.replace(x.edit.find, () => x.edit.replace),
    )
  }
}

/** The solution the game itself shows, typed in. */
async function playSolution(m: MissionDef) {
  for (const s of m.solution) {
    ws.cwd = HOME
    for (const line of s.commands ?? []) await sh(line)
    for (const q of s.sql ?? []) await runSql(ws, q)
  }
}

/** Let the clock run until an emergency breaks out, or 18:00. */
async function waitForTrouble() {
  while (!store.incident && store.clock < 18 * 60) {
    store.visit = null
    store.banner = null
    tickMinute()
    while (incidentStarting()) await new Promise((r) => setTimeout(r, 5))
  }
}

async function handleIncident(stuck: string[]) {
  const now = activeIncident.value
  if (!now) return
  console.log(`Day ${store.career.day} 긴급 ${now.def.id}`)
  const spec = specOf(now.mission.id)
  if (spec) {
    for (const step of spec.steps) {
      for (const x of step.solve) await play(spec.id, x)
      await checkIncident()
    }
    if (activeIncident.value) stuck.push(spec.id)
    return
  }
  await playSolution(now.mission)
  await checkIncident()
  if (!activeIncident.value) return
  // Some solutions are edits in words: put right the way the infra team does.
  await now.def.recover?.(ws.disk)
  store.incident = null
  store.incidentLog[now.def.id] = 'resolved'
  emit('incident.resolved', { incidentId: now.def.id })
}

async function handleWork(stuck: string[]) {
  const id = store.work.current!
  for (const [i, step] of (specOf(id)?.steps ?? []).entries()) {
    for (const x of step.solve) await play(id, x)
    await checkWork()
    if (!store.work.done[i] && !store.records[id]) {
      stuck.push(`${id} ${i + 1}단계`)
      break
    }
  }
  // No solution here (or only 인수인계 is left): done by hand.
  if (store.records[id]) return
  currentMission.value!.steps.forEach((_, i) => markStep(i))
  finishIfDone()
}

function sitInterview() {
  startInterview()
  while (interview.phase === 'question') {
    answerInterview(currentQuestion.value!.options.findIndex((o) => o.good))
    nextQuestion()
  }
  closeInterview()
}

beforeAll(() => installRules())

it.runIf(process.env.HELL_RUN)(
  '첫날부터 CTO 까지 막히지 않고, 보스 여섯과 지옥 긴급 상황 다섯이 모두 나온다',
  async () => {
    Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
    await ws.disk.mkdirp(HOME)
    await seedCommuteApp(ws.disk)
    // 판마다 다른 문제: HELL_DEAL=0…3 picks the numbers (missions/black/deal.ts).
    localStorage.setItem('merge-conflict-hell-deal', String(Number(process.env.HELL_DEAL ?? 0) - 1))
    startBlack()
    startDay(store.career.day)
    const stuck: string[] = []
    while (store.career.rank !== 'cto' && store.career.day < 100) {
      await workPrepared()
      await bossReady()
      await waitForTrouble()
      await handleIncident(stuck)
      while (hasOpenWork()) {
        await workPrepared()
        console.log(`Day ${store.career.day} ${store.career.rank} ${store.work.current}`)
        await handleWork(stuck)
      }
      if (store.promotion.stage === 'interview') sitInterview()

      const next = chapters.find((c) => !isLearned(c.id))
      if (next) answerCheck(next.id, next.check.answer)
      if (store.review.due) {
        store.review.due = false
        store.review.history.push({ day: store.career.day, grade: 'A' } as (typeof store.review.history)[number])
      }
      const waits = requirementStatus().filter((r) => !r.met)
      if (waits.length && waits.every((r) => r.label.includes('호감도')))
        for (const boss of ['devil', 'angel'] as const) adjustAffinity(boss, 40)
      endDay()
    }
    expect(stuck).toEqual([])
    expect(store.career.rank).toBe('cto')
    expect(store.boss.beaten).toHaveLength(bossSpecs.length)
    for (const i of hellIncidents) expect(store.incidentLog[i.id], i.id).toBe('resolved')
  },
  1_800_000,
)
