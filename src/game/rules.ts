import { campaign, carryOverMorning, planFor, quietDay, trainingFor } from '../data/campaign'
import {
  blackAssignLine,
  careerHire,
  EXIT_MISSION,
  exitInterviewDue,
  heldBack,
  installBlackRules,
  optionalTraining,
  trackOf,
  undrawnWork,
} from './black'
import { installFounderRules, onFounder } from './founder'
import type { BossId, Line } from '../data/messages'
import { missionById } from '../missions'
import { on } from './events'
import { note, post, say, stamp, store } from './store'
import { assign, hasOpenWork } from './work'
import { isTraining } from '../missions/onboarding'
import { installVisitRules } from './visits'
import { installWalletRules, won } from './wallet'
import { installConditionRules } from './condition'
import { installShopRules } from './shop'
import { installRecordRules } from './record'
import { installPlayStatsRules } from './playStats'
import { installPlaytestRules } from './playtest'
import { installNotesRules } from './notes'
import { installBondRules } from './bond'
import { installMeetingRules } from './meeting'
import { installFloorRules } from './officeLife'
import { installHeirRules } from './heir'
import { installEventCutRules } from './eventCuts'
import { installDeskRules } from './desk'
import { installPcRules } from './pc'
import { installHouseRules } from './house'
import { installTitleRules } from './titles'
import { installStockRules } from './stocks'
import { installCompanyRules } from './companies'
import { installBondSceneRules } from './bondScenes'
import { installNewsRules } from './news'
import { installHomeRules } from './home'
import { installIncidentRules } from './incidents'
import { installOnCallRules } from './oncall'
import { installAccidentRules } from './accidents'
import { installDisciplineRules } from './discipline'
import { installCalendarRules } from './calendar'
import { installAchievementRules } from './achievements'
import { installReviewRules } from './review'
import { eligible, installPromotionRules, nextPromotion, requirementStatus } from './promotion'
import { rankById } from '../data/ranks'
import { installContestRules } from './contest'
import { installCapstoneRules } from './capstone'
import { installTextbookRules } from './textbook'
import { installMasteryRules } from './mastery'
import { installDailyRules } from './daily'
import { installDrillRules } from './drill'
import { installWeakRules, weakSpots } from './weak'
import { hardBoard } from './hard'
import { mainWorkspace } from './workspaces'
import { installEndingRules } from './ending'
import { installLookRules } from './look'
import { namingLine } from './naming'
import { installEduCleanupRules } from './eduCleanup'
import { installTrialRules } from './trial'
import { installWaysRules } from './ways'
import { installGoldenRules } from './golden'
import { installSideRules } from './side'
import { installTeachRules } from './teach'
import { installLegalRules } from './legal'
import { installTicketRules } from './tickets'
import { installLeaveRules, offToday } from './leave'
import { installChangeRules } from './change'
import { installCronRules } from './cron'
import { installForkRules } from './fork'
import { installBossRules } from './boss'

const rooms: BossId[] = ['devil', 'angel']

/**
 * How the game reacts to what happens. Each rule only listens to events,
 * so new systems (salary, incidents, contests) are added here without touching the others.
 */
export function installRules() {
  // The campaign goes first: the morning's own news (promotion, review) comes after it.
  installCampaignRules()
  installVisitRules()
  installWalletRules()
  // Rent is taken on payday, after the pay.
  installHouseRules()
  installStockRules()
  installCompanyRules()
  installFloorRules()
  installHeirRules()
  installConditionRules()
  installEduCleanupRules()
  installHomeRules()
  installShopRules()
  installRecordRules()
  installPlayStatsRules()
  installPlaytestRules()
  installNotesRules()
  installBondRules()
  installBondSceneRules()
  installNewsRules()
  // Accidents before incidents: walking out on an emergency is noticed before it is closed.
  installAccidentRules()
  installDisciplineRules()
  installCalendarRules()
  installMeetingRules()
  installEventCutRules()
  installDeskRules()
  installPcRules()
  installIncidentRules()
  installOnCallRules()
  installWaysRules()
  installGoldenRules()
  installTrialRules()
  installReviewRules()
  installLegalRules()
  installTicketRules()
  installLeaveRules()
  installChangeRules()
  installCronRules()
  installPromotionRules()
  installContestRules()
  installCapstoneRules()
  installTextbookRules()
  installMasteryRules()
  installWeakRules()
  installDrillRules()
  installDailyRules(() => mainWorkspace)
  installSideRules(() => mainWorkspace)
  installTeachRules(() => mainWorkspace)
  installEndingRules()
  installBlackRules()
  installBossRules()
  installFounderRules()
  installLookRules()
  // Last: achievements look at the save after every other rule has had its say.
  installAchievementRules()
  installTitleRules()

  // Leaving with unfinished work is handled in person (visits.ts: devil-leave-unfinished).
  on('day.ended', ({ unfinished }) => {
    if (!unfinished) say('angel', '오늘 수고 많았어요! 내일 봐요')
  })

  // ── Story: bosses talk around each mission ──
  on('mission.assigned', ({ missionId }) => {
    const def = missionById[missionId]
    if (!def) return
    def.story.assign.forEach(post)
    const naming = namingLine(def)
    if (naming) say(def.from, naming)
    // At the subsidiary (블랙기업 루트): the deadline and the handover step.
    const black = blackAssignLine(missionId)
    if (black) say('devil', black)
  })
  on('mission.step', ({ missionId, stepId }) => missionById[missionId]?.story.steps?.[stepId]?.forEach(post))
  on('mission.completed', ({ missionId }) => missionById[missionId]?.story.complete.forEach(post))
  // The first time there is nothing left to do, say how a day ends (nothing on screen did).
  on('mission.completed', () => {
    if (store.career.day === 0 && !store.work.queue.length)
      say(
        'angel',
        '오늘 연습은 여기까지예요! 왼쪽 아래 시작 버튼 → `퇴근하기` 를 누르면 집에 가요. 집에서 쉬거나 공부하고 `잠자기` 를 누르면 내일이에요.',
      )
  })
  // 두 상사의 길 (G-9f): after the mission's own lines, 마도진 asks which way.
  installForkRules()
  // 권한 신청 1 (G-2b): the approved DB 읽기 request is what opens the DB client.
  on('mission.completed', ({ missionId }) => {
    if (missionId === 'edu-db-access') store.flags.dbAccess = true
  })

  // ── Archive: finished work can be replayed ──
  on('mission.completed', ({ missionId }) => {
    if (store.records[missionId]) return
    store.records[missionId] = {
      doneAt: `Day ${store.career.day} ${stamp()}`,
      runs: 0,
      stars: 0,
      bestSeconds: null,
      bestCommands: null,
    }
  })
}

/** The next rank-track mission not done, assigned or queued yet. */
export function nextTrackMission(): string | null {
  const taken = new Set([store.work.current, ...store.work.queue])
  const track = trackOf(store.career.rank)
  // From the exit rank, with the black work done, the interview for 본사 comes next (G-9e).
  if (exitInterviewDue()) track.unshift(EXIT_MISSION)
  return track.find((id) => !store.records[id] && !taken.has(id) && !optionalTraining(id)) ?? null
}

/**
 * Something worth doing on a morning with no new work, from where this player stands: the weakest
 * wiki chapter, a 하드 업무 open to them, a finished job with few stars,
 * a job this game does not hand out. At most one of each.
 */
export function quietIdeas(): string[] {
  const weak = weakSpots.value[0]
  const hard = hardBoard.value.filter((h) => h.state === 'open').at(-1)
  const [low] = Object.entries(store.records)
    .filter(([id, r]) => missionById[id] && r.stars < 2 && !isTraining(id))
    .sort(([, a], [, b]) => a.stars - b.stars)
  const other = Object.keys(missionById).find((id) => undrawnWork(id) && !store.records[id])
  return [
    ...(weak ? [`· 약한 곳 다시 보기: 위키 「${weak.chapter.title}」 (${weak.why})`] : []),
    ...(hard ? [`· 하드 업무: 「${hard.mission.title}」 (포털 게시판, 상금 ${won(hard.mission.prize)})`] : []),
    ...(low ? [`· 복습: 기록실에서 「${missionById[low[0]]!.title}」 별 2개 이상 받기`] : []),
    ...(other ? [`· 이번 판에 안 나온 업무: 기록실에서 「${missionById[other]!.title}」 풀어 보기`] : []),
  ]
}

/** A morning with no new work: say what is left before the next promotion, so the day has a direction. */
export function quietMorning(): Line[] | null {
  const next = nextPromotion.value
  if (!next) return null
  const unmet = requirementStatus()
    .filter((r) => !r.met)
    .map((r) => r.label)
  if (!unmet.length) return null
  const ideas = quietIdeas()
  const shown = unmet.slice(0, 3).map((l) => `· ${l}`)
  if (unmet.length > 3) shown.push(`· 그 밖에 ${unmet.length - 3}개 (포털에서 확인)`)
  return [
    {
      from: 'angel',
      at: '09:03',
      text: [
        `좋은 아침이에요! 오늘은 새로 배정된 업무가 없어요. ${rankById[next.to].name} 진급까지 남은 것:`,
        ...shown,
        ...(ideas.length
          ? ['오늘은 이런 걸 해 보면 어때요?', ...ideas]
          : ['위키 장을 익히거나, 기록실에서 지난 업무로 별을 모으거나, 상사들 메시지에 답해 두기 좋은 날이에요.']),
      ].join('\n'),
    },
  ]
}

function installCampaignRules() {
  // ── Campaign: a new day brings its messages and missions ──
  on('day.started', ({ day }) => {
    for (const room of rooms) {
      note(room, `Day ${day}`)
      store.pending[room] = null // yesterday's questions are no longer waiting
    }
    if (store.work.completed) {
      store.work.current = null
      store.work.completed = false
      store.work.done = []
    }
    // At your own company nothing is handed out: the project board is the day's work.
    if (onFounder()) return
    // Saves from before a mission existed still get it (it waits in the queue),
    // except the 입사 교육: it is for a first morning, not for someone already at work.
    const taken = new Set([store.work.current, ...store.work.queue])
    // A 경력직 never had the first days (nor their work) at all.
    const missed = (careerHire() ? [] : campaign)
      .filter((p) => p.day < day)
      .flatMap((p) => p.missions)
      .filter((id) => !store.records[id] && !taken.has(id) && !isTraining(id))
    if (missed.length) {
      say('angel', `지난 업무 ${missed.length}건이 새로 등록됐어요. 포털에서 순서대로 진행해요!`)
      missed.forEach(assign)
    }
    const plan = careerHire() ? quietDay(day) : planFor(day)
    if (plan.missions.length) {
      // New work waits in the queue behind yesterday's.
      if (hasOpenWork()) carryOverMorning.forEach(post)
      plan.morning.forEach(post)
      plan.missions.forEach(assign)
      return
    }
    // 연차 (game/leave.ts): nothing new is handed out, and yesterday's work waits for tomorrow.
    if (offToday(day) === 'full') return
    if (hasOpenWork()) return carryOverMorning.forEach(post)
    if (eligible()) return // HR announces the promotion review instead
    // A team project week (game/team.ts): the rank-track work waits until it is done.
    if (store.team.active)
      return say('angel', '이번 주는 팀 프로젝트 주간이라 새 업무는 쉬어요. 팀 보드 (board) 에서 이어서 해요.')
    const track = nextTrackMission()
    if (track) {
      // A first job with a new tool comes after its 기초 교육 (skipped if already done).
      for (const id of trainingFor(track, heldBack)) if (!store.records[id] && !careerHire()) assign(id)
      assign(track)
    } else (quietMorning() ?? plan.morning).forEach(post)
  })
}
