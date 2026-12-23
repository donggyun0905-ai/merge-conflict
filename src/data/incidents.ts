import type { Disk } from '../terminal/fs'
import { recoverDiskFull } from '../missions/serverDiskFull'
import { recoverLoginAttack } from '../missions/loginAttack'
import { recoverConsumerLag } from '../missions/consumerLag'
import { OOM_NOTE, recoverRedisOom } from '../missions/redisOom'
import { DISK_NOTE, recoverKafkaDisk } from '../missions/kafkaDisk'
import { JOB_FILE, recoverK8sOom } from '../missions/k8sOom'
import { CVD_FILE, HOLD, recoverSpcDrift } from '../missions/spcDrift'
import { BACKUP, recoverHdfsDatanode } from '../missions/hdfsDatanode'
import { PUBLIC_NOTE, REPORT, recoverCloudPublic } from '../missions/cloudPublicBucket'
import { API_MARK, recover5xx } from '../missions/api5xx'
import { DB_HOST_MARK, recoverDbHost } from '../missions/dbHostTypo'
import { recoverYarnOom } from '../missions/yarnContainerOom'
import { hellIncidents } from './hellIncidents'
import type { BossId, Line } from './messages'
import type { RankId } from './ranks'
import type { AppId } from '../os/windows'

/** An emergency at work: a mission with a deadline that interrupts whatever the player is doing. */
export interface IncidentDef {
  id: string
  /** The mission that fixes it (its story is told as usual). */
  missionId: string
  /** The app the portal's emergency card opens (the tool the fix is done in). */
  app: AppId
  /** First day it can happen. */
  minDay: number
  /** Only from this rank up (the work it needs comes with the rank). */
  minRank?: RankId
  /** Only once this job is done: the tool's 기초 교육 comes before that job, so the emergency never outruns it. */
  after?: string
  /** In-game minute of the day it breaks out (if the player is at work). */
  startAt: number
  /** In-game minutes to fix it. */
  limitMinutes: number
  /** Won, paid when fixed in time. */
  reward: number
  success: Partial<Record<BossId, number>>
  failure: Partial<Record<BossId, number>>
  /** What the bosses say when time runs out (someone else cleans up). */
  failLines: Line[]
  /** When time runs out, someone else repairs the work PC (SQL incidents replay their solution instead). */
  recover?: (disk: Disk) => Promise<void>
  /**
   * The files that say the damage is already there. A missed emergency comes back days later: without
   * removing these first it would come back already repaired, and solve itself.
   */
  again?: string[]
  /**
   * The Alertmanager notification it starts with (docs/GAPS_PLAN.md G-5b), for the ones monitoring
   * would catch: rule name, what it saw. Ones people notice first (a wrong UPDATE, a leaked key) have none.
   */
  alert?: { name: string; detail: string }
  /** Only at 지옥회사 (data/hellIncidents.ts), where it comes before the usual ones. */
  hell?: boolean
  /** Wrong orders 야근희 sends once this many steps are done: a later step looks at what they would break. */
  orders?: { after: number; text: string }[]
}

const usualIncidents: IncidentDef[] = [
  {
    id: 'db-delete',
    missionId: 'db-delete-accident',
    app: 'sql',
    // Day 4 has no planned work: the first emergency fills it, after three days of Git on their own.
    minDay: 4,
    startAt: 10 * 60 + 30,
    limitMinutes: 240,
    reward: 300_000,
    success: { devil: 8, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 데이터팀 윤성호 책임이 밤새 백업 돌려서 복구했어. …긴급 상황에 손 놓고 있는 사람은 필요 없어.',
      },
      { from: 'angel', text: '괜찮아요, 다음엔 꼭 같이 해결해요. 기록실에서 다시 연습해 볼 수 있어요.' },
    ],
  },
  {
    id: 'broken-release',
    missionId: 'broken-release',
    app: 'git',
    minDay: 6,
    startAt: 14 * 60,
    limitMinutes: 120,
    reward: 200_000,
    success: { devil: 6, angel: 2 },
    failure: { devil: -8 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 배포는 내일로 밀렸고 박 대리가 직접 고쳤어. 배포 일정 깨지면 다 같이 욕먹는 거야.',
      },
      { from: 'angel', text: '충돌 정리는 기록실에서 다시 연습해 봐요. 다음엔 꼭 같이 막아요!' },
    ],
  },
  {
    id: 'secret-leak',
    missionId: 'secret-leak',
    app: 'git',
    minDay: 9,
    startAt: 11 * 60,
    limitMinutes: 90,
    reward: 250_000,
    success: { devil: 7, angel: 3 },
    failure: { devil: -10 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 보안팀 강보라 선임이 브랜치째 정리했어. 키 유출은 회사 전체 문제야. 다음엔 이렇게 느리면 안 돼.',
      },
      { from: 'angel', text: '키 관리는 처음엔 다 어려워요. 기록실에서 .gitignore 부터 다시 해 봐요.' },
    ],
  },
  {
    id: 'grade-accident',
    missionId: 'grade-update-accident',
    app: 'sql',
    minDay: 12,
    startAt: 15 * 60,
    limitMinutes: 120,
    reward: 300_000,
    success: { devil: 8, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      { from: 'devil', text: '시간 끝. DBA가 이력 테이블로 되돌렸어. VIP 고객센터 전화가 50통 왔다더라.' },
      { from: 'angel', text: 'UPDATE … FROM 은 처음 보면 헷갈려요. 기록실에서 천천히 다시 풀어 봐요.' },
    ],
  },
  {
    id: 'server-down',
    alert: { name: 'ApiDown', detail: 'up{job="commute-api", instance="web-01:8080"} == 0 · 1분째' },
    missionId: 'server-disk-full',
    app: 'server',
    minDay: 1,
    minRank: 'junior',
    startAt: 10 * 60 + 15,
    limitMinutes: 90,
    reward: 350_000,
    success: { devil: 8, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 인프라팀 오태식 책임이 로그 지우고 살렸어. 서버 담당이 서버 죽은 걸 남한테 맡기면 안 되지.',
      },
      { from: 'angel', text: 'df, du, rm 순서만 기억하면 돼요. 기록실에서 다시 해 봐요!' },
    ],
    recover: recoverDiskFull,
  },
  {
    id: 'login-attack',
    alert: { name: 'LoginFailuresSpike', detail: '로그인 실패 초당 40건 (평소 0.2) · 5분째' },
    missionId: 'login-brute-force',
    app: 'server',
    minDay: 1,
    minRank: 'mid',
    startAt: 9 * 60 + 40,
    limitMinutes: 150,
    reward: 500_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 보안팀 강보라 선임이 IP 막고 관리자 비번 바꿨어. 코드 구멍은 아직 그대로고. 보안 사고에 미들이 구경만 하면 안 되지.',
      },
      { from: 'angel', text: 'SQL 인젝션은 한 번 이해하면 평생 가요. 기록실에서 꼭 다시 풀어 봐요.' },
    ],
    recover: recoverLoginAttack,
  },
  {
    id: 'consumer-lag',
    alert: { name: 'KafkaConsumerLagHigh', detail: 'kafka_consumergroup_lag{group="engram-worker"} > 10000 · 10분째' },
    missionId: 'engram-consumer-lag',
    app: 'kafka',
    minDay: 13,
    minRank: 'senior',
    // Kafka 교육 (edu-kafka-basics) comes before engram-outbox.
    after: 'engram-outbox',
    startAt: 13 * 60 + 30,
    limitMinutes: 120,
    reward: 700_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 데이터팀 윤성호 책임이 컨슈머 고치고 늘려서 겨우 따라잡았어. 상담팀은 오후 내내 손으로 분류했고. 시니어가 자기 파이프라인 장애를 남한테 넘기면 안 되지.',
      },
      { from: 'angel', text: 'DLQ 랑 컨슈머 수만 기억하면 돼요. 기록실에서 다시 해 봐요.' },
    ],
    recover: recoverConsumerLag,
  },
  {
    id: 'redis-oom',
    alert: { name: 'RedisMemoryHigh', detail: 'redis_memory_used_bytes / redis_memory_max_bytes > 0.95 · 5분째' },
    missionId: 'redis-oom-sessions',
    app: 'redis',
    minDay: 30,
    minRank: 'mid',
    startAt: 9 * 60 + 20,
    limitMinutes: 90,
    reward: 450_000,
    success: { devil: 9, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 문재현 책임이 공항에서 노트북 열고 정리했다. 그동안 로그인이 한 시간 반 막혔어. 공용 Redis 정도는 미들이 막아야지.',
      },
      { from: 'angel', text: 'INFO memory 랑 MEMORY USAGE 만 기억해요. 기록실에서 다시 해 봐요.' },
    ],
    recover: recoverRedisOom,
    again: [OOM_NOTE],
  },
  {
    id: 'kafka-disk',
    alert: { name: 'KafkaBrokerDiskFull', detail: 'kafka-1 · kafka-2 · kafka-3 디스크 사용 91% (> 90%) · 5분째' },
    missionId: 'kafka-disk-retention',
    app: 'kafka',
    minDay: 20,
    minRank: 'senior',
    after: 'engram-outbox',
    startAt: 15 * 60 + 10,
    limitMinutes: 90,
    reward: 750_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 95% 넘어서 브로커 하나가 멈췄고, 서지윤 선임이 자기 디버깅 토픽 지우고 겨우 살렸다. 주문이 20분 밀렸어.',
      },
      { from: 'angel', text: '보존 기간은 kafka-configs 로 봐요. 다음엔 꼭 같이 막아요.' },
    ],
    recover: recoverKafkaDisk,
    again: [DISK_NOTE],
  },
  {
    id: 'k8s-oom',
    alert: { name: 'KubePodOOMKilled', detail: 'batch 네임스페이스 파드가 OOMKilled 로 다시 시작 · 15분에 3번' },
    missionId: 'k8s-oom-batch',
    app: 'kube',
    minDay: 22,
    minRank: 'senior',
    // Kubernetes 교육 (edu-k8s-basics) comes before k8s-cronjob-deploy, the batch this emergency is about.
    after: 'k8s-cronjob-deploy',
    startAt: 9 * 60 + 25,
    limitMinutes: 100,
    reward: 800_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 오태식 책임이 메모리 올려서 다시 돌렸어. 마케팅은 세일 보고를 숫자 없이 들어갔다. 자기 배치가 죽었는데 남이 살리면 안 되지.',
      },
      { from: 'angel', text: 'OOMKilled 는 kubectl describe pod 의 Last State 에 남아요. 다음엔 꼭 같이 해요.' },
    ],
    recover: recoverK8sOom,
    again: [JOB_FILE],
  },
  {
    id: 'cvd-drift',
    missionId: 'spc-cvd-drift',
    app: 'spc',
    minDay: 26,
    minRank: 'senior',
    // 통계 교육 (edu-spc-basics) comes before spc-yield-rootcause, the first 한빛반도체 work.
    after: 'spc-yield-rootcause',
    startAt: 9 * 60 + 5,
    limitMinutes: 90,
    reward: 700_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 김하늘 선임이 목록 보냈어. 고객사 회의는 우리 답 없이 시작했다. 첫 고객한테 이러면 안 돼.',
      },
      { from: 'haneul', text: '장비마다 관리도를 나눠 그리고, 패턴의 시작부터 멈춰요. 다음엔 같이 봐요.' },
    ],
    recover: recoverSpcDrift,
    again: [CVD_FILE, HOLD],
  },
  {
    id: 'datanode-down',
    alert: { name: 'HdfsDataNodeDown', detail: 'hadoop_namenode_live_datanodes < 3 · 5분째' },
    missionId: 'hdfs-datanode-down',
    app: 'hdfs',
    minDay: 28,
    minRank: 'senior',
    // HDFS 교육 (edu-hdfs-basics) comes before hdfs-small-files, the first HDFS work.
    after: 'hdfs-small-files',
    startAt: 9 * 60 + 35,
    limitMinutes: 90,
    reward: 750_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 오태식 책임이 주문 파일 다시 올렸어. 매출 리포트는 점심 지나서야 나갔다.',
      },
      { from: 'angel', text: 'hdfs fsck 가 어떤 파일이 블록을 잃었는지 알려 줘요. 다음엔 같이 봐요.' },
    ],
    recover: recoverHdfsDatanode,
    again: [BACKUP],
  },
  {
    id: 'yarn-oom',
    alert: {
      name: 'BatchJobFailed',
      detail: 'station-hourly (YARN 큐 dataplatform) 03:10 FAILED · 9:30 대시보드가 이 결과를 읽어요',
    },
    missionId: 'yarn-container-oom',
    app: 'spark',
    minDay: 30,
    minRank: 'senior',
    // Spark 튜닝 (spark-slow-join) comes first: executors · cores · memory are what this is about.
    after: 'spark-slow-join',
    // Before 9:20 (redis-oom, also from day 30), and before the 9:30 dashboard reads it.
    startAt: 9 * 60 + 12,
    limitMinutes: 90,
    reward: 700_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 오태식 책임이 overhead 올리고 네 노트북 끄고 다시 돌렸어. 대시보드는 11시에야 떴다.',
      },
      { from: 'angel', text: 'YARN 에서 죽으면 yarn logs 부터예요. 다음엔 같이 봐요.' },
    ],
    recover: recoverYarnOom,
  },
  {
    id: 'public-bucket',
    missionId: 'cloud-public-bucket',
    app: 'console',
    minDay: 29,
    minRank: 'senior',
    // 클라우드 교육 (edu-cloud-basics) comes before cloud-log-lifecycle, the first S3 work.
    after: 'cloud-log-lifecycle',
    startAt: 9 * 60 + 25,
    // Close, share, tag, then read two days of access logs and fill the breach report.
    limitMinutes: 90,
    reward: 700_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -15 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 강보라 선임이 버킷을 닫았어. 그 사이 명단이 몇 번 받아졌는지 지금 접근 기록 보는 중이다.',
      },
      { from: 'angel', text: '공개된 버킷은 공개 차단부터 켜면 돼요. 다음엔 같이 해요.' },
    ],
    recover: recoverCloudPublic,
    again: [PUBLIC_NOTE, REPORT],
  },
  {
    id: 'api-5xx',
    alert: { name: 'ApiHigh5xx', detail: 'commute-api /api/bus 5xx 비율 85% (> 5%) · 5분째' },
    missionId: 'api-5xx-spike',
    app: 'api',
    minDay: 1,
    minRank: 'mid',
    // HTTP 교육 (edu-http-basics) and the first API job come before it (junior track).
    after: 'api-contract-break',
    // The morning peak: just after the player sits down.
    startAt: 9 * 60 + 15,
    limitMinutes: 90,
    reward: 450_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 오태식 책임이 캐시로 응답하게 돌려놨어. 그동안 고객센터는 한 시간 넘게 사과 전화만 받았고. 미들이면 외부 장애에도 버틸 방법을 알아야지.',
      },
      { from: 'angel', text: '어느 경로가 아픈지 curl 로 좁히는 것부터예요. 기록실에서 다시 해 봐요.' },
    ],
    recover: recover5xx,
    again: [API_MARK],
  },
  {
    id: 'db-host-typo',
    alert: { name: 'ApiDown', detail: 'commute-api 헬스 체크 실패 · 3분째 (13:30 배포 직후)' },
    missionId: 'db-host-typo',
    app: 'terminal',
    // Mid rank comes long after day 2; 2 only keeps it from lining up behind the day-1 emergencies.
    minDay: 2,
    minRank: 'mid',
    // 네트워크 교육 (edu-network-basics) comes first: dig · nc · ss are what tell the failures apart.
    after: 'edu-network-basics',
    // Just after the 13:30 deploy.
    startAt: 13 * 60 + 33,
    limitMinutes: 60,
    reward: 450_000,
    success: { devil: 10, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 오태식 책임이 설정을 옛 주소로 돌려놨어. 오타 하나에 한 시간 먹통이었고. 오류 글을 읽으면 이름 · 포트 · 방화벽은 바로 갈라져.',
      },
      {
        from: 'angel',
        text: 'UnknownHost 와 Connection refused 와 timed out, 셋만 구별해도 반은 풀려요. 기록실에서 다시 해 봐요.',
      },
    ],
    recover: recoverDbHost,
    again: [DB_HOST_MARK],
  },
  {
    id: 'lead-command',
    missionId: 'lead-incident-command',
    app: 'terminal',
    minDay: 14,
    minRank: 'lead',
    startAt: 10 * 60 + 7,
    limitMinutes: 60,
    reward: 1_000_000,
    success: { devil: 10, angel: 5 },
    failure: { devil: -15, angel: -5 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 결국 내가 들어가서 정리했다. 재시작만 열한 번 눌렸고 원인은 DB 락이었어. 리드가 지휘를 안 하면 팀은 다 같이 헤맨다.',
      },
      { from: 'angel', text: '지휘는 처음엔 누구나 어려워요. 역할 · 지시 · 다음 업데이트, 세 가지만 기억해요.' },
    ],
  },
]

export const incidents: IncidentDef[] = [...usualIncidents, ...hellIncidents]

export const incidentById = Object.fromEntries(incidents.map((i) => [i.id, i])) as Record<string, IncidentDef>
