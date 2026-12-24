import {
  DAY,
  GiB,
  ageDays,
  bill,
  forecastTotal,
  money,
  newBucket,
  readState,
  saveState,
  seedObject,
} from '../objstore/engine'
import type { CloudState } from '../objstore/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (after `hdfs-small-files`): the S3 bill tripled. The access-log bucket keeps every day's
 * access log (40 GiB) in STANDARD forever, and Spark's temp output (200 GiB a day) is never deleted.
 * Write a lifecycle configuration: temp output gone after 7 days, access logs kept 2 years (Object
 * Lock already makes deleting them earlier impossible) but moved to a cheaper class after the 30 days
 * the analysts still read. Judged by what the rules did to the objects and next month's forecast.
 */
export const COST_DIR = `${HOME}/cloud-cost`
export const BUCKET = 'mc-access-logs'
export const LOG_DAYS = 800
export const LOG_GIB = 40
export const TMP_DAYS = 60
export const TMP_GIB = 200
/** What the README asks: days to keep Spark's temp output, and days the analysts read an access log. */
export const keepTmp = () => perDeal(7, 10, 5, 14)
export const hotDays = () => perDeal(30, 45, 60, 35)
export const RETAIN_DAYS = 730
/** USD a month for all of S3: the platform team's budget. */
export const BUDGET = 300

const dt = (now: number, age: number) => new Date(now - age * DAY).toISOString().slice(0, 10)
export const accessKey = (now: number, age: number) => `access/dt=${dt(now, age)}/access.log.gz`
export const tmpKey = (now: number, age: number) => `tmp/spark/dt=${dt(now, age)}/part-00000.parquet`

const readme = () => `# S3 비용이 예산의 세 배를 넘었어요

지난달 S3 청구서가 예산의 세 배가 넘어요 (약 1,100달러). 플랫폼팀 예산은 **S3 전체 월 ${BUDGET}달러**.
\`aws ce get-cost-and-usage --group-by Type=TAG,Key=team\` 으로 어느 팀 버킷인지,
\`--group-by Type=DIMENSION,Key=USAGE_TYPE\` 로 어떤 저장 등급인지 보세요.

## 버킷 ${BUCKET} (플랫폼팀)
- access/dt=날짜/access.log.gz: 하루 ${LOG_GIB} GiB, 개인정보 처리 시스템 접속 기록.
  - 법 기준 (개인정보의 안전성 확보조치 기준) 으로 최소 1년, 우리는 고객이 5만 명이 넘어 **2년 (${RETAIN_DAYS}일) 보관**.
    그래서 Object Lock (COMPLIANCE, ${RETAIN_DAYS}일) 을 걸어 뒀어요. 2년이 안 된 것은 아무도 못 지워요.
  - 분석팀이 **최근 ${hotDays()}일 것은 매일** 읽어요 (STANDARD 그대로).
  - 그보다 오래된 것은 감사 때만 꺼내요. 감사 요청이 오면 그날 바로 내야 해요.
- tmp/spark/dt=날짜/: Spark 임시 결과, 하루 ${TMP_GIB} GiB. **${keepTmp()}일** 지나면 아무도 안 봐요. 지금은 지우는 사람이 없어요.

## 저장 등급 (서울 리전 AWS 가격표, 2026-12 기준, GB-월 달러)
| 등급 | 단가 | 꺼낼 때 | 최소 보관 |
| STANDARD | 0.025 (첫 50TB) | 바로 | 없음 |
| STANDARD_IA | 0.0138 | 바로 (꺼낼 때 요금) · 30일 이상 지난 것만 옮길 수 있음 | 30일 |
| GLACIER_IR | 0.005 | 바로 (밀리초) · 꺼낼 때 요금 | 90일 |
| GLACIER | 0.0045 | 복원 몇 분~12시간 | 90일 |
| DEEP_ARCHIVE | 0.002 | 복원 12~48시간 | 180일 |

요청 · 꺼내기 · 전송 요금은 이 업무에서는 빼고 저장 요금만 봐요.

수명 주기 규칙 예시: ~/cloud-cost/lifecycle.example.json
`

const EXAMPLE = `{
  "Rules": [
    {
      "ID": "example",
      "Filter": { "Prefix": "some/prefix/" },
      "Status": "Enabled",
      "Transitions": [{ "Days": 90, "StorageClass": "STANDARD_IA" }],
      "Expiration": { "Days": 365 }
    }
  ]
}
`

export function seedLogs(s: CloudState, now: number) {
  const b = newBucket(now - 900 * DAY, { team: 'platform', 'data-class': 'personal' })
  b.lockDays = RETAIN_DAYS
  b.lockPrefix = 'access/'
  for (let a = 0; a < LOG_DAYS; a++)
    seedObject(
      b,
      accessKey(now, a),
      `${dt(now, a)}T09:00:01Z user=u${(a * 37) % 900} ip=10.0.*.* GET /api/orders 200\n`,
      LOG_GIB * GiB,
      now - a * DAY - 3600_000,
    )
  for (let a = 0; a < TMP_DAYS; a++)
    seedObject(b, tmpKey(now, a), 'PAR1 spark temp\n', TMP_GIB * GiB, now - a * DAY - 7200_000)
  s.buckets[BUCKET] = b
  bill(s)
}

async function prepare(disk: Disk) {
  if (await disk.exists(`${COST_DIR}/README.md`)) return
  await disk.mkdirp(COST_DIR)
  await disk.writeText(`${COST_DIR}/README.md`, readme())
  await disk.writeText(`${COST_DIR}/lifecycle.example.json`, EXAMPLE)
  const s = await readState(disk)
  seedLogs(s, Date.now())
  await saveState(disk, s)
}

const objects = (s: CloudState) => Object.entries(s.buckets[BUCKET]?.objects ?? {})

export function tmpOk(s: CloudState, now: number) {
  const tmp = objects(s).filter(([k]) => k.startsWith('tmp/'))
  const young = tmp.filter(([, o]) => ageDays(o, now) < keepTmp()).length
  return young === keepTmp() && tmp.every(([, o]) => ageDays(o, now) <= keepTmp())
}

export function hotOk(s: CloudState, now: number) {
  const hot = objects(s).filter(([k, o]) => k.startsWith('access/') && ageDays(o, now) < hotDays())
  return hot.length === hotDays() && hot.every(([, o]) => o.cls === 'STANDARD')
}

const viewed = async (ws: Workspace) => ranCommand(ws, ['shell'], /aws ce get-cost-and-usage/)

async function tmpDone(ws: Workspace) {
  return tmpOk(await readState(ws.disk), Date.now())
}

async function archived(ws: Workspace) {
  const s = await readState(ws.disk)
  const now = Date.now()
  return tmpOk(s, now) && hotOk(s, now) && forecastTotal(s) <= BUDGET
}

const B = `s3://${BUCKET}`
const rules = () =>
  JSON.stringify({
    Rules: [
      { ID: `tmp-${keepTmp()}d`, Filter: { Prefix: 'tmp/spark/' }, Status: 'Enabled', Expiration: { Days: keepTmp() } },
      {
        ID: 'access-archive',
        Filter: { Prefix: 'access/' },
        Status: 'Enabled',
        Transitions: [{ Days: hotDays(), StorageClass: 'GLACIER_IR' }],
        Expiration: { Days: RETAIN_DAYS },
      },
    ],
  })

export const cloudLifecycle: MissionDef = dealtMission(() => ({
  id: 'cloud-log-lifecycle',
  title: 'S3 비용 줄이기: 수명 주기 규칙',
  summary: `S3 청구서가 예산의 세 배를 넘었다. 접속 기록은 2년 보관하되 ${hotDays()}일 지나면 싼 등급으로, Spark 임시 결과는 ${keepTmp()}일 뒤 지우는 수명 주기 규칙을 넣어 다음 달 예상을 월 ${BUDGET}달러 아래로 낮춘다.`,
  rank: '시니어',
  skill: 'AWS · Linux',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cloud-governance',
  names: [BUCKET, 'tmp/spark/', 'access/'],
  parSeconds: 900,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'bill',
      label: '지난달 청구서에서 돈이 어디로 가는지 보기 (Cost Explorer)',
      hint: '`cat ~/cloud-cost/README.md` → `aws ce get-cost-and-usage --group-by Type=TAG,Key=team` → `aws ce get-cost-and-usage --group-by Type=DIMENSION,Key=USAGE_TYPE`. 그리고 `aws s3 ls s3://mc-access-logs/ --recursive --human-readable --summarize | tail -3`.',
      gui: '바탕화면 **클라우드 콘솔** → `비용` 탭 (팀별 · 저장 등급별 지난달 청구와 다음 달 예상).',
      check: viewed,
    },
    {
      id: 'tmp',
      label: `tmp/spark/ 는 ${keepTmp()}일 지나면 지워지게`,
      hint: `규칙 파일을 만들어요: \`cp ~/cloud-cost/lifecycle.example.json ~/cloud-cost/lifecycle.json\` → 편집 (Prefix \`tmp/spark/\`, Transitions 는 빼고 Expiration Days ${keepTmp()}) → \`aws s3api put-bucket-lifecycle-configuration --bucket ${BUCKET} --lifecycle-configuration file://~/cloud-cost/lifecycle.json\`. 연습용 S3 는 규칙을 바로 돌려요 (실제는 하루 한 번).`,
      gui: `클라우드 콘솔 \`S3\` 탭에서 ${BUCKET} → \`수명 주기\` 에서 규칙 줄 하나: 접두사 \`tmp/spark/\`, 만료 ${keepTmp()}일 → \`규칙 저장\`.`,
      check: tmpDone,
      async stuck(ws) {
        const s = await readState(ws.disk)
        const now = Date.now()
        const tmp = objects(s).filter(([k]) => k.startsWith('tmp/'))
        if (tmp.filter(([, o]) => ageDays(o, now) < keepTmp()).length < keepTmp())
          return `최근 ${keepTmp()}일 임시 결과까지 지웠어요. 아직 쓰는 배치가 있어요. 만료 일수를 ${keepTmp()} 로.`
        return null
      },
    },
    {
      id: 'archive',
      label: `access/ 는 ${hotDays()}일 뒤 싼 등급으로, 다음 달 예상이 월 ${BUDGET}달러 이하`,
      hint: `같은 파일 Rules 에 규칙을 하나 더 (put 은 규칙 전체를 바꿔요, tmp 규칙도 같이): Prefix \`access/\`, Transitions \`[{"Days": ${hotDays()}, "StorageClass": "GLACIER_IR"}]\`, Expiration Days ${RETAIN_DAYS}. 감사 때 바로 꺼내야 하니 GLACIER_IR (밀리초). → \`aws ce get-cost-forecast\` 로 예상 확인, \`aws s3api list-objects-v2 --bucket ${BUCKET} --prefix access/ --max-items 40\` 로 등급 확인.`,
      gui: `클라우드 콘솔 \`수명 주기\` 에서 \`규칙 더하기\`: 접두사 \`access/\`, ${hotDays()}일 뒤 GLACIER_IR, 만료 ${RETAIN_DAYS}일 → \`규칙 저장\` → \`비용\` 탭에서 다음 달 예상.`,
      check: archived,
      async stuck(ws) {
        const s = await readState(ws.disk)
        const now = Date.now()
        if (!tmpOk(s, now))
          return 'tmp/spark/ 규칙이 사라졌어요. put-bucket-lifecycle-configuration 은 규칙 전체를 바꿔요. 두 규칙을 한 파일에.'
        if (!hotOk(s, now))
          return `최근 ${hotDays()}일 접속 기록이 STANDARD 가 아니에요. 분석팀이 매일 읽어요. 규칙의 Days 를 ${hotDays()} 로 고치고, 이미 옮겨진 것은 \`aws s3 cp s3://${BUCKET}/키 s3://${BUCKET}/키 --storage-class STANDARD\` 로 되돌려요.`
        const f = forecastTotal(s)
        if (
          f > BUDGET &&
          s.buckets[BUCKET]?.lifecycle?.some((r) => (r.Filter?.Prefix ?? r.Prefix ?? '').startsWith('access'))
        )
          return `다음 달 예상이 ${money(f)}달러예요 (예산 ${BUDGET}). STANDARD_IA 는 생각보다 비싸요. 감사 때 바로 꺼낼 수 있는 더 싼 등급이 있어요.`
        return null
      },
    },
  ],

  solution: [
    {
      title: '청구서 보기',
      commands: [
        'cat ~/cloud-cost/README.md',
        'aws ce get-cost-and-usage --group-by Type=TAG,Key=team',
        'aws ce get-cost-and-usage --group-by Type=DIMENSION,Key=USAGE_TYPE',
        `aws s3 ls ${B}/tmp/spark/ --recursive --summarize --human-readable | tail -2`,
      ],
      text: '비용은 태그 (team) 로 나눠 본다. 버킷에 태그가 없으면 누구 돈인지도 모른다. 거의 다 STANDARD 저장 요금이다.',
    },
    {
      title: '수명 주기 규칙',
      commands: [
        `aws s3api put-bucket-lifecycle-configuration --bucket ${BUCKET} --lifecycle-configuration '${rules()}'`,
        `aws s3api get-bucket-lifecycle-configuration --bucket ${BUCKET}`,
      ],
      text: `규칙 두 개를 한 번에 넣는다 (put 은 규칙 전체를 바꾼다). 길면 JSON 파일로 두고 file://~/cloud-cost/lifecycle.json 처럼 넘긴다. 임시 결과는 ${keepTmp()}일 뒤 지우고, 접속 기록은 ${hotDays()}일 뒤 GLACIER_IR (감사 때 바로 꺼냄), 2년 뒤 지운다.`,
    },
    {
      title: '확인',
      commands: [
        'aws ce get-cost-forecast',
        `aws s3api list-objects-v2 --bucket ${BUCKET} --prefix access/ --max-items ${hotDays() + 5}`,
      ],
      text: '다음 달 예상이 예산 아래. 2년이 안 된 접속 기록은 Object Lock 때문에 규칙으로도 지워지지 않는다 (법정 보관). 데이터는 넣을 때 언제 지울지도 같이 정한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '재무팀에서 전화 왔다. S3 가 예산 세 배가 넘어. ~/cloud-cost/README.md 보고 이번 주 안에 줄여.',
        prompt: 'd-s3-cost',
      },
      {
        from: 'taesik',
        text: '접속 기록은 2년 못 지워요 (Object Lock). 지우는 게 아니라 옮기는 거예요. 임시 결과는 지워도 되고요.',
      },
    ],
    steps: {
      bill: [{ from: 'taesik', text: '거의 STANDARD 저장 요금이죠? tmp/spark 부터 정리해요.' }],
      tmp: [
        { from: 'taesik', text: `임시 결과 정리됐어요. 이제 접속 기록. 최근 ${hotDays()}일은 분석팀이 매일 써요.` },
      ],
    },
    complete: [
      { from: 'devil', text: '다음 달 예상 받았다. 재무팀이 웃더라.' },
      {
        from: 'taesik',
        text: '클라우드 비용은 쌓인 데이터가 대부분이에요. 버킷 만들 때 "언제 옮기고 언제 지울지" 도 같이 정해 두는 게 회사 규칙이 됐으면 좋겠어요.',
      },
    ],
    prompts: {
      'd-s3-cost': [
        {
          text: '어디서 나가는지 청구서부터 보고, 보관 기간을 지키면서 수명 주기 규칙으로 줄이겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 법정 보관은 건드리지 마.' }],
        },
        {
          text: '오래된 로그를 다 지우면 바로 줄지 않을까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '접속 기록은 2년 보관이 법이야. 감사에서 없으면 과태료다.' }],
        },
      ],
    },
  },
}))
