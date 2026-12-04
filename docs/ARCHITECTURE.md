# 코드 구조

게임 내용(콘텐츠)과 동작(엔진)을 나눠 두었습니다. **새 업무나 날짜를 추가할 때는 콘텐츠 파일만 고치면 됩니다.**

```
src/
├─ data/            콘텐츠: 사람이 쓰는 데이터
│  ├─ campaign.ts   며칠째에 어떤 메시지 · 업무가 오는지
│  ├─ messages.ts   상사 정보, 메시지 · 대사(Line) 타입
│  ├─ replies.ts    미션과 상관없는 답장 선택지
│  └─ ranks.ts      직급 목록
├─ missions/        콘텐츠: 업무 1개 = 파일 1개
│  ├─ types.ts      MissionDef (판정 · 힌트 · 풀이 · 상사 대사 · 답장)
│  └─ commuteDust.ts
├─ game/            엔진
│  ├─ events.ts     게임 이벤트 버스 (타입 있는 on / emit)
│  ├─ rules.ts      이벤트 → 반응 규칙 (캠페인, 대사, 기록실 …)
│  ├─ career.ts     날짜 · 직급, 출근(startDay) / 퇴근(endDay)
│  ├─ work.ts       지금 맡은 업무, 단계 판정(checkWork), 대기열
│  ├─ practice.ts   업무 기록실 연습 실행
│  ├─ replies.ts    답장 고르기 → 호감도
│  ├─ store.ts      저장되는 진행 상태 + 메시지 helper
│  ├─ save.ts       자동 저장, 버전별 마이그레이션
│  └─ workspaces.ts 본 업무용 Workspace
├─ terminal/        사내 PC 도구: 디스크, 셸, git (Workspace 단위로 동작)
├─ os/              창 관리
└─ components/      화면
```

## 흐름

```
출근(startDay) ─▶ day.started ─▶ rules: Day 구분선, 아침 메시지, 오늘 업무 assign
                                         │
assign ─▶ mission.assigned ─▶ rules: 업무 지시 대사
터미널/에디터 ─▶ checkWork ─▶ mission.step ─▶ rules: 단계별 대사
                          └─▶ mission.completed ─▶ rules: 완료 대사, 기록실 등록
퇴근(endDay) ─▶ day.ended ─▶ rules: 퇴근 인사 / 미완료면 실장 호감도 −5 ─▶ 다음 날 출근
```

## 새 업무 추가하기

1. `src/missions/<이름>.ts` 에 `MissionDef` 작성 (판정, 힌트, 풀이, `story`)
2. `src/missions/index.ts` 의 `missions` 에 추가
3. `src/data/campaign.ts` 에 그 업무를 줄 날짜 추가

## 새 시스템 추가하기 (월급, 긴급 이벤트 …)

엔진 파일을 서로 부르지 말고 `rules.ts` 에서 이벤트를 듣습니다.
필요한 이벤트가 없으면 `events.ts` 의 `GameEvents` 에 추가하고 알맞은 곳에서 `emit` 합니다.

## 세이브 형식을 바꿀 때

`store.ts` 의 `initialProgress()` 에 필드를 추가하면 저장됩니다.
기존 필드의 모양을 바꾸면 `save.ts` 의 `SAVE_VERSION` 을 올리고 `migrations` 에 변환 함수를 추가합니다.

## 테스트 · 검사

| 명령                              | 하는 일                                                 |
| --------------------------------- | ------------------------------------------------------- |
| `npm test`                        | Vitest: 미션 자동 풀이, 엔진, 콘텐츠 검사 (`src/tests`) |
| `npm run lint`                    | ESLint                                                  |
| `npm run format` / `format:check` | Prettier 적용 / 검사                                    |
| `npm run check`                   | 위 전부 + 빌드 (PR 올리기 전에)                         |

- **미션 자동 풀이** (`missions.test.ts`): 모든 미션을 새 디스크에 준비하고, 풀이(`solution`)의 명령과 수정(`edit`)을 그대로 실행해서 모든 단계가 순서대로 통과하는지 확인합니다. 시작 상태에서 아무 단계도 통과하지 않는지도 봅니다. 풀이에서 파일을 고치는 단계에는 `edit` 를 꼭 적어 주세요.
- **엔진** (`engine.test.ts`): 출근·퇴근, 업무 이월, 기록실 등록, 세이브 마이그레이션
- **콘텐츠 검사** (`content.test.ts`): 없는 답장 id, 없는 미션 id, 겹치는 id, 잘못된 시각 같은 오타를 잡습니다.
- GitHub Actions(`.github/workflows/ci.yml`)가 PR과 main push 마다 lint → format → test → build 를 실행합니다.
