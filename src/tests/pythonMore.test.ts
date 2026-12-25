import { describe, expect, it } from 'vitest'
import { runCell } from '../python/runner'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** python3 options, pytest, pip and the notebook kernel. */

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/py`)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/py`
  const screen = () => plainText(t.output.join(''))
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return screen()
  }
  return { ...t, disk, run }
}

const CALC = 'def add(a, b):\n    return a + b\n'
const TESTS = `from calc import add
import pytest

def test_add():
    assert add(1, 2) == 3

def test_wrong():
    assert add(1, 2) == 4

@pytest.mark.parametrize("a,b,want", [(1, 1, 2), (2, 3, 5)])
def test_many(a, b, want):
    assert add(a, b) == want

def test_raises():
    with pytest.raises(ZeroDivisionError):
        1 / 0

class TestCalc:
    def test_zero(self):
        assert add(0, 0) == 0
`

describe('python3 옵션 · pytest · pip', { timeout: 120_000 }, () => {
  it('python3 -V 와 -m 모듈 실행', async () => {
    const { run, disk } = await setup()
    expect(await run('python3 -V')).toMatch(/^Python 3\.\d+\.\d+/)
    await disk.writeText(`${HOME}/py/data.json`, '{"b": 1, "a": [1, 2]}')
    expect(await run('python3 -m json.tool data.json')).toContain('"a": [')
    expect(await run('python3 -m')).toContain('Argument expected')
  })

  it('/tmp 의 파일도 보이고, 거기에 쓴 것도 남는다', async () => {
    const { run, disk } = await setup()
    await disk.mkdirp('/tmp')
    await disk.writeText('/tmp/in.txt', '3\n4\n')
    await disk.writeText('/tmp/sum.py', "open('/tmp/out.txt', 'w').write(str(sum(map(int, open('/tmp/in.txt')))))\n")
    await run('python3 /tmp/sum.py')
    expect(await disk.readText('/tmp/out.txt')).toBe('7')
  })

  it('python3 -m unittest 가 테스트를 찾아 돌린다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/py/calc.py`, CALC)
    await disk.writeText(
      `${HOME}/py/test_unit.py`,
      'import unittest\nfrom calc import add\nclass T(unittest.TestCase):\n    def test_add(self):\n        self.assertEqual(add(2, 2), 4)\n',
    )
    const out = await run('python3 -m unittest')
    expect(out).toContain('Ran 1 test')
    expect(out).toContain('OK')
  })

  it('pytest 는 pytest 처럼 결과를 보여 주고, 실패한 비교의 값을 보여 준다', async () => {
    const { run, disk, ws } = await setup()
    await disk.writeText(`${HOME}/py/calc.py`, CALC)
    await disk.writeText(`${HOME}/py/test_calc.py`, TESTS)
    const out = await run('pytest')
    expect(out).toContain('test session starts')
    expect(out).toContain('collected 6 items')
    expect(out).toMatch(/test_calc\.py \.F\.\.\.\.\s+\[100%\]/)
    expect(out).toContain('FAILURES')
    expect(out).toContain('E       assert 3 == 4')
    expect(out).toContain('+  where 3 = add(1, 2)')
    expect(out).toContain('FAILED test_calc.py::test_wrong - assert 3 == 4')
    expect(out).toMatch(/1 failed, 5 passed in [\d.]+s/)
    expect(ws.pythonRuns.at(-1)).toEqual({ script: `${HOME}/py/test_calc.py`, exitCode: 1 })
  })

  it('pytest -v · -k · -q · 파일::이름', async () => {
    const { run, disk, ws } = await setup()
    await disk.writeText(`${HOME}/py/calc.py`, CALC)
    await disk.writeText(`${HOME}/py/test_calc.py`, TESTS)
    expect(await run('pytest -v -k many')).toContain('test_calc.py::test_many[1-1-2] PASSED')
    const q = await run('pytest -q -k "not wrong"')
    expect(q).toMatch(/5 passed, 1 deselected in/)
    expect(ws.pythonRuns.at(-1)!.exitCode).toBe(0)
    expect(await run('pytest test_calc.py::TestCalc')).toMatch(/1 passed in/)
    expect(await run('python3 -m pytest -x')).toContain('stopping after 1 failures')
  })

  it('pytest 고정 값(fixture), tmp_path, capsys, 모아 오기 오류', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/py/conftest.py`, 'import pytest\n@pytest.fixture\ndef rows():\n    yield [1, 2, 3]\n')
    await disk.writeText(
      `${HOME}/py/test_fx.py`,
      'def test_rows(rows):\n    assert sum(rows) == 6\n\ndef test_tmp(tmp_path):\n    p = tmp_path / "a.txt"\n    p.write_text("x")\n    assert p.read_text() == "x"\n\ndef test_out(capsys):\n    print("hi")\n    assert capsys.readouterr().out == "hi\\n"\n',
    )
    expect(await run('pytest -q')).toMatch(/3 passed in/)
    await disk.writeText(`${HOME}/py/test_bad.py`, 'def test_x(:\n    pass\n')
    const bad = await run('pytest')
    expect(bad).toContain('ERROR collecting test_bad.py')
    expect(bad).toContain('SyntaxError')
  })

  it('테스트가 없으면 no tests ran', async () => {
    const { run } = await setup()
    expect(await run('pytest')).toContain('no tests ran')
  })

  it('pip 은 설치된 것을 보여 주고 설치는 막혀 있다', async () => {
    const { run } = await setup()
    expect(await run('pip --version')).toMatch(/^pip [\d.]+ from/)
    expect(await run('pip list')).toContain('pytest')
    expect(await run('pip show pytest')).toContain('Name: pytest')
    const out = await run('pip install requests')
    expect(out).toContain('No matching distribution found for requests')
    expect(await run('python3 -m pip install pandas')).toContain('for pandas')
  })
})

describe('노트북 커널', { timeout: 120_000 }, () => {
  it('셀 사이에 변수가 남고, 마지막 식의 값을 돌려준다', async () => {
    const disk = freshDisk()
    const cwd = HOME
    const a = await runCell(disk, { code: 'x = 41\nrows = [1, 2, 3]', cwd, reset: true })
    expect(a.cell!.fresh).toBe(true)
    expect(a.cell!.result).toBeNull()
    const b = await runCell(disk, { code: 'print("hi")\nx + 1', cwd })
    expect(b.stdout).toBe('hi\n')
    expect(b.cell!.result).toBe('42')
    expect(b.cell!.fresh).toBe(false)
    expect(b.cell!.vars.map((v) => v.name)).toEqual(['x', 'rows'])
    expect(b.cell!.vars.find((v) => v.name === 'rows')).toMatchObject({ type: 'list', size: 3 })
  })

  it('오류는 셀 번호와 줄을 보여 주고, 다시 시작하면 변수가 사라진다', async () => {
    const disk = freshDisk()
    await runCell(disk, { code: 'y = 1', cwd: HOME, reset: true })
    const err = await runCell(disk, { code: 'z = 2\n1 / 0', cwd: HOME })
    expect(err.exitCode).toBe(1)
    expect(err.stderr).toContain('ZeroDivisionError')
    expect(err.stderr).toMatch(/In \[2\]>", line 2/)
    const r = await runCell(disk, { code: 'y', cwd: HOME, reset: true })
    expect(r.stderr).toContain("NameError: name 'y' is not defined")
  })

  it('셀이 쓴 파일은 디스크에 남고, 고친 모듈을 다시 읽는다', async () => {
    const disk = freshDisk()
    await disk.mkdirp(HOME)
    await disk.writeText(`${HOME}/m.py`, 'V = 1\n')
    await runCell(disk, { code: 'import m\nopen("out.txt", "w").write(str(m.V))', cwd: HOME, reset: true })
    expect(await disk.readText(`${HOME}/out.txt`)).toBe('1')
    await disk.writeText(`${HOME}/m.py`, 'V = 2\n')
    expect((await runCell(disk, { code: 'import m\nm.V', cwd: HOME })).cell!.result).toBe('2')
  })
})

describe('Python 앱', () => {
  it('노트북은 # %% 표시가 있는 .py 로 저장되고 다시 열린다', async () => {
    const { fromPercentScript, toPercentScript } = await import('../python/kernel')
    const text = toPercentScript(['x = 1', 'print(x)\n'])
    expect(text).toBe('# %%\nx = 1\n\n# %%\nprint(x)\n')
    expect(fromPercentScript(text)).toEqual(['x = 1', 'print(x)'])
    expect(fromPercentScript('print(1)\n')).toEqual(['print(1)'])
  })

  it('미드 레벨부터 PC 에 있다', async () => {
    const { appsFor } = await import('../os/windows')
    expect(appsFor('junior').map((a) => a.id)).not.toContain('python')
    expect(appsFor('mid').map((a) => a.id)).toContain('python')
  })
})
