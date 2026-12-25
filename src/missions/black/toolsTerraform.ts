import { DAY, GiB, readState as readCloud, saveState as saveCloud, seedObject } from '../../objstore/engine'
import type { Workspace } from '../../terminal/workspace'
import { LOCK, hasWork, planNow, readConfig, sources } from '../../terraform/engine'
import type { Plan } from '../../terraform/engine'
import { HOME } from '../../terminal/fs'
import { ANSWERS, edit, job, lookUp, range, repo, saveWork, sh } from './parts'

/** 도구를 진짜로 만지는 일, Terraform (2026-12-25 보완점 3): a rename in the code that would destroy every bucket. */

const ID = 'black-rename-only'
const DIR = `${HOME}/black/${ID}`

export const renameOnly = job((pick) => {
  // The old list is not in the order of its names: b[0] is not the first key of the new one.
  const teams = pick(
    ['settle', 'ads', 'hr', 'log'],
    ['pay', 'log', 'ads'],
    ['shop', 'crm', 'log', 'ads', 'hr'],
    ['log', 'settle', 'crm', 'ads'],
  )
  const OPEN = 'ads'
  const LOG = 'log'
  const nameOf = (t: string) => `black-${t}-files`
  const codeDays = pick(30, 14, 30, 21)
  const realDays = pick(180, 120, 90, 150)
  const LOCK_ID = pick(
    '5f1c2a77-0b3e-4c1d-9a52-1e6f77d0c9b4',
    'c2a9e410-77d5-4b0f-8e13-90ab4f61d2e7',
    '18d7b3f2-4e6a-49c8-b7f0-3c5a2e9d8b16',
    'e40b6c95-21fd-4a37-8c6e-d5f7a1083b92',
  )
  const PERSON = pick('dohyun', 'minseo', 'jaewon', 'sora')
  const list = teams.map((t) => `"${t}"`).join(', ')

  const pabBody = `  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
`
  const lifecycle = (name: string, bucket: string) =>
    `
# 로그의 tmp/ 는 오래 두지 않는다
resource "aws_s3_bucket_lifecycle_configuration" "${name}" {
  bucket = ${bucket}

  rule {
    id     = "tmp"
    status = "Enabled"

    filter {
      prefix = "audit/"
    }

    expiration {
      days = ${codeDays}
    }
  }
}
`
      .replace('tmp/ 는 오래 두지 않는다', '보관 기간')
      .replace('"tmp"', '"audit"')

  const OLD = `locals {
  teams = [${list}]
}

resource "aws_s3_bucket" "b" {
  count  = length(local.teams)
  bucket = "black-\${local.teams[count.index]}-files"

  tags = {
    team = local.teams[count.index]
  }
}

resource "aws_s3_bucket_public_access_block" "b" {
  count  = length(local.teams)
  bucket = aws_s3_bucket.b[count.index].id

${pabBody}${lifecycle('old', `aws_s3_bucket.b[${teams.indexOf(LOG)}].id`)}`

  const TAGS = `  tags = {
    team = each.key
  }
}
`
  const NEW = `locals {
  teams = toset([${list}])
}

resource "aws_s3_bucket" "team" {
  for_each = local.teams
  bucket   = "black-\${each.key}-files"

${TAGS}
resource "aws_s3_bucket_public_access_block" "team" {
  for_each = local.teams
  bucket   = aws_s3_bucket.team[each.key].id

${pabBody}${lifecycle('audit', `aws_s3_bucket.team["${LOG}"].id`)}`

  const MOVED = [
    ...teams.flatMap((t, i) =>
      ['aws_s3_bucket', 'aws_s3_bucket_public_access_block'].map(
        (type) => `
moved {
  from = ${type}.b[${i}]
  to   = ${type}.team["${t}"]
}
`,
      ),
    ),
    `
moved {
  from = aws_s3_bucket_lifecycle_configuration.old
  to   = aws_s3_bucket_lifecycle_configuration.audit
}
`,
  ].join('')

  const destroys = teams.length * 2 + 1
  const LOGS = 6
  /** Every bucket is still the one made long ago, with its files. */
  const intact = async (ws: Workspace) => {
    const s = await readCloud(ws.disk)
    return teams.every((t) => {
      const b = s.buckets[nameOf(t)]
      const n = Object.keys(b?.objects ?? {}).length
      return !!b && Date.now() - b.created > 100 * DAY && n === (t === LOG ? LOGS : 2)
    })
  }
  const unlocked = async (ws: Workspace) => !(await ws.disk.exists(`${DIR}/${LOCK}`))
  const quiet = (p: Plan | null) =>
    !!p &&
    p.changes.every((c) => c.action === 'noop' || c.action === 'update') &&
    teams.every((t) =>
      p.changes.some((c) => c.type === 'aws_s3_bucket' && c.key === t && c.before?.bucket === nameOf(t)),
    )
  const moved = async (ws: Workspace) => (await intact(ws)) && quiet(await planNow(ws.disk, DIR))
  const kept = async (ws: Workspace) =>
    readConfig(await sources(ws.disk, DIR)).resources.some((r) => r.type === 'aws_s3_bucket' && r.prevent)
  /** The code holds the days the audit asked for, and the buckets can't be destroyed: nothing applied yet. */
  const written = async (ws: Workspace) => {
    const p = await planNow(ws.disk, DIR)
    return (
      quiet(p) &&
      (await intact(ws)) &&
      p!.changes.every((c) => c.type !== 'aws_s3_bucket_lifecycle_configuration' || c.action === 'noop') &&
      (await kept(ws))
    )
  }
  const settled = async (ws: Workspace) => {
    const p = await planNow(ws.disk, DIR)
    if (!p || hasWork(p) || !quiet(p) || !(await intact(ws))) return false
    const s = await readCloud(ws.disk)
    const rule = s.buckets[nameOf(LOG)]!.lifecycle?.find((r) => (r.Filter?.Prefix ?? r.Prefix) === 'audit/')
    return (
      rule?.Expiration?.Days === realDays &&
      teams.every((t) => Object.values(s.buckets[nameOf(t)]!.pab ?? { x: false }).every(Boolean)) &&
      (await kept(ws))
    )
  }

  return {
    id: ID,
    title: '이름만 바꿨는데 버킷을 다 지운다고 한다',
    summary: `실장이 Terraform 코드를 "예쁘게" 고쳤다. 번호로 만들던 버킷을 이름으로 만들게. 코드는 멀쩡해 보이는데 plan 이 전부 지우고 새로 만들겠다고 한다. ⟦잠금을 풀고, 주소를 옮기고, 손으로 바꾼 것 둘 가운데 무엇이 맞는지 가린다.¦파일 하나 잃지 않고 맞춘다.⟧`,
    rank: 'senior',
    skill: 'AWS · 보안',
    chapter: 'cloud-governance',
    culture: 'apply 하기 전에 destroy 숫자를 소리 내어 읽는다',
    names: ['main.tf', 'OPS.md', 'moved', 'prevent_destroy'],
    order: '이름만 바꿨어, 이름만. 뭘 지운다는데 무서워서 못 누르겠어? yes 다섯 글자… 세 글자면 끝나.',
    advice:
      'Terraform 은 주소로 기억해요. 주소가 바뀌면 "옛것은 없어졌고 새것이 생겼다" 로 읽어요. 같은 것이라고 알려 주는 게 moved 예요. 그리고 plan 에 보이는 차이가 늘 코드 편은 아니에요. 왜 손으로 바꿨는지부터 봐요.',
    done: [
      '거봐, 이름만 바꾼 거라니까. 아무 일도 없었잖아. 내가 뭐랬어.',
      '아무 일도 없게 만든 거죠. 0 to destroy, 그 숫자 하나 만드는 일이 오늘 일이었어요.',
    ],
    files: { ...ANSWERS },
    setup: [
      repo('refactor: 버킷 이름을 예쁘게', {
        '.gitignore': 'answers/\n.terraform/\n*.tfstate\n*.tfstate.*\ntfplan\n',
        'main.tf': NEW,
        'OPS.md': `# 운영 메모

- 이 폴더의 terraform.tfstate 가 진짜 버킷 ${teams.length}개를 맡고 있다. 옛 코드는 번호 (b[0], b[1] …) 로 만들었다
- 옛 목록의 순서: ${teams.join(', ')}

## 콘솔에서 손으로 바꾼 것
- ${nameOf(LOG)} 의 audit/ 보관: ${codeDays}일 → ${realDays}일. 감사에서 ${realDays}일 치를 달라고 했다. **앞으로도 ${realDays}일**. 코드에는 아직 못 옮겼다
- ${nameOf(OPEN)} 의 공개 차단 끔: 대행사가 반나절 받아 간다고 해서. 그날 끝났는데 아무도 다시 안 켰다

## 잠금
- 02:10 ${PERSON} 노트북에서 plan 하다가 배터리가 나갔다. 그 뒤로 "state lock" 이 뜬다. ${PERSON} 확인: 지금 돌고 있는 것 없음
`,
      }),
      {
        prepare: async (disk, dir) => {
          const { runTerraform } = await import('../../terraform/cli')
          const now = Date.now()
          // What the old code made, long ago …
          const s0 = await readCloud(disk)
          for (const t of teams) delete s0.buckets[nameOf(t)]
          await saveCloud(disk, s0)
          await disk.writeText(`${dir}/main.tf`, OLD)
          await runTerraform(disk, dir, ['init'], now)
          await runTerraform(disk, dir, ['apply', '-auto-approve'], now - 400 * DAY)
          await disk.writeText(`${dir}/main.tf`, NEW)
          // … and what hands did to it since.
          const s = await readCloud(disk)
          for (const t of teams) {
            const b = s.buckets[nameOf(t)]!
            b.created = now - 400 * DAY
            if (t === LOG) {
              b.lifecycle![0]!.Expiration = { Days: realDays }
              // Older than the code's days, younger than the real ones: an apply too soon deletes them.
              for (const i of range(LOGS))
                seedObject(b, `audit/day-${i + 1}.log`, 'login ok\n', GiB, now - (codeDays + 5 + i * 8) * DAY)
            } else {
              seedObject(b, 'main.csv', 'id\n1\n', 3 * GiB, now - 200 * DAY)
              seedObject(b, 'last-month.csv', 'id\n1\n', GiB, now - 30 * DAY)
            }
            if (t === OPEN && b.pab) b.pab = { ...b.pab, BlockPublicPolicy: false, RestrictPublicBuckets: false }
          }
          await saveCloud(disk, s)
          await disk.writeText(
            `${dir}/${LOCK}`,
            JSON.stringify({
              ID: LOCK_ID,
              Operation: 'OperationTypePlan',
              Info: '',
              Who: `${PERSON}@laptop`,
              Version: '1.10.3',
              Created: new Date(now - 7 * 3600_000).toISOString(),
              Path: 'terraform.tfstate',
            }),
          )
        },
      },
    ],
    steps: [
      {
        label: '주인 없는 잠금 풀기 (OPS.md 에서 정말 주인이 없는지 보고)',
        hint: '`cat OPS.md` 다음 `terraform plan`. 오류의 `ID:` 를 `terraform force-unlock <ID>` 에 넣어요. 누가 정말 apply 하는 중이면 풀면 안 돼요.',
        check: [{ state: unlocked }],
        solve: [sh('cat OPS.md'), sh('terraform plan'), sh(`terraform force-unlock ${LOCK_ID}`)],
        note: '잠금은 두 사람이 동시에 상태 파일을 쓰는 것을 막는다. 풀기 전에 Who 와 Created 를 보고 그 사람에게 묻는다.',
      },
      lookUp(
        '지금 이대로 apply 하면 지워질 것의 수 (plan 의 마지막 줄)',
        'destroy.txt',
        [destroys],
        {
          sh: ['terraform plan | grep Plan:'],
          hint: '`terraform plan | grep Plan:` 의 `N to destroy`.',
        },
        '버킷마다 버킷과 공개 차단, 그리고 수명 주기 하나. 코드에서는 이름만 바뀌었는데 terraform 에게는 전부 남이다.',
      ),
      {
        label: '⟦옛 주소를 새 주소로 옮겨¦⟧ plan 에 지우기도 새로 만들기도 없게 (0 to add, 0 to destroy)',
        hint: `\`terraform state list\` 로 옛 주소를 봐요. main.tf 끝에 \`moved { from = aws_s3_bucket.b[0]  to = aws_s3_bucket.team["${teams[0]}"] }\` 처럼 (줄을 나눠) 하나씩. 번호는 옛 목록의 순서예요. 공개 차단과 수명 주기도 옮겨요. \`terraform state mv 'aws_s3_bucket.b[0]' 'aws_s3_bucket.team["${teams[0]}"]'\` 로 해도 돼요.`,
        check: [{ state: moved }],
        solve: [
          sh('terraform state list'),
          { edit: { file: 'main.tf', find: NEW, replace: NEW + MOVED } },
          sh('terraform plan | grep Plan:'),
        ],
        note: 'moved 는 코드에 남아서 다른 사람의 plan 에서도 똑같이 옮겨진다. 번호를 잘못 맞추면 이름이 달라 forces replacement 가 뜬다.',
      },
      {
        label: `손으로 바꾼 것 가운데 ⟦맞는 것 (보관 ${realDays}일) 을¦남겨야 할 것을⟧ 코드에 옮기고, 버킷에 prevent_destroy 달기 (plan 에 보관 기간 줄이 없게)`,
        hint: `\`terraform plan\` 의 \`~\` 줄 둘을 OPS.md 와 견줘요. 보관 기간은 손으로 바꾼 ${realDays}일이 맞으니 main.tf 를 고치고, 공개 차단은 코드가 맞으니 코드를 그대로 둬요. 버킷 블록에 \`lifecycle { prevent_destroy = true }\`. 아직 apply 하지 않아요.`,
        check: [{ state: written }],
        solve: [
          edit('main.tf', `days = ${codeDays}`, `days = ${realDays}`),
          edit('main.tf', TAGS, `${TAGS.slice(0, -2)}\n  lifecycle {\n    prevent_destroy = true\n  }\n}\n`),
          sh('terraform plan -out=tfplan'),
        ],
        note: `코드를 안 고치고 apply 했으면 ${codeDays}일이 넘은 감사 기록이 그 자리에서 지워졌다. 차이가 보이면 어느 쪽이 맞는지부터 정한다.`,
      },
      {
        label: 'apply 하고 (0 to destroy), 마지막 plan 은 No changes',
        hint: '`terraform plan -out=tfplan` 이 `0 to add, 1 to change, 0 to destroy` 이고 바뀌는 것이 공개 차단뿐인지 보고 `terraform apply tfplan` → `terraform plan`.',
        check: [{ state: settled }],
        solve: [sh('terraform apply tfplan'), sh('terraform plan')],
        note: '반나절만 열기로 한 버킷이 이제야 닫혔다. 손으로 연 것은 손이 기억하지 못한다.',
      },
      saveWork(
        ['main.tf'],
        'fix: 주소를 옮기고 보관 기간을 맞춤',
        '코드와 클라우드가 같아졌으니 다음 사람은 main.tf 만 읽으면 된다.',
      ),
    ],
  }
})

export const toolsTerraform = [renameOnly]
