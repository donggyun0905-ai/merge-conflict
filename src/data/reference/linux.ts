import type { RefEntry } from './types'

/** Linux shell: the commands used every day, plus looking after a server. */
export const linuxEntries: RefEntry[] = [
  {
    id: 'pwd',
    name: 'pwd',
    summary: '지금 있는 폴더의 전체 경로',
    syntax: ['pwd'],
    body: '터미널은 항상 어떤 폴더 "안"에서 명령을 실행해요. `pwd`(print working directory)는 그 폴더가 어디인지 처음(`/`)부터 적어 보여 줘요. 길을 잃었다 싶으면 먼저 `pwd`.',
    options: [],
    examples: [
      {
        title: '홈과 저장소에서',
        steps: [
          { cmd: 'pwd', out: '/home/intern' },
          { cmd: 'cd commute-app', out: '' },
          { cmd: 'pwd', out: '/home/intern/commute-app' },
        ],
      },
    ],
    cautions: ['프롬프트의 `~` 는 내 홈 폴더(`/home/intern`)를 줄여 쓴 것이에요.'],
    chapters: ['term-move'],
    seeAlso: ['cd', 'ls'],
  },
  {
    id: 'ls',
    name: 'ls',
    summary: '폴더 안의 파일 목록',
    syntax: ['ls [-a] [-l] [경로]'],
    body: '폴더 안에 무엇이 있는지 보여 줘요. 경로를 안 주면 지금 폴더. 폴더 이름 뒤에는 `/` 가 붙어서 파일과 구분돼요.',
    options: [
      ['-a', '`.` 으로 시작하는 숨은 파일 · 폴더까지 (`.git` 같은 것)'],
      ['-l', '한 줄에 하나씩, 크기와 함께'],
      ['-la', '둘을 함께'],
    ],
    examples: [
      {
        title: '지금 폴더와 다른 폴더',
        steps: [
          { cmd: 'ls', out: 'commute-app/  data/  logs/  notes.txt' },
          { cmd: 'ls logs', out: 'access.log  app.log  old/' },
        ],
      },
      {
        title: '숨은 폴더 보기',
        cwd: 'repo',
        steps: [
          { cmd: 'ls', out: 'README.md  src/' },
          { cmd: 'ls -a', out: '.git/  README.md  src/' },
        ],
      },
    ],
    cautions: ['`ls *.log` 처럼 패턴을 쓰면 셸이 먼저 맞는 파일 이름들로 바꾼 뒤 `ls` 에 넘겨요.'],
    chapters: ['term-move'],
    seeAlso: ['cd', 'find'],
  },
  {
    id: 'cd',
    name: 'cd',
    summary: '다른 폴더로 이동',
    syntax: ['cd <폴더>', 'cd ..', 'cd ~'],
    body: '작업할 폴더로 들어가요. 경로는 지금 폴더 기준(상대 경로)으로도, `/` 부터(절대 경로)도 쓸 수 있어요.',
    options: [
      ['cd ..', '한 칸 위 폴더로'],
      ['cd ~ · cd', '내 홈 폴더로'],
      ['cd -', '(실제 셸) 바로 전 폴더로 — 이 PC에서는 지원하지 않아요'],
    ],
    examples: [
      {
        title: '들어갔다 나오기',
        steps: [
          { cmd: 'cd logs/old', out: '' },
          { cmd: 'pwd', out: '/home/intern/logs/old' },
          { cmd: 'cd ../..', out: '' },
          { cmd: 'pwd', out: '/home/intern' },
        ],
      },
      {
        title: '없는 폴더',
        steps: [{ cmd: 'cd nowhere', out: 'cd: nowhere: 그런 디렉터리가 없습니다' }],
      },
    ],
    cautions: [
      '저장소 안에서 `git` 명령을 쓰려면 먼저 `cd` 로 저장소 폴더에 들어가야 해요.',
      '폴더 이름은 **Tab** 키로 자동 완성돼요. 오타가 줄어요.',
    ],
    chapters: ['term-move'],
    seeAlso: ['pwd', 'ls'],
  },
  {
    id: 'cat',
    name: 'cat',
    summary: '파일 내용을 한 번에 출력',
    syntax: ['cat <파일...>'],
    body: '파일 내용을 화면에 그대로 출력해요. 파일을 여러 개 주면 이어 붙여서(concatenate) 보여 줘요. 짧은 파일을 볼 때 써요.',
    options: [],
    examples: [
      {
        title: '파일 보기',
        steps: [{ cmd: 'cat notes.txt', out: '오늘 할 일\n- 미세먼지 등급 버그 확인\n- 로그 정리' }],
      },
      {
        title: '여러 파일 이어 보기',
        steps: [
          {
            cmd: 'cat logs/old/app-0301.log notes.txt',
            out: '2026-03-01 23:59:58 INFO  GET /api/bus 200 28ms\n2026-03-01 23:59:59 INFO  shutdown\n오늘 할 일\n- 미세먼지 등급 버그 확인\n- 로그 정리',
          },
        ],
      },
    ],
    cautions: ['긴 파일은 화면이 넘쳐요. 앞뒤만 볼 때는 `head` · `tail`, 찾을 때는 `grep`.'],
    chapters: ['term-move'],
    seeAlso: ['less', 'head', 'grep'],
  },
  {
    id: 'less',
    name: 'less',
    summary: '긴 파일을 넘겨 가며 보기',
    syntax: ['less <파일>'],
    body: '실제 서버에서는 화면 한 장씩 넘겨 보는 뷰어가 열려요(`Space` 다음 장, `b` 앞 장, `/글자` 찾기, `q` 끝). 이 PC의 터미널은 내용을 한 번에 보여 주고, 위로 스크롤해서 읽어요.',
    options: [
      ['Space · b', '(실제 less) 다음 장 · 앞 장'],
      ['/글자 · n', '(실제 less) 찾기 · 다음 찾기'],
      ['q', '(실제 less) 닫기'],
    ],
    examples: [
      {
        title: '로그 보기',
        steps: [
          {
            cmd: 'less logs/old/app-0301.log',
            out: '2026-03-01 23:59:58 INFO  GET /api/bus 200 28ms\n2026-03-01 23:59:59 INFO  shutdown\n(이 터미널의 less 는 내용을 한 번에 보여 줘요. 위로 스크롤해서 읽어요)',
          },
        ],
      },
    ],
    cautions: ['실제 서버에서 `less` 를 열면 `q` 를 눌러야 프롬프트로 돌아와요.'],
    chapters: ['linux-logs'],
    seeAlso: ['cat', 'tail'],
  },
  {
    id: 'head',
    name: 'head',
    summary: '파일 앞부분만',
    syntax: ['head [-n 줄수] [파일]'],
    body: '앞에서부터 몇 줄만 보여 줘요(기본 10줄). CSV 의 머리줄이나 로그의 시작을 볼 때 좋아요. 파이프(`|`) 뒤에 두면 앞 명령 결과의 앞부분만 남겨요.',
    options: [['-n 3 · -3', '앞 3줄']],
    examples: [
      {
        title: '앞 몇 줄',
        steps: [
          {
            cmd: 'head -n 3 logs/app.log',
            out: '2026-03-02 09:00:01 INFO  server started port=8080\n2026-03-02 09:00:05 INFO  GET /api/dust 200 12ms\n2026-03-02 09:01:10 WARN  slow query 840ms',
          },
        ],
      },
      {
        title: '결과를 줄이는 데 쓰기',
        steps: [
          {
            cmd: 'grep INFO logs/app.log | head -2',
            out: '2026-03-02 09:00:01 INFO  server started port=8080\n2026-03-02 09:00:05 INFO  GET /api/dust 200 12ms',
          },
        ],
      },
    ],
    cautions: [],
    chapters: ['term-files'],
    seeAlso: ['tail', 'cat'],
  },
  {
    id: 'tail',
    name: 'tail',
    summary: '파일 끝부분만 (최근 로그)',
    syntax: ['tail [-n 줄수] [파일]'],
    body: '끝에서부터 몇 줄만 보여 줘요(기본 10줄). 로그는 새 줄이 아래에 쌓이니 "방금 무슨 일이 있었나" 볼 때 가장 먼저 쓰는 명령이에요.',
    options: [
      ['-n 3 · -3', '끝 3줄'],
      ['-f', '(실제 서버) 새로 쌓이는 줄을 계속 보여 주기 — 이 PC에서는 지원하지 않아요'],
    ],
    examples: [
      {
        title: '최근 로그',
        steps: [
          {
            cmd: 'tail -n 2 logs/app.log',
            out: '2026-03-02 09:04:20 INFO  GET /api/dust 200 9ms\n2026-03-02 09:05:00 WARN  disk 85% used',
          },
        ],
      },
    ],
    cautions: ['실제 장애 대응에서는 `tail -f app.log | grep ERROR` 처럼 실시간으로 걸러 보기도 해요.'],
    chapters: ['linux-logs'],
    seeAlso: ['head', 'grep'],
  },
  {
    id: 'grep',
    name: 'grep',
    summary: '글자(패턴)가 든 줄 찾기',
    syntax: ['grep [옵션] <패턴> [파일...]', '명령 | grep <패턴>'],
    body: '파일이나 앞 명령의 결과에서 패턴이 든 줄만 골라요. 패턴은 정규식이라 `^ERROR`(줄 처음), `500$`(줄 끝), `[0-9]+` 같은 것도 돼요. 로그 분석의 기본 도구.',
    options: [
      ['-i', '대소문자 무시'],
      ['-v', '패턴이 **없는** 줄'],
      ['-n', '줄 번호 함께'],
      ['-c', '맞는 줄 수만'],
      ['-o', '줄 전체 대신 맞은 부분만'],
      ['-w', '낱말 전체가 같을 때만'],
      ['-l', '맞는 줄이 있는 파일 이름만'],
      ['-r', '폴더 안 모든 파일에서'],
    ],
    examples: [
      {
        title: '에러 줄 찾기 · 세기',
        steps: [
          {
            cmd: 'grep ERROR logs/app.log',
            out: '2026-03-02 09:02:44 ERROR GET /api/dust 500 timeout\n2026-03-02 09:03:15 ERROR GET /api/weather 502 bad gateway',
          },
          { cmd: 'grep -c ERROR logs/app.log', out: '2' },
        ],
      },
      {
        title: '줄 번호 · 제외',
        steps: [
          {
            cmd: 'grep -n WARN logs/app.log',
            out: '3:2026-03-02 09:01:10 WARN  slow query 840ms\n8:2026-03-02 09:05:00 WARN  disk 85% used',
          },
          {
            cmd: 'grep -v INFO logs/app.log',
            out: '2026-03-02 09:01:10 WARN  slow query 840ms\n2026-03-02 09:02:44 ERROR GET /api/dust 500 timeout\n2026-03-02 09:03:15 ERROR GET /api/weather 502 bad gateway\n2026-03-02 09:05:00 WARN  disk 85% used',
          },
        ],
      },
      {
        title: '맞은 부분만 뽑아 세기',
        steps: [
          {
            cmd: "grep -o '/api/[a-z]*' logs/access.log | sort | uniq -c",
            out: '      1 /api/bus\n      3 /api/dust\n      1 /api/login\n      1 /api/weather',
          },
        ],
      },
      {
        title: '폴더 전체에서',
        steps: [{ cmd: 'grep -rn shutdown logs', out: 'logs/old/app-0301.log:2:2026-03-01 23:59:59 INFO  shutdown' }],
      },
    ],
    cautions: [
      '패턴에 공백이나 `*` `|` 같은 글자가 있으면 따옴표로 감싸요: `grep "slow query" app.log`.',
      '파일을 여러 개 주면 줄 앞에 `파일이름:` 이 붙어요.',
    ],
    chapters: ['term-files', 'linux-logs'],
    seeAlso: ['wc', 'sort', 'find'],
  },
  {
    id: 'wc',
    name: 'wc',
    summary: '줄 · 단어 · 바이트 수 세기',
    syntax: ['wc [-l -w -c] [파일...]'],
    body: '파일이나 앞 명령 결과의 줄(lines) · 단어(words) · 바이트(bytes) 수를 세요. 실무에서는 거의 `-l` 로 "몇 건인가"를 셀 때 써요.',
    options: [
      ['-l', '줄 수'],
      ['-w', '단어 수'],
      ['-c', '바이트 수'],
    ],
    examples: [
      {
        title: '몇 줄인가',
        steps: [
          { cmd: 'wc -l logs/app.log', out: '8 logs/app.log' },
          { cmd: 'grep ERROR logs/app.log | wc -l', out: '2' },
        ],
      },
      {
        title: '파일 여럿',
        steps: [{ cmd: 'wc -l logs/app.log logs/access.log', out: '8 logs/app.log\n6 logs/access.log\n14 total' }],
      },
    ],
    cautions: ['한글은 글자 하나가 3바이트(UTF-8)라 `-c` 값이 글자 수보다 커요.'],
    chapters: ['term-files'],
    seeAlso: ['grep'],
  },
  {
    id: 'sort',
    name: 'sort',
    summary: '줄 정렬',
    syntax: ['sort [-r -n -u] [-k 열] [-t 구분자] [파일]'],
    body: '줄을 정렬해요. 기본은 **글자 순서**라 `10` 이 `9` 보다 앞에 와요. 숫자로 정렬하려면 `-n`. `uniq` 앞에 두는 짝꿍이에요.',
    options: [
      ['-n', '숫자 크기로'],
      ['-r', '거꾸로 (큰 것부터)'],
      ['-u', '같은 줄은 하나만'],
      ['-k 2', '두 번째 열을 기준으로'],
      ['-t ,', '열 구분자 (기본은 공백)'],
    ],
    examples: [
      {
        title: '글자 순서와 숫자 순서',
        steps: [
          { cmd: "awk '{print $5}' logs/access.log | sort", out: '12\n3\n30\n340\n45\n9' },
          { cmd: "awk '{print $5}' logs/access.log | sort -n", out: '3\n9\n12\n30\n45\n340' },
        ],
      },
      {
        title: '열을 기준으로 · 거꾸로',
        steps: [
          {
            cmd: 'sort -k5 -rn logs/access.log | head -2',
            out: '10.0.0.2 GET /api/dust 500 340\n10.0.0.1 POST /api/login 200 45',
          },
        ],
      },
      {
        title: 'CSV 를 팀 이름으로',
        steps: [
          {
            cmd: 'tail -n +2 data/users.csv | sort -t, -k3',
            out: '1,kim,data\n3,park,data\n5,jung,data\n2,lee,infra\n4,choi,security',
          },
        ],
      },
    ],
    cautions: ['`-k5` 는 "5번째 열부터 줄 끝까지"가 기준이에요. 정확히 한 열만이면 `-k5,5`(실제 sort).'],
    chapters: ['linux-logs'],
    seeAlso: ['uniq'],
  },
  {
    id: 'uniq',
    name: 'uniq',
    summary: '이웃한 같은 줄을 하나로 (개수 세기)',
    syntax: ['sort | uniq [-c -d -u]'],
    body: '**바로 이웃한** 같은 줄만 하나로 합쳐요. 그래서 거의 항상 `sort` 다음에 써요. `-c` 로 몇 번 나왔는지 세면 "가장 많이 나온 것" 순위를 만들 수 있어요.',
    options: [
      ['-c', '몇 번 나왔는지 앞에 붙이기'],
      ['-d', '두 번 이상 나온 줄만'],
      ['-u', '한 번만 나온 줄만'],
    ],
    examples: [
      {
        title: 'sort 없이 / 있이',
        steps: [
          { cmd: 'uniq data/visitors.txt', out: 'kim\nlee\nkim\npark\nlee\nkim' },
          { cmd: 'sort data/visitors.txt | uniq', out: 'kim\nlee\npark' },
        ],
      },
      {
        title: '많이 나온 순서 (실무 단골)',
        steps: [
          {
            cmd: "awk '{print $1}' logs/access.log | sort | uniq -c | sort -rn",
            out: '      3 10.0.0.2\n      2 10.0.0.1\n      1 10.0.0.3',
          },
        ],
      },
    ],
    cautions: ['`sort -u` 는 `sort | uniq` 와 같은 결과예요. 개수가 필요하면 `uniq -c`.'],
    chapters: ['linux-logs'],
    seeAlso: ['sort', 'grep'],
  },
  {
    id: 'awk',
    name: 'awk',
    summary: '열을 뽑고, 조건으로 거르고, 묶어서 더하기',
    syntax: ["awk [-F 구분자] [-v 이름=값] '조건 { 할 일 }' [파일]"],
    body: '한 줄씩 읽어 칸으로 나눠요. `$1` 은 첫 칸, `$NF` 는 마지막 칸, `$0` 은 줄 전체예요. 조건이 맞는 줄에서만 `{ }` 를 해요. 조건을 빼면 모든 줄, `{ }` 를 빼면 그 줄을 그대로 출력해요. **배열**에 모으고 `END` 에서 출력하면 로그를 묶어 셀 수 있어요.',
    options: [
      ['-F,', '쉼표로 칸 나누기 (기본은 빈칸)'],
      ['-v 이름=값', '바깥의 값을 변수로 넣기'],
      ['NR · NF', '지금 몇째 줄인지 · 이 줄의 칸 수'],
      ['BEGIN · END', '읽기 전에 한 번 · 다 읽고 한 번'],
      ['&& · || · !', '그리고 · 또는 · 아니면'],
    ],
    examples: [
      {
        title: '조건에 맞는 줄에서 필요한 칸만',
        steps: [
          { cmd: "awk '$4 >= 400 {print $3, $4}' logs/access.log", out: '/api/dust 500\n/api/weather 404' },
          { cmd: "awk '$4 == 200 && $5 > 20 {print $3}' logs/access.log", out: '/api/login\n/api/bus' },
        ],
      },
      {
        title: '주소마다 걸린 시간 더하기',
        steps: [
          {
            cmd: "awk '{s[$1] += $5} END {for (ip in s) print ip, s[ip]}' logs/access.log | sort",
            out: '10.0.0.1 57\n10.0.0.2 373\n10.0.0.3 9',
          },
        ],
      },
      {
        title: '평균을 소수 한 자리로',
        steps: [{ cmd: 'awk \'{s += $5} END {printf "%.1f\\n", s / NR}\' logs/access.log', out: '73.2' }],
      },
    ],
    cautions: [
      '프로그램은 **작은따옴표**로 감싸요. 큰따옴표로 감싸면 셸이 `$1` 을 먼저 바꿔 버려요.',
      '`for (k in 배열)` 의 순서는 정해져 있지 않아요. 순서가 필요하면 뒤에 `| sort` 를 붙여요.',
    ],
    chapters: ['linux-logs'],
    seeAlso: ['sort', 'uniq', 'grep'],
  },
  {
    id: 'find',
    name: 'find',
    summary: '이름 · 종류로 파일 찾기',
    syntax: ['find [경로] [-name 패턴] [-type f|d]'],
    body: '폴더 안(하위 폴더까지)을 뒤져서 조건에 맞는 파일 경로를 줄마다 하나씩 출력해요. 출력이 경로 목록이라 `| xargs 명령` 으로 넘겨 한꺼번에 처리하기 좋아요.',
    options: [
      ['-name "*.log"', '이름 패턴 (따옴표로 감싸요)'],
      ['-iname', '대소문자 무시하고 이름 패턴'],
      ['-type f · -type d', '파일만 · 폴더만'],
    ],
    examples: [
      {
        title: '로그 파일 전부',
        steps: [{ cmd: 'find . -name "*.log"', out: './logs/access.log\n./logs/app.log\n./logs/old/app-0301.log' }],
      },
      {
        title: '폴더만 · 저장소 안에서',
        steps: [
          { cmd: 'find logs -type d', out: 'logs\nlogs/old' },
          {
            cmd: 'find commute-app -name "*.java"',
            out: 'commute-app/src/BusService.java\ncommute-app/src/DustGrade.java\ncommute-app/src/DustService.java\ncommute-app/src/WeatherService.java',
          },
        ],
      },
    ],
    cautions: [
      '패턴은 따옴표로 감싸요. 안 감싸면 셸이 지금 폴더의 파일 이름으로 먼저 바꿔 버려요.',
      '이 PC의 find 는 저장소의 `.git` 속은 보여 주지 않아요(실제 find 는 보여 줘요).',
    ],
    chapters: ['linux-disk'],
    seeAlso: ['ls', 'grep'],
  },
  {
    id: 'mkdir',
    name: 'mkdir',
    summary: '폴더 만들기',
    syntax: ['mkdir [-p] <폴더...>'],
    body: '새 폴더를 만들어요. 중간 폴더까지 한 번에 만들려면 `-p`.',
    options: [['-p', '중간 폴더도 만들고, 이미 있어도 오류 없이 넘어가기']],
    examples: [
      {
        title: '한 번에 여러 단계',
        steps: [
          {
            cmd: 'mkdir backup/2026/03',
            out: "mkdir: 'backup/2026/03' 디렉터리를 만들 수 없습니다: 그런 파일이나 디렉터리가 없습니다 (중간 폴더까지 만들려면 mkdir -p)",
          },
          { cmd: 'mkdir -p backup/2026/03', out: '' },
          { cmd: 'ls backup/2026', out: '03/' },
        ],
      },
    ],
    cautions: [],
    chapters: ['term-files'],
    seeAlso: ['cp', 'mv'],
  },
  {
    id: 'cp',
    name: 'cp',
    summary: '파일 복사',
    syntax: ['cp <원본> <대상 파일|폴더>'],
    body: '파일을 복사해요. 대상이 폴더면 같은 이름으로 그 안에 복사돼요. 고치기 전에 원본을 남겨 둘 때 써요.',
    options: [],
    examples: [
      {
        title: '백업 만들기',
        steps: [
          { cmd: 'cp notes.txt notes.bak', out: '' },
          { cmd: 'mkdir -p backup', out: '' },
          { cmd: 'cp logs/app.log backup', out: '' },
          { cmd: 'ls backup', out: 'app.log' },
        ],
      },
    ],
    cautions: [
      '대상에 같은 이름의 파일이 있으면 묻지 않고 덮어써요.',
      '폴더째 복사하는 `cp -r` 은 이 PC에서 지원하지 않아요.',
    ],
    chapters: ['term-files'],
    seeAlso: ['mv', 'mkdir'],
  },
  {
    id: 'mv',
    name: 'mv',
    summary: '옮기기 · 이름 바꾸기',
    syntax: ['mv <원본...> <대상>'],
    body: '파일이나 폴더를 옮겨요. 같은 폴더 안에서 옮기면 곧 이름 바꾸기예요. 여러 개를 한 폴더로 옮길 수도 있어요.',
    options: [],
    examples: [
      {
        title: '이름 바꾸기 · 폴더로 옮기기',
        steps: [
          { cmd: 'mv notes.txt todo.txt', out: '' },
          { cmd: 'mv todo.txt data', out: '' },
          { cmd: 'ls data', out: 'todo.txt  users.csv  visitors.txt' },
        ],
      },
      {
        title: '오래된 로그 정리',
        steps: [
          { cmd: 'mkdir -p archive', out: '' },
          { cmd: 'mv logs/old/app-0301.log archive', out: '' },
          { cmd: 'find archive logs/old', out: 'archive\narchive/app-0301.log\nlogs/old' },
        ],
      },
    ],
    cautions: ['대상에 같은 이름의 파일이 있으면 묻지 않고 덮어써요.'],
    chapters: ['term-files'],
    seeAlso: ['cp'],
  },
  {
    id: 'shell-chain',
    name: '&& · || · ; · $( )',
    summary: '명령 이어 하기 · 결과를 그 자리에 넣기',
    syntax: ['A && B', 'A || B', 'A ; B', 'echo $?', '명령 $(다른 명령)', 'NAME=값 · export NAME=값 · $NAME'],
    body: '명령은 끝날 때 성공(0) · 실패(0 이 아닌 수)를 남겨요. `&&` 는 앞이 성공했을 때만, `||` 는 실패했을 때만 뒤를 실행하고, `;` 는 그냥 차례로 실행해요. `$(명령)` 은 그 명령의 출력을 그 자리에 넣어요.',
    options: [
      ['&&', '앞이 성공하면 뒤도'],
      ['||', '앞이 실패하면 뒤를 (대신)'],
      [';', '결과와 상관없이 차례로'],
      ['$?', '바로 앞 명령의 결과 (0 이 성공)'],
      ['\'…\' 와 "…"', '작은따옴표 안의 $ 는 그대로, 큰따옴표 안의 $NAME 은 값으로 바뀌어요'],
    ],
    examples: [
      {
        title: '성공할 때만 · 실패하면 대신',
        steps: [
          { cmd: 'mkdir -p backup && cp notes.txt backup/ && ls backup', out: 'notes.txt' },
          {
            cmd: 'cat nope.txt || echo "없어서 건너뜀"',
            out: 'cat: nope.txt: 그런 파일이나 디렉터리가 없습니다\n없어서 건너뜀',
          },
          { cmd: 'echo $?', out: '0' },
        ],
      },
      {
        title: '변수와 $( )',
        steps: [
          { cmd: 'LOG=logs/app.log', out: '' },
          { cmd: 'echo "ERROR 줄: $(grep -c ERROR $LOG)"', out: 'ERROR 줄: 2' },
          { cmd: 'grep -q ERROR $LOG && echo "오류가 있어요"', out: '오류가 있어요' },
        ],
      },
    ],
    cautions: [
      '`rm` 처럼 되돌릴 수 없는 명령은 `cd 폴더 && rm *.log` 처럼 앞이 성공했을 때만 실행되게 써요. `;` 로 이으면 cd 가 실패해도 지금 폴더에서 지워요.',
    ],
    chapters: ['term-files'],
    seeAlso: ['grep', 'ps'],
  },
  {
    id: 'ps',
    danger: '`kill -9` 는 프로그램이 정리할 틈 없이 끊어요. 먼저 그냥 `kill`(TERM) 을 보내고, 안 끝날 때만 써요.',
    name: 'ps · kill',
    summary: '실행 중인 프로그램 보기 · 끝내기',
    syntax: ['ps aux [--sort=-%cpu]', 'pgrep -f <이름>', 'kill [-9] <PID>', 'top -b · free -h · uptime'],
    body: '서버에서 돌고 있는 프로그램(프로세스)마다 번호(PID)가 있어요. `ps aux` 로 누가 CPU · 메모리를 쓰는지 보고, `kill PID` 로 끝내요. 서비스로 도는 프로그램은 보통 `systemctl` 로 다루는 게 먼저예요.',
    options: [
      ['aux', '모든 사용자의 프로세스를 자세히'],
      ['--sort=-%cpu', 'CPU 를 많이 쓰는 순 (-%mem: 메모리 순)'],
      ['pgrep -f', '명령 줄 전체에서 이름을 찾아 PID 만'],
      ['kill -9', '강제로 (KILL 신호)'],
    ],
    examples: [
      {
        title: 'API 서버 찾아서 끝내기',
        steps: [
          { cmd: 'pgrep -f commute-api', out: '2231' },
          { cmd: 'kill 1021', out: 'kill: (1021) - 명령을 허용하지 않음 (redis 의 프로세스)' },
          { cmd: 'kill $(pgrep -f commute-api)', out: '' },
          {
            cmd: 'systemctl status commute-api',
            out: '● commute-api.service - 맑은 출근길 API 서버\n     Active: failed (Result: exit-code)\n     Reason: Main process exited, code=killed, status=15/TERM\n     Restarts: 0',
          },
          { cmd: 'systemctl restart commute-api', out: '' },
        ],
      },
    ],
    cautions: [
      '다른 계정(root, redis …)의 프로세스는 끝낼 수 없어요. 인턴 계정은 sudo 도 없어요.',
      '`kill` 로 끝낸 서비스는 다시 켜지지 않아요. `systemctl restart` 로 켜요.',
    ],
    chapters: ['linux-disk'],
    seeAlso: ['journalctl', 'shell-chain'],
  },
  {
    id: 'shell-script',
    name: 'if · for · while · [ ]',
    summary: '스크립트에서 갈라지고 되풀이하기',
    syntax: [
      'if 명령; then …; elif 명령; then …; else …; fi',
      'for x in a b c; do …; done',
      'while read x; do …; done < 파일',
      '[ -f 파일 ] · [ "$a" = "$b" ] · [ "$n" -gt 3 ]',
      'exit <코드> · set -euo pipefail',
    ],
    body: '`if` 와 `while` 은 명령의 **종료 코드** 를 봐요 (0 이면 참). `[ … ]` 도 명령이라서 안쪽에 빈칸이 꼭 있어야 해요. `while read` 는 파일을 한 줄씩 읽어요. 여러 줄로 써도, `;` 로 이어 한 줄로 써도 같아요. 다 못 쓰고 Enter 를 치면 `>` 가 나와서 이어 써요.',
    options: [
      ['-f · -d · -e', '파일 · 폴더 · 뭐든 있다'],
      ['-s', '있고, 비어 있지 않다'],
      ['-z · -n', '글자가 비었다 · 안 비었다'],
      ['= · !=', '글자가 같다 · 다르다'],
      ['-eq -ne -lt -le -gt -ge', '숫자가 같다 · 다르다 · 작다 · 작거나 같다 · 크다 · 크거나 같다'],
      ['break · continue', '반복 끝내기 · 다음 것으로'],
      ['set -e · -u', '실패하면 멈춤 · 정한 적 없는 변수면 멈춤'],
      ['${NAME:-값}', '비었으면 대신 쓸 값'],
    ],
    examples: [
      {
        title: '있는지 보고 갈라지기',
        steps: [
          { cmd: 'if [ -f notes.txt ]; then echo 있음; else echo 없음; fi', out: '있음' },
          { cmd: 'if grep -q ERROR logs/app.log; then echo "오류가 있어요"; fi', out: '오류가 있어요' },
        ],
      },
      {
        title: '되풀이하기',
        steps: [
          { cmd: 'for d in 01 02 03; do echo "2026-05-$d"; done', out: '2026-05-01\n2026-05-02\n2026-05-03' },
          { cmd: 'n=1; while [ $n -le 3 ]; do echo $n; n=$((n + 1)); done', out: '1\n2\n3' },
          {
            cmd: "echo 'kim,3' > team.csv; echo 'lee,5' >> team.csv; while IFS=, read -r name n; do echo \"$name: $n\"; done < team.csv",
            out: 'kim: 3\nlee: 5',
          },
        ],
      },
    ],
    cautions: [
      '변수는 `"$이름"` 처럼 큰따옴표로 감싸요. 값이 비었거나 빈칸이 들어 있으면 `[ $x = a ]` 가 깨져요.',
      '정한 적 없는 변수는 오류가 아니라 **빈 글자** 예요. `rm -rf "$DIR"/*` 에서 DIR 이 비면 `/*` 가 돼요. 스크립트 첫머리에 `set -u` 를 써요.',
      '`cat 파일 | while read …` 안에서 바꾼 변수는 반복이 끝나면 사라져요. `done < 파일` 로 써요.',
    ],
    chapters: ['linux-cron'],
    seeAlso: ['shell-chain', 'chmod'],
  },
  {
    id: 'chmod',
    name: 'chmod · 스크립트 실행',
    summary: '실행 권한 주기 · ./스크립트 실행',
    syntax: ['ls -l [파일]', 'chmod +x <파일>', 'chmod 755 <파일>', './<스크립트> · bash <스크립트>'],
    body: '`ls -l` 맨 앞 `-rw-r--r--` 은 나 · 그룹 · 다른 사람이 읽기(r) · 쓰기(w) · 실행(x) 을 할 수 있는지예요. 스크립트를 `./파일` 로 실행하려면 x 가 있어야 해요. `chmod +x` 로 주고, 숫자로는 r=4 · w=2 · x=1 을 더해 나 · 그룹 · 다른 사람 순서로 써요 (755 = rwxr-xr-x).',
    options: [
      ['+x', '모두에게 실행 권한 (u+x: 나만)'],
      ['-x', '실행 권한 빼기'],
      ['755', 'rwxr-xr-x: 나는 다, 남은 읽기 · 실행'],
      ['600', 'rw-------: 나만 읽고 쓰기 (비밀 파일)'],
    ],
    examples: [
      {
        title: '스크립트 만들어 실행하기',
        steps: [
          { cmd: "echo 'echo 안녕' > hi.sh", out: '' },
          { cmd: './hi.sh', out: 'bash: ./hi.sh: 허가 거부' },
          { cmd: 'chmod +x hi.sh', out: '' },
          { cmd: './hi.sh', out: '안녕' },
          { cmd: 'stat hi.sh | grep Access', out: 'Access: (0755/-rwxr-xr-x)  Uid: ( 1000/  intern)' },
        ],
      },
    ],
    cautions: [
      '이름만 치면 (`hi.sh`) 셸은 PATH 에서만 찾아요. 지금 폴더의 스크립트는 `./hi.sh` 처럼 ./ 를 붙여요.',
      '`bash hi.sh` 는 파일을 읽어서 실행하므로 x 가 없어도 돼요.',
      '`chmod 777` 은 아무나 고칠 수 있게 열어요. 필요한 만큼만 (보통 755 · 644) 줘요.',
    ],
    chapters: ['linux-logs'],
    seeAlso: ['ps', 'shell-chain'],
  },
  {
    id: 'journalctl',
    name: 'journalctl',
    summary: '서비스 로그 보기',
    syntax: ['journalctl -u <서비스> [-n 숫자] [-p err] [--grep 글자]'],
    body: 'systemd 로 도는 서비스의 로그를 모아 보여 줘요. 로그 파일이 어디 있는지 몰라도 서비스 이름(`-u`)만 알면 돼요. `-p err` 로 오류만, `-n` 으로 마지막 몇 줄만 봐요.',
    options: [
      ['-u 서비스', '그 서비스의 로그만'],
      ['-n 숫자', '마지막 몇 줄만'],
      ['-p err', '오류만 (warning: 경고 이상)'],
      ['--grep 글자', '글자가 든 줄만'],
      ['-f', '계속 따라가며 보기 (이 PC 에서는 서버 관리 앱의 로그 탭)'],
    ],
    examples: [
      {
        title: '오류만 · 마지막 줄만',
        setup: [
          'mkdir -p /var/log/commute-api',
          "echo '09:00:01 INFO  App - started' >> /var/log/commute-api/app.log",
          "echo '09:02:00 ERROR BusApiClient - timeout after 3000ms' >> /var/log/commute-api/app.log",
          "echo '09:03:00 INFO  App - ok' >> /var/log/commute-api/app.log",
        ],
        steps: [
          {
            cmd: 'journalctl -u commute-api -p err',
            out: '09:02:00 dativus-dev commute-api[2231]: ERROR BusApiClient - timeout after 3000ms',
          },
          { cmd: 'journalctl -u commute-api -n 1', out: '09:03:00 dativus-dev commute-api[2231]: INFO App - ok' },
        ],
      },
    ],
    cautions: ['`-u` 없이 치면 모든 서비스의 로그가 섞여 나와요.'],
    chapters: ['linux-logs'],
    seeAlso: ['tail', 'grep', 'ps'],
  },
  {
    id: 'curl',
    name: 'curl',
    summary: 'HTTP 요청 보내기 (API 직접 불러 보기)',
    syntax: [
      'curl [-i] [-s] <주소>',
      "curl -X <메서드> -H '이름: 값' -d '<본문>' <주소>",
      "curl --json '<JSON>' <주소>",
      "curl -s -o /dev/null -w '%{http_code}' <주소>",
    ],
    body: '브라우저나 앱 없이 터미널에서 HTTP 요청을 보내고 응답을 봐요. 메서드를 안 쓰면 GET, `-d` 로 본문을 주면 POST 예요. API 가 이상할 때 가장 먼저 `curl` 로 직접 불러서 **상태 코드와 본문**을 봐요.',
    options: [
      ['-i', '응답 헤더까지 (첫 줄이 상태 코드)'],
      ['-I', '헤더만 (HEAD 요청)'],
      ['-s', '진행 표시 · 오류 숨기기 (파이프로 넘길 때). `-sS` 는 오류만 보여 줌'],
      ['-X 메서드', 'POST · PUT · PATCH · DELETE'],
      ["-H '이름: 값'", '헤더 더하기 (Content-Type · Authorization 등)'],
      ["-d '본문'", '본문 (기본 Content-Type 은 폼). `@파일` 이면 파일 내용'],
      ["--json '본문'", 'JSON 본문 + Content-Type · Accept 헤더'],
      ['-o 파일', '본문을 파일로 (`/dev/null` 이면 버림)'],
      ["-w '%{http_code}'", '끝에 상태 코드 · 걸린 시간 (`%{time_total}`) 등'],
      ['-v', '보낸 것 (`>`) 과 받은 것 (`<`) 을 자세히'],
      ['-L · -f · -m 초', '리다이렉트 따라가기 · 400 이상이면 실패 · 시간 제한'],
    ],
    examples: [
      {
        title: '헬스 체크와 상태 코드만',
        steps: [
          {
            cmd: 'curl localhost:8080/actuator/health',
            out: '{"status":"UP","components":{"db":{"status":"UP"},"diskSpace":{"status":"UP"},"ping":{"status":"UP"}}}',
          },
          { cmd: "curl -s -o /dev/null -w '%{http_code}' 'localhost:8080/api/bus?station=1'", out: '404' },
        ],
      },
      {
        title: 'JSON 으로 하나 만들기',
        steps: [
          {
            cmd: `curl -s -X POST -H 'Content-Type: application/json' -d '{"station":"206000123"}' localhost:8080/api/favorites | jq -r .stationName`,
            out: '판교역',
          },
          { cmd: 'curl -s localhost:8080/api/favorites | jq length', out: '1' },
        ],
      },
    ],
    cautions: [
      "`-d` 만 쓰면 Content-Type 이 폼이라 JSON API 는 `415` 로 거절해요. `--json` 이나 `-H 'Content-Type: application/json'`.",
      '토큰은 명령에 그대로 쓰지 말고 파일에서 읽어요: `-H "Authorization: Bearer $(cat ~/.dativus/token)"`.',
      '파이프로 넘길 때 `-s` 가 없으면 진행 표시가 화면에 섞여 보여요 (jq 로는 안 넘어가요).',
    ],
    chapters: ['linux-http'],
    seeAlso: ['jq', 'journalctl'],
    anim: 'http-request',
  },
  {
    id: 'jq',
    name: 'jq',
    summary: 'JSON 에서 필요한 값만 꺼내기',
    syntax: ["jq '<필터>' [파일]", "curl -s <주소> | jq -r '<필터>'"],
    body: 'API 응답 같은 JSON 을 보기 좋게 펼치고, 경로 · 조건으로 필요한 값만 꺼내요. 보통 `curl -s … | jq …` 로 써요.',
    options: [
      ['.', '전체를 들여 써서'],
      ['.a.b · .a[0] · .a[]', '경로 · 배열 원소 · 원소를 하나씩'],
      ['length · keys', '개수 · 키 목록'],
      ['select(조건) · map(식)', '조건에 맞는 것만 · 원소마다 바꾸기'],
      ['[ … ] · {이름: .x}', '결과를 배열 · 객체로 모으기'],
      ['-r · -c', '문자열을 따옴표 없이 · 한 줄로'],
    ],
    examples: [
      {
        title: '버스 도착 정보에서',
        steps: [
          {
            cmd: "curl -s 'localhost:8080/api/bus?station=228000710' | jq -r '.arrivals[].route'",
            out: '7770\n3000\n1007',
          },
          { cmd: "curl -s 'localhost:8080/api/bus?station=228000710' | jq '.arrivals | length'", out: '3' },
          {
            cmd: "curl -s 'localhost:8080/api/bus?station=228000710' | jq -c '[.arrivals[] | select(.minutes < 10) | .route]'",
            out: '["7770","3000"]',
          },
        ],
      },
    ],
    cautions: [
      '필터는 작은따옴표로 감싸요. 안 감싸면 셸이 `[` · `|` 를 먼저 가져가요.',
      '배열에 바로 `.route` 를 쓰면 `Cannot index array with "route"` 오류예요. `.[]` 로 펼친 다음에.',
    ],
    chapters: ['linux-http'],
    seeAlso: ['curl'],
  },
  {
    id: 'ssh',
    name: 'ssh',
    summary: '서버에 들어가기 (키 · bastion · 명령 하나)',
    syntax: ['ssh [-i 키] [-J 점프서버] [사용자@]서버', "ssh 서버 '명령'", 'ssh-keygen -t ed25519', 'ssh-copy-id 서버'],
    body: '다른 서버의 셸에 들어가요. 회사 서버는 비밀번호 대신 **키** 로 들어가요: `ssh-keygen` 으로 키 한 쌍을 만들고, `ssh-copy-id` 로 공개 키를 서버에 등록해요. 안쪽 서버는 **bastion** 을 거쳐 (`-J`) 가요. 명령을 붙이면 그것만 실행하고 바로 나와요.',
    options: [
      ['-i 파일', '쓸 개인 키 (기본 ~/.ssh/id_ed25519)'],
      ['-J 서버', '그 서버를 거쳐서 (ProxyJump)'],
      ['-p 포트', '22 가 아닌 포트'],
      ['~/.ssh/config', '`Host` 이름 · `HostName` · `User` · `ProxyJump` 를 적어 두는 파일'],
      ['exit · logout', '서버에서 나오기'],
    ],
    examples: [
      {
        title: '키로 bastion 에',
        setup: ['ssh-keygen -t ed25519 -N ""', 'ssh-copy-id bastion'],
        steps: [
          { cmd: 'ssh bastion hostname', out: 'bastion' },
          { cmd: "ssh bastion 'cat /etc/motd'", out: '다티부스 bastion. 모든 접속은 기록됩니다.' },
        ],
      },
      {
        title: '안쪽 서버는 bastion 을 거쳐',
        setup: ['ssh-keygen -t ed25519 -N ""', 'ssh-copy-id bastion', 'ssh-copy-id -J bastion web-01'],
        steps: [
          {
            cmd: 'ssh web-01 hostname',
            out: 'ssh: connect to host web-01 port 22: Connection timed out\n(web-01 은 회사 안쪽 서버라 PC 에서 바로 안 열려요. bastion 을 거쳐요: ssh -J bastion web-01)',
          },
          { cmd: 'ssh -J bastion web-01 hostname', out: 'web-01' },
        ],
      },
    ],
    cautions: [
      '개인 키 (확장자 없는 파일) 는 누구에게도 보내지 않아요. 등록하는 것은 언제나 `.pub` 예요.',
      '`Permission denied (publickey)` 는 키 문제, `Connection timed out` 은 길 (방화벽 · bastion) 문제예요.',
      '서버에 들어가 있는 동안은 프롬프트 (`dev@서버`) 를 보고 어디서 치는지 확인해요.',
    ],
    chapters: ['linux-ssh'],
    seeAlso: ['scp', 'tail'],
    anim: 'ssh-bastion',
  },
  {
    id: 'scp',
    name: 'scp',
    summary: '서버와 파일 주고받기',
    syntax: ['scp [-J 점프서버] 서버:경로 내경로', 'scp [-r] 내경로 서버:경로'],
    body: 'ssh 와 같은 키 · 같은 길로 파일을 복사해요. `서버:경로` 쪽이 서버예요. 서버에서 로그를 내 PC 로 가져와 천천히 보거나, 설정 파일을 올릴 때 써요. 폴더는 `-r`.',
    options: [
      ['-r', '폴더째'],
      ['-J 서버', '그 서버를 거쳐서'],
      ['서버:상대경로', '서버의 내 집 (~) 기준'],
    ],
    examples: [
      {
        title: '서버 로그를 내 PC 로',
        setup: ['ssh-keygen -t ed25519 -N ""', 'ssh-copy-id bastion', 'ssh-copy-id -J bastion web-01'],
        steps: [
          {
            cmd: 'scp -J bastion web-01:/var/log/commute-api/app.log .',
            out: 'app.log                                  100%    332B   1.2MB/s   00:00',
          },
          {
            cmd: 'tail -n 1 app.log',
            out: '2026-03-02 09:02:40.118  WARN 1187 --- [nio-8080-exec-4] c.d.commute.bus.BusController : unknown station 999',
          },
        ],
      },
    ],
    cautions: ['운영 서버에 파일을 올릴 때는 덮어쓰기 전에 `ssh 서버 ls -l 경로` 로 먼저 봐요.'],
    chapters: ['linux-ssh'],
    seeAlso: ['ssh'],
  },
  {
    id: 'psql',
    name: 'psql',
    summary: '터미널에서 PostgreSQL 쓰기',
    syntax: ['psql', "psql -c 'SQL'", 'psql -f 파일.sql', "psql -At -c 'SQL'"],
    body: 'PostgreSQL 의 터미널 클라이언트예요. 그냥 치면 `postgres=#` 프롬프트에서 SQL 을 치고 (`;` 로 끝), `\\` 로 시작하는 psql 명령 (`\\dt` 표 목록 · `\\d 표` 구조 · `\\x` 세로 보기 · `\\q` 나가기) 을 써요. `-c` 는 한 번 실행하고 끝나서 스크립트에 좋아요.',
    options: [
      ['-c SQL', '한 번 실행하고 끝 (`\\dt` 같은 psql 명령도 돼요)'],
      ['-f 파일', '파일의 SQL 을 차례로 실행'],
      ['-A · -t', '칸 맞춤 없이 `a|b` · 머리줄과 (N rows) 없이 (`-At` 로 같이)'],
      ['-x', '세로로 보기 (`\\x` 와 같아요)'],
      ['\\dt · \\d 표 · \\x · \\timing · \\q', '표 목록 · 표 구조 · 세로 보기 · 걸린 시간 · 나가기'],
    ],
    examples: [
      {
        title: '한 번 실행하기',
        steps: [
          { cmd: "psql -c 'SELECT count(*) FROM members'", out: ' count\n-------\n   120\n(1 row)' },
          { cmd: "psql -At -c 'SELECT id, grade FROM members WHERE id IN (9, 10)'", out: '9|BASIC\n10|VIP' },
        ],
      },
      {
        title: '파일로 실행하기',
        setup: [
          "echo 'CREATE TABLE memo (id int);' > memo.sql",
          "echo 'INSERT INTO memo VALUES (1), (2);' >> memo.sql",
        ],
        steps: [
          { cmd: 'psql -f memo.sql', out: 'CREATE TABLE\nINSERT 0 2' },
          {
            cmd: "psql -c '\\dt memo'",
            out: '        List of relations\n Schema | Name | Type  |  Owner\n--------+------+-------+----------\n public | memo | table | postgres\n(1 row)',
          },
        ],
      },
    ],
    cautions: [
      '프롬프트가 `postgres-#` 이면 `;` 를 빠뜨려서 다음 줄을 기다리는 중이에요. `;` 만 치면 실행돼요.',
      '회사 DB 는 DB 클라이언트 앱과 같아요. 바꾸는 SQL 은 앱에서처럼 BEGIN 부터.',
      '서버에는 psql 이 없어요. 내 PC 의 터미널에서 써요.',
    ],
    chapters: ['sql-psql'],
    seeAlso: ['ssh'],
    anim: 'sql-psql',
  },
  {
    id: 'promtool',
    name: 'promtool',
    summary: 'Prometheus 지표를 PromQL 로 조회',
    syntax: [
      'promtool query labels http://prometheus:9090 __name__',
      "promtool query instant http://prometheus:9090 'PromQL'",
      "promtool query range --start=now-15m --end=now http://prometheus:9090 'PromQL'",
    ],
    body: 'Prometheus 와 같이 오는 도구예요. 회사 Prometheus (`http://prometheus:9090`) 에 PromQL 을 보내 결과를 `시계열 => 값 @[시각]` 줄로 보여 줘요. 카운터 (`_total`) 는 `rate(x[5m])` 로 초당 값으로, `sum by (라벨) (…)` 로 묶고, 응답 시간은 `histogram_quantile(0.95, sum by (le) (rate(x_bucket[5m])))` 로 p95 를 봐요. 문서 작업실 `탐색` 탭이 같은 엔진이에요.',
    options: [
      ['query labels 서버 라벨', '라벨 값 목록 (`__name__` 이면 지표 이름)'],
      ['query instant 서버 식', '지금 시각의 값 (`--time=` 으로 다른 시각)'],
      ['query range --start --end --step 서버 식', '시간에 따른 값 (연습용은 최근 1시간)'],
      ["query series --match='선택자' 서버", '맞는 시계열 이름만'],
    ],
    examples: [
      {
        title: '무엇이 있나',
        steps: [
          { cmd: 'promtool query labels http://prometheus:9090 job', out: 'commute-api\nkafka\nnode' },
          {
            cmd: 'promtool query labels http://prometheus:9090 __name__ | grep http',
            out: 'http_request_duration_seconds_bucket\nhttp_request_duration_seconds_count\nhttp_request_duration_seconds_sum\nhttp_requests_total',
          },
        ],
      },
      {
        title: '살아 있는 대상 세기',
        steps: [
          {
            cmd: "promtool query instant http://prometheus:9090 'count by (job) (up == 1)' | cut -d' ' -f1-3",
            out: '{job="commute-api"} => 1\n{job="node"} => 3\n{job="kafka"} => 1',
          },
        ],
      },
    ],
    cautions: [
      '카운터를 rate 없이 보면 "켜진 뒤 몇 번" 인 큰 수예요. rate(x[5m]) 로 감싸요.',
      'rate(sum(x)) 가 아니라 sum(rate(x)) 예요.',
      'histogram_quantile 은 le 라벨로 버킷을 맞춰요. sum by 에 le 를 남겨요.',
    ],
    chapters: ['incident-metrics'],
    seeAlso: ['curl'],
  },
  {
    id: 'dig-nc',
    name: 'ping · dig · nc',
    summary: '이름 · 길 · 포트: 어디서 막혔나',
    syntax: ['ping -c 3 <서버>', 'dig +short <이름>', 'nc -zv <서버> <포트>'],
    body: '"DB 에 안 붙어요" 는 세 군데 중 하나예요. 이름이 주소로 안 풀리거나 (dig), 길이 없거나 (ping · nc 가 timed out), 포트에 아무도 안 듣거나 (nc 가 refused). 순서대로 보면 어디를 고칠지 나와요.',
    options: [
      ['ping -c 3', '길이 있나 (안쪽 서버는 PC 에서 막혀 있어요)'],
      ['dig +short', '이름 → 주소만'],
      ['nc -zv', '그 포트에 붙나: succeeded · refused (안 들음) · timed out (방화벽)'],
      ['ss -tlnp', '서버 안에서: 어느 포트를 누가 듣나'],
      ['sudo ufw allow from <주소> to any port <포트>', '서버 방화벽에 한 곳만 열기'],
    ],
    examples: [
      {
        title: '이름 · 길 · 포트',
        steps: [
          { cmd: 'dig +short db-01.dativus.internal', out: '10.20.3.31' },
          {
            cmd: 'ping -c 2 bastion',
            out: 'PING bastion (10.20.0.10) 56(84) bytes of data.\n64 bytes from 10.20.0.10: icmp_seq=1 ttl=64 time=0.40 ms\n64 bytes from 10.20.0.10: icmp_seq=2 ttl=64 time=0.60 ms\n\n--- bastion ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss, time 1000ms',
          },
          {
            cmd: 'nc -zv db-01 5432',
            out: 'nc: connect to db-01 (10.20.3.31) port 5432 (tcp) timed out (130초 기다림): Operation now in progress',
          },
        ],
      },
    ],
    cautions: ['방화벽은 필요한 곳 (web-01 의 주소) 만 열어요. `allow 5432` 처럼 모두에게 열지 않아요.'],
    chapters: ['linux-network'],
    seeAlso: ['ssh', 'curl'],
    pattern: /\b(dig|nc -z|ufw)\b/,
  },
  {
    id: 'tar',
    name: 'tar · gzip',
    summary: '파일 묶기 · 줄이기',
    syntax: ['tar -czf <묶음.tar.gz> <폴더>', 'tar -tzf <묶음.tar.gz>', 'tar -xzf <묶음.tar.gz>', 'gzip -k <파일>'],
    body: '로그를 오래 둘 때는 묶어서 (tar) 줄여요 (gzip). `c` 만들기 · `t` 목록 · `x` 풀기, `z` 는 gzip, `f` 다음이 파일 이름이에요.',
    options: [
      ['-czf', '묶어서 줄이기'],
      ['-tzf', '안에 뭐가 있나 (풀지 않고)'],
      ['-xzf [-C 폴더]', '풀기 (그 폴더에)'],
      ['gzip -k', '파일 하나 줄이기 (원본 남김)'],
    ],
    examples: [
      {
        title: '묶고 목록 보기',
        steps: [
          { cmd: 'tar -czf logs.tar.gz logs', out: '' },
          {
            cmd: 'tar -tzf logs.tar.gz',
            out: 'logs/\nlogs/access.log\nlogs/app.log\nlogs/old/\nlogs/old/app-0301.log',
          },
        ],
      },
      {
        title: '파일 하나 줄이기',
        steps: [
          { cmd: 'gzip -k notes.txt', out: '' },
          { cmd: 'ls', out: 'commute-app/  data/  logs/  notes.txt  notes.txt.gz' },
        ],
      },
    ],
    cautions: ['묶은 뒤 원본을 지울 때는 `tar -tzf` 로 묶음이 멀쩡한지 먼저 봐요.'],
    chapters: ['linux-cron'],
    seeAlso: ['crontab', 'find'],
    pattern: /\b(tar|gzip)\b/,
  },
  {
    id: 'crontab',
    name: 'crontab',
    summary: '정해진 시각에 저절로 돌리기',
    syntax: ['crontab -l', 'crontab <파일>', '분 시 일 월 요일 명령'],
    body: 'cron 은 "분 시 일 월 요일" 다섯 칸이 맞는 때마다 명령을 돌려요. `0 2 * * *` 는 매일 새벽 2시. 출력은 아무 데도 안 남으니 `>> 로그파일 2>&1` 로 남겨요.',
    options: [
      ['-l', '지금 등록된 줄'],
      ['crontab 파일', '그 파일 내용으로 통째로 바꾸기'],
      ['*/5 * * * *', '5분마다'],
      ['0 9 * * 1-5', '평일 9시'],
    ],
    examples: [
      {
        title: '등록하고 보기',
        steps: [
          { cmd: "echo '0 2 * * * /home/dev/bin/backup.sh' > my.cron", out: '' },
          { cmd: 'crontab -l', out: 'no crontab for dev' },
          { cmd: 'crontab my.cron', out: '' },
          { cmd: 'crontab -l', out: '0 2 * * * /home/dev/bin/backup.sh' },
        ],
      },
    ],
    cautions: ['cron 은 내 셸 설정 (PATH · 폴더) 을 모르는 채로 돌아요. 명령과 파일은 절대 경로로 써요.'],
    chapters: ['linux-cron'],
    seeAlso: ['tar'],
    pattern: /\bcrontab\b/,
  },
]
