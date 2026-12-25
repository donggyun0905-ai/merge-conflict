import { AIRFLOW_HOME } from '../python/airflowShim'
import { runPython } from '../python/runner'
import type { Disk } from '../terminal/fs'

/** What the small Airflow keeps per run (python/airflowShim.ts, `run_dag`). */
export type TaskState = 'success' | 'failed' | 'upstream_failed' | 'skipped' | 'running' | null

export interface TaskInstance {
  state: TaskState
  try_number: number
  log: string
  duration: number
}

export interface DagRun {
  run_id: string
  run_type: string
  state: 'success' | 'failed' | 'running'
  start: number
  end?: number
  tasks: Record<string, TaskInstance>
  /** The DAG as it was for this run: each task's upstream ids and retries. */
  graph?: Record<string, { upstream: string[]; retries: number; trigger_rule?: string }>
}

export interface AirflowState {
  dags: Record<string, { runs: Record<string, DagRun> }>
}

export interface DagInfo {
  dag_id: string
  file: string
  schedule: string
  description: string
  tags: string[]
  tasks: { task_id: string; upstream: string[]; retries: number; operator: string; trigger_rule?: string }[]
}

export const STATE_FILE = `${AIRFLOW_HOME}/state.json`
export const DAGS_DIR = `${AIRFLOW_HOME}/dags`

export async function readAirflowState(disk: Disk): Promise<AirflowState> {
  const text: unknown = await disk.readText(STATE_FILE).catch(() => null)
  if (typeof text !== 'string') return { dags: {} }
  try {
    const st = JSON.parse(text) as AirflowState
    return st && typeof st.dags === 'object' ? st : { dags: {} }
  } catch {
    return { dags: {} }
  }
}

/** The runs of one DAG, by logical date (YYYY-MM-DD). */
export async function runsOf(disk: Disk, dagId: string): Promise<Record<string, DagRun>> {
  return (await readAirflowState(disk)).dags[dagId]?.runs ?? {}
}

/** `airflow …` with the same engine the terminal uses. */
export async function airflowCli(disk: Disk, args: string[]) {
  const code = ['import sys', 'from airflow.cli import main', `sys.exit(main(${JSON.stringify(args)}))`].join('\n')
  return runPython(disk, { argv: ['-c', code], cwd: AIRFLOW_HOME })
}

/** The DAGs the files in ~/airflow/dags make, and the files that failed to import. */
export async function loadDags(disk: Disk): Promise<{ dags: DagInfo[]; errors: Record<string, string> }> {
  const r = await airflowCli(disk, ['__json'])
  const at = r.stdout.lastIndexOf('@@AIRFLOW@@')
  if (at < 0) return { dags: [], errors: { '(airflow)': r.stderr || r.stdout || 'Airflow 를 불러오지 못했어요' } }
  return JSON.parse(r.stdout.slice(at + '@@AIRFLOW@@'.length)) as { dags: DagInfo[]; errors: Record<string, string> }
}
