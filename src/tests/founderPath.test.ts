import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { founderLetters, founderPageHtml, founderTexts, readmeIntro } from '../data/founder'
import { founderTopicById } from '../founder'
import { projectDir } from '../founder/score'
import { endDay, startDay } from '../game/career'
import {
  askToResign,
  bestDemo,
  canAskToResign,
  checkProject,
  chooseTopic,
  closeFounderEnding,
  demoOpen,
  finishFounder,
  founderDone,
  founderEnding,
  founderTitle,
  portfolio,
  presentDemo,
  projectExport,
  resignBlockers,
  startFounder,
  whoLabel,
} from '../game/founder'
import { collect, gallery } from '../game/gallery'
import { pathId } from '../game/path'
import { isReviewDay } from '../game/review'
import { installRules } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import { initialProgress, store } from '../game/store'
import type { Note } from '../game/notes'
import type { CapstoneRecord } from '../game/store'
import { setRandom } from '../game/visits'
import { unzip, zip } from '../notes/zip'
import { freshDisk } from './helpers'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Play the scene, taking the choices given in order. */
async function drive<T>(run: Promise<T>, picks: number[]): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  for (let i = 0; i < 2000 && !done; i++) {
    await tick()
    if (stage.choices) choose(picks.shift() ?? 0)
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

const texts = (room: string) => store.messages.filter((m) => m.from === room && !m.system).map((m) => m.text)

const note = (i: number, template: Note['template'], body = '본문'): Note => ({
  id: `n${i}`,
  title: `노트 ${i}`,
  body,
  template,
  created: i,
  updated: i,
})

/** A senior with the startup fund and all four portfolio items. */
function ready() {
  store.career.rank = 'senior'
  store.capstone.history = [{ round: 1 } as CapstoneRecord]
  store.hard.cleared = { a: 1, b: 2, c: 3 }
  store.notes.items = [note(0, 'adr'), ...Array.from({ length: 9 }, (_, i) => note(i + 1, 'devlog'))]
  store.mastery.level.git = 70
  store.mastery.level.sql = 65
  store.shop.owned['startup-company'] = 1
  store.shop.owned['startup-servers'] = 1
}

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), {
    title: false,
    introSeen: true,
    visit: null,
    banner: null,
    incident: null,
    view: 'office',
    paused: false,
    examOpen: false,
  })
  store.clock = 10 * 60
  store.career.day = 120
  store.bond.seeded = true
  founderEnding.open = false
  gallery.endings = {}
  setRandom(() => 0.99)
})

describe('창업자 루트로 가는 길', () => {
  it('시니어 · 포트폴리오 3개 · 창업 자금 두 가지가 다 있어야 퇴사 상담을 신청할 수 있다', () => {
    expect(resignBlockers()).toEqual([
      '시니어 이상',
      '포트폴리오 3개 이상 (지금 0개)',
      '창업 자금 (다티몰: 법인 설립 자금 · 첫 해 서버비)',
    ])
    ready()
    expect(portfolio().every((p) => p.ok)).toBe(true)
    expect(resignBlockers()).toEqual([])
    expect(canAskToResign()).toBe(true)
    store.notes.items = store.notes.items.filter((n) => n.template !== 'adr')
    expect(portfolio().filter((p) => p.ok)).toHaveLength(3) // notes miss the ADR; three still do
    expect(canAskToResign()).toBe(true)
    delete store.shop.owned['startup-servers']
    expect(canAskToResign()).toBe(false)
  })

  it('조건이 처음 갖춰진 아침에 한결이 한 번 알려 준다', () => {
    ready()
    startDay(121)
    startDay(122)
    expect(texts('angel').filter((t) => t === founderTexts.offer)).toHaveLength(1)
  })

  it('남는다를 고르면 한 달 동안 다시 신청할 수 없다', async () => {
    ready()
    expect(await drive(askToResign({ delay: instant }), [1])).toBe(false)
    expect(pathId()).toBe('cto')
    expect(canAskToResign()).toBe(false)
    store.career.day += balance.founder.declineDays
    expect(canAskToResign()).toBe(true)
    // "퇴사" then "조금 더 생각해 본다" is a no as well.
    expect(await drive(askToResign({ delay: instant }), [0, 1])).toBe(false)
    expect(pathId()).toBe('cto')
  })

  it('회사에 있을 때는 개발본부 마도진 실장', () => {
    ready()
    expect(whoLabel('devil')).toBe('개발본부 마도진 실장')
  })

  it('두 번 확정하면 그 슬롯은 창업자 루트: 업무 · 월급이 끊기고 자금과 첫 데모데이가 잡힌다', async () => {
    ready()
    store.shop.owned['startup-team'] = 1
    store.wallet.salary = 70_000_000
    store.work.current = 'x'
    expect(await drive(askToResign({ delay: instant }), [0, 0])).toBe(true)
    expect(pathId()).toBe('founder')
    expect(store.path).toEqual({ id: 'founder', since: 120, how: 'resign' })
    expect(store.wallet.salary).toBe(0)
    expect(store.work.current).toBe(null)
    // Not 개발본부 bosses any more: the team project card and the messenger say who they are now.
    expect(whoLabel('devil')).toBe('투자 심사역 마도진')
    expect(whoLabel('angel')).toBe('멘토 한결')
    expect(whoLabel('park')).not.toContain('투자')
    expect(store.founder.fund).toBe(52_000_000)
    expect(store.founder.demoLeft).toBe(balance.founder.demos + 1) // the team item adds one
    expect(store.founder.nextDemo).toBe(120 + balance.founder.firstDemo)
    expect(texts('angel')).toContain(founderTexts.mentor)
    expect(texts('devil')).toContain(founderTexts.investor)
  })
})

describe('창업자의 하루', () => {
  it('업무 · 월급 · 연봉 평가가 오지 않고, 10일마다 운영비가 나간다', () => {
    ready()
    startFounder()
    const fund = store.founder.fund
    let review = 121
    while (!isReviewDay(review)) review++
    for (let d = 121; d <= Math.max(review, 130); d++) endDay()
    expect(store.work.current).toBe(null)
    expect(store.work.queue).toEqual([])
    expect(store.wallet.ledger.filter((l) => l.amount > 0)).toEqual([])
    expect(store.review.due).toBe(false)
    expect(store.founder.fund).toBe(fund - balance.founder.cost * Math.floor((store.career.day - 120) / 10))
  })

  it('자금이 바닥나면 마도진이 한 번 말한다', () => {
    ready()
    startFounder()
    store.founder.fund = 1_000_000
    for (let i = 0; i < 20; i++) endDay()
    expect(store.founder.fund).toBe(0)
    expect(texts('devil').filter((t) => t === founderTexts.broke)).toHaveLength(1)
  })
})

describe('프로젝트와 데모데이', () => {
  it('주제를 고르면 키트가 깔리고 한 번만 고를 수 있다', async () => {
    const disk = freshDisk()
    expect(await chooseTopic('departure', disk)).toBe(false) // not on the path yet
    ready()
    startFounder()
    expect(await chooseTopic('nope', disk)).toBe(false)
    expect(await chooseTopic('departure', disk)).toBe(true)
    const t = founderTopicById.departure!
    expect(await disk.readText(`${projectDir(t)}/SPEC.md`)).toBe(t.spec)
    expect(await disk.exists(`${projectDir(t)}/.git`)).toBe(true)
    expect(store.founder.stages.idea).toBe(120)
    expect(await chooseTopic('memo-search', disk)).toBe(false)
    // Laying the kit out commits a repository on a fresh disk: near 5 s on CI while other files run.
  }, 20_000)

  it('키트 그대로 점검하면 할 일이 나오고, 모범 답안이면 단계가 오른다', async () => {
    const disk = freshDisk()
    ready()
    startFounder()
    await chooseTopic('departure', disk)
    const kit = await checkProject(disk)
    expect(kit!.total).toBeLessThan(20)
    expect(kit!.todo.at(-1)).toMatch(/^AI 심사: 자동 점수가 40점을 넘으면/)
    expect(store.founder.stages.build).toBeUndefined()

    const t = founderTopicById.departure!
    await disk.writeText(`${projectDir(t)}/${t.codeFile}`, t.reference)
    await disk.writeText(`${projectDir(t)}/${t.testsFile}`, t.referenceTests)
    store.notes.items.push(note(50, 'adr', `#ADR #${t.tag}`))
    store.career.day = 125
    const good = await checkProject(disk)
    expect(good!.points.behavior).toBe(30)
    expect(good!.points.tests).toBe(15)
    expect(good!.points.ai).toBe(0)
    expect(store.founder.stages).toMatchObject({ idea: 120, plan: 125, build: 125, test: 125 })
    expect(store.founder.lastCheck).toEqual(good)
  }, 60_000)

  it('데모데이 전에는 발표할 수 없고, 마지막 데모가 끝나면 엔딩이 갤러리에 남는다', async () => {
    const disk = freshDisk()
    ready()
    startFounder()
    await chooseTopic('departure', disk)
    expect(demoOpen()).toBe(false)
    expect(await presentDemo(disk)).toBe(null)

    const t = founderTopicById.departure!
    store.career.day = store.founder.nextDemo
    const first = await presentDemo(disk)
    expect(first!.total).toBeLessThan(20)
    expect(store.founder.demoLeft).toBe(balance.founder.demos - 1)
    expect(store.founder.stages.demo).toBe(store.career.day)
    expect(demoOpen()).toBe(false)

    await disk.writeText(`${projectDir(t)}/${t.codeFile}`, t.reference)
    await disk.writeText(`${projectDir(t)}/${t.testsFile}`, t.referenceTests)
    for (let i = 0; i < balance.founder.demos - 1; i++) {
      store.career.day = store.founder.nextDemo
      await presentDemo(disk)
    }
    expect(founderDone()).toBe(true)
    expect(bestDemo.value!.total).toBeGreaterThanOrEqual(45)
    expect(founderTitle.value.title).toBe(
      bestDemo.value!.total >= 60 ? '첫 고객을 만난 창업자' : '다시 시작하는 창업자',
    )

    await finishFounder(disk)
    expect(founderEnding.open).toBe(true)
    expect(founderEnding.readme).toBe(t.readme)
    expect(store.ending.seen).toBe(true)
    closeFounderEnding()
    expect(store.examOpen).toBe(false)
    expect(collect(store)).toBe(true)
    expect(gallery.endings).toEqual({ founder: store.career.day })
  }, 120_000)

  it('ZIP 에는 소개 페이지와 프로젝트 파일이 들어간다', async () => {
    const disk = freshDisk()
    ready()
    startFounder()
    await chooseTopic('departure', disk)
    store.career.day = store.founder.nextDemo
    await presentDemo(disk)
    const t = founderTopicById.departure!
    const files = unzip(zip(await projectExport(disk)))
    expect(files.map((f) => f.name)).toEqual([
      'departure/index.html',
      'departure/README.md',
      'departure/SPEC.md',
      `departure/${t.codeFile}`,
      `departure/${t.testsFile}`,
    ])
    expect(files[0]!.text).toContain(`<title>${t.title}</title>`)
    expect(files[2]!.text).toBe(t.spec)
  }, 60_000)
})

describe('엔딩 글', () => {
  it('README 첫 문단이 소개가 되고, 소개 페이지는 HTML 을 이스케이프한다', () => {
    expect(readmeIntro('# 제목\n\n첫 줄\n둘째 줄\n\n## 실행\n')).toBe('첫 줄 둘째 줄')
    expect(readmeIntro('# 제목만')).toBe('')
    const html = founderPageHtml({
      title: '<b>x</b>',
      ending: '만점 데모',
      intro: 'a & b',
      best: 100,
      points: { behavior: 30, tests: 15, quality: 15, docs: 10, records: 10, ai: 20 },
      stages: [{ name: '아이디어', day: 1 }],
      demos: [],
      readme: '<script>',
    })
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(html).toContain('a &amp; b')
    expect(html).not.toContain('<script>')
  })

  it('멘토와 심사역의 편지는 최고 점수에 따라 달라진다', () => {
    const [hi, lo] = [founderLetters(90, 'X'), founderLetters(10, 'X')]
    expect(hi.map((l) => l.from)).toEqual(['angel', 'devil'])
    expect(hi[1]!.text).toMatch(/^90점/)
    expect(lo[0]!.text).not.toBe(hi[0]!.text)
  })
})
