import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { readChanges, saveChanges } from '../../groupware/change'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 배포 승인 (docs/GAPS_PLAN.md G-2e, 미들, before `cherry-pick-hotfix`), taught by 최유나:
 * look at the code freeze calendar, write a change request (무엇 · 영향 · 되돌리기) that 마도진 approves,
 * then a hotfix request, the only kind that goes out in a freeze. Judged by the change file, so the
 * groupware's 배포 승인 tab and `gw change` both count.
 */

export const WHAT = '버스 도착 캐시 시간을 30초에서 10초로 줄임 (commute-api 1.4.2)'
export const IMPACT = '맑은 출근길 앱 버스 도착 화면, 배포 중 30초 재시작, 사용자 적은 14시'
export const ROLLBACK = '이전 이미지 태그 1.4.1 로 롤백 후 재시작 (5분)'
export const HOTFIX = '장애 수정: 버스 API 타임아웃 오류로 504, 캐시 폴백 켬'

/** Forget earlier requests (the practice disk; the work PC keeps its history). */
async function clear(disk: Disk) {
  const s = await readChanges(disk)
  s.requests = []
  s.seenFreeze = false
  await saveChanges(disk, s)
}

const approvedOnes = async (ws: Workspace) =>
  (await readChanges(ws.disk)).requests.filter((r) => r.status === 'approved')

async function lastRejection(ws: Workspace): Promise<string | null> {
  const last = (await readChanges(ws.disk)).requests.at(-1)
  return last?.status === 'rejected' ? `${last.note} 고쳐서 다시 올려요.` : null
}

export const changeTraining: MissionDef = {
  id: 'edu-change-request',
  title: '기초 교육: 배포 승인 (변경 요청서 · 코드 프리즈)',
  summary:
    '코드 프리즈 일정을 확인하고, 무엇 · 영향 · 되돌리기 방법을 쓴 변경 요청서를 올려 마도진 실장의 승인을 받은 뒤, 프리즈 때도 나가는 핫픽스 요청을 하나 더 올린다.',
  rank: '미들',
  skill: 'Git · 배포',
  service: '기초 교육',
  from: 'angel',
  chapter: 'collab-ci',
  parSeconds: 240,
  parCommands: 4,

  async setup(disk) {
    await clear(disk)
  },

  steps: [
    {
      id: 'freeze',
      label: '코드 프리즈 일정 확인하기',
      hint: '`gw freeze`. 명절 앞 주 · 블랙프라이데이 주에는 운영 배포가 핫픽스만 돼요.',
      gui: '바탕화면 **그룹웨어** → `배포 승인` 탭 위쪽의 코드 프리즈 일정.',
      check: async (ws) => (await readChanges(ws.disk)).seenFreeze,
    },
    {
      id: 'request',
      label: '변경 요청서 올려 승인 받기 (무엇 · 영향 · 되돌리기)',
      hint: `\`gw change request --what '${WHAT}' --impact '${IMPACT}' --rollback '${ROLLBACK}'\`. 되돌리기는 "어떻게" 가 있어야 해요 (revert · 이전 이미지로 롤백 · 플래그 끄기).`,
      gui: '그룹웨어 → `배포 승인` 탭 → 무엇 · 영향 · 되돌리기 방법을 쓰고 `요청`.',
      check: async (ws) => (await approvedOnes(ws)).some((r) => !r.hotfix),
      stuck: lastRejection,
    },
    {
      id: 'hotfix',
      label: '핫픽스 변경 요청 올려 승인 받기',
      hint: `\`gw change request --hotfix --what '${HOTFIX}' --impact '…' --rollback '…'\`. 핫픽스는 장애 · 버그를 고치는 것만이에요.`,
      gui: '그룹웨어 → `배포 승인` 탭에서 `핫픽스` 를 체크하고 장애를 고치는 변경으로 `요청`.',
      check: async (ws) => (await approvedOnes(ws)).some((r) => r.hotfix),
      stuck: lastRejection,
    },
  ],

  solution: [
    {
      title: '프리즈 일정',
      commands: ['gw freeze'],
      text: '트래픽이 몰리거나 고칠 사람이 없는 때 (명절 연휴 앞, 큰 할인 행사) 는 배포를 멈춘다. 그때는 장애를 고치는 핫픽스만 나간다.',
    },
    {
      title: '변경 요청서',
      commands: [`gw change request --what '${WHAT}' --impact '${IMPACT}' --rollback '${ROLLBACK}'`, 'gw change'],
      text: '무엇을 바꾸는지, 누가 · 어디가 영향을 받는지, 잘못되면 어떻게 되돌리는지. 승인하는 사람은 되돌리기 방법부터 본다.',
    },
    {
      title: '핫픽스',
      commands: [
        `gw change request --hotfix --what '${HOTFIX}' --impact '버스 도착 화면만, 재시작 30초' --rollback '설정 되돌리고 재시작 (revert)'`,
      ],
      text: '핫픽스도 변경 요청은 쓴다. 급할수록 되돌리기 방법이 중요하다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '미들부터는 운영 배포를 직접 맡아요. 그 전에 배포 승인 절차를 {{yuna}} 님이 알려 줄 거예요!',
      },
      {
        from: 'yuna',
        text: '최유나입니다. 운영 배포 전에는 변경 요청서를 올리고 실장님 승인을 받습니다. 먼저 코드 프리즈 일정부터 보세요. gw freeze.',
      },
    ],
    steps: {
      freeze: [{ from: 'yuna', text: '프리즈 주에는 핫픽스만. 이제 변경 요청서. 무엇, 영향, 되돌리기.' }],
      request: [{ from: 'yuna', text: '실장님 승인 났습니다. 되돌릴 방법이 있어서입니다. 핫픽스도 하나 써 보세요.' }],
    },
    complete: [
      {
        from: 'yuna',
        text: '배포 승인 끝입니다. 되돌릴 방법이 없는 배포는 승인되지 않습니다. 오늘 핫픽스 업무에서 바로 씁니다.',
      },
    ],
  },
}
