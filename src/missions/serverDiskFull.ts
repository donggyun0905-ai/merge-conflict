import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import {
  APP_LOG,
  LOG_CAPACITY,
  ensureServer,
  logUsage,
  readState,
  restartService,
  usage,
  writeState,
} from '../terminal/server'
import type { MissionDef } from './types'

export const ROTATED = 7
const rotated = (i: number) => `${APP_LOG}.${i}`

/** A day of old log, padded to `bytes`. */
function oldLog(day: number, bytes: number): string {
  const line = `2026-11-${String(day).padStart(2, '0')} 08:00:00 DEBUG HttpClient - >>> GET https://apis.data.go.kr/... (payload dump)\n`
  return line.repeat(Math.ceil(bytes / line.length)).slice(0, bytes)
}

/** Old rotated logs nobody cleaned up fill the log volume to 97%; the server died writing its log. */
async function fillDisk(disk: Disk) {
  await disk.mkdirp(HOME)
  await ensureServer(disk)
  if (await disk.exists(rotated(1))) return
  const current = `2026-12-04 10:00:00 INFO  Application - started\n2026-12-04 10:12:41 ERROR Logback - No space left on device\n`
  await disk.writeText(APP_LOG, current)
  const others = (await usage(disk, '/var/log')) - new TextEncoder().encode(current).length
  const each = Math.floor((LOG_CAPACITY * 0.97 - Math.max(0, others)) / ROTATED)
  for (let i = 1; i <= ROTATED; i++) await disk.writeText(rotated(i), oldLog(28 - i, each))
  const s = await readState(disk)
  await writeState(disk, {
    ...s,
    status: 'failed',
    reason: `java.io.IOException: No space left on device (${APP_LOG})`,
  })
}

export const serverDiskFull: MissionDef = {
  id: 'server-disk-full',
  title: '🚨 API 서버 다운 (디스크 가득 참)',
  summary: '정리 안 된 옛 로그가 로그 디스크를 꽉 채워 서버가 죽었다. 공간을 비우고 서버를 다시 띄운다.',
  rank: '주니어',
  skill: 'Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'linux-disk',
  parSeconds: 240,
  parCommands: 7,

  setup: fillDisk,
  prepareWork: fillDisk,

  steps: [
    {
      id: 'space',
      label: '옛 로그를 지워 로그 디스크 80% 아래로 (지금 쓰는 app.log 는 남기기)',
      hint: '`df -h` 로 꽉 찬 곳을 보고, `ls -lh /var/log/commute-api` 로 큰 파일을 찾아요. `rm /var/log/commute-api/app.log.*` 처럼 패턴으로 한 번에 지울 수 있어요.',
      check: async (ws) => (await logUsage(ws.disk)) < 0.8 && (await ws.disk.exists(APP_LOG)),
    },
    {
      id: 'restart',
      label: '서버 다시 띄우기',
      hint: '`systemctl restart commute-api` → `systemctl status commute-api` 로 active 확인',
      check: async (ws) => (await readState(ws.disk)).status === 'active',
    },
  ],

  solution: [
    {
      title: '무엇이 죽었나',
      commands: ['systemctl status commute-api', 'df -h'],
      text: 'Reason 에 "No space left on device". df 를 보면 /var/log 가 97% — 로그를 더 쓸 수 없어 서버가 멈췄다.',
    },
    {
      title: '범인 찾기',
      commands: ['du -sh /var/log/commute-api', 'ls -lh /var/log/commute-api'],
      text: 'app.log.1 ~ app.log.7 은 지난주 로그를 날짜별로 돌려 놓은(rotate) 파일이다. 디버그 덤프까지 들어 있어 하나에 수백 MB. 지금 쓰는 app.log 는 남겨야 한다.',
    },
    {
      title: '비우고 다시 띄우기',
      commands: [
        'rm /var/log/commute-api/app.log.*',
        'df -h',
        'systemctl restart commute-api',
        'systemctl status commute-api',
      ],
      text: '`*` 는 "아무 글자"라서 app.log.1 ~ 7 만 지워진다 (app.log 는 점 뒤가 없으니 안 걸림). 공간이 생기면 재시작. 재발 방지는 logrotate 로 오래된 로그를 자동 삭제 · 압축하는 것.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '🚨 commute-api 죽었다. 앱에서 아무것도 안 떠. 1시간 반 안에 살려. 서버 상태부터 봐.',
      },
      {
        from: 'angel',
        text: '`systemctl status commute-api` 로 왜 죽었는지 먼저 봐요. 디스크 문제면 `df -h` 랑 `du -sh` 가 도와줄 거예요!',
      },
    ],
    steps: {
      space: [{ from: 'angel', text: '공간 확보! 이제 `systemctl restart commute-api` 로 다시 띄워요.' }],
    },
    complete: [
      { from: 'devil', text: '살았네. 다음 주에 logrotate 설정해서 이런 일 다시 없게 해. 장애 회고에 그렇게 써.' },
      { from: 'angel', text: '처음 맡은 서버 장애인데 침착했어요! 로그는 쌓이기만 하면 언젠간 터져요. 기억해요 📦' },
    ],
  },
}

/** When the deadline passes, the infra team frees the disk and restarts the server. */
export async function recoverDiskFull(disk: Disk) {
  for (let i = 1; i <= ROTATED; i++) await disk.pfs.unlink(rotated(i)).catch(() => {})
  await restartService(disk)
}
