import { SUBSIDIARY } from '../data/black'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { blackSpecs } from './black'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/**
 * 블랙기업 루트의 길 하나 (docs/GAPS_PLAN.md G-9e): 본사 is hiring and the player has an interview.
 * The answers are written from what the player actually did at the subsidiary (my-work.md lists
 * the black work up to senior with what each changed): the hardest piece of work with a result,
 * what the player changed, and why move, said forward (what to learn) rather than against the old
 * company. After it 본사 makes the offer (game/black.ts `askToReturn`, from the portal).
 */
export const DIR = `${HOME}/interview`
export const OFFER = `${DIR}/offer.md`
export const WORK = `${DIR}/my-work.md`
export const TEMPLATE = `${HOME}/templates/interview.md`
export const DOC = `${DIR}/ANSWERS.md`

/** The black work a senior has done by now: intern to senior. */
const DONE = blackSpecs.filter((s) => ['intern', 'junior', 'mid', 'senior'].includes(s.rank))
export const TITLES = DONE.map((s) => s.title)

const OFFER_TEXT = `# 본사 데이터플랫폼팀 경력 채용 (면접 안내)

면접 질문 (답은 ANSWERS.md 로 미리 정리해 오세요)
1. 가장 어려웠던 일: 무엇을 했고, 결과가 어땠나요? (숫자로)
2. 바꾼 것: 일하는 방식을 바꾼 적이 있나요?
3. 옮기려는 이유: 왜 본사인가요?

전 직장 험담은 감점 요소예요. 앞으로 하고 싶은 일을 들려 주세요.
`

const WORK_TEXT = `# ${SUBSIDIARY}에서 한 일

${DONE.map((s) => `- ${s.title}: ${s.summary} (바꾼 것: ${s.culture})`).join('\n')}
`

const TEMPLATE_TEXT = `# 면접 답변

## 가장 어려웠던 일

## 바꾼 것

## 옮기려는 이유
`

export const FILLED = `# 면접 답변

## 가장 어려웠던 일
${TITLES.find((t) => t.includes('백업')) ?? TITLES[0]}: 백업이 2주 전에 멈춘 걸 찾아 새로 뜨고, 원본과 건수 · 합계 12건이 같은 걸 확인했어요.

## 바꾼 것
${TITLES.find((t) => t.includes('야근')) ?? TITLES[1]}: 야근을 기록하고 대체휴가로 갚는 규칙을 만들었어요.

## 옮기려는 이유
본사 데이터플랫폼팀에서 더 큰 데이터와 팀으로 배우고 싶어요. 자회사에서 익힌 기록하는 습관을 거기서도 쓰고 싶어요.
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.mkdirp(`${HOME}/templates`)
  await disk.writeText(OFFER, OFFER_TEXT)
  await disk.writeText(WORK, WORK_TEXT)
  await disk.writeText(TEMPLATE, TEMPLATE_TEXT)
  if (await disk.exists(DOC)) await disk.pfs.unlink(DOC)
}

const BADMOUTH = /블랙|최악|쓰레기|지옥|탈출|도망|마도진|실장|욕을|못 버티/

/** What is wrong with the answers, or null when they are good (for the check and `stuck`). */
export function interviewProblem(doc: string | null): string | null {
  if (!doc) return 'ANSWERS.md 가 아직 없어요.'
  const body = (s: string) => sectionBody(doc, s)
  for (const s of ['가장 어려웠던 일', '바꾼 것', '옮기려는 이유']) if (!body(s)) return `"${s}" 칸이 비었어요.`
  const hard = body('가장 어려웠던 일')!
  if (!TITLES.some((t) => hard.includes(t)))
    return '가장 어려웠던 일은 my-work.md 에 있는 업무 이름으로 시작해요. 면접관은 지어낸 일보다 실제 일을 물어봐요.'
  if (!/\d/.test(hard)) return '결과를 숫자로 붙여요 (몇 건, 몇 분, 몇 명). 숫자가 있으면 이야기가 믿을 만해져요.'
  if (!TITLES.some((t) => body('바꾼 것')!.includes(t))) return '바꾼 것도 my-work.md 의 업무 이름과 함께 적어요.'
  const why = body('옮기려는 이유')!
  if (BADMOUTH.test(doc))
    return '전 직장이나 사람을 탓하는 말이 있어요. 면접에서는 감점이에요. 떠나는 이유보다 가고 싶은 이유를 써요.'
  if (!/배우|성장|하고 싶|해 보고 싶|더 큰/.test(why))
    return '옮기려는 이유는 앞으로 하고 싶은 일로 써요 (무엇을 배우고 싶은지).'
  return null
}

export const blackExit: MissionDef = {
  id: 'black-exit-interview',
  title: '본사 경력 채용 면접',
  summary: `본사 데이터플랫폼팀이 경력을 뽑는다. ${SUBSIDIARY}에서 실제로 한 일로 면접 답변을 준비한다: 가장 어려웠던 일 (숫자로), 바꾼 것, 옮기려는 이유 (험담 없이).`,
  rank: '시니어',
  skill: 'Linux · 커리어',
  service: SUBSIDIARY,
  from: 'devil',
  path: 'black',
  chapter: 'lead-hiring',
  names: ['~/interview/ANSWERS.md'],
  parSeconds: 480,
  parCommands: 5,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'read',
      label: 'offer.md 와 my-work.md 를 읽고 답변 양식 만들기',
      hint: '`cd ~/interview` → `cat offer.md my-work.md` → `cp ~/templates/interview.md ANSWERS.md`',
      check: async (ws) => ws.disk.exists(DOC),
    },
    {
      id: 'doc',
      label: 'ANSWERS.md: 실제 업무 · 숫자 · 바꾼 것 · 험담 없는 이유',
      hint: '`code ANSWERS.md`. 업무 이름은 my-work.md 그대로, 결과에 숫자, 이유는 "무엇을 배우고 싶은지".',
      check: async (ws) => interviewProblem(await ws.disk.readText(DOC).catch(() => null)) === null,
      async stuck(ws) {
        const doc = await ws.disk.readText(DOC).catch(() => null)
        return doc ? interviewProblem(doc) : null
      },
    },
  ],

  solution: [
    {
      title: '질문과 내 기록',
      commands: ['cd ~/interview', 'cat offer.md', 'cat my-work.md', 'cp ~/templates/interview.md ANSWERS.md'],
      text: '질문 셋, 그리고 지금까지 한 일. 답은 모두 여기서 나온다.',
    },
    {
      title: '답변 쓰기',
      commands: [],
      edit: { file: DOC, find: TEMPLATE_TEXT, replace: FILLED },
      text: '실제 일과 숫자, 바꾼 규칙, 그리고 가고 싶은 이유. 떠나는 이유는 말하지 않아도 된다.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '본사에서 경력 채용 공고 났더군요. …보든 말든 알아서 해요. 일은 그대로 해 놓고.' },
      { from: 'angel', text: '면접 질문 받아 왔어요. ~/interview. 여기서 한 일, 생각보다 많아요. 그걸로 답하면 돼요.' },
    ],
    steps: {},
    complete: [
      { from: 'angel', text: '면접 잘 봤대요! 본사 인사팀에서 포털로 연락 준대요. 가든 남든, 당신이 정해요.' },
      { from: 'devil', text: '…답변 봤어요. 우리 회사 욕은 없더군요. 그건 고맙네요.' },
    ],
  },
}
