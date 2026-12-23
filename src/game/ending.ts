import { bondOf, farewellsForEnding } from './bond'
import type { CoworkerId } from '../data/bond'
import { reactive, watchEffect } from 'vue'
import { rankTrack } from '../data/campaign'
import { balance } from '../config/balance'
import { blackPay, blackWork, careerHire } from './black'
import { blackEndingLine, blackEndingOf, blackLetter } from '../data/black'
import type { BlackEnding } from '../data/black'
import { missionById } from '../missions'
import { on } from './events'
import type { BossId } from '../data/messages'
import { rankById } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { chapters } from '../data/textbook'
import { staffById } from '../data/staff'
import { onPath } from './path'
import { say, store } from './store'

/** The kind of CTO the player became, from how the two bosses see them. */
export type Route = 'tech' | 'manage' | 'balance'

export const routes: Record<Route, { title: string; desc: string }> = {
  tech: {
    title: '테크 리드형 CTO',
    desc: '코드 품질과 사람을 키우는 데 시간을 썼어요. 팀원이 먼저 물어보러 오는 CTO.',
  },
  manage: {
    title: '실행형 CTO',
    desc: '일정과 장애 앞에서 물러서지 않았어요. 약속한 날에 결과를 내는 CTO.',
  },
  balance: {
    title: '균형형 CTO',
    desc: '사람도 일정도 놓지 않았어요. 두 상사 모두가 믿고 맡기는 CTO.',
  },
}

/** Affinity gap between the bosses that decides a route. */
const ROUTE_GAP = 8

export function routeOf(affinity: Record<BossId, number>): Route {
  const gap = affinity.angel - affinity.devil
  if (gap >= ROUTE_GAP) return 'tech'
  if (gap <= -ROUTE_GAP) return 'manage'
  return 'balance'
}

const GRADES = ['S', 'A', 'B', 'C', 'D']

export interface Retrospective {
  days: number
  missions: number
  stars: number
  incidentsResolved: number
  incidentsFailed: number
  learned: number
  chapters: number
  reviews: number
  bestGrade: string | null
  contests: number
  bestContestRank: number | null
  capstones: number
  bestCapstoneRank: number | null
  prizes: number
  startSalary: number
  salary: number
  /** Each rank and the day it began. */
  timeline: { day: number; rank: RankId }[]
  route: Route
  letters: { from: BossId; text: string }[]
  /** Colleagues the player got on well with, closest first (동료 호감도). */
  farewells: { id: CoworkerId; name: string; text: string; bond: number }[]
  /** Decisions made as CTO (the work handed out after the ending), oldest first. */
  decisions: { title: string; doneAt: string }[]
  /** The black path's look back (null on the other paths). */
  black: BlackLook | null
}

/** 블랙기업 CTO: what the player did about the company they were sent to. */
export interface BlackLook extends BlackEnding {
  /** The day the slot came onto the path, and how. */
  since: number
  how: 'start' | 'transfer'
  /** Days the player left after hours (야근 일수). */
  lateDays: number
  /** 바꾼 문화: the black-only work done, in the order it came. */
  culture: { title: string; line: string }[]
  /** Black-only work there is in all. */
  cultureTotal: number
}

function blackLook(): BlackLook {
  const all = blackWork('cto')
  const culture = all
    .filter((id) => store.records[id])
    .map((id) => ({ title: missionById[id]!.title, line: missionById[id]!.culture ?? '' }))
  return {
    ...blackEndingOf(culture.length, all.length),
    since: store.path.since,
    how: store.path.how === 'transfer' ? 'transfer' : 'start',
    lateDays: store.log.lateDays,
    culture,
    cultureTotal: all.length,
  }
}

function best<T>(list: T[], key: (t: T) => number): number | null {
  return list.length ? Math.min(...list.map(key)) : null
}

/** A boss's last letter: warmer when they like the player a lot. */
function letter(from: BossId, affinity: number, route: Route): string {
  const close = affinity >= 90
  if (from === 'angel') {
    if (route === 'tech' || close)
      return '첫날 터미널 앞에서 굳어 있던 거 기억나요? 이제는 당신이 쓴 런북으로 신입이 배워요. 제가 가르친 것보다 당신이 스스로 찾은 게 훨씬 많았어요. 정말 자랑스러워요.'
    return '바쁜 날이 많았죠. 그래도 모르는 건 꼭 물어보고, 실수하면 회고로 남겼어요. 그 습관이 CTO 자리까지 데려온 거예요. 앞으로도 사람을 먼저 봐 줘요.'
  }
  if (route === 'manage' || close)
    return '처음엔 금방 그만둘 줄 알았다. 새벽 장애에도, 말도 안 되는 마감에도 끝까지 남았지. 이제 일정은 네가 정해. 대신 핑계는 여전히 안 통한다.'
  return '내가 몰아붙일 때마다 숫자로 답했지. 그게 마음에 들었다. CTO 는 결정하고 책임지는 자리다. 이제 네 결정을 보여 줘.'
}

/** The rank a 경력직 slot starts at. */
const START = balance.black.startRank

/** Everything the player did, from the first day to CTO. */
export function retrospective(): Retrospective {
  const passed = store.promotion.history.filter((p) => p.passed)
  const route = routeOf(store.affinity)
  const black = onPath('black') ? blackLook() : null
  const log = Object.values(store.incidentLog)
  const grades = store.review.history.map((r) => r.grade).filter((g) => GRADES.includes(g))
  return {
    days: store.career.day,
    missions: Object.keys(store.records).length,
    stars: Object.values(store.records).reduce((sum, r) => sum + r.stars, 0),
    incidentsResolved: log.filter((s) => s === 'resolved').length,
    incidentsFailed: log.filter((s) => s === 'failed').length,
    learned: Object.keys(store.textbook.learned).length,
    chapters: chapters.length,
    reviews: store.review.history.length,
    bestGrade: grades.length ? GRADES[Math.min(...grades.map((g) => GRADES.indexOf(g)))]! : null,
    contests: store.contest.history.length,
    bestContestRank: best(store.contest.history, (h) => h.rank),
    capstones: store.capstone.history.length,
    bestCapstoneRank: best(store.capstone.history, (h) => h.rank),
    prizes:
      store.capstone.history.reduce((sum, h) => sum + (h.prize ?? 0), 0) +
      store.contest.history.reduce((sum, h) => sum + (h.prize ?? 0), 0),
    startSalary: careerHire() ? blackPay(rankById[START].salary) : rankById.intern.salary,
    salary: store.wallet.salary,
    timeline: [{ day: 1, rank: careerHire() ? START : 'intern' }, ...passed.map((p) => ({ day: p.day, rank: p.to }))],
    route,
    letters: (['angel', 'devil'] as BossId[]).map((b) => ({
      from: b,
      text: black ? blackLetter(b, black.culture.length) : letter(b, store.affinity[b], route),
    })),
    farewells: farewellsForEnding().map((f) => ({ ...f, bond: bondOf(f.id) })),
    decisions: ctoTrack()
      .filter((id) => store.records[id])
      .map((id) => ({ title: missionById[id]!.title.replace(/^\[CTO\]\s*/, ''), doneAt: store.records[id]!.doneAt })),
    black,
  }
}

// ── The ending screen ──

/** `epilogue`: the second look back, after the CTO's first year of decisions. */
export const ending = reactive({ open: false, mode: 'cto' as 'cto' | 'epilogue' | 'black' })

const ctoTrack = () => rankTrack.cto ?? []

/** Every CTO decision is made and the look back at that year has not been shown yet. */
export function epilogueDue(): boolean {
  return (
    store.career.rank === 'cto' &&
    onPath('cto') &&
    store.ending.seen &&
    !store.ending.epilogue &&
    ctoTrack().every((id) => store.records[id])
  )
}

const endsAtCto = () => onPath('cto') || onPath('black')

/** Show the ending (or, later, the retrospective again). */
export function openEnding() {
  // The CTO path and the black path end at CTO (블랙기업 CTO); the founder path ends its own way.
  if (store.career.rank !== 'cto' || !endsAtCto()) return
  ending.mode = onPath('black') ? 'black' : store.ending.epilogue || epilogueDue() ? 'epilogue' : 'cto'
  ending.open = true
  store.examOpen = true
}

export function closeEnding() {
  if (!ending.open) return
  ending.open = false
  store.examOpen = false
  if (ending.mode === 'epilogue') {
    if (store.ending.epilogue) return
    store.ending.epilogue = true
    say(
      'cto',
      '1년 동안 내린 결정들, 이사회에서 그대로 읽었어요. 멈출 곳은 멈추고, 아낄 곳은 아끼고, 제 아이디어는 정중히 미뤘죠. 다티부스의 기술은 이제 당신 이름으로 기억될 거예요. 고마워요.',
    )
    return
  }
  if (store.ending.seen) return
  store.ending.seen = true
  store.ending.day = store.career.day
  if (ending.mode === 'black') return say('devil', blackEndingLine)
  say(
    'cto',
    '정혜원 대표님이 이사회로 가시면서 제가 대표를 맡게 됐어요. 기술위원회는 맡기고 가요. 앞으로 다티부스의 기술 방향은 당신이 정해요. 첫 결정, 기대할게요.',
  )
}

/** After the CTO interview: the ending, once. */
export function maybeShowEnding() {
  if (store.career.rank === 'cto' && endsAtCto() && !store.ending.seen) openEnding()
}

// ── 백도윤 moves up when the player becomes CTO ──

const before = { ...staffById.cto }
const ceoBefore = { ...staffById.ceo }

export function installEndingRules() {
  // The morning after the last CTO decision: look back at the year once more.
  on('day.started', () => {
    if (epilogueDue()) openEnding()
  })
  watchEffect(
    () => {
      const cto = staffById.cto
      const ceo = staffById.ceo
      // At the subsidiary the player is its CTO: nobody at 본사 changes seats.
      if (store.career.rank === 'cto' && !onPath('black')) {
        ceo.title = '이사회 의장'
        ceo.role = '다티부스를 세운 사람. 대표 자리를 백도윤에게 넘기고 이사회를 맡았어요.'
        cto.title = '대표'
        cto.role = '대표이사. 기술위원회를 새 CTO 에게 넘기고 회사 전체를 맡았어요.'
        cto.askFor = '회사 방향 · 투자'
      } else {
        ceo.title = ceoBefore.title
        ceo.role = ceoBefore.role
        cto.title = before.title
        cto.role = before.role
        cto.askFor = before.askFor
      }
    },
    { flush: 'sync' },
  )
}
