import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { MissionDef, MissionStep, SolutionStep } from './types'

/**
 * 블랙기업 루트의 업무 변형: every mission handed out at the subsidiary gets one more step, the
 * colleague's unfinished work. The predecessor left a handover checklist half done; it has to be
 * filled in and ticked before the work counts as finished. Judged from the file, like every step.
 *
 * Pure (no game state), so the tests can play every variant with its model answer.
 */

export const HANDOVER_DIR = `${HOME}/handover`
export const handoverPath = (missionId: string) => `${HANDOVER_DIR}/${missionId}.md`

/** The items the checklist asks for. */
export const HANDOVER_ITEMS = ['원인', '조치', '확인'] as const

/** The file as the predecessor left it: a heading, a note, three unticked items. */
export function handoverTemplate(def: Pick<MissionDef, 'title'>): string {
  return [
    `# 인수인계 · ${def.title.trim()}`,
    '',
    '전임자가 하다 만 체크리스트예요. 마도진 실장: "업무 끝내고 이것까지 채워서 체크해 둬요."',
    '',
    ...HANDOVER_ITEMS.map((item) => `- [ ] ${item}:`),
    '',
  ].join('\n')
}

/** A checklist item not ticked yet: `- [ ]`. */
const UNTICKED = /^[ \t]*-[ \t]*\[ \]/m

/** Every item ticked (`- [x]`) with something written after it, and nothing left unticked. */
export function handoverDone(text: string | null): boolean {
  if (text === null) return false
  if (UNTICKED.test(text)) return false
  // Spaces and tabs only: `\s` would reach over the line end and take the next item as the text.
  return HANDOVER_ITEMS.every((item) =>
    new RegExp(`^[ \\t]*-[ \\t]*\\[[xX]\\][ \\t]*${item}[ \\t]*:[ \\t]*\\S`, 'm').test(text),
  )
}

async function readOrNull(disk: Disk, path: string): Promise<string | null> {
  return (await disk.exists(path)) ? disk.readText(path) : null
}

/** Put the half-done checklist on the PC (left alone if it is already there: safe to run twice). */
export async function placeHandover(disk: Disk, def: Pick<MissionDef, 'id' | 'title'>) {
  const path = handoverPath(def.id)
  if (await disk.exists(path)) return
  await disk.mkdirp(HANDOVER_DIR)
  await disk.writeText(path, handoverTemplate(def))
}

export function handoverStep(def: Pick<MissionDef, 'id'>): MissionStep {
  const path = handoverPath(def.id)
  const short = `~/handover/${def.id}.md`
  return {
    id: 'black-handover',
    label: `전임자가 하다 만 인수인계 문서(${short}) 채우고 체크하기`,
    hint: `에디터로 ${short} 를 열어 원인 · 조치 · 확인 뒤에 한 줄씩 쓰고, [ ] 를 [x] 로 바꿔요.`,
    check: async (ws) => handoverDone(await readOrNull(ws.disk, path)),
    stuck: async (ws) => {
      const text = await readOrNull(ws.disk, path)
      if (text === null) return `${short} 가 없어졌어요. 지웠으면 다시 만들어서 세 항목을 채워요.`
      if (UNTICKED.test(text)) return '인수인계 문서에 아직 체크 안 한 [ ] 가 남아 있어요.'
      return null
    },
  }
}

/** The model answer for the extra step: write the three items, ticked. */
export function handoverSolution(def: Pick<MissionDef, 'id' | 'title'>): SolutionStep {
  const path = `~/handover/${def.id}.md`
  const lines = [
    `# 인수인계 · ${def.title.trim()}`,
    '- [x] 원인: 업무 티켓에 적힌 문제',
    '- [x] 조치: 티켓의 단계대로 고침',
    '- [x] 확인: 모든 단계 통과 확인',
  ]
  return {
    title: '인수인계 문서 채우기',
    commands: lines.map((line, i) => `echo '${line.replace(/'/g, '')}' ${i ? '>>' : '>'} ${path}`),
    text: '원인 · 조치 · 확인을 한 줄씩 쓰고 모두 [x] 로 체크해요.',
  }
}

/** A mission as the subsidiary hands it out: the same work, plus the handover step at the end. */
export function blackVariant(def: MissionDef): MissionDef {
  return {
    ...def,
    steps: [...def.steps, handoverStep(def)],
    solution: [...def.solution, handoverSolution(def)],
    prepareWork: async (disk) => {
      await def.prepareWork?.(disk)
      await placeHandover(disk, def)
    },
  }
}
