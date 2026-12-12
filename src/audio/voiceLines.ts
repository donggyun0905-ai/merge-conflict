import type { ActorId, SceneDef, SceneStep } from '../game/scene'
import type { Mood } from '../data/looks'
import { praiseScene, scoldScene, scoldTexts } from '../data/discipline'
import type { ScoldKind } from '../data/discipline'
import { coworkerIds } from '../data/bond'
import { cutscenes } from '../data/cutscenes'
import { dailyVariants, encodeArg } from '../data/cutscenes/daily'
import { shieldLine, visits } from '../data/visits'
import { store } from '../game/store'
import { voiceCast } from './voiceCast'
import { clipKey } from './voiceKey'

export { clipKey, textHash } from './voiceKey'

/**
 * Recorded voices (성우 음성): which lines have a clip, and the same key on both sides — the tool
 * that makes the clips (tools/voice) and the game that plays them (game/voice.ts).
 *
 * A clip is found by who says it and what they say: `<who>-<hash of the spoken text>`. Change a
 * line and its old clip simply stops matching (the tool lists it as stale), so a wrong voice is
 * never played. A line with a changing part (a table name, minutes) carries `voice`: the words the
 * actor says, without that part.
 */

/** One line an actor can record. */
export interface VoiceLine {
  key: string
  who: ActorId
  /** What the actor says (the line, or its `voice` when the line has a changing part). */
  spoken: string
  /** What the screen shows (with {x} where a changing part goes). */
  shown: string
  mood: Mood
  /** A note for this line only (`direction` on the step). */
  direction?: string
  /** Up to two lines just before it, for the actor to know the moment. */
  before: { who: ActorId; text: string }[]
  scene: string
  sceneTitle: string
}

/** A group of scenes the tool can record, by id. */
export interface VoiceScene {
  id: string
  title: string
  /** Every version of the scene (with and without `again` …): their lines are merged. */
  defs: SceneDef[]
  /** What the scene is about, for the actor. */
  about: string
}

const scoldKinds = Object.keys(scoldTexts) as ScoldKind[]

/** Stands in for the player's name while lines are collected: a line with it has no clip. */
const NAME = '◆이름◆'

/** Words that mean a line changes at play time (a name, a number put in): such lines keep the notes. */
export const isChanging = (text: string) => /◆|\{x\}|undefined|NaN/.test(text)

/** Every scene the game can play, with its lines' versions, for the voice tool. */
export function voiceScenes(): VoiceScene[] {
  const before = store.profile.name
  store.profile.name = NAME
  try {
    return [...fixedScenes(), ...cutsceneScenes(), visitScene()]
  } finally {
    store.profile.name = before
  }
}

function fixedScenes(): VoiceScene[] {
  return [
    {
      id: 'scold',
      title: '실장실 호출',
      about: '신입 개발자가 운영 사고를 쳐서 실장이 자기 방으로 불러 혼내는 장면. 실장은 책상을 내리치고 따져 묻는다.',
      defs: scoldKinds.flatMap((kind) =>
        [false, true].flatMap((again) => [false, true].map((letter) => scoldScene(kind, '{x}', { again, letter }))),
      ),
    },
    {
      id: 'praise',
      title: '팀장 칭찬',
      about: '긴급한 일을 빨리 끝낸 신입에게 팀장이 자리로 찾아와 칭찬하는 따뜻한 장면.',
      defs: [praiseScene('{x}', 0)],
    },
    {
      id: 'settings',
      title: '소리 설정 (목소리 크기 들어 보기)',
      about: '설정 화면에서 플레이어가 목소리 크기를 맞추는 중이다. 팀장이 옆에서 다정하게 묻는다.',
      defs: [
        {
          id: 'settings',
          title: '소리 설정',
          steps: [{ say: 'angel', text: '이 정도 크기면 괜찮아요?', mood: 'smile' }],
        },
      ],
    },
  ]
}

/**
 * Every cutscene (data/cutscenes), as the album plays it. Daily scenes (점심 · 카페 · 탕비실) come
 * with any coworker, so each is collected once per coworker, long and short.
 */
function cutsceneScenes(): VoiceScene[] {
  const daily = new Map(dailyVariants.map((v) => [v.id, v]))
  return cutscenes.map((c) => {
    const v = daily.get(c.id)
    const args: (string | undefined)[] = [undefined]
    if (v)
      for (const w of coworkerIds)
        for (const short of [false, true]) args.push(encodeArg({ ...v.sample, with: w, short }))
    const defs: SceneDef[] = []
    for (const arg of args) {
      try {
        defs.push(c.make(arg))
      } catch {
        // A version that needs more than an arg (it is played from elsewhere).
      }
    }
    return { id: c.id, title: c.title, about: `회사 생활 게임의 장면 "${c.title}".`, defs }
  })
}

/** The bosses' visits to the desk (data/visits): their lines, and each answer's reply. */
function visitScene(): VoiceScene {
  return {
    id: 'visits',
    title: '자리 방문',
    about: '실장이나 팀장이 신입의 자리로 직접 찾아와 말을 거는 장면.',
    defs: visits.map((v) => ({
      id: v.id,
      title: v.id,
      steps: [
        ...v.lines.map((text) => ({ say: v.boss, text })),
        { choose: v.choices.map((c, i) => ({ id: String(i), label: c.text, then: [{ say: v.boss, text: c.reply }] })) },
        { say: 'angel' as const, text: shieldLine },
      ],
    })),
  }
}

type Say = Extract<SceneStep, { say: ActorId }>

/**
 * Every line of a scene's versions that someone with a voice says, each key once (the first time
 * it comes up), walking into every choice.
 */
export function linesOf(scene: VoiceScene): VoiceLine[] {
  const out = new Map<string, VoiceLine>()
  const walk = (steps: SceneStep[], moods: Partial<Record<ActorId, Mood>>, before: VoiceLine['before']) => {
    for (const step of steps) {
      if ('enter' in step && step.mood) moods[step.enter] = step.mood
      else if ('mood' in step && 'is' in step) moods[step.mood] = step.is
      else if ('say' in step) {
        const s = step as Say
        if (s.mood) moods[s.say] = s.mood
        const spoken = s.voice ?? s.text
        if (voiceCast[s.say] && !isChanging(spoken)) {
          const key = clipKey(s.say, spoken)
          if (!out.has(key))
            out.set(key, {
              key,
              who: s.say,
              spoken,
              shown: s.text,
              mood: moods[s.say] ?? 'neutral',
              direction: s.direction,
              before: before.slice(-2),
              scene: scene.id,
              sceneTitle: scene.title,
            })
        }
        before = [...before, { who: s.say, text: s.voice ?? s.text }]
      } else if ('choose' in step) {
        for (const c of step.choose) walk(c.then, { ...moods }, before)
        // After a choice the scene goes on; the line before is one of the branches' — leave it out.
        before = []
      }
    }
  }
  for (const def of scene.defs) walk(def.steps, {}, [])
  return [...out.values()]
}

/** Every line of every recorded scene (keys once). */
export function allVoiceLines(): VoiceLine[] {
  const out = new Map<string, VoiceLine>()
  for (const s of voiceScenes()) for (const l of linesOf(s)) if (!out.has(l.key)) out.set(l.key, l)
  return [...out.values()]
}
