/**
 * The numbers and words on the about page (about.html). Kept here as plain data so the page does not
 * load the game; src/tests/about.test.ts checks the numbers against the game itself.
 */

export const REPO = 'https://github.com/donggyun0905-ai/merge-conflict'

export const numbers = {
  missions: 163,
  incidents: 17,
  books: 18,
  chapters: 126,
  contestProblems: 12,
  ranks: 6,
  staff: 14,
}

export const tools: { name: string; lib: string; text: string }[] = [
  {
    name: '터미널 · Git',
    lib: 'xterm.js · isomorphic-git · LightningFS',
    text: '직접 만든 셸 위에서 브랜치, merge 충돌, revert, cherry-pick, push 까지 진짜 Git 저장소가 움직여요. 파일은 브라우저 IndexedDB 디스크에 남아요.',
  },
  {
    name: 'PostgreSQL',
    lib: 'PGlite (WebAssembly)',
    text: '회사 DB 가 브라우저 안에서 돌아가요. 트랜잭션으로 지운 행을 되돌리고, 인덱스 · 뷰 · JOIN 으로 운영 문제를 풀어요.',
  },
  {
    name: 'Python',
    lib: 'Pyodide · Web Worker',
    text: '배치 · 로그 분석 · 비용 계산 스크립트를 디스크의 파일 그대로 실행해요. 화면은 멈추지 않아요.',
  },
  {
    name: 'Kafka',
    lib: '직접 만든 클러스터 시뮬레이터',
    text: '브로커 3대에 회사 앱이 계속 메시지를 보내요. Kafbat UI 같은 웹 콘솔과 kafka-*.sh 로 파티션 · 리밸런스 · 오프셋 리셋을 다루고, 컨슈머 랙 · DLQ · Outbox 업무를 풀어요.',
  },
]

export const judging: string[] = [
  '정답 문자열을 비교하지 않아요. 업무가 끝났는지는 Git 브랜치 · DB 행 · 파일 같은 작업 결과로 판정해서, 어떤 방법으로 풀어도 통과해요.',
  '새 작업 브랜치 이름은 자유. 다른 사람이 찾아야 하는 이름(보고서 · 뷰 · 기존 브랜치)만 업무를 줄 때 정해 줘요.',
  '막혔는데 이유가 보이지 않으면(엉뚱한 브랜치에서 땄을 때 등) 팀장이 한 번 짚어 줘요.',
]

export const backend: { name: string; text: string }[] = [
  {
    name: '동료와 직접 대화',
    text: 'Cloudflare Pages Function 이 Groq(LLM) 를 불러요. API 키와 인물 설정은 서버에만 있고, 속도 제한을 넘거나 실패하면 정해진 답장으로 넘어가요.',
  },
  {
    name: '클라우드 저장',
    text: '계정 없이 16자 저장 코드로 다른 기기에서 이어 해요. Cloudflare D1 에는 코드의 SHA-256 만 저장돼요.',
  },
  {
    name: '랭킹',
    text: '순위 숫자는 브라우저가 보낸 값이 아니라 서버가 올라온 세이브에서 직접 계산해요.',
  },
]

export const quality: string[] = [
  'Vitest 테스트 400개 이상. 모든 업무는 자기 풀이를 그대로 재생해 끝까지 통과하는지, 시작 상태에선 아무 단계도 통과하지 않는지 검사해요.',
  '게임 엔진은 타입 있는 이벤트 버스 위의 규칙들이고, 업무 · 대사 · 교과서는 데이터 파일이에요. 새 업무는 파일 하나를 더하면 돼요.',
  'PR 마다 GitHub Actions 로 타입 검사 · 린트 · 테스트 · 빌드를 돌리고, Cloudflare Pages 가 미리보기 주소를 만들어요.',
]

export const products: { name: string; text: string }[] = [
  { name: '맑은 출근길', text: '미세먼지 · 버스 도착 API. 인턴의 첫 Git 업무부터 장애 대응까지의 무대.' },
  { name: 'Engram', text: '이벤트 파이프라인. Outbox 패턴 · 컨슈머 랙 · 백필을 시니어가 맡아요.' },
  { name: 'Dativus', text: '사내 챗봇. LLM 폴백 · LangGraph 상담 에이전트 · 빌려 쓸까 직접 돌릴까(ADR).' },
  { name: 'SmartDoc', text: '사내 위키 검색. 교과서를 찾아 읽고 확인 문제로 익혀요.' },
]

export const journey: { title: string; text: string }[] = [
  { title: '첫 출근', text: '가상 사내 PC · 진짜 터미널과 Git 으로 인턴 업무 네 개' },
  { title: '회사가 굴러가게', text: '상사 둘 · 메신저 답장 · 방문 · 퇴근 후 집 · 주급과 컨디션' },
  { title: '도구가 늘어나다', text: 'PostgreSQL · Python · 이벤트 콘솔, 그리고 긴급 장애' },
  { title: '직급이 오르다', text: '진급 심사(과제 · 면접) · 분기 연봉 평가 · 코딩 대회 · 캡스톤' },
  { title: 'CTO, 그리고 그 뒤', text: '엔딩 회고 · CTO 의 결정 세 가지 · 1년 차 회고' },
  { title: '함께하는 게임', text: '동료와 LLM 대화 · 내 모습 꾸미기 · 클라우드 저장 · 랭킹' },
]
