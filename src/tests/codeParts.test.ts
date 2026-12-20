import { describe, expect, it } from 'vitest'
import { codeParts } from '../text/codeParts'

const vars = (code: string, inline = true) => codeParts(code, inline).flatMap((p) => (p.kind === 'var' ? [p.t] : []))
const comments = (code: string) => codeParts(code).flatMap((p) => (p.kind === 'comment' ? [p.t] : []))

describe('코드 안 강조 (codeParts)', () => {
  it('바꿔 쓸 곳: <이름> · … · $VAR · 따옴표 밖 한글', () => {
    expect(vars('git revert <해시>')).toEqual(['<해시>'])
    expect(vars('echo 해시 > ~/oncall/api/cause.txt')).toEqual(['해시'])
    expect(vars('gh run view 번호 --log')).toEqual(['번호'])
    expect(vars("echo '- 영향: …' >> update.md")).toEqual(['…'])
    expect(vars('echo $HOME ${USER}')).toEqual(['$HOME', '${USER}'])
    expect(vars('airflow dags backfill <dag> -s 시작 -e 끝')).toEqual(['<dag>', '시작', '끝'])
  })

  it('코드 블록에서는 한글이 내용이라 그대로 (<…> · $VAR 만)', () => {
    expect(vars('## 회의록\n- 참석: <이름>', false)).toEqual(['<이름>'])
  })

  it('따옴표 안 한글 · 제네릭 · 리다이렉트 · 명령 치환은 그대로', () => {
    expect(vars("git commit -m 'fix: 미세먼지 기준'")).toEqual([])
    expect(vars('List<Arrival> list = new ArrayList<>();')).toEqual([])
    expect(vars('sort < in.txt > out.txt')).toEqual([])
    expect(vars('tar -czf app-$(date +%F).tar.gz *.log')).toEqual([])
    expect(vars('fix: 버스 도착 캐시 10초로 단축')).toEqual([])
    expect(vars('탐색')).toEqual([])
    expect(vars('db.users.find({ email: { $exists: true } })')).toEqual([])
    expect(vars('File "app.py", line 3, in <module>', false)).toEqual([])
  })

  it('주석: 줄 맨 앞이나 두 칸 띄운 뒤의 # · -- · //, 따옴표 안은 아님', () => {
    expect(comments('pytest -v -p randomly   # 순서를 섞어서')).toEqual(['# 순서를 섞어서'])
    expect(comments('-- 지난달 주문\nSELECT 1;')).toEqual(['-- 지난달 주문'])
    expect(comments('echo "# 제목" > README.md')).toEqual([])
    expect(comments('git checkout -- file.txt')).toEqual([])
    expect(comments('#!/bin/bash')).toEqual([])
    // A comment's Korean is not a part to replace.
    expect(vars('ls -a  # 숨은 파일까지')).toEqual([])
  })

  it('코드 블록: 따옴표는 문자열, 예약어는 굵게 (옵션 · 속성은 아님)', () => {
    const kinds = (code: string, kind: string) => codeParts(code).flatMap((p) => (p.kind === kind ? [p.t] : []))
    expect(kinds("SELECT name FROM t WHERE dt = '2026-03-01'", 'keyword')).toEqual(['SELECT', 'FROM', 'WHERE'])
    expect(kinds("SELECT name FROM t WHERE dt = '2026-03-01'", 'string')).toEqual(["'2026-03-01'"])
    expect(kinds('ls -a in.txt && x.from', 'keyword')).toEqual(['in'])
    expect(kinds('SELECT 1', 'keyword').length).toBe(1)
    expect(codeParts('SELECT 1', true).some((p) => p.kind === 'keyword')).toBe(false)
  })

  it('조각을 이으면 원래 글', () => {
    const code = 'cd ~/skew\nduckdb -c "SELECT <열> FROM \'a.csv\'"  # 보기\n'
    expect(
      codeParts(code)
        .map((p) => p.t)
        .join(''),
    ).toBe(code)
  })
})
