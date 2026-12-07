import type { RoomId } from './messages'
import type { ReplyOption } from './replies'

/**
 * Accidents at work: what the player broke, judged from the result (a table gone, rows changed,
 * a file missing, a key in a commit), never from the command typed. Practice never counts.
 */
export type AccidentKind =
  | 'db-drop'
  | 'db-wipe'
  | 'db-mass-change'
  | 'file-delete'
  | 'main-push'
  | 'secret-commit'
  | 'left-incident'
  | 'ignored-task'
  | 'bad-commit-msg'

/** How heavy: small ones get a quiet word, big ones the 실장. */
export type Weight = 'small' | 'medium' | 'big'

interface Said {
  from: RoomId
  /** `{x}` is replaced by what was hit (a table, a file). */
  text: string
  /** Reply choices offered after the line (bosses only). */
  prompt?: string
}

export interface AccidentDef {
  kind: AccidentKind
  /** For the record and the debug panel. */
  name: string
  weight: Weight
  /** The first time. */
  first: Said[]
  /** Again (or a big one that already happened before). */
  again: Said[]
  /** Something can be brought back from the backup (then the recovery offer follows). */
  recoverable?: 'db' | 'file'
}

export const accidentDefs: Record<AccidentKind, AccidentDef> = {
  'db-drop': {
    kind: 'db-drop',
    name: '운영 DB 테이블 삭제',
    weight: 'big',
    first: [
      { from: 'sungho', text: '에휴… 방금 운영 DB 에서 {x} 테이블이 통째로 사라졌어요. 혹시 지금 작업하시던 거예요?' },
      { from: 'devil', text: '{x} 테이블을 DROP 했다고? 앱이 지금 에러를 뿜고 있어. 당장 살려 놔.' },
    ],
    again: [
      { from: 'devil', text: '또 {x} 테이블이야? 운영 DB 에서 DROP 은 두 번 생각하고 쳐. 이건 그냥 넘어갈 일 아니야.' },
    ],
    recoverable: 'db',
  },
  'db-wipe': {
    kind: 'db-wipe',
    name: '운영 DB 테이블 비우기',
    weight: 'big',
    first: [
      { from: 'sungho', text: '{x} 테이블이 0행이에요… 대시보드 숫자가 전부 0 으로 떨어졌어요. 손이 다 떨리네요.' },
      { from: 'devil', text: '{x} 를 비웠다고? 회원들 지금 로그인 안 되는 거 알아? 수습부터 해.' },
    ],
    again: [{ from: 'devil', text: '{x} 를 또 비웠어? 같은 사고 두 번이야. 수습 끝나면 따로 얘기해.' }],
    recoverable: 'db',
  },
  'db-mass-change': {
    kind: 'db-mass-change',
    name: 'WHERE 없는 UPDATE · DELETE',
    weight: 'big',
    first: [
      { from: 'sungho', text: '에휴, {x} 테이블 대부분이 한 번에 바뀌었어요… 조건(WHERE) 빠진 거 아니에요?' },
      { from: 'devil', text: '{x} 전체를 건드렸다며. WHERE 하나 빼먹어서 이게 뭐야. 원래대로 돌려 놔.' },
    ],
    again: [
      { from: 'devil', text: '또 WHERE 없이 {x} 를 통째로 바꿨어? UPDATE 전에 SELECT 로 확인하라고 몇 번을 말해.' },
    ],
    recoverable: 'db',
  },
  'file-delete': {
    kind: 'file-delete',
    name: '중요 파일 삭제',
    weight: 'medium',
    first: [
      {
        from: 'angel',
        text: '방금 {x} 파일이 지워졌어요. 업무랑 상관없는 파일 같은데… `git restore {x}` 로 바로 살릴 수 있어요.',
      },
    ],
    again: [{ from: 'devil', text: '남의 코드 {x} 를 또 지웠어? 지우기 전에 뭘 지우는지 확인하고 지워.' }],
    recoverable: 'file',
  },
  'main-push': {
    kind: 'main-push',
    name: 'main 직접 push',
    weight: 'medium',
    first: [{ from: 'devil', text: 'main에 직접 push? 여기 회사야. 브랜치 따서 올려.', prompt: 'd-mainpush' }],
    again: [{ from: 'devil', text: '또 main 이야? 보호 규칙이 막아 줬으니 망정이지. 브랜치 → PR, 몇 번째야.' }],
  },
  'secret-commit': {
    kind: 'secret-commit',
    name: '비밀값 커밋',
    weight: 'big',
    first: [
      {
        from: 'bora',
        text: '방금 커밋에 키 같은 값이 보여요 ({x}). 누가 넣은 거예요? 올리기 전이면 커밋에서 빼고, 이미 올렸으면 키부터 바꿔야 해요.',
      },
      { from: 'devil', text: '커밋에 비밀값을 넣었다고? push 했으면 그 키는 끝난 거야. 보안팀이랑 바로 처리해.' },
    ],
    again: [{ from: 'devil', text: '비밀값을 또 커밋했어? .gitignore 랑 환경 변수, 오늘 안에 정리해.' }],
  },
  'left-incident': {
    kind: 'left-incident',
    name: '장애 중 퇴근',
    weight: 'medium',
    first: [{ from: 'devil', text: '장애 터진 와중에 퇴근을 해? 다른 사람들이 밤새 막았어. 내일 아침에 봐.' }],
    again: [{ from: 'devil', text: '장애 중에 또 자리를 비웠어. 이건 평가에 그대로 남아.' }],
  },
  'ignored-task': {
    kind: 'ignored-task',
    name: '배정 업무 방치',
    weight: 'small',
    first: [{ from: 'angel', text: '맡긴 "{x}" 이틀째 그대로네요. 막힌 데 있으면 말해 줘요. 같이 봐요.' }],
    again: [{ from: 'devil', text: '"{x}" 아직 손도 안 댔어? 일정 다 밀리고 있어.' }],
  },
  'bad-commit-msg': {
    kind: 'bad-commit-msg',
    name: '의미 없는 커밋 메시지',
    weight: 'small',
    first: [
      {
        from: 'angel',
        text: '커밋 메시지 "{x}" 는 나중에 아무도 못 알아봐요. "fix: 미세먼지 등급 기준 수정" 처럼 무엇을 왜 바꿨는지 적어 줘요.',
      },
    ],
    again: [{ from: 'devil', text: '커밋 로그가 "{x}" 투성이네. 리뷰하는 사람 생각은 안 해?' }],
  },
}

/** Recovery offers, by prompt id (said by 한결 팀장 after a DB or file accident; the first one restores from the backup). */
export const accidentPrompts: Record<string, ReplyOption[]> = {
  'accident-restore-db': [
    {
      text: '백업에서 복구해 주세요 (1시간 30분 걸려요)',
      effects: {},
      reactions: [{ from: 'angel', text: 'DBA 팀에 요청했어요. 사고 직전 백업으로 돌릴게요. 다음엔 BEGIN 부터!' }],
    },
    {
      text: '제가 직접 되돌려 볼게요',
      effects: { angel: 2 },
      reactions: [{ from: 'angel', text: '좋아요. 막히면 언제든 백업 요청해요. 백업은 사고 직전 걸로 남겨 뒀어요.' }],
    },
  ],
  'accident-restore-file': [
    {
      text: '백업에서 복구해 주세요 (1시간 걸려요)',
      effects: {},
      reactions: [{ from: 'angel', text: '인프라팀에 요청했어요. 마지막 커밋 상태로 되돌려 줄 거예요.' }],
    },
    {
      text: 'git restore 로 직접 살릴게요',
      effects: { angel: 2 },
      reactions: [{ from: 'angel', text: '그게 제일 빨라요. git status 로 뭐가 지워졌는지부터 봐요.' }],
    },
  ],
}

/** Commit messages that say nothing. */
export const MEANINGLESS_COMMIT =
  /^(fix|fixed|test|tests|asdf+|qwer+|wip|update|updates|commit|temp|tmp|aaa+|수정|커밋|ㅇㅇ|ㅁㄴㅇㄹ|\.+|-+|\d+)$/i

/** Values that look like secrets: key=value with a long value, or known key shapes. */
export const SECRET_LINE =
  /((api[_-]?key|secret|password|passwd|token|private[_-]?key)\s*[=:]\s*["']?[^\s"']{8,})|(AKIA[0-9A-Z]{16})|(sk-[A-Za-z0-9]{20,})|(dtv_live_[A-Za-z0-9_]{6,})/i
