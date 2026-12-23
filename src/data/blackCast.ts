import { reactive } from 'vue'
import type { Look, Mark } from './looks'
import type { StaffId } from './staff'

/**
 * Which cast is on: the head office's, or the subsidiary's (set by game/black.ts from the slot's
 * path). `later`: a second generation's time (game/heir.ts, 8-10), years on (이서준 is a 선임).
 */
export const cast = reactive({ black: false, later: false })
/** The company on the signs: 본사, or 지옥회사 on its path. */
export const companyName = () => (cast.black ? '헬티부스' : '다티부스')

/**
 * 지옥회사 (주)헬티부스의 사람들 (docs/HELL_PLAN.md): on the 블랙기업 path each role in the game (both
 * bosses, the colleagues) is held by a demon, with their own face and way of talking. The head
 * office's people stay there: 마도진's work goes to 야근희 실장, 한결's to 한백야 팀장.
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
  devil: {
    name: '야근희',
    title: '실장',
    role: '지옥회사 개발본부 실장. 뿔에 달린 시계는 늘 마감 5분 전이에요. 일은 이 사람한테서 떨어져요.',
    askFor: '업무 배정 · 긴급 상황 보고 (퇴근 이야기는 빼고)',
    talk: [
      '퇴근? 그게 뭐야, 먹는 거야?',
      '내 시계는 늘 마감 5분 전이야. 네 시계는?',
      '지옥이 왜 뜨거운지 알아? 서버를 안 꺼서 그래.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'long',
      hairColor: '#121417',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    mark: 'horns',
    voice: {
      // Neutral in tone: her lines are 반말, and 존댓말 once the player is CTO (game/black.ts asCto).
      open: ['마감 5분 전.', '짧게.'],
      close: ['시계는 가는 중.', '이상.'],
    },
  },
  angel: {
    name: '한백야',
    title: '팀장',
    role: '개발1팀 팀장. 퇴사하려다 영원히 못 하게 된 뱀파이어. 힌트는 커피 속 유령이 하루 한 번만 줘요.',
    askFor: '업무가 막힐 때 (하루 한 번만 받아 줘요)',
    talk: [
      '…죽어도 끝이 아니더라고요. 업무가.',
      '제 유령이요? 전임자예요. 인수인계를 못 끝내서.',
      '낮에는 햇빛, 밤에는 배포. 피할 게 많아요.',
    ],
    look: {
      skin: '#f7e4dc',
      hair: 'curly',
      hairColor: '#c9ccd2',
      outfit: 'vest',
      outfitColor: '#121417',
      accessory: 'none',
    },
    mark: 'horns',
    voice: {
      open: ['하…', '한 번만 말할게요.', '해 뜨기 전에 짧게.'],
      close: ['두 번은 못 말해요. 졸려서.', '다음엔 혼자 해요.', '적어 둬요.'],
      drops: KIND,
    },
  },
  cto: {
    name: '염라현',
    title: '상무',
    role: '기술 총괄. 장부 한 권에 모두의 죄와 예산이 적혀 있어요. 회의는 숫자로 시작해서 판결로 끝나요.',
    askFor: '대회 · 기술 방향 (정확히는 "언제 돼요?")',
    talk: [
      '숫자로 말해요. 죄도 숫자로 적으니까.',
      '좋은 코드? 장부에는 기능만 적어요.',
      '보고서는 한 장. 그 이상은 형량이 늘어요.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'long',
      hairColor: '#121417',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['결론부터.', '숫자로 말해요.'],
      close: ['장부에 적어 둘게요.', '판결은 다음 주 보고 때.'],
      drops: KIND,
    },
  },
  park: {
    name: '백사윤',
    title: '과장',
    role: '백엔드 담당이라는데 본인 담당은 늘 아니에요. 허물은 벗어서 남의 자리에 걸어 둬요.',
    askFor: '옛날 API 사정 (본인 말로는 "그거 제 허물 아닌데요")',
    talk: [
      '그거 제 허물 아닌데요? 전임자가 벗어 둔 거예요.',
      '이 귀걸이요? 가끔 움직이는데 신경 쓰지 마요.',
      '커밋 메시지? "fix" 면 됐죠. 누가 읽어요.',
    ],
    look: {
      skin: '#f7e4dc',
      hair: 'long',
      hairColor: '#c9ccd2',
      outfit: 'blazer',
      outfitColor: '#5a6672',
      accessory: 'none',
    },
    voice: {
      open: ['아 그거요?', '그거 제 허물 아닌데…', '음, 일단'],
      close: ['저한테 물어본 건 비밀로 해요.', '저는 모르는 걸로 해요.'],
      drops: KIND,
    },
  },
  seojun: {
    name: '도하빈',
    title: '사원',
    role: '입사 4개월째, 이마에 뿔이 나기 시작한 신입 도깨비. 여기서 그나마 사람 같은 사람.',
    askFor: '지옥회사에서 살아남는 법 (본인도 찾는 중)',
    talk: [
      '저 아직 사람이죠? 그쵸? 이거 여드름이죠?',
      '…어제도 막차 탔어요. 오늘은 첫차 탔고요.',
      '방망이 두드리면 금 나온다는데, 저는 버그만 나와요.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'curly',
      hairColor: '#8a3b2a',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    mark: 'horns',
    voice: { open: ['…', '저도 잘은 모르는데…'], close: ['…그냥 그렇다고요.', '실장님한텐 제가 말 안 한 거예요.'] },
  },
  yuna: {
    name: '서리안',
    title: '대리',
    role: '플랫폼 담당 서리 마녀. 남의 실수는 3초 만에 찾아서 얼리고, 복도에 전시해요.',
    askFor: '배포 · 서버 설정 (지적과 같이 와요)',
    talk: [
      '이 실수, 예쁘네요. 얼려서 걸어 둘게요.',
      '제 시간 5분 녹였으니까 다음엔 아이스커피요.',
      '문서 읽고 물어보세요. 문서도 차갑게 식었어요.',
    ],
    look: {
      skin: '#fbece6',
      hair: 'long',
      hairColor: '#d6e4ee',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['이것도 몰라요?', '아까 말했는데.', '문서에 있어요.'],
      close: ['다음엔 확인하고 물어요.', '얼리진 않을게요. 이번만.'],
      drops: KIND,
    },
  },
  sungho: {
    name: '고태오',
    title: '책임',
    role: '데이터 담당 천 년 차 파라오. 모든 얘기는 "우리 때는"으로 시작해요. 서버실 배치는 그의 것이에요.',
    askFor: '데이터 · SQL (훈계 포함)',
    talk: [
      '우리 때는 쿼리를 파피루스에 짰어요.',
      '요즘 사람들은 피라미드를 안 쌓아 봐서 그래.',
      '내 배치는 천 년을 돌았어요. 주석은 없어요.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'long',
      hairColor: '#121417',
      outfit: 'vest',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['우리 때는 말이야,', '요즘 사람들은…', '내가 천 년 해 봐서 아는데'],
      close: ['그게 기본이에요, 기본.', '내 말 들어서 손해 본 왕조는 없어요.'],
      drops: KIND,
    },
  },
  haneul: {
    name: '여우별',
    title: '주임',
    role: '데이터 분석 담당 구미호. 꼬리마다 소문이 하나씩 있어요. 들은 얘기는 다 위로 올라가요.',
    askFor: '분석 쿼리 · 사내 소문 (조심)',
    talk: [
      '실장님 뿔 시계 오늘 빨라요. 저는 말 안 했어요.',
      '그 얘기 실장님도 아세요? 아직이면… 음.',
      '꼬리가 아홉 개면 편도 아홉 개예요.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'long',
      hairColor: '#c99a5b',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['이건 우리끼리 얘긴데,', '실장님이 그러시던데,'],
      close: ['실장님께도 말씀드려 둘게요.', '이건 제가 말한 거 아니에요.'],
      drops: KIND,
    },
  },
  jaehyun: {
    name: '문세현',
    title: '책임',
    role: 'Redis · Mongo 를 지키는 문지기. 어깨의 늑대 둘까지 셋이 모두 허락해야 문이 열려요. 문서는 없어요.',
    askFor: 'Redis · Mongo (한 번에 다 안 알려 줘요)',
    talk: [
      '첫째는 된대. 둘째가 싫대. 나는 생각 중.',
      '그 키 지우면 셋 다 깨요. 왜냐고요? 그건 우리만 알아요.',
      '문서? 그런 거 없어요. 머리 셋에 나눠 뒀지.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'curly',
      hairColor: '#121417',
      outfit: 'jacket',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['이건 특별히 알려 주는 건데,', '셋이 상의해 봤는데,'],
      close: ['나머지는 알아서.', '이거 문서로 남기지 마요.'],
      drops: KIND,
    },
  },
  jiyoon: {
    name: '윤그림',
    title: '선임',
    role: 'Kafka · 분석 SQL 담당. 그림자에 메시지가 쌓여요. 대답은 "ㅇㅇ" 아니면 나비 한 마리예요.',
    askFor: 'Kafka · DuckDB (답이 짧아요)',
    talk: ['ㅇㅇ', '그건 로그 보면 나옴.', '읽었음. 그림자가.'],
    look: {
      skin: '#fbece6',
      hair: 'bob',
      hairColor: '#121417',
      outfit: 'turtleneck',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: { open: ['ㅇㅇ.', '바쁨.'], close: ['끝.', '로그 봐요.'], drops: KIND, swaps: [[/요\./g, '.']] },
  },
  taesik: {
    name: '곽태화',
    title: '차장',
    role: '인프라 · 권한 담당. 서버실이 뜨거운 건 이 사람 머리카락 때문이래요. 권한은 결재 세 번이에요.',
    askFor: '서버 · 권한 (결재부터)',
    talk: [
      '권한이요? 결재 세 번. 불 앞에서.',
      '디스크는 다음 분기 예산이에요. 이번 분기엔 태워요.',
      '제 서버 건드리면 재만 남아요.',
    ],
    look: {
      skin: '#f1c9a5',
      hair: 'short',
      hairColor: '#d2622a',
      outfit: 'vest',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: { open: ['결재는 올렸어요?', '규정상,'], close: ['절차대로 해요.', '안 되면 다음 분기.'], drops: KIND },
  },
  bora: {
    name: '천안나',
    title: '과장',
    role: '보안 담당 점성술사. 별을 읽으면 비밀번호도 보인대요. 메신저도 봐요.',
    askFor: '보안 사고 (보고서 양식부터 받아요)',
    talk: [
      '지금 이 대화도 별에 적혀요.',
      '비밀번호 바꿨어요? 별자리가 90일 전 그대로인데.',
      '사고 나면 경위서 양식 A-3로 와요. 언제 날지도 알아요.',
    ],
    look: {
      skin: '#ffe3cc',
      hair: 'long',
      hairColor: '#232a4a',
      outfit: 'blazer',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['기록 남겨 둘게요.', '이건 보고 대상이에요.'],
      close: ['다음엔 경위서예요.', '다 봤어요.'],
      drops: KIND,
    },
  },
  eunbi: {
    name: '명서희',
    title: '부장',
    role: '인사 담당 사신. 계약서는 끝까지 펼쳐 본 사람이 없어요. 연차 신청서는 반려가 기본값이에요.',
    askFor: '인사 · 평가 (연차는 묻지 마요)',
    talk: ['여기 서명만 하시면 돼요. 영원히.', '연차요? 사후에 쓰실 수 있어요.', '야근 수당은 영혼에 포함돼 있어요.'],
    look: {
      skin: '#fbece6',
      hair: 'long',
      hairColor: '#b79aa0',
      outfit: 'cardigan',
      outfitColor: '#121417',
      accessory: 'none',
    },
    voice: {
      open: ['규정상', '계약서 666쪽을 보면'],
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
  // The orders come from 야근희 there, whoever the line was written for.
  t = t.replace(/마도진/g, blackCast.devil!.name)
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

/** The first words on the path, from 한백야 (in 한결's place). */
export const blackLeadTexts = {
  start:
    '한백야예요. 개발1팀 팀장이고, 보시다시피 뱀파이어예요. 미들로 들어왔으니 기초는 안다고 볼게요. 모르면 기록실의 기초 교육을 혼자 봐요. 질문은 하루 한 번만 받아요.',
  transfer: '본사에서 왔다면서요. 본사 습관은 버려요. 여긴 지옥이라 친절하게 안 가르쳐요.',
}
