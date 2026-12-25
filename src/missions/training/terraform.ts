import { readState, saveState } from '../../objstore/engine'
import { hasWork, held, planNow, readTfState } from '../../terraform/engine'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Terraform (시니어, before `terraform-handmade-bucket`), taught by 강보라 (보안팀): read a plan, apply
 * the saved one, change a tag in the code, and find by `plan` what someone turned off by hand in the console.
 * Judged by the state file, the cloud and the command log: the terminal and the console's Terraform tab both count.
 */
export const EDU_TF_DIR = `${HOME}/edu-terraform`
export const EDU_TF_MAIN = `${EDU_TF_DIR}/main.tf`
export const EDU_TF_BUCKET = 'mc-edu-tf'
export const TAG_TODO = '    # TODO: 데이터 등급 태그'
export const TAG_DONE = '    "data-class" = "internal"'

export const EDU_MAIN = `# 클라우드에 있어야 할 모습을 적어요. 만드는 순서는 terraform 이 정해요.

resource "aws_s3_bucket" "edu" {
  bucket = "${EDU_TF_BUCKET}"

  tags = {
    team = "data"
${TAG_TODO}
  }
}

# 이 버킷은 누구도 공개로 못 바꾸게
resource "aws_s3_bucket_public_access_block" "edu" {
  bucket = aws_s3_bucket.edu.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

output "bucket_arn" {
  value = aws_s3_bucket.edu.arn
}
`

async function clear(disk: Disk, dir: string): Promise<void> {
  for (const f of await disk.pfs.readdir(dir)) {
    const path = `${dir}/${f}`
    if (await disk.isDir(path)) {
      await clear(disk, path)
      await disk.pfs.rmdir(path)
    } else await disk.pfs.unlink(path)
  }
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_TF_DIR)
  await clear(disk, EDU_TF_DIR)
  await disk.writeText(EDU_TF_MAIN, EDU_MAIN)
  const s = await readState(disk)
  delete s.buckets[EDU_TF_BUCKET]
  await saveState(disk, s)
}

const lastRun = (ws: Workspace, pattern: RegExp) =>
  (ws.commandLog ?? []).map((c) => c.kind === 'shell' && pattern.test(c.input)).lastIndexOf(true)
const PLAN = /terraform (-chdir=\S+ )?plan\b/
const OFF = new RegExp(
  `aws s3api (?=.*${EDU_TF_BUCKET})(delete-public-access-block|put-public-access-block.*=false)`,
  'i',
)

const bucketOf = async (ws: Workspace) => (await readState(ws.disk)).buckets[EDU_TF_BUCKET]
const initialized = (ws: Workspace) => ws.disk.exists(`${EDU_TF_DIR}/.terraform/providers.json`)
const inState = async (ws: Workspace) => held(await readTfState(ws.disk, EDU_TF_DIR)).map((h) => h.addr)

const planned = async (ws: Workspace) => (await initialized(ws)) && lastRun(ws, PLAN) >= 0
const applied = async (ws: Workspace) =>
  !!(await bucketOf(ws)) &&
  (await inState(ws)).filter((a) => /^aws_s3_bucket(_public_access_block)?\.edu$/.test(a)).length === 2
const tagged = async (ws: Workspace) => {
  const real = (await bucketOf(ws))?.tags
  const known = held(await readTfState(ws.disk, EDU_TF_DIR)).find((h) => h.addr === 'aws_s3_bucket.edu')
  const tags = known?.inst.attributes.tags as Record<string, unknown> | null | undefined
  return real?.['data-class'] === 'internal' && real.team === 'data' && tags?.['data-class'] === 'internal'
}
const found = async (ws: Workspace) => {
  const off = lastRun(ws, OFF)
  return off >= 0 && lastRun(ws, PLAN) > off
}
const back = async (ws: Workspace) => {
  const b = await bucketOf(ws)
  const p = await planNow(ws.disk, EDU_TF_DIR)
  return (
    (await found(ws)) && !!b?.pab && Object.values(b.pab).every(Boolean) && (await tagged(ws)) && !!p && !hasWork(p)
  )
}

const TAB = `**클라우드 콘솔** \`Terraform\` 탭 → 폴더 \`~/edu-terraform\``
const PAB = (on: boolean) =>
  `aws s3api put-public-access-block --bucket ${EDU_TF_BUCKET} --public-access-block-configuration BlockPublicAcls=${on},IgnorePublicAcls=${on},BlockPublicPolicy=${on},RestrictPublicBuckets=${on}`

export const terraformTraining: MissionDef = {
  id: 'edu-terraform-basics',
  title: '기초 교육: Terraform 으로 클라우드를 코드로',
  summary:
    '연습 폴더 ~/edu-terraform 의 main.tf 로 버킷을 만든다. plan 을 읽고 apply 하고, 태그를 코드로 더하고, 콘솔에서 손으로 바꾼 것을 plan 으로 찾아 되돌린다.',
  rank: '시니어',
  skill: 'AWS · 보안',
  service: '기초 교육',
  from: 'angel',
  chapter: 'cloud-governance',
  names: ['~/edu-terraform/main.tf', EDU_TF_BUCKET],
  parSeconds: 540,
  parCommands: 11,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'plan',
      label: 'main.tf 를 읽고 무엇이 생길지 미리 보기 (terraform plan)',
      hint: '`cd ~/edu-terraform` → `cat main.tf` → `terraform init` (한 번만) → `terraform plan -out=tfplan`. 마지막 줄이 `Plan: 2 to add, 0 to change, 0 to destroy.` 예요.',
      gui: `${TAB} → \`init\` → \`plan\`. 결과의 마지막 줄 \`Plan: 2 to add …\` 를 봐요.`,
      check: planned,
      async stuck(ws) {
        if (lastRun(ws, PLAN) >= 0 && !(await initialized(ws)))
          return '`terraform init` 을 먼저 해야 해요. 그리고 main.tf 가 있는 폴더 (~/edu-terraform) 에서 해요.'
        return null
      },
    },
    {
      id: 'apply',
      label: '본 계획 그대로 만들기 (terraform apply)',
      hint: '`terraform apply tfplan` (저장한 계획을 그대로). 그냥 `terraform apply` 를 하면 계획을 다시 보여 주고 `yes` 를 기다려요. `terraform state list` 로 terraform 이 맡은 것을 봐요.',
      gui: `${TAB} → \`apply\`, 그다음 \`state list\`. 바로 앞에서 본 계획이 그대로 실행돼요.`,
      check: applied,
    },
    {
      id: 'tag',
      label: 'main.tf 의 태그에 "data-class" = "internal" 을 더해 apply 하기',
      hint: `\`code main.tf\` 에서 TODO 줄을 \`"data-class" = "internal"\` 로 바꾸고 저장 → \`terraform plan -out=tfplan\` (\`~\` 는 바꾸기, 1 to change) → \`terraform apply tfplan\`.`,
      gui: `**코드** 앱에서 ~/edu-terraform/main.tf 의 TODO 줄을 \`"data-class" = "internal"\` 로 바꾸고 저장. ${TAB} → \`plan\` → \`apply\`.`,
      check: tagged,
      async stuck(ws) {
        const text = await ws.disk.readText(EDU_TF_MAIN).catch(() => '')
        const real = (await bucketOf(ws))?.tags['data-class']
        if (!real && /"?data-class"?\s*=\s*"internal"/.test(text.replace(/#.*$/gm, '')))
          return '코드는 고쳤는데 클라우드에는 아직이에요. plan 을 다시 만들고 apply 해요. 옛 계획 파일은 옛 코드 그대로예요.'
        if (real === 'internal' && !/data-class/.test(text.replace(/#.*$/gm, '')))
          return '태그를 콘솔에서 직접 달았네요. main.tf 에 없으면 다음 apply 때 terraform 이 지워요. 코드에 적어요.'
        return null
      },
    },
    {
      id: 'drift',
      label: '콘솔에서 공개 차단을 손으로 끄고, plan 이 찾아내는지 보기',
      hint: `급한 누군가가 콘솔에서 껐다고 쳐요: \`${PAB(false)}\` → \`terraform plan\`. \`false -> true\` 네 줄이 보여요. 코드와 진짜가 달라진 것을 **드리프트** 라고 해요.`,
      gui: `**클라우드 콘솔** \`S3\` 탭에서 ${EDU_TF_BUCKET} → \`권한\` 의 네 칸을 끄고 \`공개 차단 저장\`. 그다음 \`Terraform\` 탭에서 \`plan\`.`,
      check: found,
    },
    {
      id: 'back',
      label: 'apply 로 코드에 적힌 모습으로 되돌리고, plan 이 No changes 인지 보기',
      hint: '`terraform apply -auto-approve` → `terraform plan`. `No changes.` 가 나오면 코드와 클라우드가 같아요.',
      gui: `${TAB} → \`plan\` → \`apply\` → 다시 \`plan\`. \`No changes.\` 가 나와요.`,
      check: back,
      async stuck(ws) {
        const b = await bucketOf(ws)
        if (!b?.pab || !Object.values(b.pab).every(Boolean)) return null
        return '공개 차단은 켜졌는데 plan 에 아직 할 일이 남아 있어요. `terraform plan` 으로 무엇이 다른지 봐요.'
      },
    },
  ],

  solution: [
    {
      title: '읽고, 준비하고, 미리 보기',
      commands: ['cd ~/edu-terraform', 'cat main.tf', 'terraform init', 'terraform plan -out=tfplan'],
      text: '+ 는 만들기. 아직 아무것도 안 바뀌었다. plan 은 몇 번을 해도 안전하다.',
    },
    {
      title: '그대로 만들기',
      commands: ['terraform apply tfplan', 'terraform state list', 'aws s3 ls'],
      text: '저장한 계획을 apply 하면 본 것과 한 것이 같다. 무엇을 맡았는지는 terraform.tfstate (상태 파일) 에 적힌다.',
    },
    {
      title: '코드로 바꾸기',
      edit: { file: EDU_TF_MAIN, find: TAG_TODO, replace: TAG_DONE },
      text: '바꾸고 싶은 것도 코드에 적는다. 누가 왜 바꿨는지 Git 에 남는다.',
    },
    {
      title: '바뀔 것만 보고 적용',
      commands: ['terraform plan -out=tfplan', 'terraform apply tfplan'],
      text: '~ 는 그 자리에서 바꾸기. 버킷을 새로 만들지 않고 태그만 더한다.',
    },
    {
      title: '손으로 바꾼 것 찾기',
      commands: [PAB(false), 'terraform plan'],
      text: 'plan 은 먼저 진짜 모습을 읽는다. 그래서 콘솔에서 바꾼 것 (드리프트) 이 false -> true 로 보인다.',
    },
    {
      title: '되돌리기',
      commands: ['terraform apply -auto-approve', 'terraform plan'],
      text: 'No changes 는 "코드에 적힌 것이 곧 지금 모습" 이라는 뜻이다. 회사에서는 이것을 매일 아침 자동으로 확인한다.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '클라우드 교육 2부예요. 이번에도 {{bora}} 님이 해 줄 거예요!' },
      {
        from: 'bora',
        text: '콘솔에서 누른 건 아무 데도 안 남아요. 그래서 우리는 클라우드도 코드로 적어요. `cd ~/edu-terraform`, `cat main.tf` 부터요. plan 은 보기만 하는 거라 겁내지 않아도 돼요.',
      },
    ],
    steps: {
      plan: [
        { from: 'bora', text: '2 to add. 이 숫자를 소리 내서 읽는 버릇을 들여요. 특히 destroy 숫자. 이제 apply.' },
      ],
      apply: [{ from: 'bora', text: '생겼어요. 이제 등급 태그를 콘솔 말고 코드에 더해 봐요.' }],
      tag: [
        {
          from: 'bora',
          text: '1 to change 였죠? 이번엔 나쁜 짓을 해 볼 거예요. 콘솔에서 공개 차단을 손으로 끄고, 코드는 그대로 둔 채 plan 을 봐요.',
        },
      ],
      drift: [
        {
          from: 'bora',
          text: '들켰죠? 코드와 진짜가 달라진 것, 드리프트예요. 이번에는 코드가 맞으니까 apply 로 되돌려요.',
        },
      ],
    },
    complete: [
      {
        from: 'bora',
        text: 'No changes. 제일 좋아하는 두 단어예요. 진짜 일에서는 콘솔이 맞고 코드가 틀릴 때도 있어요. 그때는 apply 말고 코드를 고쳐요.',
      },
    ],
  },
}
