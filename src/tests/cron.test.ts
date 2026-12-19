import { describe, expect, it } from 'vitest'
import { CRON_LOG, MAIL, due, parseCrontab, tickCron } from '../cron/cron'
import { cronRunner } from '../cron/runner'
import { gunzipBytes, packTar, unpackTar } from '../terminal/archive'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

const at = (iso: string) => Date.parse(`${iso}Z`)

describe('tar · gzip · zcat (G-7c)', () => {
  it('ustar 로 묶고 그대로 푼다', () => {
    const data = new TextEncoder().encode('hello\n')
    const back = unpackTar(
      packTar([
        { name: 'logs/', dir: true, data: new Uint8Array(), mode: 0o755, mtime: 0 },
        { name: 'logs/a.log', dir: false, data, mode: 0o644, mtime: 1_700_000_000_000 },
      ]),
    )!
    expect(back.map((e) => e.name)).toEqual(['logs/', 'logs/a.log'])
    expect(new TextDecoder().decode(back[1]!.data)).toBe('hello\n')
  })

  it('tar czf → tzf → xzf -C, gzip · zcat · gunzip', async () => {
    const t = await ready()
    await t.run('mkdir -p ~/logs && echo one > ~/logs/a.log && echo two > ~/logs/b.log')
    expect(await t.run('cd ~ && tar -czvf logs.tar.gz logs')).toBe('logs/\nlogs/a.log\nlogs/b.log\n')
    const bytes = (await t.ws.disk.pfs.readFile(`${HOME}/logs.tar.gz`)) as Uint8Array
    expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b])
    expect(unpackTar(await gunzipBytes(bytes))!.length).toBe(3)
    expect(await t.run('tar tzf ~/logs.tar.gz')).toBe('logs/\nlogs/a.log\nlogs/b.log\n')
    await t.run('mkdir -p ~/out && tar -xzf ~/logs.tar.gz -C ~/out')
    expect(await t.run('cat ~/out/logs/b.log')).toBe('two\n')
    expect(await t.run('gzip ~/logs/a.log && ls ~/logs')).toContain('a.log.gz')
    expect(await t.run('zcat ~/logs/a.log.gz')).toBe('one\n')
    expect(await t.run('gzip ~/logs/a.log.gz')).toContain('already has .gz suffix')
    await t.run('gunzip ~/logs/a.log.gz')
    expect(await t.run('cat ~/logs/a.log')).toBe('one\n')
    expect(await t.run('tar -xzf ~/nope.tar.gz')).toContain('Cannot open')
    expect(await t.run('tar -czf ~/x.tar.gz')).toContain('Cowardly refusing')
    expect(await t.run('tar -tzf ~/logs/a.log')).toContain('not in gzip format')
  })

  it('find -mtime +7 -delete 는 오래된 것만 지운다', async () => {
    const t = await ready()
    await t.run('mkdir -p ~/old && touch ~/old/new.gz ~/old/old.gz')
    await t.run("touch -d '10 days ago' ~/old/old.gz")
    expect(await t.run('find ~/old -name "*.gz" -mtime +7')).toContain('old.gz')
    expect(await t.run('find ~/old -name "*.gz" -mtime +7')).not.toContain('new.gz')
    await t.run('find ~/old -name "*.gz" -mtime +7 -delete')
    expect(await t.run('ls ~/old')).toBe('new.gz\n')
  })
})

describe('crontab · cron (G-7c)', () => {
  it('다섯 칸을 읽고 언제 도는지 안다', () => {
    const { jobs, errors } = parseCrontab(
      '# 주석\nMAILTO=""\n0 3 * * * /home/intern/bin/a.sh\n*/15 9-18 * * mon-fri echo hi\n@hourly date\n',
    )
    expect(errors).toEqual([])
    expect(jobs).toHaveLength(3)
    expect(due(jobs[0]!, at('2026-03-03T03:00:00'))).toBe(true)
    expect(due(jobs[0]!, at('2026-03-03T03:01:00'))).toBe(false)
    expect(due(jobs[1]!, at('2026-03-03T09:45:00'))).toBe(true)
    // 2026-03-07 is a Saturday
    expect(due(jobs[1]!, at('2026-03-07T09:45:00'))).toBe(false)
    expect(parseCrontab('61 * * * * x').errors[0]!.message).toBe('bad minute')
    expect(parseCrontab('0 3 * * x').errors[0]!.message).toBe('bad command')
  })

  it('crontab 파일 · -l · -r · 파이프, 틀리면 설치하지 않는다', async () => {
    const t = await ready()
    expect(await t.run('crontab -l')).toContain('no crontab for dev')
    await t.run("echo '*/5 * * * * date >> /home/intern/tick.log' > ~/cron.txt")
    expect(await t.run('crontab ~/cron.txt && crontab -l')).toBe('*/5 * * * * date >> /home/intern/tick.log\n')
    await t.run("echo '0 25 * * * date' > ~/bad.txt")
    expect(await t.run('crontab ~/bad.txt')).toContain("bad hour\nerrors in crontab file, can't install.")
    expect(await t.run('crontab -l')).toContain('*/5')
    await t.run("echo '0 3 * * * echo piped' | crontab -")
    expect(await t.run('crontab -l')).toBe('0 3 * * * echo piped\n')
    await t.run('crontab -r')
    expect(await t.run('crontab -l')).toContain('no crontab')
    expect(await t.run('crontab -e')).toContain('터미널 앱')
  })

  it('게임 시계로 밀린 작업을 차례로 돌리고 로그 · 메일을 남긴다', async () => {
    const t = await ready()
    await t.run(`echo '0 3 * * * echo night >> ${HOME}/night.log && echo done' | crontab -`)
    const exec = cronRunner(t.ws)
    // the first call only starts the clock
    expect(await tickCron(t.ws.disk, at('2026-03-02T18:00:00'), exec)).toEqual([])
    const ran = await tickCron(t.ws.disk, at('2026-03-03T09:00:00'), exec)
    expect(ran.map((r) => r.code)).toEqual([0])
    expect(await t.run('cat ~/night.log')).toBe('night\n')
    expect(await t.ws.disk.readText(CRON_LOG)).toContain('(dev) CMD (echo night')
    expect(await t.ws.disk.readText(MAIL)).toContain('done')
    // nothing due again until the next night
    expect(await tickCron(t.ws.disk, at('2026-03-03T12:00:00'), exec)).toEqual([])
    expect(await tickCron(t.ws.disk, at('2026-03-04T09:00:00'), exec)).toHaveLength(1)
  })

  it('cron 은 집 폴더에서 돌아서 상대 경로는 집 기준이다', async () => {
    const t = await ready()
    await t.run('mkdir -p ~/work && cd ~/work')
    await t.run("echo '* * * * * echo here > where.txt' | crontab -")
    const exec = cronRunner(t.ws)
    await tickCron(t.ws.disk, at('2026-03-03T09:00:00'), exec)
    await tickCron(t.ws.disk, at('2026-03-03T09:01:00'), exec)
    expect(await t.ws.disk.exists(`${HOME}/where.txt`)).toBe(true)
    expect(await t.ws.disk.exists(`${HOME}/work/where.txt`)).toBe(false)
  })
})

describe('기초 교육 · 업무: cron (G-7c-2)', () => {
  it('미들 첫 배치 업무 다음, 교육은 같은 아침, 오태식이 가르친다', async () => {
    const { rankTrack, trainingBefore } = await import('../data/campaign')
    const { expertFor } = await import('../data/staff')
    const { cronTraining } = await import('../missions/training/cron')
    const mid = rankTrack.mid!
    expect(mid.indexOf('log-archive-cron')).toBe(mid.indexOf('daily-stats-batch-crash') + 1)
    expect(trainingBefore['log-archive-cron']).toEqual(['edu-cron-basics'])
    expect(expertFor(cronTraining.skill).id).toBe('taesik')
  })

  it('업무: rm 을 && 없이 쓰거나 최근 묶음까지 지우면 stuck 이 알려 준다', async () => {
    const { logArchiveCron, SCRIPT } = await import('../missions/logArchiveCron')
    const t = await ready()
    await logArchiveCron.setup(t.ws.disk)
    await t.run('mkdir -p ~/bin')
    await t.ws.disk.writeText(
      SCRIPT,
      "cd /var/log/commute-api/old\ntar -czf /var/log/commute-api/archive/a.tar.gz *.log\nrm *.log\nfind /var/log/commute-api/archive -name '*.tar.gz' -mtime +7 -delete\n",
    )
    const script = logArchiveCron.steps.find((s) => s.id === 'script')!
    expect(await script.stuck!(t.ws)).toContain('&&')
    await t.run("find /var/log/commute-api/archive -name '*.tar.gz' -mtime +3 -delete")
    const run = logArchiveCron.steps.find((s) => s.id === 'run')!
    expect(await run.check(t.ws)).toBe(false)
    expect(await run.stuck!(t.ws)).toContain('7일')
  })

  it('업무: 매시간 도는 줄은 새벽 하루 한 번이 아니라고 알려 준다', async () => {
    const { logArchiveCron } = await import('../missions/logArchiveCron')
    const t = await ready()
    await logArchiveCron.setup(t.ws.disk)
    await t.run("echo '0 * * * * /home/intern/bin/archive-logs.sh' | crontab -")
    await t.run('crontab -l')
    const step = logArchiveCron.steps.find((s) => s.id === 'cron')!
    expect(await step.check(t.ws)).toBe(false)
    expect(await step.stuck!(t.ws)).toContain('새벽')
  })
})
