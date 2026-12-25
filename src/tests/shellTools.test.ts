import { beforeEach, describe, expect, it } from 'vitest'
import { HOME, REPO_DIR } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { seedCommuteApp } from '../terminal/seed'
import { normalDiff, runSed, sortKey, sortLines, unifiedDiff, uniqLines } from '../terminal/textTools'
import { awkFormat, runAwk } from '../terminal/awk'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
/** Output of the last command only, as plain text. */
async function run(line: string): Promise<string> {
  const from = t.output.length
  await t.shell.run(line)
  return plainText(t.output.slice(from).join('')).trimEnd()
}
const read = (path: string) => t.ws.disk.readText(`${HOME}/${path}`)

const ACCESS = [
  '10.0.0.1 GET /api/dust 200 12',
  '10.0.0.2 GET /api/dust 500 340',
  '10.0.0.1 POST /api/login 200 45',
  '10.0.0.3 GET /api/dust 200 9',
  '10.0.0.2 GET /api/weather 404 3',
].join('\n')

beforeEach(async () => {
  t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(`${HOME}/logs/old`)
  await t.ws.disk.writeText(`${HOME}/access.log`, ACCESS + '\n')
  await t.ws.disk.writeText(`${HOME}/names.txt`, 'kim\nlee\nkim\npark\nlee\nkim\n')
  await t.ws.disk.writeText(`${HOME}/nums.txt`, '10\n9\n100\n-3\n')
  await t.ws.disk.writeText(`${HOME}/users.csv`, 'id,name,team\n1,kim,data\n2,lee,infra\n3,park,data\n')
  await t.ws.disk.writeText(`${HOME}/logs/a.log`, 'a\n')
  await t.ws.disk.writeText(`${HOME}/logs/old/b.log`, 'b\n')
  await t.ws.disk.writeText(`${HOME}/logs/note.txt`, 'n\n')
})

describe('sort · uniq', () => {
  it('sort: 기본 · -r · -n · -u · -k · -t', async () => {
    expect(await run('sort names.txt')).toBe('kim\nkim\nkim\nlee\nlee\npark')
    expect(await run('sort -r names.txt')).toBe('park\nlee\nlee\nkim\nkim\nkim')
    expect(await run('sort nums.txt')).toBe('-3\n10\n100\n9') // 글자 순서
    expect(await run('sort -n nums.txt')).toBe('-3\n9\n10\n100')
    expect(await run('sort -rn nums.txt')).toBe('100\n10\n9\n-3')
    expect(await run('sort -u names.txt')).toBe('kim\nlee\npark')
    expect(await run('sort -k5 -n access.log | head -2')).toBe(
      '10.0.0.2 GET /api/weather 404 3\n10.0.0.3 GET /api/dust 200 9',
    )
    expect(await run('tail -n 3 users.csv | sort -t, -k3')).toBe('1,kim,data\n3,park,data\n2,lee,infra')
  })

  it('uniq 는 이웃한 줄만 합쳐서 보통 sort 다음에 쓴다', async () => {
    expect(await run('uniq names.txt')).toBe('kim\nlee\nkim\npark\nlee\nkim')
    expect(await run('sort names.txt | uniq -c')).toBe('      3 kim\n      2 lee\n      1 park')
    expect(await run('sort names.txt | uniq -d')).toBe('kim\nlee')
    expect(await run('sort names.txt | uniq -u')).toBe('park')
    // 실무 단골: 가장 많이 나온 IP
    expect(await run("awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -1")).toBe('      2 10.0.0.2')
  })

  it('함수로도 같은 결과', () => {
    expect(sortLines(['b 2', 'a 10', 'c 1'], { keys: [{ from: 2 }], numeric: true })).toEqual(['c 1', 'b 2', 'a 10'])
    // -k1,1 -k2,2nr: by the name, and the bigger number first within one.
    expect(sortLines(['b 2', 'a 9', 'b 10', 'a 30'], { keys: [sortKey('1,1'), sortKey('2,2nr')] })).toEqual([
      'a 30',
      'a 9',
      'b 10',
      'b 2',
    ])
    expect(uniqLines(['a', 'a', 'b'], { count: true })).toEqual(['      2 a', '      1 b'])
  })
})

describe('cut', () => {
  it('-d -f 로 열을, -c 로 글자 위치를 자른다', async () => {
    expect(await run('cut -d, -f2 users.csv')).toBe('name\nkim\nlee\npark')
    expect(await run('cut -d , -f 1,3 users.csv | tail -1')).toBe('3,data')
    expect(await run('cut -d, -f2- users.csv | head -1')).toBe('name,team')
    expect(await run('cut -c1-3 names.txt | head -1')).toBe('kim')
    expect(await run("cut -d' ' -f4 access.log | sort | uniq -c")).toBe('      3 200\n      1 404\n      1 500')
  })

  it('잘못 쓰면 실제 cut 처럼 알려 준다', async () => {
    expect(await run('cut users.csv')).toBe('cut: you must specify a list of bytes, characters, or fields')
    expect(await run('cut -d, -f0 users.csv')).toBe('cut: fields are numbered from 1')
  })
})

describe('sed', () => {
  it('s 명령: 처음 하나 · g 전부 · i 대소문자 · & 와 \\1', async () => {
    expect(await run("echo 'a-b-c' | sed 's/-/+/'")).toBe('a+b-c')
    expect(await run("echo 'a-b-c' | sed 's/-/+/g'")).toBe('a+b+c')
    expect(await run("echo 'Error ERROR' | sed 's/error/E/gi'")).toBe('E E')
    expect(await run("echo 'v1' | sed 's/[0-9]/<&>/'")).toBe('v<1>')
    expect(await run("echo 'kim lee' | sed 's/\\(.*\\) \\(.*\\)/\\2 \\1/'")).toBe('lee kim')
    expect(await run("echo '/usr/local' | sed 's|/usr|/opt|'")).toBe('/opt/local')
  })

  it('주소 · -n p · d', async () => {
    expect(await run("sed -n '2p' names.txt")).toBe('lee')
    expect(await run("sed -n '2,4p' names.txt")).toBe('lee\nkim\npark')
    expect(await run("sed -n '$p' names.txt")).toBe('kim')
    expect(await run("sed '/kim/d' names.txt")).toBe('lee\npark\nlee')
    expect(await run("sed '1d' users.csv")).toBe('1,kim,data\n2,lee,infra\n3,park,data')
    expect(await run("sed -n '/500/p' access.log")).toBe('10.0.0.2 GET /api/dust 500 340')
  })

  it('-i 는 파일을 직접 고치고 아무것도 출력하지 않는다', async () => {
    expect(await run("sed -i 's/kim/KIM/g' names.txt")).toBe('')
    expect(await read('names.txt')).toBe('KIM\nlee\nKIM\npark\nlee\nKIM\n')
  })

  it('틀린 스크립트는 GNU sed 문구로', async () => {
    expect(await run("sed 's/a/b' names.txt")).toBe("sed: -e expression #1: unterminated `s' command")
    expect(await run("sed 'x' names.txt")).toBe("sed: -e expression #1: unknown command: `x'")
  })

  it('함수로도: 범위 주소와 정규식 끝', () => {
    expect(runSed(['a', 'start', 'b', 'end', 'c'], '/start/,/end/d')).toEqual(['a', 'c'])
  })
})

describe('awk', () => {
  it('열 뽑기 · -F · $NF · NR · NF', async () => {
    expect(await run("awk '{print $1}' access.log | head -2")).toBe('10.0.0.1\n10.0.0.2')
    expect(await run("awk '{print $3, $4}' access.log | head -1")).toBe('/api/dust 200')
    expect(await run("awk -F, '{print $2}' users.csv | tail -1")).toBe('park')
    expect(await run("awk -F',' 'NR>1 {print NR-1\": \"$2}' users.csv")).toBe('1: kim\n2: lee\n3: park')
    expect(await run("awk '{print $NF}' access.log | head -2")).toBe('12\n340')
    expect(await run("awk '{print NF}' access.log | head -1")).toBe('5')
  })

  it('조건: 정규식 · 숫자 비교 · 같음', async () => {
    expect(await run("awk '/POST/' access.log")).toBe('10.0.0.1 POST /api/login 200 45')
    expect(await run("awk '$4 >= 400 {print $3}' access.log")).toBe('/api/dust\n/api/weather')
    expect(await run('awk \'$1 == "10.0.0.3"\' access.log')).toBe('10.0.0.3 GET /api/dust 200 9')
    expect(await run("awk '$5 > 100' access.log")).toBe('10.0.0.2 GET /api/dust 500 340') // 340 > 100 은 숫자로
  })

  it('합계 · 평균 · 개수 (END)', async () => {
    expect(await run("awk '{s += $5} END {print s}' access.log")).toBe('409')
    expect(await run("awk '{s += $5; n++} END {print s/n}' access.log")).toBe('81.8')
    expect(await run('awk \'BEGIN {print "start"} END {print NR}\' access.log')).toBe('start\n5')
    expect(await run("awk '{s += $5; n++} END {print int(s/n)}' access.log")).toBe('81')
    expect(await run("awk '{print length($3)}' access.log | head -1")).toBe('9')
  })

  it('함수로도', () => {
    expect(runAwk(['a 1', 'b 2'], '{print $2 $1}')).toEqual(['1a', '2b'])
    expect(() => runAwk(['a'], '{print $1')).toThrow('missing }')
  })

  const LOG = ['a 10 ok', 'b 5 fail', 'a 30 fail', 'c 7 ok', 'b 1 ok']
  it('여러 조건: && || ! 과 괄호, 구간', () => {
    expect(runAwk(LOG, '$1 == "a" && $2 > 10')).toEqual(['a 30 fail'])
    expect(runAwk(LOG, '($1 == "a" || $1 == "b") && $3 !~ /ok/ {print $2}')).toEqual(['5', '30'])
    expect(runAwk(LOG, '!/ok/ {n++} END {print n + 0}')).toEqual(['2'])
    expect(runAwk(LOG, '$2 == 5, $2 == 7 {print $1}')).toEqual(['b', 'a', 'c'])
    expect(runAwk(LOG, 'NR % 2 == 0 {print NR, $1}')).toEqual(['2 b', '4 c'])
  })

  it('배열로 묶어 세기, for · in · delete', () => {
    // Two files: NR == FNR holds only in the first one.
    expect(
      runAwk(
        ['b', 'x 1', 'b 2'],
        'NR == FNR {want[$1] = 1; next} $1 in want {print FILENAME, FNR, $2}',
        undefined,
        {},
        [
          { name: 'one', from: 0 },
          { name: 'two', from: 1 },
        ],
      ),
    ).toEqual(['two 2 2'])
    expect(runAwk(LOG, '{s[$1] += $2} END {for (k in s) print k, s[k]}')).toEqual(['a 40', 'b 6', 'c 7'])
    expect(runAwk(LOG, '!seen[$1]++ {print $1}')).toEqual(['a', 'b', 'c'])
    expect(runAwk(LOG, '{l[NR] = $1} END {for (i = NR; i > 0; i--) printf "%s", l[i]; print ""}')).toEqual(['bcaba'])
    expect(runAwk(LOG, '{c[$1]++} END {delete c["a"]; print length(c), ("a" in c), ("b" in c)}')).toEqual(['2 0 1'])
    expect(runAwk(LOG, '{c[$1, $3]++} END {print c["a", "ok"], c["b", "ok"]}')).toEqual(['1 1'])
  })

  it('if · else · while · next · exit · ?:', () => {
    expect(runAwk(LOG, '{ if ($2 > m) { m = $2; who = $1 } } END { print who, m }')).toEqual(['a 30'])
    expect(runAwk(LOG, '{ if ($3 == "ok") a++; else b++ } END { print a, b }')).toEqual(['3 2'])
    expect(runAwk(LOG, '$3 == "fail" {next} {print $1}')).toEqual(['a', 'c', 'b'])
    expect(runAwk(LOG, 'NR == 3 {exit} {print $1} END {print "끝"}')).toEqual(['a', 'b', '끝'])
    expect(runAwk(['5'], '{ while ($1 > 0) { s = s $1; $1-- } print s }')).toEqual(['54321'])
    expect(runAwk(LOG, '{print ($2 >= 10 ? "큼" : "작음")}')).toEqual(['큼', '작음', '큼', '작음', '작음'])
    expect(() => runAwk(['a'], '{ while (1) x++ }')).toThrow('끝나지 않아')
  })

  it('문자열 함수 · printf · 필드 고치기 · OFS', () => {
    expect(runAwk(['kim@a.io'], '{ split($0, p, "@"); print toupper(p[1]), index($0, "@") }')).toEqual(['KIM 4'])
    expect(runAwk(['2026-03-02'], '{ print substr($0, 1, 7); gsub(/-/, "/"); print }')).toEqual([
      '2026-03',
      '2026/03/02',
    ])
    expect(runAwk(['a b c'], 'BEGIN {OFS = ","} {$2 = "x"; print}')).toEqual(['a,x,c'])
    expect(runAwk(['a 3'], '{ printf "%-4s|%5.1f|%03d\\n", $1, $2, $2 }')).toEqual(['a   |  3.0|003'])
    expect(awkFormat('%d%% %s', ['12.9', 'ok'])).toBe('12% ok')
    expect(runAwk(['a:b'], '{print $2}', ':')).toEqual(['b'])
    expect(runAwk(['5', '50'], '$1 > min', undefined, { min: '9' })).toEqual(['50'])
  })

  it('앞 줄의 값과 비교하고, 모르는 것은 조용히 틀리지 않는다', () => {
    expect(runAwk(['1 s', '9 e', '12 s'], '$2 == "s" {t = $1} $2 == "e" && $1 - t > 5 {print $1 - t}')).toEqual(['8'])
    expect(() => runAwk(['a'], '{print $1 > "out.txt"}')).toThrow('파일에 쓰기는 없어요')
    expect(() => runAwk(['a'], '{getline x}')).toThrow('syntax error')
    expect(() => runAwk(['a'], '$1 = = 2')).toThrow('syntax error')
  })
})

describe('diff', () => {
  beforeEach(async () => {
    await t.ws.disk.writeText(`${HOME}/v1.txt`, 'a\nb\nc\nd\n')
    await t.ws.disk.writeText(`${HOME}/v2.txt`, 'a\nB\nc\nd\ne\n')
  })

  it('기본 형식: 바뀜 c · 더함 a · 지움 d', async () => {
    expect(await run('diff v1.txt v2.txt')).toBe('2c2\n< b\n---\n> B\n4a5\n> e')
    expect(await run('diff v2.txt v1.txt')).toBe('2c2\n< B\n---\n> b\n5d4\n< e')
    expect(await run('diff v1.txt v1.txt')).toBe('')
  })

  it('-u 는 git diff 와 같은 모양', async () => {
    expect(await run('diff -u v1.txt v2.txt')).toBe('--- v1.txt\n+++ v2.txt\n@@ -1,4 +1,5 @@\n a\n-b\n+B\n c\n d\n+e')
  })

  it('떨어진 변경은 hunk 가 나뉜다', () => {
    const a = Array.from({ length: 20 }, (_, i) => `l${i + 1}`)
    const b = [...a]
    b[1] = 'X'
    b[17] = 'Y'
    const out = unifiedDiff(a, b)
    expect(out.filter((l) => l.startsWith('@@'))).toEqual(['@@ -1,5 +1,5 @@', '@@ -15,6 +15,6 @@'])
    expect(normalDiff(['a'], [])).toEqual(['1d0', '< a'])
    expect(normalDiff([], ['a'])).toEqual(['0a1', '> a'])
  })
})

describe('파일 명령: find · tree · mv · touch · rm -r · rmdir', () => {
  it('find: -name · -type · 경로', async () => {
    expect(await run('find logs')).toBe('logs\nlogs/a.log\nlogs/note.txt\nlogs/old\nlogs/old/b.log')
    expect(await run('find . -name "*.log"')).toBe('./access.log\n./logs/a.log\n./logs/old/b.log')
    expect(await run('find logs -type d')).toBe('logs\nlogs/old')
    expect(await run('find logs -type f -name "*.txt"')).toBe('logs/note.txt')
    expect(await run('find nope')).toBe("find: 'nope': 그런 파일이나 디렉터리가 없습니다")
    expect(await run('find . -size 1k')).toBe("find: unknown predicate `-size'")
  })

  it('find 는 저장소의 .git 속은 보여 주지 않는다', async () => {
    await seedCommuteApp(t.ws.disk)
    const out = await run(`find ${REPO_DIR}`)
    expect(out).not.toContain('.git')
    expect(out).toContain('DustGrade.java')
  })

  it('tree: 가지 모양과 개수', async () => {
    expect(await run('tree logs')).toBe('logs\n├── a.log\n├── note.txt\n└── old\n    └── b.log\n\n1 directory, 3 files')
  })

  it('mv: 이름 바꾸기 · 폴더 안으로 · 여러 개', async () => {
    await run('mv names.txt people.txt')
    expect(await t.ws.disk.exists(`${HOME}/names.txt`)).toBe(false)
    expect(await read('people.txt')).toContain('park')
    await run('mv people.txt nums.txt logs')
    expect(await run('ls logs')).toBe('a.log  note.txt  nums.txt  old/  people.txt')
    await run('mv logs/old archive')
    expect(await run('find archive')).toBe('archive\narchive/b.log')
    expect(await run('mv ghost.txt x')).toBe("mv: 'ghost.txt'를 옮길 수 없음: 그런 파일이나 디렉터리가 없습니다")
    expect(await run('mv access.log users.csv nowhere')).toBe("mv: 대상 'nowhere'은 디렉터리가 아닙니다")
  })

  it('touch: 없으면 빈 파일, 있으면 그대로', async () => {
    await run('touch new.txt names.txt')
    expect(await read('new.txt')).toBe('')
    expect(await read('names.txt')).toContain('kim')
  })

  it('rm 은 폴더를 -r 없이는 지우지 않고, rmdir 은 빈 폴더만', async () => {
    expect(await run('rm logs')).toBe("rm: 'logs'를 지울 수 없음: 디렉터리입니다 (폴더째 지우려면 rm -r)")
    expect(await run('rmdir logs')).toBe("rmdir: 'logs' 삭제 실패: 디렉터리가 비어 있지 않습니다")
    expect(await run('rm -f ghost.txt')).toBe('')
    expect(await run('rm -r ~')).toBe("rm: '~'는 지금 쓰고 있는 폴더라 지울 수 없어요")
    await run('rm -rf logs')
    expect(await t.ws.disk.exists(`${HOME}/logs`)).toBe(false)
    await run('mkdir empty')
    await run('rmdir empty')
    expect(await t.ws.disk.exists(`${HOME}/empty`)).toBe(false)
  })
})

describe('less · wc · xargs', () => {
  it('less 는 내용을 한 번에 보여 준다', async () => {
    expect(await run('less names.txt')).toContain('kim\nlee')
  })

  it('wc: -l · -w · -c · 옵션 없이 셋 다', async () => {
    expect(await run('wc -l names.txt')).toBe('6 names.txt')
    expect(await run('wc -w access.log')).toBe('25 access.log')
    expect(await run('wc -c names.txt')).toBe('25 names.txt')
    expect(await run('wc names.txt')).toBe('6 6 25 names.txt')
    expect(await run('cat names.txt | wc -l')).toBe('6')
  })

  it('xargs: 앞 결과를 인자로 · -n · -I', async () => {
    expect(await run('find logs -name "*.log" | xargs wc -l')).toBe('1 logs/a.log\n1 logs/old/b.log\n2 total')
    expect(await run('echo a b c | xargs -n 1 echo x')).toBe('x a\nx b\nx c')
    await run('find logs -name "*.log" | xargs rm')
    expect(await run('find logs -name "*.log"')).toBe('')
    await run('echo note | xargs -I {} cp logs/{}.txt logs/{}.bak')
    expect(await run('ls logs')).toBe('note.bak  note.txt  old/')
  })
})

describe('grep 추가 옵션', () => {
  it('-o 는 맞은 부분만, -w 는 낱말 전체만', async () => {
    expect(await run("grep -o '/api/[a-z]*' access.log | sort | uniq -c")).toBe(
      '      3 /api/dust\n      1 /api/login\n      1 /api/weather',
    )
    expect(await run('grep -c -w kim names.txt')).toBe('3')
    expect(await run('grep -w ki names.txt')).toBe('')
  })

  it('파일이 여럿이면 줄 앞에 파일 이름, -l 은 파일 이름만', async () => {
    expect(await run('grep kim names.txt users.csv')).toBe(
      'names.txt:kim\nnames.txt:kim\nnames.txt:kim\nusers.csv:1,kim,data',
    )
    expect(await run('grep -c kim names.txt users.csv')).toBe('names.txt:3\nusers.csv:1')
    expect(await run('grep -l kim names.txt users.csv nums.txt')).toBe('names.txt\nusers.csv')
    expect(await run('grep -L kim names.txt users.csv nums.txt')).toBe('nums.txt')
  })

  it('-r 은 폴더 안 모든 파일을 (.git 은 빼고)', async () => {
    expect(await run('grep -r b logs')).toBe('logs/old/b.log:b')
    expect(await run('grep -rn a logs')).toBe('logs/a.log:1:a')
    await seedCommuteApp(t.ws.disk)
    t.ws.cwd = REPO_DIR
    expect(await run('grep -rl "pm10 <= 80"')).toBe('src/DustGrade.java')
  })
})

describe('cd 붙여 쓰기', () => {
  it('cd.. · cd~ · cd/ 도 cd 로 받고, 띄어 쓰는 법을 알려 준다', async () => {
    await run('cd logs/old')
    expect(await run('cd..')).toContain('cd ..')
    expect(t.ws.cwd).toBe(`${HOME}/logs`)
    await run('cd~')
    expect(t.ws.cwd).toBe(HOME)
    await run('cd/home')
    expect(t.ws.cwd).toBe('/home')
    await run('cd~/logs')
    expect(t.ws.cwd).toBe(`${HOME}/logs`)
  })
})

describe('ls 를 파이프로', () => {
  it('파이프 · 파일로 보내면 한 줄에 이름 하나 (화면은 그대로)', async () => {
    expect(await run('ls logs | wc -l')).toBe('3')
    expect(await run('ls logs | grep log')).toBe('a.log')
    await run('ls logs > list.txt')
    expect(await read('list.txt')).toBe('a.log\nnote.txt\nold\n')
    expect(await run('ls logs')).toBe('a.log  note.txt  old/')
  })
})

describe('스크립트에 넘긴 값', () => {
  it('$1 · ${2} · $@ · $# 는 넘긴 값, 없으면 빈 글자. 작은따옴표 안에서는 그대로', async () => {
    await t.ws.disk.writeText(
      `${HOME}/day.sh`,
      `echo "하루 $1 / \${2} / $# 개 / $@"\necho '$1' 그대로\nawk -F, '{print $2}' users.csv\nbash inner.sh 안쪽\necho 다시 $1\n`,
    )
    await t.ws.disk.writeText(`${HOME}/inner.sh`, 'echo $1 [$2]\n')
    expect(await run('bash day.sh 2026-08-17 b')).toBe(
      '하루 2026-08-17 / b / 2 개 / 2026-08-17 b\n$1 그대로\nname\nkim\nlee\npark\n안쪽 []\n다시 2026-08-17',
    )
    expect(await run('echo [$1]')).toBe('[]')
  })
})

describe('여러 파일 · 폴더를 한 번에, 진짜 종료 코드', () => {
  it('ls 는 폴더마다 이름을 붙여 보여 주고, head · tail 은 파일마다 ==> 이름 <==', async () => {
    expect(await run('ls logs logs/old')).toBe('logs:\na.log  note.txt  old/\n\nlogs/old:\nb.log')
    expect(await run('ls names.txt logs/old')).toBe('names.txt\n\nlogs/old:\nb.log')
    expect(await run('head -1 names.txt nums.txt')).toBe('==> names.txt <==\nkim\n\n==> nums.txt <==\n10')
    expect(await run('tail -n 1 names.txt nums.txt')).toBe('==> names.txt <==\nkim\n\n==> nums.txt <==\n-3')
    expect(await run('head -1 names.txt')).toBe('kim')
  })

  it('$? 는 명령이 낸 번호 그대로 (없는 명령은 127)', async () => {
    await run('nosuchcmd')
    expect(await run('echo $?')).toBe('127')
    await run('curl -sf http://localhost:1/none')
    expect(await run('echo $?')).toBe('7')
    await run('ls logs')
    expect(await run('echo $?')).toBe('0')
  })
})

describe('업무를 풀다가 막혔던 것들', () => {
  it('$(( )): 정수 셈', async () => {
    expect(await run('echo $((15 * 50)) $(((7 - 1) / 4)) $((2 ** 5 % 7))')).toBe('750 1 4')
    await run('n=3')
    expect(await run('echo $((n + 1)) $(($n * 2))')).toBe('4 6')
    expect(await run('echo $((100 - $(wc -l < nums.txt)))')).toBe('96')
    expect(await run('echo $((1 / 0))')).toContain('0 으로 나누기')
  })

  it('for: 한 줄로, 파일과 다음 명령으로, 스크립트에서는 여러 줄로', async () => {
    expect(await run('for x in a b; do echo "[$x]"; done')).toBe('[a]\n[b]')
    await run('for x in $(sort -u names.txt); do grep -c $x names.txt; done > counts.txt')
    expect(await read('counts.txt')).toBe('3\n2\n1\n')
    expect(await run('for x in b a; do echo $x; done | sort')).toBe('a\nb')
    await t.ws.disk.writeText(
      `${HOME}/each.sh`,
      'for f in *.csv\ndo\n  # 하나씩\n  echo $f\n  wc -l < $f\ndone\necho 끝\n',
    )
    expect(await run('bash each.sh')).toBe('users.csv\n4\n끝')
  })

  it('grep -f: 파일에 적힌 것들을 찾는다', async () => {
    await t.ws.disk.writeText(`${HOME}/want.txt`, 'lee\npark\n')
    expect(await run('grep -f want.txt users.csv')).toBe('2,lee,infra\n3,park,data')
    expect(await run('grep -c -f want.txt names.txt')).toBe('3')
    expect(await run('grep -vf want.txt names.txt | sort -u')).toBe('kim')
    await t.ws.disk.writeText(`${HOME}/none.txt`, '')
    expect(await run('grep -f none.txt users.csv')).toBe('')
  })

  it('sed -E · awk \\047 · psql -F', async () => {
    expect(await run("sed -E '/^(kim|lee)$/d' names.txt")).toBe('park')
    expect(await run("echo a12b | sed -E 's/([0-9]+)/<\\1>/'")).toBe('a<12>b')
    expect(runAwk(['kim'], '{print "\\047" $1 "\\x27"}')).toEqual(["'kim'"])
    expect(await run(`psql -At -F ' ' -c "SELECT 1, 'a'"`)).toBe('1 a')
  })

  it('sed: 명령 여러 개, 줄 넣기 · 바꾸기', async () => {
    expect(await run("sed 's/kim/K/; s/lee/L/; /park/d' names.txt")).toBe('K\nL\nK\nL\nK')
    expect(await run("sed -e 's/kim/K/' -e 's/K/Q/' names.txt | head -1")).toBe('Q')
    expect(await run("sed -n '2p; 4p' names.txt")).toBe('lee\npark')
    expect(await run("sed '1a 다음' names.txt | head -2")).toBe('kim\n다음')
    expect(await run("sed '1i 앞' names.txt | head -2")).toBe('앞\nkim')
    expect(await run("sed '1c 새 줄' names.txt | head -2")).toBe('새 줄\nlee')
  })

  it('grep -A · -B · -C: 앞뒤 줄도', async () => {
    expect(await run('grep -A1 lee users.csv')).toBe('2,lee,infra\n3,park,data')
    expect(await run('grep -n -B 1 lee users.csv')).toBe('2-1,kim,data\n3:2,lee,infra')
    expect(await run('grep -C 1 -n lee names.txt')).toBe('1-kim\n2:lee\n3-kim\n4-park\n5:lee\n6-kim')
    expect(await run('grep -A 1 -e kim nums.txt')).toBe('')
  })

  it('grep 의 기본 패턴: 괄호는 글자, \\| 는 또는. -E 는 거꾸로. -e 는 여러 개', async () => {
    await t.ws.disk.writeText(`${HOME}/kern.log`, 'Killed process 31 (order) x\nWARN disk\nERROR a|b\nok 1.5\n')
    expect(await run("grep -o '([a-z]*)' kern.log")).toBe('(order)')
    expect(await run("grep 'WARN\\|ERROR' kern.log")).toBe('WARN disk\nERROR a|b')
    expect(await run("grep -E 'WARN|ERROR' kern.log")).toBe('WARN disk\nERROR a|b')
    expect(await run("grep 'a|b' kern.log")).toBe('ERROR a|b')
    expect(await run("grep -Eo '\\([a-z]+\\)' kern.log")).toBe('(order)')
    expect(await run('grep -c -e WARN -e ERROR kern.log')).toBe('2')
    expect(await run("grep -o '[[:digit:]]\\+' kern.log")).toBe('31\n1\n5')
    expect(await run("grep -F '1.5' kern.log")).toBe('ok 1.5')
    expect(await run('grep -q -e WARN kern.log && echo 있음')).toBe('있음')
  })

  it('이름=$(명령): 빈칸이 있어도 통째로 값이 된다', async () => {
    expect(await run('a=$(echo 1 2 3); echo $a')).toBe('1 2 3')
    expect(await run('b="$(sort -u names.txt | paste -sd\' \')"; echo $b')).toBe('kim lee park')
    expect(await run("c=x$(echo 'p|q r')y; echo $c")).toBe('xp|q ry')
    expect(await run('export d=$(echo 1 2); echo $d')).toBe('1 2')
    expect(await run('for w in $(echo 1 2); do echo n$w; done')).toBe('n1\nn2')
  })

  it('paste: 옆으로 붙이기 · 한 줄로', async () => {
    expect(await run('sort -u names.txt | paste -sd,')).toBe('kim,lee,park')
    expect(await run('head -2 names.txt > a; head -3 nums.txt > b; paste -d : a b')).toBe('kim:10\nlee:9\n:100')
  })

  it('큰따옴표 안의 \\" 와 \\$ 는 글자다', async () => {
    expect(await run('echo "a \\"b|c\\" > d" | tr a A')).toBe('A "b|c" > d')
    expect(await run('n=3; echo "\\$n 은 $n"')).toBe('$n 은 3')
    expect(await run(`awk -F, "NR==2 {print \\$2}" users.csv`)).toBe('kim')
  })

  it('! 명령: 거꾸로 (CI 의 "없어야 통과")', async () => {
    expect(await run("! grep -E '=$' names.txt; echo $?")).toBe('0')
    expect(await run('! grep -q kim names.txt || echo found')).toBe('found')
  })

  it('grep -- 뒤는 옵션이 아니다 · /tmp 는 언제나 있다', async () => {
    await t.ws.disk.writeText(`${HOME}/pay.csv`, 'a,300\na,-300\nb,-i\n')
    expect(await run('grep -- -300 pay.csv')).toBe('a,-300')
    expect(await run('grep -c -- - pay.csv')).toBe('2')
    expect(await run('echo hi > /tmp/a.txt; cat /tmp/a.txt')).toBe('hi')
  })

  it('tac 은 거꾸로, printf 는 형식대로 (값이 남으면 되풀이)', async () => {
    await t.ws.disk.writeText(`${HOME}/abc.txt`, 'a\nb\nc\n')
    expect(await run('tac abc.txt')).toBe('c\nb\na')
    expect(await run("printf '%s=%d\\n' a 1 b 2")).toBe('a=1\nb=2')
    expect(await run("printf '%05.1f%%\\n' 3.14159")).toBe('003.1%')
    expect(await run("printf 'x\\ty\\n' > t.txt; cat t.txt | cut -f2")).toBe('y')
  })
})
