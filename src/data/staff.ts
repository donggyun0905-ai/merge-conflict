import { reactive } from 'vue'
import type { BossId } from './messages'
import { blackCast, cast } from './blackCast'

/** (주)다티부스 organization: departments and the people the player works with. */

export type DeptId = 'exec' | 'devhq' | 'service' | 'platform' | 'data' | 'dataplatform' | 'infra' | 'security' | 'hr'

export type StaffId =
  | 'cto'
  | 'devil'
  | 'angel'
  | 'park'
  | 'seojun'
  | 'yuna'
  | 'sungho'
  | 'haneul'
  | 'jaehyun'
  | 'jiyoon'
  | 'taesik'
  | 'bora'
  | 'eunbi'

export interface Department {
  id: DeptId
  name: string
  /** What the department does, in one line. */
  desc: string
  /** Avatar background for its people. */
  color: string
}

export interface StaffMember {
  id: StaffId
  name: string
  title: string
  dept: DeptId
  /** What they do at the company. */
  role: string
  /** Their specialties (technologies, areas). */
  skills: string[]
  /** When to go to them. */
  askFor: string
  /** The two bosses use their drawn faces. */
  boss?: BossId
  /** Small talk in the messenger (colleagues only). */
  talk?: string[]
}

export const departments: Department[] = [
  { id: 'exec', name: '경영진', desc: '회사의 방향과 기술 전략을 정해요.', color: '#121417' },
  {
    id: 'devhq',
    name: '개발본부',
    desc: '서비스를 만들고 운영하는 개발 조직 전체. 업무 배정과 긴급 상황을 지휘해요.',
    color: '#3b4450',
  },
  {
    id: 'service',
    name: '서비스개발팀',
    desc: '맑은 출근길 · Dativus 회원 서비스의 기능을 만들어요. 내가 속한 팀.',
    color: '#2f8fd0',
  },
  {
    id: 'platform',
    name: '플랫폼팀',
    desc: 'Git 저장소 · 브랜치 규칙 · 배포 파이프라인 · 코드 리뷰 문화를 관리해요.',
    color: '#5b6cd9',
  },
  {
    id: 'data',
    name: '데이터팀',
    desc: '회사 DB · 데이터 파이프라인(Engram) · 집계 배치와 리포트를 맡아요.',
    color: '#2a9d8f',
  },
  {
    id: 'dataplatform',
    name: '데이터플랫폼팀',
    desc: '캐시(Redis) · 문서 DB(MongoDB) · 스트리밍(Kafka) · 분석 SQL(DuckDB) 같은 데이터 인프라를 운영해요.',
    color: '#1d6fa5',
  },
  { id: 'infra', name: '인프라팀', desc: '서버 · 리눅스 · 디스크 · 접근 권한을 관리해요.', color: '#8a6d3b' },
  {
    id: 'security',
    name: '보안팀',
    desc: '계정 · 키 · 공격 대응. 사고가 나면 제일 먼저 연락이 오는 곳.',
    color: '#c0392b',
  },
  { id: 'hr', name: '인사팀', desc: '채용 · 급여 · 분기 평가 · 진급 심사 · 사내 행사.', color: '#b05aa8' },
]
export const deptById = Object.fromEntries(departments.map((d) => [d.id, d])) as Record<DeptId, Department>

/** Reactive: titles change as the story goes on (백도윤 becomes 대표 when the player is CTO). */
export const staff: StaffMember[] = reactive<StaffMember[]>([
  {
    id: 'cto',
    name: '백도윤',
    title: 'CTO',
    dept: 'exec',
    role: '최고기술책임자 · 기술위원회 위원장. 캡스톤 대회를 주최하고 리드 이상 진급을 직접 봐요.',
    skills: ['기술 전략', '아키텍처'],
    askFor: '캡스톤 대회 · 회사 기술 방향',
    talk: [
      '좋은 코드는 다음 사람이 읽기 쉬운 코드예요. 오늘도 그걸 남겨 주세요.',
      '캡스톤 대회 기대하고 있어요. 작은 기능이라도 끝까지 만들어 보는 게 중요해요.',
      '모르는 걸 물어보는 사람이 결국 제일 빨리 늘어요.',
    ],
  },
  {
    id: 'devil',
    name: '마도진',
    title: '실장',
    dept: 'devhq',
    role: '개발본부 실장. 일정과 결과를 책임져요. 업무를 내려 주고 긴급 상황을 지휘해요.',
    skills: ['일정 관리', '장애 지휘'],
    askFor: '업무 배정 · 긴급 상황 보고 · 운영 DB 권한 승인',
    boss: 'devil',
  },
  {
    id: 'angel',
    name: '한결',
    title: '팀장',
    dept: 'service',
    role: '서비스개발팀 팀장. 신입 온보딩과 코드 리뷰를 맡아요.',
    skills: ['코드 리뷰', 'Java', '멘토링'],
    askFor: '업무가 막힐 때 — 메신저로 힌트를 부탁할 수 있어요',
    boss: 'angel',
  },
  {
    id: 'park',
    name: '박지훈',
    title: '대리',
    dept: 'service',
    role: '백엔드 개발자. 맑은 출근길 API 를 가장 많이 만든 사람. 손이 빠른 만큼 실수도 잦아요.',
    skills: ['Java', 'Spring', 'REST API'],
    askFor: '맑은 출근길 API 코드의 사정',
    talk: [
      '아 그 코드… 제가 급하게 짠 거라 좀 지저분해요. 미리 사과할게요.',
      '점심 뭐 드세요? 저는 오늘도 제육이요.',
      '커밋 메시지는 꼭 무엇을 왜 고쳤는지 쓰세요. 저처럼 "fix" 만 쓰면 실장님한테 혼나요.',
    ],
  },
  {
    id: 'seojun',
    name: '이서준',
    title: '인턴',
    dept: 'service',
    role: '입사 동기 인턴. 프론트엔드에 관심이 많아요.',
    skills: ['JavaScript', 'Vue'],
    askFor: '사내 코딩 대회 같이 나가기',
    talk: [
      '저 어제 Vue 컴포넌트 처음 혼자 만들어 봤어요! 버튼 하나지만요.',
      '실장님 지나가실 때마다 심장이 멎는 것 같아요…',
      '다음 코딩 대회 같이 나가요. 저 이번엔 꼴찌 탈출이 목표예요.',
    ],
  },
  {
    id: 'yuna',
    name: '최유나',
    title: '선임',
    dept: 'platform',
    role: 'Git · 배포 파이프라인 담당. main 보호 규칙과 브랜치 전략을 만든 사람.',
    skills: ['Git', 'CI/CD', '코드 리뷰 규칙'],
    askFor: 'merge 충돌 · revert · 배포 브랜치가 깨졌을 때',
    talk: [
      'main 에 직접 push 하는 건 막아 뒀어요. 꼭 브랜치에서 작업해요.',
      'git log --oneline 습관처럼 쳐 보세요. 지금 어디 있는지가 제일 중요해요.',
      '충돌은 무서운 게 아니라 두 사람이 같은 줄을 고쳤다는 신호일 뿐이에요.',
    ],
  },
  {
    id: 'sungho',
    name: '윤성호',
    title: '책임',
    dept: 'data',
    role: 'DBA. 운영 DB 의 백업 · 트랜잭션 · 인덱스를 관리해요.',
    skills: ['SQL', 'PostgreSQL', '백업 · 복구', '인덱스'],
    askFor: '데이터를 잘못 지웠거나 바꿨을 때 · 느린 쿼리',
    talk: [
      'UPDATE 나 DELETE 전에는 같은 WHERE 로 SELECT 부터 해 보세요. 그거 하나로 사고 절반이 줄어요.',
      '백업은 있어요. 그래도 백업에 기대는 날은 안 오는 게 좋죠.',
      '운영 DB 에서 BEGIN 없이 쿼리 치는 사람 보면 제가 다 떨려요.',
    ],
  },
  {
    id: 'haneul',
    name: '김하늘',
    title: '사원',
    dept: 'data',
    role: '데이터 엔지니어. 새벽 집계 배치와 리포트를 Python 으로 만들어요.',
    skills: ['Python', '데이터 파이프라인', '로그 분석'],
    askFor: 'Python 스크립트 · 배치 장애 · 리포트',
    talk: [
      '새벽 배치가 오늘도 무사히 돌았어요. 이게 제일 기쁜 일이에요.',
      'print 로 디버깅하는 거 부끄러운 거 아니에요. 저도 매일 해요.',
      '리스트 컴프리헨션 처음 보면 암호 같은데, 익숙해지면 못 끊어요.',
    ],
  },
  {
    id: 'jaehyun',
    name: '문재현',
    title: '책임',
    dept: 'dataplatform',
    role: '캐시 · 문서 DB 담당. 회사의 Redis 와 MongoDB 를 운영하고, 느린 조회를 캐시와 인덱스로 풀어요.',
    skills: ['Redis', 'MongoDB', '캐시 설계', '인덱스'],
    askFor: '캐시가 안 바뀔 때 · 중복 발급 · 느린 Mongo 쿼리',
    talk: [
      '캐시는 언젠가 틀려요. 그래서 TTL 은 꼭 걸어 두세요. 영원한 캐시는 버그예요.',
      'KEYS * 는 운영 서버에서 치면 안 돼요. 키가 많으면 서버가 멈춰요. SCAN 을 쓰세요.',
      'Mongo 가 느리면 explain 부터 봐요. COLLSCAN 이 보이면 거의 답이 나온 거예요.',
    ],
  },
  {
    id: 'jiyoon',
    name: '서지윤',
    title: '선임',
    dept: 'dataplatform',
    role: '스트리밍 담당. Kafka 클러스터와 이벤트 파이프라인, 배치 · 분석 데이터를 맡아요.',
    skills: ['Kafka', '스트리밍', 'DuckDB', '데이터 파이프라인'],
    askFor: 'Kafka Lag · 리밸런스 · 오프셋 리셋 · 배치 쏠림',
    talk: [
      'Lag 이 한 파티션만 크면 키 쏠림부터 의심해요. 특정 사용자가 몰리는 경우가 많아요.',
      '오프셋 리셋은 그룹을 멈춘 다음에요. 꼭 --dry-run 으로 먼저 보세요.',
      '데이터는 다시 흘려도 같은 결과가 나와야 해요. 멱등하게 만드는 게 제일 중요해요.',
    ],
  },
  {
    id: 'taesik',
    name: '오태식',
    title: '책임',
    dept: 'infra',
    role: '리눅스 서버 담당. 서버 상태 · 로그 · 디스크 · 서비스 재시작을 맡아요.',
    skills: ['Linux', 'systemctl', '로그 · 디스크'],
    askFor: '서버가 죽었을 때 · 로그를 뒤져야 할 때',
    talk: [
      '서버가 이상하면 일단 로그부터 봐요. 답은 거의 다 로그에 있어요.',
      'rm -rf 칠 때는 경로를 두 번 읽으세요. 진짜로요.',
      '디스크가 꽉 차면 사람도 서버도 숨을 못 쉬어요. df -h 자주 봐요.',
    ],
  },
  {
    id: 'bora',
    name: '강보라',
    title: '선임',
    dept: 'security',
    role: '보안 엔지니어. 키 유출 · 로그인 공격 · SQL 인젝션 대응을 맡아요.',
    skills: ['보안', '접근 제어', '침해 대응'],
    askFor: 'API 키가 올라갔을 때 · 공격 흔적을 봤을 때',
    talk: [
      '비밀번호랑 키는 코드에 쓰지 마세요. .env 에 두고 .gitignore 에 꼭 넣고요.',
      '이상한 로그인 시도가 보이면 바로 저한테 말해 주세요. 늦게 아는 게 제일 무서워요.',
      '사용자 입력은 전부 의심하세요. SQL 은 꼭 파라미터로 넘기고요.',
    ],
  },
  {
    id: 'eunbi',
    name: '나은비',
    title: '매니저',
    dept: 'hr',
    role: '인사 담당. 급여 · 분기 연봉 평가 · 진급 심사 · 사내 행사를 안내해요.',
    skills: ['급여', '평가', '진급 심사'],
    askFor: '급여 · 평가 · 진급 일정',
    talk: [
      '월급날은 포털 공지에 나와 있어요. 컨디션 관리도 업무의 일부예요!',
      '분기 평가는 시험이랑 상사 호감도가 같이 반영돼요. 미리 위키로 공부해 두세요.',
      '진급 심사 일정 나오면 제가 제일 먼저 알려 드릴게요.',
    ],
  },
])
const headOffice = Object.fromEntries(staff.map((s) => [s.id, s])) as Record<StaffId, StaffMember>

/**
 * Everyone by id. On the 블랙기업 path a role is held by the subsidiary's person (blackCast.ts):
 * same department and skills, another name, title, job and small talk.
 */
export const staffById = new Proxy(headOffice, {
  get(target, id: string) {
    const base = target[id as StaffId]
    const p = cast.black ? blackCast[id as StaffId] : undefined
    return p && base ? { ...base, name: p.name, title: p.title, role: p.role, askFor: p.askFor, talk: p.talk } : base
  },
})

/** The head office's people, whatever the path (the transfer scene, letters from before). */
export const headOfficeStaff = headOffice

/** Everyone the player can chat with in the messenger: the two bosses first, then colleagues. */
export const roomOrder: StaffId[] = ['devil', 'angel', ...staff.filter((s) => !s.boss).map((s) => s.id)]
export const isBossRoom = (id: StaffId): id is BossId => id === 'angel' || id === 'devil'

/** "최유나 선임" */
export const roomName = (id: StaffId) => `${staffById[id].name} ${staffById[id].title}`

/** "인사팀 나은비 매니저" */
export const staffLabel = (id: StaffId) => {
  const s = staffById[id]!
  return `${deptById[s.dept].name} ${s.name} ${s.title}`
}

/** Who knows a mission's skill best (the skill string is like "Python · Linux · 보안"). */
export function expertFor(skill: string): StaffMember {
  const order: [RegExp, StaffId][] = [
    [/보안/, 'bora'],
    [/Redis|Mongo|캐시/, 'jaehyun'],
    [/Kafka|스트리밍|DuckDB/, 'jiyoon'],
    [/Python/, 'haneul'],
    [/SQL/, 'sungho'],
    [/Linux/, 'taesik'],
    [/Git/, 'yuna'],
  ]
  return staffById[order.find(([re]) => re.test(skill))?.[1] ?? 'park']!
}
