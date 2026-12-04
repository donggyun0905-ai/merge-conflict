import git from 'isomorphic-git'
import { HOME, REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { fileAt, stagedPaths, workingFile } from './helpers'
import type { MissionDef } from './types'

const WEATHER = 'src/WeatherService.java'
const LOG = 'debug.log'
const DEBUG_LINE = '        System.out.println("DEBUG 실장님 테스트 " + nx + "," + ny); // TODO 지우기'

/** The boss "borrowed" the PC last night: a debug line in WeatherService and a staged log file. */
async function leaveAMess(disk: Disk) {
  const path = `${REPO_DIR}/${WEATHER}`
  const text = await disk.readText(path)
  if (!text.includes('DEBUG')) {
    await disk.writeText(
      path,
      text.replace(
        '    public Weather fetch(int nx, int ny) {\n',
        `    public Weather fetch(int nx, int ny) {\n${DEBUG_LINE}\n`,
      ),
    )
  }
  await disk.writeText(
    `${REPO_DIR}/${LOG}`,
    '[DEBUG] 08:31 nx=60 ny=127 resp=200\n[DEBUG] 08:32 nx=60 ny=127 resp=500\n',
  )
  await git.add({ fs: disk.fs, dir: REPO_DIR, filepath: LOG })
}

export const strayChanges: MissionDef = {
  id: 'stray-debug-changes',
  title: '어젯밤 누가 내 PC로 뭘 했다',
  summary: '실장님이 남긴 디버그 코드와 로그 파일을 커밋에 섞이지 않게 깨끗이 되돌린다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'collab-restore',
  parSeconds: 150,
  parCommands: 7,

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
    await leaveAMess(disk)
  },
  prepareWork: leaveAMess,

  steps: [
    {
      id: 'unstage',
      label: 'debug.log 스테이징 취소하기',
      hint: '`git status` 로 보면 debug.log 가 "Changes to be committed"에 있어요. `git restore --staged debug.log`',
      check: async (ws) => !(await stagedPaths(ws)).includes(LOG),
    },
    {
      id: 'restore',
      label: 'WeatherService.java 디버그 코드 되돌리기',
      hint: '직접 지워도 되지만 `git restore src/WeatherService.java` 한 줄이면 마지막 커밋 상태로 돌아가요.',
      check: async (ws) => {
        const now = await workingFile(ws, WEATHER)
        return !!now && !now.includes('DEBUG') && now === (await fileAt(ws, 'HEAD', WEATHER))
      },
    },
    {
      id: 'remove',
      label: 'debug.log 파일 지우기',
      hint: '커밋할 파일이 아니니 지워요. `rm debug.log`',
      check: async (ws) => (await workingFile(ws, LOG)) === null,
    },
  ],

  solution: [
    {
      title: '상태 확인',
      commands: ['cd commute-app', 'git status', 'git diff'],
      text: '내가 안 한 변경이 두 개: WeatherService.java 수정(스테이징 안 됨), debug.log(스테이징 됨).',
    },
    {
      title: '스테이징 취소',
      commands: ['git restore --staged debug.log'],
      text: '`--staged` 는 파일은 그대로 두고 "커밋할 목록"에서만 빼요.',
    },
    {
      title: '수정 되돌리기',
      commands: ['git restore src/WeatherService.java'],
      text: '`--staged` 없이 쓰면 작업 폴더의 파일을 마지막 커밋 내용으로 덮어써요. 되돌린 변경은 다시 못 찾으니 diff 로 먼저 확인!',
    },
    {
      title: '로그 파일 지우기',
      commands: ['rm debug.log', 'git status'],
      text: '이제 `working tree clean` 이면 끝.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        at: '09:02',
        text: '어제 밤에 날씨 API 장애 때문에 네 PC로 잠깐 테스트했어. 정리는 알아서 해.',
        prompt: 'd-mess',
      },
      {
        from: 'angel',
        at: '09:06',
        text: '앗… 실장님이 남긴 변경이 커밋에 섞이면 큰일이에요. commute-app 폴더에서 `git status` 부터 봐요 (프롬프트에 `~/commute-app` 이 보이면 이미 그 안이에요). 되돌리는 건 `git restore` 예요.',
      },
    ],
    steps: {
      unstage: [
        { from: 'angel', text: '좋아요, 이제 debug.log는 커밋 목록에서 빠졌어요. 다음은 WeatherService.java!' },
      ],
      restore: [{ from: 'angel', text: '코드 원상복구 완료! 남은 debug.log 파일은 `rm` 으로 지워요.' }],
    },
    complete: [
      { from: 'angel', text: '깔끔해졌어요. 커밋 전에 `git status` 보는 습관, 오늘 같은 날 빛나요.' },
      { from: 'devil', text: '…정리 고맙다. 다음부턴 내 노트북으로 할게.' },
    ],
    prompts: {
      'd-mess': [
        {
          text: '네, 정리해 두겠습니다!',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래.' }],
        },
        {
          text: '다음엔 말씀 먼저 해 주시면 좋겠어요.',
          effects: { devil: -2, angel: 3 },
          reactions: [
            { from: 'devil', text: '…급했어. 알았다.' },
            { from: 'angel', text: '(속닥) 실장님한테 그렇게 말하는 인턴 처음 봐요' },
          ],
        },
      ],
    },
  },
}
