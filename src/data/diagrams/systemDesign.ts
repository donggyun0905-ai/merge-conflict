import { box, edge } from './helpers'
import type { DiagramDef, Tone } from './types'

const paint = (list: string[], tone: Tone) => list.map((id) => ({ id, tone }))

const steps: DiagramDef = {
  id: 'design-steps',
  title: '40분을 나누는 법',
  width: 640,
  height: 250,
  nodes: [
    box('a', 20, 30, 100, '묻기', { tone: 'muted' }),
    box('b', 145, 30, 100, '어림', { tone: 'muted' }),
    box('c', 270, 30, 100, '큰 그림', { tone: 'muted' }),
    box('d', 395, 30, 100, '깊게', { tone: 'muted' }),
    box('e', 520, 30, 100, '약한 곳', { tone: 'muted' }),
  ],
  steps: [
    {
      say: '"누가 얼마나 써요?" 회의실 예약과 유튜브는 **다른 문제**예요.',
      tone: paint(['a'], 'sky'),
      add: [box('n', 20, 120, 600, '직원 300명 · 겹쳐 예약되면 안 됨 · 알림은 나중에', { h: 40 })],
      glow: ['a'],
    },
    {
      say: '하루 예약 200건. 초당 1번도 안 돼요. **한 대면 충분**하다는 결론이에요.',
      tone: paint(['b'], 'sky'),
      relabel: [{ id: 'n', label: '200건 ÷ 10만 초 = 초당 0.002번' }],
      glow: ['b'],
    },
    {
      say: '그래서 그림은 상자 셋. **필요 없는 것을 안 그린 이유**도 말해요.',
      tone: paint(['c'], 'sky'),
      remove: ['n'],
      add: [
        box('w', 60, 120, 140, '웹'),
        box('s', 250, 120, 140, '서버'),
        box('db', 440, 120, 140, 'PostgreSQL'),
        edge('e1', 'w', 's'),
        edge('e2', 's', 'db'),
      ],
      glow: ['c'],
    },
    {
      say: '가장 어려운 곳은 **겹침**이에요. 같은 방, 겹치는 시간은 DB 제약으로 막아요.',
      tone: paint(['d', 'db'], 'sky'),
      add: [box('k', 340, 190, 280, '같은 방 + 겹치는 시간 = 거절', { h: 36, tone: 'dark' })],
      glow: ['d', 'db'],
    },
    {
      say: '"DB 가 죽으면 예약이 멈춰요. 이 규모면 **백업과 복구 30분**이면 됩니다."',
      tone: [...paint(['e'], 'sky'), ...paint(['db'], 'warn')],
      glow: ['e'],
    },
  ],
}

const estimate: DiagramDef = {
  id: 'design-estimate',
  title: '사람 수에서 서버 수까지',
  width: 640,
  height: 250,
  nodes: [box('a', 20, 40, 180, '하루 500만 명', { tone: 'sky' })],
  steps: [
    { say: '아는 것에서 시작해요. 하루에 **500만 명**이 써요.', glow: ['a'] },
    {
      say: '한 사람이 20번 열면 하루 **1억 번**이에요.',
      add: [box('b', 230, 40, 180, '하루 1억 번'), edge('e1', 'a', 'b')],
      token: { along: ['a', 'b'] },
    },
    {
      say: '10만 초로 나누면 평균 초당 **1,000번**.',
      add: [box('c', 440, 40, 180, '초당 1,000번'), edge('e2', 'b', 'c')],
      token: { along: ['b', 'c'] },
    },
    {
      say: '평균은 새벽까지 섞은 값이에요. 출근 시간은 5배, **5,000번**으로 잡아요.',
      add: [box('d', 440, 140, 180, '몰릴 때 5,000번', { tone: 'warn' }), edge('e3', 'c', 'd')],
      glow: ['d'],
    },
    {
      say: '서버 한 대가 1,000번을 받으면 다섯 대. 하나 죽어도 되게 **여섯 대**.',
      add: [box('f', 230, 140, 180, '서버 6대', { tone: 'dark' }), edge('e4', 'd', 'f')],
      token: { along: ['d', 'f'] },
    },
    {
      say: '같은 숫자로 저장도. 한 번에 200바이트를 남기면 1년에 **7TB** 쯤이에요.',
      add: [box('g', 20, 140, 180, '1년 7TB'), edge('e5', 'b', 'g')],
      token: { along: ['b', 'g'] },
      glow: ['g'],
    },
  ],
}

const shortener: DiagramDef = {
  id: 'design-shortener',
  title: '짧은 주소: 만들기 1, 누르기 100',
  width: 640,
  height: 270,
  nodes: [
    box('u', 20, 100, 110, '브라우저', { tone: 'dark' }),
    box('s', 200, 100, 120, '서버'),
    box('db', 480, 180, 140, 'DB (code → url)'),
    edge('e1', 'u', 's'),
    edge('e2', 's', 'db'),
  ],
  steps: [
    {
      say: '**만들기**: 번호 1,000,000 을 62진수로 바꾸면 `4c92`. 표에 한 줄 넣어요.',
      token: { along: ['u', 's', 'db'], label: '4c92' },
      glow: ['db'],
    },
    {
      say: '**누르기**: 코드로 찾아 원래 주소로 보내요. 이게 **100배** 많아요.',
      token: { along: ['u', 's', 'db'], count: 4 },
    },
    {
      say: '앞에 **캐시**를 둬요. 인기 주소 몇 개가 클릭의 대부분이라 잘 맞아요.',
      add: [box('r', 480, 30, 140, 'Redis', { tone: 'sky' }), edge('e3', 's', 'r')],
      token: { along: ['s', 'r', 's', 'u'], count: 3 },
      glow: ['r'],
    },
    {
      say: '캐시에 없을 때만 DB 로. 읽은 것은 **캐시에 넣어** 둬요.',
      token: { along: ['r', 's', 'db'] },
      glow: ['db'],
    },
    {
      say: '클릭 수는 답을 **먼저** 보내고, 큐에 던져 뒤에서 모아 더해요.',
      add: [box('q', 200, 200, 120, 'Kafka'), edge('e4', 's', 'q')],
      token: { along: ['s', 'q'], count: 3 },
      glow: ['q'],
    },
  ],
}

const location: DiagramDef = {
  id: 'design-location',
  title: '위치 하나가 두 곳으로',
  width: 640,
  height: 270,
  nodes: [
    box('b', 20, 110, 120, '버스 1만 대', { tone: 'dark' }),
    box('k', 210, 110, 140, 'Kafka'),
    edge('e1', 'b', 'k'),
  ],
  steps: [
    { say: '3초마다 한 점씩. 초당 **3,300번**이 쉬지 않고 와요.', token: { along: ['b', 'k'], count: 5 } },
    {
      say: '손님은 **지금**만 봐요. 버스마다 마지막 점 하나를 Redis 에 덮어써요.',
      add: [box('r', 470, 30, 150, 'Redis: 1만 줄', { tone: 'sky' }), edge('e2', 'k', 'r')],
      token: { along: ['k', 'r'], count: 3 },
      glow: ['r'],
    },
    {
      say: '분석팀은 **모든 점**이 필요해요. 파일로 모아 날짜 폴더에 둬요.',
      add: [box('l', 470, 190, 150, 'S3: 하루 2.9억 줄', { tone: 'sky' }), edge('e3', 'k', 'l')],
      token: { along: ['k', 'l'], count: 3 },
      glow: ['l'],
    },
    {
      say: 'S3 로 쓰는 쪽이 멈췄어요. 지도는 **멀쩡하고**, 점은 Kafka 에 쌓여요.',
      tone: paint(['l'], 'warn'),
      relabel: [{ id: 'k', label: 'Kafka: 쌓이는 중' }],
      token: { along: ['b', 'k', 'r'] },
      glow: ['k'],
    },
    {
      say: '살아나면 멈춘 곳부터 **이어서** 읽어요. 잃은 점이 없어요.',
      tone: paint(['l'], 'sky'),
      relabel: [{ id: 'k', label: 'Kafka' }],
      token: { along: ['k', 'l'], count: 5 },
      glow: ['l'],
    },
  ],
}

const coupon: DiagramDef = {
  id: 'design-coupon',
  title: '50만 명 중 1만 명만 뒤로',
  width: 640,
  height: 270,
  nodes: [
    box('u', 20, 110, 120, '50만 명', { tone: 'dark' }),
    box('s', 190, 110, 100, '서버'),
    box('db', 510, 110, 110, 'DB'),
    edge('e1', 'u', 's'),
    edge('e2', 's', 'db'),
  ],
  steps: [
    {
      say: '모두 DB 의 **한 줄**을 고치려 해요. 줄이 길어지고 연결이 바닥나요.',
      token: { along: ['u', 's', 'db'], count: 6 },
      tone: paint(['db'], 'warn'),
      relabel: [{ id: 'db', label: 'DB: 락 대기' }],
    },
    {
      say: '앞에 Redis 를 둬요. "받았나, 남았나" 를 **한 번에** 확인해요.',
      relabel: [{ id: 'db', label: 'DB' }],
      tone: paint(['db'], 'plain'),
      add: [box('r', 180, 20, 120, 'Redis', { tone: 'sky' }), edge('e3', 's', 'r')],
      token: { along: ['s', 'r', 's'], count: 3 },
      glow: ['r'],
    },
    {
      say: '49만 명에게는 바로 "끝났어요". **빠른 거절**이 서버를 살려요.',
      token: { along: ['s', 'u'], count: 5 },
      glow: ['u'],
    },
    {
      say: '받은 1만 명만 **큐**에 넣고 "처리 중" 이라고 답해요.',
      remove: ['e2'],
      add: [box('q', 350, 110, 110, 'Kafka', { tone: 'sky' }), edge('e4', 's', 'q'), edge('e5', 'q', 'db')],
      token: { along: ['s', 'q'], count: 3 },
      glow: ['q'],
    },
    {
      say: 'DB 는 자기 속도로 저장해요. 두 번 와도 **유니크 제약**이 막아요.',
      relabel: [{ id: 'db', label: 'DB: 1만 줄' }],
      tone: paint(['db'], 'sky'),
      add: [box('c', 440, 190, 180, '유니크 (행사, 사람)', { h: 36, tone: 'dark' })],
      token: { along: ['q', 'db'] },
      glow: ['c'],
    },
  ],
}

const pipeline: DiagramDef = {
  id: 'design-pipeline',
  title: '빠른 길과 정확한 길',
  width: 640,
  height: 270,
  nodes: [box('a', 20, 110, 90, '앱', { tone: 'dark' }), box('k', 150, 110, 100, 'Kafka'), edge('e1', 'a', 'k')],
  steps: [
    { say: '클릭을 Kafka 가 받아요. 앱은 뒤에 무엇이 있는지 **몰라도** 돼요.', token: { along: ['a', 'k'], count: 3 } },
    {
      say: '먼저 **원본 그대로** S3 에. 뒤가 다 틀려도 여기서 다시 만들어요.',
      add: [box('s', 290, 180, 100, 'S3 원본', { tone: 'sky' }), edge('e2', 'k', 's')],
      token: { along: ['k', 's'], count: 3 },
      glow: ['s'],
    },
    {
      say: '**빠른 길**: 오류 수를 1분마다 세서 바로 알려요. 조금 틀려도 돼요.',
      add: [
        box('f', 290, 40, 100, '스트림'),
        box('al', 500, 40, 120, '1분 알림', { tone: 'warn' }),
        edge('e3', 'k', 'f'),
        edge('e4', 'f', 'al'),
      ],
      token: { along: ['k', 'f', 'al'] },
      glow: ['al'],
    },
    {
      say: '**정확한 길**: 새벽에 중복을 지우고 표를 만들어요. 9시 전에 끝나면 돼요.',
      add: [
        box('b', 420, 180, 80, 'Spark'),
        box('d', 530, 180, 90, '대시보드'),
        edge('e5', 's', 'b'),
        edge('e6', 'b', 'd'),
      ],
      token: { along: ['s', 'b', 'd'] },
      glow: ['b', 'd'],
    },
    {
      say: '계산 버그를 찾았어요! 원본에서 그날들만 **다시 돌려** 덮어써요.',
      token: { along: ['s', 'b', 'd'], count: 3 },
      glow: ['s'],
    },
    { say: '빠를 필요가 없으면 위쪽 길은 **빼요.** 안 만든 것은 고장도 안 나요.', dim: ['f', 'al', 'e3', 'e4'] },
  ],
}

const failure: DiagramDef = {
  id: 'design-failure',
  title: '느린 하나가 전부를 끌고 갈 때',
  width: 640,
  height: 260,
  nodes: [
    box('u', 20, 100, 110, '손님', { tone: 'dark' }),
    box('o', 230, 100, 150, '주문 서버'),
    box('p', 490, 100, 130, '결제'),
    edge('e1', 'u', 'o'),
    edge('e2', 'o', 'p'),
  ],
  steps: [
    { say: '평소에는 결제가 0.1초 만에 답해요.', token: { along: ['u', 'o', 'p', 'o'] } },
    {
      say: '결제가 30초씩 걸려요. 기다리는 스레드가 쌓여 **주문까지** 멈춰요.',
      tone: paint(['p', 'o'], 'warn'),
      relabel: [
        { id: 'p', label: '결제: 30초' },
        { id: 'o', label: '주문: 모두 기다림' },
      ],
      token: { along: ['u', 'o'], count: 5 },
    },
    {
      say: '**타임아웃** 1초. 끊고 자리를 비워요. 주문 서버는 살아 있어요.',
      tone: paint(['o'], 'sky'),
      relabel: [{ id: 'o', label: '주문: 1초만 기다림' }],
      glow: ['o'],
    },
    {
      say: '다시 할 때는 1초, 2초, 4초로 늘리고 **조금씩 어긋나게** 해요.',
      add: [box('w', 230, 180, 150, '1초 · 2초 · 4초', { h: 36 })],
      token: { along: ['o', 'p'] },
      glow: ['w'],
    },
    {
      say: '계속 실패하면 **서킷 브레이커**가 끊어요. 부르지 않고 바로 답해요.',
      remove: ['e2', 'w'],
      add: [box('x', 230, 180, 150, '잠시 부르지 않음', { h: 36, tone: 'dark' })],
      token: { along: ['o', 'u'] },
      glow: ['x'],
    },
    {
      say: '쉬는 사이 결제가 살아났어요. 한 번 **시험 삼아** 불러 보고 다시 이어요.',
      remove: ['x'],
      add: [edge('e2', 'o', 'p')],
      relabel: [
        { id: 'p', label: '결제' },
        { id: 'o', label: '주문 서버' },
      ],
      tone: paint(['p', 'o'], 'sky'),
      token: { along: ['o', 'p', 'o'] },
    },
  ],
}

export const systemDesignDiagrams: DiagramDef[] = [steps, estimate, shortener, location, coupon, pipeline, failure]
