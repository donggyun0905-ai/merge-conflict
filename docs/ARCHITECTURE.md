# 코드 구조

게임 내용(콘텐츠)과 동작(엔진)을 나눠 두었습니다. **새 업무나 날짜를 추가할 때는 콘텐츠 파일만 고치면 됩니다.**

```
src/
├─ data/            콘텐츠: 사람이 쓰는 데이터
│  ├─ campaign.ts   며칠째에 어떤 메시지 · 업무가 오는지
│  ├─ messages.ts   상사 정보, 메시지 · 대사(Line) 타입
│  ├─ replies.ts    미션과 상관없는 답장 선택지
│  ├─ ranks.ts      직급 목록
│  ├─ visits.ts     상사가 자리로 찾아오는 방문 (계기 · 조건 · 확률 · 선택지)
│  ├─ home.ts       집에서 할 수 있는 저녁 활동
│  ├─ incidents.ts  긴급 이벤트 (어떤 미션, 언제, 제한 시간, 보상 · 벌점)
│  ├─ exam.ts       연봉 평가 시험 문제 (객관식 · SQL 실습)
│  ├─ textbook.ts   사내 위키 = 교과서: 책 → 장(본문 블록 + 확인 문제)
│  ├─ promotions.ts 직급별 진급 요건 · 과제 미션 · 면접 질문
│  ├─ contest.ts    코딩 대회 문제 (설명 · 템플릿 · 예제/숨은 케이스 · 모범 답안), 라이벌
│  └─ reactions.ts  사물을 눌렀을 때 대사 (사무실 · 집 · PC), 시간대
├─ config/
│  └─ balance.ts    밸런스 숫자 한곳 모음 (시간 속도, 근무 시간, 벌점 …)
├─ terminal/server.ts  가상 API 서버: /var/log 볼륨(용량 · 사용량), 설정 파일, systemctl 상태
├─ contest/
│  └─ judge.ts      JS 채점기 (브라우저에선 Web Worker + 시간 제한, 테스트에선 바로 실행)
├─ missions/        콘텐츠: 업무 1개 = 파일 1개
│  ├─ types.ts      MissionDef (판정 · 힌트 · 풀이 · 상사 대사 · 답장)
│  └─ commuteDust.ts
├─ game/            엔진
│  ├─ events.ts     게임 이벤트 버스 (타입 있는 on / emit)
│  ├─ rules.ts      이벤트 → 반응 규칙 (캠페인, 대사, 기록실 …)
│  ├─ career.ts     날짜 · 직급, 출근(startDay) / 퇴근(endDay)
│  ├─ clock.ts      게임 시계 (1분마다 clock.tick, 방문 · 배너 중엔 멈춤)
│  ├─ visits.ts     방문 엔진: 자리 비움/근무 시간 집계, 방문 시작 · 선택 · 퇴근 요청
│  ├─ wallet.ts     돈: earn / spend, 통장 내역, 5일마다 주급
│  ├─ condition.ts  컨디션 0~100: 일하면 −, 점심 · 휴식 · 커피 · 밤잠으로 +
│  ├─ home.ts       퇴근 후 집: 저녁 활동, 재택 야근, 잠 회복량
│  ├─ incidents.ts  긴급 이벤트: 발생 · 제한 시간 · 단계 판정 · 해결/실패
│  ├─ review.ts     분기 연봉 평가: 실적 집계, 시험 출제 · 채점, 등급, 협상
│  ├─ promotion.ts  진급 심사: 요건 확인 → 과제 → 면접 → 승진/재도전
│  ├─ interviewPractice.ts 면접 연습: 직접 쓴 답 → 꼬리질문 → 돌아보기 (질문은 data/interview/)
│  ├─ contest.ts    사내 코딩 대회: 일정, 출제, 제출 · 채점, 순위 · 상금
│  ├─ reactions.ts  사물 반응: 상황(시각 · 컨디션 · 돈 …) → 말풍선, 스탠드 · 서랍 같은 작은 상태
│  ├─ textbook.ts   교과서: 읽음 · 익힘, 위키 바로가기, 힌트 해금, 시험 출제
│  ├─ work.ts       지금 맡은 업무, 단계 판정(checkWork), 대기열
│  ├─ practice.ts   업무 기록실 연습 실행
│  ├─ replies.ts    답장 고르기 → 호감도
│  ├─ store.ts      저장되는 진행 상태 + 메시지 helper
│  ├─ save.ts       자동 저장, 버전별 마이그레이션
│  └─ workspaces.ts 본 업무용 Workspace
├─ terminal/        사내 PC 도구: 디스크, 셸, git (Workspace 단위로 동작)
├─ sql/             브라우저 안 PostgreSQL (PGlite): 회사 DB · 연습 DB, 콘솔 실행(runSql)
├─ python/          브라우저 안 Python (Pyodide): 실행 코어(execute) · Web Worker · 디스크와 파일 주고받기(runner)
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
퇴근하기 ─▶ requestClockOut ─▶ 'leave' 방문(미완료면 실장이 붙잡음) ─▶ 선택에 따라 clockOut
clockOut ─▶ leaveOffice ─▶ day.ended ─▶ rules: 퇴근 인사, 주급 ─▶ 통근 후 집 (view 'home')
집 ─▶ 저녁 활동 (공부 · 사이드 프로젝트 · 휴식 · 재택 야근) ─▶ 잠자기(sleep) 또는 자정
sleep ─▶ night.slept ─▶ condition: 잠든 시각에 따라 회복 ─▶ startDay(다음 날) ─▶ 사무실
시계 ─▶ clock.tick ─▶ visits: 자리 비움 15분 → 'away' 방문, 매분 'tick' 방문(점심 · 휴식)
                   └─▶ condition: PC 앞 20분마다 컨디션 −1 (18시 이후 2배)
day.ended ─▶ wallet: 5의 배수 날이면 주급
```

## SQL 미션 · 긴급 이벤트

- 모든 DB는 열릴 때 회사 데이터(members, signup_log, commute_reports)로 시작합니다 (`sql/seed.ts`).
- SQL 미션은 `tool: 'sql'`, 시작 상태는 `setupDb(db)`, 판정은 `ws.db` 를 직접 조회합니다. 풀이는 `sql` 필드에 적으면 테스트가 그대로 실행해 봅니다.
- 긴급 이벤트는 `data/incidents.ts` 에 미션 id · 발생 날짜/시각 · 제한 시간 · 보상을 적습니다. 엔진은 `mission.assigned/step/completed` 를 그대로 내보내므로 대사 · 기록실은 일반 업무와 같은 길을 씁니다.
- 사고 4종: DB 삭제(Day 4, SQL) · 배포 브랜치 충돌 표시(Day 6, Git) · API 키 유출(Day 9, Git) · 회원 등급 일괄 변경(Day 12, SQL). 각각 한 번만 일어나고, 사고 사이엔 `balance.incidents.gapDays` 일 간격을 둡니다 (`store.lastIncidentDay`) — 오래된 저장에 한꺼번에 몰리지 않게.
- 작업 PC에선 `prepareWork` 가 있으면 그걸로 사고를 만들어 플레이어의 작업 브랜치 · 커밋을 건드리지 않습니다 (`commitToBranch`). 기록실 연습은 `setup` 으로 새 디스크에.
- 실패하면 `failLines` 와 호감도 벌점, SQL 사고는 풀이 SQL을 대신 실행해 회사 데이터를 되살립니다.
- 회사 DB는 IndexedDB(`/pglite/merge-conflict-db`)에 저장되고, 새 게임이면 지웁니다.

## 분기 연봉 평가

- `balance.review.everyDays` 마다 평가일(`review.due`). 그날 포털에서 시험을 보고, 안 보고 퇴근하면 시험 0점으로 처리됩니다.
- 시험 문제는 `data/exam.ts`. `missionId` 가 있는 문제는 그 미션을 끝낸 뒤에만 나옵니다.
- SQL 실습은 `examDb`(메모리) 에서 트랜잭션 안에 실행하고 항상 ROLLBACK, 정답 쿼리와 결과 행을 비교해 채점합니다 (`sameRows`).
- 종합 = 시험 × `examWeight` + 분기 실적(호감도 · 업무 · 장애 대응 · 공부) × 나머지. 등급표와 협상 조건도 `balance.review` 에 있습니다.
- 분기 실적은 `mission.completed`, `incident.resolved/failed` 이벤트로 쌓이고, 평가가 끝나면 초기화됩니다.

## 진급 심사

- 직급마다 `data/promotions.ts` 에 `PromotionDef` 하나: 요건(`met(ctx)`), 과제 미션 id, 면접 질문.
- 아침(`day.started`)에 요건을 다 채웠으면 인사팀 공지 → 과제 배정(`promotion.stage = 'task'`). 과제를 끝내면 `'interview'`, 포털에서 면접을 봅니다.
- 점수 = 과제 + 면접(좋은 답 비율) + 추천서(호감도 `letterAffinity` 이상인 상사) + 포트폴리오. 합격선과 배점은 `balance.promotion`.
- 지금 있는 진급: 인턴 → 주니어(과제: 일 단위 리포트 SQL), 주니어 → 미들(요건: 주니어 업무 전부 · 장애 2건 해결 · 교과서 10장 · 실장 60 · 평가 B · 40일 / 과제: 느린 쿼리 찾기 → 인덱스 → 회고 문서를 docs 브랜치로 push). 요건이 볼 수 있는 값은 `PromotionContext`.
- 질문한 상사의 호감도가 `hintAffinity` 이상이면 오답 하나를 빼 줍니다.
- 합격하면 `career.promoted` 이벤트, 새 직급 · 연봉(직급 시작값과 +5% 중 큰 값), 축하 배너. 떨어지면 `retryAfterDays` 뒤 재도전 (과제는 다시 안 함).

## 면접 연습

- 업무 포털의 "면접 연습" 카드 (직급과 상관없이). 모의 면접 5문제 (프로젝트 · 기술 둘 · CS 기초 · 인성) 또는 주제 하나 3문제. 진급 면접 (`promotion.ts`) 과 따로이고 보상이 없습니다.
- 질문은 `data/interview/` 의 `PracticeQuestion`: 핵심 (`points`, 낱말 정규식) · 예시 답 · 꼬리질문 셋. `ifMissed: n` 꼬리질문은 첫 답에 n번 핵심이 없을 때만 먼저 나오고, 나머지는 더 깊이 묻는 질문입니다 (질문마다 두 개까지).
- 채점은 낱말 찾기라 틀릴 수 있어서, 돌아보기 화면에서 플레이어가 핵심 체크를 고칩니다. 소리 내어 답했으면 처음부터 직접 체크합니다.
- 세이브에는 질문별 최고 % 와 연습 횟수만 남고 (`store.interviewPractice`), 쓴 답은 남기지 않습니다. 연습 중에는 `examOpen` 이라 게임 시계가 멈춥니다.
- 질문을 더하면 `interviewPractice.test.ts` 가 예시 답이 핵심을 모두 말하는지, 위키 장이 있는지 봅니다. 실제 회사의 기출이라고 쓰지 않습니다.

## 셸 · 리눅스 서버

- 명령줄은 `parseLine` 으로 파이프(`|`)와 리다이렉트(`>` `>>`)를 따옴표 밖에서만 나눕니다. 각 명령은 `(args, io, stdin)` — 파일을 안 주면 앞 단계의 출력을 읽어요 (`cat` `grep` `head` `tail` `wc`).
- 따옴표 없는 `*` `?` 는 파일 이름으로 펼쳐집니다 (맞는 게 없으면 글자 그대로).
- `terminal/server.ts` 의 commute-api 서버는 같은 디스크에 삽니다: 로그 볼륨 `/var/log` (실제 2MB를 `SCALE` 배 해서 2.0G로 표시), 설정 `/srv/commute-api/application.properties`, 상태 `/run/commute-api/state.json`. `systemctl restart` 는 로그 볼륨이 95% 이상이면 실패하고, 아니면 그때의 설정으로 켜져요.
- `python3 파일.py` (`python` 도 같음): 홈 · /srv · /var/log 의 텍스트 파일(.git 제외)을 Pyodide 파일 시스템에 복사해 실행하고, 프로그램이 만들거나 바꾼 파일만 디스크로 되돌립니다. 표준 출력은 파이프 · 리다이렉트로 가고, 에러(Traceback)는 언제나 화면에. 실행 결과는 `ws.pythonRuns` 에 남아 미션 판정에 쓰여요 (예: 테스트 파일을 고치지 않고 통과).
- 브라우저에서는 Web Worker 가 Pyodide(약 10MB)를 jsDelivr CDN 에서 처음 한 번 받아 둡니다 (`PYODIDE_VERSION` 은 npm 패키지와 같아야 하고 테스트가 확인). 10초가 넘으면 워커를 끝내고 새로 띄워요. 테스트(Node)는 node_modules 의 Pyodide 를 그 자리에서 씁니다.
- 긴급 이벤트에 `minRank`(그 직급부터)와 `recover`(시간 초과 시 대신 고치기)를 줄 수 있어요. 서버 다운은 주니어부터, 로그인 공격(해킹)은 미들부터. 로그인 공격이 시간 초과되면 보안팀이 IP 만 막아 줘요 (코드 구멍은 그대로).

## 캡스톤 대회

- `game/capstone.ts` · `data/capstone.ts`. 주니어부터, `balance.capstone` 일정(Day 50 + 30일마다, 3일간 — 코딩 대회 날과 겹치지 않게)으로 열려요. 개발자 패널에서 오늘부터 열 수도 있어요 (`store.capstone.forcedStart`).
- 회차 첫날 아침(또는 포털 카드가 보일 때) 키트를 `capstone/<주제>` 브랜치로 깔아요 (`commitToBranch`, 작업 폴더는 건드리지 않음).
- 제출 = main 이 아닌 브랜치의 **가장 최근 push** 중 모듈이 키트와 다른 것. 포털 "발표하고 제출" → 발표 질문 → 심사:
  - 기능: 숨겨진 케이스를 Python 으로 실행 (`runPython` 의 `extraFiles` 로 /tmp 에 제출 코드와 심사 스크립트를 넣음, 디스크엔 안 남음)
  - 코드 품질: docstring · 100자 · TODO · print · assert 추가 다섯 가지
  - 발표: 주제별 3문제
- NPC 점수는 회차별로 고정된 난수(사내 코딩 대회와 같은 동료들). 1~3위 상금, 대상은 두 상사 호감도 +.

## 교과서 (사내 위키)

- 내용은 `data/textbook.ts`: 책 6권(터미널 · Git 기초 · Git 협업 · SQL · 리눅스 서버 · 장애 대응) → 장. 본문은 블록(`p` · `code` · `tip` · `warn` · `list` · `table`)이고 글 안에 `` `코드` `` · `**굵게**` 를 씁니다 (`components/RichText.vue`).
- 장을 열면 읽음, 끝의 확인 문제를 맞히면 **익힘**: 공부 +1(분기 평가 반영), `textbook.learned` 이벤트. 저장은 `store.textbook.{read, learned}`.
- 업무마다 `MissionDef.chapter` 가 있어요. 그 장을 익히면 포털 업무 · 긴급 카드에 단계별 힌트가 열리고(`StepHint.vue`), 업무가 배정될 때 아직 안 익혔으면 팀장님이 추천합니다.
- 익힌 장의 확인 문제는 `tb-<장 id>` 로 분기 시험에 섞여 나와요 (`questionById`).
- 다른 화면에서 `openChapter(id)` 로 위키를 그 장에서 열 수 있어요 (기록실 복습, 힌트 카드).

## 사내 코딩 대회

- `balance.contest.firstDay` 부터 `everyDays` 마다 열리고, `announceDaysBefore` 일 전 아침에 공지가 옵니다. 당일 포털에서 참가합니다 (하루 한 번).
- 출제는 날짜로 시드한 난수라 같은 날은 항상 같은 문제 · 같은 라이벌 점수: 쉬움 · 보통 · 어려움 한 문제씩 (`data/contest.ts`).
- 플레이어는 `solution` 함수를 JS로 작성. 예제 실행은 채점하지 않고, 제출하면 예제 + 숨은 케이스를 돌려 통과 비율만큼 점수 (가장 좋은 제출이 남음).
- 채점기(`contest/judge.ts`)는 브라우저에서 Blob Web Worker로 실행하고 2초가 넘으면 워커를 끊습니다 — 무한 루프도 게임을 멈추지 않습니다.
- 마감(시간 초과 또는 직접)하면 라이벌 4명과 순위를 매기고(동점은 플레이어 우선) 1~3위 상금, 호감도. 나오면 게임 시간 `gameMinutes` 가 지나갑니다. 결과는 `store.contest.history`, `contest.finished` 이벤트.

## 사물 반응

- 사무실 · 집 · PC 바탕화면의 물건은 눌러 볼 수 있습니다. 대사는 `data/reactions.ts` 에 사물 id → `(상황) => 대사[]` 로 적고, 상황에 안 맞는 줄은 `false` 로 빠집니다. 다시 누르면 다음 줄.
- 게임 숫자는 바꾸지 않는 순수 연출입니다. 창밖 하늘 · 건물 불빛 · 커피 김 · 장애 중 모니터처럼 상태를 보여 주는 디테일은 각 Scene 컴포넌트에 있습니다.
- 새 사물: SVG 요소를 `class="obj"` 그룹으로 감싸고 `@click="poke('<id>', $event)"`, 대사 표에 같은 id를 추가합니다.

## 돈 · 컨디션

- 돈은 `wallet.ts` 의 `earn` / `spend` 로만 바꿉니다. 통장 내역이 남고 `money.changed` 이벤트가 나갑니다 (상금 · 성과급 · 구매가 같은 길을 씀).
- 컨디션은 `adjustCondition` 으로 바꾸고, 방문 선택지에는 `condition` 필드로 씁니다.
- 숫자(주급 주기, 피로 속도, 커피 값 …)는 전부 `config/balance.ts` 에 있습니다.

## 새 방문 추가하기

`src/data/visits.ts` 의 `visits` 에 `VisitDef` 하나를 추가합니다.
계기(`leave` / `away` / `tick`), 조건(`when`), 확률(`chance`), 선택지(호감도 · 흐르는 시간 · 답 · 퇴근 여부)만 쓰면 되고, 같은 방문은 하루 한 번만 일어납니다.
개발자 패널의 "방문 발생"으로 바로 확인할 수 있습니다.

## 새 업무 추가하기

1. `src/missions/<이름>.ts` 에 `MissionDef` 작성 (판정, 힌트, 풀이, `story`)
2. `src/missions/index.ts` 의 `missions` 에 추가
3. `src/data/campaign.ts` 에 그 업무를 줄 날짜 추가 — 또는 직급 순번(`rankTrack`)에 넣으면 그 직급이 된 뒤 빈 아침마다 하나씩 배정. 블랙기업 전용이면 `blackTrack` 에 (경력직 슬롯은 미들 것부터, `game/black.ts` `blackWork`; 미들부터는 일반 업무 대신 이것과 복습 몇 개 `blackReview` 만 오고 진급 요건도 `blackRequirements`. 어려운 업무 글은 `missions/black/hard*.ts` · `deep.ts`). 기초 교육 (`edu-…`) 은 경력직 슬롯에 배정되지 않고 업무 기록실에서 골라 들어요 (`allTraining`)
4. 시험 문제가 있으면 `data/exam.ts` 에 `missionId` 와 함께 추가 (그 업무를 끝낸 뒤에만 출제)

업무를 줄 때 회사 PC를 준비해야 하면(동료 브랜치, 남겨진 파일 …) `prepareWork(disk)` 를 씁니다.
플레이어의 작업 폴더를 덮지 않도록 동료 커밋은 `commitToBranch` 로 브랜치에 바로 쌓고, 두 번 실행돼도 괜찮게 만듭니다.
SQL 업무는 `setupDb` 가 배정될 때 회사 DB에도 실행됩니다.
판정 helper(현재 브랜치, push 된 파일, main보다 앞선 커밋 …)는 `missions/helpers.ts` 에 있습니다.

## 터미널 git

isomorphic-git 위에 필요한 만큼만 구현했습니다 (`terminal/git.ts`): status · diff · add · restore · commit(--amend) · log · branch(-d) · switch/checkout · merge(--abort) · revert(해시, `HEAD~N`) · cherry-pick · push(가짜 원격).
merge 충돌이 나면 `.git/MERGE_HEAD` 를 직접 남기고, 충돌 표시가 없어진 뒤의 커밋을 부모 둘짜리 merge 커밋으로 만듭니다.

## 새 시스템 추가하기 (월급, 긴급 이벤트 …)

엔진 파일을 서로 부르지 말고 `rules.ts` 에서 이벤트를 듣습니다.
필요한 이벤트가 없으면 `events.ts` 의 `GameEvents` 에 추가하고 알맞은 곳에서 `emit` 합니다.

## 아이콘 · 로고

- 이모지는 쓰지 않습니다. 화면의 아이콘은 `src/data/icons.ts` 에 직접 그린 선 아이콘(24×24 path)을 `<GameIcon name="…" />` 로 넣고, 두 상사 얼굴은 `<BossAvatar boss="angel|devil" />` 로 그립니다.
- 대사 · 알림 글에도 이모지를 넣지 않습니다. 게임 속 코드 내용(미세먼지 이모지 충돌 미션 등)만 예외입니다.
- 로고는 `<LogoMark />` (두 갈래가 합쳐지며 충돌 하나) 이고, `public/favicon.svg` 와 같은 그림입니다.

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

- **미션 자동 풀이** (`missions.test.ts`, 지옥회사 것은 `missionsBlack.test.ts`): 모든 미션을 새 디스크에 준비하고, 풀이(`solution`)의 명령과 수정(`edit`)을 그대로 실행해서 모든 단계가 순서대로 통과하는지 확인합니다. 시작 상태에서 아무 단계도 통과하지 않는지도 봅니다. 풀이에서 파일을 고치는 단계에는 `edit` 를 꼭 적어 주세요.
- **엔진** (`engine.test.ts`): 출근·퇴근, 업무 이월, 기록실 등록, 세이브 마이그레이션
- **콘텐츠 검사** (`content.test.ts`): 없는 답장 id, 없는 미션 id, 겹치는 id, 잘못된 시각 같은 오타를 잡습니다.
- GitHub Actions(`.github/workflows/ci.yml`)가 PR과 main push 마다 lint → format → test → build 를 실행합니다.
