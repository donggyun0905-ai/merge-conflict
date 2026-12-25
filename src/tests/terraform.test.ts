import { describe, expect, it } from 'vitest'
import { GiB, readState, saveState, seedObject } from '../objstore/engine'
import { format } from '../terraform/hcl'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const MAIN = `variable "team" {
  default = "data"
}

locals {
  name = "mc-\${var.team}-logs"
}

resource "aws_s3_bucket" "logs" {
  bucket = local.name
  tags = {
    team = var.team
  }
}

resource "aws_s3_bucket_public_access_block" "logs" {
  bucket                  = aws_s3_bucket.logs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

output "arn" {
  value = aws_s3_bucket.logs.arn
}
`

async function ready(main = MAIN) {
  const t = testWorkspace(freshDisk())
  const dir = `${HOME}/infra`
  await t.ws.disk.mkdirp(dir)
  await t.ws.disk.writeText(`${dir}/main.tf`, main)
  t.ws.cwd = dir
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replaceAll('\r', '')
  }
  const file = (text: string, name = 'main.tf') => t.ws.disk.writeText(`${dir}/${name}`, text)
  const cloud = () => readState(t.ws.disk)
  return { ...t, run, file, cloud, dir }
}

describe('연습용 Terraform', () => {
  it('init → plan → apply: 버킷이 진짜로 생기고, 다시 plan 하면 바꿀 것이 없다', async () => {
    const t = await ready()
    expect(await t.run('terraform plan')).toContain('terraform init')
    expect(await t.run('terraform init')).toContain('successfully initialized!')
    const plan = await t.run('terraform plan -out=tfplan')
    expect(plan).toContain('# aws_s3_bucket.logs will be created')
    expect(plan).toMatch(/\+ bucket += "mc-data-logs"/)
    expect(plan).toMatch(/\+ bucket += \(known after apply\)/)
    expect(plan).toContain('Plan: 2 to add, 0 to change, 0 to destroy.')
    expect((await t.cloud()).buckets['mc-data-logs']).toBeUndefined()
    const done = await t.run('terraform apply tfplan')
    expect(done).toContain('Apply complete! Resources: 2 added, 0 changed, 0 destroyed.')
    expect(done).toContain('arn = "arn:aws:s3:::mc-data-logs"')
    expect((await t.cloud()).buckets['mc-data-logs']!.tags).toEqual({ team: 'data' })
    expect(await t.run('terraform plan')).toContain('No changes. Your infrastructure matches the configuration.')
    expect(await t.run('terraform state list')).toBe('aws_s3_bucket.logs\naws_s3_bucket_public_access_block.logs\n')
    expect(await t.run('terraform apply tfplan')).toContain('Saved plan is stale')
  })

  it('콘솔에서 바꾼 것 (drift) 이 plan 에 보이고, apply 가 되돌린다', async () => {
    const t = await ready()
    await t.run('terraform init')
    await t.run('terraform apply -auto-approve')
    await t.run(
      'aws s3api put-public-access-block --bucket mc-data-logs --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=false,RestrictPublicBuckets=true',
    )
    const plan = await t.run('terraform plan')
    expect(plan).toMatch(/~ block_public_policy += false -> true/)
    expect(plan).toContain('Plan: 0 to add, 1 to change, 0 to destroy.')
    expect(await t.run('terraform apply -auto-approve')).toContain('0 added, 1 changed, 0 destroyed')
    expect((await t.cloud()).buckets['mc-data-logs']!.pab!.BlockPublicPolicy).toBe(true)
  })

  it('apply 는 yes 를 기다리고, 다른 답이면 그만둔다', async () => {
    const t = await ready()
    await t.run('terraform init')
    expect(await t.run('terraform apply')).toContain("Only 'yes' will be accepted")
    await t.shell.interact('y')
    expect((await t.cloud()).buckets['mc-data-logs']).toBeUndefined()
    await t.run('terraform apply')
    await t.shell.interact('yes')
    expect((await t.cloud()).buckets['mc-data-logs']).toBeDefined()
  })

  it('이름을 바꾸면 지우고 새로 만들기, moved 를 쓰면 그대로', async () => {
    const t = await ready()
    await t.run('terraform init')
    await t.run('terraform apply -auto-approve')
    const renamed = MAIN.replaceAll('"logs"', '"access"').replaceAll('bucket.logs', 'bucket.access')
    await t.file(renamed)
    const plan = await t.run('terraform plan')
    expect(plan).toContain('# (because aws_s3_bucket.logs is not in configuration)')
    expect(plan).toContain('Plan: 2 to add, 0 to change, 2 to destroy.')
    await t.file(
      renamed +
        ['aws_s3_bucket', 'aws_s3_bucket_public_access_block']
          .map((r) => `\nmoved {\n  from = ${r}.logs\n  to   = ${r}.access\n}\n`)
          .join(''),
    )
    const moved = await t.run('terraform plan')
    expect(moved).toContain('# aws_s3_bucket.logs has moved to aws_s3_bucket.access')
    expect(moved).toContain('Plan: 0 to add, 0 to change, 0 to destroy.')
    await t.run('terraform apply -auto-approve')
    expect(await t.run('terraform state list')).toContain('aws_s3_bucket.access\n')
  })

  it('버킷 이름은 못 고친다 (새로 만들기). 비지 않은 버킷은 지워지지 않고, prevent_destroy 는 plan 부터 막는다', async () => {
    const t = await ready()
    await t.run('terraform init')
    await t.run('terraform apply -auto-approve')
    const s = await t.cloud()
    seedObject(s.buckets['mc-data-logs']!, 'a.log', 'x\n', GiB, Date.now())
    await saveState(t.ws.disk, s)
    expect(await t.run('terraform plan -var team=ml')).toMatch(
      /~ bucket += "mc-data-logs" -> "mc-ml-logs" # forces replacement/,
    )
    const failed = await t.run('terraform apply -auto-approve -var team=ml')
    expect(failed).toContain('BucketNotEmpty')
    expect((await t.cloud()).buckets['mc-data-logs']!.objects['a.log']).toBeDefined()
    await t.file(
      MAIN.replace('bucket = local.name', 'bucket = local.name\n  lifecycle {\n    prevent_destroy = true\n  }'),
    )
    expect(await t.run('terraform plan -var team=ml')).toContain('Instance cannot be destroyed')
    expect(await t.run('terraform destroy')).toContain('Instance cannot be destroyed')
  })

  it('이미 있는 버킷: 만들면 409, import 하면 코드와의 차이가 보인다', async () => {
    const t = await ready('resource "aws_s3_bucket" "lake" {\n  bucket = "mc-data-lake"\n}\n')
    await t.run('terraform init')
    expect(await t.run('terraform apply -auto-approve')).toContain('BucketAlreadyOwnedByYou')
    expect(await t.run('terraform import aws_s3_bucket.lake mc-nope')).toContain('Cannot import non-existent')
    expect(await t.run('terraform import aws_s3_bucket.lake mc-data-lake')).toContain('Import successful!')
    expect(await t.run('terraform plan')).toMatch(/- "team" +\s*= "data" -> null/)
    await t.run('terraform state rm aws_s3_bucket.lake')
    await t.file(
      'import {\n  to = aws_s3_bucket.lake\n  id = "mc-data-lake"\n}\nresource "aws_s3_bucket" "lake" {\n  bucket = "mc-data-lake"\n  tags = {\n    team         = "data"\n    "data-class" = "internal"\n  }\n}\n',
    )
    expect(await t.run('terraform plan')).toContain('Plan: 1 to import, 0 to add, 0 to change, 0 to destroy.')
    expect(await t.run('terraform apply -auto-approve')).toContain('1 imported, 0 added')
    expect(await t.run('terraform plan')).toContain('No changes.')
  })

  it('for_each 는 키가 주소, count 는 순서가 주소: 가운데를 빼면 밀린다', async () => {
    const each = (list: string) =>
      `resource "aws_s3_bucket" "team" {\n  for_each = toset([${list}])\n  bucket   = "mc-team-\${each.key}"\n}\n`
    const count = (list: string) =>
      `locals {\n  teams = [${list}]\n}\nresource "aws_s3_bucket" "team" {\n  count  = length(local.teams)\n  bucket = "mc-team-\${local.teams[count.index]}"\n}\n`
    for (const [make, want] of [
      [each, 'Plan: 0 to add, 0 to change, 1 to destroy.'],
      [count, 'Plan: 1 to add, 0 to change, 2 to destroy.'],
    ] as const) {
      const t = await ready(make('"a1", "b2", "c3"'))
      await t.run('terraform init')
      expect(await t.run('terraform apply -auto-approve')).toContain('3 added')
      await t.file(make('"a1", "c3"'))
      expect(await t.run('terraform plan')).toContain(want)
    }
  })

  it('잠금은 누가 잡았는지 말하고, ID 가 맞아야 풀린다', async () => {
    const t = await ready()
    await t.run('terraform init')
    await t.file(
      JSON.stringify({ ID: 'abc-1', Operation: 'OperationTypeApply', Who: 'yuna@pc', Created: '2026-03-01' }),
      '.terraform.tfstate.lock.info',
    )
    expect(await t.run('terraform plan')).toContain('Who:       yuna@pc')
    expect(await t.run('terraform force-unlock nope')).toContain('does not match')
    expect(await t.run('terraform force-unlock abc-1')).toContain('successfully unlocked')
    expect(await t.run('terraform plan')).toContain('Plan: 2 to add')
  })

  it('틀린 설정은 파일과 줄을 말한다', async () => {
    const cases: [string, string][] = [
      ['resource "aws_s3_bucket" "a" {\n  bucket = local.nope\n}\n', 'Reference to undeclared local value'],
      ['resource "aws_s3_bucket" "a" {\n  buket = "x"\n}\n', 'main.tf line 2'],
      ['resource "aws_s3_bucket" "a" {\n  tags = {}\n}\n', 'The argument "bucket" is required'],
      ['resource "aws_ec2" "a" {\n}\n', 'does not support resource type "aws_ec2"'],
      ['resource "aws_s3_bucket" "a" {\n  bucket = \'x\'\n}\n', '큰따옴표만'],
      ['resource "aws_s3_bucket" "a" {\n  bucket = "x"\n', '닫지 않았어요'],
      [
        'resource "aws_s3_bucket_policy" "a" {\n  bucket = aws_s3_bucket.b.id\n  policy = "{}"\n}\n',
        'undeclared resource',
      ],
    ]
    for (const [src, want] of cases) {
      const t = await ready('')
      await t.run('terraform init')
      await t.file(src)
      expect(await t.run('terraform init'), src).toMatch(/Error|initialized/)
      await t.ws.disk.mkdirp(`${t.dir}/.terraform`)
      await t.file('{}', '.terraform/providers.json')
      expect(await t.run('terraform plan'), src).toContain(want)
    }
  })

  it('수명 주기 · IAM 정책도 코드로, JSON 은 뜻이 같으면 같은 것', async () => {
    const t = await ready(`resource "aws_s3_bucket" "tmp" {
  bucket = "mc-tmp"
}
resource "aws_s3_bucket_lifecycle_configuration" "tmp" {
  bucket = aws_s3_bucket.tmp.id
  rule {
    id     = "old"
    status = "Enabled"
    filter {
      prefix = "tmp/"
    }
    expiration {
      days = 7
    }
  }
}
resource "aws_iam_user" "bot" {
  name = "report-bot"
}
resource "aws_iam_user_policy" "bot" {
  name = "read"
  user = aws_iam_user.bot.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "s3:GetObject"
      Resource = "\${aws_s3_bucket.tmp.arn}/*"
    }]
  })
}
`)
    await t.run('terraform init')
    expect(await t.run('terraform apply -auto-approve')).toContain('4 added')
    const s = await t.cloud()
    expect(s.buckets['mc-tmp']!.lifecycle![0]!.Expiration).toEqual({ Days: 7 })
    expect(s.users['report-bot']!.policies.read).toContain('arn:aws:s3:::mc-tmp/*')
    expect(await t.run('terraform plan')).toContain('No changes.')
    expect(await t.run('terraform destroy -auto-approve')).toContain('4 destroyed')
    expect((await t.cloud()).users['report-bot']).toBeUndefined()
  })

  it('fmt: 들여쓰기 두 칸, = 줄 맞추기, 두 번 해도 같다', async () => {
    const nice = format(MAIN)
    expect(format(nice)).toBe(nice)
    expect(format('resource "a" "b" {\nbucket="x"\n    force_destroy   = true\n}')).toBe(
      'resource "a" "b" {\n  bucket        = "x"\n  force_destroy = true\n}\n',
    )
  })
})
