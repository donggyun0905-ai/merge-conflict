import { POINT_APP, pointAppInstalled, pointAppStatus } from '../kafka/apps'
import { EDU_COUNTER, eduCounterInstalled, runningCounters } from '../kafka/eduCounter'
import { humanSize } from './io'
import { modeString } from './perms'
import { SCALE, SERVICE, readState, usage } from './server'
import type { Workspace } from './workspace'

/** Read-only views for the server admin app. Its buttons run shell commands instead. */

export interface ServiceView {
  unit: string
  description: string
  status: 'active' | 'failed' | 'inactive'
  reason: string
}

export async function services(ws: Workspace): Promise<ServiceView[]> {
  const api = await readState(ws.disk)
  const out: ServiceView[] = [
    { unit: SERVICE, description: '맑은 출근길 API 서버', status: api.status, reason: api.reason },
  ]
  if (await pointAppInstalled(ws.disk)) {
    const s = await pointAppStatus(ws.disk)
    out.push({
      unit: POINT_APP,
      description: '주문 포인트 적립 컨슈머',
      status: s.running ? 'active' : 'inactive',
      reason: s.storming ? `리밸런스가 계속 일어나요 (최근 10분 ${s.rebalances}번)` : '',
    })
  }
  if (await eduCounterInstalled(ws.disk)) {
    const on = await runningCounters(ws.disk)
    for (const n of [1, 2])
      out.push({
        unit: `${EDU_COUNTER}@${n}`,
        description: `교육용 컨슈머 ${n}번`,
        status: on.includes(n) ? 'active' : 'inactive',
        reason: '',
      })
  }
  return out
}

export interface FileRow {
  name: string
  path: string
  dir: boolean
  /** Bytes as shown on screen (scaled like df · du). */
  size: number
  label: string
  modified: number
  /** As `ls -l` shows it (`-rw-r--r--`). */
  mode: string
}

/** A folder's entries with du-style sizes, biggest first. */
export async function listFolder(ws: Workspace, dir: string): Promise<FileRow[]> {
  const { pfs } = ws.disk
  const names = await pfs.readdir(dir).catch(() => [] as string[])
  const rows: FileRow[] = []
  for (const name of names) {
    const path = dir === '/' ? `/${name}` : `${dir}/${name}`
    const st = await pfs.stat(path).catch(() => null)
    if (!st) continue
    const dir2 = st.isDirectory()
    const size = (dir2 ? await usage(ws.disk, path) : st.size) * SCALE
    rows.push({
      name,
      path,
      dir: dir2,
      size,
      label: humanSize(size),
      modified: st.mtimeMs,
      mode: modeString(st.mode, dir2),
    })
  }
  return rows.sort((a, b) => b.size - a.size || a.name.localeCompare(b.name))
}

/** Last lines of a text file for the preview pane. */
export async function preview(ws: Workspace, path: string, lines = 40): Promise<string> {
  const text = await ws.disk.readText(path).catch(() => '')
  const all = (typeof text === 'string' ? text : '').replace(/\n$/, '').split('\n')
  return all.slice(-lines).join('\n')
}
