import { reactive } from 'vue'
import type { BossId } from './messages'
import { blackCast, cast } from './blackCast'

/** (주)다티부스 organization: departments and the people the player works with. */

export type DeptId = 'exec' | 'devhq' | 'service' | 'platform' | 'data' | 'dataplatform' | 'infra' | 'security' | 'hr'

export type StaffId =
  | 'ceo'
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
    id: 'ceo',
    name: '정혜원',
    title: '대표',
    dept: 'exec',
    role: '다티부스를 세운 대표이사. 새 프로젝트를 정해 팀에 맡기고, 금요일 데모를 직접 봐요.',
    skills: ['사업 전략', '제품 기획'],
    askFor: '팀 프로젝트 지시 · 데모 · 회사가 왜 이 일을 하는지',
    talk: [
      '데모는 화면 세 장이면 충분해요. 누가, 언제, 왜 쓰는지만 보여 주세요.',
      '회사 처음 세울 때 회의실이 하나라 화장실 앞에서 회의했어요. 그래서 예약 서비스가 소원이었죠.',
      '"다 됐어요" 보다 "여기까지 됐고 이게 남았어요" 가 더 좋아요. 남은 걸 알아야 정하죠.',
      '고객이 쓰는 걸 직접 봐요. 회의실에서 생각한 것과 늘 달라요.',
      '오늘 점심은 제가 살게요. 대신 지난주 회고에서 나온 "해 볼 것" 하나만 말해 줘요.',
    ],
  },
  {
    id: 'cto',
    name: '백도윤',
    title: 'CTO',
    dept: 'exec',
    role: '최고기술책임자 · 기술위원회 위원장. 캡스톤 대회를 주최하고 리드 이상 진급을 직접 봐요.',
    skills: ['기술 전략', '아키텍처'],
    askFor: '캡스톤 대회 · 회사 기술 방향',
    talk: [
      '음. 요즘 뭐가 제일 귀찮아요? 귀찮은 데에 보통 고칠 게 있더라고요.',
      '나 아직 2014년 노트북 써요. 키보드가 이것보다 좋은 게 안 나와서.',
      '주말에 한강 자전거 탔는데 맞바람이… 롤백보다 힘들더라고요.',
      '어제 장애 보고서 읽었어요. 잘 썼던데. 누가 썼는지는 안 물어볼게요.',
      '회의 30분 잡혀 있죠? 15분에 끝내 봅시다. 남는 15분은 각자 코드.',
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
      '아 그 코드 제가 짠 거 맞아요 ㅋㅋ 금요일 6시 커밋은 믿으면 안 됩니다',
      '점심 제육 콜? 아 오늘은 돈까스도 땡기는데… 아니다 제육',
      '커밋 메시지 "fix" 로만 50개 쌓은 적 있어요. 실장님이 그걸 출력해 오셨더라고요 ㅋㅋㅋ',
      '헬스 등록했어요. 3일 나갔고요. 오늘은 비 와서 쉽니다',
      '아 맞다 그 API 문서… 제 머릿속에 있어요. 죄송합니다 이번 주에 진짜 씀',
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
      '헐 저 어제 Vue 컴포넌트 혼자 만들었어요!! 버튼 하나긴 한데 혼자 만든 거예요',
      '방금 실장님 뒤에 서 계셨는데 저 숨 참고 있었어요ㅠㅠ',
      '오늘 저녁도 라면이에요. 자취 3개월 차라 라면 순위 매길 수 있음',
      '코딩 대회 같이 나가요!! 제 목표는 꼴찌 탈출이에요. 진지해요',
      '동기님 커밋 로그 봤는데 메시지가 너무 깔끔해요… 보고 반성함',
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
      'main 보호 규칙 건 뒤로 force push 사고 0건이에요. 사람은 안 바뀌어도 규칙은 지켜요.',
      '보드게임도 규칙서부터 다 읽어요. 그래서 친구들이 저랑 잘 안 해요.',
      '리뷰 코멘트가 길다고 화난 거 아니에요. 정확하게 쓰는 거예요. 대부분은요.',
      '브랜치 이름에 날짜 넣는 사람, 저예요. fix/2026-03-02 같은 거.',
      'git log --oneline 한 화면이면 그 사람 하루가 보여요.',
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
      '에휴… 예전에 WHERE 없는 DELETE 를 한 번 본 뒤로 커피를 못 끊어요.',
      '운영 DB 접속하는 분 보이면 저도 모르게 뒤에 가서 서 있어요. 미안해요…',
      '백업은 잘 돌아요. 근데 "잘 돌아요" 라고 말하는 순간이 제일 불안해요.',
      '보리차 드실래요? 집에서 끓여 왔어요. 커피만 마시면 손이 떨려서요.',
      '옛날에 인덱스 열 개 건 테이블이 아직 살아 있어요… 건드리지 마요.',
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
      '오! 새벽 배치 오늘도 무사통과. 아침에 그거 확인할 때가 제일 좋아요.',
      '저 출근 전에 5km 뛰어요. 맑은 출근길 걸음 수 1등 저예요, 아마도.',
      'print 디버깅 오늘만 서른 번 했어요. 부끄럽지 않습니다!',
      '어제 리포트 숫자가 0.3% 안 맞아서 꿈에도 나왔어요. 범인은 NULL 이었어요.',
      '점심에 편의점 신상 털러 가실래요? 이번 주 거 저 다 먹어 봤어요.',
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
      '음… 캐시는 냉장고 같아요. 유통기한(TTL) 안 붙이면 언젠가 상한 걸 꺼내 먹어요.',
      '책상에 몬스테라 키워요. 물 주는 주기가 사흘이에요. 제 TTL 이죠.',
      '급할수록 천천히 해요. 운영에서 KEYS * 치는 건 다 급할 때더라고요.',
      'Mongo 느리다고 연락 오면 일단 차부터 타요. explain 은 그다음에.',
      '점심은… 음, 어제 먹은 거요. 고르는 게 더 피곤해서.',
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
      'Lag 그래프 봤어요? 3번 파티션만 쭉 올라가요. 키 쏠림이에요. 아 그리고 커피 사 올게요.',
      '주말에 축구 직관 갔는데 한쪽 응원석만 꽉 찼더라고요. 파티션 쏠림이랑 똑같아요 ㅋㅋ',
      '오프셋 리셋은 --dry-run 먼저! 저 신입 때 그거 안 해서 정산 두 번 돌렸어요.',
      '멱등하게요, 멱등하게. 제 입버릇이래요. 요즘 팀 사람들이 따라 해요.',
      '오늘 할 일 다섯 개 중에 여섯 개 했어요. 하나는 하다가 생김.',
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
      '로그 봐요. 답 거기 있어요.',
      '주말에 낚시. 한 마리. 작았어요.',
      'rm -rf 전에 경로 두 번. 진짜로.',
      'df -h. 아침마다. 습관이에요.',
      '어제 새벽 3시 알람. 디스크. 지금은 괜찮아요.',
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
      '방금 그 링크 누가 보냈어요? …팀장님이요? 그래도 주소창은 한번 보세요.',
      '저 택배 문자도 안 눌러요. 직업병이에요.',
      '.env 는 .gitignore 에. 이 말 오늘 세 번째예요.',
      '비밀번호는 사이트마다 다 달라요. 저도 기억 못 해요. 관리자 프로그램이 해요.',
      '로그인 실패가 몰린 계정 보이면 바로 저한테요. 늦게 아는 게 제일 무서워요.',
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
      '월급날은 포털 공지에 있어요 (매달 같은 자리예요!). 컨디션 관리도 업무예요.',
      '분기 평가는 시험이랑 상사 의견이 같이 들어가요. 위키 미리 보세요 (진심이에요).',
      '진급 심사 일정 나오면 제일 먼저 알려 드릴게요. 공지 버튼 제가 누르거든요.',
      '창립기념일 기념품 고르는 중이에요. 텀블러랑 우산 중에 의견 주세요!',
      '사내 행사 사진 정리하다 보니 다들 눈 감은 사진만 있어요. 다음엔 셋 세고 찍을게요.',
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
    if (p && base) return { ...base, name: p.name, title: p.title, role: p.role, askFor: p.askFor, talk: p.talk }
    // Years later (2세, 8-10): 이서준 is no longer an intern. Only the title changes.
    if (cast.later && id === 'seojun' && base)
      return { ...base, title: '선임', role: '프론트엔드 담당 선임. 예전엔 인턴이었어요.' }
    return base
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
    // HTTP · API: the backend developer who built most of the commute API.
    [/HTTP|API/, 'park'],
    [/Redis|Mongo|캐시/, 'jaehyun'],
    // Hive · Trino: the data engineer whose daily reports run on them.
    [/Hive|Trino/, 'haneul'],
    // dbt: the data engineer whose morning report SQL turned into models.
    [/dbt/, 'haneul'],
    [/Kafka|스트리밍|DuckDB/, 'jiyoon'],
    [/Python/, 'haneul'],
    [/SQL/, 'sungho'],
    [/Linux/, 'taesik'],
    [/Git/, 'yuna'],
    // 회사 문서 (계획서 · 설계 문서): the CTO reviews every design doc.
    [/문서 작업/, 'cto'],
  ]
  return staffById[order.find(([re]) => re.test(skill))?.[1] ?? 'park']!
}
