import { describe, expect, it } from 'vitest'
import { GATE, GOOD_RUN, fileGate as job, goodCheck } from '../missions/fileGate'
import { freshDisk, testWorkspace } from './helpers'

const start = async () => {
  const t = testWorkspace(freshDisk())
  await job.setup(t.ws.disk)
  const put = (name: string, text: string) => t.ws.disk.writeText(`${GATE}/${name}`, text)
  const [check, block, today] = job.steps
  return { t, put, check: check!, block: block!, today: today! }
}

describe('업무 file-gate-script', { timeout: 30_000 }, () => {
  it('흔히 틀리는 check.sh 는 무엇이 틀렸는지 말해 준다', async () => {
    const { t, put, check } = await start()
    expect(await check.check(t.ws)).toBe(false)
    const wrong: [string, string, RegExp][] = [
      ['"$f"', '$f', /빈칸/],
      ['exit $bad', '', /종료 코드/],
      ['    bad=1\n', '    exit 1\n', /끝까지/],
      ["'^-'", "'9'", /0보다 작은|좋은 파일/],
    ]
    for (const [find, replace, says] of wrong) {
      await put('check.sh', goodCheck().replaceAll(find, replace))
      expect(await check.check(t.ws), replace).toBe(false)
      expect(await check.stuck!(t.ws), replace).toMatch(says)
    }
    // Another way to write it: a loop with read.
    await put(
      'check.sh',
      goodCheck().replace(
        /elif cut[\s\S]*?\n {2}fi/,
        `else
    while IFS=, read -r a b n; do
      if [[ $n =~ ^-[0-9]+$ ]]; then echo "$f: 음수 $n"; bad=1; break; fi
    done < "$f"
  fi`,
      ),
    )
    expect(await check.stuck!(t.ws)).toBeNull()
    expect(await check.check(t.ws)).toBe(true)
  })

  it('run.sh: 막지 못하거나, 막고도 0 으로 끝나면 아직', async () => {
    const { t, put, block } = await start()
    await put('check.sh', goodCheck())
    expect(await block.check(t.ws)).toBe(false)
    await put('run.sh', 'if ./check.sh inbox; then ./load.sh inbox; fi\n')
    expect(await block.stuck!(t.ws)).toMatch(/0 으로 끝나요/)
    for (const ok of [
      GOOD_RUN,
      './check.sh inbox && ./load.sh inbox\n',
      './check.sh inbox || exit 1\n./load.sh inbox\n',
    ]) {
      await put('run.sh', ok)
      expect(await block.check(t.ws), ok).toBe(true)
    }
    expect(await t.ws.disk.exists('/tmp/.file-gate-try')).toBe(false)
    expect(await t.ws.disk.exists(`${GATE}/loaded.csv`)).toBe(false)
  })
})
