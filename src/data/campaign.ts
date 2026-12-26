import type { Line } from './messages'
import type { RankId } from './ranks'

/** What happens on one working day. */
export interface DayPlan {
  day: number
  /** Messages already waiting when the player sits down. */
  morning: Line[]
  /** Missions handed out today, in order (ids from src/missions). */
  missions: string[]
}

/** The story so far, day by day. Days not listed here are quiet days. */
export const campaign: DayPlan[] = [
  {
    // 0일차 오리엔테이션 (docs/GAPS_PLAN.md G-9a): a practice day before the first real one. New games
    // start here; saves from before it began on Day 1 and never see it.
    day: 0,
    morning: [
      {
        from: 'angel',
        at: '09:02',
        text: '입사 축하해요! 오늘은 0일차 오리엔테이션이에요. 평가도 긴급 상황도 없는 연습하는 날이라 천천히 해도 돼요. 그룹웨어 행정 · 터미널 기초 · Git 교육 1 · 2 를 하고, 내일 (1일차) 나머지 교육 두 개와 첫 업무를 드릴게요.',
      },
    ],
    missions: ['edu-first-day', 'edu-terminal-basics', 'onboard-git-setup', 'onboard-first-repo'],
  },
  {
    day: 1,
    morning: [
      {
        from: 'angel',
        at: '09:02',
        text: '1일차, 진짜 첫 출근이에요! Git 교육 3 · 4 (브랜치 · 회사 저장소 받기) 를 하고 첫 업무를 드릴게요. 모르는 건 사내 위키 Git 문서에 있어요.',
      },
    ],
    missions: ['onboard-branch', 'onboard-clone', 'commute-dust-grade'],
  },
  { day: 2, morning: [], missions: ['bus-cache-timeout'] },
  {
    day: 3,
    morning: [
      {
        from: 'angel',
        at: '09:02',
        text: '오늘은 업무 하나 끝나면 DB 권한을 신청하고, DB 기초 교육 2개가 있어요. 회사 DB 를 처음 여는 날이에요!',
      },
    ],
    missions: ['stray-debug-changes', 'edu-db-access', 'edu-sql-read', 'edu-sql-write'],
  },
  { day: 5, morning: [], missions: ['release-merge-conflict'] },
  { day: 7, morning: [], missions: ['revert-test-server'] },
]

/**
 * Work that comes with a rank rather than a date: handed out one a morning,
 * in order, on days with nothing else planned (the rank is reached on different days).
 */
export const rankTrack: Partial<Record<RankId, string[]>> = {
  junior: [
    // 이슈 트래커 (docs/GAPS_PLAN.md G-2d): from 주니어 on, work is a ticket and commits carry its key.
    'edu-ticket-basics',
    'vip-upgrade-reporters',
    'signup-dedupe',
    'report-station-index',
    'erd-meeting-rooms',
    // CI 기초 (docs/GAPS_PLAN.md G-3b): push, a red run, its log, green, before review-bound fixes.
    'edu-ci-basics',
    // 리뷰 받기 (docs/GAPS_PLAN.md G-8b): right after CI, the first PR with three review comments.
    'station-search-review',
    'api-timeout-logs',
    // HTTP · API 기초 (docs/GAPS_PLAN.md G-1b): calling the team's own service with curl.
    'edu-http-basics',
    'api-contract-break',
    // vim (docs/GAPS_PLAN.md G-7a): after the ssh lesson (before api-timeout-logs), one line on a server.
    'edu-vim-basics',
    'cache-ttl-stale',
    'mongo-chat-index',
    'orders-quality-check',
    // 회사 문서 교육 (docs/DOCS_PLAN.md): last junior work, before a mid writes design docs.
    'edu-doc-plan',
    'edu-doc-diagram',
  ],
  mid: [
    'daily-stats-batch-crash',
    // tar · gzip · cron (docs/GAPS_PLAN.md G-7c): right after the first batch job, the nightly log archive.
    'log-archive-cron',
    // 셸 스크립트의 if · for · 종료 코드: a gate in front of the batch.
    'file-gate-script',
    'cherry-pick-hotfix',
    // 가끔만 실패하는 테스트 (docs/GAPS_PLAN.md G-3c): CI after edu-ci-basics, now the hard kind of red.
    'ci-flaky-test',
    'slow-endpoint-report',
    // 네트워크 기초 (docs/GAPS_PLAN.md G-4c): name · path · port, before the first job on the live DB.
    'edu-network-basics',
    'orphan-reports-join',
    'chatbot-llm-fallback',
    'walk-weekly-ranking',
    'member-schema-migration',
    'batch-skew-salting',
    'mart-backfill-idempotent',
    // dbt · 리니지 (docs/GAPS_PLAN.md G-6d-2): after the mart job, what a source change breaks.
    'mart-lineage-impact',
    // Hive · Trino (docs/GAPS_PLAN.md G-6a): a year-long table, pruning and a missing partition.
    'hive-partition-scan',
    'spark-broadcast-join',
    // 시니어 순번 덜어 내기 (docs/GAPS_PLAN.md G-9b, 2026-12-18 사용자 결정 "미들로 옮기기만"): the
    // image and the small-files jobs are groundwork (K8s · the DataNode emergency build on them).
    'docker-batch-image',
    'hdfs-small-files',
    // Parquet (docs/GAPS_PLAN.md G-11a): the week of CSV moved to a Parquet table beside it.
    'csv-to-parquet',
    // 회사 문서 업무 (docs/DOCS_PLAN.md D-4): a design doc reviewed before building.
    'pipeline-design-doc',
  ],
  senior: [
    'engram-outbox',
    // 리뷰 하기 (docs/GAPS_PLAN.md G-8c): a coworker's PR, long before the lead promotion review.
    'review-seojun-pr',
    'gateway-rate-limit',
    // CD (docs/GAPS_PLAN.md G-3d): staging, a curl smoke test, the change request, then production.
    'cd-staging-first',
    // 알림 줄이기 (docs/GAPS_PLAN.md G-5c): after the alerts lesson, a rules file nobody trusts any more.
    'alert-noise',
    // 로그 검색 (docs/GAPS_PLAN.md G-5c-2): four servers' logs at once, lined up by time.
    'api-502-logsearch',
    'support-agent-graph',
    'analytics-masked-view',
    'dw-grade-history',
    'airflow-night-settlement',
    // Spark 튜닝 (docs/GAPS_PLAN.md G-11b): cache · AQE · executors on a job where broadcast is banned.
    'spark-slow-join',
    'ceo-ops-dashboard',
    'k8s-cronjob-deploy',
    'spc-yield-rootcause',
    'cloud-log-lifecycle',
    'coupon-redis-lock',
    'payment-exactly-once',
    'rebalance-storm',
    // Iceberg (docs/GAPS_PLAN.md G-6e-2): a doubled load rolled back to the snapshot before it.
    'iceberg-rollback',
    // 스트리밍 (docs/GAPS_PLAN.md G-6b): a watermark too short for a station that sends late.
    'late-events-watermark',
    // 스키마 관리 (docs/GAPS_PLAN.md G-11d): a field added to an Avro topic old consumers still read.
    'schema-evolution',
    // CDC (docs/GAPS_PLAN.md G-6c): the nightly full dump replaced by Debezium on the members table.
    'cdc-replace-batch',
    // From here each job is a little larger than the one before, up to a 리드's (docs/GAPS_PLAN.md G-14).
    // Terraform (2026-12-25 보완점 3): a bucket made by hand brought under code, unchanged.
    'terraform-handmade-bucket',
    // 쉬는 날 · 실패 알림 (2026-12-25 보완점 3): branch, trigger rules, the follow-up of the settlement batch.
    'airflow-holiday-branch',
    'senior-fan-out',
    'senior-reconcile',
    'senior-sessions',
    'senior-incremental',
    'senior-dead-letter',
    'senior-weekly-retention',
  ],
  // Building goes on as a lead (docs/GAPS_PLAN.md G-13): a job of several tools from empty files after each lead job.
  lead: [
    'lead-sprint-plan',
    'lead-build-live-sales',
    'lead-dora-metrics',
    'lead-build-daily-pipeline',
    'lead-one-on-one',
    'lead-build-star-dbt',
    'lead-hiring',
    'lead-build-ship-service',
    'lead-postmortem',
    'lead-build-ranking',
    'lead-okr',
    'lead-build-member-history',
    'lead-appraisal',
    'lead-build-quality-gate',
    'lead-onboarding-plan',
    'lead-build-coupon-once',
    'lead-tech-debt',
    'lead-build-slo-alert',
    'lead-realtime-dashboard',
    'lead-build-late-data',
  ],
  /** After the ending: the decisions only a CTO makes. */
  cto: ['cto-error-budget', 'cto-isms-audit', 'cto-outage-notice', 'cto-cloud-cost', 'cto-build-or-buy', 'cto-roadmap'],
}

/**
 * 블랙기업 전용 업무 (src/missions/black): on the black path, handed out before the rank's own
 * work. Never on the other paths. A 경력직 slot (the new-game mode) starts at the mid ones.
 */
export const blackTrack: Partial<Record<RankId, string[]>> = {
  intern: ['black-crunch-schedule', 'black-silent-spec', 'black-no-handover'],
  junior: ['black-night-deploy', 'black-overtime-ledger', 'black-legacy-nodoc'],
  mid: [
    'black-weekend-hotfix',
    'black-request-flood',
    'black-prod-db-order',
    'black-kafka-nodoc',
    'black-no-backup',
    'black-emptied-config',
    'black-force-push',
    'black-image-secret',
    'black-slow-api',
    'black-dst-settle',
  ],
  senior: [
    'black-oncall-roster',
    'black-hidden-outage',
    'black-untested-backup',
    'black-double-charge',
    'black-redis-no-owner',
    'black-mongo-mixed',
    'black-green-lies',
    'black-memory-truth',
    'black-left-account',
    'black-skewed-join',
    'black-double-count',
  ],
  lead: [
    'black-hiring-case',
    'black-working-agreement',
    'black-bus-factor',
    'black-no-downtime',
    'black-cut-servers',
    'black-vendor-review',
    'black-promised-date',
    'black-sunk-cost',
    'black-alert-diet',
    'black-first-week',
    'black-api-gone',
    'black-audit-eve',
  ],
}

/**
 * 하드 100 (docs/HELL100_PLAN.md): more of the subsidiary's own work. A new game draws as many jobs a rank as
 * `blackTrack` has from both lists (game/black.ts), and the rest can be taken in the 기록실.
 */
export const blackExtra: Partial<Record<RankId, string[]>> = {
  mid: [
    'black-paging-holes',
    'black-one-won',
    'black-odd-csv',
    'black-lost-stock',
    'black-mask-logs',
    'black-fan-out',
    'black-null-trap',
    'black-retry-storm',
    'black-lapped-batch',
    'black-big-delete',
    'black-drifted-api',
    'black-slow-search',
    'black-looped-org',
    'black-mixed-cache',
    'black-one-trace',
    'black-three-way',
    'black-which-config',
    'black-since-when',
    'black-wallet-order',
    'black-image-diet',
    'black-mixed-docs',
    'black-monthly-csvs',
    'black-first-page',
    'black-three-crons',
  ],
  senior: [
    'black-half-order',
    'black-shuffled-events',
    'black-deadlock',
    'black-last-seat',
    'black-split-table',
    'black-delta-sum',
    'black-noisy-tenant',
    'black-bad-neighbour',
    'black-then-grade',
    'black-late-sales',
    'black-key-day',
    'black-canary',
    'black-same-person',
    'black-hot-shard',
    'black-thousand-queries',
    'black-where-from',
    'black-backlog',
    'black-piled-rights',
    'black-join-grows',
    'black-crashed-stream',
    'black-pod-chain',
    'black-zero-day',
    'black-stale-file',
    'black-ci-lie',
    'black-rename-only',
    'black-green-tidy',
    'black-late-rows',
  ],
  lead: [
    'black-sale-capacity',
    'black-peeked-test',
    'black-error-budget',
    'black-deploy-line',
    'black-blameless',
    'black-meeting-day',
    'black-how-long',
    'black-data-contract',
    'black-cloud-bill',
    'black-review-neck',
    'black-strangler',
    'black-forget-me',
    'black-ai-bill',
    'black-gamed-metric',
    'black-what-first',
    'black-fire-drill',
    'black-move-order',
    'black-pay-gap',
    'black-empty-warehouse',
    'black-alert-routes',
    'black-node-down',
    'black-replay-hours',
    'black-one-key',
    'black-wide-delete',
  ],
}

/** Everything a rank can be given at the subsidiary. */
export const blackPool = (rank: RankId): string[] => [...(blackTrack[rank] ?? []), ...(blackExtra[rank] ?? [])]

/**
 * 복습: the few jobs of the usual career a 미들 or above still gets at the subsidiary. Everything else
 * there is its own, harder work (2026-12-23 사용자 요청: 일반과 다른 문제로, 몇 개만 복습으로).
 */
export const blackReview: Partial<Record<RankId, string[]>> = {
  mid: ['ci-flaky-test', 'member-schema-migration', 'mart-backfill-idempotent'],
  senior: ['coupon-redis-lock', 'payment-exactly-once', 'cdc-replace-batch'],
  lead: ['lead-postmortem', 'lead-tech-debt'],
}

/** A review job after every other one of the subsidiary's own. */
export function withReview(own: string[], review: string[]): string[] {
  const out: string[] = []
  const left = [...review]
  own.forEach((id, i) => {
    out.push(id)
    if (i % 2 === 1 && left.length) out.push(left.shift()!)
  })
  return [...out, ...left]
}

/**
 * 판마다 섞기 (docs/GAPS_PLAN.md G-15, 2026-12-26 사용자 결정): pairs of a rank's work of about the same size. A new
 * game at 본사 hands out one of each pair, and the other can be taken in the 기록실. No 기초 교육 is in a pair, nor
 * work that an emergency builds on (data/incidents.ts `after`).
 */
export const swapPairs: Partial<Record<RankId, [string, string][]>> = {
  junior: [
    ['vip-upgrade-reporters', 'signup-dedupe'],
    ['cache-ttl-stale', 'mongo-chat-index'],
  ],
  mid: [
    ['log-archive-cron', 'file-gate-script'],
    ['batch-skew-salting', 'spark-broadcast-join'],
    ['mart-backfill-idempotent', 'csv-to-parquet'],
    ['mart-lineage-impact', 'hive-partition-scan'],
  ],
  senior: [
    ['alert-noise', 'api-502-logsearch'],
    ['support-agent-graph', 'analytics-masked-view'],
    ['coupon-redis-lock', 'payment-exactly-once'],
    ['late-events-watermark', 'schema-evolution'],
    ['senior-fan-out', 'senior-sessions'],
    ['senior-reconcile', 'senior-incremental'],
  ],
  // Side by side in the track, so that the management jobs and the builds still take turns.
  lead: [
    ['lead-build-live-sales', 'lead-build-daily-pipeline'],
    ['lead-build-star-dbt', 'lead-build-ship-service'],
    ['lead-build-ranking', 'lead-build-member-history'],
    ['lead-build-quality-gate', 'lead-build-coupon-once'],
  ],
}

/** The 기초 교육 handed out before a job: its own, and that of the one held back for it, so none is missed. */
export function trainingFor(id: string, held: (id: string) => boolean): string[] {
  const other = Object.values(swapPairs)
    .flat()
    .find((p) => p.includes(id))
    ?.find((x) => x !== id)
  return [...new Set([...(trainingBefore[id] ?? []), ...((other && held(other) && trainingBefore[other]) || [])])]
}

/**
 * Work moved down a rank (G-9b): a save already past that rank still gets it, first, in its own track.
 * A save that did it at the lower rank has its record, so it is skipped.
 */
export const movedDown: Partial<Record<RankId, string[]>> = {
  senior: ['docker-batch-image', 'hdfs-small-files'],
}

/** The black path's work from the first rank (or `from`) up to `rank`, in order; `own`: what a rank is given. */
export function blackTrackUpTo(
  rank: RankId,
  from: RankId = 'intern',
  own: (rank: RankId) => string[] = (r) => blackTrack[r] ?? [],
): string[] {
  const order: RankId[] = ['intern', 'junior', 'mid', 'senior', 'lead', 'cto']
  return order.slice(order.indexOf(from), order.indexOf(rank) + 1).flatMap(own)
}

/** The data platform team's work (Redis · MongoDB · DuckDB · Kafka): the senior promotion asks for some of it. */
export const dataPlatformMissions = [
  'cache-ttl-stale',
  'mongo-chat-index',
  'orders-quality-check',
  'walk-weekly-ranking',
  'member-schema-migration',
  'batch-skew-salting',
  'mart-backfill-idempotent',
  'mart-lineage-impact',
  'spark-broadcast-join',
  'csv-to-parquet',
  'dw-grade-history',
  'airflow-night-settlement',
  'spark-slow-join',
  'yarn-container-oom',
  'docker-batch-image',
  'k8s-cronjob-deploy',
  'k8s-oom-batch',
  'spc-yield-rootcause',
  'spc-cvd-drift',
  'hdfs-small-files',
  'hdfs-datanode-down',
  'cloud-log-lifecycle',
  'terraform-handmade-bucket',
  'airflow-holiday-branch',
  'cloud-public-bucket',
  'redis-oom-sessions',
  'coupon-redis-lock',
  'payment-exactly-once',
  'schema-evolution',
  'cdc-replace-batch',
  'iceberg-rollback',
  'rebalance-storm',
  'senior-reconcile',
  'senior-incremental',
  'senior-dead-letter',
  'senior-sessions',
  'senior-fan-out',
  'senior-weekly-retention',
  'kafka-disk-retention',
  'lead-realtime-dashboard',
]

/** A day with nothing new planned yet. */
export function quietDay(day: number): DayPlan {
  return {
    day,
    morning: [
      {
        from: 'angel',
        at: '09:03',
        text: '좋은 아침이에요! 오늘은 새로 배정된 업무가 없어요. `업무 기록실`에서 지난 업무를 복습하거나 사내 위키를 읽어 두세요.',
      },
    ],
    missions: [],
  }
}

/** Said on a quiet morning when yesterday's work is still open. */
export const carryOverMorning: Line[] = [
  {
    from: 'angel',
    at: '09:03',
    text: '좋은 아침이에요! 어제 업무가 아직 남아 있어요. 포털에서 진행 상황 확인하고 마저 끝내 봐요.',
  },
]

export const planFor = (day: number): DayPlan => campaign.find((p) => p.day === day) ?? quietDay(day)

/**
 * 기초 교육 handed out on the same morning as the first job with a new tool, just before it
 * (job id → training ids). Only when that job is handed out, so saves past it never see them.
 */
export const trainingBefore: Record<string, string[]> = {
  // 서버 접속 (docs/GAPS_PLAN.md G-4b): the first job that reads a service's logs.
  'api-timeout-logs': ['edu-linux-logs', 'edu-ssh-basics'],
  'log-archive-cron': ['edu-cron-basics'],
  'cache-ttl-stale': ['edu-redis-basics'],
  'mongo-chat-index': ['edu-mongo-basics'],
  'orders-quality-check': ['edu-duckdb-basics'],
  'daily-stats-batch-crash': ['edu-python-basics'],
  'engram-outbox': ['edu-kafka-basics'],
  // 알림 (docs/GAPS_PLAN.md G-5b): rules · for · routing, early in the senior track.
  'gateway-rate-limit': ['edu-alerts-basics'],
  // 지표 (docs/GAPS_PLAN.md G-5a): the p95 before the slow-endpoint report from the logs.
  'slow-endpoint-report': ['edu-linux-pipes', 'edu-metrics-basics'],
  'rebalance-storm': ['edu-kafka-offsets'],
  // 배포 승인 (docs/GAPS_PLAN.md G-2e): the first hotfix that goes to 운영.
  'cherry-pick-hotfix': ['edu-change-request'],
  // 권한 신청 2 (docs/GAPS_PLAN.md G-2b): the first job that deletes rows on the live DB.
  'orphan-reports-join': ['edu-sql-join', 'edu-prod-write'],
  'chatbot-llm-fallback': ['edu-python-notebook'],
  'walk-weekly-ranking': ['edu-redis-types'],
  'member-schema-migration': ['edu-mongo-aggregate'],
  'batch-skew-salting': ['edu-duckdb-window'],
  'spark-broadcast-join': ['edu-spark-basics'],
  // Spark SQL (2026-12-25 보완점 2): temp views, row_number, lag, before the next Spark job.
  'csv-to-parquet': ['edu-spark-sql'],
  'dw-grade-history': ['edu-dw-star'],
  // 회사 문서 3 (대시보드): before the mart job, whose output a dashboard reads.
  'mart-backfill-idempotent': ['edu-doc-dashboard'],
  'airflow-night-settlement': ['edu-airflow-basics'],
  'docker-batch-image': ['edu-docker-basics'],
  'k8s-cronjob-deploy': ['edu-k8s-basics'],
  'spc-yield-rootcause': ['edu-spc-basics'],
  // Parquet (docs/GAPS_PLAN.md G-11a): files per task × folder, before the small-files emergency.
  'hdfs-small-files': ['edu-hdfs-basics', 'edu-parquet-basics'],
  'cloud-log-lifecycle': ['edu-cloud-basics'],
  // Terraform (2026-12-25 보완점 3): plan · apply · drift on a practice bucket.
  'terraform-handmade-bucket': ['edu-terraform-basics'],
  'erd-meeting-rooms': ['edu-erd-basics'],
  // psql (docs/GAPS_PLAN.md G-7b): the same DB from the terminal, \d shows the index the job adds.
  'report-station-index': ['edu-psql-basics'],
  'hive-partition-scan': ['edu-hive-basics'],
  'late-events-watermark': ['edu-streaming-basics'],
  // CDC (docs/GAPS_PLAN.md G-6c-2): a connector on a practice table before the members table.
  'cdc-replace-batch': ['edu-cdc-basics'],
  'mart-lineage-impact': ['edu-dbt-basics'],
  'iceberg-rollback': ['edu-iceberg-basics'],
}

/** Every 기초 교육 the usual career hands out, in order: a 경력직 slot takes them only if it wants to. */
export const allTraining: string[] = [
  ...new Set([
    ...campaign.flatMap((d) => d.missions),
    ...Object.values(rankTrack)
      .flat()
      .flatMap((id) => [...(trainingBefore[id] ?? []), id]),
  ]),
].filter((id) => /^(onboard|edu)-/.test(id))

/** The usual career's work below `rank`: the first days and the tracks of the ranks before it. */
export function workBefore(rank: RankId): string[] {
  const order: RankId[] = ['intern', 'junior', 'mid', 'senior', 'lead', 'cto']
  const below = order.slice(0, order.indexOf(rank))
  return [...campaign.flatMap((d) => d.missions), ...below.flatMap((r) => rankTrack[r] ?? [])]
}
