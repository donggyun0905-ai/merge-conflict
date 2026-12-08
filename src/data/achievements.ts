import type { Progress } from '../game/store'
import { companyEvents } from './calendar'
import { missions } from '../missions'
import { chapters } from './textbook'
import { ranks } from './ranks'
import type { RankId } from './ranks'
import { floorPeople, MEETINGS_FOR_ACHIEVEMENT } from './officeLife'

/**
 * Achievements: small milestones read from the save (never from what was typed). Some are proud,
 * some are funny, a few are warnings in disguise ("운영 DB 를 날려 봤다").
 */

export type AchievementGroup = 'work' | 'git' | 'incident' | 'career' | 'people' | 'life' | 'oops'
export const groupNames: Record<AchievementGroup, string> = {
  work: '업무',
  git: 'Git',
  incident: '장애',
  career: '커리어',
  people: '사람',
  life: '회사 생활',
  oops: '사고',
}

export interface Achievement {
  id: string
  name: string
  /** How it is earned (shown once earned, or with everything open). */
  desc: string
  group: AchievementGroup
  /** Not shown before it is earned (a surprise). */
  secret?: boolean
  check(p: Progress): boolean
}

const done = (p: Progress) => Object.keys(p.records).length
const resolved = (p: Progress) => Object.values(p.incidentLog).filter((v) => v === 'resolved').length
const rankAtLeast = (p: Progress, r: RankId) =>
  ranks.findIndex((x) => x.id === p.career.rank) >= ranks.findIndex((x) => x.id === r)
const accidents = (p: Progress, kinds: string[]) => p.accidents.log.some((a) => kinds.includes(a.kind))
const threeStars = (p: Progress) => Object.values(p.records).filter((r) => r.stars >= 3).length

export const achievements: Achievement[] = [
  // ── 업무 ──
  { id: 'first-mission', group: 'work', name: '첫 업무', desc: '업무를 처음으로 끝냈다', check: (p) => done(p) >= 1 },
  { id: 'missions-10', group: 'work', name: '손에 익었다', desc: '업무 10개 완료', check: (p) => done(p) >= 10 },
  { id: 'missions-25', group: 'work', name: '믿고 맡기는 사람', desc: '업무 25개 완료', check: (p) => done(p) >= 25 },
  {
    id: 'missions-all',
    group: 'work',
    name: '다 해 봤어요',
    desc: '모든 업무 완료',
    // Work of one path only (블랙기업 전용) does not count: a slot can be on one path.
    check: (p) => missions.every((m) => m.path || p.records[m.id]),
  },
  { id: 'three-stars', group: 'work', name: '별 셋', desc: '기록실 연습에서 별 3개', check: (p) => threeStars(p) >= 1 },
  {
    id: 'three-stars-10',
    group: 'work',
    name: '연습벌레',
    desc: '별 3개 업무 10개',
    check: (p) => threeStars(p) >= 10,
  },
  {
    id: 'remote-work',
    group: 'work',
    name: '집에서도 회사',
    desc: '퇴근하고 집에서 업무를 끝냈다',
    check: (p) => p.achievementsData.remoteDone,
  },

  // ── Git ──
  {
    id: 'first-push',
    group: 'git',
    name: '첫 push',
    desc: '원격 저장소에 처음 올렸다',
    check: (p) => p.pushes.length >= 1,
  },
  { id: 'push-20', group: 'git', name: '부지런한 push', desc: 'push 20번', check: (p) => p.pushes.length >= 20 },
  {
    id: 'first-conflict',
    group: 'git',
    name: 'Merge Conflict',
    desc: '머지 충돌을 처음 만났다 (게임 이름이 여기서 왔어요)',
    check: (p) => p.achievementsData.conflicts >= 1,
  },
  {
    id: 'conflicts-5',
    group: 'git',
    name: '충돌 전문가',
    desc: '머지 충돌 5번',
    check: (p) => p.achievementsData.conflicts >= 5,
  },

  // ── 장애 ──
  {
    id: 'incident-1',
    group: 'incident',
    name: '첫 장애 대응',
    desc: '긴급 장애를 해결했다',
    check: (p) => resolved(p) >= 1,
  },
  { id: 'incident-5', group: 'incident', name: '불 끄는 사람', desc: '장애 5건 해결', check: (p) => resolved(p) >= 5 },
  {
    id: 'incident-failed',
    group: 'incident',
    name: '밤새 막은 건 남이었다',
    desc: '장애를 시간 안에 못 막았다',
    secret: true,
    check: (p) => Object.values(p.incidentLog).includes('failed'),
  },
  {
    id: 'praised',
    group: 'incident',
    name: '빠른 손',
    desc: '장애를 빨리 끝내고 팀장에게 칭찬받았다',
    check: (p) => p.discipline.praised >= 1,
  },

  // ── 커리어 ──
  { id: 'rank-junior', group: 'career', name: '주니어', desc: '주니어로 진급', check: (p) => rankAtLeast(p, 'junior') },
  { id: 'rank-mid', group: 'career', name: '미들', desc: '미들로 진급', check: (p) => rankAtLeast(p, 'mid') },
  { id: 'rank-senior', group: 'career', name: '시니어', desc: '시니어로 진급', check: (p) => rankAtLeast(p, 'senior') },
  { id: 'rank-lead', group: 'career', name: '리드', desc: '리드로 진급', check: (p) => rankAtLeast(p, 'lead') },
  { id: 'rank-cto', group: 'career', name: 'CTO', desc: 'CTO 가 됐다', check: (p) => rankAtLeast(p, 'cto') },
  {
    id: 'clean-senior',
    group: 'career',
    name: '꾸중 0번으로 시니어',
    desc: '실장실에 한 번도 안 불려 가고 시니어',
    check: (p) => rankAtLeast(p, 'senior') && p.discipline.scolds === 0,
  },
  {
    id: 'review-s',
    group: 'career',
    name: 'S 등급',
    desc: '분기 평가 S',
    check: (p) => p.review.history.some((r) => r.grade === 'S'),
  },
  {
    id: 'contest-1',
    group: 'career',
    name: '사내 대회 1등',
    desc: '코딩 대회 1등',
    check: (p) => p.contest.history.some((c) => c.rank === 1),
  },
  {
    id: 'capstone-prize',
    group: 'career',
    name: '캡스톤 수상',
    desc: '캡스톤 프로젝트로 상금',
    check: (p) => p.capstone.history.some((c) => c.prize > 0),
  },
  { id: 'ending', group: 'career', name: '끝까지', desc: '엔딩을 봤다', check: (p) => p.ending.seen },

  // ── 사람 ──
  {
    id: 'angel-90',
    group: 'people',
    name: '팀장의 오른팔',
    desc: '한결 팀장 호감도 90',
    check: (p) => p.affinity.angel >= 90,
  },
  {
    id: 'devil-80',
    group: 'people',
    name: '실장이 웃었다',
    desc: '마도진 실장 호감도 80',
    check: (p) => p.affinity.devil >= 80,
  },
  {
    id: 'devil-0',
    group: 'people',
    name: '눈 밖에 났다',
    desc: '마도진 실장 호감도 0',
    secret: true,
    check: (p) => p.affinity.devil <= 0,
  },
  {
    id: 'textbook-10',
    group: 'people',
    name: '위키 열독',
    desc: '사내 위키 10장 익힘',
    check: (p) => Object.keys(p.textbook.learned).length >= 10,
  },
  {
    id: 'textbook-all',
    group: 'people',
    name: '걸어 다니는 위키',
    desc: '사내 위키 모든 장 익힘',
    check: (p) => Object.keys(p.textbook.learned).length >= chapters.length,
  },

  // ── 회사 생활 ──
  {
    id: 'first-weekend',
    group: 'life',
    name: '불금 다음 날',
    desc: '첫 주말을 보냈다',
    check: (p) => p.calendar.weekends >= 1,
  },
  { id: 'weekends-10', group: 'life', name: '주말 열 번', desc: '주말 10번', check: (p) => p.calendar.weekends >= 10 },
  {
    id: 'events-3',
    group: 'life',
    name: '행사 단골',
    desc: '회사 행사 3번',
    check: (p) => Object.keys(p.calendar.events).length >= 3,
  },
  {
    id: 'events-all',
    group: 'life',
    name: '1년 다녔다',
    desc: `회사 행사 ${companyEvents.length}번 모두`,
    check: (p) => Object.keys(p.calendar.events).length >= companyEvents.length,
  },
  {
    id: 'no-overtime',
    group: 'life',
    name: '야근 없이 한 달',
    desc: '20일 연속 제시간 퇴근',
    check: (p) => p.calendar.onTimeStreak >= 20,
  },
  {
    id: 'coffee-3',
    group: 'life',
    name: '카페인 수혈',
    desc: '하루에 커피 세 잔',
    check: (p) => p.condition.coffeeToday >= 3,
  },
  {
    id: 'million',
    group: 'life',
    name: '통장 백만',
    desc: '잔고 100만 원',
    check: (p) => p.wallet.cash >= 1_000_000,
  },
  {
    id: 'desk-bloom',
    group: 'life',
    name: '꽃이 폈다',
    desc: '책상 화분에 7일 연속 물을 줬다',
    check: (p) => (p.desk.bloomed ?? []).length >= 1,
  },

  // ── 사고 ──
  {
    id: 'oops-db',
    group: 'oops',
    name: '운영 DB 를 날려 봤다',
    desc: '운영 DB 테이블을 지우거나 비웠다',
    secret: true,
    check: (p) => accidents(p, ['db-drop', 'db-wipe', 'db-mass-change']),
  },
  {
    id: 'oops-secret',
    group: 'oops',
    name: '키가 새어 나갔다',
    desc: '비밀값을 커밋했다',
    secret: true,
    check: (p) => accidents(p, ['secret-commit']),
  },
  {
    id: 'oops-main',
    group: 'oops',
    name: 'main 은 보호받는다',
    desc: 'main 에 직접 push 하려다 막혔다',
    check: (p) => accidents(p, ['main-push']),
  },
  {
    id: 'oops-letter',
    group: 'oops',
    name: '시말서',
    desc: '시말서를 썼다',
    secret: true,
    check: (p) => p.discipline.letters.length >= 1,
  },
  {
    id: 'oops-regular',
    group: 'oops',
    name: '실장실 단골',
    desc: '실장실에 5번 불려 갔다',
    secret: true,
    check: (p) => p.discipline.scolds >= 5,
  },
  {
    id: 'oops-insider',
    group: 'oops',
    name: '타이밍이 수상한데요',
    desc: '장애가 한창일 때 우리 회사 주식을 팔았다 (8-9 증권)',
    secret: true,
    check: (p) => !!p.stocks?.insider,
  },
  // 7-4: life on the floor (game/officeLife.ts, game/meeting.ts).
  {
    id: 'floor-hello',
    group: 'people',
    name: '층 한 바퀴',
    desc: '개발 층 자리에 앉은 8명 모두에게 말 걸기',
    check: (p) => floorPeople.every((id) => p.floor.talked?.includes(id)),
  },
  {
    id: 'floor-meetings',
    group: 'life',
    name: '회의실 붙박이',
    desc: `월요일 주간회의 ${MEETINGS_FOR_ACHIEVEMENT}번 들어가기`,
    check: (p) => (p.floor.meetings ?? 0) >= MEETINGS_FOR_ACHIEVEMENT,
  },
  {
    id: 'black-floor-late',
    group: 'life',
    name: '꺼지지 않는 층',
    desc: '자회사에서 밤 9시 넘어 고개 들어 층 보기',
    check: (p) => !!p.floor.lateLook,
  },
]

export const achievementById = Object.fromEntries(achievements.map((a) => [a.id, a])) as Record<string, Achievement>
