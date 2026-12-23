import { reactive } from 'vue'
import type { Look, Mark } from './looks'
import type { StaffId } from './staff'

/**
 * Which cast is on: the head office's, or the subsidiary's (set by game/black.ts from the slot's
 * path). `later`: a second generation's time (game/heir.ts, 8-10), years on (이서준 is a 선임).
 */
export const cast = reactive({ black: false, later: false })

/**
 * 블랙기업 루트의 사람들: the subsidiary 다티부스 솔루션즈. On that path each role in the game
 * (팀장, the colleagues) is held by someone else, with their own face and way of talking. 마도진
 * stays himself. 한결 stays at the head office: her role (hints, reviews) goes to 구태호 팀장.
 *
 * Every line the game gives a role passes through that person's voice (`blackVoice`): what the
 * line says (commands, file names, the hint itself) stays, the warmth goes.
 */

export interface Voice {
  /** Said before a line, now and then (picked by the line, so the same line always reads the same). */
  open: string[]
  /** Said after a line, now and then. */
  close: string[]
  /** Kind sentences this person would never say: dropped (unless nothing else is left). */
  drops?: RegExp[]
  /** One-off word swaps after the endings are made curt. */
  swaps?: [RegExp, string][]
}

export interface BlackPerson {
  name: string
  title: string
  role: string
  askFor: string
  /** Small talk in the messenger. */
  talk: string[]
  look: Look
  mark?: Mark
  voice: Voice
}

/** Sentences of comfort and praise: nobody at the subsidiary says these. */
const KIND = [
  /괜찮아요/,
  /천천히/,
  /걱정 ?(마|하지)/,
  /힘내/,
  /화이팅|파이팅/,
  /고마워요|고맙습니다|감사해요/,
  /잘했어요|잘하고 있어요|멋져요|대단해요/,
  /응원/,
  /꼭이요/,
  /언제든/,
  /편하게/,
  /같이 (해|봐|찾아)/,
  /도와(줄|드릴)게요/,
  /무리하지/,
]

/** Soft endings made curt (order matters: longer first). */
const CURT: [RegExp, string][] = [
  // The head office's habits (voices.ts) do not come with them: no ㅋㅋ, ㅠㅠ, 헐, 대박.
  [/\s*(ㅋ{2,}|ㅎ{2,}|ㅠ+)/g, ''],
  [/(^|\s)(헐|대박)(?=\s|!|$)!*/g, '$1'],
  [/해 볼까요\?/g, '하세요.'],
  [/볼까요\?/g, '보세요.'],
  [/할까요\?/g, '하세요.'],
  [/해 줄래요\?/g, '해요.'],
  [/줄래요\?/g, '줘요.'],
  [/해 봐요([.!]?)/g, '하세요.'],
  [/봐요!/g, '봐요.'],
  [/드릴게요/g, '줄게요'],
  [/해 주세요!/g, '해요.'],
  [/요!/g, '요.'],
  [/!+(?=\s|$)/g, '.'],
]

export const blackCast: Partial<Record<StaffId, BlackPerson>> = {
  angel: {
    name: '구태호',
    title: '팀장',
    role: '다티부스 솔루션즈 개발1팀 팀장. 마도진 실장의 오른팔. 힌트는 주지만 한숨이 먼저 나와요.',
    askFor: '업무가 막힐 때 (하루 한 번만 받아 줘요)',
    talk: [
      '질문은 결과 들고 와서 해요. 빈손으로 오지 말고.',
      '나 때는 매뉴얼도 없었어요. 지금은 있잖아요. 읽어요.',
      '오늘 퇴근? 일 끝나면요. 일이 끝나면.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'buzz',
      hairColor: '#121417',
      outfit: 'vest',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    mark: 'horns',
    voice: {
      // Said on any line (an assignment, a hint, a finished job), so nothing that only answers a question.
      open: ['하…', '한 번만 말할게요.', '시간 없으니까 짧게.'],
      close: ['두 번 말 안 해요.', '다음엔 혼자 해요.', '적어 둬요.'],
      drops: KIND,
    },
  },
  cto: {
    name: '차성만',
    title: '상무',
    role: '자회사 기술 총괄. 회의는 숫자로 시작해서 숫자로 끝나요.',
    askFor: '대회 · 기술 방향 (정확히는 "언제 돼요?")',
    talk: [
      '그래서 언제 돼요? 날짜로.',
      '좋은 코드? 고객은 코드 안 봐요. 기능을 보지.',
      '보고서는 한 장. 그 이상은 안 읽어요.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'short',
      hairColor: '#9aa4ae',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['결론부터.', '숫자로 말해요.'],
      close: ['일정은 안 바뀝니다.', '다음 주 보고 때 봅시다.'],
      drops: KIND,
    },
  },
  park: {
    name: '염동석',
    title: '과장',
    role: '백엔드 담당이라는데 본인 담당은 늘 아니에요. 문제가 생기면 커밋 기록부터 지워요.',
    askFor: '옛날 API 사정 (본인 말로는 "그거 제 거 아닌데요")',
    talk: [
      '그거 제 담당 아닌데요? 전임자가 짠 거예요.',
      '점심이요? 저는 자리에서 먹어요. 실장님 보시라고.',
      '커밋 메시지? "fix" 면 됐죠. 누가 읽어요.',
    ],
    look: {
      skin: '#d9a47c',
      hair: 'short',
      hairColor: '#3b2a20',
      outfit: 'shirt',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    voice: {
      open: ['아 그거요?', '그거 제 담당 아닌데…', '음, 일단'],
      close: ['저한테 물어본 건 비밀로 해요.', '저는 모르는 걸로 해요.'],
      drops: KIND,
    },
  },
  seojun: {
    name: '하민재',
    title: '사원',
    role: '입사 4개월째. 아직 퇴사 안 한 게 신기하다는 말을 들어요. 여기서 그나마 사람 같은 사람.',
    askFor: '자회사에서 살아남는 법 (본인도 찾는 중)',
    talk: [
      '…어제도 막차 탔어요. 오늘은 첫차 탔고요.',
      '여기 오래 있으면 다들 저렇게 돼요. 저도 곧이겠죠.',
      '퇴사 사유 쓰는 법 아세요? 아, 그냥 물어본 거예요.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'curly',
      hairColor: '#3b2a20',
      outfit: 'hoodie',
      outfitColor: '#5a6672',
      accessory: 'headphones',
    },
    voice: { open: ['…', '저도 잘은 모르는데…'], close: ['…그냥 그렇다고요.', '실장님한텐 제가 말 안 한 거예요.'] },
  },
  yuna: {
    name: '서예린',
    title: '대리',
    role: '플랫폼 담당. 남의 실수는 3초 만에 찾고, 그걸 단톡방에 올려요.',
    askFor: '배포 · 서버 설정 (지적과 같이 와요)',
    talk: [
      '이것도 확인 안 하고 올렸어요? 신기하네.',
      '제 시간 5분 쓰셨으니까 다음엔 커피요.',
      '문서 읽고 물어보세요. 문서 링크 보냈잖아요.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'bob',
      hairColor: '#121417',
      outfit: 'turtleneck',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['이것도 몰라요?', '아까 말했는데.', '문서에 있어요.'],
      close: ['다음엔 확인하고 물어요.', '단톡방엔 안 올릴게요. 이번만.'],
      drops: KIND,
    },
  },
  sungho: {
    name: '탁성철',
    title: '책임',
    role: '데이터 담당 20년 차. 모든 얘기는 "우리 때는"으로 시작해요.',
    askFor: '데이터 · SQL (훈계 포함)',
    talk: [
      '우리 때는 인덱스도 손으로 짰어요.',
      '요즘 애들은 야근을 안 해 봐서 그래.',
      '내가 이 회사에 있는 쿼리 절반을 짰어요. 주석은 없어요.',
    ],
    look: {
      skin: '#d9a47c',
      hair: 'buzz',
      hairColor: '#9aa4ae',
      outfit: 'knit',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    voice: {
      open: ['우리 때는 말이야,', '요즘 애들은…', '내가 해 봐서 아는데'],
      close: ['그게 기본이에요, 기본.', '내 말 들어서 손해 본 사람 없어요.'],
      drops: KIND,
    },
  },
  haneul: {
    name: '남궁별',
    title: '주임',
    role: '데이터 분석. 실장님 기분을 날씨보다 정확히 맞혀요. 들은 얘기는 다 위로 올라가요.',
    askFor: '분석 쿼리 · 사내 소문 (조심)',
    talk: [
      '실장님 오늘 기분 별로세요. 저는 말 안 했어요.',
      '그 얘기 실장님도 아세요? 아직이면… 음.',
      '저는 누구 편도 아니에요. 실장님 편이죠.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'long',
      hairColor: '#7a4a2a',
      outfit: 'blazer',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    voice: {
      open: ['이건 우리끼리 얘긴데,', '실장님이 그러시던데,'],
      close: ['실장님께도 말씀드려 둘게요.', '이건 제가 말한 거 아니에요.'],
      drops: KIND,
    },
  },
  jaehyun: {
    name: '왕도균',
    title: '책임',
    role: 'Redis · Mongo 담당. 문서는 없고, 다 자기 머릿속에 있어요. 그래서 잘리지 않아요.',
    askFor: 'Redis · Mongo (한 번에 다 안 알려 줘요)',
    talk: [
      '문서? 그런 거 없어요. 내 머리에 있지.',
      '그 키 지우면 큰일 나요. 왜냐고요? 그건 나만 알아요.',
      '다 알려 주면 내가 왜 있어요.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'short',
      hairColor: '#121417',
      outfit: 'zipup',
      outfitColor: '#121417',
      accessory: 'cap',
    },
    voice: {
      open: ['이건 특별히 알려 주는 건데,', '반만 알려 줄게요.'],
      close: ['나머지는 알아서.', '이거 문서로 남기지 마요.'],
      drops: KIND,
    },
  },
  jiyoon: {
    name: '변소영',
    title: '선임',
    role: 'Kafka · 분석 SQL 담당. 대답은 "ㅇㅇ" 아니면 읽씹이에요.',
    askFor: 'Kafka · DuckDB (답이 짧아요)',
    talk: ['ㅇㅇ', '그건 로그 보면 나옴.', '바쁨. 나중에.'],
    look: {
      skin: '#ffe3cc',
      hair: 'ponytail',
      hairColor: '#121417',
      outfit: 'hoodie',
      outfitColor: '#121417',
      accessory: 'headphones',
    },
    voice: { open: ['ㅇㅇ.', '바쁨.'], close: ['끝.', '로그 봐요.'], drops: KIND, swaps: [[/요\./g, '.']] },
  },
  taesik: {
    name: '곽철민',
    title: '차장',
    role: '인프라 · 권한 담당. 서버 권한은 결재 세 번, 디스크 증설은 다음 분기예요.',
    askFor: '서버 · 권한 (결재부터)',
    talk: [
      '권한이요? 결재 올려요. 세 장.',
      '디스크는 다음 분기 예산이에요. 이번 분기엔 지워요.',
      '제 서버 건드리면 로그로 다 보여요.',
    ],
    look: {
      skin: '#d9a47c',
      hair: 'short',
      hairColor: '#3b2a20',
      outfit: 'jacket',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    voice: { open: ['결재는 올렸어요?', '규정상,'], close: ['절차대로 해요.', '안 되면 다음 분기.'], drops: KIND },
  },
  bora: {
    name: '주혜련',
    title: '과장',
    role: '보안 담당. 보안보다 감시에 더 관심이 많아요. 메신저도 본대요.',
    askFor: '보안 사고 (보고서 양식부터 받아요)',
    talk: ['지금 이 대화도 기록돼요.', '비밀번호 바꿨어요? 90일 지났는데.', '사고 나면 경위서 양식 A-3로 와요.'],
    look: {
      skin: '#ffe3cc',
      hair: 'bob',
      hairColor: '#3b2a20',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['기록 남겨 둘게요.', '이건 보고 대상이에요.'],
      close: ['다음엔 경위서예요.', '로그 다 보고 있어요.'],
      drops: KIND,
    },
  },
  eunbi: {
    name: '피정란',
    title: '부장',
    role: '인사 담당. 연차 신청서는 반려가 기본값이에요.',
    askFor: '인사 · 평가 (연차는 묻지 마요)',
    talk: [
      '연차요? 지금요? 프로젝트 끝나고요.',
      '야근 수당은 포괄임금에 들어가 있어요.',
      '평가는 실장님이 하세요. 저는 전달만.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'long',
      hairColor: '#121417',
      outfit: 'blazer',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    voice: {
      open: ['규정상', '인사팀 입장에서는'],
      close: ['반영은 어려워요.', '그건 실장님께 여쭤봐요.'],
      drops: KIND,
    },
  },
}

/** Stands in for a `code` span while the words around it change (a private-use character). */
const MARK = '\uE000'

/** A small hash of a line (so the same line always gets the same opener). */
function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Split into sentences at an end mark followed by a space (so `app.py` and `1.5` stay whole). */
const sentences = (text: string) => text.split(/(?<=[.!?…]) +/).filter((s) => s.trim())

/**
 * A line as this person would say it: kind sentences dropped, soft endings made curt, and now and
 * then an opener or a closer of their own. Code, commands and names (anything in backticks or
 * with a path) pass through as they are. `story`: a line of a scene, where one line leads to the
 * next, so no opener or closer comes between them.
 */
export function blackVoice(id: StaffId, text: string, story = false): string {
  const p = blackCast[id]
  if (!p || !text.trim()) return text
  const v = p.voice
  // Keep code safe from the swaps: `...` spans are put back as they were.
  const codes: string[] = []
  let t = text.replace(/`[^`]*`/g, (m) => `${MARK}${codes.push(m) - 1}${MARK}`)
  // A kind sentence goes, unless it carries code (the hint itself).
  const kept = sentences(t).filter((s) => s.includes(MARK) || !(v.drops ?? []).some((re) => re.test(s)))
  if (kept.length) t = kept.join(' ')
  for (const [re, to] of CURT) t = t.replace(re, to)
  for (const [re, to] of v.swaps ?? []) t = t.replace(re, to)
  const h = hash(text)
  if (!story && h % 5 < 3 && v.open.length) t = `${v.open[h % v.open.length]} ${t}`
  if (!story && h % 7 < 3 && v.close.length) t = `${t} ${v.close[(h >> 3) % v.close.length]}`
  return t
    .replace(new RegExp(`${MARK}([0-9]+)${MARK}`, 'g'), (_, i) => codes[Number(i)]!)
    .replace(/ {2,}/g, ' ')
    .trim()
}

/** The first words on the path, from 구태호 (in 한결's place). */
export const blackLeadTexts = {
  start:
    '구태호예요. 여기 개발1팀 팀장. 미들로 들어왔으니 기초는 안다고 볼게요. 모르면 기록실의 기초 교육을 혼자 봐요. 질문은 하루 한 번만 받아요.',
  transfer: '본사에서 왔다면서요. 본사 습관은 버려요. 여긴 친절하게 안 가르쳐요.',
}
