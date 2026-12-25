import { describe, expect, it } from 'vitest'
import { readState, saveState } from '../objstore/engine'
import { missionById } from '../missions'
import { EDU_TF_MAIN, TAG_DONE, TAG_TODO, terraformTraining } from '../missions/training/terraform'
import { EXCHANGE, TF_DIR, TF_MAIN, terraformHandmade as handmade } from '../missions/terraformHandmade'
import { toolsTerraform } from '../missions/black/toolsTerraform'
import { trainingBefore } from '../data/campaign'
import { playDeal } from './blackPlay'
import { freshDisk, testWorkspace } from './helpers'

async function start(def: typeof handmade) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  const passed = async () => {
    let n = 0
    for (const s of def.steps) {
      if (!(await s.check(t.ws))) break
      n++
    }
    return n
  }
  return { ...t, passed, sh: (l: string) => t.shell.run(l) }
}

describe('기초 교육: Terraform', () => {
  it('손으로 단 태그는 코드에 없다고 말하고, 드리프트는 plan 을 해야 찾은 것', async () => {
    expect(trainingBefore['terraform-handmade-bucket']).toEqual(['edu-terraform-basics'])
    const t = await start(terraformTraining)
    await t.sh('cd ~/edu-terraform')
    await t.sh('terraform plan')
    expect(await t.passed()).toBe(0)
    expect(await terraformTraining.steps[0]!.stuck!(t.ws)).toContain('init')
    await t.sh('terraform init')
    await t.sh('terraform apply -auto-approve')
    expect(await t.passed()).toBe(2)
    await t.ws.disk.writeText(EDU_TF_MAIN, (await t.ws.disk.readText(EDU_TF_MAIN)).replace(TAG_TODO, TAG_DONE))
    expect(await terraformTraining.steps[2]!.stuck!(t.ws)).toContain('apply')
    await t.sh('terraform apply -auto-approve')
    expect(await t.passed()).toBe(3)
    await t.sh('aws s3api delete-public-access-block --bucket mc-edu-tf')
    expect(await t.passed()).toBe(3)
    await t.sh('terraform plan')
    expect(await t.passed()).toBe(4)
    await t.sh('terraform apply -auto-approve')
    expect(await t.passed()).toBe(5)
  })
})

describe('업무 terraform-handmade-bucket', () => {
  it('가져오고 바로 apply 하면 태그가 지워지고, 무엇이 바뀌었는지 말한다', async () => {
    expect(missionById[handmade.id]).toBeDefined()
    const t = await start(handmade)
    await t.sh(`cd ${TF_DIR}`)
    await t.sh('terraform init')
    await t.sh('terraform apply -auto-approve')
    expect(await t.passed()).toBe(0)
    await t.sh(`terraform import aws_s3_bucket.exchange ${EXCHANGE}`)
    expect(await t.passed()).toBe(1)
    await t.sh('terraform apply -auto-approve')
    expect(await t.passed()).toBe(0)
    expect(await handmade.steps[1]!.stuck!(t.ws)).toContain('team=')
  })

  it('import 블록으로도 되고, 기한만 콘솔에서 바꾸면 안 된다', async () => {
    const t = await start(handmade)
    await t.sh(`cd ${TF_DIR}`)
    const edits = handmade.solution.flatMap((s) => (s.edit ? [s.edit] : []))
    const types = ['aws_s3_bucket', 'aws_s3_bucket_public_access_block', 'aws_s3_bucket_lifecycle_configuration']
    await t.ws.disk.writeText(
      TF_MAIN,
      (typeof edits[0]!.replace === 'string' ? edits[0]!.replace : '') +
        types.map((y) => `\nimport {\n  to = ${y}.exchange\n  id = "${EXCHANGE}"\n}\n`).join(''),
    )
    await t.sh('terraform init')
    await t.sh('terraform apply -auto-approve')
    expect(await t.passed()).toBe(2)
    const s = await readState(t.ws.disk)
    s.buckets[EXCHANGE]!.lifecycle![0]!.Expiration = { Days: 60 }
    await saveState(t.ws.disk, s)
    expect(await t.passed()).toBeLessThan(3)
  })
})

for (const d of [0, 1, 2, 3]) describe(`하드 Terraform, 판 ${d}`, () => playDeal(d, toolsTerraform))
