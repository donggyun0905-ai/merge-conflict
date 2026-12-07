import { reactive } from 'vue'
import type { Disk } from '../terminal/fs'
import type { PyResult, PyVar } from './execute'
import { runCell } from './runner'

/**
 * The Python app's kernel, shared by the notebook and the interactive prompt (like a Jupyter
 * console attached to the same notebook): a variable made in one is there in the other.
 */
export const kernel = reactive({
  busy: false,
  /** Python is still being downloaded (first run of the session). */
  loading: false,
  vars: [] as PyVar[],
  /** The last cell number (In [n]). */
  n: 0,
  /** Something the player should know about the kernel (a restart, a time-out). */
  note: '',
})

let resetNext = true
let started = false
const TIMEOUT_MS = 30_000

/** Run code in the kernel. Files go in from the disk and what the code wrote comes back. */
export async function runInKernel(disk: Disk, cwd: string, code: string): Promise<PyResult> {
  kernel.busy = true
  kernel.note = ''
  try {
    const r = await runCell(disk, {
      code,
      cwd,
      reset: resetNext,
      timeoutMs: TIMEOUT_MS,
      onLoading: () => (kernel.loading = true),
    })
    kernel.loading = false
    resetNext = false
    if (r.timedOut) {
      // The worker was stopped, and the variables went with it.
      resetNext = true
      started = false
      kernel.vars = []
      kernel.n = 0
      kernel.note = `${TIMEOUT_MS / 1000}초가 넘게 걸려 커널을 멈췄어요. 변수가 모두 사라졌어요.`
    } else if (r.cell) {
      if (r.cell.fresh && started)
        kernel.note = '커널이 새로 시작돼서 앞의 변수가 사라졌어요. 위 셀부터 다시 실행해 보세요.'
      started = true
      kernel.vars = r.cell.vars
      kernel.n = r.cell.n
    }
    return r
  } finally {
    kernel.busy = false
    kernel.loading = false
  }
}

/** Kernel → Restart: the next run starts with no variables. */
export function restartKernel() {
  resetNext = true
  started = false
  kernel.vars = []
  kernel.n = 0
  kernel.note = '커널을 다시 시작했어요. 변수가 모두 지워졌어요.'
}

/** Cells to a .py file with `# %%` markers (the format VS Code and Jupytext read as a notebook). */
export function toPercentScript(cells: string[]): string {
  return cells.map((c) => `# %%\n${c.replace(/\s+$/, '')}\n`).join('\n')
}

/** A .py file back to cells: split at `# %%` lines, or one cell when it has none. */
export function fromPercentScript(text: string): string[] {
  if (!/^# %%/m.test(text)) return [text.replace(/\s+$/, '')]
  return text
    .split(/^# %%.*$/m)
    .map((c) => c.replace(/^\n+|\s+$/g, ''))
    .filter((c, i) => c || i > 0)
    .filter((c) => c !== '')
}
