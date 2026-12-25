import type { RefEntry } from './types'

/**
 * The cluster and delivery tools of the later courses (빅데이터 코스 · G-3 · G-5 · G-11): HDFS, YARN,
 * Spark, Docker, Kubernetes, S3, dbt, Airflow, GitHub Actions and Loki, each as the game's engine
 * answers it. Every example starts from the reference sandbox (home folder with logs/ and data/).
 */
export const infraEntries: RefEntry[] = [
  {
    id: 'hdfs-dfs',
    name: 'hdfs dfs',
    summary: '분산 파일 시스템 (HDFS) 의 파일 다루기',
    syntax: ['hdfs dfs -ls <경로>', 'hdfs dfs -put <내 파일> <HDFS 경로>', 'hdfs dfs -cat <HDFS 파일>'],
    body: 'HDFS 는 여러 서버에 나눠 둔 큰 파일 시스템이에요. 명령은 리눅스와 닮았지만 앞에 `hdfs dfs` 를 붙이고, 경로는 내 PC 가 아니라 클러스터의 경로예요. 파일은 128MB 블록으로 잘려 세 벌씩 다른 서버에 놓여요.',
    options: [
      ['-ls · -mkdir -p · -rm', '목록 · 폴더 만들기 · 지우기 (리눅스와 같아요)'],
      ['-put · -get', '내 PC → HDFS 올리기 · HDFS → 내 PC 내려받기'],
      ['-cat · -head', '내용 보기 (큰 파일은 `| head` 로)'],
      ['-du -h', '크기. 둘째 열은 복제까지 친 실제 디스크 사용량 (보통 3배)'],
      ['-count', '폴더 · 파일 · 바이트 수. 작은 파일이 많은지 볼 때'],
      ['hdfs fsck <경로> -files -blocks', '블록이 몇 벌씩 살아 있는지 (HEALTHY · 복제 부족)'],
    ],
    examples: [
      {
        title: '둘러보기',
        steps: [
          {
            cmd: 'hdfs dfs -ls /',
            out: 'Found 3 items\ndrwxr-xr-x   - intern supergroup          0 2026-03-02 09:00 /data\ndrwxr-xr-x   - intern supergroup          0 2026-03-02 09:00 /tmp\ndrwxr-xr-x   - intern supergroup          0 2026-03-02 09:00 /user',
          },
        ],
      },
      {
        title: '올리고 읽기 · 크기',
        steps: [
          { cmd: 'hdfs dfs -mkdir -p /user/intern/demo', out: '' },
          { cmd: 'hdfs dfs -put data/users.csv /user/intern/demo/', out: '' },
          {
            cmd: 'hdfs dfs -cat /user/intern/demo/users.csv',
            out: 'id,name,team\n1,kim,data\n2,lee,infra\n3,park,data\n4,choi,security\n5,jung,data',
          },
          { cmd: 'hdfs dfs -du -h /user/intern/demo', out: '76 M       228 M      /user/intern/demo/users.csv' },
        ],
      },
    ],
    cautions: [
      '`hdfs dfs -rm -r` 는 휴지통 (.Trash) 으로 옮기지만, `-skipTrash` 를 붙이면 바로 사라져요.',
      '작은 파일 수천 개는 NameNode 메모리를 잡아먹어요. 날짜마다 하나로 합쳐 올려요.',
    ],
    danger: '운영 클러스터에서 `hdfs dfs -rm -r -skipTrash /data/...` 는 되돌릴 수 없어요. 경로를 두 번 읽어요.',
    chapters: ['hdfs-blocks', 'hive-partitions'],
    seeAlso: ['yarn', 'spark-submit'],
    pattern: /\bhdfs (dfs|fsck)\b/,
  },
  {
    id: 'yarn',
    name: 'yarn',
    summary: '클러스터 자원 관리자 (YARN): 앱 · 큐 · 로그',
    syntax: [
      'yarn application -list [-appStates ALL]',
      'yarn application -status <앱 id>',
      'yarn logs -applicationId <앱 id>',
      'yarn queue -status <큐>',
    ],
    body: 'YARN 은 클러스터의 코어와 메모리를 앱에 나눠 줘요. Spark 를 `--master yarn` 으로 내면 여기 앱으로 올라와요. 앱이 기다리기만 하면 (ACCEPTED) 큐를 보고, 죽었으면 (FAILED) 로그를 봐요.',
    options: [
      ['application -list', '도는 중 · 기다리는 중 (-appStates ALL: 끝난 것까지)'],
      ['application -status', '큐 · 상태 · 진단 메시지 (왜 죽었는지 첫 줄)'],
      ['application -kill', '앱 끄기. **내 앱만** (User 열 확인)'],
      ['logs -applicationId', '컨테이너 로그 모음 (앱이 끝난 뒤)'],
      ['queue -status', '큐 몫 (Capacity) 과 지금 쓰는 양'],
    ],
    examples: [
      {
        title: '큐 몫과 도는 앱',
        steps: [
          {
            cmd: 'yarn queue -status dataplatform',
            out: 'Queue Information : \nQueue Name : dataplatform\n\tState : RUNNING\n\tCapacity : 50.0%\n\tCurrent Capacity : 0.0%\n\tMaximum Capacity : 50.0%\n\tVCores : 사용 0 / 최대 32\n\tRunning Apps : 0\n\tPending Apps : 0',
          },
          {
            cmd: 'yarn application -list',
            out: 'Total number of applications (application-types: [], states: [ACCEPTED, RUNNING] and tags: []):0\nApplication-Id\tApplication-Name\tApplication-Type\tUser\tQueue\tState\tFinal-State\tProgress\tTracking-URL',
          },
        ],
      },
    ],
    cautions: [
      '`Container killed by YARN for exceeding memory limits` 면 `--executor-memory` 가 아니라 `spark.executor.memoryOverhead` 를 늘려요.',
      '로그는 앱이 끝나야 모여요. 도는 중이면 Spark UI 를 봐요.',
    ],
    danger: '남의 배치를 `yarn application -kill` 하면 그 팀이 밤새 다시 돌려야 해요.',
    chapters: ['yarn-resources'],
    seeAlso: ['spark-submit', 'hdfs-dfs'],
    pattern: /\byarn (application|app|logs|queue)\b/,
  },
  {
    id: 'spark-submit',
    name: 'spark-submit',
    summary: 'PySpark 앱 실행 (내 PC · 클러스터)',
    syntax: [
      'spark-submit <앱.py>',
      'spark-submit --master yarn --queue <큐> --num-executors N --executor-memory 4g <앱.py>',
      'spark-submit --conf spark.sql.shuffle.partitions=50 <앱.py>',
    ],
    body: '파이썬 파일 하나가 Spark 앱이에요. 그냥 치면 이 PC 에서, `--master yarn` 을 붙이면 회사 클러스터에서 돌아요. 잡마다 기록이 Spark UI 앱에 남아요.',
    options: [
      ['--master yarn · --queue', '클러스터에서, 그 큐 몫으로'],
      ['--num-executors · --executor-cores', '익스큐터 수 · 하나의 코어 수'],
      ['--executor-memory', '익스큐터 힙 (예: 4g)'],
      ['--conf 키=값', 'spark.sql.shuffle.partitions · spark.sql.adaptive.enabled · spark.executor.memoryOverhead 등'],
      ['--version', '버전'],
    ],
    examples: [
      {
        title: '버전',
        steps: [
          {
            cmd: 'spark-submit --version',
            out: "Welcome to\n      ____              __\n     / __/__  ___ _____/ /__\n    _\\ \\/ _ \\/ _ `/ __/  '_/\n   /___/ .__/\\_,_/_/ /_/\\_\\   version 3.5.3\n      /_/\n\n(게임 안 연습용 Spark: 한 대의 PC 에서 파티션 · 셔플을 흉내 내요)",
          },
        ],
      },
    ],
    cautions: ['설정을 바꿨으면 왜 바꿨는지 run.sh 에 주석으로 남겨요. 데이터가 바뀌면 다시 봐요.'],
    chapters: ['spark-jobs', 'yarn-resources'],
    seeAlso: ['yarn', 'hdfs-dfs'],
    pattern: /\bspark-submit\b/,
  },
  {
    id: 'docker',
    name: 'docker',
    summary: '이미지 만들기 · 컨테이너 돌리기',
    syntax: [
      'docker build -t <이름:태그> .',
      'docker run --rm <이미지>',
      'docker images · docker ps -a',
      'docker history <이미지>',
    ],
    body: 'Dockerfile 대로 **이미지** (실행에 필요한 것을 층층이 쌓은 묶음) 를 만들고, 그 이미지로 **컨테이너** 를 띄워요. 어디서 돌려도 같은 환경이 돼요.',
    options: [
      ['build -t', '이미지 만들기. 태그 (`:1.4.0`) 를 꼭 붙여요'],
      ['images · history', '이미지 목록 · 층별 크기 (어디가 큰지)'],
      ['run --rm · -e · -v', '띄우기 · 끝나면 지우기 · 환경 변수 · 폴더 연결'],
      ['ps -a · logs', '컨테이너 목록 (끝난 것까지) · 출력'],
      ['--version', '버전'],
    ],
    examples: [
      {
        title: '버전과 컨테이너 목록',
        steps: [
          { cmd: 'docker --version', out: 'Docker version 27.4.1, build b9d17ea' },
          { cmd: 'docker ps -a', out: 'CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   NAMES' },
        ],
      },
    ],
    cautions: [
      '`.env` · 데이터 파일은 이미지에 넣지 않아요. `.dockerignore` 로 빼고 실행할 때 `-e` · `-v` 로 줘요.',
      '`python:3.12` 대신 `python:3.12-slim` 이면 이미지가 1GB → 100MB 대.',
    ],
    chapters: ['docker-images'],
    seeAlso: ['kubectl'],
    pattern: /\bdocker (build|run|images|ps|history|logs)\b/,
  },
  {
    id: 'kubectl',
    name: 'kubectl',
    summary: 'Kubernetes 파드 · 잡 보기와 고치기',
    syntax: [
      'kubectl [-n <네임스페이스>] get pods|jobs|nodes',
      'kubectl describe pod <이름>',
      'kubectl logs <이름> [--previous]',
      'kubectl apply -f <파일.yaml>',
    ],
    body: 'Kubernetes 는 컨테이너를 서버 여러 대에 나눠 띄우고 지켜요. `get` 으로 목록, `describe` 로 왜 그런 상태인지 (Events · Last State), `logs` 로 출력을 봐요.',
    options: [
      ['get pods · jobs · nodes', '목록. `-n data` 처럼 네임스페이스, `-A` 는 모두'],
      ['describe pod', '상태의 이유. OOMKilled · Exit Code 137 = 메모리 한도 초과'],
      ['logs --previous', '죽기 전 컨테이너의 출력'],
      ['apply -f', 'YAML 대로 만들거나 바꾸기'],
      ['version --client', '버전'],
    ],
    examples: [
      {
        title: '노드와 파드',
        steps: [
          {
            cmd: 'kubectl get nodes',
            out: 'NAME       STATUS   ROLES    AGE   VERSION\nworker-1   Ready    <none>   87d   v1.31.4\nworker-2   Ready    <none>   87d   v1.31.4\nworker-3   Ready    <none>   87d   v1.31.4',
          },
          { cmd: 'kubectl get pods', out: 'No resources found in default namespace.' },
          { cmd: 'kubectl version --client', out: 'Client Version: v1.31.4\nKustomize Version: v5.4.2' },
        ],
      },
    ],
    cautions: [
      '메모리를 올릴 때는 `requests` 와 `limits` 를 같이 봐요. limits 만 크게 하면 노드가 모자랄 때 먼저 쫓겨나요.',
    ],
    chapters: ['k8s-pods'],
    seeAlso: ['docker'],
    pattern: /\bkubectl\b/,
  },
  {
    id: 'aws-s3',
    name: 'aws s3',
    summary: '클라우드 저장소 (S3) 버킷 · 파일',
    syntax: ['aws s3 ls [s3://<버킷>/<경로>]', 'aws s3 mb s3://<버킷>', 'aws s3 cp <원본> <대상> [--recursive]'],
    body: 'S3 는 클라우드의 파일 저장소예요. 폴더 대신 **버킷** 안에 **키** (경로처럼 생긴 이름) 로 파일을 둬요. 회사에서는 보관 기간 규칙 (lifecycle) 과 공개 막기가 중요해요.',
    options: [
      ['ls', '버킷 목록 · 버킷 안 목록'],
      ['mb · rb', '버킷 만들기 · 지우기'],
      ['cp · mv · rm', '복사 (내 PC ↔ S3) · 옮기기 · 지우기, `--recursive` 로 폴더째'],
      ['aws s3api put-bucket-lifecycle-configuration', '보관 기간 규칙 (며칠 뒤 싼 등급으로 · 지우기)'],
    ],
    examples: [
      {
        title: '버킷 만들고 올리기',
        steps: [
          { cmd: 'aws s3 mb s3://demo-bucket', out: 'make_bucket: demo-bucket' },
          {
            cmd: 'aws s3 cp data/users.csv s3://demo-bucket/raw/users.csv',
            out: 'upload: data/users.csv to s3://demo-bucket/raw/users.csv',
          },
        ],
      },
    ],
    cautions: ['개인정보가 든 버킷은 퍼블릭 액세스 차단을 켜 두고, 누가 받아 갔는지 접근 기록을 남겨요.'],
    danger: '`aws s3 rm --recursive` 는 휴지통이 없어요. 버전 관리가 꺼진 버킷이면 되돌릴 수 없어요.',
    chapters: ['cloud-governance'],
    seeAlso: ['hdfs-dfs'],
    pattern: /\baws s3(api)? /,
  },
  {
    id: 'terraform',
    name: 'terraform',
    summary: '클라우드를 코드 (.tf) 로 만들고 바꾸기',
    syntax: [
      'terraform init',
      'terraform plan [-out=<파일>]',
      'terraform apply [<계획 파일>]',
      'terraform import <주소> <진짜 이름>',
      'terraform state list',
    ],
    body: 'Terraform 은 `.tf` 에 적은 **있어야 할 모습** 과 지금 모습을 비교해서 (**plan**) 다른 것만 바꿔요 (**apply**). 무엇을 맡고 있는지는 상태 파일에 주소 (`종류.이름`) 로 적어요. plan 은 아무것도 안 바꾸니 몇 번을 해도 돼요.',
    options: [
      ['plan -out=tfplan', '계획을 파일로. `apply tfplan` 은 본 것을 그대로 실행'],
      ['apply -auto-approve', 'yes 를 묻지 않고 (연습 · CI 에서만)'],
      ['import', '이미 있는 것을 맡기기. 상태 파일에만 적혀요'],
      ['state list · show · mv · rm', '맡은 것 보기 · 자세히 · 주소 바꾸기 · 그만 맡기 (진짜는 그대로)'],
      ['fmt · validate', '줄 맞추기 · 문법 보기'],
      ['force-unlock <ID>', '주인 없는 잠금 풀기'],
    ],
    examples: [
      {
        title: '이미 있는 버킷을 맡기고, 계획 보기',
        files: { 'main.tf': 'resource "aws_s3_bucket" "lake" {\n  bucket = "mc-data-lake"\n}\n' },
        steps: [
          { cmd: 'terraform init | grep success', out: 'Terraform has been successfully initialized!' },
          { cmd: 'terraform plan | grep Plan:', out: 'Plan: 1 to add, 0 to change, 0 to destroy.' },
          {
            cmd: 'terraform import aws_s3_bucket.lake mc-data-lake | grep success',
            out: 'Import successful!',
          },
          { cmd: 'terraform state list', out: 'aws_s3_bucket.lake' },
          { cmd: 'terraform plan | grep Plan:', out: 'Plan: 0 to add, 1 to change, 0 to destroy.' },
        ],
      },
    ],
    cautions: [
      '마지막 줄 `Plan: … to destroy` 숫자를 꼭 읽어요. 이름만 바꿔도 지우고 새로 만들려고 해요 (`moved` 로 막아요).',
    ],
    danger: '`terraform destroy` 는 이 폴더가 맡은 것을 전부 지워요. 중요한 것에는 `prevent_destroy` 를 달아요.',
    chapters: ['cloud-governance'],
    seeAlso: ['aws-s3'],
    pattern: /\bterraform (-chdir=\S+ )?(plan|apply|import|state)\b/,
  },
  {
    id: 'dbt',
    name: 'dbt',
    summary: 'SQL 모델 쌓기 · 테스트 · 계보',
    syntax: ['dbt run [-s <모델>]', 'dbt test [-s <모델>]', 'dbt ls -s <모델>+ [--resource-type exposure]'],
    body: 'dbt 는 SELECT 문 하나를 모델 하나로 보고, `ref()` 로 이어진 순서대로 표를 만들어요. `test` 로 not_null · unique 같은 규칙을 지키는지 보고, `ls -s 모델+` 로 이 모델을 쓰는 뒤쪽 (대시보드까지) 을 찾아요.',
    options: [
      ['run', '모델을 표 · 뷰로 만들기'],
      ['test', '규칙 검사 (실패한 줄 수)'],
      ['ls -s 모델+', '이 모델 뒤로 이어진 것 (+ 를 앞에 붙이면 앞쪽)'],
      ['--resource-type exposure', '대시보드 같은 바깥 사용처만'],
      ['--version', '버전'],
    ],
    examples: [
      {
        title: '버전',
        steps: [
          {
            cmd: 'dbt --version',
            out: 'Core:\n  - installed: 1.8.7\n  - latest:    1.8.7 - Up to date!\n\nPlugins:\n  - postgres: 1.8.2 - Up to date!',
          },
        ],
      },
    ],
    cautions: ['원천 열 이름을 바꾸기 전에 `dbt ls -s source:…+` 로 깨질 곳부터 봐요.'],
    chapters: ['dbt'],
    seeAlso: ['airflow'],
    pattern: /\bdbt (run|test|ls|build)\b/,
  },
  {
    id: 'airflow',
    name: 'airflow',
    summary: '배치 흐름 (DAG) 돌리기 · 다시 돌리기',
    syntax: [
      'airflow dags list',
      'airflow dags trigger <dag> -e <날짜>',
      'airflow tasks clear <dag> -s <날짜> -e <날짜> -y',
      'airflow dags backfill <dag> -s <시작> -e <끝>',
    ],
    body: 'Airflow 는 작업들의 순서 (DAG) 를 정해진 시각에 돌리고, 실패하면 다시 시도해요. 날짜는 "언제 돌렸나" 가 아니라 "어느 날 치 데이터인가" (logical date) 예요.',
    options: [
      ['dags list', 'DAG 목록'],
      ['dags trigger -e', '그 날짜 치를 지금 한 번'],
      ['tasks clear', '그 날짜 작업 상태를 지워 다시 돌게 (뒤 작업도)'],
      ['dags backfill', '지난 날짜 범위를 차례로 (성공한 날은 건너뜀)'],
      ['version', '버전'],
    ],
    examples: [
      {
        title: '버전과 DAG 목록',
        steps: [
          { cmd: 'airflow version', out: '2.10.4' },
          {
            cmd: 'airflow dags list',
            out: 'dag_id                   | fileloc                | schedule  \n-------------------------+------------------------+-----------',
          },
        ],
      },
    ],
    cautions: ['clear · backfill 을 겁 없이 하려면 작업이 멱등이어야 해요 (그날 치 파일을 덮어쓰기).'],
    chapters: ['airflow-dags', 'orchestration'],
    seeAlso: ['dbt', 'pipe-backfill'],
    pattern: /\bairflow (dags|tasks)\b/,
  },
  {
    id: 'gh-run',
    name: 'gh run · gh pr',
    summary: 'CI 실행 기록 · PR 만들기와 리뷰',
    syntax: [
      'gh run list · gh run view <번호> [--log-failed] · gh run rerun <번호>',
      'gh pr create --title <제목> [--body <본문>] · gh pr view [번호] --comments',
      'gh pr review <번호> --approve | --request-changes -b <본문>',
    ],
    body: 'push 하면 `.github/workflows/` 의 CI 가 돌아요. `gh run` 으로 결과와 실패 로그를, `gh pr` 로 PR 을 만들고 리뷰를 주고받아요. 소스 제어 앱의 Actions · PR 탭과 같은 기록이에요.',
    options: [
      ['run list · view --log-failed', '실행 목록 · 실패한 줄만 (번호 없으면 가장 최근)'],
      ['run rerun', '같은 커밋으로 다시 (보호 규칙에 막혔던 배포 잡도)'],
      ['pr create · list · view --comments', 'PR 만들기 · 목록 · 리뷰 코멘트 보기'],
      ['pr checks · diff · checkout', 'PR 의 CI 상태 · 바뀐 줄 · 그 브랜치로 옮기기'],
      ['pr review', '남의 PR 에 승인 · 변경 요청 · 의견 (본문 필수, 내 PR 은 승인 못 함)'],
    ],
    examples: [
      {
        title: '아직 아무것도 안 돌았을 때',
        steps: [
          {
            cmd: 'cd ~/commute-app && gh run list',
            out: '아직 실행된 워크플로가 없어요. .github/workflows/ 에 파일이 있는 커밋을 push 하면 돌아요.',
          },
        ],
      },
    ],
    cautions: [
      '빨간 CI 를 다시 돌리기만 하지 말고 `--log-failed` 로 실패한 줄부터 읽어요. 가끔만 실패하면 시드 (randomly-seed) 를 봐요.',
    ],
    chapters: ['collab-ci', 'code-review'],
    seeAlso: ['git-push'],
    pattern: /\bgh (run|pr)\b/,
  },
  {
    id: 'logcli',
    name: 'logcli',
    summary: '여러 서버 로그를 한 번에 검색 (Loki)',
    syntax: ['logcli labels [이름]', 'logcli query \'{job="<서비스>"} |= "<글자>"\' [--since 1h] [--limit N]'],
    body: '서버마다 들어가 grep 하는 대신, 모아 둔 로그를 라벨 (host · job · filename) 로 골라 한 번에 찾아요. `{…}` 로 스트림을 고르고 `|=` 로 글자를 걸러요. `count_over_time` 으로 몇 번인지 세요.',
    options: [
      ['labels · series', '어떤 라벨 · 스트림이 있나'],
      ['{job="nginx"}', '스트림 고르기 (= · != · =~ · !~)'],
      ['|= · != · |~', '글자가 있는 · 없는 · 정규식에 맞는 줄'],
      ['--since · --limit · --forward', '기간 · 줄 수 · 오래된 것부터'],
      ['count_over_time({…}[5m])', '5분마다 몇 줄인지 (지표 쿼리)'],
    ],
    examples: [
      {
        title: '라벨 보기',
        steps: [{ cmd: 'logcli labels', out: 'filename\nhost\njob' }],
      },
    ],
    cautions: ['쿼리는 따옴표로 통째로 감싸요. 안 그러면 셸이 `|` 를 파이프로 읽어요.'],
    chapters: ['incident-alerts'],
    seeAlso: ['grep', 'journalctl'],
    pattern: /\blogcli\b/,
  },
]
