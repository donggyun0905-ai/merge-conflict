import { shellWord } from './gitView'

/**
 * The text tools the server admin app's 명령 잇기 builds from buttons, written as the command line a
 * person would type: the file goes to the first command (`grep -c ERROR file`), the rest are joined
 * with pipes, and `>` saves the end of it. The shell runs that line, so it is judged as typed.
 */
export type Stage =
  | { kind: 'grep'; pattern: string; count: boolean; invert: boolean }
  | { kind: 'cut'; field: number }
  | { kind: 'sort'; reverse: boolean }
  | { kind: 'uniq'; count: boolean }
  | { kind: 'head'; n: number }
  | { kind: 'tail'; n: number }
  | { kind: 'wc' }
export type StageKind = Stage['kind']

export const STAGE_KINDS: Record<StageKind, { label: string; cli: string; make: () => Stage }> = {
  grep: {
    label: '글자가 든 줄만',
    cli: 'grep',
    make: () => ({ kind: 'grep', pattern: '', count: false, invert: false }),
  },
  cut: { label: '칸 하나 고르기', cli: 'cut', make: () => ({ kind: 'cut', field: 1 }) },
  sort: { label: '정렬', cli: 'sort', make: () => ({ kind: 'sort', reverse: false }) },
  uniq: { label: '같은 줄 합치기', cli: 'uniq', make: () => ({ kind: 'uniq', count: true }) },
  head: { label: '앞 몇 줄', cli: 'head', make: () => ({ kind: 'head', n: 10 }) },
  tail: { label: '끝 몇 줄', cli: 'tail', make: () => ({ kind: 'tail', n: 5 }) },
  wc: { label: '줄 수 세기', cli: 'wc -l', make: () => ({ kind: 'wc' }) },
}

const whole = (n: number, min = 1) => Math.max(min, Math.floor(Number(n) || min))

/** One stage as a command, without its input file. */
export function stageCommand(s: Stage): string {
  switch (s.kind) {
    case 'grep': {
      const flags = `${s.count ? 'c' : ''}${s.invert ? 'v' : ''}`
      return `grep ${flags ? `-${flags} ` : ''}${shellWord(s.pattern || '.')}`
    }
    case 'cut':
      return `cut -d' ' -f${whole(s.field)}`
    case 'sort':
      return s.reverse ? 'sort -rn' : 'sort'
    case 'uniq':
      return s.count ? 'uniq -c' : 'uniq'
    case 'head':
      return `head -${whole(s.n)}`
    case 'tail':
      return `tail -n ${whole(s.n)}`
    case 'wc':
      return 'wc -l'
  }
}

/** The whole line: `first file | next | … > saveTo` (`cat file` when there is no stage). */
export function buildPipeline(file: string, stages: Stage[], saveTo: string | null = null): string {
  const f = shellWord(file)
  const parts = stages.length ? stages.map(stageCommand) : ['cat']
  parts[0] = `${parts[0]} ${f}`
  return parts.join(' | ') + (saveTo ? ` > ${shellWord(saveTo)}` : '')
}
