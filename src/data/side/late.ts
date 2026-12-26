import { pad } from '../golden/types'
import { fileClue, lines, sqlClue } from './types'
import type { SideCase } from './types'

/** The later cases (미들 to 리드): the clues take two thoughts, and the obvious cause is never the one. */

export const lateOrders: SideCase = {
  id: 'late-orders',
  title: '사라진 아침 주문',
  from: 'haneul',
  rank: 'mid',
  intro:
    '하루 매출이 어제는 모자라고 그제는 남아요. 한 달을 다 더하면 딱 맞고요. 주문이 하루씩 옮겨 다니는 것 같은데… 며칠만 같이 쫓아가 볼래요?',
  make(r) {
    const moved = r.int(8, 14)
    const day = r.int(12, 24)
    const base = Date.UTC(2026, 8, 3)
    const at = (h: number, m: number, d = 0) =>
      new Date(base + d * 86_400_000 + h * 3_600_000 + m * 60_000).toISOString().slice(0, 16).replace('T', ' ')
    const orders = [
      ...Array.from({ length: moved }, () => r.int(0, 8)),
      ...Array.from({ length: r.int(9, 13) }, () => r.int(9, 23)),
    ].sort((a, b) => a - b)
    const host = r.pick(['batch-03', 'batch-04', 'batch-05'])
    return {
      clues: [
        sqlClue({
          title: '한 달은 맞는데 하루는 틀리다',
          say: '날마다 원본과 리포트의 차이를 적어 뒀어요. 합치면 0 인데 하루씩은 다 달라요. 언제부터일까요?',
          text: '원본 (source_cnt) 과 리포트 (report_cnt) 가 처음 달라진 날은 며칠인가요?',
          ask: '날짜 (숫자)',
          sql: 'SELECT min(day) FROM case_day_count WHERE source_cnt <> report_cnt',
          table: {
            name: 'case_day_count',
            columns: 'day integer, source_cnt integer, report_cnt integer',
            rows: Array.from({ length: 28 }, (_, i) => {
              const d = i + 1
              const n = r.int(300, 400)
              return [d, n, d < day ? n : n + (d % 2 === day % 2 ? -1 : 1) * r.int(5, 20)]
            }),
          },
          answer: day,
          found: `${day}일부터 날마다 어긋난다. 그런데 한 달을 더하면 맞는다. 사라진 게 아니라 옮겨 갔다.`,
        }),
        sqlClue({
          title: '어느 시간의 주문이',
          say: '9월 3일 하루 주문만 뽑아 왔어요. ordered_at 이 우리 시각, report_day 가 리포트가 붙인 날짜예요.',
          text: 'report_day 가 ordered_at 의 날짜와 **다른** 주문은 몇 건인가요?',
          ask: '건수',
          sql: 'SELECT count(*) FROM case_moved WHERE ordered_at::date <> report_day',
          chapter: 'sql-select',
          table: {
            name: 'case_moved',
            columns: 'id integer, ordered_at timestamp, report_day date',
            rows: orders.map((h, i) => [i + 1, at(h, r.int(0, 59)), h < 9 ? '2026-09-02' : '2026-09-03']),
          },
          answer: moved,
          found: `${moved}건이 전날로 갔다. 모두 0시부터 8시 59분 사이의 주문이다. 9시부터는 멀쩡하다.`,
        }),
        fileClue({
          title: '아홉 시간',
          say: '9시요? 아홉 시간이라… 어디서 많이 본 숫자예요. 배치 서버들의 시계 설정을 모아 왔어요.',
          text: 'TZ 가 Asia/Seoul 이 **아닌** 서버의 설정 파일은 무엇인가요? (grep -L 은 "없는 파일" 을 찾아요)',
          ask: '파일 이름',
          cmd: 'grep -L Asia/Seoul *.env',
          chapter: 'linux-cron',
          files: Object.fromEntries(
            ['batch-01', 'batch-02', 'batch-03', 'batch-04', 'batch-05'].map((h) => [
              `${h}.env`,
              lines([`HOST=${h}`, h === host ? 'TZ=Etc/UTC' : 'TZ=Asia/Seoul', 'LANG=ko_KR.UTF-8']),
            ]),
          ),
          answer: `${host}.env`,
          found: `${host} 만 UTC 로 돈다. UTC 는 우리 시각보다 9시간 늦다. 아침 8시는 거기서 아직 어제다.`,
        }),
        fileClue({
          title: '왜 그날부터',
          say: '서버를 만든 기록이에요. 이 서버가 언제부터 집계를 맡았는지 보면 끝이겠어요.',
          text: `moves.log 에서 daily_sales 작업이 ${host} 로 옮겨 온 날은 며칠인가요?`,
          ask: '날짜 (숫자)',
          cmd: `grep daily_sales moves.log | grep ${host}`,
          files: {
            'moves.log': lines([
              `${pad(day - 9)}일 daily_sales batch-01 -> batch-02`,
              `${pad(day - 4)}일 weekly_rank batch-01 -> ${host}`,
              `${pad(day)}일 daily_sales batch-02 -> ${host}`,
              `${pad(day + 1)}일 cleanup batch-02 -> batch-01`,
            ]),
          },
          answer: pad(day),
          found: `작업이 ${host} 로 옮겨 온 날과 틀리기 시작한 날이 같다.`,
        }),
      ],
      suspects: [
        { label: '새벽 주문이 저장되다가 사라진다', no: '한 달을 더하면 딱 맞아요. 하나도 사라지지 않았어요.' },
        { label: '옮겨 간 서버의 시간대가 달라 날짜가 밀린다' },
        { label: '손님 휴대폰의 시계가 틀렸다', no: '휴대폰마다 다르면 이렇게 9시에서 딱 잘리지 않아요.' },
        {
          label: '집계 쿼리가 한 시간 일찍 돈다',
          no: '일찍 돈 거라면 밤늦은 주문이 빠져요. 옮겨 간 건 아침 주문이에요.',
        },
      ],
    }
  },
  truth:
    '집계가 UTC 로 맞춰진 서버로 옮겨 가면서, 시간대를 적지 않은 "오늘" 의 뜻이 바뀌었어요. 자정부터 아침 9시 전 주문이 모두 어제로 갔어요. 쿼리는 한 글자도 안 바뀌었고요. 시간대를 쿼리에 적고, 어긋난 날들을 다시 집계했어요.',
  habit:
    '시각은 UTC (timestamptz) 로 저장하고, 하루를 자를 때는 시간대를 쿼리에 적는다. 서버의 시계 설정에 기대지 않는다.',
}

export const cloudBill: SideCase = {
  id: 'cloud-bill',
  title: '조용히 세 배가 된 클라우드 요금',
  from: 'taesik',
  rank: 'senior',
  intro: '클라우드 요금. 석 달 만에 세 배. 손님은 그대로. 급하진 않아요. 청구서는 매달 와요. 같이 봐요.',
  make(r) {
    const services = ['compute', 'storage', 'network', 'query']
    const board = r.pick(['sales-live', 'ops-wall', 'store-map'])
    const tb = r.int(3, 7)
    const every = r.pick([1, 2, 5])
    const owner = r.pick(['lobby-tv', 'hall-tv', 'cafe-tv'])
    return {
      clues: [
        sqlClue({
          title: '무엇이 늘었나',
          say: '6월이랑 9월 요금, 서비스별로. 큰 것 말고 늘어난 것부터.',
          text: '6월 (jun) 보다 9월 (sep) 에 가장 많이 **늘어난** 서비스는 무엇인가요?',
          ask: '서비스 이름',
          sql: 'SELECT service FROM case_bill GROUP BY service ORDER BY sum(sep - jun) DESC LIMIT 1',
          chapter: 'cto-finops',
          table: {
            name: 'case_bill',
            columns: 'service text, team text, jun integer, sep integer',
            rows: services.flatMap((s) =>
              ['app', 'data'].map((t) => {
                const jun = s === 'compute' ? r.int(400, 500) : r.int(20, 60)
                return [s, t, jun, jun + (s === 'query' ? r.int(400, 600) : r.int(0, 15))]
              }),
            ),
          },
          answer: 'query',
          found: '제일 비싼 건 compute 지만, 늘어난 건 query (읽은 만큼 내는 조회 요금) 다.',
        }),
        fileClue({
          title: '누가 그렇게 읽나',
          say: '조회 기록. 이름, 읽은 GB. 횟수 말고 합계로.',
          text: 'query.log 는 "이름 읽은GB" 예요. 읽은 양의 **합** 이 가장 큰 이름은 무엇인가요?',
          ask: '이름',
          cmd: "awk '{s[$1]+=$2} END {for (k in s) print k, s[k]}' query.log | sort -k2 -rn | head -1",
          files: {
            'query.log': lines(
              r.shuffle([
                ...Array.from({ length: 6 }, () => `${board} ${r.int(700, 900)}`),
                ...Array.from({ length: 14 }, () => `member-app ${r.int(1, 9)}`),
                ...Array.from({ length: 3 }, () => `monthly-report ${r.int(200, 400)}`),
              ]),
            ),
          },
          answer: board,
          found: `조회를 가장 자주 하는 건 앱이지만, 가장 많이 읽는 건 대시보드 ${board} 다.`,
        }),
        fileClue({
          title: '왜 그렇게 많이 읽나',
          say: '그 대시보드 쿼리의 계획서. 나눠 둔 표예요. 날짜별로. 몇 칸을 여는지 봐요.',
          text: 'plan.txt 에서 읽은 파티션 수 (partitions=읽은 수/전체) 의 **읽은 수** 는 몇인가요?',
          ask: '숫자',
          cmd: 'grep partitions plan.txt',
          chapter: 'partitioning',
          files: {
            'plan.txt': lines([
              `-- ${board}: 오늘 매출`,
              "Filter: to_char(sold_at, 'YYYY-MM-DD') = today",
              '  -> Scan sales (partition key: sold_at)',
              `     partitions=${tb * 365}/${tb * 365}  read=${tb}.2 TB`,
            ]),
          },
          answer: tb * 365,
          found: `오늘 하루를 보려고 ${tb}년 치 ${tb * 365}칸을 다 연다. 칸 이름 (sold_at) 을 함수로 감싸서 고르지 못한다.`,
        }),
        fileClue({
          title: '아무도 안 보는 화면',
          say: '한 번에 그만큼. 그럼 하루에 몇 번일까요. 대시보드 접속 기록이에요. 새벽 것만 남겼어요.',
          text: `새벽에 ${board} 를 가장 자주 새로 고친 기기는 무엇인가요? (둘째 칸이 기기)`,
          ask: '기기 이름',
          cmd: `grep ${board} refresh.log | cut -d' ' -f2 | sort | uniq -c | sort -rn | head -1`,
          files: {
            'refresh.log': lines([
              ...Array.from({ length: 12 }, (_, i) => `02:${pad(i * every)} ${owner} ${board}`),
              `02:11 taesik-pc ${board}`,
              ...Array.from({ length: 15 }, (_, i) => `02:${pad(i * 3)} monitor-pc error-rate`),
            ]),
          },
          answer: owner,
          found: `${owner} 가 밤새 ${every}분마다 새로 고친다. 불 꺼진 사무실에서 아무도 안 보는 화면이다.`,
        }),
      ],
      suspects: [
        { label: '손님이 늘어 서버가 많이 돈다', no: 'compute 요금은 거의 그대로예요. 손님 수도 그대로였어요.' },
        { label: '백업이 쌓여 저장 요금이 늘었다', no: 'storage 는 거의 늘지 않았어요.' },
        { label: '안 보는 화면이 표 전체를 계속 읽는다' },
        { label: '월간 보고서 쿼리가 너무 무겁다', no: '한 번은 무겁지만 한 달에 몇 번뿐이에요. 합계로는 작아요.' },
      ],
    }
  },
  truth:
    '벽걸이 화면의 대시보드가 몇 분마다 몇 년 치를 통째로 읽었어요. 날짜 칸을 함수로 감싸 파티션을 못 골랐고, 밤에도 켜져 있었고요. 조건을 sold_at >= 오늘 로 바꾸고 결과를 10분 담아 두고, 밤에는 화면을 껐어요. 요금은 석 달 전으로 돌아왔어요.',
  habit: '요금은 큰 것이 아니라 늘어난 것부터 본다. 비용 = 한 번에 읽는 양 × 횟수. 파티션 칸은 함수로 감싸지 않는다.',
}

export const hotKey: SideCase = {
  id: 'hot-key',
  title: '한 줄만 밀리는 계산대',
  from: 'jiyoon',
  rank: 'senior',
  intro:
    '점심마다 알림이 10분씩 늦게 와요!! 컨슈머를 두 배로 늘렸는데 똑같아요. 이거 너무 궁금하지 않아요? 하루에 하나씩 파 봐요!',
  make(r) {
    const part = r.int(0, 5)
    const key = r.pick(['gangnam', 'jamsil', 'hongdae'])
    const share = r.int(18, 24)
    const total = 30
    return {
      clues: [
        sqlClue({
          title: '줄마다 밀린 만큼',
          say: '파티션마다 밀린 개수 (lag) 예요. 골고루 밀렸을까요?',
          text: 'lag (끝 번호 end_offset - 읽은 번호 read_offset) 이 가장 큰 파티션은 몇 번인가요?',
          ask: '파티션 번호',
          sql: 'SELECT part FROM case_lag ORDER BY end_offset - read_offset DESC LIMIT 1',
          chapter: 'event-consumer-lag',
          table: {
            name: 'case_lag',
            columns: 'part integer, end_offset integer, read_offset integer',
            rows: Array.from({ length: 6 }, (_, p) => {
              const end = r.int(80_000, 99_000)
              return [p, end, end - (p === part ? r.int(20_000, 40_000) : r.int(0, 30))]
            }),
          },
          answer: part,
          found: `${part}번 파티션만 밀렸다. 나머지 다섯은 거의 0 이다. 컨슈머가 모자란 게 아니다.`,
        }),
        fileClue({
          title: '그 줄에 선 사람들',
          say: `${part}번만요?! 그 파티션에서 30개만 꺼내 봤어요. "키 내용" 이에요.`,
          text: 'messages.txt 에서 가장 자주 나오는 키 (첫 칸) 는 무엇인가요?',
          ask: '키',
          cmd: "cut -d' ' -f1 messages.txt | sort | uniq -c | sort -rn | head -1",
          chapter: 'batch-skew',
          files: {
            'messages.txt': lines(
              r
                .shuffle([
                  ...Array.from({ length: share }, () => key),
                  ...Array.from({ length: total - share }, (_, i) => ['mapo', 'sadang', 'guro'][i % 3]!),
                ])
                .map((k) => `${k} order-${r.int(100, 999)}`),
            ),
          },
          answer: key,
          found: `${total}개 중 ${share}개가 ${key} 다. 같은 키는 늘 같은 파티션으로 간다.`,
        }),
        fileClue({
          title: '컨슈머를 늘린 날',
          say: '그런데 컨슈머를 12개로 늘렸는데 왜 그대로였을까요? 그룹 상태를 떠 왔어요!',
          text: 'group.txt 에서 맡은 파티션이 없는 (none) 컨슈머는 몇 개인가요?',
          ask: '개수',
          cmd: 'grep -c none group.txt',
          chapter: 'consumer-rebalance',
          files: {
            'group.txt': lines(
              Array.from({ length: 12 }, (_, i) => `consumer-${pad(i + 1)} ${i < 6 ? `partition-${i}` : 'none'}`),
            ),
          },
          answer: 6,
          found: '파티션이 6개라 컨슈머도 6개까지만 일한다. 늘린 6개는 빈손으로 서 있었다.',
        }),
        fileClue({
          title: '키를 정한 줄',
          say: '이제 키만 보면 돼요. 이벤트를 보내는 코드예요. 키를 무엇으로 정했을까요?',
          text: 'producer.py 에서 key= 가 있는 줄은 몇 번째 줄인가요?',
          ask: '줄 번호',
          cmd: "grep -n 'key=' producer.py",
          chapter: 'streaming-design',
          files: {
            'producer.py': lines([
              'def send_order(order):',
              '    # 순서는 주문 하나 안에서만 지키면 된다',
              '    producer.send(',
              "        'orders',",
              '        value=to_json(order),',
              "        key=order['store'],",
              '    )',
            ]),
          },
          answer: 6,
          found: '키가 주문 번호가 아니라 가게 이름이다. 큰 가게 하나의 주문이 모두 한 줄에 선다.',
        }),
      ],
      suspects: [
        { label: '컨슈머가 모자란다', no: '12개 중 6개는 할 일이 없어 놀고 있었어요.' },
        { label: '브로커 서버가 느리다', no: '느렸다면 다른 파티션도 밀렸을 거예요. 하나만 밀렸어요.' },
        { label: '점심에는 어쩔 수 없이 다 밀린다', no: '다섯 파티션은 점심에도 거의 0 이었어요.' },
        { label: '한 가게의 주문이 한 파티션에 몰린다' },
      ],
    }
  },
  truth:
    '키를 가게 이름으로 정해서, 점심에 붐비는 가게 하나의 주문이 모두 한 파티션에 줄을 섰어요. 한 파티션은 컨슈머 하나만 읽으니 컨슈머를 늘려도 소용없었고요. 순서가 필요한 단위는 주문 하나뿐이라 키를 주문 번호로 바꿨고, 여섯 줄이 고르게 줄었어요.',
  habit: '밀리면 전체 lag 이 아니라 파티션마다 본다. 키는 "순서를 지켜야 하는 가장 작은 단위" 로 정한다.',
}

export const softDrift: SideCase = {
  id: 'soft-drift',
  title: '점점 틀리는 도착 예측',
  from: 'yuna',
  rank: 'senior',
  intro:
    '도착 예측이 지난달부터 조금씩 틀려요. 모델 파일은 그대로고 에러도 없습니다. 기록을 모아 뒀어요. 하루에 하나씩 확인해요.',
  make(r) {
    const week = r.int(5, 8)
    const feature = 'wait_time'
    const minutes = Array.from({ length: 12 }, () => r.int(2, 12))
    const version = `3.${r.int(2, 9)}`
    return {
      clues: [
        sqlClue({
          title: '틀리기 시작한 주',
          say: '주마다 평균 오차예요. 바로 앞 주보다 갑자기 커진 주를 찾아요.',
          text: '바로 앞 주보다 오차 (err) 가 3 넘게 커진 첫 주는 몇 주인가요? (lag 를 쓰면 앞 줄을 볼 수 있어요)',
          ask: '주 (숫자)',
          sql: 'SELECT week FROM (SELECT week, err - lag(err) OVER (ORDER BY week) d FROM case_error) x WHERE d > 3 ORDER BY week LIMIT 1',
          chapter: 'data-quality',
          table: {
            name: 'case_error',
            columns: 'week integer, err integer',
            rows: Array.from({ length: 10 }, (_, i) => [i + 1, i + 1 < week ? r.int(2, 3) : 8 + (i + 1 - week)]),
          },
          answer: week,
          found: `${week}주에 뚝 나빠졌고 그 뒤로 조금씩 더 나빠진다. 서서히가 아니라 한 번에 시작됐다.`,
        }),
        sqlClue({
          title: '무엇이 달라졌나',
          say: '모델에 들어가는 값들의 평균입니다. 모델이 배울 때 (train) 와 지금 (live) 을 나란히 뒀어요.',
          text: '지금 평균 (live) 이 배울 때 평균 (train) 의 **10배가 넘는** 입력은 무엇인가요?',
          ask: '입력 이름',
          sql: 'SELECT feature FROM case_inputs WHERE live > train * 10',
          chapter: 'data-quality',
          table: {
            name: 'case_inputs',
            columns: 'feature text, train numeric, live numeric',
            rows: [
              ['distance_km', 4.2, 4.4],
              ['hour', 13.1, 13.0],
              [feature, 6, 360 + r.int(-20, 20)],
              ['rain', 0.2, 0.6],
              ['stops', 11, 12],
            ],
          },
          answer: feature,
          found: `${feature} 만 60배쯤 커졌다. 비가 늘어난 것 (rain) 은 세 배라 이만큼은 아니다.`,
        }),
        fileClue({
          title: '60배라는 숫자',
          say: '60배요. 우연으로 나오는 숫자가 아닙니다. 새 기기와 옛 기기가 보낸 값을 섞어서 가져왔어요.',
          text: 'live.csv (버전,기다린시간) 에서 기다린 시간이 60 이상인 줄의 버전은 무엇인가요? 모두 같아요.',
          ask: '버전',
          cmd: "awk -F, '$2>=60 {print $1}' live.csv | sort -u",
          files: {
            'live.csv': lines(
              minutes.map((m, i) => (i % 3 === 0 ? `3.1,${m}` : `${version === '3.1' ? '3.2' : version},${m * 60}`)),
            ),
          },
          answer: version,
          found: `옛 기기는 분으로, 새 버전 ${version} 은 초로 보낸다. 바꾼 기기가 늘수록 오차도 커진다.`,
        }),
        fileClue({
          title: '왜 아무도 몰랐나',
          say: '값이 이렇게 튀면 어딘가에서 걸렸어야 해요. 품질 검사 목록이에요.',
          text: 'checks.yml 에서 범위 검사 (range) 가 **없는** 입력은 몇 개인가요? (range: none 으로 적혀 있어요)',
          ask: '개수',
          cmd: "grep -c 'range: none' checks.yml",
          chapter: 'data-quality',
          files: {
            'checks.yml': lines([
              'distance_km:',
              '  not_null: true',
              '  range: 0..80',
              'hour:',
              '  not_null: true',
              '  range: 0..23',
              'wait_time:',
              '  not_null: true',
              '  range: none',
              'rain:',
              '  not_null: true',
              '  range: 0..1',
            ]),
          },
          answer: 1,
          found: '비었는지만 보고, 말이 되는 값인지는 안 봤다. wait_time 만 범위 검사가 없었다.',
        }),
      ],
      suspects: [
        { label: '모델이 낡아서 요즘 길을 모른다', no: '낡은 거라면 서서히 나빠져요. 한 주 만에 뚝 떨어졌어요.' },
        { label: '새 기기가 단위를 바꿔 보낸다' },
        { label: '비가 많이 와서 길이 막혔다', no: '비는 늘었지만, 60배로 뛴 입력은 따로 있었어요.' },
        { label: '누가 모델 파일을 바꿨다', no: '모델 파일은 그대로였어요. 들어가는 값이 바뀌었어요.' },
      ],
    }
  },
  truth:
    '새 버전의 기기가 기다린 시간을 분이 아니라 초로 보냈어요. 모델은 6분을 360분으로 읽고 엉뚱한 답을 냈고요. 값이 비어 있지 않으니 검사도 통과했어요. 칸 이름을 wait_seconds 로 나누고, 범위 검사를 넣고, 어긋난 주를 다시 계산했어요.',
  habit:
    '칸 이름에 단위를 적는다 (wait_seconds). 품질 검사는 빈 값만이 아니라 범위도 본다. 모델이 나빠지면 모델보다 입력을 먼저 본다.',
}

export const oldToken: SideCase = {
  id: 'old-token',
  title: '퇴사한 사람이 매일 접속해요',
  from: 'bora',
  rank: 'lead',
  intro:
    '석 달 전 퇴사한 분의 계정이 매일 새벽 고객 표를 읽습니다. 본인께는 아직 연락하지 않았어요. 먼저 기록으로 확인해 봅시다.',
  make(r) {
    const days = r.int(80, 100)
    const hour = r.int(2, 5)
    const ip = `10.4.${r.int(1, 9)}.${r.int(11, 99)}`
    const job = r.pick(['send-birthday', 'sync-grade', 'make-coupon'])
    const calls = r.int(9, 13)
    return {
      clues: [
        sqlClue({
          title: '퇴사하고도 켜진 계정',
          say: '계정과 퇴사 기록을 합쳐 뒀어요. 한 명뿐인지부터 확인합시다.',
          text: '퇴사했는데 (left_on 이 있음) 퇴사일 **뒤에** 접속한 (last_seen) 계정은 몇 개인가요?',
          ask: '개수',
          sql: 'SELECT count(*) FROM case_accounts WHERE last_seen > left_on',
          chapter: 'security-login',
          table: {
            name: 'case_accounts',
            columns: 'account text, left_on date, last_seen date',
            rows: [
              ['mina', null, '2026-09-20'],
              ['dohyun', '2026-06-12', '2026-09-20'],
              ['jisoo', '2026-07-31', '2026-07-31'],
              ['hana', null, '2026-09-19'],
              ['sejin', '2026-03-02', '2026-02-28'],
            ],
          },
          answer: 1,
          found: '퇴사한 뒤에 접속한 계정은 dohyun 하나다. 계정 끄기가 통째로 안 된 게 아니다.',
        }),
        fileClue({
          title: '사람인가 기계인가',
          say: `${days}일 동안의 접속 시각을 뽑았어요. 사람이라면 시각이 들쭉날쭉할 텐데요.`,
          text: 'login.log (날짜 시:분:초 주소) 에서 서로 **다른** 접속 시각 (둘째 칸) 은 몇 가지인가요?',
          ask: '가지',
          cmd: "awk '{print $2}' login.log | sort -u | wc -l",
          files: {
            'login.log': lines(Array.from({ length: 24 }, (_, i) => `09-${pad(i + 1)} 0${hour}:00:0${i % 2} ${ip}`)),
          },
          answer: 2,
          found: `날마다 ${hour}시 정각 0초 아니면 1초다. 사람은 이렇게 못 한다. 정해진 작업이다.`,
        }),
        fileClue({
          title: '그 주소의 주인',
          say: `주소는 언제나 ${ip} 였어요. 회사 안쪽입니다. 서버들의 작업 목록을 받아 왔어요.`,
          text: `jobs.txt 에서 서버 ${ip} 에서 매일 0${hour}:00 에 도는 작업의 이름은 무엇인가요?`,
          ask: '작업 이름',
          cmd: `grep '${ip} 0${hour}:00' jobs.txt`,
          chapter: 'linux-cron',
          files: {
            'jobs.txt': lines([
              `${ip} 0${hour}:30 rotate-logs`,
              `${ip} 0${hour}:00 ${job}`,
              `10.4.0.7 0${hour}:00 backup-db`,
              `${ip} 11:00 health-check`,
            ]),
          },
          answer: job,
          found: `접속한 것은 사람이 아니라 우리 서버의 ${job} 작업이다.`,
        }),
        fileClue({
          title: '남겨진 열쇠',
          say: '이제 하나 남았어요. 우리 작업이 왜 그분의 이름으로 들어갈까요? 작업의 설정과 토큰 목록이에요.',
          text: 'tokens.csv (토큰,주인,종류,이달호출) 에서 주인이 dohyun 인 토큰의 종류 (셋째 칸) 는?',
          ask: '종류',
          cmd: 'grep dohyun tokens.csv',
          chapter: 'security-login',
          files: {
            'tokens.csv': lines([
              'tk-1,svc-backup,service,24',
              `tk-2,dohyun,personal,${calls * 100}`,
              'tk-3,mina,personal,3',
              'tk-4,svc-report,service,31',
            ]),
          },
          answer: 'personal',
          found: `${job} 는 회사용 (service) 이 아니라 dohyun 의 개인 (personal) 토큰으로 돈다. 아무도 몰랐다.`,
        }),
      ],
      suspects: [
        { label: '퇴사자가 밖에서 몰래 들어온다', no: '주소가 회사 안쪽 서버였고, 날마다 정각이었어요.' },
        { label: '해커가 옛 비밀번호를 알아냈다', no: '들어온 것은 비밀번호가 아니라 우리 작업에 적힌 토큰이에요.' },
        { label: '우리 작업이 퇴사자의 개인 토큰으로 돈다' },
        { label: '퇴사 처리가 전부 안 되고 있다', no: '다른 퇴사자의 계정은 제때 꺼져 있었어요.' },
      ],
    }
  },
  truth:
    '그분이 다닐 때 만든 작업에 자기 개인 토큰을 넣어 뒀고, 퇴사할 때 비밀번호는 껐지만 토큰은 남아 있었어요. 나쁜 뜻은 어디에도 없었어요. 작업에는 서비스 계정을 새로 주고 필요한 권한만 넣은 다음, 옛 토큰을 껐어요. 먼저 껐다면 작업이 조용히 멈췄을 거예요.',
  habit:
    '자동으로 도는 것에는 사람 이름의 열쇠를 쓰지 않는다. 퇴사 점검표에 "이 사람 토큰으로 도는 작업" 을 넣고, 바꾼 다음에 끈다.',
}

export const winningTest: SideCase = {
  id: 'winning-test',
  title: '이겼는데 매출이 줄어든 실험',
  from: 'eunbi',
  rank: 'lead',
  intro:
    '새 화면이 실험에서 이겼다고 해서 모두에게 켰는데, 매출은 오히려 줄었어요. 보고서를 믿은 분들께 뭐라고 말씀드려야 할지… 며칠만 같이 봐 주시겠어요?',
  make(r) {
    const a = r.int(48, 52) * 100
    const lost = r.int(9, 14) * 100
    const slowMs = r.int(60, 85) * 100
    const line = 5
    return {
      clues: [
        sqlClue({
          title: '반반이 아니다',
          say: '실험은 반반으로 나눴다고 들었어요. 두 쪽에 몇 명씩 기록됐는지부터요.',
          text: '옛 화면 (A) 과 새 화면 (B) 에 기록된 사람 수의 차이는 몇 명인가요?',
          ask: '명',
          sql: "SELECT sum(people) FILTER (WHERE side = 'A') - sum(people) FILTER (WHERE side = 'B') FROM case_sides",
          chapter: 'sql-group',
          table: {
            name: 'case_sides',
            columns: 'side text, device text, people integer',
            rows: [
              ['A', 'new', a],
              ['A', 'old', 2_000],
              ['B', 'new', a],
              ['B', 'old', 2_000 - lost],
            ],
          },
          answer: lost,
          found: `똑같이 나눴는데 B 가 ${lost}명 적다. 동전을 만 번쯤 던져 이만큼 기울 수는 없다. 누군가 사라졌다.`,
        }),
        fileClue({
          title: '사라진 사람들',
          say: '사라진 분들이 어떤 분들인지 알 수 있을까요? 나눈 명단과 기록된 명단을 견줘서 없는 분만 뽑았어요.',
          text: 'missing.csv (번호,기기,화면) 에서 가장 많이 나오는 기기 (둘째 칸) 는 무엇인가요?',
          ask: '기기',
          cmd: 'cut -d, -f2 missing.csv | sort | uniq -c | sort -rn | head -1',
          files: {
            'missing.csv': lines(
              Array.from({ length: 22 }, (_, i) => `${1000 + i * 7},${i % 9 === 4 ? 'new' : 'old'},B`),
            ),
          },
          answer: 'old',
          found: '사라진 사람은 거의 다 오래된 기기를 쓴다. 새 기기 쪽은 A 와 B 가 같다.',
        }),
        fileClue({
          title: '화면이 뜨는 데 걸린 시간',
          say: '오래된 기기에서 새 화면이 어땠는지 잰 값이 있었어요.',
          text: 'load.csv (화면,기기,ms) 에서 새 화면 (B) 이 오래된 기기 (old) 에서 뜨는 데 걸린 시간은 몇 ms 인가요?',
          ask: 'ms (숫자)',
          cmd: 'grep B,old load.csv',
          chapter: 'incident-metrics',
          files: { 'load.csv': lines(['A,new,900', 'A,old,1800', 'B,new,1100', `B,old,${slowMs}`]) },
          answer: slowMs,
          found: `새 화면은 오래된 기기에서 ${(slowMs / 1000).toFixed(1)}초가 걸린다. 기다리다 나갈 만하다.`,
        }),
        fileClue({
          title: '언제 세었나',
          say: '그래도 나간 분도 실험에 든 분이잖아요. 왜 보고서에는 없을까요? 세는 코드를 받아 왔어요.',
          text: "experiment.js 에서 사람을 세는 track('seen') 은 몇 번째 줄에 있나요?",
          ask: '줄 번호',
          cmd: 'grep -n "track(\'seen\')" experiment.js',
          chapter: 'data-quality',
          files: {
            'experiment.js': lines([
              'async function start(user) {',
              '  const side = pick(user.id)',
              '  // 화면을 다 그린 다음에',
              '  await draw(side)',
              "  track('seen')",
              '}',
            ]),
          },
          answer: line,
          found: '화면을 다 그린 뒤 (await draw) 에야 센다. 기다리다 나간 사람은 없던 사람이 된다.',
        }),
      ],
      suspects: [
        {
          label: '실험 기간이 너무 짧아 우연히 이겼다',
          no: '우연이라면 두 쪽의 사람 수는 비슷했어야 해요. 한쪽만 비었어요.',
        },
        { label: '새 화면이 예뻐서 구경만 했다', no: '구경한 사람도 세어져요. 문제는 아예 안 세어진 사람들이에요.' },
        { label: '누가 보고서 숫자를 고쳤다', no: '숫자는 코드가 센 그대로예요. 세는 때가 잘못됐어요.' },
        { label: '못 기다리고 나간 사람이 계산에서 빠졌다' },
      ],
    }
  },
  truth:
    '새 화면이 오래된 기기에서 너무 느려 많은 분이 나갔는데, 화면이 다 뜬 뒤에만 세어서 그분들이 통째로 빠졌어요. 끝까지 기다린 분만 남으니 새 화면이 더 좋아 보였던 거예요. 나눈 순간에 세도록 고쳐 다시 재니 새 화면이 졌고, 가볍게 만든 뒤 다시 실험하기로 했어요.',
  habit:
    '실험 결과를 보기 전에 두 쪽의 사람 수부터 견준다 (반반이 아니면 결과를 믿지 않는다). 사람은 나눈 순간에 센다.',
}
