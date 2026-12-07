import type { RefEntry } from './types'

const lines = (...l: string[]) => l.join('\n') + '\n'

/**
 * Python, first batch: the 15 pieces of syntax and standard library used in every script.
 * Examples are small programs made in the sandbox home folder and run with `python3`.
 */
export const pythonEntries: RefEntry[] = [
  {
    id: 'py-print',
    name: 'print()',
    summary: '화면에 출력하기',
    syntax: ['print(값, 값, …, sep=" ", end="\\n")'],
    body: '값들을 띄어쓰기로 이어 한 줄로 출력해요. 디버깅의 시작도 print. `sep` 로 사이 글자를, `end` 로 줄 끝 글자를 바꿀 수 있어요.',
    options: [
      ['sep=", "', '값 사이에 넣을 글자 (기본 띄어쓰기)'],
      ['end=""', '줄바꿈 대신 넣을 글자'],
    ],
    examples: [
      {
        title: '여러 값, 구분자 바꾸기',
        files: {
          'hello.py': lines(
            'print("맑은 출근길", 2026)',
            'print("강남", "판교", "잠실", sep=" → ")',
            'print("로딩", end="")',
            'print("...완료")',
          ),
        },
        steps: [{ cmd: 'python3 hello.py', out: '맑은 출근길 2026\n강남 → 판교 → 잠실\n로딩...완료' }],
      },
      {
        title: '한 줄짜리는 -c 로',
        steps: [{ cmd: 'python3 -c "print(60 * 60 * 24)"', out: '86400' }],
      },
    ],
    cautions: ['Python 3 에서 print 는 함수라 괄호가 꼭 필요해요. `print "hi"` 는 SyntaxError.'],
    chapters: ['python-traceback'],
    seeAlso: ['py-fstring', 'py-types'],
    pattern: /\bprint\(/,
  },
  {
    id: 'py-types',
    name: '변수 · 자료형',
    summary: 'int · float · str · bool · None 과 변환',
    syntax: ['이름 = 값', 'type(값)', 'int("42")  str(42)  float("3.5")'],
    body: '`=` 로 값에 이름을 붙여요. 타입을 미리 적지 않아도 값이 타입을 가지고 있어요. 파일이나 입력에서 읽은 건 늘 글자(str)라서, 계산하려면 int() · float() 로 바꿔야 해요.',
    options: [
      ['int · float', '정수 · 소수'],
      ['str', '글자 ("…" 또는 \'…\')'],
      ['bool', 'True · False'],
      ['None', '값이 없음'],
      ['type(x)', 'x 의 타입 보기'],
    ],
    examples: [
      {
        title: '글자로 읽은 숫자 계산하기',
        files: {
          'types.py': lines(
            'pm10 = "85"',
            'print(type(pm10))',
            'print(pm10 + "1")',
            'print(int(pm10) + 1)',
            'print(int(pm10) / 2, int(pm10) // 2)',
            'print(bool(""), bool("0"), None)',
          ),
        },
        steps: [{ cmd: 'python3 types.py', out: "<class 'str'>\n851\n86\n42.5 42\nFalse True None" }],
      },
      {
        title: '글자와 숫자는 그냥 못 더해요',
        files: { 'oops.py': lines('count = 3', 'print("제보 " + count + "건")') },
        steps: [
          {
            cmd: 'python3 oops.py',
            out: 'Traceback (most recent call last):\n  File "/home/intern/oops.py", line 2, in <module>\n    print("제보 " + count + "건")\n          ~~~~~~~~^~~~~~~\nTypeError: can only concatenate str (not "int") to str',
          },
        ],
      },
    ],
    cautions: [
      '`/` 는 항상 소수(float), 몫만 원하면 `//`.',
      '`"85" + 1` 은 TypeError. 글자를 숫자로 바꾸거나 f-string 을 쓰세요.',
    ],
    chapters: ['python-traceback'],
    seeAlso: ['py-fstring', 'py-try'],
  },
  {
    id: 'py-fstring',
    name: 'f-string',
    summary: '글자 안에 값 넣기',
    syntax: ['f"…{값}…"', 'f"{값:,}"  f"{값:.1f}"  f"{값:>5}"'],
    body: '따옴표 앞에 f 를 붙이면 `{}` 안의 식이 계산되어 들어가요. 콜론 뒤에 형식을 적어 자리수 · 쉼표 · 정렬을 맞춰요. 로그와 리포트 문장 만들 때 가장 많이 써요.',
    options: [
      ['{x:,}', '천 단위 쉼표'],
      ['{x:.1f}', '소수 한 자리'],
      ['{x:>5} · {x:<5}', '5칸 오른쪽 · 왼쪽 정렬'],
      ['{x=}', '이름과 값을 같이 (디버깅)'],
    ],
    examples: [
      {
        title: '숫자 꾸미기',
        files: {
          'fmt.py': lines(
            'name, cost = "gpu-trial", 2400000',
            'print(f"{name} 월 {cost:,}원")',
            'print(f"평균 {85 / 3:.1f}")',
            'print(f"[{\'ok\':>5}]")',
            'pm10 = 85',
            'print(f"{pm10=}")',
          ),
        },
        steps: [{ cmd: 'python3 fmt.py', out: 'gpu-trial 월 2,400,000원\n평균 28.3\n[   ok]\npm10=85' }],
      },
    ],
    cautions: ['f-string 안에서 같은 종류 따옴표를 또 쓰면 헷갈려요. 바깥이 `"` 면 안은 `\'`.'],
    chapters: ['python-text'],
    seeAlso: ['py-print', 'py-str-methods'],
    pattern: /\bf"/,
  },
  {
    id: 'py-if',
    name: 'if · elif · else',
    summary: '조건에 따라 다르게',
    syntax: ['if 조건:', '    …', 'elif 다른조건:', '    …', 'else:', '    …'],
    body: '조건이 참인 첫 블록 하나만 실행해요. 블록은 들여쓰기(보통 4칸)로 구분해요. `and` · `or` · `not`, 비교 `==` `!=` `<`, 포함 `in` 을 조건에 써요.',
    options: [
      ['== · !=', '같다 · 다르다'],
      ['in', '목록 · 글자 안에 있나'],
      ['and · or · not', '조건 묶기'],
      ['a if 조건 else b', '한 줄짜리'],
    ],
    examples: [
      {
        title: '미세먼지 등급',
        files: {
          'grade.py': lines(
            'def grade(pm10):',
            '    if pm10 <= 30:',
            '        return "좋음"',
            '    elif pm10 <= 80:',
            '        return "보통"',
            '    elif pm10 <= 150:',
            '        return "나쁨"',
            '    else:',
            '        return "매우 나쁨"',
            '',
            'for v in [12, 80, 81, 200]:',
            '    print(v, grade(v))',
          ),
        },
        steps: [{ cmd: 'python3 grade.py', out: '12 좋음\n80 보통\n81 나쁨\n200 매우 나쁨' }],
      },
    ],
    cautions: [
      '경계값(80, 81)을 꼭 확인하세요. `<` 와 `<=` 하나 차이로 등급이 바뀌어요.',
      '들여쓰기가 어긋나면 IndentationError.',
    ],
    chapters: ['python-traceback'],
    seeAlso: ['py-def', 'py-for'],
  },
  {
    id: 'py-for',
    name: 'for · range()',
    summary: '하나씩 꺼내며 반복',
    syntax: ['for 이름 in 목록:', 'for i in range(시작, 끝):', 'for i, 값 in enumerate(목록):'],
    body: '목록 · 글자 · 파일 줄 · dict 처럼 하나씩 꺼낼 수 있는 것을 돌아요. 번호가 필요하면 enumerate, 숫자 범위는 range (끝 숫자는 포함 안 함).',
    options: [
      ['range(n)', '0 부터 n-1 까지'],
      ['range(a, b, step)', 'a 부터 b 앞까지 step 씩'],
      ['enumerate(x, 1)', '1 부터 번호 붙이기'],
      ['break · continue', '반복 끝내기 · 이번 것 건너뛰기'],
    ],
    examples: [
      {
        title: '번호 붙이기, 건너뛰기',
        files: {
          'loop.py': lines(
            'stations = ["강남", "판교", "잠실"]',
            'for i, s in enumerate(stations, 1):',
            '    print(i, s)',
            'print(list(range(0, 10, 3)))',
            'for n in range(1, 6):',
            '    if n % 2 == 0:',
            '        continue',
            '    print(n, end=" ")',
            'print()',
          ),
        },
        steps: [{ cmd: 'python3 loop.py', out: '1 강남\n2 판교\n3 잠실\n[0, 3, 6, 9]\n1 3 5' }],
      },
    ],
    cautions: ['돌고 있는 리스트에 추가 · 삭제하지 마세요. 새 리스트를 만들거나 복사본을 돌아요.'],
    chapters: ['python-text'],
    seeAlso: ['py-while', 'py-list', 'py-comprehension'],
    pattern: /\bfor .+ in\b/,
  },
  {
    id: 'py-while',
    name: 'while',
    summary: '조건이 참인 동안 반복',
    syntax: ['while 조건:', '    …'],
    body: '몇 번 돌지 미리 모를 때 써요(재시도, 남은 양이 있을 때까지). 조건이 언젠가 거짓이 되도록 안에서 값을 바꿔야 해요. 아니면 끝나지 않아요.',
    options: [
      ['while True: … break', '안에서 조건을 보고 빠져나오기'],
      ['else:', 'break 없이 끝났을 때'],
    ],
    examples: [
      {
        title: '최대 3번 재시도',
        files: {
          'retry.py': lines(
            'tries = 0',
            'ok = False',
            'while not ok and tries < 3:',
            '    tries += 1',
            '    ok = tries == 2   # 두 번째에 성공한다고 치면',
            '    print(f"{tries}번째 시도:", "성공" if ok else "실패")',
            'print("끝, 시도", tries)',
          ),
        },
        steps: [{ cmd: 'python3 retry.py', out: '1번째 시도: 실패\n2번째 시도: 성공\n끝, 시도 2' }],
      },
    ],
    cautions: ['끝나지 않는 반복은 이 PC에서 10초 뒤 "시간 초과" 로 멈춰요. 실제 서버에서는 멈추지 않아요.'],
    chapters: ['python-fallback', 'python-rate-limit'],
    seeAlso: ['py-for', 'py-try'],
    pattern: /\bwhile\b/,
  },
  {
    id: 'py-list',
    name: 'list',
    summary: '순서 있는 목록',
    syntax: ['xs = [1, 2, 3]', 'xs[0]  xs[-1]  xs[1:3]', 'xs.append(4)  len(xs)  sorted(xs)'],
    body: '값을 순서대로 담아요. 번호(인덱스)는 0부터, -1 은 맨 끝. `[a:b]` 로 일부를 잘라요(b 는 포함 안 함). sorted 는 새 목록을, .sort() 는 그 자리에서 정렬해요.',
    options: [
      ['append(x)', '끝에 추가'],
      ['xs[a:b]', 'a 부터 b 앞까지 자르기'],
      ['len · sum · max · min', '개수 · 합 · 최대 · 최소'],
      ['sorted(xs, reverse=True)', '큰 것부터 정렬한 새 목록'],
      ['x in xs', '들어 있나'],
    ],
    examples: [
      {
        title: '제보 값 다루기',
        files: {
          'list.py': lines(
            'pm = [85, 32, 150, 47]',
            'pm.append(90)',
            'print(pm[0], pm[-1], pm[1:3])',
            'print(len(pm), sum(pm), max(pm))',
            'print(sorted(pm, reverse=True)[:3])',
            'print(150 in pm, pm.index(150))',
          ),
        },
        steps: [{ cmd: 'python3 list.py', out: '85 90 [32, 150]\n5 404 150\n[150, 90, 85]\nTrue 2' }],
      },
    ],
    cautions: ['`ys = xs` 는 복사가 아니에요. 같은 목록에 이름이 둘. 복사는 `xs.copy()` 나 `xs[:]`.'],
    chapters: ['python-text'],
    seeAlso: ['py-for', 'py-comprehension', 'py-dict'],
  },
  {
    id: 'py-dict',
    name: 'dict',
    summary: '이름표(키)로 값 찾기',
    syntax: ['d = {"키": 값}', 'd["키"]  d.get("키", 기본값)', 'for k, v in d.items():'],
    body: '키로 값을 바로 찾아요. 설정 · JSON · 개수 세기에 가장 많이 써요. 없는 키를 `d["키"]` 로 읽으면 KeyError, `get` 은 기본값을 돌려줘요.',
    options: [
      ['d.get(k, 기본)', '없으면 기본값'],
      ['d.items()', '(키, 값) 쌍으로 돌기'],
      ['k in d', '키가 있나'],
      ['d[k] = d.get(k, 0) + 1', '개수 세기'],
    ],
    examples: [
      {
        title: '역별 제보 세기',
        files: {
          'count.py': lines(
            'reports = ["강남", "판교", "강남", "잠실", "강남"]',
            'counts = {}',
            'for s in reports:',
            '    counts[s] = counts.get(s, 0) + 1',
            'print(counts)',
            'print(counts["강남"], counts.get("홍대입구", 0))',
            'for s, n in sorted(counts.items(), key=lambda kv: kv[1], reverse=True):',
            '    print(f"{s}: {n}")',
          ),
        },
        steps: [{ cmd: 'python3 count.py', out: "{'강남': 3, '판교': 1, '잠실': 1}\n3 0\n강남: 3\n판교: 1\n잠실: 1" }],
      },
      {
        title: '없는 키',
        files: { 'key.py': lines('config = {"port": 8080}', 'print(config["timeout"])') },
        steps: [
          {
            cmd: 'python3 key.py',
            out: 'Traceback (most recent call last):\n  File "/home/intern/key.py", line 2, in <module>\n    print(config["timeout"])\n          ~~~~~~^^^^^^^^^^^\nKeyError: \'timeout\'',
          },
        ],
      },
    ],
    cautions: ['dict 는 넣은 순서를 기억해요 (Python 3.7+).'],
    chapters: ['python-text', 'python-fallback'],
    seeAlso: ['py-json', 'py-list'],
  },
  {
    id: 'py-def',
    name: 'def',
    summary: '함수 만들기',
    syntax: ['def 이름(인자, 인자=기본값):', '    …', '    return 값'],
    body: '여러 번 쓰는 코드를 이름 붙여 묶어요. return 이 없으면 None 을 돌려줘요. 기본값이 있는 인자는 부를 때 생략할 수 있고, `이름=값` 으로 골라 넘길 수도 있어요.',
    options: [
      ['인자=기본값', '안 넘기면 기본값'],
      ['f(x, retries=5)', '이름 붙여 넘기기'],
      ['return a, b', '여러 값 (튜플)'],
    ],
    examples: [
      {
        title: '기본값과 이름 붙인 인자',
        files: {
          'fn.py': lines(
            'def won(amount, unit="원"):',
            '    return f"{amount:,}{unit}"',
            '',
            'def stats(values):',
            '    return min(values), max(values)',
            '',
            'print(won(4500))',
            'print(won(30, unit="달러"))',
            'low, high = stats([85, 32, 150])',
            'print(low, high)',
          ),
        },
        steps: [{ cmd: 'python3 fn.py', out: '4,500원\n30달러\n32 150' }],
      },
    ],
    cautions: [
      '기본값에 `[]` · `{}` 를 쓰지 마세요. 부를 때마다 같은 목록이 재사용돼요. `None` 으로 두고 안에서 만드세요.',
    ],
    chapters: ['python-traceback', 'python-fallback'],
    seeAlso: ['py-if', 'py-try'],
    pattern: /\bdef /,
  },
  {
    id: 'py-str-methods',
    name: 'split · strip · join · replace',
    summary: '글자 자르고 다듬고 붙이기',
    syntax: ['s.split(",")  s.strip()  ", ".join(xs)  s.replace(a, b)'],
    body: '로그 한 줄, CSV 한 줄을 다룰 때 가장 많이 써요. 글자는 바뀌지 않는 값이라 메서드는 새 글자를 돌려줘요. 결과를 변수에 다시 담아야 해요.',
    options: [
      ['split(구분자)', '나눠서 목록으로 (없으면 공백 기준)'],
      ['strip()', '앞뒤 공백 · 줄바꿈 지우기'],
      ['"구분자".join(xs)', '목록을 하나로 잇기'],
      ['replace(a, b)', 'a 를 b 로'],
      ['startswith · endswith · lower · upper', '확인 · 대소문자'],
    ],
    examples: [
      {
        title: '로그 한 줄 쪼개기',
        files: {
          'parse.py': lines(
            'line = "2026-03-02 09:02:44 ERROR GET /api/dust 500 timeout\\n"',
            'parts = line.strip().split()',
            'print(parts)',
            'print(parts[2], parts[4], int(parts[5]))',
            'print(" | ".join(parts[:3]))',
            'print(line.strip().replace("ERROR", "E"))',
            'print(parts[4].startswith("/api"), parts[2].lower())',
          ),
        },
        steps: [
          {
            cmd: 'python3 parse.py',
            out: "['2026-03-02', '09:02:44', 'ERROR', 'GET', '/api/dust', '500', 'timeout']\nERROR /api/dust 500\n2026-03-02 | 09:02:44 | ERROR\n2026-03-02 09:02:44 E GET /api/dust 500 timeout\nTrue error",
          },
        ],
      },
    ],
    cautions: ['`s.replace(…)` 만 하고 끝내면 s 는 그대로예요. `s = s.replace(…)`.'],
    chapters: ['python-text'],
    seeAlso: ['py-open-read', 'py-fstring'],
    pattern: /\.(split|strip|join|replace)\(/,
  },
  {
    id: 'py-open-read',
    name: 'open() 읽기',
    summary: '파일을 줄 단위로 읽기',
    syntax: ['with open("경로", encoding="utf-8") as f:', '    for line in f:', '        …'],
    body: 'with 블록이 끝나면 파일이 자동으로 닫혀요. 줄마다 끝에 줄바꿈이 붙어 있으니 strip() 하고 써요. 작은 파일은 `f.read()` 로 통째로.',
    options: [
      ['for line in f', '한 줄씩 (큰 파일도 OK)'],
      ['f.read()', '전부 하나의 글자로'],
      ['f.readlines()', '전부 줄 목록으로'],
      ['encoding="utf-8"', '한글 파일은 꼭'],
    ],
    examples: [
      {
        title: '로그에서 ERROR 줄만',
        files: {
          'errors.py': lines(
            'count = 0',
            'with open("logs/app.log", encoding="utf-8") as f:',
            '    for line in f:',
            '        if " ERROR " in line:',
            '            count += 1',
            '            print(line.strip())',
            'print("ERROR", count, "건")',
          ),
        },
        steps: [
          {
            cmd: 'python3 errors.py',
            out: '2026-03-02 09:02:44 ERROR GET /api/dust 500 timeout\n2026-03-02 09:03:15 ERROR GET /api/weather 502 bad gateway\nERROR 2 건',
          },
        ],
      },
      {
        title: '없는 파일',
        files: { 'missing.py': lines('open("logs/nope.log")') },
        steps: [
          {
            cmd: 'python3 missing.py',
            out: 'Traceback (most recent call last):\n  File "/home/intern/missing.py", line 1, in <module>\n    open("logs/nope.log")\n    ~~~~^^^^^^^^^^^^^^^^^\nFileNotFoundError: [Errno 2] No such file or directory: \'logs/nope.log\'',
          },
        ],
      },
    ],
    cautions: ['경로는 python3 을 실행한 폴더 기준이에요. 다른 폴더에서 실행하면 FileNotFoundError.'],
    chapters: ['python-text'],
    seeAlso: ['py-open-write', 'py-str-methods', 'py-try'],
    pattern: /\bopen\(/,
  },
  {
    id: 'py-open-write',
    name: 'open() 쓰기',
    summary: '파일에 결과 저장하기',
    syntax: ['with open("경로", "w", encoding="utf-8") as f:', '    f.write("…\\n")'],
    body: '`"w"` 는 새로 쓰기(있던 내용은 지워져요), `"a"` 는 끝에 덧붙이기. write 는 줄바꿈을 자동으로 붙이지 않아요.',
    options: [
      ['"w"', '새로 쓰기 (덮어쓰기)'],
      ['"a"', '끝에 이어 쓰기'],
      ['print(…, file=f)', 'print 처럼 쓰기 (줄바꿈 포함)'],
    ],
    examples: [
      {
        title: '요약을 파일로',
        files: {
          'report.py': lines(
            'teams = {}',
            'with open("data/users.csv", encoding="utf-8") as f:',
            '    next(f)  # 머리줄 건너뛰기',
            '    for line in f:',
            '        _, name, team = line.strip().split(",")',
            '        teams[team] = teams.get(team, 0) + 1',
            'with open("team-report.txt", "w", encoding="utf-8") as out:',
            '    for team, n in teams.items():',
            '        out.write(f"{team}\\t{n}\\n")',
            'print("저장했어요")',
          ),
        },
        steps: [
          { cmd: 'python3 report.py', out: '저장했어요' },
          { cmd: 'cat team-report.txt', out: 'data\t3\ninfra\t1\nsecurity\t1' },
        ],
      },
    ],
    cautions: ['`"w"` 로 열면 여는 순간 원래 내용이 사라져요. 읽고 있는 파일을 같은 이름으로 쓰지 마세요.'],
    chapters: ['python-text'],
    seeAlso: ['py-open-read', 'py-dict'],
  },
  {
    id: 'py-try',
    name: 'try · except',
    summary: '에러가 나도 멈추지 않게',
    syntax: ['try:', '    …', 'except 에러종류 as e:', '    …', 'finally:', '    …'],
    body: '실패할 수 있는 부분(네트워크, 파일, 숫자 변환)을 try 로 감싸고, 실패하면 except 에서 대신할 일을 해요. 어떤 에러인지 종류를 적어서 잡아요. 모든 에러를 조용히 삼키면 버그를 못 찾아요.',
    options: [
      ['except ValueError', '그 종류만 잡기'],
      ['except (A, B) as e', '여러 종류, e 로 메시지 보기'],
      ['else:', '에러가 안 났을 때'],
      ['finally:', '어떻게 끝나든 항상'],
      ['raise', '잡은 에러를 다시 던지기'],
    ],
    examples: [
      {
        title: '숫자가 아닌 값 건너뛰기',
        files: {
          'safe.py': lines(
            'raw = ["85", "32", "점검중", "150"]',
            'values = []',
            'for r in raw:',
            '    try:',
            '        values.append(int(r))',
            '    except ValueError as e:',
            '        print("건너뜀:", e)',
            'print(values, "평균", sum(values) / len(values))',
          ),
        },
        steps: [
          {
            cmd: 'python3 safe.py',
            out: "건너뜀: invalid literal for int() with base 10: '점검중'\n[85, 32, 150] 평균 89.0",
          },
        ],
      },
    ],
    cautions: ['`except:` 만 쓰면 Ctrl+C 까지 잡혀요. 최소한 `except Exception`.'],
    chapters: ['python-fallback', 'python-traceback'],
    seeAlso: ['py-types', 'py-open-read'],
    pattern: /\btry:|\bexcept\b/,
  },
  {
    id: 'py-json',
    name: 'json',
    summary: 'JSON 글자 ↔ dict · list',
    syntax: ['import json', 'json.loads(글자)  json.dumps(값)', 'json.load(f)  json.dump(값, f)'],
    body: 'API 응답과 설정 파일은 대부분 JSON 이에요. loads 는 글자를 dict · list 로, dumps 는 반대로. 이름에 s 가 붙은 건 글자(string), 없는 건 파일.',
    options: [
      ['ensure_ascii=False', '한글을 \\uXXXX 로 바꾸지 않기'],
      ['indent=2', '보기 좋게 들여쓰기'],
      ['sort_keys=True', '키 정렬'],
    ],
    examples: [
      {
        title: 'API 응답 읽고 다시 쓰기',
        files: {
          'api.py': lines(
            'import json',
            'body = \'{"station": "강남", "pm10": 85, "alerts": ["mask"]}\'',
            'data = json.loads(body)',
            'print(data["station"], data["pm10"] + 1, data["alerts"][0])',
            'data["grade"] = "나쁨"',
            'print(json.dumps(data, ensure_ascii=False))',
            'print(json.dumps({"ok": True, "v": None}))',
          ),
        },
        steps: [
          {
            cmd: 'python3 api.py',
            out: '강남 86 mask\n{"station": "강남", "pm10": 85, "alerts": ["mask"], "grade": "나쁨"}\n{"ok": true, "v": null}',
          },
        ],
      },
    ],
    cautions: [
      'JSON 의 true · false · null 은 Python 의 True · False · None 이 돼요.',
      'JSON 은 큰따옴표만 써요. 작은따옴표 JSON 은 loads 가 실패해요.',
    ],
    chapters: ['python-fallback'],
    seeAlso: ['py-dict', 'py-open-read'],
    pattern: /\bjson\./,
  },
  {
    id: 'py-comprehension',
    name: '리스트 컴프리헨션',
    summary: '한 줄로 새 목록 만들기',
    syntax: ['[식 for x in 목록]', '[식 for x in 목록 if 조건]', '{k: v for k, v in …}'],
    body: '"목록을 돌면서 고르고 바꿔서 새 목록" 을 한 줄로. for + append 세 줄과 같은 일이에요. 너무 길어지면 그냥 for 로 쓰는 게 읽기 쉬워요.',
    options: [
      ['[… if 조건]', '조건에 맞는 것만'],
      ['{k: v for …}', 'dict 만들기'],
      ['sum(x for x in …)', '목록을 안 만들고 바로 합계'],
    ],
    examples: [
      {
        title: '고르고 바꾸기',
        files: {
          'comp.py': lines(
            'pm = [85, 32, 150, 47, 90]',
            'print([v for v in pm if v > 80])',
            'print([v // 10 * 10 for v in pm])',
            'names = ["kim", "lee", "park"]',
            'print({n: len(n) for n in names})',
            'print(sum(1 for v in pm if v > 80), "번 나쁨")',
          ),
        },
        steps: [
          {
            cmd: 'python3 comp.py',
            out: "[85, 150, 90]\n[80, 30, 150, 40, 90]\n{'kim': 3, 'lee': 3, 'park': 4}\n3 번 나쁨",
          },
        ],
      },
    ],
    cautions: ['컴프리헨션 안에서 print 같은 "하는 일" 을 하지 마세요. 값을 만드는 데만.'],
    chapters: ['python-text'],
    seeAlso: ['py-for', 'py-list'],
    pattern: /\[[^\]]+ for [^\]]+ in [^\]]+\]/,
  },
  {
    id: 'py-pytest',
    name: 'pytest',
    summary: '테스트 함수를 모아 돌리기',
    syntax: ['pytest [-q|-v] [-x] [-k 이름] [파일·폴더 …]', 'python3 -m pytest'],
    body: '`test_*.py` 파일의 `test_` 로 시작하는 함수를 모아 돌려요. 확인은 그냥 `assert` 로 쓰고, 실패하면 pytest 가 **양쪽 값**을 보여 줘요 (`assert 3 == 4`). 같은 테스트를 여러 값으로 돌릴 때는 `@pytest.mark.parametrize`, 오류가 나야 맞는 경우는 `pytest.raises` 를 써요.',
    options: [
      ['-q · -v', '짧게 · 테스트마다 한 줄'],
      ['-x', '처음 실패에서 멈추기'],
      ['-k "이름"', '이름에 그 글자가 든 테스트만 (not · and · or 가능)'],
      ['파일::함수', '테스트 하나만'],
      ['@pytest.fixture · tmp_path · capsys', '준비물 · 임시 폴더 · 출력 잡기'],
    ],
    examples: [
      {
        title: '하나 실패시켜 보기',
        files: {
          'calc.py': lines('def add(a, b):', '    return a + b'),
          'test_calc.py': lines(
            'import pytest',
            'from calc import add',
            '',
            'def test_add():',
            '    assert add(1, 2) == 3',
            '',
            '@pytest.mark.parametrize("a,b,want", [(1, 1, 2), (2, 2, 5)])',
            'def test_many(a, b, want):',
            '    assert add(a, b) == want',
          ),
        },
        steps: [
          {
            cmd: 'pytest -q',
            out: '..F                                                                       [100%]\n\n=================================== FAILURES ===================================\n_______________________________ test_many[2-2-5] _______________________________\n\n    def test_many(a, b, want):\n>       assert add(a, b) == want\nE       assert 4 == 5\nE        +  where 4 = add(a, b)\n\ntest_calc.py:9: AssertionError\n=========================== short test summary info ============================\nFAILED test_calc.py::test_many[2-2-5] - assert 4 == 5\n1 failed, 2 passed in 0.03s',
          },
        ],
      },
    ],
    cautions: [
      '테스트 파일 이름이 test_ 로 시작하지 않으면 모으지 않아요 ("no tests ran").',
      '여기 pytest 는 게임 안 작은 버전이라 플러그인은 없어요.',
    ],
    chapters: ['python-traceback'],
    seeAlso: ['py-try', 'py-module'],
    pattern: /\bpytest\b/,
  },
  {
    id: 'py-module',
    name: 'python3 -m · pip',
    summary: '표준 모듈을 명령처럼 쓰기, 설치된 패키지 보기',
    syntax: ['python3 -m 모듈 [인자 …]', 'pip list · pip show 이름'],
    body: '`-m` 은 모듈을 프로그램처럼 실행해요. **json.tool** 로 JSON 을 보기 좋게, **unittest** 로 표준 테스트를, **py_compile** 로 문법만 검사해요. `pip list` 는 설치된 패키지를 보여 줘요. 사내 PC 는 외부 저장소가 막혀서 `pip install` 은 실패해요.',
    options: [
      ['-m json.tool 파일', 'JSON 들여쓰기 (--sort-keys 키 정렬, --no-ensure-ascii 한글 그대로)'],
      ['-m unittest', 'test*.py 의 TestCase 모아 돌리기'],
      ['-m py_compile 파일', '실행하지 않고 문법만 확인'],
      ['-V', '파이썬 버전'],
    ],
    examples: [
      {
        title: 'JSON 정리하기',
        files: { 'raw.json': '{"station": "강남", "lines": [2, "신분당"], "dust": {"pm10": 41}}\n' },
        steps: [
          {
            cmd: 'python3 -m json.tool --sort-keys --no-ensure-ascii raw.json',
            out: '{\n    "dust": {\n        "pm10": 41\n    },\n    "lines": [\n        2,\n        "신분당"\n    ],\n    "station": "강남"\n}',
          },
        ],
      },
    ],
    cautions: ['모듈 이름에 .py 를 붙이지 않아요 (python3 -m json.tool, json.tool.py 아님).'],
    chapters: ['python-text'],
    seeAlso: ['py-json', 'py-pytest'],
    pattern: /python3? -m |\bpip3? (list|show|install|freeze)\b/,
  },
]
