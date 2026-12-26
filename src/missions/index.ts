import { graded } from './difficulty'
import { commuteDust } from './commuteDust'
import { sqlRead, sqlWrite } from './training/sql'
import { linuxTraining } from './training/linux'
import { httpTraining } from './training/http'
import { ciTraining } from './training/ci'
import { ticketTraining } from './training/tickets'
import { changeTraining } from './training/change'
import { networkTraining } from './training/network'
import { sshTraining } from './training/ssh'
import { vimTraining } from './training/vim'
import { psqlTraining } from './training/psql'
import { hiveTraining } from './training/hive'
import { hivePartitionScan } from './hivePartitionScan'
import { csvToParquet } from './csvToParquet'
import { streamingTraining } from './training/streaming'
import { lateEventsWatermark } from './lateEvents'
import { metricsTraining } from './training/metrics'
import { alertsTraining } from './training/alerts'
import { apiContract } from './apiContract'
import { api5xx } from './api5xx'
import { dbHostTypo } from './dbHostTypo'
import { cronTraining } from './training/cron'
import { fileGate } from './fileGate'
import { logArchiveCron } from './logArchiveCron'
import { stationSearchReview } from './stationSearchReview'
import { reviewSeojunPr } from './reviewSeojunPr'
import { ciFlakyTest } from './ciFlakyTest'
import { cdStagingFirst } from './cdStagingFirst'
import { alertNoise } from './alertNoise'
import { api502LogSearch } from './api502LogSearch'
import { linuxPipesTraining } from './training/linuxPipes'
import { sqlJoinTraining } from './training/sqlJoin'
import { redisTraining } from './training/redis'
import { mongoTraining } from './training/mongo'
import { duckTraining } from './training/duck'
import { pythonTraining } from './training/python'
import { pythonNotebookTraining } from './training/pythonNotebook'
import { kafkaTraining } from './training/kafka'
import { redisTypesTraining } from './training/redisTypes'
import { mongoAggregateTraining } from './training/mongoAggregate'
import { duckWindowTraining } from './training/duckWindow'
import { sparkTraining } from './training/spark'
import { sparkSqlTraining } from './training/sparkSql'
import { terraformTraining } from './training/terraform'
import { airflowHolidays } from './airflowHolidays'
import { terraformHandmade } from './terraformHandmade'
import { parquetTraining } from './training/parquet'
import { dwStarTraining } from './training/dwStar'
import { airflowTraining } from './training/airflow'
import { dockerTraining } from './training/docker'
import { k8sTraining } from './training/k8s'
import { spcTraining } from './training/spc'
import { hdfsTraining } from './training/hdfs'
import { cloudTraining } from './training/cloud'
import { kafkaOffsetsTraining } from './training/kafkaOffsets'
import { cdcTraining } from './training/cdc'
import { dbtTraining } from './training/dbt'
import { icebergTraining } from './training/iceberg'
import { erdTraining } from './training/erd'
import { erdMeetingRooms } from './erdMeetingRooms'
import { docPlanTraining } from './training/docPlan'
import { docDiagramTraining } from './training/docDiagram'
import { docDashboardTraining } from './training/docDashboard'
import { branchPractice, cloneCompany, firstRepo, gitSetup } from './onboarding'
import { terminalBasics } from './training/terminal'
import { firstDay } from './training/firstDay'
import { dbAccessTraining, prodWriteTraining } from './training/access'
import { dbDeleteAccident } from './dbDeleteAccident'
import { juniorDailyReport } from './juniorDailyReport'
import { busCache } from './busCache'
import { strayChanges } from './strayChanges'
import { releaseMerge } from './releaseMerge'
import { revertTestServer } from './revertTestServer'
import { vipUpgrade } from './vipUpgrade'
import { signupDedupe } from './signupDedupe'
import { reportIndex } from './reportIndex'
import { brokenRelease } from './brokenRelease'
import { secretLeak } from './secretLeak'
import { gradeAccident } from './gradeAccident'
import { apiTimeoutLogs } from './apiTimeoutLogs'
import { serverDiskFull } from './serverDiskFull'
import { slowPostmortem } from './slowPostmortem'
import { batchCrash } from './batchCrash'
import { slowReport } from './slowReport'
import { loginAttack } from './loginAttack'
import { chatbotFallback } from './chatbotFallback'
import { chatbotRunbook } from './chatbotRunbook'
import { engramOutbox } from './engramOutbox'
import { consumerLag } from './consumerLag'
import { supportAgent } from './supportAgent'
import { leadReview } from './leadReview'
import { sprintPlan } from './sprintPlan'
import { incidentCommand } from './incidentCommand'
import { oneOnOne } from './oneOnOne'
import { leadHiring } from './leadHiring'
import { leadPostmortem } from './leadPostmortem'
import { leadOkr } from './leadOkr'
import { leadAppraisal } from './leadAppraisal'
import { leadOnboarding } from './leadOnboarding'
import { ctoAdr } from './ctoAdr'
import { cherryPickHotfix } from './cherryPickHotfix'
import { orphanReports } from './orphanReports'
import { rateLimiter } from './rateLimiter'
import { maskedView } from './maskedView'
import { doraMetrics } from './doraMetrics'
import { techDebt } from './techDebt'
import { ctoSlo } from './ctoSlo'
import { ctoIsms } from './ctoIsms'
import { ctoNotice } from './ctoNotice'
import { ctoBuyBuild } from './ctoBuyBuild'
import { ctoCloudCost } from './ctoCloudCost'
import { ctoRoadmap } from './ctoRoadmap'
import { cacheTtl } from './cacheTtl'
import { mongoIndex } from './mongoIndex'
import { walkRanking } from './walkRanking'
import { memberMigration } from './memberMigration'
import { couponLock } from './couponLock'
import { dataQuality } from './dataQuality'
import { batchSkew } from './batchSkew'
import { sparkJoin } from './sparkJoin'
import { sparkSlowJoin } from './sparkSlowJoin'
import { yarnContainerOom } from './yarnContainerOom'
import { schemaEvolution } from './schemaEvolution'
import { cdcReplaceBatch } from './cdcReplaceBatch'
import { martLineageImpact } from './martLineageImpact'
import { icebergRollback } from './icebergRollback'
import { dwGradeHistory } from './dwGradeHistory'
import { airflowSettlement } from './airflowSettlement'
import { dockerBatchImage } from './dockerBatchImage'
import { k8sCronJob } from './k8sCronJob'
import { k8sOom } from './k8sOom'
import { spcYield } from './spcYield'
import { spcDrift } from './spcDrift'
import { hdfsSmallFiles } from './hdfsSmallFiles'
import { hdfsDatanode } from './hdfsDatanode'
import { cloudLifecycle } from './cloudLifecycle'
import { cloudPublicBucket } from './cloudPublicBucket'
import { martBackfill } from './martBackfill'
import { pipelineDesignDoc } from './pipelineDesignDoc'
import { ceoOpsDashboard } from './ceoOpsDashboard'
import { redisOom } from './redisOom'
import { paymentOnce } from './paymentOnce'
import { kafkaDisk } from './kafkaDisk'
import { rebalanceStorm } from './rebalanceStorm'
import { leadRealtime } from './leadRealtime'
import { blackMissions } from './black'
import { comebackMissions } from './black/comeback'
import { hellIncidentMissions } from './black/hellIncidents'
import { bossMissions } from './boss'
import { blackExit } from './blackExit'
import { followUps } from './followUps'
import { leadBuilds } from './leadBuilds'
import { seniorBuilds } from './seniorBuilds'
import { withQuestions } from './deeper'
import type { MissionDef } from './types'

/** Every mission as it is written, in the order they are met. */
const written: MissionDef[] = [
  firstDay,
  terminalBasics,
  gitSetup,
  firstRepo,
  branchPractice,
  cloneCompany,
  commuteDust,
  busCache,
  strayChanges,
  dbAccessTraining,
  sqlRead,
  sqlWrite,
  releaseMerge,
  revertTestServer,
  dbDeleteAccident,
  brokenRelease,
  secretLeak,
  gradeAccident,
  juniorDailyReport,
  vipUpgrade,
  erdTraining,
  erdMeetingRooms,
  signupDedupe,
  reportIndex,
  linuxTraining,
  httpTraining,
  ciTraining,
  sshTraining,
  vimTraining,
  psqlTraining,
  hiveTraining,
  hivePartitionScan,
  csvToParquet,
  streamingTraining,
  lateEventsWatermark,
  metricsTraining,
  alertsTraining,
  ticketTraining,
  changeTraining,
  networkTraining,
  dbHostTypo,
  cronTraining,
  logArchiveCron,
  fileGate,
  stationSearchReview,
  reviewSeojunPr,
  ciFlakyTest,
  cdStagingFirst,
  alertNoise,
  api502LogSearch,
  apiContract,
  api5xx,
  apiTimeoutLogs,
  redisTraining,
  cacheTtl,
  mongoTraining,
  mongoIndex,
  duckTraining,
  dataQuality,
  docPlanTraining,
  docDiagramTraining,
  serverDiskFull,
  slowPostmortem,
  pythonTraining,
  batchCrash,
  cherryPickHotfix,
  linuxPipesTraining,
  pythonNotebookTraining,
  slowReport,
  sqlJoinTraining,
  prodWriteTraining,
  orphanReports,
  loginAttack,
  chatbotFallback,
  chatbotRunbook,
  redisTypesTraining,
  walkRanking,
  mongoAggregateTraining,
  memberMigration,
  duckWindowTraining,
  batchSkew,
  docDashboardTraining,
  martBackfill,
  pipelineDesignDoc,
  sparkTraining,
  sparkSqlTraining,
  terraformTraining,
  parquetTraining,
  sparkJoin,
  sparkSlowJoin,
  yarnContainerOom,
  schemaEvolution,
  cdcReplaceBatch,
  martLineageImpact,
  icebergRollback,
  dwStarTraining,
  dwGradeHistory,
  airflowTraining,
  airflowSettlement,
  ceoOpsDashboard,
  dockerTraining,
  dockerBatchImage,
  k8sTraining,
  k8sCronJob,
  k8sOom,
  spcTraining,
  spcYield,
  spcDrift,
  hdfsTraining,
  hdfsSmallFiles,
  hdfsDatanode,
  cloudTraining,
  cloudLifecycle,
  terraformHandmade,
  airflowHolidays,
  cloudPublicBucket,
  redisOom,
  kafkaTraining,
  engramOutbox,
  consumerLag,
  kafkaDisk,
  rateLimiter,
  supportAgent,
  maskedView,
  couponLock,
  paymentOnce,
  kafkaOffsetsTraining,
  cdcTraining,
  dbtTraining,
  icebergTraining,
  rebalanceStorm,
  // 시니어에서 리드로 이어지는 중간 크기 업무 (G-16)
  ...seniorBuilds,
  leadReview,
  sprintPlan,
  incidentCommand,
  doraMetrics,
  oneOnOne,
  leadHiring,
  leadPostmortem,
  leadOkr,
  leadAppraisal,
  leadOnboarding,
  techDebt,
  leadRealtime,
  ctoAdr,
  ctoSlo,
  ctoIsms,
  ctoNotice,
  ctoBuyBuild,
  ctoCloudCost,
  ctoRoadmap,
  // 블랙기업 전용 (blackTrack in data/campaign.ts)
  ...blackMissions,
  // 지옥회사만의 긴급 상황 (data/hellIncidents.ts)
  ...hellIncidentMissions,
  // 보스전: 지옥회사의 진급 과제 (data/bosses.ts)
  ...bossMissions,
  // 본사로 돌아가는 길의 면접 (G-9e, game/black.ts exitInterviewDue)
  blackExit,
  // 마도진 길로 한 업무가 며칠 뒤 돌아오는 후속 버그 (G-9f, game/fork.ts)
  ...followUps,
  ...leadBuilds,
  // 돌아온 선택: 지옥회사에서 마지막 단계를 미룬 업무 (H-8)
  ...comebackMissions,
]

// 리드 · CTO 문서 업무와 미들 뒤쪽 · 시니어 앞쪽 업무에는 기록에서 직접 확인할 것들이 더 있어요 (deeper/).
export const missions: MissionDef[] = written.map(withQuestions)

// 난이도 (difficulty.ts): labels and summaries written for both read as the one in play.
missions.forEach(graded)

export const missionById = Object.fromEntries(missions.map((m) => [m.id, m])) as Record<string, MissionDef>

export type { MissionDef } from './types'
