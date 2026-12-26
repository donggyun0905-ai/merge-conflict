import { dayAfter, dice, duck, median, perGame, stamp, table, total } from './kit'
import type { Pack } from './kit'

/**
 * 미들 뒤쪽 업무의 확인 단계 (docs/GAPS_PLAN.md G-18): once the job in hand is fixed, the same trouble is looked
 * for in the records of everything else. They come after the job's own steps (`last`).
 */
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

// ── Spark broadcast 조인 ───────────────────────────────────────────────────────────────────

const JOBS = ['plan-clicks', 'route-daily', 'push-stats', 'fare-mart', 'search-terms', 'signup-funnel', 'ad-billing']

const spark = perGame((n) => {
  const d = dice(2101 + n)
  // One job is skewed; another is only slow all over, so its total and its slowest task are the largest.
  const [skewed, slow, ...rest] = d.mix(JOBS.slice(1))
  const times: [string, number, number, number][] = []
  const ratios: [string, number, number][] = []
  for (const job of [skewed!, slow!, ...rest])
    for (const stage of [1, 2, 3]) {
      const base = job === slow ? 400 : d.int(20, 60)
      const secs = range(9).map(() => d.int(base, Math.round(base * 1.3)))
      secs[d.int(0, 8)] = job === skewed && stage === 2 ? base * d.int(8, 11) : Math.round(base * (1.4 + d.rnd()))
      secs.forEach((s, task) => times.push([job, stage, task, s]))
      ratios.push([job, stage, Math.max(...secs) / median(secs)])
    }
  const [job, stage, ratio] = ratios.sort((a, b) => b[2] - a[2])[0]!

  const joins: [string, string, string, number, number, number][] = []
  range(26).forEach((i) => {
    const how = d.rnd() < 0.7 ? 'SortMergeJoin' : 'BroadcastHashJoin'
    const small = how === 'BroadcastHashJoin' || d.rnd() < 0.5
    // Few rows can still be a large table: what counts is its size.
    const mb = small ? d.int(1, 9) : d.int(14, 900)
    const rows = small ? d.int(20_000, 90_000) : d.int(300, 60_000)
    joins.push([JOBS[i % JOBS.length]!, `dim_${pad(i + 1)}`, how, rows, mb, how === 'SortMergeJoin' ? d.int(3, 80) : 0])
  })
  const fixable = joins.filter((j) => j[2] === 'SortMergeJoin' && j[4] <= 10)
  return {
    times: table('job,stage,task,seconds', times),
    joins: table('job,small_table,join_type,small_rows,small_mb,shuffle_gb', joins),
    skew: `${job} ${stage} ${ratio.toFixed(1)}`,
    broadcast: `${fixable.length} ${total(fixable.map((j) => j[5]))}`,
  }
})

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export const sparkPack: Pack = {
  dir: '~/plan-job',
  last: true,
  files: { 'other-tasks.csv': () => spark().times, 'other-joins.csv': () => spark().joins },
  asks: [
    {
      id: 'others-skew',
      label:
        '다른 잡의 태스크 기록 (other-tasks.csv) 에서, 스테이지마다 가장 느린 태스크가 중앙값의 몇 배인지 재서 가장 심한 곳: 잡, 스테이지, 배율 (소수 한 자리)',
      file: 'skew.txt',
      form: '`잡 스테이지 배율`',
      answer: () => [spark().skew],
      run: duck(
        "SELECT job, stage, round(max(seconds) / median(seconds), 1) AS ratio FROM 'other-tasks.csv' GROUP BY job, stage ORDER BY ratio DESC LIMIT 3",
      ),
      how: '잡과 스테이지로 묶고, 가장 큰 시간 (`max`) 을 가운데 시간 (`median`) 으로 나눠요.',
      trap: '전체가 느린 잡과 쏠린 잡은 달라요. 시간이 긴 곳이 아니라 배율이 큰 곳을 찾아요. 평균은 느린 태스크에 끌려가니 중앙값으로 나눠요.',
      title: '다른 잡도 쏠렸나',
      text: '전부 느린 잡은 일이 많은 것이고, 하나만 느린 잡이 쏠림이다. 배율로 보면 둘이 갈린다.',
    },
    {
      id: 'others-broadcast',
      label:
        '다른 조인 기록 (other-joins.csv) 에서, 작은 쪽이 10MB 이하인데 아직 SortMergeJoin 인 조인이 몇 개이고, 고치면 줄어드는 셔플 (shuffle_gb) 은 모두 몇 GB 인지',
      file: 'broadcast.txt',
      form: '`개수 GB`',
      answer: () => [spark().broadcast],
      run: duck(
        "SELECT count(*) AS joins, sum(shuffle_gb) AS gb FROM 'other-joins.csv' WHERE join_type = 'SortMergeJoin' AND small_mb <= 10",
      ),
      how: '조인 방식과 작은 쪽의 크기 (MB) 로 거르고, 개수와 셔플의 합을 같이 세요.',
      trap: '줄 수 (small_rows) 가 적어도 한 줄이 크면 broadcast 하기에 커요. 크기는 small_mb 로 봐요.',
      title: '같은 방법으로 고칠 곳',
      text: '10MB 는 Spark 가 알아서 broadcast 하는 기본 한도다. 이 조인들도 한 줄로 고칠 수 있다.',
    },
  ],
}

// ── HDFS 작은 파일 ─────────────────────────────────────────────────────────────────────────

const BLOCK = 128
const blocks = (mb: number) => Math.ceil(mb / BLOCK)

const hdfs = perGame((n) => {
  const d = dice(2201 + n)
  const names = d.mix(['app_events', 'push_logs', 'gps_raw', 'search_logs', 'ad_clicks', 'payments'])
  const rows: [string, string, number, number][] = []
  names.forEach((name, k) =>
    range(7).forEach((i) => {
      // The first is all small files, the second few and very large ones, the rest in between.
      const files = k === 0 ? d.int(26, 32) : k === 1 ? d.int(2, 3) : d.int(5, 14)
      range(files).forEach((f) => {
        const mb = k === 0 ? d.int(1, 6) : k === 1 ? d.int(1500, 2600) : d.int(20, 420)
        rows.push([name, dayAfter('2026-03-01', i), f, mb])
      })
    }),
  )
  const objects = names
    .map((name) => [name, total(rows.filter((r) => r[0] === name).map((r) => 1 + blocks(r[3])))] as const)
    .sort((a, b) => b[1] - a[1])
  const small = rows.filter((r) => r[0] === names[0])
  const perDay = new Map<string, number>()
  for (const r of small) perDay.set(r[1], (perDay.get(r[1]) ?? 0) + r[3])
  return {
    files: table('folder,day,part,mb', rows),
    top: `${objects[0]![0]} ${objects[0]![1]}`,
    small: names[0]!,
    merged: `${total(small.map((r) => 1 + blocks(r[3])))} ${total([...perDay.values()].map((mb) => 1 + blocks(mb)))}`,
  }
})

export const hdfsPack: Pack = {
  dir: '~/hdfs-logs',
  last: true,
  files: { 'other-files.csv': () => hdfs().files },
  asks: [
    {
      id: 'others-objects',
      label:
        '다른 폴더의 파일 목록 (other-files.csv) 에서 NameNode 객체 (파일마다 1 + 128MB 블록 수, 남는 조각도 블록 하나) 가 가장 많은 폴더와 그 객체 수',
      file: 'objects.txt',
      form: '`폴더 객체수`',
      answer: () => [hdfs().top],
      run: duck(
        "SELECT folder, sum(1 + ceil(mb / 128)) AS objects FROM 'other-files.csv' GROUP BY folder ORDER BY objects DESC LIMIT 3",
      ),
      how: '파일마다 `mb` 를 128로 나눠 올림한 것이 블록 수예요. 거기에 1 (파일) 을 더해 폴더마다 합해요.',
      trap: '파일 수만 세면 안 돼요. 큰 파일은 블록이 여러 개라 객체도 여러 개예요. 나누어떨어지지 않으면 올림해요.',
      title: '다음은 어느 폴더',
      text: 'NameNode 메모리를 쓰는 것은 데이터의 크기가 아니라 파일과 블록의 수다.',
    },
    {
      id: 'others-merged',
      label:
        '파일의 평균 크기가 가장 작은 폴더를 오늘처럼 날짜마다 파일 하나로 합치면, 그 폴더의 객체 수가 몇 개에서 몇 개로 줄어드는지',
      file: 'merged.txt',
      form: '`전 후`',
      answer: () => [hdfs().merged],
      run: duck(
        "WITH d AS (SELECT folder, day, count(*) AS n, sum(mb) AS mb, sum(1 + ceil(mb / 128)) AS before FROM 'other-files.csv' GROUP BY folder, day) SELECT folder, sum(before) AS before, sum(1 + ceil(mb / 128)) AS after FROM d GROUP BY folder ORDER BY sum(mb) / sum(n) LIMIT 1",
      ),
      how: '먼저 폴더와 날짜로 묶어 하루치 크기를 구하고, 그 크기로 블록 수를 다시 세요. 합치기 전의 수는 앞에서 센 방법 그대로예요.',
      trap: '합친 파일도 128MB 를 넘으면 블록이 둘 이상이에요. 날짜마다 1 로만 세면 모자라요.',
      title: '합치면 얼마나 줄까',
      text: '합치기 전에 효과를 숫자로 적어 두면, 어느 폴더부터 할지 정하기 쉽다.',
    },
  ],
}

// ── 리니지 ────────────────────────────────────────────────────────────────────────────────

const lineage = perGame((n) => {
  const d = dice(2301 + n)
  const last = '2026-03-06'
  const hit = ['walk_kpi_dashboard', 'station_ops_dashboard']
  const views: [string, string, string][] = []
  for (const [k, board] of [...hit, 'line_map_report'].entries()) {
    const people = d.mix(range(30).map((i) => `u${pad(i + 1)}`)).slice(0, [d.int(6, 9), d.int(12, 17), 20][k])
    // Some people only looked before the 30 days, and most looked more than once.
    people.forEach((p, i) => {
      const old = i % 4 === 3
      range(d.int(1, 5)).forEach(() =>
        views.push([board, p, stamp(dayAfter(last, old ? -d.int(31, 60) : -d.int(0, 29)), d.int(32_400, 64_000))]),
      )
    })
  }
  const since = dayAfter(last, -29)
  const viewers = hit.map(
    (b) => `${b} ${new Set(views.filter((v) => v[0] === b && v[2].slice(0, 10) >= since).map((v) => v[1])).size}`,
  )

  // Another source with a deeper tree: two ways lead to some of the boards.
  const mid = range(5).map((i) => `fct_${pad(i + 1)}`)
  const boards = d.mix(range(9).map((i) => `board_${pad(i + 1)}`))
  const edges: [string, string][] = [
    ['src_members', 'stg_members'],
    ['src_orders', 'stg_orders'],
    ['stg_members', mid[0]!],
    ['stg_members', mid[1]!],
    ['stg_orders', mid[1]!],
    [mid[0]!, mid[2]!],
    ['stg_orders', mid[3]!],
    ['stg_orders', mid[4]!],
    [mid[0]!, boards[0]!],
    [mid[1]!, boards[0]!],
    [mid[1]!, boards[1]!],
    [mid[2]!, boards[2]!],
    [mid[2]!, boards[1]!],
    [mid[3]!, boards[3]!],
    [mid[4]!, boards[4]!],
    [mid[4]!, boards[5]!],
    ...boards.slice(6, 6 + (n % 4)).map((b): [string, string] => [mid[2]!, b]),
  ]
  const below = new Set(['src_members'])
  for (let grew = true; grew;) {
    grew = false
    for (const [from, to] of edges) if (below.has(from) && !below.has(to)) grew = !!below.add(to)
  }
  return {
    views: table('board,person,viewed_at', d.mix(views)),
    edges: table('parent,child', d.mix(edges)),
    viewers,
    below: `${[...below].filter((x) => x.startsWith('board_')).length}`,
  }
})

export const lineagePack: Pack = {
  dir: '~/analytics-dbt',
  last: true,
  files: { 'board-views.csv': () => lineage().views, 'other-edges.csv': () => lineage().edges },
  asks: [
    {
      id: 'viewers',
      label:
        'impact.md 에 적은 대시보드 둘을 최근 30일 (2026-02-05 부터) 에 본 사람이 저마다 몇 명인지 (board-views.csv, 같은 사람은 한 번)',
      file: 'viewers.txt',
      form: '한 줄에 하나씩 `대시보드 사람수`',
      answer: () => lineage().viewers,
      run: duck(
        "SELECT board, count(DISTINCT person) AS people FROM 'board-views.csv' WHERE viewed_at >= '2026-02-05' GROUP BY board ORDER BY board",
      ),
      how: '날짜로 먼저 거르고, 대시보드마다 겹치지 않는 사람 수 (`count(DISTINCT …)`) 를 세요.',
      trap: '한 사람이 여러 번 봤어요. 조회 수가 아니라 사람 수예요. 30일보다 오래된 조회도 빼요. line_map_report 는 영향이 없으니 적지 않아요.',
      title: '누구에게 알릴까',
      text: '깨지는 곳의 이름만으로는 급한지 모른다. 보는 사람의 수가 알릴 범위와 순서를 정해 준다.',
    },
    {
      id: 'downstream',
      label:
        '다음에 바뀔 원천 src_members 아래로 이어진 대시보드 (이름이 board_ 로 시작) 가 모두 몇 개인지 (other-edges.csv, 몇 단계를 거쳐도, 같은 것은 한 번)',
      file: 'downstream.txt',
      form: '숫자 하나',
      answer: () => [lineage().below],
      run: duck(
        "WITH RECURSIVE below AS (SELECT child FROM 'other-edges.csv' WHERE parent = 'src_members' UNION SELECT e.child FROM 'other-edges.csv' e JOIN below b ON e.parent = b.child) SELECT count(*) AS boards FROM below WHERE child LIKE 'board_%'",
      ),
      how: '바로 아래를 찾고, 그 아래를 또 찾는 일을 끝까지 되풀이해요. 되풀이하는 조회 (`WITH RECURSIVE`) 로 한 번에 하거나, 단계마다 손으로 따라가도 돼요.',
      trap: '바로 아래만 보면 모자라고, 두 길로 이어진 대시보드를 두 번 세면 남아요.',
      title: '다음 변경은 어디까지',
      text: '`dbt ls -s 원천+` 가 안에서 하는 일이 이것이다. UNION 은 겹치는 줄을 지워 줘서 같은 것을 한 번만 센다.',
    },
  ],
}

// ── Docker 이미지 ─────────────────────────────────────────────────────────────────────────

const docker = perGame((n) => {
  const d = dice(2401 + n)
  const bases = [
    ['b-full', 1010],
    ['b-slim', 125],
    ['b-java', 480],
  ] as const
  const rows: [string, string, number][] = []
  range(11).forEach((i) => {
    const image = `${d.one(['api', 'batch', 'report', 'push'])}-${pad(i + 1)}`
    const [base, mb] = i < 3 ? bases[i]! : d.one(bases)
    rows.push([image, base, mb])
    // Images on the same base often share the package layer as well.
    const shared = d.int(1, 2)
    rows.push([image, `p-${base.slice(2)}-${shared}`, 60 + shared * 35 + mb / 5])
    rows.push([image, `c-${pad(i + 1)}`, d.int(2, 40)])
  })
  const once = new Map(rows.map((r) => [r[1], r[2]]))
  return { layers: table('image,layer,mb', rows), size: `${total(rows.map((r) => r[2]))} ${total([...once.values()])}` }
})

export const dockerPack: Pack = {
  dir: '~/visits-batch',
  last: true,
  files: { 'registry-layers.csv': () => docker().layers },
  asks: [
    {
      id: 'registry-size',
      label:
        '레지스트리의 층 목록 (registry-layers.csv) 에서, 이미지 크기를 그냥 더한 값과 실제로 차지하는 값 (같은 층은 한 번만 저장) 이 저마다 몇 MB 인지',
      file: 'registry.txt',
      form: '`더한값 실제값`',
      answer: () => [docker().size],
      run: duck(
        "SELECT (SELECT sum(mb) FROM 'registry-layers.csv') AS added, (SELECT sum(mb) FROM (SELECT DISTINCT layer, mb FROM 'registry-layers.csv')) AS stored",
      ),
      how: '한 번은 모든 줄을 더하고, 한 번은 층 (`layer`) 이 겹치는 줄을 지운 다음 (`DISTINCT`) 더해요.',
      trap: '크기만 겹침을 지우면 우연히 크기가 같은 다른 층까지 사라져요. 층의 이름과 함께 지워요.',
      title: '레지스트리는 얼마나 차 있나',
      text: '같은 베이스를 쓰는 이미지는 베이스 층을 나눠 쓴다. 그래서 push 할 때 "Layer already exists" 가 나왔다.',
    },
  ],
}
