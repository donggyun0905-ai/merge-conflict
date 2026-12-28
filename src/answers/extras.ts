/**
 * 답지, beyond the jobs: the emergencies made of short problems (골든 타임), 사건 수첩, 인턴 가르치기, 갈림길,
 * 염라현의 재판, the daily problems, 팀 프로젝트, and every quiz. What is made from a seed is written with one
 * example: its numbers differ in the game, the way to them does not.
 */
import { bankProblems } from '../data/bank'
import type { BankStep } from '../data/bank/types'
import { blackCast } from '../data/blackCast'
import { helpRequests } from '../data/bond'
import type { StaffId } from '../data/staff'
import { dailyTemplates } from '../data/daily'
import type { DailyProblem } from '../data/daily'
import { Rand } from '../data/daily/rand'
import { goldenEvents, hellEvents } from '../data/golden'
import type { GoldenEvent, RushPart } from '../data/golden'
import { trialCases } from '../data/hellTrials'
import { interviewTopics, practiceQuestions } from '../data/interview'
import { legalCourses } from '../data/legalTraining'
import { lessonGroups } from '../data/lessonShelf'
import { lessonQuiz } from '../data/lessonQuiz'
import { newsQuizBank } from '../data/newsQuiz'
import { topicNames } from '../data/news'
import { rankById } from '../data/ranks'
import { hellCases, sideCases } from '../data/side'
import type { SideCase } from '../data/side'
import { stackById } from '../data/stacks'
import { staffById } from '../data/staff'
import { swKindName, swProblems } from '../data/swTest'
import { hellLessons, lessons } from '../data/teach'
import type { Lesson } from '../data/teach'
import { teamProjects } from '../data/team'
import type { TeamSolve } from '../data/team/types'
import { forks, hellForks } from '../data/ways'
import type { Fork } from '../data/ways'
import type { Block, Item } from './doc'

/** The seed of the examples. */
const SEED = 20260101

export function stepBlock(s: BankStep): Block {
  if ('sh' in s) return { code: s.sh, lang: 'bash' }
  if ('sql' in s) return { code: s.sql, lang: 'sql' }
  return { code: `# ${s.edit.file}\n${diffOf(s.edit.find, s.edit.replace)}`, lang: 'diff' }
}
export const diffOf = (find: string, replace: string) =>
  [...find.split('\n').map((l) => `- ${l}`), ...replace.split('\n').map((l) => `+ ${l}`)].join('\n')

/** Commands of the same kind one after the other go in one block. */
export function joined(blocks: Block[]): Block[] {
  const out: Block[] = []
  for (const b of blocks) {
    const last = out.at(-1)
    if (last && 'code' in last && 'code' in b && last.lang === b.lang && b.lang !== 'diff')
      out[out.length - 1] = { code: `${last.code}\n${b.code}`, lang: b.lang }
    else out.push(b)
  }
  return out
}

const nameOf = (id: StaffId, hell: boolean) => (hell && blackCast[id]?.name) || staffById[id].name

const quizItem = (q: string, choices: readonly string[], answer: number, why?: string): Item => ({
  text: q,
  blocks: [{ list: [`정답: **${choices[answer]}**`, ...(why ? [why] : [])] }],
})

/** The hint and the commands; a hint that is only the command is not said twice. */
function wayBlocks(p: DailyProblem): Block[] {
  const solve = Array.isArray(p.solve) ? joined(p.solve.map(stepBlock)) : []
  const said = solve.some((b) => 'code' in b && b.lang === 'bash' && b.code.includes(p.hint.replace(/^`|`$/g, '')))
  return said ? solve : [{ p: `방법: ${p.hint}` }, ...solve]
}

const PART: Record<RushPart, string> = { find: '원인 찾기', damage: '피해 세기', act: '되돌리기' }

export function goldenBlocks(events: GoldenEvent[]): Block[] {
  return events.flatMap((e): Block[] => [
    { h: 3, text: e.title },
    { quote: e.call },
    {
      list: e.problems.map((t): Item => {
        const p = t.make(new Rand(SEED))
        return { text: `**[${PART[t.part]}] ${t.title}**: ${p.text}`, blocks: wayBlocks(p) }
      }),
    },
  ])
}

function sideBlocks(cases: SideCase[], hell: boolean): Block[] {
  return cases.flatMap((c): Block[] => {
    const w = c.make(new Rand(SEED))
    return [
      { h: 3, text: `${c.title} (${nameOf(c.from, hell)}, ${rankById[c.rank].name}부터)` },
      { quote: c.intro },
      {
        list: w.clues.map((k): Item => ({
          text: `**${k.title}**: ${k.text}`,
          blocks: [{ code: k.solve.join('\n'), lang: 'bash' }, { p: `예시 답: \`${k.answer}\`. ${k.found}` }],
        })),
        ordered: true,
      },
      { p: `**진짜 원인: ${w.suspects.find((s) => !s.no)!.label}**` },
      { list: w.suspects.filter((s) => s.no).map((s) => `아님: ${s.label} (${s.no})`) },
      { p: c.truth },
      { p: `**다음부터:** ${c.habit}` },
    ]
  })
}

function teachBlocks(all: Lesson[]): Block[] {
  return all.flatMap((l): Block[] => [
    { h: 3, text: l.title },
    { quote: l.ask },
    { p: `\`${l.file}\` 의 ${l.bad + 1}번째 줄이 틀렸어요.` },
    { code: diffOf(l.code[l.bad]!, l.fixed), lang: 'diff' },
    { p: `**"${l.why}" 에 고를 설명**` },
    { list: l.cards.filter((c) => c.ok).map((c) => c.text) },
    { p: `고르면 안 되는 것: ${l.cards.flatMap((c) => (c.ok ? [] : [`"${c.text}"`])).join(', ')}` },
    { p: `**며칠 뒤 혼자 쓴 코드:** ${l.again.because}` },
    { p: '맞는 코드 (이러면 통과시켜요):' },
    { code: l.again.good, lang: '' },
    { p: '틀린 코드 (이러면 돌려보내요):' },
    { code: l.again.bad, lang: '' },
  ])
}

function forkItems(all: Fork[], hell: boolean): Item[] {
  return all.map((f) => ({
    text: `**${f.title}** (${rankById[f.rank].name}): ${f.ask}`,
    blocks: [
      {
        list: [
          ...f.ways.map((w) => `${w.label} (${nameOf(w.who, hell)}): ${w.fits} / 대신 ${w.costs}`),
          `확인 문제: ${f.check.ask}\n정답: **${f.ways[f.check.right].label}** (${f.check.because})`,
        ],
      },
    ],
  }))
}

function teamStep(s: TeamSolve): Block {
  if ('demo' in s) return { p: '대표님 앞에서 시연해요 (아래 시연 질문).' }
  if ('write' in s) return { code: `# ${s.write.file}\n${s.write.text}`, lang: '' }
  return stepBlock(s)
}

/** For 지옥회사 only. */
export function hellExtras(): Block[] {
  return [
    { h: 2, text: '지옥회사: 염라현의 재판' },
    { p: '코드 세 개가 차례로 나와요. 절반쯤은 겉모습만 수상한 무죄예요.' },
    {
      list: trialCases.map((t): Item => ({
        text: `**${t.title}** (${nameOf(t.who, true)}): ${t.meant}`,
        blocks: [{ code: t.code, lang: '' }, { p: `판결: **${t.guilty ? '유죄' : '무죄'}**. ${t.because}` }],
      })),
      ordered: true,
    },
    { h: 2, text: '지옥회사: 골든 타임' },
    { p: '숫자는 매번 달라요. 명령은 그대로 통하고, 예시의 답만 화면의 숫자로 바뀌어요.' },
    ...goldenBlocks(hellEvents),
    { h: 2, text: '지옥회사: 사건 수첩' },
    { p: '단서의 값은 판마다 달라요. 찾는 명령과 진짜 원인은 같아요.' },
    ...sideBlocks(hellCases, true),
    { h: 2, text: '지옥회사: 가르치기' },
    ...teachBlocks(hellLessons),
    { h: 2, text: '지옥회사: 갈림길' },
    { p: '어느 쪽을 골라도 틀린 게 아니에요. 정답이 있는 것은 끝의 확인 문제뿐이에요.' },
    { list: forkItems(hellForks, true), ordered: true },
  ]
}

/** For everyone. */
export function usualExtras(): Block[] {
  const films = new Map(lessonGroups.flatMap((g) => g.films).map((f) => [f.id, f.title]))
  return [
    { h: 2, text: '골든 타임' },
    {
      p: '숫자는 매번 달라요. 명령은 그대로 통하고, 예시의 답만 화면의 숫자로 바뀌어요. 도전장과 이어달리기도 이 문제들을 써요.',
    },
    ...goldenBlocks(goldenEvents),
    { h: 2, text: '사건 수첩' },
    { p: '하루에 단서 하나씩 와요. 단서의 값은 판마다 달라요. 찾는 명령과 진짜 원인은 같아요.' },
    ...sideBlocks(sideCases, false),
    { h: 2, text: '인턴 가르치기' },
    ...teachBlocks(lessons),
    { h: 2, text: '갈림길' },
    { p: '어느 쪽을 골라도 틀린 게 아니에요. 정답이 있는 것은 끝의 확인 문제뿐이에요.' },
    { list: forkItems(forks, false), ordered: true },
    { h: 2, text: '오늘의 문제' },
    {
      p: '`~/daily/<폴더>` 에서 풀어요. 앞의 것은 매번 숫자가 바뀌고 (예시 하나로 적었어요), 뒤의 문제 은행은 늘 같아요. 서버가 새로 만든 문제는 여기 없어요.',
    },
    {
      list: dailyTemplates.map((t): Item => {
        const p = t.make(new Rand(SEED))
        return {
          text: `**[${stackById[t.stack].name}] ${t.title}**: ${p.text}`,
          blocks: wayBlocks(p),
        }
      }),
      ordered: true,
    },
    { h: 3, text: '문제 은행' },
    {
      list: bankProblems.map((p): Item => ({
        text: `**[${stackById[p.stack].name}] ${p.title}**: ${p.text}`,
        blocks: joined(p.solve.map(stepBlock)),
      })),
      ordered: true,
    },
    { h: 2, text: '팀 프로젝트' },
    ...teamProjects.flatMap((t): Block[] => [
      { h: 3, text: t.title },
      {
        list: t.steps.map((s): Item => ({ text: s.label, blocks: joined(s.solve.map(teamStep)) })),
        ordered: true,
      },
      { p: '**시연 질문**' },
      { list: t.demo.map((d) => quizItem(d.q, d.options, d.answer, d.why)), ordered: true },
    ]),
    { h: 2, text: 'SW 역량 테스트' },
    ...swProblems.flatMap((p): Block[] => [
      { h: 3, text: `${p.title} (${swKindName[p.kind]})` },
      { p: p.statement },
      { p: `도움말: ${p.tip}` },
      { code: p.reference, lang: 'python' },
    ]),
    { h: 2, text: '면접 연습' },
    { p: '정해진 정답은 없고, 적힌 요점을 말하면 돼요. 아래는 요점을 모두 담은 예시 답이에요.' },
    ...interviewTopics.flatMap((t): Block[] => [
      { h: 3, text: `면접 연습: ${t.name}` },
      {
        list: practiceQuestions
          .filter((q) => q.topic === t.id)
          .map((q): Item => ({
            text: `**${q.ask}**\n${q.answer}`,
            blocks: [
              { p: `요점: ${q.points.map((x) => x.label).join(' · ')}` },
              { list: q.followUps.map((f) => `이어서: ${f.ask}\n${f.answer}`) },
            ],
          })),
        ordered: true,
      },
    ]),
    { h: 2, text: '교육 영상 문제' },
    ...Object.entries(lessonQuiz).flatMap(([id, qs]): Block[] => [
      { h: 3, text: `영상: ${films.get(id) ?? id}` },
      { list: qs.map((q) => quizItem(q.q, q.choices, q.answer, q.why)), ordered: true },
    ]),
    { h: 2, text: '법정 의무 교육' },
    ...legalCourses.flatMap((c): Block[] => [
      { h: 3, text: c.title },
      { list: c.questions.map((q) => quizItem(q.q, q.choices, q.answer, q.why)), ordered: true },
    ]),
    { h: 2, text: '기술 소식 문제' },
    {
      list: newsQuizBank.map((q) => quizItem(`[${topicNames[q.topic]}] ${q.q}`, q.choices, q.answer, q.why)),
      ordered: true,
    },
    { h: 2, text: '동료가 묻는 것' },
    { p: '메신저로 가끔 물어봐요. 맞히면 친밀도가 더 올라요.' },
    { list: helpRequests.map((q) => quizItem(q.ask, q.choices, q.answer)), ordered: true },
  ]
}
