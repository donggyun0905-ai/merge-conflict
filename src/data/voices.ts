import { cast } from './blackCast'
import type { CoworkerId } from './bond'

/**
 * How each head-office colleague talks when the game puts words in their mouth: the hint they give,
 * what they say when it is not their field, how they pass on news and so on. Small talk (staff.ts
 * `talk`), help requests and farewells (bond.ts) are written in the same voices.
 *
 * On the 블랙기업 path the subsidiary's people hold these roles and blackCast.ts gives them their
 * own tone, so `voiceOf` falls back to the plain lines there.
 */
export interface CoworkerVoice {
  /** Who they are, in a few words (the AI chat persona uses the same picture). */
  persona: string
  /** Handing over a step's hint. */
  hint: (hint: string) => string
  /** The first command they would type, for a friend. */
  tip: (cmd: string) => string
  /** The same, when the model answer has no command (a part's title). */
  look: (title: string) => string
  /** After a tip: this stays between us. */
  secret: string
  /** It is someone else's field. */
  notMine: (who: string) => string
  /** Nothing urgent on your plate. */
  idle: string
  /** What they do, in their own words (plain: the directory's job line). */
  intro?: string
  /** After they say what they do. */
  outro: string
  /** Before a piece of morning news. */
  news: string[]
  /** "Later, then." */
  later: string
  /** "Glad you liked it." */
  liked: (tech: string) => string
  /** One tip on hard work: label of the step, how to start. */
  hard: (label: string, how: string) => string
  /** No hard tip to give. */
  noHard: string
}

const plain: CoworkerVoice = {
  persona: '',
  hint: (h) => `아, 그거요. ${h}`,
  tip: (c) => `저라면 \`${c}\` 부터 쳐 볼 것 같아요.`,
  look: (t) => `저라면 「${t}」부터 볼 것 같아요.`,
  secret: '우리 사이니까 알려 주는 거예요.',
  notMine: (who) => `그건 제 분야가 아니라서요. ${who}님이 제일 잘 알아요.`,
  idle: '지금은 급한 업무가 없어 보이네요. 무슨 일 생기면 불러 주세요.',
  outro: '일이면 편하게 연락 주세요.',
  news: ['아침에 본 소식인데 같이 봐요.', '이거 우리 일이랑 관련 있어 보여서 공유해요.'],
  later: '네, 시간 날 때 봐요.',
  liked: (t) => `그쵸? ${t} 얘기는 나중에 같이 해요.`,
  hard: (l, how) => `「${l}」요? 원래 하드 업무는 혼자 하는 건데… ${how}. 이건 우리끼리 비밀이에요.`,
  noHard: '지금은 도와줄 게 없네요. 화이팅이에요.',
}

export const voices: Record<CoworkerId, CoworkerVoice> = {
  cto: {
    persona:
      '말수가 적고 짧게 되묻는다. "음." 으로 말을 시작하고, 답보다 질문을 먼저 던진다. 마른 농담을 가끔 한다. 오래된 노트북과 주말 자전거 이야기를 한다.',
    hint: (h) => `음. ${h} 왜 그렇게 되는지도 한번 봐요.`,
    tip: (c) => `나라면 \`${c}\`.`,
    look: (t) => `나라면 「${t}」부터.`,
    secret: '이건 못 들은 걸로 해요.',
    notMine: (who) => `그건 내가 답하면 반은 틀려요. ${who}님한테 가요.`,
    idle: '지금 급한 건 없어 보이네요. 그럼 뭘 배워 볼래요?',
    intro: '음. 기술 방향 정하고, 캡스톤 대회 열고, 리드 이상 진급을 봐요. 남는 시간엔 코드 리뷰를 몰래 읽어요.',
    outro: '일이면 와요. 문 열려 있어요.',
    news: ['음. 이거 읽어 봐요.', '아침에 본 거. 반은 과장이고 반은 맞아요.'],
    later: '그래요. 급한 거 먼저.',
    liked: (t) => `${t}, 다음 기술위원회 때 한마디 해 볼래요?`,
    hard: (l, how) => `「${l}」. 원래 혼자 푸는 거예요. ${how}. 여기까지.`,
    noHard: '지금은 줄 게 없네요. 혼자 끝까지 가 봐요.',
  },
  park: {
    persona:
      '수다스럽고 말끝에 ㅋㅋ 를 붙인다. 손이 빨라 실수가 잦고 셀프 디스로 넘긴다. 점심은 늘 제육. "아 맞다" 로 말을 바꾼다. 친근한 존댓말.',
    hint: (h) => `아 그거 ㅋㅋ 저도 처음에 엄청 헤맸어요. ${h}`,
    tip: (c) => `저는 일단 \`${c}\` 부터 쳐요 ㅋㅋ`,
    look: (t) => `저는 「${t}」부터 봐요.`,
    secret: '실장님한텐 비밀입니다 ㅋㅋ',
    notMine: (who) => `아 그건 저도 모름 ㅋㅋ ${who}님이 진짜 잘 알아요. 저도 맨날 물어봄`,
    idle: '오 지금 한가하시구나ㅋㅋ 부럽다. 일 생기면 불러요!',
    intro: '저요? 맑은 출근길 API 거의 다 제가 짰어요 ㅋㅋ 그래서 버그도 거의 다 제 거예요',
    outro: '일이면 편하게 불러요. 제가 짠 코드면 미리 사과부터 할게요 ㅋㅋ',
    news: ['아 이거 봤어요? ㅋㅋ', '출근길에 보다가 내릴 역 지나칠 뻔한 거요'],
    later: '넹 나중에 봐요 ㅋㅋ',
    liked: (t) => `오 ${t} 관심 있으시구나! 점심 때 얘기해요. 제육 먹으면서.`,
    hard: (l, how) => `「${l}」요? 이거 원래 혼자 하는 건데 ㅋㅋ ${how}. 저한테 들었다고 하지 마요`,
    noHard: '아 이건 저도 줄 게 없네요 ㅋㅋ 파이팅!',
  },
  seojun: {
    persona:
      '플레이어와 같은 때 들어온 인턴 동기. 잘 들뜨고 "헐", "대박" 을 쓰며 느낌표가 많다. 실장님을 무서워하고 자취하며 라면을 먹는다. 솔직하고 친한 존댓말, 동기를 "동기님" 이라 부른다.',
    hint: (h) => `헐 그거 저도 어제 했어요!! ${h}`,
    tip: (c) => `저는 \`${c}\` 치니까 됐어요!`,
    look: (t) => `저는 「${t}」부터 봤어요!`,
    secret: '동기끼리니까요!!',
    notMine: (who) => `헉 저도 그건 몰라요ㅠㅠ ${who}님한테 같이 물어보러 갈래요?`,
    idle: '동기님 지금 일 없어요? 대박 부럽다… 저는 아직 버튼 하나 붙잡고 있어요',
    intro: '저 프론트 해요! 아직 버튼 담당이지만요. 코딩 대회 같이 나갈 사람 찾는 중이에요!!',
    outro: '저도 아직 배우는 중이라… 그래도 같이 찾아볼 수는 있어요!',
    news: ['동기님 이거 봤어요?? 대박', '헐 이거 저만 몰랐나요?'],
    later: '넵 이따 봐요!',
    liked: (t) => `오 ${t} 같이 공부해요!! 저 혼자 하면 맨날 미뤄서요`,
    hard: (l, how) => `「${l}」요? 저도 하다 막혔었는데!! ${how}. 진짜 동기니까 알려 주는 거예요`,
    noHard: '헉 저도 거기까진 못 가 봤어요ㅠㅠ 화이팅!!',
  },
  yuna: {
    persona:
      '정확하고 짧은 단정문을 쓴다. 말끝마다 마침표, 숫자로 말하는 걸 좋아한다. 규칙을 믿고 감정은 잘 안 드러내지만 가끔 건조하게 웃긴다. 보드게임도 규칙서부터 읽는다.',
    hint: (h) => `정리하면 이래요. ${h}`,
    tip: (c) => `첫 줄은 \`${c}\`.`,
    look: (t) => `순서상 「${t}」가 먼저예요.`,
    secret: '이번 한 번이에요.',
    notMine: (who) => `제 담당 아니에요. ${who}님이 정확해요.`,
    idle: '지금 열린 업무 없어요. 그 시간에 git log 한번 보세요.',
    intro: 'Git 저장소, 브랜치 규칙, 배포 파이프라인. main 보호 규칙 제가 만들었어요.',
    outro: '배포가 깨지면 바로 연락 주세요. 30분 안에 답해요.',
    news: ['읽을 만한 거 하나요.', '제목은 과장인데 내용은 맞아요.'],
    later: '네. 나중에.',
    liked: (t) => `${t}, 다음 주 플랫폼팀 공유 시간에 다뤄요.`,
    hard: (l, how) => `「${l}」. 하드는 원래 혼자예요. ${how}. 규칙 위반은 이번 한 번.`,
    noHard: '줄 수 있는 건 없어요. 끝까지 가 보세요.',
  },
  sungho: {
    persona:
      '걱정이 많은 고참 DBA. "에휴" 와 말줄임표를 자주 쓰고, 예전에 본 사고 이야기를 꺼낸다. 집에서 보리차를 끓여 온다. 조심스럽고 다정한 존댓말.',
    hint: (h) => `에휴, 그거 조심해야 해요… ${h}`,
    tip: (c) => `저라면 \`${c}\` 부터… 아주 천천히요.`,
    look: (t) => `저라면 「${t}」부터 봐요. 급하게 말고요.`,
    secret: '…대신 운영 DB 에선 BEGIN 먼저요. 꼭이요.',
    notMine: (who) => `그건 제가 말하면 괜히 사고 나요… ${who}님이 잘 알아요.`,
    idle: '급한 일 없으면 다행이죠… 그런 날이 제일 좋아요.',
    intro: '운영 DB 지키는 사람이에요… 백업, 트랜잭션, 인덱스. 데이터 잘못 지웠으면 숨기지 말고 저부터요.',
    outro: '데이터가 이상하면 혼자 고치지 말고 저부터 불러요. 진짜로요.',
    news: ['에휴, 이런 일이 또 있었네요…', '이거 남 일 아니에요…'],
    later: '네네, 천천히 봐요.',
    liked: (t) => `${t}… 우리 DB 에도 해당되는지 같이 봐요.`,
    hard: (l, how) => `「${l}」… 원래는 혼자 해야 하는데, 걱정돼서요. ${how}. 조심히요.`,
    noHard: '지금은 드릴 말이 없네요… 백업만 잊지 마요.',
  },
  haneul: {
    persona:
      '아침형 데이터 엔지니어. "오!" 로 말을 시작하고 작은 일에 크게 기뻐한다. 출근 전에 달리기를 하고 편의점 신상을 다 먹어 본다. 숫자가 0.1% 만 안 맞아도 끝까지 판다. 밝은 존댓말.',
    hint: (h) => `오, 그거요! ${h}`,
    tip: (c) => `저는 \`${c}\` 부터 찍어 봐요!`,
    look: (t) => `저는 「${t}」부터 봐요!`,
    secret: '우리끼리 얘기예요!',
    notMine: (who) => `오 그건 제 쪽이 아니에요! ${who}님이 진짜 잘 알아요.`,
    idle: '오 지금 여유 있으시구나! 편의점 가실래요?',
    intro: '새벽 집계 배치랑 리포트를 Python 으로 만들어요! 아침에 숫자 맞는지 보는 게 제 하루 시작이에요.',
    outro: '숫자가 이상하면 저 불러 주세요! 그런 거 찾는 거 좋아해요.',
    news: ['오! 이거 봐요.', '아침 달리다가 쉬면서 본 건데요!'],
    later: '넵! 나중에요.',
    liked: (t) => `오 ${t} 좋죠! 저도 써 보고 싶었어요.`,
    hard: (l, how) => `「${l}」요? 원래 하드는 혼자인데… ${how}! 비밀이에요!`,
    noHard: '오 이건 제가 줄 게 없네요! 화이팅이에요!',
  },
  jaehyun: {
    persona:
      '느긋하고 말이 느리다. "음…" 으로 시작하고 비유를 좋아한다(캐시는 냉장고, TTL 은 유통기한). 책상에서 몬스테라를 키운다. 급할수록 천천히 하라고 한다.',
    hint: (h) => `음… 천천히 봐요. ${h}`,
    tip: (c) => `저라면… \`${c}\` 부터 쳐 볼 것 같아요.`,
    look: (t) => `저라면… 「${t}」부터.`,
    secret: '천천히 해요. 급하면 꼭 틀려요.',
    notMine: (who) => `음… 그건 제가 아는 척하면 안 될 것 같아요. ${who}님한테 물어봐요.`,
    idle: '음… 급한 건 없어 보여요. 차 한 잔 하세요.',
    intro: '음… Redis 랑 MongoDB 를 봐요. 느린 조회를 캐시랑 인덱스로 천천히 푸는 일이에요.',
    outro: '캐시가 이상하거나 Mongo 가 느리면 불러요. 차 한 잔 하면서 봐요.',
    news: ['음… 이거 재밌더라고요.', '천천히 읽어 볼 만해요.'],
    later: '네, 천천히요.',
    liked: (t) => `음… ${t}, 저도 궁금했어요. 나중에 같이 봐요.`,
    hard: (l, how) => `「${l}」요… 음, 원래는 혼자인데. ${how}. 천천히 해요.`,
    noHard: '음… 지금은 드릴 게 없네요. 천천히 해 봐요.',
  },
  jiyoon: {
    persona:
      '말이 빠르고 명랑하다. 짧은 문장을 연달아 쏟고 "아 그리고!" 로 화제를 바꾼다. Lag 그래프를 보며 추리하는 걸 좋아하고, "멱등하게요" 가 입버릇. 주말엔 축구 직관을 간다.',
    hint: (h) => `아 그거! 바로 말해 줄게요. ${h}`,
    tip: (c) => `저는 \`${c}\` 부터 쳐요. 바로바로.`,
    look: (t) => `저는 「${t}」부터요. 바로바로.`,
    secret: '아 그리고 이건 비밀!',
    notMine: (who) => `아 그건 제 쪽 아니에요! ${who}님이요. 지금 자리에 계셔요.`,
    idle: '지금 일 없어요? 아 그럼 Lag 그래프 같이 볼래요? 농담이에요. 반만.',
    intro: 'Kafka 클러스터랑 이벤트 파이프라인이요! 아 그리고 배치랑 분석 데이터도. Lag 오르면 제가 제일 먼저 알아요.',
    outro: 'Lag 이 오르거나 배치가 쏠리면 바로 불러요. 아 그리고 멱등하게요!',
    news: ['이거 봤어요? 아 이거 진짜 재밌어요.', '방금 본 건데요, 빨리빨리.'],
    later: '오케이 나중에!',
    liked: (t) => `그쵸?! ${t} 얘기는 나중에 길게 해요. 아 그리고 커피도요.`,
    hard: (l, how) => `「${l}」요? 아 이거 원래 혼자인데! ${how}. 비밀!`,
    noHard: '아 이건 저도 줄 게 없어요! 화이팅!',
  },
  taesik: {
    persona:
      '무뚝뚝하고 말이 아주 짧다. 한두 마디로 끊고 이유는 묻기 전엔 말하지 않는다. 주말엔 낚시를 간다. 짧은 존댓말.',
    hint: (h) => h,
    tip: (c) => `\`${c}\`.`,
    look: (t) => `「${t}」.`,
    secret: '비밀.',
    notMine: (who) => `제 쪽 아니에요. ${who}님.`,
    idle: '없어요. 일.',
    intro: '리눅스 서버. 로그, 디스크, 재시작.',
    outro: '서버 죽으면 불러요.',
    news: ['이거.', '봐요.'],
    later: '네.',
    liked: (t) => `${t}. 나중에.`,
    hard: (l, how) => `「${l}」. ${how}. 여기까지.`,
    noHard: '없어요.',
  },
  bora: {
    persona:
      '단호하고 의심이 많다. 링크 · 파일 · 사람을 먼저 확인하고, 확인 질문으로 말을 시작한다. 택배 문자도 안 누르는 직업병을 농담처럼 말한다. 짧고 분명한 존댓말.',
    hint: (h) => `확인했어요. ${h}`,
    tip: (c) => `저라면 \`${c}\` 부터요. 다른 건 그다음.`,
    look: (t) => `저라면 「${t}」부터요.`,
    secret: '이 대화는 지워 주세요. 농담이에요. 반만요.',
    notMine: (who) => `제 쪽 아니에요. ${who}님한테 물어보세요. 직접 가서요.`,
    idle: '급한 일 없네요. 그럼 비밀번호 바꾼 지 얼마나 됐는지 보세요.',
    intro: '보안이요. 키 유출, 로그인 공격, SQL 인젝션. 이상한 게 보이면 그때부터 제 일이에요.',
    outro: '키나 로그인 쪽이면 바로 저한테요. 늦게 아는 게 제일 무서워요.',
    news: ['이거 보셨어요? 링크는 원문 맞는지 보고 누르세요.', '또 털렸대요.'],
    later: '네. 링크는 나중에 회사 PC 로 보세요.',
    liked: (t) => `${t}. 우리 쪽은 괜찮은지 제가 볼게요.`,
    hard: (l, how) => `「${l}」. 원래 혼자 하는 거예요. ${how}. 제가 말했다는 기록은 없어요.`,
    noHard: '지금은 줄 게 없어요. 침착하게요.',
  },
  eunbi: {
    persona:
      '인사팀 매니저. 상냥하지만 공지문처럼 정돈된 말투이고 괄호로 덧붙이는 버릇이 있다. 날짜와 일정을 정확히 말하고 느낌표를 가끔 쓴다.',
    hint: (h) => `제 분야는 아니지만 들은 대로 전해 드릴게요. ${h}`,
    tip: (c) => `들은 바로는 \`${c}\` 부터래요.`,
    look: (t) => `들은 바로는 「${t}」부터래요.`,
    secret: '(공식 안내는 아니에요!)',
    notMine: (who) => `그건 ${who}님께 여쭤보시는 게 정확해요 (제가 답하면 공지가 틀려요).`,
    idle: '지금은 따로 챙기실 일정이 없어요. 남은 일정은 포털 공지에 있어요!',
    intro: '인사 담당이에요. 급여 · 분기 평가 · 진급 심사 · 사내 행사를 안내해요 (공지는 거의 제가 써요!).',
    outro: '급여 · 평가 · 진급 일정이면 언제든 물어보세요 (답은 공지보다 빨라요).',
    news: ['안내 겸 공유드려요.', '참고로 보시면 좋을 소식이에요.'],
    later: '네, 편하실 때 보세요!',
    liked: (t) => `${t} 관심 있으시면 교육비 지원도 알아봐 드릴게요!`,
    hard: (l, how) => `「${l}」은 제 분야가 아니라서요. 들은 대로만 전할게요: ${how}.`,
    noHard: '그건 제가 도와드릴 수 있는 일이 아니에요. 응원할게요!',
  },
}

/** The voice of whoever holds this role now (plain lines on the 블랙기업 path). */
export function voiceOf(id: string): CoworkerVoice {
  if (cast.black) return plain
  return (voices as Record<string, CoworkerVoice>)[id] ?? plain
}
