import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ensureServer } from '../../terminal/server'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Linux 로그 (주니어, before `api-timeout-logs`): which machine am I on, how long is
 * a log, its last lines, counting and picking lines with grep, saving them with `>`, and asking
 * systemd whether the server runs. A short practice log of its own; nothing on the server changes.
 */
export const EDU_LINUX_DIR = `${HOME}/edu-linux`
export const SAMPLE_LOG = `${EDU_LINUX_DIR}/sample.log`
export const SAMPLE_ERRORS = `${EDU_LINUX_DIR}/errors.txt`

/** 20 lines: INFO most of the time, WARN at 4 and 11, ERROR at 7, 14 and 18 (1-based). */
export function sampleLog(): string {
  const lines: string[] = []
  for (let i = 1; i <= 20; i++) {
    const t = `2026-12-04 08:${String(i * 2).padStart(2, '0')}:00`
    if ([7, 14, 18].includes(i)) lines.push(`${t} ERROR LoginController - DB 연결 실패 (요청 ${i})`)
    else if ([4, 11].includes(i)) lines.push(`${t} WARN  LoginController - 느린 응답 ${1200 + i * 10}ms (요청 ${i})`)
    else lines.push(`${t} INFO  LoginController - POST /api/login 200 (요청 ${i})`)
  }
  return lines.join('\n') + '\n'
}

const errorLines = () =>
  sampleLog()
    .split('\n')
    .filter((l) => l.includes(' ERROR '))

async function prepare(disk: Disk) {
  await ensureServer(disk)
  await disk.mkdirp(EDU_LINUX_DIR)
  await disk.writeText(SAMPLE_LOG, sampleLog())
  if (await disk.exists(SAMPLE_ERRORS)) await disk.pfs.unlink(SAMPLE_ERRORS)
}

async function errorsSaved(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(SAMPLE_ERRORS).catch(() => null)
  if (text === null) return false
  const got = text
    .split('\n')
    .map((l) => l.replace(/^\d+:/, '').trimEnd())
    .filter(Boolean)
  const want = errorLines()
  return got.length === want.length && got.every((l, i) => l === want[i])
}

const shell = (ws: Workspace, re: RegExp) => ranCommand(ws, ['shell'], re)

export const linuxTraining: MissionDef = {
  id: 'edu-linux-logs',
  title: '기초 교육: 서버 로그 읽기',
  summary:
    '연습 로그 ~/edu-linux/sample.log 로 tail · wc · grep · `>` 를 써 보고, systemctl 로 서버 상태를 본다. 서버는 바꾸지 않는다.',
  rank: '주니어',
  skill: 'Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-logs',
  names: ['~/edu-linux/sample.log', '~/edu-linux/errors.txt'],
  parSeconds: 240,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'where',
      label: '어느 서버인지 확인 (uname -a)',
      hint: '`uname -a` 는 운영체제와 커널 버전을 보여 줘요. Git 의 `git --version` 처럼 "어디에 붙었나" 부터 봐요.',
      gui: `바탕화면 **서버 관리** 앱의 \`개요\` 탭을 열면 맨 위에 \`uname -a\` 결과가 나와요. 열어 보기만 해도 돼요.`,
      check: async (ws) => shell(ws, /\buname\s+-a\b/),
    },
    {
      id: 'tail',
      label: '로그 줄 수 세고 마지막 5줄 보기 (wc -l · tail -n 5)',
      hint: '`wc -l ~/edu-linux/sample.log` 로 줄 수, `tail -n 5 ~/edu-linux/sample.log` 로 마지막 5줄. 로그는 맨 아래가 가장 최근이에요.',
      gui: `서버 관리 → \`파일\` 탭 → 위 \`~ 홈\` → edu-linux → sample.log 를 누르고, 오른쪽 **명령 잇기** 의 \`줄 수 (wc -l)\` → \`실행\`, \`끝 5줄 (tail)\` → \`실행\`. 버튼이 만든 명령이 검은 줄에 보여요.`,
      check: async (ws) => shell(ws, /\bwc\s+-l\b/) && shell(ws, /\btail\s+(-n\s*)?-?5\b/),
    },
    {
      id: 'count',
      label: 'ERROR 줄 수 세기 (grep -c)',
      hint: '`grep -c ERROR ~/edu-linux/sample.log` 은 줄 대신 개수만 보여 줘요. 그냥 `grep ERROR 파일` 은 그 줄들을 보여 줘요.',
      gui: `서버 관리 \`파일\` 탭에서 sample.log 를 고른 채 명령 잇기의 \`글자가 든 줄 세기 (grep -c)\` (찾을 글자 ERROR) → \`실행\`.`,
      check: async (ws) => shell(ws, /\bgrep\s+(-\w*c\w*\s+)\S*ERROR/),
    },
    {
      id: 'save',
      label: 'ERROR 줄만 ~/edu-linux/errors.txt 로 저장 (>)',
      hint: '`grep ERROR ~/edu-linux/sample.log > ~/edu-linux/errors.txt` 그다음 `cat ~/edu-linux/errors.txt`. `>` 는 화면 대신 파일로 보내요 (있던 내용은 지워져요).',
      gui: `명령 잇기에서 \`+ 단계 더하기\` → 글자가 든 줄만 (grep), 글자 \`ERROR\` (개수만은 끔) → \`화면 대신 파일로 저장 (>)\` 을 켜고 \`~/edu-linux/errors.txt\` → \`실행\`. 왼쪽 목록에 errors.txt 가 생겨요.`,
      check: errorsSaved,
    },
    {
      id: 'status',
      label: '서버 프로그램 상태 보기 (systemctl status)',
      hint: '`systemctl status commute-api` 로 켜져 있는지 (active) 봐요. 설정 파일을 고치면 `systemctl restart commute-api` 를 해야 적용돼요. 오늘은 보기만 해요.',
      gui: `서버 관리 → \`개요\` 탭 → 서비스 목록의 commute-api 줄에서 \`상태\` 버튼.`,
      check: async (ws) => shell(ws, /\bsystemctl\s+status\s+commute-api\b/),
    },
  ],

  solution: [
    {
      title: '어디에 붙었나',
      commands: ['uname -a', 'whoami'],
      text: '운영체제는 Linux, 나는 intern 계정이에요. 서버에 처음 들어가면 이것부터 봐요.',
    },
    {
      title: '로그 훑기',
      commands: ['wc -l ~/edu-linux/sample.log', 'tail -n 5 ~/edu-linux/sample.log'],
      text: '20줄짜리 로그예요. 진짜 로그는 수십만 줄이라 cat 대신 tail 로 끝만 봐요.',
    },
    {
      title: '골라 세기',
      commands: ['grep -c ERROR ~/edu-linux/sample.log', 'grep WARN ~/edu-linux/sample.log'],
      text: 'ERROR 는 3줄, WARN 은 2줄이에요. grep 은 글자가 들어간 줄만 골라요.',
    },
    {
      title: '파일로 저장',
      commands: ['grep ERROR ~/edu-linux/sample.log > ~/edu-linux/errors.txt', 'cat ~/edu-linux/errors.txt'],
      text: '`>` 로 결과를 파일에 남기면 보고할 때 그대로 붙일 수 있어요. `>>` 는 뒤에 이어 붙여요.',
    },
    {
      title: '서버 상태',
      commands: ['systemctl status commute-api'],
      text: 'active (running) 이면 켜져 있어요. 서버 프로그램은 켜질 때 설정을 읽어요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '서버 교육은 {{taesik}} 님이 해 줄 거예요. 주니어가 되면 서버 로그를 직접 봐요!' },
      {
        from: 'taesik',
        text: '오태식입니다. 연습 로그는 `~/edu-linux/sample.log`. 먼저 `uname -a`. 어떤 서버인지.',
      },
    ],
    steps: {
      where: [
        {
          from: 'taesik',
          text: '됐네요. `wc -l ~/edu-linux/sample.log` 로 줄 수, `tail -n 5 ~/edu-linux/sample.log` 로 마지막 5줄.',
        },
      ],
      tail: [{ from: 'taesik', text: '에러만 세요. `grep -c ERROR ~/edu-linux/sample.log`' }],
      count: [
        {
          from: 'taesik',
          text: '그 줄을 파일로. `grep ERROR ~/edu-linux/sample.log > ~/edu-linux/errors.txt`',
        },
      ],
      save: [{ from: 'taesik', text: '마지막. `systemctl status commute-api`. 켜져 있는지.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: '끝. uname · wc · tail · grep · `>` · systemctl. 진짜 로그는 /var/log/commute-api/app.log.',
      },
    ],
  },
}
