import type { NewsTopic } from './news'

/**
 * 기술 소식 문제 (STAGE8_PLAN.md 8-12): after "관심 있어요" the colleague asks one short question
 * (three choices). This is the question bank, six or more basics per field, always there: used
 * when the news came without a question of its own (the server's question part is not built yet).
 *
 * `answer` is the index in `choices` as written here; the game shuffles the choices (by seed) so
 * the right one is not always first. `why` is the one line the colleague says after (60 chars).
 */

export interface NewsQuiz {
  /** Kept in the save to not ask it again within `QUIZ_REPEAT_DAYS`. */
  id: string
  topic: NewsTopic
  q: string
  choices: [string, string, string]
  answer: 0 | 1 | 2
  why: string
}

export const QUIZ_LIMITS = { q: 80, choice: 40, why: 60 }
/** A bank question is not asked again within this many days. */
export const QUIZ_REPEAT_DAYS = 30

type Raw = [q: string, choices: [string, string, string], answer: 0 | 1 | 2, why: string]

const bank: Record<NewsTopic, Raw[]> = {
  stream: [
    [
      '일반 컨슈머 그룹 안에서 파티션 하나를 맡아 읽는 컨슈머는 몇 개예요?',
      ['1개', '2개', '그룹 안 전부'],
      0,
      '파티션 하나는 그룹 안 컨슈머 하나에게만 가요. 공유 그룹은 예외예요.',
    ],
    [
      'Kafka 에서 메시지 순서가 지켜지는 단위는요?',
      ['토픽 전체', '파티션 하나', '브로커 하나'],
      1,
      '순서는 파티션 안에서만 지켜져요. 같은 키는 같은 파티션으로 가요.',
    ],
    [
      '컨슈머 Lag 이 계속 커진다는 건 무슨 뜻이에요?',
      ['읽는 속도가 쌓이는 속도를 못 따라감', '브로커가 꺼짐', '메시지가 지워짐'],
      0,
      'Lag 은 파티션 끝 오프셋과 커밋한 오프셋의 차이예요.',
    ],
    [
      'Kafka 에서 어디까지 읽었는지 기록하는 건요?',
      ['오프셋 커밋', '리밸런스', '복제'],
      0,
      '다시 시작하면 커밋해 둔 위치부터 이어서 읽어요.',
    ],
    [
      'Redis 에서 키에 만료 시간을 거는 명령은요?',
      ['EXPIRE', 'DEL', 'PERSIST'],
      0,
      'EXPIRE 는 초 단위 만료를 걸고, PERSIST 는 만료를 없애요.',
    ],
    [
      '원본이 바뀌었는데 캐시가 옛 값을 주는 걸 막는 흔한 방법은요?',
      ['TTL 과 캐시 무효화', '캐시 크기 늘리기', '키 이름 길게 짓기'],
      0,
      '만료 시간을 두거나, 원본을 쓸 때 캐시를 지워요.',
    ],
  ],
  sql: [
    [
      '묶은 그룹의 집계 결과에 조건을 거는 절은요?',
      ['WHERE', 'HAVING', 'ORDER BY'],
      1,
      'WHERE 는 묶기 전 행에, HAVING 은 묶은 뒤 그룹에 걸어요.',
    ],
    [
      'WHERE 없이 DELETE FROM users; 를 실행하면요?',
      ['에러가 나요', '모든 행이 지워져요', '첫 행만 지워져요'],
      1,
      '조건이 없으면 테이블의 모든 행이 대상이에요. 그래서 무서워요.',
    ],
    [
      '인덱스가 주로 빠르게 해 주는 건요?',
      ['조건으로 행 찾기', '테이블 만들기', '백업'],
      0,
      '찾을 때는 빨라지지만, 쓸 때는 인덱스도 고쳐야 해서 조금 느려요.',
    ],
    [
      '트랜잭션에서 바꾼 내용을 되돌리는 명령은요?',
      ['COMMIT', 'ROLLBACK', 'SAVE'],
      1,
      'COMMIT 전이라면 ROLLBACK 으로 없던 일로 해요.',
    ],
    [
      'LEFT JOIN 에서 오른쪽 테이블에 짝이 없으면 오른쪽 칸은요?',
      ['그 행이 빠져요', 'NULL 로 채워져요', '0 으로 채워져요'],
      1,
      '왼쪽 행은 다 남고, 짝이 없으면 오른쪽은 NULL 이에요.',
    ],
    [
      'COUNT(*) 와 COUNT(칸) 의 차이는요?',
      ['똑같아요', 'COUNT(칸) 은 NULL 을 안 세요', 'COUNT(*) 는 NULL 을 안 세요'],
      1,
      'COUNT(*) 는 행 수, COUNT(칸) 은 그 칸이 NULL 이 아닌 행 수예요.',
    ],
  ],
  data: [
    [
      'Python 리스트 x 의 길이를 구하는 건요?',
      ['len(x)', 'x.size()', 'count(x)'],
      0,
      '리스트 · 문자열 · 딕셔너리 모두 len() 으로 길이를 재요.',
    ],
    [
      'pandas 에서 빈 값 (결측값) 이 어디 있는지 보는 메서드는요?',
      ['isna()', 'dropna()', 'fillna()'],
      0,
      'isna 는 확인, dropna 는 빼기, fillna 는 채우기예요.',
    ],
    [
      "딕셔너리 d 에 없는 키를 d.get('k') 로 읽으면요?",
      ['KeyError', 'None', '0'],
      1,
      "d['k'] 는 KeyError, d.get('k') 는 None 을 돌려줘요.",
    ],
    [
      '다음 중 만든 뒤 바꿀 수 없는 (immutable) 건요?',
      ['list', 'dict', 'tuple'],
      2,
      'list · dict 는 고칠 수 있지만 tuple 은 못 고쳐요.',
    ],
    [
      'CSV 파일을 표로 읽는 pandas 함수는요?',
      ['pd.read_csv', 'pd.open_csv', 'pd.load'],
      0,
      'read_csv 는 DataFrame 을 돌려줘요.',
    ],
    [
      'range(5) 가 만드는 숫자는요?',
      ['0 부터 4', '1 부터 5', '0 부터 5'],
      0,
      '끝 숫자는 들어가지 않아요. 0, 1, 2, 3, 4 예요.',
    ],
  ],
  linux: [
    ['지금 있는 디렉터리 경로를 보여 주는 명령은요?', ['pwd', 'ls', 'cd'], 0, 'pwd 는 print working directory 예요.'],
    [
      '파일의 끝 몇 줄을 보는 명령은요?',
      ['head', 'tail', 'wc'],
      1,
      'tail -f 로 늘어나는 로그를 계속 따라갈 수도 있어요.',
    ],
    [
      'chmod 755 에서 맨 앞 7 은 누구 권한이에요?',
      ['소유자', '그룹', '다른 사람'],
      0,
      '순서는 소유자 · 그룹 · 다른 사람이고, 7 은 읽기 · 쓰기 · 실행이에요.',
    ],
    ['디스크 남은 공간을 보는 명령은요?', ['df -h', 'du -h', 'free -h'], 0, 'du 는 폴더가 쓴 양, free 는 메모리예요.'],
    [
      '실행 중인 프로세스에 종료 신호를 보내는 명령은요?',
      ['kill', 'ps', 'top'],
      0,
      'ps 나 top 으로 번호 (PID) 를 찾고 kill 로 신호를 보내요.',
    ],
    [
      '앞 명령의 출력을 다음 명령의 입력으로 넘기는 기호는요?',
      ['|', '>', '&'],
      0,
      '> 는 파일로 쓰기, & 는 백그라운드 실행이에요.',
    ],
  ],
  security: [
    [
      '비밀번호를 저장하는 맞는 방법은요?',
      ['평문 그대로', '솔트를 넣은 해시', 'Base64 인코딩'],
      1,
      'bcrypt 같은 느린 해시를 써요. Base64 는 바로 되돌려져요.',
    ],
    [
      'SQL 인젝션을 막는 기본 방법은요?',
      ['매개변수 바인딩', '테이블 이름 길게 짓기', '쿼리 캐시'],
      0,
      '입력을 쿼리 글자에 이어 붙이지 않고 값으로만 넘겨요.',
    ],
    [
      'API 키를 공개 저장소에 올려 버렸다면 먼저 할 일은요?',
      ['키 폐기하고 새로 발급', '커밋 메시지 고치기', '저장소 이름 바꾸기'],
      0,
      '기록에서 지워도 이미 복사됐을 수 있어요. 키부터 폐기해요.',
    ],
    [
      '피싱 메일의 흔한 특징은요?',
      ['급하다며 링크 클릭을 재촉해요', '사내 게시판에 올라와요', '보낸 사람 서명이 있어요'],
      0,
      '급하다고 할수록 주소부터 확인해요.',
    ],
    [
      '2단계 인증 (2FA) 이 막아 주는 건요?',
      ['비밀번호만 털렸을 때의 로그인', '디스크 고장', '느린 네트워크'],
      0,
      '비밀번호가 털려도 두 번째 확인이 없으면 못 들어와요.',
    ],
    [
      'HTTPS 가 지켜 주는 건요?',
      ['오가는 내용의 암호화', '서버 속도', '코드의 버그'],
      0,
      '중간에서 내용을 엿보거나 바꾸기 어렵게 해요.',
    ],
  ],
  git: [
    [
      '여럿이 쓰는 브랜치에서 피해야 할 명령은요?',
      ['git pull', 'git push --force', 'git fetch'],
      1,
      '남이 올린 커밋을 덮어쓸 수 있어요.',
    ],
    [
      '바뀐 파일을 다음 커밋에 넣도록 올리는 명령은요?',
      ['git add', 'git commit', 'git push'],
      0,
      'add 로 올리고, commit 으로 기록하고, push 로 보내요.',
    ],
    [
      'git stash 는 무엇을 해요?',
      ['하던 변경을 잠시 치워 둬요', '브랜치를 지워요', '원격에 올려요'],
      0,
      'stash pop 으로 다시 꺼내요.',
    ],
    [
      '충돌 난 파일의 <<<<<<< 와 >>>>>>> 사이는요?',
      ['양쪽 변경이 같이 있는 곳', '지워진 줄', '주석'],
      0,
      '둘 중 고르거나 합친 뒤 표시를 지우고 add 해요.',
    ],
    [
      '커밋 기록을 한 줄씩 짧게 보는 명령은요?',
      ['git log --oneline', 'git status', 'git diff'],
      0,
      'status 는 지금 상태, diff 는 바뀐 내용이에요.',
    ],
    [
      'PR 에서 CI 가 주로 하는 일은요?',
      ['테스트 · 빌드를 자동으로 돌려요', '리뷰 대신 승인해요', '브랜치 이름을 지어요'],
      0,
      '사람이 보기 전에 깨진 곳을 먼저 알려 줘요.',
    ],
  ],
  front: [
    [
      'HTML 이미지에 대체 글을 넣는 속성은요?',
      ['alt', 'title', 'src'],
      0,
      '스크린 리더가 alt 를 읽어 주고, 이미지가 안 뜰 때도 보여요.',
    ],
    [
      'CSS 에서 요소를 가로로 나란히 놓기 쉬운 건요?',
      ['display: flex', 'position: static', 'visibility: hidden'],
      0,
      'flex 는 한 줄로 늘어놓고 간격 · 정렬을 맞추기 쉬워요.',
    ],
    [
      '다른 출처로 보내는 요청을 서버가 허락하는 방식은요?',
      ['CORS', 'DNS', 'CDN'],
      0,
      '서버가 응답 헤더로 어느 출처를 허락할지 알려 줘요.',
    ],
    [
      'JavaScript 에서 값과 타입을 함께 비교하는 연산자는요?',
      ['==', '===', '='],
      1,
      '== 는 타입을 바꿔 가며 비교해서 헷갈리기 쉬워요.',
    ],
    [
      '화면 너비에 따라 스타일을 바꾸는 CSS 기능은요?',
      ['미디어 쿼리', '쿠키', '서비스 워커'],
      0,
      '@media (max-width: 600px) 처럼 조건을 걸어요.',
    ],
    [
      'JavaScript 에서 Promise 결과를 기다리는 키워드는요?',
      ['await', 'yield', 'static'],
      0,
      'await 는 async 함수 안이나 모듈 맨 위에서 써요.',
    ],
  ],
  arch: [
    [
      '서버를 여러 대로 늘려 부하를 나누는 건요?',
      ['수평 확장', '수직 확장', '단일 장애점'],
      0,
      '수직 확장은 한 대를 더 크게 만드는 거예요.',
    ],
    [
      '요청을 여러 서버에 고르게 나눠 주는 건요?',
      ['로드 밸런서', '방화벽', '컴파일러'],
      0,
      '한 대가 고장 나면 그 서버를 빼고 나눠 줘요.',
    ],
    [
      'LLM 에 검색한 문서를 같이 넣어 답하게 하는 방식은요?',
      ['RAG', 'CRUD', 'DNS'],
      0,
      'Retrieval-Augmented Generation, 찾아서 보태 답해요.',
    ],
    [
      '메시지 큐를 사이에 두면 좋은 점은요?',
      ['보내는 쪽과 받는 쪽을 느슨하게 나눠요', '디스크가 늘어나요', '코드가 짧아져요'],
      0,
      '받는 쪽이 잠깐 멈춰도 메시지는 큐에서 기다려요.',
    ],
    [
      '단일 장애점 (SPOF) 은 뭐예요?',
      ['그것 하나가 멈추면 전체가 멈추는 곳', '가장 빠른 서버', '백업 파일'],
      0,
      '그래서 중요한 곳은 둘 이상으로 둬요.',
    ],
    [
      'LLM 이 그럴듯하지만 사실이 아닌 말을 하는 걸 뭐라고 해요?',
      ['환각', '과적합', '캐시 미스'],
      0,
      '그래서 출처를 같이 보거나 검증 단계를 둬요.',
    ],
  ],
}

export const newsQuizBank: NewsQuiz[] = (Object.entries(bank) as [NewsTopic, Raw[]][]).flatMap(([topic, list]) =>
  list.map(([q, choices, answer, why], i) => ({ id: `${topic}-${i + 1}`, topic, q, choices, answer, why })),
)

/** A question is well formed: three different choices, the answer among them, short enough. (Pure: the server can check its own with it later.) */
export function quizOk(x: unknown): x is Omit<NewsQuiz, 'id' | 'topic'> {
  const v = x as Partial<NewsQuiz> | null
  return (
    !!v &&
    typeof v.q === 'string' &&
    v.q.length > 0 &&
    v.q.length <= QUIZ_LIMITS.q &&
    Array.isArray(v.choices) &&
    v.choices.length === 3 &&
    v.choices.every((c) => typeof c === 'string' && c.length > 0 && c.length <= QUIZ_LIMITS.choice) &&
    new Set(v.choices).size === 3 &&
    (v.answer === 0 || v.answer === 1 || v.answer === 2) &&
    typeof v.why === 'string' &&
    v.why.length > 0 &&
    v.why.length <= QUIZ_LIMITS.why
  )
}
