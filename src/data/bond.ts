import type { StackId } from './stacks'
import type { StaffId } from './staff'

/**
 * 동료 호감도: how well the player gets on with each colleague (the two bosses have their own
 * affinity). Grows with work in their field, team dinners, answering their questions and chatting.
 */

export type CoworkerId = Exclude<StaffId, 'angel' | 'devil'>

export const coworkerIds: CoworkerId[] = [
  'cto',
  'park',
  'seojun',
  'yuna',
  'sungho',
  'haneul',
  'jaehyun',
  'jiyoon',
  'taesik',
  'bora',
  'eunbi',
]

export const isCoworker = (id: string): id is CoworkerId => (coworkerIds as string[]).includes(id)

/** Who on the team knows each stack best (daily missions and hard work in it make them like you). */
export const stackExpert: Record<StackId, CoworkerId> = {
  linux: 'taesik',
  git: 'yuna',
  sql: 'sungho',
  python: 'haneul',
  kafka: 'jiyoon',
  redis: 'jaehyun',
  mongo: 'jaehyun',
  duck: 'jiyoon',
  security: 'bora',
  leadership: 'cto',
}

/** A colleague's question in the messenger: pick the right answer and they remember it. */
export interface HelpRequest {
  id: string
  from: CoworkerId
  /** How they ask. */
  ask: string
  choices: string[]
  /** Index into `choices`. */
  answer: number
  /** Their reply to the right answer, and to a wrong one (with the right answer in it). */
  thanks: string
  wrong: string
}

export const helpRequests: HelpRequest[] = [
  {
    id: 'park-http-status',
    from: 'park',
    ask: '잠깐만요! 회원 조회 API에서 없는 회원을 찾으면 몇 번 상태 코드를 돌려주는 게 맞죠? 리뷰에서 의견이 갈려서요.',
    choices: ['200 에 빈 본문', '404 Not Found', '500 Internal Server Error'],
    answer: 1,
    thanks: '역시 404죠! 덕분에 리뷰 정리했어요. 고마워요.',
    wrong: '음, 찾아보니 없는 자원은 404가 맞대요. 그래도 같이 고민해 줘서 고마워요.',
  },
  {
    id: 'park-idempotent',
    from: 'park',
    ask: '결제 재시도 때문에 같은 요청이 두 번 들어와요. 두 번 받아도 결과가 한 번과 같게 만드는 걸 뭐라고 하죠?',
    choices: ['멱등성', '원자성', '가용성'],
    answer: 0,
    thanks: '맞다, 멱등성! 요청 키로 중복을 막아 볼게요.',
    wrong: '아, 멱등성이었어요. 이름이 생각 안 나서 한참 헤맸네요.',
  },
  {
    id: 'seojun-cache',
    from: 'seojun',
    ask: '선배님, 화면을 고쳤는데 제 브라우저에서만 옛날 화면이 떠요. 뭘 먼저 해 볼까요?',
    choices: ['서버를 다시 배포한다', '강력 새로고침으로 브라우저 캐시를 비운다', 'Vue를 다시 설치한다'],
    answer: 1,
    thanks: '캐시였어요! 강력 새로고침 하니까 바로 바뀌네요. 감사합니다!',
    wrong: '해 보다가 결국 캐시였어요. 강력 새로고침 하나로 끝나네요. 그래도 감사해요!',
  },
  {
    id: 'seojun-git-status',
    from: 'seojun',
    ask: '커밋하려는데 뭐가 바뀌었는지 헷갈려요. 지금 상태를 먼저 보려면요?',
    choices: ['git status', 'git push -f', 'git reset --hard'],
    answer: 0,
    thanks: 'git status! 박 대리님도 그거부터 보라고 하셨는데 또 까먹었어요. 감사합니다!',
    wrong: '앗, git status 였네요. 다른 거 쳤으면 큰일 날 뻔했어요.',
  },
  {
    id: 'yuna-force-push',
    from: 'yuna',
    ask: '누가 main에 force push 해서 커밋이 사라졌어요. 다시는 이런 일 없게 저장소에서 막으려면요?',
    choices: ['main 브랜치 보호 규칙을 건다', '모두에게 조심하라고 공지한다', 'main을 지우고 다시 만든다'],
    answer: 0,
    thanks: '보호 규칙으로 막아 둘게요. 사람 말고 규칙이 지켜야죠.',
    wrong: '공지는 금방 잊혀요. 브랜치 보호 규칙으로 막는 게 맞았어요.',
  },
  {
    id: 'yuna-rebase',
    from: 'yuna',
    ask: '리뷰 전에 커밋 다섯 개를 하나로 정리하고 싶대요. 어떤 걸 쓰라고 할까요?',
    choices: ['git rebase -i', 'git clone', 'git stash pop'],
    answer: 0,
    thanks: 'rebase -i 로 squash 하라고 알려 줄게요. 고마워요.',
    wrong: 'rebase -i 의 squash 였어요. 다음 리뷰 때 같이 봐요.',
  },
  {
    id: 'sungho-index',
    from: 'sungho',
    ask: 'WHERE member_id = ? 조회가 느리대요. 제일 먼저 확인할 건 뭘까요?',
    choices: ['EXPLAIN 으로 실행 계획과 인덱스 사용 여부', '서버 메모리를 두 배로', '테이블을 새로 만든다'],
    answer: 0,
    thanks: '그렇죠, EXPLAIN 부터. 역시 순서를 아시네요.',
    wrong: '먼저 EXPLAIN 으로 인덱스를 타는지 봐야 해요. 다음엔 같이 봐요.',
  },
  {
    id: 'sungho-backup',
    from: 'sungho',
    ask: '백업은 매일 잘 되고 있어요. 그런데 이걸로 정말 복구되는지는 어떻게 알죠?',
    choices: ['백업 파일 크기를 본다', '정기적으로 실제 복구 연습을 한다', '백업을 두 번 받는다'],
    answer: 1,
    thanks: '복구해 보지 않은 백업은 백업이 아니죠. 다음 주에 같이 연습해요.',
    wrong: '복구 연습을 해 봐야 알아요. 크기만 보고 믿었다가 큰일 난 적이 있거든요.',
  },
  {
    id: 'haneul-pandas',
    from: 'haneul',
    ask: '로그 CSV가 너무 커서 한 번에 읽으면 메모리가 터져요. 어떻게 읽을까요?',
    choices: ['나눠서(chunk) 읽으며 처리한다', '컴퓨터를 바꾼다', '파일 앞부분만 읽고 끝낸다'],
    answer: 0,
    thanks: 'chunksize로 나눠 읽으니까 돌아가요! 고마워요.',
    wrong: '나눠 읽는 게 답이었어요. 앞부분만 보면 숫자가 틀리거든요.',
  },
  {
    id: 'haneul-null',
    from: 'haneul',
    ask: '평균을 냈는데 값이 이상해요. 빈 값(NULL)이 섞여 있는데, AVG는 그걸 어떻게 다루죠?',
    choices: ['0으로 세서 평균에 넣는다', '빼고 나머지로만 평균을 낸다', '오류를 낸다'],
    answer: 1,
    thanks: '아, 빼고 계산하는구나. 그래서 건수가 달랐네요!',
    wrong: 'AVG는 NULL을 빼고 계산한대요. 그래서 건수가 안 맞았어요.',
  },
  {
    id: 'jaehyun-ttl',
    from: 'jaehyun',
    ask: '세션 키가 끝없이 쌓여서 Redis 메모리가 차요. 키마다 무엇을 걸어야 할까요?',
    choices: ['만료 시간(TTL)', '비밀번호', '더 긴 키 이름'],
    answer: 0,
    thanks: 'TTL 빠진 키가 범인이었어요. 고마워요.',
    wrong: 'TTL을 안 걸어서 쌓였던 거예요. 이제 EXPIRE 꼭 같이 쓰려고요.',
  },
  {
    id: 'jaehyun-mongo-index',
    from: 'jaehyun',
    ask: '채팅 조회가 컬렉션 전체를 훑고 있어요(COLLSCAN). 어떻게 할까요?',
    choices: ['조회 조건에 맞는 인덱스를 만든다', '문서를 전부 지운다', '조회를 두 번 한다'],
    answer: 0,
    thanks: '인덱스 만들고 IXSCAN 확인했어요!',
    wrong: '조건 필드에 인덱스를 만드는 거였어요. 다음엔 explain 부터 같이 봐요.',
  },
  {
    id: 'jiyoon-lag',
    from: 'jiyoon',
    ask: '컨슈머 그룹 lag이 계속 늘어요. 파티션은 6개, 컨슈머는 2개예요. 먼저 해 볼 건요?',
    choices: ['컨슈머를 파티션 수까지 늘린다', '토픽을 지운다', '프로듀서를 멈춘다'],
    answer: 0,
    thanks: '컨슈머를 늘리니까 lag이 줄기 시작했어요.',
    wrong: '파티션 수까지는 컨슈머를 늘려서 나눠 읽을 수 있어요. 다음에 같이 봐요.',
  },
  {
    id: 'jiyoon-parquet',
    from: 'jiyoon',
    ask: '분석용으로 이벤트를 저장하는데, 열 몇 개만 자주 읽어요. 어떤 형식이 좋을까요?',
    choices: ['Parquet 같은 열 기반 형식', '한 줄짜리 거대한 텍스트', '이미지 파일'],
    answer: 0,
    thanks: 'Parquet으로 바꾸니 DuckDB가 필요한 열만 읽어요.',
    wrong: '열 기반인 Parquet 이 맞았어요. 필요한 열만 읽으니까 훨씬 빨라요.',
  },
  {
    id: 'taesik-disk',
    from: 'taesik',
    ask: '디스크가 꽉 찼다고 알람이 왔어요. 어느 폴더가 큰지 먼저 보려면요?',
    choices: ['du -sh * 로 폴더 크기를 본다', 'rm -rf / 로 다 지운다', '서버를 껐다 켠다'],
    answer: 0,
    thanks: 'du 로 보니 오래된 로그였네요. 고마워요.',
    wrong: 'du -sh 로 크기부터 봐야죠. 함부로 지우면 안 됩니다.',
  },
  {
    id: 'taesik-service',
    from: 'taesik',
    ask: '서비스가 죽었다 살았다 해요. 최근 로그를 서비스 단위로 보려면요?',
    choices: ['journalctl -u 서비스이름', 'ls -la', 'history'],
    answer: 0,
    thanks: 'journalctl 로 보니 설정 파일 오타였어요.',
    wrong: 'journalctl -u 로 그 서비스 로그만 볼 수 있어요. 기억해 둬요.',
  },
  {
    id: 'bora-secret',
    from: 'bora',
    ask: '누가 API 키를 저장소에 커밋해 버렸어요. 제일 먼저 할 일은요?',
    choices: ['키를 바로 폐기하고 새로 발급한다', '그 커밋만 지운다', '저장소를 비공개로 바꾼다'],
    answer: 0,
    thanks: '맞아요. 한 번 새어 나간 키는 지워도 소용없어요. 바로 폐기할게요.',
    wrong: '커밋을 지워도 이미 복사됐을 수 있어요. 키부터 폐기해야 해요.',
  },
  {
    id: 'bora-least',
    from: 'bora',
    ask: '인턴 계정에 DB 권한을 줘야 해요. 어떤 원칙으로 줄까요?',
    choices: ['일에 필요한 만큼만 (최소 권한)', '편하게 관리자 권한', '권한 없이 내 계정을 빌려준다'],
    answer: 0,
    thanks: '최소 권한! 읽기 전용으로 줄게요.',
    wrong: '필요한 만큼만 주는 게 원칙이에요. 사고는 넓은 권한에서 시작해요.',
  },
  {
    id: 'cto-tradeoff',
    from: 'cto',
    ask: '잠깐 의견 좀. 새 기술을 도입할지 정할 때, 가장 먼저 남겨야 할 건 뭐라고 생각해요?',
    choices: ['왜 골랐는지, 무엇을 포기했는지 (결정 기록)', '유행하는 기술 목록', '도입 축하 공지'],
    answer: 0,
    thanks: '좋아요. 결정의 이유와 대가를 남기는 사람은 믿을 수 있어요.',
    wrong: '나는 결정 기록이라고 봐요. 이유와 대가가 남아야 다음 사람이 판단할 수 있거든요.',
  },
  {
    id: 'cto-debt',
    from: 'cto',
    ask: '기술 부채를 갚자고 팀을 설득해야 해요. 무엇으로 말하는 게 가장 잘 통할까요?',
    choices: ['장애 · 배포 시간 같은 숫자', '"코드가 더럽다"는 느낌', '다른 회사도 한다는 말'],
    answer: 0,
    thanks: '숫자로 말하면 다들 들어요. 같이 정리해 봅시다.',
    wrong: '느낌보다 숫자예요. 장애 횟수와 배포 시간이면 설득돼요.',
  },
  {
    id: 'eunbi-review',
    from: 'eunbi',
    ask: '분기 평가 안내문을 쓰는데요, 개발자분들이 평가에서 제일 궁금해하는 게 뭘까요?',
    choices: ['어떤 기준으로 평가하는지', '평가 날 점심 메뉴', '평가표 글꼴'],
    answer: 0,
    thanks: '기준을 맨 위에 쓸게요. 고마워요!',
    wrong: '역시 기준이 제일 궁금하대요. 맨 위에 적었어요.',
  },
  {
    id: 'eunbi-onboarding',
    from: 'eunbi',
    ask: '다음 주 신입이 와요. 첫날 꼭 챙겨 줘야 할 게 뭘까요?',
    choices: ['개발 환경 세팅과 물어볼 사람 연결', '두꺼운 규정집 읽히기', '바로 장애 당번 맡기기'],
    answer: 0,
    thanks: '환경 세팅이랑 멘토 연결, 체크리스트에 넣었어요.',
    wrong: '첫날엔 환경과 물어볼 사람이 제일 필요하대요. 그렇게 할게요.',
  },
]

export const helpRequestById = Object.fromEntries(helpRequests.map((r) => [r.id, r])) as Record<string, HelpRequest>

/** What each colleague says about the player at the end, when they got on well. */
export const farewells: Record<CoworkerId, string> = {
  cto: '결정을 기록하고 숫자로 설득하던 모습, 처음부터 눈여겨봤어요. 이제 그 자리를 맡길게요.',
  park: '인턴 때 git status 부터 물어보던 게 엊그제 같은데. 이제 내가 물어봐야겠네.',
  seojun: '선배님 덕분에 버텼어요. 저도 언젠가 선배님 같은 선배가 될게요.',
  yuna: '규칙을 귀찮아하지 않고 지켜 줘서 고마웠어요. 저장소가 깨끗한 건 다 당신 덕이에요.',
  sungho: '백업을 믿지 않고 복구를 확인하던 사람. DB를 맡겨도 안심이었어요.',
  haneul: '숫자가 이상하면 끝까지 같이 봐 줬죠. 데이터팀은 당신 팬이에요.',
  jaehyun: '캐시가 터질 때마다 TTL부터 보던 거, 이제 팀 습관이 됐어요.',
  jiyoon: 'lag 그래프를 같이 보던 밤들이 생각나요. 스트리밍은 당신이랑 해서 즐거웠어요.',
  taesik: '서버실 문 앞에서 로그부터 보던 사람. 인프라팀은 당신을 잊지 않을 거예요.',
  bora: '권한은 좁게, 키는 바로 폐기. 당신 같은 사람만 있으면 보안팀이 할 일이 없겠어요.',
  eunbi: '평가 때마다 기록이 깔끔해서 편했어요. 앞으로도 응원할게요.',
}
