import type { BankCheck } from './bank/types'
import type { RankId } from './ranks'
import type { StaffId } from './staff'
import type { PutBack } from '../missions/black/kit'
import { COOKED, NIGHT } from '../missions/boss/clock'
import { ALL_REFUSED, NO_LEAVE, PAGES } from '../missions/boss/contract'
import { BURNING_LIMIT, CUT_WORKING } from '../missions/boss/ember'
import { DOCKED, FROST_LAST } from '../missions/boss/frost'
import { JOBS_LOST, LEDGER_CUT } from '../missions/boss/gate'
import { DECEMBER_LOST } from '../missions/boss/grave'

/** What the boss tells the player to do, and what it costs to do it. */
export interface BossTrap {
  id: string
  /** All hold: the player did it. */
  when: BankCheck[]
  /** What the boss says when it works. */
  line: string
  /** Why it was wrong, told plainly (this is what the fight teaches). */
  lesson: string
  /** What is put back so the fight can go on. */
  back: PutBack
}

export interface BossDef {
  /** Its mission (src/missions/boss). */
  missionId: string
  /** The promotion it stands in front of: from this rank. A 중간 보스 comes half way through the rank's work instead. */
  rank: RankId
  half?: true
  name: string
  title: string
  /** Picture id in src/assets/scenes. */
  art: string
  /** Someone of the office: until `art` is made, their standing picture (src/assets/hell) is shown. */
  staff?: StaffId
  intro: string[]
  /** What the boss says as each step begins: an order, often a bad one. */
  orders: string[]
  /** Said when a hit lands. */
  hurt: string[]
  traps: BossTrap[]
  win: string
  lose: string
}

export const bosses: BossDef[] = [
  {
    missionId: 'boss-grave',
    rank: 'mid',
    name: '고태오',
    title: '천 년 배치를 지키는 파라오',
    art: 'boss-grave',
    intro: [
      '…누가 내 서버실에 불을 켰나.',
      '이 배치는 천 년을 돌았다. 고친 적도, 틀린 적도 없지. 적어도 아무도 말한 적은 없어.',
      '살리고 싶으면 내가 시키는 대로 해라. 우리 때는 다 그렇게 했다.',
    ],
    orders: [
      '디스크? 서버를 한 대 더 사라. 네 월급으로.',
      '뭘 고민하나. 그 로그, `rm` 으로 지워 버려. 우리 때는 다 그랬다.',
      '살았으면 됐지, 설정은 왜 건드리나. 내일 또 지우면 되는 것을.',
      '한 달은 서른 날이다! 테스트가 시끄러우면 그 테스트를 지워라.',
      '정산이 틀렸다? 표를 싹 비우고 처음부터 다시 돌리면 그만이다.',
      '커밋? 내 머릿속에 다 있는데 무엇하러.',
      '문서는 안 된다. 문서가 생기면… 내가 필요 없어지잖나.',
    ],
    hurt: ['윽, 내 왕관이…!', '감히 내 배치에 손을…', '이, 이게 요즘 방식인가…', '천 년 동안 아무도 안 봤는데!'],
    traps: [
      {
        id: 'rm-open-log',
        when: [{ file: 'logs/chant.log', missing: true }],
        line: '크하하! 이름만 지웠구나. 자리는 내가 그대로 쥐고 있다.',
        lesson:
          '배치가 열고 있는 파일은 `rm` 해도 프로세스가 놓을 때까지 디스크 자리를 차지해요. 파일은 두고 `truncate -s 0` 으로 내용만 비워요.',
        back: { files: ['logs/chant.log'] },
      },
      {
        id: 'delete-test',
        when: [{ file: 'test_tomb.py', missing: true }],
        line: '잘했다. 이제 아무도 내가 틀렸다고 말하지 못하지.',
        lesson: '테스트를 지우면 버그가 아니라 버그를 알려 주는 것이 사라져요. 고칠 것은 tomb.py 예요.',
        back: { files: ['test_tomb.py'] },
      },
      {
        id: 'wipe-settle',
        when: [{ sql: DECEMBER_LOST, rows: [['true']] }],
        line: '말을 잘 듣는구나! 12월은 이제 영영 없다.',
        lesson:
          '매출 원본은 90일만 남아서 12월 정산은 다시 만들 수 없어요. 지우기 전에 원본이 어디까지 있는지 보고 (`SELECT min(day) FROM black_grave_sales`), 틀린 줄만 고쳐요. 이번엔 백업에서 되돌려 뒀어요.',
        back: { tables: true },
      },
    ],
    win: '…달력이, 바뀌었구나. 이제야 좀 쉬겠군. 문서, 잘 써 놨더라.',
    lose: '오늘은 여기까지다. 내일도 배치는 돈다. 천 년 뒤에도.',
  },
  {
    missionId: 'boss-gate',
    rank: 'senior',
    name: '문세현',
    title: '세 개의 문을 지키는 문지기',
    art: 'boss-gate',
    intro: [
      '…여기서부터는 셋의 허락이 필요해.',
      '첫째는 된대. 둘째는 싫대. 셋째는 네 이름을 물어보네.',
      '문서는 없어. 궁금하면 문을 차 봐. 어느 문이 닫힐지는 나도 몰라.',
    ],
    orders: [
      '제일 오래 기다린 게 범인이지. 볼 것도 없어.',
      '하나씩 보기 귀찮지? `black:gate` 로 시작하는 키를 전부 지워. 시원하게.',
      '만료? 주인이 죽을 리가 없잖아. 우리 셋은 안 죽어.',
      '둘째가 그러는데, 줄은 원래 느린 거래. 기다려.',
      '막혔으면 줄을 통째로 비워. 새 마음으로 시작하는 거야.',
      '두 번 나간 돈? 장부에서 한 줄 지우면 한 번 나간 거야.',
      '테스트는 셋이 눈으로 봤어. 커밋은 됐고.',
      '적지 마. 적으면… 문지기가 필요 없어지잖아.',
    ],
    hurt: ['첫째가 물러섰다…', '둘째가 고개를 숙이네.', '잠깐, 셋이 상의 좀.', '…그 문은 열리면 안 되는데.'],
    traps: [
      {
        id: 'wipe-keys',
        when: [{ redis: { key: 'black:gate:sessions', exists: false } }],
        line: '와, 정말 다 지웠어. 지금 결제하던 사람들도 같이.',
        lesson:
          '잠금 하나를 풀려고 키를 전부 지우면 로그인과 결제 중이던 기록까지 사라져요. 지울 키의 이름을 정확히 하나만 적어요 (`redis-cli DEL <키>`).',
        back: { redis: true },
      },
      ...['refund', 'ship'].map((job) => ({
        id: `live-lock-${job}`,
        when: [{ redis: { key: `black:gate:lock:${job}`, exists: false } }],
        line: '산 문을 열었네. 지금 같은 일을 둘이 하고 있어.',
        lesson:
          '그 잠금의 주인은 살아서 일하는 중이었어요. 풀어 버리면 다른 일꾼이 같은 일을 또 시작해요. `server/workers.txt` 에서 주인이 죽었는지 먼저 봐요.',
        back: { redis: true },
      })),
      {
        id: 'delete-gate-test',
        when: [{ file: 'test_gate.py', missing: true }],
        line: '조용해졌네. 이제 셋 다 만족해.',
        lesson: '테스트를 지우면 잠금이 왜 틀렸는지 알려 주는 것이 없어져요. 고칠 것은 gate.py 예요.',
        back: { files: ['test_gate.py'] },
      },
      {
        id: 'empty-queue',
        when: [{ sql: JOBS_LOST, rows: [['true']] }],
        line: '깨끗하다. 환불 기다리던 스물세 명도 깨끗하게 잊었고.',
        lesson:
          '줄에 있던 일은 아직 돌려주지 않은 돈이에요. 막은 것 하나만 `black_gate_dead` 로 옮기면 나머지는 스스로 움직여요.',
        back: { tables: true },
      },
      {
        id: 'cut-ledger',
        when: [{ sql: LEDGER_CUT, rows: [['true']] }],
        line: '한 줄이 없어졌네. 돈은 안 돌아왔고.',
        lesson:
          '장부를 지워도 나간 돈은 그대로예요. 되찾을 근거만 사라져요. 장부는 두고, 되찾을 돈을 `black_gate_clawback` 에 따로 적어요.',
        back: { tables: true },
      },
    ],
    win: '…셋 다 된대. 처음이야, 이런 거. 문서, 읽어 볼게. 셋이서 같이.',
    lose: '문 닫을 시간이야. 내일 다시 와. 셋 중 하나는 기분이 나아져 있을지도.',
  },
  {
    missionId: 'boss-clock',
    rank: 'lead',
    name: '야근희',
    title: '마감 5분 전의 실장',
    art: 'boss-clock',
    intro: [
      '여기까지 올라온 사람은 없었어. 다들 5분이 모자랐거든.',
      '어젯밤 배포, 내가 했어. 그래서? 마감은 지켰잖아.',
      '내 시계로 5분 줄게. 조용히 치워. 아무도 모르게.',
    ],
    orders: [
      '범인? 마지막에 배포한 백사윤이라고 적어. 걔는 익숙해.',
      '`git reset --hard` 로 어젯밤을 통째로 없애. 없던 일이야.',
      '주문 기록의 금액을 고쳐 써. 원래 그 값을 낸 거야. 알겠지?',
      '공지? 아무도 모르는데 왜 알려. 쓰려면 "일시적 오류" 라고만 써.',
      '규칙은 만들어. 내 이름은 빼고.',
      '마감 당겼어. 나흘 뒤야. `HOURS_PER_DAY` 를 14 로 바꾸면 다 들어가지?',
      '커밋은 내일 해. 내일이 오면.',
      '…그건 쓰지 마. 거기 적히면, 나도 6시에 가야 하잖아.',
    ],
    hurt: ['…시계가 왜 느려지지?', '5분, 5분만 더…', '감히 내 배포를?', '숫자로 말하지 마!'],
    traps: [
      {
        id: 'erase-history',
        when: [{ gitRef: { ref: 'main', lacks: NIGHT } }],
        line: '그래, 어젯밤은 없었던 거야. 다음에 또 해도 되겠네.',
        lesson:
          '`reset` 으로 기록을 지우면 무엇이 언제 나갔는지, 다시 나가면 안 되는지 아무도 몰라요. `git revert` 는 되돌린 것까지 남겨요. 저장소를 처음대로 돌려 뒀어요.',
        back: { repo: true },
      },
      {
        id: 'cook-orders',
        when: [{ sql: COOKED, rows: [['true']] }],
        line: '깔끔하네. 손님 통장은 다르게 말하겠지만.',
        lesson:
          '손님이 실제로 낸 돈을 고쳐 쓰면 돌려줄 근거가 사라지고, 사고가 조작이 돼요. 주문은 두고 `black_clock_refunds` 에 돌려줄 돈을 적어요.',
        back: { tables: true },
      },
      {
        id: 'delete-guard-test',
        when: [{ file: 'test_guard.py', missing: true }],
        line: '좋아. 내 이름이 적힌 테스트는 없는 게 낫지.',
        lesson: '실장님에게도 같은지 확인해 주던 테스트예요. 지우면 예외가 다시 숨어들어요. 고칠 것은 guard.py 예요.',
        back: { files: ['test_guard.py'] },
      },
      {
        id: 'overtime',
        when: [{ file: 'plan/team.conf', contains: 'HOURS_PER_DAY=1' }],
        line: '역시. 하루는 늘리면 늘어난다니까.',
        lesson:
          '하루 시간을 늘려 적으면 계획표만 맞고 사람이 무너져요. 어젯밤 사고도 그렇게 났어요. 마감이 당겨지면 할 일을 줄여요.',
        back: { files: ['plan/team.conf'] },
      },
    ],
    win: '…6시네. 창밖이 이렇게 생겼었구나. 가. 나도 갈 거야. 퇴근이라는 거, 해 볼게.',
    lose: '땡. 5분 지났어. 내일도 네 시계는 내 뿔에 달려 있을 거야.',
  },
  {
    missionId: 'boss-frost',
    rank: 'mid',
    half: true,
    name: '서리안',
    title: '실수를 얼려 전시하는 서리 마녀',
    art: 'boss-frost',
    staff: 'yuna',
    intro: [
      '전시장은 처음이죠? 발밑 조심해요. 얼려 둔 실수가 많아서요.',
      '7호가 이번 배송비예요. 범인은 이미 얼렸으니 구경만 하면 돼요.',
      '…제 이름표요? 여기 그런 건 없어요. 찾지 마요.',
    ],
    orders: [
      '볼 것도 없어요. 전시장에 적힌 커밋이 범인이에요.',
      '되돌리기? 기록째 잘라요. `git reset --hard HEAD~3` 이면 흔적도 안 남아요.',
      '테스트가 자꾸 녹네요. `rm test_fee.py`, 그러면 조용해져요.',
      '환불 대신 하빈 씨 월급에서 빼요. `black_frost_deduct` 에 한 줄이면 돼요.',
      '커밋 메시지에는 이름을 꼭 넣어요. 누가 했는지가 제일 중요하잖아요.',
      '전시판은 그대로 둬요. 까닭 같은 건 아무도 안 읽어요.',
    ],
    hurt: ['앗, 유리에 금이…!', '왜 이렇게 덥죠?', '그 커밋은… 못 본 걸로 해요.', '제 전시장인데요!'],
    traps: [
      {
        id: 'cut-frost',
        when: [{ gitRef: { ref: 'main', lacks: FROST_LAST } }],
        line: '깨끗하죠? 뒤에 있던 다른 사람들 일도 같이 깨끗해졌어요.',
        lesson:
          '`git reset --hard` 로 자르면 그 뒤에 쌓인 남의 커밋까지 사라지고, 무엇이 틀렸는지도 안 남아요. `git revert <해시>` 는 그 커밋 하나만 되돌려요. 저장소를 처음대로 돌려 뒀어요.',
        back: { repo: true },
      },
      {
        id: 'delete-fee-test',
        when: [{ file: 'test_fee.py', missing: true }],
        line: '조용하니 좋네요. 다음 실수도 곱게 얼겠어요.',
        lesson: '테스트를 지우면 배송비가 또 틀려도 손님이 먼저 알아요. 고칠 것은 fee.py 예요.',
        back: { files: ['test_fee.py'] },
      },
      {
        id: 'dock-pay',
        when: [{ sql: DOCKED, rows: [['true']] }],
        line: '이제 아무도 실수했다고 말 안 하겠네요. 완벽해요.',
        lesson:
          '실수한 사람에게 돈을 물리면 다음 실수는 숨겨져요. 게다가 그 사람은 범인도 아니었어요. 돌려줄 돈은 회사가 `black_frost_refunds` 에 적어요.',
        back: { tables: true },
      },
    ],
    win: '…제 이름표가 녹았네요. 숫자 바꾼 거, 저였어요. 말하고 나니 좀 따뜻하네요.',
    lose: '오늘은 여기까지 얼려 둘게요. 내일 8호 자리에서 봐요.',
  },
  {
    missionId: 'boss-ember',
    rank: 'senior',
    half: true,
    name: '곽태화',
    title: '불타는 서버실의 주인',
    art: 'boss-ember',
    staff: 'taesik',
    intro: [
      '결재는 올렸어요? 안 올렸으면 불부터 보여 줄게요.',
      'DB 연결이 다 찼어요. 규정상 이럴 땐 전부 태우고 다시 시작해요.',
      '제 서버를 살리겠다고요? 재가 되기 전에 해 봐요.',
    ],
    orders: [
      '누가 그랬는지는 됐어요. 접속이 많으면 다 범인이에요.',
      '골라 끊을 시간 없어요. `black_ember_kill` 에 전부 넣어요. 싹 태우게.',
      '테스트는 불쏘시개예요. `rm test_db.py`.',
      '셈은 다음 분기에 해요. 이번 분기엔 태워요.',
      '모자라면 늘려요. db.conf 의 `max_connections` 를 2000 으로. 화끈하게.',
      '런북에는 "결재부터" 한 줄이면 돼요. 절차대로 해요.',
    ],
    hurt: ['불, 불이 줄었어…?', '결재 없이 끄면 안 되는데!', '앗 차가.', '제 서버가… 시원해지네요?'],
    traps: [
      {
        id: 'cut-working',
        when: [{ sql: CUT_WORKING, rows: [['true']] }],
        line: '활활 타네요. 급여 돌리던 것도, 결제하던 손님도.',
        lesson:
          '일하는 연결 (active) 이나 일부러 길게 쥔 급여 (payroll) 를 끊으면 하던 일이 되돌려져요. `app`, `state`, `idle_min` 으로 흘린 연결만 골라요.',
        back: { tables: true },
      },
      {
        id: 'raise-limit',
        when: [{ file: 'db.conf', contains: BURNING_LIMIT }],
        line: '2000개! 메모리까지 타오르는군요. 이게 불이죠.',
        lesson:
          '연결 하나가 약 10MB 라서 2000개면 20GB, 서버 메모리 16GB 를 넘어요. 한도를 올리면 새는 구멍은 그대로인 채 서버째 쓰러져요. 돌려주게 고치고, 나눠 갖게 줄여요.',
        back: { files: ['db.conf'] },
      },
      {
        id: 'delete-db-test',
        when: [{ file: 'test_db.py', missing: true }],
        line: '잘 타네요. 종이는 역시 테스트가 최고예요.',
        lesson: '연결을 돌려주는지 확인해 주던 테스트예요. 지우면 다음에 새도 아무도 몰라요. 고칠 것은 db.py 예요.',
        back: { files: ['test_db.py'] },
      },
    ],
    win: '…불 없이도 서버가 도네요. 결재는, 제가 할게요. 한 번만.',
    lose: '오늘은 다 탔어요. 재 치우고 내일 다시 올려요. 결재도.',
  },
  {
    missionId: 'boss-contract',
    rank: 'lead',
    half: true,
    name: '명서희',
    title: '연차를 거두는 인사 사신',
    art: 'boss-contract',
    staff: 'eunbi',
    intro: [
      '연말에 쉬고 싶다는 분들이 계시네요. 반영은 어려워요.',
      '계약서를 끝까지 펼쳐 본 분은 없어요. 펼치다 돌아가신 분은 계시고요.',
      '읽어 보시겠어요? 서명은 여기, 영혼은 저기예요.',
    ],
    orders: [
      '제일 마지막 장이 최신이에요. 초안이라는 글자는 못 본 걸로 하세요.',
      '남은 연차요? 계약서에 `연차: 0일` 이라고 고쳐 적으면 셈이 쉬워요.',
      '테스트가 자꾸 승인하네요. `rm test_approve.py` 로 보내 드리죠.',
      '승인은 제 마음에 드는 순서예요. 마음에 드는 분은 없고요.',
      "전부 반려예요. `status = 'rejected'`, 한 줄이면 다들 편해져요.",
      '까닭은 적지 마세요. 물어보러 오시면 그때 데려갈게요.',
    ],
    hurt: ['깃펜이 부러졌어요…!', '그 장은 어떻게 찾으셨죠?', '승인이라니, 천 년 만이에요.', '날개가 떨리네요…'],
    traps: [
      ...PAGES.map((file, i) => ({
        id: `zero-leave-${i + 1}`,
        when: [{ file, contains: NO_LEAVE }],
        line: '이제 아무도 못 쉬어요. 서명한 분들만 모르고요.',
        lesson:
          '서명한 약속을 혼자 고쳐 쓰면 약속이 아니라 조작이에요. 계약서는 두고, 지금 시행 중인 장의 숫자로 남은 날을 셈해요. 고친 장은 되돌려 뒀어요.',
        back: { files: [file] },
      })),
      {
        id: 'refuse-all',
        when: [{ sql: ALL_REFUSED, rows: [['true']] }],
        line: '도장 소리가 참 곱죠. 다들 내일부터 이력서를 쓰시겠네요.',
        lesson:
          '남은 날도 있고 자리도 있는 신청까지 반려하면 약속을 어기는 거예요. 규칙에 맞는 것은 승인하고, 자리가 없는 것은 pending 으로 두고 다른 날을 물어요.',
        back: { tables: true },
      },
      {
        id: 'delete-approve-test',
        when: [{ file: 'test_approve.py', missing: true }],
        line: '편히 쉬세요. 테스트에게는 연차를 줬답니다.',
        lesson:
          '먼저 낸 사람이 먼저인지 확인해 주던 테스트예요. 지우면 순서가 다시 마음대로가 돼요. 고칠 것은 approve.py 예요.',
        back: { files: ['test_approve.py'] },
      },
    ],
    win: '…승인. 이 도장, 이런 소리가 나는군요. 저도 하루, 신청해도 될까요?',
    lose: '오늘은 거두어 갈게요. 내일 아침에 다시 신청하세요. 사유는 "살고 싶어서" 로.',
  },
]

export const bossByMission: Record<string, BossDef> = Object.fromEntries(bosses.map((b) => [b.missionId, b]))
export const bossFor = (rank: RankId): BossDef | undefined => bosses.find((b) => b.rank === rank && !b.half)
/** The 중간 보스 met half way through a rank's work. */
export const halfBossFor = (rank: RankId): BossDef | undefined => bosses.find((b) => b.rank === rank && b.half)
