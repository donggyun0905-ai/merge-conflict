/**
 * 답지 (walkthrough) built from the game's own data: every mission's steps, model answer and hints
 * in the order they come, the emergencies, the promotions with their interviews, the salary exam,
 * the textbook checks, the coding contest, the capstone and the hard work. The repository is public,
 * so the result is not kept in it (2026-12-20 사용자 결정): `npm run answers` writes it outside, and
 * the owner uploads the HTML at /admin/upload.
 */
import { bossByMission } from '../data/bosses'
import { blackPool, blackTrack, campaign, rankTrack, swapPairs, trainingBefore } from '../data/campaign'
import { blackCast } from '../data/blackCast'
import { capstoneThemes } from '../data/capstone'
import { companies } from '../data/companies'
import { contestProblems, levelName } from '../data/contest'
import { contestPy } from '../data/contestPy'
import { examQuestions } from '../data/exam'
import { companyMissions, hardMissions } from '../data/hard'
import type { HardMission } from '../data/hard'
import { incidents } from '../data/incidents'
import type { IncidentDef } from '../data/incidents'
import { bosses } from '../data/messages'
import { promotions } from '../data/promotions'
import { rankById } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { chapters } from '../data/textbook'
import { missionById, missions } from '../missions'
import type { MissionDef } from '../missions'
import type { MissionStep, SolutionStep } from '../missions/types'
import { differences, toldOf } from './deals'
import { anchor, toHtml, toMarkdown } from './doc'
import type { Block, Item } from './doc'
import { diffOf, hellExtras, joined, stepBlock, usualExtras } from './extras'

export const TITLE = 'Merge Conflict 답지'
const RANKS: RankId[] = ['intern', 'junior', 'mid', 'senior', 'lead', 'cto']
const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** The steps and model answer with 한결's test step put in (it is only on that way). */
function withFork(m: MissionDef): { steps: MissionStep[]; solution: SolutionStep[] } {
  const steps = [...m.steps]
  const solution = [...m.solution]
  if (m.fork) {
    const test = { ...m.fork.test, label: `${m.fork.test.label} (한결 길에서만)` }
    const at = m.fork.before ? steps.findIndex((s) => s.id === m.fork!.before) : -1
    steps.splice(at < 0 ? steps.length : at, 0, test)
    const sol = { ...m.fork.testSolution, title: `${m.fork.testSolution.title} (한결 길에서만)` }
    solution.splice(m.fork.solutionBefore ?? solution.length, 0, sol)
  }
  return { steps, solution }
}

function solutionBlocks(s: SolutionStep): Block[] {
  const blocks: Block[] = []
  if (s.waitMinutes) blocks.push({ p: `게임 시간으로 ${s.waitMinutes}분쯤 기다려요 (그동안 cron 이 돌아요).` })
  if (s.commands?.length) blocks.push({ code: s.commands.join('\n'), lang: 'bash' })
  if (s.sql?.length) blocks.push({ code: s.sql.join('\n'), lang: 'sql' })
  if (s.edit) {
    blocks.push({ p: `편집기에서 \`${s.edit.file}\` 를 고치고 Ctrl+S:` })
    blocks.push({ code: diffOf(s.edit.find, s.edit.replace), lang: 'diff' })
  }
  return blocks
}
const told = (s: SolutionStep) => (s.text ? `**${s.title}**: ${s.text}` : `**${s.title}**`)
const solutionItem = (s: SolutionStep): Item => ({ text: told(s), blocks: solutionBlocks(s) })

/** The other job of its pair (판마다 섞기): a game at 본사 hands out one of the two. */
const pairOf = (id: string): string | undefined =>
  Object.values(swapPairs)
    .flat()
    .find((p) => p.includes(id))
    ?.find((x) => x !== id)

/** What is different in the other three deals. */
function dealBlocks(m: MissionDef): Block[] {
  const others = differences(toldOf(m, withFork))
  if (!others.length) return []
  const out: Block[] = [
    {
      p: '**판마다 달라요.** 위의 답은 1번 판 것이에요. 업무 글이나 완료 조건의 숫자 · 이름이 다르면 아래에서 내 판을 찾으세요.',
    },
  ]
  for (const d of others) {
    if (d.same !== undefined) {
      out.push({ p: `${d.deal + 1}번 판은 ${d.same + 1}번 판과 같아요.` })
      continue
    }
    const tell: Item[] = [
      ...d.sentences.map((s) => `업무 글: ${s}`),
      ...d.labels.map(([i, label]) => `완료 조건 ${i + 1}: ${label}`),
      ...d.hints.map(([i, hint]) => `힌트 ${i + 1}: ${hint}`),
    ]
    out.push({
      details: `${d.deal + 1}번 판의 답 (다른 곳만)`,
      blocks: [
        ...(tell.length ? [{ list: tell }] : []),
        {
          list: d.solution.map(([i, s]) => ({ text: `풀이 ${i + 1}. ${told(s)}`, blocks: solutionBlocks(s) })),
        },
      ],
    })
  }
  return out
}

/** 내 판 찾기: jobs whose own text already differs in all four, so the player can see which game is theirs. */
function whichDeal(ids: string[], count: number): string[][] {
  const rows: string[][] = []
  for (const id of ids) {
    const m = missionById[id]
    if (!m || rows.length === count) continue
    const all = toldOf(m, withFork)
    const others = differences(all)
    const at = all[0]!.steps.findIndex((_, i) => new Set(all.map((t) => t.steps[i]?.label)).size === all.length)
    const one = others[0]?.sentences.length === 1 && others.every((d) => d.sentences.length === 1)
    if (one && new Set(others.map((d) => d.sentences[0])).size === others.length) {
      const first = differences([all[1]!, all[0]!])[0]!.sentences[0]!
      rows.push([m.title, first, ...others.map((d) => d.sentences[0]!)])
    } else if (at >= 0) rows.push([m.title, ...all.map((t) => t.steps[at]!.label)])
  }
  return rows
}

/** Someone's name as the job's own office has it. */
function senderName(m: MissionDef, hell: boolean): string {
  const demon = hell ? blackCast[m.from] : undefined
  const who = demon ?? bosses[m.from]
  return who ? `${who.name} ${who.title}` : m.from
}

function missionBlocks(m: MissionDef, heading: string, hell = false): Block[] {
  const { steps, solution } = withFork(m)
  const pair = pairOf(m.id)
  const meta = [`\`${m.id}\``, rankById[m.rank as RankId]?.name ?? m.rank, m.skill, m.service, senderName(m, hell)]
  if (m.tool === 'sql') meta.push('**SQL 콘솔에서 진행**')
  const out: Block[] = [{ h: 3, text: heading }, { p: meta.join(' · ') }, { quote: m.summary }]
  if (m.names?.length) out.push({ p: `**이름은 정확히:** ${m.names.map((n) => `\`${n}\``).join(', ')}` })
  if (pair)
    out.push({
      p: `**둘 중 하나:** 한 판에는 이 업무와 "${missionById[pair]!.title}" 중 하나만 나와요. 안 나온 것은 업무 기록실에서 풀 수 있어요.`,
    })
  if (m.fork)
    out.push({
      p: `**두 상사의 길:** 한결 길은 테스트 단계가 하나 더 있어요. 마도진 길은 빨리 끝나지만 ${Math.round(m.fork.chance * 100)}% 확률로 며칠 뒤 \`${m.fork.followUp}\` 업무로 돌아와요.`,
    })
  out.push({ p: '**완료 조건 (게임이 판정하는 것)**' }, { list: steps.map((s) => s.label), ordered: true })
  out.push({ p: '**풀이**' }, { list: solution.map(solutionItem), ordered: true })
  out.push({
    details: '단계별 힌트',
    blocks: [{ list: steps.map((s) => `**${s.label}**: ${s.hint}${s.gui ? ` (화면으로: ${s.gui})` : ''}`) }],
  })
  out.push(...dealBlocks(m))
  return out
}

/** Missions in the order a save meets them: training first, as the morning hands them out. */
function withTraining(ids: string[], seen: Set<string>): string[] {
  const out: string[] = []
  const add = (id: string) => {
    if (seen.has(id) || !missionById[id]) return
    seen.add(id)
    out.push(id)
  }
  for (const id of ids) {
    for (const t of trainingBefore[id] ?? []) add(t)
    add(id)
  }
  return out
}

/** A title without its own 긴급 · 진급 과제 tag (the heading says it). */
const bare = (title: string) => title.replace(/^(\[(긴급|진급 과제)\]\s*|(긴급|진급 과제):\s*)/, '')

const incidentHeading = (i: IncidentDef) =>
  `[긴급 · Day ${i.minDay}~ · ${clock(i.startAt)} 발생 · ${i.limitMinutes}분 안에] ${bare(missionById[i.missionId]?.title ?? i.id)}`

function hardBlocks(h: HardMission, heading: string): Block[] {
  return [
    { h: 3, text: heading },
    { quote: h.brief },
    {
      list: h.steps.map((s) => ({
        text: s.label + (s.tip ? ` (도움말: ${s.tip})` : ''),
        blocks: joined(s.solve.map(stepBlock)),
      })),
      ordered: true,
    },
  ]
}

export function buildAnswers(): Block[] {
  const doc: Block[] = [{ h: 1, text: TITLE }]
  doc.push({
    p: '게임 코드 (`src/missions`, `src/data`) 의 모범 풀이를 나오는 순서대로 모았어요. `npm run answers` 가 게임 데이터에서 바로 만들고, 풀이는 게임의 자동 테스트가 실제 엔진 (터미널 · git · SQL · Python) 으로 돌려서 통과를 확인한 것이에요.',
  })
  doc.push({ h: 2, text: '먼저 알아 둘 것' })
  doc.push({
    list: [
      '**판정은 "결과 상태" 로 해요.** 명령을 똑같이 칠 필요는 없고, 브랜치 이름 · 커밋 문구는 자유예요. 단, **"이름은 정확히"** 에 적힌 것 (릴리스 브랜치, 보고서 파일, 뷰 이름 등) 은 그대로 써야 해요.',
      '커밋 메시지는 `fix: …`, `feat: …`, `docs: …` 처럼 종류를 앞에 붙이는 규칙을 검사하는 업무가 있어요. 주니어부터는 이슈 키 (`COMM-123` 같은) 도 붙여요.',
      '**새 업무는 항상 `git switch main` 다음 새 브랜치에서.** 어제 브랜치 위에서 따면 "브랜치" 단계가 안 넘어가요.',
      '편집기는 `code 파일` 로 열고 **Ctrl+S** 로 저장해야 반영돼요.',
      '`>` 는 셸 리다이렉트예요.',
      '**판마다 숫자가 달라요.** 새 게임을 시작하거나 지옥회사로 옮길 때 네 판 중 하나가 정해지고, 그 뒤로는 모든 업무가 같은 판이에요. 풀이는 1번 판 것이고, 다른 판은 업무마다 끝에 접어 둔 "N번 판의 답" 에 다른 곳만 있어요. 이 기능이 생기기 전에 시작한 게임은 1번 판이에요. 내 판은 아래 표로 찾으세요.',
      '짝이 있는 업무는 한 판에 둘 중 하나만 나와요 (업무마다 적어 뒀어요). 나머지는 업무 기록실에서 풀 수 있어요.',
      '기초 교육은 그 도구를 처음 쓰는 업무 바로 앞에 나와요. 이 답지도 그 순서예요.',
    ],
  })

  doc.push({ p: '**내 판 찾기** (업무 글이나 완료 조건을 견줘 보세요)' })
  doc.push({
    table: [
      ['업무', '1번 판', '2번 판', '3번 판', '4번 판'],
      ...whichDeal([...campaign.flatMap((d) => d.missions), ...RANKS.slice(1).flatMap((r) => rankTrack[r] ?? [])], 4),
      ...whichDeal(RANKS.slice(2).flatMap(blackPool), 6).map(([title, ...rest]) => [`(하드) ${title}`, ...rest]),
    ],
  })

  const seen = new Set<string>()
  const byRank = new Map<RankId, string[]>()
  const intern = withTraining(
    campaign.flatMap((d) => d.missions),
    seen,
  )
  byRank.set('intern', intern)
  for (const r of RANKS.slice(1)) byRank.set(r, withTraining(rankTrack[r] ?? [], seen))
  const promoMissions = new Set(promotions.map((p) => p.missionId))
  const incidentMissions = new Set(incidents.map((i) => i.missionId))
  const black = new Set([...RANKS.flatMap(blackPool), ...Object.keys(bossByMission)])
  const usualIncidents = incidents.filter((i) => !i.hell)
  const incidentBlocks = (i: IncidentDef, hell = false): Block[] => {
    const m = missionById[i.missionId]
    if (!m || seen.has(m.id)) return []
    seen.add(m.id)
    const blocks = missionBlocks(m, incidentHeading(i), hell)
    if (i.alert) blocks.splice(2, 0, { p: `알림: \`${i.alert.name}\` (${i.alert.detail})` })
    if (i.orders?.length)
      blocks.splice(2, 0, { p: `**따르면 안 되는 지시:** ${i.orders.map((o) => `"${o.text}"`).join(' ')}` })
    return blocks
  }

  doc.push({ h: 2, text: '전체 흐름' })
  doc.push({
    table: [
      ['직급', '정해진 업무', '긴급 장애 (이 직급부터)', '진급 과제'],
      ...RANKS.map((r) => {
        const promo = promotions.find((p) => p.from === r)
        return [
          rankById[r].name,
          `${byRank.get(r)!.length} 개`,
          usualIncidents
            .filter((i) => (i.minRank ?? 'intern') === r)
            .map((i) => bare(missionById[i.missionId]?.title ?? i.id))
            .join(', ') || '-',
          promo ? `${bare(missionById[promo.missionId]?.title ?? promo.missionId)} → ${rankById[promo.to].name}` : '-',
        ]
      }),
    ],
  })

  for (const r of RANKS) {
    const name = rankById[r].name
    doc.push({ h: 2, text: `${name} 단계` })
    const dayOf = (id: string) => campaign.find((d) => d.missions.includes(id))?.day
    byRank.get(r)!.forEach((id, n) => {
      const m = missionById[id]!
      const day = r === 'intern' ? dayOf(id) : undefined
      const head =
        r === 'intern' ? `[${day === undefined ? '교육' : `${day}일차`}] ${m.title}` : `[${name} ${n + 1}] ${m.title}`
      doc.push(...missionBlocks(m, head))
    })
    const own = usualIncidents.filter((i) => (i.minRank ?? 'intern') === r)
    if (own.length) {
      doc.push({ h: 3, text: `긴급 장애 (${name}부터)` })
      doc.push({
        p: '제한 시간 안에 풀면 보상, 못 풀면 다른 사람이 수습하고 며칠 뒤 다시 나요. 장애 중 메시지 · 힌트는 시간을 깎지 않아요.',
      })
      for (const i of own) doc.push(...incidentBlocks(i))
    }
    const promo = promotions.find((p) => p.from === r)
    if (promo) {
      doc.push({ h: 3, text: `진급 심사: ${name} → ${rankById[promo.to].name}` })
      doc.push({ p: '**요건**' }, { list: promo.requirements.map((q) => q.label) })
      const m = missionById[promo.missionId]
      if (m) {
        seen.add(m.id)
        doc.push(...missionBlocks(m, `[진급 과제] ${bare(m.title)}`))
      }
      if (promo.interview.length) {
        doc.push({ p: '**면접 (좋은 답)**' })
        doc.push({
          list: promo.interview.map((q) => {
            const good = q.options.filter((o) => o.good).map((o) => o.text)
            return `${bosses[q.from]?.name ?? q.from}: ${q.text}\n정답: **${good.join(' / ')}**`
          }),
          ordered: true,
        })
      }
    }
  }

  doc.push({ h: 2, text: '지옥회사 (하드) 업무' })
  doc.push({
    p: '지옥회사 경로에서만 나와요. 미들부터는 이 업무가 순번이고, 일반 업무는 복습 몇 개만 사이에 섞여요. 새 게임에서 고른 지옥회사 (경력직) 은 미들부터 시작해서 인턴 · 주니어 것은 나오지 않고, 기초 교육은 기록실에서 골라 들어요. **미들부터는 "돌아가며 나오는 업무" 까지 섞어서 판마다 일부만 나와요.** 안 나온 것은 기록실에서 풀 수 있어요.',
  })
  for (const r of RANKS) {
    const name = rankById[r].name
    const pool = blackPool(r)
    const ownBosses = Object.values(bossByMission)
      .filter((b) => b.rank === r)
      .sort((a, b) => Number(!!b.half) - Number(!!a.half))
    const hellOnes = incidents.filter((i) => i.hell && (i.minRank ?? 'intern') === r)
    if (!pool.length && !ownBosses.length && !hellOnes.length) continue
    doc.push({ h: 2, text: `지옥회사: ${name}` })
    const always = blackTrack[r]?.length ?? 0
    pool.forEach((id, n) => {
      const m = missionById[id]
      if (!m || seen.has(id)) return
      seen.add(id)
      if (n === always) doc.push({ h: 3, text: `지옥회사: ${name}, 돌아가며 나오는 업무` })
      doc.push(...missionBlocks(m, `[하드 · ${name} ${n + 1}] ${m.title}`, true))
    })
    for (const i of hellOnes) doc.push(...incidentBlocks(i, true))
    for (const b of ownBosses) {
      const m = missionById[b.missionId]
      if (!m) continue
      seen.add(m.id)
      const blocks = missionBlocks(m, `[${b.half ? '중간 보스' : '보스'} · ${name}] ${b.name} (${b.title})`, true)
      if (b.traps.length)
        blocks.splice(3, 0, { p: '**보스의 함정 (따라 하면 당해요)**' }, { list: b.traps.map((t) => t.lesson) })
      doc.push(...blocks)
    }
  }
  doc.push(...hellExtras())

  const rest = missions.filter(
    (m) => !seen.has(m.id) && !promoMissions.has(m.id) && !incidentMissions.has(m.id) && !black.has(m.id),
  )
  if (rest.length) {
    doc.push({ h: 2, text: '그 밖의 업무' })
    doc.push({ p: '정해진 순번 밖에서 나오는 업무예요 (다시 돌아오는 업무, 다른 길의 업무 등).' })
    for (const m of rest) doc.push(...missionBlocks(m, m.title))
  }

  doc.push({ h: 2, text: '연봉 평가 시험' })
  doc.push({
    p: '분기마다 이 중에서 골라 내요. 객관식은 정답 문장, SQL 문제는 정답 쿼리 예시 (결과 행만 같으면 돼요).',
  })
  doc.push({
    list: examQuestions.map((q): Item => {
      if (q.kind === 'choice')
        return { text: q.question, blocks: [{ list: [`정답: **${q.choices[q.answer]}**`, q.explain] }] }
      return {
        text: q.question + (q.ordered ? ' (순서도 맞아야 해요)' : ''),
        blocks: [{ code: q.expected, lang: 'sql' }],
      }
    }),
    ordered: true,
  })

  doc.push({ h: 2, text: '위키 확인 문제' })
  doc.push({ p: '장마다 끝에 있는 문제예요. 맞히면 그 장을 "익힘" 으로 쳐요.' })
  doc.push({
    list: chapters.map((c): Item => ({
      text: `**${c.title}** (\`${c.id}\`): ${c.check.question}`,
      blocks: [{ list: [`정답: **${c.check.choices[c.check.answer]}**`, c.check.explain] }],
    })),
    ordered: true,
  })

  doc.push({ h: 2, text: '사내 코딩 대회' })
  doc.push({ p: '함수 이름은 `solution`. 예시는 JavaScript 와 Python 모범 답이에요.' })
  for (const p of contestProblems) {
    doc.push({ h: 3, text: `${p.title} (${levelName[p.level]})` })
    doc.push({ p: p.statement })
    doc.push({ code: p.reference, lang: 'js' })
    const py = contestPy[p.id]
    if (py) doc.push({ code: py.reference, lang: 'python' })
  }

  doc.push({ h: 2, text: '캡스톤 대회' })
  for (const t of capstoneThemes) {
    doc.push({ h: 3, text: t.title })
    doc.push({ quote: t.summary })
    doc.push({ p: `모범 모듈 \`capstone/${t.module}.py\`:` })
    doc.push({ code: t.reference, lang: 'python' })
    doc.push({ p: '**발표 질문 (정답)**' })
    doc.push({
      list: t.presentation.map((q) => `${q.question}\n정답: **${q.choices[q.answer]}** (${q.explain})`),
      ordered: true,
    })
  }

  doc.push({ h: 2, text: '하드 업무' })
  doc.push({ p: '포털 게시판에서 고르는 선택 업무예요. 힌트가 없어요. `~/hard/<id>` 폴더에서 실행해요.' })
  for (const h of hardMissions) doc.push(...hardBlocks(h, `${h.title} (\`${h.id}\`, ${rankById[h.rank].name}부터)`))

  doc.push({ h: 2, text: '회사 일 (지분 51% 뒤)' })
  doc.push({ p: '산 회사의 카드에서 열리는 일이에요. 직급 · 숙련도와 상관없어요.' })
  for (const h of companyMissions) {
    const c = companies.find((x) => x.id === h.company)
    doc.push(...hardBlocks(h, `${c ? `[${c.name}] ` : ''}${h.title} (\`${h.id}\`)`))
  }

  doc.push(...usualExtras())

  // 목차 (after the intro): every h2.
  const toc = doc
    .filter((b): b is { h: 2; text: string } => 'h' in b && b.h === 2)
    .map((b) => `[${b.text}](#${anchor(b.text)})`)
    .join(' · ')
  doc.splice(2, 0, { p: `목차: ${toc}` })
  return doc
}

export function answersMarkdown(): string {
  return toMarkdown(buildAnswers())
}

export function answersHtml(): string {
  return toHtml(TITLE, buildAnswers())
}
