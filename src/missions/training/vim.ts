import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import { hostRoot } from '../../net/hosts'
import { installKey } from '../../net/ssh'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · vim (docs/GAPS_PLAN.md G-7a, 주니어, after the ssh lesson), taught by 오태식: servers
 * have no code editor, so one line of web-01's settings is changed with vim. Log in, open the file,
 * turn the log level from DEBUG to INFO (nothing else), check it, and leave the server. Judged by the
 * file on web-01 and the command log (lines typed on the server are logged as `[web-01] …`).
 */
export const APP_CONFIG = '/etc/commute-api/application.properties'
const CONFIG_ON_DISK = `${hostRoot('web-01')}${APP_CONFIG}`

export const appConfig = (level: string) => `# commute-api 운영 설정 (web-01)
server.port=8080
spring.datasource.url=jdbc:postgresql://db-01:5432/commute
logging.level.root=${level}
logging.file.name=/var/log/commute-api/app.log
bus.api.timeout-ms=5000
`

async function prepare(disk: Disk, fresh: boolean) {
  // The ssh lesson comes first; a save without it gets the key set up as the team would.
  await installKey(disk, ['bastion', 'web-01'])
  if (fresh || !(await disk.exists(CONFIG_ON_DISK))) {
    await disk.mkdirp(CONFIG_ON_DISK.slice(0, CONFIG_ON_DISK.lastIndexOf('/')))
    await disk.writeText(CONFIG_ON_DISK, appConfig('DEBUG'))
  }
}

const onServer = async (ws: Workspace, pattern: RegExp) => ranCommand(ws, ['shell'], pattern)
async function fixed(ws: Workspace) {
  return (await ws.disk.exists(CONFIG_ON_DISK)) && (await ws.disk.readText(CONFIG_ON_DISK)) === appConfig('INFO')
}

export const vimTraining: MissionDef = {
  id: 'edu-vim-basics',
  title: '기초 교육: 서버에서 vim 으로 설정 한 줄 고치기',
  summary:
    'web-01 에 들어가 vim 으로 /etc/commute-api/application.properties 를 열고, logging.level.root 를 DEBUG 에서 INFO 로 바꿔 저장한 뒤 확인하고 서버에서 나온다.',
  rank: '주니어',
  skill: 'Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-ssh',
  names: ['web-01', APP_CONFIG],
  parSeconds: 300,
  parCommands: 5,

  setup: (disk) => prepare(disk, true),
  prepareWork: (disk) => prepare(disk, false),

  steps: [
    {
      id: 'login',
      label: 'web-01 에 들어가기',
      hint: '`ssh -J bastion web-01`. 프롬프트가 `dev@web-01` 로 바뀌면 서버 안이에요.',
      gui: '서버 관리 → `서버 목록` 탭 → web-01 줄의 `접속`. vim 은 **터미널** 앱에서만 열려요.',
      check: (ws) => onServer(ws, /^ssh\b.*\bweb-01\s*$|^\[web-01\] /),
    },
    {
      id: 'open',
      label: `vim 으로 ${APP_CONFIG} 열기`,
      hint: `\`vim ${APP_CONFIG}\`. 서버에는 code 가 없어요. 처음에는 보통 모드라 글자를 쳐도 써지지 않아요.`,
      gui: `터미널 앱 (web-01 안) 에서 \`vim ${APP_CONFIG}\`.`,
      check: (ws) => onServer(ws, /^\[web-01\] (vim|vi) .*application\.properties/),
    },
    {
      id: 'fix',
      label: 'logging.level.root 를 INFO 로 바꿔 저장하기 (다른 줄은 그대로)',
      hint: '`/DEBUG` Enter 로 찾아가서 `x` 를 다섯 번 눌러 DEBUG 를 지우고 (커서는 `=` 위로 와요) `a` 로 그 뒤에 입력 시작, `INFO` 를 치고 `Esc`, `:wq` Enter. 틀렸으면 `Esc` 다음 `u` 로 되돌리고, 망쳤으면 `:q!` 로 버리고 다시 열어요.',
      gui: 'vim 화면에서: `/DEBUG` Enter → `x` 다섯 번 → `a` (커서 뒤에 입력) → `INFO` → `Esc` → `:wq` Enter.',
      check: fixed,
      stuck: async (ws) => {
        if (!(await ws.disk.exists(CONFIG_ON_DISK))) return null
        const now = await ws.disk.readText(CONFIG_ON_DISK)
        if (now === appConfig('DEBUG') || now === appConfig('INFO')) return null
        return '파일이 바뀌긴 했는데 INFO 한 줄만 바뀐 게 아니에요. 다시 열어 `logging.level.root=INFO` 인지, 다른 줄이 지워지거나 글자가 끼지 않았는지 봐요.'
      },
    },
    {
      id: 'check',
      label: '저장된 내용 확인하기',
      hint: `\`grep logging ${APP_CONFIG}\` (또는 \`cat\`). 저장이 안 됐으면 DEBUG 그대로예요.`,
      gui: `터미널 앱 (web-01 안) 에서 \`grep logging ${APP_CONFIG}\`.`,
      check: (ws) => onServer(ws, /^\[web-01\] (grep|cat|tail|head|less)\b.*application\.properties/),
    },
    {
      id: 'exit',
      label: '서버에서 나오기 (exit)',
      hint: '`exit`. 프롬프트가 내 PC 로 돌아왔는지 봐요.',
      gui: '터미널 앱에서 `exit`.',
      check: (ws) => onServer(ws, /^\[web-01\] (exit|logout)\b/),
    },
  ],

  solution: [
    {
      title: '서버로',
      commands: ['ssh -J bastion web-01', 'code /etc/commute-api/application.properties'],
      text: '서버에는 코드 앱이 없다. 거의 모든 리눅스 서버에 있는 편집기가 vi / vim 이다.',
    },
    {
      title: 'vim 으로 고치기',
      commands: [`vim ${APP_CONFIG}`],
      edit: { file: CONFIG_ON_DISK, find: 'logging.level.root=DEBUG', replace: 'logging.level.root=INFO' },
      text: 'vim 은 모드가 있다. 열면 보통 모드 (이동 · 지우기 · 명령), `i` 를 누르면 입력 모드, `Esc` 로 돌아온다. `/글자` 로 찾고, `:wq` 저장하고 나가기, `:q!` 버리고 나가기.',
    },
    {
      title: '확인하고 나오기',
      commands: [`grep logging ${APP_CONFIG}`, 'exit'],
      text: '저장했는지는 다시 읽어서 확인한다. 설정을 바꿨으면 보통 서비스를 재시작해야 적용된다 (이번에는 오태식 선임이 해 준다). 운영 서버에서는 볼일을 마치면 바로 나온다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '서버에는 코드 에디터가 없어요. 그래서 다들 vim 을 써요. {{taesik}} 님이 짧게 알려 줄 거예요!',
      },
      {
        from: 'taesik',
        text: 'web-01 로그가 너무 빨리 차요. 누가 로그 레벨을 DEBUG 로 두고 갔어요. INFO 로 한 줄만 바꿔 주세요. vim 으로요.',
      },
    ],
    steps: {
      open: [
        {
          from: 'taesik',
          text: '처음엔 보통 모드라 글자를 쳐도 안 써져요. 찾기는 /DEBUG, 입력은 i (커서 앞) 나 a (커서 뒤), 빠져나오기는 Esc.',
        },
      ],
      fix: [{ from: 'taesik', text: '저장됐는지 꼭 다시 읽어 봐요. :wq 를 :w 로 치고 나온 줄 아는 사람 많아요.' }],
      check: [{ from: 'taesik', text: '좋아요. 재시작은 제가 할게요. 서버에서 나오세요.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: 'vim 기초 끝. i, Esc, /찾기, :wq, :q!. 이 다섯 개면 어느 서버에서도 안 막혀요.',
      },
    ],
  },
}
