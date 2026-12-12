/**
 * 법정 의무교육 (docs/GAPS_PLAN.md G-2c): once a year, before the quarterly review. Short case
 * questions instead of videos, five a course. The legal basis was checked on 2026-12-12 (STATUS.md):
 * 남녀고용평등법 제13조 (성희롱 예방교육 연 1회 이상), 장애인고용촉진법 제5조의2 (장애인 인식개선
 * 교육 연 1회 이상), 개인정보 보호법 제28조 (개인정보취급자 교육). 정보보안 is the company's own rule,
 * taken in the same round. The questions are about what to do, not about fine amounts.
 */

export interface LegalQuestion {
  q: string
  choices: string[]
  /** Index into `choices`. */
  answer: number
  why: string
}

export interface LegalCourse {
  id: 'privacy' | 'security' | 'harassment' | 'disability'
  title: string
  /** Where the duty comes from, shown on the course. */
  basis: string
  questions: LegalQuestion[]
}

/** Correct answers needed out of five to finish a course (it can be taken again). */
export const LEGAL_PASS = 4

const written: LegalCourse[] = [
  {
    id: 'privacy',
    title: '개인정보보호',
    basis: '개인정보 보호법 제28조: 개인정보를 다루는 직원은 정기적으로 교육을 받아요.',
    questions: [
      {
        q: '고객이 "제 제보 기록을 지워 주세요" 라고 문의했어요. 먼저 할 일은?',
        choices: [
          '바로 DB 에서 지운다',
          '본인인지 확인하고, 정해진 절차 (요청 접수 · 기한 안 처리 · 결과 안내) 대로 처리한다',
          '삭제는 안 된다고 답한다',
        ],
        answer: 1,
        why: '삭제 요청은 정보주체의 권리예요. 본인 확인 없이 지우면 남의 요청으로 지울 수도 있고, 무시하면 권리 침해예요.',
      },
      {
        q: '버그를 재현하려고 운영 회원 데이터가 필요해요. 가장 알맞은 것은?',
        choices: [
          '운영 DB 를 통째로 내 PC 에 내려받는다',
          '이름 · 전화번호를 가린 (마스킹) 데이터나 필요한 열만 권한을 받아 본다',
          '동료 계정을 빌려 조회한다',
        ],
        answer: 1,
        why: '필요한 만큼만, 가려서 보는 게 원칙이에요 (최소 수집 · 최소 열람). 계정 공유는 그 자체로 위반이에요.',
      },
      {
        q: '고객 문의 화면을 메신저 팀 방에 캡처해 올리려고 해요. 화면에 고객 전화번호가 보여요.',
        choices: ['그대로 올린다', '번호를 가리고 올리거나, 티켓 링크만 공유한다', '개인 메신저로 보낸다'],
        answer: 1,
        why: '캡처는 쉽게 퍼지고 지워지지 않아요. 업무 시스템 안의 링크로 공유하면 권한 있는 사람만 봐요.',
      },
      {
        q: '로그를 보다가 비밀번호가 평문으로 찍힌 줄을 찾았어요.',
        choices: [
          '내가 본 건 괜찮으니 넘어간다',
          '로그 담당자 · 보안팀에 알리고, 로그에서 빼는 수정을 한다',
          '그 줄만 지운다',
        ],
        answer: 1,
        why: '로그는 여러 사람이 봐요. 알리고 원인 (로그에 찍는 코드) 을 고쳐야 다시 안 생겨요.',
      },
      {
        q: '퇴사한 회원의 정보, 언제까지 두나요?',
        choices: [
          '나중에 쓸 수 있으니 계속',
          '정해 둔 보관 기간이 지나면 파기하고, 법으로 남겨야 하는 것만 분리 보관',
          '바로 전부 지운다',
        ],
        answer: 1,
        why: '목적이 끝난 개인정보는 지체 없이 파기해요. 다른 법이 보관을 요구하는 것 (거래 기록 등) 만 따로 둬요.',
      },
    ],
  },
  {
    id: 'security',
    title: '정보보안',
    basis: '회사 정보보안 규정 (입사 때 서명한 정보보안 서약과 같은 내용이에요).',
    questions: [
      {
        q: '"[긴급] 급여 명세서 확인" 메일의 링크 주소가 dativus-payroll.co 예요.',
        choices: ['눌러서 로그인해 본다', '누르지 않고 보안팀에 신고한다', '동료에게 전달해 물어본다'],
        answer: 1,
        why: '회사 주소와 비슷한 다른 도메인은 피싱의 흔한 모양이에요. 전달하면 피해가 늘어요.',
      },
      {
        q: '실수로 API 키를 GitHub 공개 저장소에 올렸어요. 가장 먼저 할 일은?',
        choices: [
          '커밋을 지우고 조용히 넘어간다',
          '그 키를 바로 폐기 · 교체하고 보안팀에 알린다',
          '저장소를 비공개로 바꾼다',
        ],
        answer: 1,
        why: '올라간 순간 이미 복사됐을 수 있어요. 키를 죽이는 게 먼저, 기록 정리는 그다음이에요.',
      },
      {
        q: '카페에서 일하는데 공용 와이파이밖에 없어요.',
        choices: ['그냥 사내 시스템에 접속한다', 'VPN 을 켜고 접속한다', '개인 노트북으로 옮겨 일한다'],
        answer: 1,
        why: '공용망은 누가 엿볼 수 있어요. 회사 밖에서는 VPN 으로만 사내 시스템에 들어가요.',
      },
      {
        q: '점심 먹으러 자리를 비워요.',
        choices: ['금방 오니 그대로 둔다', '화면을 잠근다 (Windows + L)', '모니터만 끈다'],
        answer: 1,
        why: '잠기지 않은 PC 는 누구나 내 계정으로 쓸 수 있어요. 모니터를 꺼도 PC 는 열려 있어요.',
      },
      {
        q: '친한 선배가 급하다며 내 비밀번호를 알려 달래요.',
        choices: ['선배니까 알려 준다', '알려 주지 않고, 필요한 권한을 신청하도록 안내한다', 'OTP 만 알려 준다'],
        answer: 1,
        why: '계정은 나만 써요. 그 계정으로 한 일은 모두 내 기록으로 남아요.',
      },
    ],
  },
  {
    id: 'harassment',
    title: '직장 내 성희롱 예방',
    basis: '남녀고용평등법 제13조: 사업주는 해마다 성희롱 예방교육을 해야 하고, 직원은 받아야 해요.',
    questions: [
      {
        q: '회식 자리에서 상사가 신입의 외모를 두고 농담을 계속해요. 신입은 웃지만 불편해 보여요.',
        choices: [
          '웃고 있으니 괜찮다',
          '듣는 사람이 성적 굴욕감을 느꼈다면 성희롱이 될 수 있다',
          '회식은 업무가 아니라 상관없다',
        ],
        answer: 1,
        why: '판단 기준은 말한 사람의 의도가 아니라 피해자의 입장이에요. 회식처럼 업무와 이어진 자리도 직장 내예요.',
      },
      {
        q: '동료가 성희롱을 당했다고 털어놓았어요. 알맞은 것은?',
        choices: [
          '모두에게 알려 조심하게 한다',
          '이야기를 들어 주고, 사내 고충 창구 (인사팀) 나 외부 기관에 신고할 수 있다고 알려 준다',
          '가해자에게 직접 따진다',
        ],
        answer: 1,
        why: '피해자가 원하지 않는 공개는 2차 피해예요. 신고 창구를 알려 주고 결정은 피해자가 해요.',
      },
      {
        q: '신고를 받은 회사가 해서는 안 되는 것은?',
        choices: [
          '지체 없이 조사한다',
          '조사 중 피해자가 원하면 근무 장소를 바꿔 준다',
          '신고한 사람을 다른 팀으로 보내 불이익을 준다',
        ],
        answer: 2,
        why: '신고했다는 이유로 불리하게 대하는 건 법으로 금지돼요. 조사와 피해자 보호는 회사의 의무예요.',
      },
      {
        q: '메신저로 성적인 이미지를 "웃기다" 며 단체방에 올렸어요.',
        choices: ['장난이니 괜찮다', '시각적 성희롱이 될 수 있다', '업무 시간이 아니면 상관없다'],
        answer: 1,
        why: '말뿐 아니라 그림 · 영상 · 메시지도 성희롱이에요. 업무 메신저 단체방은 직장 안이에요.',
      },
      {
        q: '고객사 담당자가 미팅 중 성적인 말을 했어요.',
        choices: ['고객이니 참는다', '회사에 알리면, 회사는 근무 장소 변경 등 조치를 해야 한다', '혼자 해결한다'],
        answer: 1,
        why: '고객 등 제3자에게 당한 성희롱도 알릴 수 있고, 회사는 피해 직원을 보호할 조치를 해요.',
      },
    ],
  },
  {
    id: 'disability',
    title: '직장 내 장애인 인식 개선',
    basis: '장애인고용촉진 및 직업재활법 제5조의2: 사업주와 직원은 해마다 인식 개선 교육을 받아요.',
    questions: [
      {
        q: '휠체어를 쓰는 동료가 문 앞에 있어요.',
        choices: ['말없이 휠체어를 밀어 준다', '"도와드릴까요?" 먼저 묻고, 원하는 방법대로 돕는다', '모른 척한다'],
        answer: 1,
        why: '휠체어는 몸의 일부처럼 여겨요. 도움은 먼저 묻고, 그 사람이 원하는 방식으로요.',
      },
      {
        q: '시각장애가 있는 동료가 우리 사내 웹을 쓰기 어렵대요. 개발자로서 할 수 있는 것은?',
        choices: [
          '어쩔 수 없다',
          '이미지에 대체 텍스트, 키보드로 모두 쓸 수 있게, 화면 낭독기로 점검한다',
          '글씨만 크게 한다',
        ],
        answer: 1,
        why: '웹 접근성은 개발자의 일이에요. 대체 텍스트 · 키보드 조작 · 낭독기 점검이 기본이에요.',
      },
      {
        q: '청각장애가 있는 동료가 회의에 들어와요.',
        choices: ['나중에 요약만 전한다', '실시간 자막이나 문자 통역을 준비하고, 회의록을 함께 쓴다', '말을 크게 한다'],
        answer: 1,
        why: '같은 시간에 같은 내용을 받는 게 중요해요 (정당한 편의 제공).',
      },
      {
        q: '"장애인" 을 부르는 말로 알맞은 것은?',
        choices: ['장애우', '장애인', '장애자'],
        answer: 1,
        why: '법과 공식 용어는 "장애인" 이에요. 장애가 없는 사람은 "정상인" 이 아니라 "비장애인" 이라고 해요.',
      },
      {
        q: '채용 면접에서 지원자에게 장애 정도를 꼬치꼬치 묻는 건?',
        choices: ['직무와 상관없으면 차별이 될 수 있다', '궁금하니 물어도 된다', '장애인 전형이면 된다'],
        answer: 0,
        why: '직무 수행과 관계없는 장애 관련 질문 · 판단은 차별이에요. 필요한 편의가 무엇인지는 물을 수 있어요.',
      },
    ],
  },
]

/** The choices in a fixed order per question, so the right answer is not always in the same place. */
function mixed(c: LegalCourse, at: number): LegalCourse {
  return {
    ...c,
    questions: c.questions.map((q, i) => {
      const n = q.choices.length
      const k = (i * 2 + at) % n
      return { ...q, choices: [...q.choices.slice(k), ...q.choices.slice(0, k)], answer: (q.answer - k + n) % n }
    }),
  }
}

export const legalCourses: LegalCourse[] = written.map(mixed)

export const legalCourseById = Object.fromEntries(legalCourses.map((c) => [c.id, c])) as Record<
  LegalCourse['id'],
  LegalCourse
>
