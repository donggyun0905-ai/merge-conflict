import { box, edge, rows } from './helpers'
import type { DiagramDef, Tone } from './types'

const paint = (list: string[], tone: Tone) => list.map((id) => ({ id, tone }))

const process: DiagramDef = {
  id: 'cs-process',
  title: '프로세스는 따로, 스레드는 함께',
  width: 640,
  height: 290,
  nodes: [
    box('P', 20, 16, 340, '프로세스 A', { h: 250, top: true }),
    box('heap', 40, 50, 300, '힙 · 전역 변수: count = 0', { tone: 'sky' }),
    box('Q', 390, 16, 230, '프로세스 B', { h: 250, top: true }),
    box('heap2', 410, 50, 190, '따로 된 힙', { tone: 'sky' }),
  ],
  steps: [
    { say: '프로세스 둘이에요. 메모리가 **따로**라 서로의 값을 볼 수 없어요.', glow: ['heap', 'heap2'] },
    {
      say: 'A 안에 스레드 둘. 스택은 저마다 갖고, **힙은 함께** 써요.',
      add: [
        box('t1', 40, 180, 140, '스레드 1 · 스택', { h: 60 }),
        box('t2', 200, 180, 140, '스레드 2 · 스택', { h: 60 }),
        edge('e1', 't1', 'heap'),
        edge('e2', 't2', 'heap'),
      ],
      glow: ['t1', 't2'],
    },
    {
      say: '스레드 1 이 적은 값을 스레드 2 가 **바로** 읽어요. 보내지 않아도 돼요.',
      token: { along: ['t1', 'heap', 't2'] },
      relabel: [{ id: 'heap', label: '힙 · 전역 변수: count = 1' }],
    },
    {
      say: '대신 스레드 1 이 크게 잘못되면 **프로세스 A 전체**가 죽어요.',
      tone: [...paint(['t1', 't2', 'heap', 'P'], 'warn')],
      glow: ['t1'],
    },
    { say: '프로세스 B 는 멀쩡해요. 안전이 중요하면 프로세스로 나눠요.', glow: ['Q', 'heap2'] },
  ],
}

const race: DiagramDef = {
  id: 'cs-race',
  title: '두 번 더했는데 1 만 늘어난 이유',
  width: 640,
  height: 280,
  nodes: [
    box('m', 240, 16, 160, 'count = 10', { tone: 'sky' }),
    box('ha', 20, 80, 220, '스레드 A', { h: 28, tone: 'dark' }),
    box('hb', 400, 80, 220, '스레드 B', { h: 28, tone: 'dark' }),
  ],
  steps: [
    { say: '`count += 1` 은 세 걸음이에요: 읽고, 더하고, 쓰기.', glow: ['m'] },
    {
      say: 'A 가 10 을 읽었어요. 쓰기 전에 B 도 **10 을 읽어요.**',
      add: [box('a1', 20, 118, 220, '읽기: 10', { h: 32 }), box('b1', 400, 118, 220, '읽기: 10', { h: 32 })],
      token: { along: ['m', 'b1'] },
      glow: ['a1', 'b1'],
    },
    {
      say: 'A 가 11 을 쓰고, B 도 11 을 써요. **하나가 사라졌어요.**',
      add: [
        box('a2', 20, 158, 220, '쓰기: 11', { h: 32 }),
        box('b2', 400, 158, 220, '쓰기: 11', { h: 32, tone: 'warn' }),
      ],
      relabel: [{ id: 'm', label: 'count = 11' }],
      tone: paint(['m'], 'warn'),
      token: { along: ['b2', 'm'] },
    },
    {
      say: '락을 걸고 다시. A 가 읽기 전에 잠그면 B 는 **문 앞에서** 기다려요.',
      remove: ['a1', 'a2', 'b1', 'b2'],
      relabel: [{ id: 'm', label: 'count = 10' }],
      tone: paint(['m'], 'sky'),
      add: [
        box('a3', 20, 118, 220, '잠그고 읽기: 10 → 쓰기: 11', { h: 32, tone: 'sky' }),
        box('b3', 400, 118, 220, '기다림', { h: 32, tone: 'warn' }),
      ],
    },
    {
      say: 'A 가 풀면 B 가 들어가 **11 을** 읽고 12 를 써요. 맞아요.',
      relabel: [
        { id: 'm', label: 'count = 12' },
        { id: 'b3', label: '기다림 끝' },
      ],
      tone: paint(['b3'], 'plain'),
      add: [box('b4', 400, 158, 220, '잠그고 읽기: 11 → 쓰기: 12', { h: 32, tone: 'sky' })],
      token: { along: ['b4', 'm'] },
    },
    { say: '대가는 기다림이에요. 잠그는 구간은 **꼭 필요한 만큼만** 짧게 해요.', glow: ['b3'] },
  ],
}

const memory: DiagramDef = {
  id: 'cs-memory',
  title: '가상 주소에서 진짜 메모리로',
  width: 640,
  height: 270,
  nodes: [
    box('hv', 20, 16, 160, '프로그램이 보는 주소', { h: 28, tone: 'dark' }),
    ...rows('v', 20, 54, 160, ['페이지 1', '페이지 2', '페이지 3', '페이지 4'], { h: 34 }),
    box('hr', 270, 16, 160, '진짜 메모리', { h: 28, tone: 'dark' }),
    ...rows('r', 270, 54, 160, ['빈칸', '빈칸', '빈칸'], { h: 34, tone: 'muted' }),
    box('hd', 500, 16, 120, '디스크 (스왑)', { h: 28, tone: 'dark' }),
    box('d', 500, 54, 120, '비어 있음', { h: 74, tone: 'muted' }),
  ],
  steps: [
    { say: '프로그램은 메모리가 넉넉한 줄 알아요. 아직 진짜 자리는 하나도 안 받았어요.', glow: ['v1'] },
    {
      say: '페이지 1 을 처음 건드리면 **페이지 폴트**. 그때 진짜 자리를 줘요.',
      add: [edge('e1', 'v1', 'r2')],
      relabel: [{ id: 'r2', label: 'A 의 페이지 1' }],
      tone: paint(['r2', 'v1'], 'sky'),
      token: { along: ['v1', 'r2'] },
    },
    {
      say: '자리는 **아무 데나**여도 돼요. 표가 이어 주니 프로그램은 몰라요.',
      add: [edge('e2', 'v2', 'r1'), edge('e3', 'v3', 'r3')],
      relabel: [
        { id: 'r1', label: 'A 의 페이지 2' },
        { id: 'r3', label: 'A 의 페이지 3' },
      ],
      tone: paint(['r1', 'r3', 'v2', 'v3'], 'sky'),
    },
    {
      say: '꽉 찼는데 페이지 4 가 필요해요. 오래 안 쓴 페이지를 **디스크로** 내보내요.',
      remove: ['e1'],
      relabel: [
        { id: 'd', label: 'A 의 페이지 1' },
        { id: 'r2', label: 'A 의 페이지 4' },
      ],
      add: [edge('e4', 'v4', 'r2')],
      token: { along: ['r2', 'd'] },
      tone: [...paint(['v1', 'd'], 'warn'), ...paint(['v4'], 'sky')],
    },
    {
      say: '페이지 1 을 다시 쓰려면 디스크에서 읽어야 해요. 이게 잦으면 **기어가요.**',
      token: { along: ['d', 'r1'] },
      glow: ['v1', 'd'],
    },
    {
      say: '디스크 자리도 없으면 **OOM 킬러**가 프로세스를 죽여요. 종료 코드 137.',
      tone: paint(['v1', 'v2', 'v3', 'v4', 'r1', 'r2', 'r3'], 'warn'),
    },
  ],
}

const io: DiagramDef = {
  id: 'cs-io',
  title: '세 번 기다리기: 차례로, 한꺼번에',
  width: 640,
  height: 270,
  nodes: [
    box('t', 20, 16, 190, '블로킹: 차례로', { h: 30, tone: 'dark' }),
    box('a', 20, 62, 180, '버스 200ms', { h: 36, tone: 'sky' }),
  ],
  steps: [
    { say: '버스 API 를 부르고 답이 올 때까지 **서 있어요.** 200ms.', glow: ['a'] },
    {
      say: '그다음 날씨, 그다음 지하철. 하는 일 없이 기다리기만 **600ms**.',
      add: [
        box('b', 206, 62, 180, '날씨 200ms', { h: 36, tone: 'sky' }),
        box('c', 392, 62, 180, '지하철 200ms', { h: 36, tone: 'sky' }),
      ],
    },
    {
      say: '비동기면 셋을 **걸어 두고** 답이 온 것부터 받아요. 스레드는 하나예요.',
      add: [
        box('t2', 20, 120, 190, '비동기: 한꺼번에', { h: 30, tone: 'dark' }),
        box('a2', 20, 162, 180, '버스 200ms', { h: 28, tone: 'sky' }),
        box('b2', 20, 194, 180, '날씨 200ms', { h: 28, tone: 'sky' }),
        box('c2', 20, 226, 180, '지하철 200ms', { h: 28, tone: 'sky' }),
      ],
      dim: ['a', 'b', 'c'],
    },
    {
      say: '가장 느린 하나만큼, **200ms** 면 끝. 계산이 빨라진 게 아니라 기다림이 겹쳤어요.',
      add: [box('end', 210, 194, 150, '200ms 에 끝', { h: 28 })],
      glow: ['a2', 'b2', 'c2', 'end'],
    },
    {
      say: '**계산**은 겹치지 않아요. 루프 안에서 오래 계산하면 모두가 기다려요.',
      relabel: [
        { id: 'a2', label: '버스: 계산 중' },
        { id: 'end', label: '언제 끝날지 몰라요' },
      ],
      tone: [...paint(['a2'], 'warn'), ...paint(['b2', 'c2'], 'muted')],
    },
  ],
}

const tcp: DiagramDef = {
  id: 'cs-tcp',
  title: '악수 세 번, 그리고 빠진 조각 다시 보내기',
  width: 640,
  height: 290,
  nodes: [
    box('c', 20, 16, 130, '브라우저', { h: 256, tone: 'muted', top: true }),
    box('s', 490, 16, 130, '서버', { h: 256, tone: 'muted', top: true }),
    box('c1', 40, 50, 90, '연결 전', { h: 30 }),
    box('s1', 510, 50, 90, '기다림', { h: 30 }),
  ],
  steps: [
    {
      say: '브라우저: "말 걸어도 돼요?" **SYN**',
      add: [edge('m1', 'c1', 's1', { label: 'SYN' })],
      token: { along: ['c1', 's1'] },
    },
    {
      say: '서버: "네, 제 말도 들려요?" **SYN + ACK**',
      add: [
        box('c2', 40, 96, 90, '들림', { h: 30 }),
        box('s2', 510, 96, 90, '받음', { h: 30 }),
        edge('m2', 's2', 'c2', { label: 'SYN + ACK' }),
      ],
      token: { along: ['s2', 'c2'] },
    },
    {
      say: '브라우저: "들려요." **ACK**. 이제 **양쪽 다** 서로 들린다는 걸 알아요.',
      add: [
        box('c3', 40, 142, 90, '연결됨', { h: 30, tone: 'sky' }),
        box('s3', 510, 142, 90, '연결됨', { h: 30, tone: 'sky' }),
        edge('m3', 'c3', 's3', { label: 'ACK' }),
      ],
      token: { along: ['c3', 's3'] },
    },
    {
      say: '데이터에 번호를 붙여 보내요. 그런데 **2번 조각이 사라졌어요.**',
      add: [
        box('c4', 40, 188, 90, '1 · 2 · 3', { h: 30 }),
        box('s4', 510, 188, 90, '1 · _ · 3', { h: 30, tone: 'warn' }),
        edge('m4', 'c4', 's4', { label: '1 · 3 만 도착' }),
      ],
      token: { along: ['c4', 's4'], count: 2 },
    },
    {
      say: '서버가 "2번이 없어요" 라고 알리면 2번만 **다시** 보내요. 순서도 맞춰 놔요.',
      add: [
        box('c5', 40, 234, 90, '2 다시', { h: 30 }),
        box('s5', 510, 234, 90, '1 · 2 · 3', { h: 30, tone: 'sky' }),
        edge('m5', 'c5', 's5', { label: '2' }),
      ],
      token: { along: ['c5', 's5'] },
      glow: ['s5'],
    },
    { say: '**UDP** 는 악수도 번호도 없어요. 빠른 대신 사라져도 모르는 척해요.', dim: ['c1', 'c2', 'c3', 'c5'] },
  ],
}

const https: DiagramDef = {
  id: 'cs-https',
  title: '처음 만난 서버와 비밀 열쇠 정하기',
  width: 640,
  height: 260,
  nodes: [
    box('b', 20, 90, 140, '브라우저', { h: 50 }),
    box('s', 480, 90, 140, '은행 서버', { h: 50 }),
    box('x', 250, 200, 140, '엿보는 사람', { tone: 'warn' }),
    edge('l', 'b', 's'),
  ],
  steps: [
    {
      say: 'HTTP 면 비밀번호가 글자 그대로 지나가요. 중간에서 **다 보여요.**',
      token: { along: ['b', 's'], label: 'pw=1234' },
      glow: ['x'],
    },
    {
      say: '서버가 **인증서**를 보여 줘요. "이 공개 키는 진짜 이 은행의 것" 이라는 증명이에요.',
      add: [box('cert', 480, 20, 140, '인증서 + CA 서명', { h: 36, tone: 'sky' })],
      token: { along: ['s', 'b'] },
      glow: ['cert'],
    },
    {
      say: '브라우저가 서명을 확인해요. 가짜 은행이면 **여기서 걸려요.**',
      add: [box('ok', 20, 20, 140, '서명 확인', { h: 36, tone: 'sky' })],
      glow: ['ok'],
    },
    {
      say: '재료를 주고받아 **같은 비밀 열쇠**를 각자 만들어요. 열쇠는 보내지 않아요.',
      token: { along: ['b', 's'] },
      add: [
        box('k1', 20, 160, 140, '비밀 열쇠', { h: 34, tone: 'dark' }),
        box('k2', 480, 160, 140, '비밀 열쇠', { h: 34, tone: 'dark' }),
      ],
      glow: ['k1', 'k2'],
    },
    {
      say: '이제 빠른 대칭 키로 잠가 보내요. 엿봐도 **뜻 모를 글자**뿐이에요.',
      token: { along: ['b', 's'], label: 'x9#f…' },
      dim: ['x'],
      tone: paint(['b', 's'], 'sky'),
    },
  ],
}

const url: DiagramDef = {
  id: 'cs-url',
  title: '주소창에서 화면까지',
  width: 640,
  height: 270,
  nodes: [
    box('b', 20, 110, 110, '브라우저', { tone: 'sky' }),
    box('dns', 20, 20, 110, 'DNS'),
    box('lb', 200, 110, 120, '로드 밸런서'),
    box('w1', 370, 50, 90, '서버 1'),
    box('w2', 370, 170, 90, '서버 2'),
    box('r', 520, 50, 100, 'Redis'),
    box('db', 520, 170, 100, 'DB'),
    edge('e0', 'b', 'dns'),
    edge('e1', 'b', 'lb'),
    edge('e2', 'lb', 'w1'),
    edge('e3', 'lb', 'w2'),
    edge('e4', 'w1', 'r'),
    edge('e5', 'w1', 'db'),
    edge('e6', 'w2', 'db'),
  ],
  steps: [
    {
      say: '**DNS** 에 이름을 물어 IP 를 받아요. 한 번 받으면 한동안 기억해요.',
      token: { along: ['b', 'dns', 'b'] },
      glow: ['dns'],
    },
    {
      say: '그 IP 의 443 포트로 **TCP** 악수, 이어서 **TLS** 로 열쇠를 정해요.',
      token: { along: ['b', 'lb', 'b'] },
      glow: ['b', 'lb'],
    },
    {
      say: '**로드 밸런서**가 건강한 서버 하나를 골라 요청을 넘겨요.',
      token: { along: ['b', 'lb', 'w1'] },
      glow: ['lb', 'w1'],
    },
    { say: '앱이 **Redis** 를 먼저 봐요. 있으면 1ms 쯤에 끝나요.', token: { along: ['w1', 'r', 'w1'] }, glow: ['r'] },
    {
      say: '없으면 **DB** 로. 느린 요청의 원인은 대개 여기 있어요.',
      token: { along: ['w1', 'db', 'w1'] },
      glow: ['db'],
    },
    { say: '답이 온 길로 돌아가고, 브라우저가 HTML 을 **그려요**.', token: { along: ['w1', 'lb', 'b'] }, glow: ['b'] },
    {
      say: '서버 1 이 죽으면 헬스체크가 알아채고 **서버 2** 로만 보내요.',
      tone: paint(['w1'], 'warn'),
      relabel: [{ id: 'w1', label: '서버 1 멈춤' }],
      token: { along: ['b', 'lb', 'w2', 'db'] },
      glow: ['w2'],
    },
  ],
}

const wal: DiagramDef = {
  id: 'cs-wal',
  title: '일기부터 쓰기: WAL',
  width: 640,
  height: 290,
  nodes: [
    box('u', 20, 30, 130, 'COMMIT', { tone: 'dark' }),
    box('mem', 200, 16, 420, '메모리 (버퍼)', { h: 100, top: true }),
    box('p1', 220, 56, 120, '페이지 7: 100'),
    box('p2', 350, 56, 120, '페이지 52: 30'),
    box('disk', 200, 150, 420, '디스크', { h: 124, tone: 'muted', top: true }),
    box('w', 220, 184, 380, 'WAL: (비어 있음)', { h: 32 }),
    box('d1', 220, 228, 120, '페이지 7: 100', { h: 32 }),
    box('d2', 350, 228, 120, '페이지 52: 30', { h: 32 }),
  ],
  steps: [
    {
      say: '송금: 7번 페이지에서 10 을 빼 52번에 더해요. **메모리만** 고쳤어요.',
      relabel: [
        { id: 'p1', label: '페이지 7: 90' },
        { id: 'p2', label: '페이지 52: 40' },
      ],
      tone: paint(['p1', 'p2'], 'sky'),
    },
    {
      say: 'COMMIT. 무엇을 바꿨는지 **WAL 끝에 한 번** 이어 쓰고 "됐어요" 라고 답해요.',
      relabel: [{ id: 'w', label: 'WAL: 7번 90 · 52번 40 · COMMIT' }],
      tone: paint(['w'], 'sky'),
      token: { along: ['u', 'w'] },
      glow: ['w'],
    },
    { say: '표 파일은 아직 옛 값이에요. 흩어진 곳을 고치는 일은 **나중에** 몰아서 해요.', glow: ['d1', 'd2'] },
    {
      say: '이때 전원이 나가면? 메모리는 사라져요.',
      relabel: [
        { id: 'p1', label: '사라짐' },
        { id: 'p2', label: '사라짐' },
      ],
      tone: paint(['p1', 'p2'], 'warn'),
    },
    {
      say: '다시 켜면 WAL 을 읽어 **그대로 다시 적용**해요. 확정한 송금은 남아요.',
      relabel: [
        { id: 'd1', label: '페이지 7: 90' },
        { id: 'd2', label: '페이지 52: 40' },
      ],
      tone: paint(['d1', 'd2'], 'sky'),
      token: { along: ['w', 'd1'] },
      glow: ['d1', 'd2'],
    },
  ],
}

const distributed: DiagramDef = {
  id: 'cs-distributed',
  title: '복제는 똑같이, 샤딩은 나눠서',
  width: 640,
  height: 270,
  nodes: [
    box('app', 20, 110, 100, '앱', { tone: 'dark' }),
    box('m', 230, 110, 140, '원본'),
    box('r1', 470, 40, 150, '복제본 1'),
    box('r2', 470, 180, 150, '복제본 2'),
    edge('e1', 'app', 'm'),
    edge('e2', 'm', 'r1'),
    edge('e3', 'm', 'r2'),
  ],
  steps: [
    {
      say: '**복제**: 쓰기는 원본에, 원본이 복제본들에게 전해 줘요.',
      token: { along: ['app', 'm', 'r1'] },
      glow: ['m'],
    },
    {
      say: '읽기는 복제본이 나눠 맡아요. 원본이 죽으면 복제본이 **대신**해요.',
      token: { along: ['r1', 'app'] },
      glow: ['r1', 'r2'],
    },
    {
      say: '하지만 전해지는 데 시간이 걸려요. 방금 쓴 글이 **아직 없을** 수 있어요.',
      relabel: [
        { id: 'm', label: '원본: 새 글' },
        { id: 'r2', label: '복제본 2: 옛 글' },
        { id: 'r1', label: '복제본 1: 새 글' },
      ],
      tone: [...paint(['m', 'r1'], 'sky'), ...paint(['r2'], 'warn')],
    },
    {
      say: '**샤딩**: 쓰기가 한 대를 넘으면 회원을 나눠 **다른 대**에 둬요.',
      remove: ['m', 'r1', 'r2', 'e1', 'e2', 'e3'],
      add: [
        box('h', 190, 110, 150, '해시(회원) % 3'),
        box('s0', 450, 30, 170, '샤드 0', { tone: 'sky' }),
        box('s1', 450, 110, 170, '샤드 1', { tone: 'sky' }),
        box('s2', 450, 190, 170, '샤드 2', { tone: 'sky' }),
        edge('f0', 'app', 'h'),
        edge('f1', 'h', 's0'),
        edge('f2', 'h', 's1'),
        edge('f3', 'h', 's2'),
      ],
    },
    { say: '회원 한 명의 질문은 샤드 **하나**면 끝나요. 빨라요.', token: { along: ['app', 'h', 's1'] }, glow: ['s1'] },
    {
      say: '전체 합계는 **세 곳 모두** 물어 합쳐야 해요. 그래서 키를 신중히 골라요.',
      tone: paint(['s0', 's1', 's2'], 'warn'),
      token: { along: ['s0', 'h', 'app'] },
      glow: ['s0', 's1', 's2'],
    },
  ],
}

export const csDiagrams: DiagramDef[] = [process, race, memory, io, tcp, https, url, wal, distributed]
