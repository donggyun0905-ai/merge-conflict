import { describe, expect, it } from 'vitest'
import type { MissionDef } from '../missions'
import { kafkaTraining } from '../missions/training/kafka'
import { linuxTraining } from '../missions/training/linux'
import { linuxPipesTraining } from '../missions/training/linuxPipes'
import { pythonTraining } from '../missions/training/python'
import { terminalBasics } from '../missions/training/terminal'
import { EDU_WORKER_PID } from '../terminal/system'
import { buildPipeline } from '../terminal/pipeline'
import { logCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import { freshDisk, testWorkspace } from './helpers'

/**
 * The steps that used to need a typed command in the apps (#160 STATUS), done with the buttons
 * added for them: the command line each button writes is run here and must tick the step.
 */
async function lesson(def: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  const done = def.steps.map(() => false)
  /** Steps stay done once passed, like the work PC (game/work.ts checkWork). */
  const passed = async (ws: Workspace = t.ws) => {
    for (const [i, step] of def.steps.entries()) {
      if (done[i]) continue
      if (!(await step.check(ws))) break
      done[i] = true
    }
    return done.filter(Boolean).length
  }
  return { ...t, passed, run: (l: string) => t.shell.run(l) }
}

describe('명령 잇기 (서버 관리 앱 파일 탭) 가 만드는 줄', () => {
  const log = '~/edu-linux/sample.log'
  it('파일은 첫 명령에, 나머지는 파이프로, > 로 저장', () => {
    expect(buildPipeline(log, [])).toBe(`cat ${log}`)
    expect(buildPipeline(log, [{ kind: 'wc' }])).toBe(`wc -l ${log}`)
    expect(buildPipeline(log, [{ kind: 'tail', n: 5 }])).toBe(`tail -n 5 ${log}`)
    expect(buildPipeline(log, [{ kind: 'grep', pattern: 'ERROR', count: true, invert: false }])).toBe(
      `grep -c ERROR ${log}`,
    )
    expect(
      buildPipeline(
        '~/edu-pipes/access.log',
        [
          { kind: 'cut', field: 4 },
          { kind: 'sort', reverse: false },
          { kind: 'uniq', count: true },
          { kind: 'sort', reverse: true },
          { kind: 'head', n: 3 },
        ],
        '~/edu-pipes/top.txt',
      ),
    ).toBe("cut -d' ' -f4 ~/edu-pipes/access.log | sort | uniq -c | sort -rn | head -3 > ~/edu-pipes/top.txt")
  })

  it('띄어쓰기 · 따옴표가 있는 글자는 따옴표로 감싸요', () => {
    expect(buildPipeline('/tmp/a b.log', [{ kind: 'grep', pattern: 'DB 연결', count: false, invert: true }])).toBe(
      "grep -v 'DB 연결' '/tmp/a b.log'",
    )
  })
})

describe('버튼으로 기초 교육 끝내기', { timeout: 30_000 }, () => {
  it('서버 로그 교육: 명령 잇기만으로 wc · tail · grep -c · > 단계', async () => {
    const t = await lesson(linuxTraining)
    const log = '~/edu-linux/sample.log'
    logCommand(t.ws, 'uname -a', 'shell') // 개요 탭을 열면
    expect(await t.passed()).toBe(1)
    await t.run(buildPipeline(log, [{ kind: 'wc' }]))
    await t.run(buildPipeline(log, [{ kind: 'tail', n: 5 }]))
    expect(await t.passed()).toBe(2)
    await t.run(buildPipeline(log, [{ kind: 'grep', pattern: 'ERROR', count: true, invert: false }]))
    expect(await t.passed()).toBe(3)
    await t.run(
      buildPipeline(log, [{ kind: 'grep', pattern: 'ERROR', count: false, invert: false }], '~/edu-linux/errors.txt'),
    )
    expect(await t.passed()).toBe(4)
    await t.run('systemctl status commute-api') // 개요 탭의 상태 버튼
    expect(await t.passed()).toBe(5)
  })

  it('파이프 교육: grep | wc -l, 많이 나온 순, chmod +x · 실행 버튼, 끝내기 버튼', async () => {
    const t = await lesson(linuxPipesTraining)
    const log = '~/edu-pipes/access.log'
    await t.run(buildPipeline(log, [{ kind: 'grep', pattern: 'POST', count: false, invert: false }, { kind: 'wc' }]))
    expect(await t.passed()).toBe(1)
    await t.run(
      buildPipeline(
        log,
        [
          { kind: 'cut', field: 4 },
          { kind: 'sort', reverse: false },
          { kind: 'uniq', count: true },
          { kind: 'sort', reverse: true },
          { kind: 'head', n: 3 },
        ],
        '~/edu-pipes/top.txt',
      ),
    )
    expect(await t.passed()).toBe(2)
    await t.run('~/edu-pipes/count.sh') // 실행 → 허가 거부
    expect(t.output.join('')).toContain('허가 거부')
    await t.run('chmod +x ~/edu-pipes/count.sh')
    await t.run('~/edu-pipes/count.sh')
    expect(await t.passed()).toBe(3)
    await t.run(`kill ${EDU_WORKER_PID}`) // 프로세스 탭의 끝내기
    expect(await t.passed()).toBe(4)
  })

  it('터미널 기초: 폴더 패널 버튼이 치는 명령만으로', async () => {
    const t = await lesson(terminalBasics)
    for (const l of ['pwd', 'ls', 'cd edu-terminal', 'ls -a', 'cat .memo.txt']) await t.run(l)
    expect(await t.passed()).toBe(3)
    for (const l of ['mkdir practice', 'cd practice', 'cd ..', 'cd ~']) await t.run(l)
    expect(await t.passed()).toBe(4)
    for (const l of ['cd edu-terminal', 'cd practice', 'echo "안녕 터미널" > hello.txt', 'cat hello.txt'])
      await t.run(l)
    expect(await t.passed()).toBe(5)
  })

  it('Kafka: Messages 탭의 "컨슈머 그룹으로 읽기" 가 치는 줄로 그룹 오프셋이 저장된다', async () => {
    const t = await lesson(kafkaTraining)
    const B = '--bootstrap-server localhost:9092'
    await t.run(`kafka-topics.sh --version`)
    await t.run(`kafka-topics.sh ${B} --list`)
    await t.run(`kafka-topics.sh ${B} --create --topic edu-hello --partitions 3 --replication-factor 1`)
    for (const kv of ['u1:첫 주문', 'u2:두 번째 주문', 'u1:세 번째 주문'])
      await t.run(
        `echo '${kv}' | kafka-console-producer.sh ${B} --topic edu-hello --property parse.key=true --property key.separator=:`,
      )
    expect(await t.passed()).toBe(3)
    // The same line KafkaUi.consumeAsGroup builds.
    await t.run(
      `kafka-console-consumer.sh ${B} --topic edu-hello --group edu-reader --from-beginning --property print.key=true --property print.partition=true`,
    )
    expect(await t.passed()).toBe(4)
  })

  it('Python 첫 단계: 노트북의 커널 정보 버튼 (import sys; sys.version)', async () => {
    const t = await lesson(pythonTraining)
    expect(await pythonTraining.steps[0]!.check(t.ws)).toBe(false)
    logCommand(t.ws, 'import sys; sys.version', 'python')
    expect(await pythonTraining.steps[0]!.check(t.ws)).toBe(true)
  })
})
