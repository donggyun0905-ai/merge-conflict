import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ACCESS, approved, readGroupware, saveGroupware } from '../../groupware/groupware'
import type { AccessKind } from '../../groupware/groupware'
import type { MissionDef } from '../types'

/**
 * 권한 신청 (docs/GAPS_PLAN.md G-2b): in a company, access to a database is asked for with a reason
 * and a period, and someone signs it. Two short lessons on the groupware's 권한 신청 tab (or `gw access`):
 * DB 읽기 before the first SQL lesson (윤성호 approves), and 운영 DB 쓰기 before the first job that
 * deletes rows on the live database (마도진 approves, for days and not months).
 */

/** Forget earlier requests of this kind (the practice disk; the work PC keeps its history). */
async function clearRequests(disk: Disk, kind: AccessKind) {
  const s = await readGroupware(disk)
  s.requests = s.requests.filter((r) => r.kind !== kind)
  await saveGroupware(disk, s)
}

const sent = async (ws: Workspace, kind: AccessKind) =>
  (await readGroupware(ws.disk)).requests.some((r) => r.kind === kind)
const granted = async (ws: Workspace, kind: AccessKind) => !!approved(await readGroupware(ws.disk), kind)

/** The approver's last "no", said once when the player is stuck. */
async function lastRejection(ws: Workspace, kind: AccessKind): Promise<string | null> {
  const last = (await readGroupware(ws.disk)).requests.filter((r) => r.kind === kind).at(-1)
  return last?.status === 'rejected' ? `${last.note} 다시 신청해요.` : null
}

export const READ_REASON = '입사 교육: SQL 기초로 reports 테이블을 SELECT 로 조회'
export const WRITE_REASON = '업무 orphan-reports-join: reports 테이블의 탈퇴 회원 제보 삭제, 삭제 전 백업'

export const dbAccessTraining: MissionDef = {
  id: 'edu-db-access',
  title: '권한 신청 1: DB 읽기 권한 받기',
  summary: '그룹웨어 권한 신청에서 DB 읽기 권한을 사유 · 기한과 함께 신청하고, 윤성호 책임의 승인을 받는다.',
  rank: '인턴',
  skill: 'SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'sql-select',
  parSeconds: 120,
  parCommands: 2,

  async setup(disk) {
    await clearRequests(disk, 'db-read')
  },

  steps: [
    {
      id: 'request',
      label: 'DB 읽기 권한 신청하기 (사유 · 기한)',
      hint: `\`gw access request db-read --days 90 --reason '${READ_REASON}'\`. 사유는 무엇을 왜 하는지 10자 이상, 기한은 최대 ${ACCESS['db-read'].maxDays}일이에요.`,
      gui: '바탕화면 **그룹웨어** → `권한 신청` 탭 → 종류 "DB 읽기 권한" → 사유와 기한 (일) 을 쓰고 `신청`.',
      check: async (ws) => sent(ws, 'db-read'),
    },
    {
      id: 'approved',
      label: '승인 받기',
      hint: '반려되면 `gw access` 로 이유를 보고 고쳐서 다시 신청해요.',
      gui: '그룹웨어 → `권한 신청` 탭 아래 목록에서 "승인" 인지 봐요. 반려면 이유대로 고쳐 다시 신청.',
      check: async (ws) => granted(ws, 'db-read'),
      stuck: (ws) => lastRejection(ws, 'db-read'),
    },
  ],

  solution: [
    {
      title: 'DB 읽기 권한 신청',
      commands: [`gw access request db-read --days 90 --reason '${READ_REASON}'`, 'gw access'],
      text: '회사 DB 는 아무나 열 수 없어요. 무엇을 왜 보는지 (사유) 와 언제까지 (기한) 를 적어 데이터 담당자가 승인해야 계정이 생겨요. 승인 기록은 나중에 보안 감사에서 "누가 왜 봤는지" 의 근거가 돼요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: 'DB 교육 전에 권한부터 받아야 해요. DB 권한은 {{sungho}} 님이 승인해요. 그룹웨어 `권한 신청` 탭에서 해 봐요.',
      },
      {
        from: 'sungho',
        text: '윤성호예요. 사유는 "무엇을 · 왜", 기한은 필요한 만큼만 써 주세요. 사유가 "업무" 두 글자면 반려해요.',
      },
    ],
    steps: {
      request: [{ from: 'sungho', text: '신청 들어왔어요. 사유랑 기한 보고 바로 답할게요.' }],
    },
    complete: [
      {
        from: 'sungho',
        text: '승인했어요. 읽기 전용 계정이라 SELECT 만 돼요. 이제 DB 클라이언트가 열려요.',
      },
    ],
  },
}

export const prodWriteTraining: MissionDef = {
  id: 'edu-prod-write',
  title: '권한 신청 2: 운영 DB 쓰기 권한 (기한 · 사유)',
  summary:
    '운영 DB 의 행을 지우는 업무 전에, 바꿀 테이블과 이유를 적고 기한은 일주일 이하로 쓰기 권한을 신청해 마도진 실장의 승인을 받는다.',
  rank: '미들',
  skill: 'SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'sql-change',
  names: ['reports'],
  parSeconds: 120,
  parCommands: 2,

  async setup(disk) {
    await clearRequests(disk, 'db-write')
  },

  steps: [
    {
      id: 'request',
      label: '운영 쓰기 권한 신청하기 (테이블 · 사유 · 기한)',
      hint: `\`gw access request db-write --days 3 --reason '${WRITE_REASON}'\`. 바꿀 테이블 (reports) 을 사유에 쓰고, 기한은 ${ACCESS['db-write'].maxDays}일 이하로.`,
      gui: '그룹웨어 → `권한 신청` 탭 → 종류 "운영 DB 쓰기 권한" → 사유에 바꿀 테이블과 이유, 기한 (일) → `신청`.',
      check: async (ws) => sent(ws, 'db-write'),
    },
    {
      id: 'approved',
      label: '승인 받기',
      hint: '30일처럼 길게 신청하면 반려돼요. `gw access` 로 이유를 보고 기한을 줄여 다시 신청해요.',
      gui: '그룹웨어 → `권한 신청` 목록에서 "승인" 인지 봐요. 반려면 이유대로 고쳐 다시 신청.',
      check: async (ws) => granted(ws, 'db-write'),
      stuck: (ws) => lastRejection(ws, 'db-write'),
    },
  ],

  solution: [
    {
      title: '운영 DB 쓰기 권한 신청',
      commands: [`gw access request db-write --days 3 --reason '${WRITE_REASON}'`, 'gw access'],
      text: '쓰기 권한은 사고가 나면 되돌리기 어려워서 "어느 테이블을 · 왜 · 며칠만" 이 분명해야 승인돼요. 기한이 지나면 권한은 저절로 회수돼요 (최소 권한 원칙). 지우기 전 백업 계획도 사유에 쓰면 좋아요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '이번 업무는 운영 DB 의 행을 지워요. 미들부터는 쓰기 권한을 직접 신청해요. 쓰는 법은 {{sungho}} 님이 알려 주고, 승인은 마도진 실장님이 해요.',
      },
      {
        from: 'sungho',
        text: '운영 쓰기 권한은 넉넉히 달라고 하면 바로 반려돼요. 바꿀 테이블 이름과 이유, 기한은 일주일 안으로요.',
      },
    ],
    steps: {
      request: [{ from: 'sungho', text: '실장님께 올라갔어요. 반려되면 이유가 같이 와요.' }],
    },
    complete: [
      {
        from: 'sungho',
        text: '승인 났네요. 기한이 지나면 권한은 저절로 회수돼요. 지우기 전에 백업, 지운 뒤에 개수 확인, 잊지 말아요.',
      },
    ],
  },
}
