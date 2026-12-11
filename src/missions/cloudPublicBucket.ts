import { DAY, allBlocked, hasPublicPolicy, newBucket, readState, saveState, seedObject } from '../objstore/engine'
import type { CloudState } from '../objstore/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 긴급 (시니어, after `cloud-log-lifecycle`): the security scan found a bucket anyone on the internet
 * can read. Marketing opened it to hand the spring event's winner list (names, phones, addresses) to
 * the gift agency. Close it (Block Public Access on, the public policy gone), still give the agency
 * the file the safe way (a presigned URL that ends within two days), and label the bucket with the
 * company's data class so the next scan knows what it holds. All fake data.
 */
export const ONCALL = `${HOME}/oncall/cloud`
export const BUCKET = 'mc-event-share'
export const KEY = 'winners/2026-spring/winners.csv'
/** The agency only needs it today and tomorrow. */
export const SHARE_MAX = 172_800
export const CLASS_TAG = 'data-class'
export const CLASS = 'personal'

export function winnersCsv() {
  const family = ['김', '이', '박', '최', '정', '강']
  const given = ['하늘', '도윤', '서연', '지호', '수아', '민재']
  const lines = ['name,phone,address,prize']
  for (let i = 0; i < 12; i++)
    lines.push(
      `${family[i % 6]}${given[(i * 5) % 6]},010-0000-${String(1000 + i * 37).slice(-4)},서울시 가상구 연습로 ${i + 1},커피 쿠폰`,
    )
  return lines.join('\n') + '\n'
}

export const publicPolicy = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'AgencyDownload',
      Effect: 'Allow',
      Principal: '*',
      Action: 's3:GetObject',
      Resource: `arn:aws:s3:::${BUCKET}/*`,
    },
  ],
})

const README = `# 긴급: 인터넷에 열린 버킷

- 09:20 보안팀 정기 점검: 버킷 ${BUCKET} 이 공개 (IsPublic: true). 누구나 주소만 알면 읽을 수 있음.
- 마케팅팀이 봄 이벤트 당첨자 명단 (이름 · 전화 · 주소) 을 경품 대행사에 주려고 버킷 정책에
  Principal "*" 를 넣고 공개 차단 (Block Public Access) 을 껐대요.
- 대행사는 오늘 · 내일 안에 명단만 받으면 돼요.

## 할 일
1. 버킷을 닫는다: 공개 차단 네 가지를 모두 켜고, 공개 정책은 지운다
2. 대행사에는 안전하게 준다: 이틀 안에 끝나는 서명된 주소 (presigned URL)
3. 다음 점검이 알아보게 회사 데이터 등급 태그를 단다 (team 태그는 그대로)

## 회사 데이터 등급 (태그 키 ${CLASS_TAG})
| 값 | 뜻 | 예 |
| public | 공개해도 됨 | 보도자료, 배너 |
| internal | 사내만 | 매출 집계, 회의록 |
| confidential | 대외비 | 계약서, 소스 코드 |
| personal | 개인정보 | 이름 · 연락처 · 주소 · 주민번호가 든 것 (공개 금지, 접근 기록) |
`

export function seedPublic(s: CloudState, now: number) {
  const b = newBucket(now - 12 * DAY, { team: 'marketing' })
  b.pab = null
  b.policy = publicPolicy
  seedObject(b, KEY, winnersCsv(), new TextEncoder().encode(winnersCsv()).length, now - 2 * DAY)
  seedObject(b, 'banners/spring.png', 'PNG spring banner\n', 380_000, now - 12 * DAY)
  s.buckets[BUCKET] = b
}

async function prepare(disk: Disk) {
  if (await disk.exists(`${ONCALL}/README.md`)) return
  await disk.mkdirp(ONCALL)
  await disk.writeText(`${ONCALL}/README.md`, README)
  const s = await readState(disk)
  seedPublic(s, Date.now())
  await saveState(disk, s)
}

export function closed(s: CloudState) {
  const b = s.buckets[BUCKET]
  if (!b) return false
  const p = b.pab
  return (
    !!p &&
    p.BlockPublicAcls &&
    p.IgnorePublicAcls &&
    p.BlockPublicPolicy &&
    p.RestrictPublicBuckets &&
    !hasPublicPolicy(b)
  )
}

export const shared = (s: CloudState) =>
  s.presigned.some((p) => p.bucket === BUCKET && p.key === KEY && p.expires <= SHARE_MAX)

export function tagged(s: CloudState) {
  const t = s.buckets[BUCKET]?.tags ?? {}
  return t[CLASS_TAG] === CLASS && t.team === 'marketing'
}

const closedNow = async (ws: Workspace) => closed(await readState(ws.disk))
const sharedNow = async (ws: Workspace) => {
  const s = await readState(ws.disk)
  return closed(s) && shared(s)
}
const taggedNow = async (ws: Workspace) => {
  const s = await readState(ws.disk)
  return closed(s) && shared(s) && tagged(s)
}

/** When time runs out, 강보라 closes it, sends the link and tags it. */
export async function recoverCloudPublic(disk: Disk) {
  await prepare(disk)
  const s = await readState(disk)
  const b = s.buckets[BUCKET]
  if (!b) return
  b.pab = allBlocked()
  b.policy = null
  b.tags = { team: 'marketing', [CLASS_TAG]: CLASS }
  s.presigned.push({ bucket: BUCKET, key: KEY, expires: 86_400, at: Date.now() })
  await saveState(disk, s)
}

const PAB = 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'

export const cloudPublicBucket: MissionDef = {
  id: 'cloud-public-bucket',
  title: '긴급: 개인정보가 든 버킷이 인터넷에 열렸다',
  summary:
    '보안 점검에서 이벤트 당첨자 명단 (이름 · 전화 · 주소) 이 든 버킷이 공개로 나왔다. 버킷을 닫고, 대행사에는 이틀짜리 서명된 주소로 주고, 개인정보 등급 태그를 단다.',
  rank: '시니어',
  skill: 'AWS · 보안 · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cloud-governance',
  names: [BUCKET, KEY],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'close',
      label: `${BUCKET} 의 공개 차단 네 가지를 켜고 공개 정책 지우기`,
      hint: `\`cat ~/oncall/cloud/README.md\` → \`aws s3api get-bucket-policy-status --bucket ${BUCKET}\` · \`aws s3api get-bucket-policy --bucket ${BUCKET}\` (Principal "*") → \`aws s3api put-public-access-block --bucket ${BUCKET} --public-access-block-configuration ${PAB}\` → \`aws s3api delete-bucket-policy --bucket ${BUCKET}\`.`,
      gui: `**클라우드 콘솔** \`S3\` 탭에서 ${BUCKET} → \`권한\` 에서 공개 차단 네 칸을 모두 켜고 \`공개 차단 저장\`, 버킷 정책은 \`정책 지우기\`.`,
      check: closedNow,
      async stuck(ws) {
        const b = (await readState(ws.disk)).buckets[BUCKET]
        if (!b) return `${BUCKET} 버킷을 지웠어요. 대행사에 줄 명단까지 사라졌어요.`
        if (b.pab?.RestrictPublicBuckets && hasPublicPolicy(b))
          return '공개 차단으로 지금은 막혔지만, Principal "*" 정책이 남아 있어요. 누가 차단을 끄면 다시 열려요. 정책도 지워요.'
        return null
      },
    },
    {
      id: 'share',
      label: '대행사에 줄 명단 주소를 이틀 안에 끝나게 서명해 만들기',
      hint: `\`aws s3 presign s3://${BUCKET}/${KEY} --expires-in 86400\` (초, 최대 ${SHARE_MAX}). 그 주소만 아는 사람이 정해진 시간 동안만 받을 수 있어요. 버킷은 닫힌 채로.`,
      gui: `클라우드 콘솔에서 ${BUCKET} → winners.csv 를 고르고 유효 시간 (초) 86400 → \`서명된 주소 만들기\`.`,
      check: sharedNow,
      async stuck(ws) {
        const s = await readState(ws.disk)
        if (s.presigned.some((p) => p.bucket === BUCKET && p.key === KEY && p.expires > SHARE_MAX))
          return `서명된 주소가 이틀 (${SHARE_MAX}초) 보다 길어요. 개인정보는 필요한 만큼만. --expires-in 을 줄여 다시 만들어요.`
        return null
      },
    },
    {
      id: 'tag',
      label: `버킷에 데이터 등급 태그 ${CLASS_TAG}=${CLASS} 달기 (team 태그는 그대로)`,
      hint: `\`aws s3api get-bucket-tagging --bucket ${BUCKET}\` → \`aws s3api put-bucket-tagging --bucket ${BUCKET} --tagging 'TagSet=[{Key=team,Value=marketing},{Key=${CLASS_TAG},Value=${CLASS}}]'\`. put 은 태그 전체를 바꿔요.`,
      gui: `클라우드 콘솔 \`권한\` 의 태그 칸에 ${CLASS_TAG} = ${CLASS} 를 더하고 \`태그 저장\`.`,
      check: taggedNow,
      async stuck(ws) {
        const t = (await readState(ws.disk)).buckets[BUCKET]?.tags ?? {}
        if (t[CLASS_TAG] === CLASS && t.team !== 'marketing')
          return 'team 태그가 사라졌어요. put-bucket-tagging 은 태그 전체를 바꿔요. 비용을 팀별로 나눌 때 team 태그가 있어야 해요. 둘 다 넣어요.'
        if (t[CLASS_TAG] && t[CLASS_TAG] !== CLASS)
          return `등급이 ${t[CLASS_TAG]} 예요. 이름 · 전화 · 주소가 들었으면 README 의 등급표에서 어디인가요?`
        return null
      },
    },
  ],

  solution: [
    {
      title: '상황 보기',
      commands: [
        'cat ~/oncall/cloud/README.md',
        `aws s3api get-bucket-policy-status --bucket ${BUCKET}`,
        `aws s3api get-bucket-policy --bucket ${BUCKET}`,
        `aws s3api get-public-access-block --bucket ${BUCKET}`,
      ],
      text: 'Principal "*" 는 인터넷의 모든 사람이다. 공개 차단이 꺼져 있어 정책이 그대로 먹었다.',
    },
    {
      title: '닫기',
      commands: [
        `aws s3api put-public-access-block --bucket ${BUCKET} --public-access-block-configuration ${PAB}`,
        `aws s3api delete-bucket-policy --bucket ${BUCKET}`,
      ],
      text: '먼저 닫고 나서 원인을 본다. 공개 차단은 계정 전체에도 켜 두는 것이 회사 규칙이다.',
    },
    {
      title: '안전하게 주기 · 등급',
      commands: [
        `aws s3 presign s3://${BUCKET}/${KEY} --expires-in 86400`,
        `aws s3api put-bucket-tagging --bucket ${BUCKET} --tagging 'TagSet=[{Key=team,Value=marketing},{Key=${CLASS_TAG},Value=${CLASS}}]'`,
      ],
      text: '서명된 주소는 정해진 시간이 지나면 저절로 막힌다. 개인정보가 열려 있던 동안 누가 받았는지는 접근 기록 (CloudTrail · 서버 접근 로그) 으로 보고, 법에 따라 신고 여부를 정한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '긴급. 보안 점검에서 개인정보 든 버킷이 인터넷에 열려 있대. ~/oncall/cloud/README.md 지금 바로.',
        prompt: 'd-s3-public',
      },
      { from: 'bora', text: '그 버킷 누가 열었어요? 일단 닫는 게 먼저예요. 원인은 그다음.' },
    ],
    steps: {
      close: [{ from: 'bora', text: '닫혔네요. 대행사는 명단이 필요하죠. 버킷을 다시 열지 말고 서명된 주소로 줘요.' }],
      share: [{ from: 'bora', text: '마지막으로 이 버킷이 무엇을 담는지 태그로 남겨요. 다음 점검이 알아보게.' }],
    },
    complete: [
      { from: 'devil', text: '마케팅팀장한테 얘기했다. 다음부터는 공유 전에 보안팀에 묻기로.' },
      {
        from: 'bora',
        text: '열려 있던 동안의 접근 기록은 제가 볼게요. 개인정보는 "필요한 사람에게, 필요한 만큼, 필요한 동안만". 오늘 한 게 그거예요.',
      },
    ],
    prompts: {
      'd-s3-public': [
        {
          text: '바로 공개 차단부터 켜고, 대행사에는 기간이 정해진 주소로 다시 주겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 닫는 게 먼저다.' }],
        },
        {
          text: '대행사가 아직 못 받았을 수도 있으니 오후까지 열어 둘까요?',
          effects: { devil: -3 },
          reactions: [{ from: 'devil', text: '그 사이에 검색 로봇이 가져가면? 지금 닫아.' }],
        },
      ],
    },
  },
}
