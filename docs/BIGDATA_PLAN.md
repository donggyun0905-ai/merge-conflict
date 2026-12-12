# 빅데이터 엔지니어 코스 계획 (삼성 목표)

사용자의 목표는 삼성 (전자 DS부문 · SDS 등) 데이터 엔지니어 입사예요 (2026-12-10). 이 문서는 게임에 더할 코스를 우선순위대로 적은 실행 계획이에요. 사용자가 "계획서대로 진행" 으로 승인했어요 (2026-12-10). 근거 (채용 공고 · 전형) 와 게임 밖 준비는 Claude 문서 "삼성 빅데이터 엔지니어 학습 계획서" 에 있어요.

## 근거 요약

- 삼성전자 DS부문 2026 하반기 3급 공고의 데이터 직무: 데이터 파이프라인 · 데이터 레이크/DW · 거버넌스 · BI · Kubernetes 기반 클라우드 · CI/CD (AX/PI센터), 통계 · 머신러닝으로 수율 · 불량 분석 (메모리 · Foundry · TSP).
- SW 직군은 GSAT 대신 **SW역량테스트**: PC 로 2문제 240분, C · C++ · Java · Python (JavaScript 는 없음).

## 코스 (순서대로, 한 PR 에 한 덩어리)

| 순위 | 코스                | 게임에서 하는 방식                                                              | 상태            |
| ---- | ------------------- | ------------------------------------------------------------------------------- | --------------- |
| 1a   | 코딩 대회 Python    | 사내 코딩 대회를 Python 으로도 (언어 고르기, 언어마다 코드 따로)                | 끝 (#170)       |
| 1b   | SW역량테스트 연습실 | 표준 입출력 문제 (구현 · 시뮬레이션 · BFS/DFS · 백트래킹), 240분 2문제 모의고사 | 끝 (#171)       |
| 2    | Spark (PySpark)     | Pyodide 위 PySpark 흉내 API + Spark UI (스테이지 · 셔플 · 쏠림)                 | 끝 (#172, #173) |
| 3    | 데이터 모델링 · DW  | 정규화 · 스타 스키마 · SCD · 브론즈/실버/골드 (SQL 콘솔 · DuckDB)               | 끝 (#174)       |
| 4    | Airflow             | DAG · 의존성 · 재시도 · 백필 시뮬레이터, 긴급: 새벽 배치 실패                   | 끝 (#177)       |
| 5    | Docker · Kubernetes | docker · kubectl 시뮬레이터, 긴급: OOMKilled                                    | 끝 (#184, #190) |
| 6    | 통계 · 공정 데이터  | pandas · 관리도 (SPC) · 회귀로 불량 원인                                        | 끝 (#193)       |
| 7    | 하둡 · HDFS         | hdfs dfs · 블록 · 복제, 긴급: 데이터노드 고장                                   | 끝 (#194)       |
| 8    | 클라우드 · 거버넌스 | 오브젝트 스토리지 · IAM · 비용 · 개인정보 등급                                  | 이번 PR         |

코스마다 2차 교육과 같은 모양: 담당 동료가 가르치는 교육 1~2개 (`missions/training/`, `gui` 포함), 그 개념이 처음 나오는 업무, 긴급 1건, 위키 책 한 권. GUI 와 CLI 는 같은 엔진.

## 1a 에서 한 것

- `data/contestPy.ts`: 12문제 모두 Python 템플릿 · 모범 답안 (문제 글 · 케이스는 JS 와 같이 씀).
- `contest/judge.ts`: `judge(code, cases, timeout, 'py')` 는 Pyodide (`python/runner.ts` 의 `runProgram`, 디스크 없이 stdin → stdout) 로 `solution(*args)` 를 돌리고, 결과를 마지막 줄 표시 (`@@MC-JUDGE@@`) 로 받아요. 비교는 키 정렬 JSON (Python 의 `3.0` 과 `3` 은 같음, 튜플은 리스트). 플레이어 `print` 는 섞여도 돼요. Python 은 첫 로드가 있어서 시간 제한을 5초 이상으로 둬요.
- 대회 화면 위 `Python | JavaScript` 버튼 (`setLang`): 언어마다 코드를 `drafts` 에 따로 두고, 고른 언어는 저장본 `store.contest.lang` 에 남아 다음 대회도 그 언어로 시작해요. 처음엔 Python.

## 1b 에서 한 것

- 바탕화면 앱 **코딩테스트 연습** (`swtest`, 인턴부터, `components/apps/SwTestApp.vue`): 왼쪽 문제 목록 · 가운데 문제 (입력 · 출력 형식, 예제, "막히면 팁 보기") · 오른쪽 Python 편집기.
- 문제 5개 (`data/swTest.ts`): 서버 랙 지도 돌리기 (구현), 서버실 청소 로봇 (시뮬레이션), 케이블 최단 경로 (BFS), 야간 작업 배정 (백트래킹), 장애 전파 막기 (조합 + BFS). SW Expert Academy 형식: 첫 줄 T, 답은 `#번호 답`. 숨은 입력은 파일 2개 · 케이스 5개씩, 무작위로 만들고 출력은 모범 답안으로 구했어요. 문제를 더하려면 같은 모양으로 한 칸 (모범 답안이 예제 · 숨은 입력을 모두 통과해야 `swTest.test.ts` 가 통과).
- 채점 (`contest/swJudge.ts`): 프로그램을 입력 파일마다 한 번 돌리고 `#번호` 덩어리끼리 비교 (빈 줄 · 여분 공백 무시, 격자 답도 됨).
- 숨은 케이스를 모두 맞히면 통과 (`store.swTest.solved`), 처음 한 번 Python 숙련도 +2 (학습 원칙: 작은 보상만).
- 모의고사: 시뮬레이션 1 + 탐색 1 (`swMockPairs` 를 차례로), 실제 시간 240분, 문제마다 가장 좋은 채점이 남고 끝나면 `store.swTest.mocks` 에 기록. 모의고사 중에는 팁이 없어요.
- 아직 없는 것: Java (브라우저에서 Java 실행은 따로 조사), 문제 더 (삼성 기출 유형: 톱니바퀴 · 2048 같은 구현, 다익스트라), 진급 · 평가와의 연결.

## 2a 에서 한 것

- `python/pysparkShim.ts`: 브라우저 Python 에 `import pyspark` (3.5.3 흉내). pytest 처럼 `/opt/mc` 에 깔려요. 원본은 보통 .py 파일이고, 고칠 때는 이 TS 파일 안의 Python 을 직접 고쳐요.
  - 되는 것: `SparkSession.builder.appName().config().getOrCreate()`, `spark.read.csv/json/text` (폴더 · glob, header · inferSchema), `createDataFrame`, `range`, `select · filter/where · withColumn · withColumnRenamed · drop · limit · union · distinct/dropDuplicates · groupBy().agg/count/sum/avg/max/min · orderBy/sort · join (inner · left · right · full · left_anti · left_semi) · repartition · coalesce`, `show · count · collect · take · first · printSchema · explain`, `write.mode().csv/json` (파티션마다 `part-0000N` 파일 + `_SUCCESS`, 빈 파티션은 파일 없음), `functions` (col · lit · sum · count · avg · max · min · countDistinct · when/otherwise · concat · floor · rand(seed) · broadcast · upper/lower 등), 없는 열은 진짜 Spark 와 같은 `[UNRESOLVED_COLUMN.WITH_SUGGESTION]`.
  - 없는 것 (부르면 이유를 말해요): parquet 읽기 · 쓰기, `spark.sql`, 윈도 함수, toPandas, AQE.
  - 설정: `spark.sql.shuffle.partitions` 200 (진짜와 같음), `spark.default.parallelism` 4, `spark.sql.autoBroadcastJoinThreshold` 10MB (한 줄 200바이트로 셈, -1 이면 끔). 파일은 5000줄마다 한 파티션.
  - 실행은 바로 계산하지만 스테이지는 진짜처럼 셔플 (Exchange) 에서 나눠 기록해요. 액션마다 `~/.spark-events/<앱 id>.jsonl` 에 잡 한 줄 (스테이지별 태스크마다 읽은 줄 수).
- 터미널 `spark-submit [--conf 키=값] [--master …] 앱.py` (`--version` 배너). conf 는 세션 기본값이 돼요.
- 바탕화면 앱 **Spark UI** (미들부터, `components/apps/SparkApp.vue`, 읽기는 `spark/history.ts`): 앱 고르기 · 잡 목록 · 스테이지마다 태스크 막대 · 최소/중앙/최대 · 셔플 쓰기 · 쏠림 표시 (최대가 중앙값 5배 이상이고 1000줄 이상, Spark 의 skew 기준을 흉내).

## 2b 에서 한 것

- 기초 교육 **edu-spark-basics** (`missions/training/spark.ts`, 미들, 가르치는 사람 김하늘 = Python 담당. 스택은 Python 으로 셈, Spark 스택은 따로 없음): `~/edu-spark` 에서 `first.py` 를 `spark-submit` (잡이 Spark UI 에 생김) → `by_city.py` 의 TODO 를 groupBy 로 채워 `by_city/` 폴더에 쓰기 (파일 여러 개) → `coalesce(1)` 로 파일 하나. 판정은 이벤트 로그와 결과 폴더라서 터미널이든 Python 앱 노트북 (열기 → 고치기 → 저장 → 모두 실행) 이든 같아요. 다시 받으면 결과 폴더와 `edu-*` 앱 기록을 지워요.
- 업무 **spark-broadcast-join** (`missions/sparkJoin.ts`, 미들 순번 마지막, 데이터 플랫폼 업무): `~/plan-job/job.py` 는 예전에 `autoBroadcastJoinThreshold = -1` 로 꺼 둔 탓에 클릭 1만 줄과 users 40줄을 SortMergeJoin 해요. user 7 이 40% 라 조인 스테이지의 태스크 하나가 4000줄 (Spark UI 에 쏠림 26.8배), 출력 파일 30여 개. 고치기: `F.broadcast(users)` (또는 끈 줄 지우기) → 파일 4개 이하 (`coalesce` 또는 `shuffle.partitions`). 판정: 마지막 `plan-clicks` 실행에 SortMergeJoin 이 없고 BroadcastHashJoin 이 있음 + 결과가 원래와 같음 + 파일 수.
- 위키 빅데이터 책에 **Spark 잡: 파티션 · 스테이지 · Spark UI** 장 (그림 `spark-jobs`: 파티션 → Exchange → 쏠린 태스크 → broadcast → coalesce). 셔플 장의 "브라우저에서 Spark 를 못 돌린다" 문장은 고쳤어요.
- 엔진 수정: groupBy 의 sum · count · avg · max · min · first 는 태스크마다 **부분 집계** 뒤 셔플해요 (진짜 Spark 처럼). 그래서 groupBy 스테이지는 쏠림이 거의 안 보이고, 쏠림은 조인 · collect_list · countDistinct 에서 보여요. 스테이지 이름에 `HashAggregate (부분)` 이 붙어요.
- Python 실행 공통 수정: 프로그램이 지운 파일도 디스크에서 지워요 (`PyResult.removed`). 전에는 `mode("overwrite")` 가 지운 옛 part 파일이 디스크에 남았어요.

## 3 에서 한 것

- 기초 교육 **edu-dw-star** (`missions/training/dwStar.ts`, 시니어, 서지윤, 스택은 분석 SQL): 고객 · 상품 정보가 줄마다 반복되는 `~/edu-dw/sales_raw.csv` 를 DuckDB 로 `dim_customer` · `dim_product` (고객 · 상품마다 한 줄), `fact_sales` (order_id, date_key, customer_id, product_id, qty, amount: 키와 숫자만) 로 나누고, 사실을 차원과 조인해 분류 · 도시별 매출. 마지막 단계는 결과 파일 + `fact_sales.csv` 를 JOIN 한 쿼리가 있어야 통과 (원본에서 바로 묶으면 안 됨).
- 업무 **dw-grade-history** (`missions/dwGradeHistory.ts`, 시니어 순번 `analytics-masked-view` 다음, 데이터 플랫폼 업무): 회원 등급 차원 (SCD 2형: valid_from · valid_to · is_current) 에 오늘 스냅샷 반영. 1) 바뀐 회원 changed.csv 2) 예전 줄 닫고 새 줄 더한 dim_member_v2.csv (덮어쓰면 막히고 이유를 말함) 3) 주문 날짜로 그때 등급과 조인한 grade_revenue.csv (기간 조건 빠지면 두 번 세짐을 알려 줌).
- 위키 빅데이터 책 끝에 **데이터 모델링: 스타 스키마 · SCD · 메달리온** 장 (그림 `dw-star`).
- `tools/video/training.mjs` 에 Spark · 데이터 모델링 교육 GUI 플레이를 더했어요.

## 4 에서 한 것

- `python/airflowShim.ts`: 브라우저 Python 에 `import airflow` (2.10.4 흉내). DAG 파일은 진짜 파이썬: `with DAG(...)`, `PythonOperator` (op_args · op_kwargs, `{{ ds }}` · `{{ ds_nodash }}` 템플릿, 함수가 받으면 ds · logical_date 등 넘김), `EmptyOperator`, `BashOperator` (echo 만), `>>` · `<<` · 리스트, default_args 의 retries, 작업 안에서 `AIRFLOW_CTX_TRY_NUMBER` 등 환경 변수. 스케줄러는 없어요: 명령 · 버튼이 바로 순서대로 돌리고 `~/airflow/state.json` 에 실행 · 작업 상태 · 시도 수 · 로그 · 그때의 그래프를 남겨요. 원본 .py 는 `/tmp/af` 에서 만들었고, 고칠 때는 TS 안의 Python 을 직접 고쳐요.
- 터미널 `airflow` (`dags list · list-import-errors · trigger · test · backfill · state`, `tasks list · test · clear (-t 정규식, -d) · states-for-dag-run`). 백필은 성공한 날을 건너뛰고 (`--reset-dagruns` 로 다시), trigger 는 이미 있는 날짜를 거절해요 (clear 를 안내).
- 바탕화면 앱 **Airflow** (시니어부터, `components/apps/AirflowApp.vue`, 읽기는 `airflow/state.ts`): DAG 고르기 · 불러오기 오류 · 그리드 (열 = 날짜, 칸 = 작업) · 칸을 누르면 로그 · Clear (뒤 작업도) · Trigger · Backfill. 버튼은 같은 `airflow …` 명령을 돌리고 명령 기록에 남겨요.
- 기초 교육 **edu-airflow-basics** (김하늘): edu_visits DAG 를 03-01 로 trigger (화살표가 없어 load 가 먼저 실패) → `>>` 로 잇고 clear → 03-02 ~ 03-04 백필.
- 업무 **airflow-night-settlement** (시니어 순번 `dw-grade-history` 다음): 정산 DAG 가 사흘 실패 (결제사가 첫 시도를 끊는데 retries 0). retries 올리고 clear → build_daily 가 `date.today()` · `"a"` 로 써서 오늘 날짜 파일이 생김 → ds · `"w"` 로 고치기 → 나머지 백필.
- 위키 빅데이터 책 **Airflow: DAG 파일 · 실행 날짜 · clear · backfill** 장 (그림 `airflow-grid`).
- `tools/video/training.mjs` 에 Airflow 교육 GUI 플레이 (코드 앱으로 DAG 수정, Airflow 앱 버튼으로 실행).
- 아직 없는 것: 스케줄러 · 센서 · XCom · 실패 알림 (on_failure_callback), Jinja 의 macros.

## 5a 에서 한 것 (Docker)

5 는 둘로 나눴어요: 5a Docker (#184), 5b Kubernetes (kubectl · 파드 · 긴급 OOMKilled).

- `docker/engine.ts`: 연습용 Docker 27.4.1. 상태는 `/var/lib/docker/mc-state.json` 한 파일 (이미지 · 컨테이너 · 빌드 캐시 · 레지스트리 · 실행 기록). 터미널 `docker` 와 바탕화면 **Docker** 앱 (시니어부터, `components/apps/DockerApp.vue`) 이 같은 `docker()` 를 불러요.
- 빌드: 진짜 Dockerfile 을 읽어요 (FROM · WORKDIR · COPY/ADD · RUN · ENV · CMD/ENTRYPOINT, 나머지는 기록만). 한 줄이 층 하나, 층 키는 앞 층 + 명령 + 복사한 내용이라 처음 바뀐 줄부터 아래로만 다시 만들어요 (BuildKit 모양 출력의 CACHED). `.dockerignore` 로 빌드 재료에서 빼요. 크기는 `ls -l` 처럼 글자 수 × 1000.
- 회사 PC 는 인터넷이 없어요: 베이스는 사내 미러의 python:3.12 (1.02GB) · python:3.12-slim (125MB) · ubuntu:24.04 만, `pip install` 은 사내 PyPI 미러 목록 (`PACKAGES`) 만. `--no-cache-dir` 가 없으면 pip 층이 35% 커져요. push 는 `registry.corp.local/…` 만 (docker.io 는 denied + 안내).
- 실행: 컨테이너는 배치 작업이라 바로 끝까지 돌고 멈춰요 (서버 · 포트 없음). `python 파일` 은 브라우저 Python 으로 진짜 돌고, `ls` · `cat` · `env` · `echo` 는 이미지 파일로 답해요. `-e` · `--env-file` 은 이번 실행에만 (`PyRequest.env`), `-v 경로:/data` 에 쓴 파일만 PC 에 남고 컨테이너 안 (/app) 에 쓴 것은 사라져요. 컨테이너 안 경로는 맨 위 폴더 하나 (/app · /data) 만 (`PyRequest.roots`, 시스템 폴더는 막음).
- 기초 교육 **edu-docker-basics** (오태식, 시니어, `docker-batch-image` 앞): images → Dockerfile CMD 채워 build → run → `-v` · `-e` 로 결과 파일을 PC 에. CMD 를 안 쓰고 빌드 · `-v` 없이 실행하면 `stuck` 으로 알려 줘요.
- 업무 **docker-batch-image** (시니어 순번 `airflow-night-settlement` 다음, 데이터 플랫폼 일): 1GB 넘는 이미지에 data/raw 와 .env (DB 비밀번호) 가 들어 있음 → slim + `.dockerignore` 로 300MB 아래 → `COPY requirements.txt` → `RUN pip` → `COPY . .` 순서 → 비밀번호는 `--env-file` 로 넘겨 3월 9일 치 실행 → `registry.corp.local/data/visits-batch:1.4.0` 로 push (예전 빌드를 올리면 알려 줌).
- 위키 빅데이터 책 **Docker: 이미지 · 층 · 컨테이너** 장 (그림 `docker-layers`).
- `tools/video/training.mjs` 에 Docker 교육 GUI 플레이 (코드 앱으로 Dockerfile, Docker 앱 빌드 · 실행 버튼).
- 아직 없는 것: 오래 도는 컨테이너 (서버 · 포트 · exec), 멀티 스테이지 빌드, docker compose, 메모리 제한 (-m 은 받기만 함, 5b 의 OOMKilled 에서).

## 5b 에서 한 것 (Kubernetes)

- `k8s/engine.ts`: 연습용 Kubernetes v1.31.4 (노드 worker-1~3, 노드마다 파드에 줄 수 있는 메모리 7Gi). 상태는 `/var/lib/mc/k8s.json` 한 파일 (Deployment · 파드 · CronJob · Job · ConfigMap · Secret · 이벤트). 파드 상태는 저장하지 않고 **만든 시각과 지금 시각으로 계산**해요 (Pending · ErrImagePull/ImagePullBackOff · CreateContainerConfigError · Running · OOMKilled → CrashLoopBackOff 백오프 10·20·40초… · Completed · Error). YAML 은 `yaml` 패키지로 읽어요. 터미널 `kubectl` 과 바탕화면 **Kubernetes** 앱 (시니어부터, `components/apps/KubeApp.vue`, Lens 모양) 이 같은 `kubectl()` 을 불러요.
- kubectl: get (nodes · pods -o wide/name/yaml · -l · deploy · jobs · cronjobs · cm · secrets · events · ns · all), describe (pod · node · deploy · job · cronjob), logs (--previous · --tail · deploy/x · job/x), apply/delete -f, delete pod (새 파드가 바로 뜸), scale, rollout status/history/undo/restart, set resources/image (Job 은 immutable 오류), create secret generic/job --from=cronjob/namespace, top, version. 이미지는 사내 레지스트리 것 (hello-web · visits-batch · report-api) 과 5a 에서 push 한 이미지만 받아져요.
- 메모리는 이미지 프로필이 계산해요: visits-batch 는 줄 수에 비례 (평소 186,000줄 약 264Mi, 3월 10일 세일 날 1,920,000줄 약 1.4Gi). limits 를 넘으면 OOMKilled (137), requests 가 노드 하나에 안 들어가면 FailedScheduling.
- 기초 교육 **edu-k8s-basics** (오태식, 시니어, `k8s-cronjob-deploy` 앞): get nodes → web.yaml apply (파드 2개) → scale 3 → 파드 하나 지우고 다시 뜨는 것 보기 → logs · describe.
- 업무 **k8s-cronjob-deploy** (시니어 순번 `docker-batch-image` 다음, 데이터 플랫폼 일): 초안 CronJob 의 `:latest` → 1.4.0 고정, 평문 비밀번호 → Secret `visits-db` + `secretKeyRef`, requests · limits 메모리 정하기 → `kubectl create job --from=cronjob/…` 로 한 번 돌려 Complete.
- 긴급 **k8s-oom**/`k8s-oom-batch` (22일부터, 시니어, CronJob 업무 뒤, 100분, 80만원): 세일 다음 날 3월 10일 치 Job 이 512Mi 한도에서 OOMKilled 세 번 → describe 로 원인 → Job 은 못 고치니 지우고 메모리 올린 YAML 로 다시 → CronJob 메모리도 올리기. 너무 큰 requests (Pending) · 아직 작은 limits 는 `stuck` 으로 알려 줘요. 시간이 지나면 오태식이 대신 올려요.
- 위키 빅데이터 책 **Kubernetes: 파드 · Deployment · Job · 메모리** 장 (그림 `k8s-pods`).
- `tools/video/training.mjs` 에 Kubernetes 교육 GUI 플레이 (노드 탭 → YAML 적용 → 디플로이먼트 파드 수 → 파드 지우기 → 파드 상태 · 로그).
- 아직 없는 것: Service · Ingress · 포트, HPA, PVC, Helm, 노드 장애, 여러 컨테이너 파드.

## 6 에서 한 것 (통계 · 공정 데이터)

- 이야기: 데이터플랫폼팀이 고객사 **한빛반도체** (가상의 반도체 공장) 의 수율 분석을 맡아요. 데이터는 `spc/fabData.ts` 가 시드로 만들어서 정답도 같은 코드로 계산해요.
- **연습용 pandas** (`python/pandasShim.ts`, `import pandas as pd`): 회사 PC 의 Python 에는 NumPy 가 없어서 리스트 위에 같은 이름을 만들었어요. read_csv · 열 고르기 · `&` `|` 조건 · 새 열 · groupby/agg (이름 목록 · dict · 새이름=(열, 함수)) · describe · corr/cov · rolling · sort_values · merge · to_csv. 출력 모양은 진짜 pandas 와 나란히 돌려 맞췄어요 (줄 끝 공백 · 소수 마지막 자리만 달라요). `if series:` 는 진짜처럼 막고 `& |` 를 안내해요. 그림 (plot) 은 없어요.
- Python 실행이 빈 폴더도 가져가요 (`PyRequest.dirs`): `out/` 처럼 아직 파일이 없는 폴더에 to_csv 할 수 있어요.
- **관리도 엔진** (`spc/engine.ts`): I-MR 관리도. 처음 N개 (기본 25) 로 중심선과 σ (이동범위 평균 / 1.128), ±3σ. 규칙 1 (3σ 밖) · 2 (9개 연속 한쪽) · 3 (6개 연속 오르거나 내림), 규칙마다 "알게 된 점" 과 "패턴 시작" 을 따로. 터미널 `spc 파일 열 [--where 열=값]… [--base N] [--label 열]` 과 바탕화면 **공정 관리도** 앱 (시니어부터, `components/apps/SpcApp.vue`, 조건 2개 · 기준 구간 칸 · 그림 · 이상 목록) 이 같은 `chart()` 를 부르고, 그린 것은 `/var/lib/mc/spc.json` 에 남아 미션이 봐요.
- 기초 교육 **edu-spc-basics** (김하늘, 시니어, `spc-yield-rootcause` 앞): summary.py 의 TODO 를 groupby 로 채워 챔버별 평균 · 표준편차 → spc 로 전체 → 챔버 B 만 → 패턴이 시작된 웨이퍼를 answer.txt 에 (규칙이 울린 웨이퍼를 쓰면 `stuck` 으로 알려 줌).
- 업무 **spc-yield-rootcause** (시니어 순번 `k8s-cronjob-deploy` 다음, 데이터 플랫폼 일): 장비 · 챔버별 평균 불량 CSV → ETCH-03 챔버 B 관리도 (3월 7일 PM 뒤 척 온도 상승) → 그 챔버 안의 corr 로 원인 (temp) 과 회귀 기울기 (cov / var) 를 report.txt 에. 함정: 전체 데이터로는 rf_power 도 불량과 상관 (RF 가 높은 장비가 원래 조금 더 지저분함). 장비별만 묶기 · 챔버 섞기 · rf_power · 전체 기울기는 `stuck` 으로 알려 줘요.
- 긴급 **cvd-drift**/`spc-cvd-drift` (26일부터, 시니어, 위 업무 뒤, 90분, 70만원): CVD 두께 3σ 알람. CVD-02 만, 3σ 가 아니라 먼저 울린 규칙 2 의 패턴 시작 로트부터 끝까지 hold_lots.txt 에. 3σ 뒤만 · 다른 장비 로트 · 너무 앞 · 빠진 로트를 알려 줘요. 시간이 지나면 김하늘이 대신 보내요.
- 위키 빅데이터 책 **통계 · 공정 데이터: pandas · 관리도 · 회귀** 장 (그림 `spc-chart`).
- `tools/video/training.mjs` 에 교육 GUI 플레이 (Python 노트북 → 공정 관리도 앱 조건 그리기 → 코드 앱으로 답).
- 아직 없는 것: X̄-R 관리도 (부분군), Cpk, 다중 회귀 · 머신러닝, pandas 의 날짜 다루기 (to_datetime 은 그대로 돌려줌) · pivot_table · plot.

## 7 에서 한 것 (하둡 · HDFS)

- **연습용 HDFS** (`hdfs/engine.ts`, Hadoop 3.3.6): NameNode 1대 · DataNode 6대 (rack-a dn1~3, rack-b dn4~6). 상태는 `/var/lib/mc/hdfs.json`. 파일은 글을 그대로 갖고 있고 글자 1개를 1MB 로 쳐서 128MB 블록으로 나눠요. 블록마다 복제 3벌을 HDFS 규칙대로 (첫 벌, 다른 랙, 그 랙의 다른 노드) 놓아요.
- DataNode 가 멈추면 10분 30초 뒤 죽은 것으로 보고 (`DEAD_AFTER`), 남은 복제본이 있는 블록은 바로 다시 복제, 복제본이 그 노드에만 있던 블록은 MISSING (fsck CORRUPT, -cat 은 BlockMissingException).
- 터미널 `hdfs dfs` (-ls -R -h · -mkdir -p · -put [-f] [-] · -get · -getmerge · -cat · -head · -tail · -rm [-r] [-skipTrash] · -expunge · -mv · -cp · -du -s -h · -count · -df · -setrep [-w] · -stat · -test · -touchz, `-D dfs.replication=N`, 경로에 * ), `hdfs fsck 경로 -files -blocks -locations [-delete]`, `hdfs dfsadmin -report`, `hadoop fs …`. 지우면 /user/intern/.Trash 로. 바탕화면 **HDFS** 앱 (시니어부터, `components/apps/HdfsApp.vue`): 개요 (상태 · NameNode 객체 수) · 파일 (폴더 만들기 · 올리기 · 블록 표 · 지우기 · 복제 수 · 폴더 합쳐 올리기 · 휴지통) · 데이터노드. 버튼은 같은 `hdfs …` 를 부르고 명령 기록에 남겨요.
- 기초 교육 **edu-hdfs-basics** (오태식, 시니어, `hdfs-small-files` 앞): mkdir → put (블록 6개) → fsck -blocks → rm 하고 휴지통에서 찾기.
- 업무 **hdfs-small-files** (시니어 순번 `spc-yield-rootcause` 다음, 데이터 플랫폼 일): 12분마다 쓴 작은 로그 파일 120개 × 3일 → 날짜마다 한 파일 (`-cat 폴더/* | -put -`) → 원본은 휴지통에도 남지 않게 (-skipTrash · -expunge). 두 번 합치기 · 빠진 줄 · 휴지통에 남은 것을 `stuck` 으로 알려 줘요.
- 긴급 **datanode-down**/`hdfs-datanode-down` (28일부터, 시니어, 위 업무 뒤, 90분, 75만원): dn3 디스크 고장. 복제 1 로 올린 3/15 주문 파일만 블록을 잃음 → 주문 DB 에서 뽑은 파일을 -put -f → fsck HEALTHY → 복제 1 인 파일 (살아 있는 결제 파일 포함) 을 setrep 3. 시간이 지나면 오태식이 대신 해요.
- 위키 빅데이터 책 **HDFS: 블록 · 복제 · NameNode** 장 (그림 `hdfs-blocks`).
- `tools/video/training.mjs` 에 교육 GUI 플레이 (HDFS 앱만으로). 공정 관리도 앱 · HDFS 앱도 버튼 뒤에 `ws.afterChange()` 를 불러 단계가 바로 넘어가요.
- 아직 없는 것: 권한 · 쿼터 · 스냅숏, NameNode HA, YARN · MapReduce, Hive 테이블, 디코미션, 밸런서.

## 8 에서 한 것 (클라우드 · 거버넌스)

- **연습용 클라우드** (`objstore/engine.ts`, AWS CLI 2 모양, 서울 리전): S3 버킷 · 객체 (글 + 크기 따로, 로그 한 줄이 40 GiB 를 대신해요) · 저장 등급 5개 (STANDARD · STANDARD_IA · GLACIER_IR · GLACIER · DEEP_ARCHIVE, GLACIER 류는 복원 없이 못 받음) · 수명 주기 규칙 (넣는 즉시 돌아요, 실제는 하루 한 번, IA 는 30일부터) · Object Lock (접두사별 보관 기간, 기간 안에는 rm 도 규칙도 못 지움) · 버킷 정책 · 공개 차단 (BlockPublicPolicy 면 Principal "*" 정책을 거부) · 태그 (put 은 전체를 바꿈) · 서명된 주소 (최대 7일). IAM 사용자 (intern 은 관리자, analyst 는 mart 읽기만, etl-batch 는 raw 지우기 Deny) 와 정책 평가 (explicitDeny > allowed > implicitDeny). 비용은 GB-월 단가로 계산, `ce get-cost-and-usage` 는 업무를 받은 때의 청구 (지난달), `ce get-cost-forecast` 는 지금 상태 (규칙 반영).
- 터미널 `aws s3 ls · mb · rb · cp · mv · rm · presign`, `aws s3api …`, `aws iam …`, `aws ce …`, `aws sts get-caller-identity`. 바탕화면 **클라우드 콘솔** (시니어부터, `components/apps/CloudConsoleApp.vue`): S3 (버킷 · 객체 · 올리기 · 지우기 · 서명된 주소 · 권한 탭 · 수명 주기 탭), IAM (정책 보기 · 권한 시험), 비용 (팀별 · 등급별 · 다음 달 예상 · 단가). 버튼은 같은 `aws …` 를 부르고 명령 기록에 남겨요.
- 기초 교육 **edu-cloud-basics** (강보라, 시니어, `cloud-log-lifecycle` 앞): 버킷 만들기 → 날짜 접두사 아래 올리기 → `--recursive` 로 키 보기 → analyst 권한 시험.
- 업무 **cloud-log-lifecycle** (시니어 순번 `hdfs-small-files` 다음, 데이터 플랫폼 일): 접속 기록 800일 (하루 40 GiB, 2년 Object Lock) + Spark 임시 결과 60일 (하루 200 GiB) 로 월 약 1,100달러 → tmp 7일 만료 · 접속 기록 30일 뒤 GLACIER_IR · 730일 만료로 월 약 210달러 (예산 300). 최근 30일이 STANDARD 가 아니거나, 규칙을 따로 put 해 앞 규칙이 사라지거나, IA 로는 예산을 못 맞추는 것을 `stuck` 으로 알려 줘요.
- 긴급 **public-bucket**/`cloud-public-bucket` (29일부터, 시니어, 위 업무 뒤, 60분, 70만원): 마케팅 버킷이 당첨자 명단 (가짜 이름 · 전화 · 주소) 을 Principal "*" 로 공개 → 공개 차단 네 가지 + 정책 지우기 → 이틀 안에 끝나는 서명된 주소 → `data-class=personal` 태그 (team 태그 유지). 시간이 지나면 강보라 선임이 대신 해요.
- 위키 빅데이터 책 **클라우드 · 거버넌스: S3 · IAM · 비용 · 개인정보 등급** 장 (그림 `cloud-lifecycle`).
- `tools/video/training.mjs` 에 교육 GUI 플레이 (클라우드 콘솔만으로).
- 아직 없는 것: 버전 관리 · 복원 (restore-object), KMS 암호화, CloudTrail · 접근 기록, 계정 단위 공개 차단, IAM 역할 · 그룹 · 조건, 요청 · 전송 요금, Azure · GCP.
