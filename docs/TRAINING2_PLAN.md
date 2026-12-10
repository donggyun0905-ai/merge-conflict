# 기초 교육 2차 계획

다른 계정의 AI 가 이 문서만 보고 이어서 만들 수 있게 쓴 실행 계획이에요. 2026-12-09 사용자 요청 ("git 만 기초부터 차근차근인데 나머지도 그렇게") 에서 나왔어요.

## 0. 시작하기 전에

- [STATUS.md](STATUS.md) 의 "다음 할 일" 9번 (기초 교육) 을 먼저 읽어요. 1차 교육 (#148 · #149 · #150) 이 어떻게 만들어졌는지 적혀 있어요.
- 1차 교육 코드: `src/missions/training/*.ts`, 넣는 자리 `src/data/campaign.ts` 의 `trainingBefore` (Day 3 SQL 은 `campaign` 에 직접), 테스트 `src/tests/training.test.ts`.
- Git 입사 교육 (`src/missions/onboarding.ts`) 이 본보기예요. 이름은 모두 정해 주고, 힌트에 명령을 그대로 쓰고, 막히면 `stuck` 으로 이유를 알려 줘요.
- 한 PR 에 이 문서의 한 항목 (T2-1 … T2-7) 만 해요. 9장 표의 상태를 같은 PR 에서 고쳐요.

## 1. 지금 있는 것 (1차, 2026-12-09)

| 도구   | 교육 id                          | 언제 (앞에 오는 업무)             | 단계                                                                                 |
| ------ | -------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------ |
| Git    | `onboard-*` 4개                  | Day 1, `commute-dust-grade` 앞    | 12단계: config → init · add · commit → branch · merge → clone                        |
| SQL    | `edu-sql-read` · `edu-sql-write` | Day 3, `stray-debug-changes` 다음 | 8단계: SELECT · WHERE · count · ORDER BY · CREATE · INSERT · UPDATE · BEGIN/ROLLBACK |
| Linux  | `edu-linux-logs`                 | `api-timeout-logs` (주니어)       | 5단계: uname · wc · tail · grep -c · `>` · systemctl                                 |
| Redis  | `edu-redis-basics`               | `cache-ttl-stale` (주니어)        | 4단계: PING · SET · GET · TTL · EXPIRE · DEL                                         |
| Mongo  | `edu-mongo-basics`               | `mongo-chat-index` (주니어)       | 5단계: ping · insertMany · find · count · createIndex · explain                      |
| DuckDB | `edu-duckdb-basics`              | `orders-quality-check` (주니어)   | 5단계: CSV 읽기 · SUMMARIZE · GROUP BY · COPY TO                                     |
| Python | `edu-python-basics`              | `daily-stats-batch-crash` (미들)  | 4단계: 실행 · Traceback 읽기 · 고쳐서 테스트 통과                                    |
| Kafka  | `edu-kafka-basics`               | `engram-outbox` (시니어)          | 5단계: 토픽 · 키 메시지 · 그룹으로 읽기 · LAG                                        |

이미 되는 것 (다시 만들지 않아요):

- 업무 카드의 힌트 상자 (`StepHint.vue`) 가 업무 `chapter` 에 움직이는 그림이 있으면 `그림으로 보기` 를 보여 줘요.
- 교육 중 퇴근은 벌점 방문이 없어요 (`inTraining`, id 가 `onboard-` · `edu-` 로 시작).
- 이미 그 업무를 지난 세이브에는 교육이 안 들어가요 (`trainingBefore` 는 그 업무가 처음 나올 때만).

## 2. 남은 빈 곳

1. **가르치는 사람이 모두 한결 팀장이에요.** 도구 담당 동료가 가르치면 인연 (`bond`) 과 이어지고, 회사 사람들이 살아 있어 보여요.
2. **분량이 Git 보다 훨씬 적어요.** Git 은 4개 · 12단계인데 다른 도구는 1개 · 4~5단계예요. 첫 업무는 풀리지만 그다음 업무 (JOIN, 자료형, 집계 파이프라인, 윈도 함수 등) 에서 다시 처음 보는 개념이 나와요.
3. **터미널 자체의 기초가 없어요.** Git 교육이 `cd` · `ls` · `echo >` 를 이미 아는 것처럼 써요. 파이프 · 권한 · 프로세스도 업무에서 처음 봐요.
4. **화면으로 해 본 적이 없어요.** 1차 교육은 테스트 (엔진) 로만 확인했어요. DB 클라이언트 · Redis 콘솔 · Mongo 셸 · DuckDB 노트북 · Kafka UI · Python 앱에서 직접 쳐서 통과하는지는 아무도 안 봤어요.
5. **교육이 든 날 아침이 길어요.** 교육과 그 업무가 같은 날 아침에 한꺼번에 와요. 다른 업무가 큐에 남아 있으면 하루가 넘쳐요.

## 3. 원칙 (모든 2차 교육)

- Git 교육과 같은 모양: 이름은 다 정해 줘요 (`~/edu-…`, `edu_…` 표, `edu:…` 키, `edu-…` 토픽), 한 단계에 개념 하나, 힌트에 명령 그대로.
- 업무 데이터는 건드리지 않아요. 교육은 자기 이름 (edu) 만 만들고 지워요. 판정은 결과로 하고, 아무것도 바꾸지 않는 단계 (조회) 만 명령 기록 (`ranCommand`) 으로 봐요.
- GUI 와 CLI 둘 다 통과해야 해요 (사용자 요청). 판정이 한쪽 (예: `redis-cli` 만) 에서만 맞으면 안 돼요. 1차 Redis 교육의 `ranRedis` 처럼 두 길을 다 봐요.
- 막히는 흔한 실수 하나씩은 `stuck` 으로 알려 줘요 (`game/naming.ts` `explainStuck`, STATUS 7번 "말없이 막히는 곳을 남기지 않아요").
- 학습 원칙 (STAGE8_PLAN.md 1-1 장): 교육을 끝내면 작은 보상만 (숙련도 · 담당 동료 호감도 조금). 돈 · 큰 보상은 없어요.
- 2차 교육도 `trainingBefore` 로 "처음 그 개념이 나오는 업무" 앞에 넣어요. 예전 세이브는 그 업무를 이미 지났으면 안 받아요.
- 풀이 (`solution`) 는 테스트가 엔진에서 실제로 돌려요 (1차 `training.test.ts` 와 같은 방식).

## 4. 할 일 (PR 하나씩)

### T2-1 담당 동료가 가르치기

- 교육의 `story` 대사를 그 도구 담당 동료가 말하게 해요 (`data/bond.ts` 의 `stackExpert`). 업무 요청자 (`mission.from`) 는 지금처럼 한결 팀장 (`BossId` 만 됨) 으로 두고, 대사 `from` 만 바꿔요 (`Line.from` 은 `RoomId` 라 동료도 돼요).

| 도구           | 담당 (`stackExpert`)                                                    |
| -------------- | ----------------------------------------------------------------------- |
| Linux          | 오태식 (`taesik`)                                                       |
| SQL            | 윤성호 (`sungho`)                                                       |
| Python         | 김하늘 (`haneul`)                                                       |
| Redis · Mongo  | 문재현 (`jaehyun`)                                                      |
| Kafka · DuckDB | 서지윤 (`jiyoon`)                                                       |
| Git            | 최유나 (`yuna`), 단 입사 교육은 한결 팀장 그대로 (첫날이라 팀장이 맞음) |

- 한결 팀장은 첫 줄 하나만: "오늘 OO 교육은 ○○ 님이 해 줄 거예요."
- 말투는 `data/voices.ts` 의 그 사람 말투를 따라요. 블랙기업 루트에서는 `cast.black` 이라 자회사 사람이 말하고 `blackVoice` 가 바꿔요 (새로 할 일 없음, 확인만).
- 교육을 끝내면 담당 동료 호감도 +2 (`balance.bond.training` 새 값, 하루 수다 제한 `casualPerDay` 와 별개). 학습으로 오르는 호감도라 원칙에 맞아요.
- 테스트: 교육마다 대사 `from` 이 담당 동료인지, 끝내면 호감도가 오르는지.

실제로 만든 것 (2026-12-09):

- `Line.from` 은 계획과 달리 `BossId` 였어요. `RoomId` 로 넓혔고, 동료 대사에는 답장 고르기 (`prompt`) 가 붙지 않아요 (`post` 가 팀장 방일 때만 `pending`).
- 한결 팀장 첫 줄의 이름은 `{{sungho}}` 처럼 써요. `voiced` 가 그 자리 사람 이름으로 바꿔서 블랙기업 루트에서는 자회사 사람 이름이 나와요.
- 대사는 `voices.ts` 의 말투를 손으로 따라 썼어요 (성호 "에휴 · 꼭이요", 태식 짧게, 재현 "음… · 냉장고 · 유통기한", 지윤 "바로바로 · 아 그리고 · 멱등하게요", 하늘 "오!"). SQL 쓰기 교육은 읽기 교육 바로 다음이라 팀장 소개 없이 성호가 이어서 해요.
- 호감도: 교육 (`onboard-` · `edu-`) 을 끝내면 담당 동료 `balance.bond.training` (+2), 업무는 그대로 +3. 입사 교육 (Git) 도 +2 가 최유나에게 가요 (예전엔 +3).

### T2-2 터미널 기초 (Day 1, Git 교육 앞)

- 새 `edu-terminal-basics`: `pwd` → `ls` · `ls -a` → `cd` · `cd ..` · `cd ~` → `mkdir` → `echo … > 파일` · `cat`. 폴더 `~/edu-terminal`. 4~5단계.
- `campaign` Day 1 의 맨 앞에 넣어요. Day 1 이 길어지니 Git 교육의 `parSeconds` 합을 다시 보고, 첫날 아침 한결 팀장 대사를 고쳐요 ("교육 5개").
- 예전 세이브 (Day 2 이후) 에는 안 들어가요 (Git 교육과 같은 처리).

실제로 만든 것 (2026-12-10):

- `src/missions/training/terminal.ts` 의 `terminalBasics` (`edu-terminal-basics`, 5단계, `parSeconds` 180). 연습 폴더 `~/edu-terminal` 에 `readme.txt` 와 숨은 `.memo.txt` 를 만들어 둬요 (다시 받아도 내 것은 그대로).
- 판정: `pwd` · `ls -a` · `cat` 은 명령 기록, 나머지는 결과 (`cd` 는 지금 위치, `mkdir` 은 폴더가 있고 홈으로 돌아왔는지, 파일은 내용). 엔진은 고치지 않았어요 (명령이 다 있었음).
- `stuck`: practice 를 홈에 만들었을 때, 폴더를 만들고 홈으로 안 돌아왔을 때, hello.txt 를 다른 폴더에 만들었을 때 · 비어 있을 때.
- 가르치는 사람: Day 1 이라 한결 팀장 (T2-1 의 입사 교육 예외와 같음). `skill` 이 Linux 라 호감도 +2 는 오태식에게 가요.
- "바탕화면에서 터미널을 열고" 안내를 Git 교육 1 에서 터미널 교육으로 옮겼어요. Day 1 아침 대사는 "입사 교육 5개로 터미널과 Git".
- 테스트 `src/tests/terminalTraining.test.ts`.

### T2-3 Linux 2부: 파이프 · 권한 · 프로세스

- 새 `edu-linux-pipes`, `slow-endpoint-report` (미들, Python · Linux) 앞에 (`trainingBefore`).
- 단계: `cat … | grep … | wc -l` (파이프) → `sort | uniq -c | sort -rn | head` (많이 나온 것 세기) → `ls -l` 로 권한 읽기 · `chmod +x` 로 스크립트 실행 → `ps aux | grep` · `kill` (연습 프로세스만).
- 엔진에 없는 명령이 있으면 이 PR 에서 채워요 (2026-12-09 기준 `chmod` 와 실행 권한이 없어요. `sort` · `uniq` · `ps` · `kill` 은 있어요) (`terminal/linuxTools.ts`, 없는 것은 `commands[name] ??=`). `ps` 의 연습 프로세스는 `terminal/system.ts` 에 교육용 유닛 하나를 더해요 (끝내도 되는 것).

실제로 만든 것 (2026-12-10):

- `missions/training/linuxPipes.ts` (`edu-linux-pipes`, 오태식): 파이프 (`cat | grep POST | wc -l`) → `cut -d' ' -f4 | sort | uniq -c | sort -rn | head -3 > top.txt` → `ls -l` · `./count.sh` (허가 거부) · `chmod +x` → `ps aux | grep edu-pipes` · `kill 4242`. 판정은 첫 단계만 명령 기록, 나머지는 결과 (top.txt 내용, count.sh 의 x 와 report.txt, 연습 프로세스가 사라졌는지).
- 엔진에 없던 것: `chmod` (+x · u+x · go-r · a=r · 숫자), `ls -l` 앞 권한 칸 (`-rw-r--r-- 1 intern intern 크기 이름`), `stat` 의 진짜 권한, **스크립트 실행** (`./파일` 은 x 가 있어야, `bash 파일` · `sh 파일` · `bash -c` 는 없어도. 줄마다 셸로, 안의 `cd` 는 밖에 남지 않음, 5단계까지). 권한 계산은 `terminal/perms.ts`. 게임이 쓰는 파일 기본값 (0o666 · 0o777) 은 644 · 755 로 보여요.
- `Disk.writeText` 가 이제 mode 를 넘기지 않아요: 새 파일은 0o666, 다시 쓴 파일은 원래 권한 그대로 (chmod +x 가 편집 뒤에도 남음).
- 연습 프로세스: `terminal/system.ts` 의 `edu-worker` (PID 4242, CPU 97%, `python3 /home/intern/edu-pipes/busy_loop.py`). `/tmp/edu-worker.pid` 가 있는 동안만 보이고, kill (서버 관리 앱 버튼 포함) 하면 그 파일이 지워져요. 교육이 오늘 업무도 큐에도 없으면 다음 아침 (`day.started`) 에 저절로 꺼져요 (`game/eduCleanup.ts`).
- `stuck`: `./count.sh` 를 했는데 x 가 없으면 chmod 안내, kill 에 이름을 넣으면 PID 안내, kill 로 commute-api 를 꺼 버렸으면 `systemctl restart` 안내.
- 레퍼런스 Linux 책에 `chmod` 항목 (19개). 테스트는 `src/tests/trainingPipes.test.ts`.

### T2-4 SQL 3: JOIN · GROUP BY

- 새 `edu-sql-join`, `orphan-reports-join` (미들) 앞에.
- 연습 표 `edu_teams` · `edu_people` 를 교육이 만들어 둬요 (`prepareWork`). 단계: INNER JOIN → LEFT JOIN 으로 짝 없는 줄 찾기 (`IS NULL`) → GROUP BY · HAVING.
- `stuck`: JOIN 조건을 빼서 줄 수가 곱해진 경우 (카티션 곱) 를 알아채서 알려 줘요.

실제로 만든 것 (2026-12-10):

- `missions/training/sqlJoin.ts` (`edu-sql-join`, 윤성호, 4단계 · 300초): INNER JOIN (사람 + 팀 이름) → LEFT JOIN … `IS NULL` (없어진 팀 9번을 가리키는 2명) → `GROUP BY` · `count(*)` (백엔드 3 · 데이터 2 · 인프라 1) → `HAVING count(*) >= 2`. 모두 조회라 판정은 SQL 기록 (두 표를 다 쓰고 ON / USING 이 있는지).
- 연습 표는 계획과 달리 `prepareWork` 가 아니라 `setupDb` 로 만들어요 (DB 준비는 그쪽, 1차 SQL 쓰기 교육과 같음). 받을 때마다 지우고 새로 만들어요.
- `stuck`: 두 표를 ON · USING · `WHERE … =` 없이 쓰면 카티션 곱 (8 × 4 = 32줄) 안내, 그냥 JOIN 에 `IS NULL` 이면 LEFT JOIN 안내, `WHERE count(*)` 면 HAVING 안내.
- 테스트는 `src/tests/trainingJoin.test.ts` (풀이 결과 줄까지 비교).

### T2-5 Python 2: 노트북 · 자료 다루기

- 새 `edu-python-notebook`, `chatbot-llm-fallback` (미들) 앞에.
- Python 앱 (`PythonApp`, 노트북 + REPL 같은 커널) 을 쓰는 법: 셀 실행 → 변수 패널 → 리스트 · 딕셔너리 → 파일 읽기 (`~/edu-python/visits.csv`) → 함수로 묶어 `.py` 로 저장 → 터미널 `python3` 로 실행.
- 판정은 저장된 파일과 그 실행 결과로 해요 (셀 실행 기록이 남는지 먼저 확인: `src/python/kernel.ts`).

실제로 만든 것 (2026-12-10):

- `missions/training/pythonNotebook.ts` (`edu-python-notebook`, 김하늘, 5단계): 셀 실행 · 변수 패널 (리스트 `visits = [...]`) → 딕셔너리 (`totals["home"] += 120`) → `csv.DictReader` 로 `~/edu-python/visits.csv` 읽기 → `def page_totals(path)` 를 `~/edu-python/visits_report.py` 로 저장 → 터미널 `python3 visits_report.py` 의 출력에 페이지별 합계 (home 358 · map 157 · ranking 96).
- 판정: 1~3단계는 명령 기록. Python 앱 노트북 셀 · python3 탭 (`python`, #155) 과 터미널 `python3 -c "…"` (`shell`) 둘 다 봐요. 4단계는 파일 (`def` 와 `visits.csv` 가 있음), 5단계는 실행 결과예요.
- 실행 결과를 보려고 `PythonRun` 에 `output` (stdout + stderr 끝 2000자) 을 더했어요. 터미널 `python3 파일` 과 노트북에서 고치지 않은 파일을 "모두 실행" (`notePythonRun`) 둘 다 남겨요.
- `stuck`: `FileNotFoundError` 면 `cd ~/edu-python`, `TypeError … str` 이나 `12095143` 처럼 이어 붙은 합계면 `int()` 안내.
- 1차 Python 교육 파일 (hello.py · average.py) 은 건드리지 않고, 받을 때마다 예전 visits_report.py 를 지워요. 테스트는 `src/tests/trainingNotebook.test.ts`.

### T2-6 데이터 도구 2부 (Redis · Mongo · DuckDB · Kafka)

각각 PR 을 나눠도 돼요. 모두 `trainingBefore` 로 그 개념이 처음 나오는 업무 앞에 넣어요.

| 교육 id               | 앞에 오는 업무                   | 배우는 것                                                                               |
| --------------------- | -------------------------------- | --------------------------------------------------------------------------------------- |
| `edu-redis-types`     | `walk-weekly-ranking` (미들)     | 해시 (HSET · HGETALL), 리스트 (LPUSH · LRANGE), 정렬 집합 (ZADD · ZREVRANGE WITHSCORES) |
| `edu-mongo-aggregate` | `member-schema-migration` (미들) | `updateMany` · `$set` · `$unset`, `aggregate` 의 `$match` → `$group` → `$sort`          |
| `edu-duckdb-window`   | `batch-skew-salting` (미들)      | 윈도 함수 (`ROW_NUMBER() OVER (PARTITION BY …)`), 치우친 키 세기                        |
| `edu-kafka-offsets`   | `rebalance-storm` (시니어)       | 컨슈머 둘로 파티션 나눠 받기, 오프셋 되감기 (`--reset-offsets --to-earliest`)           |

- GUI (Redis 브라우저 · Mongo 탐색기 · DuckDB 노트북 · Kafka UI) 에서 해도 통과해야 해요. GUI 에서 한 일이 명령 기록에 남는지 먼저 확인하고, 안 남으면 결과로만 판정해요.

실제로 만든 것 (T2-6, 2026-12-10):

- **Redis (`missions/training/redisTypes.ts`, 문재현):** 해시 `edu:profile:1` (HSET · HGETALL) → 리스트 `edu:recent` (LPUSH · LRANGE) → 정렬 집합 `edu:score` (ZADD · ZINCRBY 로 u3 를 390 으로 · ZREVRANGE WITHSCORES) → 셋 다 DEL. 만든 단계는 "지금 그 모양으로 있음" 또는 "만든 뒤 DEL 로 지움" 으로 판정해요 (마지막 단계가 지워도 앞 단계가 남게). 읽기는 명령 기록: 터미널 · 콘솔 앱, 그리고 키 브라우저에서 키를 열면 남는 `TYPE 키` 도 읽은 것으로 쳐요. 브라우저 줄은 `A; B` 로 묶여 와서 `;` 뒤도 봐요. `stuck`: WRONGTYPE (해시 키에 SET · GET), ZADD 를 다시 해서 점수가 390 이 아님, ZRANGE 로 낮은 순만 봄. 테스트 `src/tests/trainingRedisTypes.test.ts`.
- **Mongo (`missions/training/mongoAggregate.ts`, 문재현):** 연습 컬렉션 `edu.people` (6명, 둘은 옛 칸 `tel`, 셋은 남은 칸 `tmp`) 을 교육이 만들어 둬요. `updateMany({ team: "data" }, { $set: { floor: 7 } })` → `$unset: { tmp: "" }` · `$rename: { tel: "phone" }` → `aggregate([$match, $group, $sort])`. 고치는 단계는 문서로, 집계는 명령 기록 (터미널 · 셸 앱 · 탐색기 Aggregations 탭이 한 줄로 남김) 으로 판정해요. `stuck`: updateOne 이라 한 명만 바뀜, `$group` 뒤에 `$match`, `_id: "team"` ($ 빠짐). 테스트 `src/tests/trainingMongoAggregate.test.ts`.
- **DuckDB (`missions/training/duckWindow.ts`, 서지윤):** 연습 파일 `~/edu-window/events.csv` (64건, 사용자 7 이 40건). 사용자별 수를 많은 순으로 `counts.csv` 에 → `sum(count(*)) OVER ()` 로 비율 (명령 기록: 터미널 · 노트북 · duckdb 탭) → `row_number() OVER (PARTITION BY user_id ORDER BY ts DESC)` 의 rn = 1 을 `latest.csv` 에 (`QUALIFY` 도 됨). 파일은 내용으로 판정해요. event_id 가 섞여 있어서 큰 id 로 고르면 틀려요. `stuck`: rn = 1 을 안 걸러 사용자가 여러 줄, ORDER BY 방향. 테스트 `src/tests/trainingDuckWindow.test.ts`.
- **Kafka (`missions/training/kafkaOffsets.ts`, 서지윤):** 연습 토픽 `edu-orders` (파티션 4개, 메시지 12개) 와 연습 컨슈머 서비스 `edu-counter@N` (systemd 템플릿 유닛처럼 번호마다 한 대, 그룹 `edu-counter`, `kafka/eduCounter.ts`). 처음엔 1대가 4개를 다 가져요. `--describe --members --verbose` → `systemctl start edu-counter@2` 로 2개씩 (리밸런스) → `systemctl stop 'edu-counter@*'` 뒤 `--reset-offsets --to-earliest --dry-run` · `--execute` 로 LAG 12. 서버 관리 앱에 `edu-counter@1` · `@2` 가 보여서 버튼으로 켜고 꺼도 되고, Kafka UI 의 그룹 페이지 · 오프셋 되감기 폼으로도 통과해요. 2대로 나눈 것은 그룹의 리밸런스 기록 (`edu-counter-2 참가`) 으로 봐서 끈 뒤에도 남아요. 그룹 이름은 1차 Kafka 교육의 `edu-reader` 와 겹치지 않게 했어요. `stuck`: 돌고 있는데 되감기 (inactive 아님), dry-run 만 함, 컨슈머 3대 이상. 테스트 `src/tests/trainingKafkaOffsets.test.ts`.

### T2-7 화면 확인과 아침 길이

- 영상 시나리오 `tools/video/training.mjs`: 1차 · 2차 교육을 **GUI 앱에서** 처음부터 끝까지 풀어요 (DB 클라이언트, Redis 콘솔, Mongo 셸 앱, DuckDB 노트북, Kafka UI, Python 앱). 안 되는 곳은 이 PR 에서 고쳐요.
- 아침 길이: 교육과 업무가 같은 날 오는데 어제 업무가 아직 큐에 있으면, 교육과 그 업무는 다음 아침으로 미뤄요 (`rules.ts` 의 `trainingBefore` 쓰는 곳). 테스트: 큐가 있으면 미뤄지고, 비면 그날 와요.
- STATUS.md "라이브에서 확인 못 한 것" 의 1차 교육 줄을 확인한 만큼 지워요.

실제로 만든 것 (2026-12-10):

- 2차 교육은 아직 없어서 1차 8개 (SQL 2 · Linux · Redis · Mongo · DuckDB · Python · Kafka) 를 풀었어요. `node tools/video/training.mjs` 는 교육마다 단계 결과 (`done: "1111"`) 와 스크린샷을 내요. 판정을 돕는 `checkWork` 를 따로 부르지 않아서, 게임이 스스로 단계를 넘기는지까지 봐요. 2차 교육을 만들면 이 파일에 한 함수씩 더해요.
- 고치기 전: Redis (PING 버튼 없음, 키를 열어도 GET 이 안 남음, 여러 명령이 `A; B` 한 줄), Mongo (Compass 의 찾기 · Explain · 접속이 기록에 안 남음), DuckDB (노트북 · CLI 탭은 읽기면 판정을 안 부름, 버전은 터미널만), Python (파일 칸의 `~/` 를 못 읽고 저장하면 게임 오류 창, 노트북 실행은 파일 실행으로 안 침), Kafka (UI 에서 한 일이 기록 · 판정에 안 감, 명령어 탭도 판정을 안 부름) 다섯 개가 GUI 로 안 끝났어요.
- 고친 방식: GUI 가 스스로 보내는 읽기는 같은 CLI 줄로 `logCommand` (친 명령 수에는 안 셈), 앱에서 한 일 뒤에는 늘 `afterChange`. 판정은 넓히기만 했어요 (Redis `;` 뒤 명령, DuckDB `SELECT version()`, Python `sys.version`). CLI 로 하는 길은 그대로예요.
- 아침 길이: `rules.ts` 는 이미 어제 업무가 남은 아침에 순번 업무 (교육 포함) 를 안 줘요. 사용자가 "테스트만 더하기" 를 골랐어요 (2026-12-10). 날짜로 오는 Day 3 SQL 교육은 그대로 그날 와요.

### T2-7 뒤: 앱 힌트와 Git 입사 교육 앱 길 (#160)

- 사용자 요청 (2026-12-10): Git 입사 교육도 앱으로 다시 풀어 보고, 힌트가 CLI 위주라 앱으로 가는 길도 알려 주기.
- `MissionStep.gui`: 같은 단계를 앱으로 하는 길. 업무 카드 힌트 (`StepHint.vue`) 와 업무 기록실은 "터미널" · "앱" 두 줄로 보여요. 교육의 모든 단계에 있어야 해요 (`trainingGui.test.ts`). 터미널 힌트에 섞여 있던 앱 이야기 (Redis · DuckDB · Python · Kafka) 는 `gui` 로 옮겼어요.
- 소스 제어 앱을 인턴부터 (사용자 결정), `저장소` 탭 (열기 · 새 저장소 · clone · 내 정보). 코드 앱은 경로로 열기 · 새 파일. 서버 관리 `개요` 가 `uname -a` 를 보여 주고 기록해요.
- `training.mjs` 에 Git 입사 4개 · SQL 3 · Linux 2부를 더해 14개 모두 앱으로 통과. 앱 버튼이 없는 곳은 그 앱의 명령 칸 (서버 관리 `터미널` 탭, Kafka `명령어` 탭, Python `python3` 탭) 을 써요.
- 2차 교육 (T2-2 · T2-5 · T2-6) 을 만들 때: 단계마다 `gui` 를 쓰고, `training.mjs` 에 앱으로 푸는 함수를 하나 더해 돌려 봐요.

### T2-7 뒤: 앱 힌트와 Git 입사 교육 앱 길 (#160)

- 사용자 요청 (2026-12-10): Git 입사 교육도 앱으로 다시 풀어 보고, 힌트가 CLI 위주라 앱으로 가는 길도 알려 주기.
- `MissionStep.gui`: 같은 단계를 앱으로 하는 길. 업무 카드 힌트 (`StepHint.vue`) 와 업무 기록실은 "터미널" · "앱" 두 줄로 보여요. 교육의 모든 단계에 있어야 해요 (`trainingGui.test.ts`). 터미널 힌트에 섞여 있던 앱 이야기 (Redis · DuckDB · Python · Kafka · Mongo 집계) 는 `gui` 로 옮겼어요.
- 소스 제어 앱을 인턴부터 (사용자 결정), `저장소` 탭 (열기 · 새 저장소 · clone · 내 정보). 코드 앱은 경로로 열기 · 새 파일. 서버 관리 `개요` 가 `uname -a` 를 보여 주고 기록해요. Mongo 탐색기 `집계` 실행 뒤 판정.
- `training.mjs` 에 터미널 기초 · Git 입사 4 · SQL 3 · Linux 2부 · Redis 자료형 · Mongo 집계를 더해 17개 모두 앱으로 통과. 앱 버튼이 없는 곳은 그 앱의 명령 칸 (서버 관리 `터미널` 탭, Kafka `명령어` 탭, Python `python3` 탭) 을 써요. 플레이마다 게임 시계를 아침으로 돌려요 (17개를 이어 하면 점심 방문 · 장애가 끼어들어서).
- 남은 2차 교육 (T2-5 · T2-6 DuckDB · Kafka) 을 만들 때: 단계마다 `gui` 를 쓰고, `training.mjs` 에 앱으로 푸는 함수를 하나 더해 돌려 봐요.

## 5. 숫자

| 값                         | 정할 값 | 이유                                         |
| -------------------------- | ------- | -------------------------------------------- |
| 교육 하나의 단계           | 3~5     | Git 교육과 같은 크기, 하루에 다른 일도 하게  |
| 교육 하나의 `parSeconds`   | 120~300 | 1차 교육과 같은 범위                         |
| 담당 동료 호감도 (교육 끝) | +2      | 업무 끝 +3 보다 작게, 수다 하루 +1 보다 크게 |
| 2차 교육 수                | 8       | T2-2 1 · T2-3 1 · T2-4 1 · T2-5 1 · T2-6 4   |

## 6. 하지 말 것

- 업무 데이터 (members, 앱 캐시 키, 업무 토픽 등) 를 교육이 바꾸지 않아요.
- 교육에 돈 · 칭호 · 컷신을 주지 않아요 (학습 원칙: 큰 보상은 업무 · 시험 · 대회).
- 한 날에 교육 둘 이상을 몰지 않아요 (Day 1 · Day 3 처럼 이미 정해진 날 빼고).
- 판정을 CLI 명령 모양에만 묶지 않아요 (GUI 로 한 사람도 통과).

## 7. 순서와 상태

| 순서 | 항목                       | 먼저 있어야 할 것 | 상태 |
| ---- | -------------------------- | ----------------- | ---- |
| 1    | T2-1 담당 동료가 가르치기  | -                 | 끝   |
| 2    | T2-7 화면 확인 · 아침 길이 | -                 | 끝   |
| 3    | T2-2 터미널 기초           | -                 | 끝   |
| 4    | T2-3 Linux 2부             | T2-1              | 끝   |
| 5    | T2-4 SQL 3                 | T2-1              | 끝   |
| 6    | T2-5 Python 2              | T2-1              | 끝   |
| 7    | T2-6 데이터 도구 2부 (4개) | T2-1              | 끝   |

T2-1 · T2-7 · T2-2 는 서로 파일이 겹치지 않아 동시에 해도 돼요. T2-3 부터는 T2-1 의 "담당 동료 대사" 모양을 따라 만들어요.
