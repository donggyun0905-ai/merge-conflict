import { version } from 'pyodide'
import { describe, expect, it } from 'vitest'
import { batchCrash, expectedStats } from '../missions/batchCrash'
import { expectedReport } from '../missions/slowReport'
import { chatbotFallback } from '../missions/chatbotFallback'
import { chatbotRunbook, currentHealth, runbookOk } from '../missions/chatbotRunbook'
import {
  DLQ,
  PARTITIONS,
  POISON,
  RESULTS,
  consumerLag,
  consumers,
  readState,
  recoverConsumerLag,
} from '../missions/consumerLag'
import { LOST, TODAY, YESTERDAY, engramOutbox, publishedIds, readDb } from '../missions/engramOutbox'
import { adrOk, breakEven, monthlyCost, numbersIn } from '../missions/ctoAdr'
import { statusOk } from '../missions/incidentCommand'
import { agendaOk, atRisk } from '../missions/oneOnOne'
import { caught, reviewOk } from '../missions/leadReview'
import { CAPACITY, pushedOut, replyOk, sprintPlan } from '../missions/sprintPlan'
import { STAGING_REFUNDS, expectedRefunds, supportAgent } from '../missions/supportAgent'
import { PYODIDE_VERSION } from '../python/execute'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/py`)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/py`
  const screen = () => plainText(t.output.join(''))
  return { ...t, disk, screen }
}

describe('python3 명령', { timeout: 60_000 }, () => {
  it('브라우저가 받는 Pyodide 와 테스트의 Pyodide 가 같은 버전이다', () => {
    expect(version).toBe(PYODIDE_VERSION)
  })

  it('파일을 실행하고 출력과 종료 코드를 남긴다', async () => {
    const { ws, disk, shell, screen } = await setup()
    await disk.writeText(`${HOME}/py/hello.py`, 'import sys\nprint("안녕", sys.argv[1:])\n')
    await shell.run('python3 hello.py a b')
    expect(screen()).toContain("안녕 ['a', 'b']")
    expect(ws.pythonRuns.at(-1)).toEqual({ script: `${HOME}/py/hello.py`, exitCode: 0, output: "안녕 ['a', 'b']\n" })
  })

  it('프로그램이 쓴 파일이 디스크에 남고, 다른 폴더의 파일도 읽는다', async () => {
    const { disk, shell } = await setup()
    await disk.mkdirp(`${HOME}/data`)
    await disk.writeText(`${HOME}/data/n.txt`, '1\n2\n3\n')
    await disk.writeText(
      `${HOME}/py/sum.py`,
      'import os\nnums = [int(x) for x in open("../data/n.txt")]\nos.makedirs("out", exist_ok=True)\nopen("out/total.txt", "w").write(str(sum(nums)))\n',
    )
    await shell.run('python3 sum.py')
    expect(await disk.readText(`${HOME}/py/out/total.txt`)).toBe('6')
  })

  it('에러가 나면 내 코드부터 시작하는 Traceback 과 종료 코드 1', async () => {
    const { ws, disk, shell, screen } = await setup()
    await disk.writeText(`${HOME}/py/bad.py`, 'def f(x):\n    return int(x)\n\nf("")\n')
    await shell.run('python3 bad.py')
    expect(screen()).toContain('Traceback (most recent call last)')
    expect(screen()).toContain('line 2, in f')
    expect(screen()).toContain("ValueError: invalid literal for int() with base 10: ''")
    expect(screen()).not.toContain('runpy')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(1)
  })

  it('-c, 파이프 입력, sys.exit 코드, > 저장', async () => {
    const { ws, disk, shell, screen } = await setup()
    await shell.run('python3 -c "print(6 * 7)"')
    expect(screen()).toContain('42')
    await disk.writeText(`${HOME}/py/up.py`, 'import sys\nfor l in sys.stdin:\n    print(l.strip().upper())\n')
    await shell.run('echo hello | python3 up.py > shout.txt')
    expect(await disk.readText(`${HOME}/py/shout.txt`)).toBe('HELLO\n')
    await shell.run('python3 -c "import sys; sys.exit(3)"')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(3)
  })

  it('실행 사이에 같은 이름의 내 모듈을 고치면 새 코드가 쓰인다', async () => {
    const { disk, shell, screen } = await setup()
    await disk.writeText(`${HOME}/py/lib.py`, 'X = 1\n')
    await disk.writeText(`${HOME}/py/main.py`, 'from lib import X\nprint("X =", X)\n')
    await shell.run('python3 main.py')
    await disk.writeText(`${HOME}/py/lib.py`, 'X = 2\n')
    await shell.run('python3 main.py')
    expect(screen()).toContain('X = 1')
    expect(screen()).toContain('X = 2')
  })

  it('없는 파일, 대화형 모드는 안내만 한다', async () => {
    const { ws, shell, screen } = await setup()
    await shell.run('python3 nope.py')
    await shell.run('python3')
    expect(screen()).toContain("'nope.py' 파일을 열 수 없습니다")
    expect(screen()).toContain('대화형 파이썬은 Python 앱의')
    expect(ws.pythonRuns).toHaveLength(0)
  })
})

describe('미들 업무', { timeout: 60_000 }, () => {
  it('집계 배치: 빈 지연 값이 있어 원래 코드는 죽는다', async () => {
    const disk = freshDisk()
    await batchCrash.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    for (const c of batchCrash.solution[0]!.commands!) await shell.run(c)
    expect(plainText(output.join(''))).toContain('ValueError')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(1)
    expect(await passedSteps(batchCrash, ws)).toBe(0)
    expect(Object.values(expectedStats()).every((s) => s.reports > 0 && s.avg_delay > 0)).toBe(true)
  })

  it('느린 API 리포트: 버스 도착 API 가 가장 느리다', () => {
    const report = expectedReport()
    expect(report[0]!.path).toBe('/api/bus/arrivals')
    expect(report.every((r) => !r.path.includes('?'))).toBe(true)
  })
})

describe('챗봇 업무', { timeout: 60_000 }, () => {
  it('폴백 전: Groq 가 죽으면 챗봇도 죽고, 테스트도 실패한다', async () => {
    const disk = freshDisk()
    await chatbotFallback.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await shell.run('cd ~/dativus-chatbot')
    await shell.run('python3 ask.py "안녕"')
    expect(plainText(output.join(''))).toContain('503 Service Unavailable')
    await shell.run('python3 test_llm.py')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(1)
    expect(await passedSteps(chatbotFallback, ws)).toBe(0)
  })

  it('런북: 담당자 이름이 빠지면 통과하지 못한다', () => {
    const doc = `## 증상\n느리다\n## 확인\npython3 healthcheck.py\n## 조치\n폴백 확인\n## 연락처\n인프라팀 오태식 책임\n`
    expect(runbookOk(doc)).toBe(false)
    expect(runbookOk(doc + '데이터팀 윤성호 책임\n')).toBe(true)
    expect(runbookOk(doc.replace('python3 healthcheck.py', '서버 확인') + '윤성호\n')).toBe(false)
  })

  it('Outbox 전: 어제 2건이 빠져 있고, Kafka 가 죽으면 테스트가 실패한다', async () => {
    const disk = freshDisk()
    await engramOutbox.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await shell.run('cd ~/engram')
    await shell.run('python3 check_sync.py')
    expect(plainText(output.join(''))).toContain('c-1203-04, c-1203-05')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(1)
    await shell.run('python3 test_outbox.py')
    expect(plainText(output.join(''))).toContain('BusError')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(1)
    expect((await publishedIds(disk)).size).toBe(YESTERDAY.length - LOST.length)
    expect(await passedSteps(engramOutbox, ws)).toBe(0)
  })

  it('Outbox: 고치기 전 코드로 오늘 대화를 넣으면 2단계가 통과하지 않는다', async () => {
    const disk = freshDisk()
    await engramOutbox.setup(disk)
    const { ws, shell } = testWorkspace(disk)
    await shell.run('cd ~/engram')
    await shell.run('python3 ingest.py')
    expect(ws.pythonRuns.at(-1)?.exitCode).toBe(0)
    const db = await readDb(disk)
    expect(db.conversations).toHaveLength(YESTERDAY.length + TODAY.length)
    expect(db.outbox).toHaveLength(0)
    expect(await passedSteps(engramOutbox, ws)).toBe(0)
  })

  it('Consumer Lag: 고치기 전엔 깨진 메시지에서 죽고, 죽을 때마다 같은 메시지를 또 쓴다', async () => {
    const disk = freshDisk()
    await consumerLag.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await shell.run('cd ~/engram-classifier')
    await shell.run('python3 consume.py')
    expect(plainText(output.join(''))).toContain('ValueError')
    await shell.run('python3 consume.py')
    const results = await disk.readText(RESULTS)
    expect(results.match(/"p2-00020"/g)).toHaveLength(2)
    expect(await passedSteps(consumerLag, ws)).toBe(0)
  })

  it('Consumer Lag: 고쳐도 컨슈머 하나로는 lag 이 계속 늘어난다', async () => {
    const disk = freshDisk()
    await consumerLag.setup(disk)
    const solved = consumerLag.solution.find((s) => s.edit?.file.endsWith('consume.py'))!.edit!
    await disk.writeText(solved.file, (await disk.readText(solved.file)).replace(solved.find, solved.replace))
    const { shell } = testWorkspace(disk)
    await shell.run('cd ~/engram-classifier')
    const total = async () => {
      const s = (await readState(disk))!
      return s.end.reduce((a, e, p) => a + e - s.committed[p]!, 0)
    }
    const before = await total()
    await shell.run('python3 consume.py')
    await shell.run('python3 consume.py')
    expect(await total()).toBeGreaterThan(before)
  })

  it('Consumer Lag: 시간이 끝나면 데이터팀이 따라잡아 둔다', async () => {
    const disk = freshDisk()
    await consumerLag.setup(disk)
    await recoverConsumerLag(disk)
    const s = (await readState(disk))!
    expect(s.committed).toEqual(s.end)
    expect(await consumers(disk)).toBe(PARTITIONS)
    expect(await disk.readText(DLQ)).toContain(POISON.id)
  })

  it('상담 에이전트: 고치기 전엔 같은 주문을 12번 환불하고 멈춘다', async () => {
    const disk = freshDisk()
    await supportAgent.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await shell.run('cd ~/support-agent')
    await shell.run('python3 replay.py')
    expect(plainText(output.join(''))).toContain('GraphRecursionError')
    const refunds = (await disk.readText(STAGING_REFUNDS)).trim().split('\n')
    expect(refunds).toHaveLength(12)
    expect(refunds.every((l) => l.includes('A-2041'))).toBe(true)
    expect(await passedSteps(supportAgent, ws)).toBe(0)
  })

  it('상담 에이전트: 스테이징에서 나갈 환불은 한도 아래 두 건뿐', () => {
    expect(expectedRefunds()).toEqual([
      { order: 'A-2041', amount: 12000 },
      { order: 'A-2043', amount: 8500 },
    ])
  })

  it('코드 리뷰: 넷 중 하나라도 놓치거나 결론 · 좋은 점이 없으면 통과하지 못한다', () => {
    const doc = (comments: string, verdict = '변경 요청', good = '함수가 작게 잘 나뉘어 있어요') =>
      `# 리뷰\n\n## 결론\n${verdict}\n\n## 코멘트\n${comments}\n\n## 좋은 점\n${good}\n`
    const all = '- L6: 키\n- L11: SQL\n- L18-23: 재시도 중복\n- L29: 경계값\n'
    expect(caught(doc(all))).toEqual(['secret', 'sql', 'idempotency', 'limit'])
    expect(reviewOk(doc(all))).toBe(true)
    expect(reviewOk(doc('- L6: 키\n- L11: SQL\n- L29: 경계값\n'))).toBe(false)
    expect(reviewOk(doc(all, '승인'))).toBe(false)
    expect(reviewOk(doc(all, '변경 요청', '(작성자가 잘한 것)'))).toBe(false)
    expect(reviewOk(doc('- 6행: 키\n- 11번째 줄: SQL\n- L20: 재시도\n- L29: 경계\n'))).toBe(true)
  })

  it('스프린트 계획: 기획팀 요청을 넣으면 2단계 인증과 배치 알림이 빠진다', () => {
    expect(CAPACITY).toBe(22)
    expect(pushedOut()).toEqual(['B-105', 'B-107'])
    const doc = (impact: string) =>
      `## 요청\nR-201 · R-202\n\n## 영향\n${impact}\n\n## 제안\nR-202 는 다음 스프린트로\n`
    expect(replyOk(doc('용량 22점. B-105 · B-107 이 빠져요'))).toBe(true)
    expect(replyOk(doc('용량 22점. B-105 가 빠져요'))).toBe(false)
    expect(replyOk(doc('B-105 · B-107 이 빠져요'))).toBe(false)
  })

  it('스프린트 계획: 고치기 전 plan.py 는 계획을 세우지 못한다', async () => {
    const disk = freshDisk()
    await sprintPlan.setup(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await shell.run('cd ~/sprint-48')
    await shell.run('python3 plan.py backlog.csv')
    expect(plainText(output.join(''))).toContain('NotImplementedError')
    expect(await passedSteps(sprintPlan, ws)).toBe(0)
  })

  it('장애 지휘: 역할의 담당자 · 재시작 중지 · 다음 업데이트 시각이 모두 있어야 한다', () => {
    const doc = (roles: string, orders = '각자 재시작 중지', next = '10:30') =>
      `## 상황\n배치 락(pid 4182) 으로 조회 실패\n\n## 역할\n${roles}\n\n## 지시\n${orders}\n\n## 다음 업데이트\n${next}\n`
    const roles = '- 지휘: 나\n- 원인 조사: 윤성호\n- 복구: 오태식\n- 소통: 이서준'
    expect(statusOk(doc(roles))).toBe(true)
    expect(statusOk(doc(roles.replace('윤성호', '박지훈')))).toBe(false)
    expect(statusOk(doc(roles.replace('- 지휘: 나\n', '')))).toBe(false)
    expect(statusOk(doc(roles, '빨리 고쳐 주세요'))).toBe(false)
    expect(statusOk(doc(roles, '각자 재시작 중지', '곧'))).toBe(false)
  })

  it('1:1: 신호가 있는 사람만, 열린 질문과 함께', () => {
    expect(atRisk()).toEqual(['박지훈', '김하늘'])
    const doc = (who: string, questions = '요즘 어때요?') =>
      `## 대상\n${who}\n\n## 확인한 것\n온콜 9회 · 야근 2주 연속\n\n## 질문\n${questions}\n\n## 조정\n온콜 순번 조정\n`
    expect(agendaOk(doc('박지훈, 김하늘'))).toBe(true)
    expect(agendaOk(doc('박지훈'))).toBe(false)
    expect(agendaOk(doc('박지훈, 김하늘, 최유나'))).toBe(false)
    expect(agendaOk(doc('박지훈, 김하늘', '야근 줄이세요.'))).toBe(false)
  })

  it('ADR: 지금은 Groq 가 싸고 내년엔 Ollama 가 싸며, 손익분기는 월 약 145만 건', () => {
    expect(monthlyCost('groq', 1_200_000)).toBeLessThan(monthlyCost('ollama', 1_200_000))
    expect(monthlyCost('groq', 3_000_000)).toBeGreaterThan(monthlyCost('ollama', 3_000_000))
    expect(breakEven()).toBe(1_454_545)
    expect(numbersIn('216만 원 · 2,580,000원 · 145.5만 건')).toEqual([2_160_000, 2_580_000, 1_455_000])
    const doc = (revisit: string, decision = '지금은 Groq 유지') =>
      `## 상황\n트래픽 증가\n\n## 결정\n${decision}\n\n## 근거\n지금 Groq 216만 · Ollama 258만, 내년 Groq 540만 · Ollama 285만\n\n## 대가\n외부 의존\n\n## 재검토 조건\n${revisit}\n`
    expect(adrOk(doc('월 145만 건을 넘으면'))).toBe(true)
    expect(adrOk(doc('필요하면 다시 본다'))).toBe(false)
    expect(adrOk(doc('월 145만 건을 넘으면', '사내 Ollama 로 바로 전환'))).toBe(false)
  })

  it('헬스체크 기대값은 지금 상태 파일을 따른다', async () => {
    const disk = freshDisk()
    await chatbotRunbook.setup(disk)
    expect(await currentHealth(disk)).toEqual({ groq: 'down', ollama: 'up', vectordb: 'down' })
  })
})
