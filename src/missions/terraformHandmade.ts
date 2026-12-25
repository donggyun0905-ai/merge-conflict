import { DAY, GiB, allBlocked, newBucket, readState, saveState, seedObject } from '../objstore/engine'
import type { CloudState } from '../objstore/engine'
import { hasWork, held, planNow, readConfig, readTfState, sources } from '../terraform/engine'
import { TfError } from '../terraform/hcl'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어, after `cloud-log-lifecycle`: a bucket someone made by hand two years ago is brought under Terraform.
 * The code names it only, so an apply would fail (it exists) and, once imported, would strip its tags. Import it,
 * write down what it really is until the plan says No changes, then make the one change the partner asked for.
 */
export const TF_DIR = `${HOME}/infra-exchange`
export const TF_MAIN = `${TF_DIR}/main.tf`
export const EXCHANGE = 'mc-partner-exchange'

const facts = () => ({
  team: perDeal('platform', 'settlement', 'sales'),
  /** What inbox/ is kept for now, and what the partner asked for. */
  inbox: perDeal(30, 14, 21),
  asked: perDeal(60, 45, 90),
  /** settled/ moves to a cheaper class after this many days. */
  settle: perDeal(90, 180, 120),
})

const FIRST = `# 협력사와 파일을 주고받는 버킷
resource "aws_s3_bucket" "exchange" {
  bucket = "${EXCHANGE}"
}
`

const blocks = (inbox: number) => {
  const f = facts()
  return `
resource "aws_s3_bucket_public_access_block" "exchange" {
  bucket = aws_s3_bucket.exchange.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "exchange" {
  bucket = aws_s3_bucket.exchange.id

  rule {
    id     = "inbox"
    status = "Enabled"

    filter {
      prefix = "inbox/"
    }

    expiration {
      days = ${inbox}
    }
  }

  rule {
    id     = "settled"
    status = "Enabled"

    filter {
      prefix = "settled/"
    }

    transition {
      days          = ${f.settle}
      storage_class = "GLACIER_IR"
    }
  }
}
`
}
const tagged = () => `# 협력사와 파일을 주고받는 버킷
resource "aws_s3_bucket" "exchange" {
  bucket = "${EXCHANGE}"

  tags = {
    team         = "${facts().team}"
    "data-class" = "confidential"
  }
}
`
const KEEP = `
  lifecycle {
    prevent_destroy = true
  }
}
`

const readme = () => `# 손으로 만든 버킷을 코드로

- ${EXCHANGE}: 협력사와 정산 파일을 주고받는 버킷. 2년 전에 콘솔에서 손으로 만들었고, 만든 사람은 퇴사했어요.
- 지금도 매일 쓰고 있어요. **설정이 잠깐이라도 바뀌면 안 돼요.** 태그 (비용 · 등급), 공개 차단, 수명 주기가 다 걸려 있어요.
- 지난주에 main.tf 에 이름만 적고 apply 했다가 실패했어요 (error.log).

## 할 일
1. 버킷을 terraform 이 맡게 한다 (만들지 말고 가져오기)
2. main.tf 를 지금 모습과 똑같이 적는다: \`terraform plan\` 이 **No changes** 가 될 때까지. 공개 차단과 수명 주기도 각각 맡긴다
3. 그다음에야 바꾼다: 협력사 요청으로 inbox/ 를 ${facts().inbox}일이 아니라 **${facts().asked}일** 뒤에 지우게. 그리고 실수로 버킷을 못 지우게 (prevent_destroy)

## 가져올 때 쓰는 주소
| 종류 | 무엇 | id |
| aws_s3_bucket | 버킷 · 태그 | 버킷 이름 |
| aws_s3_bucket_public_access_block | 공개 차단 | 버킷 이름 |
| aws_s3_bucket_lifecycle_configuration | 수명 주기 | 버킷 이름 |
`

const ERROR_LOG = `$ terraform apply -auto-approve
aws_s3_bucket.exchange: Creating...
╷
│ Error: creating S3 Bucket (${EXCHANGE}): operation error S3: CreateBucket, https response error StatusCode: 409, BucketAlreadyOwnedByYou: Your previous request to create the named bucket succeeded and you already own it.
╵
`

function seed(s: CloudState, now: number) {
  const f = facts()
  const b = newBucket(now - 730 * DAY, { team: f.team, 'data-class': 'confidential' })
  b.pab = allBlocked()
  b.lifecycle = [
    { ID: 'inbox', Status: 'Enabled', Filter: { Prefix: 'inbox/' }, Expiration: { Days: f.inbox } },
    {
      ID: 'settled',
      Status: 'Enabled',
      Filter: { Prefix: 'settled/' },
      Transitions: [{ Days: f.settle, StorageClass: 'GLACIER_IR' }],
    },
  ]
  for (let i = 0; i < 6; i++)
    seedObject(b, `inbox/order-${i + 1}.csv`, 'id,amount\n1,1200\n', 40_000 + i * 900, now - (i * 2 + 1) * DAY)
  for (let i = 0; i < 12; i++)
    seedObject(b, `settled/month-${String(i + 1).padStart(2, '0')}.csv`, 'id,amount\n', GiB, now - (i * 30 + 3) * DAY)
  s.buckets[EXCHANGE] = b
}

async function prepare(disk: Disk) {
  if (await disk.exists(`${TF_DIR}/README.md`)) return
  await disk.mkdirp(TF_DIR)
  await disk.writeText(`${TF_DIR}/README.md`, readme())
  await disk.writeText(`${TF_DIR}/error.log`, ERROR_LOG)
  await disk.writeText(TF_MAIN, FIRST)
  const s = await readState(disk)
  seed(s, Date.now())
  await saveState(disk, s)
}

const real = async (ws: Workspace) => (await readState(ws.disk)).buckets[EXCHANGE]

/** What of the bucket is no longer as its owners left it (the inbox days aside, which step 3 changes). */
async function broken(ws: Workspace): Promise<string | null> {
  const f = facts()
  const b = await real(ws)
  if (!b || Object.keys(b.objects).filter((k) => k.startsWith('settled/')).length < 12)
    return '버킷이나 안의 파일이 사라졌어요. 미리 보기에 destroy 가 있으면 멈춰야 해요.'
  if (b.tags.team !== f.team || b.tags['data-class'] !== 'confidential')
    return `버킷의 태그가 바뀌었어요. 코드에 안 적힌 태그는 apply 가 지워요. 원래는 team=${f.team}, data-class=confidential 이었어요. 코드에 적고 apply 하면 돌아와요.`
  if (!b.pab || !Object.values(b.pab).every(Boolean)) return '공개 차단이 꺼졌어요. 네 가지 모두 true 여야 해요.'
  const rule = (p: string) => b.lifecycle?.find((r) => (r.Filter?.Prefix ?? r.Prefix) === p && r.Status === 'Enabled')
  const settled = rule('settled/')?.Transitions?.[0]
  if (b.lifecycle?.length !== 2 || settled?.Days !== f.settle || settled.StorageClass !== 'GLACIER_IR')
    return `수명 주기 규칙이 바뀌었어요. settled/ 는 ${f.settle}일 뒤 GLACIER_IR, inbox/ 는 지우기, 규칙은 둘이에요.`
  const days = rule('inbox/')?.Expiration?.Days
  if (days !== f.inbox && days !== f.asked) return `inbox/ 가 ${days ?? '?'}일로 바뀌었어요. README 를 다시 봐요.`
  return null
}

const TYPES3 = ['aws_s3_bucket', 'aws_s3_bucket_public_access_block', 'aws_s3_bucket_lifecycle_configuration']
/** The kinds of this bucket's settings the state holds. */
async function taken(ws: Workspace) {
  const state = await readTfState(ws.disk, TF_DIR).catch((e) => {
    if (e instanceof TfError) return null
    throw e
  })
  return new Set((state ? held(state) : []).filter((h) => h.inst.attributes.id === EXCHANGE).map((h) => h.type))
}
/** The same value with its keys in order, to compare as text. */
const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, x]) => [k, sorted(x)]),
        )
      : v
/** No changes; or only the one asked for in step 3 (the inbox days), written down and not applied yet. */
const settledPlan = async (ws: Workspace) => {
  const p = await planNow(ws.disk, TF_DIR)
  if (!p) return false
  if (!hasWork(p)) return true
  const { inbox, asked } = facts()
  const left = p.changes.filter((c) => c.action !== 'noop')
  const as = (v: unknown) => JSON.stringify(v).replaceAll(`"days":${asked}}`, `"days":${inbox}}`)
  return (
    left.length === 1 &&
    left[0]!.action === 'update' &&
    left[0]!.type === 'aws_s3_bucket_lifecycle_configuration' &&
    as(sorted(left[0]!.before)) === as(sorted(left[0]!.after))
  )
}
const imported = async (ws: Workspace) => (await taken(ws)).has('aws_s3_bucket') && !(await broken(ws))
const written = async (ws: Workspace) => {
  const have = await taken(ws)
  return TYPES3.every((t) => have.has(t)) && !(await broken(ws)) && (await settledPlan(ws))
}
const kept = async (ws: Workspace) => {
  try {
    const c = readConfig(await sources(ws.disk, TF_DIR))
    return c.resources.some((r) => r.type === 'aws_s3_bucket' && r.prevent)
  } catch (e) {
    if (e instanceof TfError) return false
    throw e
  }
}
const days = async (ws: Workspace) =>
  (await real(ws))?.lifecycle?.find((r) => (r.Filter?.Prefix ?? r.Prefix) === 'inbox/')?.Expiration?.Days
const appliedNow = async (ws: Workspace) => {
  const p = await planNow(ws.disk, TF_DIR)
  return !!p && !hasWork(p)
}
const changed = async (ws: Workspace) =>
  (await written(ws)) && (await appliedNow(ws)) && (await days(ws)) === facts().asked && (await kept(ws))

const IMPORT = (type: string) => `terraform import ${type}.exchange ${EXCHANGE}`
const TAB = `**클라우드 콘솔** \`Terraform\` 탭 (폴더 \`~/infra-exchange\`)`

export const terraformHandmade: MissionDef = dealtMission(() => {
  const f = facts()
  return {
    id: 'terraform-handmade-bucket',
    title: '손으로 만든 버킷을 코드로',
    summary:
      '2년 전 콘솔에서 손으로 만든 협력사 버킷을 Terraform 이 맡게 한다. 가져오고 (import), 코드를 진짜와 똑같이 적어 No changes 를 만든 다음에야 요청받은 하나를 바꾼다.',
    rank: '시니어',
    skill: 'AWS · 보안',
    service: 'Dativus',
    from: 'devil',
    chapter: 'cloud-governance',
    names: ['~/infra-exchange/main.tf', EXCHANGE],
    parSeconds: 1200,
    parCommands: 18,

    setup: prepare,
    prepareWork: prepare,

    steps: [
      {
        id: 'import',
        label: `${EXCHANGE} 를 새로 만들지 않고 aws_s3_bucket.exchange 로 가져오기`,
        hint: `\`cd ~/infra-exchange\` → \`cat README.md error.log\` → \`terraform init\` → \`${IMPORT('aws_s3_bucket')}\`. 가져오기는 상태 파일에만 적고 버킷은 안 건드려요.`,
        gui: `${TAB} → \`init\` → 가져오기 칸에 주소 \`aws_s3_bucket.exchange\`, id \`${EXCHANGE}\` → \`import\`.`,
        check: imported,
        stuck: broken,
      },
      {
        id: 'same',
        label: 'main.tf 를 진짜와 똑같이 적어 plan 이 No changes (공개 차단 · 수명 주기도 가져오기)',
        hint: `지금 모습은 \`terraform state show aws_s3_bucket.exchange\`, \`aws s3api get-public-access-block --bucket ${EXCHANGE}\`, \`aws s3api get-bucket-lifecycle-configuration --bucket ${EXCHANGE}\`. main.tf 에 tags 와 \`aws_s3_bucket_public_access_block\` · \`aws_s3_bucket_lifecycle_configuration\` 블록을 적고, \`${IMPORT(TYPES3[1]!)}\` · \`${IMPORT(TYPES3[2]!)}\` → \`terraform plan\` 에 남은 줄이 없을 때까지 고쳐요. 여기서는 apply 하지 않아요. 블록 모양은 [교재](클라우드 · 거버넌스) 의 Terraform 표에 있어요.`,
        gui: `**클라우드 콘솔** \`S3\` 탭에서 버킷의 \`권한\` · \`수명 주기\` 를 보고, **코드** 앱에서 main.tf 에 적어요. \`Terraform\` 탭에서 나머지 둘도 \`import\` 하고 \`plan\` 이 No changes 가 될 때까지.`,
        check: written,
        async stuck(ws) {
          const b = await broken(ws)
          if (b) return b
          const have = await taken(ws)
          const left = TYPES3.filter((t) => !have.has(t))
          if (left.length && left.length < 3)
            return `아직 안 가져온 것: ${left.join(', ')}. main.tf 에 resource 블록을 먼저 쓰고 import 해요.`
          if (!left.length)
            return '셋 다 가져왔어요. `terraform plan` 에 남은 `~` 나 `-` 줄이 있으면, 클라우드가 아니라 코드를 고쳐요.'
          return null
        },
      },
      {
        id: 'change',
        label: `inbox/ 를 ${f.asked}일 뒤 지우게 바꾸고, 버킷에 prevent_destroy 를 달아 apply`,
        hint: `수명 주기의 inbox 규칙 \`days = ${f.asked}\`, 버킷 블록에 \`lifecycle { prevent_destroy = true }\` → \`terraform plan -out=tfplan\` 이 \`0 to add, 1 to change, 0 to destroy\` 인지 보고 → \`terraform apply tfplan\`.`,
        gui: `**코드** 앱에서 두 곳을 고치고, ${TAB} 에서 \`plan\` → \`apply\`.`,
        check: changed,
        async stuck(ws) {
          const b = await broken(ws)
          if (b) return b
          if ((await days(ws)) === f.asked && !(await kept(ws)))
            return '기한은 바뀌었어요. 버킷 블록 (aws_s3_bucket) 안에 `lifecycle { prevent_destroy = true }` 도 넣어요.'
          if ((await days(ws)) === f.inbox && (await kept(ws)))
            return `prevent_destroy 는 들어갔어요. 클라우드의 inbox/ 는 아직 ${f.inbox}일이에요. 코드를 ${f.asked}일로 고치고 apply 해요.`
          return null
        },
      },
    ],

    solution: [
      {
        title: '왜 실패했나',
        commands: ['cd ~/infra-exchange', 'cat README.md error.log', 'terraform init'],
        text: '이미 있는 것을 또 만들려고 했다 (409). 상태 파일에 없으면 terraform 은 없는 줄 안다.',
      },
      {
        title: '가져오기',
        commands: [IMPORT('aws_s3_bucket'), 'terraform plan'],
        text: 'import 는 상태 파일에만 적는다. 지금 apply 하면 코드에 없는 태그 둘이 지워진다. plan 이 그것을 미리 말해 준다.',
      },
      {
        title: '진짜 모습 보기',
        commands: [
          'terraform state show aws_s3_bucket.exchange',
          `aws s3api get-public-access-block --bucket ${EXCHANGE}`,
          `aws s3api get-bucket-lifecycle-configuration --bucket ${EXCHANGE}`,
        ],
        text: '클라우드가 맞고 코드가 틀린 때다. 그래서 코드를 고친다.',
      },
      {
        title: '그대로 적기',
        edit: { file: TF_MAIN, find: FIRST, replace: tagged() + blocks(f.inbox) },
        text: '태그, 공개 차단, 수명 주기. S3 는 설정마다 리소스가 따로다.',
      },
      {
        title: '나머지도 가져오고 No changes',
        commands: [IMPORT(TYPES3[1]!), IMPORT(TYPES3[2]!), 'terraform plan'],
        text: 'No changes 가 나온 순간부터 이 버킷은 코드로 설명된다. 여기까지 버킷은 1초도 안 바뀌었다.',
      },
      {
        title: '이제 바꾸기: 기한',
        edit: { file: TF_MAIN, find: `days = ${f.inbox}\n`, replace: `days = ${f.asked}\n` },
        text: '맞춘 다음에 바꿔야 plan 에 내가 바꾼 것만 보인다.',
      },
      {
        title: '지우기 막기',
        edit: {
          file: TF_MAIN,
          find: '    "data-class" = "confidential"\n  }\n}\n',
          replace: `    "data-class" = "confidential"\n  }\n${KEEP}`,
        },
        text: 'prevent_destroy 가 있으면 버킷을 지우는 계획은 plan 에서 멈춘다.',
      },
      {
        title: '하나만 바뀌는지 보고 적용',
        commands: ['terraform plan -out=tfplan', 'terraform apply tfplan', 'terraform plan'],
        text: '0 to add, 1 to change, 0 to destroy. 본 계획을 그대로 적용했다.',
      },
    ],

    story: {
      assign: [
        {
          from: 'devil',
          text: `협력사 버킷 하나가 아직도 손으로 돌아간다. 만든 사람은 나갔고. ~/infra-exchange 에 코드로 옮겨. 매일 쓰는 거니까 멈추면 안 되고.`,
          prompt: 'd-tf-handmade',
        },
        {
          from: 'bora',
          text: '순서가 중요해요. 가져오고, 똑같이 적고, 그다음에 바꾸기. No changes 를 보기 전에는 apply 금지예요.',
        },
      ],
      steps: {
        import: [
          {
            from: 'bora',
            text: '이제 terraform 이 이 버킷을 알아요. plan 을 봐요. 태그를 지우겠다고 하죠? 코드가 아직 진짜를 다 모르는 거예요.',
          },
        ],
        same: [
          {
            from: 'bora',
            text: `No changes! 이제 마음 놓고 바꿔도 돼요. 협력사가 부탁한 ${f.asked}일, 그리고 prevent_destroy.`,
          },
        ],
      },
      complete: [
        { from: 'devil', text: '협력사에서 아무 연락도 없네. 그게 잘된 거다.' },
        {
          from: 'bora',
          text: '손으로 만든 게 아직 열몇 개 더 있어요. 오늘 한 순서 그대로 하나씩 옮기면 돼요. 다음 사람이 "이거 왜 이래요?" 할 때 Git 을 보여 줄 수 있게요.',
        },
      ],
      prompts: {
        'd-tf-handmade': [
          {
            text: '먼저 가져와서 지금 모습과 똑같이 적고, 차이가 없는 것을 확인한 다음 바꾸겠습니다.',
            effects: { devil: 5 },
            reactions: [{ from: 'devil', text: '그래. 순서 지켜.' }],
          },
          {
            text: '지우고 terraform 으로 새로 만들면 더 깔끔하지 않을까요?',
            effects: { devil: -3 },
            reactions: [{ from: 'devil', text: '안에 있는 파일은? …가져와서 해.' }],
          },
        ],
      },
    },
  }
})
