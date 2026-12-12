import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { incidents } from '../data/incidents'
import { missionById } from '../missions'
import { BUDGET, BUCKET as LOGS, HOT_DAYS, KEEP_TMP, cloudLifecycle as life } from '../missions/cloudLifecycle'
import { BUCKET as SHARE, KEY, cloudPublicBucket as pub, recoverCloudPublic } from '../missions/cloudPublicBucket'
import { EDU_BUCKET, EDU_KEY, cloudTraining as edu } from '../missions/training/cloud'
import type { MissionDef } from '../missions/types'
import { DAY, GiB, ME, PRICE, aws, forecastTotal, readState, saveState, seedObject } from '../objstore/engine'
import { appsFor } from '../os/windows'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def?: MissionDef) {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  await def?.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, run }
}

const ANALYST = 'arn:aws:iam::123456789012:user/analyst'
const ETL = 'arn:aws:iam::123456789012:user/etl-batch'

describe('연습용 S3', () => {
  it('버킷 · 키 · 접두사, --recursive · --summarize, 빈 버킷만 rb', async () => {
    const t = await ready()
    await t.ws.disk.writeText(`${HOME}/a.csv`, 'a,b\n1,2\n')
    expect(await t.run('aws s3 mb s3://Bad_Name')).toContain('InvalidBucketName')
    expect(await t.run('aws s3 mb s3://mc-test')).toBe('make_bucket: mc-test\n')
    expect(await t.run('aws s3 cp a.csv s3://mc-test/reports/2026-03/')).toContain(
      'upload: a.csv to s3://mc-test/reports/2026-03/a.csv',
    )
    expect(await t.run('aws s3 ls s3://mc-test')).toMatch(/^\s+PRE reports\/\n$/)
    const all = await t.run('aws s3 ls s3://mc-test --recursive --summarize')
    expect(all).toMatch(/\s8 reports\/2026-03\/a.csv/)
    expect(all).toContain('Total Objects: 1')
    expect(await t.run('aws s3 cp s3://mc-test/reports/2026-03/a.csv - | wc -l')).toContain('2')
    expect(await t.run('aws s3 rb s3://mc-test')).toContain('BucketNotEmpty')
    await t.run('aws s3 rm s3://mc-test --recursive')
    expect(await t.run('aws s3 rb s3://mc-test')).toBe('remove_bucket: mc-test\n')
  })

  it('GLACIER 는 복원 없이는 못 받고, Object Lock 기간 안에는 못 지운다', async () => {
    const t = await ready()
    const s = await readState(t.ws.disk)
    const b = s.buckets['mc-data-lake']!
    seedObject(b, 'old/x.csv', 'x\n', GiB, Date.now() - 400 * DAY, 'GLACIER')
    b.lockDays = 30
    await saveState(t.ws.disk, s)
    expect(await t.run('aws s3 cp s3://mc-data-lake/old/x.csv .')).toContain('You must restore the object')
    expect(await t.run('aws s3 rm s3://mc-data-lake/mart/member_grade/part-0.parquet')).toContain('object lock')
    expect(await t.run('aws s3 rm s3://mc-data-lake/old/x.csv')).toContain('delete: s3://mc-data-lake/old/x.csv')
  })

  it('수명 주기: IA 는 30일부터, 규칙은 바로 돌아 등급을 옮기고 지운다', async () => {
    const t = await ready()
    const s = await readState(t.ws.disk)
    const b = s.buckets['mc-data-lake']!
    for (let a = 0; a < 10; a++) seedObject(b, `logs/d${a}.log`, 'l\n', GiB, Date.now() - a * DAY)
    await saveState(t.ws.disk, s)
    const ia = `'{"Rules":[{"Filter":{"Prefix":"logs/"},"Status":"Enabled","Transitions":[{"Days":3,"StorageClass":"STANDARD_IA"}]}]}'`
    expect(
      await t.run(`aws s3api put-bucket-lifecycle-configuration --bucket mc-data-lake --lifecycle-configuration ${ia}`),
    ).toContain('greater than or equal to 30')
    const ok = `'{"Rules":[{"Filter":{"Prefix":"logs/"},"Status":"Enabled","Transitions":[{"Days":3,"StorageClass":"GLACIER_IR"}],"Expiration":{"Days":8}}]}'`
    await t.run(`aws s3api put-bucket-lifecycle-configuration --bucket mc-data-lake --lifecycle-configuration ${ok}`)
    const objs = (await readState(t.ws.disk)).buckets['mc-data-lake']!.objects
    const logs = Object.entries(objs).filter(([k]) => k.startsWith('logs/'))
    expect(logs.length).toBe(8)
    expect(logs.filter(([, o]) => o.cls === 'GLACIER_IR').length).toBe(5)
    expect(await t.run('aws s3api get-bucket-lifecycle-configuration --bucket mc-data-lake')).toContain('"GLACIER_IR"')
  })

  it('공개 차단이 켜져 있으면 Principal "*" 정책을 넣을 수 없다', async () => {
    const t = await ready()
    const pol = `'{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":"s3:GetObject","Resource":"arn:aws:s3:::mc-data-lake/*"}]}'`
    expect(await t.run(`aws s3api put-bucket-policy --bucket mc-data-lake --policy ${pol}`)).toContain(
      'BlockPublicPolicy',
    )
    await t.run(
      'aws s3api put-public-access-block --bucket mc-data-lake --public-access-block-configuration BlockPublicAcls=false,IgnorePublicAcls=false,BlockPublicPolicy=false,RestrictPublicBuckets=false',
    )
    await t.run(`aws s3api put-bucket-policy --bucket mc-data-lake --policy ${pol}`)
    expect(await t.run('aws s3api get-bucket-policy-status --bucket mc-data-lake')).toContain('"IsPublic": true')
  })

  it('IAM: 허용한 것만, Deny 가 이긴다', async () => {
    const t = await ready()
    const out = await t.run(
      `aws iam simulate-principal-policy --policy-source-arn ${ANALYST} --action-names s3:GetObject s3:DeleteObject --resource-arns arn:aws:s3:::mc-data-lake/mart/x`,
    )
    const r = JSON.parse(out) as { EvaluationResults: { EvalDecision: string }[] }
    expect(r.EvaluationResults.map((x) => x.EvalDecision)).toEqual(['allowed', 'implicitDeny'])
    const etl = await aws(
      t.ws.disk,
      [
        'iam',
        'simulate-principal-policy',
        '--policy-source-arn',
        ETL,
        '--action-names',
        's3:DeleteObject',
        '--resource-arns',
        'arn:aws:s3:::mc-data-lake/raw/a',
      ],
      HOME,
    )
    expect(etl.out).toContain('explicitDeny')
  })

  it('단가는 서울 리전 AWS 가격표 (2026-12-10 게시) 와 같다', () => {
    expect(PRICE).toEqual({
      STANDARD: 0.025,
      STANDARD_IA: 0.0138,
      GLACIER_IR: 0.005,
      GLACIER: 0.0045,
      DEEP_ARCHIVE: 0.002,
    })
  })

  it('클라우드 콘솔 앱은 시니어부터', () => {
    expect(appsFor('mid').map((a) => a.id)).not.toContain('console')
    expect(appsFor('senior').map((a) => a.id)).toContain('console')
  })
})

describe('내 IAM 사용자', () => {
  it('직급과 상관없이 터미널 로그인과 같은 dev, 예전 세이브의 intern 은 dev 로 바뀐다', async () => {
    expect(ME).toBe('dev')
    const disk = freshDisk()
    const s = await readState(disk)
    expect(Object.keys(s.users)).toContain('dev')
    expect(Object.keys(s.users)).not.toContain('intern')
    const old = { ...s, users: { intern: s.users.dev!, analyst: s.users.analyst! } }
    await saveState(disk, old)
    const back = await readState(disk)
    expect(Object.keys(back.users).sort()).toEqual(['analyst', 'dev'])
  })
})

describe('클라우드 교육', () => {
  it('풀이대로 하면 네 단계를 지난다', async () => {
    const t = await ready(edu)
    await t.run(`aws s3 mb s3://${EDU_BUCKET}`)
    await t.run(`aws s3 cp ~/edu-cloud/sales.csv s3://${EDU_BUCKET}/reports/2026-03/`)
    expect((await readState(t.ws.disk)).buckets[EDU_BUCKET]!.objects[EDU_KEY]).toBeTruthy()
    await t.run(`aws s3 ls s3://${EDU_BUCKET} --recursive --human-readable --summarize`)
    await t.run(
      `aws iam simulate-principal-policy --policy-source-arn ${ANALYST} --action-names s3:GetObject --resource-arns arn:aws:s3:::mc-data-lake/mart/x`,
    )
    expect(await passedSteps(edu, t.ws)).toBe(4)
  })
})

const rules = (r: object[]) => JSON.stringify({ Rules: r })
const tmpRule = { ID: 'tmp', Filter: { Prefix: 'tmp/spark/' }, Status: 'Enabled', Expiration: { Days: KEEP_TMP } }
const accessRule = (cls: string) => ({
  ID: 'access',
  Filter: { Prefix: 'access/' },
  Status: 'Enabled',
  Transitions: [{ Days: HOT_DAYS, StorageClass: cls }],
  Expiration: { Days: 730 },
})

describe('S3 비용 업무', () => {
  it('예산의 세 배에서 시작, tmp 만으로는 모자라고, IA 는 비싸고, GLACIER_IR 이면 예산 아래', async () => {
    const t = await ready(life)
    expect(forecastTotal(await readState(t.ws.disk))).toBeGreaterThan(BUDGET * 3)
    expect(await t.run('aws ce get-cost-and-usage --group-by Type=TAG,Key=team')).toContain('team$platform')
    expect(await passedSteps(life, t.ws)).toBe(1)
    const put = async (r: object[]) => {
      await t.ws.disk.writeText(`${HOME}/cloud-cost/lifecycle.json`, rules(r))
      return t.run(
        `aws s3api put-bucket-lifecycle-configuration --bucket ${LOGS} --lifecycle-configuration file://~/cloud-cost/lifecycle.json`,
      )
    }
    await put([tmpRule])
    expect(await passedSteps(life, t.ws)).toBe(2)
    await put([tmpRule, accessRule('STANDARD_IA')])
    expect(await life.steps[2]!.stuck!(t.ws)).toContain('STANDARD_IA')
    await put([tmpRule, accessRule('GLACIER_IR')])
    expect(await passedSteps(life, t.ws)).toBe(3)
    const f = forecastTotal(await readState(t.ws.disk))
    expect(f).toBeLessThanOrEqual(BUDGET)
    expect(f).toBeGreaterThan(150)
    // Object Lock: two-year-old logs and younger stay.
    expect((await t.run(`aws s3 rm s3://${LOGS}/access/ --recursive`)).match(/delete failed/g)!.length).toBeGreaterThan(
      700,
    )
  })

  it('access 규칙만 넣으면 tmp 규칙이 사라졌다고 알려 준다', async () => {
    const t = await ready(life)
    await t.run('aws ce get-cost-and-usage')
    await t.ws.disk.writeText(`${HOME}/cloud-cost/a.json`, rules([tmpRule]))
    await t.run(
      `aws s3api put-bucket-lifecycle-configuration --bucket ${LOGS} --lifecycle-configuration file://~/cloud-cost/a.json`,
    )
    // A second put replaces the first: tmp/spark keeps growing again (new day's output).
    await t.ws.disk.writeText(`${HOME}/cloud-cost/b.json`, rules([accessRule('GLACIER_IR')]))
    await t.run(
      `aws s3api put-bucket-lifecycle-configuration --bucket ${LOGS} --lifecycle-configuration file://~/cloud-cost/b.json`,
    )
    expect((await readState(t.ws.disk)).buckets[LOGS]!.lifecycle!.length).toBe(1)
  })
})

describe('공개 버킷 긴급', () => {
  it('정책이 남으면, 기간이 길면, team 태그가 사라지면 알려 준다', async () => {
    const t = await ready(pub)
    expect(await t.run(`aws s3api get-bucket-policy-status --bucket ${SHARE}`)).toContain('"IsPublic": true')
    await t.run(
      `aws s3api put-public-access-block --bucket ${SHARE} --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true`,
    )
    expect(await pub.steps[0]!.stuck!(t.ws)).toContain('정책')
    await t.run(`aws s3api delete-bucket-policy --bucket ${SHARE}`)
    expect(await passedSteps(pub, t.ws)).toBe(1)
    expect(await t.run(`aws s3 presign s3://${SHARE}/${KEY} --expires-in 999999`)).toContain('604800')
    await t.run(`aws s3 presign s3://${SHARE}/${KEY} --expires-in 604800`)
    expect(await pub.steps[1]!.stuck!(t.ws)).toContain('이틀')
    expect(await t.run(`aws s3 presign s3://${SHARE}/${KEY} --expires-in 86400`)).toContain('X-Amz-Expires=86400')
    expect(await passedSteps(pub, t.ws)).toBe(2)
    await t.run(`aws s3api put-bucket-tagging --bucket ${SHARE} --tagging 'TagSet=[{Key=data-class,Value=personal}]'`)
    expect(await pub.steps[2]!.stuck!(t.ws)).toContain('team')
    await t.run(
      `aws s3api put-bucket-tagging --bucket ${SHARE} --tagging 'TagSet=[{Key=team,Value=marketing},{Key=data-class,Value=personal}]'`,
    )
    expect(await passedSteps(pub, t.ws)).toBe(3)

    // Who took the list while it was open: two days of server access logs, the agency is not a stranger.
    const L = `s3://mc-s3-access-logs/${SHARE}/`
    expect((await t.run(`aws s3 ls ${L}`)).split('\n').filter((l) => l.includes('access.log'))).toHaveLength(2)
    await t.run(`aws s3 cp ${L} ~/oncall/cloud/logs/ --recursive`)
    const took = await t.run('grep REST.GET.OBJECT ~/oncall/cloud/logs/* | grep winners.csv | grep -v 203.0.113.10')
    expect(took).toContain('198.51.100.23')
    expect(took).toContain('192.0.2.77')
    expect(took).not.toContain('198.18.')
    const R = '~/oncall/cloud/report.md'
    await t.run(`echo '- 명단을 받아 간 곳: 198.51.100.23' >> ${R}`)
    expect(await pub.steps[3]!.stuck!(t.ws)).toContain('하나 더')
    await t.run(`echo '- 명단을 받아 간 곳: 198.51.100.23, 192.0.2.77' >> ${R}`)
    expect(await passedSteps(pub, t.ws)).toBe(4)

    expect((await t.run(`aws s3 cp s3://${SHARE}/${KEY} - | wc -l`)).trim()).toBe('13')
    await t.run(`echo '- 영향 받은 사람 수: 13명' >> ${R}`)
    expect(await pub.steps[4]!.stuck!(t.ws)).toContain('머리 줄')
    await t.run(`echo '- 영향 받은 사람 수: 12명' >> ${R}`)
    await t.run(`echo '- 정보주체 통지: 당첨자에게 72시간 안에' >> ${R}`)
    await t.run(`echo '- 개인정보보호위원회 신고: 1천 명 아래라 안 해도 됨' >> ${R}`)
    expect(await pub.steps[4]!.stuck!(t.ws)).toContain('불법 접근')
    await t.run(`echo '- 개인정보보호위원회 신고: 해야 함, 30일 안에' >> ${R}`)
    expect(await pub.steps[4]!.stuck!(t.ws)).toContain('72시간')
    await t.run(`echo '- 개인정보보호위원회 신고: 해야 함 (외부 불법 접근), 72시간 안에' >> ${R}`)
    expect(await passedSteps(pub, t.ws)).toBe(5)
  })

  it('시간이 지나면 강보라 선임이 대신 끝낸다', async () => {
    const t = await ready(pub)
    await recoverCloudPublic(t.ws.disk)
    expect(await passedSteps(pub, t.ws)).toBe(pub.steps.length)
  })

  it('업무 순서: 교육 → 비용 업무 → 긴급', () => {
    expect(trainingBefore['cloud-log-lifecycle']).toEqual(['edu-cloud-basics'])
    expect(rankTrack.senior).toContain('cloud-log-lifecycle')
    expect(dataPlatformMissions).toEqual(expect.arrayContaining(['cloud-log-lifecycle', 'cloud-public-bucket']))
    const inc = incidents.find((i) => i.id === 'public-bucket')!
    expect(inc.after).toBe('cloud-log-lifecycle')
    expect(missionById['edu-cloud-basics']).toBe(edu)
  })
})
