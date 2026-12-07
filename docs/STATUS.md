# 지금 상황 (인수인계 문서)

여러 계정이 이어서 작업하기 위한 문서예요. PR 을 머지할 때마다 이 문서도 같이 고쳐요.
마지막 갱신: 2026-12-07, 그림 도구 PR 까지.

## 한 줄 요약

로드맵 1~6단계와 개선 목록 (#101~#110) 은 모두 끝났어요. **다음 일은 7단계 사무실 생활과 8단계 보상 · 컷신 · 돈 쓸 곳이고, 결정은 모두 받았어요.**

## 다음 할 일 (여기서 고르세요)

1. **[docs/STAGE8_PLAN.md](STAGE8_PLAN.md) 9장 표**에서 "대기" 인 PR 하나를 골라요. 7단계 PR (7-1 ~ 7-4) 도 같은 표에 순서대로 들어 있어요. 7단계 내용은 [OFFICE_LIFE.md](OFFICE_LIFE.md).
2. 처음 시작할 것: **7-1 (층 배치)** 과 **8-0 (컷신 기반)** 은 파일이 겹치지 않아 두 계정이 동시에 해도 돼요.
3. 그림은 그림 도구 `tools/art/` (CLI `node tools/art/art.mjs`, GUI `node tools/art/server.mjs`) 로 Gemini API 에서 뽑아요. 화풍 · 캐릭터 시트 · 수위는 정해졌어요 ([docs/CUTSCENE_PROMPTS.md](CUTSCENE_PROMPTS.md) 0장). 어떤 후보를 넣을지는 **사용자가 골라요.** 코드는 그림 없이도 돌아가게 만들어요.
4. 8-11 (회사 인수) 은 사용자에게 다른 GitHub 프로젝트 주소를 받은 뒤에 해요.

## 개선 목록 (2026-12-07, 사용자 요청)

| #   | 내용                                                                             | 상태                                                           |
| --- | -------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1-2 | 도구 GUI · CLI 개선, 도구마다 PR 하나. 순서 Redis → Mongo → Python → Git → Linux | Redis #105, Mongo #106, Python #108, Git #109, Linux #110 완료 |
| 3   | 키보드 소리 고르기 (조약돌 등), 합성음 다듬기, 환경음                            | #101 완료                                                      |
| 4   | 블랙기업다운 사무실 · 사람들                                                     | #102 (사무실), #103 (자회사 사람 12명, 말투 변환) 완료         |
| 5   | 본사 동료 11명에게 성격과 말투                                                   | #104 완료                                                      |

도구 개선에서 한 일 (다음 도구도 같은 방식으로):

- 엔진에서 빠진 명령 · 옵션을 채우고 진짜 서버와 같은 오류 문구를 써요.
- GUI 는 실제 도구 (Redis Insight, MongoDB Compass 등) 의 화면 구성을 따라 해요. GUI 에서 한 일은 아래에 같은 CLI 명령을 보여 줘요.
- 소스 제어 앱처럼 GUI 버튼이 셸 명령을 그대로 실행하게 하면 미션 판정도 터미널과 같아요 (`createShell(io, ws).run`).
- CLI `help` 를 갱신하고, 레퍼런스 책에 항목 2개쯤 더하고, `src/tests/<도구>More.test.ts` 를 새로 만들어요.

## 사용자 결정을 기다리는 것

- **회사 인수 (8-11) 에 넣을 사용자 프로젝트 주소.** 사용자가 알려 주기로 했어요. 받으면 STAGE8_PLAN.md 8-11 에 적어요.
- 7단계 (OFFICE_LIFE.md) 와 8단계 (REWARDS.md → STAGE8_PLAN.md) 결정은 2026-12-07 에 모두 받았어요. 2세 (환생) · 주식 · PC 꾸미기 · 이사는 사용자가 더한 아이디어예요.
- 영어판은 사용자가 지금은 빼기로 했어요.
- 그림 (2026-12-07): 컷신은 가챠풍 애니 그림 (평소 화면은 SVG), 1인칭, 설렘까지 (모두 성인 · 옷 입음), 한결은 여자, 안경은 CTO 만, 남녀 비율 맞춤. 캐릭터 시트 13장은 사용자가 골랐어요 (`tools/art/refs/`).

## 라이브에서 확인 못 한 것

- 그림 도구 (`tools/art/`): 이 클라우드 세션에서 CLI · GUI 로 뽑기와 `pick` (webp 변환) 을 확인했어요. 사용자 컴퓨터 (`GEMINI_API_KEY` 환경 변수) 에서는 돌려 보지 않았어요. 장면마다 참고 그림을 보내도 머리 모양 · 머리색이 가끔 바뀌어요 (예: 대회 우승 후보에서 하늘의 머리 길이). 후보를 여러 장 뽑아 골라요.
- Gemini 키는 사용자의 Default 클라우드 환경 Network secrets 에 있어요 (`generativelanguage.googleapis.com`, 헤더 `x-goog-api-key`). 무료 등급은 이미지 한도가 0 이라 결제를 연결했어요. 비용은 AI Studio 사용량 화면에서 봐요.

- 서버 관리 앱 (#110): 프로세스 목록은 서비스 상태로 만든 흉내예요 (redis · mongod · kafka 등은 배경이라 끝낼 수 없음). 셸의 성공 · 실패($?, &&)는 출력 문구로 판단해서, 오류 문구가 다른 명령은 성공으로 볼 수 있어요. 디스크 가득 참 사고를 앱 버튼만으로 끝까지 풀어 보지는 않았어요 (영상은 터미널 탭으로 품).

- 소스 제어 앱 (#109): 영상으로 화면은 확인했지만, 기존 미션 (merge 충돌 · revert 등) 을 처음부터 끝까지 앱 버튼만으로 깨 보지는 않았어요. git rebase 는 충돌이 나면 되돌리기만 해요 (충돌 해결 없음).

- `/api/report` (오류 신고, D1 `reports` 표): 배포본에서 아직 확인하지 않았어요.
- 페어 프로그래밍 서버 경로 (`/api/judge` 의 pair): 실제 요청은 해 보지 않았어요. judge 는 2026-12-07 에 확인했어요.
- 사용자 키로 OpenAI · Anthropic · Gemini 호출: 가짜 키로 CORS 와 401 만 확인했어요.
- 랭킹 표의 예전 세이브 채우기 (backfill): 보드가 비어 있어 검증하지 못했어요.

운영 D1 에 남아 있는 테스트 기록 (사용자 허락받고 넣은 것): `/api/stats` 의 build `manual-test` 1건, `ai_uses` 의 device `probe-live-check-01` 1건.

## 운영 정보 (비밀값 아님)

- 저장소 `donggyun0905-ai/merge-conflict`, `main` 이 Cloudflare Pages 에 배포돼요. CI 는 GitHub Actions `check` + Cloudflare Pages.
- AI 문제 생성: `.github/workflows/ai-problems.yml` 매일 20:00 UTC. Groq 모델 `openai/gpt-oss-120b`. 비밀값 GROQ_API_KEY, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, D1_DATABASE_ID 는 들어가 있고 2026-12-07 실행이 성공했어요.
- 기술 소식 (`/api/news`) 은 하루 최대 3번 모아요.

## 최근 PR

| PR     | 내용                                                                                                                                                                                                                                   |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (이번) | 그림 도구 `tools/art/` (CLI + GUI, 같은 엔진, CUTSCENE_PROMPTS.md 를 목록으로 읽음), 화풍 결정 · 캐릭터 시트 13장, 한결 여자 · 안경 정리 (`looks.ts`, `BossAvatar.vue`)                                                                |
| #112   | 8단계 실행 계획 (STAGE8_PLAN.md, PR 15개 순서 · 파일 · 완료 기준) + 컷신 그림 프롬프트 (CUTSCENE_PROMPTS.md)                                                                                                                           |
| #111   | 사무실 생활 결정 기록, 보상과 장면 계획서 (REWARDS.md)                                                                                                                                                                                 |
| #110   | Linux: 새 서버 관리 앱 (개요 · 프로세스 · 로그 · 파일 · 터미널), 셸 && · \|\| · ; · 변수 · $( ) · < · 2>/dev/null, ps · top · kill · pgrep · free · uptime · journalctl · tr · tee · nl · rev · seq · stat · truncate 등, 레퍼런스 3개 |
| #109   | Git: 새 소스 제어 앱 (변경 사항 · 커밋 그래프 · 브랜치 · git 콘솔), init · blame · reflog · rebase · mv · clean · shortlog, log · diff 옵션, push 거절 (non-fast-forward), 레퍼런스 2개                                                |
| #108   | Python: 새 Python 앱 (노트북 + python3 프롬프트, 같은 커널), pytest · python3 -m · pip, 레퍼런스 2개                                                                                                                                   |
| #107   | 이 문서, CLAUDE.md, tools/video (영상 스크립트)                                                                                                                                                                                        |
| #106   | Mongo: 검증 규칙 ($jsonSchema), sparse · partial · TTL 인덱스, bulkWrite, 탐색기 스키마 · 검증 탭, 표 보기, 대량 수정                                                                                                                  |
| #105   | Redis: 컨슈머 그룹, SCAN 류, 키 트리 · JSON 보기 · 메모리 분석                                                                                                                                                                         |
| #104   | 본사 동료 말투 (src/data/voices.ts)                                                                                                                                                                                                    |
| #103   | 블랙기업 자회사 사람들 (src/data/blackCast.ts)                                                                                                                                                                                         |
| #102   | 블랙기업 사무실 모습                                                                                                                                                                                                                   |
| #101   | 키보드 소리 · 환경음                                                                                                                                                                                                                   |
| #100   | OFFICE_LIFE.md 계획 (결정 대기)                                                                                                                                                                                                        |
| #99    | 시말서는 나중에 쓰기 가능, 퇴근 전에는 써야 함                                                                                                                                                                                         |

그 이전 단계별 PR 은 docs/ROADMAP.md 에 있어요.

## 인수인계

세션을 끝낼 때 남은 일이 있으면 여기에 적어요 (날짜, 브랜치, 남은 일). 끝나면 지워요.

- (없음)
