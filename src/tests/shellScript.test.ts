import { beforeEach, describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { parseScript, statements } from '../terminal/script'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
const write = (name: string, text: string) => t.ws.disk.writeText(`${HOME}/${name}`, text)
const run = async (line: string) => {
  const from = t.output.length
  await t.shell.run(line)
  return plainText(t.output.slice(from).join('')).trim()
}
/** Save the lines as a script and run it. */
const script = async (text: string, args = '') => {
  await write('s.sh', text)
  return run(`bash s.sh ${args}`)
}

beforeEach(async () => {
  t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  t.ws.cwd = HOME
  await write('sales.csv', 'id,amount\n1,100\n2,-5\n3,30\n')
  await write('empty.csv', '')
})

describe('if', () => {
  it('[ ] · [[ ]] · 명령의 답으로 갈라진다', async () => {
    expect(await run('if [ -f sales.csv ]; then echo 있음; else echo 없음; fi')).toBe('있음')
    expect(await run('if [ -s empty.csv ]; then echo 있음; else echo 비었음; fi')).toBe('비었음')
    expect(await run('if grep -q 999 sales.csv; then echo 있음; elif [ 3 -gt 2 ]; then echo 둘; fi')).toBe('둘')
    expect(await run('if ! [ -d nowhere ]; then echo 없음; fi')).toBe('없음')
    expect(await run('f=sales.csv; if [[ $f == *.csv && -s $f ]]; then echo csv; fi')).toBe('csv')
    expect(await run('if [ 1 -eq 2 ]; then echo x; fi; echo $?')).toBe('0')
    expect(await run('[ -f nowhere ] || echo 없음')).toBe('없음')
    expect(await run('[[ 2026-04-16 =~ ^[0-9]{4}-[0-9]{2} ]] && echo 날짜')).toBe('날짜')
  })

  it('빈 변수를 따옴표 없이 쓰면 bash 처럼 틀렸다고 한다', async () => {
    expect(await run('if [ $x = a ]; then echo 같음; else echo 다름; fi')).toMatch(/단항 연산자[\s\S]*다름/)
    expect(await run('if [ "$x" = a ]; then echo 같음; else echo 다름; fi')).toBe('다름')
    expect(await run('[ a -gt 3 ]; echo $?')).toMatch(/정수[\s\S]*2$/)
    expect(await run('[ -f sales.csv; echo $?')).toMatch(/2$/)
  })
})

describe('while · until · for', () => {
  it('세고, 멈추고, 건너뛴다', async () => {
    expect(await run('n=1; while [ $n -le 3 ]; do echo $n; n=$((n + 1)); done')).toBe('1\n2\n3')
    expect(await run('i=0; until (( i >= 2 )); do echo $i; (( i++ )); done')).toBe('0\n1')
    expect(await run('for x in 1 2 3 4; do if [ $x = 2 ]; then continue; fi; [ $x = 4 ] && break; echo $x; done')).toBe(
      '1\n3',
    )
    expect(await run('for a in 1 2; do for b in x y; do echo $a$b; done; done | sort -r')).toBe('2y\n2x\n1y\n1x')
    expect(await run('while true; do n=1; done')).toContain('끝나지 않아서')
  })

  it('read: 파일과 앞 명령의 줄을 하나씩', async () => {
    expect(await run('while IFS=, read -r id amount; do echo "$id:$amount"; done < sales.csv')).toBe(
      'id:amount\n1:100\n2:-5\n3:30',
    )
    await run('tail -n +2 sales.csv | while read line; do echo "줄 $line"; done > out.txt')
    expect(await t.ws.disk.readText(`${HOME}/out.txt`)).toBe('줄 1,100\n줄 2,-5\n줄 3,30\n')
    expect(await run('read x')).toContain('기다리지 않아요')
    // 파이프 뒤의 반복은 따로 뜬 셸이라 바꾼 값이 남지 않는다. 줄바꿈 없이 끝난 마지막 줄은 read 가 끝이라고 한다.
    expect(await run('n=0; cat sales.csv | while read l; do n=$((n + 1)); done; echo $n')).toBe('0')
    expect(await run('n=0; while read l; do n=$((n + 1)); done < sales.csv; echo $n')).toBe('4')
    await write('cut.txt', 'a\nb')
    expect(await run('while read l; do echo $l; done < cut.txt; echo "[$l]"')).toBe('a\n[b]')
  })

  it('프롬프트: 끝나지 않은 줄은 > 로 이어서 받고, Ctrl+C 로 버린다', async () => {
    expect(await run('for x in a b')).toBe('')
    expect(await t.shell.prompt()).toBe('> ')
    await run('do echo $x')
    expect(await run('done')).toBe('a\nb')
    await run('if true')
    t.shell.cancel()
    expect(await t.shell.prompt()).toContain('$ ')
    expect(await run('echo hi')).toBe('hi')
  })
})

describe('스크립트', () => {
  it('여러 줄 if · while 과 인자 확인', async () => {
    const text = [
      '#!/bin/bash',
      'set -euo pipefail',
      'if [ $# -lt 1 ]; then',
      '  echo "사용: $0 파일"',
      '  exit 2',
      'fi',
      'bad=0',
      'while IFS=, read -r id amount; do',
      '  # 첫 줄은 이름',
      '  if [ "$id" = "id" ]; then continue; fi',
      '  if [ "$amount" -lt 0 ]; then',
      '    echo "음수: $id"',
      '    bad=$((bad + 1))',
      '  fi',
      'done < "$1"',
      'echo "잘못된 줄 $bad"',
    ].join('\n')
    expect(await script(text, 'sales.csv')).toBe('음수: 2\n잘못된 줄 1')
    expect(await script(text)).toBe('사용: s.sh 파일')
    expect(await run('echo $?')).toBe('2')
  })

  it('set -e: 조건 안의 실패로는 멈추지 않고, 그냥 실패하면 멈춘다', async () => {
    expect(await script('set -e\nif grep -q 없음 sales.csv; then echo a; fi\nfalse || echo b\nfalse\necho c')).toBe('b')
    expect(await script('set -e\nfor x in 1 2; do\n  echo $x\n  false\ndone\necho 끝')).toBe('1')
    expect(await script('false\necho 끝')).toBe('끝')
  })

  it('set -u: 정한 적 없는 변수에서 멈춘다', async () => {
    expect(await script('set -u\necho 시작\necho $DAY\necho 끝')).toMatch(/^시작\s+bash: DAY: [^\n]*$/)
  })

  it('"$@" 는 빈칸이 든 값도 하나로, 닫지 않은 if 는 구문 오류', async () => {
    expect(await script('for f in "$@"; do echo "[$f]"; done', '"a b" c')).toBe('[a b]\n[c]')
    expect(await script('echo 1\nif true; then\necho 2')).toMatch(/^1\s+bash: 구문 오류/)
    expect(await run('done')).toContain("토큰 'done'")
  })
})

describe('따옴표와 *', () => {
  it('"$1"/*.csv 처럼 따옴표 밖의 * 는 파일 이름이 된다', async () => {
    await t.ws.disk.mkdirp(`${HOME}/my in`)
    await write('my in/강남 점.csv', 'x\n')
    expect(await script('for f in "$1"/*.csv; do\n  if [ -s "$f" ]; then echo "[$f]"; fi\ndone', '"my in"')).toBe(
      '[my in/강남 점.csv]',
    )
    expect(await run('echo "*.csv"')).toBe('*.csv')
    expect(await run('for f in my*; do [ -d $f ] && echo $f; done')).toContain('인수가 너무 많습니다')
  })
})

describe('변수', () => {
  it('정한 적 없는 이름은 빈 글자, :- 로 기본값', async () => {
    expect(await run('echo "[$없음][$NOPE]" [${NOPE}]')).toBe('[$없음][] []')
    expect(await run('echo ${DAY:-오늘}')).toBe('오늘')
    expect(await run('DAY="4월 16일"; copy=$DAY; echo "$copy ${#copy}"')).toBe('4월 16일 6')
    expect(await run("echo '$NOPE'")).toBe('$NOPE')
  })
})

describe('문법 읽기', () => {
  it('여러 줄을 한 덩어리로', () => {
    expect(statements('a\n# 말\nif x; then\n  y\nfi\nb \\\n  c')).toEqual(['a', 'if x; then\ny\nfi', 'b  c'])
    expect(parseScript('if true; then echo done; fi')).toHaveLength(1)
    expect(parseScript('while true; do')).toBeNull()
    expect(parseScript('echo "if; then" && echo for')).toHaveLength(2)
  })
})

describe('$( ) 안에서 난 오류', () => {
  it('화면에만 보이고 값에는 섞이지 않는다', async () => {
    expect(await run('N=$(nosuchtool); echo "[$N]"')).toMatch(/nosuchtool.*\n\[\]$/s)
  })
})
