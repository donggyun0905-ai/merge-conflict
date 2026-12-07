import type { AiBy } from '../game/ai'
import type { AiReview } from '../founder/rubric'
import type { SceneDef } from '../game/scene'

/**
 * 창업자 루트 (docs/FOUNDER.md): the words, the resignation talk and the shapes kept in the save.
 * The project topics and their scoring live in src/founder.
 */

/** 아이디어 → 기획 → 구현 → 테스트 → 문서 → 데모: each is reached by a result, not a button. */
export type FounderStage = 'idea' | 'plan' | 'build' | 'test' | 'docs' | 'demo'

export const founderStages: { id: FounderStage; name: string; how: string }[] = [
  { id: 'idea', name: '아이디어', how: '주제를 고르면 키트가 깔려요' },
  { id: 'plan', name: '기획', how: '프로젝트 태그를 단 ADR 이나 회의록 1개' },
  { id: 'build', name: '구현', how: 'SPEC 의 기본 동작이 모두 맞아요' },
  { id: 'test', name: '테스트', how: '테스트가 통과하고 흔한 실수를 하나 이상 잡아요' },
  { id: 'docs', name: '문서', how: 'README 체크리스트 3개 이상' },
  { id: 'demo', name: '데모', how: '데모데이에 발표해요' },
]

/** The six parts of the 100 points. `ai` is the AI review (0 without one). */
export interface FounderPoints {
  behavior: number
  tests: number
  quality: number
  docs: number
  records: number
  ai: number
}

export const pointParts: { id: keyof FounderPoints; name: string; max: number }[] = [
  { id: 'behavior', name: '동작', max: 30 },
  { id: 'tests', name: '테스트', max: 15 },
  { id: 'quality', name: '코드 품질', max: 15 },
  { id: 'docs', name: '문서', max: 10 },
  { id: 'records', name: '기록', max: 10 },
  { id: 'ai', name: '설계 · 완성도', max: 20 },
]

/** One demo day. */
export interface FounderDemo {
  day: number
  points: FounderPoints
  total: number
  /** Who did the AI review: the player's own key, our server, or nobody. */
  ai: AiBy
  review?: AiReview | null
}

/** What the board shows after "점검하기": the points and the checks behind them. */
export interface FounderCheck {
  day: number
  points: FounderPoints
  total: number
  /** Short lines of what is missing, most points first. */
  todo: string[]
  /** The AI review behind `points.ai` (absent in checks saved before it existed). */
  ai?: { by: AiBy; review: AiReview | null; note: string }
}

/** How the ending is titled, by the best demo day. */
export const founderTitles: { atLeast: number; title: string; desc: string }[] = [
  { atLeast: 100, title: '만점 데모', desc: '심사역이 펜을 내려놓았어요. 고칠 곳을 찾지 못했대요.' },
  { atLeast: 85, title: '투자 제안을 받은 창업자', desc: '데모가 끝나자 명함이 쌓였어요. 이제 팀을 꾸릴 차례예요.' },
  { atLeast: 60, title: '첫 고객을 만난 창업자', desc: '완벽하진 않아도 쓰는 사람이 생겼어요. 거기서부터 시작이에요.' },
  { atLeast: 0, title: '다시 시작하는 창업자', desc: '이번엔 여기까지. 그래도 처음부터 끝까지 혼자 만들어 봤어요.' },
]

export const founderTitleOf = (best: number) => founderTitles.find((t) => best >= t.atLeast)!

export const founderTexts = {
  /** The morning the player could ask for the talk. */
  offer:
    '인사팀 나은비 매니저한테 들었어요. 요즘 창업 자금을 모으고 있다면서요? 마음이 정해지면 포털에서 `퇴사 상담`을 신청할 수 있대요. …저는 붙잡고 싶지만요.',
  /** Right after resigning. */
  mentor:
    '이제 팀장 말고 멘토로 불러 줘요. 매일 출근 도장은 없지만, 막히면 언제든 메신저 줘요. 먼저 프로젝트 보드에서 주제부터 골라 봐요.',
  investor:
    '퇴사 처리 끝났어요. 그리고 이제부터 나는 투자 심사역으로 보는 거예요. 데모데이에 숫자로 보여 줘요. 말 말고.',
  /** Demo day morning. */
  demoDay: '오늘이 데모데이예요. 프로젝트 보드에서 발표하면 지금 저장소 그대로 심사해요.',
  /** Running costs paid. */
  cost: (left: string) => `운영비가 나갔어요. 남은 창업 자금 ${left}.`,
  broke: '자금이 바닥났네요. 그래도 데모데이는 와요. 이제 남은 건 점수뿐이에요.',
  /** 마도진 after a demo, by the total. */
  verdict(total: number): string {
    if (total >= 85) return `${total}점. …솔직히 놀랐어요. 이 정도면 다음 라운드 이야기를 해도 되겠네요.`
    if (total >= 60) return `${total}점. 돌아가긴 하네요. 테스트랑 문서가 받쳐 주면 더 올라가요.`
    if (total >= 30) return `${total}점. 아이디어는 알겠는데, 아직 제품이 아니에요.`
    return `${total}점. 데모데이에 키트를 들고 온 건가요?`
  },
  /** 한결 after a demo. */
  cheer: '발표 고생했어요! 보드에 점검 결과가 남아 있어요. 모자란 칸부터 채워 봐요.',
}

/** The two letters on the ending page, by the best demo day. */
export function founderLetters(best: number, title: string): { from: 'angel' | 'devil'; text: string }[] {
  const mentor =
    best >= 85
      ? `「${title}」, 끝까지 혼자 해냈네요. 테스트가 실수를 잡아 주고, README 만 읽어도 쓸 수 있는 저장소. 회사에서 배운 걸 전부 꺼내 쓴 게 보여요. 자랑스러워요.`
      : best >= 60
        ? `「${title}」, 돌아가는 걸 만들었어요. 그게 제일 어려운 첫걸음이에요. 다음엔 테스트를 먼저 써 봐요. 그럼 고치는 게 무섭지 않아요.`
        : `「${title}」, 이번엔 여기까지였지만 SPEC 을 읽고 저장소를 처음부터 꾸려 본 경험은 남아요. 언제든 다시 시작해요. 메신저는 늘 열려 있어요.`
  const investor =
    best >= 85
      ? `${best}점. 숫자로 보여 달라고 했더니 정말 숫자로 보여 줬네요. 다음 라운드 미팅 잡죠.`
      : best >= 60
        ? `${best}점. 첫 고객은 생기겠네요. 투자는… 다음 데모데이에 다시 이야기해요.`
        : `${best}점. 솔직히 아직은 투자할 수 없어요. 그래도 나간다고 했을 때보다는 덜 걱정돼요.`
  return [
    { from: 'angel', text: mentor },
    { from: 'devil', text: investor },
  ]
}

/** The first paragraph of a README (what the project is), for the ending page. */
export function readmeIntro(readme: string): string {
  const lines = readme.split('\n')
  const out: string[] = []
  for (const line of lines) {
    const t = line.trim()
    if (!t || t.startsWith('#') || t.startsWith('```')) {
      if (out.length) break
      continue
    }
    out.push(t)
  }
  return out.join(' ')
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface FounderPage {
  title: string
  ending: string
  intro: string
  best: number
  points: FounderPoints
  stages: { name: string; day: number | null }[]
  demos: FounderDemo[]
  readme: string
}

/** index.html for the exported project: one static page, sky blue and black, no scripts. */
export function founderPageHtml(p: FounderPage): string {
  const parts = pointParts.map((x) => `<tr><td>${x.name}</td><td>${p.points[x.id]} / ${x.max}</td></tr>`).join('')
  const stages = p.stages
    .map(
      (s) =>
        `<li class="${s.day === null ? '' : 'on'}">${s.name}<small>${s.day === null ? '-' : `Day ${s.day}`}</small></li>`,
    )
    .join('')
  const demos = p.demos.map((d, i) => `<li>${i + 1}회차 · Day ${d.day} · <b>${d.total}점</b></li>`).join('')
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(p.title)}</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;color:#111418;background:#eaf4fb}
header{background:#121417;color:#fff;padding:40px 24px}
header p{margin:0;color:#8fcdf0;font-size:13px}
h1{margin:8px 0 0;font-size:32px}
main{max-width:760px;margin:0 auto;padding:24px}
section{background:#fff;border:1px solid #d7e7f3;border-radius:12px;padding:16px 20px;margin-bottom:16px}
h2{margin:0 0 10px;font-size:14px;color:#5a6672}
table{border-collapse:collapse;width:100%}td{padding:6px 0;border-bottom:1px solid #d7e7f3}td+td{text-align:right;font-weight:700}
ol{display:flex;gap:8px;padding:0;list-style:none;flex-wrap:wrap}ol li{flex:1;min-width:90px;padding:8px;border-radius:8px;background:#f0f7fc}
ol li.on{background:#2f8fd0;color:#fff}small{display:block;font-size:12px;opacity:.8}
pre{white-space:pre-wrap;font-size:13px;line-height:1.6}
</style>
</head>
<body>
<header><p>${escapeHtml(p.ending)} · 최고 ${p.best}점</p><h1>${escapeHtml(p.title)}</h1></header>
<main>
<section><h2>소개</h2><p>${escapeHtml(p.intro || '소개가 아직 없어요.')}</p></section>
<section><h2>점수</h2><table>${parts}</table></section>
<section><h2>단계</h2><ol>${stages}</ol></section>
<section><h2>데모데이</h2><ul>${demos}</ul></section>
<section><h2>README.md</h2><pre>${escapeHtml(p.readme)}</pre></section>
</main>
</body>
</html>
`
}

/** The talk with HR: both bosses come in; the last choice is the player's, and asked twice. */
export function resignScene(name: string | null): SceneDef {
  const who = name ?? '당신'
  return {
    id: 'founder-resign',
    title: '퇴사 상담',
    steps: [
      { place: 'bossRoom' },
      { enter: 'eunbi', at: 'center', mood: 'neutral' },
      { enter: 'player', at: 'right', from: 'right' },
      { say: 'eunbi', text: `${who} 님, 면담 신청 받았어요. 창업 준비하신다고요.` },
      {
        say: 'eunbi',
        text: '안내드릴 게 있어요. 퇴사하면 이 회사로는 돌아올 수 없어요 (연봉도, 진급도, 이 자리도요).',
      },
      { enter: 'angel', at: 'left', from: 'left', mood: 'sigh' },
      { say: 'angel', text: '정말 가는 거예요? …그래도 응원할게요. 혼자 만들어 보는 건 꼭 한 번 해 볼 만한 일이에요.' },
      { exit: 'angel', to: 'left' },
      { enter: 'devil', at: 'left', from: 'left', mood: 'angry' },
      { gesture: 'devil', is: 'crossArms' },
      { say: 'devil', text: '돌아올 자리는 없어요. 나가서 망해도요. 그래도 가요?' },
      {
        choose: [
          {
            id: 'resign',
            label: '퇴사하고 창업한다',
            then: [
              { say: 'player', text: '네. 제 회사를 만들어 보겠습니다.' },
              { say: 'eunbi', text: '마지막으로 한 번 더 여쭤볼게요 (규정이라서요). 이 슬롯에서는 되돌릴 수 없어요.' },
              {
                choose: [
                  {
                    id: 'confirm',
                    label: '확정한다',
                    then: [
                      {
                        say: 'eunbi',
                        text: '알겠어요. 오늘부로 퇴사 처리할게요 (서류는 제가 챙길게요). 앞날을 응원해요!',
                      },
                      { gesture: 'devil', is: 'none' },
                      { say: 'devil', text: '…데모데이에서 봐요.' },
                    ],
                  },
                  {
                    id: 'back',
                    label: '조금 더 생각해 본다',
                    then: [
                      {
                        say: 'eunbi',
                        text: '네, 천천히 정하세요. 한 달쯤 뒤에 다시 이야기해요 (일정은 제가 잡아 둘게요).',
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'stay',
            label: '남는다',
            then: [
              { say: 'player', text: '아직은 여기서 더 배우겠습니다.' },
              { say: 'devil', text: '…그럼 내일도 9시예요.' },
            ],
          },
        ],
      },
      { exit: 'devil', to: 'left' },
      { exit: 'eunbi', to: 'left' },
    ],
  }
}
