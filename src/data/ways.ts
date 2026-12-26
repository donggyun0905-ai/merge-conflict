import type { SceneDef, SceneStep } from '../game/scene'
import type { RankId } from './ranks'
import { hellForks } from './waysHell'
import { lateForks } from './waysLate'
import type { BondPerson } from './cutscenes/bond'
import type { CutsceneEntry } from './cutscenes/index'

/**
 * 갈림길: two ways that both make sense, each spoken for by someone. The choice changes what happens on
 * the next days, never what is learned: whichever way was taken, the end shows how it went, how the
 * other would have gone, and asks the same question about when to take which.
 */
export interface Way {
  id: string
  label: string
  who: BondPerson
  /** Why they want it. */
  why: string
  /** The message on the next day. */
  next: string
  /** Three days later: how it went. */
  after: string
  /** The same, told as the way not taken. */
  other: string
  /** For the note: when this one fits, and what it costs. */
  fits: string
  costs: string
}

export interface Fork {
  id: string
  title: string
  rank: RankId
  /** What has to be decided, told by the first one to speak. */
  ask: string
  ways: [Way, Way]
  /** The same for both ways: another situation, the way that fits it (0 or 1), and why. */
  check: { ask: string; right: 0 | 1; because: string }
  habit: string
}

/** 주니어 to 시니어; the later ones are in waysLate.ts. */
const firstForks: Fork[] = [
  {
    id: 'friday',
    title: '금요일 오후 다섯 시의 배포',
    rank: 'junior',
    ask: '기능은 다 됐고 테스트도 통과했어요. 지금 금요일 오후 다섯 시인데, 오늘 내보낼까요?',
    ways: [
      {
        id: 'today',
        label: '스위치를 달아 오늘 조금만 연다',
        who: 'park',
        why: '기능 스위치를 달면 5% 한테만 열 수 있어요. 이상하면 배포 없이 바로 끄면 되고요. 고객이 기다리잖아요.',
        next: '어제 5% 한테 열어 둔 거, 밤 11시에 에러가 조금 떠서 스위치만 껐어요. 1분 걸림 ㅋㅋ 대신 주말 내내 폰만 봤어요.',
        after:
          '스위치 덕에 문제를 5% 에서 멈췄고, 고쳐서 월요일에 다 열었어요. 하루 먼저 배운 셈이죠. 대신 누군가는 주말에 지켜봐야 했어요.',
        other: '오늘 조금만 열었다면 문제를 하루 먼저 찾았을 거예요. 대신 누군가 주말에 그래프를 봐야 했겠죠.',
        fits: '끄는 스위치와 지켜볼 사람이 있을 때',
        costs: '스위치 코드가 늘고, 다 연 뒤에는 지워야 한다',
      },
      {
        id: 'monday',
        label: '월요일 오전에 내보낸다',
        who: 'yuna',
        why: '문제가 나면 고칠 사람이 자리에 있어야 해요. 월요일 오전이면 모두 있고, 하루 종일 지켜볼 수 있어요.',
        next: '주말은 조용했어요. 월요일 배포 순서와 되돌리는 방법을 문서로 적어 뒀어요. 같이 확인해요.',
        after:
          '월요일 10시에 배포했고 10시 20분에 에러를 봤어요. 다 같이 있어서 30분 만에 고쳤어요. 대신 고객은 사흘을 더 기다렸어요.',
        other: '월요일까지 기다렸다면 모두 있는 자리에서 30분이면 고쳤을 거예요. 고객은 사흘을 더 기다렸겠지만요.',
        fits: '끌 방법이 없거나, 문제가 나면 여러 사람이 필요할 때',
        costs: '고객이 며칠 더 기다리고, 배울 기회도 늦어진다',
      },
    ],
    check: {
      ask: '이번엔 결제 표의 구조를 바꾸는 배포예요. 스위치로 끌 수 없고, 되돌리려면 데이터팀도 필요해요.',
      right: 1,
      because: '바로 끌 수 없는 변경은 고칠 사람이 모두 있을 때 해요. 표 구조는 스위치로 되돌아오지 않아요.',
    },
    habit: '언제 배포할까보다 "잘못되면 몇 분 만에, 누가 되돌리나" 를 먼저 묻는다.',
  },
  {
    id: 'rollback',
    title: '되돌릴까, 고칠까',
    rank: 'junior',
    ask: '방금 배포한 뒤로 주문의 10% 가 실패하고 있어요. 원인은 한 줄짜리 같아 보여요.',
    ways: [
      {
        id: 'back',
        label: '일단 이전 버전으로 되돌린다',
        who: 'taesik',
        why: '되돌리기, 2분. 이전 버전은 어제까지 됐어요. 원인은 그다음.',
        next: '2분 만에 돌아왔어요. 원인은 오후에 찾았고요. 한 줄이 아니라 두 군데였어요.',
        after: '실패한 주문은 2분 치. 같이 나간 다른 기능도 내려가서, 그건 이틀 뒤에 다시 냈어요.',
        other: '되돌렸으면 2분. 대신 같이 나간 다른 기능도 내려갔겠죠.',
        fits: '이전 버전으로 바로 돌아갈 수 있을 때 (거의 언제나 먼저)',
        costs: '함께 나간 멀쩡한 기능도 같이 내려간다',
      },
      {
        id: 'fix',
        label: '한 줄을 고쳐 새로 내보낸다',
        who: 'park',
        why: '원인이 뻔히 보여요. 한 줄 고쳐서 내보내면 다른 기능도 안 내려도 되고요. 10분이면 될 듯?',
        next: '한 줄인 줄 알았는데 두 군데였어요 ㅋㅋ… 두 번 배포해서 40분 걸렸어요. 웃을 일은 아니죠',
        after: '고치는 데 40분이 걸렸고 그동안 주문이 계속 실패했어요. 다른 기능은 그대로 살아 있었고요.',
        other: '바로 고쳤으면 다른 기능은 살렸겠지만, 원인이 두 군데라 40분은 걸렸을 거예요.',
        fits: '되돌릴 수 없는 변경 (표 구조, 이미 새 모양으로 쌓인 데이터) 일 때',
        costs: '짐작이 틀리면 그 시간만큼 장애가 길어진다',
      },
    ],
    check: {
      ask: '배포하면서 표의 칸 하나를 지웠어요. 이전 버전은 그 칸이 없으면 켜지지 않아요. 지금 에러가 나고 있어요.',
      right: 1,
      because:
        '이전 버전이 켜지지 않으니 되돌릴 수 없어요. 이럴 때는 앞으로 고쳐요. 그래서 칸을 지우는 일은 따로, 나중에 해요.',
    },
    habit: '장애 중에는 원인보다 복구가 먼저다. 배포 전에 "이전 버전으로 돌아갈 수 있나" 를 확인해 둔다.',
  },
  {
    id: 'bad-rows',
    title: '깨진 백 줄',
    rank: 'junior',
    ask: '새벽 적재에 날짜가 깨진 줄이 백 개쯤 섞여 있어요. 전체는 십만 줄이에요. 멈출까요, 계속할까요?',
    ways: [
      {
        id: 'stop',
        label: '적재를 멈추고 원인부터 본다',
        who: 'sungho',
        why: '틀린 숫자가 나가는 것보다 늦는 게 나아요… 한번 나간 숫자는 회수가 안 되거든요.',
        next: '아침 리포트가 두 시간 늦었어요. 문의를 여섯 통 받았고요. 그래도 숫자는 다 맞았어요. 보리차 한 잔 했어요…',
        after: '원인은 앱 한 버전의 날짜 모양이었어요. 리포트는 늦었지만 틀린 숫자는 하나도 안 나갔어요.',
        other: '멈췄다면 리포트는 두 시간 늦었겠지만, 빠진 줄이 있는 숫자는 나가지 않았을 거예요.',
        fits: '정산 · 급여처럼 한 줄만 빠져도 안 되는 숫자일 때',
        costs: '깨진 백 줄 때문에 멀쩡한 십만 줄도 늦는다',
      },
      {
        id: 'aside',
        label: '깨진 줄만 따로 빼고 계속한다',
        who: 'jiyoon',
        why: '깨진 줄은 옆 표에 이유와 함께 모아 두고, 나머지는 제시간에 내보내요! 고친 뒤 그 줄만 다시 넣으면 돼요. 멱등하게요!',
        next: '리포트는 제시간에 나갔어요! 옆 표에 모인 98줄은 오늘 고쳐서 다시 넣을게요. 리포트 밑에 "98줄 처리 중" 도 적었어요.',
        after: '98줄을 고쳐서 다시 넣었더니 매출이 0.1% 올라갔어요. 미리 적어 둔 덕에 아무도 놀라지 않았어요!',
        other: '따로 뺐다면 리포트는 제시간에 나갔을 거예요! 대신 나중에 숫자가 0.1% 바뀐다고 미리 알려야 했겠죠.',
        fits: '조금 빠져도 흐름을 보는 데 괜찮은 숫자일 때',
        costs: '빠진 줄을 세고, 알리고, 다시 넣는 일을 꼭 해야 한다',
      },
    ],
    check: {
      ask: '이번엔 직원 급여를 계산하는 적재예요. 300명 중 2명의 줄이 깨졌어요.',
      right: 0,
      because: '두 명의 급여가 빠진 채 나가면 안 돼요. 하나도 빠지면 안 되는 숫자는 멈추고 고쳐요.',
    },
    habit: '깨진 줄을 조용히 버리지 않는다. 멈추거나, 이유와 함께 모아 두고 몇 줄인지 알린다.',
  },
  {
    id: 'slow-page',
    title: '느린 화면을 빠르게',
    rank: 'mid',
    ask: '역 순위 화면이 3초 걸려요. 하루에 만 번쯤 열리고, 순위는 한 시간에 한 번 바뀌어요.',
    ways: [
      {
        id: 'index',
        label: '색인을 만들어 쿼리를 빠르게 한다',
        who: 'sungho',
        why: '느린 까닭부터 고치는 게 순서예요. 색인 하나면 0.2초쯤으로 줄어요. 새로 돌볼 것도 안 생기고요.',
        next: '색인을 넣었더니 0.2초예요. 쓰기가 아주 조금 느려졌는데 티는 안 나요. 디스크는 1GB 더 써요…',
        after: '3초가 0.2초가 됐어요. 숫자는 늘 지금 것이고요. 색인이 하나 늘어서 쓸 때마다 그것도 고쳐요.',
        other: '색인이었다면 0.2초쯤이었을 거예요. 대신 늘 지금 숫자가 보이고, 돌볼 것도 안 늘고요.',
        fits: '쿼리가 표를 통째로 읽고 있을 때 (먼저 볼 것)',
        costs: '쓰기가 조금 느려지고 디스크를 더 쓴다',
      },
      {
        id: 'cache',
        label: '결과를 Redis 에 담아 둔다',
        who: 'jaehyun',
        why: '음… 순위는 한 시간에 한 번만 바뀌죠. 같은 답을 만 번 계산할 필요가 없어요. 담아 두고 꺼내 쓰면 돼요.',
        next: '0.01초가 됐어요. 음… 그런데 순위가 바뀐 뒤 몇 분은 옛 순위가 보였어요. TTL 을 줄였어요.',
        after:
          '화면은 아주 빨라졌어요. 대신 TTL 을 정하고, 순위가 바뀔 때 지우는 코드가 늘었죠. 첫 손님은 여전히 3초고요.',
        other: '음… 담아 뒀다면 0.01초. 대신 옛 숫자가 잠깐 보이는 것과, 언제 지울지를 떠안았겠죠.',
        fits: '쿼리를 다 줄이고도 무겁고, 조금 옛 숫자여도 될 때',
        costs: '옛 숫자가 보일 수 있고, 언제 버릴지를 정해야 한다',
      },
    ],
    check: {
      ask: '이번엔 재고 수를 보여 주는 화면이에요. 표를 통째로 읽고 있고, 1초 전 숫자만 보여도 품절인 물건이 팔려요.',
      right: 0,
      because: '옛 숫자를 보여 주면 안 되고, 통째로 읽는 까닭부터 고칠 수 있어요. 색인이 먼저예요.',
    },
    habit: 'EXPLAIN 으로 느린 까닭을 먼저 본다. 캐시는 까닭을 고친 뒤에도 무거울 때 더한다.',
  },
  {
    id: 'debt',
    title: '지저분한 코드 위의 새 기능',
    rank: 'mid',
    ask: '알림 기능을 넣어야 하는데, 넣을 자리의 코드가 엉켜 있어요. 테스트도 없고요. 마감은 다음 주예요.',
    ways: [
      {
        id: 'clean',
        label: '이틀 정리하고 나서 넣는다',
        who: 'angel',
        why: '테스트부터 붙이고 정리하면, 기능은 하루면 들어가요. 지금 얹으면 다음 사람이 두 배로 힘들어져요.',
        next: '정리하다가 숨어 있던 버그를 하나 찾았어요. 테스트를 붙인 덕분이에요. 일정은 조금 빠듯해졌어요.',
        after: '마감 날 아침에 딱 맞춰 끝났어요. 여유는 없었지만, 어제 온 비슷한 요청은 반나절 만에 됐어요.',
        other: '먼저 정리했다면 마감이 빠듯했겠지만, 다음 요청은 반나절이면 됐을 거예요.',
        fits: '그 자리를 앞으로도 자주 고칠 때',
        costs: '눈에 보이는 기능이 늦어지고, 정리가 끝없이 커질 수 있다',
      },
      {
        id: 'ship',
        label: '먼저 넣고, 빚을 적어 둔다',
        who: 'devil',
        why: '마감이 먼저야. 돌아가게 넣고, 정리할 건 티켓으로 남겨. 대신 진짜로 갚아.',
        next: '기능 나갔다. 고객 반응 좋더라. 티켓은 만들었지? 다음 주 첫 일로 넣어 둬.',
        after: '이틀 일찍 나갔고 반응도 봤지. 어제 온 비슷한 요청은 이틀 걸렸다. 그게 이자야. 이번 주에 갚아.',
        other: '먼저 넣었으면 이틀 빨리 고객 반응을 봤겠지. 대신 다음 요청 때 이자를 냈을 거고.',
        fits: '날짜가 정해져 있거나, 그 기능이 남을지 모를 때',
        costs: '다음에 고칠 때마다 이자를 내고, 적어 두지 않으면 잊는다',
      },
    ],
    check: {
      ask: '두 주만 쓰고 내릴 이벤트 화면이에요. 넣을 자리의 코드가 지저분해요.',
      right: 1,
      because: '곧 지울 코드를 위해 이틀을 정리하는 건 아까워요. 넣고, 내릴 날을 티켓에 적어요.',
    },
    habit: '빚을 질 수는 있다. 단, 무엇을 왜 미뤘고 언제 갚을지 티켓에 적는다.',
  },
  {
    id: 'raw',
    title: '원본을 남길까, 다듬어 넣을까',
    rank: 'mid',
    ask: '새 앱 이벤트를 쌓기 시작해요. 하루 5GB 예요. 그대로 다 저장할지, 필요한 칸만 뽑아 넣을지 정해야 해요.',
    ways: [
      {
        id: 'raw',
        label: '원본을 그대로 쌓고 나중에 다듬는다',
        who: 'haneul',
        why: '지금은 뭐가 필요할지 다 몰라요! 원본만 있으면 언제든 다시 뽑을 수 있어요. 저장소는 싸고요.',
        next: '기획팀이 갑자기 "배터리 상태별로도 볼 수 있어요?" 하셨는데 원본에 있었어요! 바로 뽑아 드림!',
        after:
          '원본 덕에 새 질문에 지난달 치까지 답했어요! 대신 쓰는 사람마다 다듬는 쿼리가 달라서, 다듬은 표를 하나 따로 만들었어요.',
        other:
          '원본을 남겼다면 새 질문에 지난 데이터로도 답할 수 있었어요! 대신 저장소가 늘고 다듬는 층이 또 필요했겠죠.',
        fits: '무엇을 물을지 아직 모를 때 (ELT)',
        costs: '저장소가 늘고, 다듬은 표를 따로 관리해야 한다',
      },
      {
        id: 'shaped',
        label: '필요한 칸만 다듬어 넣는다',
        who: 'bora',
        why: '원본에는 기기 번호와 위치가 들어 있어요. 필요 없는 개인정보는 처음부터 안 담는 게 제일 안전해요.',
        next: '개인정보 점검을 5분 만에 통과했어요. 담지 않은 건 샐 수도 없으니까요. 기획팀이 배터리 칸을 물어봤는데, 그건 없네요.',
        after: '표가 작고 빠르고, 점검도 쉬웠어요. 대신 배터리 칸은 오늘부터만 쌓여요. 지난달 것은 되살릴 수 없어요.',
        other: '다듬어 넣었다면 표는 작고 점검도 쉬웠을 거예요. 대신 안 담은 칸의 지난 기록은 영영 없고요.',
        fits: '쓸 곳이 정해져 있거나, 담으면 안 되는 것이 섞여 있을 때 (ETL)',
        costs: '버린 칸은 되살릴 수 없다',
      },
    ],
    check: {
      ask: '병원 예약 데이터예요. 주민등록번호와 병명이 섞여 있고, 필요한 건 날짜별 예약 수뿐이에요.',
      right: 1,
      because: '쓸 곳이 정해져 있고 담으면 위험한 것이 섞여 있어요. 필요한 칸만 뽑아 넣어요.',
    },
    habit: '원본을 남길 때는 개인정보를 가리고 버릴 날을 정한다. 다듬어 넣을 때는 무엇을 버렸는지 적는다.',
  },
  {
    id: 'realtime',
    title: '실시간이 꼭 필요한가',
    rank: 'senior',
    ask: '매출 현황판을 만들어 달래요. "실시간으로요" 라는 말과 함께요. 하루 한 번 도는 배치는 이미 있어요.',
    ways: [
      {
        id: 'stream',
        label: 'Kafka 로 바로바로 흘려보낸다',
        who: 'jiyoon',
        why: '주문이 생길 때마다 이벤트를 보내면 몇 초 안에 보여요! 나중에 이상 거래를 잡는 데도 같은 흐름을 쓸 수 있어요.',
        next: '현황판이 5초마다 움직여요! 새벽에 lag 알림이 한 번 와서 일어나긴 했어요. 컨슈머 하나가 멈췄더라고요.',
        after: '이상 거래도 같은 흐름으로 잡기 시작했어요! 대신 lag 과 중복을 지켜볼 당번이 필요해졌어요.',
        other: '흘려보냈다면 몇 초 안에 보이고 이상 거래에도 썼을 거예요! 대신 밤에도 지켜볼 것이 늘었겠죠.',
        fits: '몇 초 안에 무언가를 해야 할 때 (이상 거래, 재고)',
        costs: '밤에도 지켜볼 것이 늘고, 순서 · 중복을 다뤄야 한다',
      },
      {
        id: 'batch',
        label: '배치를 10분마다 돌린다',
        who: 'haneul',
        why: '"실시간" 이 몇 초인지 여쭤봤더니 회의 때만 보신대요! 그럼 있는 배치를 10분마다 돌리면 충분해요.',
        next: '하루 만에 끝났어요! 대표님이 10분 전 숫자면 충분하다고 하셨어요. 새로 띄운 서버도 없고요.',
        after: '새로 돌볼 것이 하나도 없어요! 대신 이상 거래를 바로 잡고 싶다는 말이 나오면 그땐 다시 만들어야 해요.',
        other: '배치였다면 하루 만에 끝나고 새로 돌볼 것도 없었을 거예요! 몇 초가 급한 일에는 못 썼겠지만요.',
        fits: '사람이 보고 천천히 정하는 숫자일 때',
        costs: '몇 초 안에 움직여야 하는 일에는 쓸 수 없다',
      },
    ],
    check: {
      ask: '훔친 카드로 연달아 결제하는 것을 막고 싶대요. 두 번째 결제 전에 멈춰야 해요.',
      right: 0,
      because: '10분 뒤에 알면 이미 늦어요. 몇 초 안에 막아야 하는 일에는 흐름이 필요해요.',
    },
    habit: '"실시간" 이라는 말을 들으면 "몇 초 늦으면 무슨 일이 생기나요?" 부터 묻는다.',
  },
  {
    id: 'build-buy',
    title: '만들까, 가져다 쓸까',
    rank: 'senior',
    ask: '배치 작업이 마흔 개로 늘어서 순서와 재시도를 관리할 도구가 필요해요. 직접 만들지, 있는 것을 쓸지 정해 주세요.',
    ways: [
      {
        id: 'own',
        label: '우리에게 맞게 작게 만든다',
        who: 'park',
        why: '우리한테 필요한 건 순서랑 재시도뿐이에요. 300줄이면 돼요. 큰 도구는 배우는 데만 2주라…',
        next: '사흘 만에 돌아가요! 근데 유나 선임님이 "지난 실행을 다시 돌리려면요?" 하셔서 200줄 더 쓰는 중 ㅋㅋ',
        after: '딱 우리 일에 맞고 가벼워요. 근데 화면, 알림, 다시 돌리기… 하나씩 다 우리가 만들게 되더라고요.',
        other: '작게 만들었으면 사흘이면 돌았을 거예요. 근데 화면이랑 알림이랑 하나씩 다 우리 몫이 됐겠죠 ㅋㅋ',
        fits: '필요한 것이 작고, 우리만의 일일 때',
        costs: '고치고 문서 쓰고 가르치는 일이 모두 우리 몫이 된다',
      },
      {
        id: 'tool',
        label: 'Airflow 를 가져다 쓴다',
        who: 'yuna',
        why: '순서, 재시도, 지난 실행 다시 돌리기, 화면까지 이미 있어요. 새로 온 사람도 배운 적이 있을 거고요.',
        next: '설치하고 작업 다섯 개를 옮겼어요. 배우는 데 시간이 드네요. 문서는 제가 정리하고 있어요.',
        after:
          '2주 만에 마흔 개를 다 옮겼어요. 실패한 날만 골라 다시 돌리는 게 버튼 하나예요. 대신 서버 하나를 더 돌봐요.',
        other: '가져다 썼다면 2주는 배우고 옮겼을 거예요. 대신 다시 돌리기와 화면은 처음부터 있었고요.',
        fits: '많은 회사가 똑같이 겪는 문제일 때',
        costs: '배우는 시간이 들고, 그 도구의 방식과 판올림을 따라야 한다',
      },
    ],
    check: {
      ask: '로그인 비밀번호를 안전하게 저장하는 코드가 필요해요.',
      right: 1,
      because: '누구나 겪는 문제이고 틀리면 크게 다쳐요. 비밀번호 저장은 검증된 것을 가져다 써요.',
    },
    habit: '만들기 전에 세 가지를 센다: 만드는 시간, 앞으로 고칠 시간, 만든 사람이 떠난 뒤.',
  },
]

/** In the order they come: the first one the rank allows. */
const later = (...ids: string[]) => ids.map((id) => lateForks.find((f) => f.id === id)!)
export const forks: Fork[] = [
  ...firstForks.slice(0, 5),
  ...later('alert'),
  ...firstForks.slice(5, 6),
  ...later('deadline', 'backfill', 'split'),
  ...firstForks.slice(6, 7),
  ...later('who-does', 'soft-delete', 'tell-when', 'scale'),
  ...firstForks.slice(7),
]

export { hellForks }
const everyFork = [...forks, ...hellForks]
export const forkById: Record<string, Fork> = Object.fromEntries(everyFork.map((f) => [f.id, f]))
export const forkScene = (id: string) => `fork-${id}`
export const forkEnd = (id: string) => `fork-${id}-after`

const inHell = (f: Fork) => hellForks.includes(f)
const yes = (f: Fork, { who }: Way) =>
  who === 'devil' ? '좋아. 그렇게 가자.' : inHell(f) ? '그럼 그쪽으로. 적어 둬요.' : '좋아요. 그렇게 해 봐요.'
const quiz = (f: Fork, { who }: Way) =>
  who === 'devil'
    ? '하나 묻자. 이럴 땐 어느 쪽이야?'
    : inHell(f)
      ? '하나 물을게요. 이럴 땐 어느 쪽이에요?'
      : '그럼 이럴 땐 어느 쪽이 맞을까요?'

function askScene(f: Fork): SceneDef {
  const [a, b] = f.ways
  const pick = (w: Way): { id: string; label: string; then: SceneStep[] } => ({
    id: w.id,
    label: w.label,
    then: [{ say: w.who, text: yes(f, w), mood: 'smile' }],
  })
  return {
    id: forkScene(f.id),
    title: f.title,
    steps: [
      { place: 'meetingRoom' },
      { enter: 'player', at: 'center' },
      { enter: a.who, at: 'left', from: 'left' },
      { enter: b.who, at: 'right', from: 'right' },
      { say: a.who, text: f.ask },
      { say: a.who, text: a.why },
      { say: b.who, text: b.why },
      { choose: [pick(a), pick(b)] },
    ],
  }
}
function endScene(f: Fork, picked?: string): SceneDef {
  const took = f.ways.find((w) => w.id === picked) ?? f.ways[0]
  const not = f.ways.find((w) => w !== took)!
  const { ask, right, because } = f.check
  return {
    id: forkEnd(f.id),
    title: `${f.title} · 그 뒤`,
    steps: [
      { place: 'pantry' },
      { enter: 'player', at: 'center' },
      { enter: took.who, at: 'left', from: 'left' },
      { enter: not.who, at: 'right', from: 'right' },
      { say: took.who, text: took.after },
      { say: not.who, text: not.other },
      { say: took.who, text: quiz(f, took) },
      { say: took.who, text: ask },
      {
        choose: f.ways.map((w, i) => ({
          id: i === right ? 'right' : 'wrong',
          label: w.label,
          then: [{ say: not.who, text: because, mood: i === right ? ('smile' as const) : ('neutral' as const) }],
        })),
      },
    ],
  }
}

export const forkCutscenes: CutsceneEntry[] = everyFork.flatMap((f) => {
  const people = f.ways.map((w) => w.who)
  return [
    {
      id: forkScene(f.id),
      group: 'fork' as const,
      title: f.title,
      place: 'meetingRoom' as const,
      people,
      make: () => askScene(f),
    },
    {
      id: forkEnd(f.id),
      group: 'fork' as const,
      title: `${f.title} · 그 뒤`,
      place: 'pantry' as const,
      people,
      make: (arg?: string) => endScene(f, arg),
    },
  ]
})
