import { readState, saveState } from '../../objstore/engine'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 클라우드 (시니어, before `cloud-log-lifecycle`), taught by 강보라 (보안팀): make a bucket,
 * upload a local CSV under a date prefix, list the bucket the way S3 really is (keys, not folders),
 * and ask IAM what the analyst account may and may not do (least privilege). Judged by the cloud
 * state and the command log, so the terminal and the cloud console app both count.
 */
export const EDU_CLOUD_DIR = `${HOME}/edu-cloud`
export const LOCAL_CSV = `${EDU_CLOUD_DIR}/sales.csv`
export const EDU_BUCKET = 'mc-edu-intern'
export const EDU_KEY = 'reports/2026-03/sales.csv'

export function salesCsv() {
  const lines = ['date,store,amount']
  for (let d = 1; d <= 5; d++)
    for (const s of ['gangnam', 'pangyo', 'suwon']) lines.push(`2026-03-0${d},${s},${(d * 31 + s.length * 7) * 1000}`)
  return lines.join('\n') + '\n'
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_CLOUD_DIR)
  await disk.writeText(LOCAL_CSV, salesCsv())
  const s = await readState(disk)
  delete s.buckets[EDU_BUCKET]
  await saveState(disk, s)
}

const made = async (ws: Workspace) => !!(await readState(ws.disk)).buckets[EDU_BUCKET]
const uploaded = async (ws: Workspace) =>
  (await readState(ws.disk)).buckets[EDU_BUCKET]?.objects[EDU_KEY]?.text === salesCsv()
const listed = async (ws: Workspace) => ranCommand(ws, ['shell'], /aws s3 ls .*--recursive/)
const simulated = async (ws: Workspace) =>
  ranCommand(ws, ['shell'], /aws iam simulate-principal-policy .*user\/analyst/)

const ARN = 'arn:aws:iam::123456789012:user/analyst'

export const cloudTraining: MissionDef = {
  id: 'edu-cloud-basics',
  title: '기초 교육: S3 버킷과 IAM 권한',
  summary:
    '회사 클라우드 계정에 내 버킷 mc-edu-intern 을 만들고 ~/edu-cloud/sales.csv 를 날짜 접두사 아래 올린 뒤, 폴더가 아니라 키라는 것을 ls 로 보고, 분석가 계정이 무엇을 할 수 있는지 IAM 에 물어본다 (최소 권한).',
  rank: '시니어',
  skill: 'AWS · 보안',
  service: '기초 교육',
  from: 'angel',
  chapter: 'cloud-governance',
  names: [EDU_BUCKET, EDU_KEY],
  parSeconds: 480,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'mb',
      label: `버킷 ${EDU_BUCKET} 만들기`,
      hint: `\`aws s3 ls\` 로 회사 버킷을 둘러보고 \`aws s3 mb s3://${EDU_BUCKET}\`. 버킷 이름은 전 세계에서 하나뿐이라 소문자 · 숫자 · 하이픈만 써요.`,
      gui: `바탕화면 **클라우드 콘솔** → \`S3\` 탭 → 새 버킷 이름 \`${EDU_BUCKET}\` → \`버킷 만들기\`.`,
      check: made,
    },
    {
      id: 'upload',
      label: `~/edu-cloud/sales.csv 를 s3://${EDU_BUCKET}/${EDU_KEY} 로 올리기`,
      hint: `\`aws s3 cp ~/edu-cloud/sales.csv s3://${EDU_BUCKET}/reports/2026-03/\`. 대상이 / 로 끝나면 파일 이름이 키 끝에 붙어요.`,
      gui: `클라우드 콘솔 \`S3\` 탭에서 ${EDU_BUCKET} 를 고르고 올릴 파일 \`~/edu-cloud/sales.csv\`, 키 \`${EDU_KEY}\` → \`올리기\`.`,
      check: uploaded,
    },
    {
      id: 'list',
      label: '버킷 안의 객체를 키 전체로 보기 (--recursive)',
      hint: `\`aws s3 ls s3://${EDU_BUCKET}\` 은 PRE reports/ 만 보여요. \`aws s3 ls s3://${EDU_BUCKET} --recursive --human-readable --summarize\` 로 키 전체와 합계를 봐요.`,
      gui: '클라우드 콘솔 `S3` 탭에서 버킷을 고르고 `전체 키 보기` 를 켜요.',
      check: listed,
    },
    {
      id: 'simulate',
      label: '분석가 계정 analyst 가 mart 를 읽을 수 있는지, raw 를 지울 수 있는지 IAM 에 묻기',
      hint: `\`aws iam get-user-policy --user-name analyst --policy-name mart-read-only\` 로 정책을 보고, \`aws iam simulate-principal-policy --policy-source-arn ${ARN} --action-names s3:GetObject s3:DeleteObject --resource-arns arn:aws:s3:::mc-data-lake/mart/x arn:aws:s3:::mc-data-lake/raw/y\`.`,
      gui: '클라우드 콘솔 `IAM` 탭 → 사용자 analyst → 정책을 보고, 아래 `권한 시험` 에 동작 · 리소스를 넣고 `시험`.',
      check: simulated,
    },
  ],

  solution: [
    {
      title: '버킷',
      commands: ['aws s3 ls', `aws s3 mb s3://${EDU_BUCKET}`],
      text: '오브젝트 스토리지 (S3) 는 파일 시스템이 아니라 "버킷 + 키 → 내용" 이다. 용량 걱정 없이 쓰고, 쓴 만큼 낸다.',
    },
    {
      title: '올리기 · 보기',
      commands: [
        `aws s3 cp ~/edu-cloud/sales.csv s3://${EDU_BUCKET}/reports/2026-03/`,
        `aws s3 ls s3://${EDU_BUCKET}`,
        `aws s3 ls s3://${EDU_BUCKET} --recursive --human-readable --summarize`,
      ],
      text: '폴더처럼 보이는 reports/2026-03/ 은 키의 앞부분 (접두사) 일 뿐이다. 데이터 레이크는 dt=날짜/ 같은 접두사로 나눠 둔다.',
    },
    {
      title: '최소 권한',
      commands: [
        'aws iam list-users',
        'aws iam get-user-policy --user-name analyst --policy-name mart-read-only',
        `aws iam simulate-principal-policy --policy-source-arn ${ARN} --action-names s3:GetObject s3:DeleteObject --resource-arns arn:aws:s3:::mc-data-lake/mart/x arn:aws:s3:::mc-data-lake/raw/y`,
      ],
      text: '허용 (Allow) 한 것만 된다. 적히지 않은 것은 implicitDeny, Deny 문장은 무엇보다 먼저 (explicitDeny). 사람과 배치마다 일에 필요한 만큼만 준다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '우리 데이터는 하둡 말고 클라우드 (S3) 에도 있어요. 비용 · 권한 · 개인정보 관리 일이 오기 전에 교육이 있어요. {{bora}} 님이 해 줄 거예요!',
      },
      {
        from: 'bora',
        text: '클라우드는 편한 만큼 사고도 쉬워요. 버킷 하나 잘못 열면 개인정보가 인터넷에 나가고, 지우는 걸 잊으면 돈이 새요. 먼저 `aws s3 ls` 로 둘러보고 내 버킷을 만들어요.',
      },
    ],
    steps: {
      mb: [
        {
          from: 'bora',
          text: '새 버킷은 기본으로 공개 차단 (Block Public Access) 이 켜져 있어요. 이제 ~/edu-cloud/sales.csv 를 올려요.',
        },
      ],
      upload: [
        { from: 'bora', text: '그냥 ls 하면 PRE 만 보이죠? S3 에는 폴더가 없어요. --recursive 로 키 전체를 봐요.' },
      ],
      list: [
        {
          from: 'bora',
          text: '마지막은 권한이에요. 분석가 계정 analyst 는 mart 만 읽게 해 뒀어요. 정말 그런지 IAM 에 물어봐요 (simulate-principal-policy).',
        },
      ],
    },
    complete: [
      {
        from: 'bora',
        text: '클라우드 기초 끝! 버킷 · 키 · 접두사, 그리고 최소 권한. 적어 준 것만 허용되고 Deny 가 이겨요. 다음 일에서 비용이랑 같이 나와요.',
      },
    ],
  },
}
