# Merge Conflict 답지

게임 코드(`src/missions`, `src/data`)의 모범 풀이를 진행 순서대로 모았습니다. 모든 업무·장애·진급·대회·캡스톤 풀이는 게임의 자동 테스트가 실제 엔진(터미널·git·SQL·Python)으로 돌려서 통과를 확인한 것입니다 (2026-12-08, 테스트 1,820개 통과).

## 먼저 알아 둘 것

- **판정은 "결과 상태"로 합니다.** 명령을 똑같이 칠 필요는 없고, 브랜치 이름·커밋 문구는 자유입니다. 단, 각 업무의 **"이름은 정확히"** 에 적힌 것(릴리스 브랜치, 보고서 파일, 뷰 이름 등)은 그대로 써야 합니다.
- 커밋 메시지는 `fix: …`, `feat: …`, `docs: …` 처럼 종류를 앞에 붙이는 규칙을 검사하는 업무가 있습니다.
- **새 업무는 항상 `git switch main` 후 새 브랜치에서.** 어제 브랜치 위에서 따면 "브랜치" 단계가 안 넘어갑니다 (가장 흔히 막히는 곳).
- 편집기는 `code 파일` 로 열고 **Ctrl+S** 로 저장해야 반영됩니다.
- 막히면: 메신저에서 한결 팀장에게 힌트 → 그래도 10번 틀리면 마도진 실장이 답을 알려 줌 (호감도 −15). 위키에서 업무 챕터를 익히면 단계 힌트가 열립니다.
- `>` 는 셸 리다이렉트입니다. 게임 셸에는 `printf` 가 없습니다.

## 전체 흐름

| 단계 | 정해진 업무 | 긴급 장애 (이 직급부터) | 진급 과제 |
|---|---|---|---|
| 인턴 | 5 개 | 운영 DB 회원 테이블 삭제 사고, 배포 브랜치 빌드 실패, API 키 유출, 회원 등급 일괄 변경 사고 | 진급 과제: 맑은 출근길 일 단위 미세먼지 리포트 → 주니어 |
| 주니어 | 7 개 | API 서버 다운 (디스크 가득 참) | 진급 과제: 출근길 지연 장애 대응 · 회고 → 미들 |
| 미들 | 9 개 | 로그인 공격 — 비밀번호 대입 · SQL 인젝션, 긴급: 아무도 로그인이 안 된다 | [진급 과제] 챗봇 헬스체크 · 온콜 런북 → 시니어 |
| 시니어 | 7 개 | [긴급] Engram Consumer Lag 폭증, 긴급: Kafka 디스크 91% | [진급 과제] 환불 API 코드 리뷰 → 리드 |
| 리드 | 5 개 | [긴급] 다들 재시작만 누르고 있다 — 장애 지휘 | [진급 과제] ADR-007: 빌려 쓸까, 직접 돌릴까 → CTO |
| CTO | 3 개 | - | - |

목차: [인턴](#인턴-단계) · [주니어](#주니어-단계) · [미들](#미들-단계) · [시니어](#시니어-단계) · [리드](#리드-단계) · [CTO](#cto-단계) · [블랙기업 전용](#블랙기업-경로-전용-업무) · [연봉 평가 시험](#연봉-평가-시험) · [위키 확인 문제](#위키-확인-문제) · [코딩 대회](#사내-코딩-대회) · [캡스톤](#캡스톤-대회) · [하드 업무](#하드-업무)

## 인턴 단계

정해진 날에 나오는 업무입니다.

### [Day 1] 맑은 출근길 미세먼지 등급 버그 수정

`commute-dust-grade` · 인턴 · Git · 맑은 출근길

> 미세먼지 45인데 "좋음"으로 뜨는 버그를 브랜치에서 고치고 push 한다.

**완료 조건 (게임이 판정하는 것)**

1. 저장소로 이동하기
2. 작업 브랜치 만들기
3. 버그 수정하고 저장하기
4. 수정 내용 커밋하기
5. 원격 저장소에 push 하기

**풀이**

1. **저장소로 이동** — 홈 폴더에 있는 commute-app 이 맑은 출근길 저장소예요.

   ```bash
   ls
   cd commute-app
   ```

2. **작업 브랜치 만들기** — main은 배포되는 코드라서 직접 고치지 않아요. 버그 수정은 fix/ 로 시작하는 브랜치에서.

   ```bash
   git switch -c fix/dust-grade
   ```

3. **원인 찾기** — 첫 줄이 `pm10 <= 80` 이면 "좋음"이라서 45도 좋음이 돼요. 환경부 기준으로 좋음은 0~30.

   ```bash
   cat src/DustGrade.java
   ```

4. **고치고 저장** — `if (pm10 <= 80) return "좋음";` 을 `if (pm10 <= 30) return "좋음";` 으로 바꾸고 Ctrl+S.

   ```bash
   code src/DustGrade.java
   ```

   편집기에서 `~/commute-app/src/DustGrade.java` 를 고치고 Ctrl+S:

   ```diff
   - pm10 <= 80) return "좋음"
   + pm10 <= 30) return "좋음"
   ```

5. **확인하고 커밋** — diff 로 바뀐 줄이 하나뿐인지 확인한 다음 커밋해요.

   ```bash
   git status
   git diff
   git add .
   git commit -m "fix: 미세먼지 좋음 기준 수정"
   ```

6. **원격에 올리기** — 내 PC에만 있는 커밋은 팀이 볼 수 없어요. 브랜치를 push 해야 PR을 만들 수 있어요.

   ```bash
   git push origin fix/dust-grade
   ```

<details><summary>단계별 힌트</summary>

- **저장소로 이동하기**: `cd commute-app` 으로 저장소 폴더에 들어가요. 어디 있는지 모르겠으면 `ls`.
- **작업 브랜치 만들기**: main에서 바로 고치면 안 돼요. 작업 브랜치를 만들어요. 이름은 자유예요. 예) `git switch -c fix/dust-grade`
- **버그 수정하고 저장하기**: `code src/DustGrade.java` 로 열어서 "좋음" 기준을 주석의 환경부 기준(0~30)에 맞추고 Ctrl+S.
- **수정 내용 커밋하기**: `git add .` 다음 `git commit -m "fix: 미세먼지 좋음 기준 수정"`
- **원격 저장소에 push 하기**: `git push origin <브랜치 이름>`. main으로는 push 할 수 없어요.

</details>

### [Day 2] 버스 도착 시간이 늦게 바뀌는 문제

`bus-cache-timeout` · 인턴 · Git · 맑은 출근길

> 버스 도착 정보 캐시를 30초에서 10초로 줄이고, 규칙에 맞는 커밋 메시지로 올린다.

**완료 조건 (게임이 판정하는 것)**

1. 새 작업 브랜치 만들기
2. 캐시 시간을 10초로 바꾸기
3. 규칙대로 커밋하기 (fix: …)
4. 원격 저장소에 push 하기

**풀이**

1. **main에서 새 브랜치** — 새 업무는 항상 최신 main에서 새 브랜치로 시작해요. 어제 브랜치에 이어서 하면 두 작업이 한 PR에 섞여요.

   ```bash
   cd commute-app
   git switch main
   git switch -c fix/bus-cache
   ```

2. **원인 보기** — `new Cache<>(30)` — 도착 정보를 30초 동안 재사용해서 화면이 늦게 바뀌어요.

   ```bash
   cat src/BusService.java
   ```

3. **10초로 고치기** — 숫자만 바꾸고 Ctrl+S.

   ```bash
   code src/BusService.java
   ```

   편집기에서 `~/commute-app/src/BusService.java` 를 고치고 Ctrl+S:

   ```diff
   - new Cache<>(30)
   + new Cache<>(10)
   ```

4. **규칙대로 커밋** — `-a` 는 이미 추적 중인 파일의 변경을 한 번에 add 해요. 메시지는 `fix:` + 무엇을 왜 바꿨는지.

   ```bash
   git diff
   git commit -am "fix: 버스 도착 캐시 10초로 단축"
   ```

5. **push** — PR 제목도 커밋 메시지 규칙을 따라요.

   ```bash
   git push origin fix/bus-cache
   ```

<details><summary>단계별 힌트</summary>

- **새 작업 브랜치 만들기**: 어제 브랜치 말고, main으로 돌아가서(`git switch main`) 새 브랜치를 따요. 이름은 자유예요. 예) `git switch -c fix/bus-cache`. 어제 브랜치 위에서 이미 만들었다면 `git branch -D <이름>` 으로 지우고 다시 따거나, 다른 이름을 써요.
- **캐시 시간을 10초로 바꾸기**: `code src/BusService.java` 에서 `new Cache<>(30)` 을 `new Cache<>(10)` 으로 바꾸고 Ctrl+S.
- **규칙대로 커밋하기 (fix: …)**: 커밋 메시지는 `fix: 설명` 형식이에요. 예) `git commit -am "fix: 버스 도착 캐시 10초로 단축"`. 메시지를 틀렸으면 `git commit --amend -m "fix: …"` 로 마지막 커밋 메시지를 고쳐요.
- **원격 저장소에 push 하기**: `git push origin <브랜치 이름>`

</details>

### [Day 3] 어젯밤 누가 내 PC로 뭘 했다

`stray-debug-changes` · 인턴 · Git · 맑은 출근길

> 실장님이 남긴 디버그 코드와 로그 파일을 커밋에 섞이지 않게 깨끗이 되돌린다.

**완료 조건 (게임이 판정하는 것)**

1. debug.log 스테이징 취소하기
2. WeatherService.java 디버그 코드 되돌리기
3. debug.log 파일 지우기

**풀이**

1. **상태 확인** — 내가 안 한 변경이 두 개: WeatherService.java 수정(스테이징 안 됨), debug.log(스테이징 됨).

   ```bash
   cd commute-app
   git status
   git diff
   ```

2. **스테이징 취소** — `--staged` 는 파일은 그대로 두고 "커밋할 목록"에서만 빼요.

   ```bash
   git restore --staged debug.log
   ```

3. **수정 되돌리기** — `--staged` 없이 쓰면 작업 폴더의 파일을 마지막 커밋 내용으로 덮어써요. 되돌린 변경은 다시 못 찾으니 diff 로 먼저 확인!

   ```bash
   git restore src/WeatherService.java
   ```

4. **로그 파일 지우기** — 이제 `working tree clean` 이면 끝.

   ```bash
   rm debug.log
   git status
   ```

<details><summary>단계별 힌트</summary>

- **debug.log 스테이징 취소하기**: `git status` 로 보면 debug.log 가 "Changes to be committed"에 있어요. `git restore --staged debug.log`
- **WeatherService.java 디버그 코드 되돌리기**: 직접 지워도 되지만 `git restore src/WeatherService.java` 한 줄이면 마지막 커밋 상태로 돌아가요.
- **debug.log 파일 지우기**: 커밋할 파일이 아니니 지워요. `rm debug.log`

</details>

### [Day 5] 릴리스 브랜치에 이모지 기능 합치기

`release-merge-conflict` · 인턴 · Git · 맑은 출근길

> release/1.4 에 박 대리의 feat/dust-emoji 를 merge 하고, 같은 줄을 고친 충돌을 정리해서 올린다.

**이름은 정확히:** `release/1.4`, `feat/dust-emoji`

**완료 조건 (게임이 판정하는 것)**

1. release/1.4 브랜치로 이동하기
2. feat/dust-emoji 합치기 (merge)
3. 충돌 정리하기 (기준은 30, 이모지는 살리기)
4. merge 커밋 만들기
5. release/1.4 push 하기

**풀이**

1. **브랜치 살펴보기** — release/1.4 는 이번 주 배포할 코드, feat/dust-emoji 는 박 대리가 만든 기능 브랜치예요.

   ```bash
   cd commute-app
   git branch
   git log --oneline feat/dust-emoji
   ```

2. **release 로 이동** — 여기엔 1일 차에 고친 "좋음 = 30 이하" 기준이 이미 들어가 있어요.

   ```bash
   git switch release/1.4
   cat src/DustGrade.java
   ```

3. **합치기** — 두 브랜치가 같은 줄을 서로 다르게 고쳐서 git이 자동으로 못 합쳐요. 이게 merge conflict.

   ```bash
   git merge feat/dust-emoji
   git status
   ```

4. **충돌 정리** — `<<<<<<<`, `=======`, `>>>>>>>` 사이를 읽고 둘의 의도를 모두 살려요: 기준은 release(30), 글자는 박 대리(이모지). 표시 줄은 전부 지우고 Ctrl+S.

   ```bash
   code src/DustGrade.java
   ```

   편집기에서 `~/commute-app/src/DustGrade.java` 를 고치고 Ctrl+S:

   ```diff
   - <<<<<<< release/1.4
   -         if (pm10 <= 30) return "좋음";
   -         if (pm10 <= 80) return "보통";
   -         if (pm10 <= 150) return "나쁨";
   -         return "매우 나쁨";
   - =======
   -         if (pm10 <= 80) return "좋음 😀";
   -         if (pm10 <= 80) return "보통 🙂";
   -         if (pm10 <= 150) return "나쁨 😷";
   -         return "매우 나쁨 😱";
   - >>>>>>> feat/dust-emoji
   - 
   +         if (pm10 <= 30) return "좋음 😀";
   +         if (pm10 <= 80) return "보통 🙂";
   +         if (pm10 <= 150) return "나쁨 😷";
   +         return "매우 나쁨 😱";
   +
   ```

5. **merge 커밋** — 충돌이 남아 있으면 커밋이 거절돼요. 이 커밋은 부모가 둘인 merge 커밋이 돼요.

   ```bash
   git add src/DustGrade.java
   git status
   git commit -m "merge: feat/dust-emoji into release/1.4"
   ```

6. **push** — 배포 담당(실장님)이 이 브랜치를 그대로 배포해요.

   ```bash
   git push origin release/1.4
   ```

<details><summary>단계별 힌트</summary>

- **release/1.4 브랜치로 이동하기**: `git branch` 로 목록을 보고 `git switch release/1.4`
- **feat/dust-emoji 합치기 (merge)**: `git merge feat/dust-emoji`. 충돌(CONFLICT)이 나도 정상이에요!
- **충돌 정리하기 (기준은 30, 이모지는 살리기)**: `code src/DustGrade.java`. `<<<<<<<` 부터 `>>>>>>>` 까지가 충돌 부분이에요. 위는 release(기준 30), 아래는 박 대리(이모지). 둘 다 살려서 `if (pm10 <= 30) return "좋음 😀";` … 처럼 만들고 표시 줄은 모두 지워요.
- **merge 커밋 만들기**: `git add src/DustGrade.java` 다음 `git commit -m "merge: feat/dust-emoji into release/1.4"`
- **release/1.4 push 하기**: `git push origin release/1.4`

</details>

### [Day 7] 핫픽스 브랜치에서 잘못된 커밋 되돌리기

`revert-test-server` · 인턴 · Git · 맑은 출근길

> hotfix/weather 에 섞여 들어간 "테스트 서버로 변경" 커밋만 git revert 로 되돌리고 push 한다.

**이름은 정확히:** `hotfix/weather`

**완료 조건 (게임이 판정하는 것)**

1. hotfix/weather 브랜치로 이동하기
2. 테스트 서버 커밋만 되돌리기
3. hotfix/weather push 하기

**풀이**

1. **브랜치 이동, 기록 보기** — 위에서 두 번째, "chore: 로컬 테스트 서버로 변경" 이 범인이에요. 그 뒤 커밋(버스 알림)은 지키면서 이것만 없애야 해요.

   ```bash
   cd commute-app
   git switch hotfix/weather
   git log --oneline
   ```

2. **되돌리기** — 해시(예: `git revert 1a2b3c4`) 대신 `HEAD~1`(지금보다 한 칸 전 커밋)로 가리켜도 돼요. `git revert` 는 그 커밋의 반대 변경을 새 커밋으로 만들어요. 이미 push 된 기록을 지우지 않으니 팀원과 충돌이 안 나요.

   ```bash
   git revert HEAD~1
   git log --oneline
   cat src/ApiConfig.java
   ```

3. **push** — 기록은 "잘못 → 되돌림" 순서로 남아요. 누가 왜 되돌렸는지 나중에도 알 수 있어요.

   ```bash
   git push origin hotfix/weather
   ```

<details><summary>단계별 힌트</summary>

- **hotfix/weather 브랜치로 이동하기**: `git switch hotfix/weather`
- **테스트 서버 커밋만 되돌리기**: `git log --oneline` 으로 "로컬 테스트 서버로 변경" 커밋의 해시(앞 7자리)를 찾아 `git revert <해시>`. 그 뒤 커밋(버스 알림)은 살아 있어야 해요.
- **hotfix/weather push 하기**: `git push origin hotfix/weather`

</details>

### 긴급 장애 (인턴부터)

제한 시간 안에 풀면 보상, 못 풀면 다른 사람이 수습하고 10일 뒤 다시 납니다. 장애 중 메시지·힌트는 시간을 깎지 않습니다.

### [긴급 · Day 4~ · 10:30 발생 · 240분 안에] 운영 DB 회원 테이블 삭제 사고

`db-delete-accident` · 인턴 · SQL · 맑은 출근길 · **SQL 콘솔에서 진행**

> 동료가 WHERE 없이 DELETE를 실행해 회원이 전부 사라졌다. 백업과 가입 기록으로 복구한다.

**완료 조건 (게임이 판정하는 것)**

1. 피해 확인 · 백업 테이블 찾기
2. 어젯밤 백업으로 회원 복구
3. 백업 이후 가입한 회원까지 복구

**풀이**

1. **피해 확인** — 회원이 0명이 됐다. 다행히 어젯밤 03시 백업 테이블 members_backup_1203 에 120명이 남아 있다.

   ```sql
   SELECT count(*) FROM members;
   SELECT count(*) FROM members_backup_1203;
   ```

2. **백업에서 되돌리기** — 백업 테이블의 컬럼 순서가 같으므로 SELECT * 로 그대로 넣을 수 있다. 실제 운영에선 트랜잭션(BEGIN … COMMIT)으로 감싸면 실수해도 ROLLBACK 할 수 있다.

   ```sql
   INSERT INTO members SELECT * FROM members_backup_1203;
   ```

3. **오늘 가입자 살리기** — 백업 뒤에 가입한 3명은 signup_log 에만 남아 있다. members 에 없는 사람만 골라 넣으면 중복 없이 123명이 된다. grade 는 기본값 BASIC 이 들어간다.

   ```sql
   INSERT INTO members (id, name, email, joined_at)
   SELECT member_id, name, email, signed_up_at FROM signup_log
   WHERE member_id NOT IN (SELECT id FROM members);
   SELECT count(*) FROM members;
   ```

<details><summary>단계별 힌트</summary>

- **피해 확인 · 백업 테이블 찾기**: 왼쪽 테이블 목록을 보세요. 이름에 backup이 들어간 테이블이 있어요. `SELECT count(*) FROM members_backup_1203;`
- **어젯밤 백업으로 회원 복구**: 백업 테이블은 members와 컬럼이 같아요. `INSERT INTO members SELECT * FROM members_backup_1203;`
- **백업 이후 가입한 회원까지 복구**: 백업은 어젯밤 것이라 오늘 아침 가입자가 없어요. signup_log에는 있어요. members에 없는 member_id만 골라 넣어 보세요 (NOT IN 또는 NOT EXISTS).

</details>

### [긴급 · Day 6~ · 14:00 발생 · 120분 안에] 배포 브랜치 빌드 실패

`broken-release` · 인턴 · Git · 맑은 출근길

> 충돌 표시가 남은 채로 release/1.5 에 커밋이 올라가 빌드가 깨졌다. 충돌을 정리해 다시 올린다.

**이름은 정확히:** `release/1.5`

**완료 조건 (게임이 판정하는 것)**

1. release/1.5 브랜치로 이동
2. 충돌 표시를 정리해 커밋
3. 고친 release/1.5 올리기

**풀이**

1. **깨진 브랜치로 이동** — 맨 위 커밋이 merge 커밋인데, 충돌을 풀지 않은 채로 커밋돼서 BusService.java 에 충돌 표시가 그대로 들어갔다. 컴파일러는 <<<<<<< 를 문법 오류로 본다.

   ```bash
   cd ~/commute-app
   git switch release/1.5
   git log --oneline
   ```

2. **충돌 정리** — HEAD 쪽은 원래 문구, feat/bus-notice 쪽은 새 문구다. 이번 배포는 새 알림 문구를 넣는 것이 목적이므로 아래쪽 메서드 하나만 남기고 표시 줄 3개를 지운다.

   ```bash
   cat src/BusService.java
   ```

   편집기에서 `~/commute-app/src/BusService.java` 를 고치고 Ctrl+S:

   ```diff
   - 
   - <<<<<<< HEAD
   -     public String notice(BusArrival a) {
   -         return a.minutes() + "분 후 도착";
   -     }
   - =======
   -     public String notice(BusArrival a) {
   -         return a.minutes() <= 1 ? "곧 도착해요! 🏃" : a.minutes() + "분 후 도착";
   -     }
   - >>>>>>> feat/bus-notice
   - 
   + 
   +     public String notice(BusArrival a) {
   +         return a.minutes() <= 1 ? "곧 도착해요! 🏃" : a.minutes() + "분 후 도착";
   +     }
   +
   ```

3. **커밋하고 올리기** — 이미 올라간 커밋을 고치는 게 아니라 고친 커밋을 하나 더 올린다. 다음부터는 충돌을 풀고 나서 `git status` 와 `git diff --staged` 로 표시가 남았는지 확인하고 커밋하자.

   ```bash
   git add src/BusService.java
   git commit -m "fix: release/1.5 충돌 표시 제거"
   git push origin release/1.5
   ```

<details><summary>단계별 힌트</summary>

- **release/1.5 브랜치로 이동**: 작업 중인 변경이 있으면 먼저 커밋해 두고 `git switch release/1.5`
- **충돌 표시를 정리해 커밋**: `code src/BusService.java` 로 열어 <<<<<<< ======= >>>>>>> 줄을 지우고, notice 메서드는 "곧 도착해요" 쪽 하나만 남겨요. 그다음 `git add` · `git commit`
- **고친 release/1.5 올리기**: `git push origin release/1.5`

</details>

### [긴급 · Day 9~ · 11:00 발생 · 90분 안에] API 키 유출

`secret-leak` · 인턴 · Git · 맑은 출근길

> 동료가 푸시 API 키가 든 설정 파일을 커밋해 올렸다. 저장소에서 빼고 다시는 안 올라가게 막는다.

**이름은 정확히:** `feat/push-alert`

**완료 조건 (게임이 판정하는 것)**

1. feat/push-alert 브랜치로 이동
2. 키 파일을 저장소에서 빼고 .gitignore 에 등록해 커밋
3. 정리한 브랜치 올리기

**풀이**

1. **무엇이 올라갔나** — "chore: 푸시 설정 추가" 커밋에 PUSH_API_KEY 가 그대로 들어 있다. 원격에 올라간 순간 저장소를 볼 수 있는 모두에게 키가 노출된 것이다.

   ```bash
   cd ~/commute-app
   git switch feat/push-alert
   git log --oneline
   cat config/push.env
   ```

2. **저장소에서 빼고 막기** — `--cached` 는 저장소(인덱스)에서만 빼고 내 PC의 파일은 남긴다 — 로컬 실행엔 키가 필요하니까. .gitignore 에 *.env 를 넣으면 앞으로 git add . 를 해도 설정 파일이 안 올라간다.

   ```bash
   git rm --cached config/push.env
   echo "*.env" >> .gitignore
   git add .gitignore
   ```

3. **커밋하고 올리기** — 중요: 지금 커밋으로 지워도 예전 커밋에는 키가 남아 있다. 그래서 키는 반드시 폐기하고 새로 발급해야 한다 (이번엔 보안팀이 처리). 키는 처음부터 환경 변수나 비밀 저장소에 두자.

   ```bash
   git commit -m "fix: 푸시 API 키 파일 저장소에서 제거"
   git push origin feat/push-alert
   ```

<details><summary>단계별 힌트</summary>

- **feat/push-alert 브랜치로 이동**: `git switch feat/push-alert` 후 `git log --oneline` 으로 어떤 커밋이 키를 올렸는지 봐요.
- **키 파일을 저장소에서 빼고 .gitignore 에 등록해 커밋**: `git rm --cached config/push.env` 로 저장소에서만 빼고, `.gitignore` 파일에 `*.env` 한 줄을 넣어 `git add .gitignore` 한 뒤 커밋해요. 파일은 `echo "*.env" >> .gitignore` 로 만들 수 있어요.
- **정리한 브랜치 올리기**: `git push origin feat/push-alert`

</details>

### [긴급 · Day 12~ · 15:00 발생 · 120분 안에] 회원 등급 일괄 변경 사고

`grade-update-accident` · 인턴 · SQL · 맑은 출근길 · **SQL 콘솔에서 진행**

> WHERE 없는 UPDATE로 모든 회원 등급이 EVENT가 됐다. 변경 이력으로 원래 등급을 되돌린다.

**완료 조건 (게임이 판정하는 것)**

1. 피해 확인 · 변경 이력 테이블 살펴보기
2. 사고 직전 등급으로 되돌리기
3. 등급별 회원 수 확인

**풀이**

1. **피해 확인** — 전원 EVENT 등급이다. grade_audit 에 15:02 jihoon 이 바꾼 줄이 회원 수만큼 있고, 그 전에 admin 이 VIP 로 올린 기록도 섞여 있다.

   ```sql
   SELECT grade, count(*) FROM members GROUP BY grade;
   SELECT * FROM grade_audit ORDER BY changed_at DESC LIMIT 5;
   ```

2. **이번 사고만 되돌리기** — UPDATE … FROM 으로 다른 테이블 값을 가져와 바꿀 수 있다. changed_by(또는 changed_at) 조건이 핵심 — 빼면 한 회원에 이력이 여러 줄이라 어떤 old_grade 가 들어갈지 모른다.

   ```sql
   UPDATE members m SET grade = a.old_grade
   FROM grade_audit a
   WHERE a.member_id = m.id AND a.changed_by = 'jihoon';
   ```

3. **확인** — EVENT 가 0명이고 VIP · BASIC 이 사고 전과 같으면 끝. 실제 운영에선 UPDATE 전에 같은 WHERE 로 SELECT 해 보고, BEGIN 으로 트랜잭션을 열어 두면 ROLLBACK 할 수 있다.

   ```sql
   SELECT grade, count(*) FROM members GROUP BY grade;
   ```

<details><summary>단계별 힌트</summary>

- **피해 확인 · 변경 이력 테이블 살펴보기**: `SELECT * FROM grade_audit ORDER BY changed_at DESC LIMIT 10;` 누가 언제 무엇을 바꿨는지 남아 있어요.
- **사고 직전 등급으로 되돌리기**: 이력에서 이번 사고(changed_by = 'jihoon') 줄만 골라 old_grade 로 되돌려요. `UPDATE members m SET grade = a.old_grade FROM grade_audit a WHERE a.member_id = m.id AND a.changed_by = 'jihoon';` 조건 없이 이력 전체로 되돌리면 예전 VIP 승급까지 취소될 수 있어요!
- **등급별 회원 수 확인**: `SELECT grade, count(*) FROM members GROUP BY grade;`

</details>

### 진급 심사: 인턴 → 주니어

**요건**

- 첫 업무 완료 (미세먼지 등급 버그)
- 근무 10일 이상
- 업무 기록실 별 3개 이상
- 상사 한 명 이상 호감도 60 이상
- 최근 연봉 평가 B 이상 (평가 전이면 통과)

### [진급 과제] 맑은 출근길 일 단위 미세먼지 리포트

`junior-daily-report` · 인턴 → 주니어 · SQL · 맑은 출근길 · **SQL 콘솔에서 진행**

> 제보 데이터를 날짜 · 역별로 묶어 리포트 테이블을 만들고, 공기가 가장 나빴던 날을 찾는다.

**이름은 정확히:** `daily_air_report`

**완료 조건 (게임이 판정하는 것)**

1. daily_air_report 테이블 만들기 (day, station, avg_pm10)
2. 날짜 · 역별 평균 pm10 (반올림 정수) 채우기
3. 공기가 가장 나빴던 날 찾기

**풀이**

1. **리포트 테이블 만들기** — 제보 시각에서 날짜만 떼어(::date) 역과 함께 묶고, 평균을 반올림해 정수로 저장한다. CREATE TABLE … AS 로 결과가 바로 테이블이 된다.

   ```sql
   CREATE TABLE daily_air_report AS
   SELECT reported_at::date AS day, station, round(avg(pm10))::int AS avg_pm10
   FROM commute_reports
   GROUP BY 1, 2;
   ```

2. **가장 나빴던 날** — 평균이 높은 순으로 정렬하면 맨 위가 가장 나빴던 날 · 역이다.

   ```sql
   SELECT * FROM daily_air_report ORDER BY avg_pm10 DESC LIMIT 5;
   ```

<details><summary>단계별 힌트</summary>

- **daily_air_report 테이블 만들기 (day, station, avg_pm10)**: `CREATE TABLE daily_air_report AS SELECT …` 로 조회 결과를 그대로 테이블로 만들 수 있어요.
- **날짜 · 역별 평균 pm10 (반올림 정수) 채우기**: `reported_at::date` 로 날짜만 뽑고, `GROUP BY` 날짜와 역, `round(avg(pm10))::int` 로 평균을 정수로.
- **공기가 가장 나빴던 날 찾기**: 리포트를 `ORDER BY avg_pm10 DESC` 로 정렬해서 맨 위를 보세요.

</details>

**면접 (좋은 답에 ✅, 게임에서는 보기 순서가 바뀔 수 있으니 문장으로 고르세요)**

1. 왜 브랜치를 나눠서 작업하나요?
   - ✅ main은 모두의 기준선이라, 작업은 브랜치에서 하고 리뷰를 거쳐 합치기 위해서요.
   - ✗ 그래야 커밋이 되니까요.
   - ✗ 실장님이 그렇게 하라고 하셔서요.
2. 지금 운영 DB에서 회원이 다 사라졌어. 첫 번째로 뭐 할 거야?
   - ✅ 몇 행이 사라졌는지 피해 범위부터 확인하고, 백업 시점을 찾겠습니다.
   - ✗ 누가 지웠는지 로그부터 찾겠습니다.
   - ✗ 일단 서버를 재시작하겠습니다.
3. UPDATE 를 실행하기 전에 습관처럼 하는 게 있나요?
   - ✅ 같은 WHERE 로 먼저 SELECT 해 보고, 트랜잭션으로 감싸요.
   - ✗ 실행하고 결과를 봐요.
   - ✗ UPDATE 는 안 써요.
4. 마감은 오늘인데 일은 절반 남았어. 어떻게 할 거야?
   - ✅ 남은 일을 우선순위로 나눠 오늘 끝낼 범위를 먼저 보고드리겠습니다.
   - ✗ 밤새서라도 다 하겠습니다.
   - ✗ 마감을 미뤄 달라고 하겠습니다.

## 주니어 단계

이 직급이 되면 업무 없는 아침마다 순서대로 하나씩 나옵니다.

### [주니어 1] 열심히 제보한 회원 VIP 승급

`vip-upgrade-reporters` · 주니어 · SQL · 맑은 출근길 · **SQL 콘솔에서 진행**

> 출근길 제보를 3번 이상 한 회원을 찾아 VIP로 올린다. 기존 VIP는 그대로.

**완료 조건 (게임이 판정하는 것)**

1. 제보 3번 이상 한 회원 찾기
2. 그 회원들을 VIP로 바꾸기 (다른 회원은 그대로)
3. VIP가 몇 명인지 확인하기

**풀이**

1. **대상 찾기** — WHERE 는 묶기 전에, HAVING 은 묶은 뒤(count 결과)에 거르는 조건이에요.

   ```sql
   SELECT member_id, count(*) AS reports FROM commute_reports GROUP BY member_id HAVING count(*) >= 3;
   ```

2. **승급** — 찾은 쿼리를 그대로 IN (…) 안에 넣어요. 몇 행이 바뀌는지 보고 이상하면 ROLLBACK.

   ```sql
   BEGIN;
   UPDATE members SET grade = 'VIP' WHERE id IN (SELECT member_id FROM commute_reports GROUP BY member_id HAVING count(*) >= 3);
   COMMIT;
   ```

3. **확인** — 기존 VIP 12명과 겹치는 사람도 있어서 단순 합보다 적게 나와요.

   ```sql
   SELECT count(*) FROM members WHERE grade = 'VIP';
   ```

<details><summary>단계별 힌트</summary>

- **제보 3번 이상 한 회원 찾기**: `commute_reports` 를 `GROUP BY member_id` 로 묶고 `HAVING count(*) >= 3` 으로 걸러요.
- **그 회원들을 VIP로 바꾸기 (다른 회원은 그대로)**: `UPDATE members SET grade = 'VIP' WHERE id IN (찾은 쿼리)`. WHERE 없이 실행하면 전원 VIP가 돼요!
- **VIP가 몇 명인지 확인하기**: `SELECT count(*) FROM members WHERE grade = 'VIP'`

</details>

### [주니어 2] 회원가입 로그 중복 정리

`signup-dedupe` · 주니어 · SQL · Dativus 회원 · **SQL 콘솔에서 진행**

> 가입 버튼 두 번 클릭 버그로 생긴 signup_log 중복 행을 한 줄씩만 남기고, 다시 안 생기게 막는다.

**완료 조건 (게임이 판정하는 것)**

1. 중복된 회원 찾기
2. 회원당 한 줄만 남기기
3. 같은 회원이 두 번 못 들어오게 막기

**풀이**

1. **중복 찾기** — 15명이 두 줄씩 들어가 있어요.

   ```sql
   SELECT member_id, count(*) FROM signup_log GROUP BY member_id HAVING count(*) > 1;
   ```

2. **한 줄만 남기고 지우기** — 같은 회원끼리 짝지어서 "뒤에 있는 행"만 지워요. 지운 뒤 개수가 회원 수와 같은지 보고 COMMIT.

   ```sql
   BEGIN;
   DELETE FROM signup_log a USING signup_log b WHERE a.member_id = b.member_id AND a.ctid > b.ctid;
   SELECT count(*) FROM signup_log;
   COMMIT;
   ```

3. **재발 방지** — 데이터를 고쳐도 원인이 남아 있으면 또 생겨요. UNIQUE 제약이 있으면 DB가 두 번째 INSERT를 거절해요.

   ```sql
   ALTER TABLE signup_log ADD CONSTRAINT signup_log_member_unique UNIQUE (member_id);
   ```

<details><summary>단계별 힌트</summary>

- **중복된 회원 찾기**: `SELECT member_id, count(*) FROM signup_log GROUP BY member_id HAVING count(*) > 1`
- **회원당 한 줄만 남기기**: 같은 회원의 두 행 중 하나만 지워요. `DELETE FROM signup_log a USING signup_log b WHERE a.member_id = b.member_id AND a.ctid > b.ctid;` (ctid는 행의 물리 위치)
- **같은 회원이 두 번 못 들어오게 막기**: `ALTER TABLE signup_log ADD CONSTRAINT signup_log_member_unique UNIQUE (member_id);`

</details>

### [주니어 3] 역별 미세먼지 조회가 느리다

`report-station-index` · 주니어 · SQL · 맑은 출근길 · **SQL 콘솔에서 진행**

> EXPLAIN 으로 느린 쿼리가 표 전체를 훑는지 보고, station 컬럼에 인덱스를 만든다.

**완료 조건 (게임이 판정하는 것)**

1. EXPLAIN 으로 실행 계획 보기
2. station 컬럼에 인덱스 만들기

**풀이**

1. **실행 계획 보기** — Seq Scan on commute_reports — 300행이면 괜찮지만, 실제 서비스엔 수백만 행이라 매번 전부 훑으면 느려요.

   ```sql
   EXPLAIN SELECT * FROM commute_reports WHERE station = '강남';
   ```

2. **인덱스 만들기** — 책 뒤의 색인처럼, station 값으로 바로 찾아갈 수 있는 목록을 만들어요. 대신 INSERT할 때 조금 느려지고 공간을 써요.

   ```sql
   CREATE INDEX idx_reports_station ON commute_reports (station);
   ```

<details><summary>단계별 힌트</summary>

- **EXPLAIN 으로 실행 계획 보기**: `EXPLAIN SELECT * FROM commute_reports WHERE station = '강남';` — "Seq Scan" 이면 표를 처음부터 끝까지 훑는다는 뜻.
- **station 컬럼에 인덱스 만들기**: `CREATE INDEX idx_reports_station ON commute_reports (station);`

</details>

### [주니어 4] 버스 도착 정보 간헐적 실패 원인 찾기

`api-timeout-logs` · 주니어 · Linux · 맑은 출근길

> 서버 로그에서 에러만 골라 원인을 찾고, 타임아웃 설정을 늘려 서버를 다시 띄운다.

**이름은 정확히:** `~/errors.txt`

**완료 조건 (게임이 판정하는 것)**

1. 로그에서 ERROR 줄만 골라 ~/errors.txt 로 저장
2. 버스 API 타임아웃을 5초로 늘리기
3. 서버 재시작해서 새 설정 적용

**풀이**

1. **로그 훑어보기** — 로그는 140줄인데 ERROR 는 13줄뿐이다. grep 으로 필요한 줄만 골라내고 `>` 로 파일에 저장해 두면 보고할 때도 그대로 쓸 수 있다.

   ```bash
   tail -n 5 /var/log/commute-api/app.log
   grep -c ERROR /var/log/commute-api/app.log
   grep ERROR /var/log/commute-api/app.log > ~/errors.txt
   ```

2. **원인과 설정** — 에러가 전부 "timeout after 3000ms" 이고, WARN 에는 2초대 후반 응답이 많다. 버스 API가 느린 시간대에 3초 제한을 넘긴 것. 타임아웃을 5초로 늘린다.

   ```bash
   cat ~/errors.txt
   cat /srv/commute-api/application.properties
   ```

   편집기에서 `/srv/commute-api/application.properties` 를 고치고 Ctrl+S:

   ```diff
   - bus.api.timeout-ms=3000
   + bus.api.timeout-ms=5000
   ```

3. **다시 띄우기** — 서버 프로그램은 켜질 때 설정을 읽으므로, 파일만 고치면 아무것도 안 바뀐다. 재시작하고 status 로 active 인지 확인한다.

   ```bash
   systemctl restart commute-api
   systemctl status commute-api
   ```

<details><summary>단계별 힌트</summary>

- **로그에서 ERROR 줄만 골라 ~/errors.txt 로 저장**: `grep ERROR /var/log/commute-api/app.log > ~/errors.txt` — `>` 는 화면 대신 파일로 보내요.
- **버스 API 타임아웃을 5초로 늘리기**: 에러는 전부 "timeout after 3000ms". `code /srv/commute-api/application.properties` 에서 `bus.api.timeout-ms=5000` 으로 바꾸고 저장해요.
- **서버 재시작해서 새 설정 적용**: 설정 파일은 서버가 켜질 때만 읽어요. `systemctl restart commute-api` 후 `systemctl status commute-api`

</details>

### [주니어 5] 버스 도착 시간이 몇 시간째 그대로다

`cache-ttl-stale` · 주니어 · Redis · 캐시 · 맑은 출근길

> 어제 배포 뒤 버스 도착 캐시에 TTL 이 빠져 같은 "3분 후 도착" 이 계속 보인다. 남은 캐시 키에 만료를 걸고, 이름이 바뀐 정류장 캐시를 지우고, 코드에 TTL 을 되돌린다.

**완료 조건 (게임이 판정하는 것)**

1. bus:arrival:* 캐시 키가 모두 60초 안에 만료되게 하기
2. 이름이 바뀐 정류장 캐시(station:name:2204) 무효화
3. cache.py 에 TTL 을 되돌려 test_cache.py 통과

**풀이**

1. **무엇이 남아 있나** — 101 은 -1(만료 없음), 103 처럼 옛 버전이 쓴 키만 TTL 이 있다. 어제 배포가 TTL 을 빼먹었다.

   ```bash
   redis-cli --scan --pattern "bus:arrival:*"
   redis-cli TTL bus:arrival:101
   redis-cli TTL bus:arrival:103
   ```

2. **남은 키에 만료 걸기** — KEYS * 대신 SCAN 으로 찾고 30초 만료를 건다. 30초 뒤엔 앱이 API 에서 새 도착 정보를 가져온다.

   ```bash
   redis-cli --scan --pattern "bus:arrival:*" | xargs -I{} redis-cli EXPIRE {} 30
   ```

3. **이름이 바뀐 정류장** — 원본(DB)이 바뀌었으니 캐시를 지운다(무효화). 다음 조회가 DB 에서 "강남역" 을 가져와 다시 캐시에 넣는다.

   ```bash
   cat ~/commute-cache/notice.txt
   redis-cli GET station:name:2204
   redis-cli DEL station:name:2204
   ```

4. **코드에 TTL 되돌리기** — r.set 에 ex=ARRIVAL_TTL 을 넣는다. 캐시 키는 만료가 기본이어야 한다.

   ```bash
   cd ~/commute-cache
   cat cache.py
   ```

   편집기에서 `~/commute-cache/cache.py` 를 고치고 Ctrl+S:

   ```diff
   -     r.set(f'bus:arrival:{station_id}', json.dumps(arrivals, ensure_ascii=False))
   +     r.set(f'bus:arrival:{station_id}', json.dumps(arrivals, ensure_ascii=False), ex=ARRIVAL_TTL)
   ```

5. **테스트** — 테스트가 TTL 이 30초인지 확인한다. FLUSHALL 했으면 같은 Redis 의 로그인 세션(session:*)까지 지웠을 것이다.

   ```bash
   python3 test_cache.py
   ```

<details><summary>단계별 힌트</summary>

- **bus:arrival:* 캐시 키가 모두 60초 안에 만료되게 하기**: `redis-cli --scan --pattern "bus:arrival:*"` 로 키를 보고 `redis-cli TTL 키` 로 확인해요(-1 은 만료 없음). 하나씩 `EXPIRE 키 30` 해도 되고, `redis-cli --scan --pattern "bus:arrival:*" | xargs -I{} redis-cli EXPIRE {} 30` 으로 한 번에 해도 돼요. 지워도(DEL) 다음 조회에서 새로 채워져요.
- **이름이 바뀐 정류장 캐시(station:name:2204) 무효화**: `cat ~/commute-cache/notice.txt` 로 바뀐 이름을 보고, `redis-cli DEL station:name:2204` 로 지워요. 다음 조회가 DB 에서 새 이름을 가져와요.
- **cache.py 에 TTL 을 되돌려 test_cache.py 통과**: `code ~/commute-cache/cache.py` 의 `r.set(...)` 끝에 `ex=ARRIVAL_TTL` 을 넣어요. 그다음 `cd ~/commute-cache` → `python3 test_cache.py`.

</details>

### [주니어 6] 대화 화면이 한 사람만 느리다

`mongo-chat-index` · 주니어 · MongoDB · 인덱스 · Engram

> Engram 대화 원문(MongoDB)에서 메시지가 많은 사용자의 "최근 20개" 조회가 1초가 넘는다. explain 으로 원인을 보고, 정렬까지 해 주는 복합 인덱스를 만들고, 필요 없어진 인덱스를 지운다.

**완료 조건 (게임이 판정하는 것)**

1. 최근 메시지 조회에 맞는 복합 인덱스 만들기
2. 새 인덱스와 겹치는 옛 인덱스 지우기

**풀이**

1. **느린 쿼리 보기** — LIMIT ← SORT ← FETCH ← IXSCAN(userId_1). userId 로 1200개를 다 읽어 메모리에서 정렬한 뒤 20개만 쓴다.

   ```bash
   cat ~/engram-chat/slow-query.log
   mongosh engram --eval 'db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats").queryPlanner.winningPlan'
   mongosh engram --eval 'db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats").executionStats'
   ```

2. **ESR 순서로 복합 인덱스** — SORT 단계가 사라지고 totalDocsExamined 가 20 으로 줄었다. 인덱스가 이미 userId 안에서 sentAt 순서로 정렬돼 있다.

   ```bash
   mongosh engram --eval 'db.messages.createIndex({ userId: 1, sentAt: -1 })'
   mongosh engram --eval 'db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats").executionStats'
   ```

3. **겹치는 인덱스 정리** — userId_1 은 새 인덱스의 앞부분과 같아서, 메시지를 쓸 때 갱신 비용만 든다.

   ```bash
   mongosh engram --eval 'db.messages.getIndexes()'
   mongosh engram --eval 'db.messages.dropIndex("userId_1")'
   ```

<details><summary>단계별 힌트</summary>

- **최근 메시지 조회에 맞는 복합 인덱스 만들기**: `db.messages.find({ userId: 42 }).sort({ sentAt: -1 }).limit(20).explain("executionStats")` 를 보면 SORT 단계와 totalDocsExamined 1200 이 보여요. 같다 조건 먼저, 정렬 필드 다음(ESR): `db.messages.createIndex({ userId: 1, sentAt: -1 })`.
- **새 인덱스와 겹치는 옛 인덱스 지우기**: `db.messages.getIndexes()` 를 보면 userId_1 이 남아 있어요. { userId: 1, sentAt: -1 } 의 앞부분이라 userId 만 찾는 쿼리도 새 인덱스를 써요. `db.messages.dropIndex("userId_1")`.

</details>

### [주니어 7] 제휴몰 주문 파일을 그대로 넣으면 안 된다

`orders-quality-check` · 주니어 · DuckDB · 데이터 품질 · Dativus

> 제휴몰이 보낸 하루치 주문 CSV 를 레이크에 넣기 전에 검사한다. 중복 · 음수 금액 · 회원 없음 · 모르는 상태를 DuckDB 로 세어 보고서를 만들고, 통과한 줄만 깨끗한 파일로 낸다.

**이름은 정확히:** `~/dq/report.csv`, `~/dq/orders_0307_clean.csv`

**완료 조건 (게임이 판정하는 것)**

1. 규칙 4개의 위반 줄 수를 ~/dq/report.csv 로 (rule, bad_rows)
2. 통과한 줄만 ~/dq/orders_0307_clean.csv 로 (같은 주문은 한 번)

**풀이**

1. **파일 훑어보기** — 줄 수와 서로 다른 order_id 수가 다르다: 중복이 있다. SUMMARIZE 로 열마다 최솟값 · NULL 비율을 보면 음수 금액과 빈 user_id 가 보인다.

   ```bash
   cd ~/dq
   cat rules.md
   duckdb -c "SELECT count(*) AS rows, count(DISTINCT order_id) AS ids FROM 'orders_0307.csv'"
   duckdb -c "SUMMARIZE SELECT * FROM 'orders_0307.csv'"
   ```

2. **규칙별로 세기** — 규칙 하나가 SELECT 하나. 0 인 규칙도 한 줄로 남겨야 "검사했는데 문제없음" 과 "검사 안 함" 이 구분된다.

   ```bash
   duckdb -c "COPY (SELECT 'duplicate_id' AS rule, count(*) - count(DISTINCT order_id) AS bad_rows FROM 'orders_0307.csv' UNION ALL SELECT 'negative_amount', count(*) FROM 'orders_0307.csv' WHERE amount <= 0 UNION ALL SELECT 'missing_user', count(*) FROM 'orders_0307.csv' WHERE user_id IS NULL UNION ALL SELECT 'unknown_status', count(*) FROM 'orders_0307.csv' WHERE status NOT IN ('paid', 'refunded', 'cancelled')) TO 'report.csv'"
   cat report.csv
   ```

3. **통과한 줄만** — 걸러진 줄은 버리지 않고 보고서와 함께 제휴몰에 돌려보낸다. 원본 파일은 그대로 둔다.

   ```bash
   duckdb -c "COPY (SELECT DISTINCT * FROM 'orders_0307.csv' WHERE amount > 0 AND user_id IS NOT NULL AND status IN ('paid', 'refunded', 'cancelled') ORDER BY order_id) TO 'orders_0307_clean.csv'"
   duckdb -c "SELECT count(*) FROM 'orders_0307_clean.csv'"
   ```

<details><summary>단계별 힌트</summary>

- **규칙 4개의 위반 줄 수를 ~/dq/report.csv 로 (rule, bad_rows)**: `cd ~/dq` → `cat rules.md`. 규칙마다 `SELECT 'negative_amount' AS rule, count(*) AS bad_rows FROM 'orders_0307.csv' WHERE amount <= 0` 같은 줄을 만들고 UNION ALL 로 붙여 `COPY (…) TO 'report.csv'` 해요. 중복은 `count(*) - count(DISTINCT order_id)`.
- **통과한 줄만 ~/dq/orders_0307_clean.csv 로 (같은 주문은 한 번)**: `COPY (SELECT DISTINCT * FROM 'orders_0307.csv' WHERE amount > 0 AND user_id IS NOT NULL AND status IN ('paid', 'refunded', 'cancelled')) TO 'orders_0307_clean.csv'`. DISTINCT 가 똑같은 줄 두 개를 하나로 만들어요.

</details>

### 긴급 장애 (주니어부터)

제한 시간 안에 풀면 보상, 못 풀면 다른 사람이 수습하고 10일 뒤 다시 납니다. 장애 중 메시지·힌트는 시간을 깎지 않습니다.

### [긴급 · Day 1~ · 10:15 발생 · 90분 안에] API 서버 다운 (디스크 가득 참)

`server-disk-full` · 주니어 · Linux · 맑은 출근길

> 정리 안 된 옛 로그가 로그 디스크를 꽉 채워 서버가 죽었다. 공간을 비우고 서버를 다시 띄운다.

**완료 조건 (게임이 판정하는 것)**

1. 옛 로그를 지워 로그 디스크 80% 아래로 (지금 쓰는 app.log 는 남기기)
2. 서버 다시 띄우기

**풀이**

1. **무엇이 죽었나** — Reason 에 "No space left on device". df 를 보면 /var/log 가 97% — 로그를 더 쓸 수 없어 서버가 멈췄다.

   ```bash
   systemctl status commute-api
   df -h
   ```

2. **범인 찾기** — app.log.1 ~ app.log.7 은 지난주 로그를 날짜별로 돌려 놓은(rotate) 파일이다. 디버그 덤프까지 들어 있어 하나에 수백 MB. 지금 쓰는 app.log 는 남겨야 한다.

   ```bash
   du -sh /var/log/commute-api
   ls -lh /var/log/commute-api
   ```

3. **비우고 다시 띄우기** — `*` 는 "아무 글자"라서 app.log.1 ~ 7 만 지워진다 (app.log 는 점 뒤가 없으니 안 걸림). 공간이 생기면 재시작. 재발 방지는 logrotate 로 오래된 로그를 자동 삭제 · 압축하는 것.

   ```bash
   rm /var/log/commute-api/app.log.*
   df -h
   systemctl restart commute-api
   systemctl status commute-api
   ```

<details><summary>단계별 힌트</summary>

- **옛 로그를 지워 로그 디스크 80% 아래로 (지금 쓰는 app.log 는 남기기)**: `df -h` 로 꽉 찬 곳을 보고, `ls -lh /var/log/commute-api` 로 큰 파일을 찾아요. `rm /var/log/commute-api/app.log.*` 처럼 패턴으로 한 번에 지울 수 있어요.
- **서버 다시 띄우기**: `systemctl restart commute-api` → `systemctl status commute-api` 로 active 확인

</details>

### 진급 심사: 주니어 → 미들

**요건**

- 주니어 업무 모두 완료
- 긴급 장애 2건 이상 해결
- 교과서 10장 이상 익힘
- 마도진 실장 호감도 60 이상
- 연봉 평가 1회 이상 · 최근 B 이상
- 근무 40일 이상

### [진급 과제] 출근길 지연 장애 대응 · 회고

`slow-commute-postmortem` · 주니어 → 미들 · Linux · SQL · Git · 맑은 출근길

> 느린 쿼리를 로그에서 찾고, 인덱스로 고친 뒤, 장애 회고 문서를 써서 올린다.

**이름은 정확히:** `~/slow.txt`, `docs/postmortem-1204.md`

**완료 조건 (게임이 판정하는 것)**

1. 느린 쿼리 로그만 골라 ~/slow.txt 로 저장
2. 그 쿼리를 EXPLAIN 으로 확인
3. member_id 인덱스 만들기
4. 회고 문서를 docs 브랜치에 커밋해 올리기

**풀이**

1. **증상 모으기** — 느린 줄은 전부 같은 쿼리다: commute_reports 를 member_id 로 거르는 "내 제보" 조회. 4초 안팎이 걸린다.

   ```bash
   grep -c "slow query" /var/log/commute-api/access-1204.log
   grep "slow query" /var/log/commute-api/access-1204.log > ~/slow.txt
   head -n 3 ~/slow.txt
   ```

2. **원인 확인과 조치** — 처음엔 Seq Scan(표 전체 훑기), 인덱스를 만든 뒤엔 Index Scan 으로 바뀐다.

   ```sql
   EXPLAIN SELECT * FROM commute_reports WHERE member_id = 42 ORDER BY reported_at DESC LIMIT 20;
   CREATE INDEX idx_reports_member ON commute_reports (member_id);
   EXPLAIN SELECT * FROM commute_reports WHERE member_id = 42 ORDER BY reported_at DESC LIMIT 20;
   ```

3. **회고 문서** — 회고는 "누가 잘못했나"가 아니라 "무엇이 빠져 있었고 어떻게 막을까"를 쓴다. 사실(시각 · 수치) → 원인 → 조치 → 재발 방지 순서.

   ```bash
   cd ~/commute-app
   git switch main
   git switch -c docs/postmortem-1204
   mkdir -p docs
   cp ~/templates/postmortem.md docs/postmortem-1204.md
   ```

   편집기에서 `~/commute-app/docs/postmortem-1204.md` 를 고치고 Ctrl+S:

   ```diff
   - # 장애 회고: 출근길 "내 제보" 화면 지연 (2026-12-04)
   - 
   - ## 요약
   - (무슨 일이 있었나)
   - 
   - ## 원인
   - (왜 일어났나)
   - 
   - ## 조치
   - (무엇을 했나)
   - 
   - ## 재발 방지
   - (다시 안 일어나게 무엇을 하나)
   - 
   + # 장애 회고: 출근길 "내 제보" 화면 지연 (2026-12-04)
   + 
   + ## 요약
   + 08시 출근 시간대에 "내 제보" 화면이 4초 넘게 걸렸다.
   + 
   + ## 원인
   + commute_reports 를 member_id 로 거르는 쿼리에 인덱스가 없어 매번 표 전체를 훑었다 (EXPLAIN: Seq Scan).
   + 
   + ## 조치
   + commute_reports(member_id) 에 인덱스를 만들어 Index Scan 으로 바꿨다.
   + 
   + ## 재발 방지
   + 새 쿼리를 배포할 때 EXPLAIN 을 리뷰 체크리스트에 넣고, slow query 로그 알림을 3초로 건다.
   +
   ```

4. **올리기** — 회고도 코드처럼 브랜치 → 커밋 → push → 리뷰. 커밋 종류는 문서라서 docs: 다.

   ```bash
   git add docs/postmortem-1204.md
   git commit -m "docs: 출근길 지연 장애 회고"
   git push origin docs/postmortem-1204
   ```

<details><summary>단계별 힌트</summary>

- **느린 쿼리 로그만 골라 ~/slow.txt 로 저장**: `grep "slow query" /var/log/commute-api/access-1204.log > ~/slow.txt` — 띄어쓰기가 있는 글자는 따옴표로 감싸요.
- **그 쿼리를 EXPLAIN 으로 확인**: DB 클라이언트에서 `EXPLAIN SELECT * FROM commute_reports WHERE member_id = 42 ORDER BY reported_at DESC LIMIT 20;` — Seq Scan 이 보이나요?
- **member_id 인덱스 만들기**: `CREATE INDEX idx_reports_member ON commute_reports (member_id);`
- **회고 문서를 docs 브랜치에 커밋해 올리기**: 브랜치 이름은 자유, 문서 경로는 `docs/postmortem-1204.md` 그대로. 예) `git switch -c docs/postmortem-1204` → `mkdir -p docs` → `cp ~/templates/postmortem.md docs/postmortem-1204.md` → `code` 로 네 칸(요약 · 원인 · 조치 · 재발 방지)을 채우고(member_id, 인덱스 언급) → `git add` · `git commit -m "docs: …"` · `git push origin docs/postmortem-1204`

</details>

**면접 (좋은 답에 ✅, 게임에서는 보기 순서가 바뀔 수 있으니 문장으로 고르세요)**

1. 새벽 3시에 서버가 죽었다는 알림이 왔어. 너 혼자야. 순서대로 말해 봐.
   - ✅ 서비스 상태와 로그로 원인부터 보고, 급한 불을 끈 뒤 확인하고, 아침에 회고를 쓰겠습니다.
   - ✗ 일단 재시작부터 계속 해 보겠습니다.
   - ✗ 아침에 실장님께 보고드리겠습니다.
2. 장애 회고를 쓸 때 가장 중요하게 생각하는 건 뭔가요?
   - ✅ 누구 탓인지가 아니라, 무엇이 빠져 있었고 어떻게 막을지를 쓰는 거요.
   - ✗ 실수한 사람을 정확히 적는 거요.
   - ✗ 최대한 짧게 쓰는 거요.
3. 쿼리가 느려. 인덱스부터 막 만들면 되지?
   - ✅ EXPLAIN 으로 어디서 느린지 먼저 보고, 자주 거르는 컬럼에만 만들겠습니다. 쓰기는 느려지니까요.
   - ✗ 네, 모든 컬럼에 만들겠습니다.
   - ✗ 서버를 더 좋은 걸로 바꾸면 됩니다.
4. 새로 온 인턴이 main 에 직접 push 하려다 막혔대요. 어떻게 도와줄래요?
   - ✅ 브랜치를 만들어 PR 로 올리는 걸 같이 해 보고, 왜 그런 규칙인지 설명해 줄게요.
   - ✗ 위키 보라고 할게요.
   - ✗ 대신 push 해 줄게요.

## 미들 단계

이 직급이 되면 업무 없는 아침마다 순서대로 하나씩 나옵니다.

### [미들 1] 새벽 집계 배치가 죽었다 (Python)

`daily-stats-batch-crash` · 미들 · Python · Git · 맑은 출근길

> 파이썬 배치가 빈 값 하나 때문에 멈췄다. 트레이스백을 읽고 고쳐서, 집계 파일을 만들고 수정을 올린다.

**이름은 정확히:** `batch/daily-stats`

**완료 조건 (게임이 판정하는 것)**

1. 배치를 고쳐 batch/out/stats-1204.json 만들기
2. 고친 코드를 fix: 커밋으로 브랜치에 올리기

**풀이**

1. **재현하기** — ValueError: invalid literal for int() with base 10: '' — 트레이스백은 아래에서부터 읽는다. 맨 아래가 에러 종류, 바로 위가 내 코드의 줄 번호(int(row['delay_min'])).

   ```bash
   cd ~/commute-app
   git switch batch/daily-stats
   cd batch
   python3 daily_stats.py
   ```

2. **원인 확인** — 줄 끝이 쉼표로 끝나는 제보 = 지연 시간이 빈 칸. 박 대리 테스트 데이터엔 이런 줄이 없었다. 빈 값은 제보 수엔 세고, 평균 계산에서만 뺀다 (0으로 넣으면 평균이 거짓말을 한다).

   ```bash
   grep -n ",$" data/reports-1204.csv
   ```

   편집기에서 `~/commute-app/batch/daily_stats.py` 를 고치고 Ctrl+S:

   ```diff
   - def summarize(rows):
   -     stats = defaultdict(lambda: {'reports': 0, 'delay_sum': 0})
   -     for row in rows:
   -         s = stats[row['station']]
   -         s['reports'] += 1
   -         s['delay_sum'] += int(row['delay_min'])
   -     return {
   -         name: {'reports': s['reports'], 'avg_delay': round(s['delay_sum'] / s['reports'], 1)}
   -         for name, s in sorted(stats.items())
   -     }
   - 
   + def summarize(rows):
   +     stats = defaultdict(lambda: {'reports': 0, 'delay_sum': 0, 'delays': 0})
   +     for row in rows:
   +         s = stats[row['station']]
   +         s['reports'] += 1
   +         # 지연 시간 없이 "지연 중" 만 누른 제보는 빈 칸으로 온다: 개수엔 넣고 평균에선 뺀다.
   +         delay = row['delay_min'].strip()
   +         if not delay:
   +             continue
   +         s['delay_sum'] += int(delay)
   +         s['delays'] += 1
   +     return {
   +         name: {
   +             'reports': s['reports'],
   +             'avg_delay': round(s['delay_sum'] / s['delays'], 1) if s['delays'] else None,
   +         }
   +         for name, s in sorted(stats.items())
   +     }
   +
   ```

3. **다시 돌리기** — 역 4곳의 제보 수와 평균 지연이 나온다. out/ 은 .gitignore 에 있어서 커밋되지 않는다.

   ```bash
   python3 daily_stats.py
   cat out/stats-1204.json
   ```

4. **올리기** — 남의 브랜치에 바로 덮어쓰지 않고 내 브랜치로 올려 PR 을 연다.

   ```bash
   git switch -c fix/daily-stats-blank-delay
   git add daily_stats.py
   git commit -m "fix: 지연 시간 없는 제보에서 집계 배치가 죽는 문제"
   git push origin fix/daily-stats-blank-delay
   ```

<details><summary>단계별 힌트</summary>

- **배치를 고쳐 batch/out/stats-1204.json 만들기**: `git switch batch/daily-stats` → `cd batch` → `python3 daily_stats.py`. 트레이스백 맨 아래 줄이 진짜 에러예요. 빈 delay_min 은 제보 수엔 넣고 평균에선 빼요.
- **고친 코드를 fix: 커밋으로 브랜치에 올리기**: 새 브랜치 이름은 자유예요. 예) `git switch -c fix/daily-stats-blank-delay` → `git add daily_stats.py` → `git commit -m "fix: …"` → `git push origin fix/daily-stats-blank-delay`

</details>

### [미들 2] 릴리스에 버그 수정 하나만 옮기기

`cherry-pick-hotfix` · 미들 · Git · 맑은 출근길

> 덜 된 기능과 같은 브랜치에 있는 버그 수정 커밋 하나만 git cherry-pick 으로 release/2.1 에 옮기고 push 한다.

**이름은 정확히:** `release/2.1`, `feat/weather-retry`

**완료 조건 (게임이 판정하는 것)**

1. release/2.1 브랜치로 이동하기
2. 버그 수정 커밋만 옮겨 오기 (날씨 재시도는 빼고)
3. release/2.1 push 하기

**풀이**

1. **수정 커밋 찾기** — 위에서 두 번째 "fix: 버스 API 응답 없을 때 화면 멈춤 수정" 이 옮길 커밋이에요. 위아래는 덜 된 날씨 재시도.

   ```bash
   cd commute-app
   git log --oneline feat/weather-retry
   ```

2. **릴리스로 옮기기** — 해시(예: `git cherry-pick 1a2b3c4`) 대신 `feat/weather-retry~1`(그 브랜치 끝에서 한 칸 전)로 가리켜도 돼요. 변경만 복사한 새 커밋이 생겨요.

   ```bash
   git switch release/2.1
   git cherry-pick feat/weather-retry~1
   git log --oneline
   ```

3. **push** — WeatherService 에 RetryPolicy 가 없으면 성공. 릴리스엔 다 된 것만 나가요.

   ```bash
   cat src/WeatherService.java
   git push origin release/2.1
   ```

<details><summary>단계별 힌트</summary>

- **release/2.1 브랜치로 이동하기**: `git log --oneline feat/weather-retry` 로 수정 커밋을 먼저 찾아 두고, `git switch release/2.1`
- **버그 수정 커밋만 옮겨 오기 (날씨 재시도는 빼고)**: "fix: 버스 API 응답 없을 때…" 커밋의 해시로 `git cherry-pick <해시>`. merge 하면 덜 된 날씨 재시도까지 딸려 와요. 이미 merge 했다면 push 전이니 `git reset --hard HEAD~1` 로 merge 전으로 돌린 뒤 다시.
- **release/2.1 push 하기**: `git push origin release/2.1`

</details>

### [미들 3] 느린 API 순위 리포트 만들기 (Python)

`slow-endpoint-report` · 미들 · Python · Linux · 맑은 출근길

> 반쯤 만든 파이썬 도구의 빈 함수를 채워 테스트를 통과시키고, 오늘 로그로 느린 API 순위를 뽑는다.

**이름은 정확히:** `~/slow-endpoints.csv`

**완료 조건 (게임이 판정하는 것)**

1. parse_line 을 채워 test_slow_report.py 통과시키기
2. 오늘 로그로 리포트를 뽑아 ~/slow-endpoints.csv 로 저장

**풀이**

1. **먼저 테스트부터** — NotImplementedError 로 실패한다. 테스트가 "무엇을 만들어야 하는지"를 알려 준다: 요청 줄이면 (경로, ms), 아니면 None. 정규식의 괄호 그룹으로 메서드 · 경로 · 시간을 뽑고, 경로는 ? 앞까지만.

   ```bash
   cd ~/tools/slow_report
   cat test_slow_report.py
   python3 test_slow_report.py
   ```

   편집기에서 `~/tools/slow_report/slow_report.py` 를 고치고 Ctrl+S:

   ```diff
   -     # TODO: 여기를 채우세요
   -     raise NotImplementedError('parse_line 을 아직 안 만들었어요')
   - 
   +     m = re.search(r'(GET|POST|PUT|DELETE) (\S+) \d{3} \((\d+)ms\)', line)
   +     if m is None:
   +         return None
   +     path = m.group(2).split('?')[0]
   +     return path, int(m.group(3))
   +
   ```

2. **테스트 통과 확인** — "OK" 가 나오면 parse_line 이 약속대로 동작한다. 테스트를 고쳐서 통과시키는 건 반칙.

   ```bash
   python3 test_slow_report.py
   ```

3. **리포트 뽑기** — 맨 위가 가장 느린 API — /api/bus/arrivals (외부 버스 API 호출). 파이썬이 print 한 것도 셸의 `>` 로 파일에 저장할 수 있다.

   ```bash
   python3 slow_report.py /var/log/commute-api/access-1205.log > ~/slow-endpoints.csv
   cat ~/slow-endpoints.csv
   ```

<details><summary>단계별 힌트</summary>

- **parse_line 을 채워 test_slow_report.py 통과시키기**: `cd ~/tools/slow_report` → `code slow_report.py` 로 TODO 를 채우고 `python3 test_slow_report.py`. `re.search(r'(GET|POST) (\S+) \d{3} \((\d+)ms\)', line)` 처럼 괄호로 필요한 부분만 뽑아요. 테스트 파일은 고치면 안 돼요.
- **오늘 로그로 리포트를 뽑아 ~/slow-endpoints.csv 로 저장**: `python3 slow_report.py /var/log/commute-api/access-1205.log > ~/slow-endpoints.csv` — print 한 내용이 그대로 파일로 가요.

</details>

### [미들 4] 탈퇴 회원의 제보 정리

`orphan-reports-join` · 미들 · SQL · 맑은 출근길 · **SQL 콘솔에서 진행**

> LEFT JOIN 으로 members 에 없는 회원의 제보를 찾아 지우고, JOIN 으로 회원 등급별 · 역별 제보 수를 뽑는다.

**완료 조건 (게임이 판정하는 것)**

1. 주인 없는(탈퇴 회원) 제보 찾기
2. 그 제보만 지우기 (다른 제보는 그대로)
3. 회원 등급별 · 역별 제보 수 뽑기

**풀이**

1. **짝 없는 제보 찾기** — LEFT JOIN 은 짝이 없으면 members 쪽 칸을 NULL 로 채워요. 9001~9004번 회원의 제보 18건이 나와요.

   ```sql
   SELECT r.id, r.member_id, r.station FROM commute_reports r LEFT JOIN members m ON m.id = r.member_id WHERE m.id IS NULL;
   ```

2. **지우기** — 지운 행 수가 18 인지 보고 COMMIT. 다르면 ROLLBACK.

   ```sql
   BEGIN;
   DELETE FROM commute_reports r WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.id = r.member_id);
   COMMIT;
   ```

3. **등급별 · 역별 제보 수** — 이번엔 짝이 있는 행만 필요하니 그냥 JOIN. 회원 등급은 members 에만 있어서 이어 붙여야 등급으로 묶을 수 있어요.

   ```sql
   SELECT m.grade, r.station, count(*) AS reports FROM commute_reports r JOIN members m ON m.id = r.member_id GROUP BY m.grade, r.station ORDER BY m.grade, reports DESC;
   ```

<details><summary>단계별 힌트</summary>

- **주인 없는(탈퇴 회원) 제보 찾기**: `commute_reports r LEFT JOIN members m ON m.id = r.member_id` 하고 `WHERE m.id IS NULL` 이면 짝 없는 제보만 남아요.
- **그 제보만 지우기 (다른 제보는 그대로)**: `DELETE FROM commute_reports WHERE member_id NOT IN (SELECT id FROM members)` 또는 `… WHERE NOT EXISTS (…)`. `BEGIN;` 안에서 지운 행 수부터 확인해요.
- **회원 등급별 · 역별 제보 수 뽑기**: `JOIN members m ON m.id = r.member_id` 로 등급을 붙이고 `GROUP BY m.grade, r.station`

</details>

### [미들 5] Groq 가 죽었다 — 챗봇에 Ollama 폴백 (Python)

`chatbot-llm-fallback` · 미들 · Python · Dativus

> 외부 LLM(Groq)이 멈추자 사내 챗봇도 같이 죽었다. 실패하면 사내 Ollama 로 넘어가도록 고치고, 실제로 답이 나오는지 확인한다.

**완료 조건 (게임이 판정하는 것)**

1. answer() 에 폴백을 넣어 test_llm.py 통과시키기
2. 챗봇에 실제로 물어봐서 Ollama 로 답이 나오는지 확인

**풀이**

1. **죽는 걸 먼저 보기** — ProviderError: groq: 503 Service Unavailable — 외부 API 하나가 멈췄는데 챗봇 전체가 에러로 죽는다.

   ```bash
   cd ~/dativus-chatbot
   cat status/groq.txt
   python3 ask.py "오늘 출근길 어때?"
   ```

2. **폴백 넣기** — Groq 를 try 로 감싸고, ProviderError 가 나면 사내 Ollama 를 부른다. 둘 다 안 되면 에러 대신 BUSY 안내를 돌려준다. except 는 넓게(Exception) 말고 예상한 에러만 잡는다.

   ```bash
   cat test_llm.py
   ```

   편집기에서 `~/dativus-chatbot/llm.py` 를 고치고 Ctrl+S:

   ```diff
   - def answer(question):
   -     """(답변, 쓴 제공자) 를 돌려준다. 제공자는 'groq' · 'ollama' · 'none' 중 하나."""
   -     # TODO: Groq 가 실패하면(ProviderError) 사내 Ollama 로 다시 물어본다.
   -     #       둘 다 실패하면 (BUSY, 'none') 을 돌려준다. 챗봇이 에러로 죽으면 안 된다.
   -     return groq_chat(question), 'groq'
   - 
   + def answer(question):
   +     """(답변, 쓴 제공자) 를 돌려준다. 제공자는 'groq' · 'ollama' · 'none' 중 하나."""
   +     try:
   +         return groq_chat(question), 'groq'
   +     except ProviderError:
   +         pass  # Groq 가 죽었다: 사내 서버로 넘어간다 (폴백)
   +     try:
   +         return ollama_chat(question), 'ollama'
   +     except ProviderError:
   +         return BUSY, 'none'
   +
   ```

3. **테스트로 확인** — "OK — 테스트 3개 통과": 살아 있을 때 · Groq 만 죽었을 때 · 둘 다 죽었을 때 모두 약속대로 동작한다.

   ```bash
   python3 test_llm.py
   ```

4. **실제로 물어보기** — [provider=ollama] — Groq 가 살아나기 전에도 챗봇은 답한다. 조금 느려도 멈추는 것보단 낫다.

   ```bash
   python3 ask.py "오늘 출근길 어때?"
   cat logs/answers.log
   ```

<details><summary>단계별 힌트</summary>

- **answer() 에 폴백을 넣어 test_llm.py 통과시키기**: `cd ~/dativus-chatbot` → `code llm.py`. `try:` 로 Groq 를 부르고 `except ProviderError:` 에서 `ollama_chat` 을 불러요. 둘 다 실패하면 `(BUSY, 'none')`. 그다음 `python3 test_llm.py`. 테스트와 providers.py 는 고치면 안 돼요.
- **챗봇에 실제로 물어봐서 Ollama 로 답이 나오는지 확인**: `python3 ask.py "오늘 출근길 어때?"` — 아직 Groq 는 죽어 있으니(`cat status/groq.txt`) `[provider=ollama]` 가 나오면 성공이에요.

</details>

### [미들 6] 월요일마다 Redis 가 멈춘다

`walk-weekly-ranking` · 미들 · Redis · 자료구조 · 맑은 출근길

> 걸어서 출근 챌린지의 주간 랭킹을 앱이 KEYS 로 모아 직접 정렬하다 Redis 가 멈췄다. 날짜별 Sorted Set 을 ZUNIONSTORE 로 합쳐 주간 랭킹을 만들고, 수명을 정하고, 상위 3명을 뽑는다.

**이름은 정확히:** `walk:week:2026-W10`, `~/walk-top3.txt`

**완료 조건 (게임이 판정하는 것)**

1. 날짜별 랭킹 5개를 합쳐 walk:week:2026-W10 만들기
2. 주간 랭킹 키에 수명(만료) 정하기
3. 상위 3명을 ~/walk-top3.txt 로 저장

**풀이**

1. **날짜별 랭킹 보기** — 날짜마다 Sorted Set 이 이미 있다. 앱이 이걸 하나하나 읽어 더할 필요가 없다.

   ```bash
   cat ~/walk-ranking.md
   redis-cli --scan --pattern "walk:*"
   redis-cli ZREVRANGE walk:day:2026-03-02 0 2 WITHSCORES
   redis-cli ZCARD walk:day:2026-03-02
   ```

2. **주간 랭킹 = 날짜별 랭킹의 합** — Redis 안에서 한 번에 합친다. 하루라도 빠진 사람은 있는 날만 더해진다. 30일 뒤 저절로 지워진다.

   ```bash
   redis-cli ZUNIONSTORE walk:week:2026-W10 5 walk:day:2026-03-02 walk:day:2026-03-03 walk:day:2026-03-04 walk:day:2026-03-05 walk:day:2026-03-06
   redis-cli EXPIRE walk:week:2026-W10 2592000
   ```

3. **상위 3명** — user:8 은 날짜별로는 1등이 아닌 날이 많지만, 주 후반에 많이 걸어 주간으로는 상위다.

   ```bash
   redis-cli ZREVRANGE walk:week:2026-W10 0 2 WITHSCORES > ~/walk-top3.txt
   cat ~/walk-top3.txt
   ```

<details><summary>단계별 힌트</summary>

- **날짜별 랭킹 5개를 합쳐 walk:week:2026-W10 만들기**: `cat ~/walk-ranking.md` → `redis-cli ZUNIONSTORE walk:week:2026-W10 5 walk:day:2026-03-02 walk:day:2026-03-03 walk:day:2026-03-04 walk:day:2026-03-05 walk:day:2026-03-06`. 같은 사람의 점수는 더해져요(AGGREGATE SUM).
- **주간 랭킹 키에 수명(만료) 정하기**: 다음 주가 되면 필요 없는 키예요. `redis-cli EXPIRE walk:week:2026-W10 2592000` (30일)처럼 만료를 걸어요.
- **상위 3명을 ~/walk-top3.txt 로 저장**: `redis-cli ZREVRANGE walk:week:2026-W10 0 2 WITHSCORES > ~/walk-top3.txt` 후 `cat ~/walk-top3.txt`. ZREVRANGE 는 점수 높은 순이에요.

</details>

### [미들 7] 새 회원 앱에서 회원 200명이 안 보인다

`member-schema-migration` · 미들 · MongoDB · 데이터 이관 · Dativus

> Dativus 회원 문서(MongoDB)가 세 가지 모양으로 섞여 있어, v2 만 읽는 새 앱에서 옛 회원이 사라졌다. 백업부터 하고, 옛 모양을 모두 v2 로 옮긴다. 전화번호가 tel 로 저장된 문서도 빠뜨리지 않는다.

**완료 조건 (게임이 판정하는 것)**

1. 이관 전에 members 를 members_backup… 컬렉션으로 통째로 백업
2. 모든 문서를 schemaVersion 2 모양으로 (전화번호 빠짐없이)

**풀이**

1. **모양 세기** — v2 100개, 옛 모양 200개. 그중 20개는 전화번호가 phone 이 아니라 tel 에 있다. 이대로 한 번에 옮기면 그 20명의 전화번호가 빠진다.

   ```bash
   cat ~/members-v2.md
   mongosh dativus --eval 'db.members.countDocuments({ schemaVersion: 2 })'
   mongosh dativus --eval 'db.members.countDocuments({ schemaVersion: { $exists: false } })'
   mongosh dativus --eval 'db.members.countDocuments({ tel: { $exists: true } })'
   mongosh dativus --eval 'db.members.findOne({ tel: { $exists: true } })'
   ```

2. **백업** — $out 으로 컬렉션 전체를 복사한다. 이관이 틀리면 여기서 되돌린다.

   ```bash
   mongosh dativus --eval 'db.members.aggregate([{ $out: "members_backup_0306" }])'
   mongosh dativus --eval 'db.members_backup_0306.countDocuments()'
   ```

3. **이관** — 오타 모양(tel)을 먼저 맞추고, 옛 모양 전체를 v2 로. 남은 옛 문서 0, 전화번호 없는 문서 0 을 확인한다.

   ```bash
   mongosh dativus --eval 'db.members.updateMany({ tel: { $exists: true } }, { $rename: { tel: "phone" } })'
   mongosh dativus --eval 'db.members.updateMany({ schemaVersion: { $exists: false } }, { $rename: { name: "profile.name", phone: "contact.phone" }, $set: { schemaVersion: 2 } })'
   mongosh dativus --eval 'db.members.countDocuments({ schemaVersion: { $ne: 2 } })'
   mongosh dativus --eval 'db.members.countDocuments({ "contact.phone": { $exists: false } })'
   ```

<details><summary>단계별 힌트</summary>

- **이관 전에 members 를 members_backup… 컬렉션으로 통째로 백업**: `db.members.aggregate([{ $out: "members_backup_0306" }])` 는 결과(여기선 전체)를 새 컬렉션에 써요. `db.members_backup_0306.countDocuments()` 로 300개인지 확인해요.
- **모든 문서를 schemaVersion 2 모양으로 (전화번호 빠짐없이)**: 먼저 모양을 세요: `db.members.countDocuments({ schemaVersion: { $exists: false } })`, `db.members.countDocuments({ tel: { $exists: true } })`. tel 을 phone 으로 맞춘 뒤(`$rename: { tel: "phone" }`), 옛 문서 전체를 `{ $rename: { name: "profile.name", phone: "contact.phone" }, $set: { schemaVersion: 2 } }` 로 옮겨요.

</details>

### [미들 8] 태스크 여덟 개 중 하나만 41분

`batch-skew-salting` · 미들 · DuckDB · 배치 · 데이터 쏠림 · Dativus

> 매일 밤 사용자별 이벤트 집계 배치에서 태스크 하나만 오래 걸린다. 한 사용자에게 이벤트가 몰린 데이터 쏠림(skew)이다. 몰린 키를 찾고, 소금(salt)을 쳐 태스크를 고르게 나누고, 두 단계 집계로 같은 답을 낸다.

**이름은 정확히:** `~/skew/hot.csv`, `~/skew/salted-sizes.csv`, `~/skew/user_daily.csv`

**완료 조건 (게임이 판정하는 것)**

1. 이벤트가 몰린 사용자 상위 5명을 ~/skew/hot.csv 로
2. 몰린 사용자에게 소금을 쳐 태스크 8개 크기를 고르게 (~/skew/salted-sizes.csv)
3. 두 단계 집계로 ~/skew/user_daily.csv (dt, user_id, events)

**풀이**

1. **태스크가 왜 쏠렸나** — 태스크 하나에 이벤트의 40% 넘게 몰렸다. 사용자 7 하나가 전체의 3분의 1이다. 같은 키는 같은 태스크로 가니, 태스크를 늘려도 이 한 태스크는 줄지 않는다.

   ```bash
   cd ~/skew
   cat job.md
   duckdb -c "SELECT hash(user_id) % 8 AS part, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY part ORDER BY part"
   duckdb -c "COPY (SELECT user_id, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY user_id ORDER BY n DESC LIMIT 5) TO 'hot.csv'"
   cat hot.csv
   ```

2. **소금 치기** — 몰린 키만 8조각으로 흩는다. 나머지 사용자는 그대로라 다른 태스크는 거의 안 바뀐다.

   ```bash
   duckdb -c "COPY (SELECT CASE WHEN user_id = 7 THEN event_id % 8 ELSE hash(user_id) % 8 END AS part, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY part ORDER BY part) TO 'salted-sizes.csv'"
   cat salted-sizes.csv
   ```

3. **두 단계 집계** — 조각별로 먼저 세고, 조각을 지운 채 다시 더한다. 소금은 일을 나누는 데만 쓰이고 답은 바꾸지 않는다.

   ```bash
   duckdb -c "COPY (SELECT dt, user_id, sum(n) AS events FROM (SELECT dt, user_id, event_id % 8 AS salt, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY ALL) GROUP BY dt, user_id ORDER BY dt, user_id) TO 'user_daily.csv'"
   duckdb -c "SELECT * FROM 'user_daily.csv' WHERE user_id = 7"
   ```

<details><summary>단계별 힌트</summary>

- **이벤트가 몰린 사용자 상위 5명을 ~/skew/hot.csv 로**: `cd ~/skew` → `cat job.md`. `COPY (SELECT user_id, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY user_id ORDER BY n DESC LIMIT 5) TO 'hot.csv'`
- **몰린 사용자에게 소금을 쳐 태스크 8개 크기를 고르게 (~/skew/salted-sizes.csv)**: 먼저 지금 크기를 봐요: `SELECT hash(user_id) % 8 AS part, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY part ORDER BY part`. 몰린 사용자(7)만 `event_id % 8` 로 나눠요: `CASE WHEN user_id = 7 THEN event_id % 8 ELSE hash(user_id) % 8 END AS part`. 결과를 part, n 으로 COPY 해요.
- **두 단계 집계로 ~/skew/user_daily.csv (dt, user_id, events)**: 안쪽에서 (dt, user_id, event_id % 8) 별로 count(*) 하고, 바깥에서 (dt, user_id) 별로 sum 해요. `SELECT dt, user_id, sum(n) AS events FROM (SELECT dt, user_id, event_id % 8 AS salt, count(*) AS n FROM read_csv('/srv/lake/events/*/*.csv', hive_partitioning = true) GROUP BY ALL) GROUP BY dt, user_id`

</details>

### [미들 9] 이틀 치 매출이 두 배로 보인다

`mart-backfill-idempotent` · 미들 · DuckDB · 백필 · 멱등성 · Dativus

> 실패한 날을 다시 돌린 백필이 마트 파일 끝에 덧붙이는 바람에 이틀 매출이 두 번 들어갔다. 겹친 날짜를 찾고, 날짜마다 파일 하나를 덮어쓰는 방식으로 다섯 날을 다시 만든다. 몇 번을 다시 돌려도 결과가 같아야 한다(멱등).

**이름은 정확히:** `~/mart/dup-days.txt`, `~/mart/daily_sales/`

**완료 조건 (게임이 판정하는 것)**

1. 두 번 들어간 날짜를 ~/mart/dup-days.txt 에
2. 다섯 날을 daily_sales/dt=…/part-0.csv 로 다시 만들기

**풀이**

1. **어디가 두 번 들어갔나** — 03-04 · 03-05 만 줄 수가 두 배다. 실패한 이틀을 다시 돌렸는데, 덧붙이기(append)라 예전 결과가 지워지지 않았다.

   ```bash
   cd ~/mart
   cat README.md
   duckdb -c "SELECT dt, count(*) AS rows, sum(revenue) AS revenue FROM 'daily_sales.csv' GROUP BY dt ORDER BY dt"
   duckdb -csv -c "SELECT DISTINCT dt FROM 'daily_sales.csv' GROUP BY dt, category HAVING count(*) > 1 ORDER BY dt" > dup-days.txt
   cat dup-days.txt
   ```

2. **날짜마다 덮어쓰는 파일로 백필** — 날짜 하나 = 파일 하나. 다시 돌리면 그 파일만 통째로 바뀐다. 실패한 날만 다시 돌려도, 다섯 날 전부 다시 돌려도 결과는 같다.

   ```bash
   mkdir -p daily_sales/dt=2026-03-02 daily_sales/dt=2026-03-03 daily_sales/dt=2026-03-04 daily_sales/dt=2026-03-05 daily_sales/dt=2026-03-06
   duckdb -c "COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-02' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-02/part-0.csv'"
   duckdb -c "COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-03' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-03/part-0.csv'"
   duckdb -c "COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-04' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-04/part-0.csv'"
   duckdb -c "COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-05' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-05/part-0.csv'"
   duckdb -c "COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-06' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-06/part-0.csv'"
   ```

3. **확인 (한 번 더 돌려 봐도 같다)** — 03-04 를 한 번 더 돌려도 합계가 그대로다. 이게 멱등이다. 예전 daily_sales.csv 는 대시보드가 새 폴더를 읽게 바꾼 뒤 지운다.

   ```bash
   duckdb -c "COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-04' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-04/part-0.csv'"
   duckdb -c "SELECT dt, sum(revenue) AS revenue FROM read_csv('daily_sales/*/*.csv', hive_partitioning = true) GROUP BY dt ORDER BY dt"
   ```

<details><summary>단계별 힌트</summary>

- **두 번 들어간 날짜를 ~/mart/dup-days.txt 에**: `cd ~/mart` → `cat README.md`. 같은 (dt, category) 가 두 줄 이상인 날짜: `duckdb -csv -c "SELECT DISTINCT dt FROM 'daily_sales.csv' GROUP BY dt, category HAVING count(*) > 1 ORDER BY dt" > dup-days.txt`
- **다섯 날을 daily_sales/dt=…/part-0.csv 로 다시 만들기**: 폴더 먼저: `mkdir -p daily_sales/dt=2026-03-02 daily_sales/dt=2026-03-03 …`. 날짜마다 `COPY (SELECT category, count(*) AS orders, sum(amount) AS revenue FROM '/srv/lake/orders.csv' WHERE status = 'paid' AND CAST(ordered_at AS DATE) = DATE '2026-03-02' GROUP BY category ORDER BY category) TO 'daily_sales/dt=2026-03-02/part-0.csv'`. 같은 명령을 다시 돌려도 파일이 덮어써져 결과가 같아요.

</details>

### 긴급 장애 (미들부터)

제한 시간 안에 풀면 보상, 못 풀면 다른 사람이 수습하고 10일 뒤 다시 납니다. 장애 중 메시지·힌트는 시간을 깎지 않습니다.

### [긴급 · Day 1~ · 09:40 발생 · 150분 안에] 로그인 공격 — 비밀번호 대입 · SQL 인젝션

`login-brute-force` · 미들 · Python · Linux · 보안 · 맑은 출근길

> 밤새 로그인 API에 비밀번호 대입 공격이 들어왔고, 한 번은 뚫렸다. 공격 IP를 찾아 막고, 뚫린 구멍을 막는다.

**이름은 정확히:** `~/attackers.txt`

**완료 조건 (게임이 판정하는 것)**

1. 로그인 실패가 20번 이상인 IP 만 ~/attackers.txt 에 한 줄씩
2. 공격 IP 를 차단 설정에 넣고 서버 재시작
3. 로그인 SQL 인젝션 구멍을 막아 fix 브랜치로 올리기

**풀이**

1. **무슨 일인지 보기** — 실패가 수백 줄. 시각을 보면 새벽 2시~6시에 몰려 있다. 사람은 이렇게 못 친다 — 자동화된 비밀번호 대입(브루트 포스).

   ```bash
   wc -l /var/log/commute-api/auth.log
   grep -c "login failed" /var/log/commute-api/auth.log
   tail -n 5 /var/log/commute-api/auth.log
   ```

2. **IP 별로 세기 (Python)** — Counter 로 IP 별 실패 횟수를 세고 20번 이상만 뽑는다. 정상 회원은 많아야 2번 틀린다. grep 만으로는 "IP 별로 세기"가 어렵다 — 이럴 때 파이썬 한 줄이 빠르다.

   ```bash
   python3 -c "import re, collections; c = collections.Counter(re.search(r'ip=(\S+)', l).group(1) for l in open('/var/log/commute-api/auth.log') if 'login failed' in l); [print(ip) for ip, n in c.most_common() if n >= 20]" > ~/attackers.txt
   cat ~/attackers.txt
   ```

3. **차단하고 다시 띄우기** — 설정 파일에 공격 IP 3개를 적는다. 설정은 켜질 때 읽으니 재시작이 필요하다.

   ```bash
   cat /srv/commute-api/application.properties
   ```

   편집기에서 `/srv/commute-api/application.properties` 를 고치고 Ctrl+S:

   ```diff
   - security.blocked-ips=
   - 
   + security.blocked-ips=203.0.113.7,198.51.100.23,203.0.113.99
   +
   ```

4. **뚫린 곳 찾기** — user=admin'-- 로 로그인 성공. 아이디 칸의 ' 가 SQL 문자열을 닫고, -- 가 뒤의 비밀번호 조건을 주석으로 지웠다. 사용자 입력을 SQL 글자에 이어 붙이면 입력이 곧 SQL 이 된다. ? 자리표시자로 값만 넘기면 입력은 끝까지 그냥 글자다.

   ```bash
   systemctl restart commute-api
   grep "login ok" /var/log/commute-api/auth.log | grep 203.0.113
   cd ~/commute-app
   git switch feat/member-login
   git switch -c fix/login-sql-injection
   grep -n "username" src/AuthService.java
   ```

   편집기에서 `~/commute-app/src/AuthService.java` 를 고치고 Ctrl+S:

   ```diff
   -         String sql = "SELECT * FROM members WHERE username = '" + username + "' AND password_hash = '" + hash(password) + "'";
   -         return jdbc.queryForObject(sql, memberMapper);
   +         // 사용자가 보낸 값은 SQL 글자에 이어 붙이지 않고 ? 자리에 값으로만 넘긴다.
   +         String sql = "SELECT * FROM members WHERE username = ? AND password_hash = ?";
   +         return jdbc.queryForObject(sql, memberMapper, username, hash(password));
   ```

5. **올리기** — IP 차단은 급한 불 끄기일 뿐 — 공격자는 IP 를 바꾼다. 진짜 조치는 구멍을 막는 코드다. 회고에는 로그인 실패 횟수 제한(rate limit)과 관리자 비밀번호 교체도 적는다.

   ```bash
   git add src/AuthService.java
   git commit -m "fix: 로그인 쿼리 SQL 인젝션 차단 (자리표시자 사용)"
   git push origin fix/login-sql-injection
   ```

<details><summary>단계별 힌트</summary>

- **로그인 실패가 20번 이상인 IP 만 ~/attackers.txt 에 한 줄씩**: 실패 줄을 IP 별로 세야 해요. 파이썬 `collections.Counter` 가 딱이에요. `python3 -c "…" > ~/attackers.txt` 또는 `code ~/count_ips.py` 로 짧은 스크립트를 써요. 정상 회원은 몇 번 틀릴 뿐이에요.
- **공격 IP 를 차단 설정에 넣고 서버 재시작**: `code /srv/commute-api/application.properties` 에서 `security.blocked-ips=` 뒤에 쉼표로 이어 적고 저장 → `systemctl restart commute-api`. 정상 회원 IP 는 넣으면 안 돼요.
- **로그인 SQL 인젝션 구멍을 막아 fix 브랜치로 올리기**: `grep "login ok" /var/log/commute-api/auth.log | grep 203.0.113` 으로 뚫린 줄을 봐요. 코드는 `feat/member-login` 브랜치의 `src/AuthService.java`. 글자를 이어 붙이지 말고 `username = ?` 자리표시자 + `queryForObject(sql, memberMapper, username, …)` 로.

</details>

### [긴급 · Day 30~ · 09:20 발생 · 90분 안에] 아무도 로그인이 안 된다

`redis-oom-sessions` · 미들 · Redis · 메모리 · 장애 대응 · Dativus 회원

> 공용 Redis 가 maxmemory 에 닿았고 정책이 noeviction 이라, 새 로그인 세션을 쓰는 순간 OOM 오류가 난다. 메모리를 차지한 범인 키를 찾아 지우되 다른 사람의 세션은 지키고, 가득 차도 쓰기를 거절하지 않는 정책으로 바꾼다.

**완료 조건 (게임이 판정하는 것)**

1. 메모리를 차지한 키를 지우기 (로그인 세션은 하나도 잃지 않게)
2. 가득 차도 쓰기를 거절하지 않는 maxmemory-policy 로 바꾸기

**풀이**

1. **무엇이 메모리를 먹었나** — 한 달에 한 번 손으로 돌린 내보내기 작업이 큰 키 8개를 만료 없이 남겼다. 이것만으로 메모리의 절반 가까이다.

   ```bash
   cat ~/redis-oom.md
   redis-cli INFO memory
   redis-cli CONFIG GET maxmemory-policy
   redis-cli --scan --pattern "tmp:*"
   redis-cli MEMORY USAGE tmp:export:2026-02:1
   redis-cli TTL tmp:export:2026-02:1
   ```

2. **범인 키만 지우기** — FLUSHALL 이었다면 로그인 세션까지 지워 전원 로그아웃이었다. 지울 키만 패턴으로 골랐다.

   ```bash
   redis-cli --scan --pattern "tmp:export:*" | xargs redis-cli DEL
   redis-cli INFO memory
   ```

3. **정책 바꾸기** — noeviction 은 가득 차면 쓰기를 거절한다. volatile-lru 는 TTL 있는 키 중 오래 안 쓴 것부터 버린다. 캐시 전용 Redis 라면 allkeys-lru 가 보통이다.

   ```bash
   redis-cli CONFIG SET maxmemory-policy volatile-lru
   redis-cli SET session:check ok EX 60
   ```

<details><summary>단계별 힌트</summary>

- **메모리를 차지한 키를 지우기 (로그인 세션은 하나도 잃지 않게)**: `redis-cli INFO memory` 로 used_memory 와 maxmemory 를 봐요. `redis-cli --scan` 으로 키 종류를 보고 `redis-cli MEMORY USAGE 키` 로 크기를 재요. 만료 없는 tmp:export:* 가 범인이면 `redis-cli --scan --pattern "tmp:export:*" | xargs redis-cli DEL`.
- **가득 차도 쓰기를 거절하지 않는 maxmemory-policy 로 바꾸기**: `redis-cli CONFIG GET maxmemory-policy` 가 noeviction 이면 가득 찼을 때 쓰기를 거절해요. 세션과 캐시가 모두 TTL 이 있으니 `redis-cli CONFIG SET maxmemory-policy volatile-lru` (TTL 있는 키 중 오래 안 쓴 것부터 버림).

</details>

### 진급 심사: 미들 → 시니어

**요건**

- 미들 업무 모두 완료
- 긴급 장애 4건 이상 해결
- 데이터 플랫폼 업무 4개 이상 완료
- 교과서 18장 이상 익힘
- 두 상사 모두 호감도 60 이상
- 연봉 평가 2회 이상 · 최근 B 이상
- 캡스톤 대회 1회 이상 참가
- 근무 90일 이상

### [진급 과제] 챗봇 헬스체크 · 온콜 런북

`chatbot-oncall-runbook` · 미들 · Python · 장애 대응 · Dativus

> 다음 장애는 내가 없을 때 온다. 챗봇이 기대는 것들을 한 번에 보는 헬스체크를 만들고, 누가 와도 따라 할 수 있는 런북을 쓴다.

**이름은 정확히:** `~/dativus-chatbot/RUNBOOK.md`

**완료 조건 (게임이 판정하는 것)**

1. healthcheck.py 를 완성해 out/health.json 만들기
2. 런북 RUNBOOK.md 작성 (확인 방법 · 담당자 연락처)

**풀이**

1. **헬스체크 채우기** — 상태 파일을 읽어 up / down 으로 바꾼다. 파일이 없는 것도 "죽었다" 로 본다 — 모르는 건 살아 있다고 가정하지 않는다.

   ```bash
   cd ~/dativus-chatbot
   ls status
   cat status/vectordb.txt
   ```

   편집기에서 `~/dativus-chatbot/healthcheck.py` 를 고치고 Ctrl+S:

   ```diff
   - def status_of(name):
   -     """status/<name>.txt 를 읽어 'up' 또는 'down' 을 돌려준다. 파일이 없으면 'down'."""
   -     # TODO
   -     raise NotImplementedError('status_of 를 채워 주세요')
   - 
   + def status_of(name):
   +     """status/<name>.txt 를 읽어 'up' 또는 'down' 을 돌려준다. 파일이 없으면 'down'."""
   +     path = os.path.join(HERE, 'status', name + '.txt')
   +     try:
   +         with open(path, encoding='utf-8') as f:
   +             return 'up' if f.read().strip() == 'up' else 'down'
   +     except FileNotFoundError:
   +         return 'down'
   +
   ```

2. **돌려 보기** — vectordb 가 down. 종료 코드 1 은 실패가 아니라 "사람이 봐야 한다" 는 신호다 (알림 시스템이 이걸 본다).

   ```bash
   python3 healthcheck.py
   cat out/health.json
   ```

3. **런북 쓰기** — 증상 → 확인 → 조치 → 연락처. 새벽 3시에 처음 보는 사람도 따라 할 수 있게, 명령어와 담당자 이름을 그대로 적는다. 담당자는 사내 주소록에서 찾는다.

   ```bash
   cp ~/templates/runbook-chatbot.md RUNBOOK.md
   ```

   편집기에서 `~/dativus-chatbot/RUNBOOK.md` 를 고치고 Ctrl+S:

   ```diff
   - # 온콜 런북: Dativus 사내 챗봇
   - 
   - ## 증상
   - (사용자는 무엇을 보게 되나)
   - 
   - ## 확인
   - (무엇으로 어디가 죽었는지 보나)
   - 
   - ## 조치
   - (순서대로 무엇을 하나)
   - 
   - ## 연락처
   - (누구에게 연락하나: 부서 · 이름)
   - 
   + # 온콜 런북: Dativus 사내 챗봇
   + 
   + ## 증상
   + 챗봇이 "지금은 답변이 어려워요" 만 말하거나, 답이 평소보다 느리다.
   + 
   + ## 확인
   + `python3 healthcheck.py` 로 groq · ollama · vectordb 상태를 본다. out/health.json 에 남는다.
   + 
   + ## 조치
   + 1. groq 만 down: 자동으로 ollama 폴백 중. 답변 기록(logs/answers.log)에 provider=ollama 가 찍히는지 본다.
   + 2. ollama 도 down: 사내 GPU 서버를 인프라팀에 확인 요청.
   + 3. vectordb down: 문서 검색이 안 된다. 데이터팀 DBA 에게 연락.
   + 
   + ## 연락처
   + - 인프라팀 오태식 책임: GPU 서버 · Ollama
   + - 데이터팀 윤성호 책임: 벡터 DB
   + - 개발본부 마도진 실장: 30분 넘게 복구가 안 되면 보고
   +
   ```

<details><summary>단계별 힌트</summary>

- **healthcheck.py 를 완성해 out/health.json 만들기**: `cd ~/dativus-chatbot` → `code healthcheck.py`. `status_of` 는 `status/<이름>.txt` 를 열어 `up` 이면 `'up'`, 아니면 `'down'`. 파일이 없으면(`FileNotFoundError`) `'down'`. 그다음 `python3 healthcheck.py`.
- **런북 RUNBOOK.md 작성 (확인 방법 · 담당자 연락처)**: `cp ~/templates/runbook-chatbot.md RUNBOOK.md` → `code RUNBOOK.md`. 확인 칸엔 healthcheck 사용법을, 연락처 칸엔 사내 주소록에서 찾은 GPU 서버 담당(인프라팀)과 벡터 DB 담당(데이터팀 DBA)을 적어요.

</details>

**면접 (좋은 답에 ✅, 게임에서는 보기 순서가 바뀔 수 있으니 문장으로 고르세요)**

1. 챗봇이 Groq 하나에만 기대고 있었어. 설계 리뷰에서 그런 코드를 보면 뭐라고 할 거야?
   - ✅ 외부 의존은 언젠가 죽는다고 보고, 타임아웃 · 폴백 · 알림을 처음부터 넣자고 하겠습니다.
   - ✗ Groq 는 큰 회사라 잘 안 죽습니다.
   - ✗ 죽으면 그때 고치면 됩니다.
2. 후배가 같은 실수를 세 번째 했어요. 어떻게 할래요?
   - ✅ 왜 반복되는지 같이 보고, 체크리스트나 자동 검사로 실수가 나기 어려운 구조를 만들게요.
   - ✗ 세 번이면 이제 혼낼게요.
   - ✗ 그냥 제가 대신 할게요.
3. DB 에 저장하고 이벤트도 보내는데, 가끔 DB 엔 있고 이벤트는 없어. 왜 그럴까?
   - ✅ 두 곳에 따로 쓰다 중간에 실패한 겁니다. 같은 트랜잭션에 outbox 테이블로 남기고, 따로 발행하면 됩니다.
   - ✗ 네트워크가 느려서입니다. 재시도를 많이 하면 됩니다.
   - ✗ 이벤트를 먼저 보내면 됩니다.
4. 장애 대응 중에 다들 각자 고치느라 정신이 없어요. 지휘를 맡았다면?
   - ✅ 역할을 나누고(원인 조사 · 복구 · 소통), 한 채널에서 상황을 공유하고, 결정은 한 사람이 내리게 할게요.
   - ✗ 제가 제일 빨리 고칠 수 있으니 직접 고칠게요.
   - ✗ 다 같이 열심히 하면 돼요.

## 시니어 단계

이 직급이 되면 업무 없는 아침마다 순서대로 하나씩 나옵니다.

### [시니어 1] Engram 이벤트가 사라졌다 — Outbox 패턴 (Python)

`engram-outbox` · 시니어 · Python · 이벤트 · Engram

> 어제 Kafka 가 20분 멈춘 사이, DB 엔 저장됐는데 이벤트는 안 나간 대화가 생겼다. 저장과 발행을 Outbox 로 묶고, 빠진 대화도 다시 내보낸다.

**완료 조건 (게임이 판정하는 것)**

1. save_conversation 을 Outbox 로 고쳐 test_outbox.py 통과시키기
2. 고친 코드로 오늘 대화 저장 (python3 ingest.py)
3. 어제 빠진 대화까지 모두 발행 (backfill → relay)

**풀이**

1. **빠진 것부터 보기** — 대화 6건인데 이벤트는 4건. c-1203-04 · 05 는 DB 엔 있는데 아무도 모른다: 저장한 뒤, 발행하기 전에 Kafka 가 죽었다.

   ```bash
   cd ~/engram
   python3 check_sync.py
   cat events/conversation.created.log
   ```

2. **저장과 이벤트를 한 트랜잭션으로** — 대화와 outbox 행을 같은 트랜잭션에 넣는다. 둘 다 남거나 둘 다 안 남는다. Kafka 로 보내는 건 relay.py 가 나중에 한다.

   ```bash
   cat test_outbox.py
   ```

   편집기에서 `~/engram/ingest.py` 를 고치고 Ctrl+S:

   ```diff
   - def save_conversation(conv):
   -     """대화를 저장하고, 이벤트가 '언젠가 반드시' 나가게 한다."""
   -     # TODO: 지금은 DB 저장과 Kafka 발행이 따로 논다. 저장한 뒤 발행 전에 죽으면 이벤트는 영영 사라진다.
   -     #       같은 트랜잭션 안에서 outbox 테이블에도 outbox_row(conv) 를 남기고, 발행은 relay.py 에 맡긴다.
   -     with transaction() as tx:
   -         tx.insert('conversations', conv)
   -     publish(TOPIC, event_of(conv))
   - 
   + def save_conversation(conv):
   +     """대화를 저장하고, 이벤트가 '언젠가 반드시' 나가게 한다."""
   +     with transaction() as tx:
   +         tx.insert('conversations', conv)
   +         tx.insert('outbox', outbox_row(conv))  # 같은 트랜잭션: 둘 다 남거나, 둘 다 안 남는다
   +
   ```

3. **빠진 대화를 다시 넣는 backfill** — missing_ids() 는 이벤트도 outbox 행도 없는 대화만 준다. 그래서 두 번 돌려도 같은 걸 또 넣지 않는다.

   편집기에서 `~/engram/backfill.py` 를 고치고 Ctrl+S:

   ```diff
   - def backfill():
   -     """빠진 대화마다 outbox 에 이벤트를 다시 넣고, 넣은 개수를 돌려준다."""
   -     # TODO: missing_ids() 의 대화마다 outbox_row(대화) 를 outbox 에 넣는다 (한 트랜잭션으로).
   -     raise NotImplementedError('backfill 을 채워 주세요')
   - 
   + def backfill():
   +     """빠진 대화마다 outbox 에 이벤트를 다시 넣고, 넣은 개수를 돌려준다."""
   +     convs = {c['id']: c for c in select('conversations')}
   +     ids = missing_ids()
   +     with transaction() as tx:
   +         for cid in ids:
   +             tx.insert('outbox', outbox_row(convs[cid]))
   +     return len(ids)
   +
   ```

4. **테스트** — "OK — 테스트 4개 통과": Kafka 가 죽어도 저장되고, 저장이 실패하면 이벤트도 없고, 빠진 것은 다시 나간다.

   ```bash
   python3 test_outbox.py
   ```

5. **오늘 대화 넣고, 전부 내보내기** — 오늘 4건 + 어제 빠진 2건이 relay 로 나간다. "빠진 대화 없음". relay 는 적어도 한 번 보내므로, 받는 쪽은 id 로 중복을 걸러야 한다.

   ```bash
   python3 ingest.py
   python3 backfill.py
   python3 relay.py
   python3 check_sync.py
   ```

<details><summary>단계별 힌트</summary>

- **save_conversation 을 Outbox 로 고쳐 test_outbox.py 통과시키기**: `cd ~/engram` → `python3 check_sync.py` 로 빠진 대화부터 봐요. `code ingest.py`: 한 `with transaction() as tx:` 안에서 `tx.insert('conversations', conv)` 와 `tx.insert('outbox', outbox_row(conv))` 를 같이 하고, `publish` 는 지워요. `code backfill.py`: `missing_ids()` 마다 `outbox_row` 를 넣어요. 그다음 `python3 test_outbox.py`.
- **고친 코드로 오늘 대화 저장 (python3 ingest.py)**: `python3 ingest.py` — 대화 4건이 저장되고 outbox 에 이벤트 4건이 대기해요. `python3 check_sync.py` 로 확인해 봐요.
- **어제 빠진 대화까지 모두 발행 (backfill → relay)**: `python3 backfill.py` 로 어제 빠진 2건을 outbox 에 다시 넣고 `python3 relay.py`. 마지막에 `python3 check_sync.py` 가 "빠진 대화 없음" 이면 끝.

</details>

### [시니어 2] 고객사 한 곳이 챗봇 API를 다 먹었다

`gateway-rate-limit` · 시니어 · Python · 장애 예방 · Dativus

> 한 고객사의 배치가 챗봇 API 에 초당 수십 건을 쏟아 다른 고객사까지 느려졌다. 고객사별 토큰 버킷을 만들고, 어제 트래픽으로 효과를 확인한다.

**이름은 정확히:** `~/limiter-report.csv`

**완료 조건 (게임이 판정하는 것)**

1. limiter.py 의 allow 를 완성해 test_limiter.py 통과
2. 어제 트래픽으로 효과 확인해 ~/limiter-report.csv 로 저장

**풀이**

1. **무엇이 들어왔나** — kb-insure 가 30초 동안 120건(초당 4건). 다른 고객사는 1~2초에 한 건.

   ```bash
   cd ~/dativus-gateway
   head traffic-1209.log
   grep -c kb-insure traffic-1209.log
   ```

2. **토큰 버킷 완성** — 흐른 시간만큼 토큰을 채우고(최대 capacity), 하나 쓰면 통과. 고객사마다 버킷이 따로라 한 곳이 폭주해도 그 고객사만 막힌다.

   ```bash
   cat test_limiter.py
   ```

   편집기에서 `~/dativus-gateway/limiter.py` 를 고치고 Ctrl+S:

   ```diff
   -     def allow(self, key, now):
   -         """key(고객사)의 요청을 now(초)에 받을지 정한다. 받으면 토큰 1개를 쓰고 True.
   - 
   -         - 처음 보는 key 는 토큰이 가득(capacity) 찬 채로 시작한다
   -         - 지난번 이후 흐른 시간 × refill_per_sec 만큼 토큰이 다시 차고, capacity 를 넘지 않는다
   -         - 토큰이 1개 이상이면 1개 쓰고 True, 아니면 False
   -         """
   -         # TODO
   -         raise NotImplementedError('allow 를 채워 주세요')
   - 
   +     def allow(self, key, now):
   +         """key(고객사)의 요청을 now(초)에 받을지 정한다. 받으면 토큰 1개를 쓰고 True.
   + 
   +         - 처음 보는 key 는 토큰이 가득(capacity) 찬 채로 시작한다
   +         - 지난번 이후 흐른 시간 × refill_per_sec 만큼 토큰이 다시 차고, capacity 를 넘지 않는다
   +         - 토큰이 1개 이상이면 1개 쓰고 True, 아니면 False
   +         """
   +         if key not in self.tokens:
   +             self.tokens[key] = self.capacity
   +             self.last[key] = now
   +         self.tokens[key] = min(self.capacity, self.tokens[key] + (now - self.last[key]) * self.refill_per_sec)
   +         self.last[key] = now
   +         if self.tokens[key] >= 1:
   +             self.tokens[key] -= 1
   +             return True
   +         return False
   +
   ```

3. **테스트와 재생** — kb-insure 는 초당 2건 + 처음 5건만 통과하고 나머지는 막힌다. dativus-web 의 새로고침 6건 중 1건만 막혀, 평소 손님은 거의 못 느낀다.

   ```bash
   python3 test_limiter.py
   python3 replay.py traffic-1209.log > ~/limiter-report.csv
   cat ~/limiter-report.csv
   ```

<details><summary>단계별 힌트</summary>

- **limiter.py 의 allow 를 완성해 test_limiter.py 통과**: `cd ~/dativus-gateway` → `code limiter.py`. 처음 보는 key 면 tokens 를 capacity 로. 그다음 `min(capacity, 남은 토큰 + 흐른 시간 × refill_per_sec)` 로 채우고, last 를 now 로. 1개 이상이면 1 빼고 True. 그다음 `python3 test_limiter.py`.
- **어제 트래픽으로 효과 확인해 ~/limiter-report.csv 로 저장**: `python3 replay.py traffic-1209.log > ~/limiter-report.csv` 그리고 `cat ~/limiter-report.csv`. kb-insure 만 많이 막히고 나머지는 거의 다 통과해야 해요.

</details>

### [시니어 3] 상담 에이전트가 같은 주문을 12번 환불했다 (LangGraph)

`support-agent-graph` · 시니어 · Python · LangGraph · Dativus

> 다음 주 출시할 상담 에이전트가 스테이징 재생에서 같은 주문을 계속 환불하다 멈췄다. 그래프가 끝나도록 고치고, 큰 환불은 사람에게 넘긴다.

**완료 조건 (게임이 판정하는 것)**

1. 그래프가 끝나고, 3만 원 이상은 사람에게 가도록 고쳐 test_agent.py 통과
2. 스테이징 재생이 깨끗하게 끝나기 (python3 replay.py)

**풀이**

1. **어떻게 도는지 보기** — GraphRecursionError: classify → do_refund → classify → … 환불 뒤에 다시 classify 로 돌아가서 대화가 끝나지 않는다. 그 사이 A-2041 이 12번 환불됐다.

   ```bash
   cd ~/support-agent
   python3 replay.py
   cat out/staging-refunds.log
   ```

2. **환불 뒤엔 끝내기** — 부작용(돈이 나가는 일)이 있는 노드 뒤에는 반드시 끝이 있어야 한다. 루프가 필요하면 멈출 조건을 상태에 둔다.

   ```bash
   cat test_agent.py
   ```

   편집기에서 `~/support-agent/agent.py` 를 고치고 Ctrl+S:

   ```diff
   -     # TODO: 환불한 뒤 다시 classify 로 돌아간다. 대화가 끝나지 않는다.
   -     g.add_edge('do_refund', 'classify')
   - 
   +     g.add_edge('do_refund', END)  # 환불했으면 끝
   +
   ```

3. **큰 환불은 사람에게** — REFUND_LIMIT 이상이면 handoff. 되돌리기 어려운 결정은 사람이 승인하게 한다(human-in-the-loop).

   편집기에서 `~/support-agent/agent.py` 를 고치고 Ctrl+S:

   ```diff
   - def route(state):
   -     """classify 다음에 어디로 갈지 고른다."""
   -     # TODO: REFUND_LIMIT 이상 환불은 에이전트가 하지 않는다. 사람(handoff)에게 넘긴다.
   -     if state['intent'] == 'faq':
   -         return 'answer_faq'
   -     if state['intent'] == 'refund':
   -         return 'do_refund'
   -     return 'handoff'
   - 
   + def route(state):
   +     """classify 다음에 어디로 갈지 고른다."""
   +     if state['intent'] == 'faq':
   +         return 'answer_faq'
   +     if state['intent'] == 'refund' and state.get('amount', 0) < REFUND_LIMIT:
   +         return 'do_refund'
   +     return 'handoff'  # 큰 환불 · 모르는 질문은 사람에게
   +
   ```

4. **테스트 · 재생** — 8건 모두 END. 스테이징 환불은 A-2041 (12,000원) · A-2043 (8,500원) 한 번씩. 45,000원 · 120,000원은 상담사에게.

   ```bash
   python3 test_agent.py
   python3 replay.py
   cat out/staging-refunds.log
   ```

<details><summary>단계별 힌트</summary>

- **그래프가 끝나고, 3만 원 이상은 사람에게 가도록 고쳐 test_agent.py 통과**: `cd ~/support-agent` → `python3 replay.py` 로 어떻게 도는지 봐요. `code agent.py`: `g.add_edge('do_refund', END)` 로 환불 뒤엔 끝내고, `route` 에서 `state.get('amount', 0) < REFUND_LIMIT` 일 때만 `do_refund`. 그다음 `python3 test_agent.py`.
- **스테이징 재생이 깨끗하게 끝나기 (python3 replay.py)**: `python3 replay.py` — 8건이 모두 END 까지 가고, 스테이징 환불은 A-2041 · A-2043 두 건만 한 번씩 나가야 해요. `cat out/staging-refunds.log`.

</details>

### [시니어 4] 분석팀에 회원 데이터를 주되, 사람은 알아볼 수 없게

`analytics-masked-view` · 시니어 · SQL · 보안 · 맑은 출근길 · **SQL 콘솔에서 진행**

> 분석팀이 회원 테이블을 통째로 달라고 한다. 이름은 빼고 이메일은 가린 뷰(VIEW)를 만들어, 분석에 필요한 것만 보이게 한다.

**이름은 정확히:** `members_for_analytics`

**완료 조건 (게임이 판정하는 것)**

1. members_for_analytics 뷰 만들기
2. 이름은 빼고, 이메일은 앞부분을 가리기 (도메인은 남기기)
3. 분석팀처럼 뷰로 등급별 회원 수 세어 보기

**풀이**

1. **무엇이 개인정보인가** — 이름 · 이메일은 사람을 알아볼 수 있는 정보. 분석엔 등급 · 가입일 · 메일 도메인 정도면 충분해요.

   ```sql
   SELECT * FROM members LIMIT 5;
   ```

2. **가린 뷰 만들기** — 뷰는 데이터를 복사하지 않고 "이렇게 보여 줘" 라는 SELECT 를 저장해요. members 가 바뀌면 뷰도 따라 바뀌어요.

   ```sql
   CREATE VIEW members_for_analytics AS SELECT id, grade, joined_at, '***@' || split_part(email, '@', 2) AS email FROM members;
   SELECT * FROM members_for_analytics LIMIT 5;
   ```

3. **분석팀처럼 써 보기** — 분석에 필요한 숫자는 그대로 나와요. 실제 운영에선 분석팀 계정에 원본 테이블 권한은 주지 않고 이 뷰만 GRANT 해요.

   ```sql
   SELECT grade, count(*) FROM members_for_analytics GROUP BY grade;
   ```

<details><summary>단계별 힌트</summary>

- **members_for_analytics 뷰 만들기**: `CREATE VIEW members_for_analytics AS SELECT id, grade, joined_at, … AS email FROM members;` — 뷰는 저장된 SELECT 예요. 데이터를 복사하지 않아요.
- **이름은 빼고, 이메일은 앞부분을 가리기 (도메인은 남기기)**: `'***@' || split_part(email, '@', 2) AS email` 처럼 @ 앞을 가려요. 이미 만든 뷰는 `CREATE OR REPLACE VIEW` 로 다시 만들거나, 열이 바뀌면 `DROP VIEW` 후 다시.
- **분석팀처럼 뷰로 등급별 회원 수 세어 보기**: `SELECT grade, count(*) FROM members_for_analytics GROUP BY grade;`

</details>

### [시니어 5] 선착순 쿠폰 100장이 103장 나갔다

`coupon-redis-lock` · 시니어 · Redis · 동시성 · Python · Dativus 회원

> 서버 세 대가 동시에 "남았나?" 를 보고 발급해 봄 쿠폰이 103장 나갔다. Redis 락을 제대로 고치고(SET NX PX, 내 토큰일 때만 해제), 두 번 받은 회원을 찾고, 받은 사람을 Set 으로 기록해 중복을 원천 차단한다.

**이름은 정확히:** `~/coupon-duplicates.txt`, `coupon:spring:users`

**완료 조건 (게임이 판정하는 것)**

1. lock.py 의 acquire · release 를 고쳐 test_lock.py 통과
2. 두 번 받은 회원 아이디를 ~/coupon-duplicates.txt 에 한 줄씩
3. 받은 회원을 Set(coupon:spring:users)으로 기록

**풀이**

1. **무슨 일이 있었나** — acquire 가 nx 없이 덮어써서 세 서버가 모두 락을 "잡았다". release 는 남의 락까지 지운다. 100장 쿠폰이 103번 기록됐다.

   ```bash
   cd ~/coupon-service
   cat lock.py
   redis-cli LLEN coupon:spring:issued
   redis-cli GET coupon:spring:remaining
   ```

2. **락 고치기** — NX: 비어 있을 때만 잡는다. PX: 잡은 서버가 죽어도 3초 뒤 풀린다. 풀 때는 토큰을 비교해 내 락만 지운다(Lua 로 한 번에).

   편집기에서 `~/coupon-service/lock.py` 를 고치고 Ctrl+S:

   ```diff
   -     token = uuid.uuid4().hex
   -     # TODO: 지금은 무조건 덮어쓴다. 아무도 안 잡았을 때만(nx) 잡고, ttl_ms 뒤엔 저절로 풀리게(px) 하세요.
   -     r.set(f'lock:{name}', token)
   -     return token
   - 
   - 
   - def release(r, name, token):
   -     """내 락이면 푼다. 내 것이 아니면(이미 만료돼 남이 잡았으면) 건드리지 않는다."""
   -     # TODO: 지금은 남의 락도 지운다. RELEASE_SCRIPT 로 내 토큰일 때만 지우세요.
   -     r.delete(f'lock:{name}')
   - 
   +     token = uuid.uuid4().hex
   +     if r.set(f'lock:{name}', token, nx=True, px=ttl_ms):
   +         return token
   +     return None
   + 
   + 
   + def release(r, name, token):
   +     """내 락이면 푼다. 내 것이 아니면(이미 만료돼 남이 잡았으면) 건드리지 않는다."""
   +     r.eval(RELEASE_SCRIPT, 1, f'lock:{name}', token)
   +
   ```

3. **테스트** — 네 가지 경우(동시 잡기, 다시 잡기, 만료, 늦게 깬 서버의 해제)를 모두 통과한다.

   ```bash
   python3 test_lock.py
   ```

4. **두 번 받은 회원** — u1017 · u1058 · u1093. CS 팀이 이 세 명에게 연락해 한 장을 회수한다.

   ```bash
   redis-cli LRANGE coupon:spring:issued 0 -1 | sort | uniq -d > ~/coupon-duplicates.txt
   cat ~/coupon-duplicates.txt
   ```

5. **받은 사람은 Set 으로** — 중복은 Set 에 한 번만 들어가 100명. 다시 넣으면 0 이 나온다: 발급 전에 SADD 가 1 일 때만 발급하면 한 사람이 두 장 받을 수 없다.

   ```bash
   redis-cli LRANGE coupon:spring:issued 0 -1 | xargs redis-cli SADD coupon:spring:users
   redis-cli SCARD coupon:spring:users
   redis-cli SADD coupon:spring:users u1017
   ```

<details><summary>단계별 힌트</summary>

- **lock.py 의 acquire · release 를 고쳐 test_lock.py 통과**: `code ~/coupon-service/lock.py`. 잡기는 `r.set(키, token, nx=True, px=ttl_ms)` 가 참일 때만 token, 아니면 None. 풀기는 `r.delete` 대신 `r.eval(RELEASE_SCRIPT, 1, 키, token)`. 그다음 `cd ~/coupon-service` → `python3 test_lock.py`.
- **두 번 받은 회원 아이디를 ~/coupon-duplicates.txt 에 한 줄씩**: `redis-cli LRANGE coupon:spring:issued 0 -1 | sort | uniq -d > ~/coupon-duplicates.txt`. uniq -d 는 두 번 이상 나온 줄만 보여 줘요(정렬이 먼저).
- **받은 회원을 Set(coupon:spring:users)으로 기록**: `redis-cli LRANGE coupon:spring:issued 0 -1 | xargs redis-cli SADD coupon:spring:users` 그리고 `redis-cli SCARD coupon:spring:users` 가 100 인지 봐요. SADD 는 이미 있는 회원이면 0 을 돌려줘서, 발급 전에 "이미 받았나" 를 한 번에 막을 수 있어요.

</details>

### [시니어 6] 새벽 2시 13분, 같은 결제가 두 번

`payment-exactly-once` · 시니어 · Kafka · 정확히 한 번 · DuckDB · Dativus

> 결제 컨슈머가 청구하고 오프셋을 커밋하기 전에 재시작돼, 같은 메시지를 다시 받아 회원 6명에게 두 번 청구했다. 장부에서 이중 청구를 찾아 환불 목록을 만들고, 같은 결제가 다시 와도 무해하도록(멱등) 컨슈머를 고친다.

**이름은 정확히:** `~/payments/refunds.csv`

**완료 조건 (게임이 판정하는 것)**

1. 두 번 청구된 결제를 ~/payments/refunds.csv 로 (payment_id, amount)
2. consumer.py 의 handle 을 멱등하게 고쳐 test_consumer.py 통과

**풀이**

1. **무슨 일이 있었나** — 여섯 건이 02:1x 에 한 번, 02:13 에 또 한 번 청구됐다. 커밋 전에 죽은 배치가 그대로 다시 왔다.

   ```bash
   cd ~/payments
   cat incident.md
   duckdb -c "SELECT payment_id, count(*) AS times, min(charged_at) AS first, max(charged_at) AS again FROM 'ledger.csv' GROUP BY payment_id HAVING count(*) > 1"
   ```

2. **환불 목록** — 한 결제에 한 번만 환불한다. 금액은 원래 결제 금액 한 번 치.

   ```bash
   duckdb -c "COPY (SELECT payment_id, any_value(amount) AS amount FROM 'ledger.csv' GROUP BY payment_id HAVING count(*) > 1 ORDER BY payment_id) TO 'refunds.csv'"
   cat refunds.csv
   ```

3. **컨슈머를 멱등하게** — "정확히 한 번" 은 보내는 쪽만으로는 안 된다. 받는 쪽이 같은 메시지를 두 번 받아도 결과가 같게 만든다. processed 는 청구와 같은 트랜잭션에 써야 둘이 어긋나지 않는다.

   ```bash
   cat consumer.py
   ```

   편집기에서 `~/payments/consumer.py` 를 고치고 Ctrl+S:

   ```diff
   - def handle(msg, ledger, processed):
   -     """결제 메시지 하나를 처리한다: 장부에 청구를 쓰고, 처리한 payment_id 를 기록한다."""
   -     # TODO: 같은 메시지가 다시 와도(재전송) 두 번 청구하지 않게 하세요.
   -     ledger.append((msg['payment_id'], msg['amount']))
   -     processed.add(msg['payment_id'])
   - 
   + def handle(msg, ledger, processed):
   +     """결제 메시지 하나를 처리한다: 장부에 청구를 쓰고, 처리한 payment_id 를 기록한다."""
   +     if msg['payment_id'] in processed:
   +         return  # 이미 청구한 결제: 다시 와도 아무 일도 하지 않는다 (멱등)
   +     ledger.append((msg['payment_id'], msg['amount']))
   +     processed.add(msg['payment_id'])
   +
   ```

4. **테스트** — 커밋 전에 죽고 다시 받아도 청구는 두 건. 새 결제는 그대로 청구된다.

   ```bash
   python3 test_consumer.py
   ```

<details><summary>단계별 힌트</summary>

- **두 번 청구된 결제를 ~/payments/refunds.csv 로 (payment_id, amount)**: `cd ~/payments` → `cat incident.md`. `duckdb -c "COPY (SELECT payment_id, any_value(amount) AS amount FROM 'ledger.csv' GROUP BY payment_id HAVING count(*) > 1 ORDER BY payment_id) TO 'refunds.csv'"`
- **consumer.py 의 handle 을 멱등하게 고쳐 test_consumer.py 통과**: `code ~/payments/consumer.py`. handle 맨 앞에 `if msg['payment_id'] in processed: return`. 그다음 `python3 test_consumer.py`.

</details>

### [시니어 7] 리밸런스가 멈추지 않는다

`rebalance-storm` · 시니어 · Kafka · 컨슈머 그룹 · 리밸런스 · Dativus

> 포인트 적립 컨슈머 세 대가 배치를 끝내기도 전에 그룹에서 빠지고 다시 들어오기를 반복한다(리밸런스 폭주). 2시간째 적립 0건. 배치 하나가 poll 간격 안에 넉넉히 끝나게 설정을 고치고, 한 대가 들고 날 때 전부 멈추지 않게 배정 방식을 바꾼다.

**이름은 정확히:** `/srv/point-settler/consumer.properties`

**완료 조건 (게임이 판정하는 것)**

1. 배치가 max.poll.interval.ms 의 절반 안에 끝나게 고치고 다시 띄우기
2. 배정 방식을 CooperativeStickyAssignor 로 바꾸고 다시 띄우기

**풀이**

1. **무슨 일이 일어나고 있나** — 로그가 이유를 그대로 말한다: poll() 사이 시간이 max.poll.interval.ms 를 넘었다. 500건 × 1초 = 500초, 허용은 300초. 배치를 끝내기 전에 그룹에서 빠지고, 다시 들어오면 리밸런스가 또 일어나고, 커밋은 한 번도 못 한다.

   ```bash
   cat ~/point-settler.md
   systemctl status point-settler
   tail -3 /var/log/point-settler/app.log
   kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group point-settler --state
   cat /srv/point-settler/consumer.properties
   ```

2. **배치를 poll 간격 안에** — 100건 × 1초 = 100초. 허용 300초의 절반 안이라 API 가 두 배 느려져도 버틴다. max.poll.interval.ms 를 크게 늘려도 폭주는 멈추지만, 정말 죽은 컨슈머를 그만큼 늦게 알아챈다.

   ```bash
   sed -i 's/max.poll.records=500/max.poll.records=100/' /srv/point-settler/consumer.properties
   systemctl restart point-settler
   systemctl status point-settler
   ```

3. **협력적 리밸런스** — Range · RoundRobin 은 리밸런스마다 모든 파티션을 내려놓는다(stop-the-world). CooperativeSticky 는 주인이 바뀌는 파티션만 넘긴다. 배포로 한 대씩 재시작할 때 나머지는 계속 일한다.

   ```bash
   sed -i 's/RangeAssignor/CooperativeStickyAssignor/' /srv/point-settler/consumer.properties
   systemctl restart point-settler
   kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group point-settler --state
   ```

<details><summary>단계별 힌트</summary>

- **배치가 max.poll.interval.ms 의 절반 안에 끝나게 고치고 다시 띄우기**: `cat ~/point-settler.md` → `systemctl status point-settler` → `tail -3 /var/log/point-settler/app.log`. 500건 × 1초 = 500초인데 허용은 300초예요. 한 번에 가져오는 양을 줄여요: `sed -i 's/max.poll.records=500/max.poll.records=100/' /srv/point-settler/consumer.properties` → `systemctl restart point-settler`.
- **배정 방식을 CooperativeStickyAssignor 로 바꾸고 다시 띄우기**: 지금은 RangeAssignor: 한 대가 들고 날 때마다 모든 파티션을 내려놓고 다시 나눠요. `sed -i 's/RangeAssignor/CooperativeStickyAssignor/' /srv/point-settler/consumer.properties` → `systemctl restart point-settler`. 그룹 상태는 `kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group point-settler --state`.

</details>

### 긴급 장애 (시니어부터)

제한 시간 안에 풀면 보상, 못 풀면 다른 사람이 수습하고 10일 뒤 다시 납니다. 장애 중 메시지·힌트는 시간을 깎지 않습니다.

### [긴급 · Day 13~ · 13:30 발생 · 120분 안에] Engram Consumer Lag 폭증

`engram-consumer-lag` · 시니어 · Kafka · Python · Engram

> 분류 대시보드의 Consumer Lag 이 치솟았다. 깨진 메시지 하나에 컨슈머가 계속 죽고, 컨슈머 하나로는 들어오는 속도도 못 따라간다. 2시간 안에 따라잡는다.

**완료 조건 (게임이 판정하는 것)**

1. 깨진 메시지를 DLQ 로 격리하고, 같은 메시지는 한 번만 처리 (test_consumer.py)
2. 컨슈머를 파티션 수만큼 늘리기 (config.json)
3. Lag 0 까지 따라잡기 (python3 consume.py 반복)

**풀이**

1. **어디가 밀렸나** — 파티션 2 가 어젯밤부터 그대로다. consume.py 는 p2-00037 에서 ValueError 로 죽는다: 새 앱 버전이 text 없는 메시지를 보냈다. 죽을 때마다 그 앞 메시지들은 커밋이 안 돼서 또 처리된다.

   ```bash
   cd ~/engram-classifier
   python3 lag.py
   python3 consume.py
   ```

2. **죽지 않는 컨슈머** — 처리할 수 없는 메시지는 DLQ 로 격리하고 넘어간다. 이미 처리한 id 는 건너뛴다(멱등). 이제 재시작돼도 결과가 두 번 쓰이지 않는다.

   ```bash
   cat test_consumer.py
   ```

   편집기에서 `~/engram-classifier/consume.py` 를 고치고 Ctrl+S:

   ```diff
   - def handle(msg, done):
   -     """메시지 하나를 분류해 결과에 남긴다. done: 이미 처리한 id 들."""
   -     # TODO 1: 깨진 메시지(text 가 없음)는 classify 가 ValueError 를 낸다. 여기서 죽으면 파티션 전체가 멈춘다.
   -     #         kafka.send_dlq(msg, 이유) 로 격리하고 넘어간다.
   -     # TODO 2: 컨슈머가 죽었다 살아나면 커밋 안 된 메시지를 또 받는다. 이미 처리한 id 면 다시 쓰지 않는다 (멱등).
   -     label = classify(msg['text'])
   -     write_result(msg['id'], label)
   -     done.add(msg['id'])
   - 
   + def handle(msg, done):
   +     """메시지 하나를 분류해 결과에 남긴다. done: 이미 처리한 id 들."""
   +     if msg['id'] in done:
   +         return  # 재시작으로 또 받은 메시지: 이미 처리했다
   +     try:
   +         label = classify(msg['text'])
   +     except ValueError as e:
   +         kafka.send_dlq(msg, str(e))  # 깨진 메시지는 격리하고, 파티션은 계속 흐르게
   +     else:
   +         write_result(msg['id'], label)
   +     done.add(msg['id'])
   +
   ```

3. **테스트** — "OK — 테스트 3개 통과".

   ```bash
   python3 test_consumer.py
   ```

4. **컨슈머 늘리기** — 파티션 4개에 컨슈머 4개: 하나가 파티션 하나씩. 컨슈머 그룹은 파티션보다 많이 늘려도 빨라지지 않는다.

   편집기에서 `~/engram-classifier/config.json` 를 고치고 Ctrl+S:

   ```diff
   - {
   -   "consumers": 1
   - }
   - 
   + {
   +   "consumers": 4
   + }
   +
   ```

5. **따라잡기** — 파티션마다 10분에 200건 처리, 60건 유입: 세 번이면 lag 0. 깨진 메시지는 DLQ 에서 앱 팀과 같이 본다.

   ```bash
   python3 consume.py
   python3 consume.py
   python3 consume.py
   python3 lag.py
   cat kafka/dlq.log
   ```

<details><summary>단계별 힌트</summary>

- **깨진 메시지를 DLQ 로 격리하고, 같은 메시지는 한 번만 처리 (test_consumer.py)**: `cd ~/engram-classifier` → `python3 lag.py` → `python3 consume.py` 로 어디서 죽는지 봐요. `code consume.py` 의 `handle`: 처음에 `if msg['id'] in done: return`, 분류는 `try:` 로 감싸고 `except ValueError as e:` 에서 `kafka.send_dlq(msg, str(e))`. 그다음 `python3 test_consumer.py`.
- **컨슈머를 파티션 수만큼 늘리기 (config.json)**: `python3 lag.py`: 파티션 4개에 컨슈머 1개. 10분에 파티션마다 60건(합계 240건)이 들어오는데 컨슈머 하나는 200건뿐이라 못 따라가요. `code config.json` 에서 `"consumers": 4`. 파티션보다 많으면 남는 컨슈머는 놀아요.
- **Lag 0 까지 따라잡기 (python3 consume.py 반복)**: `python3 consume.py` 를 lag 합계가 0 이 될 때까지 몇 번 더 돌려요. 깨진 메시지는 `cat kafka/dlq.log` 에 있어야 해요.

</details>

### [긴급 · Day 20~ · 15:10 발생 · 90분 안에] Kafka 디스크 91%

`kafka-disk-retention` · 시니어 · Kafka · 보존 기간 · 장애 대응 · Dativus

> Kafka 브로커 디스크가 91% 다. 지난주 디버깅하면서 clicks 토픽을 영원히 보존하게 바꾸고, 아무도 안 읽는 복사 토픽까지 남겼다. 보존 기간을 표준으로 되돌리고 복사 토픽을 지운다. 서비스가 쓰는 토픽은 건드리지 않는다.

**완료 조건 (게임이 판정하는 것)**

1. clicks 토픽의 보존 기간을 표준(1일)으로 되돌리기
2. 아무도 안 읽는 복사 토픽 지우기 (서비스 토픽은 그대로)

**풀이**

1. **무엇이 디스크를 먹나** — clicks 와 clicks.debug 둘 다 retention.ms=-1: 지우지 않고 영원히 쌓는다. 하루 지나면 버려야 할 클릭이 일주일 넘게 쌓였다.

   ```bash
   cat ~/kafka-disk.md
   kafka-topics.sh --bootstrap-server localhost:9092 --list
   kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --describe
   kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks.debug --describe
   ```

2. **보존 기간 되돌리기** — 하루 넘은 세그먼트부터 지워진다. 설정 하나로 몇백 GB 가 풀린다.

   ```bash
   kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --alter --add-config retention.ms=86400000
   kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --describe
   ```

3. **복사 토픽 지우기** — 어느 그룹도 clicks.debug 를 읽지 않는다. 지우기 전에 읽는 사람이 없는지 확인하는 게 순서다.

   ```bash
   kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --all-groups
   kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic clicks.debug
   kafka-topics.sh --bootstrap-server localhost:9092 --list
   ```

<details><summary>단계별 힌트</summary>

- **clicks 토픽의 보존 기간을 표준(1일)으로 되돌리기**: `cat ~/kafka-disk.md` → `kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --describe` 에 retention.ms=-1(영원히)이 보여요. `kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name clicks --alter --add-config retention.ms=86400000`
- **아무도 안 읽는 복사 토픽 지우기 (서비스 토픽은 그대로)**: `kafka-topics.sh --bootstrap-server localhost:9092 --list` 로 토픽을 보고, 지우기 전에 읽는 그룹이 없는지 `kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --all-groups` 로 확인해요. 그다음 `kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic clicks.debug`.

</details>

### 진급 심사: 시니어 → 리드

**요건**

- 시니어 업무 모두 완료
- 긴급 장애 6건 이상 해결
- 교과서 24장 이상 익힘
- 두 상사 모두 호감도 70 이상
- 연봉 평가 3회 이상 · 최근 A 이상
- 캡스톤 대회 2회 이상 참가
- 근무 150일 이상

### [진급 과제] 환불 API 코드 리뷰

`lead-code-review` · 시니어 · 코드 리뷰 · 보안 · Dativus

> 리드는 직접 고치는 사람이 아니라 팀이 실수하지 않게 하는 사람이다. 박지훈 대리의 환불 API PR 을 리뷰해서, 운영에 나가면 사고가 될 곳을 모두 짚는다.

**이름은 정확히:** `~/reviews/pr-142/REVIEW.md`

**완료 조건 (게임이 판정하는 것)**

1. 문제를 모두 짚은 리뷰 REVIEW.md 쓰기 (결론 · 줄 번호 코멘트 · 좋은 점)
2. 코드는 작성자가 고치게 두기 (refund_api.py 그대로)

**풀이**

1. **PR 읽기** — PR 설명부터: 정책(3만 원 이상은 사람)과 결제사 안내(재시도 시 Idempotency-Key). 코드를 그 약속에 비춰 읽는다.

   ```bash
   cd ~/reviews/pr-142
   cat PR.md
   grep -n "" refund_api.py
   ```

2. **리뷰 쓰기** — L6 키 하드코딩 · L11 SQL 인젝션 · L18 재시도 시 중복 환불 · L29 경계값. 무엇이 왜 문제인지와 고치는 방법을 같이 쓰고, 잘한 점도 남긴다.

   ```bash
   cp ~/templates/review.md REVIEW.md
   ```

   편집기에서 `~/reviews/pr-142/REVIEW.md` 를 고치고 Ctrl+S:

   ```diff
   - # 코드 리뷰: PR #142
   - 
   - ## 결론
   - (승인 / 변경 요청)
   - 
   - ## 코멘트
   - (L줄번호: 무엇이 문제이고 어떻게 고치면 되는지)
   - 
   - ## 좋은 점
   - (작성자가 잘한 것)
   - 
   + # 코드 리뷰: PR #142
   + 
   + ## 결론
   + 변경 요청
   + 
   + ## 코멘트
   + - L6: 결제 키가 코드에 그대로 있어요. 저장소에 올라가면 유출이에요. 환경변수(os.environ)로 읽고, 이 키는 결제사에서 바로 폐기 · 재발급해 주세요.
   + - L11: f-string 으로 SQL 을 만들면 인젝션이 돼요. query("... WHERE id = ?", order_id) 처럼 자리표시자로 넘겨 주세요.
   + - L18: 결제사가 재시도를 권장하는데 Idempotency-Key 가 없어서, 타임아웃 뒤 재시도하면 두 번 환불돼요. order_id 로 키를 만들어 헤더에 넣어 주세요.
   + - L29: 정책은 "3만 원 이상" 상담사 승인인데 > 라서 정확히 30,000원은 자동 환불돼요. >= 로 바꾸고 경계값 테스트도 하나 넣어 주세요.
   + 
   + ## 좋은 점
   + 결제 금액보다 큰 환불을 막은 것, 타임아웃을 넣은 것 좋아요. 함수가 작게 잘 나뉘어 있어서 리뷰하기 편했어요.
   +
   ```

<details><summary>단계별 힌트</summary>

- **문제를 모두 짚은 리뷰 REVIEW.md 쓰기 (결론 · 줄 번호 코멘트 · 좋은 점)**: `cd ~/reviews/pr-142` → `cat PR.md` → `grep -n "" refund_api.py` 로 줄 번호와 함께 읽어요. `cp ~/templates/review.md REVIEW.md` → `code REVIEW.md`. 코멘트는 `L6: ...` 처럼 줄 번호로. 보안 두 곳, PR.md 의 결제사 안내, 정책 경계값을 봐요.
- **코드는 작성자가 고치게 두기 (refund_api.py 그대로)**: 리뷰어가 직접 고쳐 버리면 작성자는 배우지 못해요. refund_api.py 는 건드리지 말고 코멘트로 남겨요.

</details>

**면접 (좋은 답에 ✅, 게임에서는 보기 순서가 바뀔 수 있으니 문장으로 고르세요)**

1. 팀원 둘이 Kafka 냐 DB 큐냐로 일주일째 싸우고 있어. 리드라면?
   - ✅ 기준(처리량 · 운영 비용 · 팀 경험)을 먼저 합의하고, 비교를 문서(ADR)로 남겨 기한 안에 제가 결정하겠습니다.
   - ✗ 둘 다 일리가 있으니 계속 토론하게 두겠습니다.
   - ✗ 제가 더 좋아하는 쪽으로 바로 정하겠습니다.
2. 마감 2주 전에 기획팀이 기능을 두 개 더 넣어 달래요. 어떻게 할래요?
   - ✅ 지금 범위와 일정에 미치는 영향을 숫자로 보여 주고, 무엇을 빼거나 미룰지 같이 정하자고 할게요.
   - ✗ 팀이 야근해서라도 다 넣을게요.
   - ✗ 안 된다고 하고 끝낼게요.
3. 기술 부채가 산더미야. 기능 개발은 멈출 수 없고. 어떻게 갚을 거야?
   - ✅ 장애와 개발 속도에 가장 크게 영향을 주는 것부터 골라, 매 스프린트 일정 비율을 꾸준히 배정하겠습니다.
   - ✗ 한 달 동안 기능 개발을 멈추고 다 고치겠습니다.
   - ✗ 나중에 여유 생기면 하겠습니다.
4. 팀원 한 명이 요즘 계속 실수하고 말수도 줄었어요. 리드로서 어떻게 할래요?
   - ✅ 따로 1:1 로 이야기를 들어 보고, 일이 몰렸는지 막힌 게 있는지 같이 보고 조정할게요.
   - ✗ 실수가 반복되니 평가에 반영할게요.
   - ✗ 개인 사정이니 모른 척할게요.

## 리드 단계

이 직급이 되면 업무 없는 아침마다 순서대로 하나씩 나옵니다.

### [리드 1] 마감 2주 전, 기획팀이 두 개를 더 넣어 달래요

`lead-sprint-plan` · 리드 · Python · 일정 · Dativus

> 리드의 첫 스프린트. 팀 용량 안에서 계획을 세우는 도구를 만들고, 기획팀의 추가 요청이 무엇을 밀어내는지 숫자로 보여 주는 회신을 쓴다.

**이름은 정확히:** `~/sprint-48/REPLY.md`

**완료 조건 (게임이 판정하는 것)**

1. plan.py 의 pick 을 완성해 test_plan.py 통과
2. 추가 요청까지 넣어 계획 세우기 (python3 plan.py backlog.csv requests/planning.csv)
3. 기획팀 회신 REPLY.md (영향은 숫자와 항목 id 로 · 제안)

**풀이**

1. **판을 보기** — 팀 용량 22점. 기획팀 요청은 P0 두 개, 8점.

   ```bash
   cd ~/sprint-48
   cat team.csv
   cat backlog.csv
   cat requests/planning.csv
   ```

2. **계획 도구 완성** — P0 → P1 → P2, 같은 우선순위는 파일 순서. 안 들어가면 미루고 다음을 본다. 꼭 해야 하는 일만으로 넘치면 계획 대신 경고를 낸다.

   ```bash
   cat test_plan.py
   ```

   편집기에서 `~/sprint-48/plan.py` 를 고치고 Ctrl+S:

   ```diff
   - def pick(items, capacity):
   -     """(담은 것, 미룬 것) 을 돌려준다.
   - 
   -     우선순위 P0 → P1 → P2 순서로, 같은 우선순위는 파일 순서대로 담는다.
   -     안 들어가는 건 미루고 다음 것을 본다. P0 만으로 용량을 넘으면 OverCapacity.
   -     """
   -     # TODO
   -     raise NotImplementedError('pick 을 채워 주세요')
   - 
   + def pick(items, capacity):
   +     """(담은 것, 미룬 것) 을 돌려준다.
   + 
   +     우선순위 P0 → P1 → P2 순서로, 같은 우선순위는 파일 순서대로 담는다.
   +     안 들어가는 건 미루고 다음 것을 본다. P0 만으로 용량을 넘으면 OverCapacity.
   +     """
   +     must = sum(i['points'] for i in items if i['priority'] == 'P0')
   +     if must > capacity:
   +         raise OverCapacity(f'P0 만 {must}점인데 용량은 {capacity}점이에요')
   +     picked, deferred, used = [], [], 0
   +     for priority in PRIORITIES:
   +         for item in items:
   +             if item['priority'] != priority:
   +                 continue
   +             if used + item['points'] <= capacity:
   +                 picked.append(item)
   +                 used += item['points']
   +             else:
   +                 deferred.append(item)
   +     return picked, deferred
   +
   ```

3. **요청 전과 후** — 요청을 넣으면 B-105 로그인 2단계 인증 · B-107 배치 실패 알림이 빠진다.

   ```bash
   python3 test_plan.py
   python3 plan.py backlog.csv
   python3 plan.py backlog.csv requests/planning.csv
   ```

4. **회신 쓰기** — "안 돼요" 대신 숫자와 선택지. 무엇을 얻으면 무엇을 잃는지 상대가 고르게 한다.

   ```bash
   cp ~/templates/reply-planning.md REPLY.md
   ```

   편집기에서 `~/sprint-48/REPLY.md` 를 고치고 Ctrl+S:

   ```diff
   - # 기획팀 요청 회신: 스프린트 48
   - 
   - ## 요청
   - (무엇을 요청받았나)
   - 
   - ## 영향
   - (용량과 숫자로: 넣으면 무엇이 빠지나, 항목 id 로)
   - 
   - ## 제안
   - (선택지: 무엇을 넣고 무엇을 미룰지)
   - 
   + # 기획팀 요청 회신: 스프린트 48
   + 
   + ## 요청
   + 명절 이벤트 배너(R-201, 3점) · 추천 노선 A/B 테스트(R-202, 5점) 를 P0 로 추가.
   + 
   + ## 영향
   + 팀 용량은 22점이에요. 두 요청(8점)을 넣으면 B-105 로그인 2단계 인증(5점) 과 B-107 배치 실패 알림(2점) 이 이번 스프린트에서 빠져요.
   + 
   + ## 제안
   + 1. 배너(R-201)는 넣고, A/B 테스트(R-202)는 스프린트 49 로 미루면 B-105 · B-107 을 지킬 수 있어요.
   + 2. 둘 다 꼭 필요하면 B-105 는 보안 일정이라 49 첫 주에 바로 하겠다는 약속을 같이 남겨 주세요.
   +
   ```

<details><summary>단계별 힌트</summary>

- **plan.py 의 pick 을 완성해 test_plan.py 통과**: `cd ~/sprint-48` → `code plan.py`. P0 합이 용량보다 크면 `raise OverCapacity(...)`. 그다음 `for priority in PRIORITIES:` 안에서 `for item in items:` 를 돌며 들어가면 `picked`, 아니면 `deferred`. 그다음 `python3 test_plan.py`.
- **추가 요청까지 넣어 계획 세우기 (python3 plan.py backlog.csv requests/planning.csv)**: 먼저 `python3 plan.py backlog.csv` 로 요청 전 계획을 보고, `python3 plan.py backlog.csv requests/planning.csv` 로 요청을 넣은 계획을 봐요. 무엇이 "담음" 에서 "미룸" 으로 바뀌었나요?
- **기획팀 회신 REPLY.md (영향은 숫자와 항목 id 로 · 제안)**: `cp ~/templates/reply-planning.md REPLY.md` → `code REPLY.md`. 영향 칸에 팀 용량(점수)과, 요청 때문에 빠지는 항목 id 를 모두 적어요. 제안 칸엔 선택지를.

</details>

### [리드 2] 우리 팀, 잘하고 있는 걸까? 숫자로 보기

`lead-dora-metrics` · 리드 · Python · 팀 지표 · Dativus

> 경영진이 "개발팀 생산성" 을 묻는다. 한 달 치 배포 기록으로 배포 지표 네 가지를 계산하고, 가장 문제인 하나와 다음 달 바꿀 것 하나를 보고한다.

**이름은 정확히:** `~/team-metrics/REPORT.md`

**완료 조건 (게임이 판정하는 것)**

1. dora.py 의 두 함수를 완성해 test_dora.py 통과
2. 11월 배포 기록으로 지표 뽑기 (python3 dora.py deploys.csv)
3. 경영진 보고 REPORT.md (숫자 네 개 · 가장 문제인 지표 · 다음 달 한 가지)

**풀이**

1. **기록 보기** — 13번 배포, 그중 3번이 장애(failed=1). 장애 난 배포는 복구 시각(restored)이 있어요.

   ```bash
   cd ~/team-metrics
   cat deploys.csv
   cat test_dora.py
   ```

2. **지표 완성** — 장애 난 배포만 골라 비율과 평균 복구 시간을 구해요. 장애가 없을 때 0 으로 나누지 않게.

   편집기에서 `~/team-metrics/dora.py` 를 고치고 Ctrl+S:

   ```diff
   - def change_failure_rate(deploys):
   -     """배포 중 장애를 낸 비율(%)."""
   -     # TODO
   -     raise NotImplementedError('change_failure_rate 를 채워 주세요')
   - 
   - 
   - def time_to_restore_hours(deploys):
   -     """장애를 낸 배포들이 복구되기까지 걸린 평균 시간. 장애가 없으면 0."""
   -     # TODO
   -     raise NotImplementedError('time_to_restore_hours 를 채워 주세요')
   - 
   + def change_failure_rate(deploys):
   +     """배포 중 장애를 낸 비율(%)."""
   +     failed = [d for d in deploys if d['failed']]
   +     return len(failed) / len(deploys) * 100
   + 
   + 
   + def time_to_restore_hours(deploys):
   +     """장애를 낸 배포들이 복구되기까지 걸린 평균 시간. 장애가 없으면 0."""
   +     failed = [d for d in deploys if d['failed']]
   +     if not failed:
   +         return 0
   +     return sum(hours_between(d['deployed'], d['restored']) for d in failed) / len(failed)
   +
   ```

3. **계산** — 배포는 주 3회 넘게 자주 하는데, 네 번 중 한 번꼴로 장애. 가장 먼저 손볼 곳은 변경 실패율.

   ```bash
   python3 test_dora.py
   python3 dora.py deploys.csv
   ```

4. **보고 쓰기** — 숫자 네 개를 나열하는 걸로 끝내지 말고, 가장 나쁜 하나와 다음 달 바꿀 한 가지, 그걸 확인할 숫자까지.

   ```bash
   cp ~/templates/metrics-report.md REPORT.md
   ```

   편집기에서 `~/team-metrics/REPORT.md` 를 고치고 Ctrl+S:

   ```diff
   - # 팀 배포 지표 보고 (11월)
   - 
   - ## 숫자
   - (dora.py 결과 네 가지)
   - 
   - ## 해석
   - (가장 문제인 지표와 그 이유)
   - 
   - ## 다음 달 한 가지
   - (바꿀 것 하나와, 다음 달 무엇으로 확인할지)
   - 
   + # 팀 배포 지표 보고 (11월)
   + 
   + ## 숫자
   + - 배포 빈도: 3.2회/주
   + - 리드 타임: 49.0시간 (중앙값)
   + - 변경 실패율: 23.1%
   + - 복구 시간: 3.3시간 (평균)
   + 
   + ## 해석
   + 네 번 중 한 번꼴로 배포가 장애를 냈어요 (변경 실패율 23.1%). 장애 난 세 번 모두 배포 전 테스트가 없던 화면 변경이었어요.
   + 
   + ## 다음 달 한 가지
   + 배포 전에 스테이징에서 핵심 화면 점검(스모크 테스트)을 자동으로 돌립니다. 다음 달 변경 실패율이 15% 아래로 내려가는지 봅니다.
   +
   ```

<details><summary>단계별 힌트</summary>

- **dora.py 의 두 함수를 완성해 test_dora.py 통과**: `cd ~/team-metrics` → `code dora.py`. 장애 난 배포만 `[d for d in deploys if d['failed']]` 로 골라요. 실패율은 그 수 ÷ 전체 × 100, 복구 시간은 `hours_between(d['deployed'], d['restored'])` 의 평균 (없으면 0). 그다음 `python3 test_dora.py`.
- **11월 배포 기록으로 지표 뽑기 (python3 dora.py deploys.csv)**: `python3 dora.py deploys.csv` — 네 숫자가 나와요. 무엇이 가장 나빠 보이나요?
- **경영진 보고 REPORT.md (숫자 네 개 · 가장 문제인 지표 · 다음 달 한 가지)**: `cp ~/templates/metrics-report.md REPORT.md` → `code REPORT.md`. 숫자 칸엔 dora.py 결과 네 개를 그대로, 해석 칸엔 가장 나쁜 지표(실패율)와 이유를, 다음 달 칸엔 바꿀 것 하나와 확인할 목표 숫자를.

</details>

### [리드 3] "괜찮아요" 라고 하기 전에 — 팀원 1:1

`lead-one-on-one` · 리드 · Python · 팀 관리 · Dativus

> 팀원들은 힘들다고 먼저 말하지 않는다. 4주치 야근 · 온콜 신호에서 먼저 이야기할 사람을 찾고, 듣고 바꿔 줄 1:1 을 준비한다.

**이름은 정확히:** `~/team/AGENDA.md`

**완료 조건 (게임이 판정하는 것)**

1. signals.py 의 at_risk 를 완성해 test_signals.py 통과
2. 먼저 만날 사람의 1:1 준비 AGENDA.md (대상 · 확인한 것 · 질문 · 조정)

**풀이**

1. **신호 보기** — 네 명, 4주치 야근 시간과 온콜 호출 횟수.

   ```bash
   cd ~/team
   cat signals.csv
   ```

2. **위험 신호 찾기** — 한 주 튄 야근은 넘기고, 최근 2주 연속인지 본다. 온콜은 4주 합으로. 숫자는 판단이 아니라 대화를 시작할 이유다.

   ```bash
   cat test_signals.py
   ```

   편집기에서 `~/team/signals.py` 를 고치고 Ctrl+S:

   ```diff
   - def at_risk(rows):
   -     """번아웃 위험인 사람 이름들 (signals.csv 에 나온 순서대로).
   - 
   -     - 최근 2주(가장 큰 week 두 개) 모두 야근 OVERTIME_LIMIT 시간 이상, 또는
   -     - 4주 온콜 호출 합이 PAGES_LIMIT 회 이상
   -     """
   -     # TODO
   -     raise NotImplementedError('at_risk 를 채워 주세요')
   - 
   + def at_risk(rows):
   +     """번아웃 위험인 사람 이름들 (signals.csv 에 나온 순서대로).
   + 
   +     - 최근 2주(가장 큰 week 두 개) 모두 야근 OVERTIME_LIMIT 시간 이상, 또는
   +     - 4주 온콜 호출 합이 PAGES_LIMIT 회 이상
   +     """
   +     names = []
   +     for row in rows:
   +         if row['name'] not in names:
   +             names.append(row['name'])
   +     risky = []
   +     for name in names:
   +         weeks = sorted((r for r in rows if r['name'] == name), key=lambda r: r['week'])
   +         last_two = weeks[-2:]
   +         overtime = len(last_two) == 2 and all(r['overtime_h'] >= OVERTIME_LIMIT for r in last_two)
   +         pages = sum(r['pages'] for r in weeks) >= PAGES_LIMIT
   +         if overtime or pages:
   +             risky.append(name)
   +     return risky
   +
   ```

3. **누구와 먼저** — 박지훈(온콜 9회) · 김하늘(최근 2주 야근 13 · 16시간). 최유나는 들쭉날쭉하지만 연속은 아니다.

   ```bash
   python3 test_signals.py
   python3 signals.py
   ```

4. **1:1 준비** — 숫자로 이유를, 열린 질문으로 이야기를, 조정으로 행동을. 1:1 은 리드가 듣는 시간이다.

   ```bash
   cp ~/templates/one-on-one.md AGENDA.md
   ```

   편집기에서 `~/team/AGENDA.md` 를 고치고 Ctrl+S:

   ```diff
   - # 1:1 준비
   - 
   - ## 대상
   - (누구와 먼저 이야기하나)
   - 
   - ## 확인한 것
   - (숫자로 본 신호: 평가가 아니라 대화의 이유)
   - 
   - ## 질문
   - (열린 질문: "요즘 어때요?" 처럼 답이 정해지지 않은 것)
   - 
   - ## 조정
   - (리드가 바로 바꿔 줄 수 있는 것)
   - 
   + # 1:1 준비
   + 
   + ## 대상
   + 박지훈, 김하늘
   + 
   + ## 확인한 것
   + - 박지훈: 4주 온콜 호출 9회. 새벽 호출이 몰렸어요.
   + - 김하늘: 최근 2주 야근 13시간 · 16시간. 배치 장애 뒤로 계속 늘었어요.
   + 
   + ## 질문
   + - 요즘 일하면서 제일 힘든 게 뭐예요?
   + - 제가 덜어 줄 수 있는 게 있다면 뭘까요?
   + 
   + ## 조정
   + - 온콜 순번을 다시 짜서 박지훈님 다음 2주는 빼기
   + - 김하늘님 배치 리팩터링은 다음 스프린트로 미루고, 이번 주는 정시 퇴근
   +
   ```

<details><summary>단계별 힌트</summary>

- **signals.py 의 at_risk 를 완성해 test_signals.py 통과**: `cd ~/team` → `code signals.py`. 이름마다 week 순으로 정렬해서, 마지막 두 주가 모두 `OVERTIME_LIMIT` 이상이거나 `pages` 합이 `PAGES_LIMIT` 이상이면 위험. 이름은 파일에 처음 나온 순서대로. 그다음 `python3 test_signals.py`.
- **먼저 만날 사람의 1:1 준비 AGENDA.md (대상 · 확인한 것 · 질문 · 조정)**: `python3 signals.py` 로 누구인지 보고, `cp ~/templates/one-on-one.md AGENDA.md` → `code AGENDA.md`. 대상엔 위험 신호가 있는 사람만, 질문은 열린 질문(물음표)으로, 조정엔 리드가 바로 바꿀 수 있는 것을.

</details>

### [리드 4] 갚을 부채는 많고, 시간은 8일

`lead-tech-debt` · 리드 · Python · 기술 부채 · 맑은 출근길

> 팀이 "이거 때문에 느려요" 라고 적어 둔 기술 부채 여섯 개. 다음 스프린트 8일로 무엇을 먼저 갚을지 효율로 고르고, 큰 재작성을 왜 미루는지까지 제안한다.

**이름은 정확히:** `~/tech-debt/PROPOSAL.md`

**완료 조건 (게임이 판정하는 것)**

1. debt.py 의 score · choose 를 완성해 test_debt.py 통과
2. 팀의 부채 목록으로 순위 뽑기 (python3 debt.py debt.csv)
3. 상환 제안 PROPOSAL.md (고른 것 · 미루는 것과 이유 · 아끼는 시간)

**풀이**

1. **목록 보기** — 매달 가장 많은 시간을 잃는 건 TD-3 (40시간). 가장 "크게 보이는" 건 TD-2 재작성. 하지만 기준은 하루 들일 때 얼마나 돌려받나.

   ```bash
   cd ~/tech-debt
   cat debt.csv
   cat test_debt.py
   ```

2. **고르는 도구 완성** — 효율(시간/일) 높은 순으로, 예산에 들어가면 고르고 아니면 미룬다.

   편집기에서 `~/tech-debt/debt.py` 를 고치고 Ctrl+S:

   ```diff
   - def score(item):
   -     """고치는 데 하루 쓰면 한 달에 몇 시간을 아끼나 (월 손실 시간 ÷ 고치는 데 드는 일수)."""
   -     # TODO
   -     raise NotImplementedError('score 를 채워 주세요')
   - 
   - 
   - def choose(items, budget_days):
   -     """(고를 것, 미룰 것). 점수 높은 순으로 보며, 예산(일)에 들어가면 고르고 아니면 미룬다."""
   -     # TODO
   -     raise NotImplementedError('choose 를 채워 주세요')
   - 
   + def score(item):
   +     """고치는 데 하루 쓰면 한 달에 몇 시간을 아끼나 (월 손실 시간 ÷ 고치는 데 드는 일수)."""
   +     return item['hours_per_month'] / item['fix_days']
   + 
   + 
   + def choose(items, budget_days):
   +     """(고를 것, 미룰 것). 점수 높은 순으로 보며, 예산(일)에 들어가면 고르고 아니면 미룬다."""
   +     picked, skipped, used = [], [], 0
   +     for item in sorted(items, key=score, reverse=True):
   +         if used + item['fix_days'] <= budget_days:
   +             picked.append(item)
   +             used += item['fix_days']
   +         else:
   +             skipped.append(item)
   +     return picked, skipped
   +
   ```

3. **순위** — TD-1 (12시간/일) → TD-3 (10) → TD-4 (6) 를 갚으면 7일. TD-6 은 2일이라 예산을 넘고, TD-2 재작성은 0.75시간/일로 맨 끝.

   ```bash
   python3 test_debt.py
   python3 debt.py debt.csv
   ```

4. **제안 쓰기** — "재작성하고 싶다" 는 마음은 이해하되, 숫자로 왜 지금이 아닌지 말한다. 그리고 얻는 시간을 숫자로.

   ```bash
   cp ~/templates/tech-debt.md PROPOSAL.md
   ```

   편집기에서 `~/tech-debt/PROPOSAL.md` 를 고치고 Ctrl+S:

   ```diff
   - # 기술 부채 상환 제안 (다음 스프린트)
   - 
   - ## 고른 것
   - (항목 id 와 이유: 하루 고치면 한 달에 몇 시간 아끼나)
   - 
   - ## 미루는 것
   - (특히 큰 것은 왜 지금이 아닌지)
   - 
   - ## 기대 효과
   - (한 달에 아끼는 시간)
   - 
   + # 기술 부채 상환 제안 (다음 스프린트)
   + 
   + ## 고른 것
   + - TD-1 배포 스크립트 수동 단계: 2일 들여 매달 24시간 (하루당 12시간)
   + - TD-3 느린 통합 테스트: 4일 들여 매달 40시간 (하루당 10시간)
   + - TD-4 로그 포맷 정리: 1일 들여 매달 6시간
   + 예산 8일 중 7일.
   + 
   + ## 미루는 것
   + TD-2 레거시 앱 재작성은 매달 30시간을 잃지만 40일이 걸려요 (하루당 0.75시간). 지금은 손해예요. TD-6 · TD-5 는 다음 스프린트에.
   + 
   + ## 기대 효과
   + 한 달에 70시간 (팀원 한 명의 거의 2주) 을 돌려받아요.
   +
   ```

<details><summary>단계별 힌트</summary>

- **debt.py 의 score · choose 를 완성해 test_debt.py 통과**: `cd ~/tech-debt` → `code debt.py`. score 는 `item['hours_per_month'] / item['fix_days']`. choose 는 `sorted(items, key=score, reverse=True)` 를 돌며 예산에 들어가면 고르고 아니면 미뤄요. 그다음 `python3 test_debt.py`.
- **팀의 부채 목록으로 순위 뽑기 (python3 debt.py debt.csv)**: `python3 debt.py debt.csv` — 가장 손실이 큰 게 맨 위일까요?
- **상환 제안 PROPOSAL.md (고른 것 · 미루는 것과 이유 · 아끼는 시간)**: `cp ~/templates/tech-debt.md PROPOSAL.md` → `code PROPOSAL.md`. 고른 것엔 debt.py 가 "갚음" 으로 고른 id 를 모두, 미루는 것엔 TD-2 와 이유를, 기대 효과엔 고른 것들의 월 손실 시간 합을.

</details>

### [리드 5] "전부 실시간으로 해 주세요"

`lead-realtime-dashboard` · 리드 · 설계 · Kafka · 의사결정 · 맑은 출근길 · Dativus

> 대표님이 지연 알림과 매출을 모두 실시간으로 원한다. 화면마다 필요한 새로움을 따져, 몇 초가 중요한 지연 알림만 Kafka 로 스트리밍하고(최대 처리량으로 파티션 수를 정해 토픽을 만든다) 매출은 배치로 둔다. 결정을 ADR 로 남긴다.

**이름은 정확히:** `bus.delay`, `~/realtime-adr/ADR-012-realtime.md`

**완료 조건 (게임이 판정하는 것)**

1. 지연 알림 토픽 bus.delay 만들기 (최대 처리량에 맞는 파티션 수, 보존 1일)
2. ADR-012 쓰기: 화면마다 결정, 숫자 근거(처리량 · 파티션 · 두 비용), 대가, 재검토 조건

**풀이**

1. **요구 사항 나누기** — "실시간" 이 필요한 건 지연 알림뿐이다. 매출은 아침 회의 전에만 있으면 된다. 둘을 한 방식으로 정하면 하나는 못 맞추거나 돈을 버린다.

   ```bash
   cd ~/realtime-adr
   cat requirements.md
   cat costs.csv
   ```

2. **토픽 크기 정하기** — 5,400 ÷ 1,000 = 5.4 → 컨슈머 6개. 파티션이 6개보다 적으면 남는 컨슈머는 논다. 보존은 쓸모 있는 기간(하루)만.

   ```bash
   kafka-topics.sh --bootstrap-server localhost:9092 --create --topic bus.delay --partitions 6 --replication-factor 3 --config retention.ms=86400000
   kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic bus.delay
   ```

3. **ADR** — 결정만이 아니라 숫자 근거와 포기한 것, 다시 볼 조건을 남긴다. 반년 뒤 "왜 매출은 실시간이 아니냐" 는 질문에 이 문서가 답한다.

   편집기에서 `~/realtime-adr/ADR-012-realtime.md` 를 고치고 Ctrl+S:

   ```diff
   - # ADR-012: 실시간 대시보드
   - 
   - ## 상황
   - (무엇을 결정해야 하나, 왜 지금)
   - 
   - ## 결정
   - (화면마다 무엇으로 만드나)
   - 
   - ## 근거
   - (숫자로: 필요한 새로움 · 처리량 · 파티션 수 · 비용)
   - 
   - ## 대가
   - (이 결정으로 포기하는 것 · 위험)
   - 
   - ## 재검토 조건
   - (언제 다시 보나: 숫자로)
   - 
   + # ADR-012: 실시간 대시보드
   + 
   + ## 상황
   + 대표님이 지연 알림과 매출을 모두 실시간으로 원한다. 화면마다 필요한 새로움이 달라 하나로 정할 수 없다.
   + 
   + ## 결정
   + 버스 지연 알림만 Kafka 스트리밍(토픽 bus.delay)으로 만든다. 매출 대시보드는 지금의 DuckDB 배치를 그대로 쓴다.
   + 
   + ## 근거
   + - 지연 알림은 10초 안이어야 한다. 배치(5분)로는 못 맞춘다.
   + - 최대 초당 5,400건 / 컨슈머 하나 초당 1,000건 → 컨슈머 6개, 파티션 6개
   + - 보존은 하루면 된다 (retention.ms=86400000)
   + - 비용: 스트리밍 월 3,200,000원, 배치 월 400,000원. 매출까지 스트리밍으로 하면 아침 회의용 숫자에 8배를 쓴다.
   + 
   + ## 대가
   + - 스트리밍은 24시간 운영과 당직이 생긴다
   + - 두 방식을 같이 운영한다 (매출은 하루 늦게 본다)
   + 
   + ## 재검토 조건
   + 최대 처리량이 초당 9,000건을 넘으면 파티션을 늘린다. 경영진이 매출을 1시간 안에 봐야 하면 매출도 다시 본다.
   +
   ```

<details><summary>단계별 힌트</summary>

- **지연 알림 토픽 bus.delay 만들기 (최대 처리량에 맞는 파티션 수, 보존 1일)**: `cat ~/realtime-adr/requirements.md`. 최대 초당 5,400건 ÷ 컨슈머 하나 초당 1,000건 → 컨슈머 몇 개? 파티션은 그 이상이어야 다 같이 읽어요. `kafka-topics.sh --bootstrap-server localhost:9092 --create --topic bus.delay --partitions 6 --replication-factor 3 --config retention.ms=86400000`
- **ADR-012 쓰기: 화면마다 결정, 숫자 근거(처리량 · 파티션 · 두 비용), 대가, 재검토 조건**: `code ~/realtime-adr/ADR-012-realtime.md`. 결정에 "지연 알림은 Kafka 스트리밍, 매출은 배치". 근거에 5,400 · 6 · 3,200,000 · 400,000. 재검토 조건도 숫자로.

</details>

### 긴급 장애 (리드부터)

제한 시간 안에 풀면 보상, 못 풀면 다른 사람이 수습하고 10일 뒤 다시 납니다. 장애 중 메시지·힌트는 시간을 깎지 않습니다.

### [긴급 · Day 14~ · 10:07 발생 · 60분 안에] 다들 재시작만 누르고 있다 — 장애 지휘

`lead-incident-command` · 리드 · 장애 지휘 · 맑은 출근길

> 출근길 앱이 멈췄는데 세 명이 각자 서버를 재시작하고 있다. 리드는 직접 고치지 않는다. 원인을 짚고, 역할을 나누고, 상황을 한 곳에 공유한다.

**이름은 정확히:** `~/incident/INC-1207/STATUS.md`

**완료 조건 (게임이 판정하는 것)**

1. 상황 공유 STATUS.md (원인 추정 · 역할 · 재시작 중지 · 다음 업데이트 시각)

**풀이**

1. **무슨 일인지 보기** — API 가 아니라 DB 락이 원인: 아침 정리 배치(pid 4182)가 reports 를 21분째 잡고 있다. 재시작은 소용이 없고, 세 명이 동시에 눌러 더 나빠지고 있다.

   ```bash
   cd ~/incident/INC-1207
   cat alerts.log
   cat chat.log
   cat oncall.md
   ```

2. **상황 공유** — 지휘는 직접 고치지 않는다. 원인 조사 · 복구 · 소통을 온콜표대로 한 사람씩, 하지 말 일(각자 재시작)을 분명히, 다음 업데이트 시각을 약속한다.

   ```bash
   cp ~/templates/incident-status.md STATUS.md
   ```

   편집기에서 `~/incident/INC-1207/STATUS.md` 를 고치고 Ctrl+S:

   ```diff
   - # 장애 상황 공유: INC-1207
   - 
   - ## 상황
   - (지금 사용자가 겪는 일 · 영향 · 추정 원인)
   - 
   - ## 역할
   - (지휘 / 원인 조사 / 복구 / 소통 — 각각 한 사람씩 이름으로)
   - 
   - ## 지시
   - (지금 당장 모두가 할 일과 하지 말 일)
   - 
   - ## 다음 업데이트
   - (몇 시 몇 분에 다시 공유하나)
   - 
   + # 장애 상황 공유: INC-1207
   + 
   + ## 상황
   + 10:02 부터 출근길 지연 조회 실패율 38%. API 가 DB 커넥션을 다 써 버렸고, 원인은 reports 테이블을 21분째 잡고 있는 정리 배치(pid 4182)의 락으로 보임.
   + 
   + ## 역할
   + - 지휘: 나 (리드)
   + - 원인 조사: 윤성호 책임 — pid 4182 락 확인, 필요하면 해당 쿼리 중단
   + - 복구: 오태식 책임 — 락이 풀린 뒤 commute-api 재시작은 오태식 책임 한 명만
   + - 소통: 이서준 — 앱 공지 · 고객센터에 상황 공유, 30분마다 갱신
   + 
   + ## 지시
   + - 지금부터 각자 재시작 중지. 재시작은 오태식 책임만 합니다.
   + - 김하늘님은 배치를 다시 돌리지 말고 윤성호 책임에게 무엇을 돌렸는지 공유해 주세요.
   + - 이 채널 밖에서 따로 결정하지 않기.
   + 
   + ## 다음 업데이트
   + 10:30
   +
   ```

<details><summary>단계별 힌트</summary>

- **상황 공유 STATUS.md (원인 추정 · 역할 · 재시작 중지 · 다음 업데이트 시각)**: `cd ~/incident/INC-1207` → `cat alerts.log` · `cat chat.log` · `cat oncall.md`. `cp ~/templates/incident-status.md STATUS.md` → `code STATUS.md`. 원인은 락(pid 4182)을 쥔 배치. 원인 조사는 DB 온콜, 복구(재시작)는 서버 온콜 한 명, 소통은 공지 담당. 지시엔 "각자 재시작 중지", 다음 업데이트엔 시각(예: 10:30).

</details>

### 진급 심사: 리드 → CTO

**요건**

- 리드 업무 모두 완료
- 긴급 장애 8건 이상 해결
- 교과서 28장 이상 익힘
- 두 상사 모두 호감도 80 이상
- 연봉 평가 4회 이상 · 최근 A 이상
- 캡스톤 대회 3회 이상 참가
- 근무 240일 이상

### [진급 과제] ADR-007: 빌려 쓸까, 직접 돌릴까

`cto-build-vs-buy` · 리드 · Python · 기술 전략 · Dativus

> CTO 는 코드를 고치지 않고 결정을 남긴다. 챗봇 기본 LLM 을 외부 Groq 로 둘지 사내 Ollama 로 옮길지, 비용을 숫자로 계산하고 결정 기록(ADR)을 쓴다.

**이름은 정확히:** `~/adr/ADR-007-llm.md`

**완료 조건 (게임이 판정하는 것)**

1. cost.py 의 monthly_cost · break_even 을 완성해 test_cost.py 통과
2. 결정 기록 ADR-007-llm.md (결정 · 숫자 근거 · 대가 · 재검토 조건)

**풀이**

1. **판을 보기** — Groq 는 고정비 0 · 1천 건당 1,800원. Ollama 는 월 240만 원 고정 · 1천 건당 150원. 지금 월 120만 건, 내년 300만 건.

   ```bash
   cd ~/adr
   cat costs.csv
   cat traffic.csv
   ```

2. **비용 계산** — 고정비 + 변동비. 손익분기 = 고정비 차이 ÷ 건당 비용 차이.

   ```bash
   cat test_cost.py
   ```

   편집기에서 `~/adr/cost.py` 를 고치고 Ctrl+S:

   ```diff
   - def monthly_cost(option, requests):
   -     """한 달 비용(원). option 은 load_costs() 의 한 줄."""
   -     # TODO: 고정비 + (요청 수 / 1000) × 1천 건당 비용. 반올림해서 정수로.
   -     raise NotImplementedError('monthly_cost 를 채워 주세요')
   - 
   - 
   - def break_even(a, b):
   -     """두 선택지의 한 달 비용이 같아지는 요청 수 (반올림 정수)."""
   -     # TODO: a.fixed + x/1000 × a.per_1k = b.fixed + x/1000 × b.per_1k 를 x 에 대해 풀기
   -     raise NotImplementedError('break_even 을 채워 주세요')
   - 
   + def monthly_cost(option, requests):
   +     """한 달 비용(원). option 은 load_costs() 의 한 줄."""
   +     return option['fixed'] + round(requests / 1000 * option['per_1k'])
   + 
   + 
   + def break_even(a, b):
   +     """두 선택지의 한 달 비용이 같아지는 요청 수 (반올림 정수)."""
   +     return round((b['fixed'] - a['fixed']) / (a['per_1k'] - b['per_1k']) * 1000)
   +
   ```

3. **숫자 보기** — 지금은 Groq 216만 원 < Ollama 258만 원. 내년엔 Groq 540만 원 > Ollama 285만 원. 손익분기 월 1,454,545건.

   ```bash
   python3 test_cost.py
   python3 cost.py
   ```

4. **결정 남기기** — "지금은 Groq, 손익분기를 넘으면 Ollama". 좋은 결정 기록은 언제 결정을 바꿀지까지 숫자로 남긴다.

   ```bash
   cp ~/templates/adr.md ADR-007-llm.md
   ```

   편집기에서 `~/adr/ADR-007-llm.md` 를 고치고 Ctrl+S:

   ```diff
   - # ADR-007: 챗봇 기본 LLM
   - 
   - ## 상황
   - (무엇을 결정해야 하나, 왜 지금)
   - 
   - ## 결정
   - (무엇을 고르나)
   - 
   - ## 근거
   - (숫자로: 지금과 내년의 비용)
   - 
   - ## 대가
   - (이 결정으로 포기하는 것 · 위험)
   - 
   - ## 재검토 조건
   - (언제 이 결정을 다시 보나: 숫자로)
   - 
   + # ADR-007: 챗봇 기본 LLM
   + 
   + ## 상황
   + 챗봇은 Groq 를 기본으로 쓰고 장애 때만 사내 Ollama 로 넘어간다. 트래픽이 내년 2.5배로 늘 전망이라 기본을 바꿀지 정해야 한다.
   + 
   + ## 결정
   + 지금은 Groq 를 기본으로 유지하고 Ollama 는 폴백으로 둔다. 트래픽이 손익분기를 넘으면 Ollama 를 기본으로 바꾼다.
   + 
   + ## 근거
   + - 지금 월 1,200,000건: Groq 2,160,000원 · Ollama 2,580,000원 → Groq 가 싸다
   + - 내년 월 3,000,000건: Groq 5,400,000원 · Ollama 2,850,000원 → Ollama 가 싸다
   + 
   + ## 대가
   + - Groq 기본: 외부 장애 · 가격 변경에 묶인다 (폴백으로 완화)
   + - Ollama 전환 시: GPU 서버 운영 인력과 모델 업데이트를 우리가 책임진다
   + 
   + ## 재검토 조건
   + 월 요청이 손익분기 1,454,545건을 넘으면 (분기마다 확인) Ollama 기본 전환을 다시 결정한다.
   +
   ```

<details><summary>단계별 힌트</summary>

- **cost.py 의 monthly_cost · break_even 을 완성해 test_cost.py 통과**: `cd ~/adr` → `code cost.py`. 한 달 비용 = `option['fixed'] + round(requests / 1000 * option['per_1k'])`. 손익분기는 두 식을 같게 놓고 풀어요: `round((b['fixed'] - a['fixed']) / (a['per_1k'] - b['per_1k']) * 1000)`. 그다음 `python3 test_cost.py`.
- **결정 기록 ADR-007-llm.md (결정 · 숫자 근거 · 대가 · 재검토 조건)**: `python3 cost.py` 로 지금 · 내년 비용과 손익분기를 보고, `cp ~/templates/adr.md ADR-007-llm.md` → `code ADR-007-llm.md`. 근거엔 네 비용을 모두, 재검토 조건엔 손익분기 요청 수를 적어요.

</details>

**면접 (좋은 답에 ✅, 게임에서는 보기 순서가 바뀔 수 있으니 문장으로 고르세요)**

1. 새 기술이 유행이다. 팀원들이 전부 갈아타자고 해. CTO 로서 어떻게 판단할 거야?
   - ✅ 우리 문제를 실제로 줄이는지 작은 범위로 시험해 보고, 비용 · 운영 부담 · 채용까지 따져서 결정하겠습니다.
   - ✗ 최신 기술을 써야 인재가 오니 바로 갈아타겠습니다.
   - ✗ 검증 안 된 건 절대 안 씁니다.
2. 고객 개인정보가 유출됐을 수도 있어요. 아직 확실하지 않아요. 어떻게 할래요?
   - ✅ 확인과 차단을 동시에 진행하고, 규정에 맞춰 경영진 · 고객에게 아는 만큼 빠르게 알리고 계속 갱신할게요.
   - ✗ 확실해질 때까지 아무에게도 말하지 않을게요.
   - ✗ 보안팀 일이니 보안팀에 맡길게요.
3. 채용이 급하다. 실력은 좋은데 팀과 자주 부딪혔다는 평판의 지원자가 있어. 뽑을 거야?
   - ✅ 급해도 기준은 낮추지 않겠습니다. 평판을 구체적으로 확인하고, 협업이 맞지 않으면 뽑지 않겠습니다.
   - ✗ 실력이 제일 중요하니 바로 뽑겠습니다.
   - ✗ 급하니 일단 뽑고 안 맞으면 내보내겠습니다.
4. 마지막 질문이에요. 3년 뒤 다티부스 개발 조직이 어떤 모습이면 좋겠어요?
   - ✅ 장애가 나도 누구 하나에게 기대지 않고, 신입이 와도 런북과 리뷰로 빠르게 자라는 조직이요. 결정은 기록으로 남고요.
   - ✗ 제가 모든 결정을 직접 내리는 조직이요.
   - ✗ 최신 기술을 가장 많이 쓰는 조직이요.

## CTO 단계

이 직급이 되면 업무 없는 아침마다 순서대로 하나씩 나옵니다.

### [CTO 1] 에러 예산: 어디를 멈춰 세우나

`cto-error-budget` · CTO · Python · SRE · 맑은 출근길

> 11월 장애 기록이 올라왔다. 서비스마다 약속한 가용성(SLO)과 비교해 에러 예산을 다 쓴 서비스만 기능 배포를 멈추고, 나머지는 계속 달리게 결정한다.

**이름은 정확히:** `~/slo/DECISION.md`

**완료 조건 (게임이 판정하는 것)**

1. slo.py 의 availability · budget_left 를 완성해 test_slo.py 통과
2. 11월 장애 기록으로 서비스별 예산 보기 (python3 slo.py downtime-2026-11.csv)
3. 결정 DECISION.md (숫자 · 동결 · 계속 · 해제 조건)

**풀이**

1. **약속과 기록 보기** — commute-app · weather-api 는 99.9%, 관리자(admin)는 99.5% 를 약속했어요. 한 달 43,200분 중 99.9% 면 43.2분까지 멈춰도 돼요.

   ```bash
   cd ~/slo
   cat slo.csv
   cat downtime-2026-11.csv
   ```

2. **계산기 완성** — 에러 예산은 "약속 안에서 멈춰도 되는 시간". 남은 예산이 음수면 약속을 어긴 거예요.

   편집기에서 `~/slo/slo.py` 를 고치고 Ctrl+S:

   ```diff
   - def availability(total_minutes, down_minutes):
   -     """가용성(%): 전체 시간 중 서비스가 살아 있던 비율."""
   -     # TODO
   -     raise NotImplementedError('availability 를 채워 주세요')
   - 
   - 
   - def budget_left(slo_percent, total_minutes, down_minutes):
   -     """남은 에러 예산(분). 예산 = 전체 시간 × (1 - SLO). 다 쓰고 넘치면 음수."""
   -     # TODO
   -     raise NotImplementedError('budget_left 를 채워 주세요')
   - 
   + def availability(total_minutes, down_minutes):
   +     """가용성(%): 전체 시간 중 서비스가 살아 있던 비율."""
   +     return (total_minutes - down_minutes) / total_minutes * 100
   + 
   + 
   + def budget_left(slo_percent, total_minutes, down_minutes):
   +     """남은 에러 예산(분). 예산 = 전체 시간 × (1 - SLO). 다 쓰고 넘치면 음수."""
   +     return total_minutes * (1 - slo_percent / 100) - down_minutes
   +
   ```

3. **예산 보기** — commute-app 은 60분 멈춰 16.8분 초과. admin 은 75분으로 가장 길지만 예산 216분 안이에요. 숫자가 큰 곳이 아니라 약속을 넘은 곳을 멈춰요.

   ```bash
   python3 test_slo.py
   python3 slo.py downtime-2026-11.csv
   ```

4. **결정 남기기** — 동결은 벌이 아니라 "안정화에 시간을 쓰자" 는 합의예요. 언제 풀지까지 정해야 팀이 기다릴 수 있어요.

   ```bash
   cp ~/templates/slo-decision.md DECISION.md
   ```

   편집기에서 `~/slo/DECISION.md` 를 고치고 Ctrl+S:

   ```diff
   - # 11월 에러 예산 결정
   - 
   - ## 숫자
   - (서비스마다 가용성 %와 남은 예산(분))
   - 
   - ## 동결
   - (새 기능 배포를 멈추고 안정화만 할 서비스)
   - 
   - ## 계속
   - (평소대로 배포할 서비스와 이유)
   - 
   - ## 해제 조건
   - (동결을 언제 푸나)
   - 
   + # 11월 에러 예산 결정
   + 
   + ## 숫자
   + - commute-app: 가용성 99.86%, 예산 43.2분 중 60분 사용 → 16.8분 초과
   + - weather-api: 가용성 99.95%, 23.2분 남음
   + - admin: 가용성 99.83%, SLO 99.5% 라 예산 216분 중 141분 남음
   + 
   + ## 동결
   + commute-app. 12월 첫 2주는 새 기능 배포를 멈추고 배포 롤백 · 메모리 누수 재발 방지만 한다.
   + 
   + ## 계속
   + weather-api, admin. 장애 시간이 가장 긴 건 admin 이지만 약속(99.5%) 안이다.
   + 
   + ## 해제 조건
   + 배포 후 자동 롤백과 메모리 경보가 들어가고, 2주 동안 commute-app 장애 0분이면 푼다.
   +
   ```

<details><summary>단계별 힌트</summary>

- **slo.py 의 availability · budget_left 를 완성해 test_slo.py 통과**: `cd ~/slo` → `code slo.py`. 가용성 = `(total - down) / total * 100`. 남은 예산 = `total * (1 - slo / 100) - down`. 그다음 `python3 test_slo.py`.
- **11월 장애 기록으로 서비스별 예산 보기 (python3 slo.py downtime-2026-11.csv)**: `python3 slo.py downtime-2026-11.csv` — 장애 시간이 가장 긴 서비스가 예산을 넘었을까요? SLO 가 서비스마다 달라요.
- **결정 DECISION.md (숫자 · 동결 · 계속 · 해제 조건)**: `cp ~/templates/slo-decision.md DECISION.md` → `code DECISION.md`. 숫자엔 세 서비스의 가용성(소수 둘째 자리)과 초과한 분을, 동결엔 예산을 넘긴 서비스만, 계속엔 나머지를 적어요.

</details>

### [CTO 2] 클라우드 청구서 30% 줄이기

`cto-cloud-cost` · CTO · SQL · 비용 관리 · Dativus · **SQL 콘솔에서 진행**

> 대표가 클라우드 비용 30% 절감을 요청했다. 서버 목록을 팀별로 보고, 놀고 있는 서버를 멈추되 재해 복구용 대기 서버는 남겨 둔다.

**이름은 정확히:** `cloud_servers`

**완료 조건 (게임이 판정하는 것)**

1. 팀별 한 달 비용 보기 (많이 쓰는 팀부터)
2. 놀고 있는 서버(CPU 5% 미만)만 멈추기, 재해 복구(dr) 대기 서버는 빼고
3. 멈춘 서버로 한 달에 얼마 아끼는지 합계 내기

**풀이**

1. **어디에 돈이 나가나** — 플랫폼팀이 가장 많이 쓰는데, 그중 gpu-trial 한 대가 월 240만 원이에요. 지난번 Ollama 시험용으로 켜 둔 서버예요.

   ```sql
   SELECT team, sum(monthly_cost) AS cost FROM cloud_servers GROUP BY team ORDER BY cost DESC;
   ```

2. **노는 서버 찾기** — 여섯 대가 놀고 있지만 dr 두 대는 장애 때 넘어갈 대기 서버예요. 평소에 노는 게 정상이고, 끄면 재해 때 갈 곳이 없어요.

   ```sql
   SELECT name, role, cpu_avg, monthly_cost FROM cloud_servers WHERE cpu_avg < 5 ORDER BY monthly_cost DESC;
   ```

3. **멈추기** — 지우지 않고 멈춰요. 누가 "그거 쓰는데요" 하면 바로 다시 켤 수 있게.

   ```sql
   UPDATE cloud_servers SET status = 'stopped' WHERE cpu_avg < 5 AND role <> 'dr';
   ```

4. **얼마나 아꼈나** — 월 360만 원, 청구서의 34.6% 예요. 대표가 말한 30% 를 넘었고, 대기 서버는 그대로예요.

   ```sql
   SELECT sum(monthly_cost) AS saved, round(100.0 * sum(monthly_cost) / (SELECT sum(monthly_cost) FROM cloud_servers), 1) AS pct FROM cloud_servers WHERE status = 'stopped';
   ```

<details><summary>단계별 힌트</summary>

- **팀별 한 달 비용 보기 (많이 쓰는 팀부터)**: `SELECT team, sum(monthly_cost) FROM cloud_servers GROUP BY team ORDER BY 2 DESC;`
- **놀고 있는 서버(CPU 5% 미만)만 멈추기, 재해 복구(dr) 대기 서버는 빼고**: 먼저 `SELECT * FROM cloud_servers WHERE cpu_avg < 5;` 로 보고, `UPDATE cloud_servers SET status = 'stopped' WHERE cpu_avg < 5 AND role <> 'dr';`. 지우지(DELETE) 말고 멈춰요.
- **멈춘 서버로 한 달에 얼마 아끼는지 합계 내기**: `SELECT sum(monthly_cost) FROM cloud_servers WHERE status = 'stopped';` 전체 합계와 비교하면 몇 %인지 나와요.

</details>

### [CTO 3] 내년 로드맵: 대표님 아이디어를 거절하기

`cto-roadmap` · CTO · Python · 제품 전략 · 맑은 출근길

> 내년 상반기에 만들 수 있는 건 8인월. 여섯 개 아이디어를 RICE 점수로 줄 세워 고르고, 점수가 낮은 대표님의 아이디어는 이유와 대안을 붙여 정중히 뺀다.

**이름은 정확히:** `~/roadmap/ROADMAP-2027-H1.md`

**완료 조건 (게임이 판정하는 것)**

1. rice.py 의 rice · plan 을 완성해 test_rice.py 통과
2. 여섯 아이디어 줄 세우기 (python3 rice.py ideas.csv)
3. 로드맵 ROADMAP-2027-H1.md (한다 · 하지 않는다 · 팀에게)

**풀이**

1. **아이디어 보기** — R-5 메타버스 사옥은 영향이 3(최대)이지만 도달 2,000명 · 확신 0.5 · 8인월. 상반기 전부를 써야 해요.

   ```bash
   cd ~/roadmap
   cat ideas.csv
   cat test_rice.py
   ```

2. **점수 계산기 완성** — RICE: 몇 명에게(R), 얼마나 크게(I), 얼마나 확실히(C), 얼마나 들여서(E).

   편집기에서 `~/roadmap/rice.py` 를 고치고 Ctrl+S:

   ```diff
   - def rice(idea):
   -     """RICE 점수 = 도달(reach) × 영향(impact) × 확신(confidence) ÷ 노력(effort)."""
   -     # TODO
   -     raise NotImplementedError('rice 를 채워 주세요')
   - 
   - 
   - def plan(ideas, capacity):
   -     """(할 것, 안 할 것). 점수 높은 순으로 보며, 남은 인월(capacity)에 들어가면 하고 아니면 뺀다."""
   -     # TODO
   -     raise NotImplementedError('plan 을 채워 주세요')
   - 
   + def rice(idea):
   +     """RICE 점수 = 도달(reach) × 영향(impact) × 확신(confidence) ÷ 노력(effort)."""
   +     return idea['reach'] * idea['impact'] * idea['confidence'] / idea['effort']
   + 
   + 
   + def plan(ideas, capacity):
   +     """(할 것, 안 할 것). 점수 높은 순으로 보며, 남은 인월(capacity)에 들어가면 하고 아니면 뺀다."""
   +     picked, skipped, used = [], [], 0
   +     for idea in sorted(ideas, key=rice, reverse=True):
   +         if used + idea['effort'] <= capacity:
   +             picked.append(idea)
   +             used += idea['effort']
   +         else:
   +             skipped.append(idea)
   +     return picked, skipped
   +
   ```

3. **줄 세우기** — R-4 (25,000) → R-1 (16,000) → R-3 (12,000) 로 7인월. R-6 은 2인월이라 넘고, R-5 는 375 로 맨 끝.

   ```bash
   python3 test_rice.py
   python3 rice.py ideas.csv
   ```

4. **로드맵 쓰기** — 윗사람의 아이디어를 뺄 때는 숫자와 함께 "언제, 어떻게라면 해 볼 수 있는지" 를 같이 내밀어요.

   ```bash
   cp ~/templates/roadmap.md ROADMAP-2027-H1.md
   ```

   편집기에서 `~/roadmap/ROADMAP-2027-H1.md` 를 고치고 Ctrl+S:

   ```diff
   - # 2027 상반기 로드맵
   - 
   - ## 한다
   - (id 와 이유)
   - 
   - ## 하지 않는다
   - (특히 누군가 꼭 하고 싶어 하는 것은 왜 지금이 아닌지)
   - 
   - ## 팀에게
   - (이 로드맵을 팀에 한두 문장으로)
   - 
   + # 2027 상반기 로드맵
   + 
   + ## 한다
   + - R-4 앱 첫 화면 속도 개선: 1인월로 5만 명 (RICE 25,000)
   + - R-1 출근길 알림 개인화: RICE 16,000
   + - R-3 지하철 혼잡도 연동: RICE 12,000
   + 8인월 중 7인월.
   + 
   + ## 하지 않는다
   + R-5 메타버스 사옥은 8인월로 상반기 전부를 쓰는데 도달이 2,000명이고 확신이 낮아요 (RICE 375). 대표님께는 하반기에 작은 시험(1인월)으로 수요부터 확인하자고 제안한다. R-6 · R-2 는 하반기 후보.
   + 
   + ## 팀에게
   + 상반기는 "매일 쓰는 사람이 바로 느끼는 것" 세 가지에 집중합니다. 빼는 것도 숫자로 정했어요.
   +
   ```

<details><summary>단계별 힌트</summary>

- **rice.py 의 rice · plan 을 완성해 test_rice.py 통과**: `cd ~/roadmap` → `code rice.py`. rice 는 `idea['reach'] * idea['impact'] * idea['confidence'] / idea['effort']`. plan 은 `sorted(ideas, key=rice, reverse=True)` 를 돌며 인월에 들어가면 하고 아니면 빼요. 그다음 `python3 test_rice.py`.
- **여섯 아이디어 줄 세우기 (python3 rice.py ideas.csv)**: `python3 rice.py ideas.csv` — 영향이 가장 큰 아이디어가 맨 위일까요?
- **로드맵 ROADMAP-2027-H1.md (한다 · 하지 않는다 · 팀에게)**: `cp ~/templates/roadmap.md ROADMAP-2027-H1.md` → `code ROADMAP-2027-H1.md`. 한다엔 rice.py 가 "한다" 로 고른 id 를 모두, 하지 않는다엔 R-5 와 이유 · 대안을, 팀에게엔 한두 문장을.

</details>

## 블랙기업 경로 전용 업무

블랙기업(자회사) 루트에서만, 각 직급 업무 전에 두 개씩 나옵니다.

### [블랙 · 인턴] 금요일까지 전부 다

`black-crunch-schedule` · 인턴 · Linux · 다티부스 솔루션즈

> 일감 여섯 개의 추정 시간을 더해 보여 주고, 이번 주에 할 일과 다음 주로 넘길 일을 나눈다.

**이름은 정확히:** `~/black/black-crunch-schedule`

**완료 조건 (게임이 판정하는 것)**

1. 추정 시간 합 → answers/total.txt
2. 우선순위 1~3 일감 이름 → this-week.txt
3. 나머지 일감 이름 → next-week.txt

**풀이**

1. **추정 시간 합 → answers/total.txt** — 64시간. 한 사람의 한 주(40시간)를 훌쩍 넘어요. 이 숫자 하나가 "못 해요" 보다 힘이 세요.

   ```bash
   cd black/black-crunch-schedule
   awk '{s += $3} END {print s}' tasks.txt > answers/total.txt
   ```

2. **우선순위 1~3 일감 이름 → this-week.txt** — 세 개를 더하면 28시간. 한 주 안에 들어가요.

   ```bash
   awk '$1 <= 3 {print $2}' tasks.txt > this-week.txt
   ```

3. **나머지 일감 이름 → next-week.txt** — 넘길 일을 적어 두면 "안 한다" 가 아니라 "다음 주에 한다" 가 돼요.

   ```bash
   awk '$1 > 3 {print $2}' tasks.txt > next-week.txt
   ```

<details><summary>단계별 힌트</summary>

- **추정 시간 합 → answers/total.txt**: 셋째 열을 더해요: `awk '{s += $3} END {print s}' tasks.txt`
- **우선순위 1~3 일감 이름 → this-week.txt**: 첫째 열이 3 이하인 줄의 둘째 열: `awk '$1 <= 3 {print $2}' tasks.txt`
- **나머지 일감 이름 → next-week.txt**: `awk '$1 > 3 {print $2}' tasks.txt > next-week.txt`

</details>

### [블랙 · 인턴] 몰래 바뀐 요구사항

`black-silent-spec` · 인턴 · Git · 다티부스 솔루션즈

> "오타 수정" 이라는 커밋에 숨어 바뀐 포인트 정책을 찾아 CHANGELOG.md 에 적고 main 에 커밋한다.

**이름은 정확히:** `~/black/black-silent-spec`, `CHANGELOG.md`

**완료 조건 (게임이 판정하는 것)**

1. 정책을 바꾼 커밋의 메시지 → answers/commit.txt
2. CHANGELOG.md 에 두 줄: "- 적립률 1% → 3%", "- 유효기간 12개월 → 6개월"
3. CHANGELOG.md 를 main 에 커밋

**풀이**

1. **정책을 바꾼 커밋의 메시지 → answers/commit.txt** — "오타 수정" 이라더니 적립률 1% → 3%, 유효기간 12 → 6개월. 메시지만 믿으면 못 찾아요.

   ```bash
   cd black/black-silent-spec
   git log --oneline
   git show HEAD~1
   echo "chore: 오타 수정" > answers/commit.txt
   ```

2. **CHANGELOG.md 에 두 줄: "- 적립률 1% → 3%", "- 유효기간 12개월 → 6개월"** — 무엇이 무엇으로 바뀌었는지, 숫자 그대로.

   ```bash
   echo "- 적립률 1% → 3%" > CHANGELOG.md
   echo "- 유효기간 12개월 → 6개월" >> CHANGELOG.md
   ```

3. **CHANGELOG.md 를 main 에 커밋** — 다음에 누가 정책을 바꾸면, 여기에 한 줄 더 쓰게 돼요.

   ```bash
   git add CHANGELOG.md
   git commit -m "docs: 포인트 정책 변경 기록"
   ```

<details><summary>단계별 힌트</summary>

- **정책을 바꾼 커밋의 메시지 → answers/commit.txt**: `git log --oneline` 에서 하나씩 `git show <해시>` 로 열어 spec/points.md 가 바뀐 커밋을 찾아요.
- **CHANGELOG.md 에 두 줄: "- 적립률 1% → 3%", "- 유효기간 12개월 → 6개월"**: `echo "- 적립률 1% → 3%" > CHANGELOG.md` 다음 줄은 `>>` 로 덧붙여요.
- **CHANGELOG.md 를 main 에 커밋**: `git add CHANGELOG.md` → `git commit -m "docs: 포인트 정책 변경 기록"`

</details>

### [블랙 · 주니어] 밤 11시 배포

`black-night-deploy` · 주니어 · Git · 다티부스 솔루션즈

> 지금 운영 버전을 확인해 되돌릴 태그를 적고, 새 버전에 v2.3.0 태그를 단 뒤 RUNBOOK.md 를 남긴다.

**이름은 정확히:** `~/black/black-night-deploy`, `v2.3.0`, `RUNBOOK.md`

**완료 조건 (게임이 판정하는 것)**

1. 지금 운영 중인 버전(가장 최근 태그) → answers/rollback.txt
2. main 의 마지막 커밋에 v2.3.0 태그
3. RUNBOOK.md: "배포 v2.3.0", "되돌리기 v2.2.1" 두 줄

**풀이**

1. **지금 운영 중인 버전(가장 최근 태그) → answers/rollback.txt** — 문제가 생기면 돌아갈 곳: v2.2.1.

   ```bash
   cd black/black-night-deploy
   git tag
   git log --oneline
   echo v2.2.1 > answers/rollback.txt
   ```

2. **main 의 마지막 커밋에 v2.3.0 태그** — 태그는 이름표예요. 나중에 "그때 그 버전" 을 정확히 가리켜요.

   ```bash
   git tag v2.3.0
   ```

3. **RUNBOOK.md: "배포 v2.3.0", "되돌리기 v2.2.1" 두 줄** — 새벽에 깨어난 다음 사람이 읽고 바로 움직일 수 있게.

   ```bash
   echo "배포 v2.3.0" > RUNBOOK.md
   echo "되돌리기 v2.2.1" >> RUNBOOK.md
   ```

<details><summary>단계별 힌트</summary>

- **지금 운영 중인 버전(가장 최근 태그) → answers/rollback.txt**: `git tag` 로 태그 목록을 보고, 가장 최근 것을 `echo` 로 적어요.
- **main 의 마지막 커밋에 v2.3.0 태그**: main 에서 `git tag v2.3.0`
- **RUNBOOK.md: "배포 v2.3.0", "되돌리기 v2.2.1" 두 줄**: `echo "배포 v2.3.0" > RUNBOOK.md`, 다음 줄은 `>>`

</details>

### [블랙 · 주니어] 없던 일이 된 야근

`black-overtime-ledger` · 주니어 · SQL · 다티부스 솔루션즈 · **SQL 콘솔에서 진행**

> 퇴근 기록에서 21시 넘어 나간 날을 사람별로 세는 뷰를 만들고, 3일 이상인 사람의 대체휴가 표를 만든다.

**이름은 정확히:** `black_late_days`, `black_comp_leave`

**완료 조건 (게임이 판정하는 것)**

1. 뷰 black_late_days(name, days): 21시 넘어 퇴근한 날 수, 많은 순(같으면 이름순)
2. 표 black_comp_leave(name, days): 야근 3일 이상인 사람만

**풀이**

1. **뷰 black_late_days(name, days): 21시 넘어 퇴근한 날 수, 많은 순(같으면 이름순)** — 유나 4일, 지훈 3일, 태식 2일. 시각은 'HH:MM' 글자라서 그대로 비교해도 순서가 맞아요.

   ```sql
   CREATE VIEW black_late_days AS SELECT name, COUNT(*) AS days FROM black_timesheet WHERE out_time > '21:00' GROUP BY name ORDER BY days DESC, name;
   SELECT * FROM black_late_days;
   ```

2. **표 black_comp_leave(name, days): 야근 3일 이상인 사람만** — 뷰를 표의 재료로 쓰면, 기준(21시 · 3일)이 바뀌어도 고칠 곳이 한 군데예요.

   ```sql
   CREATE TABLE black_comp_leave AS SELECT name, days FROM black_late_days WHERE days >= 3;
   ```

<details><summary>단계별 힌트</summary>

- **뷰 black_late_days(name, days): 21시 넘어 퇴근한 날 수, 많은 순(같으면 이름순)**: `CREATE VIEW black_late_days AS SELECT name, COUNT(*) AS days FROM black_timesheet WHERE out_time > '21:00' GROUP BY name ORDER BY days DESC, name;`
- **표 black_comp_leave(name, days): 야근 3일 이상인 사람만**: `CREATE TABLE black_comp_leave AS SELECT name, days FROM black_late_days WHERE days >= 3;`

</details>

### [블랙 · 미들] 토요일 밤의 핫픽스

`black-weekend-hotfix` · 미들 · Git · 다티부스 솔루션즈

> 리뷰 없이 주말에 들어간 "핫픽스" 만 git revert 로 되돌리고, 짧은 회고 postmortem.md 를 main 에 커밋한다.

**이름은 정확히:** `~/black/black-weekend-hotfix`, `postmortem.md`

**완료 조건 (게임이 판정하는 것)**

1. "hotfix: 주말 긴급 수정" 만 되돌리기 (기록은 남기고, 쿠폰 커밋은 살리고)
2. postmortem.md: "원인: 리뷰 없이 주말에 retry = 0 으로 바꿈", "조치: 그 커밋을 revert"
3. postmortem.md 를 main 에 커밋

**풀이**

1. **"hotfix: 주말 긴급 수정" 만 되돌리기 (기록은 남기고, 쿠폰 커밋은 살리고)** — retry 가 다시 3. 잘못된 커밋도, 되돌린 커밋도 기록에 남아요.

   ```bash
   cd black/black-weekend-hotfix
   git log --oneline
   git revert HEAD~1
   cat conf/order.conf
   ```

2. **postmortem.md: "원인: 리뷰 없이 주말에 retry = 0 으로 바꿈", "조치: 그 커밋을 revert"** — 누가 했는지가 아니라 무엇이 왜 일어났는지.

   ```bash
   echo "원인: 리뷰 없이 주말에 retry = 0 으로 바꿈" > postmortem.md
   echo "조치: 그 커밋을 revert" >> postmortem.md
   ```

3. **postmortem.md 를 main 에 커밋** — 회고가 저장소에 있으면 다음 사람이 같은 실수를 안 해요.

   ```bash
   git add postmortem.md
   git commit -m "docs: 주말 핫픽스 회고"
   ```

<details><summary>단계별 힌트</summary>

- **"hotfix: 주말 긴급 수정" 만 되돌리기 (기록은 남기고, 쿠폰 커밋은 살리고)**: `git log --oneline` 에서 해시를 찾아 `git revert <해시>` (지금보다 한 칸 전이면 `HEAD~1`)
- **postmortem.md: "원인: 리뷰 없이 주말에 retry = 0 으로 바꿈", "조치: 그 커밋을 revert"**: `echo "원인: …" > postmortem.md`, 다음 줄은 `>>`
- **postmortem.md 를 main 에 커밋**: `git add postmortem.md` → `git commit -m "docs: 주말 핫픽스 회고"`

</details>

### [블랙 · 미들] 오늘 들어온 요청 여덟 개

`black-request-flood` · 미들 · Linux · 다티부스 솔루션즈

> 요청 목록에서 마도진의 요청 수를 세고, 가치 ÷ 공수가 2 이상인 요청만 이번 스프린트로 고른다.

**이름은 정확히:** `~/black/black-request-flood`

**완료 조건 (게임이 판정하는 것)**

1. 마도진이 넣은 요청 수 → answers/devil.txt
2. 가치 ÷ 공수가 2 이상인 요청 번호 → answers/sprint.txt
3. 나머지 요청 번호 → answers/backlog.txt

**풀이**

1. **마도진이 넣은 요청 수 → answers/devil.txt** — 여덟 개 중 네 개. 급하다는 말만으로는 순서를 정할 수 없어요.

   ```bash
   cd black/black-request-flood
   grep -c 마도진 requests.txt > answers/devil.txt
   ```

2. **가치 ÷ 공수가 2 이상인 요청 번호 → answers/sprint.txt** — 적게 들고 많이 돌려주는 일부터.

   ```bash
   awk '$4 / $3 >= 2 {print $1}' requests.txt > answers/sprint.txt
   ```

3. **나머지 요청 번호 → answers/backlog.txt** — 버리는 게 아니라 백로그. 다음 스프린트에 다시 잴 거예요.

   ```bash
   awk '$4 / $3 < 2 {print $1}' requests.txt > answers/backlog.txt
   ```

<details><summary>단계별 힌트</summary>

- **마도진이 넣은 요청 수 → answers/devil.txt**: `grep -c 마도진 requests.txt`
- **가치 ÷ 공수가 2 이상인 요청 번호 → answers/sprint.txt**: `awk '$4 / $3 >= 2 {print $1}' requests.txt`
- **나머지 요청 번호 → answers/backlog.txt**: `awk '$4 / $3 < 2 {print $1}' requests.txt`

</details>

### [블랙 · 시니어] 여덟 주 중 다섯 주

`black-oncall-roster` · 시니어 · Linux · 다티부스 솔루션즈

> 당직표에서 한 사람에게 몰린 당직을 세고, 다음 4주는 네 사람이 한 주씩 돌아가게 짠다.

**이름은 정확히:** `~/black/black-oncall-roster`, `next.txt`

**완료 조건 (게임이 판정하는 것)**

1. 당직을 가장 많이 선 사람 → answers/most.txt
2. 그 사람이 선 주 수 → answers/weeks.txt
3. next.txt: 다음 4주 "9 지훈", "10 유나", "11 서준", "12 태식" (한 줄에 한 주)

**풀이**

1. **당직을 가장 많이 선 사람 → answers/most.txt** — 세는 건 sort → uniq -c → sort -rn. 로그에서 쓰던 그 줄이에요.

   ```bash
   cd black/black-oncall-roster
   awk '{print $2}' oncall.txt | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answers/most.txt
   ```

2. **그 사람이 선 주 수 → answers/weeks.txt** — 여덟 주 중 다섯 주. 이러면 장애보다 사람이 먼저 쓰러져요.

   ```bash
   grep -c 태식 oncall.txt > answers/weeks.txt
   ```

3. **next.txt: 다음 4주 "9 지훈", "10 유나", "11 서준", "12 태식" (한 줄에 한 주)** — 네 사람이 한 주씩. 태식 씨는 마지막 주로.

   ```bash
   echo "9 지훈" > next.txt
   echo "10 유나" >> next.txt
   echo "11 서준" >> next.txt
   echo "12 태식" >> next.txt
   ```

<details><summary>단계별 힌트</summary>

- **당직을 가장 많이 선 사람 → answers/most.txt**: `awk '{print $2}' oncall.txt | sort | uniq -c | sort -rn | head -1`
- **그 사람이 선 주 수 → answers/weeks.txt**: `grep -c 태식 oncall.txt`
- **next.txt: 다음 4주 "9 지훈", "10 유나", "11 서준", "12 태식" (한 줄에 한 주)**: `echo "9 지훈" > next.txt`, 나머지는 `>>` 로 한 줄씩

</details>

### [블랙 · 시니어] 없던 장애

`black-hidden-outage` · 시니어 · Linux · 다티부스 솔루션즈

> 새벽 로그에서 5xx 를 세고 시작 시각을 찾아, 장애 공지를 status/ 에 써서 main 에 커밋한다.

**이름은 정확히:** `~/black/black-hidden-outage`, `status/2026-12-night.md`

**완료 조건 (게임이 판정하는 것)**

1. 상태 코드 500 이상인 줄 수 → answers/errors.txt
2. 첫 오류 시각 → answers/start.txt
3. status/2026-12-night.md: "등급 SEV2", "시작 02:21", "오류 4건" 세 줄을 main 에 커밋

**풀이**

1. **상태 코드 500 이상인 줄 수 → answers/errors.txt** — 4건. "잠깐 튄 것" 이 아니에요.

   ```bash
   cd black/black-hidden-outage
   awk '$2 >= 500' logs/api.log | wc -l > answers/errors.txt
   ```

2. **첫 오류 시각 → answers/start.txt** — 언제부터였는지가 공지의 첫 줄이에요.

   ```bash
   awk '$2 >= 500 {print $1}' logs/api.log | head -1 > answers/start.txt
   ```

3. **status/2026-12-night.md: "등급 SEV2", "시작 02:21", "오류 4건" 세 줄을 main 에 커밋** — 등급 · 시작 · 규모. 공지는 짧고 정확하면 돼요.

   ```bash
   echo "등급 SEV2" > status/2026-12-night.md
   echo "시작 02:21" >> status/2026-12-night.md
   echo "오류 4건" >> status/2026-12-night.md
   git add status/2026-12-night.md
   git commit -m "docs: 새벽 장애 공지"
   ```

<details><summary>단계별 힌트</summary>

- **상태 코드 500 이상인 줄 수 → answers/errors.txt**: `awk '$2 >= 500' logs/api.log | wc -l`
- **첫 오류 시각 → answers/start.txt**: `awk '$2 >= 500 {print $1}' logs/api.log | head -1`
- **status/2026-12-night.md: "등급 SEV2", "시작 02:21", "오류 4건" 세 줄을 main 에 커밋**: `echo` 로 세 줄을 쓰고 `git add` → `git commit -m "docs: 새벽 장애 공지"`

</details>

### [블랙 · 리드] 야근 말고 채용

`black-hiring-case` · 리드 · SQL · 다티부스 솔루션즈 · **SQL 콘솔에서 진행**

> 팀별 주 평균 근무 시간 뷰를 만들고, 평균 52시간을 넘는 팀마다 채용 요청 한 명씩을 black_hiring 에 넣는다.

**이름은 정확히:** `black_team_load`, `black_hiring`

**완료 조건 (게임이 판정하는 것)**

1. 뷰 black_team_load(team, avg_hours): 팀별 주 평균(반올림 정수), 많은 순
2. 평균 52시간 넘는 팀마다 black_hiring 에 (팀, 1)

**풀이**

1. **뷰 black_team_load(team, avg_hours): 팀별 주 평균(반올림 정수), 많은 순** — 결제팀 59시간, 앱팀 45시간, 운영팀 55시간

   ```sql
   CREATE VIEW black_team_load AS SELECT team, ROUND(AVG(hours)) AS avg_hours FROM black_team_hours GROUP BY team ORDER BY avg_hours DESC;
   SELECT * FROM black_team_load;
   ```

2. **평균 52시간 넘는 팀마다 black_hiring 에 (팀, 1)** — 근거가 뷰에 있으니, 다음 분기에도 같은 쿼리로 다시 물어볼 수 있어요.

   ```sql
   INSERT INTO black_hiring SELECT team, 1 FROM black_team_load WHERE avg_hours > 52;
   ```

<details><summary>단계별 힌트</summary>

- **뷰 black_team_load(team, avg_hours): 팀별 주 평균(반올림 정수), 많은 순**: `CREATE VIEW black_team_load AS SELECT team, ROUND(AVG(hours)) AS avg_hours FROM black_team_hours GROUP BY team ORDER BY avg_hours DESC;`
- **평균 52시간 넘는 팀마다 black_hiring 에 (팀, 1)**: `INSERT INTO black_hiring SELECT team, 1 FROM black_team_load WHERE avg_hours > 52;`

</details>

### [블랙 · 리드] 우리가 일하는 방식

`black-working-agreement` · 리드 · Git · 다티부스 솔루션즈

> 팀이 함께 정한 네 줄 합의서 AGREEMENT.md 를 culture/agreement 브랜치에 커밋하고 main 에 머지한다.

**이름은 정확히:** `~/black/black-working-agreement`, `culture/agreement`, `AGREEMENT.md`

**완료 조건 (게임이 판정하는 것)**

1. culture/agreement 브랜치에 AGREEMENT.md (네 줄: "- 퇴근 후 연락은 다음 날 아침에 답한다", "- 주말 배포는 하지 않는다", "- 야근한 날은 대체휴가로 갚는다", "- 장애는 숨기지 않고 공지한다") 커밋
2. main 에 머지

**풀이**

1. **culture/agreement 브랜치에 AGREEMENT.md (네 줄: "- 퇴근 후 연락은 다음 날 아침에 답한다", "- 주말 배포는 하지 않는다", "- 야근한 날은 대체휴가로 갚는다", "- 장애는 숨기지 않고 공지한다") 커밋** — 말로 한 약속은 바쁜 날 잊혀요. 저장소에 있는 약속은 남아요.

   ```bash
   cd black/black-working-agreement
   git switch -c culture/agreement
   echo "- 퇴근 후 연락은 다음 날 아침에 답한다" > AGREEMENT.md
   echo "- 주말 배포는 하지 않는다" >> AGREEMENT.md
   echo "- 야근한 날은 대체휴가로 갚는다" >> AGREEMENT.md
   echo "- 장애는 숨기지 않고 공지한다" >> AGREEMENT.md
   git add AGREEMENT.md
   git commit -m "docs: 팀 합의서"
   ```

2. **main 에 머지** — 이제 이 회사의 규칙이에요.

   ```bash
   git switch main
   git merge culture/agreement
   ```

<details><summary>단계별 힌트</summary>

- **culture/agreement 브랜치에 AGREEMENT.md (네 줄: "- 퇴근 후 연락은 다음 날 아침에 답한다", "- 주말 배포는 하지 않는다", "- 야근한 날은 대체휴가로 갚는다", "- 장애는 숨기지 않고 공지한다") 커밋**: `git switch -c culture/agreement` → `echo` 로 한 줄씩 → `git add AGREEMENT.md` → `git commit`
- **main 에 머지**: `git switch main` → `git merge culture/agreement`

</details>

## 연봉 평가 시험

분기마다 이 중에서 골라 냅니다. 객관식은 정답 문장, SQL 문제는 정답 쿼리 예시 (결과 행만 같으면 됨).

1. 버그를 고칠 때 main에서 바로 작업하지 않고 브랜치를 따는 가장 큰 이유는?
   - 정답: **다른 사람의 main을 깨뜨리지 않고, 리뷰를 거쳐 합치기 위해**
   - main은 모두가 쓰는 기준선이에요. 작업은 브랜치에서 하고 PR로 리뷰를 받아 합칩니다.
2. 새 브랜치를 만들면서 바로 그 브랜치로 옮겨 가는 명령은?
   - 정답: **git switch -c fix/x**
   - `git switch -c <이름>` 은 만들고 바로 이동합니다 (예전 방식은 `git checkout -b`).
3. 파일을 고친 뒤 커밋하기 전에 해야 하는 일은?
   - 정답: **git add 로 스테이징**
   - 변경은 작업 폴더 → `git add`(스테이징) → `git commit` → `git push` 순서로 올라갑니다.
4. 커밋만 하고 push 하지 않으면?
   - 정답: **내 PC에만 있고 원격 저장소에는 없다**
   - 커밋은 로컬 저장소에 쌓일 뿐이에요. 원격에 올려야(push) 다른 사람이 볼 수 있어요.
5. 아직 스테이징하지 않은 변경 내용을 줄 단위로 보는 명령은?
   - 정답: **git diff**
   - `git status` 는 어떤 파일이 바뀌었는지, `git diff` 는 무엇이 바뀌었는지 보여 줍니다.
6. 다음 중 우리 회사 규칙에 맞는 커밋 메시지는?
   - 정답: **fix: 미세먼지 좋음 기준을 30 이하로 수정**
   - 무엇을 왜 바꿨는지 알 수 있게 `종류: 내용` 형식으로 씁니다.
7. `DELETE FROM members;` 를 실행하면?
   - 정답: **테이블의 모든 행이 지워진다**
   - WHERE 가 없으면 전체 행이 대상이에요. 테이블 정의는 남지만 데이터는 전부 사라집니다.
8. 운영 DB에서 DELETE 하기 전에 가장 먼저 할 일은?
   - 정답: **같은 WHERE 로 SELECT 해서 몇 행이 지워질지 확인**
   - 같은 조건으로 먼저 SELECT 하고, 트랜잭션(BEGIN … ROLLBACK/COMMIT)으로 감싸면 안전합니다.
9. `BEGIN;` 이후 실수로 UPDATE 를 했다. 되돌리려면?
   - 정답: **ROLLBACK;**
   - 트랜잭션 안의 변경은 COMMIT 전까지 ROLLBACK 으로 모두 취소할 수 있어요.
10. 어젯밤 백업으로 복구했다. 그래도 빠질 수 있는 데이터는?
   - 정답: **백업 이후에 생긴 데이터**
   - 백업 시점 이후의 변경은 로그(signup_log 같은)에서 따로 찾아 메워야 합니다.
11. members 에서 등급(grade)이 VIP 인 회원은 몇 명인가요? 개수 하나만 나오게 조회하세요.

   ```sql
   SELECT count(*) FROM members WHERE grade = 'VIP'
   ```
12. commute_reports 에서 미세먼지(pm10)가 150 초과인 제보의 id 를 모두 조회하세요.

   ```sql
   SELECT id FROM commute_reports WHERE pm10 > 150
   ```
13. commute_reports 의 역(station)별 평균 pm10 을 구하세요. 결과는 역 이름과 평균(소수점 버림, 정수) 두 열.

   ```sql
   SELECT station, floor(avg(pm10))::int FROM commute_reports GROUP BY station
   ```
14. 우리 팀 규칙에 맞는 버그 수정 커밋 메시지는?
   - 정답: **fix: 버스 도착 캐시 10초로 단축**
   - `종류: 무엇을` 형식. 버그 수정은 fix, 기능 추가는 feat, 문서는 docs.
15. 실수로 git add 한 파일을, 파일 내용은 그대로 둔 채 커밋 목록에서만 빼는 명령은?
   - 정답: **git restore --staged <파일>**
   - `--staged` 는 스테이징만 취소. `--staged` 없이 쓰면 작업 중인 내용까지 마지막 커밋으로 되돌아가요.
16. merge 충돌이 난 파일에서 `=======` 줄의 의미는?
   - 정답: **내 브랜치 내용과 합치려는 브랜치 내용의 경계**
   - `<<<<<<<` 부터 `=======` 까지가 지금 브랜치, `=======` 부터 `>>>>>>>` 까지가 합치려는 브랜치. 정리 후 표시 줄은 모두 지워요.
17. 이미 push 된 잘못된 커밋 하나를 없앨 때 git revert 를 쓰는 이유는?
   - 정답: **되돌리는 새 커밋을 만들어서, 이미 받아 간 팀원의 기록과 어긋나지 않아서**
   - revert 는 기록을 고치지 않고 "반대 변경"을 새로 쌓아요. 공유된 브랜치에서 안전한 되돌리기.
18. 릴리스 브랜치에 다른 브랜치의 버그 수정 커밋 하나만 넣고 싶다. 알맞은 명령은?
   - 정답: **git cherry-pick <수정 커밋>**
   - merge 는 브랜치의 다른 커밋까지 딸려 와요. cherry-pick 은 고른 커밋의 변경만 새 커밋으로 옮겨요.
19. VIP 회원이 남긴 제보의 id 를 모두 조회하세요. (등급은 members 에만 있어요)

   ```sql
   SELECT r.id FROM commute_reports r JOIN members m ON m.id = r.member_id WHERE m.grade = 'VIP'
   ```
20. `GROUP BY member_id` 로 묶은 뒤 "3번 이상"인 그룹만 남기는 조건은 어디에 쓸까?
   - 정답: **HAVING count(*) >= 3**
   - WHERE 는 묶기 전 행을, HAVING 은 묶은 결과(집계)를 거릅니다.
21. 중복 데이터를 지운 뒤, 같은 회원이 다시 두 번 들어오지 못하게 하려면?
   - 정답: **member_id 에 UNIQUE 제약을 건다**
   - UNIQUE 제약이 있으면 DB가 같은 값의 두 번째 INSERT를 거절해요. 데이터 정리 + 재발 방지.
22. EXPLAIN 결과에 "Seq Scan on commute_reports" 가 보이면?
   - 정답: **표 전체를 처음부터 훑고 있다. 조건 컬럼에 인덱스를 고려한다**
   - Seq Scan = 순차 스캔. 큰 표에서 자주 거르는 컬럼이면 인덱스가 도움이 돼요.
23. 출근길 제보를 3번 이상 한 회원의 member_id 를 모두 구하세요.

   ```sql
   SELECT member_id FROM commute_reports GROUP BY member_id HAVING count(*) >= 3
   ```
24. 고객사 한 곳이 API 에 요청을 쏟아부어 모두가 느려졌다. 가장 알맞은 조치는?
   - 정답: **고객사별로 요청 속도를 제한해 그 고객사만 잠깐 막히게 한다**
   - 고객사마다 따로 제한(토큰 버킷)하면 폭주한 곳만 429 를 받고, 나머지는 평소대로예요.
25. 분석팀에 회원 데이터를 줄 때 이름 · 이메일을 보이지 않게 하는 방법은?
   - 정답: **필요한 열만 고르고 개인정보는 가린 VIEW 를 만들어 그 뷰만 권한을 준다**
   - 뷰는 SELECT 를 저장한 것. 원본은 그대로 두고, 보여 줄 것만 정해서 권한을 줘요.
26. 기술 부채를 무엇부터 갚을지 정하는 가장 좋은 기준은?
   - 정답: **팀이 매달 잃는 시간 ÷ 고치는 데 드는 날이 큰 것부터**
   - 들인 날 대비 돌려받는 시간이 큰 순서. 큰 재작성은 숫자로 따져 보면 대개 나중이에요.
27. 우리 회사에서 main 브랜치에 직접 push 하면?
   - 정답: **거절된다. PR 로 올려야 한다**
   - main 은 보호 브랜치예요. 작업 브랜치를 push 하고 PR 로 합칩니다.
28. 장애가 터졌을 때 가장 먼저 할 일은?
   - 정답: **피해 범위를 확인한다**
   - 피해 확인 → 복구 → 검증 → 원인 분석 순서. 탓하기는 마지막에도 하지 않아요.
29. 충돌 표시(<<<<<<<)가 든 채로 커밋이 push 됐다. 올바른 대처는?
   - 정답: **그 브랜치로 가서 표시를 정리하고, 고친 커밋을 새로 올린다**
   - 올라간 기록은 그대로 두고 고친 커밋을 위에 쌓아요. 커밋 전에 `git diff --staged` 로 표시가 남았는지 확인하는 습관이 예방책.
30. `git rm --cached config/push.env` 는 무엇을 하나요?
   - 정답: **저장소(인덱스)에서만 빼고 내 PC의 파일은 남긴다**
   - --cached 는 추적만 끊어요. 예전 커밋엔 여전히 남아 있으니, 유출된 키는 반드시 폐기 · 재발급해야 합니다.
31. 변경 이력 테이블로 등급을 되돌릴 때 `WHERE a.changed_by = ...` 같은 조건이 꼭 필요한 이유는?
   - 정답: **한 회원에 이력이 여러 줄이면 엉뚱한 이력의 old_grade 가 들어갈 수 있어서**
   - UPDATE … FROM 은 조인된 줄 중 아무거나 쓸 수 있어요. 이번 사고에 해당하는 줄만 골라야 예전 승급 기록을 건드리지 않습니다.
32. 서버 설정 파일(application.properties)을 고쳤는데 아무것도 안 바뀐다. 왜일까?
   - 정답: **서버는 켜질 때만 설정을 읽어서 — 재시작해야 한다**
   - `systemctl restart <서비스>` 로 다시 켜야 새 설정이 적용돼요.
33. 로그 디스크가 97% 라 서버가 죽었다. 먼저 지울 것은?
   - 정답: **날짜별로 돌려 놓은 옛 로그 app.log.1, app.log.2 …**
   - 현재 로그는 서버가 쓰는 중이에요. 옛 로그부터 정리하고, 재발 방지는 logrotate 로.
34. 파이썬 프로그램이 긴 Traceback 을 남기고 죽었다. 어디부터 읽을까?
   - 정답: **맨 아래 줄(에러 종류와 메시지), 그 바로 위가 문제의 코드 줄**
   - 맨 아래가 "무슨 에러인지", 그 위의 File … line N 이 "어디서" 예요. 위쪽은 거기까지 온 호출 경로.
35. 함께 받은 테스트가 실패한다. 올바른 대응은?
   - 정답: **테스트가 말하는 약속대로 동작하게 코드를 고친다**
   - 테스트는 "이렇게 동작해야 한다"는 약속이에요. 코드를 고쳐 통과시켜요.
36. 로그인 로그에 user=admin'-- 로 로그인 성공한 줄이 있다. 근본적인 해결은?
   - 정답: **SQL 에 입력을 이어 붙이지 않고 ? 자리표시자로 값만 넘긴다**
   - IP 차단 · 화면 검사는 우회돼요. 자리표시자(PreparedStatement)를 쓰면 입력은 끝까지 그냥 값이에요.
37. 역 이름을 바꿨는데 앱에는 예전 이름이 계속 보인다. Redis 캐시 키의 TTL 이 -1 이다. 가장 알맞은 조치는?
   - 정답: **그 키를 DEL 하고, 캐시를 넣는 코드에 EX 로 만료를 건다**
   - -1 은 만료가 없다는 뜻이라 영원히 남아요. 지금 키는 지우고, 다시는 안 생기게 넣을 때 EX 를 걸어요. FLUSHALL 은 세션까지 다 날려요.
38. explain('executionStats') 에 COLLSCAN, totalDocsExamined 가 20만, nReturned 가 20 이다. 무엇을 의심하나?
   - 정답: **조건 · 정렬에 맞는 인덱스가 없어 문서를 전부 읽었다**
   - 20건을 찾으려고 20만 건을 읽었어요. 거르는 열과 정렬 열 순서로 복합 인덱스를 만들면 IXSCAN 으로 바뀌어요.
39. 걸음 수 랭킹(정렬 셋 walk:week)에서 1 ~ 3등을 점수와 함께 가져오는 명령은?
   - 정답: **ZREVRANGE walk:week 0 2 WITHSCORES**
   - 큰 점수부터는 ZREVRANGE, 순위는 0 부터 세요. 0 2 가 1 ~ 3등이에요.
40. 쿠폰 발급 락을 `SET lock:coupon 서버이름 NX PX 3000` 으로 잡는다. PX 3000 이 없으면 생기는 일은?
   - 정답: **락을 잡은 서버가 죽으면 락이 영원히 남아 아무도 발급하지 못한다**
   - 락에는 꼭 만료를 걸어요. 주인이 죽어도 3초 뒤엔 풀려요. 풀 때는 내 이름인지 확인하고 지워요.
41. 배치 태스크 8개 중 하나만 30분, 나머지는 2분 걸린다. 사용자 한 명이 이벤트의 3분의 1이다. 태스크를 16개로 늘리면?
   - 정답: **거의 그대로다. 같은 키는 여전히 한 태스크로 간다**
   - 키로 나누는 한 그 사용자는 늘 한 태스크예요. 그 키에만 소금을 쳐서 여러 조각으로 흩고, 두 단계로 다시 합쳐요.
42. 실패한 날을 다시 돌렸더니 그날 매출이 두 배가 됐다. 배치는 결과를 파일 끝에 덧붙인다. 근본적인 해결은?
   - 정답: **날짜마다 파일 하나를 정하고 다시 돌리면 그 파일을 덮어쓴다**
   - 덮어쓰기는 몇 번 돌려도 결과가 같아요(멱등). 손으로 지우면 다음 재실행 때 또 생겨요.
43. 결제 컨슈머가 청구 후 오프셋 커밋 전에 재시작됐다. 다시 뜬 컨슈머가 같은 결제를 또 받는다. 무엇을 고치나?
   - 정답: **컨슈머가 결제 id 로 이미 처리했는지 확인하고, 했으면 건너뛰게(멱등) 만든다**
   - 재시작 · 리밸런스는 언제든 일어나요. 받는 쪽이 같은 메시지를 두 번 받아도 결과가 같아야 해요.
44. 매일 마트를 만들기 전 품질 검사에서 금액이 음수인 주문 12건이 나왔다. 가장 알맞은 처리는?
   - 정답: **마트 만들기를 멈추고, 몇 건이 왜 이상한지 담당자에게 알린다**
   - 틀린 숫자로 대시보드를 덮어쓰는 것보다 늦는 게 나아요. 빼더라도 몇 건을 뺐는지는 남겨요.
45. 컨슈머 로그에 "consumer poll timeout has expired" 가 계속 찍히고 그룹이 PreparingRebalance 를 오간다. 먼저 볼 설정은?
   - 정답: **max.poll.records 와 한 건 처리 시간 (배치가 max.poll.interval.ms 안에 끝나나)**
   - 배치 하나가 poll 간격을 넘으면 살아 있는 컨슈머도 쫓겨나요. 한 번에 가져오는 양부터 줄여요.
46. commute_reports 의 제보 수를 날짜(reported_at 의 날짜)별로 세어 날짜 순으로 조회하세요. (날짜, 개수) (순서 중요)

   ```sql
   SELECT reported_at::date AS d, count(*) FROM commute_reports GROUP BY d ORDER BY d
   ```
47. commute_reports 에서 역(station)마다 pm10 이 가장 높은 제보를 하나씩 (station, id) 로 조회하세요. pm10 이 같으면 id 가 작은 것.

   ```sql
   SELECT station, id FROM (SELECT station, id, row_number() OVER (PARTITION BY station ORDER BY pm10 DESC, id) AS rn FROM commute_reports) t WHERE rn = 1
   ```

## 위키 확인 문제

**터미널 기초**

- 폴더 돌아다니기: `.gitignore` 처럼 점으로 시작하는 파일까지 보려면? → **`ls -a`**
- 파일 고치고 만들고 지우기: 이미 있는 `.gitignore` 의 내용을 살리고 끝에 한 줄만 더하려면? → **`echo "*.log" >> .gitignore`**

**Git 기초**

- Git은 왜 쓰나요?: `git add` 를 하면 변경은 어디로 가나요? → **스테이징**
- 자주 쓰는 명령어: 커밋 기록을 한 줄씩 짧게 보는 명령은? → **`git log --oneline`**
- 우리 회사 규칙 · 버그 고치는 순서: 버그를 고칠 때 가장 먼저 할 일은? → **`git switch -c fix/…` 로 작업 브랜치를 만든다**

**Git 협업**

- 커밋 메시지 규칙: 규칙에 맞는 커밋 메시지는? → **`fix: 버스 캐시 10초로 단축`**
- 실수 되돌리기 (커밋 전): `debug.log` 를 실수로 `git add` 했다. 파일은 남기고 스테이징만 취소하려면? → **`git restore --staged debug.log`**
- 브랜치 합치기와 충돌 (merge): 충돌을 고친 파일에 `=======` 줄이 남아 있다. 어떻게 하나요? → **표시 줄을 지우고 add · commit 한다**
- 이미 push 한 커밋 되돌리기 (revert): 이미 push 한 커밋 하나만 취소하고, 그 뒤 커밋은 살리려면? → **`git revert <그 커밋>`**
- 커밋 하나만 옮겨 오기 (cherry-pick): 기능 브랜치에 "기능 A(미완성)" 와 "버그 수정 B" 커밋이 있다. 릴리스에 B만 넣으려면? → **릴리스 브랜치에서 `git cherry-pick <B의 해시>`**
- 비밀 정보는 저장소에 넣지 않기 (.gitignore): API 키가 든 파일을 push 해 버렸다. 파일을 지우고 다시 push 하면 끝일까? → **아니요, 예전 커밋에 남아 있으니 키를 폐기 · 재발급해야 해요**
- 코드 리뷰 잘하기: 정책이 "3만 원 이상은 상담사 승인" 일 때 코드가 `if amount > 30000` 이다. 리뷰에 뭐라고 쓸까? → **정확히 30,000원이 자동 환불되니 >= 로 바꾸고 경계값 테스트를 넣어 주세요**

**SQL 기초 · 데이터 복구**

- 조회: SELECT: 회원이 몇 명인지 세는 쿼리는? → **`SELECT count(*) FROM members;`**
- 묶어서 세기: GROUP BY · HAVING: "중복 가입된 회원"(같은 member_id 가 2줄 이상)을 찾을 때 쓰는 조건은? → **`GROUP BY member_id HAVING count(*) > 1`**
- 바꾸기: INSERT · UPDATE · DELETE: `UPDATE members SET grade = 'VIP';` 를 실행하면? → **모든 회원이 VIP**
- 백업에서 되살리기 · 트랜잭션: 백업은 어젯밤 것인데 오늘 아침 가입자도 살려야 한다. 어디서 찾나요? → **가입 기록(로그) 테이블에서 members 에 없는 사람만**
- 이력으로 되돌리기: UPDATE … FROM: `grade_audit` 으로 되돌릴 때 `changed_by` 조건을 빼면 생길 수 있는 일은? → **예전 승급 기록의 old_grade 가 들어가 등급이 꼬인다**
- 느린 쿼리와 인덱스: EXPLAIN 결과에 "Seq Scan on commute_reports" 가 보인다. 뜻은? → **표 전체를 처음부터 훑는다**
- 두 테이블 잇기: JOIN: 탈퇴해서 members 에 없는 회원의 제보만 찾으려면? → **`LEFT JOIN members m ON … WHERE m.id IS NULL`**

**리눅스 서버**

- 로그 읽기: grep · head · tail · 파이프: app.log 에서 ERROR 줄이 몇 개인지 세는 명령은? → **`grep ERROR app.log | wc -l`**
- 디스크와 서비스: df · du · systemctl: `rm app.log.*` 를 실행하면 지워지는 것은? → **app.log.1 · app.log.2 … (점 뒤에 뭔가 붙은 것)**

**장애 대응**

- 장애 대응 순서: 장애가 터졌을 때 가장 먼저 할 일은? → **피해 범위 확인**
- 장애 회고 쓰기: 좋은 장애 회고의 "원인" 칸은? → **무엇이 빠져 있어서 일어났는지, 증거(로그 · EXPLAIN)와 함께**
- 헬스체크와 온콜 런북: 헬스체크가 "하나라도 죽었으면 종료 코드 1" 을 내는 이유는? → **알림 시스템이 코드를 보고 사람을 부르게 하려고**

**Python 실무**

- 실행하고 에러(Traceback) 읽기: Traceback 맨 아래가 `ValueError: invalid literal for int() with base 10: ''` 이다. 원인은? → **빈 글자를 숫자로 바꾸려 했다**
- 글자 다루기: 정규식 · 테스트 · 출력 저장: `m = re.search(r'\((\d+)ms\)', '... 200 (53ms)')` 일 때 `m.group(1)` 은? → **'53'**
- 실패에 대비하기: try · except · 폴백: 외부 LLM API 가 503 을 낼 때 가장 좋은 처리는? → **예상한 에러만 잡아 사내 모델로 넘어가고, 그것도 안 되면 안내 문구를 준다**
- 요청 제한: 토큰 버킷: 토큰 버킷(capacity 5, 초당 2개)에서 1초 동안 요청이 10번 오면, 처음에 버킷이 가득 찼다면 몇 번 통과할까? → **약 7번 (처음 5번 + 1초 동안 다시 찬 2번)**

**보안 기초**

- 로그인 공격: 비밀번호 대입 · SQL 인젝션: 사용자 입력을 SQL 에 안전하게 넣는 방법은? → **? 자리표시자를 쓰고 값은 따로 넘긴다**
- 개인정보는 필요한 만큼만: 마스킹 뷰: 분석팀이 회원 테이블을 달라고 한다. 가장 알맞은 방법은? → **필요한 열만 보이고 개인정보는 가린 뷰를 만들어 그 뷰만 권한을 준다**

**데이터 플랫폼**

- Redis 캐시와 TTL: `TTL bus:arrival:101` 의 답이 `(integer) -1` 이면? → **만료가 없어 지우기 전까지 영원히 남는다**
- MongoDB 인덱스와 explain: `find({ userId: 42 }).sort({ sentAt: -1 })` 에 가장 알맞은 인덱스는? → **{ userId: 1, sentAt: -1 }**
- Sorted Set 으로 랭킹: `ZUNIONSTORE week 2 day1 day2` 에서 user:7 이 day1 에 100점, day2 에 50점이면 week 에서 점수는? → **150**
- 문서 스키마 이관: 이관 전에 가장 먼저 할 일은? → **컬렉션을 백업하고, 모양이 몇 가지인지 센다**
- 분산 락과 중복 발급: 락을 풀 때 그냥 `DEL lock:coupon` 하면 생기는 문제는? → **내 락이 이미 만료돼 다른 서버가 잡았으면, 남의 락을 지운다**
- 데이터 품질 검사: `count(*)` 가 125, `count(DISTINCT order_id)` 가 120 이면? → **같은 order_id 가 두 번 이상 나온 줄이 5개 더 있다**
- 데이터 쏠림과 소금 치기: 태스크 8개 중 하나만 41분이다. 태스크를 32개로 늘리면? → **몰린 키는 여전히 한 태스크로 가서 거의 그대로다**
- 백필과 멱등성: 실패한 날을 다시 돌렸더니 그날 매출이 두 배가 됐다. 원인은? → **결과를 덮어쓰지 않고 덧붙였다(멱등하지 않다)**
- 적어도 한 번과 멱등 컨슈머: 컨슈머가 처리한 뒤 커밋 전에 재시작됐다. 다시 켜면? → **같은 메시지를 다시 받는다**
- Redis 메모리와 maxmemory-policy: `OOM command not allowed when used memory > 'maxmemory'` 오류가 난다. 지금 정책은? → **noeviction**
- Kafka 보존 기간과 디스크: `retention.ms=-1` 인 토픽은? → **지우지 않고 영원히 쌓는다**
- 스트리밍이냐 배치냐: 최대 초당 3,500건, 컨슈머 하나가 초당 1,000건. 파티션은 최소 몇 개? → **4**

**빅데이터 엔지니어링**

- 행 저장과 열 저장 (Parquet): 열 100개짜리 큰 테이블에서 금액 합계만 구할 때 Parquet 가 CSV 보다 빠른 가장 큰 이유는? → **금액 열만 읽으면 되니까**
- 파티셔닝과 작은 파일 문제: 이벤트 테이블을 user_id 로 파티셔닝하면 생기기 쉬운 문제는? → **폴더와 작은 파일이 너무 많아진다**
- 셔플: 분산 처리가 느려지는 곳: 다음 중 셔플이 꼭 필요한 연산은? → **GROUP BY user_id**
- 흐름 관리: DAG · 재시도 · 다시 돌리기: 3월 4일 치 작업을 3월 10일에 백필로 돌렸다. 멱등한 작업이라면 무엇을 처리해야 하나? → **3월 4일 데이터**
- 컨슈머 그룹 리밸런스: 한 건 처리에 2초, max.poll.records=300, max.poll.interval.ms=300000. 무슨 일이 생기나? → **배치가 600초라 300초를 넘어 계속 쫓겨난다**
- 레이크하우스: 파일 위의 테이블: 테이블 포맷(Iceberg · Delta)이 "읽는 도중 반쯤 바뀐 데이터" 를 막는 방법은? → **새 파일을 다 쓴 뒤 파일 목록(메타데이터)을 한 번에 바꿔서**

**이벤트 · 메시징**

- 이중 쓰기와 Outbox 패턴: Outbox 패턴에서 이벤트가 사라지지 않는 이유는? → **데이터와 이벤트를 같은 트랜잭션으로 DB 에 남기고, 발행은 나중에 다시 시도할 수 있어서**
- Consumer Lag: 컨슈머가 밀릴 때: 파티션 4개 토픽에서 컨슈머를 8개로 늘리면? → **4개만 일하고 4개는 논다**

**AI 서비스 개발**

- 에이전트를 그래프로: LangGraph: 상담 에이전트가 같은 주문을 여러 번 환불했다. 가장 먼저 의심할 것은? → **환불 노드 뒤에 END 가 없어 그래프가 다시 돌아서**

**리드와 CTO 의 일**

- 용량으로 계획하고, 숫자로 협상하기: 마감 2주 전 기획팀이 P0 두 개를 추가해 달라고 한다. 리드의 첫 회신으로 가장 좋은 것은? → **용량과 함께, 넣으면 어떤 항목이 빠지는지 보여 주고 선택지를 준다**
- 장애 지휘: 고치지 말고 정리하기: 장애 중 세 명이 각자 서버를 재시작하고 있다. 지휘자가 가장 먼저 할 일은? → **재시작을 멈추게 하고, 원인 조사 · 복구 · 소통을 한 사람씩 맡긴다**
- 1:1: 숫자로 알아채고, 말로 확인하기: 한 팀원이 최근 2주 연속 주 15시간씩 야근했다. 리드가 먼저 할 일은? → **1:1 을 잡아 열린 질문으로 듣고, 일정이나 업무를 조정한다**
- 팀을 숫자로 보기: 배포 지표 네 가지: 배포는 주 3회로 잦은데, 네 번 중 한 번 장애가 난다. 다음 달 가장 먼저 할 일은? → **배포 전 자동 점검(테스트)을 넣고 변경 실패율로 확인한다**
- 기술 부채: 무엇을 먼저 갚나: A: 2일 들여 매달 20시간 절약, B: 30일 들여 매달 40시간 절약. 예산이 5일이면? → **A 를 먼저 한다**
- 결정을 기록하기: ADR: 좋은 ADR 의 "재검토 조건" 은? → **"월 요청이 145만 건을 넘으면 다시 정한다" 처럼 숫자로 된 조건**
- SLO 와 에러 예산: A 는 SLO 99.9% 에 60분, B 는 SLO 99.5% 에 75분 멈췄어요 (한 달 43,200분). 어디를 동결하나? → **A: 예산 43.2분을 넘었으니**
- 클라우드 비용 줄이기: CPU 1% 인 서버 중 끄면 안 되는 것은? → **재해 복구용 DB 대기 서버**
- 로드맵: RICE 로 고르고, 잘 거절하기: 도달 2,000명 · 영향 3 · 확신 0.5 · 8인월 인 아이디어의 RICE 점수는? → **375**

## 사내 코딩 대회

Day 15부터 30일마다. 함수 이름은 `solution` 이어야 합니다.

### 나쁜 공기 날 세기 (쉬움)

하루 평균 미세먼지(PM10) 값이 담긴 배열 `values` 가 주어져요.
"나쁨" 이상(81 이상)인 날이 며칠인지 반환하세요.

```js
function solution(values) {
  return values.filter((v) => v >= 81).length
}
```

### 가장 빨리 오는 버스 (쉬움)

정류장의 버스 도착 예정 시간(분) 배열 `minutes` 가 주어져요. 0은 "이미 떠남"이라 무시해요.
가장 빨리 오는 버스의 시간을 반환하고, 탈 수 있는 버스가 없으면 -1 을 반환하세요.

```js
function solution(minutes) {
  const ok = minutes.filter((m) => m > 0)
  return ok.length ? Math.min(...ok) : -1
}
```

### 커밋 메시지 검사기 (쉬움)

커밋 메시지 배열 `messages` 가 주어져요. 팀 규칙에 맞는 메시지가 몇 개인지 반환하세요.
- 규칙: `종류: 내용` — 종류는 `feat`, `fix`, `docs`, `chore` 중 하나
- 콜론 뒤에 공백 한 칸, 그 뒤에 내용이 한 글자 이상

```js
function solution(messages) {
  return messages.filter((m) => /^(feat|fix|docs|chore): ./.test(m)).length
}
```

### 컨슈머가 얼마나 밀렸나 (쉬움)

컨슈머 그룹의 파티션마다 `[커밋한 오프셋, 마지막 오프셋]` 쌍이 배열 `parts` 로 주어져요.
밀린 메시지 수(lag)의 합을 반환하세요. 파티션의 lag 는 `마지막 - 커밋` 이고, 음수면 0 으로 봐요.

```js
function solution(parts) {
  return parts.reduce((sum, [committed, end]) => sum + Math.max(0, end - committed), 0)
}
```

### 공기가 가장 나쁜 역 (보통)

출근길 제보 `reports` 는 `[역 이름, pm10]` 쌍의 배열이에요.
역별 평균 pm10 이 가장 높은 역 이름을 반환하세요. 평균이 같으면 이름이 사전순으로 앞선 역을 반환하세요.

```js
function solution(reports) {
  const sum = new Map()
  for (const [s, v] of reports) {
    const x = sum.get(s) || [0, 0]
    sum.set(s, [x[0] + v, x[1] + 1])
  }
  let best = ''
  let bestAvg = -Infinity
  for (const [s, [t, n]] of [...sum].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (t / n > bestAvg) {
      best = s
      bestAvg = t / n
    }
  }
  return best
}
```

### 중복 가입 정리 (보통)

가입 로그의 회원 번호 배열 `ids` 가 주어져요. 더블클릭 버그로 같은 번호가 여러 번 들어 있어요.
처음 나온 순서는 지키면서 중복을 뺀 배열을 반환하세요.

```js
function solution(ids) {
  return [...new Set(ids)]
}
```

### 제보가 가장 많은 시간대 (보통)

제보 시각 배열 `times` 가 `"HH:MM"` 형식으로 주어져요.
제보가 가장 많은 "시"(0~23, 숫자)를 반환하세요. 같으면 더 이른 시를 반환하세요.

```js
function solution(times) {
  const n = new Array(24).fill(0)
  for (const t of times) n[Number(t.slice(0, 2))]++
  return n.indexOf(Math.max(...n))
}
```

### 방문 세션 세기 (보통)

클릭 로그 `events` 는 `[회원, 분]` 쌍의 배열이에요(시간 순서가 아닐 수 있어요). 숫자 `gap` 도 주어져요.
같은 회원의 두 클릭 사이가 `gap` 분을 **넘으면** 새 세션이 시작돼요. 모든 회원의 세션 수 합을 반환하세요.
- 회원의 첫 클릭은 언제나 세션 하나를 시작해요
- 사이가 정확히 `gap` 이면 같은 세션이에요

```js
function solution(events, gap) {
  const byUser = new Map()
  for (const [user, minute] of events) {
    if (!byUser.has(user)) byUser.set(user, [])
    byUser.get(user).push(minute)
  }
  let sessions = 0
  for (const minutes of byUser.values()) {
    minutes.sort((a, b) => a - b)
    sessions += 1
    for (let i = 1; i < minutes.length; i++) if (minutes[i] - minutes[i - 1] > gap) sessions++
  }
  return sessions
}
```

### 회의실 예약 합치기 (어려움)

회의실 예약 `bookings` 는 `[시작, 끝]` (분 단위 정수) 배열이에요. 순서는 섞여 있어요.
겹치거나 맞닿은 예약을 하나로 합친 결과를 시작 시간 순으로 반환하세요.
- 예) `[60, 90]` 과 `[90, 120]` 은 맞닿아서 `[60, 120]`

```js
function solution(bookings) {
  const s = [...bookings].sort((a, b) => a[0] - b[0])
  const out = []
  for (const [a, b] of s) {
    const last = out[out.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}
```

### 배포 순서 정하기 (어려움)

서비스 이름 배열 `services` 와 의존 관계 `deps` 가 주어져요. `[a, b]` 는 "a 를 먼저 배포해야 b 를 배포할 수 있다"는 뜻이에요.
모든 서비스를 배포할 수 있는 순서를 반환하세요. 동시에 배포할 수 있는 게 여럿이면 이름이 사전순으로 앞선 것부터.
순환 의존이 있어서 불가능하면 빈 배열을 반환하세요.

```js
function solution(services, deps) {
  const indeg = new Map(services.map((s) => [s, 0]))
  const next = new Map(services.map((s) => [s, []]))
  for (const [a, b] of deps) {
    next.get(a).push(b)
    indeg.set(b, indeg.get(b) + 1)
  }
  const ready = services.filter((s) => indeg.get(s) === 0)
  const out = []
  while (ready.length) {
    ready.sort()
    const s = ready.shift()
    out.push(s)
    for (const t of next.get(s)) {
      indeg.set(t, indeg.get(t) - 1)
      if (indeg.get(t) === 0) ready.push(t)
    }
  }
  return out.length === services.length ? out : []
}
```

### 최소 정거장 경로 (어려움)

지하철 노선 `links` 는 서로 바로 이어진 역 쌍 `[a, b]` 의 배열이에요 (양방향).
`from` 역에서 `to` 역까지 가려면 최소 몇 정거장을 이동해야 하는지 반환하세요.
같은 역이면 0, 갈 수 없으면 -1.

```js
function solution(links, from, to) {
  if (from === to) return 0
  const g = new Map()
  for (const [a, b] of links) {
    if (!g.has(a)) g.set(a, [])
    if (!g.has(b)) g.set(b, [])
    g.get(a).push(b)
    g.get(b).push(a)
  }
  const dist = new Map([[from, 0]])
  const q = [from]
  while (q.length) {
    const s = q.shift()
    for (const t of g.get(s) || []) {
      if (dist.has(t)) continue
      dist.set(t, dist.get(s) + 1)
      if (t === to) return dist.get(t)
      q.push(t)
    }
  }
  return -1
}
```

### 다시 보낸 이벤트 걸러내기 (어려움)

스트림으로 들어오는 이벤트 `events` 는 `[이벤트 id, 초]` 쌍의 배열이고 시간 순서대로예요. 숫자 `ttl` 도 주어져요.
보내는 쪽이 재시도하면 같은 id 가 다시 와요. 중복 저장소는 **받아들인** 이벤트의 id 를 `ttl` 초 동안만 기억해요.
- 같은 id 를 받아들인 지 `ttl` 초가 안 됐으면 버려요 (버린 이벤트는 기억을 늘리지 않아요)
- `ttl` 초 이상 지났으면 새 이벤트로 받아들이고, 그 시각부터 다시 기억해요
받아들인 이벤트 수를 반환하세요.

```js
function solution(events, ttl) {
  const acceptedAt = new Map()
  let kept = 0
  for (const [id, second] of events) {
    const at = acceptedAt.get(id)
    if (at !== undefined && second - at < ttl) continue
    acceptedAt.set(id, second)
    kept++
  }
  return kept
}
```

## 캡스톤 대회

### 출근 출발 알림

> 도착해야 할 시각과 이동 시간으로 출발 시각을 알려 주고, 날씨에 맞는 준비물을 챙겨 주는 기능.

`capstone/departure.py` 모범 답안 (기능 점수 만점):

```python
"""맑은 출근길 · 출근 출발 알림 (캡스톤)"""


def leave_time(arrive_by, travel_min, buffer_min=5):
    """도착 시각에서 이동 · 여유 시간을 빼 출발 시각('HH:MM')을 돌려준다."""
    hours, minutes = map(int, arrive_by.split(':'))
    total = (hours * 60 + minutes - travel_min - buffer_min) % (24 * 60)
    return f'{total // 60:02d}:{total % 60:02d}'


def advice(pm10, rain):
    """미세먼지와 비 여부로 챙길 것 목록을 돌려준다."""
    items = []
    if pm10 >= 81:
        items.append('마스크')
    if pm10 >= 151:
        items.append('실외 이동 줄이기')
    if rain:
        items.append('우산')
    return items
```

**발표 질문**

1. leave_time('00:10', 30) 이 '23:35' 가 되게 한 방법은? → **분으로 바꿔 계산한 뒤 하루(1440분)로 나눈 나머지를 쓴다** (시각은 하루를 도는 값이라 % 1440 으로 감싸면 자정 앞뒤가 자연스럽게 이어져요.)
2. advice 의 81, 151 같은 기준값을 어떻게 다루는 게 좋을까? → **이름 있는 상수로 빼서 한 곳에서 바꿀 수 있게 한다** (기준은 바뀌어요(환경부 기준 개정 등). 상수로 이름을 붙이면 읽기 쉽고 고치기 쉬워요.)
3. 숨겨진 테스트에서 떨어지지 않으려면 무엇을 테스트에 더해야 할까? → **경계값: 80과 81, 150과 151, 자정 넘어가기, 여유 시간 0** (버그는 경계에 숨어요. "딱 기준값" 과 "기준 바로 아래" 를 둘 다 확인해요.)

### 역별 혼잡 제보 요약

> 제보 로그를 읽어 가장 혼잡한 역과 가장 붐비는 시간대를 뽑는 기능.

`capstone/station_report.py` 모범 답안 (기능 점수 만점):

```python
"""맑은 출근길 · 역별 혼잡 제보 요약 (캡스톤)"""
from collections import Counter


def parse(line):
    """제보 한 줄을 dict 로. 형식이 틀리면 None."""
    parts = line.strip().split(',')
    if len(parts) != 3:
        return None
    when, station, level = parts
    return {'hour': int(when.split(' ')[1].split(':')[0]), 'station': station, 'level': level}


def busiest(rows, n):
    """'혼잡' 제보가 많은 역 n개 (같으면 이름순)."""
    counts = Counter(r['station'] for r in rows if r['level'] == '혼잡')
    return [name for name, _ in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]]


def peak_hour(rows):
    """제보가 가장 많은 시 (같으면 이른 시각)."""
    counts = Counter(r['hour'] for r in rows)
    if not counts:
        return None
    return min(counts, key=lambda h: (-counts[h], h))
```

**발표 질문**

1. busiest 에서 "많은 순, 같으면 이름순" 정렬을 한 번에 하는 방법은? → **정렬 키를 (-개수, 이름) 튜플로 준다** (튜플은 앞 칸부터 비교돼요. 개수에 - 를 붙이면 큰 수가 먼저, 같으면 이름이 비교돼요.)
2. parse 가 이상한 줄에 None 을 돌려주게 한 이유는? → **나쁜 줄 하나 때문에 전체 요약이 죽지 않게, 호출하는 쪽이 걸러낼 수 있게** (입력은 항상 더러워요. 한 줄의 문제를 전체 장애로 키우지 않는 게 핵심이에요.)
3. 제보 수를 셀 때 쓴 도구로 가장 알맞은 것은? → **collections.Counter** (Counter 는 "몇 번 나왔나" 를 한 번에 세 줘요. 읽기도 쉽고 빨라요.)

## 하드 업무

포털 게시판에서 고르는 선택 업무. 힌트가 없습니다. `~/hard/<id>` 폴더에서 실행합니다.

### 새벽 3시, 게이트웨이가 500 을 뱉었다 (`night-outage`, 인턴부터)

> 짧게요. 사흘 동안 새벽마다 길찾기 API 가 500 을 냈어요. 로그는 ~/hard/night-outage/logs 에 날짜별로 있어요(시각 · IP · 메서드 · 경로 · 상태 · 걸린 ms). 원인을 찾고, 막고, 고쳐서 main 까지 올려 주세요. 답 파일은 answers/ 에 둬요.

1. 사흘 동안 상태 500 인 요청 수 → answers/errors.txt

   ```bash
   cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500' | wc -l > answers/errors.txt
   ```

2. 500 이 가장 많이 난 시(두 자리, 예: 07) → answers/hour.txt

   ```bash
   cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500 {print $1}' | cut -c12-13 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answers/hour.txt
   ```

3. 그 시간대 500 을 가장 많이 받은 IP → answers/ip.txt

   ```bash
   cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500 {print $1, $2}' | grep T03: | awk '{print $2}' | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > answers/ip.txt
   ```

4. 500 난 줄만 시간 순서대로 incident.log 로 (원래 줄 그대로)

   ```bash
   cat logs/access-0302.log logs/access-0303.log logs/access-0304.log | awk '$5 == 500' > incident.log
   ```

5. 그 IP 를 conf/blocklist.txt 에 한 줄 추가

   ```bash
   echo 10.0.0.66 >> conf/blocklist.txt
   ```

6. conf/gateway.conf 의 upstream_timeout 을 30s 로

   ```bash
   sed -i 's/upstream_timeout = 3s/upstream_timeout = 30s/' conf/gateway.conf
   ```

7. 두 설정을 hotfix/night-500 브랜치에 커밋

   ```bash
   git switch -c hotfix/night-500
   ```

   ```bash
   git add conf/gateway.conf conf/blocklist.txt
   ```

   ```bash
   git commit -m "fix: 새벽 500 - 타임아웃 30초, 공격 IP 차단"
   ```

8. main 에 머지

   ```bash
   git switch main
   ```

   ```bash
   git merge hotfix/night-500
   ```

### 정산 리포트 숫자가 안 맞는다 (`settlement-mismatch`, 주니어부터)

> 에휴… 재무팀이 3월 둘째 주 정산이 안 맞는대요. hard_orders(주문) · hard_refunds(실제 환불) · hard_members(회원)를 보고, 데이터를 바로잡고, 다시 안 틀리게 제약을 걸고, 정산 뷰를 새로 만들어 주세요. 환불 여부는 hard_refunds 가 맞아요.

1. 같은 order_no 로 두 번 들어간 주문은 id 가 작은 것만 남기기

   ```sql
   DELETE FROM hard_orders a USING hard_orders b WHERE a.order_no = b.order_no AND a.id > b.id
   ```

2. 환불 기록이 없는데 refunded 인 주문을 paid 로

   ```sql
   UPDATE hard_orders SET status = 'paid' WHERE status = 'refunded' AND order_no NOT IN (SELECT order_no FROM hard_refunds)
   ```

3. 환불됐는데 paid 로 남은 주문을 refunded 로

   ```sql
   UPDATE hard_orders SET status = 'refunded' WHERE order_no IN (SELECT order_no FROM hard_refunds)
   ```

4. order_no 가 다시는 겹치지 않게 UNIQUE 제약

   ```sql
   ALTER TABLE hard_orders ADD CONSTRAINT hard_orders_order_no_key UNIQUE (order_no)
   ```

5. 없는 회원의 주문은 비회원(id 0, 이름 '비회원', 등급 guest)으로 옮기기

   ```sql
   INSERT INTO hard_members VALUES (0, '비회원', 'guest')
   ```

   ```sql
   UPDATE hard_orders SET member_id = 0 WHERE member_id NOT IN (SELECT id FROM hard_members)
   ```

6. hard_orders.member_id 에 hard_members(id) 외래 키

   ```sql
   ALTER TABLE hard_orders ADD FOREIGN KEY (member_id) REFERENCES hard_members(id)
   ```

7. 날짜별 정산 뷰 hard_settlement(day, orders, paid, refunded): 주문 수, paid 금액 합, refunded 금액 합

   ```sql
   CREATE VIEW hard_settlement AS SELECT ordered_at AS day, count(*) AS orders,
     sum(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS paid,
     sum(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS refunded
     FROM hard_orders GROUP BY ordered_at
   ```

8. 등급별 매출 뷰 hard_grade_sales(grade, revenue): paid 만, 매출 큰 순

   ```sql
   CREATE VIEW hard_grade_sales AS SELECT m.grade, sum(o.amount) AS revenue FROM hard_orders o JOIN hard_members m ON m.id = o.member_id
     WHERE o.status = 'paid' GROUP BY m.grade ORDER BY revenue DESC
   ```

### 밤새 돈 통근 배치가 엉터리 숫자를 냈다 (`commute-batch`, 미들부터)

> 오… 이번 건 진짜 안 좋아요. 맑은 출근길 노선별 통근 리포트가 엉망이에요. 배치는 parse → clean → aggregate 세 모듈로 돌고, 모듈마다 테스트가 있어요(테스트는 고치지 마세요). 하나씩 고치고, 진짜 리포트를 뽑고, 브랜치로 올려 main 에 태그까지 달아 주세요.

1. test_parse.py 통과

   ```
   {
    "edit": {
     "file": "parse.py",
     "find": "    ride_id, line_name, minutes = line.strip().split(';')\n    return {'id': ride_id, 'line': line_name, 'minutes': minutes}",
     "replace": "    ride_id, line_name, minutes = line.strip().split(',')\n    return {'id': ride_id, 'line': line_name, 'minutes': int(minutes)}"
    }
   }
   ```

   ```bash
   python3 test_parse.py
   ```

2. test_clean.py 통과

   ```
   {
    "edit": {
     "file": "clean.py",
     "find": "    out = []\n    for r in rides:\n        if r['minutes'] < 0:\n            continue\n        out.append(r)\n    return out",
     "replace": "    out = []\n    seen = set()\n    for r in rides:\n        if not 1 <= r['minutes'] <= 180 or r['id'] in seen:\n            continue\n        seen.add(r['id'])\n        out.append(r)\n    return out"
    }
   }
   ```

   ```bash
   python3 test_clean.py
   ```

3. test_aggregate.py 통과

   ```
   {
    "edit": {
     "file": "aggregate.py",
     "find": "        a['total'] = r['minutes']\n        a['longest'] = min(a['longest'], r['minutes'])",
     "replace": "        a['total'] += r['minutes']\n        a['longest'] = max(a['longest'], r['minutes'])"
    }
   }
   ```

   ```bash
   python3 test_aggregate.py
   ```

4. run.py 결과를 report.csv 로

   ```bash
   python3 run.py > report.csv
   ```

5. 세 모듈 수정을 fix/commute-batch 브랜치에 커밋

   ```bash
   git switch -c fix/commute-batch
   ```

   ```bash
   git add parse.py clean.py aggregate.py
   ```

   ```bash
   git commit -m "fix: 통근 배치 파싱 · 정제 · 집계 버그"
   ```

6. main 에 머지

   ```bash
   git switch main
   ```

   ```bash
   git merge fix/commute-batch
   ```

7. main 에 v1.4.1 태그

   ```bash
   git tag v1.4.1
   ```

### 블랙프라이데이 전날 밤 (`black-friday`, 시니어부터)

> 음… 천천히 들어 봐요. 내일 오전 10시 대규모 할인이 열려요. 트래픽이 평소의 스무 배예요. 캐시 · 재고 · 판매 랭킹 · 결제 잠금(Redis)과 주문 토픽(Kafka)을 오늘 밤 안에 준비해 주세요. 재고와 판매량은 stock.csv · sales.csv 에 있어요. 키는 hard:*, 토픽은 hard-* 예요.

1. 상품 캐시 hard:cache:product:* 가 모두 10분(600초) 안에 만료되게 (설정 키는 그대로)

   ```bash
   redis-cli --scan --pattern "hard:cache:product:*" | xargs -I{} redis-cli EXPIRE {} 600
   ```

2. stock.csv 의 재고를 해시 hard:stock 에 (필드 sku, 값 수량)

   ```bash
   awk -F, 'NR>1 {print $1, $2}' stock.csv | xargs redis-cli HSET hard:stock
   ```

3. sales.csv 로 판매 랭킹 정렬 집합 hard:rank:sales (점수는 판매량)

   ```bash
   awk -F, 'NR>1 {print $2, $1}' sales.csv | xargs redis-cli ZADD hard:rank:sales
   ```

4. 판매 1~3위 sku 를 순서대로 answers/top3.txt 에 한 줄씩

   ```bash
   redis-cli ZREVRANGE hard:rank:sales 0 2 > answers/top3.txt
   ```

5. 결제 잠금 hard:lock:checkout: 값 batch, 비어 있을 때만, 30초 뒤 자동 해제

   ```bash
   redis-cli SET hard:lock:checkout batch NX EX 30
   ```

6. hard-orders 토픽 파티션을 12개로

   ```bash
   kafka-topics.sh --bootstrap-server localhost:9092 --alter --topic hard-orders --partitions 12
   ```

7. 실패한 주문을 받을 hard-orders-dlq 토픽(파티션 3, 보관 7일 = 604800000ms)

   ```bash
   kafka-topics.sh --bootstrap-server localhost:9092 --create --topic hard-orders-dlq --partitions 3 --replication-factor 3
   ```

   ```bash
   kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name hard-orders-dlq --alter --add-config retention.ms=604800000
   ```

8. 부하 시험 때 만든 hard-tmp-* 토픽 정리 (hard-orders 는 남김)

   ```bash
   kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic hard-tmp-load1
   ```

   ```bash
   kafka-topics.sh --bootstrap-server localhost:9092 --delete --topic hard-tmp-load2
   ```

### 이벤트 로그 이관, 숫자가 하나도 안 틀려야 한다 (`event-migration`, 리드부터)

> 빨리 설명할게요! 이벤트 로그를 MongoDB(hard.events)에서 파일(events.csv, DuckDB 로 읽음)로 옮기는 중이에요. 내보낸 파일이 정본이에요. 파일로 숫자를 확인하고 리포트를 만든 다음, 아직 Mongo 를 읽는 서비스를 위해 Mongo 쪽도 정본과 같게 정리해 주세요. 답 파일은 answers/ 에 둬요.

1. events.csv 의 구매(purchase) 금액 합 → answers/revenue.txt

   ```bash
   duckdb -csv -c "SELECT sum(amount) FROM 'events.csv' WHERE type = 'purchase'" > answers/revenue.txt
   ```

2. 구매 금액이 가장 큰 user_id → answers/top-user.txt

   ```bash
   duckdb -csv -c "SELECT user_id FROM 'events.csv' WHERE type = 'purchase' GROUP BY user_id ORDER BY sum(amount) DESC LIMIT 1" > answers/top-user.txt
   ```

3. 날짜별 리포트 report.csv: 머리줄 day,purchases,revenue, 날짜 순

   ```bash
   duckdb -csv -c "SELECT day, count(*) AS purchases, sum(amount) AS revenue FROM 'events.csv' WHERE type = 'purchase' GROUP BY day ORDER BY day" > report.csv
   ```

4. Mongo 의 QA 테스트 이벤트(type test) 삭제

   ```bash
   mongosh hard --eval 'db.events.deleteMany({type: "test"})'
   ```

5. Mongo 의 옛 필드 ts 를 at 으로 이름 바꾸기

   ```bash
   mongosh hard --eval 'db.events.updateMany({}, {$rename: {ts: "at"}})'
   ```

6. Mongo 에 빠진 이벤트를 채워 정본과 같은 수로 (필드: eventId · at · userId · type · amount)

   ```bash
   mongosh hard --eval 'db.events.insertMany([{eventId: 5010, at: "2026-04-06", userId: 204, type: "purchase", amount: 46000}, {eventId: 5034, at: "2026-04-08", userId: 207, type: "cart", amount: 0}, {eventId: 5051, at: "2026-04-09", userId: 202, type: "view", amount: 0}])'
   ```

7. "한 사람의 최근 이벤트" 조회용 인덱스 { userId: 1, at: -1 }

   ```bash
   mongosh hard --eval 'db.events.createIndex({userId: 1, at: -1})'
   ```

### 금요일 저녁, 릴리스 2.0 을 살려라 (`release-rescue`, CTO부터)

> 정리해서 말할게요. 오늘 밤 2.0 을 내야 하는데 release/2.0 이 엉망이에요. 수수료를 0 으로 만든 실험 커밋이 들어갔고, 운영 비밀값(.env.production)이 커밋됐고, develop 에만 있는 환불 반올림 수정이 필요해요. main 에는 그사이 1.9.1 핫픽스가 들어갔어요. 이미 다들 받아 간 브랜치라 이력은 다시 쓰지 말아 주세요.

1. release/2.0 에서 "수수료 0원 실험" 을 되돌리기 (이력은 남기고)

   ```bash
   git switch release/2.0
   ```

   ```bash
   git revert --no-edit HEAD~1
   ```

2. release/2.0 에서 .env.production 을 빼고 .gitignore 에 추가해 커밋

   ```bash
   git rm .env.production
   ```

   ```bash
   echo .env.production >> .gitignore
   ```

   ```bash
   git add .gitignore
   ```

   ```bash
   git commit -m "chore: 운영 비밀값을 저장소에서 제거"
   ```

3. develop 의 "환불 금액 반올림" 수정만 release/2.0 로 가져오기

   ```bash
   git cherry-pick develop~1
   ```

4. main 에 1.9.1 핫픽스가 있어요. 1.9.1 줄도 2.0.0 줄도 살려서 release/2.0 을 main 에 머지 (CHANGELOG 는 2.0.0 이 위)

   ```bash
   git switch main
   ```

   ```bash
   git merge release/2.0
   ```

   ```bash
   echo "# 변경 기록" > CHANGELOG.md
   ```

   ```bash
   echo "- 2.0.0 정기 결제" >> CHANGELOG.md
   ```

   ```bash
   echo "- 1.9.1 결제 영수증 시간대 수정" >> CHANGELOG.md
   ```

   ```bash
   git add CHANGELOG.md
   ```

   ```bash
   git commit -m "merge: release/2.0"
   ```

5. main 에 v2.0.0 태그

   ```bash
   git tag v2.0.0
   ```

6. develop 에 main 을 머지해 2.0 과 1.9.1 을 반영 (분할 결제 베타는 그대로)

   ```bash
   git switch develop
   ```

   ```bash
   git merge main
   ```
