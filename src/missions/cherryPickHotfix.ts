import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { COWORKER, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { commitsOn, fileInCommit, onBranch, pushedFile } from './helpers'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

const RELEASE = 'release/2.1'
const FEATURE = 'feat/weather-retry'
const BUS = 'src/BusService.java'
const WEATHER = 'src/WeatherService.java'
const FIX_MARK = 'BusArrival.UNKNOWN'
const WIP_MARK = 'RetryPolicy'

const BUS_FIXED = `package commute;

public class BusService {

    private final Cache<String, BusArrival> cache = new Cache<>(30); // seconds

    public BusArrival arrival(String stationId) {
        BusArrival a = cache.getOrLoad(stationId, () -> BusApi.fetch(stationId));
        // API 가 응답을 못 주면 null 이 와서 화면이 죽었다
        return a != null ? a : BusArrival.UNKNOWN;
    }
}
`

const weather = (body: string) => `package commute;

public class WeatherService {

    private static final String ENDPOINT =
        "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst";

    public Weather fetch(int nx, int ny) {
${body}
    }
}
`
const WEATHER_WIP_1 = weather(`        // WIP: 재시도 횟수 · 간격 아직 미정
        String xml = RetryPolicy.times(3).run(() -> HttpClient.get(ENDPOINT, nx, ny));
        return WeatherParser.parse(xml);`)
const WEATHER_WIP_2 = weather(`        // WIP: 재시도 횟수 · 간격 아직 미정 (지수 백오프 실험 중)
        String xml = RetryPolicy.times(3).backoff(200).run(() -> HttpClient.get(ENDPOINT, nx, ny));
        return WeatherParser.parse(xml);`)

/** A release branch, and a coworker's branch where a bug fix sits between two unfinished commits. */
async function prepareBranches(disk: Disk) {
  if (!(await branchExists(disk, RELEASE))) {
    await commitToBranch(disk, {
      branch: RELEASE,
      files: { VERSION: '2.1.0\n' },
      message: 'chore: 2.1.0 릴리스 준비',
      author: COWORKER,
      isoDate: '2026-12-02T09:30:00+09:00',
    })
  }
  if (await branchExists(disk, FEATURE)) return
  const base = { branch: FEATURE, author: COWORKER }
  await commitToBranch(disk, {
    ...base,
    files: { [WEATHER]: WEATHER_WIP_1 },
    message: 'feat: 날씨 API 재시도 (작업 중)',
    isoDate: '2026-12-02T11:10:00+09:00',
  })
  await commitToBranch(disk, {
    ...base,
    files: { [BUS]: BUS_FIXED },
    message: 'fix: 버스 API 응답 없을 때 화면 멈춤 수정',
    isoDate: '2026-12-02T14:25:00+09:00',
  })
  await commitToBranch(disk, {
    ...base,
    files: { [WEATHER]: WEATHER_WIP_2 },
    message: 'feat: 재시도 백오프 실험',
    isoDate: '2026-12-02T17:40:00+09:00',
  })
}

/** The release has the bus fix and none of the unfinished weather work. */
async function goodRelease(ws: Workspace, oid: string): Promise<boolean> {
  const bus = await fileInCommit(ws, oid, BUS)
  const weatherNow = await fileInCommit(ws, oid, WEATHER)
  return !!bus && bus.includes(FIX_MARK) && !!weatherNow && !weatherNow.includes(WIP_MARK)
}

async function picked(ws: Workspace): Promise<boolean> {
  const head = (await commitsOn(ws, RELEASE))[0]
  return !!head && (await goodRelease(ws, head.oid))
}

export const cherryPickHotfix: MissionDef = {
  id: 'cherry-pick-hotfix',
  title: '릴리스에 버그 수정 하나만 옮기기',
  summary:
    '덜 된 기능과 같은 브랜치에 있는 버그 수정 커밋 하나만 git cherry-pick 으로 release/2.1 에 옮기고 push 한다.',
  rank: '미들',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-cherry-pick',
  names: ['release/2.1', 'feat/weather-retry'],
  parSeconds: 240,
  parCommands: 6,

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
    await prepareBranches(disk)
  },
  prepareWork: prepareBranches,

  steps: [
    {
      id: 'find',
      label: 'release/2.1 브랜치로 이동하기',
      hint: '`git log --oneline feat/weather-retry` 로 수정 커밋을 먼저 찾아 두고, `git switch release/2.1`',
      check: async (ws) => (await onBranch(ws, RELEASE)) || (await picked(ws)),
    },
    {
      id: 'pick',
      label: '버그 수정 커밋만 옮겨 오기 (날씨 재시도는 빼고)',
      hint: '"fix: 버스 API 응답 없을 때…" 커밋의 해시로 `git cherry-pick <해시>`. merge 하면 덜 된 날씨 재시도까지 딸려 와요. 이미 merge 했다면 push 전이니 `git reset --hard HEAD~1` 로 merge 전으로 돌린 뒤 다시.',
      check: picked,
    },
    {
      id: 'push',
      label: 'release/2.1 push 하기',
      hint: '`git push origin release/2.1`',
      check: async (ws) =>
        (await pushedFile(ws, BUS, (t) => t.includes(FIX_MARK), RELEASE)) &&
        (await pushedFile(ws, WEATHER, (t) => !t.includes(WIP_MARK), RELEASE)),
    },
  ],

  solution: [
    {
      title: '수정 커밋 찾기',
      commands: ['cd commute-app', 'git log --oneline feat/weather-retry'],
      text: '위에서 두 번째 "fix: 버스 API 응답 없을 때 화면 멈춤 수정" 이 옮길 커밋이에요. 위아래는 덜 된 날씨 재시도.',
    },
    {
      title: '릴리스로 옮기기',
      commands: ['git switch release/2.1', 'git cherry-pick feat/weather-retry~1', 'git log --oneline'],
      text: '해시(예: `git cherry-pick 1a2b3c4`) 대신 `feat/weather-retry~1`(그 브랜치 끝에서 한 칸 전)로 가리켜도 돼요. 변경만 복사한 새 커밋이 생겨요.',
    },
    {
      title: 'push',
      commands: ['cat src/WeatherService.java', 'git push origin release/2.1'],
      text: 'WeatherService 에 RetryPolicy 가 없으면 성공. 릴리스엔 다 된 것만 나가요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        at: '09:03',
        text: '2.1 릴리스 오늘 나간다. 버스 화면 가끔 멈추는 거, 박 대리가 `feat/weather-retry` 에 고쳐 놨대. 근데 그 브랜치엔 날씨 재시도 덜 된 것도 같이 있어. 수정만 `release/2.1` 에 넣어.',
        prompt: 'd-pick',
      },
      {
        from: 'angel',
        at: '09:06',
        text: '브랜치를 merge 하면 덜 된 기능까지 딸려 와요. 커밋 하나만 옮기는 게 `git cherry-pick` 이에요. `git log --oneline feat/weather-retry` 로 해시부터 찾아봐요!',
      },
    ],
    steps: {
      pick: [
        { from: 'angel', text: '옮겨 왔네요! `cat src/WeatherService.java` 에 RetryPolicy 가 없는지 보고 push 해요.' },
      ],
    },
    complete: [
      { from: 'devil', text: '2.1 나갔다. 버스 화면 안 멈춘다는 보고 들어왔어. 날씨 재시도는 다음 릴리스.' },
      {
        from: 'angel',
        text: '커밋을 한 가지 일씩 나눠 둔 박 대리 덕분이기도 해요. 우리도 커밋은 작게, 한 가지씩!',
      },
    ],
    prompts: {
      'd-pick': [
        {
          text: '수정 커밋만 골라서 옮기겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래. 릴리스엔 다 된 것만.' }],
        },
        {
          text: '그냥 브랜치째 merge 하면 안 될까요?',
          effects: { devil: -3 },
          reactions: [{ from: 'devil', text: '덜 된 재시도 코드까지 운영에 나가게? 안 돼.' }],
        },
      ],
    },
  },
}
