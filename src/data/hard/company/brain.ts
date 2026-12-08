import { rand } from '../../bank/kit'
import type { HardMission } from '../types'

/**
 * 데이터브레인 (8-11): a real-time pipeline that, when traffic spikes, looks at less of the data
 * that matters less. Its README: a replayer sends shop events to Kafka, a controller works out a
 * pass ratio every second, purchases take their own path and are never dropped, and every night
 * the day's spikes are replayed to fix the capacity model.
 */

// ── 토픽: the spike is coming ──

const KT = 'kafka-topics.sh --bootstrap-server localhost:9092'
const KC = 'kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics'
const TMP = ['hard-replay-0915', 'hard-replay-0916']

export const brainTopics: HardMission = {
  id: 'co-brain-topics',
  company: 'brain',
  title: '폭증 전에 토픽부터',
  rank: 'intern',
  stack: 'kafka',
  minMastery: 0,
  from: 'jiyoon',
  brief:
    '빨리 설명할게요! 데이터브레인 내일 재생이 평소의 열 배 속도예요. 행동 이벤트 토픽 hard-events 가 좁고, 구매는 따로 빼서 절대 거르지 않는 경로가 필요해요. 지난 재생 연습 토픽도 치워 주세요. 토픽은 hard-* 예요.',
  setup: [
    { kafka: { topic: 'hard-events', partitions: 3, records: [{ key: 'u1', value: '{"type":"view"}' }] } },
    ...TMP.map((topic) => ({ kafka: { topic, partitions: 1 } })),
  ],
  steps: [
    {
      label: 'hard-events 파티션을 12개로',
      check: [{ kafka: { topic: 'hard-events', partitions: 12 } }],
      solve: [{ sh: `${KT} --alter --topic hard-events --partitions 12` }],
    },
    {
      label: '구매 전용 토픽 hard-purchases: 파티션 6, 보관 7일 (retention.ms=604800000)',
      check: [
        { kafka: { topic: 'hard-purchases', partitions: 6 } },
        { kafka: { topic: 'hard-purchases', config: 'retention.ms', value: '604800000' } },
      ],
      solve: [
        { sh: `${KT} --create --topic hard-purchases --partitions 6 --replication-factor 3` },
        { sh: `${KC} --entity-name hard-purchases --alter --add-config retention.ms=604800000` },
      ],
    },
    {
      label: 'hard-events 는 하루만 보관 (retention.ms=86400000): 밤 재생이 끝나면 충분해요',
      check: [{ kafka: { topic: 'hard-events', config: 'retention.ms', value: '86400000' } }],
      solve: [{ sh: `${KC} --entity-name hard-events --alter --add-config retention.ms=86400000` }],
    },
    {
      label: `재생 연습 토픽 ${TMP.join(' · ')} 삭제`,
      check: TMP.map((topic) => ({ kafka: { topic, absent: true } })),
      solve: TMP.map((t) => ({ sh: `${KT} --delete --topic ${t}` })),
    },
  ],
  prize: 1_600_000,
  mastery: 7,
  badge: '토픽 설계자',
  done: '구매는 따로, 넓게, 오래. 행동 로그는 넓게, 짧게. 내일 폭증은 토픽이 먼저 받아요.',
}

// ── 샘플링: purchases must never be dropped ──

const r = rand(7707)
const TYPES = ['view', 'view', 'view', 'view', 'cart', 'purchase']
interface Ev {
  id: number
  sec: number
  type: string
  kept: number
}
const events: Ev[] = []
for (let sec = 0; sec < 6; sec++) {
  const n = sec === 2 || sec === 3 ? 14 : 6
  // The spike seconds: the controller passed about half; the bug dropped purchases too.
  for (let i = 0; i < n; i++) {
    const type = r.pick(TYPES)
    const spike = n > 6
    events.push({ id: events.length + 1, sec, type, kept: spike ? (r.int(0, 9) < 5 ? 1 : 0) : 1 })
  }
}
const dropped = events.filter((e) => e.type === 'purchase' && e.kept === 0).length
if (dropped < 1) throw new Error('데이터브레인: 버려진 구매가 없어요')
const ratio = (sec: number) => {
  const xs = events.filter((e) => e.sec === sec)
  return xs.filter((e) => e.kept).length / xs.length
}
const LOW = [0, 1, 2, 3, 4, 5].filter((s) => ratio(s) < 0.6).length
const REPORT =
  'sec,total,kept\n' +
  [0, 1, 2, 3, 4, 5]
    .map((sec) => {
      const xs = events.filter((e) => e.sec === sec)
      return `${sec},${xs.length},${xs.filter((e) => e.kept).length}`
    })
    .join('\n') +
  '\n'
const DUCK = (sql: string, out: string) => ({ sh: `duckdb -csv -c "${sql}" > ${out}` })

export const brainSampling: HardMission = {
  id: 'co-brain-sampling',
  company: 'brain',
  title: '폭증 때 구매까지 걸러졌다',
  rank: 'intern',
  stack: 'duck',
  minMastery: 0,
  from: 'jiyoon',
  brief:
    '데이터브레인 어제 재생 기록(passed.csv: id · sec · type · kept)이에요. kept 가 0 이면 제어기가 걸렀다는 뜻이에요. 구매(purchase)는 절대 거르면 안 되는데 몇 건이 걸렸대요. DuckDB 로 CSV 를 바로 읽어 확인해 주세요. 답은 answers/ 에 둬요.',
  files: {
    'passed.csv': 'id,sec,type,kept\n' + events.map((e) => `${e.id},${e.sec},${e.type},${e.kept}`).join('\n') + '\n',
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  steps: [
    {
      label: '걸러진(kept = 0) 구매 수 → answers/dropped.txt',
      check: [{ answer: String(dropped), file: 'answers/dropped.txt' }],
      solve: [DUCK("SELECT count(*) FROM 'passed.csv' WHERE type = 'purchase' AND kept = 0", 'answers/dropped.txt')],
    },
    {
      label: '초별 리포트 answers/seconds.csv: 머리줄 sec,total,kept, 초 순',
      check: [{ file: 'answers/seconds.csv', equals: REPORT }],
      solve: [
        DUCK(
          "SELECT sec, count(*) AS total, sum(kept) AS kept FROM 'passed.csv' GROUP BY sec ORDER BY sec",
          'answers/seconds.csv',
        ),
      ],
    },
    {
      label: '통과 비율(kept / total)이 0.6 아래인 초의 수 → answers/low.txt',
      check: [{ answer: String(LOW), file: 'answers/low.txt' }],
      solve: [
        DUCK(
          "SELECT count(*) FROM (SELECT sec FROM 'passed.csv' GROUP BY sec HAVING sum(kept) / count(*) < 0.6)",
          'answers/low.txt',
        ),
      ],
    },
  ],
  prize: 1_600_000,
  mastery: 7,
  badge: '샘플링 감사관',
  done: `구매 ${dropped}건이 걸러졌어요. 거르는 경로와 구매 경로를 나눠야 한다는 근거가 숫자로 나왔어요.`,
}
