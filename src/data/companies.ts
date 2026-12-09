/**
 * 회사 인수 (STAGE8_PLAN.md 8-11): small companies the player can buy into. Each one is one of the
 * user's own projects on GitHub; the intro and the two jobs (data/hard/company) come from what its
 * README says it does and the tools it really uses. No real names or e-mails from the READMEs.
 *
 * Shares are not on the market: they are bought from the founders in steps of 1% at a fixed price
 * (`price` is the whole company). At 51% the company is the player's: the acquisition scene plays,
 * its two jobs open on the 업무 포털, and it pays a small dividend every quarter.
 */

export type CompanyId =
  'jejari' | 'spec' | 'warehouse' | 'notes' | 'dativus' | 'lifecoach' | 'commute' | 'side' | 'brain'

export interface Company {
  id: CompanyId
  name: string
  /** The project it comes from (owner/name on GitHub). */
  repo: string
  /** Its tools, as shown on the card. */
  stack: string
  /** What it does, two or three sentences from its README. */
  desc: string
  /** The whole company (won); 1% costs a hundredth. */
  price: number
  /** Its jobs (data/hard/company), opened at 51%. */
  missions: string[]
  /** What its 대표 says at the handshake. */
  ceoLine: string
}

export const companies: Company[] = [
  {
    id: 'jejari',
    name: '제자리',
    repo: 'BrainSaver/Jejari',
    stack: 'Spring Boot · Redis · Kafka · Oracle · MongoDB · React',
    desc: '명절 예매처럼 요청이 한꺼번에 몰릴 때 좌석을 중복 없이, 공정한 순서로 파는 가상 철도 예매 서비스예요. 의심 계정은 막지 않고 위험 점수만큼 대기열 뒤로 보내고, 그 근거를 타임라인으로 남겨요.',
    price: 450_000_000,
    missions: ['co-jejari-queue', 'co-jejari-seat'],
    ceoLine: '좌석 하나 두 번 안 파는 것, 그거 하나로 여기까지 왔어요. 이제 같이 지켜 주세요.',
  },
  {
    id: 'spec',
    name: '스펙 오디세이',
    repo: 'donggyun0905-ai/donggyun0905-ai-project02',
    stack: 'Java 17 · JSP/Servlet · MySQL · HikariCP · ONNX 임베딩',
    desc: '취업 준비생의 스펙을 진단하고, 목표 직무까지 순서 있는 로드맵을 보여 주는 서비스예요. 사람마다 제각각 적는 기술 이름을 별칭 · 편집 거리 · 임베딩으로 이어 격차를 분석해요.',
    price: 250_000_000,
    missions: ['co-spec-alias', 'co-spec-match'],
    ceoLine: '"다음에 뭘 해야 하죠?" 그 질문에 답하려고 만든 회사예요. 잘 부탁드려요.',
  },
  {
    id: 'warehouse',
    name: '창고지기 물류',
    repo: 'donggyun0905-ai/Project01',
    stack: 'Java · JDBC · MySQL · Tomcat',
    desc: '물류 창고의 재고 흐름을 추적해요. 프레임워크 없이 JDBC 만으로 입고 · 출고 · 구역 이동 · 반품을 다루고, 유통기한이 빠른 로트부터 내보내요.',
    price: 150_000_000,
    missions: ['co-wms-fefo', 'co-wms-transfer'],
    ceoLine: '화려하진 않아도 재고 숫자 하나는 정확해요. 그게 우리 자랑이에요.',
  },
  {
    id: 'notes',
    name: '공부노트 아카데미',
    repo: 'donggyun0905-ai/study-notes',
    stack: 'Java · JSP · Python · Spring · Dart/Flutter · MongoDB',
    desc: '자바 · JSP · 파이썬 · 스프링 · 플러터 수업 노트를 과목별로 정리해 파는 작은 교육 회사예요. 노트마다 구조 파악 → 코드 분석 → "이럴 땐 이렇게" 순서로 써요.',
    price: 100_000_000,
    missions: ['co-notes-sort', 'co-notes-mongo'],
    ceoLine: '흩어진 노트를 모으다 회사가 됐어요. 앞으로도 꾸준히 쓸게요.',
  },
  {
    id: 'dativus',
    name: '다티부스 랩스',
    repo: 'carrot-Dativus/Dativus',
    stack: 'React · Spring Boot 3 · FastAPI · LangGraph · Groq · Ollama · ChromaDB · Neo4j',
    desc: '질문마다 일반 · 전문가 · 코딩 에이전트로 나눠 보내는 멀티 에이전트 챗봇을 만들어요. Groq 가 막히면 로컬 모델로 넘어가고, 요청마다 트레이스를 남겨요. 우리 회사 이름을 빌려 쓴 AI 연구 자회사예요.',
    price: 500_000_000,
    missions: ['co-dativus-router', 'co-dativus-trace'],
    ceoLine: '본사 사람이 우리 대주주가 되다니요. 에이전트들도 반가워할 거예요.',
  },
  {
    id: 'lifecoach',
    name: '라이프코치',
    repo: 'donggyun0905-ai/Life-Coach',
    stack: 'Kotlin · Health Connect · FastAPI · PostgreSQL · React',
    desc: '어르신을 위한 건강 관리 서비스예요. 걸음 · 심박 · 수면을 15분마다 모으고, AI 비용 없이 규칙으로 피드백을 주고, 보호자와 건강 상태를 나눠요.',
    price: 300_000_000,
    missions: ['co-life-steps', 'co-life-feedback'],
    ceoLine: '어르신들 하루가 조금 더 건강해지면 좋겠어요. 그 마음 하나로 해요.',
  },
  {
    id: 'commute',
    name: '맑은 출근길',
    repo: 'donggyun0905-ai/Clear-Commute',
    stack: 'Java 21 · Swing · TCP 소켓 · 공공 API',
    desc: '날씨 · 미세먼지 · 버스 도착을 한 화면에 모아 주는 출근길 대시보드예요. 서버가 공공 API 를 모으고, 출근 알람이 울리면 그날 미세먼지도 알려 줘요.',
    price: 120_000_000,
    missions: ['co-commute-files', 'co-commute-cache'],
    ceoLine: '인턴 첫날 고친 그 미세먼지 등급, 기억하시죠? 그 앱이 우리 거예요.',
  },
  {
    id: 'side',
    name: '사이드랩 스튜디오',
    repo: 'donggyun0905-ai/Side-Project',
    stack: 'C++ · OpenGL · Python · NumPy · PyQt5',
    desc: '드론 라이트쇼 시뮬레이터, 유전 알고리즘으로 착륙을 배우는 신경망, 실시간 오디오 이펙트, 벽돌깨기까지 만드는 작은 실험실이에요.',
    price: 100_000_000,
    missions: ['co-side-evolve', 'co-side-drones'],
    ceoLine: '재미있어서 시작한 것들이에요. 계속 재미있게 만들게요.',
  },
  {
    id: 'brain',
    name: '데이터브레인',
    repo: 'donggyun0905-ai/Brain_Data',
    stack: 'Kafka · PyFlink · ClickHouse · Python',
    desc: '트래픽이 폭증하면 덜 중요한 데이터를 스스로 골라 덜 보고, 매일 밤 그날을 다시 재생하며 스스로 나아지는 실시간 데이터 파이프라인이에요. 구매 이벤트는 절대 거르지 않아요.',
    price: 400_000_000,
    missions: ['co-brain-topics', 'co-brain-sampling'],
    ceoLine: '폭증은 매일 와요. 이제 같이 버텨요.',
  },
]

export const companyById = Object.fromEntries(companies.map((c) => [c.id, c])) as Record<CompanyId, Company>

/** Share of the whole needed to own a company. */
export const ACQUIRE_PCT = 51
/** Shares sold back before owning one go for this much of what they cost (they are not listed). */
export const SELL_BACK = 0.9
/** Every quarter (a review period) the stake pays this share of its value. */
export const DIVIDEND_RATE = 0.005
