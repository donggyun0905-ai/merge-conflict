import { computed, reactive } from 'vue'
import { balance } from '../config/balance'
import { runSetup } from '../data/bank/run'
import {
  founderLetters,
  founderPageHtml,
  founderStages,
  founderTexts,
  founderTitleOf,
  readmeIntro,
  resignScene,
} from '../data/founder'
import type { FounderCheck, FounderDemo, FounderPoints, FounderStage } from '../data/founder'
import { ranks } from '../data/ranks'
import { staffById, staffLabel } from '../data/staff'
import type { StaffId } from '../data/staff'
import type { StackId } from '../data/stacks'
import { founderTopicById } from '../founder'
import type { FounderTopic } from '../founder'
import { projectDir, readProject, scoreProject } from '../founder/score'
import type { ProjectScore } from '../founder/score'
import { tagsOf } from '../notes/markdown'
import { criteria } from '../founder/rubric'
import type { Material } from '../founder/rubric'
import { reviewProject } from './ai'
import type { AiResult } from './ai'
import { zip } from '../notes/zip'
import type { ZipFile } from '../notes/zip'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { on } from './events'
import { cannotEnter, enterPath, onPath } from './path'
import { recordScene } from './gallery'
import { hardCleared } from './look'
import { playScene } from './scene'
import type { PlayOptions } from './scene'
import { startupSaved } from './shop'
import { note, say, store } from './store'
import { won } from './wallet'
import { mainWorkspace } from './workspaces'

/**
 * 창업자 루트 (docs/FOUNDER.md): resign at senior or above with the startup fund and a portfolio,
 * then build one project in a small office of your own. No work is handed out; the project board
 * shows how far the project has come, and demo days judge it (80 automatic points now, the AI's 20
 * come with founder PR 7). The best demo day decides the ending.
 */

const F = () => balance.founder

export const onFounder = () => onPath('founder')

/** Who someone is to me: after I resign, 마도진 is the investor and 한결 my mentor, not 개발본부 bosses. */
export function whoLabel(id: StaffId): string {
  if (onFounder()) {
    if (id === 'devil') return `투자 심사역 ${staffById.devil!.name}`
    if (id === 'angel') return `멘토 ${staffById.angel!.name}`
  }
  return staffLabel(id)
}

// ── 들어가는 길 ──

const rankIndex = (id: string) => ranks.findIndex((r) => r.id === id)

export interface PortfolioItem {
  label: string
  ok: boolean
}

/** The four portfolio items; three are needed. */
export function portfolio(): PortfolioItem[] {
  const f = F()
  const strong = Object.values(store.mastery.level as Record<StackId, number>).filter((v) => v >= f.masteryAt).length
  return [
    { label: `캡스톤 ${f.capstones}회 이상 참가`, ok: store.capstone.history.length >= f.capstones },
    { label: `하드 업무 ${f.hardCleared}개 이상 클리어`, ok: hardCleared() >= f.hardCleared },
    {
      label: `개발 노트 ${f.notes}개 이상 (ADR 1개 포함)`,
      ok: store.notes.items.length >= f.notes && store.notes.items.some((n) => n.template === 'adr'),
    },
    { label: `숙련도 ${f.masteryAt} 이상인 스택 ${f.masteryStacks}개`, ok: strong >= f.masteryStacks },
  ]
}

/** What is still missing before the talk can be asked for (empty: it can). */
export function resignBlockers(): string[] {
  const f = F()
  const out: string[] = []
  const path = cannotEnter('founder')
  if (path) return [path]
  if (rankIndex(store.career.rank) < rankIndex(f.minRank)) out.push('시니어 이상')
  const done = portfolio().filter((p) => p.ok).length
  if (done < f.portfolioNeed) out.push(`포트폴리오 ${f.portfolioNeed}개 이상 (지금 ${done}개)`)
  const missing = f.fundItems.filter((id) => store.shop.owned[id] === undefined)
  if (missing.length) out.push('창업 자금 (다티몰: 법인 설립 자금 · 첫 해 서버비)')
  return out
}

/** The talk can be asked for today (and the player has not just said no). */
export function canAskToResign(): boolean {
  const declined = store.founder.declinedDay
  if (declined !== null && store.career.day - declined < F().declineDays) return false
  return resignBlockers().length === 0
}

/** The talk with HR; resigning (asked twice) puts the slot on the founder path. */
export async function askToResign(opts: PlayOptions = {}): Promise<boolean> {
  if (!canAskToResign()) return false
  const r = await playScene(resignScene(store.profile.name), opts)
  recordScene('founder-resign', store.career.day, store.career.rank)
  if (r.picked.includes('confirm')) return startFounder()
  store.founder.declinedDay = store.career.day
  return false
}

/** Leave the company: the fund is what the startup items cost, and the first demo day is set. */
export function startFounder(): boolean {
  if (!enterPath('founder', 'resign')) return false
  const f = F()
  const day = store.career.day
  Object.assign(store.founder, {
    topic: null,
    since: day,
    fund: startupSaved.value,
    stages: {},
    demos: [],
    demoLeft: f.demos + (store.shop.owned[f.teamItem] !== undefined ? 1 : 0),
    nextDemo: day + f.firstDemo,
    lastCheck: null,
  })
  store.work.current = null
  store.work.queue = []
  store.work.done = []
  store.work.completed = false
  store.wallet.salary = 0
  store.promotion.stage = null
  say('angel', founderTexts.mentor)
  say('devil', founderTexts.investor)
  return true
}

// ── 프로젝트 ──

export const founderTopic = computed<FounderTopic | null>(() =>
  store.founder.topic ? (founderTopicById[store.founder.topic] ?? null) : null,
)

/** The kit in ~/startup/<topic>: a Git repository with one commit. Never overwrites a project. */
export async function layOutKit(disk: Disk, t: FounderTopic) {
  const dir = projectDir(t)
  if (await disk.exists(dir)) return
  await disk.mkdirp(dir)
  await runSetup(
    { ws: { disk } as Workspace, dir },
    {
      git: {
        commits: [
          {
            message: 'chore: 프로젝트 키트',
            files: { 'SPEC.md': t.spec, 'README.md': t.readme, [t.codeFile]: t.kitCode, [t.testsFile]: t.kitTests },
          },
        ],
      },
    },
  )
}

const reach = (stage: FounderStage) => {
  store.founder.stages[stage] ??= store.career.day
}

/** Pick the project (once). */
export async function chooseTopic(id: string, disk: Disk = mainWorkspace.disk): Promise<boolean> {
  const t = founderTopicById[id]
  if (!onFounder() || store.founder.topic || !t) return false
  await layOutKit(disk, t)
  store.founder.topic = id
  reach('idea')
  say(
    'angel',
    `좋은 주제예요! \`~/startup/${t.id}\` 에 키트를 깔아 뒀어요. SPEC.md 부터 읽고, 개발 노트에 #${t.tag} 태그로 기획을 남겨 봐요.`,
  )
  return true
}

/** Planning notes: an ADR or a meeting note with the project's tag. */
const planned = (t: FounderTopic) =>
  store.notes.items.some(
    (n) => (n.template === 'adr' || n.template === 'meeting') && tagsOf(n.body).includes(t.tag.toLowerCase()),
  )

function todoOf(s: ProjectScore): string[] {
  const out: string[] = []
  const g = s.behavior.groups
  if (s.behavior.error) out.push(`코드가 실행되지 않아요: ${s.behavior.error}`)
  else
    for (const [k, name] of [
      ['basic', '기본'],
      ['edge', '경계'],
      ['failure', '실패'],
    ] as const)
      if (g[k].passed < g[k].total) out.push(`숨겨진 시나리오 ${name} ${g[k].passed}/${g[k].total}`)
  if (!s.tests.pass) out.push('테스트가 통과하지 않아요')
  if (s.tests.wrongOnReference) out.push('테스트가 SPEC 과 다른 결과를 기대해요 (흔한 실수 잡기 0점)')
  else if (s.tests.caught.length < s.tests.mutants)
    out.push(`테스트가 흔한 실수를 ${s.tests.caught.length}/${s.tests.mutants}개 잡아요`)
  if (!s.tests.failureCase) out.push('실패 경우를 확인하는 테스트가 없어요')
  if (s.points.quality === 0 && s.behavior.points === 0) out.push('코드 품질은 무엇이 돌아야 매겨요')
  else for (const c of s.quality) if (!c.ok) out.push(`품질: ${c.label}`)
  for (const c of s.docs) if (!c.ok) out.push(`README: ${c.label}`)
  for (const c of s.records) if (!c.ok) out.push(`기록: ${c.label}`)
  return out
}

/** The AI's lines for the to-do list: what it marked down, or why there was no review. */
function aiTodo(ai: AiResult): string[] {
  if (!ai.review) return [`AI 심사: ${ai.note || 'AI 심사 없이 최대 80점'}`]
  return ai.review.criteria
    .filter((c) => c.failed || c.score < 5)
    .map((c) => {
      const name = criteria.find((x) => x.id === c.id)!.name
      return c.failed ? `AI · ${name}: AI 심사 실패 (0점)` : `AI · ${name} ${c.score}/5: ${c.reason}`
    })
}

const totalOf = (p: FounderPoints) => Object.values(p).reduce((a, b) => a + b, 0)

/** What the AI reads: the project files and the ADR notes with its tag. */
export async function materialOf(disk: Disk, t: FounderTopic): Promise<Material> {
  const files = await readProject(disk, t)
  const spec = await disk.readText(`${projectDir(t)}/SPEC.md`).catch(() => '')
  const adrs = store.notes.items
    .filter((n) => n.template === 'adr' && tagsOf(n.body).includes(t.tag.toLowerCase()))
    .slice(-10)
    .map(
      (n) => `# ${n.title}
${n.body}`,
    )
  return { title: t.title, spec, code: files.code, codeFile: t.codeFile, readme: files.readme, adrs }
}

/**
 * Score the project as it is on the disk, and move the board's stages on. The AI review runs when
 * the automatic part is far enough along: with the player's key on every check, with the server's
 * only on demo days.
 */
async function judgeNow(
  disk: Disk,
  allowServer: boolean,
): Promise<{ score: ProjectScore; check: FounderCheck; ai: AiResult } | null> {
  const t = founderTopic.value
  if (!t) return null
  const files = await readProject(disk, t)
  const score = await scoreProject(disk, t, files, store.notes.items)
  if (planned(t)) reach('plan')
  if (score.behavior.groups.basic.passed === score.behavior.groups.basic.total) reach('build')
  if (score.tests.pass && score.tests.caught.length > 0) reach('test')
  if (score.docs.filter((c) => c.ok).length >= 3) reach('docs')
  const ai = await reviewProject(await materialOf(disk, t), score.auto, { allowServer })
  const points: FounderPoints = { ...score.points, ai: ai.review?.points ?? 0 }
  const check: FounderCheck = {
    day: store.career.day,
    points,
    total: totalOf(points),
    todo: [...todoOf(score), ...aiTodo(ai)],
    ai: { by: ai.by, review: ai.review, note: ai.note },
  }
  return { score, check, ai }
}

/** The board's "점검하기" (and a demo's score). Only one runs at a time. */
export const judging = reactive({ busy: false })

export async function checkProject(disk: Disk = mainWorkspace.disk): Promise<FounderCheck | null> {
  if (judging.busy) return null
  judging.busy = true
  try {
    const r = await judgeNow(disk, false)
    if (r) store.founder.lastCheck = r.check
    return r?.check ?? null
  } finally {
    judging.busy = false
  }
}

// ── 데모데이 ──

export const demoOpen = () =>
  onFounder() && !!store.founder.topic && store.founder.demoLeft > 0 && store.career.day >= store.founder.nextDemo

export const bestDemo = computed<FounderDemo | null>(() =>
  store.founder.demos.reduce<FounderDemo | null>((b, d) => (!b || d.total > b.total ? d : b), null),
)

/** Present: the project is judged as it is now. The last demo day ends the path. */
export async function presentDemo(disk: Disk = mainWorkspace.disk): Promise<FounderDemo | null> {
  if (!demoOpen() || judging.busy) return null
  judging.busy = true
  try {
    const r = await judgeNow(disk, true)
    if (!r) return null
    store.founder.lastCheck = r.check
    const demo: FounderDemo = {
      day: store.career.day,
      points: r.check.points,
      total: r.check.total,
      ai: r.ai.by,
      review: r.ai.review,
    }
    store.founder.demos.push(demo)
    store.founder.demoLeft -= 1
    store.founder.nextDemo = store.career.day + F().demoEvery
    reach('demo')
    say('devil', founderTexts.verdict(demo.total))
    if (store.founder.demoLeft > 0) say('angel', founderTexts.cheer)
    return demo
  } finally {
    judging.busy = false
  }
}

// ── 엔딩 ──

export const founderEnding = reactive({ open: false, readme: '' })

/** End with the best demo so far (the player's choice after a demo, or the last demo day). */
export async function finishFounder(disk: Disk = mainWorkspace.disk) {
  if (!onFounder() || !bestDemo.value) return
  if (!store.ending.seen) {
    store.ending.seen = true
    store.ending.day = store.career.day
  }
  founderEnding.open = true
  store.examOpen = true
  const t = founderTopic.value
  founderEnding.readme = t ? (await readProject(disk, t)).readme : ''
}

export const founderLettersNow = computed(() => {
  const t = founderTopic.value
  return founderLetters(bestDemo.value?.total ?? 0, t?.title ?? '')
})

/** The project as it is on the disk, plus an index.html that introduces it (the ending's export). */
export async function projectExport(disk: Disk = mainWorkspace.disk): Promise<ZipFile[]> {
  const t = founderTopic.value
  const best = bestDemo.value
  if (!t || !best) return []
  const dir = projectDir(t)
  const read = (name: string) => disk.readText(`${dir}/${name}`).catch(() => '')
  const readme = await read('README.md')
  const html = founderPageHtml({
    title: t.title,
    ending: founderTitle.value.title,
    intro: readmeIntro(readme),
    best: best.total,
    points: best.points,
    stages: founderStages.map((s) => ({ name: s.name, day: store.founder.stages[s.id] ?? null })),
    demos: store.founder.demos,
    readme,
  })
  const files: ZipFile[] = [{ name: `${t.id}/index.html`, text: html }]
  for (const name of ['README.md', 'SPEC.md', t.codeFile, t.testsFile])
    files.push({ name: `${t.id}/${name}`, text: await read(name) })
  return files
}

/** Download the project as a .zip. */
export async function downloadProject() {
  const files = await projectExport()
  if (!files.length) return
  const url = URL.createObjectURL(new Blob([zip(files) as BlobPart], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${founderTopic.value!.id}-Day${store.career.day}.zip`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function closeFounderEnding() {
  founderEnding.open = false
  store.examOpen = false
}

export const founderTitle = computed(() => founderTitleOf(bestDemo.value?.total ?? 0))

/** The ending is over: no demo day left. */
export const founderDone = () => onFounder() && store.founder.demos.length > 0 && store.founder.demoLeft === 0

// ── 하루 ──

export function installFounderRules() {
  on('day.started', ({ day }) => {
    if (!onFounder()) {
      // The morning the talk opens up, once.
      if (!store.founder.offered && canAskToResign()) {
        store.founder.offered = true
        say('angel', founderTexts.offer)
      }
      return
    }
    const f = F()
    const since = day - store.founder.since
    if (since > 0 && since % f.costEvery === 0) {
      if (store.founder.fund > 0) {
        store.founder.fund = Math.max(0, store.founder.fund - f.cost)
        note('angel', founderTexts.cost(won(store.founder.fund)))
        if (store.founder.fund === 0) say('devil', founderTexts.broke)
      }
    }
    if (demoOpen() && day === store.founder.nextDemo) say('devil', founderTexts.demoDay)
  })
}

/** The words for the office and the HUD. */
export const founderTitleLine = () => (founderTopic.value ? founderTopic.value.title : '아직 고르지 않은 프로젝트')

export { founderTitleOf }
