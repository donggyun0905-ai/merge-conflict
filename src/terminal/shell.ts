import git from 'isomorphic-git'
import { runAwk } from './awk'
import { createGit } from './git'
import { arith } from './arith'
import { color, displayPath, escaped, globRegex, humanSize, parseLine, plainText, println, resolvePath } from './io'
import type { TermIO, Word } from './io'
import { closing, evalTest, parseScript, readFields, statements } from './script'
import type { ScriptNode, TestFiles, TestWord } from './script'
import { PYSPARK_VERSION } from '../python/pysparkShim'
import { PYTEST_VERSION } from '../python/pytestShim'
import { runPython } from '../python/runner'
import { LOG_CAPACITY, LOG_MOUNT, SCALE, SERVICE, readState, restartService, stopService, usage } from './server'
import { noteHttp, notePythonRun } from './workspace'
import { checkDoc, docTemplates, reviewLines } from '../docs/check'
import { diagramTemplates, installTemplates, templatePath } from '../docs/files'
import { render as renderMermaid } from '../docs/mermaid'
import type { Workspace } from './workspace'
import { PLAYER } from './account'
import { HOME } from './fs'
import { linuxCommands } from './linuxTools'
import { executable, modeString } from './perms'
import { formatReply, unsupportedHint, withRedis } from '../redis/cli'
import { globToRegExp, newSession } from '../redis/engine'
import { KAFKA_TOOLS, runKafkaTool } from '../kafka/cli'
import { pumpCdc } from '../cdc/engine'
import { docker } from '../docker/engine'
import { kubectl } from '../k8s/engine'
import { spc } from '../spc/engine'
import { hdfs } from '../hdfs/engine'
import { promtool } from '../metrics/cli'
import { amtool } from '../metrics/alertmanager'
import { aws } from '../objstore/engine'
import { curl } from '../http/curl'
import { gwCommand, vpnCommand } from '../groupware/groupware'
import { ticketCommand } from '../tickets/tracker'
import { dig, nc, ping, ss, ufw } from '../net/network'
import { onPush, readRuns, rerun, runList, runSeed, runView, type Exec } from '../ci/engine'
import { createPr, onPrPush, prChecks, prDiff, prFor, prList, prView, readPrs, submitReview } from '../pr/engine'
import type { Pr } from '../pr/engine'
import { connect, copyId, keygen, parseSsh, scp, serverWorkspace } from '../net/ssh'
import { Vim } from './vim'
import { gzip, tar } from './archive'
import { crontabCommand, installCrontab, readCrontab } from '../cron/cron'
import { jq } from '../http/jq'
import { ensureToken } from '../http/server'
import { POINT_APP, pointAppInstalled, pointAppStatus, restartPointApp, stopPointApp } from '../kafka/apps'
import { EDU_COUNTER, eduCounterCtl, eduCounterInstalled, counterUnit } from '../kafka/eduCounter'
import {
  ToolError,
  cutLines,
  normalDiff,
  options,
  runSed,
  sortKey,
  sortLines,
  unifiedDiff,
  pasteLines,
  posixRegex,
  uniqLines,
} from './textTools'

const HELP = `사내 PC 명령어
  ls [-a] [-l] [경로]   파일 목록 (-l: 권한 · 크기까지)
  cd <경로>             디렉터리 이동 (cd .. 은 상위로)
  pwd                   현재 위치
  cat <파일>            파일 내용 보기
  less <파일>           긴 파일 보기
  head / tail [-n 숫자] <파일>   앞 / 뒤 몇 줄만 보기
  grep [-i -n -c -v -o -w -l -r -q -m 숫자] <글자> <파일>  글자가 든 줄 찾기 (-r: 폴더 전체, -q: 찾았는지만, -m 1: 첫 줄만, -A 3: 뒤 세 줄도, -B: 앞, -C: 앞뒤)
  wc [-l -w -c] <파일>  줄 · 단어 · 바이트 수 세기
  sort [-r -n -u -k 열 -t 구분자]  줄 정렬
  uniq [-c -d]          이웃한 같은 줄 하나로 (보통 sort 다음에)
  paste [-s -d 구분자] <파일…>   파일을 옆으로 붙이기 (-s: 여러 줄을 한 줄로)
  cut -d 구분자 -f 열   열만 잘라 내기 (-c 3-5: 글자 위치)
  sed 's/찾을것/바꿀것/g' [파일]  바꿔서 출력 (-i: 파일 자체를 고치기)
  awk '{print $1}' [파일]  열 뽑기 · 조건 · 합계 (-F 구분자)
  diff [-u] <파일1> <파일2>  두 파일 비교
  find [경로] -name "*.log" [-type f|d] [-mtime +7] [-delete]  파일 찾기 (-mtime +7: 7일보다 오래된 것)
  tar -czf 묶음.tar.gz 폴더 · tar -tzf 묶음.tar.gz · tar -xzf 묶음.tar.gz [-C 폴더]   여러 파일을 하나로 묶기 · 풀기
  gzip [-k] <파일> · gunzip <파일.gz> · zcat <파일.gz>   파일 압축 · 풀기 · 풀어서 보기
  crontab -l · crontab -e · crontab <파일> · crontab -r   정해진 시각마다 명령 돌리기 (분 시 일 월 요일 명령)
  tree [경로]           폴더 구조 보기
  xargs <명령>          앞 결과를 명령의 인자로 넘기기
  echo <글>             글 출력
  touch <파일>          빈 파일 만들기 (-d '10 days ago': 바뀐 시각 정하기)
  rm [-r] <파일...>     파일 지우기 (*.log 같은 패턴 가능, -r: 폴더째)
  mkdir [-p] <폴더>     폴더 만들기 (rmdir: 빈 폴더 지우기)
  cp <원본> <대상>      파일 복사
  mv <원본> <대상>      옮기기 · 이름 바꾸기
  code <파일>           코드 에디터로 열기 (없는 이름이면 새 파일)
  python3 <파일.py> [인자...]  파이썬 프로그램 실행 (python3 -c "코드", python3 -m 모듈 도 가능)
  pytest [-q|-v] [-k 이름] [파일...]  테스트 실행 (pip list: 설치된 패키지)
  spark-submit [--conf 키=값] [--num-executors 4 --executor-cores 2] <앱.py>  PySpark 앱 실행 (잡 · 스테이지는 Spark UI 앱에서)
  spark-submit --master yarn --queue dataplatform …   회사 클러스터 (YARN) 에서 실행 · yarn application -list · yarn logs -applicationId <id>
  airflow dags list · dags trigger <dag> -e 날짜 · dags backfill · tasks clear   Airflow (DAG 파일은 ~/airflow/dags)
  docker build -t 이름:태그 . · docker run --rm [-e 키=값] [-v 경로:/data] 이미지 · docker images · ps -a   연습용 Docker
  kubectl get pods [-n data] · describe pod · logs · apply -f 파일.yaml · scale · rollout · top   연습용 Kubernetes
  spc 파일.csv 열 [--where 열=값] [--base N]   관리도 (I-MR): 중심선 · ±3σ · 이상 규칙
  hdfs dfs -ls · -mkdir -p · -put · -cat · -rm [-skipTrash] · -setrep · hdfs fsck 경로 -files -blocks · hdfs dfsadmin -report   연습용 HDFS
  curl [-i -s -X 메서드 -H '이름: 값' -d 본문 --json 본문 -o 파일 -w '%{http_code}'] <주소>   HTTP 요청 (API 부르기)
  jq [-r -c] '<필터>' [파일]   JSON 걸러 보기 (예: curl -s … | jq '.arrivals[0]')
  gh run list · gh run view <번호> [--log | --log-failed] · gh run rerun <번호>   CI 실행 결과 (push 하면 .github/workflows 가 돌아요)
  ssh-keygen -t ed25519 · ssh-copy-id <서버> · ssh [-J bastion] <서버> [명령] · scp <원본> <서버>:<경로>   서버 접속 (exit 로 나와요)
  gh pr create --title <제목> [--body <본문>] [--fill] · gh pr list · gh pr view [번호] [--comments] · gh pr checks [번호]   PR 과 리뷰
  gh pr diff <번호> · gh pr checkout <번호> · gh pr review <번호> --approve|--request-changes|--comment -b <본문> | -F <파일>   남의 PR 리뷰하기
  gw login · passwd · status · pledge   그룹웨어 (내 계정 · 정보보안 서약, gw help)
  vpn status · connect -u <사번> --password-stdin · disconnect   사내망 VPN
  aws s3 ls · cp · rm · presign · aws s3api … · aws iam simulate-principal-policy · aws ce get-cost-and-usage   연습용 클라우드 (S3 · IAM · 비용)
  doccheck <문서.md>    회사 문서 검토 (계획서 · 설계 문서 · 회의록 · 주간 보고, --templates: 템플릿 목록)
  mmdc -i <그림.mmd> -o <그림.svg>  Mermaid 흐름도 · 구조도 · 시퀀스를 그림 파일로 (문법 검사도)
  dash check|show <대시보드.json>  대시보드 패널 검사 · 값 보기 (패널마다 SQL 실행)
  boss [log|retreat]         보스전: 보스 체력 · 정신력 · 걸린 함정 (지옥회사)
  teach [line|check|why]   멘토링 (인턴의 코드를 봐 주기, 미들부터)
  case [answer|hint|accuse]  사건 수첩 (며칠에 걸쳐 쫓는 수수께끼)
  stuck [all]                막힌 곳 (처음 풀 때 오래 걸린 단계)
  music [list|play|pause|next]  음악 앱 (일하면서 들을 곡 고르기)
  board [take|pr|merge <카드>]  팀 프로젝트 보드 (카드 가져오기 · PR · 머지)
  redis-cli <명령...>   Redis 명령 한 줄 (redis-cli --scan --pattern 'user:*' 도 가능)
  mongosh [DB] --eval "코드"  MongoDB 명령 실행 (예: mongosh shop --eval "db.orders.find()")
  kafka-topics.sh --bootstrap-server localhost:9092 --list   Kafka 도구 (kafka-console-consumer · kafka-consumer-groups · kafka-configs 도)
  kafka-avro-console-producer · kafka-avro-console-consumer --property schema.registry.url=http://schema-registry:8081   Avro 로 보내고 읽기 (스키마는 curl http://schema-registry:8081/subjects)
  curl -s http://connect:8083/connectors   Kafka Connect (Debezium: 회사 DB 변경을 Kafka 로, POST /connectors 로 만들기)
  beeline -u jdbc:hive2://hive:10000 -e "SQL"   Hive (HDFS 위 표 · 파티션 · MSCK REPAIR TABLE)
  trino --catalog hive --schema default --execute "SQL"   같은 표를 Trino 로
  trino --catalog iceberg --schema lake   Iceberg 표 ("표$snapshots" · FOR VERSION AS OF · CALL iceberg.system.rollback_to_snapshot)
  promtool query instant http://prometheus:9090 'PromQL'   회사 Prometheus 지표 조회 (query labels · range · series · check rules 도)
  logcli query '{job="nginx"} |= " 502 "' [--since=1h]   회사 로그 검색 (Loki · LogQL, logcli labels · series 도)
  amtool check-config · amtool config routes test severity=page   알림을 누구에게 보낼지 (Alertmanager)
  psql · psql -c "SQL" · psql -f 파일.sql   회사 DB 를 터미널에서 (\\dt 표 목록 · \\d 표 구조 · \\q 나가기)
  terraform init · plan -out=tfplan · apply tfplan · state list · import   클라우드를 코드로 (*.tf 가 있는 폴더에서)
  dbt run · dbt test · dbt build · dbt ls -s source:app.members+ · dbt docs generate   dbt 프로젝트 폴더에서 (리니지: target/lineage.mmd)
  erd check|sql|apply <파일.dbml> · erd import   ERD 검사 · SQL 만들기 · DB 에 적용 · DB 에서 가져오기 (erd help)
  parquet meta|schema|head <파일.parquet>   Parquet 안 보기 (행 그룹 · 열마다 크기 · min/max, 폴더면 파일 목록)
  duckdb -c "SQL"        파일째 분석 SQL (예: duckdb -c "SELECT count(*) FROM '/srv/lake/orders.csv'")
  tr a-z A-Z · tr -d 글자 · tee [-a] 파일 · nl · rev · seq 1 10   글 바꾸기 · 저장하며 넘기기
  chmod +x <파일> · chmod 755 <파일>   실행 권한 주기 (./파일 · bash 파일 로 스크립트 실행)
  stat · basename · dirname · which · date [+%F] · truncate -s 0 <파일>   파일 정보 · 비우기
  df -h · du -sh <경로> · free -h · uptime   디스크 · 메모리 · 부하
  ps aux · top -b · pgrep -f <이름> · kill [-9] <PID>   프로세스 보기 · 끝내기
  systemctl status|restart|stop <서비스>  서버 프로그램 관리
  journalctl -u <서비스> [-n 숫자] [-p err] [--grep 글자]   서비스 로그
  git ...               Git 명령 (git help 로 목록 보기)
  clear                 화면 지우기

연결하기: 명령 | 명령 (앞 결과를 뒤로), 명령 > 파일 (저장), >> (덧붙이기), < 파일 (입력), 2>/dev/null (오류 버리기)
이어 하기: A && B (A 가 성공하면 B), A || B (실패하면 B), A ; B (차례로)
변수: NAME=값 · export NAME=값 · echo $NAME · $? (방금 결과) · $(명령) (결과를 그 자리에) · 스크립트 안의 $1 $2 $@ $# (넘긴 값)
Tip: Tab 키로 파일 이름 자동완성, ↑/↓ 키로 이전 명령 불러오기`

/** A shell bound to one workspace: its disk, current folder and editor. */
/** What a shell needs of the shell on a server it opened a session to. */
interface RemoteShell {
  interact(line: string): Promise<boolean>
  prompt(): Promise<string>
  complete(line: string): Promise<{ insert: string; options: string[] }>
  where(): string | null
  /** The name a typed line is logged under (`[web-01] ls`, `[psql] \\dt`); default: where(). */
  tag?(): string | null
  /** Ctrl+C at its prompt. */
  cancel?(): void
}

export function createShell(io: TermIO, ws: Workspace) {
  const { fs, pfs, exists, isDir, readText } = ws.disk
  const runGit = createGit(ws)
  const screen = io
  /** Outputs that end on the screen (not in a pipe or a file). */
  const toScreen = new WeakSet<TermIO>()

  /** `stdin` is the previous stage's output in a pipeline. */
  type Command = (args: string[], io: TermIO, stdin: string | null) => Promise<void> | void

  /** Lines to work on: the files named, or what was piped in. */
  async function input(cmd: string, files: string[], stdin: string | null, io: TermIO): Promise<string[] | null> {
    if (!files.length) {
      if (stdin === null) {
        println(io, `${cmd}: 파일 이름을 입력하세요`)
        return null
      }
      return stdin.replace(/\n$/, '').split('\n')
    }
    const lines: string[] = []
    for (const f of files) {
      const path = resolvePath(f, ws.cwd)
      if (!(await exists(path)) || (await isDir(path))) {
        println(io, `${cmd}: ${f}: 그런 파일이 없습니다`)
        return null
      }
      lines.push(...(await readText(path)).replace(/\n$/, '').split('\n'))
    }
    return lines
  }

  /** head · tail of several files: each under a `==> name <==` line, like the real ones. */
  async function eachFile(cmd: 'head' | 'tail', n: number, files: string[], io: TermIO) {
    for (const [i, f] of files.entries()) {
      const lines = await input(cmd, [f], null, io)
      if (!lines) continue
      println(io, `${i ? '\n' : ''}==> ${f} <==`)
      println(io, (cmd === 'head' ? lines.slice(0, n) : lines.slice(-n)).join('\n'))
    }
  }

  /** `-n 5`, `-5` or `-n5` → 5. */
  function count(args: string[], fallback: number): { n: number; rest: string[] } {
    let n = fallback
    const rest: string[] = []
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '-n') n = Number(args[++i] ?? fallback)
      else if (/^-n?\d+$/.test(a)) n = Number(a.replace(/^-n?/, ''))
      else rest.push(a)
    }
    return { n: Number.isFinite(n) ? n : fallback, rest }
  }

  const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/'

  const sizeOf = async (path: string) => ((await isDir(path)) ? usage(ws.disk, path) : (await pfs.stat(path)).size)
  /** One `ls -l` line: permissions, owner, size, name. */
  const longLine = async (path: string, label: string) => {
    const st = await pfs.stat(path)
    const size = humanSize((await sizeOf(path)) * SCALE).padStart(6)
    return `${modeString(st.mode, st.isDirectory())} 1 intern intern ${size}  ${label}`
  }

  /** One python run: output to the pipe, errors to the screen, the run remembered for missions. */
  async function pyRun(
    io: TermIO,
    argv: string[],
    stdin: string | null | undefined,
    script: string,
    cwd = ws.cwd,
    extraFiles?: { path: string; text: string }[],
  ) {
    const result = await runPython(ws.disk, {
      argv,
      cwd,
      stdin: stdin ?? '',
      ...(extraFiles ? { extraFiles } : {}),
      onLoading: () => println(screen, color.dim('Python 불러오는 중… (처음 한 번만 조금 걸려요)')),
    })
    if (result.stdout) io.write(result.stdout.replace(/\r?\n/g, '\r\n'))
    // Errors go to the screen even when the output is piped or saved to a file.
    if (result.stderr) println(screen, color.red(result.stderr.replace(/\n$/, '')))
    notePythonRun(ws, script, result.exitCode, result.stdout + result.stderr)
    status = result.exitCode
    return result
  }

  /** The Kafka topics as Spark's Kafka source reads them (python/pysparkStreaming.ts). */
  async function kafkaSnapshot() {
    const { withKafka } = await import('../kafka/engine')
    const topics = await withKafka(ws.disk, (k) =>
      Object.fromEntries(
        Object.entries(k.d.topics)
          .filter(([name]) => !name.startsWith('__'))
          .map(([name, t]) => [name, { parts: t.parts.map((p) => ({ start: p.start, recs: p.recs })) }]),
      ),
    )
    return { path: '/tmp/kafka/topics.json', text: JSON.stringify({ topics }) }
  }

  /** pyRun as a command (commands return nothing). */
  async function pyCmd(io: TermIO, argv: string[], stdin: string | null | undefined, script: string) {
    await pyRun(io, argv, stdin, script)
  }

  /** Test files pytest would collect from a folder (for remembering which tests were run). */
  async function testFiles(dir: string, out: string[] = []): Promise<string[]> {
    for (const name of await pfs.readdir(dir)) {
      if (name.startsWith('.') || name === '__pycache__' || name === 'node_modules') continue
      const path = `${dir}/${name}`
      if (await isDir(path)) await testFiles(path, out)
      else if (/^test_.*\.py$|_test\.py$/.test(name)) out.push(path)
    }
    return out
  }

  /** pytest [옵션] [파일·폴더 …]: each test file it ran is remembered with the run's exit code. */
  async function pytest(args: string[], io: TermIO, stdin?: string | null) {
    // pytest-randomly picks a seed when none is given: a CI run's own (ci/engine.ts runSeed), else a random one.
    const randomly = args.some((a, i) => a === '-p' && args[i + 1] === 'randomly')
    if (randomly && !args.some((a) => a.startsWith('--randomly-seed'))) {
      const runId = Number(env.get('GITHUB_RUN_ID'))
      const seed = runId
        ? runSeed(runId, Number(env.get('GITHUB_RUN_ATTEMPT') ?? 1))
        : 1000 + Math.floor(Math.random() * 9000)
      args = [...args, `--randomly-seed=${seed}`]
    }
    const result = await pyRun(io, ['-m', 'pytest', ...args], stdin, '-m pytest')
    const seedArg = args.findIndex((a) => a.startsWith('--randomly-seed'))
    if (randomly && seedArg >= 0) {
      const seed = args[seedArg]!.includes('=') ? args[seedArg]!.split('=')[1] : args[seedArg + 1]
      // Remembered for missions: which order was run and whether it passed.
      ws.pythonRuns.push({ script: `pytest:randomly-seed=${seed}`, exitCode: result.exitCode })
    }
    const targets = args.filter(
      (a, i) => !a.startsWith('-') && !['-p', '-k', '--randomly-seed'].includes(args[i - 1] ?? ''),
    )
    const files: string[] = []
    for (const t of targets.length ? targets : ['.']) {
      const p = resolvePath(t.split('::')[0]!, ws.cwd)
      if (await isDir(p)) await testFiles(p, files)
      else if (await exists(p)) files.push(p)
    }
    for (const f of files) ws.pythonRuns.push({ script: f, exitCode: result.exitCode })
  }

  /** A network tool's answer: what it prints, its errors on the screen, its exit code. */
  const net = (io: TermIO, r: { out: string; err: string; code: number }) => {
    if (r.out) println(io, r.out)
    if (r.err) println(screen, r.err)
    status = r.code
  }
  const commands: Record<string, Command> = {
    help: (_, io) => println(io, HELP),
    pwd: (_, io) => println(io, ws.cwd),
    whoami: (_, io) => println(io, 'intern'),
    clear: (_, io) => io.clear(),
    echo: (args, io) => println(io, args.join(' ')),
    async bash(args, io) {
      if (args[0] === '-c')
        return void (args[1] ? await runChain(args[1], io) : println(io, 'bash: -c: 명령이 필요합니다'))
      if (!args[0]) return println(io, 'bash: 이 터미널이 이미 bash 예요. 스크립트는 bash <파일> 로 실행해요')
      await runScript(args[0], io, false, args.slice(1))
    },
    sh: (args, io, stdin) => commands.bash!(args, io, stdin),

    /** The boss fight going on (game/boss.ts; the bar over the desktop shows the same). */
    async boss(args, io) {
      if (!ws.boss) return println(io, 'boss: 보스전은 회사 PC 에서만 볼 수 있어요')
      if (!(await ws.boss(args, io))) status = 1
    },

    /** Teaching the intern from the terminal (game/teach.ts). */
    async teach(args, io) {
      if (!ws.teach) return println(io, 'teach: 멘토링은 회사 PC 에서만 해요')
      if (!(await ws.teach(args, io))) status = 1
    },
    /** The case book from the terminal (game/side.ts). */
    async case(args, io) {
      if (!ws.case) return println(io, 'case: 사건 수첩은 회사 PC 에서만 써요')
      if (!(await ws.case(args, io))) status = 1
    },
    /** Where the player got stuck (game/stuckSpots.ts). */
    async stuck(args, io) {
      if (!ws.stuck) return println(io, 'stuck: 막힌 곳은 회사 PC 에서만 봐요')
      if (!ws.stuck(args, io)) status = 1
    },
    /** The music app from the terminal (game/player.ts). */
    async music(args, io) {
      if (!ws.music) return println(io, 'music: 음악 앱은 회사 PC 에서만 써요')
      if (!ws.music(args, io)) status = 1
    },
    /** The team board of the running team project (game/team.ts, the 팀 보드 app runs the same). */
    async board(args, io) {
      if (!ws.board) return println(io, 'board: 팀 보드는 회사 PC 에서만 써요')
      if (!(await ws.board(args, io))) status = 1
    },

    async ls(args, io) {
      const flags = args.filter((a) => a.startsWith('-')).join('')
      const showAll = flags.includes('a')
      const long = flags.includes('l')
      const targets = args.filter((a) => !a.startsWith('-'))
      if (targets.length > 1) {
        // The files first, then each folder under its own name, like the real ls.
        const kinds = await Promise.all(targets.map((t) => isDir(resolvePath(t, ws.cwd))))
        const folders = targets.filter((_, i) => kinds[i])
        if (folders.length) {
          const files = targets.filter((_, i) => !kinds[i])
          for (const f of files) await commands.ls!([...args.filter((a) => a.startsWith('-')), f], io, null)
          for (const [i, d] of folders.entries()) {
            println(io, `${i || files.length ? '\n' : ''}${d}:`)
            await commands.ls!([...args.filter((a) => a.startsWith('-')), d], io, null)
          }
          return
        }
      }
      const target = resolvePath(targets[0] ?? '.', ws.cwd)
      if (!(await exists(target)))
        return println(io, `ls: '${target}'에 접근할 수 없습니다: 그런 파일이나 디렉터리가 없습니다`)
      if (!(await isDir(target))) {
        // ls on files (also what a pattern expanded to)
        for (const t of targets) {
          const p = resolvePath(t, ws.cwd)
          println(io, long ? await longLine(p, t) : t)
        }
        return
      }
      const names = (await pfs.readdir(target)).filter((n) => showAll || !n.startsWith('.')).sort()
      // Into a pipe or a file the real ls writes one plain name a line (so `ls | wc -l` counts files).
      if (!long && !toScreen.has(io)) {
        for (const name of names) println(io, name)
        return
      }
      const shown: string[] = []
      for (const name of names) {
        const full = `${target}/${name}`.replace('//', '/')
        const dir = await isDir(full)
        const label = dir ? color.blue(`${name}/`) : name
        shown.push(long ? await longLine(full, label) : label)
      }
      if (shown.length) println(io, shown.join(long ? '\n' : '  '))
    },

    async cd(args, io) {
      const target = resolvePath(args[0], ws.cwd)
      if (!(await isDir(target))) {
        println(io, `cd: ${args[0]}: 그런 디렉터리가 없습니다`)
        // A common slip: the terminal remembers where you were, and you are already inside it.
        const here = ws.cwd.split('/').pop()
        if (args[0] && args[0].replace(/\/+$/, '') === here)
          println(io, `(이미 ${here} 안에 있어요. 지금 위치는 pwd 로 볼 수 있어요)`)
        return
      }
      ws.cwd = target
    },

    async cat(rawArgs, io, stdin) {
      // -n: number every line like GNU cat (6-wide number, then a tab).
      const numbered = rawArgs.includes('-n')
      const args = rawArgs.filter((a) => a !== '-n')
      let lineNo = 0
      const show = (text: string) => {
        const body = text.replace(/\n$/, '')
        if (!numbered) return println(io, body)
        println(
          io,
          body
            .split('\n')
            .map((line) => `${String(++lineNo).padStart(6)}\t${line}`)
            .join('\n'),
        )
      }
      if (!args.length && stdin !== null) return show(stdin)
      if (!args.length) return println(io, 'cat: 파일 이름을 입력하세요')
      for (const arg of args) {
        const path = resolvePath(arg, ws.cwd)
        if (await isDir(path)) println(io, `cat: ${arg}: 디렉터리입니다`)
        else if (!(await exists(path))) println(io, `cat: ${arg}: 그런 파일이나 디렉터리가 없습니다`)
        else show(await readText(path))
      }
    },

    async head(args, io, stdin) {
      const { n, rest } = count(args, 10)
      if (rest.length > 1) return eachFile('head', n, rest, io)
      const lines = await input('head', rest, stdin, io)
      if (lines) println(io, lines.slice(0, n).join('\n'))
    },

    async tail(args, io, stdin) {
      // tail -n +2: from line 2 to the end (skips a header line).
      const plus = args.findIndex((a, i) => /^\+\d+$/.test(a) && args[i - 1] === '-n')
      if (plus >= 0) {
        const from = Number(args[plus]!.slice(1))
        const lines = await input('tail', [...args.slice(0, plus - 1), ...args.slice(plus + 1)], stdin, io)
        if (lines) println(io, lines.slice(Math.max(0, from - 1)).join('\n'))
        return
      }
      const { n, rest } = count(args, 10)
      if (rest.length > 1) return eachFile('tail', n, rest, io)
      const lines = await input('tail', rest, stdin, io)
      if (lines) println(io, lines.slice(-n).join('\n'))
    },

    async grep(typed, io, stdin) {
      // -m N (or -mN): stop after N lines of each file.
      let most = Infinity
      // -A N · -B N · -C N: lines after, before, on both sides of a hit.
      let after = 0
      let before = 0
      // After `--` nothing is an option: `grep -- -300 file`.
      const dashes = typed.indexOf('--')
      const plain = dashes < 0 ? [] : typed.slice(dashes + 1)
      const args = (dashes < 0 ? typed : typed.slice(0, dashes)).filter((a, i) => {
        const [, flag, inline] = /^-([mABC])(\d*)$/.exec(a) ?? []
        if (!flag) return !(i > 0 && /^-[mABC]$/.test(typed[i - 1]!))
        const n = Number(inline || typed[i + 1])
        if (flag === 'm') most = n
        if (flag === 'A' || flag === 'C') after = n
        if (flag === 'B' || flag === 'C') before = n
        return false
      })
      if (Number.isNaN(after + before))
        return println(io, 'grep: -A · -B · -C 뒤에는 줄 수를 적어요 (예: grep -A 3 글자 파일)')
      if (Number.isNaN(most)) return println(io, 'grep: -m 뒤에는 숫자를 적어요 (예: grep -m 1 글자 파일)')
      // -e PATTERN (as many as you like) and -f FILE, every line of which is something to look for.
      const listed: string[] = []
      let given = false
      for (let i = 0; i < args.length; i++) {
        const last = /^-[a-zA-Z]*([ef])$/.exec(args[i]!)?.[1]
        if (!last) continue
        given = true
        const value = args[i + 1] ?? ''
        if (last === 'e') listed.push(value)
        else {
          const wanted = await input('grep', [value], null, io)
          if (!wanted) return
          listed.push(...wanted.filter(Boolean))
        }
        const others = args[i]!.slice(0, -1)
        args.splice(i, 2, ...(others === '-' ? [] : [others]))
        i -= others === '-' ? 1 : 0
      }
      const flags = args.filter((a) => /^-[a-zA-Z]+$/.test(a)).join('')
      const words = [...args.filter((a) => !/^-[a-zA-Z]+$/.test(a)), ...plain]
      if (!given && words.length) listed.push(words.shift()!)
      const named = words
      if (!given && !listed.length) return println(io, 'usage: grep [-i -n -c -v -o -w -l -L -r -E -F] <글자> [파일]')
      const has = (f: string) => flags.includes(f)
      if (has('q')) {
        // -q: print nothing; the exit status says whether a line matched.
        let found = ''
        const quiet = typed.map((a) => (/^-[a-zA-Z]+$/.test(a) ? a.replace(/q/g, '') : a)).filter((a) => a !== '-')
        await commands.grep!(quiet, { write: (t) => (found += t), clear: () => {} }, stdin)
        grepHit = !!plainText(found).trim() && !/그런 파일/.test(plainText(found))
        return
      }
      // -F: plain letters. -P: Perl's patterns, which JavaScript's are close to.
      const literal = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const sourceOf = (p: string) => {
        if (has('F')) return literal(p)
        const js = has('P') ? p : posixRegex(p, has('E'))
        try {
          new RegExp(js)
          return js
        } catch {
          return literal(p)
        }
      }
      // An empty list finds nothing.
      let source = listed.length > 1 ? listed.map((p) => `(?:${sourceOf(p)})`).join('|') : '(?!)'
      if (listed.length === 1) source = sourceOf(listed[0]!)
      if (has('w')) source = `(?<![\\w가-힣])(?:${source})(?![\\w가-힣])`
      const re = new RegExp(source, has('i') ? 'i' : '')

      // -r: every file under the folders named (the current folder when none), without .git.
      let files = named
      if (has('r') || has('R')) {
        files = []
        const walk = async (abs: string, shown: string) => {
          if (!(await isDir(abs))) return void files.push(shown)
          for (const child of (await pfs.readdir(abs)).sort()) {
            if (child !== '.git') await walk(`${abs}/${child}`.replace('//', '/'), shown ? `${shown}/${child}` : child)
          }
        }
        for (const n of named.length ? named : ['.']) {
          const abs = resolvePath(n, ws.cwd)
          if (!(await exists(abs))) println(io, `grep: ${n}: 그런 파일이나 디렉터리가 없습니다`)
          else await walk(abs, n === '.' && !named.length ? '' : n.replace(/\/+$/, ''))
        }
        if (!files.length) return
      }

      // Several files: every line says which file it came from, as grep does.
      const label = files.length > 1
      const sources: (string | null)[] = files.length ? files : [null]
      for (const f of sources) {
        const lines = await input('grep', f === null ? [] : [f], f === null ? stdin : null, io)
        if (!lines) continue
        const hits = lines
          .map((l, i) => ({ l, i }))
          .filter(({ l }) => re.test(l) !== has('v'))
          .slice(0, most)
        const prefix = label && f ? `${color.cyan(f)}:` : ''
        // -l: the files with a hit. -L: the files without one.
        if (has('l') || has('L')) {
          if (!!hits.length === has('l') && f) println(io, color.cyan(f))
          continue
        }
        if (has('c')) {
          println(io, `${prefix}${hits.length}`)
          continue
        }
        const out: string[] = []
        if ((after || before) && !has('o')) {
          const hit = new Set(hits.map((h) => h.i))
          let last = -1
          lines.forEach((l, i) => {
            if (!hits.some((h) => i >= h.i - before && i <= h.i + after)) return
            if (last >= 0 && i > last + 1) out.push('--')
            last = i
            const mark = hit.has(i) ? ':' : '-'
            out.push(
              `${label && f ? `${color.cyan(f)}${mark}` : ''}${has('n') ? `${color.green(String(i + 1))}${mark}` : ''}${l}`,
            )
          })
          if (out.length) println(io, out.join('\n'))
          continue
        }
        for (const { l, i } of hits) {
          const at = has('n') ? `${color.green(String(i + 1))}:` : ''
          if (has('o') && !has('v')) {
            const all = new RegExp(re.source, re.flags + 'g')
            for (const m of l.matchAll(all)) if (m[0]) out.push(`${prefix}${at}${color.red(m[0])}`)
          } else out.push(`${prefix}${at}${l}`)
        }
        if (out.length) println(io, out.join('\n'))
      }
    },

    async wc(args, io, stdin) {
      const o = options(args)
      const picked = (['l', 'w', 'c'] as const).filter((f) => o.flags.has(f))
      const counts = (lines: string[]) => {
        const l = lines.length === 1 && lines[0] === '' ? 0 : lines.length
        return {
          l,
          w: lines.join(' ').split(/\s+/).filter(Boolean).length,
          c: l ? new TextEncoder().encode(lines.join('\n') + '\n').length : 0,
        }
      }
      const row = (c: { l: number; w: number; c: number }, label?: string) =>
        (picked.length ? picked : (['l', 'w', 'c'] as const)).map((f) => c[f]).join(' ') + (label ? ` ${label}` : '')
      if (!o.rest.length) {
        const lines = await input('wc', [], stdin, io)
        if (lines) println(io, row(counts(lines)))
        return
      }
      // Several files: one row each, then the total (as wc does).
      const total = { l: 0, w: 0, c: 0 }
      for (const f of o.rest) {
        const lines = await input('wc', [f], null, io)
        if (!lines) continue
        const c = counts(lines)
        total.l += c.l
        total.w += c.w
        total.c += c.c
        println(io, row(c, f))
      }
      if (o.rest.length > 1) println(io, row(total, 'total'))
    },

    async rm(args, io) {
      const o = options(args)
      const recursive = o.flags.has('r') || o.flags.has('R')
      const force = o.flags.has('f')
      if (!o.rest.length) return println(io, 'rm: 지울 파일을 입력하세요')
      const removeTree = async (path: string): Promise<void> => {
        if (!(await isDir(path))) return pfs.unlink(path)
        for (const child of await pfs.readdir(path)) await removeTree(`${path}/${child}`)
        await pfs.rmdir(path)
      }
      for (const arg of o.rest) {
        const path = resolvePath(arg, ws.cwd)
        if (!(await exists(path))) {
          if (!force) println(io, `rm: '${arg}'를 지울 수 없음: 그런 파일이나 디렉터리가 없습니다`)
        } else if (await isDir(path)) {
          if (!recursive) println(io, `rm: '${arg}'를 지울 수 없음: 디렉터리입니다 (폴더째 지우려면 rm -r)`)
          else if (path === '/' || path === HOME || ws.cwd === path || ws.cwd.startsWith(path + '/'))
            println(io, `rm: '${arg}'는 지금 쓰고 있는 폴더라 지울 수 없어요`)
          else await removeTree(path)
        } else await pfs.unlink(path)
      }
    },

    async mkdir(args, io) {
      const dirs = args.filter((a) => !a.startsWith('-'))
      if (!dirs.length) return println(io, 'mkdir: 만들 폴더 이름을 입력하세요')
      for (const d of dirs) {
        const path = resolvePath(d, ws.cwd)
        if (await exists(path)) {
          if (!args.includes('-p')) println(io, `mkdir: '${d}' 디렉터리를 만들 수 없습니다: 이미 있습니다`)
        } else if (!args.includes('-p') && !(await isDir(parentOf(path)))) {
          println(
            io,
            `mkdir: '${d}' 디렉터리를 만들 수 없습니다: 그런 파일이나 디렉터리가 없습니다 (중간 폴더까지 만들려면 mkdir -p)`,
          )
        } else await ws.disk.mkdirp(path)
      }
    },

    async cp(args, io) {
      const names = args.filter((a) => !a.startsWith('-'))
      const to = names.pop()
      if (!to || !names.length) return println(io, 'usage: cp <원본 파일>... <대상>')
      const target = resolvePath(to, ws.cwd)
      const intoDir = await isDir(target)
      if (names.length > 1 && !intoDir) return println(io, `cp: target '${to}': 그런 디렉터리가 없습니다`)
      for (const from of names) {
        const src = resolvePath(from, ws.cwd)
        if (!(await exists(src)) || (await isDir(src))) {
          println(io, `cp: '${from}': 그런 파일이 없습니다`)
          continue
        }
        const dest = intoDir ? `${target}/${src.split('/').pop()}` : target
        if (!(await isDir(dest.slice(0, dest.lastIndexOf('/')) || '/')))
          return println(io, `cp: '${to}': 그런 디렉터리가 없습니다 (먼저 mkdir -p)`)
        await ws.disk.writeText(dest, await readText(src))
      }
    },

    async sort(args, io, stdin) {
      const o = options(args, 'kt')
      const lines = await input('sort', o.rest, stdin, io)
      if (!lines) return
      const keys = args.flatMap((a, i) => {
        const m = /^-([nru]*)k(.*)$/.exec(a)
        return m ? [sortKey(m[2] || (args[i + 1] ?? ''))] : []
      })
      const out = sortLines(lines, {
        reverse: o.flags.has('r'),
        numeric: o.flags.has('n'),
        unique: o.flags.has('u'),
        keys,
        sep: o.values.get('t'),
      })
      if (out.length) println(io, out.join('\n'))
    },

    async uniq(args, io, stdin) {
      const o = options(args)
      const lines = await input('uniq', o.rest, stdin, io)
      if (!lines) return
      const out = uniqLines(lines, { count: o.flags.has('c'), repeated: o.flags.has('d'), unique: o.flags.has('u') })
      if (out.length) println(io, out.join('\n'))
    },

    async paste(args, io, stdin) {
      const o = options(args, 'd')
      const files: string[][] = []
      for (const f of o.rest.length ? o.rest : ['-']) {
        const lines = await input('paste', f === '-' ? [] : [f], f === '-' ? stdin : null, io)
        if (!lines) return
        files.push(lines)
      }
      const out = pasteLines(files, { delim: o.values.get('d'), serial: o.flags.has('s') })
      if (out.length) println(io, out.join('\n'))
    },

    async cut(args, io, stdin) {
      const o = options(args, 'dfc')
      const lines = await input('cut', o.rest, stdin, io)
      if (!lines) return
      println(
        io,
        cutLines(lines, { fields: o.values.get('f'), chars: o.values.get('c'), delim: o.values.get('d') }).join('\n'),
      )
    },

    async sed(args, io, stdin) {
      const o = options(args, 'e')
      // -e may be given more than once.
      const parts = args.flatMap((a, i) => (/^-[nEri]*e$/.test(a) && args[i + 1] !== undefined ? [args[i + 1]!] : []))
      const script = parts.length ? parts.join('\n') : o.rest.shift()
      if (script === undefined) return println(io, "usage: sed [-n] [-i] 's/찾을것/바꿀것/g' [파일]")
      const extended = o.flags.has('E') || o.flags.has('r')
      if (o.flags.has('i')) {
        if (!o.rest.length) throw new ToolError('no input files')
        for (const f of o.rest) {
          const path = resolvePath(f, ws.cwd)
          if (!(await exists(path)) || (await isDir(path)))
            throw new ToolError(`can't read ${f}: No such file or directory`)
          const text = await readText(path)
          const out = runSed(text.replace(/\n$/, '').split('\n'), script, o.flags.has('n'), extended)
          await ws.disk.writeText(path, out.join('\n') + (text.endsWith('\n') ? '\n' : ''))
        }
        return
      }
      const lines = await input('sed', o.rest, stdin, io)
      if (!lines) return
      const out = runSed(lines, script, o.flags.has('n'), extended)
      if (out.length) println(io, out.join('\n'))
    },

    async awk(args, io, stdin) {
      const assigns: Record<string, string> = {}
      const others: string[] = []
      for (let i = 0; i < args.length; i++) {
        const pair = args[i] === '-v' && !others.some((a) => !a.startsWith('-')) ? args[++i] : undefined
        const [, name, value] = /^(\w+)=(.*)$/s.exec(pair ?? '') ?? []
        if (name) assigns[name] = value!
        else others.push(pair ?? args[i]!)
      }
      const o = options(others, 'F')
      const program = o.rest.shift()
      if (program === undefined) return println(io, "usage: awk [-F 구분자] [-v 이름=값] '{print $1}' [파일]")
      const alone = !o.rest.length && stdin === null && /^\s*BEGIN\s*\{[^}]*\}\s*$/.test(program)
      const lines: string[] = []
      const files: { name: string; from: number }[] = []
      for (const name of alone ? [] : o.rest.length ? o.rest : [null]) {
        const read = await input('awk', name === null ? [] : [name], stdin, io)
        if (!read) return
        if (name !== null) files.push({ name, from: lines.length })
        lines.push(...read)
      }
      const sep = o.values.get('F')
      const out = runAwk(lines, program, sep === '\\t' ? '\t' : sep, assigns, files)
      if (out.length) println(io, out.join('\n'))
    },

    async less(args, io, stdin) {
      const lines = await input(
        'less',
        args.filter((a) => !a.startsWith('-')),
        stdin,
        io,
      )
      if (!lines) return
      println(io, lines.join('\n'))
      println(screen, color.dim('(이 터미널의 less 는 내용을 한 번에 보여 줘요. 위로 스크롤해서 읽어요)'))
    },

    async touch(args, io) {
      const d = args.findIndex((a) => a === '-d' || a === '--date')
      const files = args.filter((a, i) => !a.startsWith('-') && !(d >= 0 && i === d + 1))
      if (!files.length) return println(io, 'touch: 파일 이름을 입력하세요')
      let when: Date | null = null
      if (d >= 0) {
        const text = args[d + 1] ?? ''
        const ago = /^(\d+)\s+days?\s+ago$/.exec(text)
        const iso = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(text)
        when = ago ? new Date(Date.now() - Number(ago[1]) * 86_400_000) : iso ? new Date(text.replace(' ', 'T')) : null
        if (!when || isNaN(when.getTime())) {
          println(io, `touch: invalid date format '${text}' (이 터미널은 '10 days ago' 나 2026-03-01 을 알아들어요)`)
          status = 1
          return
        }
      }
      for (const f of files) {
        const path = resolvePath(f, ws.cwd)
        if (when) {
          if (!(await exists(path))) {
            if (!(await isDir(parentOf(path)))) {
              println(io, `touch: '${f}'를 만들 수 없음: 그런 디렉터리가 없습니다`)
              continue
            }
            await ws.disk.writeText(path, '')
          }
          await pfs.utimes(path, when, when)
          continue
        }
        if (await exists(path)) continue
        if (!(await isDir(parentOf(path)))) {
          println(io, `touch: '${f}'를 만들 수 없음: 그런 디렉터리가 없습니다`)
          continue
        }
        await ws.disk.writeText(path, '')
      }
    },

    async mv(args, io) {
      const names = args.filter((a) => !a.startsWith('-'))
      if (names.length < 2) return println(io, 'usage: mv <원본...> <대상>')
      const to = names.pop()!
      const dest = resolvePath(to, ws.cwd)
      const intoDir = await isDir(dest)
      if (names.length > 1 && !intoDir) return println(io, `mv: 대상 '${to}'은 디렉터리가 아닙니다`)
      for (const from of names) {
        const src = resolvePath(from, ws.cwd)
        if (!(await exists(src))) {
          println(io, `mv: '${from}'를 옮길 수 없음: 그런 파일이나 디렉터리가 없습니다`)
          continue
        }
        const target = intoDir ? `${dest}/${src.split('/').pop()}`.replace('//', '/') : dest
        if (target === src) continue
        if (target.startsWith(src + '/')) {
          println(io, `mv: '${from}'를 자기 안의 '${to}'로 옮길 수 없습니다`)
          continue
        }
        if (!(await isDir(parentOf(target)))) {
          println(io, `mv: '${to}': 그런 디렉터리가 없습니다`)
          continue
        }
        if (await isDir(target)) {
          println(io, `mv: 디렉터리 '${to}'를 덮어쓸 수 없습니다`)
          continue
        }
        if (await exists(target)) await pfs.unlink(target)
        await pfs.rename(src, target)
      }
    },

    async rmdir(args, io) {
      for (const d of args.filter((a) => !a.startsWith('-'))) {
        const path = resolvePath(d, ws.cwd)
        if (!(await isDir(path))) println(io, `rmdir: '${d}' 삭제 실패: 그런 디렉터리가 없습니다`)
        else if ((await pfs.readdir(path)).length) println(io, `rmdir: '${d}' 삭제 실패: 디렉터리가 비어 있지 않습니다`)
        else await pfs.rmdir(path)
      }
    },

    async find(args, io) {
      const roots: string[] = []
      let name: RegExp | null = null
      let type: string | null = null
      let mtime: string | null = null
      let del = false
      for (let i = 0; i < args.length; i++) {
        const a = args[i]!
        if (a === '-name' || a === '-iname') {
          const p = args[++i]
          if (p === undefined) throw new ToolError(`missing argument to \`${a}'`)

          name = new RegExp(globRegex(p).source, a === '-iname' ? 'i' : '')
        } else if (a === '-type') {
          type = args[++i] ?? ''
          if (type !== 'f' && type !== 'd') throw new ToolError(`Unknown argument to -type: ${type}`)
        } else if (a === '-mtime') {
          const v = args[++i] ?? ''
          if (!/^[+-]?\d+$/.test(v)) throw new ToolError(`invalid argument \`${v}' to \`-mtime'`)
          mtime = v
        } else if (a === '-delete') del = true
        else if (a.startsWith('-')) throw new ToolError(`unknown predicate \`${a}'`)
        else roots.push(a)
      }
      /** find's -mtime: whole days since the change, +n more than n, -n less than n. */
      const ageOk = async (abs: string) => {
        if (!mtime) return true
        const days = Math.floor((Date.now() - (await pfs.stat(abs)).mtimeMs) / 86_400_000)
        const n = Number(mtime.replace(/^[+-]/, ''))
        return mtime.startsWith('+') ? days > n : mtime.startsWith('-') ? days < n : days === n
      }
      const gone: string[] = []
      const out: string[] = []
      const visit = async (abs: string, shown: string) => {
        const dir = await isDir(abs)
        const base = shown.split('/').pop()!
        if (
          (!type || (type === 'd') === dir) &&
          (!name || name.test(base === '.' ? abs.split('/').pop()! : base)) &&
          (await ageOk(abs))
        ) {
          if (del) gone.push(abs)
          else out.push(shown)
        }
        if (!dir) return
        for (const child of (await pfs.readdir(abs)).sort()) {
          if (child === '.git') continue // the repository's own files would bury everything else
          await visit(`${abs}/${child}`.replace('//', '/'), `${shown}/${child}`.replace(/^\.\/\.\//, './'))
        }
      }
      for (const r of roots.length ? roots : ['.']) {
        const abs = resolvePath(r, ws.cwd)
        if (!(await exists(abs))) {
          println(io, `find: '${r}': 그런 파일이나 디렉터리가 없습니다`)
          continue
        }
        await visit(abs, r.replace(/(.)\/+$/, '$1'))
      }
      // -delete works depth first, and like find it only removes empty folders
      for (const p of gone.reverse()) {
        if (!(await isDir(p))) await pfs.unlink(p)
        else if (!(await pfs.readdir(p)).length) await pfs.rmdir(p)
        else println(screen, `find: cannot delete '${displayPath(p)}': Directory not empty`)
      }
      if (out.length) println(io, out.join('\n'))
    },

    async tree(args, io) {
      const all = args.includes('-a')
      const target = args.find((a) => !a.startsWith('-')) ?? '.'
      const root = resolvePath(target, ws.cwd)
      if (!(await isDir(root))) return println(io, `${target} [error opening dir]`)
      let dirs = 0
      let files = 0
      const out = [color.blue(target)]
      const walk = async (abs: string, indent: string) => {
        const names = (await pfs.readdir(abs)).filter((n) => n !== '.git' && (all || !n.startsWith('.'))).sort()
        for (const [i, n] of names.entries()) {
          const last = i === names.length - 1
          const full = `${abs}/${n}`.replace('//', '/')
          const dir = await isDir(full)
          out.push(`${indent}${last ? '└── ' : '├── '}${dir ? color.blue(n) : n}`)
          if (dir) {
            dirs++
            await walk(full, indent + (last ? '    ' : '│   '))
          } else files++
        }
      }
      await walk(root, '')
      out.push('', `${dirs} ${dirs === 1 ? 'directory' : 'directories'}, ${files} ${files === 1 ? 'file' : 'files'}`)
      println(io, out.join('\n'))
    },

    async diff(args, io) {
      const unified = args.includes('-u')
      const files = args.filter((a) => !a.startsWith('-'))
      if (files.length !== 2) return println(io, 'usage: diff [-u] <파일1> <파일2>')
      const texts: string[] = []
      for (const f of files) {
        const path = resolvePath(f, ws.cwd)
        if (!(await exists(path)) || (await isDir(path))) return println(io, `diff: ${f}: 그런 파일이 없습니다`)
        texts.push(await readText(path))
      }
      const [a, b] = texts.map((t) => (t === '' ? [] : t.replace(/\n$/, '').split('\n'))) as [string[], string[]]
      const out = unified ? unifiedDiff(a, b) : normalDiff(a, b)
      if (!out.length) return
      if (unified) {
        println(io, color.bold(`--- ${files[0]}`))
        println(io, color.bold(`+++ ${files[1]}`))
      }
      const paint = (l: string) =>
        unified
          ? l[0] === '@'
            ? color.cyan(l)
            : l[0] === '-'
              ? color.red(l)
              : l[0] === '+'
                ? color.green(l)
                : l
          : l[0] === '<'
            ? color.red(l)
            : l[0] === '>'
              ? color.green(l)
              : l
      println(io, out.map(paint).join('\n'))
    },

    async xargs(args, io, stdin) {
      const o = options(args, 'nI', true)
      const [name = 'echo', ...base] = o.rest
      const cmd = commands[name]
      if (!cmd) return println(io, `xargs: ${name}: 명령을 찾을 수 없습니다`)
      if (name === 'xargs') throw new ToolError('xargs 안에서 xargs 는 쓸 수 없어요')
      const text = stdin ?? ''
      const replace = o.values.get('I')
      if (replace !== undefined) {
        for (const line of text.split('\n').filter((l) => l.trim()))
          await cmd(
            base.map((b) => b.split(replace).join(line.trim())),
            io,
            null,
          )
        return
      }
      const items = text.split(/\s+/).filter(Boolean)
      const per = o.values.has('n') ? Number(o.values.get('n')) : items.length || 1
      if (!(per >= 1)) throw new ToolError(`invalid number "${o.values.get('n')}" for -n option`)
      for (let i = 0; i < Math.max(items.length, 1); i += per)
        await cmd([...base, ...items.slice(i, i + per)], io, null)
    },

    async df(_, io) {
      const used = (await usage(ws.disk, LOG_MOUNT)) * SCALE
      const cap = LOG_CAPACITY * SCALE
      const row = (fsName: string, size: string, u: string, avail: string, pct: number, mount: string) => {
        const p = `${pct}%`.padStart(4)
        return `${fsName.padEnd(10)} ${size.padStart(5)} ${u.padStart(5)} ${avail.padStart(5)} ${pct >= 90 ? color.red(p) : p} ${mount}`
      }
      println(io, 'Filesystem  Size  Used Avail Use% Mounted on')
      println(io, row('/dev/sda1', '20G', '4.2G', '16G', 21, '/'))
      println(
        io,
        row(
          '/dev/sdb1',
          humanSize(cap),
          humanSize(used),
          humanSize(Math.max(0, cap - used)),
          Math.round((used / cap) * 100),
          LOG_MOUNT,
        ),
      )
    },

    async du(args, io) {
      const targets = args.filter((a) => !a.startsWith('-'))
      for (const t of targets.length ? targets : ['.']) {
        const path = resolvePath(t, ws.cwd)
        if (!(await exists(path))) {
          println(io, `du: '${t}'에 접근할 수 없습니다`)
          continue
        }
        println(io, `${humanSize((await sizeOf(path)) * SCALE).padEnd(6)}  ${t}`)
      }
    },

    async systemctl(args, io) {
      const [action, unit] = args
      const name = unit?.replace(/\.service$/, '')
      if (!action || !name) return println(io, 'usage: systemctl status|restart|start|stop <서비스>')
      if (name === POINT_APP && (await pointAppInstalled(ws.disk))) return pointApp(action, io)
      const counters = args.slice(1).map(counterUnit)
      if (counters.every((r) => r !== null) && (await eduCounterInstalled(ws.disk))) {
        for (const line of await eduCounterCtl(ws.disk, action, counters as (number | '*')[])) println(io, line)
        return ws.afterChange()
      }
      if (name === EDU_COUNTER && (await eduCounterInstalled(ws.disk)))
        return println(io, `Unit ${name}.service could not be found. 교육용 컨슈머는 번호를 붙여요: ${EDU_COUNTER}@1`)
      if (name !== SERVICE) return println(io, `Unit ${name}.service could not be found.`)
      if (action === 'restart' || action === 'start') {
        const s = await restartService(ws.disk)
        if (s.status !== 'active') {
          println(io, color.red(`Job for ${SERVICE}.service failed. See "systemctl status ${SERVICE}" for details.`))
        }
        return
      }
      if (action === 'stop') return stopService(ws.disk)
      if (action !== 'status') return println(io, `Unknown command verb ${action}.`)
      const s = await readState(ws.disk)
      const dot = s.status === 'active' ? color.green('●') : color.red('●')
      println(io, `${dot} ${SERVICE}.service - 맑은 출근길 API 서버`)
      println(
        io,
        `     Active: ${s.status === 'active' ? color.green('active (running)') : color.red(`${s.status} (Result: exit-code)`)}`,
      )
      if (s.reason) println(io, `     Reason: ${s.reason}`)
      println(io, `     Restarts: ${s.restarts}`)
    },

    async code(args, io) {
      if (ws.host) {
        println(screen, `bash: code: command not found`)
        println(
          screen,
          color.dim(`(서버 ${ws.host.name} 에는 코드 에디터가 없어요. vim ${args[0] ?? '파일'} 로 고쳐요)`),
        )
        status = 127
        return
      }
      if (!args[0]) return println(io, 'code: 열 파일을 입력하세요. 예) code src/DustGrade.java')
      const path = resolvePath(args[0], ws.cwd)
      if (await isDir(path)) return println(io, `code: ${args[0]}: 폴더예요. 파일 이름까지 써요.`)
      if (!(await exists(path))) {
        // A new name makes an empty file, like the editor's own "새 파일" box.
        const parent = path.slice(0, path.lastIndexOf('/')) || '/'
        if (!(await isDir(parent))) {
          status = 1
          return println(io, `code: ${displayPath(parent)} 폴더가 없어요. mkdir -p 로 먼저 만들어요.`)
        }
        await ws.disk.writeText(path, '')
        ws.openFile(path)
        return println(
          io,
          color.dim(
            `없던 파일이라 ${displayPath(path)} 파일을 새로 만들어 열었어요. 이름을 잘못 썼으면 rm 으로 지워요.`,
          ),
        )
      }
      ws.openFile(path)
      println(io, color.dim(`에디터에서 ${displayPath(path)} 파일을 열었습니다.`))
    },

    async git(args, io) {
      const before = ws.pushes.length
      await runGit(args, io)
      // A push starts the repository's workflows (ci/engine.ts), like GitHub Actions.
      const pushed = ws.pushes.length > before ? ws.pushes.at(-1)! : null
      const dir = pushed && (await repoRoot(ws.cwd))
      if (!pushed || !dir) return
      const runs = await onPush(ws.disk, dir, pushed.branch, pushed.oid, ciExec)
      for (const r of runs)
        println(
          io,
          (r.status === 'success' ? color.green : color.red)(
            `remote: ${/^CI\b/i.test(r.workflow) ? '' : 'CI '}${r.workflow} #${r.id} ${r.status === 'success' ? '통과' : '실패'} (gh run view ${r.id})`,
          ),
        )
      // A branch with a PR is reviewed again (pr/engine.ts).
      const pr = await onPrPush(ws.disk, dir, pushed.branch, pushed.oid)
      if (pr) println(io, reviewNote(pr))
    },

    /** gh: the GitHub CLI's `run` commands, over the runs ci/engine.ts keeps. */
    async gh(args, io) {
      const [area, sub] = args
      if (area === 'pr') return ghPr(args.slice(1), io)
      // `gh run view --log-failed` with no number means the latest run.
      const idText = args.slice(2).find((a) => /^\d+$/.test(a))
      if (area !== 'run') {
        println(
          screen,
          '사용법: gh run list · gh run view <번호> [--log | --log-failed] · gh run rerun <번호>\n       gh pr create --title <제목> [--body <본문>] · gh pr list · gh pr view [번호] [--comments] · gh pr checks [번호]\n       gh pr diff <번호> · gh pr checkout <번호> · gh pr review <번호> --approve|--request-changes|--comment -b <본문>',
        )
        status = area ? 1 : 0
        return
      }
      // Like the real gh, `run` sees only the runs of the repository you are in.
      const dir = await repoRoot(ws.cwd)
      if (!dir) {
        println(screen, 'gh: 여기는 git 저장소가 아니에요. cd 로 저장소 폴더에 들어가서 다시 쳐요.')
        status = 1
        return
      }
      const runs = (await readRuns(ws.disk)).filter((r) => r.dir === dir)
      if (!sub || sub === 'list') return println(io, runList(runs))
      const id = Number(idText ?? runs.at(-1)?.id)
      const run = runs.find((r) => r.id === id)
      if (!run) {
        println(screen, `gh: 실행 #${idText ?? ''} 이 없어요 (gh run list 로 번호를 봐요)`)
        status = 1
        return
      }
      if (sub === 'view') {
        const mode = args.includes('--log-failed') ? 'failed' : args.includes('--log') ? 'log' : 'summary'
        println(io, runView(run, mode))
        if (run.status === 'failure' && mode === 'summary' && args.includes('--exit-status')) status = 1
        return
      }
      if (sub === 'rerun') {
        const again = await rerun(ws.disk, dir, id, ciExec)
        if (!again) {
          println(screen, `gh: 실행 #${id} 의 워크플로 파일을 찾지 못했어요`)
          status = 1
          return
        }
        return println(
          io,
          `${again.status === 'success' ? '✓' : 'X'} 다시 실행: ${again.workflow} #${again.id} (시도 ${again.attempt})`,
        )
      }
      println(screen, `gh: 모르는 명령 'run ${sub}'`)
      status = 1
    },

    /** deploy: only a CD job deploys (ci/deploy.ts). */
    async deploy(args, io) {
      const { deployCommand } = await import('../ci/deploy')
      const r = await deployCommand(ws.disk, args, ws.cwd, (k) => env.get(k))
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    exit(args) {
      status = Number(args[0] ?? 0) || 0
      exited = true
    },
    logout() {
      exited = true
    },

    /** vim: a small vim on the whole terminal screen (terminal/vim.ts). */
    async vim(args) {
      const file = args.find((a) => !a.startsWith('-') && !a.startsWith('+'))
      if (!file) {
        println(screen, 'vim: 열 파일을 입력하세요. 예) vim /etc/commute-api/application.properties')
        status = 1
        return
      }
      if (!screen.attach) {
        println(screen, color.dim('vim: 이 창에서는 vim 을 열 수 없어요. 터미널 앱에서 열어요.'))
        status = 1
        return
      }
      const path = resolvePath(file, ws.cwd)
      if (await isDir(path)) {
        println(screen, `vim: "${file}" 은 폴더예요`)
        status = 1
        return
      }
      const text = (await exists(path)) ? await readText(path) : null
      const { rows, cols } = screen.size?.() ?? { rows: 24, cols: 80 }
      const vim = new Vim({
        path,
        text,
        rows,
        cols,
        save: async (next) => {
          const dir = path.slice(0, path.lastIndexOf('/')) || '/'
          if (!(await isDir(dir))) return `E212: 저장할 수 없어요: ${dir} 폴더가 없어요`
          await ws.disk.writeText(path, next)
          ws.onSave?.()
          return null
        },
      })
      const line = args.find((a) => /^\+\d+$/.test(a))
      if (line) await vim.key(`:${line.slice(1)}\r`)
      await screen.attach(vim)
    },

    /** ssh: log in to a server (net/ssh.ts); with a command, run just that there. */
    async ssh(args, io) {
      const t = parseSsh(args)
      if (!t) {
        println(screen, 'usage: ssh [-i identity_file] [-J destination] [-p port] destination [command]')
        status = 255
        return
      }
      const got = await connect(ws, t, screen)
      if ('code' in got) {
        status = got.code
        return
      }
      const there = serverWorkspace(ws, got.host)
      if (t.command.length) {
        const r = await createShell(io, there).exec(t.command.join(' '))
        status = r.code
        return
      }
      try {
        println(screen, (await there.disk.readText('/etc/motd')).trimEnd())
      } catch {
        /* no message of the day */
      }
      println(screen, color.dim(`Last login: Mon Mar  2 08:51:07 2026 from 10.20.0.10  (나올 때는 exit)`))
      session = { host: got.host.name, shell: createShell(screen, there) }
    },
    vi(args, io, stdin) {
      return commands.vim!(args, io, stdin)
    },
    async 'ssh-keygen'(args, io) {
      status = await keygen(ws, args, io)
    },
    async 'ssh-copy-id'(args, io) {
      status = await copyId(ws, args, io)
    },
    async scp(args, io) {
      status = await scp(ws, args, io)
    },
    /** tar · gzip · gunzip · zcat with real bytes (terminal/archive.ts, G-7c). */
    async tar(args, io) {
      net(io, await tar(ws, args))
    },
    async gzip(args, io) {
      net(io, await gzip(ws, args, 'gzip'))
    },
    async gunzip(args, io) {
      net(io, await gzip(ws, args, 'gunzip'))
    },
    async zcat(args, io) {
      net(io, await gzip(ws, args, 'zcat'))
    },
    /** crontab (cron/cron.ts): -l · -r · a file · `-` from a pipe; -e opens vim and installs on close. */
    async crontab(args, io, stdin) {
      if (ws.host) {
        println(
          screen,
          `crontab: 서버 ${ws.host.name} 의 cron 은 인프라팀이 관리해요. 내 작업은 PC 의 crontab 에 둬요.`,
        )
        status = 1
        return
      }
      if (args.includes('-e')) {
        if (!screen.attach) {
          println(
            screen,
            color.dim('crontab -e 는 터미널 앱에서 vim 으로 열려요. 여기서는 파일에 써서 crontab 파일 로 넣어요.'),
          )
          status = 1
          return
        }
        const tmp = `/tmp/crontab.${Math.floor(Math.random() * 900000 + 100000)}`
        await ws.disk.mkdirp(tmp)
        const path = `${tmp}/crontab`
        const before =
          (await readCrontab(ws.disk)) ??
          '# 한 줄에 작업 하나: 분 시 일 월 요일 명령\n# 예) 매일 새벽 3시: 0 3 * * * /home/intern/bin/backup.sh\n'
        await ws.disk.writeText(path, before)
        if (!(await readCrontab(ws.disk))) println(screen, 'no crontab for dev - using an empty one')
        await commands.vim!([path], io, null)
        const after = await readText(path).catch(() => before)
        if (after === before) {
          println(screen, 'crontab: no changes made to crontab')
          return
        }
        const problem = await installCrontab(ws.disk, after, path)
        if (problem) {
          println(screen, problem)
          println(screen, color.dim('고친 내용은 설치되지 않았어요. crontab -e 로 다시 열어 그 줄을 고쳐요.'))
          status = 1
          return
        }
        println(screen, 'crontab: installing new crontab')
        return
      }
      net(
        io,
        await crontabCommand(ws.disk, args, stdin, async (f) => {
          const abs = resolvePath(f, ws.cwd)
          return (await exists(abs)) && !(await isDir(abs)) ? readText(abs) : null
        }),
      )
    },
    /** Network tools (net/network.ts): ping · dig · nc · ss, and ufw (root only, so `sudo ufw`). */
    async ping(args, io) {
      net(io, await ping(ws, args))
    },
    dig(args, io) {
      net(io, dig(ws, args))
    },
    async nc(args, io) {
      net(io, await nc(ws, args))
    },
    ss(args, io) {
      net(io, ss(ws, args))
    },
    async ufw(args, io) {
      net(io, await ufw(ws, args, false))
    },
    /**
     * sudo: on a server your account may run the firewall as root (`sudo ufw`, G-4c); anything else,
     * and anything on the PC, is refused the way an account outside sudoers is.
     */
    async sudo(args, io) {
      const [name, ...rest] = args
      if (name === 'ufw') return net(io, await ufw(ws, rest, true))
      println(
        io,
        color.red(`${PLAYER.user} 은(는) sudoers 파일에 없습니다. 이 시도는 보고됩니다.`) +
          '\r\n' +
          color.dim(
            ws.host
              ? '서버에서 이 계정이 root 로 할 수 있는 건 방화벽 (sudo ufw) 뿐이에요.'
              : '인턴 계정이라 관리자 권한이 없어요. 내 서비스(systemctl · kill)는 sudo 없이 다룰 수 있어요.',
          ),
      )
      status = 1
    },
    async test(args) {
      const words = args.map((text) => ({ text, quoted: false }))
      try {
        if (!(await evalTest(words, onDisk))) status = 1
      } catch (e) {
        if (!(e instanceof ToolError)) throw e
        println(screen, `bash: [: ${e.message}`)
        status = 2
      }
    },
    async '['(args, io, stdin) {
      if (args.at(-1) === ']') return commands.test!(args.slice(0, -1), io, stdin)
      println(screen, "bash: [: ']' 가 없습니다 (빈칸을 두고 닫아요: [ -f 파일 ])")
      status = 2
    },
    ':'() {},
    /** A real wait, but never longer than a second. */
    async sleep(args, io) {
      const n = Number(/^([\d.]+)s?$/.exec(args[0] ?? '')?.[1] ?? NaN)
      if (Number.isNaN(n)) {
        println(io, 'sleep: 사용법: sleep <초>')
        status = 1
      } else await new Promise((done) => setTimeout(done, Math.min(n, 1) * 1000))
    },
    true() {
      status = 0
    },
    false() {
      status = 1
    },

    async python3(args, io, stdin) {
      // Options that change nothing here (unbuffered output, no .pyc files).
      while (args[0] === '-u' || args[0] === '-B') args = args.slice(1)
      if (!args.length)
        return println(
          io,
          '대화형 파이썬은 Python 앱의 "python3" 탭에서 써요. 여기서는 `python3 파일.py` 나 `python3 -c "print(1+1)"` 처럼 실행해요.',
        )
      if (args[0] === '-V' || args[0] === '--version')
        return pyCmd(io, ['-c', 'import sys; print("Python " + sys.version.split()[0])'], stdin, '-V')
      if (args[0] === '-c' && args[1] === undefined) return println(io, 'python3: -c 뒤에 실행할 코드를 넣으세요')
      if (args[0] === '-m') {
        const mod = args[1]
        if (!mod) return println(io, 'Argument expected for the -m option')
        if (mod === 'pip') return commands.pip!(args.slice(2), io, stdin)
        if (mod === 'pytest') return pytest(args.slice(2), io, stdin)
        return pyCmd(io, args, stdin, `-m ${mod}`)
      }
      const inline = args[0] === '-c'
      if (!inline && args[0]!.startsWith('-')) return println(io, `python3: ${args[0]} 옵션은 지원하지 않아요`)
      const script = inline ? '-c' : resolvePath(args[0], ws.cwd)
      if (!inline && (!(await exists(script)) || (await isDir(script))))
        return println(io, `python3: '${args[0]}' 파일을 열 수 없습니다: 그런 파일이 없습니다`)
      await pyRun(io, inline ? args : [script, ...args.slice(1)], stdin, script)
    },

    /** pytest (a small stand-in that prints what pytest 8 prints). */
    pytest: (args, io, stdin) => pytest(args, io, stdin),

    /** spark-submit: run a PySpark app with the small Spark (python/pysparkShim.ts), settings from --conf. */
    async 'spark-submit'(args, io, stdin) {
      const conf: Record<string, string> = {}
      while (args[0]?.startsWith('--')) {
        const [flag, value] = [args[0], args[1]]
        if (flag === '--version') {
          return println(
            io,
            `Welcome to\r\n      ____              __\r\n     / __/__  ___ _____/ /__\r\n    _\\ \\/ _ \\/ _ \`/ __/  '_/\r\n   /___/ .__/\\_,_/_/ /_/\\_\\   version ${PYSPARK_VERSION}\r\n      /_/\r\n\r\n(게임 안 연습용 Spark: 한 대의 PC 에서 파티션 · 셔플을 흉내 내요)`,
          )
        }
        if (value === undefined) return println(io, `spark-submit: ${flag} 뒤에 값이 필요해요`)
        if (flag === '--conf') {
          const at = value.indexOf('=')
          if (at < 1) return println(io, `spark-submit: --conf 는 키=값 모양이에요 (${value})`)
          conf[value.slice(0, at)] = value.slice(at + 1)
        } else if (flag === '--master') conf['spark.master'] = value
        else if (flag === '--name') conf['spark.app.name'] = value
        else if (flag === '--num-executors') conf['spark.executor.instances'] = value
        else if (flag === '--executor-cores') conf['spark.executor.cores'] = value
        else if (flag === '--executor-memory') conf['spark.executor.memory'] = value
        else if (flag === '--driver-memory') conf['spark.driver.memory'] = value
        else if (flag === '--queue') conf['spark.yarn.queue'] = value
        else if (flag !== '--deploy-mode')
          return println(
            io,
            `spark-submit: ${flag} 옵션은 지원하지 않아요 (--conf · --master · --name · --num-executors · --executor-cores · --executor-memory)`,
          )
        args = args.slice(2)
      }
      if (!args[0]) return println(io, '사용법: spark-submit [--conf 키=값] <앱.py> [인자...]')
      const script = resolvePath(args[0], ws.cwd)
      if (!(await exists(script)) || (await isDir(script)))
        return println(io, `spark-submit: '${args[0]}' 파일을 열 수 없습니다: 그런 파일이 없습니다`)
      // Settings from --conf become the session's defaults, then the app runs as __main__.
      const boot = [
        'import sys, runpy',
        'from pyspark.sql.session import RuntimeConfig',
        `RuntimeConfig.DEFAULTS.update(${JSON.stringify(conf)})`,
        `sys.argv = ${JSON.stringify([script, ...args.slice(1)])}`,
        `runpy.run_path(sys.argv[0], run_name="__main__")`,
      ].join('\n')
      // Structured Streaming reads the company Kafka: a snapshot of its topics, seen only by this run.
      const app = await readText(script)
      const extra = /\breadStream\b/.test(app) ? [await kafkaSnapshot()] : undefined
      if (!(conf['spark.master'] ?? '').startsWith('yarn')) {
        await pyRun(io, ['-c', boot], stdin, script, ws.cwd, extra)
        return
      }
      // On YARN: ask the ResourceManager for room first, then run, then tell it how the run ended.
      const y = await import('../yarn/engine')
      const s = await y.readYarn(ws.disk)
      const executorMb = y.mb(conf['spark.executor.memory'], 1024)
      const ask = {
        name: conf['spark.app.name'] ?? script.slice(script.lastIndexOf('/') + 1),
        queue: conf['spark.yarn.queue'] ?? 'default',
        executors: Number(conf['spark.executor.instances'] ?? 2) || 2,
        cores: Number(conf['spark.executor.cores'] ?? 1) || 1,
        executorMb,
        overheadMb: y.mb(conf['spark.executor.memoryOverhead'], Math.max(384, Math.floor(executorMb * 0.1))),
      }
      const started = Date.now()
      const r = y.submit(s, ask, started)
      if (!r.app) {
        println(screen, color.red(`Exception in thread "main" ${r.error}`))
        status = 1
        return
      }
      const id = r.app.id
      println(io, `INFO Client: Requesting a new application from cluster with 8 NodeManagers`)
      println(io, `INFO Client: Submitting application ${id} to ResourceManager (큐 ${ask.queue})`)
      println(io, `INFO Client: Application report for ${id} (state: ${r.app.state})`)
      if (r.app.state === 'ACCEPTED') {
        await y.saveYarn(ws.disk, s)
        println(io, `INFO Client: \t diagnostics: ${r.app.diagnostics}`)
        println(
          screen,
          color.yellow(
            `큐 ${ask.queue} 에 자리가 없어 ACCEPTED (대기) 로 멈춰 있어요: 코어 ${y.askCores(ask)}개를 원하는데 큐는 ${y.usedCores(s, ask.queue)} / ${y.queueCores(s.queues.find((q) => q.name === ask.queue)!)} 사용 중. 한참 기다리다 spark-submit 을 멈췄어요 (yarn application -list · yarn queue -status ${ask.queue} 로 봐요).`,
          ),
        )
        status = 1
        return
      }
      await y.saveYarn(ws.disk, s)
      const result = await pyRun(io, ['-c', boot], stdin, script, ws.cwd, extra)
      const after = await y.readYarn(ws.disk)
      const { readSparkApps } = await import('../spark/history')
      const ran = (await readSparkApps(ws.disk)).find((a) => a.time * 1000 >= started - 1000)
      const mine = after.apps.find((a) => a.id === id)
      if (mine && ran) mine.name = ran.name
      const ok = result.exitCode === 0
      const killed = /Container killed by YARN[^\n]*/.exec(result.stderr)?.[0]
      const lost = killed ? `ERROR cluster.YarnScheduler: Lost executor 2 on node-03.dativus.internal: ${killed}\n` : ''
      const logs = [
        `Container: container_${after.clusterTs}_${id.slice(-4)}_01_000001 on node-01.dativus.internal:8041`,
        'LogAggregationType: AGGREGATED',
        '=======================================================================',
        'LogType:stdout',
        result.stdout.trimEnd(),
        'End of LogType:stdout',
        '',
        'LogType:stderr',
        `${lost}${result.stderr.trimEnd()}`,
        'End of LogType:stderr',
      ].join('\n')
      const diag = ok ? '' : `User application exited with status 1${killed ? `. ${killed}` : ''}`
      y.finish(after, id, ok, diag, logs)
      await y.saveYarn(ws.disk, after)
      println(io, `INFO Client: Application report for ${id} (state: ${ok ? 'FINISHED' : 'FAILED'})`)
      if (!ok) status = 1
    },

    /** yarn: the cluster's resource manager (yarn/engine.ts), the same state the Spark UI app's YARN view shows. */
    async yarn(args, io) {
      const { yarnCli } = await import('../yarn/engine')
      const r = await yarnCli(ws.disk, args)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** airflow: the small Airflow's command line (python/airflowShim.ts), the same `main` the Airflow app calls. */
    async airflow(args, io, stdin) {
      const boot = ['import sys', 'from airflow.cli import main', `sys.exit(main(${JSON.stringify(args)}))`].join('\n')
      await pyRun(io, ['-c', boot], stdin, `${HOME}/airflow`)
    },

    /** docker: the small Docker (docker/engine.ts), the same engine the Docker app calls. */
    async docker(args, io) {
      const r = await docker(ws.disk, args, ws.cwd)
      if (r.out) println(io, r.out)
      if (r.code) status = r.code
    },

    /** kubectl: the small Kubernetes (k8s/engine.ts), the same engine the Kubernetes app calls. */
    async kubectl(args, io) {
      const r = await kubectl(ws.disk, args, ws.cwd)
      if (r.out) println(io, r.out)
      if (r.code) status = r.code
    },

    /** spc: a control chart over one CSV column (spc/engine.ts), the same engine the 공정 관리도 app calls. */
    async spc(args, io) {
      const r = await spc(ws.disk, args, ws.cwd)
      if (r.out) println(io, r.out)
      if (r.code) status = r.code
    },

    /** hdfs: the small HDFS (hdfs/engine.ts), the same engine the HDFS app calls. Errors go to the screen. */
    async hdfs(args, io, stdin) {
      const r = await hdfs(ws.disk, args, ws.cwd, Date.now(), stdin)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** promtool query …: PromQL on the company Prometheus (metrics/cli.ts), the same engine as the 탐색 tab. */
    async promtool(args, io) {
      const r = await promtool(ws.disk, args, Date.now(), ws.cwd)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** logcli: the company log search (loki/engine.ts), the same engine as the 문서 작업실 로그 tab. */
    async logcli(args, io) {
      const { logcli } = await import('../loki/engine')
      const r = await logcli(ws.disk, args)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** parquet: parquet-cli's meta · schema · head on the practice Spark's files (parquet/inspect.ts). */
    async parquet(args, io) {
      const { parquetCli } = await import('../parquet/inspect')
      const r = await parquetCli(ws.disk, args, ws.cwd)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** amtool: Alertmanager's tool (metrics/alertmanager.ts): check-config, config routes test. */
    async amtool(args, io) {
      const r = await amtool(ws.disk, args, ws.cwd)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** hadoop fs …: the older name for hdfs dfs …. */
    async hadoop(args, io, stdin) {
      const r = await hdfs(ws.disk, args[0] === 'fs' ? ['dfs', ...args.slice(1)] : args, ws.cwd, Date.now(), stdin)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** aws: the small cloud account (objstore/engine.ts), the same engine the cloud console app calls. */
    async aws(args, io, stdin) {
      const r = await aws(ws.disk, args, ws.cwd, Date.now(), stdin)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** curl: HTTP requests to the PC's servers (http/curl.ts), the same engine the API client app calls. */
    async curl(args, io, stdin) {
      await ensureToken(ws.disk)
      const r = await curl(ws.disk, args, ws.cwd, toScreen.has(io), stdin, Date.now(), ws.db)
      noteHttp(ws, r.exchanges)
      if (r.out) io.write(r.out.replace(/\r?\n/g, '\r\n') + (toScreen.has(io) && !r.out.endsWith('\n') ? '\r\n' : ''))
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** gw: the groupware from the terminal (groupware/groupware.ts), the same state as the app. */
    async gw(args, io, stdin) {
      const r = await gwCommand(ws.disk, args, stdin)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** ticket: the team's issue tracker from the terminal (tickets/tracker.ts), the same board as the app. */
    async ticket(args, io) {
      const r = await ticketCommand(ws.disk, args)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** vpn: the company network, like the groupware app's VPN tab. */
    async vpn(args, io, stdin) {
      const r = await vpnCommand(ws.disk, args, stdin)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** jq: filter JSON from a pipe or files (http/jq.ts). */
    async jq(args, io, stdin) {
      const texts = new Map<string, string | null>()
      for (const a of args.filter((x) => !x.startsWith('-')).slice(1)) {
        const path = resolvePath(a, ws.cwd)
        texts.set(a, (await exists(path)) && !(await isDir(path)) ? await readText(path) : null)
      }
      const r = jq(args, stdin, (name) => texts.get(name) ?? null)
      if (r.out) println(io, r.out)
      if (r.err) println(screen, r.err)
      status = r.code
    },

    /** doccheck: the team lead's review of a document made from a company template (docs/check.ts). */
    async doccheck(args, io) {
      if (args[0] === '--templates' || args[0] === '-t') {
        await installTemplates(ws.disk)
        for (const t of docTemplates)
          println(io, `${displayPath(templatePath(t.file)).padEnd(24)} ${t.title}: ${t.when}`)
        for (const t of diagramTemplates)
          println(io, `${displayPath(templatePath(t.file)).padEnd(24)} ${t.title}: ${t.when}`)
        println(
          io,
          `${displayPath(templatePath('dashboard.json')).padEnd(24)} 대시보드: 패널 (SQL + 차트 종류) 모음, dash check 로 검사`,
        )
        return println(io, color.dim('새 문서: cp ~/templates/plan.md <폴더>/plan.md 하고 채워요'))
      }
      if (!args.length || args[0]!.startsWith('-'))
        return println(io, '사용법: doccheck <문서.md>... (doccheck --templates: 템플릿 목록)')
      for (const f of args) {
        const path = resolvePath(f, ws.cwd)
        if (!(await exists(path)) || (await isDir(path))) {
          println(io, `doccheck: ${f}: 그런 파일이 없습니다`)
          continue
        }
        const review = checkDoc(await readText(path))
        for (const line of reviewLines(f, review)) println(io, review.ok ? color.green(line) : line)
      }
    },

    /** mmdc: mermaid-cli. Parses a .mmd file (errors as mermaid prints them) and writes the picture (docs/mermaid.ts). */
    async mmdc(args, io) {
      let input: string | undefined
      let output: string | undefined
      for (let i = 0; i < args.length; i++) {
        const a = args[i]!
        if (a === '-i' || a === '--input') input = args[++i]
        else if (a === '-o' || a === '--output') output = args[++i]
        else if (a === '-V' || a === '--version')
          return println(io, '11.4.2 (게임 안 연습용 mermaid-cli: flowchart · sequenceDiagram)')
        else if (a === '-h' || a === '--help')
          return println(
            io,
            '사용법: mmdc -i <입력.mmd> -o <출력.svg>\n  -i, --input   Mermaid 파일\n  -o, --output  그림 파일 (.svg)',
          )
        else if (['-t', '--theme', '-b', '--backgroundColor', '-w', '--width'].includes(a)) i++
        else return println(io, `mmdc: 알 수 없는 옵션 '${a}' (-i 입력 -o 출력)`)
      }
      if (!input) return println(io, '사용법: mmdc -i <입력.mmd> -o <출력.svg>')
      const src = resolvePath(input, ws.cwd)
      if (!(await exists(src)) || (await isDir(src))) return println(io, `Error: Input file "${input}" doesn't exist`)
      const out = output ?? `${input.replace(/\.mmd$/, '')}.svg`
      if (!/\.svg$/.test(out)) return println(io, `mmdc: 이 PC 에서는 .svg 로만 저장해요 (${out})`)
      const r = renderMermaid(await readText(src))
      if ('error' in r) {
        status = 1
        return println(io, color.red(`Error: ${r.error.message}`))
      }
      const dest = resolvePath(out, ws.cwd)
      await ws.disk.writeText(dest, r.svg)
      const what =
        r.diagram.type === 'flowchart'
          ? `상자 ${r.diagram.nodes.length}개 · 화살표 ${r.diagram.edges.length}개`
          : `참가자 ${r.diagram.participants.length}명 · 메시지 ${r.diagram.items.filter((x) => x.t === 'msg').length}개`
      println(io, `Generating single mermaid chart\n 저장: ${out} (${what})`)
    },

    /** pip: the company PC has no internet, so it lists what is there and refuses installs. */
    async pip(args, io) {
      const [sub, ...rest] = args
      const ver =
        'import sys; print("pip 24.3.1 from /usr/lib/python3/site-packages/pip (python " + ".".join(map(str, sys.version_info[:2])) + ")")'
      const list = `import importlib.metadata as m
rows = sorted({(d.metadata["Name"], d.version) for d in m.distributions()} | {("pytest", "${PYTEST_VERSION}")}, key=lambda r: r[0].lower())
FREEZE = ${sub === 'freeze' ? 'True' : 'False'}
if FREEZE:
    print("\\n".join("%s==%s" % r for r in rows))
else:
    w = max(len(r[0]) for r in rows)
    print("Package".ljust(w) + " Version")
    print("-" * w + " " + "-" * 10)
    for n, v in rows: print(n.ljust(w) + " " + v)`
      if (!sub || sub === 'help' || sub === '-h' || sub === '--help')
        return println(
          io,
          'Usage: pip <command> [options]\r\n\r\nCommands:\r\n  install   Install packages.\r\n  list      List installed packages.\r\n  freeze    Output installed packages in requirements format.\r\n  show      Show information about installed packages.',
        )
      if (sub === '--version' || sub === '-V') return pyCmd(io, ['-c', ver], '', 'pip')
      if (sub === 'list' || sub === 'freeze') return pyCmd(io, ['-c', list], '', 'pip')
      if (sub === 'show') {
        const name = rest.find((a) => !a.startsWith('-'))
        if (!name) return println(io, 'ERROR: Please provide a package name or names.')
        const show = `import importlib.metadata as m
name = ${JSON.stringify(name)}
if name.lower() == "pytest":
    print("Name: pytest\\nVersion: ${PYTEST_VERSION}\\nSummary: pytest: simple powerful testing with Python\\nLocation: /usr/lib/python3/site-packages")
else:
    try:
        d = m.distribution(name)
        print("Name: " + d.metadata["Name"] + "\\nVersion: " + d.version + "\\nSummary: " + (d.metadata["Summary"] or "") + "\\nRequires: " + ", ".join(d.requires or []))
    except m.PackageNotFoundError:
        print("WARNING: Package(s) not found: " + name)`
        return pyCmd(io, ['-c', show], '', 'pip')
      }
      if (sub === 'install') {
        const pkgs = rest.filter((a) => !a.startsWith('-'))
        if (!pkgs.length)
          return println(io, 'ERROR: You must give at least one requirement to install (see "pip help install")')
        const want = pkgs[0] === '-r' ? 'requirements' : pkgs[0]!
        println(
          screen,
          color.red(
            `ERROR: Could not find a version that satisfies the requirement ${want} (from versions: none)\r\nERROR: No matching distribution found for ${want}`,
          ),
        )
        return println(
          screen,
          color.dim(
            '사내 PC 는 외부 패키지 저장소가 막혀 있어요. 표준 라이브러리와 설치된 것(pip list)으로 해결해 보세요.',
          ),
        )
      }
      if (sub === 'uninstall') return println(io, color.red('ERROR: 사내 PC 의 패키지는 관리자만 지울 수 있어요.'))
      return println(io, `ERROR: unknown command "${sub}"`)
    },
  }
  commands.python = commands.python3
  const env = new Map<string, string>([
    ['HOME', HOME],
    ['USER', 'intern'],
    ['SHELL', '/bin/bash'],
    ['PATH', '/usr/local/bin:/usr/bin:/bin'],
    ['HOSTNAME', 'dativus-dev'],
    ['LANG', 'ko_KR.UTF-8'],
  ])
  for (const [name, cmd] of Object.entries(linuxCommands({ ws, env, input, names: () => Object.keys(commands) })))
    commands[name] ??= cmd
  commands.pip3 = commands.pip!

  /** redis-cli with a command on the line (no interactive mode: that is the Redis console app). */
  /** mongosh with --eval (no interactive mode: that is the Mongo shell app). */
  commands.mongosh = async (args, io) => {
    let db = 'test'
    let code: string | null = null
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '--eval') {
        code = args[++i] ?? null
        if (code === null) return println(io, 'MongoshInvalidInputError: --eval 뒤에 실행할 코드를 넣으세요')
      } else if (a === '--version') {
        const { MONGOSH_VERSION } = await import('../mongo/engine')
        return println(io, MONGOSH_VERSION)
      } else if (a === '--quiet' || a === '--norc') continue
      else if (a.startsWith('-')) return println(io, `mongosh: ${a} 옵션은 지원하지 않아요`)
      else {
        const m = /^(?:mongodb:\/\/(?:localhost|127\.0\.0\.1)(?::27017)?\/?)?([\w-]*)$/.exec(a)
        if (!m) return println(io, `MongoNetworkError: connect ECONNREFUSED ${a}`)
        if (m[1]) db = m[1]
      }
    }
    if (code === null)
      return println(
        io,
        '대화형 모드는 지원하지 않아요. `mongosh --eval "db.users.find()"` 처럼 쓰거나, 바탕화면의 Mongo 셸을 여세요.',
      )
    // The query engine loads the first time it is used (it is not part of the first screen).
    const [{ newMongoSession }, { runMongoLine }] = await Promise.all([
      import('../mongo/engine'),
      import('../mongo/shell'),
    ])
    for (const l of await runMongoLine(ws.disk, code, newMongoSession(db))) println(io, l)
  }

  commands['redis-cli'] = async (args, io) => {
    let host = '127.0.0.1'
    let port = '6379'
    let raw = !toScreen.has(io) // like the real one: plain output when piped
    let scan = false
    let pattern = '*'
    let i = 0
    for (; i < args.length; i++) {
      const a = args[i]!
      if (a === '-h' || a === '-p' || a === '-n' || a === '--pattern') {
        const v = args[++i]
        if (v === undefined) return println(io, `redis-cli: ${a} 뒤에 값을 넣으세요`)
        if (a === '-h') host = v
        else if (a === '-p') port = v
        else if (a === '--pattern') pattern = v
        else if (v !== '0') return println(io, '(error) ERR DB index is out of range')
      } else if (a === '--raw') raw = true
      else if (a === '--no-raw') raw = false
      else if (a === '--scan') scan = true
      else if (a.startsWith('-')) return println(io, `redis-cli: ${a} 옵션은 지원하지 않아요`)
      else break
    }
    if (!['127.0.0.1', 'localhost'].includes(host) || port !== '6379')
      return println(io, `Could not connect to Redis at ${host}:${port}: Connection refused`)
    const argv = args.slice(i)
    if (scan) {
      const re = globToRegExp(pattern)
      const keys = await withRedis(ws.disk, (r) => r.keys().filter((k) => re.test(k)))
      return keys.forEach((k) => println(io, k))
    }
    if (!argv.length)
      return println(
        io,
        '대화형 모드는 지원하지 않아요. `redis-cli GET 키` 처럼 명령을 붙여 쓰거나, 바탕화면의 Redis 콘솔을 여세요.',
      )
    const lines = await withRedis(ws.disk, (r) => {
      const reply = r.run(argv, newSession())
      const hint = reply.t === 'error' && reply.v.startsWith('ERR unknown command') ? unsupportedHint(argv[0]!) : null
      return [...formatReply(reply, raw), ...(hint ? [color.dim(hint)] : [])]
    })
    for (const l of lines) println(io, l)
  }

  /** Kafka's bin/ tools against the company cluster (the producer reads piped lines; its prompt is in the Kafka app). */
  for (const tool of KAFKA_TOOLS) {
    const run: Command = async (args, io, stdin) => {
      const result = await runKafkaTool(ws.disk, tool, args, stdin)
      for (const l of result.lines) println(io, l)
      // Like the real consumer's stderr: shown, but not saved by `> 파일` or passed down a pipe.
      for (const l of result.err ?? []) println(screen, l)
      if (result.producer)
        println(
          io,
          '대화형 입력(>)은 터미널에서 지원하지 않아요. `echo "1:hello" | kafka-console-producer.sh ...` 처럼 파이프로 넘기거나, 바탕화면 Kafka 앱의 명령어 탭에서 써 보세요.',
        )
      ws.onCommand?.([tool, ...args].join(' '), 'kafka')
    }
    commands[tool] = run
    commands[`${tool}.sh`] = run
  }

  /** duckdb with -c or piped SQL; each run is a fresh in-memory database (no interactive mode: that is the 분석 SQL app). */
  commands.duckdb = async (args, io, stdin) => {
    let mode: string | null = null
    let header = true
    let sql: string | null = null
    let dbFile: string | null = null
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '-c') {
        sql = args[++i] ?? null
        if (sql === null) return println(io, 'Error: missing argument to -c')
      } else if (a === '-version' || a === '--version') {
        const { duckBackend } = await import('../duck/backend')
        return println(io, (await duckBackend()).version)
      } else if (/^-(csv|json|markdown|line|list|box|duckbox)$/.test(a)) mode = a.slice(1)
      else if (a === '-noheader') header = false
      else if (a === '-header') header = true
      else if (a.startsWith('-'))
        return println(io, `duckdb: ${a} 옵션은 지원하지 않아요 (-c, -csv, -noheader, -json, -markdown, -line, -box)`)
      else dbFile = a
    }
    if (dbFile && dbFile !== ':memory:')
      println(screen, color.dim(`(데이터베이스 파일은 지원하지 않아요: ${dbFile} 대신 메모리에서 실행해요)`))
    sql ??= stdin && stdin.trim() ? stdin : null
    if (sql === null)
      return println(
        io,
        '대화형 모드는 지원하지 않아요. `duckdb -c "SELECT …"` 처럼 쓰거나, 바탕화면의 분석 SQL 을 여세요.',
      )
    const [{ DuckSession }, { duckLoaded }] = await Promise.all([import('../duck/session'), import('../duck/backend')])
    if (!duckLoaded()) println(screen, color.dim('DuckDB 불러오는 중… (처음 한 번만 조금 걸려요)'))
    const s = await DuckSession.open(ws.disk, ws.cwd, true)
    if (mode) s.mode = mode as typeof s.mode
    s.header = header
    try {
      for (const l of await s.run(sql)) println(io, l)
    } finally {
      await s.close()
    }
    ws.onCommand?.(sql, 'duck')
    await ws.afterChange()
  }

  /**
   * psql on the company database (sql/psql.ts): `-c` · `-f` · piped SQL run and return; with none of
   * them, a session at the `postgres=#` prompt until `\\q`. Only on this PC (servers have no client).
   */
  commands.psql = async (args, io, stdin) => {
    const { Psql, PSQL_DB } = await import('../sql/psql')
    const serverVersion = async () =>
      (await ws.db.query<{ server_version: string }>('SHOW server_version'))[0]?.server_version ?? '16'
    const fail = (text: string, code = 2) => {
      println(screen, text)
      status = code
    }
    if (ws.host)
      return fail(
        `bash: psql: command not found\r\n${color.dim('(서버에는 DB 클라이언트가 없어요. exit 로 내 PC 에 돌아와서 psql)')}`,
        127,
      )
    const jobs: { c?: string; f?: string }[] = []
    let host = 'localhost'
    let db: string | null = null
    const format = { expanded: false, tuplesOnly: false, unaligned: false, quiet: false, separator: '|' }
    const value = (i: number, a: string) => {
      const v = args[i]
      if (v === undefined) fail(`psql: error: option requires an argument -- '${a.replace(/^-+/, '')}'`, 1)
      return v
    }
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      const long = /^--(\w[\w-]*)=(.*)$/.exec(a)
      const [flag, inline] = long ? [`--${long[1]}`, long[2]] : [a, undefined]
      const take = () => inline ?? value(++i, flag)
      if (flag === '-V' || flag === '--version') return println(io, `psql (PostgreSQL) ${await serverVersion()}`)
      if (flag === '-c' || flag === '--command') {
        const v = take()
        if (v === undefined) return
        jobs.push({ c: v })
      } else if (flag === '-f' || flag === '--file') {
        const v = take()
        if (v === undefined) return
        jobs.push({ f: v })
      } else if (flag === '-h' || flag === '--host') {
        const v = take()
        if (v === undefined) return
        host = v
      } else if (flag === '-d' || flag === '--dbname') {
        const v = take()
        if (v === undefined) return
        db = v
      } else if (['-U', '--username', '-p', '--port'].includes(flag)) {
        if (take() === undefined) return
      } else if (flag === '-F' || flag === '--field-separator') {
        const v = take()
        if (v === undefined) return
        format.separator = v
      } else if (/^-F./.test(flag)) format.separator = flag.slice(2)
      else if (/^-[AtxqX]+$/.test(flag)) {
        if (flag.includes('A')) format.unaligned = true
        if (flag.includes('t')) format.tuplesOnly = true
        if (flag.includes('x')) format.expanded = true
        if (flag.includes('q')) format.quiet = true
      } else if (['--no-align', '--tuples-only', '--expanded', '--quiet', '--no-psqlrc'].includes(flag)) {
        if (flag === '--no-align') format.unaligned = true
        if (flag === '--tuples-only') format.tuplesOnly = true
        if (flag === '--expanded') format.expanded = true
      } else if (a.startsWith('-'))
        return fail(`psql: error: 지원하지 않는 옵션이에요: ${a} (psql --help 대신 \\? 를 보세요)`, 1)
      else if (db === null) db = a
    }
    if (!['localhost', '127.0.0.1', 'db-01', 'db-01.dativus.internal', '10.20.3.31'].includes(host))
      return fail(`psql: error: could not translate host name "${host}" to address: Name or service not known`)
    if (db !== null && db !== PSQL_DB)
      return fail(
        `psql: error: connection to server at "${host}", port 5432 failed: FATAL:  database "${db}" does not exist\r\n${color.dim(`(회사 DB 이름은 ${PSQL_DB} 예요)`)}`,
      )
    if (ws.dbLocked?.())
      return fail(
        `psql: error: connection to server at "${host}", port 5432 failed: FATAL:  permission denied for database "${PSQL_DB}"\r\n${color.dim('(DB 권한이 아직 없어요. 그룹웨어 권한 신청에서 받아요)')}`,
      )
    const psql = new Psql(
      ws,
      (l) => println(io, l),
      (l) => println(screen, color.red(l)),
    )
    Object.assign(psql.format, format)
    if (jobs.length || (stdin && stdin.trim())) {
      for (const j of jobs) {
        if (j.c !== undefined) {
          // -c runs one string: a backslash command, or SQL (the last part need not end with ;).
          if (j.c.trim().startsWith('\\')) await psql.meta(j.c)
          else await psql.script(j.c)
        } else if (j.f !== undefined) {
          const path = resolvePath(j.f, ws.cwd)
          if (!(await exists(path)) || (await isDir(path)))
            return fail(`psql: error: ${j.f}: No such file or directory`, 1)
          await psql.script(await readText(path))
        }
      }
      if (!jobs.length) await psql.script(stdin!)
      if (psql.failed && jobs.some((j) => j.c !== undefined)) status = 1
      return
    }
    if (!toScreen.has(io)) return
    println(screen, `psql (${await serverVersion()})`)
    println(screen, 'Type "help" for help.')
    println(screen, '')
    session = {
      host: 'psql',
      shell: {
        interact: (line) => psql.line(line),
        prompt: async () => psql.prompt(),
        complete: async () => ({ insert: '', options: [] }),
        where: () => ws.host?.name ?? null,
        tag: () => 'psql',
      },
      bye: null,
    }
  }

  /** dbt on the company database (dbt/cli.ts): run · test · build · ls · compile · docs generate. */
  commands.dbt = async (args, io) => {
    if (ws.host)
      return println(
        io,
        `bash: dbt: command not found\r\n${color.dim('(dbt 는 내 PC 에 깔려 있어요. exit 로 돌아와서 dbt)')}`,
      )
    const { runDbt } = await import('../dbt/cli')
    const r = await runDbt(ws.disk, ws.db, ws.cwd, args)
    for (const l of r.lines) println(io, l)
    if (r.code) status = r.code
  }

  /** terraform on the cloud account (terraform/cli.ts). `apply` waits for a yes at a prompt of its own. */
  commands.terraform = async (args, io) => {
    if (ws.host)
      return println(
        io,
        `bash: terraform: command not found\r\n${color.dim('(terraform 은 내 PC 에 깔려 있어요. exit 로 돌아와서 terraform)')}`,
      )
    const { runTerraform } = await import('../terraform/cli')
    const show = (lines: string[]) => {
      for (const l of lines) {
        const paint = /^\s*(\+|-|~|-\/\+) /.exec(l)?.[1]
        println(io, paint === '+' ? color.green(l) : paint === '~' ? color.yellow(l) : paint ? color.red(l) : l)
      }
    }
    const r = await runTerraform(ws.disk, ws.cwd, args)
    show(r.lines)
    if (r.code) status = r.code
    if (!r.confirm) return
    if (!toScreen.has(io))
      return println(io, '(물어볼 곳이 없어요. -auto-approve 를 붙이거나 plan -out 으로 저장한 파일을 apply)')
    const { confirm } = r
    openRepl('terraform', {
      line: async (answer) => {
        const done = await confirm(answer)
        show(done.lines)
        status = done.code
        return true
      },
      prompt: () => '  Enter a value: ',
    })
  }

  /** A Hive / Trino session at a prompt (hive/cli.ts), like psql's: lines go to it until it quits. */
  function openRepl(tag: string, repl: { line(t: string): Promise<boolean>; prompt(): string }) {
    session = {
      host: tag,
      shell: {
        interact: (line) => repl.line(line),
        prompt: async () => repl.prompt(),
        complete: async () => ({ insert: '', options: [] }),
        where: () => ws.host?.name ?? null,
        tag: () => tag,
      },
      bye: null,
    }
  }

  /** Where the data clients run: this PC only (servers have no Hadoop client). */
  const noClientHere = (name: string) => {
    if (!ws.host) return false
    println(screen, `bash: ${name}: command not found`)
    status = 127
    return true
  }

  /**
   * beeline: Hive's shell on the game's HDFS (hive/engine.ts). `-u jdbc:hive2://hive:10000` with
   * `-e "SQL"` or `-f file` runs and returns; with neither, a session at the `0: jdbc:hive2://…>` prompt.
   */
  commands.beeline = async (args, io, stdin) => {
    if (noClientHere('beeline')) return
    const [{ HiveRepl, BEELINE_BANNER, BEELINE_VERSION }, { HIVE_URL }] = await Promise.all([
      import('../hive/cli'),
      import('../hive/engine'),
    ])
    let url: string | null = null
    const jobs: { e?: string; f?: string }[] = []
    let format: 'table' | 'csv2' | 'tsv2' = 'table'
    let header = true
    let silent = false
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      const eq = /^--(\w+)=(.*)$/.exec(a)
      if (a === '-u') url = args[++i] ?? null
      else if (a === '-e') jobs.push({ e: args[++i] ?? '' })
      else if (a === '-f') jobs.push({ f: args[++i] ?? '' })
      else if (a === '-n' || a === '-p') {
        if (a === '-p')
          println(screen, color.dim('(비밀번호를 명령줄에 쓰면 셸 기록에 남아요. 연습 Hive 는 비밀번호가 없어요)'))
        i++
      } else if (a === '--version') return println(io, BEELINE_VERSION)
      else if (eq && eq[1] === 'outputformat') {
        if (!['table', 'csv2', 'tsv2'].includes(eq[2]!)) {
          status = 1
          return println(screen, `beeline: 출력 모양은 table · csv2 · tsv2 만 돼요: ${eq[2]}`)
        }
        format = eq[2] as typeof format
      } else if (eq && eq[1] === 'showHeader') header = eq[2] !== 'false'
      else if (eq && eq[1] === 'silent') silent = eq[2] === 'true'
      else {
        status = 1
        return println(
          screen,
          `beeline: 모르는 옵션이에요: ${a} (-u · -e · -f · --outputformat · --showHeader · --silent)`,
        )
      }
    }
    if (url !== null && !/^jdbc:hive2:\/\/(hive|localhost|127\.0\.0\.1):10000(\/\w*)?$/.test(url)) {
      status = 2
      return println(
        screen,
        `Error: Could not open client transport with JDBC Uri: ${url}: java.net.UnknownHostException (state=08S01,code=0)\r\n${color.dim(`(회사 Hive 주소는 ${HIVE_URL} 예요)`)}`,
      )
    }
    const repl = new HiveRepl({
      engine: 'hive',
      disk: ws.disk,
      out: (l) => println(io, l),
      err: (l) => println(screen, silent ? l : color.dim(l)),
      beelineFormat: format,
      header,
      silent,
      connected: url !== null,
    })
    const piped = !jobs.length && stdin && stdin.trim() ? stdin : null
    if (jobs.length || piped) {
      if (url === null) {
        status = 1
        return println(
          screen,
          'No current connection\r\n' + color.dim(`(beeline -u ${HIVE_URL} -e "…" 처럼 -u 로 붙어요)`),
        )
      }
      if (!silent) for (const l of BEELINE_BANNER) println(screen, color.dim(l))
      for (const j of jobs) {
        if (j.f !== undefined) {
          const path = resolvePath(j.f, ws.cwd)
          if (!(await exists(path)) || (await isDir(path))) {
            status = 2
            return println(screen, `${j.f} (No such file or directory)`)
          }
          await repl.script(await readText(path))
        } else await repl.script(j.e!)
      }
      if (piped) await repl.script(piped)
      if (!silent) println(screen, color.dim(`Closing: 0: ${url}`))
      if (repl.failed) status = 2
      return
    }
    if (!toScreen.has(io)) return
    if (url !== null) for (const l of BEELINE_BANNER) println(screen, l)
    println(screen, BEELINE_VERSION)
    if (url === null) println(screen, color.dim(`(!connect ${HIVE_URL} 로 붙고, !quit 로 나가요)`))
    else println(screen, color.dim('(SQL 은 ; 로 끝내고, !quit 로 나가요)'))
    openRepl('beeline', repl)
  }

  /** trino: the Trino CLI on the same tables (catalog hive). `--execute` prints quoted CSV, like the real one. */
  commands.trino = async (args, io, stdin) => {
    if (noClientHere('trino')) return
    const { HiveRepl, TRINO_VERSION_LINE } = await import('../hive/cli')
    let server = 'localhost:8080'
    let catalog: string | null = null
    let schema: string | null = null
    const jobs: { e?: string; f?: string }[] = []
    let format: string | null = null
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      const eq = /^(--[\w-]+)=(.*)$/.exec(a)
      const [flag, inline] = eq ? [eq[1]!, eq[2]] : [a, undefined]
      const take = () => inline ?? args[++i] ?? ''
      if (flag === '--server') server = take().replace(/^https?:\/\//, '')
      else if (flag === '--catalog') catalog = take()
      else if (flag === '--schema') schema = take()
      else if (flag === '--execute') jobs.push({ e: take() })
      else if (flag === '-f' || flag === '--file') jobs.push({ f: take() })
      else if (flag === '--output-format') format = take().toUpperCase()
      else if (flag === '--user') take()
      else if (flag === '--version') return println(io, TRINO_VERSION_LINE)
      else {
        status = 1
        return println(
          screen,
          `trino: 모르는 옵션이에요: ${a} (--server · --catalog · --schema · --execute · -f · --output-format)`,
        )
      }
    }
    if (!/^(localhost|trino|127\.0\.0\.1):8080$/.test(server)) {
      status = 1
      return println(
        screen,
        `Error running command: java.net.UnknownHostException: ${server.split(':')[0]}\r\n${color.dim('(회사 Trino 는 trino:8080 이에요)')}`,
      )
    }
    if (catalog !== null && catalog !== 'hive' && catalog !== 'iceberg') {
      status = 1
      return println(
        screen,
        `Query failed: Catalog '${catalog}' does not exist\r\n${color.dim('(카탈로그는 hive · iceberg 둘이에요)')}`,
      )
    }
    const FORMATS = ['ALIGNED', 'CSV', 'CSV_HEADER', 'CSV_UNQUOTED', 'TSV', 'TSV_HEADER']
    if (format && !FORMATS.includes(format)) {
      status = 1
      return println(screen, `trino: --output-format 은 ${FORMATS.join(' · ')} 중 하나예요`)
    }
    const piped = !jobs.length && stdin && stdin.trim() ? stdin : null
    const interactive = !jobs.length && !piped
    const repl = new HiveRepl({
      engine: 'trino',
      disk: ws.disk,
      out: (l) => println(io, l),
      err: (l) => println(screen, color.dim(l)),
      interactive,
      schema: catalog && schema ? schema : null,
      catalog,
      ...(format ? { trinoFormat: format as 'CSV' } : {}),
    })
    if (!interactive) {
      for (const j of jobs) {
        if (j.f !== undefined) {
          const path = resolvePath(j.f, ws.cwd)
          if (!(await exists(path)) || (await isDir(path))) {
            status = 1
            return println(screen, `Error: ${j.f} (No such file or directory)`)
          }
          await repl.script(await readText(path))
        } else await repl.script(j.e!)
      }
      if (piped) await repl.script(piped)
      if (repl.failed) status = 1
      return
    }
    if (!toScreen.has(io)) return
    println(screen, color.dim('(SQL 은 ; 로 끝내고, quit 로 나가요)'))
    openRepl('trino', repl)
  }

  /** dash: a dashboard file's panels run in DuckDB, checked (check) or printed as text (show). docs/dashboard.ts */
  commands.dash = async (args, io) => {
    const [sub, file] = args
    if (!sub || !['check', 'show'].includes(sub) || !file)
      return println(io, '사용법: dash check <대시보드.json> (검사) · dash show <대시보드.json> (값 보기)')
    const path = resolvePath(file, ws.cwd)
    if (!(await exists(path)) || (await isDir(path))) return println(io, `dash: ${file}: 그런 파일이 없습니다`)
    const [{ runDashboard, dashboardOk }, { panelText }, { duckLoaded }] = await Promise.all([
      import('../docs/dashRun'),
      import('../docs/dashboard'),
      import('../duck/backend'),
    ])
    if (!duckLoaded()) println(screen, color.dim('DuckDB 불러오는 중… (처음 한 번만 조금 걸려요)'))
    const r = await runDashboard(ws.disk, path)
    if (r.error) {
      status = 1
      return println(io, color.red(`${file}: ${r.error}`))
    }
    if (sub === 'show') println(io, `${r.dashboard!.title} (패널 ${r.panels.length}개)`)
    for (const p of r.panels) {
      if (p.error) println(io, color.red(`■ ${p.panel.title}: 쿼리 오류: ${p.error}`))
      else if (p.problem) println(io, `■ ${p.panel.title} (${p.panel.type}): ${p.problem}`)
      else if (sub === 'show') for (const l of panelText(p.panel, p.result!)) println(io, l)
    }
    if (sub === 'check') {
      if (dashboardOk(r)) println(io, color.green(`검사 통과: 패널 ${r.panels.length}개 (${file})`))
      else {
        status = 1
        println(io, `고칠 패널 ${r.panels.filter((p) => p.error || p.problem).length}개`)
      }
    }
    await ws.afterChange()
  }

  /** erd: ERD (DBML) check · SQL · apply · import, the same engine as the ERD 편집기 app. */
  commands.erd = async (args, io) => {
    const { runErd } = await import('../erd/cli')
    await runErd(args, io, ws)
  }

  /** systemctl for the points consumer (a Kafka app installed by its mission). */
  async function pointApp(action: string, io: TermIO) {
    if (action === 'restart' || action === 'start') {
      const err = await restartPointApp(ws.disk)
      if (err) {
        println(io, color.red(`Job for ${POINT_APP}.service failed. See "systemctl status ${POINT_APP}" for details.`))
        println(io, color.red(err))
      }
      return ws.afterChange()
    }
    if (action === 'stop') {
      await stopPointApp(ws.disk)
      return ws.afterChange()
    }
    if (action !== 'status') return println(io, `Unknown command verb ${action}.`)
    const s = await pointAppStatus(ws.disk)
    println(
      io,
      `${s.running ? color.green('●') : color.red('●')} ${POINT_APP}.service - 포인트 적립 컨슈머 (orders → 포인트 API)`,
    )
    println(
      io,
      `     Active: ${s.running ? color.green(`active (running)`) : 'inactive (dead)'}  ${s.instances}개 인스턴스`,
    )
    println(io, `      Group: ${POINT_APP}  ${s.storming ? color.red(s.state) : s.state}  배정 ${s.strategy}`)
    println(
      io,
      `      Batch: ${s.batchSeconds}초 걸림 / 허용 max.poll.interval.ms ${s.intervalSeconds}초${s.storming ? color.red('  ← 넘음') : ''}`,
    )
    println(io, `  Rebalance: 최근 10분 ${s.rebalances}번   Lag: ${s.lag}`)
    println(io, '')
    for (const l of s.tail) println(io, color.dim(l.length > 160 ? l.slice(0, 157) + '...' : l))
  }

  /** Unquoted words with * or ? become the files they match (or stay as typed if none). */
  async function expand(words: Word[]): Promise<string[]> {
    const out: string[] = []
    for (const w of words) {
      if (!w.glob) {
        out.push(w.text)
        continue
      }
      const names = await globPath(w.text)
      out.push(...(names.length ? names : [w.text]))
    }
    return out
  }

  /**
   * The paths a pattern matches, a pattern in any part (`*\/*.md`, `src/*\/test_*.py`, `*\/`), as
   * written (relative stays relative). A part without * or ? is kept as typed; the paths must exist.
   */
  async function globPath(pattern: string): Promise<string[]> {
    const parts = pattern.split('/')
    let paths = [parts[0] === '' ? '/' : '']
    if (parts[0] === '') parts.shift()
    const join = (a: string, b: string) => (a === '' ? b : a.endsWith('/') ? a + b : `${a}/${b}`)
    const at = (p: string) => resolvePath(p || '.', ws.cwd)
    for (const [i, part] of parts.entries()) {
      if (part === '') {
        // A slash at the end: folders only.
        if (i === parts.length - 1) {
          const dirs: string[] = []
          for (const p of paths) if (await isDir(at(p))) dirs.push(p.endsWith('/') ? p : `${p}/`)
          paths = dirs
        }
        continue
      }
      if (!/[*?]/.test(part)) {
        paths = paths.map((p) => join(p, part))
        continue
      }
      const re = globRegex(part)
      const next: string[] = []
      for (const p of paths) {
        if (!(await isDir(at(p)))) continue
        for (const n of (await pfs.readdir(at(p))).sort()) if (re.test(n) && !n.startsWith('.')) next.push(join(p, n))
      }
      paths = next
    }
    const found: string[] = []
    for (const p of paths) if (await exists(at(p))) found.push(p)
    return found
  }

  /** Exit status of the last command line part ($?). */
  let status = 0
  /** `exit` was run (a CI step ends there). */
  let exited = false
  /** grep -q's answer for the stage that just ran (null: not a -q run). */
  let grepHit: boolean | null = null

  /**
   * A command's output put back into the line so the parser reads it as text, as bash does: quotes,
   * `|` and `>` in it stay characters (JSON from `$(jq -c …)` keeps its quotes). Inside "…" it is
   * one word; outside, spaces still split it into words.
   */
  function literal(text: string, inDouble: boolean): string {
    const single = (t: string) => `'${t.replace(/'/g, `'"'"'`)}'`
    if (inDouble) return /["'|>]/.test(text) ? `"${single(text)}"` : text
    return text
      .split(/(\s+)/)
      .map((w) => (/["'|>]/.test(w) ? single(w) : w))
      .join('')
  }

  /** How deep in `$( … )`: errors there go to the screen, not into the value. */
  let inside = 0

  /** What the running script was called with: its name ($0), then $1 … (null at the prompt). */
  let scriptArgs: string[] | null = null

  /** $NAME, ${NAME}, $?, $(명령) and a script's $1 · $@ · $# outside single quotes. Unknown names are empty, as in bash. */
  async function substitute(line: string): Promise<string> {
    let out = ''
    let quote: string | null = null
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!
      if (quote === "'") {
        if (ch === "'") quote = null
        out += ch
        continue
      }
      if (escaped(ch, line[i + 1], quote)) {
        out += ch + line[++i]!
        continue
      }
      if (ch === "'" && !quote) quote = "'"
      else if (ch === '"') quote = quote === '"' ? null : '"'
      if (ch !== '$') {
        out += ch
        continue
      }
      if (line.startsWith('((', i + 1)) {
        // $((3 * 4)): up to the matching )).
        let depth = 2
        let j = i + 3
        for (; j < line.length && depth; j++) depth += line[j] === '(' ? 1 : line[j] === ')' ? -1 : 0
        out += arith(await substitute(line.slice(i + 3, j - 2)), (name) => env.get(name))
        i = j - 1
        continue
      }
      if (line[i + 1] === '(') {
        const j = closing(line, i + 2)
        const inner = line.slice(i + 2, j - 1)
        let captured = ''
        inside++
        try {
          await pipeline(await substitute(inner), { write: (t) => (captured += t), clear: () => {} })
        } finally {
          inside--
        }
        out += literal(plainText(captured).replace(/\r/g, '').trim().replace(/\n+/g, ' '), quote === '"')
        i = j - 1
        continue
      }
      if (line[i + 1] === '?') {
        out += String(status)
        i++
        continue
      }
      const arg = /^(?:\{([\d@*#])\}|([\d@*#]))/.exec(line.slice(i + 1))
      if (arg) {
        const [, ...given] = scriptArgs ?? ['bash']
        const which = arg[1] ?? arg[2]!
        out +=
          which === '#'
            ? given.length
            : which === '0'
              ? (scriptArgs?.[0] ?? 'bash')
              : /\d/.test(which)
                ? (given[Number(which) - 1] ?? '')
                : given.join(' ')
        i += arg[0].length
        continue
      }
      // ${NAME:-기본값}: the default when it is not set or empty; ${#NAME}: how long it is.
      const m = /^\{(#?)([A-Za-z_]\w*)(?::-([^}]*))?\}|^([A-Za-z_]\w*)/.exec(line.slice(i + 1))
      if (!m) {
        out += ch
        continue
      }
      const name = m[2] ?? m[4]!
      let value =
        name === 'PWD' ? ws.cwd : name === 'RANDOM' ? String(Math.floor(Math.random() * 32768)) : env.get(name)
      if (m[3] !== undefined) value ||= await substitute(m[3])
      if (value === undefined && noUnset) {
        exited = scriptDepth > 0
        throw new ToolError(`${name}: 바인딩 해제한 변수 (set -u: 정한 적 없는 변수를 쓰면 멈춰요)`)
      }
      value ??= ''
      out += m[1] ? value.length : literal(value, quote === '"')
      i += m[0].length
    }
    return out
  }

  /** Output that says the command failed (the shell has no exit codes of its own, so it reads them). */
  const FAILED =
    /그런 파일|명령을 찾을 수 없습니다|디렉터리입니다|^(fatal|error|usage):|사용법|허용하지 않음|올바른 식별자|could not be found|Unknown command|^Job for .* failed|^ERROR|^Traceback|^\S+: 알 수 없는 옵션|허가 거부/m

  /** `set -e` and `set -u` of the script that runs now. */
  let stopOnError = false
  let noUnset = false
  /** Inside the condition of an `if` or a loop, where a failure is an answer and not an error. */
  let asking = 0
  /** `break` · `continue` on their way to the loop they are in. */
  let leaving: 'break' | 'continue' | null = null
  /** The lines `read` takes: what was piped or `<` into the loop around it. */
  let feed: { lines: string[]; whole: boolean } | null = null
  /** A last line without its new line is read, but `read` says it was the end (as in bash). */
  const asFeed = (text: string) => ({
    lines: text ? text.replace(/\n$/, '').split('\n') : [],
    whole: text.endsWith('\n'),
  })
  /** A loop that never ends stops here. */
  const MOST_ROUNDS = 1000

  const onDisk: TestFiles = {
    async kind(path) {
      const p = resolvePath(path, ws.cwd)
      return !(await exists(p)) ? null : (await isDir(p)) ? 'dir' : 'file'
    },
    size: async (path) => (await pfs.stat(resolvePath(path, ws.cwd))).size,
    executable: async (path) => executable((await pfs.stat(resolvePath(path, ws.cwd))).mode),
  }

  /** One round of a loop's body; false when the loop is over (`break`, `exit`). */
  async function round(body: ScriptNode[], out: TermIO): Promise<boolean> {
    await runNodes(body, out)
    const how = leaving
    leaving = null
    return !exited && how !== 'break'
  }

  /** An `if` or a loop, with what was piped into it and what follows its `fi` · `done`. */
  async function compound(node: Exclude<ScriptNode, { kind: 'cmd' }>, out: TermIO, given: string | null) {
    // `done < file`: the lines `read` takes one by one.
    const from = /^<\s*("[^"]*"|'[^']*'|[^\s|<>]+)\s*/.exec(node.rest)
    const rest = node.rest.slice(from?.[0].length ?? 0).replace(/^2>(&1|\s*\S+)\s*/, '')
    if (from) {
      const [[file] = []] = parseLine(await substitute(from[1]!)).stages
      const path = resolvePath(file?.text, ws.cwd)
      if (!file?.text || !(await exists(path)) || (await isDir(path))) {
        println(out, `bash: ${file?.text ?? ''}: 그런 파일이나 디렉터리가 없습니다`)
        status = 1
        return
      }
      given = await readText(path)
    }
    const outer = feed
    if (given !== null) feed = asFeed(given)
    let printed = ''
    const each: TermIO = rest ? { write: (t) => (printed += t), clear: () => {} } : out
    try {
      if (node.kind === 'if') {
        let body = node.other
        for (const arm of node.arms) {
          const yes = await holds(arm.cond, each)
          if (exited) return
          if (yes) {
            body = arm.body
            break
          }
        }
        status = 0
        await runNodes(body, each)
      } else if (node.kind === 'for') {
        // "$@": every argument is a word of its own, spaces and all.
        const given = (scriptArgs ?? []).slice(1).map((a) => literal(a, true))
        const list = node.list.replace(/"\$@"/g, () => given.map((a) => `"${a}"`).join(' '))
        const [stage = []] = parseLine(await substitute(list)).stages
        const words = await expand(stage)
        status = 0
        for (const word of words) {
          env.set(node.name, word)
          if (!(await round(node.body, each))) break
        }
      } else {
        let last = 0
        for (let n = 0; ; n++) {
          if (n >= MOST_ROUNDS) {
            println(each, `bash: ${MOST_ROUNDS}번을 돌아도 끝나지 않아서 멈췄어요 (조건이 언제 거짓이 되나요?)`)
            last = 130
            break
          }
          if ((await holds(node.cond, each)) === node.until || exited) break
          const more = await round(node.body, each)
          last = status
          if (!more) break
        }
        if (!exited) status = last
      }
    } finally {
      feed = outer
    }
    if (rest && !exited) status = await pipeline(await substitute(rest.replace(/^\|/, '')), out, plainText(printed))
    else if (rest) out.write(printed)
  }

  /** Whether a condition's commands end well (with `set -e`, failing here does not stop the script). */
  async function holds(cond: ScriptNode[], out: TermIO): Promise<boolean> {
    asking++
    try {
      await runNodes(cond, out)
    } finally {
      asking--
    }
    return status === 0
  }

  /** Commands one after another, joined with ; && || and | (into a loop). */
  async function runNodes(nodes: ScriptNode[], out: TermIO) {
    let piped: string | null = null
    for (const [i, node] of nodes.entries()) {
      const next = nodes[i + 1]?.op
      if ((node.op === '&&' && status !== 0) || (node.op === '||' && status === 0)) continue
      const given = node.op === '|' ? piped : null
      let printed = ''
      const to: TermIO = next === '|' ? { write: (t) => (printed += t), clear: () => {} } : out
      if (node.kind === 'cmd') await command(node.text, to)
      else if (given === null) await compound(node, to, null)
      else {
        // What runs after a pipe is a shell of its own: the names it sets are gone when it ends.
        const kept = { vars: [...env], cwd: ws.cwd }
        await compound(node, to, given)
        env.clear()
        for (const [k, v] of kept.vars) env.set(k, v)
        ws.cwd = kept.cwd
        exited = false
      }
      piped = plainText(printed)
      if (exited || leaving) return
      const joined = next === '&&' || next === '||' || next === '|'
      if (stopOnError && !asking && !joined && node.kind === 'cmd' && status !== 0 && !/^!\s/.test(node.text)) {
        exited = true
        return
      }
    }
  }

  /** `read a b`: the next line of the loop's input into names; status 1 when there is none left. */
  async function readLine(text: string, out: TermIO) {
    const m = /^(?:IFS=("[^"]*"|'[^']*'|\S*)\s+)?read(?:\s+([\s\S]*))?$/.exec(text)!
    const [stage = []] = parseLine(await substitute(m[2] ?? '')).stages
    const words = stage.map((w) => w.text)
    const file = words.includes('<') ? words.splice(words.indexOf('<'), 2)[1] : undefined
    const names = words.filter((w) => !w.startsWith('-'))
    let from = feed
    if (file) {
      const path = resolvePath(file, ws.cwd)
      if (!(await exists(path)) || (await isDir(path))) {
        println(out, `bash: ${file}: 그런 파일이나 디렉터리가 없습니다`)
        status = 1
        return
      }
      from = asFeed(await readText(path))
    }
    if (!from) {
      println(
        out,
        'read: 이 터미널은 키보드로 치는 값을 기다리지 않아요. 반복문에 이어 써요: while read x; do …; done < 파일',
      )
      status = 1
      return
    }
    const line = from.lines.shift()
    if (!names.length) names.push('REPLY')
    const ifs = m[1] === undefined ? null : m[1].replace(/^(["'])(.*)\1$/, '$2')
    for (const [i, value] of readFields(line ?? '', names.length, ifs).entries()) env.set(names[i]!, value)
    status = line === undefined || (!from.lines.length && !from.whole) ? 1 : 0
  }

  /** `(( i < 3 ))` · `(( i++ ))` · `(( n += 2 ))`: true when the number is not 0. */
  async function tally(text: string) {
    const inner = (await substitute(text)).trim()
    const step = /^(?:(\+\+|--)([A-Za-z_]\w*)|([A-Za-z_]\w*)(\+\+|--))$/.exec(inner)
    const set = /^([A-Za-z_]\w*)\s*([-+*/%]?)=(?!=)\s*(.+)$/.exec(inner)
    const get = (name: string) => env.get(name)
    let value: number
    if (step) {
      const name = step[2] ?? step[3]!
      const before = arith(name, get)
      const after = before + ((step[1] ?? step[4]) === '++' ? 1 : -1)
      env.set(name, String(after))
      value = step[1] ? after : before
    } else if (set) {
      value = arith(set[2] ? `${set[1]} ${set[2]} (${set[3]})` : set[3]!, get)
      env.set(set[1]!, String(value))
    } else value = arith(inner, get)
    status = value === 0 ? 1 : 0
  }

  /** The words between `[[` and `]]`: each is one word, whatever its variables hold. */
  async function testWords(text: string): Promise<TestWord[]> {
    const words: TestWord[] = []
    for (const m of text.matchAll(/(?:"(?:\\.|[^"\\])*"|'[^']*'|\$\([^)]*\)|[^\s"'])+/g)) {
      const raw = m[0]
      const quoted = /^["']/.test(raw)
      if (!raw.includes('$')) words.push({ text: quoted ? raw.slice(1, -1) : raw, quoted })
      else {
        const [stage = []] = parseLine(await substitute(quoted ? raw : `"${raw}"`)).stages
        words.push({ text: stage.map((w) => w.text).join(' '), quoted })
      }
    }
    return words
  }

  /**
   * `NAME=$(명령)` · `NAME=$OTHER`: the whole output is the value, spaces and all (an assignment is never split into words).
   * False when the line is something else.
   */
  async function assignOutput(line: string): Promise<boolean> {
    const [, name, value] = /^(?:export\s+)?([A-Za-z_]\w*)=([^\s'].*)$/.exec(line) ?? []
    if (!name || !value?.includes('$')) return false
    const word = value.startsWith('"') && value.endsWith('"') && value.length > 1 ? value.slice(1, -1) : value
    // Outside its $( … ) the value must be one word: `A=$(x) command` runs a command.
    for (let i = 0; i < word.length; i++) {
      if (word.startsWith('$(', i)) i = closing(word, i + 2) - 1
      else if (/["'|<>&]/.test(word[i]!) || (word === value && /\s/.test(word[i]!))) return false
    }
    const [stage = []] = parseLine(await substitute(`"${word}"`)).stages
    env.set(name, (await expand(stage)).join(' '))
    return true
  }

  /** A line (or several, for an `if` or a loop): the prompt and every statement of a script. */
  async function runChain(line: string, out: TermIO) {
    // Every Linux computer has /tmp; disks saved before it was there get it when it is first named.
    if (line.includes('/tmp')) await ws.disk.mkdirp('/tmp')
    let nodes: ScriptNode[] | null
    try {
      nodes = parseScript(line)
      if (!nodes) throw new ToolError('구문 오류: 예기치 않은 파일의 끝 (if 는 fi 로, for · while 은 done 으로 닫아요)')
    } catch (e) {
      if (!(e instanceof ToolError)) throw e
      println(out, `bash: ${e.message}`)
      status = 2
      return
    }
    leaving = null
    await runNodes(nodes, out)
  }

  /** One command (a pipeline, an assignment, a test) as typed; its answer is in `status`. */
  async function command(typed: string, out: TermIO) {
    // `! 명령`: the other way round (`! grep …` holds when nothing is found, the usual CI check).
    const not = /^!\s+(?=\S)/.exec(typed)
    const text = not ? typed.slice(not[0].length) : typed
    try {
      await simple(text, out)
    } catch (e) {
      if (!(e instanceof ToolError)) throw e
      println(out, `bash: ${e.message}`)
      status = 1
    }
    if (not) status = status === 0 ? 1 : 0
  }

  async function simple(typed: string, out: TermIO) {
    if (/^(break|continue)(\s+1)?$/.test(typed)) {
      leaving = typed.startsWith('break') ? 'break' : 'continue'
      status = 0
      return
    }
    // set -e · set -eu · set -euo pipefail (set +e: not any more). At the prompt only -u counts.
    const set = /^set\s+([-+])([a-z]+)(\s+pipefail)?$/.exec(typed)
    if (set) {
      if (set[2]!.includes('e') && scriptDepth) stopOnError = set[1] === '-'
      if (set[2]!.includes('u')) noUnset = set[1] === '-'
      status = 0
      return
    }
    if (/^(IFS=("[^"]*"|'[^']*'|\S*)\s+)?read(\s|$)/.test(typed)) return readLine(typed, out)
    const test = /^\[\[\s([\s\S]*)\s\]\]$/.exec(typed)
    if (test) {
      status = (await evalTest(await testWords(test[1]!), onDisk, true)) ? 0 : 1
      return
    }
    const sum = /^\(\(([\s\S]*)\)\)$/.exec(typed)
    if (sum) return tally(sum[1]!)
    if (await assignOutput(typed)) {
      status = 0
      return
    }
    const text = (await substitute(typed)).trim()
    // NAME=value on its own sets a shell variable.
    const assign = /^([A-Za-z_]\w*)=(\S*)$/.exec(text) ?? /^([A-Za-z_]\w*)=(["'])(.*)\2$/.exec(text)
    if (assign) {
      env.set(assign[1]!, assign[3] ?? assign[2]!)
      status = 0
      return
    }
    status = await pipeline(text, out)
  }

  /** How deep scripts call scripts (a script that runs itself stops here). */
  let scriptDepth = 0

  /**
   * Run a shell script: every line as if typed, in a subshell (a `cd` inside does not move the prompt).
   * `./x.sh` needs the execute bit; `bash x.sh` only reads the file, as in real bash.
   */
  async function runScript(file: string, out: TermIO, direct: boolean, args: string[] = []): Promise<boolean> {
    const path = resolvePath(file, ws.cwd)
    if (!(await exists(path))) {
      println(out, `bash: ${file}: 그런 파일이나 디렉터리가 없습니다`)
      return false
    }
    if (await isDir(path)) {
      println(out, `bash: ${file}: 디렉터리입니다`)
      return false
    }
    if (direct && !executable((await pfs.stat(path)).mode)) {
      println(out, `bash: ${file}: 허가 거부`)
      return false
    }
    if (scriptDepth >= 5) {
      println(out, `bash: ${file}: 스크립트가 너무 깊이 불렸어요 (자기 자신을 부르나요?)`)
      return false
    }
    const cwd = ws.cwd
    const outer = scriptArgs
    scriptArgs = [file, ...args]
    const kept = { stopOnError, noUnset, asking, leaving, feed }
    ;[stopOnError, noUnset, asking, leaving] = [false, false, 0, null]
    status = 0
    scriptDepth++
    try {
      for (const line of statements(await readText(path))) {
        await runChain(line, out)
        // `exit 1` in a script (or a failure after set -e) ends the script, not the shell that called it.
        if (exited) {
          exited = false
          break
        }
      }
    } finally {
      scriptDepth--
      ;({ stopOnError, noUnset, asking, leaving, feed } = kept)
      scriptArgs = outer
      ws.cwd = cwd
    }
    return status === 0
  }

  /** An ssh session opened from here: lines go to the server's shell until it exits. */
  let session: { host: string; shell: RemoteShell; bye?: string | null } | null = null

  /** The server the next line runs on (null: this machine). */
  function where(): string | null {
    return session ? session.shell.where() : (ws.host?.name ?? null)
  }

  /** What was typed of an `if` or a loop that is not finished yet. */
  let open = ''
  const unfinished = (line: string) => {
    try {
      return parseScript(line) === null
    } catch {
      return false
    }
  }
  /** Ctrl+C: what was typed so far is let go. */
  function cancel() {
    open = ''
    session?.shell.cancel?.()
  }

  /** Run a typed line here or in the open session; true when this (server) shell has just closed. */
  async function interact(line: string): Promise<boolean> {
    if (session) {
      if (await session.shell.interact(line)) {
        if (session.bye !== null) println(screen, session.bye ?? `logout\r\nConnection to ${session.host} closed.`)
        session = null
      }
      return false
    }
    exited = false
    // An `if` or a loop without its end: the prompt asks for the rest (>).
    const typed = open ? `${open}\n${line}` : line
    open = unfinished(typed) ? typed : ''
    if (open) return false
    await runChain(typed, io)
    return exited && !!ws.host
  }

  /** The name the next typed line is logged under (null: a plain line on this machine). */
  function tag(): string | null {
    return session ? (session.shell.tag?.() ?? session.shell.where()) : (ws.host?.name ?? null)
  }

  async function run(line: string) {
    const host = tag()
    await interact(line)
    // A line typed on a server is logged with its name: "[web-01] hostname".
    ws.onCommand?.(host ? `[${host}] ${line}` : line, 'shell')
    await cdc()
    await ws.afterChange()
  }

  /** Database changes since the last command → Debezium events on Kafka (cdc/engine.ts), when a connector runs. */
  async function cdc() {
    await pumpCdc(ws).catch((e) => console.error(e))
  }

  /** One pipeline (a | b > file); returns its exit status. */
  async function pipeline(line: string, io: TermIO, given: string | null = null): Promise<number> {
    const { stages, redirect } = parseLine(line.trim())
    // `> file` with nothing before it: what was given is written as it is (a loop's output).
    if (!stages[0]?.length && given !== null && redirect) stages[0] = parseLine('cat').stages[0] ?? []
    if (!stages[0]?.length) return 0
    await cdc()
    const err = inside ? screen : io
    let failed = false
    /** The status the last command set itself (curl -f: 22), so `$?` shows the real number. */
    let code = 0
    let lastName = ''
    let lastOut = ''
    let stdin: string | null = given
    for (const [i, stage] of stages.entries()) {
      let [name, ...args] = await expand(stage)
      if (!name) break
      // cd.. · cd~ · cd/tmp: run as cd with the rest as its folder, and say how a real shell wants it.
      const glued = name.match(/^cd(\.\.?|~|\/)(.*)$/)
      if (glued && !commands[name]) {
        const dir = glued[1]! + glued[2]!
        println(err, color.dim(`(진짜 터미널에서는 cd 뒤에 띄어 써요: cd ${dir})`))
        args = [dir, ...args]
        name = 'cd'
      }
      // cmd < file: the file is the input.
      const from = args.indexOf('<')
      if (from >= 0) {
        const file = args[from + 1]
        args.splice(from, 2)
        const path = resolvePath(file, ws.cwd)
        if (!file || !(await exists(path)) || (await isDir(path))) {
          println(err, `bash: ${file ?? ''}: 그런 파일이나 디렉터리가 없습니다`)
          return 1
        }
        stdin = await readText(path)
      }
      const last = i === stages.length - 1
      // Output goes on to the next command or into a file instead of the screen.
      let captured = ''
      const capture: TermIO = { write: (t) => (captured += t), clear: () => {} }
      let seen = ''
      const target = last && !redirect ? io : capture
      const out: TermIO = { write: (t) => ((seen += t), target.write(t)), clear: () => target.clear() }
      if (target === screen) toScreen.add(out)
      const cmd = commands[name]
      lastName = name
      failed = false
      code = 0
      grepHit = null
      if (!cmd && name.includes('/')) {
        // ./count.sh · ~/bin/x.sh · /path/x.sh: a script on the disk.
        failed = !(await runScript(name, out, true, args))
        code = failed ? status : 0
      } else if (!cmd) {
        println(err, `${name}: 명령을 찾을 수 없습니다. 'help'를 입력해 보세요.`)
        if (/^(case|function)$/.test(name))
          println(err, color.dim('(이 터미널은 case 와 함수를 몰라요. if … elif … else … fi 로 써요)'))
        // A script in this folder: the shell only looks in PATH, so it wants ./ in front.
        if (/\.(sh|bash)$/.test(name) && (await exists(resolvePath(name, ws.cwd))))
          println(err, color.dim(`(지금 폴더의 스크립트는 앞에 ./ 를 붙여 실행해요: ./${name})`))
        failed = true
        code = 127
      } else {
        try {
          // A tool that sets its own exit status (curl · jq · aws …) fails the stage like in bash.
          status = 0
          await cmd(args, out, stdin)
          if (status !== 0) failed = true
          code = status
        } catch (e) {
          if (!(e instanceof ToolError)) throw e
          println(err, `${name}: ${e.message}`)
          failed = true
        }
      }
      lastOut = plainText(seen)
      stdin = plainText(captured)
    }
    if (redirect && redirect.file === '/dev/null') {
      /* thrown away */
    } else if (redirect) {
      const path = resolvePath(redirect.file, ws.cwd)
      if (!redirect.file) println(err, 'bash: 구문 오류: 파일 이름이 없습니다')
      else if (await isDir(path)) println(err, `bash: ${redirect.file}: 디렉터리입니다`)
      else if (!(await isDir(path.slice(0, path.lastIndexOf('/')) || '/'))) {
        // The folder is not there (answers/ before mkdir): bash says so and writes nothing.
        println(err, `bash: ${redirect.file}: 그런 파일이나 디렉터리가 없습니다`)
        failed = true
      } else {
        const before = redirect.append && (await exists(path)) ? await readText(path) : ''
        const sep = before && !before.endsWith('\n') ? '\n' : ''
        await ws.disk.writeText(path, before + sep + (stdin ?? ''))
      }
    }
    if (failed || lastName === 'false') return code || 1
    if (lastName === 'grep' && grepHit !== null) return grepHit ? 0 : 1
    if (lastName !== 'echo' && FAILED.test(lastOut)) return 1
    // grep finds nothing: status 1 (grep -q prints nothing either way, so it is judged by its input).
    if (lastName === 'grep' && !lastOut.trim() && !redirect) return 1
    return 0
  }

  async function prompt(): Promise<string> {
    if (session) return session.shell.prompt()
    if (open) return '> '
    let branch = ''
    try {
      const dir = await git.findRoot({ fs, filepath: ws.cwd })
      branch = color.yellow(` (${(await git.currentBranch({ fs, dir })) ?? 'HEAD'})`)
    } catch {
      /* not inside a repository */
    }
    return `${color.green(`${PLAYER.user}@${ws.host?.name ?? PLAYER.host}`)}:${color.blue(displayPath(ws.cwd))}${branch}$ `
  }

  /** Complete the last word of the line against file names. */
  async function complete(line: string): Promise<{ insert: string; options: string[] }> {
    if (session) return session.shell.complete(line)
    const word = line.split(' ').pop() ?? ''
    const slash = word.lastIndexOf('/')
    const dirPart = slash >= 0 ? word.slice(0, slash + 1) : ''
    const base = word.slice(slash + 1)
    const dir = resolvePath(dirPart || '.', ws.cwd)
    if (!(await isDir(dir))) return { insert: '', options: [] }
    const matches = (await pfs.readdir(dir)).filter(
      (n) => n.startsWith(base) && (base.startsWith('.') || !n.startsWith('.')),
    )
    if (matches.length === 1) {
      const full = `${dir}/${matches[0]}`.replace('//', '/')
      return { insert: matches[0].slice(base.length) + ((await isDir(full)) ? '/' : ' '), options: [] }
    }
    let common = matches[0] ?? ''
    for (const m of matches) while (!m.startsWith(common)) common = common.slice(0, -1)
    return { insert: common.slice(base.length), options: common.length > base.length ? [] : matches }
  }

  /** Run a line without recording it: its exit status, and whether `exit` ended the script (`strict`: bash -e, CI). */
  async function exec(line: string, strict = false): Promise<{ code: number; exited: boolean }> {
    status = 0
    exited = false
    stopOnError = strict
    await runChain(line, io)
    stopOnError = false
    return { code: status, exited }
  }

  /** One line after a review: who asked for what, or approved. */
  function reviewNote(pr: Pr): string {
    const last = new Map(pr.reviews.map((r) => [r.from, r]))
    const parts = [...last.values()].map((r) => `${r.from} ${r.state === 'approved' ? '승인' : '변경 요청'}`)
    const paint = pr.state === 'approved' ? color.green : color.yellow
    return paint(`remote: PR #${pr.number} 리뷰: ${parts.join(', ')} (gh pr view ${pr.number} --comments)`)
  }

  /** gh pr: pull requests and their reviews (pr/engine.ts). */
  async function ghPr(args: string[], io: TermIO) {
    const [sub = 'list', ...rest] = args
    const fail = (text: string) => {
      println(screen, text)
      status = 1
    }
    const dir = await repoRoot(ws.cwd)
    if (!dir) return fail('failed to run git: fatal: not a git repository (저장소 폴더로 cd 해요)')
    const prs = (await readPrs(ws.disk)).filter((p) => p.dir === dir)
    const branch = (await git.currentBranch({ fs: ws.disk.fs, dir }).catch(() => null)) ?? ''
    const opt = (name: string, short?: string) => {
      const i = rest.findIndex((a) => a === name || (short !== undefined && a === short))
      return i >= 0 ? (rest[i + 1] ?? '') : null
    }
    if (sub === 'list') return println(io, prList(prs))
    if (sub === 'create') {
      let title = opt('--title', '-t')
      let body = opt('--body', '-b')
      if (rest.includes('--fill') || rest.includes('-f')) {
        const [last] = await git.log({ fs: ws.disk.fs, dir, ref: branch, depth: 1 }).catch(() => [])
        const [head = '', ...more] = (last?.commit.message ?? '').trim().split('\n')
        title ??= head
        body ??= more.join('\n').trim()
      }
      if (!title?.trim())
        return fail(
          'must provide `--title` and `--body` (or `--fill`) when not running interactively\n' +
            color.dim('(제목과 설명을 같이 써요: gh pr create --title "무엇을 고쳤는지" --body "왜 고쳤는지")'),
        )
      const pushed = [...ws.pushes].reverse().find((p) => p.branch === branch)?.oid ?? null
      const made = await createPr(ws.disk, dir, branch, pushed, title, body ?? '')
      if ('error' in made) return fail(made.error)
      println(io, `https://git.dativus.example/dativus/${dir.split('/').pop()}/pull/${made.pr.number}`)
      return println(io, reviewNote(made.pr))
    }
    // Which PR: a number, a PR address or a branch name (like the real gh), else the current branch's.
    const withValue = ['--title', '-t', '--body', '-b', '--body-file', '-F']
    const idText = rest.find((a, i) => !a.startsWith('-') && !withValue.includes(rest[i - 1] ?? ''))
    const number = /^(?:#|https?:.*\/pull\/)?(\d+)$/.exec(idText ?? '')?.[1]
    const pr = !idText
      ? prFor(prs, dir, branch)
      : number
        ? prs.find((p) => p.number === Number(number))
        : prFor(prs, dir, idText)
    if (!pr)
      return fail(
        number
          ? `GraphQL: Could not resolve to a PullRequest with the number of ${number}. (gh pr list 로 번호를 봐요)`
          : `no pull requests found for branch "${idText ?? branch}"`,
      )
    if (sub === 'view') return println(io, prView(pr, rest.includes('--comments') || rest.includes('-c')))
    if (sub === 'checks') {
      const { text, failed } = await prChecks(ws.disk, pr)
      println(io, text)
      if (failed) status = 1
      return
    }
    if (sub === 'diff') return println(io, await prDiff(ws.disk, pr))
    if (sub === 'checkout') {
      const r = await exec(`git switch ${pr.branch}`)
      if (r.code === 0 && !idText) println(screen, color.dim(`(PR #${pr.number} 의 브랜치 ${pr.branch})`))
      return
    }
    if (sub === 'review') {
      const verdicts = [
        ['--approve', '-a', 'approve'],
        ['--request-changes', '-r', 'request-changes'],
        ['--comment', '-c', 'comment'],
      ] as const
      const picked = verdicts.filter(([long, short]) => rest.includes(long) || rest.includes(short))
      if (picked.length !== 1)
        return fail(
          'gh pr review: --approve, --request-changes, --comment 중 하나를 골라요\n예) gh pr review 142 --request-changes -b "L14: 81 부터 나쁨인데 80 도 알림이 가요"',
        )
      let body = opt('--body', '-b') ?? ''
      const file = opt('--body-file', '-F')
      if (file) {
        const path = resolvePath(file, ws.cwd)
        if (!(await exists(path))) return fail(`open ${file}: no such file or directory`)
        body = await readText(path)
      }
      const done = await submitReview(ws.disk, pr.number, picked[0]![2], body)
      if ('error' in done) return fail(done.error)
      const word = { approve: 'Approved', 'request-changes': 'Requested changes to', comment: 'Reviewed' }[
        picked[0]![2]
      ]
      println(io, `✓ ${word} pull request #${pr.number}`)
      return ws.afterChange()
    }
    if (sub === 'merge') return fail('main 은 보호된 브랜치라 팀장만 머지해요. 승인까지 받으면 팀장이 머지해요.')
    fail(`gh: 모르는 명령 'pr ${sub}'`)
  }

  /** The repository `path` is in (walks up to the folder with .git). */
  async function repoRoot(path: string): Promise<string | null> {
    for (let p = path; p && p !== '/'; p = p.slice(0, p.lastIndexOf('/')) || '/')
      if (await exists(`${p}/.git`)) return p
    return null
  }

  /** A CI runner's shell: the same disk, its own folder and output, nothing counted as the player's. */
  const ciExec: Exec = (cwd, vars) => {
    let out = ''
    const runner: Workspace = {
      ...{ disk: ws.disk, db: ws.db, sqlHistory: [], pythonRuns: [], cwd, openFilePath: null, pushes: [] },
      practice: true,
      openFile: () => {},
      afterChange: async () => {},
      commandLog: [],
    }
    const sh = createShell({ write: (t) => (out += t), clear: () => {} }, runner)
    for (const [k, v] of Object.entries(vars)) sh.setEnv(k, v)
    return {
      async run(line) {
        out = ''
        const r = await sh.exec(line, true)
        return { ...r, out: plainText(out) }
      },
    }
  }

  const setEnv = (k: string, v: string) => env.set(k, v)

  return { run, prompt, complete, exec, setEnv, interact, where, tag, cancel }
}
