import { pad } from '../golden/types'
import { fileClue, lines, sqlClue } from './types'
import type { SideCase } from './types'

/** Cases about numbers and data: 집계가 틀어짐, 매출이 둘, 빈 칸. */

export const threeAm: SideCase = {
  id: 'three-am',
  title: '새벽 3시에 틀어지는 숫자',
  from: 'haneul',
  rank: 'junior',
  intro:
    '매출 리포트가 실제보다 조금씩 커요. 어떤 날은 딱 맞고 어떤 날은 틀려요. 급한 건 아닌데 자꾸 신경 쓰여요. 틈날 때 같이 봐 줄래요?',
  make(r) {
    const badDay = r.int(8, 16)
    const amount = r.int(3, 9) * 12_000
    const dup = r.int(4, 9)
    const orders = Array.from({ length: 14 }, (_, i) => 5000 + i * 3 + r.int(0, 2))
    const retry = r.int(2, 5)
    const version = `v2.${r.int(3, 9)}.0`
    return {
      clues: [
        sqlClue({
          title: '언제부터 틀렸나',
          say: '먼저 언제부터 틀렸는지 알고 싶어요. 원본과 리포트를 날마다 나란히 적어 뒀어요.',
          text: '원본 (source_sum) 과 리포트 (report_sum) 가 처음으로 다른 날은 며칠인가요?',
          ask: '날짜 (숫자)',
          sql: 'SELECT min(day) FROM case_daily_sum WHERE source_sum <> report_sum',
          table: {
            name: 'case_daily_sum',
            columns: 'day integer, source_sum integer, report_sum integer',
            rows: Array.from({ length: 20 }, (_, i) => {
              const day = i + 1
              const sum = r.int(180, 420) * 10_000
              const off = day === badDay || (day > badDay && (day - badDay) % 3 === 0)
              return [day, sum, off ? sum + amount : sum]
            }),
          },
          answer: badDay,
          found: `${badDay}일부터 틀리기 시작했다. 매일이 아니라 가끔만 틀린다.`,
        }),
        fileClue({
          title: '그날 새벽에 무슨 일이',
          say: '그날 새벽 배치 로그를 가져왔어요. 평소와 다른 점이 있을까요?',
          text: 'batch.log 에서 다시 시도 (RETRY) 한 작업의 이름은 무엇인가요?',
          ask: '작업 이름',
          cmd: 'grep RETRY batch.log',
          files: {
            'batch.log': lines([
              '03:00:01 START extract_orders',
              '03:02:40 DONE extract_orders',
              '03:02:41 START load_orders',
              '03:07:41 ERROR load_orders timeout after 300s',
              `03:08:00 RETRY load_orders attempt=2`,
              '03:10:12 DONE load_orders',
              '03:10:13 START build_report',
              '03:11:30 DONE build_report',
            ]),
          },
          answer: 'load_orders',
          found: '주문을 넣는 load_orders 가 시간 초과로 끊겼다가 한 번 더 돌았다.',
        }),
        sqlClue({
          title: '같은 주문이 몇 줄',
          say: 'load_orders 가 두 번 돌았다고요? 그럼 그날 들어온 줄을 세어 봐요.',
          text: '전체 줄 수에서 서로 다른 order_id 수를 빼면 몇인가요?',
          ask: '줄 수',
          sql: 'SELECT count(*) - count(DISTINCT order_id) FROM case_loaded',
          chapter: 'sql-group',
          table: {
            name: 'case_loaded',
            columns: 'id integer, order_id integer, loaded_at text',
            rows: [
              ...orders.map((o, i) => [i + 1, o, `03:0${r.int(3, 7)}`]),
              ...orders.slice(0, dup).map((o, i) => [orders.length + i + 1, o, '03:09']),
            ],
          },
          answer: dup,
          found: `같은 주문 ${dup}건이 두 줄씩 들어 있다. 두 번째 줄은 모두 다시 시도한 시각에 들어왔다.`,
        }),
        fileClue({
          title: '왜 하필 그날부터',
          say: '마지막 하나만 더요. 전에는 시간 초과가 나도 숫자가 안 틀렸거든요. 배포 기록을 봐요.',
          text: 'deploys.log 에서 retries 를 0 에서 늘린 배포는 어느 버전인가요?',
          ask: '버전',
          cmd: 'grep retries deploys.log',
          files: {
            'deploys.log': lines([
              `${pad(badDay - 6)}일 v2.1.0 리포트 글꼴 변경`,
              `${pad(badDay - 3)}일 v2.2.0 timeout=300`,
              `${pad(badDay - 1)}일 ${version} load_orders retries=0 -> retries=${retry}`,
              `${pad(badDay + 2)}일 v2.10.0 로그 문구 정리`,
            ]),
          },
          answer: version,
          found: `틀리기 하루 전, ${version} 에서 자동 재시도 (retries=${retry}) 가 켜졌다.`,
        }),
      ],
      suspects: [
        {
          label: '새벽에 누가 숫자를 손으로 고쳤다',
          no: '두 번 들어간 줄의 시각이 모두 재시도한 때예요. 사람 손이 아니에요.',
        },
        { label: '재시도할 때 넣은 줄을 또 넣는다' },
        { label: '원본 주문에 중복이 있었다', no: '재시도가 없던 날에는 원본과 리포트가 딱 맞았어요.' },
        { label: '리포트의 합계 식이 틀렸다', no: '식이 틀렸다면 매일 틀렸을 거예요. 가끔만 틀렸어요.' },
      ],
    }
  },
  truth:
    '적재가 반쯤 들어간 채 끊겼고, 재시도가 처음부터 다시 넣어서 앞부분이 두 번 들어갔어요. 재시도 자체는 잘못이 아니에요. 두 번 돌려도 결과가 같게 (멱등하게) 만들지 않은 게 원인이에요.',
  habit:
    '적재는 두 번 돌려도 같게: 그날 치를 지우고 넣기를 한 트랜잭션으로 묶거나, 키가 같으면 덮어쓴다 (ON CONFLICT).',
}

export const twoSales: SideCase = {
  id: 'two-sales',
  title: '매출이 두 개인 회사',
  from: 'eunbi',
  rank: 'junior',
  intro:
    '성과급 자료를 만드는데, 마케팅이 말하는 지난달 매출과 재무가 말하는 매출이 달라요. 둘 다 자기가 맞대요. 어느 쪽을 써야 할지 며칠만 같이 알아봐 줄래요?',
  make(r) {
    const refund = r.int(3, 6)
    const paid = Array.from({ length: 9 }, () => r.int(2, 12) * 5_000)
    const refunds = Array.from({ length: refund }, () => r.int(2, 9) * 5_000)
    const refunded = refunds.reduce((a, b) => a + b, 0)
    const total = paid.reduce((a, b) => a + b, 0) + refunded
    const share = r.int(2, 4)
    return {
      clues: [
        sqlClue({
          title: '얼마나 다른가',
          say: '두 팀이 보고한 숫자를 표로 옮겨 놨어요. 우선 차이가 얼마인지부터요.',
          text: '가장 큰 금액에서 가장 작은 금액을 빼면 얼마인가요?',
          ask: '원 (숫자만)',
          sql: 'SELECT max(amount) - min(amount) FROM case_reported',
          chapter: 'sql-group',
          table: {
            name: 'case_reported',
            columns: 'team text, amount integer',
            rows: [
              ['marketing', total],
              ['finance', total - refunded],
            ],
          },
          answer: refunded,
          found: `마케팅 매출이 재무보다 ${refunded.toLocaleString()}원 크다.`,
        }),
        sqlClue({
          title: '차이와 똑같은 금액',
          say: `차이가 ${refunded.toLocaleString()}원이라고요. 이 금액이 어디서 나왔을까요?`,
          text: `status 별 금액 합계를 냈을 때 합이 ${refunded} 인 status 는 무엇인가요?`,
          ask: 'status',
          sql: `SELECT status FROM case_payments GROUP BY status HAVING sum(amount) = ${refunded}`,
          chapter: 'sql-group',
          table: {
            name: 'case_payments',
            columns: 'id integer, status text, amount integer',
            rows: [
              ...paid.map((a, i) => [i + 1, 'paid', a]),
              ...refunds.map((a, i) => [paid.length + i + 1, 'refunded', a]),
              // Never the same sum as the refunds.
              [99, 'canceled', refunded + 5_000],
            ],
          },
          answer: 'refunded',
          found: '차이는 환불된 (refunded) 결제의 합계와 1원도 다르지 않다.',
        }),
        fileClue({
          title: '누가 환불을 빼나',
          say: '환불이었군요! 두 팀이 쓰는 쿼리 파일을 받아 왔어요.',
          text: 'refunded 라는 말이 없는 쿼리 파일은 무엇인가요? (grep 의 -L 은 "없는 파일" 을 찾아요)',
          ask: '파일 이름',
          cmd: 'grep -L refunded *.sql',
          files: {
            'finance.sql':
              "SELECT sum(amount) FROM payments\nWHERE status <> 'canceled'\n  AND status <> 'refunded';\n",
            'marketing.sql': "SELECT sum(amount) FROM payments\nWHERE status <> 'canceled';\n",
          },
          answer: 'marketing.sql',
          found: '재무는 환불을 빼고, 마케팅은 빼지 않는다. 두 쿼리 모두 문법은 맞다.',
        }),
        fileClue({
          title: '매출의 뜻이 적힌 곳',
          say: '그럼 "매출" 의 뜻은 어디에 정해져 있을까요? 문서 폴더를 통째로 가져왔어요.',
          text: 'docs 폴더에서 "매출 정의" 라는 말이 들어 있는 줄은 모두 몇 줄인가요?',
          ask: '줄 수',
          cmd: 'cat docs/*.md | grep -c "매출 정의"',
          files: {
            'docs/finance.md': lines(['# 재무', '매출 정의: 환불을 뺀 금액']),
            'docs/marketing.md': lines(['# 마케팅', '매출 정의: 결제된 금액 전부']),
            'docs/etc.md': lines(
              Array.from({ length: share }, (_, i) => `회의 ${i + 1}: 매출 정의 다시 정하기로 함 (미정)`),
            ),
          },
          answer: share + 2,
          found: `"매출 정의" 가 ${share + 2}줄이나 있고 서로 다르다. 회사가 함께 쓰는 하나가 없다.`,
        }),
      ],
      suspects: [
        { label: '마케팅이 숫자를 부풀렸다', no: '마케팅 쿼리는 자기 팀 문서에 적힌 정의 그대로예요.' },
        { label: '결제 표에 중복된 줄이 있다', no: '차이는 환불 금액과 딱 맞았어요. 중복으로는 이렇게 맞지 않아요.' },
        { label: '재무 쿼리에 버그가 있다', no: '재무 쿼리도 자기 팀 문서의 정의대로 환불을 뺐어요.' },
        { label: '팀마다 매출의 정의가 다르다' },
      ],
    }
  },
  truth:
    '아무도 틀리지 않았어요. 마케팅의 매출은 결제된 금액 전부, 재무의 매출은 환불을 뺀 금액이었어요. 같은 말이 두 뜻으로 쓰인 거예요. 성과급 자료에는 환불을 뺀 순매출을 쓰기로 했어요.',
  habit: '숫자가 다르면 쿼리보다 정의를 먼저 맞춘다. 지표는 이름 · 뜻 · 식을 한 곳에 적고 모두 그것을 쓴다.',
}

export const emptyColumn: SideCase = {
  id: 'empty-column',
  title: '조용히 비어 가는 칸',
  from: 'sungho',
  rank: 'junior',
  intro:
    '에휴… 이벤트 표에 station 이 빈 줄이 하루하루 늘어요. 에러는 하나도 없고요. 저는 조용한 문제가 제일 무서워요. 며칠 두고 같이 봐 주실래요?',
  make(r) {
    const from = r.int(5, 9)
    const version = `4.${r.int(2, 8)}.0`
    const old = `4.1.${r.int(0, 9)}`
    const field = r.pick(['station_name', 'stationId', 'stop'])
    const empty = r.int(5, 9)
    const events = Array.from({ length: 16 }, (_, i) => (i % 3 === 0 ? field : 'station'))
    return {
      clues: [
        sqlClue({
          title: '처음 빈 날',
          say: '언제부터인지부터 볼까요. 날마다 빈 줄이 몇 개인지 세어 뒀어요.',
          text: '빈 줄 (empty_rows) 이 처음으로 0 보다 큰 날은 며칠인가요?',
          ask: '날짜 (숫자)',
          sql: 'SELECT min(day) FROM case_empty WHERE empty_rows > 0',
          table: {
            name: 'case_empty',
            columns: 'day integer, empty_rows integer',
            rows: Array.from({ length: 14 }, (_, i) => [i + 1, i + 1 < from ? 0 : (i + 2 - from) * 20 + r.int(0, 15)]),
          },
          answer: from,
          found: `${from}일부터 생겼고 날마다 늘어난다. 한꺼번에 터진 게 아니다.`,
        }),
        sqlClue({
          title: '빈 줄의 공통점',
          say: '빈 줄만 모아 놓고 다른 칸을 비교하면 공통점이 보일 때가 많아요.',
          text: 'station 이 비어 있는 (NULL) 줄들의 app_version 은 무엇인가요? 모두 같아요.',
          ask: '앱 버전',
          sql: 'SELECT DISTINCT app_version FROM case_events WHERE station IS NULL',
          chapter: 'sql-select',
          table: {
            name: 'case_events',
            columns: 'id integer, app_version text, station text',
            rows: Array.from({ length: 20 }, (_, i) =>
              i % 2 === 0 && i / 2 < empty
                ? [i + 1, version, null]
                : [i + 1, old, r.pick(['강남', '잠실', '판교', '시청'])],
            ),
          },
          answer: version,
          found: `빈 줄은 모두 새 앱 ${version} 에서 왔다. 앱을 올린 사람이 늘수록 빈 줄도 는다.`,
        }),
        fileClue({
          title: '앱이 보낸 그대로',
          say: '새 앱이 보낸 원본 이벤트를 받아 왔어요. 정말 빈 채로 보냈을까요?',
          text: `events.jsonl 에서 새 앱 (${version}) 은 역 이름을 어떤 키로 보내나요?`,
          ask: '키 이름',
          cmd: `grep ${version} events.jsonl | head -1`,
          files: {
            'events.jsonl': lines(
              events.map((k, i) =>
                JSON.stringify({ id: i + 1, app: k === field ? version : old, [k]: r.pick(['강남', '잠실', '판교']) }),
              ),
            ),
          },
          answer: field,
          found: `새 앱은 역 이름을 빠짐없이 보냈다. 다만 키가 station 이 아니라 ${field} 다.`,
        }),
        fileClue({
          title: '왜 에러가 없었나',
          say: '값은 왔는데 우리가 못 받은 거네요… 적재 코드가 왜 아무 말도 안 했는지 봐요.',
          text: 'load.py 에서 키가 없어도 조용히 넘어가는, station 을 꺼내는 줄은 몇 번째 줄인가요?',
          ask: '줄 번호',
          cmd: "grep -n 'get(' load.py",
          chapter: 'term-files',
          files: {
            'load.py': lines([
              'import json',
              '',
              'def parse(line):',
              '    e = json.loads(line)',
              "    event_id = e['id']",
              "    station = e.get('station')",
              '    return event_id, station',
            ]),
          },
          answer: 6,
          found: "6번째 줄의 e.get('station') 은 키가 없으면 에러 대신 None 을 준다.",
        }),
      ],
      suspects: [
        { label: '앱이 키 이름을 바꿨고, 적재가 조용히 넘겼다' },
        { label: '사용자가 역을 고르지 않았다', no: '원본 이벤트에는 역 이름이 빠짐없이 있었어요.' },
        { label: '네트워크가 끊겨 일부가 사라졌다', no: '줄은 다 들어왔어요. 한 칸만, 그것도 새 앱에서만 비었어요.' },
        {
          label: '누가 표에서 값을 지웠다',
          no: '빈 줄이 앱 버전과 딱 맞아떨어져요. 지운 것이라면 버전을 가리지 않아요.',
        },
      ],
    }
  },
  truth:
    '앱팀이 이벤트의 키 이름을 바꿨는데 데이터팀은 몰랐어요. 적재 코드는 키가 없으면 빈 값을 넣고 넘어갔고요. 원본이 남아 있어서 두 이름을 모두 읽게 고친 뒤 그동안의 줄을 다시 채웠어요.',
  habit:
    '꼭 있어야 하는 칸은 없으면 바로 실패하게 하고, 빈 비율을 날마다 잰다. 이벤트 모양은 보내는 팀과 약속 (데이터 계약) 으로 남긴다.',
}
