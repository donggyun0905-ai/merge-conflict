import type { ActorId, SceneDef, SceneStep } from '../game/scene'
import type { Mood } from '../data/looks'
import { praiseScene, scoldScene, scoldTexts } from '../data/discipline'
import type { ScoldKind } from '../data/discipline'
import { scenes } from '../data/scenes'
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

/** The scenes that have recorded voices so far. Add one here, then record it with the tool. */
export function voiceScenes(): VoiceScene[] {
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
    ...scenes.map((def) => ({ id: def.id, title: def.title, about: def.title, defs: [def] })),
  ]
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
        if (voiceCast[s.say]) {
          const spoken = s.voice ?? s.text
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
