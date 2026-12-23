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
/** Server access logs of the bucket go here (the security team's bucket). */
export const LOG_BUCKET = 'mc-s3-access-logs'
export const LOG_PREFIX = `${BUCKET}/`
/** The agency (the address marketing gave it to) and two addresses nobody knows. */
export const AGENCY_IP = '203.0.113.10'
export const STRANGERS = ['198.51.100.23', '192.0.2.77']
export const PEOPLE = 12
export const REPORT = `${HOME}/oncall/cloud/report.md`
export const PUBLIC_NOTE = `${ONCALL}/README.md`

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
  든 것: ${KEY} (${PEOPLE + 1}줄, 첫 줄은 머리 줄).
- 마케팅팀이 봄 이벤트 당첨자 명단 (이름 · 전화 · 주소) 을 경품 대행사에 주려고 버킷 정책에
  Principal "*" 를 넣고 공개 차단 (Block Public Access) 을 껐대요.
- 대행사는 오늘 · 내일 안에 명단만 받으면 돼요.

- 대행사가 받아 간 곳 (IP): ${AGENCY_IP}. 버킷의 서버 접근 기록은 s3://${LOG_BUCKET}/${LOG_PREFIX} 에 쌓여요.

## 할 일
1. 버킷을 닫는다: 공개 차단 네 가지를 모두 켜고, 공개 정책은 지운다
2. 대행사에는 안전하게 준다: 이틀 안에 끝나는 서명된 주소 (presigned URL)
3. 다음 점검이 알아보게 회사 데이터 등급 태그를 단다 (team 태그는 그대로)
4. 열려 있던 동안 명단 (winners.csv) 을 받아 간 곳을 접근 기록에서 찾는다 (대행사 말고)
5. 보고서 (~/oncall/cloud/report.md) 를 채운다: 받아 간 IP, 영향 받은 사람 수, 통지 · 신고

## 접근 기록 한 줄 읽기 (S3 서버 접근 로그)
버킷 [시각] 요청한_IP 요청자 요청ID 동작 키 "요청" 상태 …
- REST.GET.OBJECT 는 파일을 받아 간 것, 상태 200 은 성공이에요.
- 요청자가 \`-\` 이면 로그인하지 않은 사람 (인터넷의 아무나) 이에요.

## 개인정보가 새면 (개인정보 보호법, 2026-09-11 개정 시행)
- 정보주체 통지: 유출 (또는 유출 가능성) 을 안 때부터 **72시간 안에** 당사자에게 알린다.
- 개인정보보호위원회 신고 (KISA 를 거쳐): 1천 명 이상, 민감 · 고유식별정보, 또는 **외부의 불법 접근**
  (모르는 사람이 받아 감) 이면 **72시간 안에** 신고한다. 숫자가 적어도 모르는 곳이 받아 갔으면 신고해요.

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
  const logs = s.buckets[LOG_BUCKET] ?? newBucket(now - 300 * DAY, { team: 'security', 'data-class': 'internal' })
  accessLog(now).forEach((text, i) => {
    const day = new Date(now - (2 - i) * DAY).toISOString().slice(0, 10)
    seedObject(logs, `${LOG_PREFIX}${day}-access.log`, text, new TextEncoder().encode(text).length, now - (1 - i) * DAY)
  })
  s.buckets[LOG_BUCKET] = logs
}

const stamp = (t: number) => new Date(t).toISOString().replace('T', ':').slice(0, 19) + ' +0000'

/** Server access log lines (the S3 format, trimmed): who got what while the bucket was open. */
export function accessLog(now: number) {
  const line = (age: number, ip: string, who: string, op: string, key: string, status = 200) =>
    `${BUCKET} [${stamp(now - age)}] ${ip} ${who} ${(age % 99991).toString(16).toUpperCase()}EXAMPLE ${op} ${key} "${op === 'REST.PUT.OBJECT' ? 'PUT' : 'GET'} /${key} HTTP/1.1" ${status}`
  const H = 3600_000
  const day1 = [
    line(2 * DAY, '10.20.3.41', 'arn:aws:iam::123456789012:user/marketing', 'REST.PUT.OBJECT', KEY),
    line(2 * DAY - 1 * H, AGENCY_IP, '-', 'REST.GET.OBJECT', KEY),
    line(2 * DAY - 3 * H, '198.18.0.5', '-', 'REST.GET.OBJECT', 'banners/spring.png'),
    line(2 * DAY - 5 * H, STRANGERS[0]!, '-', 'REST.GET.OBJECT', KEY),
    line(2 * DAY - 6 * H, '198.18.0.9', '-', 'REST.GET.OBJECT', 'banners/spring.png'),
  ]
  const day2 = [
    line(DAY - 2 * H, AGENCY_IP, '-', 'REST.GET.OBJECT', KEY),
    line(DAY - 4 * H, STRANGERS[1]!, '-', 'REST.GET.OBJECT', 'winners/2026-spring/', 404),
    line(DAY - 4 * H + 60_000, STRANGERS[1]!, '-', 'REST.GET.OBJECT', KEY),
    line(DAY - 7 * H, STRANGERS[0]!, '-', 'REST.GET.OBJECT', KEY),
    line(DAY - 8 * H, '198.18.0.5', '-', 'REST.GET.OBJECT', 'banners/spring.png'),
  ]
  return [day1, day2].map((l) => l.join('\n') + '\n')
}

const REPORT_TEMPLATE = `# 개인정보 노출 보고: ${BUCKET}

- 노출: 이틀 전 마케팅팀이 공개로 바꾼 때부터 오늘 닫을 때까지
- 명단을 받아 간 곳 (대행사 ${AGENCY_IP} 말고, IP 를 모두):
- 영향 받은 사람 수:
- 정보주체 통지 (누가 · 언제까지):
- 개인정보보호위원회 신고 (해야 하나 · 언제까지):
`

async function prepare(disk: Disk) {
  if (await disk.exists(PUBLIC_NOTE)) return
  await disk.mkdirp(ONCALL)
  await disk.writeText(PUBLIC_NOTE, README)
  const s = await readState(disk)
  seedPublic(s, Date.now())
  await saveState(disk, s)
  if (!(await disk.exists(REPORT))) await disk.writeText(REPORT, REPORT_TEMPLATE)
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

/** The value after `- <field> …:` in report.md. The last filled line wins, so `echo '- …' >>` from the terminal works too. */
export function reportField(text: string, field: string) {
  const values = text
    .split('\n')
    .filter((l) => l.replace(/^[-*\s]+/, '').startsWith(field) && l.includes(':'))
    .map((l) => l.slice(l.indexOf(':') + 1).trim())
    .filter(Boolean)
  return values.at(-1) ?? ''
}
const report = async (ws: Workspace) => ((await ws.disk.exists(REPORT)) ? await ws.disk.readText(REPORT) : '')
const FOUND = '명단을 받아 간 곳'
const COUNT = '영향 받은 사람 수'
const NOTICE = '정보주체 통지'
const FILING = '개인정보보호위원회 신고'

export const foundAll = (text: string) => {
  const v = reportField(text, FOUND)
  return STRANGERS.every((ip) => v.includes(ip)) && !v.includes('198.18.')
}
const has72 = (v: string) => /72\s*시간|3\s*일/.test(v)
export const reported = (text: string) =>
  foundAll(text) &&
  new RegExp(`(^|\\D)${PEOPLE}(\\D|$)`).test(reportField(text, COUNT)) &&
  has72(reportField(text, NOTICE)) &&
  has72(reportField(text, FILING)) &&
  !/안\s*해|불필요|필요\s*없|아니/.test(reportField(text, FILING))

const foundNow = async (ws: Workspace) => (await taggedNow(ws)) && foundAll(await report(ws))
const reportedNow = async (ws: Workspace) => (await taggedNow(ws)) && reported(await report(ws))

const FILLED = (now: number) => `# 개인정보 노출 보고: ${BUCKET}

- 노출: 이틀 전 마케팅팀이 공개로 바꾼 때부터 오늘 닫을 때까지
- ${FOUND} (대행사 ${AGENCY_IP} 말고, IP 를 모두): ${STRANGERS.join(', ')}
- ${COUNT}: ${PEOPLE}명 (winners.csv 전체)
- ${NOTICE} (누가 · 언제까지): 마케팅팀이 당첨자 ${PEOPLE}명에게, 안 때부터 72시간 안에 (${new Date(now + 3 * DAY).toISOString().slice(0, 10)} 까지)
- ${FILING} (해야 하나 · 언제까지): 해야 함 (외부 불법 접근). 72시간 안에 KISA 를 거쳐 신고
`

/** When time runs out, 강보라 closes it, sends the link, tags it and writes the report. */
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
  await disk.writeText(REPORT, FILLED(Date.now()))
}

const LOGS = `s3://${LOG_BUCKET}/${LOG_PREFIX}`
const PAB = 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'

export const cloudPublicBucket: MissionDef = {
  id: 'cloud-public-bucket',
  title: '긴급: 개인정보가 든 버킷이 인터넷에 열렸다',
  summary:
    '보안 점검에서 이벤트 당첨자 명단 (이름 · 전화 · 주소) 이 든 버킷이 공개로 나왔다. 버킷을 닫고, 대행사에는 이틀짜리 서명된 주소로 주고, 개인정보 등급 태그를 단다. 접근 기록에서 받아 간 곳을 찾고 통지 · 신고 보고서를 쓴다.',
  rank: '시니어',
  skill: 'AWS · 보안 · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cloud-governance',
  names: [BUCKET, KEY],
  parSeconds: 900,
  parCommands: 14,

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
    {
      id: 'logs',
      label: '접근 기록에서 명단을 받아 간 모르는 IP 를 모두 찾아 보고서에 적기',
      hint: `\`aws s3 ls ${LOGS}\` → \`aws s3 cp ${LOGS} ~/oncall/cloud/logs/ --recursive\` → \`grep winners.csv ~/oncall/cloud/logs/*\` → \`grep REST.GET.OBJECT ~/oncall/cloud/logs/* | grep winners.csv | grep -v ${AGENCY_IP}\`. 찾은 IP 는 코드 앱에서 report.md 의 "${FOUND}" 줄에 적거나, 터미널에서 \`echo '- ${FOUND}: IP1, IP2' >> ~/oncall/cloud/report.md\` 로 덧붙여요 (마지막에 채운 줄을 봐요).`,
      gui: `클라우드 콘솔 \`S3\` 에서 ${LOG_BUCKET} → ${BUCKET} 폴더의 로그 파일을 하나씩 골라 미리 보기에서 winners.csv 를 받아 간 줄을 봐요. **코드** 앱에서 ~/oncall/cloud/report.md 의 "${FOUND}" 줄에 IP 를 적고 저장.`,
      check: foundNow,
      async stuck(ws) {
        const v = reportField(await report(ws), FOUND)
        if (!v) return null
        if (v.includes('198.18.'))
          return '198.18 로 시작하는 곳은 배너 그림 (banners/spring.png) 만 받았어요. 명단 (winners.csv) 을 받은 줄만 봐요.'
        const got = STRANGERS.filter((ip) => v.includes(ip)).length
        if (got === 1)
          return '하나 더 있어요. 로그 파일은 하루에 하나라서 두 날을 다 봐야 해요. 404 (없는 주소) 를 먼저 두드리고 바로 명단을 받아 간 곳도 있어요.'
        return null
      },
    },
    {
      id: 'report',
      label: `보고서에 영향 받은 사람 수와 통지 · 신고 기한 적기`,
      hint: `사람 수는 \`aws s3 cp s3://${BUCKET}/${KEY} - | wc -l\` 에서 머리 줄 하나를 빼요. 기한은 README 의 "개인정보가 새면" 을 봐요. 모르는 곳이 받아 갔으면 사람 수가 적어도 신고해요.`,
      gui: `**코드** 앱에서 report.md 의 "${COUNT}", "${NOTICE}", "${FILING}" 줄을 채우고 저장. 콘솔 미리 보기는 앞 8줄만 보여 줘요. 줄 수는 README 첫 줄 (보안팀 점검) 에 있어요.`,
      check: reportedNow,
      async stuck(ws) {
        const text = await report(ws)
        const n = reportField(text, COUNT).match(/\d+/)?.[0]
        if (n && Number(n) === PEOPLE + 1)
          return `${n}줄에는 머리 줄 (name,phone,…) 이 들어 있어요. 사람은 하나 적어요.`
        if (n && Number(n) !== PEOPLE)
          return `${n}명이 아니에요. winners.csv 는 사람마다 한 줄이에요. 머리 줄은 빼고 세요.`
        const f = reportField(text, FILING)
        if (/안\s*해|불필요|필요\s*없|아니/.test(f))
          return '1천 명보다 적어도, 모르는 곳이 받아 갔으면 외부의 불법 접근이라 신고해야 해요. README 를 다시 봐요.'
        for (const v of [reportField(text, NOTICE), f])
          if (/\d/.test(v) && !has72(v))
            return '기한이 달라요. 2026-09-11 개정법은 통지와 신고 모두 알게 된 때부터 72시간이에요.'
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
      text: '서명된 주소는 정해진 시간이 지나면 저절로 막힌다.',
    },
    {
      title: '누가 받아 갔나',
      commands: [
        `aws s3 ls ${LOGS}`,
        `aws s3 cp ${LOGS} ~/oncall/cloud/logs/ --recursive`,
        `grep REST.GET.OBJECT ~/oncall/cloud/logs/* | grep winners.csv | grep -v ${AGENCY_IP}`,
        `echo '- ${FOUND}: ${STRANGERS.join(', ')}' >> ~/oncall/cloud/report.md`,
      ],
      text: `열려 있던 동안 누가 받았는지는 서버 접근 기록 (또는 CloudTrail 데이터 이벤트) 으로 본다. 대행사 말고 ${STRANGERS.join(' 와 ')} 가 명단을 받아 갔다.`,
    },
    {
      title: '통지 · 신고',
      commands: [
        `aws s3 cp s3://${BUCKET}/${KEY} - | wc -l`,
        `echo '- ${COUNT}: ${PEOPLE}명' >> ~/oncall/cloud/report.md`,
        `echo '- ${NOTICE}: 마케팅팀이 당첨자에게 72시간 안에' >> ~/oncall/cloud/report.md`,
        `echo '- ${FILING}: 해야 함 (외부 불법 접근), 72시간 안에' >> ~/oncall/cloud/report.md`,
      ],
      text: `머리 줄을 빼면 ${PEOPLE}명. 모르는 곳이 받아 갔으니 외부의 불법 접근이다. 당사자 통지와 개인정보보호위원회 (KISA) 신고 모두 안 때부터 72시간 안에.`,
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
      share: [{ from: 'bora', text: '이제 이 버킷이 무엇을 담는지 태그로 남겨요. 다음 점검이 알아보게.' }],
      tag: [
        {
          from: 'bora',
          text: '이틀이나 열려 있었어요. 대행사 말고 받아 간 곳이 있는지 접근 기록을 같이 봐요. README 에 자리가 있어요.',
        },
      ],
      logs: [
        {
          from: 'bora',
          text: '모르는 곳이 받아 갔으면 유출이에요. 몇 명인지 세고, 통지 · 신고 기한을 보고서에 적어요. 기한은 안 때부터 세요.',
        },
      ],
    },
    complete: [
      { from: 'devil', text: '마케팅팀장한테 얘기했다. 다음부터는 공유 전에 보안팀에 묻기로.' },
      {
        from: 'bora',
        text: '보고서는 제가 법무팀에 넘길게요. 개인정보는 "필요한 사람에게, 필요한 만큼, 필요한 동안만". 오늘 한 게 그거예요.',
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
