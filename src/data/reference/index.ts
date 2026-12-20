import { gitEntries } from './git'
import { linuxEntries } from './linux'
import { pythonEntries } from './python'
import { sqlEntries } from './sql'
import { redisEntries } from './redis'
import { mongoEntries } from './mongo'
import { kafkaEntries } from './kafka'
import { duckEntries } from './duck'
import { pipelineEntries } from './pipeline'
import { docsEntries } from './docs'
import { infraEntries } from './infra'
import type { RefBook, RefBookId, RefEntry } from './types'

export type { RefBook, RefBookId, RefEntry, RefExample, RefStep } from './types'

export const refBooks: RefBook[] = [
  {
    id: 'linux',
    title: 'Linux 셸',
    subtitle: '서버에서 매일 쓰는 명령',
    color: '#121417',
    ink: '#8fcdf0',
    entries: linuxEntries,
  },
  {
    id: 'git',
    title: 'Git',
    subtitle: '혼자 · 함께 코드 기록하기',
    color: '#2f8fd0',
    ink: '#ffffff',
    entries: gitEntries,
  },
  {
    id: 'sql',
    title: 'SQL',
    subtitle: 'PostgreSQL 로 데이터 다루기',
    color: '#8fcdf0',
    ink: '#121417',
    entries: sqlEntries,
  },
  {
    id: 'python',
    title: 'Python',
    subtitle: '문법 · 내장 함수 · 표준 모듈',
    color: '#ffffff',
    ink: '#121417',
    entries: pythonEntries,
  },
  {
    id: 'redis',
    title: 'Redis',
    subtitle: '캐시 · 랭킹 · 락 (redis-cli)',
    color: '#121417',
    ink: '#ffffff',
    entries: redisEntries,
  },
  {
    id: 'mongo',
    title: 'MongoDB',
    subtitle: '문서 DB 다루기 (mongosh)',
    color: '#8fcdf0',
    ink: '#ffffff',
    entries: mongoEntries,
  },
  {
    id: 'kafka',
    title: 'Kafka',
    subtitle: '토픽 · 컨슈머 그룹 · 설정 (kafka-*.sh)',
    color: '#2f8fd0',
    ink: '#121417',
    entries: kafkaEntries,
  },
  {
    id: 'duck',
    title: '분석 SQL',
    subtitle: '파일째 SQL 로 분석하기 (DuckDB)',
    color: '#ffffff',
    ink: '#2f8fd0',
    entries: duckEntries,
  },
  {
    id: 'pipeline',
    title: '데이터 파이프라인',
    subtitle: '레이크 · 적재 · 품질 · 다시 돌리기',
    color: '#121417',
    ink: '#8fcdf0',
    entries: pipelineEntries,
  },
  {
    id: 'docs',
    title: '회사 문서',
    subtitle: '템플릿 검토 · 그림 · 대시보드',
    color: '#8fcdf0',
    ink: '#121417',
    entries: docsEntries,
  },
  {
    id: 'infra',
    title: '클러스터 · 배포',
    subtitle: 'HDFS · YARN · Spark · Docker · k8s · S3 · dbt · Airflow · CI · 로그',
    color: '#2f8fd0',
    ink: '#ffffff',
    entries: infraEntries,
  },
]

export const refBookById = Object.fromEntries(refBooks.map((b) => [b.id, b])) as Record<RefBookId, RefBook>

/** Every entry with the book it is in. */
export const refEntries: (RefEntry & { book: RefBookId })[] = refBooks.flatMap((b) =>
  b.entries.map((e) => ({ ...e, book: b.id })),
)
export const refEntryById = Object.fromEntries(refEntries.map((e) => [e.id, e]))
