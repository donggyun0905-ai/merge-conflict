import { blackMission } from './black/kit'
import type { BlackSpec, KitPlace } from './black/kit'

/**
 * 후속 버그 (G-9f): work done 마도진's way (shipped today, no test) may come back a few days
 * later (missions/fork.ts, game/fork.ts). Each lives in its own folder under ~/followup, in the
 * shape of the black kit (files, a small Git history, declarative checks).
 */
const PLACE: KitPlace = { folder: 'followup', service: '맑은 출근길', black: false }

const busAt = (seconds: number) => `package commute;

public class BusService {

    private static final int CACHE_SECONDS = ${seconds};

    private final Cache<String, BusArrival> cache = new Cache<>(CACHE_SECONDS);

    public BusArrival arrival(String stationId) {
        return cache.getOrLoad(stationId, () -> BusApi.fetch(stationId));
    }
}
`

const STATION = `package commute;

public class StationName {

    public static String of(String stationId) {
        return StationApi.fetch(stationId).name();
    }
}
`

const BUS_TEST = `package commute;

class BusServiceTest {
    @Test void cacheIsTenSeconds() { assertEquals(10, BusService.cacheSeconds()); }
}
`

const BRANCH = 'fix/bus-cache-again'

const busCacheRegressionSpec: BlackSpec = {
  id: 'bus-cache-regression',
  title: '버스 도착 시간이 또 늦게 바뀌는 문제',
  summary:
    '테스트 없이 고쳤던 버스 캐시가 정리 커밋에 묻혀 30초로 돌아갔다. git log -S 로 그 커밋을 찾아 git revert 로 되돌리고, 이번엔 테스트를 같이 커밋한다.',
  rank: 'intern',
  skill: 'Git',
  chapter: 'collab-revert',
  culture: '고친 값에는 테스트를 같이 둔다',
  order:
    '지난번 버스 캐시 건, 또 30초로 돌아갔대. 민원 또 들어왔어. 누가 언제 바꿨는지 찾아서 오늘 안에 되돌려. 브랜치는 `fix/bus-cache-again`.',
  advice:
    '그때 테스트가 있었으면 누가 숫자를 바꿨을 때 바로 빨간불이 켜졌을 거예요. `git log -S "CACHE_SECONDS = 30" --oneline` 으로 그 숫자를 넣은 커밋을 찾고, `git revert` 로 되돌려요. 테스트 초안 (`test/BusServiceTest.java`) 은 폴더에 넣어 뒀어요. 이번엔 같이 커밋해요.',
  done: [
    '되돌렸으면 됐어. 테스트도 넣었다며? …그래, 이번엔 안 돌아가겠지.',
    '이제 누가 숫자를 바꾸면 테스트가 먼저 알려 줘요. 테스트는 다음 사람을 위한 메모이기도 해요.',
  ],
  files: { 'test/BusServiceTest.java': BUS_TEST },
  setup: [
    {
      git: {
        commits: [
          { message: 'feat: 버스 도착 캐시 10초', files: { 'src/BusService.java': busAt(10) } },
          { message: 'refactor: 캐시 설정 정리', files: { 'src/BusService.java': busAt(30) } },
          { message: 'feat: 정류장 이름 표시', files: { 'src/StationName.java': STATION } },
        ],
      },
    },
  ],
  names: [BRANCH],
  steps: [
    {
      label: '`fix/bus-cache-again` 브랜치에서 30초로 바꾼 커밋을 찾아 git revert 하기',
      hint: '`git switch -c fix/bus-cache-again` → `git log -S "CACHE_SECONDS = 30" --oneline` 으로 그 커밋 해시를 보고 → `git revert <해시>`. 해시 대신 `git revert HEAD~1` (지금보다 한 칸 전) 도 돼요.',
      check: [
        { gitRef: { ref: BRANCH, contains: 'Revert "refactor: 캐시 설정 정리"' } },
        { git: { ref: BRANCH, file: 'src/BusService.java', equals: busAt(10) } },
      ],
      solve: [
        { sh: `git switch -c ${BRANCH}` },
        { sh: 'git log -S "CACHE_SECONDS = 30" --oneline' },
        { sh: 'git revert HEAD~1' },
      ],
      note: '`-S 글자` 는 그 글자가 생기거나 없어진 커밋만 보여 줘요. 범인 커밋은 지우지 않고, 반대로 바꾸는 새 커밋 (revert) 을 쌓아요.',
    },
    {
      label: '테스트 초안 (test/BusServiceTest.java) 을 같은 브랜치에 커밋하기',
      hint: '`git add test/BusServiceTest.java` → `git commit -m "test: 버스 캐시 10초 테스트"`.',
      check: [{ git: { ref: BRANCH, file: 'test/BusServiceTest.java', equals: BUS_TEST } }],
      solve: [{ sh: 'git add test/BusServiceTest.java' }, { sh: 'git commit -m "test: 버스 캐시 10초 테스트"' }],
      note: '이제 누가 다시 30으로 바꾸면 이 테스트가 실패해서 PR 단계에서 걸려요.',
    },
  ],
}

export const busCacheRegression = blackMission(busCacheRegressionSpec, PLACE)

/** Every follow-up mission (all are in missions/index.ts too). */
export const followUps = [busCacheRegression]
