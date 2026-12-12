import { HDFS_HOME, TRASH, freshState, readState, saveState } from '../../hdfs/engine'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ranCommand } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · HDFS (시니어, before `hdfs-small-files`), taught by 오태식: make a folder in HDFS, put a
 * local CSV (it becomes several 128 MB blocks, three copies each), read its blocks and where they
 * live with fsck, then delete it and find it in the trash. Judged by the HDFS state and the command
 * log, so the terminal and the HDFS app both count.
 */
export const EDU_HDFS_DIR = `${HOME}/edu-hdfs`
export const LOCAL_CSV = `${EDU_HDFS_DIR}/visits.csv`
export const EDU_DIR = `${HDFS_HOME}/edu`
export const EDU_FILE = `${EDU_DIR}/visits.csv`

export function visitsCsv() {
  const pages = ['/home', '/search', '/cart', '/order', '/my']
  const lines = ['date,page,visits']
  for (let d = 1; d <= 6; d++)
    for (const [i, p] of pages.entries()) lines.push(`2026-03-0${d},${p},${1200 + ((d * 37 + i * 91) % 400)}`)
  return lines.join('\n') + '\n'
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_HDFS_DIR)
  await disk.writeText(LOCAL_CSV, visitsCsv())
  const s = await readState(disk).catch(() => freshState())
  for (const p of Object.keys(s.files))
    if (p.startsWith(EDU_DIR + '/') || p.startsWith(TRASH + EDU_DIR)) delete s.files[p]
  s.dirs = s.dirs.filter((d) => d !== EDU_DIR && !d.startsWith(EDU_DIR + '/') && !d.startsWith(TRASH + EDU_DIR))
  await saveState(disk, s)
}

const made = async (ws: Workspace) => (await readState(ws.disk)).dirs.includes(EDU_DIR)
// Still true once it went to the trash (the next step).
const put = async (ws: Workspace) => {
  const s = await readState(ws.disk)
  const f = s.files[EDU_FILE] ?? s.files[TRASH + EDU_FILE]
  return !!f && f.text === visitsCsv()
}
const blocks = async (ws: Workspace) => ranCommand(ws, ['shell'], /hdfs fsck .*-blocks/)
const trashed = async (ws: Workspace) => {
  const s = await readState(ws.disk)
  return !s.files[EDU_FILE] && !!s.files[TRASH + EDU_FILE]
}

const H = 'hdfs dfs'

export const hdfsTraining: MissionDef = {
  id: 'edu-hdfs-basics',
  title: '기초 교육: HDFS 블록과 복제',
  summary:
    '회사 하둡 클러스터의 HDFS 에 폴더를 만들고, ~/edu-hdfs/visits.csv 를 올려 블록 (128MB) 과 복제 (3벌) 가 어떻게 놓이는지 fsck 로 보고, 지운 파일이 휴지통으로 가는 것을 본다.',
  rank: '시니어',
  skill: 'Hadoop · Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'hdfs-blocks',
  names: ['/user/intern/edu', '/user/intern/edu/visits.csv'],
  parSeconds: 420,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'mkdir',
      label: 'HDFS 에 /user/intern/edu 폴더 만들기',
      hint: `\`${H} -ls /\` 로 둘러보고 \`${H} -mkdir -p /user/intern/edu\`. HDFS 의 내 홈은 /user/intern 이라 \`${H} -mkdir edu\` 도 같아요.`,
      gui: '바탕화면 **HDFS** 앱 → `파일` 탭 → 위치 `/user/intern` → 새 폴더 이름 `edu` → `폴더 만들기`.',
      check: made,
    },
    {
      id: 'put',
      label: '~/edu-hdfs/visits.csv 를 /user/intern/edu 에 올리기',
      hint: `\`${H} -put ~/edu-hdfs/visits.csv /user/intern/edu/\` → \`${H} -ls -h /user/intern/edu\`. 두 번째 칸의 3 이 복제 수예요.`,
      gui: 'HDFS 앱 `파일` 탭에서 `/user/intern/edu` 로 들어가 올릴 파일 칸에 `~/edu-hdfs/visits.csv` → `올리기`.',
      check: put,
    },
    {
      id: 'blocks',
      label: '그 파일의 블록과 놓인 데이터노드 보기 (fsck)',
      hint: '`hdfs fsck /user/intern/edu/visits.csv -files -blocks -locations`. 128MB 씩 나뉜 블록마다 데이터노드 3대에 한 벌씩. 한 벌은 다른 랙 (rack-a · rack-b) 에 있어요.',
      gui: 'HDFS 앱 `파일` 탭에서 visits.csv 를 누르면 블록 표 (fsck) 가 나와요.',
      check: blocks,
    },
    {
      id: 'trash',
      label: '파일을 지우고 휴지통에서 찾기',
      hint: `\`${H} -rm /user/intern/edu/visits.csv\` → \`${H} -ls -R /user/intern/.Trash\`. 실수로 지운 것은 \`${H} -mv\` 로 되돌릴 수 있어요. 정말 지우려면 -skipTrash.`,
      gui: 'HDFS 앱에서 visits.csv 를 고르고 `지우기` (휴지통 건너뛰기는 끈 채로) → 위치 `/user/intern/.Trash` 로 가 봐요.',
      check: trashed,
    },
  ],

  solution: [
    {
      title: '둘러보기 · 폴더',
      commands: [`${H} -ls /`, `${H} -mkdir -p ${EDU_DIR}`],
      text: 'HDFS 는 여러 서버의 디스크를 하나의 파일 시스템처럼 보여 준다. 명령은 리눅스와 비슷하고 앞에 hdfs dfs - 가 붙는다.',
    },
    {
      title: '올리기',
      commands: [`${H} -put ~/edu-hdfs/visits.csv ${EDU_DIR}/`, `${H} -ls -h ${EDU_DIR}`, `${H} -du -h ${EDU_DIR}`],
      text: '-du 의 두 번째 숫자는 복제까지 합친 실제 디스크 사용량 (3배) 이다.',
    },
    {
      title: '블록',
      commands: [`hdfs fsck ${EDU_FILE} -files -blocks -locations`],
      text: '큰 파일은 128MB 블록으로 나뉘고, 블록마다 3벌이 서로 다른 데이터노드 (한 벌은 다른 랙) 에 놓인다. 서버 한 대가 죽어도 읽을 수 있다.',
    },
    {
      title: '휴지통',
      commands: [`${H} -rm ${EDU_FILE}`, `${H} -ls -R /user/intern/.Trash`],
      text: '지운 파일은 바로 사라지지 않고 휴지통으로 간다. 휴지통에 있는 동안은 디스크도 NameNode 메모리도 그대로 쓴다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '오래된 로그 · 원천 데이터는 회사 하둡 (HDFS) 에 있어요. 그걸 정리하는 일이 오기 전에 교육이 있어요. {{taesik}} 님이 해 줄 거예요!',
      },
      {
        from: 'taesik',
        text: 'HDFS 는 서버 여러 대의 디스크를 하나처럼 쓰는 파일 시스템이에요. 파일은 128MB 블록으로 잘리고 블록마다 3벌씩 놓여요. 먼저 `hdfs dfs -ls /` 로 둘러보고 /user/intern/edu 폴더를 만들어요.',
      },
    ],
    steps: {
      mkdir: [{ from: 'taesik', text: '이제 ~/edu-hdfs/visits.csv 를 그 폴더에 올려요 (-put).' }],
      put: [
        {
          from: 'taesik',
          text: '-ls 의 두 번째 칸 3 이 복제 수예요. 블록이 어디 놓였는지 fsck 로 봐요: `hdfs fsck /user/intern/edu/visits.csv -files -blocks -locations`',
        },
      ],
      blocks: [{ from: 'taesik', text: '마지막으로 그 파일을 지워 봐요. 어디로 가는지 보세요.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: 'HDFS 기초 끝! 블록 128MB · 복제 3벌 · 랙을 나눠 놓기 · 휴지통. 파일 하나하나가 NameNode 메모리를 쓴다는 것도 기억해 둬요. 다음 일에서 바로 나와요.',
      },
    ],
  },
}
