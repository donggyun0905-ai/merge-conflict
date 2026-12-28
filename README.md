# 🔀 Merge Conflict

> 천사와 악마 사이에서 살아남는 개발자 성장기

## 🎮 About

신입 개발자로 입사한 당신.
당신이 만든 프로젝트는 어느새 회사의 핵심 서비스가 되었다.
이제 두 명의 상사가 업무를 던지기 시작한다.

- 😇 **천사 상사**: 친절하게 알려주고, 성장할 시간을 준다
- 😈 **악마 상사**: 금요일 6시에 장애를 던지고, 데드라인은 어제다

## ✨ Core Features

- **업무 미션**: Git, Kafka 등 실제 기술 스택 기반 문제 해결
- **기술 교과서**: 사내 문서를 읽고 공부해서 새 스킬 해금
- **핵심 프로젝트 운영**: 내 프로젝트를 업그레이드 / 수정 / 유지보수
- **직급 성장**: 인턴 → 주니어 → 시니어 → 리드 → CTO

자세한 기획은 [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md), 코드 구조는 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)를 참고하세요.

## 🗺️ Roadmap

- [x] 게임 기획서 초안 작성
- [x] 기술 스택 확정 (Vue 3 + TypeScript + Vite)
- [x] 가상 사내 PC 레이아웃
- [x] 프로토타입: 첫 출근 & Git 미션 (xterm.js 터미널 + isomorphic-git)
- [x] 자동 저장 / 이어하기 / 새로 시작
- [x] 상사 시스템 (천사/악마): 메신저 답장 선택 · 호감도
- [x] 교과서(사내 위키): 책 6권 · 20장, 확인 문제로 익히기 → 업무 힌트 해금 · 시험 출제 · SmartDoc 검색
- [x] 업무 기록실 (미션 다시 하기)
- [x] 게임 진행 엔진 (날짜 · 퇴근 · 캠페인 · 이벤트 버스)
- [x] 자동 테스트 · CI · 개발자 패널
- [x] 상사 방문 이벤트 (실장 붙잡기 · 자리 비움, 팀장 점심 · 휴식)
- [x] 퇴근 후 집 (저녁 활동 · 재택 야근 · 잠)
- [x] 월급 · 컨디션 (주급, 커피, 야근 피로)
- [x] 연봉 협상 시험 (분기 평가 · 협상)
- [x] SQL 콘솔 (PGlite) · 첫 긴급 이벤트 "DB 삭제 사고"
- [x] 업무 캠페인: 인턴 Git 업무 4개 (커밋 규칙 · restore · merge 충돌 · revert), 주니어 SQL 업무 3개
- [x] 사내 코딩 대회 (Day 15부터 30일마다 · JS 알고리즘 3문제 · 자동 채점 · 순위 · 상금)
- [x] 긴급 이벤트 4종 (DB 삭제 · 배포 브랜치 충돌 · API 키 유출 · 등급 일괄 변경)
- [x] 주니어 리눅스: 파이프 · 리다이렉트 · grep/head/tail/wc/df/du/systemctl, 로그 분석 업무, 긴급 "서버 다운(디스크 가득 참)"
- [x] 주니어 → 미들 진급 (요건 6개 · 장애 대응 · 회고 과제 · 면접)
- [x] 미들 기술: 터미널에서 `python3` 실행 (Pyodide) · 미들 업무 2개 (배치 장애 · 느린 API 리포트)
- [x] 해킹 사건 (미들 긴급): 로그인 비밀번호 대입 → 공격 IP 찾기(Python) · 차단 · SQL 인젝션 패치
- [x] 캡스톤 대회: 3일간 Python 기능 만들기 → push → 발표 · 심사 (기능 · 코드 품질 · 발표), 대상 500만 원
- [x] 진급 심사 (인턴 → 주니어: 요건 · 과제 · 면접 · 추천서)
- [x] 면접 연습 (업무 포털): 신입 데이터 엔지니어 면접 주제 7개 · 직접 답 쓰기 · 꼬리질문 · 예시 답과 비교
- [x] 미들 업무 "Groq 장애 → Ollama 폴백" (Python) · 미들 → 시니어 진급 (헬스체크 · 온콜 런북 과제, 설계 · 지휘 면접)
- [x] 시니어 업무 "Engram 이벤트 유실 → Outbox 패턴" (Python · 트랜잭션 · 릴레이 · 백필)
- [x] 시니어 긴급 "Engram Consumer Lag 폭증" (독 메시지 → DLQ · 멱등 처리 · 컨슈머 수 조정)
- [x] 시니어 업무 "상담 에이전트 12번 환불" (LangGraph 상태 그래프 · human-in-the-loop) · 시니어 → 리드 진급 (코드 리뷰 과제, 리더십 면접)
- [x] 리드 업무 "스프린트 계획 · 기획팀 회신" (Python 용량 계획 · 숫자로 협상) · 리드 긴급 "장애 지휘" (역할 · 지시 · 다음 업데이트)
- [x] 리드 업무 "팀원 1:1" (Python 번아웃 신호) · 리드 → CTO 진급 (ADR: Groq vs Ollama 비용 · 손익분기, 경영 면접)
- [x] 미들 업무 추가: "릴리스에 버그 수정 하나만" (`git cherry-pick`) · "탈퇴 회원의 제보 정리" (SQL `LEFT JOIN` · `JOIN`)
- [x] 시니어 업무 추가: "고객사 한 곳이 챗봇 API를 다 먹었다" (Python 토큰 버킷) · "분석팀용 마스킹 뷰" (SQL VIEW · 개인정보)
- [x] 리드 업무 추가: "팀 배포 지표" (Python DORA 네 가지 · 경영진 보고) · "기술 부채 우선순위" (Python 효율 계산 · 상환 제안)
- [x] 빈 날 채우기: 업무 없는 아침엔 다음 진급까지 남은 조건 안내 · 놓친 긴급 장애는 10일 뒤 다시 발생
- [x] CTO 엔딩 · 커리어 회고 화면 (상사 호감도로 갈리는 CTO 유형, 두 상사의 편지, 포털에서 다시 보기)
- [x] 이벤트 콘솔 (Kafka 뷰어): 시니어부터 바탕화면에 생기는 앱. 파티션별 커밋 위치 · Lag 막대 · Lag 추이, 컨슈머 배정, 유입 대비 처리량, 메시지 · DLQ, Outbox 발행 이벤트 · 미발행 건수
- [x] <kbd>Esc</kbd> 일시정지 (시험 · 대회 중 제외)
- [x] 막혔을 때: 한결 팀장 메신저 힌트 · 10번 헛손질하면 마도진 실장이 답 공개 (호감도 −15)
- [x] 동료와 메신저 대화 (분야 전문가에게 업무 질문 · 수다) · 긴급 상황 실패 후 담당자가 풀이 전달
- [x] 동료에게 직접 말 걸기: 메신저 동료 방에서 자유롭게 입력하면 Groq(무료 구간) 가 그 사람 말투로 답장 (하루 10번). 키가 없거나 실패하면 정해진 답장으로
- [x] 사내 주소록: 부서 8개 · 분야별 전문가 (Git · SQL · Linux · Python · 보안 · 인사)

## 🛠️ Tech Stack

- **Vue 3 + TypeScript + Vite**
- 브라우저 실행 환경: xterm.js · PGlite(SQL) · Pyodide(Python, CDN 에서 받음) · isomorphic-git + LightningFS
- 배포: **Cloudflare Pages** (무료) · 동료 대화만 Pages Function(`functions/api/chat.ts`) 으로 Groq 호출

## 🚀 실행 방법

```bash
npm install
npm run dev      # 개발 서버
npm run build    # dist/ 에 빌드
npm run check    # lint · 포맷 · 테스트 · 빌드 한 번에
```

## ☁️ Cloudflare Pages 배포 설정

| 항목                   | 값                             |
| ---------------------- | ------------------------------ |
| Framework preset       | Vue (또는 None)                |
| Build command          | `npm run build`                |
| Build output directory | `dist`                         |
| Node 버전              | `.node-version` 파일로 22 지정 |

- GitHub 저장소를 연결하면 `main` 에 머지될 때마다 자동으로 배포되고, PR 마다 미리보기 주소가 생깁니다.
- `public/_headers` 가 `/assets/*` (해시가 붙은 파일) 를 1년 캐시합니다.
- Python 은 실행할 때 jsDelivr CDN 에서 Pyodide 를 받아 오니, 처음 한 번은 인터넷 연결이 필요합니다.

### 동료 대화 (Groq) 켜기

키 없이도 게임은 그대로 돌아가요. 동료는 정해진 답장으로 대답합니다.

1. [Groq 콘솔](https://console.groq.com/keys) 에서 API 키를 만듭니다. 무료 플랜은 카드 등록이 필요 없고, 한도를 넘으면 요금 대신 거절(429) 돼요.
2. Cloudflare 대시보드 → Pages → merge-conflict → Settings → Variables and Secrets 에서 Production 에 추가합니다.
   - `GROQ_API_KEY`: 타입 **Secret** (암호화). 브라우저로는 절대 나가지 않고 함수 안에서만 쓰여요.
   - `GROQ_MODEL` (선택): 기본값 `openai/gpt-oss-120b`. 다른 모델을 쓰려면 지정 (예: `qwen/qwen3.8-27b`).
3. 다시 배포하면 켜집니다 (Deployments → 최신 배포 → Retry deployment).

남용을 막는 장치: 플레이어당 하루 10번 · 서버 인스턴스당 같은 IP 10분에 12번 · 답장 최대 220토큰 · 대화는 최근 8줄 · 한 줄 200자. 인물 설정(시스템 프롬프트)은 서버가 정하고 브라우저는 바꿀 수 없어요.

### 클라우드 저장 · 랭킹 (D1) 켜기

D1 이 없어도 게임은 그대로 돌아가요. 진행은 브라우저에 저장되고, 클라우드 앱은 "꺼져 있어요" 라고 알려 줍니다.

1. Cloudflare 대시보드 → Storage & Databases → D1 → **Create database**. 이름은 아무거나 (예: `merge-conflict`).
2. Pages → merge-conflict → Settings → **Bindings** → Add → D1 database.
   - Variable name: `DB` (정확히 이 이름)
   - D1 database: 1번에서 만든 데이터베이스
   - Production 에 추가합니다. 미리보기(Preview) 배포에서도 쓰려면 Preview 에도 같은 바인딩을 추가해요.
3. 다시 배포하면 켜집니다 (Deployments → 최신 배포 → Retry deployment). 테이블은 첫 요청 때 함수가 만들어요. SQL 을 직접 칠 필요가 없어요.

계정은 없어요. 처음 올릴 때 브라우저가 16자 저장 코드를 만들고, 서버에는 그 코드의 SHA-256 만 저장돼요. 다른 기기에서는 그 코드를 넣어 이어 해요. 진행 상황만 옮겨지고, 터미널 파일은 각 기기에 남아요.

랭킹은 이름을 올린 사람만 나오고, 숫자(직급 · 별 · 근무일)는 브라우저가 보낸 값이 아니라 서버가 클라우드 세이브에서 직접 읽어요. 세이브 하나는 최대 1MB, 같은 IP 는 10분에 30번까지 써요.

### 관리자 답지 (`/admin`) 켜기

운영자만 보는 답지 페이지예요. 비밀값이 없으면 `/admin` 은 404 로, 없는 페이지처럼 보여요.

1. Pages → merge-conflict → Settings → Variables and Secrets 에서 Production 에 **Secret** 두 개를 추가합니다.
   - `admin_id`: 관리자 아이디 (소문자 그대로)
   - `admin_pw`: 관리자 비밀번호 (길게. 저장소에는 절대 적지 않아요)
2. 위의 D1 바인딩 (`DB`) 이 있어야 답지를 저장할 수 있어요. 다시 배포합니다.
3. `npm run answers` 로 답지를 만들어요 (`answers-out/Merge_Conflict_답지.html`, 저장소에는 넣지 않아요). `/admin/upload` 에 들어가 브라우저 로그인 창에 아이디 · 비밀번호를 넣고, 그 HTML 파일을 올립니다. 답지는 저장소가 아니라 D1 (`admin_docs`) 에만 있어요.
4. 이후 `/admin` 에서 봐요.

아이디나 비밀번호를 잊었으면 다시 볼 수는 없어요. 1번에서 두 값을 새 값으로 저장하고 다시 배포하면 바뀌어요. 저장만으로는 바뀌지 않아요. main 에 무엇이든 머지하면 다시 배포돼요. 올려 둔 답지는 그대로 남아요.

- 같은 주소에서 15분에 5번 틀리면 15분 동안 막혀요 (주소는 SHA-256 으로만 남음).
- `/admin` 페이지는 스크립트를 하나도 실행하지 않아요 (CSP). 다른 사이트에서 보낸 올리기 요청은 거절해요.

### `/api` 보호

모든 `/api` 요청은 `functions/api/_middleware.ts` (`src/cloud/guard.ts`) 를 먼저 지나요. GET · POST 만 받고, 다른 사이트 페이지에서 보낸 POST 는 거절하고 (Origin · Sec-Fetch-Site), 1.1MB 가 넘는 본문은 읽기 전에 막고, 처리 중 오류는 내용 없이 `{"error":"server"}` 로만 답해요. 각 API 는 원래대로 SQL 값을 바인딩하고 크기 · 횟수를 제한해요.

## 📜 License

MIT
