import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { seedCommuteApp } from '../../terminal/seed'

/**
 * The practice PC the reference books run their examples on: a few logs and data files in the
 * home folder, and the commute-app repository. Every example starts from this same state.
 */
export const SANDBOX_FILES: Record<string, string> = {
  'logs/app.log': [
    '2026-03-02 09:00:01 INFO  server started port=8080',
    '2026-03-02 09:00:05 INFO  GET /api/dust 200 12ms',
    '2026-03-02 09:01:10 WARN  slow query 840ms',
    '2026-03-02 09:02:44 ERROR GET /api/dust 500 timeout',
    '2026-03-02 09:03:00 INFO  GET /api/bus 200 30ms',
    '2026-03-02 09:03:15 ERROR GET /api/weather 502 bad gateway',
    '2026-03-02 09:04:20 INFO  GET /api/dust 200 9ms',
    '2026-03-02 09:05:00 WARN  disk 85% used',
  ].join('\n'),
  'logs/access.log': [
    '10.0.0.1 GET /api/dust 200 12',
    '10.0.0.2 GET /api/dust 500 340',
    '10.0.0.1 POST /api/login 200 45',
    '10.0.0.3 GET /api/dust 200 9',
    '10.0.0.2 GET /api/weather 404 3',
    '10.0.0.2 GET /api/bus 200 30',
  ].join('\n'),
  'logs/old/app-0301.log': [
    '2026-03-01 23:59:58 INFO  GET /api/bus 200 28ms',
    '2026-03-01 23:59:59 INFO  shutdown',
  ].join('\n'),
  'data/users.csv': ['id,name,team', '1,kim,data', '2,lee,infra', '3,park,data', '4,choi,security', '5,jung,data'].join(
    '\n',
  ),
  'data/visitors.txt': ['kim', 'lee', 'kim', 'park', 'lee', 'kim'].join('\n'),
  'notes.txt': ['오늘 할 일', '- 미세먼지 등급 버그 확인', '- 로그 정리'].join('\n'),
}

/** Lay out the sandbox on an (already wiped) disk. */
export async function prepareSandbox(disk: Disk) {
  for (const [path, text] of Object.entries(SANDBOX_FILES)) {
    const full = `${HOME}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text + '\n')
  }
  await seedCommuteApp(disk)
}
