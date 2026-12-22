import type { StackId } from './stacks'

/**
 * Which wiki chapter teaches a daily problem. The newer problems say so themselves (`chapter`); for
 * the rest the title and the hint decide, the first line that fits. Used to point at the weak spots
 * (game/weak.ts) and to find problems of the same kind.
 */
type Rules = [words: RegExp, chapter: string][]

const rules: Partial<Record<StackId, Rules>> = {
  linux: [
    [/^(백업|임시 파일|로그를 archive|CSV 를|설정 백업|파일 이름|로그 폴더|공지|TODO|오래된 배포)/, 'term-files'],
    [/^(앞 다섯|마지막 세|둘째 줄)/, 'term-files'],
    [/sed -i|sed 의|diff /, 'term-files'],
    [/./, 'linux-logs'],
  ],
  git: [
    [/충돌|합치기/, 'collab-merge'],
    [/골라/, 'collab-cherry-pick'],
    [/revert/, 'collab-revert'],
    [/비밀 파일/, 'collab-secret'],
    [/메시지/, 'collab-message'],
    [/restore|stash|reset/, 'collab-restore'],
    [/브랜치에 커밋|기능 브랜치/, 'git-bugfix'],
    [/./, 'git-commands'],
  ],
  sql: [
    [/OVER|윈도|row_number|lag\(|PRECEDING|순번을 빼면/i, 'sql-window'],
    [/WITH/, 'sql-cte'],
    [/인덱스|EXPLAIN/, 'sql-index'],
    [/UNIQUE|ALTER TABLE/, 'erd-basics'],
    [/UPDATE|DELETE|INSERT|먼저 지우고|manager_id 를 바꾸고/, 'sql-change'],
    [/JOIN|EXISTS|NOT IN/, 'sql-join'],
    [/GROUP BY|HAVING|FILTER|DISTINCT|sum\(|avg\(|count\(/, 'sql-group'],
    [/./, 'sql-select'],
  ],
  python: [
    [/가장 흔한|중복|묶기|없는 키/, 'algo-hash'],
    [/lower|strip|쉼표|두 자리/, 'python-text'],
    [/None|빈 |return 0/, 'python-fallback'],
    [/정렬|중앙값/, 'algo-heap'],
    [/./, 'python-traceback'],
  ],
  redis: [
    [/ZINCRBY|ZREVRANGE|ZADD/, 'redis-zset'],
    [/NX/, 'redis-lock'],
    [/./, 'redis-cache'],
  ],
  mongo: [
    [/인덱스|createIndex|countDocuments|distinct|\$group|lookup/, 'mongo-index'],
    [/./, 'mongo-migration'],
  ],
  kafka: [
    [/보관|retention|compact/, 'kafka-retention'],
    [/그룹|--group|shift-by|reset-offsets/, 'event-consumer-lag'],
    [/쏠림/, 'batch-skew'],
    [/./, 'consumer-rebalance'],
  ],
  duck: [
    [/^Spark: (작은|다시)/, 'partitioning'],
    [/^Spark: (소금|평균)/, 'batch-skew'],
    [/^Spark/, 'spark-jobs'],
    [/^Airflow: 다시 돌려도/, 'backfill'],
    [/^Airflow/, 'airflow-dags'],
    [/CSV|parquet|\.csv/i, 'columnar-storage'],
    [/./, 'data-quality'],
  ],
}

export function chapterFor(stack: StackId, title: string, hint: string, own?: string): string | undefined {
  return own ?? rules[stack]?.find(([words]) => words.test(`${title}\n${hint}`))?.[1]
}
