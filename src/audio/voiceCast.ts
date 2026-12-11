import type { ActorId } from '../game/scene'
import type { Mood } from '../data/looks'
import type { VoiceLine } from './voiceLines'

/**
 * The casting sheet for recorded voices (tools/voice): which Gemini voice plays whom, and how they
 * talk. The game never loads this file; only the tool does, to write the actor's notes.
 *
 * The player has no voice on purpose (the player is whoever is playing): their lines keep the
 * typing notes. Voices are Gemini's prebuilt ones (https://ai.google.dev/gemini-api/docs/speech-generation).
 */
export interface CastEntry {
  name: string
  /** Gemini prebuilt voice name. */
  voice: string
  /** Who they are and how they sound, for the actor. */
  about: string
}

export const voiceCast: Partial<Record<ActorId, CastEntry>> = {
  devil: {
    name: '마도진',
    voice: 'Alnilam',
    about:
      '개발본부 실장, 40대 남성. 낮고 단단한 목소리, 말이 빠르고 끝을 딱 끊는다. 화를 크게 지르기보다 눌러 담아 차갑게 몰아붙이는 타입. 존댓말을 쓰지만 날이 서 있다.',
  },
  angel: {
    name: '한결',
    voice: 'Sulafat',
    about:
      '서비스개발팀 팀장, 30대 후반 여성. 부드럽고 따뜻한 중저음, 말끝을 살짝 올리며 웃음기가 묻어난다. 신입을 아끼는 다정한 선배 말투.',
  },
  cto: {
    name: '백도윤',
    voice: 'Sadaltager',
    about: 'CTO, 50대 남성. 차분하고 여유 있는 낮은 목소리, 천천히 또박또박. 무게감 있지만 미소가 느껴진다.',
  },
  park: {
    name: '박지훈',
    voice: 'Puck',
    about: '백엔드 개발자, 30살 남성. 밝고 자신감 넘치는 빠른 말투, 장난기가 있다. 실수하면 멋쩍게 웃으며 얼버무린다.',
  },
  seojun: {
    name: '이서준',
    voice: 'Fenrir',
    about: '입사 동기 인턴, 20대 중반 남성. 들뜨고 에너지가 넘친다. 말이 빠르고 감탄을 자주 한다.',
  },
  yuna: {
    name: '최유나',
    voice: 'Erinome',
    about: 'Git · 배포 담당, 30살 여성. 침착하고 정확한 말투, 군더더기 없이 또박또박. 감정을 잘 드러내지 않는다.',
  },
  sungho: {
    name: '윤성호',
    voice: 'Achird',
    about: 'DBA, 40대 초반 남성. 온화하고 조금 수줍은 목소리, 조심스럽고 친절하게 설명한다.',
  },
  haneul: {
    name: '김하늘',
    voice: 'Laomedeia',
    about: '데이터 엔지니어, 20대 후반 여성. 밝고 활기찬 높은 톤, 웃음이 많다.',
  },
  jaehyun: {
    name: '문재현',
    voice: 'Umbriel',
    about: '캐시 · 문서 DB 담당, 30대 후반 남성. 느긋하고 졸린 듯 여유로운 말투, 커피를 들고 있다.',
  },
  jiyoon: {
    name: '서지윤',
    voice: 'Zephyr',
    about: '스트리밍 담당, 30살 여성. 재치 있고 빠른 말투, 장난스럽게 비꼬는 맛이 있다.',
  },
  taesik: {
    name: '오태식',
    voice: 'Algenib',
    about: '리눅스 서버 담당, 40대 남성. 과묵하고 거친 목소리, 짧게 툭툭 말한다.',
  },
  bora: {
    name: '강보라',
    voice: 'Kore',
    about: '보안 엔지니어, 30대 여성. 차갑고 단호한 목소리, 핵심만 짧게 말한다.',
  },
  eunbi: {
    name: '나은비',
    voice: 'Despina',
    about: '인사팀, 30대 초반 여성. 공손하고 우아한 목소리, 상냥하지만 업무적으로 깔끔하다.',
  },
}

/** How a face reads as a voice. */
export const moodDirection: Record<Mood, string> = {
  neutral: '평소 말투로 자연스럽게.',
  smile: '웃는 얼굴로, 목소리에 미소가 묻어나게.',
  angry: '화가 나 있다. 목소리를 깔고 또박또박 몰아붙인다.',
  sigh: '한숨을 섞어, 지치고 어이없다는 듯이.',
  surprised: '놀라서 목소리가 살짝 올라간다.',
}

/**
 * Words the actor should say the way people in a Korean office do (Gemini reads some of them as
 * English otherwise). Whole words only; the screen keeps the original.
 */
export const sayAs: Record<string, string> = {
  DB: '디비',
  WHERE: '웨어',
  DROP: '드롭',
  UPDATE: '업데이트',
  SELECT: '셀렉트',
  COMMIT: '커밋',
  BEGIN: '비긴',
  PR: '피알',
  push: '푸시',
  main: '메인',
  '.gitignore': '깃 이그노어',
  git: '깃',
}

export function sayable(text: string): string {
  let out = text
  for (const [word, said] of Object.entries(sayAs)) {
    const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // "DB 에서" → "디비에서": the space before a particle is how this game writes, not how it is said.
    const particle = '(?:\\s(?=(?:에서|으로|에|를|을|가|이|는|은|로|와|과|의|도|요)(?![가-힣])))?'
    out = out.replace(new RegExp(`(?<![A-Za-z.])${esc}(?![A-Za-z]|\\.[A-Za-z])${particle}`, 'g'), said)
  }
  // ㅋㅋ · ㅎㅎ · ㅠㅠ are written laughs and tears, not words to read.
  return out
    .replace(/\s*[ㄱ-ㅎㅏ-ㅣ]{2,}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** The notes and the line, as sent to the voice model. */
export function actorScript(line: VoiceLine, about: string): string {
  const cast = voiceCast[line.who]
  if (!cast) throw new Error(`목소리가 없는 사람: ${line.who}`)
  const name = (who: string) => voiceCast[who as ActorId]?.name ?? '신입 (주인공)'
  const before = line.before.map((b) => `${name(b.who)}: "${sayable(b.text)}"`).join(' / ')
  return [
    '# 연기 지시',
    '한국어 회사 생활 게임의 성우로서 아래 "대사" 한 줄만 소리 내어 연기하세요. 지시문, 인물 이름, 상황 설명은 읽지 마세요.',
    `- 인물: ${cast.name}. ${cast.about}`,
    `- 장면: ${about}`,
    before ? `- 바로 앞 대사: ${before}` : '- 장면의 첫 대사예요.',
    `- 이번 줄의 감정: ${moodDirection[line.mood]}${line.direction ? ` ${line.direction}` : ''}`,
    '',
    '# 대사',
    sayable(line.spoken),
  ].join('\n')
}
