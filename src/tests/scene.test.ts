import { beforeEach, describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { scenes } from '../data/scenes'
import { bossLooks, moods, staffLooks } from '../data/looks'
import { advance, choose, playScene, sceneSeen, skipScene, stage } from '../game/scene'
import type { ActorId, Gesture, SceneDef, SceneStep } from '../game/scene'
import { clockRunning, togglePause } from '../game/clock'
import { initialProgress, store } from '../game/store'
import FaceAvatar from '../components/FaceAvatar.vue'
import BossAvatar from '../components/BossAvatar.vue'
import PersonFigure from '../components/scene/PersonFigure.vue'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Play a scene to its end, reading every line and taking choice `pick` each time. */
async function drive(def: SceneDef, pick = 0, opts: { reducedMotion?: boolean; onTick?: () => void } = {}) {
  let done = false
  const p = playScene(def, { delay: instant, reducedMotion: opts.reducedMotion ?? false })
  void p.then(() => (done = true))
  for (let i = 0; i < 1000 && !done; i++) {
    await tick()
    opts.onTick?.()
    if (stage.choices) choose(Math.min(pick, stage.choices.length - 1))
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return p
}

/** Who must be on stage for each step, along every path through the choices. */
function checkCast(steps: SceneStep[], present: Set<ActorId>, problems: string[], where: string) {
  for (const [i, s] of steps.entries()) {
    const at = `${where}#${i}`
    const need = (id: ActorId) => {
      if (!present.has(id)) problems.push(`${at}: ${id} 가 무대에 없다`)
    }
    if ('place' in s) present.clear()
    else if ('enter' in s) present.add(s.enter)
    else if ('exit' in s) {
      need(s.exit)
      present.delete(s.exit)
    } else if ('walk' in s) need(s.walk)
    else if ('turn' in s) need(s.turn)
    else if ('say' in s) need(s.say)
    else if ('mood' in s) need(s.mood)
    else if ('gesture' in s) need(s.gesture)
    else if ('choose' in s) {
      const rest = steps.slice(i + 1)
      for (const c of s.choose) checkCast([...c.then, ...rest], new Set(present), problems, `${at}/${c.id}`)
      return
    }
  }
}

beforeEach(() => {
  localStorage.clear()
  Object.assign(store, initialProgress(), {
    visit: null,
    banner: null,
    examOpen: false,
    bookOpen: false,
    paused: false,
    introSeen: true,
    title: false,
  })
})

describe('연출 데이터', () => {
  it('장면 id 는 겹치지 않고, 선택지 id 도 장면 안에서 겹치지 않는다', () => {
    expect(new Set(scenes.map((s) => s.id)).size).toBe(scenes.length)
    for (const s of scenes) {
      for (const step of s.steps) {
        if ('choose' in step) expect(new Set(step.choose.map((c) => c.id)).size).toBe(step.choose.length)
      }
    }
  })

  it('말하거나 움직이는 사람은 그 전에 무대에 들어와 있다 (모든 선택 경로)', () => {
    const problems: string[] = []
    for (const s of scenes) checkCast(s.steps, new Set(), problems, s.id)
    expect(problems).toEqual([])
  })

  it('나오는 사람은 모두 그릴 수 있다', () => {
    for (const s of scenes) {
      for (const step of s.steps) {
        const id = 'enter' in step ? step.enter : null
        if (id && id !== 'player') expect(id in staffLooks || id in bossLooks, id).toBe(true)
      }
    }
  })
})

describe('연출 엔진', () => {
  it('모든 장면이 모든 선택으로 끝까지 재생되고, 고른 선택지가 남는다', async () => {
    for (const s of scenes) {
      const first = s.steps.find((x) => 'choose' in x)
      const count = first && 'choose' in first ? first.choose.length : 1
      for (let pick = 0; pick < count; pick++) {
        const r = await drive(s, pick)
        expect(r.id).toBe(s.id)
        expect(r.skipped).toBe(false)
        if (first && 'choose' in first) expect(r.picked[0]).toBe(first.choose[pick]!.id)
        expect(stage.scene).toBeNull()
        expect(stage.actors).toEqual({})
      }
    }
  })

  it('대사는 클릭할 때까지 기다리고, 장면이 도는 동안 시계와 일시정지가 멈춘다', async () => {
    const def: SceneDef = {
      id: 't-wait',
      title: '테스트',
      steps: [
        { enter: 'player', at: 'center' },
        { say: 'player', text: '하나' },
        { say: 'player', text: '둘' },
      ],
    }
    const p = playScene(def, { delay: instant })
    await tick()
    expect(stage.line?.text).toBe('하나')
    expect(clockRunning()).toBe(false)
    expect(togglePause()).toBe(false)
    await tick()
    expect(stage.line?.text).toBe('하나')
    advance()
    await tick()
    expect(stage.line?.text).toBe('둘')
    advance()
    await p
    expect(clockRunning()).toBe(true)
  })

  it('처음 보는 장면은 건너뛸 수 없고, 본 적 있으면 건너뛴다 (선택지는 그래도 고른다)', async () => {
    const def = scenes.find((s) => s.id === 'preview-scold')!
    expect(sceneSeen(def.id)).toBe(false)
    let triedSkip = false
    await drive(def, 0, {
      onTick: () => {
        if (!triedSkip && stage.line) {
          triedSkip = true
          expect(stage.canSkip).toBe(false)
          skipScene()
          expect(stage.skipping).toBe(false)
        }
      },
    })
    expect(sceneSeen(def.id)).toBe(true)

    let choicesSeen = 0
    const p = playScene(def, { delay: instant })
    let done = false
    void p.then(() => (done = true))
    for (let i = 0; i < 500 && !done; i++) {
      await tick()
      if (stage.line && !stage.skipping) {
        expect(stage.canSkip).toBe(true)
        skipScene()
      }
      if (stage.choices) {
        choicesSeen++
        choose(1)
      }
    }
    const r = await p
    expect(r.skipped).toBe(true)
    expect(choicesSeen).toBe(1)
    expect(r.picked).toEqual(['explain'])
  })

  it('동작 줄이기에서는 걸음이 바로 끝난다 (걷는 모습 없이)', async () => {
    const def: SceneDef = {
      id: 't-walk',
      title: '테스트',
      steps: [
        { enter: 'devil', at: 'right' },
        { say: 'devil', text: '왔어요' },
      ],
    }
    let sawWalking = false
    await drive(def, 0, {
      reducedMotion: true,
      onTick: () => {
        if (stage.actors.devil?.walking) sawWalking = true
        if (stage.line) expect(stage.actors.devil?.spot).toBe('right')
      },
    })
    expect(sawWalking).toBe(false)
  })

  it('대사에 붙은 표정은 말하는 사람의 표정을 바꾼다', async () => {
    const def: SceneDef = {
      id: 't-say-mood',
      title: '테스트',
      steps: [
        { enter: 'devil', at: 'right', mood: 'angry' },
        { say: 'devil', text: '하아…', mood: 'sigh' },
      ],
    }
    await drive(def, 0, {
      onTick: () => {
        if (!stage.line) return
        expect(stage.actors.devil?.mood).toBe('sigh')
        expect(Object.keys(stage.actors)).toEqual(['devil'])
      },
    })
  })

  it('옆자리로 들어온 사람은 무대 가운데를 본다', async () => {
    const def: SceneDef = {
      id: 't-face',
      title: '테스트',
      steps: [
        { enter: 'angel', at: 'left' },
        { enter: 'devil', at: 'right' },
        { say: 'angel', text: '안녕하세요' },
      ],
    }
    await drive(def, 0, {
      onTick: () => {
        if (!stage.line) return
        expect(stage.actors.angel?.facing).toBe('right')
        expect(stage.actors.devil?.facing).toBe('left')
      },
    })
  })

  it('장소를 바꾸면 무대에 있던 사람은 사라지고, 효과와 소리가 기록된다', async () => {
    const def: SceneDef = {
      id: 't-place',
      title: '테스트',
      steps: [
        { enter: 'player', at: 'center' },
        { effect: 'shake' },
        { effect: 'shake' },
        { sound: 'door' },
        { place: 'bossRoom' },
        { enter: 'devil', at: 'right' },
        { say: 'devil', text: '앉아요' },
      ],
    }
    await drive(def, 0, {
      onTick: () => {
        if (!stage.line) return
        expect(stage.place).toBe('bossRoom')
        expect(Object.keys(stage.actors)).toEqual(['devil'])
        expect(stage.effect).toEqual({ kind: 'shake', n: 2 })
        expect(stage.sounds).toEqual(['door'])
      },
    })
  })

  it('두 장면을 한꺼번에 부르면 차례로 재생된다', async () => {
    const a: SceneDef = {
      id: 't-a',
      title: 'A',
      steps: [
        { enter: 'player', at: 'center' },
        { say: 'player', text: 'A' },
      ],
    }
    const b: SceneDef = {
      id: 't-b',
      title: 'B',
      steps: [
        { enter: 'player', at: 'center' },
        { say: 'player', text: 'B' },
      ],
    }
    const order: string[] = []
    const pa = playScene(a, { delay: instant }).then((r) => order.push(r.id))
    const pb = playScene(b, { delay: instant }).then((r) => order.push(r.id))
    for (let i = 0; i < 50 && order.length < 2; i++) {
      await tick()
      if (stage.line) {
        expect(stage.scene?.id).toBe(order.length === 0 ? 't-a' : 't-b')
        advance()
      }
    }
    await Promise.all([pa, pb])
    expect(order).toEqual(['t-a', 't-b'])
  })
})

describe('표정 · 동작 그리기', () => {
  const render = async (comp: unknown, props: Record<string, unknown>) =>
    renderToString(createSSRApp({ render: () => h(comp as never, props) }))

  it('모든 표정으로 얼굴과 실장 · 팀장 얼굴을 그린다', async () => {
    const look = staffLooks[Object.keys(staffLooks)[0] as keyof typeof staffLooks]
    const seen = new Set<string>()
    for (const mood of moods) {
      const face = await render(FaceAvatar, { look, mood })
      expect(face).toContain('<svg')
      seen.add(face)
      for (const boss of ['angel', 'devil'] as const) {
        expect(await render(BossAvatar, { boss, mood })).toContain('<svg')
      }
    }
    // Every mood looks different.
    expect(seen.size).toBe(moods.length)
  })

  it('기본 표정은 mood 를 주지 않았을 때와 같다', async () => {
    const look = bossLooks.angel
    expect(await render(FaceAvatar, { look })).toBe(await render(FaceAvatar, { look, mood: 'neutral' }))
  })

  it('모든 동작으로 전신을 그리고, 팔짱은 팔 모양이 바뀐다', async () => {
    const gestures: Gesture[] = ['none', 'slam', 'crossArms', 'point', 'bow', 'wave']
    for (const gesture of gestures) {
      const html = await render(PersonFigure, { look: bossLooks.devil, mark: 'horns', gesture, facing: 'left' })
      expect(html).toContain(`g-${gesture}`)
      expect(html).toContain('flip')
      expect(html.includes('arm-front')).toBe(gesture !== 'crossArms')
    }
  })
})
